'use strict';
const byId = id => document.getElementById(id);
const languages = ['Auto','Japanese','Korean','Chinese','Traditional Chinese'];
const source = byId('source'), context = byId('context'), launch = byId('launch');
function status(message, error=false) {
  byId('status').textContent=message;
  byId('status').classList.toggle('error',error);
}
async function countCorrections() {
  const {corrections=[]} = await chrome.storage.local.get('corrections');
  const count=Array.isArray(corrections)?corrections.length:0;
  byId('learn-count').textContent=count+' saved correction'+(count===1?'':'s')+' on this device.';
  byId('forget').disabled=!count;
}
async function settings() {
  const saved=await chrome.storage.local.get(['source','context','started']);
  byId('guide').open = !saved.started;
  source.value=languages.includes(saved.source)?saved.source:'Auto';
  context.checked=saved.context!==false;
  await countCorrections();
  const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
  if(!tab?.id)return;
  const key='reader:'+tab.id;
  const live=(await chrome.storage.session.get(key))[key];
  if(live && tab.url && new URL(tab.url).origin===live.origin){
   byId('action').textContent='Pause translation';
   status('Following page turns on this site.');
  }
}
const ready=settings().catch(()=>status('Settings could not be loaded. Default settings are ready.',true));
function save(){return chrome.storage.local.set({source:source.value,context:context.checked});}
source.onchange=context.onchange=()=>{
 byId('action').textContent='Translate visible';
 status('Start again to apply these settings.');
 save().catch(()=>status('Could not save these settings.',true));
};
launch.onclick=async()=>{
  launch.disabled=true;
  try{
    await ready;
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    if(!tab?.id||!/^https?:/.test(tab.url||''))throw Error('Open a manga website, then click Translate visible.');
    await save();
    await chrome.storage.local.set({started:true});
    status('Opening the reader…');
    await chrome.scripting.executeScript({target:{tabId:tab.id},files:['reader.js']});
    const response=await chrome.tabs.sendMessage(tab.id,{type:'start-or-pause',config:{source:source.value,context:context.checked,auto:true,target:'English',model:'local-ocr',glossary:''}});
    if(!response?.ok)throw Error('Refresh the manga page and open Manga Translator again.');
    window.close();
  }catch(error){status(/cannot access|cannot be scripted|extensions gallery/i.test(error.message)?'Chrome protects this page. Open the comic on its own website.':error.message,true);}
  finally{launch.disabled=false;}
};
byId('forget').onclick=async()=>{
  if(!confirm('Clear all saved translation corrections on this device?'))return;
  try{
    await chrome.storage.local.remove('corrections');
    await countCorrections();
    status('Saved corrections cleared. Existing pages keep visible edits.');
  }catch{status('Could not clear corrections. Open the extension and try again.',true)}
};

