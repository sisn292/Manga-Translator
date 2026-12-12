'use strict';
importScripts('vendor/tesseract.min.js','logic.js','neural-client.js','translation-client.js','scan-page.js');
const pageOCR=new Map();
const PROFILES={Auto:{h:['jpn','kor','chi_sim','chi_tra'],v:['jpn_vert','chi_sim_vert','chi_tra_vert'],pairs:['ja','ko','zh']},Japanese:{h:['jpn'],v:['jpn_vert'],pairs:['ja']},Korean:{h:['kor'],v:null,pairs:['ko']},Chinese:{h:['chi_sim','chi_tra'],v:['chi_sim_vert','chi_tra_vert'],pairs:['zh']},'Traditional Chinese':{h:['chi_tra'],v:['chi_tra_vert'],pairs:['zh-Hant']}};
let profile=null,translators={},horizontal=null,vertical=null,standardOnly=false,scalarOCR=false;
const yieldEngine=()=>new Promise(resolve=>setTimeout(resolve,0));
const asset=p=>new URL(p,self.location.href).href;
function canvas(w,h){return new OffscreenCanvas(w,h)}
async function asBase64(surface, type='image/png', quality) {
 const blob=await surface.convertToBlob({type,quality});
 if(blob.type!==type || blob.size>90000)return null;
 const bytes=new Uint8Array(await blob.arrayBuffer());let str='';
 for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(str);
}
function abortCheck(signal){if(signal?.aborted)throw new DOMException('Stopped','AbortError')}
function bounded(p,ms,signal){return new Promise((resolve,reject)=>{let settled=false;const done=(fn,v)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);fn(v)};const abort=()=>done(reject,new DOMException('Stopped','AbortError'));const timer=setTimeout(()=>done(reject,new Error('Local operation timed out. Try a smaller region.')),ms);signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();Promise.resolve(p).then(x=>done(resolve,x),e=>done(reject,e))})}
async function loadImage(b64) {
 if(typeof b64!=='string' || !b64.startsWith('iVBORw0KGgo') || b64.length>12000000)throw Error('Invalid image crop.');
 const header=Uint8Array.from(atob(b64.slice(0,32)),c=>c.charCodeAt(0));const view=new DataView(header.buffer);
 const w=view.getUint32(16),h=view.getUint32(20);
 if(!w||!h||w*h>12000000||Math.max(w,h)>12000)throw Error('Image is too large.');
 const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
 return bounded(createImageBitmap(new Blob([bytes],{type:'image/png'})),8000);
}
async function recycle(){const workers=[horizontal,vertical];horizontal=vertical=null;for(const w of workers)try{await bounded(w?.terminate(),3000)}catch{}}
async function prepare(source){
 if(!Object.hasOwn(PROFILES,source))throw Error('Choose a supported language.');
 if(profile!==source){await recycle();profile=source;pageOCR.clear()}
 translators=Object.fromEntries(['ja','ko','zh','zh-Hant'].map(pair=>[pair,{translate:(text,options)=>MangaTranslation.translate(pair,text,options?.signal,options?.beam)}]));
}
async function getWorker(isVertical,signal){let worker=isVertical?vertical:horizontal;if(worker)return worker;const codes=isVertical?PROFILES[profile].v:PROFILES[profile].h;if(!codes)return getWorker(false,signal);const pending=Tesseract.createWorker(codes,1,{workerPath:asset('vendor/worker.min.js'),corePath:asset(scalarOCR?'vendor/core/tesseract-core-lstm.wasm.js':'vendor/core/'),langPath:asset('vendor/lang/'),workerBlobURL:false,gzip:false,legacyCore:false,legacyLang:false,errorHandler:err=>console.warn('OCR worker:',err)});try{worker=await bounded(pending,45000,signal);abortCheck(signal);if(isVertical)vertical=worker;else horizontal=worker;return worker}catch(e){if(!signal?.aborted&&/wasm|webassembly|abort\(|memory access|runtime error|simd/i.test(e?.message||String(e)))scalarOCR=true;pending.then(w=>w.terminate()).catch(()=>{});throw e}}
async function ocr(c,verticalMode,psm,signal){abortCheck(signal);if(!c||c.width<12||c.height<12)return {text:'',confidence:0,blocks:[]};const w=await getWorker(verticalMode,signal);try{await bounded(w.setParameters({tessedit_pageseg_mode:String(psm),user_defined_dpi:'150'}),5000,signal);abortCheck(signal);const bytes=new Uint8Array(await (await c.convertToBlob({type:'image/png'})).arrayBuffer());abortCheck(signal);const r=await bounded(w.recognize(bytes,{}, {text:true,blocks:true}),30000,signal);abortCheck(signal);return r.data}catch(e){await recycle();abortCheck(signal);if(/image too small to scale|min width of 3/i.test(e?.message||String(e)))return {text:'',confidence:0,blocks:[]};if(/wasm|webassembly|abort\(|memory access|runtime error|simd/i.test(e?.message||String(e)))scalarOCR=true;throw e}}
function readLines(raw,vertical=false,minConfidence=40){const lines=[];for(const block of raw?.blocks||[])for(const p of block.paragraphs||[])for(const l of p.lines||[]){const b=l.bbox;const conf=Number(l.confidence);if(b&&[b.x0,b.y0,b.x1,b.y1].every(Number.isFinite)&&MangaLogic.validOCRBox([b.x0,b.y0,b.x1,b.y1])&&conf>=minConfidence)lines.push({text:l.text,confidence:conf,box:[b.x0,b.y0,b.x1,b.y1],vertical,block})}return lines}
function inside(a,b){const x=(a[0]+a[2])/2,y=(a[1]+a[3])/2;return x>=b[0]&&x<=b[2]&&y>=b[1]&&y<=b[3]}
function crop(c,b,pad=12,enhance=false){const [x,y,r,t]=b,w=r-x,h=t-y;if(!MangaLogic.validOCRBox(b))return canvas(1,1);const s=enhance?Math.min(4,Math.max(1,520/Math.max(w,h)),900/Math.max(w,h)):Math.min(3,Math.max(1,380/Math.max(w,h)),800/Math.max(w,h));const out=canvas(Math.ceil(w*s)+pad*2,Math.ceil(h*s)+pad*2),g=out.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,out.width,out.height);g.drawImage(c,x,y,w,h,pad,pad,out.width-2*pad,out.height-2*pad);if(enhance){const im=g.getImageData(0,0,out.width,out.height);for(let i=0;i<im.data.length;i+=4){const v=(im.data[i]*.299+im.data[i+1]*.587+im.data[i+2]*.114);const q=Math.round(Math.max(0,Math.min(255,(v-55)*255/155)));im.data[i]=im.data[i+1]=im.data[i+2]=q}g.putImageData(im,0,0)}return out}
// Reflow upright CJK glyphs without rotating, stretching, or changing their order.
function reflowColumn(c,box){const [x,y,r,b]=box.map((v,i)=>i<2?Math.floor(v):Math.ceil(v)),w=r-x,h=b-y;if(w<5||h<15||x<0||y<0||r>c.width||b>c.height)return null;
 const data=c.getContext('2d',{willReadFrequently:true}).getImageData(x,y,w,h).data;
 const glyphs=MangaLogic.verticalGlyphs(data,w,h).map(a=>[a[0]+x,a[1]+y,a[2]+x,a[3]+y]);if(glyphs.length<2||glyphs.length>12)return null;
 const sizes=glyphs.map(a=>Math.max(a[2]-a[0],a[3]-a[1])).sort((a,b)=>a-b),median=sizes[Math.floor(sizes.length/2)],scale=Math.max(1,Math.min(4,48/median)),cell=Math.ceil(Math.max(...sizes)*scale*2.1),out=canvas(cell*glyphs.length,cell),g=out.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,out.width,out.height);
 for(let i=0;i<glyphs.length;i++){const [l,t,r,b]=glyphs[i],dw=(r-l)*scale,dh=(b-t)*scale;g.drawImage(c,l,t,r-l,b-t,i*cell+(cell-dw)/2,(cell-dh)/2,dw,dh)}
 return {canvas:out,glyphs,cell}
}
async function patch(c,b,manual=false){const [x,y,r,t]=b,w=r-x,h=t-y;if(w<12||h<12||w*h>c.width*c.height*(manual?1:.23))return null;const s=Math.min(1,420/Math.max(w,h)),out=canvas(Math.max(1,Math.round(w*s)),Math.max(1,Math.round(h*s))),g=out.getContext('2d',{willReadFrequently:true});g.drawImage(c,x,y,w,h,0,0,out.width,out.height);const px=g.getImageData(0,0,out.width,out.height),clean=MangaLogic.safePatch(px.data,out.width,out.height);if(!clean)return null;px.data.set(clean);g.putImageData(px,0,0);return asBase64(out,'image/webp',.88)}
async function textBacking(c,b){const [x,y,r,t]=b,w=r-x,h=t-y;if(w<10||h<10||w*h>c.width*c.height*.055)return null;const s=Math.min(1,420/Math.max(w,h)),out=canvas(Math.max(1,Math.round(w*s)),Math.max(1,Math.round(h*s))),g=out.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,out.width,out.height);return await asBase64(out)}

