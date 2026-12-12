(()=>{'use strict';
if(globalThis.__panelTranslateInstalled)return;globalThis.__panelTranslateInstalled=true;
let config=null,host=null,shadow=null,toolbar=null,editor=null,overlayRoot=null,selectBox=null,status=null,autoBtn=null,originalBtn=null,closeBtn=null;
let enabled=false,busy=false,auto=false,original=false,selecting=false,drag=null,serial=0,job=null,lastPanel=null,results=[],attempts=[],context=[],timer=0,editorItem=null;
const MAX_RESULTS=40;let activePanel=null,pageStamp=null,viewTimer=0,viewportMode=false,lastViewportKey='';const imageIds=new WeakMap(), imageLoads=new WeakMap();let imageSequence=0;let retryQueue=[],retryTimer=0,toolbarDrag=null,toolbarPos=null,collapsed=false;
const directFailures=new WeakSet();let turnUntil=0,monitor=0,pageEpoch=0;const signatureCanvas=document.createElement('canvas');signatureCanvas.width=24;signatureCanvas.height=24;
const css=`:host{all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;font:13px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;color:#202824}*{box-sizing:border-box}button,input,textarea{font:inherit}button{border:1px solid #c2ccc3;border-radius:6px;background:#f7f9f5;color:#202824;font-weight:600;padding:7px 9px;cursor:pointer}button:hover{background:#e0ebe0}button:focus-visible,textarea:focus-visible,input:focus-visible{outline:3px solid #82b39a;outline-offset:2px}button[disabled]{opacity:.5;cursor:not-allowed}button.primary{background:#245642;border-color:#245642;color:white}button.primary:hover{background:#173e2e}button.on{background:#dcebdc;border-color:#7da487;color:#194a33}button.danger{color:#9b362c}#toolbar{pointer-events:auto;position:fixed;top:14px;right:14px;max-width:calc(100vw - 28px);width:390px;background:#f7f9f5;color:#202824;border:1px solid #bfc9bf;border-radius:12px;box-shadow:0 8px 30px #0003;overflow:hidden}header{display:flex;align-items:center;justify-content:space-between;background:#222a26;padding:11px 13px;color:#f4f7f0;gap:8px}header b{font-size:15px;letter-spacing:-.3px}header small{color:#c9d2cb;font-size:11px}header button{padding:3px 8px;background:#38473e;color:white;border-color:#4f6354}#controls{padding:12px;display:flex;flex-wrap:wrap;gap:6px}#status{padding:0 12px 11px;color:#56655c;font-size:12px;overflow-wrap:anywhere}#status.error{color:#9b362c}#overlays{position:fixed;inset:0;pointer-events:none;overflow:hidden}.bubble{position:fixed;display:flex;align-items:center;justify-content:center;text-align:center;white-space:normal;overflow:hidden;overflow-wrap:break-word;pointer-events:auto;background:#fff;color:#151915;border:1px solid #d3d9d2;border-radius:5px;padding:2px;font-weight:600;line-height:1.15;cursor:pointer;box-shadow:0 1px 3px #0002}.bubble .textframe{position:absolute;display:flex;align-items:center;justify-content:center;overflow:hidden;padding:1px}.bubble .words{display:block;width:100%;min-width:0;text-align:center;white-space:normal;overflow-wrap:normal;word-break:normal;font-family:Arial,Helvetica,sans-serif;font-weight:600;line-height:1.18;letter-spacing:-.01em;overflow:hidden;text-wrap:balance;scrollbar-width:none}.bubble .word-unit{display:inline-block;white-space:nowrap;overflow-wrap:normal;word-break:normal;hyphens:none;max-width:none}.bubble .words::-webkit-scrollbar{display:none}.bubble.masked{display:block;background-color:transparent;border:0;border-radius:0;box-shadow:none;padding:0}.bubble.uncertain{outline:1px dashed #b17825}.bubble:hover{cursor:pointer}.bubble:focus-visible{outline:3px solid #438563}#editor{pointer-events:auto;position:fixed;right:14px;bottom:14px;max-width:calc(100vw - 28px);width:390px;max-height:70vh;overflow:auto;background:#f7f9f5;border:1px solid #bdc9bf;border-radius:12px;padding:15px;box-shadow:0 8px 30px #0003}#editor h3{margin:0 0 8px;font-size:16px}#editor p{font-size:12px;color:#5a685e;margin:0 0 10px;overflow-wrap:anywhere}#editor label{font-size:12px;font-weight:650;display:block;margin:8px 0 5px}#editor textarea,#editor input{width:100%;border:1px solid #bac7bd;border-radius:6px;padding:7px;background:white;color:#202824}#editor textarea{min-height:80px;resize:vertical}#editor input[type=checkbox]{width:auto;margin:0 5px 0 0;accent-color:#245642}.coords{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.row{display:flex;flex-wrap:wrap;gap:7px;margin-top:12px}#selector{position:fixed;inset:0;pointer-events:auto;cursor:crosshair;background:#0002;touch-action:none}#rect{position:absolute;border:2px solid #6ed2a0;background:#a5dfbd33;pointer-events:none}.hint{position:absolute;left:16px;top:16px;background:#222a26;color:white;padding:8px 12px;border-radius:6px;pointer-events:none}header{cursor:move;touch-action:none;user-select:none}header button{cursor:pointer}#toolbar.compact{width:max-content;max-width:calc(100vw - 28px)}#toolbar.compact #controls,#toolbar.compact #status{display:none}.header-actions{display:flex;gap:5px}#editor textarea{font-size:16px;line-height:1.4}#editor p{font-size:14px}[hidden]{display:none!important}#toolbar,#editor{font-family:Inter,Arial,sans-serif;background:#fbfcf8;border:1px solid #adbab2;color:#192e29;border-radius:14px;box-shadow:0 8px 28px #14272020}#toolbar{width:305px;top:16px;right:16px}header{background:#173c33;padding:12px 13px}header b{font-size:16px;letter-spacing:-.4px}header small{color:#c9dfd3}header button{border-color:#6a8a7e;background:transparent}#controls{gap:5px;padding:10px 12px 6px}button{border-radius:7px;font-size:12px;padding:7px 8px}button.primary{background:#176451;color:#fff}#toolbar details{padding:0 12px 8px}#toolbar summary,#editor summary{cursor:pointer;color:#3d6153;font-weight:600;font-size:12px}#toolbar details>div{display:flex;flex-wrap:wrap;gap:5px;padding-top:6px}#toolbar.compact details{display:none}#status{font-size:12px;padding:2px 12px 11px}#toolbar time{font-variant-numeric:tabular-nums;color:#557165;font-size:11px;float:right;margin-left:5px}#editor h3{font-size:18px;color:#173c33}#editor textarea{font-family:inherit}#editor details{margin-top:10px}.bubble.card{border-radius:4px;background:#fffdf5;border:1px solid #384e43}
:host{color-scheme:light;--brand:#ff7554;--ink:#212033;--paper:#fffdf9;font:13px/1.45 system-ui,-apple-system,Segoe UI,sans-serif}
#toolbar,#editor{font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:var(--ink);background:var(--paper);border:1px solid #22203922;box-shadow:0 9px 30px #10101e24,0 2px 7px #10101e12;max-width:calc(100vw - 24px)}
#toolbar{width:268px;top:16px;right:16px;max-height:calc(100vh - 28px);overflow:auto}
header{background:var(--ink);padding:13px;color:white;gap:5px}
header b{letter-spacing:-.4px;font-size:15px}header b::before{content:"✦";color:var(--brand);margin-right:6px;font-size:17px}
header small{color:#dedbeb;font-size:11.5px;padding-left:20px;display:block}
header button{background:#ffffff10;color:#fff;border:1px solid #ffffff36;border-radius:7px;width:26px;height:26px;line-height:20px;padding:0;font-size:16px}
header button:hover{background:#ffffff36}button{background:white;color:var(--ink);border:1px solid #cfced7;font-size:12.5px;font-weight:600;padding:8px;border-radius:8px}
button:hover{background:#efedf5}button.primary{background:var(--brand);color:#211c2a;border-color:transparent}
button.primary:hover{background:#ff896e}button:focus-visible,input:focus-visible,summary:focus-visible,textarea:focus-visible{outline:3px solid #8760d7}
#controls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;padding:13px 13px 8px}
#controls button:first-child{grid-column:1/-1;font-size:14px;line-height:22px;font-weight:700}
#toolbar details{padding:0 13px 11px}#toolbar summary,#editor summary{font-size:12.5px;color:#554f6e}
#status{background:#f1eff5;color:#504a61;font-size:12px;line-height:1.5;padding:10px 13px}
#status.error{color:#9c3524;background:#fff0ea}
#toolbar.compact header small,#toolbar.compact .track{display:none}
.track{height:3px;background:#e9e5eb;overflow:hidden}
.track span{display:block;background:#ea5937;height:100%;transition:width .28s}
.track span.indeterminate{width:42%;animation:travel 1.4s ease-in-out infinite alternate}
@keyframes travel{from{transform:translateX(-40%)}to{transform:translateX(180%)}}
@media(prefers-reduced-motion:reduce){.track span.indeterminate{animation:none}.track span{transition:none}}
#editor{width:324px}#editor h3{color:var(--ink);letter-spacing:-.4px}
#editor p{color:#514a63}#editor textarea,#editor input{border-color:#c4bed0}#editor input[type=checkbox]{accent-color:#493b6f}
.bubble:hover,.bubble:focus-visible{outline:2px solid var(--brand)}
#rect{border-color:var(--brand);background:#ff755422}.hint{background:var(--ink)}`;
function el(tag,text){const e=document.createElement(tag);if(text!=null)e.textContent=text;return e}
function btn(text,fn,cls=''){const b=el('button',text);b.type='button';b.className=cls;b.addEventListener('click',fn);return b}
let peeking=false, scanTimerDue=0, sweepGeneration=0, visualBase=null, checkingPixels=false, nextProbe=0, internalScrollTimer=0;
function setStatus(t,err=false){if(status){status.textContent=t;status.className=err?'error':''}}
let progressTrack=null,progressFill=null,route=null;
function progress(done,total){
 if(!progressTrack)return;
 progressTrack.hidden=!busy;
 const definite=Number.isFinite(done)&&total>0&&done<total;
 if(definite){
  const value=Math.max(0,Math.min(99,Math.round(100*done/total)));
  progressFill.style.width=value+'%';
  progressTrack.setAttribute('aria-valuenow',String(value));
 }else{
  progressTrack.removeAttribute('aria-valuenow');
  progressFill.style.width='';
 }
 progressFill.classList.toggle('indeterminate',!definite);
}
function updateButtons(){
 if(!toolbar)return;
 if(route)route.textContent=(config?.source==='Auto'?'Auto-detect':config?.source||'Auto-detect')+' → English';
 toolbar.setAttribute('aria-busy',String(busy));
 if(!busy||progressTrack?.hidden)progress();
 autoBtn.setAttribute('aria-pressed',String(auto));
 autoBtn.textContent=auto?'Translate visible · On':'Translate visible';
 autoBtn.title=auto?'Click to pause automatic translation':'Translate this view and follow page turns';
 originalBtn.textContent=original?'Show translation':'Show original';
 originalBtn.setAttribute('aria-pressed',String(original));
 toolbar.querySelector('[data-select]').disabled=selecting;
 toolbar.querySelector('[data-retry]').disabled=busy||selecting;
 toolbar.querySelector('[data-clear]').disabled=!results.length&&!attempts.length;
}
function toggleVisible(){
 if(auto){stopAll();return}
 endSelect();auto=true;saveSession();updateButtons();
 setStatus('Reading visible pages. Press Translate visible again to pause.');
 schedule(0);
}
function create(){host=document.createElement('div');host.setAttribute('data-paneltranslate','');shadow=host.attachShadow({mode:'closed'});const s=el('style',css);shadow.append(s);overlayRoot=el('div');overlayRoot.id='overlays';shadow.append(overlayRoot);toolbar=el('div');toolbar.id='toolbar';const head=el('header'),label=el('div');route=el('small');label.append(el('b','Manga Translator'),route);toolbar.setAttribute('role','region');toolbar.setAttribute('aria-label','Manga Translator');closeBtn=btn('×',close);closeBtn.setAttribute('aria-label','Close translator');const actions=el('div');actions.className='header-actions';const minimize=btn(collapsed?'+':'−',()=>{collapsed=!collapsed;toolbar.classList.toggle('compact',collapsed);minimize.textContent=collapsed?'+':'−';minimize.setAttribute('aria-label',collapsed?'Expand translator':'Minimise translator');minimize.setAttribute('aria-expanded',String(!collapsed));clampToolbar()});minimize.setAttribute('aria-label',collapsed?'Expand translator':'Minimise translator');minimize.setAttribute('aria-expanded',String(!collapsed));actions.append(minimize,closeBtn);head.append(label,actions);toolbar.append(head);toolbar.classList.toggle('compact',collapsed);bindToolbarDrag(head);const controls=el('div');controls.id='controls';autoBtn=btn('Translate visible',toggleVisible,'primary');autoBtn.dataset.translate='';
 const select=btn('Select area',startSelect);select.dataset.select='';
 originalBtn=btn('Show original',()=>{original=!original;layout();updateButtons()});
 const clear=btn('Clear overlays',()=>{if(!confirm('Clear translated overlays and reading context from this tab?'))return;interruptScan();results=[];attempts=[];context=[];lastPanel=null;lastViewportKey='';render();setStatus('Overlays cleared.');if(auto)schedule(450)});clear.dataset.clear='';const retry=btn('Retry missed',retryMissed);retry.dataset.retry='';controls.append(autoBtn,select,originalBtn);toolbar.append(controls);
 const more=el('details'),summary=el('summary','More options'),secondary=el('div');
 secondary.append(retry,clear);more.append(summary,secondary);toolbar.append(more);originalBtn.title='Hold O to peek at the original';status=el('div');status.id='status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');progressTrack=el('div');progressTrack.className='track';progressTrack.hidden=true;
progressTrack.setAttribute('role','progressbar');progressTrack.setAttribute('aria-label','Reading page');
progressFill=el('span');progressTrack.append(progressFill);toolbar.append(progressTrack,status);shadow.append(toolbar);editor=el('div');editor.id='editor';editor.hidden=true;shadow.append(editor);document.documentElement.append(host);clampToolbar();updateButtons()}
function clampPoint(x,y,w,h,vw,vh){return {x:Math.max(0,Math.min(Math.max(0,vw-w),x)),y:Math.max(0,Math.min(Math.max(0,vh-h),y))}}
function clampToolbar(){if(!toolbar||!toolbarPos)return;const r=toolbar.getBoundingClientRect();toolbarPos=clampPoint(toolbarPos.x,toolbarPos.y,r.width,r.height,innerWidth,innerHeight);toolbar.style.left=toolbarPos.x+'px';toolbar.style.top=toolbarPos.y+'px';toolbar.style.right='auto'}
function bindToolbarDrag(head){head.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('button'))return;const r=toolbar.getBoundingClientRect();toolbarDrag={id:e.pointerId,dx:e.clientX-r.left,dy:e.clientY-r.top};head.setPointerCapture(e.pointerId);e.preventDefault()});head.addEventListener('pointermove',e=>{if(!toolbarDrag||toolbarDrag.id!==e.pointerId)return;toolbarPos={x:e.clientX-toolbarDrag.dx,y:e.clientY-toolbarDrag.dy};clampToolbar()});const end=e=>{if(toolbarDrag?.id===e.pointerId)toolbarDrag=null};head.addEventListener('pointerup',end);head.addEventListener('pointercancel',end);head.addEventListener('lostpointercapture',end)}
function viewport(){return {w:document.documentElement.clientWidth||innerWidth,h:document.documentElement.clientHeight||innerHeight}}
function visibleRect(r){const v=viewport(),l=Math.max(0,r.left),t=Math.max(0,r.top),rr=Math.min(v.w,r.right),b=Math.min(v.h,r.bottom);return {left:l,top:t,right:rr,bottom:b,width:rr-l,height:b-t}}
function comicVisible(node,r){if(!node.isConnected||r.width<100||r.height<100)return false;const c=visibleRect(r);if(c.width<80||c.height<80)return false;for(const x of [.2,.5,.8])for(const y of [.3,.65]){const hits=document.elementsFromPoint(c.left+c.width*x,c.top+c.height*y).filter(e=>e!==host);if(hits[0]===node||hits[0]?.contains(node)&&hits.includes(node))return true}return false}
function canvasSignature(node){try{const g=signatureCanvas.getContext('2d',{willReadFrequently:true});g.clearRect(0,0,24,24);g.drawImage(node,0,0,24,24);const a=g.getImageData(0,0,24,24).data;let h=2166136261;for(let i=0;i<a.length;i+=4){h=Math.imul(h^(a[i]>>4),16777619);h=Math.imul(h^(a[i+1]>>4),16777619);h=Math.imul(h^(a[i+2]>>4),16777619)}return h>>>0}catch{signatureCanvas.width=24;return null}}
function candidate(img){if(!img.isConnected||!img.complete||img.naturalWidth<220||img.naturalHeight<180)return null;const r=img.getBoundingClientRect(),c=visibleRect(r);if(!comicVisible(img,r)||r.width<220||r.height<180||c.width<180||c.height<150||c.width*c.height<42000)return null;const style=getComputedStyle(img);if(style.visibility!=='visible'||style.display==='none'||Number(style.opacity)===0)return null;return {image:img,rect:c,anchor:{x:(c.left-r.left)/r.width,y:(c.top-r.top)/r.height,w:c.width/r.width,h:c.height/r.height},src:img.currentSrc||img.src};}
function axisTiles(n){const size=Math.min(n,1600),step=Math.floor(size*.8),out=[];for(let x=0;;x+=step){const a=Math.min(x,n-size);out.push([a,size]);if(a+size>=n)break}return out}
function directCandidates(img){if(directFailures.has(img)||!img.isConnected||!img.complete||img.naturalWidth<220||img.naturalHeight<180)return [];const r=img.getBoundingClientRect(),style=getComputedStyle(img),src=img.currentSrc||img.src,v=viewport();if(!comicVisible(img,r)||r.width<220||r.height<180||style.visibility!=='visible'||style.display==='none'||Number(style.opacity)===0||!['fill','contain'].includes(style.objectFit)||Math.abs(r.width/r.height-img.naturalWidth/img.naturalHeight)>.04)return [];try{const u=new URL(src,location.href);if(u.origin!==location.origin&&!img.crossOrigin&&!['data:','blob:'].includes(u.protocol))return []}catch{return []}const out=[];for(const [x,w] of axisTiles(img.naturalWidth))for(const [y,h] of axisTiles(img.naturalHeight)){const anchor={x:x/img.naturalWidth,y:y/img.naturalHeight,w:w/img.naturalWidth,h:h/img.naturalHeight};const rect={left:r.left+anchor.x*r.width,top:r.top+anchor.y*r.height,width:anchor.w*r.width,height:anchor.h*r.height};rect.right=rect.left+rect.width;rect.bottom=rect.top+rect.height;if(rect.bottom<=0||rect.top>=v.h||rect.right<=0||rect.left>=v.w)continue;const c=visibleRect(rect),area=Math.max(0,c.width)*Math.max(0,c.height);out.push({image:img,src,rect,anchor,direct:true,pixels:[x,y,w,h],priority:area>0?1e8+area:-rect.top})}return out}
function position(p){if(p.pageEpoch!==undefined&&p.pageEpoch!==pageEpoch)return null;if(p.image){if(!p.image.isConnected||(p.image.currentSrc||p.image.src)!==p.src)return null;const r=p.image.getBoundingClientRect();if(!r.width||!r.height||!p.image.checkVisibility({visibilityProperty:true,opacityProperty:true}))return null;return {left:r.left+p.anchor.x*r.width,top:r.top+p.anchor.y*r.height,width:r.width*p.anchor.w,height:r.height*p.anchor.h}}return {left:p.docLeft-scrollX,top:p.docTop-scrollY,width:p.rect.width,height:p.rect.height}}
function overlap(a,b){if(a.image!==b.image||a.src!==b.src)return false;if(!a.image)return false;const x=Math.max(a.anchor.x,b.anchor.x),y=Math.max(a.anchor.y,b.anchor.y),x2=Math.min(a.anchor.x+a.anchor.w,b.anchor.x+b.anchor.w),y2=Math.min(a.anchor.y+a.anchor.h,b.anchor.y+b.anchor.h);return Math.max(0,x2-x)*Math.max(0,y2-y)/Math.max(1e-9,b.anchor.w*b.anchor.h)>.82}
function visiblePanels(force=false){return [...document.images].flatMap(img=>{const d=directCandidates(img);return d.length?d:[candidate(img)].filter(Boolean)}).filter(p=>force?isPanelVisible(p):!attempts.some(a=>!a.manual&&overlap(a,p))).sort((a,b)=>(b.priority??(1e8+b.rect.width*b.rect.height))-(a.priority??(1e8+a.rect.width*a.rect.height)))}
function findPanel(force=false){return visiblePanels(force)[0]||null}
// Trim old attempt records on long, virtualized chapters without discarding live overlays.
function recordAttempt(p){
 attempts.push(p);
 if(attempts.length>160)attempts=attempts.filter((a,i)=>i>=attempts.length-120||isPanelVisible(a));
}
function wait(ms){return new Promise(r=>setTimeout(r,ms))}
function nextFrame(){return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))}
async function message(m){
 let timer;
 try{
  const r=await Promise.race([chrome.runtime.sendMessage(m),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('The reader could not connect. Open the toolbar and choose Translate again.')),m.type==='capture'?12000:10000)})]);
  if(!r?.ok)throw Error(r?.error||'Open the extension to restart the reader.');
  return r.value;
 }finally{clearTimeout(timer)}
}
function sourceHint(p){
 const code=(p.image?.closest('[lang]')?.lang || document.documentElement.lang || '').toLowerCase();
 if(/^ja(?:-|$)/.test(code))return 'Japanese';
 if(/^ko(?:-|$)/.test(code))return 'Korean';
 if(/^zh-(?:hant|tw|hk|mo)/.test(code))return 'Traditional Chinese';
 if(/^zh(?:-|$)/.test(code))return 'Chinese';
 return null;
}
const api=(op,data={})=>message({type:'api',op,data});
function saveSession(){api('reader-session',{auto:enabled&&auto,config}).catch(()=>{})}
async function capture(p,epoch){if(p.direct){try{if(epoch!==serial)throw Error('Cancelled');if(!position(p))throw Error('Image changed');const [x,y,w,h]=p.pixels,canvas=document.createElement('canvas');const scale=Math.min(1,(p.recovery||p.selected?2000:1800)/Math.max(w,h));canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));canvas.getContext('2d',{alpha:false}).drawImage(p.image,x,y,w,h,0,0,canvas.width,canvas.height);let encoded=canvas.toDataURL('image/png').split(',')[1];if(encoded.length>11500000){const smaller=document.createElement('canvas'),ratio=Math.min(.85,Math.sqrt(11000000/encoded.length)*.93);smaller.width=Math.max(1,Math.round(canvas.width*ratio));smaller.height=Math.max(1,Math.round(canvas.height*ratio));smaller.getContext('2d',{alpha:false}).drawImage(canvas,0,0,smaller.width,smaller.height);encoded=smaller.toDataURL('image/png').split(',')[1]}return encoded}catch(e){if(epoch!==serial)throw e;directFailures.add(p.image);if(p.selected){p.direct=false}else{const fallback=candidate(p.image);if(!fallback)throw Error('Original image is not readable; scroll to it and retry.');Object.assign(p,fallback,{direct:false,priority:undefined})}}}const initial=position(p);if(!initial)throw Error('Image changed. Try again.');const c=visibleRect({...initial,right:initial.left+initial.width,bottom:initial.top+initial.height});if(c.width<(p.selected?12:40)||c.height<(p.selected?12:40))throw Error('Region is no longer visible.');const before={x:scrollX,y:scrollY,w:innerWidth,h:innerHeight};host.style.setProperty('visibility','hidden','important');try{await nextFrame();if(epoch!==serial)throw Error('Cancelled');const {image}=await message({type:'capture'});const now=position(p);if(!now||Math.abs(now.left-initial.left)>3||Math.abs(now.top-initial.top)>3||Math.abs(now.width-initial.width)>3||Math.abs(now.height-initial.height)>3||before.x!==scrollX||before.y!==scrollY||before.w!==innerWidth||before.h!==innerHeight)throw Error('Page moved during capture. Pause scrolling and try again.');const bitmap=new Image();bitmap.src=image;await bitmap.decode();const sx=bitmap.naturalWidth/innerWidth,sy=bitmap.naturalHeight/innerHeight;const scale=Math.min(1,1800/Math.max(c.width*sx,c.height*sy));const canvas=document.createElement('canvas');canvas.width=Math.max(p.selected?12:40,Math.round(c.width*sx*scale));canvas.height=Math.max(p.selected?12:40,Math.round(c.height*sy*scale));const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,c.left*sx,c.top*sy,c.width*sx,c.height*sy,0,0,canvas.width,canvas.height);if(p.image){const r=p.image.getBoundingClientRect();p.anchor={x:(c.left-r.left)/r.width,y:(c.top-r.top)/r.height,w:c.width/r.width,h:c.height/r.height}}else{p.docLeft=c.left+scrollX;p.docTop=c.top+scrollY;p.captureX=scrollX;p.captureY=scrollY;p.rect=c}return canvas.toDataURL('image/png').split(',')[1]}finally{if(host)host.style.removeProperty('visibility')}}
async function translatePanel(p){if(!enabled||busy||selecting||Date.now()<turnUntil)return;p.pageEpoch=pageEpoch;if(results.length>=MAX_RESULTS){const oldest=results.findIndex(item=>!isPanelVisible(item));if(oldest>=0){const item=results.splice(oldest,1)[0];attempts=attempts.filter(a=>a.image!==item.image||a.src!==item.src);render()}}busy=true;activePanel=p;const epoch=++serial,started=performance.now();updateButtons();let localJob=null,entry=null,seen=new Map();function apply(list){if(epoch!==serial||p.pageEpoch!==pageEpoch||!Array.isArray(list))return;let changed=false;const displaced=[];for(const v of list){if((!v.clean_patch&&!v.textCard)||!Array.isArray(v.box)||!v.translation)continue;const k=v.box.join(',')+'|'+v.source;if(seen.has(k)){const old=seen.get(k);if(old&&entry?.regions.includes(old)&&v.contextual&&!old.contextual&&!old.edited&&old.translation===old.originalTranslation){old.translation=v.translation;old.originalTranslation=v.translation;old.contextual=true;old.directTranslation=v.directTranslation;old.uncertain=!!v.uncertain;old.semanticWarnings=v.semanticWarnings||[];changed=true}continue;}
 const duplicates=results.flatMap(old=>old.regions.filter(w=>duplicateRegion(p,v,old,w)).map(prev=>({old,prev})));if(p.selected&&duplicates.some(({old,prev})=>!selectionCovers(p,old,prev))){seen.set(k,null);return}
 if(duplicates.length){if(!p.selected&&duplicates.some(({prev})=>prev.edited||prev.hidden||prev.manualSelection)){seen.set(k,null);continue}const upgrade=!!p.selected||v.full_bubble&&duplicates.every(({prev})=>!prev.full_bubble||(p.recovery&&prev.uncertain&&!v.uncertain&&v.confidence>=prev.confidence-5));if(!upgrade){seen.set(k,null);continue}for(const {old,prev} of duplicates){if(p.selected)displaced.push({old,prev});old.regions.splice(old.regions.indexOf(prev),1);changed=true}}
 if(!entry){entry={...p,regions:[]};results.push(entry)}const item={...v,box:[...v.box],original:[...v.box],originalTranslation:v.translation,manualSelection:!!p.selected,hidden:false};seen.set(k,item);entry.regions.push(item);changed=true}
 if(changed){results=results.filter(x=>x===entry||x.regions.length);render();if(p.selected&&entry?.regions.some(v=>v.unfit)){entry.regions=entry.regions.filter(v=>!v.unfit);for(const {old,prev} of displaced){if(!results.includes(old))results.push(old);old.regions.push(prev)}results=results.filter(x=>x.regions.length);render()}}}

try{setStatus(p.selected?'Capturing selected area…':'Capturing comic…');const image=await capture(p,epoch);if(epoch!==serial)return;const cfg={source:config.source,hint:sourceHint(p),target:'English',model:'local-ocr',manual:!!p.manual,selected:!!p.selected,context:!p.selected&&config.context!==false,recovery:!!p.recovery,priorBoxes:p.recovery&&!p.selected?priorBoxes(p):[]};let submitted;const until=Date.now()+(p.selected?35000:2500);for(;;){if(epoch!==serial)return;try{submitted=await api('submit',{image,settings:cfg});break}catch(err){if(Date.now()>=until||!/finishing another page|another page is processing/i.test(err.message))throw err;setStatus('Stopping previous scan…');await wait(350)}}localJob=submitted.id;if(epoch!==serial){await api('cancel',{id:localJob}).catch(()=>{});return}job=localJob;const deadline=Date.now()+(p.recovery?325000:p.selected?205000:145000);let revision=0,r;
 while(epoch===serial&&Date.now()<deadline){r=await api('job',{id:localJob,since:revision});revision=r.revision||0;if(epoch!==serial)return;if(!isPanelVisible(p)||pageChanged(pageStamp,pageSnapshot())){syncView();if(epoch===serial)invalidatePage(true);return}apply(r.regions);if(['done','error','cancelled'].includes(r.state))break;progress(r.processed,r.total);setStatus((r.stage||'Reading text')+' · '+(entry?.regions.length||0)+' translated');await wait(300)}if(epoch!==serial)return;if(!r||r.state!=='done')throw Error(r?.error||'Translation stopped or timed out. Try a smaller region.');recordAttempt(p);if(!p.manual&&(isPanelVisible(p)||!lastPanel))lastPanel={...p,recovery:false};const n=entry?.regions.length||0;if(p.selected){const fitCount=entry?.regions.filter(v=>!v.unfit).length||0;setStatus(fitCount?(entry.regions.some(v=>v.uncertain)?'Selected area translated — wording may be uncertain.':'Selected area translated.')+ (auto?' Reading will continue.':''):entry?'English could not fit. Select a slightly larger area.':r.regions?.length?'Select the entire existing translation to replace it.':r.warning||'Could not read this selection. Try a tighter box around one text block.');if(status)status.removeAttribute('title');return}const stats=visibleStats(),unresolved=(r.missed??0)+(r.omitted??0);const count=stats.shown;
 const willRecover=auto&&!p.recovery&&!p.selected&&!p.manual&&(r.partial||(unresolved>0&&r.retrySuggested!==false))&&isPanelVisible(p);if(willRecover&&!retryQueue.length)retryQueue.push({...p,recovery:true});
  const summary=count===1?'1 translation visible':count+' translations visible';

 setStatus(count?summary+(willRecover?' · Checking for more':r.partial?' · Try Select area for gaps':''):willRecover?'Checking for missed text…':'No dialogue found. Try Select area.');
 if(status)status.removeAttribute('title');
 }catch(e){if(epoch===serial){const reason=e.message||'Translation failed.';
 const msg=/context invalidated|receiving end does not exist|message port closed/i.test(reason)?'The extension was updated. Reload this tab to continue.':/out of memory|allocation|memory access|array buffer|failed to fetch/i.test(reason)?'This page is too large. Use Select area for one bubble.':reason;const transient=/finishing another page|another page is processing|page moved during capture|image changed|region is no longer visible/i.test(msg);if(transient&&!p.image){lastViewportKey='';turnUntil=Date.now()+600}if(!transient&&!p.selected){attempts.push(p)}setStatus(transient?'Preparing the current page…':msg,!transient);if(!transient&&auto&&!p.recovery&&!p.manual&&!p.selected&&isPanelVisible(p)&&/timed out|took too long|worker stopped|engine stopped/i.test(msg)&&!retryQueue.length)retryQueue.push({...p,recovery:true});if(localJob)api('cancel',{id:localJob}).catch(()=>{})}}finally{if(epoch===serial){busy=false;job=null;activePanel=null;updateButtons();if(retryQueue.length)retryTimer=setTimeout(nextRetry,400);else if(auto)schedule(450);}}}
