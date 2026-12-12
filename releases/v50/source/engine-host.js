'use strict';

const sources = new Set(['Auto','Japanese','Korean','Chinese','Traditional Chinese']);
const jobs = new Map();
const cache = new Map();
let engine = null, active = null, idleTimer = 0;
const now = () => Date.now();
const aborted = 'Translation stopped.';
const idleLimit = 60_000;
const maxCacheChars = 12*1024*1024;
let pruneTimer;
function schedulePrune(){
  clearTimeout(pruneTimer);
  if(jobs.size || cache.size)pruneTimer=setTimeout(()=>{prune();schedulePrune()},60000);
}
function discardWorker() {
  clearTimeout(idleTimer);
  engine?.terminate();
  engine = null;
}

function end(job, state, error) {
  clearInterval(job.watch);
  job.state = state;
  job.error = error;
  job.at = now();
  job.input = null;
  if (active === job) active = null;
  clearTimeout(idleTimer);
  idleTimer = setTimeout(discardWorker, idleLimit);
  schedulePrune();
}

function remember(job) {
  if (!job.key || job.progress.partial || (job.progress.missed && job.progress.retrySuggested!==false) || !job.regions.length) return;
  // Bound image-patch retention even if just a few pages have large masks.
  const size=job.regions.reduce((s,r)=>s+(r.clean_patch?.length||0),0);
  if(size>maxCacheChars)return;
  cache.set(job.key,{at:now(),regions:job.regions,progress:job.progress,size});
  let bytes=[...cache.values()].reduce((s,item)=>s+item.size,0);
  while(cache.size>8||bytes>maxCacheChars){
    const key=cache.keys().next().value;
    bytes-=cache.get(key).size;cache.delete(key);
  }
}

function handleFailure(job, reason) {
  if (active !== job) return;
  discardWorker();
  if (!job.retried && !job.regions.length) {
    job.retried = true;
    job.progress.stage = 'Restarting with standard OCR';
    try{launch(job)}catch{discardWorker();end(job,'error','Could not restart the reader. Reload the tab and try again.')}
  } else {
    job.progress.partial = job.regions.length>0;
    job.progress.warning = reason;
    end(job,job.progress.partial?'done':'error',reason);
  }
}

function launch(job) {
  clearInterval(job.watch);
  clearTimeout(idleTimer);
  job.started = job.lastSeen = now();
  if (!engine) engine = new Worker('local-engine.js');
  const worker = engine;
  worker.onerror = event => {
    event.preventDefault();
    if (engine===worker) handleFailure(job,event.message || 'The image worker stopped.');
  };
  worker.onmessageerror = () => {if(engine===worker)handleFailure(job,'Could not read the image worker response.');};
  worker.onmessage = ({data}) => {
    if(engine!==worker||active!==job||!data)return;
    if(data.id!==job.id)return;
    job.lastSeen=now();
    Object.assign(job.progress,data.progress);
    for(const {index,region} of data.changes) {
      job.regions[index]=region;
      job.versions[index]=++job.revision;
    }
    if(data.state==='error') handleFailure(job,data.error);
    else if(data.state==='done'){remember(job);end(job,'done');}
  };
  job.watch=setInterval(()=>{
    const limit=(job.input.settings.recovery?150000:job.input.settings.selected?95000:80000);
    if(now()-job.lastSeen>14500 || now()-job.started>limit)
      handleFailure(job,'Reading took too long. Select one speech bubble to retry.');
  },700);
  worker.postMessage({type:'run',id:job.id,image:job.input.image,settings:{...job.input.settings,standardOnly:job.retried}});
}

function snapshot(job, since) {
  const cursor = Number.isSafeInteger(since) && since>=0 && since<=job.revision ? since : 0;
  return {...job.progress,state:job.state,error:job.error,cached:job.cached,
    neuralFallback:job.retried || job.progress.neuralFallback,
    regions:job.regions.filter((_,i)=>job.versions[i]>cursor),revision:job.revision};
}

function prune() {
  for(const [id,job] of jobs)if(job!==active && now()-job.at>90000)jobs.delete(id);
  while(jobs.size>6){
    const entry=[...jobs].find(([,j])=>j!==active);
    if(!entry)break;
    jobs.delete(entry[0]);
  }
  for(const [k,v] of cache)if(now()-v.at>300000)cache.delete(k);
}

async function submit(data, owner) {
  if(active) throw Error('The local engine is finishing another page.');
  const image=data?.image, raw=data?.settings;
  if(!sources.has(raw?.source)||typeof image!=='string'||image.length>12000000||!image.startsWith('iVBORw0KGgo'))throw Error('Invalid page image or language.');
  const selected=raw.selected===true,recovery=raw.recovery===true;
  const priorBoxes=recovery&&!selected&&Array.isArray(raw.priorBoxes)?raw.priorBoxes.filter(b=>Array.isArray(b)&&b.length===4&&b.every(v=>Number.isFinite(v)&&v>=0&&v<=1000)).slice(0,150):[];
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(image));
  const pageKey=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
  const corrections=Array.isArray(data.corrections)?data.corrections.slice(0,500):[];
  const source=raw.source==='Auto'&&sources.has(raw.hint)?raw.hint:raw.source;
  const settings={source,selected,recovery,manual:!!raw.manual,context:!selected&&raw.context!==false,priorBoxes,pageKey:source+'|'+pageKey,corrections};
  const key=selected||recovery?null:JSON.stringify([owner,settings.pageKey,settings.context,corrections]);
  if(active) throw Error('The local engine is finishing another page.');
  prune();
  const id=crypto.randomUUID(), hit=key && cache.get(key);
  const job={id,owner,at:now(),key,state:hit?'done':'running',cached:!!hit,
    progress:hit?{...hit.progress}:{stage:'Starting local OCR',processed:0,total:0},
    regions:hit?[...hit.regions]:[],versions:hit?hit.regions.map((_,i)=>i+1):[],
    revision:hit?hit.regions.length:0,retried:false};
  jobs.set(id,job);
  schedulePrune();
  if(!hit){
    job.input={image,settings};
    active=job;
    try{launch(job);}catch(error){discardWorker();end(job,'error',error.message);}
  }
  return {id};
}

async function request({op,data,owner}) {
  if(op==='clear-cache'){cache.clear();return {};}
  if(op==='prepare')return {ready:sources.has(data?.source)};
  if(op==='submit')return submit(data,owner);
  if(op==='release-owner'){
    if(active?.owner===owner){discardWorker();end(active,'cancelled',aborted);}
    for(const [id,j] of jobs)if(j.owner===owner)jobs.delete(id);
    for(const key of cache.keys())if(JSON.parse(key)[0]===owner)cache.delete(key);
    if(!active&&!jobs.size)discardWorker();
    return {};
  }
  const job=jobs.get(data?.id);
  if(!job||job.owner!==owner)throw Error('This scan has expired. Choose Translate again.');
  if(op==='cancel'&&job===active){
    discardWorker();
    end(job,'cancelled',aborted);
  } else if(op!=='job'&&op!=='cancel')throw Error('Unsupported reader request.');
  return snapshot(job,data?.since);
}
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if(message?.type!=='engine' || sender.id!==chrome.runtime.id || sender.tab)return false;
  request(message).then(value=>reply({ok:true,value}),error=>reply({ok:false,error:error.message}));
  return true;
});