function inkCrop(c,p){const [x,y,r,b]=p.crop,w=r-x,h=b-y;try{const data=c.getContext('2d',{willReadFrequently:true}).getImageData(x,y,w,h).data;const a=MangaLogic.interiorInk(data,w,h,p.seed,p.maskThreshold||195);return a?[x+a[0],y+a[1],x+a[2],y+a[3]]:null}catch{return null}}
function rectangleCrop(c,p){const [x,y,r,b]=p.crop,w=r-x,h=b-y,out=canvas(w,h),g=out.getContext('2d',{willReadFrequently:true});g.drawImage(c,x,y,w,h,0,0,w,h);const px=g.getImageData(0,0,w,h);for(const col of p.rules||[]){for(let yy=0;yy<h;yy++){const k=(yy*w+col)*4;px.data[k]=px.data[k+1]=px.data[k+2]=255}}g.putImageData(px,0,0);return out}
async function rectangleCleanup(c,p){const [x,y,r,b]=p.crop,w=r-x,h=b-y;if(w*h>c.width*c.height*.24)return null;const px=c.getContext('2d',{willReadFrequently:true}).getImageData(x,y,w,h),paper=MangaLogic.rectanglePaper(px.data,w,h,p.rules);if(!paper)return null;const out=canvas(w,h),g=out.getContext('2d');px.data.set(paper);g.putImageData(px,0,0);const url=await asBase64(out);if(!url||url.length>120000)return null;return {clean_patch:url,patch_type:'png',box:p.crop,full_bubble:true,text_box:[25,20,975,980]}}

async function fullBubble(c,candidate,inkBoxes){
 if(!candidate?.seed||!inkBoxes?.length)return null;const [x,y,r,b]=candidate.crop,w=r-x,h=b-y;if(w<18||h<18||w*h>c.width*c.height*(candidate.clipped?.82:.55))return null;
 const px=c.getContext('2d',{willReadFrequently:true}).getImageData(x,y,w,h);
 const local=inkBoxes.map(v=>[v[0]-x,v[1]-y,v[2]-x,v[3]-y]);const mask=MangaLogic.balloonMask(px.data,w,h,candidate.seed,local,candidate.maskThreshold||195);if(!mask)return null;
 const out=canvas(w,h),g=out.getContext('2d'),im=g.createImageData(w,h);im.data.set(mask.pixels);g.putImageData(im,0,0);const url=await asBase64(out);if(!url||url.length>120000)return null;
 return {clean_patch:url,patch_type:'png',text_box:mask.rect.map((v,i)=>Math.round(v*1000/(i%2?h:w))),box:candidate.crop,full_bubble:true}
}
function translationInput(text,pair,raw=false){
 let input=raw?String(text||''):MangaLogic.normalizeSource(String(text||''),pair);
 // A small tsu in a noisy vertical scan can turn the colloquial word for goods into a different word.
 // Expand this noun only in an item phrase. Keep the original OCR for display and correction lookup.
 if(pair==='ja'&&!raw){
   input=input.replace(/(約束の|例の)ブ[ツッ](?=[をはが])/gu,'$1品物');
   // For a standalone direct request with an explicit object, preserve who hands it to whom.
   const demand=input.match(/^(?:さ[あぁー][、,\s]*)?([^。！？!?に]{1,28})を渡して(?:もらおう|貰おう)か[。！？!?…]*$/u);
   if(demand)input=demand[1]+'をこちらに渡してください。';
 }
 return pair==='ja'&&!raw ? MangaLogic.japaneseDialogueInput(input) : input;
}
async function translated(text,pair,signal,options={}){
 abortCheck(signal);
 const translator=translators[pair];
 if(!translator)throw Error('Selected language pack is not prepared.');
 const input=translationInput(text,pair,!!options.raw);
 const r=await bounded(translator.translate(input,{signal,beam:options.beam}),20000,signal);
 abortCheck(signal);
 return r;
}
async function retryTranslation(source,pair,english,issues,signal,options={}){
 const original={text:english,engine:'initial'};
 const variant=MangaLogic.alternateSource(source,pair);
 if(translationInput(variant,pair,true)===translationInput(source,pair,false))return null;
 try{
  const alt=await translated(variant,pair,signal,{raw:true,bundled:true,beam:options.beam});
  const selected=MangaLogic.chooseTranslation([original,{text:alt,engine:'retry'}],source,pair);
  return selected?.engine==='retry'&&selected.warnings.length<issues.length?selected:null;
 }catch(err){abortCheck(signal);return null}
}
// V42: recover a rejected Japanese translation with a wider decoding search.
 // Never substitute this for an accepted translation or a saved user correction.
async function recoverJapaneseTranslation(source,pair,signal){
 if(pair!=='ja'||!source||source.length>500)return null;
 try{
  let raw=await translated(source,pair,signal,{bundled:true,beam:4});
  if(!MangaLogic.validTranslation(raw)||MangaLogic.obviousEnglishGarbage(raw,source)){
   raw=await translated(MangaLogic.alternateSource(source,pair),pair,signal,{raw:true,bundled:true,beam:4});
  }
  if(!MangaLogic.validTranslation(raw)||MangaLogic.obviousEnglishGarbage(raw,source))return null;
  let text=MangaLogic.polishEnglish(raw,source),warnings=MangaLogic.reviewWarnings(text,source,pair);
  if(warnings.length){
   const alt=await retryTranslation(source,pair,text,warnings,signal,{beam:4});
   if(alt){text=alt.text;warnings=alt.warnings}
  }
  if(MangaLogic.translationIssues(text,source).length)return null;
  return {text,warnings,engine:'beam-recovery'};
 }catch(err){abortCheck(signal);return null}
}
async function pageLines(c,verticalMode,signal,key){const id=key+'|'+(verticalMode?'v':'h');if(pageOCR.has(id)){const cached=pageOCR.get(id);pageOCR.delete(id);pageOCR.set(id,cached);return cached}
const data=await ocr(c,verticalMode,11,signal);abortCheck(signal);const lines=readLines(data,verticalMode).slice(0,300);const groups=new Map();const compact=lines.map(l=>{if(!groups.has(l.block))groups.set(l.block,groups.size+1);return {...l,block:groups.get(l.block)+(verticalMode?1000:0)}});if(compact.length){pageOCR.set(id,compact);while(pageOCR.size>12)pageOCR.delete(pageOCR.keys().next().value)}return compact}

