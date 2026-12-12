'use strict';
// Keep WASM inference away from the engine event loop. Each model class has
// an independent deadline and cooldown. Termination actually stops the work.
const MangaNeural=(()=>{
 const channels=new Map(),limits={scan:9000,readRegion:7500,restore:45000};let sequence=0,disabled=false;
 const clock=()=>Date.now();
 function state(op){if(!channels.has(op))channels.set(op,{worker:null,pending:null,until:0,last:null,lastTimeout:null});return channels.get(op)}
 function destroy(s){if(s.worker){s.worker.terminate();s.worker=null}}
 // A single bad crop should not disable the next pages. Back off briefly,
 // then allow one fresh worker. Two timeouts in two minutes trip the original
 // long cooldown. Failed model loads keep the original cooldown immediately.
 function timeout(s,p){
   if(s.pending!==p)return;
   const now=clock();
   const retry=p.op==='readRegion' && (s.lastTimeout===null || now-s.lastTimeout>=120000);
   s.lastTimeout=now;
   s.until=now+(retry?1800:120000);
   settle(s,p,null,Error('Local neural '+p.op+' timed out. Continuing with OCR'),true);
 }
 function settle(s,p,value,error,kill=false,cooldown=false){if(s.pending!==p)return;clearTimeout(p.timer);p.signal?.removeEventListener('abort',p.abort);s.pending=null;if(kill)destroy(s);if(error)s.last=error.message;if(cooldown)s.until=clock()+120000;if(error)p.reject(error);else p.resolve(value)}
 function getWorker(s){if(s.worker)return s.worker;const w=new Worker(new URL('neural-worker.js',self.location.href));s.worker=w;w.onmessage=({data:m})=>{const p=s.pending;if(s.worker!==w||!p||m.id!==p.id)return;if(!m.ok)settle(s,p,null,Error(m.error||'Neural model failed'),true,true);else{if(p.offset&&m.value?.lines)for(const line of m.value.lines)line.box=line.box.map((v,i)=>v+p.offset[i%2]);if(m.value===null){s.last='Model returned no reading';if(p.op==='scan')s.until=clock()+120000}else s.last=null;settle(s,p,m.value,null,p.op==='restore')}};w.onerror=e=>{if(s.worker!==w)return;e.preventDefault?.();const p=s.pending;if(p)settle(s,p,null,Error(e.message||'Neural worker failed'),true,true);else destroy(s)};w.onmessageerror=()=>{const p=s.pending;if(s.worker===w&&p)settle(s,p,null,Error('Neural worker message failed'),true,true)};return w}
 function call(op,c,box,source,signal){const s=state(op);if(signal?.aborted)return Promise.reject(new DOMException('Stopped','AbortError'));if(disabled||s.pending||clock()<s.until)return Promise.resolve(null);
 return new Promise((resolve,reject)=>{const p={op,id:++sequence,resolve,reject,signal,timer:null,abort:null};s.pending=p;p.abort=()=>settle(s,p,null,new DOMException('Stopped','AbortError'),true);signal?.addEventListener('abort',p.abort,{once:true});p.timer=setTimeout(()=>timeout(s,p),limits[op]);
 (async()=>{let bitmap;try{const w=getWorker(s);let region=box;if(op==='readRegion'&&box){const left=Math.max(0,Math.floor(box[0])),top=Math.max(0,Math.floor(box[1])),width=Math.min(c.width,Math.ceil(box[2]))-left,height=Math.min(c.height,Math.ceil(box[3]))-top;if(width<1||height<1)throw Error('Empty text region');bitmap=await createImageBitmap(c,left,top,width,height);p.offset=[left,top];region=[0,0,width,height]}else{bitmap=await createImageBitmap(c)};if(s.pending!==p||s.worker!==w){bitmap.close();return}w.postMessage({id:p.id,op,bitmap,box:region,source},[bitmap]);bitmap=null}catch(e){bitmap?.close();settle(s,p,null,e,true,true)}})()
 }) }
 return {scan:(c,source,signal)=>call('scan',c,null,source,signal),readRegion:(c,b,source,signal)=>call('readRegion',c,b,source,signal),restore:(c,b,signal)=>call('restore',c,b,null,signal),diagnostics:()=>Object.fromEntries([...channels].map(([op,s])=>[op,{pending:!!s.pending,cooldown:Math.max(0,s.until-clock()),last:s.last}])),enable(){disabled=false},disable(){disabled=true;for(const s of channels.values()){if(s.pending)settle(s,s.pending,null,Error('Neural worker disabled'),true);else destroy(s)}}}
})();
