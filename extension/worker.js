'use strict';
const root='http://127.0.0.1:8766';
const allowed=new Set(['health','submit','job','cancel','clear']);
async function request(op, data){
  if(!allowed.has(op))throw Error('Unsupported operation.');
  const {token}=await chrome.storage.local.get('token');
  if(!token)throw Error('Pair the extension with your local server first.');
  const res=await fetch(root+'/'+op,{method:'POST',headers:{'Content-Type':'application/json','X-MangaTranslator-Token':token},body:JSON.stringify(data||{}),cache:'no-store',signal:AbortSignal.timeout(12000)});
  const result=await res.json();if(!res.ok)throw Error(result.error||'Local request failed.');return result;
}
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
  if(sender.id!==chrome.runtime.id||!m||typeof m!=='object')return false;
  (async()=>{
    if(m.type==='capture'){
      if(!sender.tab||sender.frameId!==0||!/^https?:/.test(sender.tab.url||''))throw Error('Open a normal web page first.');
      const active=(await chrome.tabs.query({active:true,windowId:sender.tab.windowId}))[0];
      if(!active||active.id!==sender.tab.id)throw Error('Keep the manga tab active during capture.');
      const image=await chrome.tabs.captureVisibleTab(sender.tab.windowId,{format:'png'});
      const after=(await chrome.tabs.query({active:true,windowId:sender.tab.windowId}))[0];
      if(after?.id!==sender.tab.id)throw Error('Tab changed. Try again.');
      return {image};
    }
    if(m.type==='api')return request(m.op,m.data);
    throw Error('Unknown action.');
  })().then(value=>reply({ok:true,value}),e=>reply({ok:false,error:e.message||'Could not connect to local server.'}));return true;
});