// A selection is an explicit, single text-block crop. No page detector, page
// OCR cache, candidate queue, neighboring dialogue or automatic page scan.
async function processSelected(c,s,j,start){
 const signal=j.controller.signal,w=c.width,h=c.height,g=c.getContext('2d',{willReadFrequently:true}),whole=[0,0,w,h];
 j.selected=true;j.total=1;j.processed=0;j.missed=1;j.omitted=0;j.qualityRejected=0;j.ocrRejected=0;j.neuralRead=0;j.skipped=0;
 if(w<12||h<12){j.warning='Select a slightly larger text area.';return}
 const pix=g.getImageData(0,0,w,h).data;
 // Only use an enclosed shape as a cleanup aid when the selection clearly
 // contains one large balloon; no shape is required to read selected text.
 const shapes=MangaLogic.boxes(pix,w,h,218,true).map(p=>({...p,ink:inkCrop(c,p)})).filter(p=>p.ink&&((p.crop[2]-p.crop[0])*(p.crop[3]-p.crop[1]))>=w*h*.38);
 const shape=shapes.length===1?shapes[0]:null;
 const target=shape?MangaLogic.padBox(shape.ink,w,h):whole;
 const tw=target[2]-target[0],th=target[3]-target[1];if(tw<3||th<3){j.warning='No readable text in this selection.';return}
 const data=g.getImageData(target[0],target[1],tw,th).data;
 const profileVertical=!!PROFILES[s.source].v,cols=profileVertical?MangaLogic.verticalColumns(data,tw,th):[],rows=MangaLogic.horizontalRows(data,tw,th);
 const vertical=profileVertical&&(cols.length>0||(!rows.length&&th>tw*1.1));
 const body=vertical&&s.source==='Japanese'?MangaLogic.japaneseBodyColumns(data,tw,th,cols):cols;
 const expected=vertical?MangaLogic.selectionGlyphCount(data,tw,th,body):0,readings=[],seen=new Set();
 const addReading=(raw,geometry,engine,prefer=0)=>{const a=MangaLogic.accept(raw,s.source,false);if(!a||!MangaLogic.selectionReadingComplete(a,s.source,expected)){j.ocrRejected++;return}if(geometry.length&&shape?.ink&&!MangaLogic.coversInk(geometry,shape.ink)){j.ocrRejected++;return}const key=a.pair+'|'+a.text;if(seen.has(key))return;seen.add(key);readings.push({a,geometry,engine,score:MangaLogic.recognitionScore(a,s.source,false)+prefer})};
 const runOCR=async(v,mode,enhance,invert=false)=>{abortCheck(signal);if(performance.now()-start>85000)return;const cb=crop(c,target,20,enhance);if(invert){const cg=cb.getContext('2d'),p=cg.getImageData(0,0,cb.width,cb.height);for(let y=20;y<cb.height-20;y++)for(let x=20;x<cb.width-20;x++){const i=(y*cb.width+x)*4;for(let k=0;k<3;k++)p.data[i+k]=255-p.data[i+k]}cg.putImageData(p,0,0)}
 const t=performance.now();let raw;try{raw=await ocr(cb,v,mode,signal)}catch(err){abortCheck(signal);j.warning='One recognition attempt failed; trying another.';return}j.ocrMs+=performance.now()-t;
 const ls=readLines(raw,v,25).map(x=>({...x,box:x.box.map((q,i)=>Math.round((i%2?target[1]:target[0])+Math.max(0,Math.min(1,(q-20)/(i%2?cb.height-40:cb.width-40)))*(i%2?th:tw)))})).filter(x=>MangaLogic.validOCRBox(x.box));
 const good=ls.filter(x=>MangaLogic.accept(x,s.source,false));if(good.length)addReading(MangaLogic.assemble(good,v),good.map(x=>x.box),'Tesseract');
 if(ls.length&&good.length===ls.length)addReading(raw,ls.map(x=>x.box),'Tesseract');
 // A manually selected block may lack line metadata. Do not use fabricated
 // line boxes for a full-balloon mask, but retain the reading for a local plate.
 if(!ls.length)addReading(raw,[],'Tesseract',-8);
 };
 const translateReading=async(item)=>{const {a,geometry,engine}=item;abortCheck(signal);if(performance.now()-start>105000)return null;try{const learned=MangaLogic.lookupPhrase(a.pair,a.text,s.corrections);let tr=learned?.text||await translated(a.text,a.pair,signal);if(!MangaLogic.validTranslation(tr)&&!learned&&performance.now()-start<90000)tr=await translated(MangaLogic.alternateSource(a.text,a.pair),a.pair,signal,{raw:true,bundled:true});if(!MangaLogic.validTranslation(tr)){const recovered=!learned&&performance.now()-start<90000?await recoverJapaneseTranslation(a.text,a.pair,signal):null;return recovered?{a,geometry,engine,english:recovered.text,issues:recovered.warnings,learned}:null}let english=learned?.kind==='correction'?tr.trim():MangaLogic.polishEnglish(tr,a.text),issues=learned?.kind==='correction'?[]:MangaLogic.reviewWarnings(english,a.text,a.pair);
 if(issues.length&&!learned&&performance.now()-start<90000){const alt=await retryTranslation(a.text,a.pair,english,issues,signal);if(alt){english=alt.text;issues=alt.warnings}}
 if(!learned&&performance.now()-start<90000&&MangaLogic.translationIssues(english,a.text).length){const recovered=await recoverJapaneseTranslation(a.text,a.pair,signal);if(recovered){english=recovered.text;issues=recovered.warnings}}
  if(learned?.kind!=='correction'&&MangaLogic.obviousEnglishGarbage(english,a.text))return null;return {a,geometry,engine,english,issues,learned}
 }catch(err){abortCheck(signal);j.warning='Could not translate one recognised reading.';return null}};
 let chosen=null,uncertain=null;
 j.stage='Reading selected text';
 const ordered=vertical?await readOrderedColumns(c,target,s.source,signal):null;
 if(ordered)addReading(ordered,ordered.lines.map(l=>l.box),ordered.engine,35);

 if(!ordered&&!standardOnly&&typeof MangaNeural!=='undefined'&&s.source!=='Auto'){j.neuralRead++;try{const rec=await bounded(MangaNeural.readRegion(c,target,s.source,signal),23000,signal);if(rec&&rec.confidence>=65)addReading(rec,rec.lines?.map(x=>x.box)||[],rec.engine||'Neural OCR',12)}catch(err){abortCheck(signal);j.warning='Specialist OCR unavailable for this selection.'}}
 // Always verify a selected text block with a second independent reading when
 // time permits. Try alternate orientation and contrast if the first is weak.
 if(!readings.some(r=>r.a.confidence>=90))await runOCR(vertical,vertical?5:6,true);
 if(!readings.length||Math.max(...readings.map(x=>x.a.confidence))<72)await runOCR(false,6,false);
 if(profileVertical&&!readings.length&&!vertical)await runOCR(true,5,false);
 // Light lettering on dark artwork can require inverted contrast.
 if(!readings.length){let dark=0;for(let i=0;i<data.length;i+=4)if(Math.max(data[i],data[i+1],data[i+2])<110)dark++;if(dark/(tw*th)>.35)await runOCR(vertical,vertical?5:6,true,true)}
 if(vertical&&cols.length&&cols.length<=4&&performance.now()-start<72000&&!readings.some(r=>r.a.confidence>=82)){const parts=[];for(const col of cols){abortCheck(signal);const absolute=[col[0]+target[0],col[1]+target[1],col[2]+target[0],col[3]+target[1]],sheet=reflowColumn(c,absolute);if(!sheet)break;try{const raw=await ocr(sheet.canvas,false,7,signal),rec=MangaLogic.validReflowReading(raw,s.source,sheet.glyphs.length);if(!rec)break;parts.push({...rec,box:absolute,glyphs:sheet.glyphs})}catch(err){abortCheck(signal);break}if(performance.now()-start>85000)break}if(parts.length===cols.length)addReading(MangaLogic.assemble(parts,true),parts.flatMap(x=>x.glyphs),'Upright character OCR',8)}
 j.stage='Translating selected text';for(const item of readings.sort((a,b)=>b.score-a.score).slice(0,4)){const result=await translateReading(item);if(!result)continue;if(!result.issues.length){chosen=result;break}j.qualityRejected++;if(!uncertain||result.issues.length<uncertain.issues.length)uncertain=result}
 // Unlike the automatic path, a valid but questionable translation explicitly
 // requested by the reader is shown as uncertain, not silently suppressed.
 chosen=chosen||uncertain;if(!chosen){j.warning='No reliable text recognised. Select one text block more tightly.';j.processed=1;return}
 const {a,geometry,engine,english,issues,learned}=chosen;
 let output=geometry.length&&shape?await fullBubble(c,shape,geometry):null;
 if(!output){
  // Preserve the original bubble outline where possible. Use the entire selected
  // block only if the user selected plain text or a complex-art text region.
  let b=shape?MangaLogic.padBox(shape.ink,w,h):whole;
  let clean=await patch(c,b,true),kind='webp',plate=false;
  if(!clean){const [x,y,r,z]=b,ww=r-x,hh=z-y;const s=Math.min(1,420/Math.max(ww,hh)),out=canvas(Math.max(1,Math.round(ww*s)),Math.max(1,Math.round(hh*s))),og=out.getContext('2d');og.fillStyle='#fff';og.fillRect(0,0,out.width,out.height);clean=await asBase64(out);kind='png';plate=true}
  if(!clean||clean.length>120000){j.warning='Could not place the selected translation.';return}
  output={box:b,clean_patch:clean,patch_type:kind,full_bubble:false,manualPlate:plate};
 }
 const norm=b=>b.map((v,i)=>Math.max(0,Math.min(1000,Math.round(v*1000/(i%2?h:w)))));
 j.regions.push({...output,box:norm(output.box),source:a.text,translation:english,uncertain:a.uncertain||issues.length>0,semanticWarnings:learned?.kind==='correction'?[]:MangaLogic.reviewWarnings(english,a.text,a.pair),pair:a.pair,confidence:a.confidence,learned:learned?.kind||null,sourceIds:learned?.sourceIds||null,ink:'#111111',selectedEngine:engine});j.processed=1;j.missed=0;j.warning=issues.length?'Translation may be uncertain.':'';
}

