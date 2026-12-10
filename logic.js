'use strict';
function boxes(data,w,h){
 const n=w*h;if(n<1||data.length!==n*4)return [];const bright=new Uint8Array(n),seen=new Uint8Array(n),q=new Int32Array(n),out=[];
 for(let i=0;i<n;i++){const k=i*4;bright[i]=Math.min(data[k],data[k+1],data[k+2])>=218&&data[k+3]>=230?1:0;}
 for(let k=0;k<n;k++){if(!bright[k]||seen[k])continue;let head=0,tail=1,x0=w,y0=h,x1=0,y1=0;q[0]=k;seen[k]=1;
 while(head<tail){const i=q[head++],x=i%w,y=(i/w)|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);const ns=[x>0?i-1:-1,x<w-1?i+1:-1,y>0?i-w:-1,y<h-1?i+w:-1];for(const j of ns){if(j>=0&&bright[j]&&!seen[j]){seen[j]=1;q[tail++]=j}}}
 const bw=x1-x0+1,bh=y1-y0+1,a=bw*bh;if(x0<2||y0<2||x1>=w-2||y1>=h-2||bw<18||bh<22||a<n*.00045||a>n*.23||bw/bh>6||bh/bw>6||tail/a<.32||tail/a>.995)continue;
 const l=Math.ceil(x0+bw*.14),r=Math.floor(x1-bw*.14),t=Math.ceil(y0+bh*.13),b=Math.floor(y1-bh*.13);let ink=0,light=0,total=0;
 for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){const i=y*w+x,j=i*4;total++;if(bright[i])light++;if(Math.max(data[j],data[j+1],data[j+2])<125)ink++}
 if(!total||ink/total<.005||ink/total>.30||light/total<.60)continue;out.push({box:[l,t,r+1,b+1],crop:[x0,y0,x1+1,y1+1]})
 }
 return out.sort((a,b)=>a.box[1]-b.box[1]||a.box[0]-b.box[0]).slice(0,40)
}

function language(t,source){if(source==='Japanese')return 'ja';if(source==='Korean')return 'ko';if(source==='Chinese')return 'zh';if(source==='Traditional Chinese')return 'zh-Hant';if(/[\uac00-\ud7a3]/u.test(t))return 'ko';if(/[\u3040-\u30ff]/u.test(t))return 'ja';if(/[\u3400-\u9fff]/u.test(t))return 'zh';return null}

function accept(raw,source,allowUncertain=false){const c=Number(raw?.confidence);let t=String(raw?.text||'').normalize('NFKC').replace(/\s+/g,' ').trim();if(!Number.isFinite(c)||c<(allowUncertain?40:50)||t.length>500||!t||!/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]/u.test(t))return null;const pair=language(t,source);if(!pair)return null;const glyphs=(t.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]/gu)||[]).length;const letters=(t.match(/[A-Za-z]/g)||[]).length;if(glyphs<2||letters>glyphs||(c<50&&(glyphs<4||letters>0)))return null;if(pair!=='ko')t=t.replace(/([\u3040-\u30ff\u3400-\u9fff])\s+(?=[\u3040-\u30ff\u3400-\u9fff])/gu,'$1');return {text:t,pair,confidence:c,uncertain:c<50}}

function validTranslation(t){return typeof t==='string'&&t.trim().length>0&&t.length<=500&&/[A-Za-z]/.test(t)&&!/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]/u.test(t)}

function iou(a,b){const z=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));return z/Math.max(1,(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-z)}

function safePatch(data,w,h){const n=w*h;let white=0,dark=0,sum=0;for(let k=0;k<data.length;k+=4){const lo=Math.min(data[k],data[k+1],data[k+2]),hi=Math.max(data[k],data[k+1],data[k+2]);if(lo>215&&hi-lo<22){white++;sum+=lo}if(hi<145)dark++}if(white/n<.70||dark/n<.003||dark/n>.27)return null;const v=Math.round(sum/white);const out=new Uint8ClampedArray(data);for(let k=0;k<out.length;k+=4){if(Math.max(out[k],out[k+1],out[k+2])-Math.min(out[k],out[k+1],out[k+2])<30){out[k]=out[k+1]=out[k+2]=v}}return out}
function union(boxes){return [Math.min(...boxes.map(b=>b[0])),Math.min(...boxes.map(b=>b[1])),Math.max(...boxes.map(b=>b[2])),Math.max(...boxes.map(b=>b[3]))]}
function padBox(b,w,h){const p=Math.max(3,Math.round(Math.min(b[2]-b[0],b[3]-b[1])*.14));return [Math.max(0,Math.floor(b[0]-p)),Math.max(0,Math.floor(b[1]-p)),Math.min(w,Math.ceil(b[2]+p)),Math.min(h,Math.ceil(b[3]+p))]}
function overlapSmall(a,b){const area=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));return area/Math.max(1,Math.min((a[2]-a[0])*(a[3]-a[1]),(b[2]-b[0])*(b[3]-b[1])))}
function assemble(lines,vertical){const ordered=[...lines].sort(vertical?(a,b)=>b.box[0]-a.box[0]||a.box[1]-b.box[1]:(a,b)=>a.box[1]-b.box[1]||a.box[0]-b.box[0]);return {text:ordered.map(l=>l.text).join(vertical?'':' '),confidence:ordered.reduce((v,l)=>v+l.confidence,0)/Math.max(1,ordered.length)}}
function contextGroups(regions){const sorted=regions.filter(r=>r.confidence>=50&&!r.uncertain&&r.pair&&r.source.length<=180).slice().sort((a,b)=>Math.floor(a.box[1]/130)-Math.floor(b.box[1]/130)||(a.pair==='ko'&&b.pair==='ko'?a.box[0]-b.box[0]:b.box[0]-a.box[0]));const groups=[];let g=[];function close(){if(g.length>1)groups.push(g);g=[]}for(const r of sorted){const prev=g[g.length-1];if(prev&&(prev.pair!==r.pair||g.length>=3||Math.abs((prev.box[0]+prev.box[2]-r.box[0]-r.box[2])/2)>330||Math.abs((prev.box[1]+prev.box[3]-r.box[1]-r.box[3])/2)>220))close();g.push(r)}close();return groups}
function contextInput(group){return group.map((r,i)=>'[[M'+(101+i)+']] '+r.source).join('\n')}
function contextOutput(output,group){if(typeof output!=='string'||output.length>3000||group.length<2||group.length>3)return null;const matches=[...output.matchAll(/\[\[\s*M\s*(10[1-3])\s*\]\]/gi)];if(matches.length!==group.length||output.slice(0,matches[0].index).trim())return null;const result=[];for(let i=0;i<group.length;i++){if(Number(matches[i][1])!==101+i)return null;const next=i+1<matches.length?matches[i+1].index:output.length;const t=output.slice(matches[i].index+matches[i][0].length,next).trim();const direct=group[i].translation;if(!validTranslation(t)||t.length<Math.max(2,direct.length*.5)||t.length>Math.max(12,direct.length*1.65))return null;const digits=s=>(s.match(/\d+/g)||[]).sort().join('|');if(digits(t)!==digits(direct))return null;result.push(t)}return result}
const MangaLogic={boxes,language,accept,validTranslation,iou,safePatch,union,padBox,overlapSmall,assemble,contextGroups,contextInput,contextOutput};
if(typeof module!=='undefined')module.exports=MangaLogic;
