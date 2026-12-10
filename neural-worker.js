'use strict';
importScripts('logic.js','neural.js');
let busy=false;
self.onmessage=async ({data:m})=>{
 if(busy)return;busy=true;
 try{if(!['scan','readRegion','restore'].includes(m.op)||!m.bitmap)throw Error('Invalid neural request');
 const c=new OffscreenCanvas(m.bitmap.width,m.bitmap.height);try{c.getContext('2d').drawImage(m.bitmap,0,0)}finally{m.bitmap.close()}
 const value=m.op==='scan'?await MangaNeural.scan(c,m.source):m.op==='readRegion'?await MangaNeural.readRegion(c,m.box,m.source):await MangaNeural.restore(c,m.box);
 self.postMessage({id:m.id,ok:true,value});
 }catch(e){self.postMessage({id:m.id,ok:false,error:e.message||String(e)})}finally{busy=false}
};
