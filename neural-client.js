'use strict';
// Keep WASM inference away from the engine event loop. Each model class has
// an independent deadline and cooldown. Termination actually stops the work.
const MangaNeural=(()=>{
 const channels=new Map(),limits={scan:22000,readRegion:15000,restore:10000};let sequence=0,disabled=false;
 const clock=()=>Date.now();
 function state(op){if(!channels.has(op))channels.set(op,{worker:null,pending:null,until:0,last:null});return channels.get(op)}
 function destroy(s){if(s.worker){s.worker.terminate();s.worker=null}}
 function settle(s,p,value,error,kill=false,cooldown=false){if(s.pending!==p)return;clearTimeout(p.timer);p.signal?.removeEventListener('abort',p.abort);s.pending=null;if(kill)destroy(s);if(error)s.last=error.message;if(cooldown)s.until=clock()+120000;if(error)p.reject(error);else p.resolve(value)}
 function getWorker(s){if(s.worker)return s.worker;for(const other of channels.values())if(other!==s&&!other.pending)destroy(other);const w=new Worker(chrome.runtime.getURL('neural-worker.js'));s.worker=w;w.onmessage=({data:m})=>{const p=s.pending;if(s.worker!==w||!p||m.id!==p.id)return;if(!m.ok)settle(s,p,null,Error(m.error||'Neural model failed'),true,true);else{if(m.value===null){s.last='Model returned no reading';if(p.op==='scan')s.until=clock()+120000}else s.last=null;settle(s,p,m.value,null,p.op==='restore')}};w.onerror=e=>{if(s.worker!==w)return;e.preventDefault?.();const p=s.pending;if(p)settle(s,p,null,Error(e.message||'Neural worker failed'),true,true);else destroy(s)};w.onmessageerror=()=>{const p=s.pending;if(s.worker===w&&p)settle(s,p,null,Error('Neural worker message failed'),true,true)};return w}
 function call(op,c,box,source,signal){const s=state(op);if(signal?.aborted)return Promise.reject(new DOMException('Stopped','AbortError'));if(disabled||s.pending||clock()<s.until||[...channels.values()].some(x=>x!==s&&x.pending))return Promise.resolve(null);
 return new Promise((resolve,reject)=>{const p={op,id:++sequence,resolve,reject,signal,timer:null,abort:null};s.pending=p;p.abort=()=>settle(s,p,null,new DOMException('Stopped','AbortError'),true);signal?.addEventListener('abort',p.abort,{once:true});p.timer=setTimeout(()=>settle(s,p,null,Error('Local neural '+op+' timed out; continuing with OCR'),true,true),limits[op]);
 (async()=>{let bitmap;try{const w=getWorker(s);bitmap=await createImageBitmap(c);if(s.pending!==p||s.worker!==w){bitmap.close();return}w.postMessage({id:p.id,op,bitmap,box,source},[bitmap]);bitmap=null}catch(e){bitmap?.close();settle(s,p,null,e,true,true)}})()
 }) }
 return {scan:(c,source,signal)=>call('scan',c,null,source,signal),readRegion:(c,b,source,signal)=>call('readRegion',c,b,source,signal),restore:(c,b,signal)=>call('restore',c,b,null,signal),diagnostics:()=>Object.fromEntries([...channels].map(([op,s])=>[op,{pending:!!s.pending,cooldown:Math.max(0,s.until-clock()),last:s.last}])),enable(){disabled=false;for(const s of channels.values()){s.until=0;s.last=null}},disable(){disabled=true;for(const s of channels.values()){if(s.pending)settle(s,s.pending,null,Error('Neural worker disabled'),true);else destroy(s)}}}
})();