function selectionCovers(p,q,s){const a=position(p),b=position(q);if(!a||!b)return false;const x=b.left+b.width*s.box[0]/1000,y=b.top+b.height*s.box[1]/1000,w=b.width*(s.box[2]-s.box[0])/1000,h=b.height*(s.box[3]-s.box[1])/1000;if(w<=0||h<=0)return false;const overlap=Math.max(0,Math.min(x+w,a.left+a.width)-Math.max(x,a.left))*Math.max(0,Math.min(y+h,a.top+a.height)-Math.max(y,a.top));return overlap/(w*h)>=.80}
function duplicateRegion(p,r,q,s){
 if(p.image&&q.image&&(p.image!==q.image||p.src!==q.src))return false;
 const abs=(e,v)=>{const pos=position(e);if(!pos)return null;return [pos.left+pos.width*v.box[0]/1000,pos.top+pos.height*v.box[1]/1000,pos.left+pos.width*v.box[2]/1000,pos.top+pos.height*v.box[3]/1000]};
 const a=abs(p,r),b=abs(q,s);if(!a||!b)return false;
 const inter=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
 const aa=(a[2]-a[0])*(a[3]-a[1]),bb=(b[2]-b[0])*(b[3]-b[1]);if(aa<=0||bb<=0||inter<=0)return false;
 const iou=inter/(aa+bb-inter),contain=inter/Math.min(aa,bb);const canon=t=>String(t||'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}]/gu,'');
 const source=canon(r.source),eng=canon(r.translation),same=(source&&source===canon(s.source))||(eng&&eng===canon(s.translation));
 return iou>=.48||(same&&contain>=.35)||((r.full_bubble||s.full_bubble)&&contain>=.85)||contain>=.94;
}
function visibleStats(){let shown=0,unfit=0,small=0;for(const p of results){const q=position(p);if(!q)continue;for(const r of p.regions){if(r.hidden)continue;const [a,b,c,d]=r.box,x=q.left+q.width*a/1000,y=q.top+q.height*b/1000,w=q.width*(c-a)/1000,h=q.height*(d-b)/1000;if(x+w<=0||y+h<=0||x>=innerWidth||y>=innerHeight)continue;if(r.unfit||w<6||h<6){unfit++;continue}if(!original&&!peeking&&r.node&&!r.node.hidden){shown++;if(r.smallText)small++}}}return {shown,unfit,small}}
function isPanelVisible(p){const q=position(p);return !!q&&q.top<innerHeight&&q.top+q.height>0&&q.left<innerWidth&&q.left+q.width>0}
function retryMissed(){if(busy||selecting)return;clearTimeout(retryTimer);clearTimeout(timer);scanTimerDue=0;const panels=visiblePanels(true);retryQueue=panels.length?panels.slice(0,12):[viewportPanel()];nextRetry()}
function nextRetry(){if(!enabled)return;if(busy||selecting){retryTimer=setTimeout(nextRetry,400);return}while(retryQueue.length){const p=retryQueue.shift();if(!isPanelVisible(p))continue;translatePanel({...p,recovery:true});return}if(auto)schedule(650)}
function priorBoxes(p){const pos=position(p);if(!pos||!pos.width||!pos.height)return [];const out=[];for(const entry of results){const q=position(entry);if(!q||(p.image&&entry.image&&p.image!==entry.image))continue;for(const r of entry.regions){if(!r.full_bubble||r.uncertain||r.hidden||r.unfit)continue;const b=r.box.map((v,i)=>i%2?(q.top+q.height*v/1000-pos.top)*1000/pos.height:(q.left+q.width*v/1000-pos.left)*1000/pos.width);if(b.every(v=>v>=-2&&v<=1002))out.push(b.map(v=>Math.max(0,Math.min(1000,Math.round(v)))));if(out.length>=150)return out}}return out}
function viewportPanel(){viewportMode=true;lastViewportKey=location.href+'|'+scrollX+'|'+scrollY;const v=viewport(),canvases=[...document.querySelectorAll('canvas')].filter(n=>n.width>=220&&n.height>=180&&comicVisible(n,n.getBoundingClientRect())).map(n=>visibleRect(n.getBoundingClientRect())).filter(c=>c.width>=180&&c.height>=150),rect=canvases.length?{left:Math.min(...canvases.map(c=>c.left)),top:Math.min(...canvases.map(c=>c.top)),right:Math.max(...canvases.map(c=>c.right)),bottom:Math.max(...canvases.map(c=>c.bottom))}:{left:0,top:0,right:v.w,bottom:v.h};rect.width=rect.right-rect.left;rect.height=rect.bottom-rect.top;return {image:null,src:'',rect,docLeft:rect.left+scrollX,docTop:rect.top+scrollY,manual:true,recovery:false}}
function manualTranslate(){if(busy||selecting)return;retryQueue=[];clearTimeout(retryTimer);const p=findPanel(true);translatePanel({... (p||viewportPanel()),recovery:false})}

function pageMarker(){
 const e=document.querySelector('[aria-current="page"],[data-current-page],[data-page-current]');
 return e ? [e.getAttribute('data-current-page'),e.getAttribute('data-page-current'),e.getAttribute('aria-label'),e.getAttribute('href'),(e.textContent||'').trim().slice(0,70)].join('|') : '';
}
function readerLayers(){
 const {w,h}=viewport(),parts=new Set();
 for(const x of [.16,.46,.78])for(const y of [.27,.7]){
  for(const el of document.elementsFromPoint(w*x,h*y)){
   if(el===host||el===document.body||el===document.documentElement)continue;
   if(el.tagName==='IFRAME'){if(!imageIds.has(el))imageIds.set(el,++imageSequence);parts.add('frame:'+imageIds.get(el)+'|'+el.src);break}
   if(el.tagName==='IMG'||el.tagName==='CANVAS')break;
   const bg=getComputedStyle(el).backgroundImage;
   if(bg.includes('url(')&&el.clientWidth>160&&el.clientHeight>140){parts.add(bg);break}
  }
 }
 return [...parts].sort().join('|');
}
function navTarget(event){
 const el=event.target instanceof Element?event.target.closest('a,button,[role=button],[aria-label],[class*="next" i],[class*="prev" i]'):null;
 if(!el||event.composedPath().includes(host))return false;
 const name=[el.getAttribute('rel'),el.getAttribute('aria-label'),el.title,el.getAttribute('class'),(el.textContent||'').trim().slice(0,36)].join(' ');
 return /next|prev(?:ious)?|page[-_ ]?(?:forward|back)|次の?ページ|前の?ページ|次へ|前へ|下一[頁页]|上一[頁页]|다음|이전|^[\s›»‹«→←]+$/i.test(name);
}
window.addEventListener('click',e=>{if(navTarget(e))pageTurn()},{capture:true,passive:true});
window.addEventListener('keydown',e=>{if(enabled&&!selecting&&!editable(e)&&['ArrowLeft','ArrowRight','PageUp','PageDown'].includes(e.key))pageTurn()},{capture:true});
let swipe=null;
window.addEventListener('touchstart',e=>{const pt=e.touches[0];swipe=enabled&&pt&&!e.composedPath().includes(host)?[pt.clientX,pt.clientY]:null},{passive:true});
window.addEventListener('touchend',e=>{const pt=e.changedTouches[0];if(swipe&&pt&&Math.abs(pt.clientX-swipe[0])>45&&Math.abs(pt.clientX-swipe[0])>1.5*Math.abs(pt.clientY-swipe[1]))pageTurn();swipe=null},{passive:true});
document.addEventListener('scroll',e=>{
 if(!enabled||e.target===document||e.target===window||e.composedPath().includes(host))return;
 if(results.some(p=>!p.image)||activePanel&&!activePanel.image){clearTimeout(internalScrollTimer);turnUntil=Date.now()+240;invalidatePage(true);internalScrollTimer=setTimeout(syncView,250)}
 else{layout();viewChanged()}
},{capture:true,passive:true});

async function checkOpaqueView(){
 if(checkingPixels||document.hidden||!auto||Date.now()<nextProbe||selecting||original||peeking)return;
 const generation=sweepGeneration;checkingPixels=true;nextProbe=Date.now()+1500;
 const {w,h}=viewport();
 const masked=new Uint8Array(32*24);
 const masks=[toolbar,editor,...(overlayRoot?.children||[])].filter(node=>node&&!node.hidden).map(node=>node.getBoundingClientRect());
 for(let y=0;y<24;y++)for(let x=0;x<32;x++){
  const l=x*w/32,t=y*h/24,r=(x+1)*w/32,b=(y+1)*h/24;
  masked[y*32+x]=masks.some(a=>l<a.right&&r>a.left&&t<a.bottom&&b>a.top)?1:0;
 }
 try{
  const result=await message({type:'watch'});
  if(!enabled||generation!==sweepGeneration||!Array.isArray(result?.pixels)||result.pixels.length!==768)return;
  const sample={pixels:result.pixels,masked,x:scrollX,y:scrollY,w,h};
  const prev=visualBase;visualBase=sample;
  if(!prev||prev.x!==sample.x||prev.y!==sample.y||prev.w!==w||prev.h!==h)return;
  let used=0, changed=0;const zones=new Set();
  for(let y=2;y<22;y++)for(let x=1;x<31;x++){const i=y*32+x;if(masked[i]||prev.masked[i])continue;used++;if(Math.abs(prev.pixels[i]-sample.pixels[i])>18){changed++;zones.add((x>>3)+4*(y>>3))}}
  if(used>=45&&changed>=Math.max(12,used*.13)&&zones.size>=2){pageTurn();visualBase=sample}
 }catch{/* Tab capture can be unavailable while the tab or its window is inactive. */}
 finally{checkingPixels=false}
}
function pageSnapshot(){const visible=[],canvases=[];for(const img of document.images){const p=candidate(img);if(!p)continue;if(!imageIds.has(img))imageIds.set(img,++imageSequence);const style=getComputedStyle(img);const marker=img.closest('[data-page],[data-page-index],[data-index]');visible.push([imageIds.get(img),p.src,imageLoads.get(img)||0,img.naturalWidth,img.naturalHeight,style.objectPosition,marker?.getAttribute('data-page'),marker?.getAttribute('data-page-index'),marker?.getAttribute('data-index')].join('|'))}for(const node of document.querySelectorAll('canvas')){const r=node.getBoundingClientRect();if(node.width<220||node.height<180||r.width<220||r.height<180||!comicVisible(node,r))continue;if(!imageIds.has(node))imageIds.set(node,++imageSequence);canvases.push({id:imageIds.get(node),hash:canvasSignature(node),left:Math.round(r.left),top:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height)})}return {url:location.href,images:visible.sort(),canvases,x:scrollX,y:scrollY,marker:pageMarker(),layers:readerLayers()}}
function pageChanged(before,after){if(!before)return false;if(before.url!==after.url||before.marker!==after.marker)return true;if(Math.abs(before.y-after.y)>4||Math.abs(before.x-after.x)>4)return false;if(before.images.some(x=>!after.images.includes(x))||before.layers!==after.layers)return true;const a=before.canvases||[],b=after.canvases||[];if(a.length!==b.length)return true;for(const x of a){const y=b.find(z=>z.id===x.id);if(!y||x.hash!==null&&y.hash!==null&&x.hash!==y.hash||Math.abs(x.w-y.w)>8||Math.abs(x.h-y.h)>8||Math.abs(x.left-y.left)>40&&Math.abs(before.x-after.x)<5||Math.abs(x.top-y.top)>40&&Math.abs(before.y-after.y)<5)return true}return false}
function invalidatePage(retainImages=false){if(!retainImages)viewportMode=false;pageEpoch++;sweepGeneration++;visualBase=null;nextProbe=0;endSelect();retryQueue=[];clearTimeout(retryTimer);lastViewportKey='';serial++;const old=job;job=null;activePanel=null;busy=false;clearTimeout(timer);scanTimerDue=0;
 results=retainImages?results.filter(p=>p.image&&p.image.isConnected&&(p.image.currentSrc||p.image.src)===p.src):[];
 attempts=retainImages?attempts.filter(p=>p.image&&p.image.isConnected&&(p.image.currentSrc||p.image.src)===p.src):[];
 for(const p of [...results,...attempts])p.pageEpoch=pageEpoch;
 context=[];lastPanel=null;if(editor){editor.hidden=true;editorItem=null}if(overlayRoot)render();if(old)api('cancel',{id:old}).catch(()=>{});setStatus(auto?'Reading the next page…':'Page changed. Ready to translate.');updateButtons();if(auto)schedule(Math.max(850,turnUntil-Date.now()))}
