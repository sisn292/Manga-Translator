'use strict';
// Only trusted extension contexts need direct access to saved preferences.
chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'}).catch(()=>{});
let learningQueue=Promise.resolve();
const allowed=new Set(['prepare','submit','job','cancel']);let opening=null;
async function ensure(){
 if(opening)return opening;
 opening=(async()=>{const docs=await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT'],documentUrls:[chrome.runtime.getURL('offscreen.html')]});if(!docs.length)await chrome.offscreen.createDocument({url:'offscreen.html',reasons:['WORKERS'],justification:'Coordinate cancellable, on-device OCR and translation workers.'});})().finally(()=>{opening=null});
 return opening;
}
let captureTail=Promise.resolve(),lastCapture=0;
function captureTab(windowId,tabId,watch){
 const capture=captureTail.then(async()=>{const delay=530-(Date.now()-lastCapture);if(delay>0)await new Promise(r=>setTimeout(r,delay));const [activeTab]=await chrome.tabs.query({active:true,windowId});if(activeTab?.id!==tabId)throw Error('Keep the manga tab active.');lastCapture=Date.now();return chrome.tabs.captureVisibleTab(windowId,watch?{format:'jpeg',quality:40}:{format:'png'})});
 captureTail=capture.catch(()=>{});return capture;
}
chrome.runtime.onMessage.addListener((m,sender,reply)=>{if(sender.id!==chrome.runtime.id||!m||!['capture','watch','api'].includes(m.type))return false;(async()=>{if(sender.tab&&sender.frameId!==0)throw Error('Top-level reader only.');if(m.type==='capture'||m.type==='watch'){if(!sender.tab||!/^https?:/.test(sender.tab.url||''))throw Error('Open a comic website.');const active=(await chrome.tabs.query({active:true,windowId:sender.tab.windowId}))[0];if(active?.id!==sender.tab.id)throw Error('Keep the manga tab active.');const image=await captureTab(sender.tab.windowId,sender.tab.id,m.type==='watch');const after=(await chrome.tabs.query({active:true,windowId:sender.tab.windowId}))[0];if(after?.id!==sender.tab.id)throw Error('Tab changed. Retry.');if(m.type==='watch'){
 const bytes=Uint8Array.from(atob(image.split(',')[1]),ch=>ch.charCodeAt(0));
 const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}));
 try{const c=new OffscreenCanvas(32,24),ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0,32,24);const rgba=ctx.getImageData(0,0,32,24).data,pixels=[];for(let i=0;i<rgba.length;i+=4)pixels.push(Math.round((rgba[i]*3+rgba[i+1]*6+rgba[i+2])/10));return {pixels}}finally{bitmap.close()}
 }return {image}}if(m.op==='release'){
 if(sender.tab?.id)releaseOwner(sender.tab.id);
 return {};
 }if(m.op==='reader-session'){
 if(!sender.tab?.id||!/^https?:/.test(sender.tab.url||''))throw Error('Reader tab unavailable.');
 const key='reader:'+sender.tab.id;const cfg=m.data?.config;
 if(!m.data?.auto||!cfg){await chrome.storage.session.remove(key);return {saved:false}}
 if(!['Auto','Japanese','Korean','Chinese','Traditional Chinese'].includes(cfg.source))throw Error('Invalid source language.');
 await chrome.storage.session.set({[key]:{origin:new URL(sender.tab.url).origin,config:{source:cfg.source,target:'English',model:'local-ocr',auto:true,context:cfg.context!==false,glossary:''}}});return {saved:true}
 }if(m.op==='learn'){
 if(!sender.tab||!/^https?:/.test(sender.tab.url||''))throw Error('Save corrections from the manga reader.');
 const pair=m.data?.pair,source=m.data?.source,translation=m.data?.translation;if(!['ja','ko','zh','zh-Hant'].includes(pair)||typeof source!=='string'||source.length<1||source.length>500||!/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]/u.test(source)||typeof translation!=='string'||translation.length>500||!/[A-Za-z]/.test(translation)||/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]/u.test(translation))throw Error('Enter a valid English correction.');
 const key=(p,t)=>p+'\0'+String(t).normalize('NFKC').trim().replace(/\s+/g,' ');
 const save=learningQueue.catch(()=>{}).then(async()=>{const {corrections}=await chrome.storage.local.get('corrections');const items=Array.isArray(corrections)?corrections.filter(x=>x&&key(x.pair,x.source)!==key(pair,source)):[];items.unshift({pair,source,translation:translation.trim()});await chrome.storage.local.set({corrections:items.slice(0,500)});return {saved:true,count:Math.min(items.length,500)}});learningQueue=save;return await save
 }if(!allowed.has(m.op))throw Error('Unsupported reader request.');
 const owner=sender.tab?.id??'extension';
 if(m.op!=='prepare' && (!sender.tab?.id || !/^https?:/.test(sender.tab.url||'')))throw Error('Open a comic website first.');
 let payload=m.data;
 if(m.op==='submit'){const {corrections}=await chrome.storage.local.get(['corrections']);payload={...payload,corrections:Array.isArray(corrections)?corrections.slice(0,500):[]}}
 await ensure();
 const r=await chrome.runtime.sendMessage({type:'engine',op:m.op,data:payload,owner});
 if(!r?.ok)throw Error(r?.error||'Could not reach the local reader.');
 return r.value})().then(value=>reply({ok:true,value}),e=>reply({ok:false,error:e.message||String(e)}));return true});

