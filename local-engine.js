'use strict';
const jobs=new Map(),cache=new Map(),texts=new Map(),pageOCR=new Map();
const PROFILES={Auto:{h:['jpn','kor','chi_sim','chi_tra'],v:['jpn_vert','chi_sim_vert','chi_tra_vert'],pairs:['ja','ko','zh']},Japanese:{h:['jpn'],v:['jpn_vert'],pairs:['ja']},Korean:{h:['kor'],v:null,pairs:['ko']},Chinese:{h:['chi_sim','chi_tra'],v:['chi_sim_vert','chi_tra_vert'],pairs:['zh']},'Traditional Chinese':{h:['chi_tra'],v:['chi_tra_vert'],pairs:['zh-Hant']}};
let profile=null,translators={},horizontal=null,vertical=null,preparing=null;
const asset=p=>chrome.runtime.getURL(p);
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function abortCheck(signal){if(signal?.aborted)throw new DOMException('Stopped','AbortError')}
function bounded(p,ms,signal){return new Promise((resolve,reject)=>{let settled=false;const done=(fn,v)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);fn(v)};const abort=()=>done(reject,new DOMException('Stopped','AbortError'));const timer=setTimeout(()=>done(reject,new Error('Local operation timed out. Try a smaller region.')),ms);signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();Promise.resolve(p).then(x=>done(resolve,x),e=>done(reject,e))})}
async function loadImage(b64){if(typeof b64!=='string'||b64.length>12000000||!/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(b64))throw Error('Invalid image crop.');return bounded(new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>{if(!im.width||!im.height||im.width*im.height>12000000)reject(Error('Image exceeds size limit.'));else resolve(im)};im.onerror=()=>reject(Error('Could not read image.'));im.src='data:image/png;base64,'+b64}),8000)}
async function recycle(){const workers=[horizontal,vertical];horizontal=vertical=null;for(const w of workers)try{await bounded(w?.terminate(),3000)}catch{}}
async function prepare(source){if(benchmarkBusy)return {ready:false,error:'A benchmark is running.'};if(!PROFILES[source])throw Error('Choose a supported language.');if(profile===source&&Object.keys(translators).length)return {ready:true};if(preparing)return {ready:false,error:'Language setup is already running.'};if([...jobs.values()].some(j=>j.inflight))return {ready:false,error:'Stop the current page before changing language.'};if(!globalThis.Tesseract?.createWorker)return {ready:false,error:'OCR runtime failed to load.'};if(!globalThis.Translator?.create)return {ready:false,error:'Chrome built-in text translation is unavailable in this browser.'};preparing=(async()=>{const pairs=PROFILES[source].pairs;for(const pair of pairs){const status=await Translator.availability({sourceLanguage:pair,targetLanguage:'en'});if(status==='unavailable')return {ready:false,error:'Chrome does not support this language on your device.'};if(status!=='available')return {ready:false,setup:true}}const next={};try{for(const pair of pairs)next[pair]=await bounded(Translator.create({sourceLanguage:pair,targetLanguage:'en'}),25000);await recycle();for(const t of Object.values(translators))try{t.destroy()}catch{};translators=next;profile=source;cache.clear();texts.clear();pageOCR.clear();return {ready:true}}catch(e){for(const t of Object.values(next))try{t.destroy()}catch{};return {ready:false,error:e.message,setup:e.name==='NotAllowedError'}}})();try{return await preparing}finally{preparing=null}}
async function getWorker(isVertical,signal){let worker=isVertical?vertical:horizontal;if(worker)return worker;const codes=isVertical?PROFILES[profile].v:PROFILES[profile].h;if(!codes)return getWorker(false,signal);const pending=Tesseract.createWorker(codes,1,{workerPath:asset('vendor/worker.min.js'),corePath:asset('vendor/core/'),langPath:asset('vendor/lang/'),workerBlobURL:false,gzip:false,legacyCore:false,legacyLang:false,errorHandler:err=>console.warn('OCR worker:',err)});try{worker=await bounded(pending,45000,signal);abortCheck(signal);if(isVertical)vertical=worker;else horizontal=worker;return worker}catch(e){pending.then(w=>w.terminate()).catch(()=>{});throw e}}
async function ocr(c,verticalMode,psm,signal){abortCheck(signal);if(!c||c.width<12||c.height<12)return {text:'',confidence:0,blocks:[]};const w=await getWorker(verticalMode,signal);try{await bounded(w.setParameters({tessedit_pageseg_mode:String(psm),user_defined_dpi:'150'}),5000,signal);abortCheck(signal);const data=c.toDataURL('image/png').split(',')[1];const bytes=Uint8Array.from(atob(data),x=>x.charCodeAt(0));abortCheck(signal);const r=await bounded(w.recognize(bytes,{}, {text:true,blocks:true}),30000,signal);abortCheck(signal);return r.data}catch(e){await recycle();abortCheck(signal);if(/image too small to scale|min width of 3/i.test(e?.message||String(e)))return {text:'',confidence:0,blocks:[]};throw e}}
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
function patch(c,b,manual=false){const [x,y,r,t]=b,w=r-x,h=t-y;if(w<12||h<12||w*h>c.width*c.height*(manual?1:.23))return null;const s=Math.min(1,420/Math.max(w,h)),out=canvas(Math.max(1,Math.round(w*s)),Math.max(1,Math.round(h*s))),g=out.getContext('2d',{willReadFrequently:true});g.drawImage(c,x,y,w,h,0,0,out.width,out.height);const px=g.getImageData(0,0,out.width,out.height),clean=MangaLogic.safePatch(px.data,out.width,out.height);if(!clean)return null;px.data.set(clean);g.putImageData(px,0,0);const url=out.toDataURL('image/webp',.88);return url.startsWith('data:image/webp;base64,')?url.split(',')[1]:null}
function inkCrop(c,p){const [x,y,r,b]=p.crop,w=r-x,h=b-y;try{const data=c.getContext('2d',{willReadFrequently:true}).getImageData(x,y,w,h).data;const a=MangaLogic.interiorInk(data,w,h,p.seed,p.maskThreshold||195);return a?[x+a[0],y+a[1],x+a[2],y+a[3]]:null}catch{return null}}
function fullBubble(c,candidate,inkBoxes){
 if(!candidate?.seed||!inkBoxes?.length)return null;const [x,y,r,b]=candidate.crop,w=r-x,h=b-y;if(w<18||h<18||w*h>c.width*c.height*(candidate.clipped?.82:.55))return null;
 const px=c.getContext('2d',{willReadFrequently:true}).getImageData(x,y,w,h);
 const local=inkBoxes.map(v=>[v[0]-x,v[1]-y,v[2]-x,v[3]-y]);const mask=MangaLogic.balloonMask(px.data,w,h,candidate.seed,local,candidate.maskThreshold||195);if(!mask)return null;
 const out=canvas(w,h),g=out.getContext('2d'),im=g.createImageData(w,h);im.data.set(mask.pixels);g.putImageData(im,0,0);const url=out.toDataURL('image/png').split(',')[1];if(!url||url.length>120000)return null;
 return {clean_patch:url,patch_type:'png',text_box:mask.rect.map((v,i)=>Math.round(v*1000/(i%2?h:w))),box:candidate.crop,full_bubble:true}
}
async function translated(text,pair,signal){const k=pair+'\0'+text;if(texts.has(k)){const v=texts.get(k);texts.delete(k);texts.set(k,v);return v}const translator=translators[pair];if(!translator)throw Error('Selected language pack is not prepared.');const r=await bounded(translator.translate(text,{signal}),20000,signal);if(MangaLogic.validTranslation(r)){texts.set(k,r.trim());while(texts.size>512)texts.delete(texts.keys().next().value)}return r}
async function pageLines(c,verticalMode,signal,key){const id=key+'|'+(verticalMode?'v':'h');if(pageOCR.has(id)){const cached=pageOCR.get(id);pageOCR.delete(id);pageOCR.set(id,cached);return cached}
const data=await ocr(c,verticalMode,11,signal);abortCheck(signal);const lines=readLines(data,verticalMode).slice(0,300);const groups=new Map();const compact=lines.map(l=>{if(!groups.has(l.block))groups.set(l.block,groups.size+1);return {...l,block:groups.get(l.block)+(verticalMode?1000:0)}});if(compact.length){pageOCR.set(id,compact);while(pageOCR.size>12)pageOCR.delete(pageOCR.keys().next().value)}return compact}
const corpusLoads=new Map();
async function loadCorpus(pair){const lang=pair==='zh-Hant'?'zh':pair;if(!['ja','ko','zh'].includes(lang))return 0;
 if(!corpusLoads.has(lang)){corpusLoads.set(lang,(async()=>{try{const response=await fetch(chrome.runtime.getURL('corpus/'+lang+'.json'));if(!response.ok)return 0;const raw=await response.text();if(raw.length>70000000)return 0;return MangaLogic.registerCorpus(lang,JSON.parse(raw))}catch{return 0}})())}return corpusLoads.get(lang)}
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
 const expected=vertical?MangaLogic.selectionGlyphCount(data,tw,th):0,readings=[],seen=new Set();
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
 const translateReading=async(item)=>{const {a,geometry,engine}=item;abortCheck(signal);if(performance.now()-start>105000)return null;try{await loadCorpus(a.pair);const learned=MangaLogic.lookupPhrase(a.pair,a.text,s.corrections);let tr=learned?.text||await translated(a.text,a.pair,signal);if(!MangaLogic.validTranslation(tr))return null;let english=learned?.kind==='correction'?tr.trim():MangaLogic.polishEnglish(tr,a.text),issues=learned?.kind==='correction'?[]:MangaLogic.qualityWarnings(english,a.text);
 if(issues.length&&!learned){const variant=MangaLogic.sourceVariant(a.text,a.pair);if(variant!==a.text&&performance.now()-start<90000){const alt=MangaLogic.polishEnglish(await translated(variant,a.pair,signal),a.text);if(MangaLogic.validTranslation(alt)&&MangaLogic.qualityWarnings(alt,a.text).length<issues.length){english=alt;issues=MangaLogic.qualityWarnings(alt,a.text)}}}
 return {a,geometry,engine,english,issues,learned}
 }catch(err){abortCheck(signal);j.warning='Could not translate one recognised reading.';return null}};
 let chosen=null,uncertain=null;
 j.stage='Reading selected text';
 if(typeof MangaNeural!=='undefined'&&s.source!=='Auto'){j.neuralRead++;try{const rec=await bounded(MangaNeural.readRegion(c,target,s.source,signal),23000,signal);if(rec&&rec.confidence>=65)addReading(rec,rec.lines?.map(x=>x.box)||[],rec.engine||'Neural OCR',12)}catch(err){abortCheck(signal);j.warning='Specialist OCR unavailable for this selection.'}}
 // Always verify a selected text block with a second independent reading when
 // time permits. Try alternate orientation and contrast if the first is weak.
 await runOCR(vertical,vertical?5:6,true);
 if(!readings.length||Math.max(...readings.map(x=>x.score))<100)await runOCR(false,6,false);
 if(profileVertical&&(!vertical||!readings.length))await runOCR(true,5,false);
 // Light lettering on dark artwork can require inverted contrast.
 if(!readings.length){let dark=0;for(let i=0;i<data.length;i+=4)if(Math.max(data[i],data[i+1],data[i+2])<110)dark++;if(dark/(tw*th)>.35)await runOCR(vertical,vertical?5:6,true,true)}
 if(vertical&&cols.length&&cols.length<=4&&performance.now()-start<72000&&(!readings.length||Math.max(...readings.map(x=>x.score))<105)){const parts=[];for(const col of cols){abortCheck(signal);const absolute=[col[0]+target[0],col[1]+target[1],col[2]+target[0],col[3]+target[1]],sheet=reflowColumn(c,absolute);if(!sheet)break;try{const raw=await ocr(sheet.canvas,false,7,signal),rec=MangaLogic.validReflowReading(raw,s.source,sheet.glyphs.length);if(!rec)break;parts.push({...rec,box:absolute,glyphs:sheet.glyphs})}catch(err){abortCheck(signal);break}if(performance.now()-start>85000)break}if(parts.length===cols.length)addReading(MangaLogic.assemble(parts,true),parts.flatMap(x=>x.glyphs),'Upright character OCR',8)}
 j.stage='Translating selected text';for(const item of readings.sort((a,b)=>b.score-a.score).slice(0,4)){const result=await translateReading(item);if(!result)continue;if(!result.issues.length){chosen=result;break}j.qualityRejected++;if(!uncertain||result.issues.length<uncertain.issues.length)uncertain=result}
 // Unlike the automatic path, a valid but questionable translation explicitly
 // requested by the reader is shown as uncertain, not silently suppressed.
 chosen=chosen||uncertain;if(!chosen){j.warning='No reliable text recognised. Select one text block more tightly.';j.processed=1;return}
 const {a,geometry,engine,english,issues,learned}=chosen;
 let output=geometry.length&&shape?fullBubble(c,shape,geometry):null;
 if(!output){
  // Preserve the original bubble outline where possible. Use the entire selected
  // block only if the user selected plain text or a complex-art text region.
  let b=shape?MangaLogic.padBox(shape.ink,w,h):whole;
  let clean=patch(c,b,true),kind='webp',plate=false;
  if(!clean){const [x,y,r,z]=b,ww=r-x,hh=z-y;const s=Math.min(1,420/Math.max(ww,hh)),out=canvas(Math.max(1,Math.round(ww*s)),Math.max(1,Math.round(hh*s))),og=out.getContext('2d');og.fillStyle='#fff';og.fillRect(0,0,out.width,out.height);clean=out.toDataURL('image/png').split(',')[1];kind='png';plate=true}
  if(!clean||clean.length>120000){j.warning='Could not place the selected translation.';return}
  output={box:b,clean_patch:clean,patch_type:kind,full_bubble:false,manualPlate:plate};
 }
 const norm=b=>b.map((v,i)=>Math.max(0,Math.min(1000,Math.round(v*1000/(i%2?h:w)))));
 j.regions.push({...output,box:norm(output.box),source:a.text,translation:english,uncertain:a.uncertain||issues.length>0,semanticWarnings:learned?.kind==='correction'?[]:MangaLogic.semanticWarnings(english,a.text),pair:a.pair,confidence:a.confidence,learned:learned?.kind||null,sourceIds:learned?.sourceIds||null,ink:'#111111',selectedEngine:engine});j.processed=1;j.missed=0;j.warning=issues.length?'Translation may be uncertain.':'';
}