async function process(image,s,j){const signal=j.controller.signal;const start=performance.now();const im=await loadImage(image);abortCheck(signal);const scale=Math.min(1,(s.recovery||s.selected?1900:standardOnly?1350:1600)/Math.max(im.width,im.height)),c=canvas(Math.round(im.width*scale),Math.round(im.height*scale)),g=c.getContext('2d',{willReadFrequently:true});g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height);im.close();const w=c.width,h=c.height;
 if(s.selected){try{await processSelected(c,s,j,start)}finally{j.elapsedMs=performance.now()-start}return}
 if(!s.recovery){await scanPage(c,s,j,start);j.elapsedMs=performance.now()-start;return}
 j.stage='Locating text';const pagePixels=g.getImageData(0,0,w,h).data;let candidates=MangaLogic.boxes(pagePixels,w,h);await yieldEngine();abortCheck(signal);
 // Alternate brightness threshold finds dim/antialiased bubbles missed by the
 // first pass. Do not duplicate an already identified shape.
 {const low=MangaLogic.boxes(pagePixels,w,h,205,true);await yieldEngine();abortCheck(signal);const more=[...low,...MangaLogic.boxes(pagePixels,w,h,235,true)];await yieldEngine();abortCheck(signal);let added=0;for(const p of more){if(added>=50||candidates.some(q=>q.maskThreshold===p.maskThreshold&&(MangaLogic.iou(p.crop,q.crop)>.55||MangaLogic.overlapSmall(p.crop,q.crop)>.90)))continue;candidates.push(p);added++}j.extraDetected=added}
 let chromatic=0;for(let i=0;i<pagePixels.length;i+=64){if(Math.max(pagePixels[i],pagePixels[i+1],pagePixels[i+2])-Math.min(pagePixels[i],pagePixels[i+1],pagePixels[i+2])>25)chromatic++}const colorPage=chromatic>pagePixels.length/64*.035;const lum=colorPage?MangaLogic.luminancePixels(pagePixels):null;if(lum){let added=0;const dim=MangaLogic.boxes(lum,w,h,190,true);await yieldEngine();abortCheck(signal);for(const p of [...dim,...MangaLogic.boxes(lum,w,h,215,true)]){if(added>=40||candidates.some(q=>MangaLogic.overlapSmall(p.crop,q.crop)>.83))continue;candidates.push({...p,colorCandidate:true});added++}j.colorCandidates=added}
 let neural=null;try{if(!standardOnly&&typeof MangaNeural!=='undefined'){j.stage='Checking local neural detector';neural=await bounded(MangaNeural.scan(c,s.source,signal),24000,signal);if(!neural){j.neuralFallback=true;j.stage='Neural detector unavailable; reading text with OCR'}}}catch(err){abortCheck(signal);j.neuralFallback=true;j.stage='Neural detector timed out; reading with OCR';j.warning=err.message||'Neural detection did not finish for this page; using targeted OCR.'}
 if(neural){j.neural=true;if(s.benchmark)j.benchmarkDetections=[...neural.texts,...neural.free].map(v=>({label:v.label,score:v.score,box:v.box.map((x,i)=>Math.max(0,Math.min(1000,Math.round(x*1000/(i%2?h:w)))))}));j.neuralFree=neural.free.length;j.neuralRead=0;j.artRestored=0;for(const p of candidates)p.neuralTexts=neural.texts.filter(t=>MangaLogic.belongsToBubble(t,p)).map(t=>t.box);
 for(const b of neural.bubbles){const box=b.box,items=neural.texts.filter(t=>MangaLogic.overlapSmall(t.box,box)>.80&&inside(t.box,box));if(!items.length||candidates.some(p=>MangaLogic.iou(p.crop,box)>.40||MangaLogic.overlapSmall(p.crop,box)>.86))continue;candidates.push({crop:box,box,seed:null,neuralOnly:true,neuralTexts:items.map(t=>t.box)})}
 for(const item of [...neural.texts,...neural.free]){const box=item.box;if(candidates.some(p=>p.neuralRegion&&p.freeText===(item.label===2)&&MangaLogic.iou(p.crop,box)>.70))continue;candidates.push({crop:box,box,seed:null,neuralOnly:true,neuralTexts:[box],neuralRegion:true,freeText:item.label===2,detectorScore:item.score})}candidates.sort((a,b)=>a.crop[1]-b.crop[1]||a.crop[0]-b.crop[0]);}
 // Assess independent enclosed ink before limiting the expensive OCR queue.
 j.stage='Checking text region geometry';j.detected=candidates.length;let inkIndex=0;for(const p of candidates){if(inkIndex++%3===0)await yieldEngine();abortCheck(signal);p.ink=inkCrop(c,p)||(p.colorCandidate&&lum?(()=>{const [x,y,r,b]=p.crop,cw=r-x,ch=b-y,buf=new Uint8ClampedArray(cw*ch*4);for(let yy=0;yy<ch;yy++)buf.set(lum.subarray(((y+yy)*w+x)*4,((y+yy)*w+r)*4),yy*cw*4);const a=MangaLogic.interiorInk(buf,cw,ch,p.seed,175);return a?[x+a[0],y+a[1],x+a[2],y+a[3]]:null})():null)||(p.neuralOnly&&p.neuralTexts?.length?MangaLogic.union(p.neuralTexts):null)}
 await yieldEngine();abortCheck(signal);const rectangles=MangaLogic.rectangleBlocks(pagePixels,w,h);await yieldEngine();abortCheck(signal);const blocks=[...rectangles,...candidates.filter(p=>p.seed&&p.ink&&!rectangles.some(q=>MangaLogic.overlapSmall(q.crop,p.crop)>.85)&&p.fill>.45)];const allCandidates=[...rectangles,...candidates];j.detected=allCandidates.length;const prior=(s.priorBoxes||[]).map(b=>b.map((v,i)=>v*(i%2?h:w)/1000));j.detectMs=performance.now()-start;j.total=candidates.length;j.omitted=0;j.qualityRejected=0;j.proofread=0;j.ocrRejected=0;j.looseRecovered=0;
 const norm=b=>b.map((x,i)=>Math.max(0,Math.min(1000,Math.round(x*1000/(i%2?h:w)))));
 const pending=new Set(),reserved=[],failedQuality=new Set();let skipped=0;
  // Recovery only: failed recognition of one crop must not discard the remaining page.
  async function recoveryOCR(tile,vertical,mode,signal){try{return await ocr(tile,vertical,mode,signal)}catch(error){abortCheck(signal);j.ocrFailures=(j.ocrFailures||0)+1;return {text:'',confidence:0,blocks:[]}}}
 // Evaluate translated text before committing an overlay, so rejected readings
 // remain eligible for alternate OCR. No remote grammar or language service.
 const add=async(raw,box,candidate=null,inkBoxes=[],requireFull=false)=>{
 const owner=MangaLogic.blockOwner(blocks,box);if(owner){if(!candidate||candidate.crop.join(',')!==owner.crop.join(',')||!MangaLogic.wholeBlockReading(raw,s.source,owner.ink,inkBoxes,owner.expected||0))return false;candidate={...candidate,...owner};}const recognized=MangaLogic.accept(raw,s.source,!!s.context);if(!recognized){skipped++;j.ocrRejected++;return false}if(reserved.some(b=>MangaLogic.overlapSmall(b,box)>.65)||MangaLogic.completedShape(box,prior))return false;
 const rejectionKey=(candidate?.crop||box).join(',')+'|'+recognized.pair+'|'+recognized.text;if(failedQuality.has(rejectionKey))return false;
 let shape=candidate?.rectangle?await rectangleCleanup(c,candidate):await fullBubble(c,candidate,inkBoxes);if(owner&&!shape)return false;if(!shape&&candidate?.neuralRegion&&recognized.confidence>=72&&MangaLogic.coversInk(inkBoxes,candidate.crop)){const exact=candidate.crop,cleaned=await patch(c,exact,false);if(cleaned)shape={clean_patch:cleaned,patch_type:'webp',box:exact,full_bubble:false};else if(candidate.freeText&&candidate.detectorScore>=.60&&recognized.confidence>=80&&neural?.lama&&j.artRestored<3&&performance.now()-start<62000){try{const restored=await bounded(MangaNeural.restore(c,exact,signal),47000,signal);if(restored&&restored.length<=120000){shape={clean_patch:restored,patch_type:'webp',box:exact,full_bubble:false};j.artRestored++}}catch(err){abortCheck(signal);j.warning='Artwork restoration unavailable; original preserved.'}}}if(!shape&&candidate&&(candidate.colorCandidate||colorPage)&&candidate.ink&&recognized.confidence>=70&&MangaLogic.coversInk(inkBoxes,candidate.ink)){const exact=MangaLogic.padBox(candidate.ink,w,h),cleaned=await patch(c,exact,false);if(cleaned)shape={clean_patch:cleaned,patch_type:'webp',box:exact,full_bubble:false}}if(!shape&&candidate?.textFirst&&recognized.confidence>=65&&MangaLogic.coversInk(inkBoxes,candidate.ink)){const exact=MangaLogic.padBox(candidate.ink,w,h),cleaned=await patch(c,exact,false);if(cleaned)shape={clean_patch:cleaned,patch_type:'webp',box:exact,full_bubble:false};else if(candidate.confirmed&&recognized.confidence>=80){const backing=await textBacking(c,exact);if(backing)shape={clean_patch:backing,patch_type:'png',box:exact,full_bubble:false,textBacking:true}}}if(!shape&&requireFull)return false;if(!shape){const cleaned=await patch(c,box,!!s.manual);if(!cleaned){skipped++;return false}shape={clean_patch:cleaned,patch_type:'webp',box,full_bubble:false}}
 box=shape.box;if(reserved.some(b=>MangaLogic.overlapSmall(b,box)>.65)||MangaLogic.completedShape(box,prior))return false;const t0=performance.now();
 try{if(recognized.confidence>=50)abortCheck(signal);
 const learned=recognized.confidence>=50?MangaLogic.lookupPhrase(recognized.pair,recognized.text,s.corrections):null;
 let tr=learned?.text||await translated(recognized.text,recognized.pair,signal);abortCheck(signal);
 if(!MangaLogic.validTranslation(tr)&&!learned&&performance.now()-start<73000)tr=await translated(MangaLogic.alternateSource(recognized.text,recognized.pair),recognized.pair,signal,{raw:true,bundled:true});if(!MangaLogic.validTranslation(tr)){const recovered=!learned&&performance.now()-start<73000?await recoverJapaneseTranslation(recognized.text,recognized.pair,signal):null;if(recovered)tr=recovered.text;else{skipped++;failedQuality.add(rejectionKey);return false}}
 // Preserve explicit user corrections exactly. Other output gets conservative grammar repair.
 let english=learned?.kind==='correction'?tr.trim():MangaLogic.polishEnglish(tr,recognized.text);
 if(english!==MangaLogic.formatEnglish(tr,recognized.text)&&learned?.kind!=='correction')j.proofread++;
 let issues=learned?.kind==='correction'?[]:MangaLogic.reviewWarnings(english,recognized.text,recognized.pair);
  if(issues.length&&!learned&&performance.now()-start<73000){
   j.stage='Checking translation quality';const alt=await retryTranslation(recognized.text,recognized.pair,english,issues,signal);
   if(alt){english=alt.text;issues=alt.warnings;j.proofread++}
  }
 if(issues.length&&MangaLogic.translationIssues(english,recognized.text).length){
   const recovered=!learned&&performance.now()-start<73000?await recoverJapaneseTranslation(recognized.text,recognized.pair,signal):null;
   if(recovered){english=recovered.text;issues=recovered.warnings;j.proofread++}
   else{j.qualityRejected++;failedQuality.add(rejectionKey);return false}
  }
 const b=norm(box);if(j.regions.some(v=>MangaLogic.iou(v.box,b)>.45))return false;reserved.push(box);
 j.regions.push({box:b,source:recognized.text,translation:english,uncertain:recognized.uncertain||issues.length>0,semanticWarnings:learned?.kind==='correction'?[]:MangaLogic.reviewWarnings(english,recognized.text,recognized.pair),pair:recognized.pair,confidence:recognized.confidence,clean_patch:shape.clean_patch,patch_type:shape.patch_type,text_box:shape.text_box,full_bubble:shape.full_bubble,textBacking:!!shape.textBacking,learned:learned?.kind||null,sourceIds:learned?.sourceIds||null,ink:'#111111'});return true
 }catch(err){abortCheck(signal);skipped++;j.warning=err.message;return false}finally{j.translationMs+=performance.now()-t0}
 };
 try{
// Recognise each verified narration rectangle as one complete block before
 // accepting smaller OCR fragments. Remove long divider rules only from the
 // OCR copy, keeping the original unchanged until replacement is ready.
 for(const p of rectangles.slice(0,22)){abortCheck(signal);if(performance.now()-start>65000)break;if(MangaLogic.completedShape(p.crop,prior))continue;j.stage='Reading complete narration boxes';const rc=rectangleCrop(c,p),cw=rc.width,ch=rc.height,local=[0,0,cw,ch],vertical=!!PROFILES[s.source].v;const data=rc.getContext('2d').getImageData(0,0,cw,ch).data;const runs=MangaLogic.glyphRunProposals(data,cw,ch,vertical,20).filter(a=>a.vertical===vertical);p.expected=runs.reduce((n,a)=>n+Math.min(16,a.count),0);const read=[];
 const [x,y]=p.crop;const map=b=>[b[0]+x,b[1]+y,b[2]+x,b[3]+y];
 if(typeof MangaNeural!=='undefined'&&s.source!=='Auto'&&(j.neuralRead||0)<16){j.neuralRead=(j.neuralRead||0)+1;try{const rec=await bounded(MangaNeural.readRegion(rc,local,s.source,signal),17000,signal);if(rec&&rec.confidence>=78)read.push({raw:rec,geometry:[p.ink],engine:'Neural'})}catch(err){abortCheck(signal)}}
 try{const cb=crop(rc,local,16,true),raw=await ocr(cb,vertical,vertical?5:6,signal);const ls=readLines(raw,vertical,25).map(a=>({...a,box:map(a.box.map((v,i)=>Math.round(Math.max(0,Math.min(1,(v-16)/(i%2?cb.height-32:cb.width-32)))*(i%2?ch:cw))))}));if(ls.length&&ls.every(a=>MangaLogic.accept(a,s.source,false)))read.push({raw:MangaLogic.assemble(ls,vertical),geometry:ls.map(a=>a.box),engine:'OCR'})}catch(err){abortCheck(signal)}
 // For ruled vertical narration, OCR each complete column separately and
 // assemble in reading order; every nonempty compartment must be read.
 if(vertical&&p.rules.length&&performance.now()-start<70000){const cuts=[0,...p.rules.filter((v,i,a)=>i===0||v>a[i-1]+1),cw],parts=[];let failed=false;for(let i=cuts.length-1;i>0;i--){const a=cuts[i-1]+(i>1?2:0),b=cuts[i]-(i<cuts.length-1?1:0);if(b-a<7)continue;const ink=p.ink;if(x+b<=ink[0]||x+a>=ink[2])continue;try{const cb=crop(rc,[a,0,b,ch],16,true),raw=await ocr(cb,true,5,signal),accepted=MangaLogic.accept(raw,s.source,false);if(!accepted){failed=true;break}const ls=readLines(raw,true,25);if(!ls.length||ls.some(q=>!MangaLogic.accept(q,s.source,false))){failed=true;break}const boxes=ls.map(q=>map(q.box.map((v,k)=>Math.round((k%2?0:a)+Math.max(0,Math.min(1,(v-16)/(k%2?cb.height-32:cb.width-32)))*(k%2?ch:b-a)))));parts.push({...accepted,box:MangaLogic.union(boxes),vertical:true})}catch(err){abortCheck(signal);failed=true;break}}if(!failed&&parts.length>=2)read.push({raw:MangaLogic.assemble(parts,true),geometry:parts.map(a=>a.box),engine:'Columns'})}
 for(const pick of read.sort((a,b)=>MangaLogic.recognitionScore(b.raw,s.source)-MangaLogic.recognitionScore(a.raw,s.source))){if(!MangaLogic.wholeBlockReading(pick.raw,s.source,p.ink,pick.geometry,p.expected))continue;if(await add(pick.raw,p.crop,p,pick.geometry,true))break}
 }

// First scan for actual text, regardless of whether there is a balloon.
// The same tight-crop specialist OCR is used for narration and free text.
 const verticalFirst=!!PROFILES[profile].v;let t=performance.now(),lines=[];
 j.stage='Finding text anywhere on the page';
 if(verticalFirst){try{lines.push(...await pageLines(c,true,signal,s.pageKey));j.ocrMs+=performance.now()-t}catch(err){abortCheck(signal);j.warning='Vertical page scan incomplete.'}}
 if(performance.now()-start<60000){try{t=performance.now();lines.push(...await pageLines(c,false,signal,s.pageKey));j.ocrMs+=performance.now()-t}catch(err){abortCheck(signal);j.warning='Horizontal page scan incomplete.'}}
 const textGroups=MangaLogic.textGroups(lines,s.source,w,h);
 const textTargets=[];
 for(const item of [...(neural?.texts||[]),...(neural?.free||[])]){const box=item.box;if(!MangaLogic.validOCRBox(box,8)||textTargets.some(p=>MangaLogic.overlapSmall(p.ink,box)>.86))continue;const owner=MangaLogic.blockOwner(blocks,box);if(owner&&!MangaLogic.coversInk([box],owner.ink))continue;textTargets.push({...owner,crop:owner?.crop||box,box:owner?.box||box,ink:owner?.ink||box,textFirst:true,neuralRegion:!owner,freeText:item.label===2,detectorScore:item.score,neuralTexts:[box],raw:null,lines:[]})}
 for(const group of textGroups){if(textTargets.some(p=>MangaLogic.overlapSmall(p.ink,group.box)>.80))continue;const owner=MangaLogic.blockOwner(blocks,group.box);if(owner&&!MangaLogic.coversInk(group.lines.map(a=>a.box),owner.ink))continue;const box=owner?.ink||group.box;textTargets.push({...owner,crop:owner?.crop||box,box:owner?.box||box,ink:box,textFirst:true,raw:group.raw,lines:group.lines,vertical:group.vertical})}
 for(const p of allCandidates.filter(p=>p.ink&&p.seed).sort((a,b)=>MangaLogic.candidateScore(b)-MangaLogic.candidateScore(a)).slice(0,26)){if(textTargets.some(q=>MangaLogic.coversInk([q.ink],p.ink)))continue;textTargets.push({...p,textFirst:true,raw:null,lines:[]})}
 if(!neural||textTargets.length<8){await yieldEngine();abortCheck(signal);for(const run of MangaLogic.glyphRunProposals(pagePixels,w,h,verticalFirst,30)){if(MangaLogic.blockOwner(blocks,run.box)||textTargets.some(p=>MangaLogic.overlapSmall(p.ink,run.box)>.75))continue;textTargets.push({crop:run.box,box:run.box,ink:run.box,textFirst:true,glyphProposal:true,raw:null,lines:[],vertical:run.vertical})}}
 // Seeded shapes are only supplementary; the text-first pass never requires one.
 j.textTargets=textTargets.length;j.textRead=0;j.textDone=0;
 for(const p of textTargets.slice(0,s.recovery?60:44)){abortCheck(signal);if(performance.now()-start>100000)break;if(MangaLogic.completedShape(p.ink,prior)||reserved.some(b=>MangaLogic.overlapSmall(b,p.ink)>.7))continue;const box=MangaLogic.padBox(p.ink,w,h),bw=box[2]-box[0],bh=box[3]-box[1];if(bw*bh>w*h*.18)continue;j.stage='Translating individual text regions';j.textRead++;const vert=!!PROFILES[s.source].v&&(p.vertical??bh>bw*1.1);const readings=[];
 if(p.raw&&p.raw.confidence>=70)readings.push({raw:p.raw,geometry:p.lines.map(x=>x.box),engine:'Page OCR'});
 if(typeof MangaNeural!=='undefined'&&s.source!=='Auto'&&(j.neuralRead||0)<22&&performance.now()-start<85000){j.neuralRead=(j.neuralRead||0)+1;try{const rec=await bounded(MangaNeural.readRegion(c,box,s.source,signal),17000,signal);if(rec&&rec.confidence>=65&&MangaLogic.ocrPlausible(rec,s.source,true))readings.push({raw:rec,geometry:rec.lines?.map(x=>x.box)||[box],engine:rec.engine||'Neural OCR'})}catch(err){abortCheck(signal)}}
 if(!readings.length||readings.every(a=>a.raw.confidence<92)||p.raw){try{const cb=crop(c,box,16,true),then=performance.now(),raw=await ocr(cb,vert,vert?5:6,signal);j.ocrMs+=performance.now()-then;const ls=readLines(raw,vert,25).map(l=>({...l,box:l.box.map((v,i)=>Math.round((i%2?box[1]:box[0])+Math.max(0,Math.min(1,(v-16)/(i%2?cb.height-32:cb.width-32)))*(i%2?bh:bw)))}));const good=ls.filter(l=>MangaLogic.accept(l,s.source,false));if(good.length&&good.length===ls.length&&MangaLogic.coversInk(good.map(x=>x.box),p.ink)){const rec=MangaLogic.assemble(good,vert);if(MangaLogic.ocrPlausible(rec,s.source,true))readings.push({raw:rec,geometry:good.map(x=>x.box),engine:'Targeted OCR'})}}catch(err){abortCheck(signal)}}
 if(!readings.length&&performance.now()-start<100000){try{const cb=crop(c,box,16,false),then=performance.now(),alt=!!PROFILES[s.source].v&&!vert,raw=await ocr(cb,alt,alt?5:6,signal);j.ocrMs+=performance.now()-then;const ls=readLines(raw,alt,25).map(l=>({...l,box:l.box.map((v,i)=>Math.round((i%2?box[1]:box[0])+Math.max(0,Math.min(1,(v-16)/(i%2?cb.height-32:cb.width-32)))*(i%2?bh:bw)))}));const good=ls.filter(l=>MangaLogic.accept(l,s.source,false));if(good.length&&good.length===ls.length&&MangaLogic.coversInk(good.map(x=>x.box),p.ink))readings.push({raw:MangaLogic.assemble(good,alt),geometry:good.map(x=>x.box),engine:'Alternate OCR'})}catch(err){abortCheck(signal)}}
 for(const q of readings){q.confirmed=readings.some(other=>other!==q&&other.engine!==q.engine&&MangaLogic.sameReading(q.raw.text,other.raw.text));q.score=MangaLogic.recognitionScore(q.raw,s.source)+(q.confirmed?20:0)+(q.engine==='Manga OCR'?10:0)}
 for(const pick of readings.sort((a,b)=>b.score-a.score)){if(!MangaLogic.coversInk(pick.geometry,p.ink))continue;const candidate={...p,confirmed:pick.confirmed};if(await add(pick.raw,box,candidate,pick.geometry,true)){j.textDone++;break}}
 }
 const covered=new Set();
 // Recover small narration boxes with OCR-guided local shape searches, preserving the full-mask rules.
 j.guidedDetected=0;{const unassigned=lines.filter(l=>MangaLogic.accept(l,s.source,false)&&!MangaLogic.completedShape(l.box,prior)&&!allCandidates.some(p=>p.ink&&MangaLogic.belongsToBubble(l,p)));for(const win of MangaLogic.guidedWindows(unassigned,w,h,s.recovery?18:10)){abortCheck(signal);const [x,y,rr,bb]=win.box,ww=rr-x,hh=bb-y;const pixels=g.getImageData(x,y,ww,hh).data;for(const p of MangaLogic.boxes(pixels,ww,hh,218,true)){if(p.clipped||p.crop[0]<2||p.crop[1]<2||p.crop[2]>=ww-1||p.crop[3]>=hh-1)continue;const move=b=>[b[0]+x,b[1]+y,b[2]+x,b[3]+y];p.crop=move(p.crop);p.box=move(p.box);if(!MangaLogic.belongsToBubble(win.line,p)||allCandidates.some(q=>q.ink&&MangaLogic.iou(q.crop,p.crop)>.65))continue;p.ink=inkCrop(c,p);if(!p.ink)continue;allCandidates.push(p);j.guidedDetected++;if(j.guidedDetected>=18)break}if(j.guidedDetected>=18)break}}j.detected=allCandidates.length;
 // Rank after page OCR, before applying the expensive targeted OCR budget.
 for(const p of allCandidates){const hits=lines.filter(l=>inside(l.box,p.crop)&&(!p.ink||MangaLogic.overlapSmall(l.box,p.ink)>.30));p.textEvidence=(hits.some(l=>MangaLogic.accept(l,s.source,false))?30:hits.length?12:0)+(p.neuralTexts?.length?35:0)+(p.neuralRegion&&p.freeText?10:0)+(!p.neuralRegion&&p.neuralTexts?.length&&p.seed?28:0)}
 const plausible=allCandidates.filter(p=>(p.ink||p.textEvidence||p.neuralTexts?.length)&&!MangaLogic.completedShape(p.crop,prior)&&!reserved.some(b=>MangaLogic.overlapSmall(b,p.crop)>.75));candidates=MangaLogic.prioritizeCandidates(plausible,s.recovery?70:48);j.total=candidates.length;j.omitted=plausible.length-j.total;
 function usable(ls,uncertain=false){return ls.filter(l=>MangaLogic.accept(l,s.source,uncertain&&!!s.context))}
 function preferred(ls,verticalMode){const primary=usable(ls.filter(l=>l.vertical===verticalMode));const other=usable(ls.filter(l=>l.vertical!==verticalMode));return primary.length?primary:other}
 function tight(ls){return MangaLogic.padBox(MangaLogic.union(ls.map(l=>l.box)),w,h)}
 function groupScore(ls){const a=MangaLogic.assemble(ls,ls[0]?.vertical);return MangaLogic.accept(a,s.source,false)?a.confidence*Math.min(1,a.text.length/2):0}
 // Keep every detected bubble eligible for a targeted retry, even when the
 // full-bubble cleanup rejects its initial reading.
 const recoveryStart=performance.now();let extraPasses=0,missed=0,columnPasses=0,rowPasses=0;const unresolved=[],reflowTried=new Set();j.columnPasses=0;j.rowPasses=0;j.reflowPasses=0;j.lastPasses=0;
 const mappedLines=(data,mode,cb,b)=>readLines(data,mode,20).map(l=>({...l,box:l.box.map((v,i)=>i%2?b[1]+Math.max(0,Math.min(1,(v-16)/(cb.height-32)))*(b[3]-b[1]):b[0]+Math.max(0,Math.min(1,(v-16)/(cb.width-32)))*(b[2]-b[0]))}));
 function addReading(readings,data,ls,mode){const good=usable(ls,true);if(good.length){const raw=MangaLogic.assemble(good,mode);if(MangaLogic.accept(raw,s.source,!!s.context))readings.push({raw,ls:good})}
 // Only an aggregate whose actual lines are all accepted can claim their ink.
 if(ls.length&&good.length===ls.length&&MangaLogic.accept(data,s.source,!!s.context))readings.push({raw:{text:data.text,confidence:data.confidence},ls:good});
 }
 async function tryReflow(p,cols){if(!verticalFirst||s.source==='Korean'||!cols.length||cols.length>4||reflowTried.has(p)||j.reflowPasses>=(s.recovery?12:6)||performance.now()-start>69000)return false;const sheets=cols.map(col=>reflowColumn(c,col));if(sheets.some(x=>!x)||j.reflowPasses+sheets.length>(s.recovery?12:8))return false;reflowTried.add(p);const parts=[];
 for(const sheet of sheets){abortCheck(signal);if(performance.now()-start>70000)return false;j.reflowPasses++;j.stage='Reading upright characters';const then=performance.now(),raw=await recoveryOCR(sheet.canvas,false,7,signal);j.ocrMs+=performance.now()-then;
 const reading=MangaLogic.validReflowReading(raw,s.source,sheet.glyphs.length);if(!reading)return false;
 const ls=readLines(raw,false,20);if(!ls.length)return false;const u=MangaLogic.union(ls.map(a=>a.box));if(u[0]>sheet.cell*.65||u[2]<sheet.cell*(sheet.glyphs.length-.65)||u[1]>sheet.cell*.65||u[3]<sheet.cell*.35)return false;
 parts.push({...reading,box:MangaLogic.union(sheet.glyphs),glyphs:sheet.glyphs,vertical:true})}
 const inkBoxes=parts.flatMap(x=>x.glyphs);if(!MangaLogic.coversInk(inkBoxes,p.ink))return false;
 return add(MangaLogic.assemble(parts,true),MangaLogic.padBox(MangaLogic.union(inkBoxes),w,h),p,inkBoxes,true)
 }
 for(const p of candidates){abortCheck(signal);if(performance.now()-start>120000){j.omitted+=candidates.length-j.processed;j.partial=true;break}if(reserved.some(b=>MangaLogic.iou(b,p.crop)>.50)||MangaLogic.completedShape(p.ink||p.crop,prior)){j.processed++;continue}j.stage='Reading speech bubbles';const b=p.crop,ink=p.ink,target=ink&&MangaLogic.validOCRBox(ink)?MangaLogic.padBox(ink,w,h):b;let columns=[],rows=[];if(ink){const [x,y,r,t]=ink.map((v,i)=>i<2?Math.floor(v):Math.ceil(v));if(r>x&&t>y){const pix=g.getImageData(x,y,r-x,t-y).data;if(verticalFirst&&s.source!=='Korean')columns=MangaLogic.verticalColumns(pix,r-x,t-y).map(a=>[a[0]+x,a[1]+y,a[2]+x,a[3]+y]);rows=MangaLogic.horizontalRows(pix,r-x,t-y).map(a=>[a[0]+x,a[1]+y,a[2]+x,a[3]+y])}}const verticalMode=verticalFirst&&(!rows.length||columns.length>rows.length)&&(columns.length>0||(target[3]-target[1])>1.20*(target[2]-target[0]));const hits=lines.filter(l=>inside(l.box,b)&&!covered.has(l));let chosen=preferred(hits,verticalMode),done=false,readings=[];
 if(neural&&p.neuralTexts?.length&&ink&&s.source!=='Auto'&&performance.now()-start<90000&&j.neuralRead<(s.recovery?24:16)){j.neuralRead++;j.stage='Reading with local neural OCR';try{const nb=p.neuralRegion?p.crop:MangaLogic.union(p.neuralTexts);const rec=await bounded(MangaNeural.readRegion(c,nb,s.source,signal),17000,signal);abortCheck(signal);if(rec&&rec.confidence>=65){const geometry=rec.lines?.map(x=>x.box)||[nb];if(MangaLogic.coversInk(geometry,ink)&&await add(rec,tight(geometry.map(box=>({box}))),p,geometry,true))done=true}}catch(err){abortCheck(signal);j.warning='Neural OCR unavailable for region; retrying standard OCR.'}}
 const neuralHits=usable((neural?.lines||[]).filter(l=>MangaLogic.belongsToBubble(l,p)),true);if(!done&&neuralHits.length){const raw=MangaLogic.assemble(neuralHits,false);if(MangaLogic.accept(raw,s.source,!!s.context)){readings.push({raw,ls:neuralHits});if(groupScore(neuralHits)>=65&&ink&&MangaLogic.coversInk(neuralHits.map(l=>l.box),ink)){done=await add(raw,tight(neuralHits),p,neuralHits.map(l=>l.box),true)}}}
 if(!done&&columns.length===1&&groupScore(chosen)<80)done=await tryReflow(p,columns);
 if(!done&&chosen.length&&groupScore(chosen)>=55){const raw=MangaLogic.assemble(chosen,chosen[0].vertical);readings.push({raw,ls:chosen});if(!s.recovery&&(!ink||MangaLogic.coversInk(chosen.map(l=>l.box),ink)))done=await add(raw,tight(chosen),p,chosen.map(l=>l.box),true)}
 
 if(!done){const cb=crop(c,target,16,true);t=performance.now();const mode=verticalMode?5:(rows.length===1&&MangaLogic.coversInk(rows,ink)?7:6);const data=await recoveryOCR(cb,verticalMode,mode,signal);j.ocrMs+=performance.now()-t;addReading(readings,data,mappedLines(data,verticalMode,cb,target),verticalMode);
 for(const a of MangaLogic.chooseReading(readings,s.source,!!s.context)){if((!ink||MangaLogic.coversInk(a.ls.map(l=>l.box),ink))&&await add(a.raw,tight(a.ls),p,a.ls.map(l=>l.box),true)){done=true;break}}
 }
 // Try a second segmentation mode automatically on a limited number of missed bubbles.
 // Retry missed uses a larger budget. The original is never removed without usable OCR.
 if(!done&&extraPasses<(s.recovery?16:6)&&performance.now()-recoveryStart<(s.recovery?65000:38000)){
 extraPasses++;j.stage='Recovering missed dialogue';const alt=verticalFirst&&!verticalMode;const cb=crop(c,target,16,false);t=performance.now();const data=await recoveryOCR(cb,alt,alt?5:verticalFirst?6:11,signal);j.ocrMs+=performance.now()-t;addReading(readings,data,mappedLines(data,alt,cb,target),alt);
 for(const a of MangaLogic.chooseReading(readings,s.source,!!s.context)){if((!ink||MangaLogic.coversInk(a.ls.map(l=>l.box),ink))&&await add(a.raw,tight(a.ls),p,a.ls.map(l=>l.box),true)){done=true;break}}
 }
 if(!done&&columns.length)done=await tryReflow(p,columns);
 // When a multi-column bubble remains unresolved, read each column separately.
 // Require every column to be accepted; no guessing or masking unread columns.
 if(!done&&columns.length>=1&&columns.length<=7&&columnPasses+columns.length<=(s.recovery?24:12)&&performance.now()-recoveryStart<(s.recovery?65000:45000)){
  j.stage='Reading vertical columns';const parts=[];
  for(const col of columns){abortCheck(signal);if(performance.now()-recoveryStart>(s.recovery?65000:45000))break;const cb=crop(c,col,16,true);t=performance.now();columnPasses++;j.columnPasses=columnPasses;const data=await recoveryOCR(cb,true,5,signal);j.ocrMs+=performance.now()-t;const accepted=MangaLogic.accept(data,s.source,false);if(!accepted)break;parts.push({text:accepted.text,confidence:accepted.confidence,box:col,vertical:true})}
  if(parts.length===columns.length&&MangaLogic.coversInk(parts.map(x=>x.box),ink)){const raw=MangaLogic.assemble(parts,true);readings.push({raw,ls:parts});if(await add(raw,tight(parts),p,parts.map(x=>x.box),true))done=true}
 }
 // Recover each horizontal row, not just the first. The source order is top-to-bottom.
 if(!done&&!verticalMode&&rows.length>=2&&rows.length<=7&&rowPasses+rows.length<=(s.recovery?18:8)&&performance.now()-recoveryStart<(s.recovery?65000:45000)){
  j.stage='Reading complete dialogue';const parts=[];
  for(const row of rows){abortCheck(signal);if(performance.now()-recoveryStart>(s.recovery?65000:45000))break;const cb=crop(c,row,16,true);t=performance.now();rowPasses++;j.rowPasses=rowPasses;const data=await recoveryOCR(cb,false,7,signal);j.ocrMs+=performance.now()-t;const accepted=MangaLogic.accept(data,s.source,false);if(!accepted)break;parts.push({text:accepted.text,confidence:accepted.confidence,box:row,vertical:false})}
  if(parts.length===rows.length&&MangaLogic.coversInk(parts.map(x=>x.box),ink)){const raw=MangaLogic.assemble(parts,false);readings.push({raw,ls:parts});if(await add(raw,tight(parts),p,parts.map(x=>x.box),true))done=true}
 }
 // A known shape must pass its interior mask. Do not replace it with a fragment
 // simply because an OCR rectangle is easier to paint. Neural-only proposals
 // have no paper seed; leave them unresolved rather than erase unknown artwork.
 if(done)for(const line of hits)covered.add(line);if(!done){missed++;if(p.ink&&p.seed)unresolved.push({p,columns,rows,verticalMode})}j.processed++;j.missed=missed;
 }
 // Final targeted pass: only unresolved, independently ink-bearing bubbles.
 // Use a padded alternative crop and actual OCR boxes; never erase unread text.
 {await Promise.all(pending);const max=s.recovery?12:6;for(const item of unresolved.sort((a,b)=>MangaLogic.candidateScore(b.p)-MangaLogic.candidateScore(a.p))){abortCheck(signal);if(j.lastPasses>=max||performance.now()-start>71000)break;const {p,columns,verticalMode}=item;if(reserved.some(b=>MangaLogic.overlapSmall(b,p.crop)>.65))continue;let done=await tryReflow(p,columns);if(!done){j.lastPasses++;j.stage='Recovering remaining bubbles';const box=MangaLogic.padBox(MangaLogic.padBox(p.ink,w,h),w,h),cb=crop(c,box,16,false);t=performance.now();const data=await recoveryOCR(cb,verticalMode,verticalMode?5:6,signal);j.ocrMs+=performance.now()-t;const readings=[];addReading(readings,data,mappedLines(data,verticalMode,cb,box),verticalMode);
 for(const a of MangaLogic.chooseReading(readings,s.source,!!s.context)){if(MangaLogic.coversInk(a.ls.map(l=>l.box),p.ink)&&await add(a.raw,tight(a.ls),p,a.ls.map(l=>l.box),true)){done=true;break}}}
 if(done){missed=Math.max(0,missed-1);j.missed=missed}
 }}
 // Recover missed lines, including bubbles connected to a page border.
 j.stage='Checking missed text';
 const leftovers=usable(lines.filter(l=>!covered.has(l)&&!allCandidates.some(p=>(p.ink||p.neuralTexts?.length)&&MangaLogic.belongsToBubble(l,p))),false).sort((a,b)=>b.confidence-a.confidence);
 for(const l of leftovers){abortCheck(signal);if(covered.has(l)||reserved.some(b=>MangaLogic.overlapSmall(b,l.box)>.65))continue;
 const group=leftovers.filter(x=>x.block===l.block&&x.vertical===l.vertical&&!covered.has(x)&&!reserved.some(b=>MangaLogic.overlapSmall(b,x.box)>.65));
 const nearby=group.filter(x=>{const a=l.box,b=x.box;const gapX=Math.max(0,Math.max(a[0],b[0])-Math.min(a[2],b[2])),gapY=Math.max(0,Math.max(a[1],b[1])-Math.min(a[3],b[3]));return gapX<=Math.max(12,Math.min(a[2]-a[0],b[2]-b[0])*.9)&&gapY<=Math.max(12,Math.min(a[3]-a[1],b[3]-b[1])*.6)});
 const selected=nearby.length?nearby:[l];const raw=MangaLogic.assemble(selected,l.vertical);if(!MangaLogic.allowLooseReading(raw,s.source,!!s.selected))continue;const ink=MangaLogic.union(selected.map(x=>x.box));if(await add(raw,tight(selected),{crop:ink,ink,textFirst:true},selected.map(x=>x.box),true)){j.looseRecovered++;for(const x of selected)covered.add(x);}
 }
 if(!reserved.length&&s.selected&&!allCandidates.length){const b=[0,0,w,h],v=verticalFirst&&h>w*1.1;t=performance.now();const data=await recoveryOCR(crop(c,b),v,v?5:6,signal);j.ocrMs+=performance.now()-t;await add(data,b)}
 j.stage='Finishing translations';await Promise.all(pending);abortCheck(signal);j.skipped=skipped;j.missed=missed;
 // Optional local contextual pass. Only accept a complete, correctly indexed response.
 // Do not invent translations for unreadable original text.
 if(s.context){j.stage='Checking nearby dialogue';const groups=MangaLogic.contextGroups(j.regions);const until=performance.now()+12000;for(const group of groups.slice(0,6)){abortCheck(signal);const remaining=until-performance.now();if(remaining<500)break;try{const model=translators[group[0].pair];if(!model)continue;const result=await bounded(model.translate(MangaLogic.contextInput(group),{signal}),Math.min(remaining,6000),signal);const texts=MangaLogic.contextOutput(result,group);if(texts)for(let i=0;i<texts.length;i++){const revised=MangaLogic.polishEnglish(texts[i],group[i].source);if(revised!==group[i].translation&&MangaLogic.reviewWarnings(group[i].translation,group[i].source,group[i].pair).length>0&&!MangaLogic.reviewWarnings(revised,group[i].source,group[i].pair).length){group[i].semanticWarnings=[];group[i].directTranslation=group[i].translation;group[i].translation=revised;group[i].contextual=true;group[i].uncertain=!!group[i].ocrDisagreement||group[i].confidence<78}}}catch(err){if(signal.aborted)throw err;break}}}

 }finally{await Promise.allSettled(pending);j.elapsedMs=performance.now()-start}
}