function syncView(){if(!enabled)return;const next=pageSnapshot(),changed=pageChanged(pageStamp,next);const moved=pageStamp&&(Math.abs(next.y-pageStamp.y)>Math.max(80,innerHeight*.18)||Math.abs(next.x-pageStamp.x)>80);const invalid=activePanel&&(!position(activePanel)||!isPanelVisible(activePanel)||(!activePanel.image&&(moved||Math.abs(next.y-(activePanel.captureY??next.y))>Math.max(80,innerHeight*.18)||Math.abs(next.x-(activePanel.captureX??next.x))>80)));pageStamp=next;if(changed||invalid){invalidatePage(!changed);return}const shifted=p=>!p.image&&(Math.abs(next.y-(p.captureY??next.y))>Math.max(80,innerHeight*.18)||Math.abs(next.x-(p.captureX??next.x))>80);const stale=results.some(p=>shifted(p)||(p.image&&!position(p)));if(stale){results=results.filter(p=>p.image?!!position(p):!shifted(p));attempts=attempts.filter(p=>p.image?!!position(p):!shifted(p));render()}layout();if(auto&&!busy)schedule(450)}
function viewChanged(){if(!enabled)return;const next=pageSnapshot();if(pageChanged(pageStamp,next)||activePanel&&!position(activePanel)){pageStamp=next;invalidatePage();return}clearTimeout(viewTimer);viewTimer=setTimeout(syncView,100)}
function schedule(delay=450){
 if(!auto||!enabled||busy||selecting||document.hidden||retryQueue.length)return;
 const due=Math.max(Date.now()+delay,turnUntil);
 if(scanTimerDue && scanTimerDue<=due)return;
 clearTimeout(timer);scanTimerDue=due;
 timer=setTimeout(()=>{
   scanTimerDue=0;
   if(!auto||!enabled||busy||selecting||document.hidden||retryQueue.length)return;
   if(Date.now()<turnUntil){schedule(0);return}
   const p=findPanel();
   if(p){translatePanel(p);return}
   if((pageStamp?.canvases.length||!pageStamp?.images.length) && lastViewportKey!==location.href+'|'+scrollX+'|'+scrollY)translatePanel(viewportPanel());
 },Math.max(0,due-Date.now()));
}
function stopAll(persist=true){if(activePanel&&!activePanel.image)lastViewportKey='';scanTimerDue=0;retryQueue=[];clearTimeout(retryTimer);serial++;auto=false;if(persist)saveSession();busy=false;activePanel=null;clearTimeout(timer);if(job){api('cancel',{id:job}).catch(()=>{});job=null}endSelect();setStatus('Paused. Press Translate visible to start again.');updateButtons()}
function interruptScan(){const resume=auto;stopAll(false);auto=resume;updateButtons()}
function startSelect(){if(!enabled||selecting)return;interruptScan();if(editor){editor.hidden=true;editorItem=null}setStatus('Drag around one bubble or text block.');selecting=true;updateButtons();selectBox=el('div');selectBox.id='selector';const rect=el('div');rect.id='rect';rect.hidden=true;const hint=el('div','Drag tightly around one text block. Esc to cancel.');hint.className='hint';selectBox.append(rect,hint);shadow.append(selectBox);selectBox.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={x:e.clientX,y:e.clientY};selectBox.setPointerCapture(e.pointerId);rect.hidden=false;rect.style.cssText='left:'+drag.x+'px;top:'+drag.y+'px;width:0;height:0'});selectBox.addEventListener('pointermove',e=>{if(!drag)return;rect.style.cssText='left:'+Math.min(drag.x,e.clientX)+'px;top:'+Math.min(drag.y,e.clientY)+'px;width:'+Math.abs(e.clientX-drag.x)+'px;height:'+Math.abs(e.clientY-drag.y)+'px'});selectBox.addEventListener('pointerup',e=>{if(!drag)return;const a={left:Math.min(drag.x,e.clientX),top:Math.min(drag.y,e.clientY),right:Math.max(drag.x,e.clientX),bottom:Math.max(drag.y,e.clientY)};a.width=a.right-a.left;a.height=a.bottom-a.top;endSelect();if(a.width<12||a.height<12){setStatus('Select a region at least 12 × 12 pixels.');return}const image=[...document.images].find(im=>{const r=im.getBoundingClientRect();return comicVisible(im,r)&&a.left>=r.left&&a.right<=r.right&&a.top>=r.top&&a.bottom<=r.bottom});if(image){const r=image.getBoundingClientRect(),anchor={x:(a.left-r.left)/r.width,y:(a.top-r.top)/r.height,w:a.width/r.width,h:a.height/r.height},style=getComputedStyle(image),direct=image.complete&&image.naturalWidth>0&&image.naturalHeight>0&&!directFailures.has(image)&&['fill','contain'].includes(style.objectFit)&&Math.abs(r.width/r.height-image.naturalWidth/image.naturalHeight)<.01;const pixels=[anchor.x*image.naturalWidth,anchor.y*image.naturalHeight,anchor.w*image.naturalWidth,anchor.h*image.naturalHeight];translatePanel({manual:true,selected:true,image,rect:a,anchor,src:image.currentSrc||image.src,direct,pixels})}else translatePanel({manual:true,selected:true,image:null,rect:a,docLeft:a.left+scrollX,docTop:a.top+scrollY,src:''})});selectBox.addEventListener('pointercancel',endSelect)}
function endSelect(){const wasSelecting=selecting;selecting=false;drag=null;if(selectBox){selectBox.remove();selectBox=null}updateButtons();if(wasSelecting&&auto)schedule(450)}
function render(){if(!overlayRoot)return;const live=new Set();for(const entry of results){for(const region of entry.regions){const key=JSON.stringify([region.translation,region.box,region.text_box,!!region.clean_patch,!!region.uncertain]);if(region.node?.parentNode===overlayRoot&&region.renderKey===key){live.add(region.node);continue}region.renderKey=key;const b=btn('',()=>openEdit(entry,region),'bubble'+(region.textCard?' card':'')+(region.uncertain?' uncertain':''));const frame=el('span'),words=el('span',region.translation);frame.className='textframe';words.className='words';frame.append(words);b.append(frame);if(typeof region.clean_patch==='string'&&/^[A-Za-z0-9+/=]{1,120000}$/.test(region.clean_patch)){b.classList.add('masked');b.style.backgroundImage='url(data:image/'+(region.patch_type==='png'?'png':'webp')+';base64,'+region.clean_patch+')';b.style.backgroundSize='100% 100%';b.style.color=region.ink==='#ffffff'?'#ffffff':'#111111'}const a=Array.isArray(region.text_box)?region.text_box:[0,0,1000,1000];frame.style.left=a[0]/10+'%';frame.style.top=a[1]/10+'%';frame.style.width=(a[2]-a[0])/10+'%';frame.style.height=(a[3]-a[1])/10+'%';b.title=(region.manualPlate?'Selected text backing. ': '')+(region.uncertain?'Possible meaning — uncertain. ':region.learned?'Matched a '+region.learned+'. ':region.contextual?'Checked with nearby dialogue. ':'')+region.translation+' · '+region.source+' · Click to edit.';b.setAttribute('aria-label','Edit translation: '+region.translation);region.node=b;region.frame=frame;region.words=words;region.fitKey=null;overlayRoot.append(b);live.add(b)}}for(const node of [...overlayRoot.children])if(!live.has(node))node.remove();layout();updateButtons()}
function fit(region,w,h){
 const frame=region.frame, words=region.words, fw=frame.clientWidth, fh=frame.clientHeight;
 if(fw<1||fh<1){region.unfit=true;region.node.hidden=true;return}
 const text=region.translation,key=fw+'x'+fh+'|'+text;
 if(region.fitKey===key){region.node.hidden=!!region.unfit;return}
 region.fitKey=key;region.unfit=false;region.node.hidden=false;
 frame.style.padding='0';
 const inset=Math.min(4,Math.floor(Math.min(fw,fh)*.035));
 const width=Math.max(1,fw-inset*2),height=Math.max(1,fh-inset*2);
 // Treat each complete word (including punctuation) as an atomic unit.
 // Shrink the font, never break a word just to make it look bigger.
 Object.assign(words.style,{width:width+'px',maxHeight:'none',flex:'0 0 auto',
   whiteSpace:'normal',overflow:'visible',overflowWrap:'normal',wordBreak:'normal',
   hyphens:'none',textWrap:'balance',lineHeight:'1.15',letterSpacing:'normal',transform:'none'});
 const tokens=String(text).trim().split(/\s+/u).filter(Boolean);
 const units=tokens.map(token=>{const span=document.createElement('span');span.className='word-unit';span.textContent=token;return span});
 const content=document.createDocumentFragment();
 units.forEach((unit,i)=>{if(i)content.append(document.createTextNode(' '));content.append(unit)});
 words.replaceChildren(content);
 function fits(size){
   words.style.fontSize=size+'px';
   if(words.getBoundingClientRect().height>height+.25||words.scrollWidth>width+1)return false;
   return units.every(unit=>unit.getBoundingClientRect().width<=width+.25);
 }
 let low=1,high=Math.max(1,Math.floor(Math.min(height,width,32)*4)),best=0;
 // Greedy wrap is monotonic; balanced wrap is only used after finding a size.
 words.style.textWrap='wrap';
 while(low<=high){const mid=(low+high)>>1;if(fits(mid/4)){best=mid;low=mid+1}else high=mid-1}
 if(!best){region.unfit=true;region.node.hidden=true;return}
 const size=best/4;words.style.textWrap='balance';
 if(!fits(size)){words.style.textWrap='wrap';fits(size)}
 region.smallText=size<9;
 if(region.smallText)region.node.setAttribute("aria-label","Read or edit small translation: "+region.translation);
}
function layout(){if(!overlayRoot)return;for(const p of results){const q=position(p);for(const r of p.regions){const b=r.node;if(!b)continue;if(!q||original||peeking||r.hidden||(!p.image&&(Math.abs(scrollY-(p.captureY??scrollY))>Math.max(80,innerHeight*.18)||Math.abs(scrollX-(p.captureX??scrollX))>80))){b.hidden=true;continue}const [x,y,x2,y2]=r.box;const w=q.width*(x2-x)/1000,h=q.height*(y2-y)/1000;const l=q.left+q.width*x/1000,t=q.top+q.height*y/1000;b.hidden=w<1||h<1||l+w<0||t+h<0||l>innerWidth||t>innerHeight;if(b.hidden)continue;b.style.left=l+'px';b.style.top=t+'px';b.style.width=w+'px';b.style.height=h+'px';fit(r,w,h)}}}
function openEdit(entry,r){editorItem=r;editor.replaceChildren();editor.append(el('h3',r.uncertain?'Possible meaning — uncertain':'Edit translation'),el('p','Original · '+r.source+(r.uncertain?' · This may not be what the character said.':'')),el('p',r.contextual?'First reading · '+r.directTranslation:''));if(r.learned==='corpus'&&Array.isArray(r.sourceIds)){const credit=el('p','Sentence source: Tatoeba contributors (CC BY 2.0 FR). ');for(const id of r.sourceIds){if(!/^\d{1,15}$/.test(String(id)))continue;const link=el('a',' #'+id+' ');link.href='https://tatoeba.org/en/sentences/show/'+id;link.target='_blank';link.rel='noopener noreferrer';credit.append(link)}editor.append(credit)}if(r.ocrDisagreement)editor.append(el('p','Check the original text before saving this correction.'));
const label=el('label','Translation');label.htmlFor='edit-text';const text=el('textarea');text.id='edit-text';text.maxLength=1200;text.value=r.translation;const remember=el('input');remember.type='checkbox';remember.id='remember-correction';const remLabel=el('label',' Remember this exact phrase for future pages');remLabel.prepend(remember);editor.append(label,text,remLabel);const coords=el('div');coords.className='coords';const inputs=[];for(const [i,name] of ['Left','Top','Right','Bottom'].entries()){const wrap=el('div'),lab=el('label',name),inp=el('input');inp.type='number';inp.min=0;inp.max=1000;inp.step=1;inp.value=r.box[i];inp.id='box-'+i;lab.htmlFor=inp.id;wrap.append(lab,inp);coords.append(wrap);inputs.push(inp)}const placement=el('details');placement.append(el('summary','Adjust placement'),coords);editor.append(placement);const actions=el('div');actions.className='row';actions.append(btn('Save edits',async()=>{const b=inputs.map(x=>Number(x.value));if(!text.value.trim()||b.some(x=>!Number.isInteger(x)||x<0||x>1000)||b[2]-b[0]<5||b[3]-b[1]<5){setStatus('Enter valid text and box coordinates.',true);return}r.translation=text.value.trim();r.edited=true;if(b.some((x,i)=>x!==r.box[i])){delete r.clean_patch;delete r.text_box;delete r.patch_type}r.box=b;editor.hidden=true;editorItem=null;render();setStatus('Translation updated for this tab.');if(remember.checked){try{await api('learn',{pair:r.pair,source:r.source,translation:r.translation});setStatus('Correction remembered on this device.')}catch(err){setStatus('Updated for this tab. Could not save this correction.',true)}}},'primary'),btn('Reset',()=>{text.value=r.originalTranslation;inputs.forEach((x,i)=>x.value=r.original[i])}),btn('Hide bubble',()=>{r.hidden=true;editor.hidden=true;editorItem=null;layout();setStatus('Bubble hidden. Clear overlays to start again.')},'danger'),btn('Close',()=>{editor.hidden=true;editorItem=null}));editor.append(actions);editor.hidden=false;text.focus()}
function close(){peeking=false;stopAll();api('release',{}).catch(()=>{});progressTrack=progressFill=route=editorItem=null;clearInterval(monitor);monitor=0;enabled=false;viewportMode=false;visualBase=null;sweepGeneration++;lastViewportKey='';results=[];attempts=[];context=[];lastPanel=null;if(host)host.remove();host=shadow=toolbar=editor=overlayRoot=status=null}
let viewFrame=0;
function requestView(){
 if(!enabled||viewFrame)return;
 viewFrame=requestAnimationFrame(()=>{viewFrame=0;if(enabled){layout();viewChanged()}});
}
window.addEventListener('scroll',requestView,{passive:true});window.addEventListener('resize',()=>{if(!enabled)return;clampToolbar();layout();viewChanged()},{passive:true});window.addEventListener('popstate',viewChanged);window.addEventListener('hashchange',viewChanged);document.addEventListener('load',e=>{if(enabled&&e.target instanceof HTMLImageElement){imageLoads.set(e.target,(imageLoads.get(e.target)||0)+1);viewChanged()}},{capture:true});document.addEventListener('visibilitychange',()=>{if(enabled&&!document.hidden){syncView();schedule(500)}else if(enabled&&busy){invalidatePage(true)}});function pageTurn(){if(!enabled||selecting)return;turnUntil=Date.now()+480;pageStamp=pageSnapshot();invalidatePage()}
function editable(event){return event.composedPath().some(n=>n instanceof Element && (n===host||n.matches('input,textarea,select,[contenteditable=true]')))}
window.addEventListener('keydown',e=>{if(enabled&&!selecting&&!original&&!peeking&&e.code==='KeyO'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!editable(e)){peeking=true;layout();e.preventDefault()}});
function endPeek(){if(peeking){peeking=false;layout()}}
window.addEventListener('keyup',e=>{if(e.code==='KeyO')endPeek()});
window.addEventListener('blur',endPeek);
document.addEventListener('keydown',e=>{if(enabled&&e.key==='Escape'){if(selecting)endSelect();else if(editor&&!editor.hidden)editor.hidden=true;else if(busy||auto)stopAll()}});
const observer=new MutationObserver(records=>{if(enabled&&records.some(m=>m.type==='attributes'?(m.target!==host&&(m.target.matches?.('img,canvas,video')||m.target.querySelector?.('img,canvas'))):[...m.addedNodes,...m.removedNodes].some(n=>n!==host&&n.nodeType===1)))viewChanged()});observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['src','srcset','style','class','hidden','aria-hidden']});
chrome.runtime.onMessage.addListener((m,sender,reply)=>{if(!['activate','start-or-pause','toggle-reader','resume-reader'].includes(m?.type)||sender.id!==chrome.runtime.id)return false;if(m.type==='start-or-pause'&&enabled&&config?.source===m.config?.source&&config?.context===m.config?.context){toggleVisible();reply({ok:true});return false}if(m.type==='toggle-reader'&&enabled){close();reply({ok:true});return false}if(m.type==='resume-reader'&&enabled){reply({ok:true});return false}stopAll(false);if(!host)create();const next=m.config||{};if(config&&(config.source!==next.source||config.target!==next.target||config.model!==next.model||config.glossary!==next.glossary||config.context!==next.context)){results=[];attempts=[];context=[];render()}config=next;enabled=true;auto=!!config.auto;original=false;pageStamp=pageSnapshot();clearInterval(monitor);monitor=setInterval(()=>{
 if(!enabled||document.hidden||selecting||(!auto&&!busy&&!results.length))return;
 const next=pageSnapshot();const changed=pageChanged(pageStamp,next);pageStamp=next;
 if(changed){invalidatePage();return}
 if(activePanel&&!position(activePanel)){invalidatePage(true);return}
 if(results.some(p=>p.image&&!position(p))){results=results.filter(p=>!p.image||position(p));attempts=attempts.filter(p=>!p.image||position(p));render()}
 if(viewportMode||next.canvases.some(c=>c.hash===null))checkOpaqueView();
 if(auto&&!busy)schedule();
 },450);saveSession();layout();setStatus('Translating this page into English…');updateButtons();schedule();reply({ok:true});return false});
})();