async function process(image,s,j){const signal=j.controller.signal;const start=performance.now();const im=await loadImage(image);abortCheck(signal);const scale=Math.min(1,1800/Math.max(im.width,im.height)),c=canvas(Math.round(im.width*scale),Math.round(im.height*scale)),g=c.getContext('2d',{willReadFrequently:true});g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height);const w=c.width,h=c.height;
 if(s.selected){try{await processSelected(c,s,j,start)}finally{j.elapsedMs=performance.now()-start}return}
 j.stage='Locating dialogue';const pagePixels=g.getImageData(0,0,w,h).data;let candidates=MangaLogic.boxes(pagePixels,w,h);
 // Alternate brightness threshold finds dim/antialiased bubbles missed by the
 // first pass. Do not duplicate an already identified shape.
 {const more=[...MangaLogic.boxes(pagePixels,w,h,205,true),...MangaLogic.boxes(pagePixels,w,h,235,true)];let added=0;for(const p of more){if(added>=50||candidates.some(q=>q.maskThreshold===p.maskThreshold&&(MangaLogic.iou(p.crop,q.crop)>.55||MangaLogic.overlapSmall(p.crop,q.crop)>.90)))continue;candidates.push(p);added++}j.extraDetected=added}
 let neural=null;try{if(typeof MangaNeural!=='undefined'){j.stage='Checking local neural detector';neural=await bounded(MangaNeural.scan(c,s.source,signal),26000,signal)}}catch(err){abortCheck(signal);MangaNeural.disable();j.warning='Optional neural model unavailable; using standard OCR.'}
 if(neural){j.neural=true;if(s.benchmark)j.benchmarkDetections=[...neural.texts,...neural.free].map(v=>({label:v.label,score:v.score,box:v.box.map((x,i)=>Math.max(0,Math.min(1000,Math.round(x*1000/(i%2?h:w)))))}));j.neuralFree=neural.free.length;j.neuralRead=0;j.artRestored=0;for(const p of candidates)p.neuralTexts=neural.texts.filter(t=>MangaLogic.belongsToBubble(t,p)).map(t=>t.box);
 for(const b of neural.bubbles){const box=b.box,items=neural.texts.filter(t=>MangaLogic.overlapSmall(t.box,box)>.80&&inside(t.box,box));if(!items.length||candidates.some(p=>MangaLogic.iou(p.crop,box)>.40||MangaLogic.overlapSmall(p.crop,box)>.86))continue;candidates.push({crop:box,box,seed:null,neuralOnly:true,neuralTexts:items.map(t=>t.box)})}
 for(const item of [...neural.texts,...neural.free]){const box=item.box;if(candidates.some(p=>p.neuralRegion&&p.freeText===(item.label===2)&&MangaLogic.iou(p.crop,box)>.70))continue;candidates.push({crop:box,box,seed:null,neuralOnly:true,neuralTexts:[box],neuralRegion:true,freeText:item.label===2,detectorScore:item.score})}candidates.sort((a,b)=>a.crop[1]-b.crop[1]||a.crop[0]-b.crop[0]);}
 // Assess independent enclosed ink before limiting the expensive OCR queue.
 j.detected=candidates.length;for(const p of candidates){abortCheck(signal);p.ink=inkCrop(c,p)||(p.neuralOnly&&p.neuralTexts?.length?MangaLogic.union(p.neuralTexts):null)}
 const allCandidates=candidates;const prior=(s.priorBoxes||[]).map(b=>b.map((v,i)=>v*(i%2?h:w)/1000));j.detectMs=performance.now()-start;j.total=candidates.length;j.omitted=0;j.qualityRejected=0;j.proofread=0;j.ocrRejected=0;j.looseRecovered=0;
 const norm=b=>b.map((x,i)=>Math.max(0,Math.min(1000,Math.round(x*1000/(i%2?h:w)))));
 const pending=new Set(),reserved=[],failedQuality=new Set();let skipped=0;
 // Evaluate translated text before committing an overlay, so rejected readings
 // remain eligible for alternate OCR. No remote grammar or language service.
 const add=async(raw,box,candidate=null,inkBoxes=[],requireFull=false)=>{
 const recognized=MangaLogic.accept(raw,s.source,!!s.context);if(!recognized){skipped++;j.ocrRejected++;return false}if(reserved.some(b=>MangaLogic.overlapSmall(b,box)>.65)||MangaLogic.completedShape(box,prior))return false;
 const rejectionKey=(candidate?.crop||box).join(',')+'|'+recognized.pair+'|'+recognized.text;if(failedQuality.has(rejectionKey))return false;
 let shape=fullBubble(c,candidate,inkBoxes);if(!shape&&candidate?.neuralRegion&&recognized.confidence>=65&&MangaLogic.coversInk(inkBoxes,candidate.crop)){const exact=candidate.crop,cleaned=patch(c,exact,false);if(cleaned)shape={clean_patch:cleaned,patch_type:'webp',box:exact,full_bubble:false};else if(candidate.freeText&&candidate.detectorScore>=.60&&recognized.confidence>=80&&neural?.lama&&j.artRestored<3&&performance.now()-start<62000){try{const restored=await bounded(MangaNeural.restore(c,exact,signal),12000,signal);if(restored&&restored.length<=120000){shape={clean_patch:restored,patch_type:'webp',box:exact,full_bubble:false};j.artRestored++}}catch(err){abortCheck(signal);j.warning='Artwork restoration unavailable; original preserved.'}}}if(!shape&&requireFull)return false;if(!shape){const cleaned=patch(c,box,!!s.manual);if(!cleaned){skipped++;return false}shape={clean_patch:cleaned,patch_type:'webp',box,full_bubble:false}}
 box=shape.box;if(reserved.some(b=>MangaLogic.overlapSmall(b,box)>.65)||MangaLogic.completedShape(box,prior))return false;const t0=performance.now();
 try{if(recognized.confidence>=50)await loadCorpus(recognized.pair);abortCheck(signal);
 const learned=recognized.confidence>=50?MangaLogic.lookupPhrase(recognized.pair,recognized.text,s.corrections):null;
 let tr=learned?.text||await translated(recognized.text,recognized.pair,signal);abortCheck(signal);
 if(!MangaLogic.validTranslation(tr)){skipped++;failedQuality.add(rejectionKey);return false}
 // Preserve explicit user corrections exactly. Other output gets conservative grammar repair.
 let english=learned?.kind==='correction'?tr.trim():MangaLogic.polishEnglish(tr,recognized.text);
 if(english!==MangaLogic.formatEnglish(tr,recognized.text)&&learned?.kind!=='correction')j.proofread++;
 let issues=learned?.kind==='correction'?[]:MangaLogic.qualityWarnings(english,recognized.text);
 if(issues.length&&!learned){
  const variant=MangaLogic.sourceVariant(recognized.text,recognized.pair);
  if(variant!==recognized.text&&performance.now()-start<73000){
   j.stage='Checking translation quality';try{const alt=await translated(variant,recognized.pair,signal);const polished=MangaLogic.polishEnglish(alt,recognized.text);const nextIssues=MangaLogic.qualityWarnings(polished,recognized.text);if(nextIssues.length<issues.length){english=polished;issues=nextIssues;j.proofread++}}catch(err){abortCheck(signal)}
  }
 }
 if(issues.length&&MangaLogic.translationIssues(english,recognized.text).length){j.qualityRejected++;failedQuality.add(rejectionKey);return false}
 const b=norm(box);if(j.regions.some(v=>MangaLogic.iou(v.box,b)>.45))return false;reserved.push(box);
 j.regions.push({box:b,source:recognized.text,translation:english,uncertain:recognized.uncertain||issues.length>0,semanticWarnings:learned?.kind==='correction'?[]:MangaLogic.semanticWarnings(english,recognized.text),pair:recognized.pair,confidence:recognized.confidence,clean_patch:shape.clean_patch,patch_type:shape.patch_type,text_box:shape.text_box,full_bubble:shape.full_bubble,learned:learned?.kind||null,sourceIds:learned?.sourceIds||null,ink:'#111111'});return true
 }catch(err){abortCheck(signal);skipped++;j.warning=err.message;return false}finally{j.translationMs+=performance.now()-t0}
 };
 try{
 // Page-level OCR in both orientations, then targeted recovery.
 const verticalFirst=!!PROFILES[profile].v;let t=performance.now(),lines=[];
 j.stage='Reading page text';
 if(verticalFirst){lines=[...await pageLines(c,true,signal,s.pageKey)];j.ocrMs+=performance.now()-t}
 // Always use horizontal page OCR as well as vertical OCR where supported.
 {t=performance.now();lines.push(...await pageLines(c,false,signal,s.pageKey));j.ocrMs+=performance.now()-t}abortCheck(signal);
 const covered=new Set();
 // Recover small narration boxes with OCR-guided local shape searches, preserving the full-mask rules.
 j.guidedDetected=0;{const unassigned=lines.filter(l=>MangaLogic.accept(l,s.source,false)&&!MangaLogic.completedShape(l.box,prior)&&!allCandidates.some(p=>p.ink&&MangaLogic.belongsToBubble(l,p)));for(const win of MangaLogic.guidedWindows(unassigned,w,h,s.recovery?18:10)){abortCheck(signal);const [x,y,rr,bb]=win.box,ww=rr-x,hh=bb-y;const pixels=g.getImageData(x,y,ww,hh).data;for(const p of MangaLogic.boxes(pixels,ww,hh,218,true)){if(p.clipped||p.crop[0]<2||p.crop[1]<2||p.crop[2]>=ww-1||p.crop[3]>=hh-1)continue;const move=b=>[b[0]+x,b[1]+y,b[2]+x,b[3]+y];p.crop=move(p.crop);p.box=move(p.box);if(!MangaLogic.belongsToBubble(win.line,p)||allCandidates.some(q=>q.ink&&MangaLogic.iou(q.crop,p.crop)>.65))continue;p.ink=inkCrop(c,p);if(!p.ink)continue;allCandidates.push(p);j.guidedDetected++;if(j.guidedDetected>=18)break}if(j.guidedDetected>=18)break}}j.detected=allCandidates.length;
 // Rank after page OCR, before applying the expensive targeted OCR budget.
 for(const p of allCandidates){const hits=lines.filter(l=>inside(l.box,p.crop)&&(!p.ink||MangaLogic.overlapSmall(l.box,p.ink)>.30));p.textEvidence=(hits.some(l=>MangaLogic.accept(l,s.source,false))?30:hits.length?12:0)+(p.neuralTexts?.length?35:0)+(p.neuralRegion&&p.freeText?10:0)+(!p.neuralRegion&&p.neuralTexts?.length&&p.seed?28:0)}
 const plausible=allCandidates.filter(p=>(p.ink||p.textEvidence||p.neuralTexts?.length)&&!MangaLogic.completedShape(p.crop,prior));candidates=MangaLogic.prioritizeCandidates(plausible,s.recovery?70:48);j.total=candidates.length;j.omitted=plausible.length-j.total;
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
 for(const sheet of sheets){abortCheck(signal);if(performance.now()-start>70000)return false;j.reflowPasses++;j.stage='Reading upright characters';const then=performance.now(),raw=await ocr(sheet.canvas,false,7,signal);j.ocrMs+=performance.now()-then;
 const reading=MangaLogic.validReflowReading(raw,s.source,sheet.glyphs.length);if(!reading)return false;
 const ls=readLines(raw,false,20);if(!ls.length)return false;const u=MangaLogic.union(ls.map(a=>a.box));if(u[0]>sheet.cell*.65||u[2]<sheet.cell*(sheet.glyphs.length-.65)||u[1]>sheet.cell*.65||u[3]<sheet.cell*.35)return false;
 parts.push({...reading,box:MangaLogic.union(sheet.glyphs),glyphs:sheet.glyphs,vertical:true})}
 const inkBoxes=parts.flatMap(x=>x.glyphs);if(!MangaLogic.coversInk(inkBoxes,p.ink))return false;
 return add(MangaLogic.assemble(parts,true),MangaLogic.padBox(MangaLogic.union(inkBoxes),w,h),p,inkBoxes,true)
 }
 for(const p of candidates){abortCheck(signal);if(performance.now()-start>74000){j.omitted+=candidates.length-j.processed;j.partial=true;break}if(reserved.some(b=>MangaLogic.iou(b,p.crop)>.50)){j.processed++;continue}j.stage='Reading speech bubbles';const b=p.crop,ink=p.ink,target=ink&&MangaLogic.validOCRBox(ink)?MangaLogic.padBox(ink,w,h):b;let columns=[],rows=[];if(ink){const [x,y,r,t]=ink.map((v,i)=>i<2?Math.floor(v):Math.ceil(v));if(r>x&&t>y){const pix=g.getImageData(x,y,r-x,t-y).data;if(verticalFirst&&s.source!=='Korean')columns=MangaLogic.verticalColumns(pix,r-x,t-y).map(a=>[a[0]+x,a[1]+y,a[2]+x,a[3]+y]);rows=MangaLogic.horizontalRows(pix,r-x,t-y).map(a=>[a[0]+x,a[1]+y,a[2]+x,a[3]+y])}}const verticalMode=verticalFirst&&(!rows.length||columns.length>rows.length)&&(columns.length>0||(target[3]-target[1])>1.20*(target[2]-target[0]));const hits=lines.filter(l=>inside(l.box,b)&&!covered.has(l));let chosen=preferred(hits,verticalMode),done=false,readings=[];
 if(neural&&p.neuralTexts?.length&&ink&&s.source!=='Auto'&&performance.now()-start<60000&&j.neuralRead<(s.recovery?24:16)){j.neuralRead++;j.stage='Reading with local neural OCR';try{const nb=p.neuralRegion?p.crop:MangaLogic.union(p.neuralTexts);const rec=await bounded(MangaNeural.readRegion(c,nb,s.source,signal),17000,signal);abortCheck(signal);if(rec&&rec.confidence>=65){const geometry=rec.lines?.map(x=>x.box)||[nb];if(MangaLogic.coversInk(geometry,ink)&&await add(rec,tight(geometry.map(box=>({box}))),p,geometry,true))done=true}}catch(err){abortCheck(signal);j.warning='Neural OCR unavailable for region; retrying standard OCR.'}}
 const neuralHits=usable((neural?.lines||[]).filter(l=>MangaLogic.belongsToBubble(l,p)),true);if(!done&&neuralHits.length){const raw=MangaLogic.assemble(neuralHits,false);if(MangaLogic.accept(raw,s.source,!!s.context)){readings.push({raw,ls:neuralHits});if(groupScore(neuralHits)>=65&&ink&&MangaLogic.coversInk(neuralHits.map(l=>l.box),ink)){done=await add(raw,tight(neuralHits),p,neuralHits.map(l=>l.box),true)}}}
 if(!done&&columns.length===1&&groupScore(chosen)<80)done=await tryReflow(p,columns);
 if(!done&&chosen.length&&groupScore(chosen)>=55){const raw=MangaLogic.assemble(chosen,chosen[0].vertical);readings.push({raw,ls:chosen});if(!s.recovery&&(!ink||MangaLogic.coversInk(chosen.map(l=>l.box),ink)))done=await add(raw,tight(chosen),p,chosen.map(l=>l.box),true)}
 
 if(!done){const cb=crop(c,target,16,true);t=performance.now();const mode=verticalMode?5:(rows.length===1&&MangaLogic.coversInk(rows,ink)?7:6);const data=await ocr(cb,verticalMode,mode,signal);j.ocrMs+=performance.now()-t;addReading(readings,data,mappedLines(data,verticalMode,cb,target),verticalMode);
 for(const a of MangaLogic.chooseReading(readings,s.source,!!s.context)){if((!ink||MangaLogic.coversInk(a.ls.map(l=>l.box),ink))&&await add(a.raw,tight(a.ls),p,a.ls.map(l=>l.box),true)){done=true;break}}
 }
 // Try a second segmentation mode automatically on a limited number of missed bubbles.
 // Retry missed uses a larger budget. The original is never removed without usable OCR.
 if(!done&&extraPasses<(s.recovery?16:6)&&performance.now()-recoveryStart<(s.recovery?65000:38000)){
 extraPasses++;j.stage='Recovering missed dialogue';const alt=verticalFirst&&!verticalMode;const cb=crop(c,target,16,false);t=performance.now();const data=await ocr(cb,alt,alt?5:verticalFirst?6:11,signal);j.ocrMs+=performance.now()-t;addReading(readings,data,mappedLines(data,alt,cb,target),alt);
 for(const a of MangaLogic.chooseReading(readings,s.source,!!s.context)){if((!ink||MangaLogic.coversInk(a.ls.map(l=>l.box),ink))&&await add(a.raw,tight(a.ls),p,a.ls.map(l=>l.box),true)){done=true;break}}
 }
 if(!done&&columns.length)done=await tryReflow(p,columns);
 // When a multi-column bubble remains unresolved, read each column separately.
 // Require every column to be accepted; no guessing or masking unread columns.
 if(!done&&columns.length>=1&&columns.length<=7&&columnPasses+columns.length<=(s.recovery?24:12)&&performance.now()-recoveryStart<(s.recovery?65000:45000)){
  j.stage='Reading vertical columns';const parts=[];
  for(const col of columns){abortCheck(signal);if(performance.now()-recoveryStart>(s.recovery?65000:45000))break;const cb=crop(c,col,16,true);t=performance.now();columnPasses++;j.columnPasses=columnPasses;const data=await ocr(cb,true,5,signal);j.ocrMs+=performance.now()-t;const accepted=MangaLogic.accept(data,s.source,false);if(!accepted)break;parts.push({text:accepted.text,confidence:accepted.confidence,box:col,vertical:true})}
  if(parts.length===columns.length&&MangaLogic.coversInk(parts.map(x=>x.box),ink)){const raw=MangaLogic.assemble(parts,true);readings.push({raw,ls:parts});if(await add(raw,tight(parts),p,parts.map(x=>x.box),true))done=true}
 }
 // Recover each horizontal row, not just the first. The source order is top-to-bottom.
 if(!done&&!verticalMode&&rows.length>=2&&rows.length<=7&&rowPasses+rows.length<=(s.recovery?18:8)&&performance.now()-recoveryStart<(s.recovery?65000:45000)){
  j.stage='Reading complete dialogue';const parts=[];
  for(const row of rows){abortCheck(signal);if(performance.now()-recoveryStart>(s.recovery?65000:45000))break;const cb=crop(c,row,16,true);t=performance.now();rowPasses++;j.rowPasses=rowPasses;const data=await ocr(cb,false,7,signal);j.ocrMs+=performance.now()-t;const accepted=MangaLogic.accept(data,s.source,false);if(!accepted)break;parts.push({text:accepted.text,confidence:accepted.confidence,box:row,vertical:false})}
  if(parts.length===rows.length&&MangaLogic.coversInk(parts.map(x=>x.box),ink)){const raw=MangaLogic.assemble(parts,false);readings.push({raw,ls:parts});if(await add(raw,tight(parts),p,parts.map(x=>x.box),true))done=true}
 }
 // A known shape must pass its interior mask. Do not replace it with a fragment
 // simply because an OCR rectangle is easier to paint. Neural-only proposals
 // have no paper seed; leave them unresolved rather than erase unknown artwork.
 if(done||(!p.neuralRegion&&(p.ink||p.neuralTexts?.length)))for(const line of hits)covered.add(line);if(!done){missed++;if(p.ink&&p.seed)unresolved.push({p,columns,rows,verticalMode})}j.processed++;j.missed=missed;
 }
 // Final targeted pass: only unresolved, independently ink-bearing bubbles.
 // Use a padded alternative crop and actual OCR boxes; never erase unread text.
 {await Promise.all(pending);const max=s.recovery?12:6;for(const item of unresolved.sort((a,b)=>MangaLogic.candidateScore(b.p)-MangaLogic.candidateScore(a.p))){abortCheck(signal);if(j.lastPasses>=max||performance.now()-start>71000)break;const {p,columns,verticalMode}=item;if(reserved.some(b=>MangaLogic.overlapSmall(b,p.crop)>.65))continue;let done=await tryReflow(p,columns);if(!done){j.lastPasses++;j.stage='Recovering remaining bubbles';const box=MangaLogic.padBox(MangaLogic.padBox(p.ink,w,h),w,h),cb=crop(c,box,16,false);t=performance.now();const data=await ocr(cb,verticalMode,verticalMode?5:6,signal);j.ocrMs+=performance.now()-t;const readings=[];addReading(readings,data,mappedLines(data,verticalMode,cb,box),verticalMode);
 for(const a of MangaLogic.chooseReading(readings,s.source,!!s.context)){if(MangaLogic.coversInk(a.ls.map(l=>l.box),p.ink)&&await add(a.raw,tight(a.ls),p,a.ls.map(l=>l.box),true)){done=true;break}}}
 if(done){missed=Math.max(0,missed-1);j.missed=missed}
 }}
 // Recover missed lines, including bubbles connected to a page border.
 j.stage='Checking missed text';
 const leftovers=usable(lines.filter(l=>!covered.has(l)&&!allCandidates.some(p=>(p.ink||p.neuralTexts?.length)&&MangaLogic.belongsToBubble(l,p))),false).sort((a,b)=>b.confidence-a.confidence);
 for(const l of leftovers){abortCheck(signal);if(covered.has(l)||reserved.some(b=>MangaLogic.overlapSmall(b,l.box)>.65))continue;
 const group=leftovers.filter(x=>x.block===l.block&&x.vertical===l.vertical&&!covered.has(x)&&!reserved.some(b=>MangaLogic.overlapSmall(b,x.box)>.65));
 const nearby=group.filter(x=>{const a=l.box,b=x.box;const gapX=Math.max(0,Math.max(a[0],b[0])-Math.min(a[2],b[2])),gapY=Math.max(0,Math.max(a[1],b[1])-Math.min(a[3],b[3]));return gapX<=Math.max(12,Math.min(a[2]-a[0],b[2]-b[0])*.9)&&gapY<=Math.max(12,Math.min(a[3]-a[1],b[3]-b[1])*.6)});
 const selected=nearby.length?nearby:[l];const raw=MangaLogic.assemble(selected,l.vertical);if(!MangaLogic.allowLooseReading(raw,s.source,!!s.selected))continue;if(await add(raw,tight(selected))){j.looseRecovered++;for(const x of selected)covered.add(x);}
 }
 if(!reserved.length&&s.selected&&!allCandidates.length){const b=[0,0,w,h],v=verticalFirst&&h>w*1.1;t=performance.now();const data=await ocr(crop(c,b),v,v?5:6,signal);j.ocrMs+=performance.now()-t;await add(data,b)}
 j.stage='Finishing translations';await Promise.all(pending);abortCheck(signal);j.skipped=skipped;j.missed=missed;
 // Optional local contextual pass. Only accept a complete, correctly indexed response.
 // Do not invent translations for unreadable original text.
 if(s.context){j.stage='Checking nearby dialogue';const groups=MangaLogic.contextGroups(j.regions);const until=performance.now()+12000;for(const group of groups.slice(0,6)){abortCheck(signal);const remaining=until-performance.now();if(remaining<500)break;try{const model=translators[group[0].pair];if(!model)continue;const result=await bounded(model.translate(MangaLogic.contextInput(group),{signal}),Math.min(remaining,6000),signal);const texts=MangaLogic.contextOutput(result,group);if(texts)for(let i=0;i<texts.length;i++){const revised=MangaLogic.polishEnglish(texts[i],group[i].source);if(revised!==group[i].translation&&!MangaLogic.qualityWarnings(revised,group[i].source).length){group[i].semanticWarnings=[];group[i].directTranslation=group[i].translation;group[i].translation=revised;group[i].contextual=true}}}catch(err){if(signal.aborted)throw err;break}}}

 }finally{await Promise.allSettled(pending);j.elapsedMs=performance.now()-start}
}
function prune(){const now=Date.now();for(const [id,j] of jobs)if(!j.inflight&&now-j.at>900000)jobs.delete(id);for(const [k,v] of cache)if(now-v.at>3600000)cache.delete(k);while(cache.size>48)cache.delete(cache.keys().next().value)}
let benchmarkBusy=false;
async function request(op,data,owner){prune();if(op==='benchmark-text'){if(benchmarkBusy||preparing||[...jobs.values()].some(j=>j.inflight))throw Error('Stop other translation jobs before benchmarking.');const source=data?.source,text=data?.text;if(profile!==source||!PROFILES[source]||typeof text!=='string'||text.length>500||!text.trim())throw Error('Prepare the benchmark language first.');const pair=MangaLogic.language(text,source);if(!pair||!translators[pair])throw Error('Unsupported source language.');benchmarkBusy=true;try{const raw=await bounded(translators[pair].translate(text),20000);await loadCorpus(pair);const learned=MangaLogic.lookupPhrase(pair,text,[]);const chosen=learned?.text||raw;return {raw,translation:MangaLogic.polishEnglish(chosen,text),dictionary:learned?.kind||null,issues:MangaLogic.qualityWarnings(MangaLogic.polishEnglish(chosen,text),text)}}finally{benchmarkBusy=false}}if(op==='health')return {ready:!!profile,models:profile?['local-ocr']:[]};if(op==='clear'){if([...jobs.values()].some(j=>j.inflight))throw Error('Stop translation before clearing results.');jobs.clear();cache.clear();texts.clear();pageOCR.clear();return {cleared:true}}if(op==='submit'){if(benchmarkBusy||preparing)throw Error('The local engine is finishing another operation.');if(!profile)throw Error('Click Translate this page first.');if([...jobs.values()].some(j=>j.inflight))throw Error('The local engine is finishing another page. Retry shortly.');const source=data?.settings?.source;if(source!==profile||!PROFILES[source])throw Error('Reopen the extension to prepare this language.');const image=data?.image;if(typeof image!=='string'||image.length>12000000)throw Error('Image too large.');const corrections=Array.isArray(data.corrections)?data.corrections.slice(0,500):[];const priorBoxes=data.settings.recovery&&Array.isArray(data.settings.priorBoxes)?data.settings.priorBoxes.filter(b=>Array.isArray(b)&&b.length===4&&b.every(v=>Number.isFinite(v)&&v>=0&&v<=1000)&&b[2]>b[0]&&b[3]>b[1]).slice(0,150):[];const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(image));const pageKey=source+':'+Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');const key=JSON.stringify(['v33.1',pageKey,!!data.settings.selected,!!data.settings.manual,!!data.settings.context,!!data.settings.recovery,corrections]);if(benchmarkBusy||preparing||[...jobs.values()].some(j=>j.inflight))throw Error('Another page is processing.');const id=crypto.randomUUID(),controller=new AbortController(),hit=data.benchmark||data.settings.recovery||data.settings.selected?null:cache.get(key);if(hit){jobs.set(id,{owner,state:'done',regions:hit.regions,skipped:hit.skipped,missed:hit.missed,neural:hit.neural,neuralFree:hit.neuralFree,neuralRead:hit.neuralRead,artRestored:hit.artRestored,at:Date.now(),cached:true});return {id}}while(jobs.size>=64){const first=[...jobs].find(([,j])=>!j.inflight);if(!first)throw Error('Queue full');jobs.delete(first[0])}const j={owner,controller,state:'running',inflight:true,at:Date.now(),regions:[],stage:horizontal?'Detecting dialogue':'Starting local OCR model',processed:0,total:0,ocrMs:0,translationMs:0};jobs.set(id,j);const timer=setTimeout(()=>controller.abort(),data.settings.selected?130000:90000);(async()=>{try{await process(image,{source,manual:!!data.settings.manual,selected:!!data.settings.selected,context:!!data.settings.context,recovery:!!data.settings.recovery,pageKey,corrections,priorBoxes,benchmark:data.benchmark===true},j);if(j.state==='running'){j.state='done';if(!data.benchmark&&!data.settings.selected&&!data.settings.recovery&&!j.partial&&j.regions.length&&!j.missed&&!j.skipped&&!j.omitted)cache.set(key,{regions:j.regions,skipped:j.skipped,missed:j.missed,neural:j.neural,neuralFree:j.neuralFree,neuralRead:j.neuralRead,artRestored:j.artRestored,at:Date.now()});prune()}}catch(e){if(j.state==='running'){if(j.regions.length){j.state='done';j.partial=true;j.warning=e.message}else{j.state='error';j.error=controller.signal.aborted?'Local processing exceeded its safety budget. Try a smaller region.':e.message}}}finally{clearTimeout(timer);j.inflight=false}})();return {id}}
 const j=jobs.get(data?.id);if(!j||j.owner!==owner)throw Error('Translation expired. Try again.');if(op==='cancel'){if(j.inflight){j.state='cancelled';j.controller.abort()}}else if(op!=='job')throw Error('Unsupported action');const {state,regions,error,cached,stage,processed,total,partial,elapsedMs,ocrMs,translationMs,skipped,missed,warning,neural,detected,omitted,columnPasses,rowPasses,reflowPasses,lastPasses,extraDetected,qualityRejected,proofread,ocrRejected,looseRecovered,neuralFree,neuralRead,artRestored,benchmarkDetections}=j;return {state,regions,error,cached,stage,processed,total,partial,elapsedMs,ocrMs,translationMs,skipped,missed,warning,neural,detected,omitted,columnPasses,rowPasses,reflowPasses,lastPasses,extraDetected,qualityRejected,proofread,ocrRejected,looseRecovered,neuralFree,neuralRead,artRestored,benchmarkDetections}}
chrome.runtime.onMessage.addListener((m,sender,reply)=>{if(m?.type!=='v13-engine'||sender.id!==chrome.runtime.id||sender.tab)return false;(m.op==='prepare'?prepare(m.data?.source):request(m.op,m.data,m.owner)).then(value=>reply({ok:true,value}),e=>reply({ok:false,error:e.message||String(e)}));return true});
