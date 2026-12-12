'use strict';
/* Optional local ONNX models. No image or dialogue is transmitted. */
const MangaNeural=(()=>{
 const root=p=>new URL('neural/'+p,globalThis.location.href).href;
 let initialization=null,detectorInit=null,scanPending=null,readPending=null, disabled=false, ort=null, detector=null, pack=null, manga=null, lama=null;const recognizers=new Map();
 async function json(p){const r=await fetch(root(p));if(!r.ok)throw Error('Missing local model file '+p);return r.json()}
 async function init(){if(disabled)return false;if(!initialization)initialization=(async()=>{const status=await json('ready.json');if(status?.ready!==true)return false;pack=status;ort=await import(root('runtime/ort.wasm.min.mjs'));ort.env.logLevel='error';ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmPaths=root('runtime/');return true})().catch(e=>{disabled=true;console.warn('Optional neural engine unavailable:',e.message);return false});return initialization}
 function abort(signal){if(signal?.aborted)throw Error('Stopped')}
 function canvas(w,h){if(typeof document==='undefined')return new OffscreenCanvas(w,h);const c=document.createElement('canvas');c.width=w;c.height=h;return c}
 function tensorPixels(c,w,h,bgr=false,normalized=false,padWidth=w){const p=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data;const area=padWidth*h,out=new Float32Array(area*3);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const k=(y*w+x)*4,i=y*padWidth+x;for(let ch=0;ch<3;ch++){const v=p[k+(bgr?2-ch:ch)]/255;out[ch*area+i]=normalized?(v-.5)/.5:v}}return out}
 function detections(output,w,h){const {labels,boxes,scores}=output;if(!labels?.data||!boxes?.data||!scores?.data||boxes.data.length!==scores.data.length*4||labels.data.length!==scores.data.length)throw Error('Unsupported detector outputs');const items=[];for(let i=0;i<scores.data.length;i++){const label=Number(labels.data[i]),score=Number(scores.data[i]);if(![0,1,2].includes(label)||score<(label===0?.38:label===1?.40:.45))continue;const b=Array.from(boxes.data.slice(i*4,i*4+4),Number);if(!b.every(Number.isFinite))continue;const box=[Math.max(0,Math.floor(b[0])),Math.max(0,Math.floor(b[1])),Math.min(w,Math.ceil(b[2])),Math.min(h,Math.ceil(b[3]))];if(box[2]-box[0]<8||box[3]-box[1]<8)continue;items.push({label,score,box})}return items.sort((a,b)=>b.score-a.score).filter((item,i,all)=>!all.slice(0,i).some(q=>q.label===item.label&&MangaLogic.iou(q.box,item.box)>.65)).slice(0,120)}
 async function detect(c,signal){abort(signal);if(!detectorInit)detectorInit=ort.InferenceSession.create(root('detector.onnx'),{executionProviders:['wasm']});detector=await detectorInit;if(!detector.inputNames.includes('images')||!detector.inputNames.includes('orig_target_sizes'))throw Error('Unsupported detector inputs');abort(signal);const resized=canvas(640,640);resized.getContext('2d').drawImage(c,0,0,640,640);const inputs={images:new ort.Tensor('float32',tensorPixels(resized,640,640),[1,3,640,640]),orig_target_sizes:new ort.Tensor('int64',BigInt64Array.from([BigInt(c.width),BigInt(c.height)]),[1,2])};let result;
 try{result=await detector.run(inputs);abort(signal);return detections(result,c.width,c.height)}
 finally{for(const tensor of Object.values(inputs))tensor.dispose();for(const tensor of Object.values(result||{}))tensor.dispose()}
 }
 function decode(tensor,dict){if(!tensor?.data||tensor.dims?.length!==3||tensor.dims[0]!==1)throw Error('Unsupported CTC output');const T=tensor.dims[1],C=tensor.dims[2];if(tensor.data.length!==T*C||T>4096||C>40000||!(C===dict.length+1||C===dict.length+2))throw Error('Model vocabulary mismatch');const chars=['',...dict.map(x=>x==null?' ':String(x))];if(C===chars.length+1)chars.push(' ');let previous=-1,confidence=0,count=0,text='';for(let t=0;t<T;t++){let idx=0,best=-Infinity,sum=0;const off=t*C;for(let k=0;k<C;k++){const val=tensor.data[off+k];if(val>best){best=val;idx=k}sum+=val}if(idx!==0&&idx!==previous){let p=best;if(!(best>=0&&best<=1&&Math.abs(sum-1)<.05)){let z=0;for(let k=0;k<C;k++)z+=Math.exp(tensor.data[off+k]-best);p=1/z}if(!Number.isFinite(p))throw Error('Invalid CTC score');text+=chars[idx];confidence+=p;count++}previous=idx}return {text:text.trim(),confidence:count?100*confidence/count:0}}
 async function recognizer(source){const key=source==='Korean'?'ko':'cjk';if(!recognizers.has(key))recognizers.set(key,(async()=>{const dict=await json(key+'.json');if(!Array.isArray(dict)||dict.length<100)throw Error('Invalid local vocabulary');const session=await ort.InferenceSession.create(root(key+'.onnx'),{executionProviders:['wasm']});if(session.inputNames.length!==1)throw Error('Unsupported recognition inputs');return {dict,session}})());return recognizers.get(key)}
 async function recognize(c,b,source,signal){abort(signal);const {dict,session}=await recognizer(source);const w=b[2]-b[0],h=b[3]-b[1];if(w<3||h<3)return null;/* Horizontal line recognition only; vertical text uses Tesseract's native vertical model. */if(h>w*1.45)return null;const rw=Math.min(1536,Math.max(1,Math.ceil(w/h*48))),pw=Math.max(320,Math.ceil(rw/32)*32);const crop=canvas(rw,48),g=crop.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,rw,48);g.drawImage(c,b[0],b[1],w,h,0,0,rw,48);const t=new ort.Tensor('float32',tensorPixels(crop,rw,48,true,true,pw),[1,3,48,pw]);let results;
 try{results=await session.run({[session.inputNames[0]]:t});abort(signal);return decode(results[session.outputNames[0]],dict)}
 finally{t.dispose();for(const value of Object.values(results||{}))value.dispose()}
 }
 function horizontalLines(c,b){
 const w=b[2]-b[0],h=b[3]-b[1];if(w<8||h<8)return [];const p=c.getContext('2d',{willReadFrequently:true}).getImageData(b[0],b[1],w,h).data;const runs=[];let start=-1;
 for(let y=0;y<=h;y++){let dark=0;if(y<h)for(let x=0;x<w;x++){const k=(y*w+x)*4;if(Math.max(p[k],p[k+1],p[k+2])<155)dark++}const ink=dark>=Math.max(2,w*.014);if(ink&&start<0)start=y;if(!ink&&start>=0){runs.push([start,y]);start=-1}}
 const joined=[];for(const a of runs){const prev=joined.at(-1);if(prev&&a[0]-prev[1]<=Math.max(2,Math.round(h*.012)))prev[1]=a[1];else joined.push([...a])}
 const real=joined.filter(a=>a[1]-a[0]>=Math.max(3,h*.025));if(!real.length||real.length>14)return [];
 const boxes=real.map(a=>{let lo=w,hi=-1;for(let y=a[0];y<a[1];y++)for(let x=0;x<w;x++){const k=(y*w+x)*4;if(Math.max(p[k],p[k+1],p[k+2])<165){lo=Math.min(lo,x);hi=Math.max(hi,x)}}return [b[0]+Math.max(0,lo-2),b[1]+Math.max(0,a[0]-2),b[0]+Math.min(w,hi+3),b[1]+Math.min(h,a[1]+2)]});
 if(boxes.some(a=>a[2]-a[0]<(a[3]-a[1])*.75))return [];return boxes
 }

 // Manga OCR: local quantized ViT encoder + autoregressive BERT decoder.
 // Read the original vocabulary and generation configuration, not a guessed alphabet.
 function greedy(logits){let max=-Infinity,id=-1;for(let i=0;i<logits.length;i++)if(logits[i]>max){max=logits[i];id=i}let sum=0;for(const v of logits)sum+=Math.exp(v-max);return {id,p:1/sum}}
 async function mangaSessions(){if(!pack?.manga)return null;if(!manga)manga=(async()=>{const cfg=await json('manga-config.json'),vocab=(await (await fetch(root('manga-vocab.txt'))).text()).trimEnd().split(/\r?\n/);const opt={executionProviders:['wasm']};const enc=await ort.InferenceSession.create(root('manga-encoder.onnx'),opt),dec=await ort.InferenceSession.create(root('manga-decoder.onnx'),opt);if(!enc.inputNames.includes('pixel_values')||!dec.inputNames.includes('input_ids')||!dec.inputNames.includes('encoder_hidden_states')||dec.inputNames.some(k=>!['input_ids','encoder_hidden_states','attention_mask','encoder_attention_mask'].includes(k))||!dec.outputNames.includes('logits'))throw Error('Unsupported Manga OCR export');const bos=cfg.decoder_start_token_id??cfg.decoder?.bos_token_id??vocab.indexOf('[CLS]'),eos=cfg.eos_token_id??cfg.decoder?.eos_token_id??vocab.indexOf('[SEP]');if(!Number.isInteger(bos)||!Number.isInteger(eos)||bos<0||eos<0||bos>=vocab.length||eos>=vocab.length)throw Error('Invalid Manga OCR tokens');return {enc,dec,vocab,bos,eos}})();return manga}
 // The outer client kills a worker at 7.5 s. Return an unreadable crop
 // before then, leaving the loaded recognizer available for other bubbles.
 const slowCrop = Symbol('slow-crop');
 async function mangaRead(c, b, signal) {
   const deadline = performance.now() + 6050;
   const m = await mangaSessions();
   if (!m) return null;
   abort(signal);
   const im = canvas(224,224), g = im.getContext('2d',{willReadFrequently:true});
   g.fillStyle='#fff'; g.fillRect(0,0,224,224);
   g.drawImage(c,b[0],b[1],b[2]-b[0],b[3]-b[1],0,0,224,224);
   const rgba=g.getImageData(0,0,224,224).data, area=224*224;
   const planes=new Float32Array(3*area);
   for(let i=0;i<area;i++){
     const k=i*4, gray=Math.round(.299*rgba[k]+.587*rgba[k+1]+.114*rgba[k+2]);
     planes[i]=planes[area+i]=planes[2*area+i]=gray/127.5-1;
   }
   const input=new ort.Tensor('float32',planes,[1,3,224,224]);
   let encoded;
   try { encoded=await m.enc.run({pixel_values:input}); }
   finally { input.dispose(); }
   const hidden=encoded.last_hidden_state||encoded[m.enc.outputNames[0]];
   const tokens=[], ids=[m.bos];

   let probability=0;
   try {
     if(hidden?.dims?.length!==3)throw Error('Invalid manga encoder output');
     for(let step=0;step<96;step++){
       abort(signal);
       if(performance.now()>=deadline)return slowCrop;
       // A repetitive decoder can consume its entire budget on screentones.
       // Do not truncate a valid sentence to a guessed prefix.
       if (tokens.length >= 20) {
         const tail = tokens.slice(-20);
         if ([1,2,3,4].some(k => tail.slice(k).every((v,i)=>v===tail[i]))) return slowCrop;
       }
       const feeds={input_ids:new ort.Tensor('int64',BigInt64Array.from(ids,BigInt),[1,ids.length]),encoder_hidden_states:hidden};
       for(const key of ['attention_mask','encoder_attention_mask']){
         if(!m.dec.inputNames.includes(key))continue;
         const len=key==='attention_mask'?ids.length:hidden.dims[1];
         feeds[key]=new ort.Tensor('int64',new BigInt64Array(len).fill(1n),[1,len]);
       }
       let outputs,next;
       try {
         outputs=await m.dec.run(feeds);
         abort(signal);
         const out=outputs.logits, size=out?.dims?.[2];
         if(!size||size!==m.vocab.length||out.data.length<size)throw Error('Invalid manga decoder output');
         next=greedy(out.data.subarray(out.data.length-size));
       } finally {
         for(const v of Object.values(feeds))if(v!==hidden)v.dispose();
         if(outputs)for(const v of Object.values(outputs))v.dispose();
       }
       if(next.id===m.eos){
         if(!tokens.length)return null;
         const text=tokens.join('').replace(/\s+/g,'').replace(/…/g,'...');
         return {text,confidence:100*probability/tokens.length,engine:'Manga OCR'};
       }
       if(next.id===m.bos&&!tokens.length&&ids.length<4){ids.push(next.id);continue}
       const token=m.vocab[next.id];
       if(!token||/^\[.*\]$/.test(token)||!Number.isFinite(next.p))return null;
       tokens.push(token.replace(/^##/,''));probability+=next.p;ids.push(next.id);
     }
     return null;
   } finally { for(const value of Object.values(encoded))value.dispose(); }
 }
 // Only a detector-approved text region is passed here. Inpainting changes
 // pixels inside its rectangle only; outside pixels remain untouched.
 async function restore(c,box,signal){if(disabled||!await init()||!pack?.lama)return null;abort(signal);if(!lama)lama=ort.InferenceSession.create(root('lama.onnx'),{executionProviders:['wasm']});const session=await lama;const [x,y,r,b]=box.map(Math.round),w=r-x,h=b-y;if(w<8||h<8||w*h>c.width*c.height*.08||Math.max(w/h,h/w)>14)return null;
 const pad=Math.max(20,Math.round(Math.max(w,h)*.25)),l=Math.max(0,x-pad),t=Math.max(0,y-pad),rr=Math.min(c.width,r+pad),bb=Math.min(c.height,b+pad),cw=rr-l,ch=bb-t;
 const im=canvas(512,512),g=im.getContext('2d');g.drawImage(c,l,t,cw,ch,0,0,512,512);const mask=new Float32Array(512*512),a=Math.floor((x-l)*512/cw),d=Math.ceil((r-l)*512/cw),f=Math.floor((y-t)*512/ch),z=Math.ceil((b-t)*512/ch);for(let yy=f;yy<z;yy++)mask.fill(1,yy*512+a,yy*512+d);
 const feeds={image:new ort.Tensor('float32',tensorPixels(im,512,512),[1,3,512,512]),mask:new ort.Tensor('float32',mask,[1,1,512,512])};let out;try{out=await session.run(feeds);abort(signal);const v=out[session.outputNames[0]];if(v?.dims?.join(',')!=='1,3,512,512'||!v.data.every(Number.isFinite))return null;const image=g.createImageData(512,512);for(let i=0;i<512*512;i++){for(let ch=0;ch<3;ch++)image.data[i*4+ch]=Math.max(0,Math.min(255,v.data[ch*512*512+i]));image.data[i*4+3]=255}g.putImageData(image,0,0);const outCanvas=canvas(w,h),og=outCanvas.getContext('2d');og.drawImage(im,(x-l)*512/cw,(y-t)*512/ch,w*512/cw,h*512/ch,0,0,w,h);if(typeof outCanvas.convertToBlob==='function'){const blob=await outCanvas.convertToBlob({type:'image/webp',quality:.86});if(blob.type!=='image/webp'||blob.size>90000)return null;const a=new Uint8Array(await blob.arrayBuffer());let raw='';for(let i=0;i<a.length;i+=8192)raw+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(raw)}const url=outCanvas.toDataURL('image/webp',.86);return url.startsWith('data:image/webp;base64,')?url.split(',')[1]:null
 }finally{for(const t of Object.values(feeds))t.dispose();for(const t of Object.values(out||{}))t.dispose()}
 }
 async function readRegionInner(c,b,source,signal){if(disabled||!await init()||!pack)return null;abort(signal);if(source==='Japanese'&&pack.manga){try{const result=await mangaRead(c,b,signal);if(result===slowCrop)return null;if(result?.confidence>=55)return result}catch(e){abort(signal);console.warn('Manga OCR fallback:',e.message);pack.manga=false}}
 if(source==='Auto'||!pack.paddle)return null;
 // Use Paddle on horizontal lines; vertical reading remains in the caller's
 // column/reflow path. All rows must be read before returning an aggregate.
 const boxes=horizontalLines(c,b);if(!boxes.length||boxes.length>10)return null;const parts=[];for(const box of boxes){abort(signal);try{const r=await recognize(c,box,source,signal);if(!r||r.confidence<60||!MangaLogic.accept(r,source,false))return null;parts.push({...r,box,vertical:false})}catch(e){abort(signal);return null}}return {...MangaLogic.assemble(parts,false),engine:'PaddleOCR',lines:parts}
 }
 async function readRegion(c,b,source,signal){if(readPending)return null;const pending=readRegionInner(c,b,source,signal);readPending=pending;try{return await pending}finally{if(readPending===pending)readPending=null}}
 async function scan(c,source,signal){if(!await init())return null;if(scanPending)return null;const pending=detect(c,signal);scanPending=pending;let all;try{all=await pending}finally{if(scanPending===pending)scanPending=null}return {bubbles:all.filter(x=>x.label===0),texts:all.filter(x=>x.label===1),free:all.filter(x=>x.label===2),lines:[],manga:!!pack.manga,lama:!!pack.lama}}
 return {scan,readRegion,restore,disable(){disabled=true},decode,detections,horizontalLines,greedy};
})();