// activeTab grants may persist for same-origin navigation only. No persistent host access.
chrome.tabs.onUpdated.addListener((id,change,tab)=>{if(change.status!=='complete'&&!change.url)return;(async()=>{const key='reader:'+id;const saved=(await chrome.storage.session.get(key))[key];if(!saved)return;let origin;try{origin=new URL(tab.url||change.url).origin}catch{
 if(change.status==='complete')await chrome.storage.session.remove(key);
 return
 }if(origin!==saved.origin){await chrome.storage.session.remove(key);return}if(change.status!=='complete')return;try{await chrome.scripting.executeScript({target:{tabId:id},files:['reader.js']});await chrome.tabs.sendMessage(id,{type:'resume-reader',config:saved.config})}catch{await chrome.storage.session.remove(key)}})().catch(()=>{})});
function releaseOwner(id){chrome.runtime.sendMessage({type:'engine',op:'release-owner',owner:id}).catch(()=>{});}
chrome.tabs.onRemoved.addListener(id=>{releaseOwner(id);chrome.storage.session.remove('reader:'+id).catch(()=>{})});
chrome.tabs.onUpdated.addListener((id,change)=>{if(change.status==='loading')releaseOwner(id)});

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'toggle-reading' || !tab?.id || !/^https?:/.test(tab.url || '')) return;
  try {
    const {source='Auto', context=true,started=false} = await chrome.storage.local.get(['source','context','started']);
    if(!started){await chrome.action.openPopup();return;}
    await chrome.scripting.executeScript({target:{tabId:tab.id},files:['reader.js']});
    await chrome.tabs.sendMessage(tab.id,{type:'toggle-reader',config:{source,context,auto:true,target:'English',model:'local-ocr',glossary:''}});
  } catch { await chrome.action.openPopup().catch(()=>{}); }
});

// Remove retired preferences and caches during legacy upgrades.
async function removeRetiredEngines(){
 await chrome.storage.local.remove(['contextModel','nativeTranslation']);
 if(typeof caches!=='undefined'){
  const names=await caches.keys();
  await Promise.all(names.filter(n=>n.startsWith('panel-reader-fumeto-')).map(n=>caches.delete(n)));
 }
}
chrome.runtime.onInstalled.addListener(()=>{removeRetiredEngines().catch(error=>console.warn('Retired model cleanup:',error));});

chrome.storage.onChanged.addListener((changes,area)=>{
 if(area==='local' && changes.corrections)
  chrome.runtime.sendMessage({type:'engine',op:'clear-cache',owner:'extension'}).catch(()=>{});
});