// The offscreen document owns deadlines and cancellation. The dedicated worker
// owns pixels, OCR and child inference workers and can be terminated as one unit.
let current = null;
self.onmessage = async ({data}) => {
  if (data.type !== 'run' || current) return;
  const {id, settings, image} = data;
  const j = {controller:new AbortController(), regions:[], stage:'Opening the page image', processed:0, total:0, ocrMs:0, translationMs:0};
  current = j;
  const signatures = [];
  function publish(state='running', error) {
    const changes=[];
    j.regions.forEach((region,index)=>{
      const signature=JSON.stringify([region.translation,region.uncertain,region.contextual,region.semanticWarnings]);
      if (signatures[index] === signature) return;
      signatures[index]=signature;
      changes.push({index, region});
    });
    const {controller,regions,...progress}=j;
    self.postMessage({id,state,error,progress,changes});
  }
  const heartbeat=setInterval(publish,350);
  try {
    standardOnly=!!settings.standardOnly;
    if(standardOnly)scalarOCR=true;
    if(standardOnly) MangaNeural.disable();
    else MangaNeural.enable();
    await prepare(settings.source);
    await process(image,settings,j);
    publish('done');
  } catch(error) {
    publish('error',error.message||String(error));
  } finally {
    clearInterval(heartbeat);
    current=null;
  }
};
