'use strict';
function boxes(data,w,h,threshold=218,relaxed=false){
 const n=w*h;if(n<1||data.length!==n*4)return [];const bright=new Uint8Array(n),seen=new Uint8Array(n),q=new Int32Array(n),out=[];
 for(let i=0;i<n;i++){const k=i*4;bright[i]=Math.min(data[k],data[k+1],data[k+2])>=threshold&&data[k+3]>=230?1:0;}
 for(let k=0;k<n;k++){if(!bright[k]||seen[k])continue;let head=0,tail=1,x0=w,y0=h,x1=0,y1=0;q[0]=k;seen[k]=1;
 while(head<tail){const i=q[head++],x=i%w,y=(i/w)|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);const ns=[x>0?i-1:-1,x<w-1?i+1:-1,y>0?i-w:-1,y<h-1?i+w:-1];for(const j of ns){if(j>=0&&bright[j]&&!seen[j]){seen[j]=1;q[tail++]=j}}}
 const bw=x1-x0+1,bh=y1-y0+1,a=bw*bh;const edges=Number(x0<2)+Number(y0<2)+Number(x1>=w-2)+Number(y1>=h-2);if(edges>1||bw<(relaxed?14:18)||bh<(relaxed?18:22)||a<n*(relaxed?.00025:.00045)||a>n*(edges?.82:.55)||bw/w>(edges?.98:.92)||bh/h>(edges?.995:.98)||bw/bh>(relaxed?8:6)||bh/bw>(relaxed?8:6)||tail/a<(relaxed?.28:.32)||tail/a>.995)continue;
 const l=Math.ceil(x0+bw*.14),r=Math.floor(x1-bw*.14),t=Math.ceil(y0+bh*.13),b=Math.floor(y1-bh*.13);let ink=0,light=0,total=0;
 for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){const i=y*w+x,j=i*4;total++;if(bright[i])light++;if(Math.max(data[j],data[j+1],data[j+2])<125)ink++}
 if(!total||ink/total<(relaxed?.0008:.0012)||ink/total>.30||light/total<(relaxed?.55:.60))continue;out.push({box:[l,t,r+1,b+1],crop:[x0,y0,x1+1,y1+1],seed:[k%w-x0,((k/w)|0)-y0],clipped:edges===1,fill:tail/a,inkDensity:ink/total,maskThreshold:threshold>=235?225:195})
 }
 return out.sort((a,b)=>candidateScore(b)-candidateScore(a)).slice(0,160)
}

function language(t,source){if(source==='Japanese')return 'ja';if(source==='Korean')return 'ko';if(source==='Chinese')return 'zh';if(source==='Traditional Chinese')return 'zh-Hant';if(/[\uac00-\ud7a3]/u.test(t))return 'ko';if(/[\u3040-\u30ff]/u.test(t))return 'ja';if(/[\u3400-\u9fff]/u.test(t))return 'zh';return null}

function accept(raw,source,allowUncertain=false){const c=Number(raw?.confidence);let t=String(raw?.text||'').normalize('NFKC').replace(/\s+/g,' ').trim();if(!ocrPlausible(raw,source)||!Number.isFinite(c)||c<(allowUncertain?40:50)||t.length>500||!t||!/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]/u.test(t))return null;const pair=language(t,source);if(!pair)return null;const glyphs=(t.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]/gu)||[]).length;const letters=(t.match(/[A-Za-z]/g)||[]).length;if(letters>glyphs||(c<50&&(glyphs<4||letters>0)))return null;if(glyphs===1){const glyph=(t.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]/u)||[])[0];const correctScript=pair==='ko'?/[\uac00-\ud7a3]/u.test(glyph):pair==='ja'?/[\u3040-\u30ff\u3400-\u9fff]/u.test(glyph):/[\u3400-\u9fff]/u.test(glyph);if(!correctScript||letters||!/^[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3][\s.!?。！？…〜～~—–ー－\-]*$/u.test(t)||c<65||(!lookupPhrase(pair,t)&&c<90))return null;}if(pair!=='ko')t=t.replace(/([\u3040-\u30ff\u3400-\u9fff])\s+(?=[\u3040-\u30ff\u3400-\u9fff])/gu,'$1');return {text:t,pair,confidence:c,uncertain:c<50}}

function validTranslation(t){return typeof t==='string'&&t.trim().length>0&&t.length<=500&&/[A-Za-z]/.test(t)&&!/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]/u.test(t)}

function iou(a,b){const z=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));return z/Math.max(1,(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-z)}

function flatColorPatch(data,w,h){
 if(w<12||h<12||data.length!==w*h*4)return null;const n=w*h,bins=new Map();for(let k=0;k<data.length;k+=4){if(data[k+3]<230)continue;const r=data[k],g=data[k+1],b=data[k+2],lum=.299*r+.587*g+.114*b;if(lum<155)continue;const key=(r>>4)*256+(g>>4)*16+(b>>4),a=bins.get(key)||[0,0,0,0];a[0]++;a[1]+=r;a[2]+=g;a[3]+=b;bins.set(key,a)}const best=[...bins.values()].sort((a,b)=>b[0]-a[0])[0];if(!best||best[0]<n*.35)return null;const base=best.slice(1).map(v=>v/best[0]),lum=.299*base[0]+.587*base[1]+.114*base[2];if(lum<180)return null;
 let paper=0,ink=0,foreign=0,border=0,borderPaper=0;const sum=[0,0,0];for(let y=0;y<h;y++)for(let x=0;x<w;x++){const k=(y*w+x)*4,r=data[k],g=data[k+1],b=data[k+2],d=Math.max(Math.abs(r-base[0]),Math.abs(g-base[1]),Math.abs(b-base[2])),v=.299*r+.587*g+.114*b,near=d<=24;if(near){paper++;sum[0]+=r;sum[1]+=g;sum[2]+=b}else if(v<lum-35&&Math.max(r,g,b)-Math.min(r,g,b)<Math.max(45,Math.max(...base)-Math.min(...base)+20)){ink++}else foreign++;if(x<2||y<2||x>=w-2||y>=h-2){border++;if(near)borderPaper++}}
 if(paper/n<.72||ink/n<.002||ink/n>.22||foreign/n>.035||borderPaper/border<.9)return null;
 const rgb=sum.map(v=>Math.round(v/paper)),out=new Uint8ClampedArray(data.length);for(let k=0;k<out.length;k+=4){out[k]=rgb[0];out[k+1]=rgb[1];out[k+2]=rgb[2];out[k+3]=255}return out
}
function luminancePixels(data){const out=new Uint8ClampedArray(data.length);for(let i=0;i<data.length;i+=4){const v=Math.round(.299*data[i]+.587*data[i+1]+.114*data[i+2]);out[i]=out[i+1]=out[i+2]=v;out[i+3]=data[i+3]}return out}
function scriptCount(s){return (String(s).match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]/gu)||[]).length}
function ocrPlausible(raw,source,strict=false){const t=String(raw?.text||'').normalize('NFKC'),glyphs=scriptCount(t),latin=(t.match(/[A-Za-z]/g)||[]).length,garbage=(t.match(/[=|<>\\[\]{}]/g)||[]).length;if(!glyphs||garbage>1||source==='Japanese'&&/[\uac00-\ud7a3]/u.test(t)||source==='Korean'&&!/[\uac00-\ud7a3]/u.test(t)||['Chinese','Traditional Chinese'].includes(source)&&!/[\u3400-\u9fff]/u.test(t))return false;if(latin>0&&(latin>glyphs*.35||strict&&latin>=3&&glyphs<8))return false;return true}
function obviousEnglishGarbage(t,source){t=String(t||'').trim();const words=t.match(/[A-Za-z]+/g)||[];const fragments=words.filter(w=>/^(?:ga|pua|ki|desu|masu|deshita|moyori|sennin)$/i.test(w));return /["']\s*[:.]{1,}[.:]*$/.test(t)||fragments.length>=2&&fragments.length/Math.max(1,words.length)>=.5&&scriptCount(source)>=3}

// Text lines are candidates independently of the surrounding paper shape.
// Group only nearby same-block, same-orientation lines, not unrelated dialogue.
// Propose aligned dark glyph-like components without requiring a bubble.
function glyphRunProposals(data,w,h,vertical=true,limit=45){
 const n=w*h;if(n<100||n>4000000||data.length!==n*4)return [];
 const ink=new Uint8Array(n),seen=new Uint8Array(n),q=new Int32Array(n),components=[];
 for(let i=0;i<n;i++){const k=i*4;ink[i]=data[k+3]>220&&(.299*data[k]+.587*data[k+1]+.114*data[k+2])<105?1:0}
 const maxSize=Math.min(80,Math.max(14,Math.round(Math.min(w,h)*.07)));
 for(let i=0;i<n;i++){if(!ink[i]||seen[i])continue;let head=0,tail=1,left=w,top=h,right=0,bottom=0;q[0]=i;seen[i]=1;while(head<tail){const p=q[head++],x=p%w,y=(p/w)|0;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);for(const j of [x?p-1:-1,x<w-1?p+1:-1,y?p-w:-1,y<h-1?p+w:-1])if(j>=0&&ink[j]&&!seen[j]){seen[j]=1;q[tail++]=j}}const cw=right-left+1,ch=bottom-top+1;if(cw<3||ch<3||cw>maxSize||ch>maxSize||cw/ch>3||ch/cw>3||tail<6||tail/(cw*ch)<.10||tail/(cw*ch)>.92)continue;components.push([left,top,right+1,bottom+1]);if(components.length>18000)return []}
 const results=[],orientations=vertical?[true,false]:[false];
 for(const v of orientations){const axis=v?0:1,along=1-axis,center=(b,k)=>(b[k]+b[k+2])/2,span=(b,k)=>b[k+2]-b[k];const items=components.slice().sort((a,b)=>center(a,axis)-center(b,axis)||center(a,along)-center(b,along)),tracks=[];
 for(const item of items){const size=span(item,axis),pos=center(item,axis);let best=null,dist=Infinity;for(let i=tracks.length-1;i>=0;i--){const t=tracks[i],d=Math.abs(pos-t.center);if(pos-t.center>maxSize*1.5)break;if(d<=Math.max(2,Math.min(size,t.size)*.32)&&size>=t.size*.55&&size<=t.size*1.8&&d<dist){best=t;dist=d}}if(best){best.items.push(item);best.center+=(pos-best.center)/best.items.length;best.size+=(size-best.size)/best.items.length}else tracks.push({center:pos,size,items:[item]})}
 for(const t of tracks){if(t.items.length<4)continue;const sorted=t.items.sort((a,b)=>center(a,along)-center(b,along));let run=[];const flush=()=>{if(run.length>=4){const box=union(run),ratio=span(box,along)/Math.max(1,span(box,axis));if(ratio>=2.2&&span(box,along)<=Math.max(w,h)*.65&&span(box,0)*span(box,1)<n*.06)results.push({box,vertical:v,count:run.length})}run=[]};for(const b of sorted){const prev=run.at(-1);if(prev){const gap=b[along]-prev[along+2],size=Math.max(span(prev,along),span(b,along));if(gap>Math.max(5,size*1.8)||gap< -size*.45)flush()}run.push(b)}flush()}
 }
 return results.sort((a,b)=>Math.min(b.count,12)-Math.min(a.count,12)).filter((r,i,all)=>!all.slice(0,i).some(q=>overlapSmall(r.box,q.box)>.8)).slice(0,limit)
}

function textGroups(lines,source,w,h){
 const valid=lines.filter(l=>validOCRBox(l.box)&&ocrPlausible(l,source,true)&&accept(l,source,false)&&l.confidence>=52&&l.box[0]>=0&&l.box[1]>=0&&l.box[2]<=w&&l.box[3]<=h),groups=[];
 const ordered=valid.slice().sort((a,b)=>b.confidence-a.confidence);
 const gap=(a,b,axis)=>Math.max(0,Math.max(a[axis],b[axis])-Math.min(a[axis+2],b[axis+2]));
 const span=(b,k)=>b[k+2]-b[k],cross=(a,b,k)=>Math.max(0,Math.min(a[k+2],b[k+2])-Math.max(a[k],b[k]));
 function adjacent(a,b,v){const A=a.box,B=b.box,along=v?1:0,across=1-along;return gap(A,B,across)<=Math.max(4,Math.min(span(A,across),span(B,across))*1.3)&&gap(A,B,along)<=Math.max(5,Math.min(span(A,across),span(B,across))*.9)&&cross(A,B,along)>=.18*Math.min(span(A,along),span(B,along))}
 for(const line of ordered){if(groups.some(g=>g.lines.some(a=>a.vertical===line.vertical&&overlapSmall(a.box,line.box)>.85)))continue;let match=groups.find(g=>g.lines.length<10&&g.vertical===line.vertical&&g.block===line.block&&g.lines.some(a=>adjacent(a,line,g.vertical))&&(()=>{const b=union([...g.lines.map(a=>a.box),line.box]);return (b[2]-b[0])*(b[3]-b[1])<w*h*.12})());if(!match){match={lines:[],vertical:line.vertical,block:line.block};groups.push(match)}match.lines.push(line)}
 return groups.map(g=>({...g,box:union(g.lines.map(a=>a.box)),raw:assemble(g.lines,g.vertical)})).filter(g=>validOCRBox(g.box,5)&&accept(g.raw,source,false)).sort((a,b)=>b.raw.confidence-a.raw.confidence)
}
function sameReading(a,b){const n=x=>String(x||'').normalize('NFKC').replace(/[\s\p{P}]/gu,'');const A=n(a),B=n(b);return A.length>=2&&A===B}

// Rectangular narration frames: pair outer horizontal edges and verify both sides.
function rectangleBlocks(data,w,h){
 if(w*h>4000000||data.length!==w*h*4)return [];const dark=new Uint8Array(w*h),segments=[];for(let i=0;i<dark.length;i++){const k=i*4;dark[i]=(.299*data[k]+.587*data[k+1]+.114*data[k+2])<130?1:0}
 for(let y=1;y<h-1;y++){let start=-1,last=-1;const flush=()=>{if(start>=0&&last-start>=20&&last-start<w*.55)segments.push([start,y,last+1]);start=last=-1};for(let x=1;x<w-1;x++){if(dark[y*w+x]){if(start<0)start=x;last=x}else if(last>=0&&x-last>2)flush()}flush()}if(segments.length>18000)return [];
 const out=[];let pairs=0;const deadline=Date.now()+1100;for(let i=0;i<segments.length;i++){if(Date.now()>deadline)return out;const [x,y,r]=segments[i],ww=r-x;for(let j=i+1;j<segments.length;j++){if(++pairs>400000||(pairs%1024===0&&Date.now()>deadline))return out;const [a,b,z]=segments[j],hh=b-y;if(hh>Math.min(h*.72,ww*10))break;if(hh<22||Math.abs(a-x)>Math.max(3,ww*.06)||Math.abs(z-r)>Math.max(3,ww*.06)||ww*hh>w*h*.24)continue;
 const left=Math.round((a+x)/2),right=Math.round((r+z)/2)-1;let edges=0;for(let yy=y;yy<=b;yy++)for(const xx of [left,right]){let hit=false;for(let dx=-2;dx<=2;dx++)if(xx+dx>=0&&xx+dx<w&&dark[yy*w+xx+dx])hit=true;if(hit)edges++}if(edges/(2*(hh+1))<.83)continue;
 const box=[left+3,y+3,right-2,b-2];if(!validOCRBox(box,14)||out.some(o=>iou(o.crop,box)>.7))continue;
 const [lx,ty,rx,by]=box,cw=rx-lx,ch=by-ty,area=cw*ch;let light=0,ink=0;const rules=[];
 for(let xx=lx;xx<rx;xx++){let n=0;for(let yy=ty;yy<by;yy++)if(dark[yy*w+xx])n++;if(n/ch>.81)rules.push(xx-lx)}
 if(rules.length>cw*.18)continue;const ruleSet=new Set(rules);let minx=cw,miny=ch,maxx=-1,maxy=-1;
 for(let yy=ty;yy<by;yy++)for(let xx=lx;xx<rx;xx++){const k=(yy*w+xx)*4,v=.299*data[k]+.587*data[k+1]+.114*data[k+2];if(v>185)light++;if(dark[yy*w+xx]&&!ruleSet.has(xx-lx)){ink++;minx=Math.min(minx,xx-lx);maxx=Math.max(maxx,xx-lx);miny=Math.min(miny,yy-ty);maxy=Math.max(maxy,yy-ty)}}
 if(light/area<.72||ink/area<.003||ink/area>.26||maxx-minx<4||maxy-miny<8)continue;
 out.push({crop:box,box,ink:[lx+minx,ty+miny,lx+maxx+1,ty+maxy+1],rectangle:true,rules,fill:light/area,inkDensity:ink/area});if(out.length>=80)return out;break
 }}return out
}
function rectanglePaper(data,w,h,rules=[]){
 const n=w*h;if(n<100||data.length!==n*4)return null;const excluded=new Set(rules),bins=new Map();
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){if(excluded.has(x))continue;const k=(y*w+x)*4,r=data[k],g=data[k+1],b=data[k+2];if(.299*r+.587*g+.114*b<180)continue;const key=(r>>4)*256+(g>>4)*16+(b>>4),v=bins.get(key)||[0,0,0,0];v[0]++;v[1]+=r;v[2]+=g;v[3]+=b;bins.set(key,v)}
 const top=[...bins.values()].sort((a,b)=>b[0]-a[0])[0];if(!top||top[0]<n*.5)return null;const rgb=top.slice(1).map(v=>Math.round(v/top[0]));let paper=0,foreign=0,ink=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const k=(y*w+x)*4;if(excluded.has(x))continue;const d=Math.max(...rgb.map((v,i)=>Math.abs(data[k+i]-v))),lum=.299*data[k]+.587*data[k+1]+.114*data[k+2];if(d<=27)paper++;else if(lum<170)ink++;else foreign++}
 if(paper/n<.70||foreign/n>.045||ink/n<.003||ink/n>.25)return null;const out=new Uint8ClampedArray(data.length);for(let k=0;k<out.length;k+=4){out[k]=rgb[0];out[k+1]=rgb[1];out[k+2]=rgb[2];out[k+3]=255}return out
}
function blockOwner(blocks,box){const x=(box[0]+box[2])/2,y=(box[1]+box[3])/2;return blocks.filter(p=>x>=p.crop[0]&&x<=p.crop[2]&&y>=p.crop[1]&&y<=p.crop[3]&&overlapSmall(p.crop,box)>.70).sort((a,b)=>(a.crop[2]-a.crop[0])*(a.crop[3]-a.crop[1])-(b.crop[2]-b.crop[0])*(b.crop[3]-b.crop[1]))[0]||null}
function wholeBlockReading(raw,source,ink,geometry,expected=0){const a=accept(raw,source,false);if(!a||!coversInk(geometry,ink))return false;const n=scriptCount(a.text);return expected<4?n>=1:n>=Math.ceil(expected*.65)}

function safePatch(data,w,h){const n=w*h;let white=0,dark=0,sum=0;for(let k=0;k<data.length;k+=4){const lo=Math.min(data[k],data[k+1],data[k+2]),hi=Math.max(data[k],data[k+1],data[k+2]);if(lo>215&&hi-lo<22){white++;sum+=lo}if(hi<145)dark++}if(white/n<.70||dark/n<.003||dark/n>.27)return flatColorPatch(data,w,h);const v=Math.round(sum/white);const out=new Uint8ClampedArray(data);for(let k=0;k<out.length;k+=4){if(Math.max(out[k],out[k+1],out[k+2])-Math.min(out[k],out[k+1],out[k+2])<30){out[k]=out[k+1]=out[k+2]=v}}return out}
function union(boxes){return [Math.min(...boxes.map(b=>b[0])),Math.min(...boxes.map(b=>b[1])),Math.max(...boxes.map(b=>b[2])),Math.max(...boxes.map(b=>b[3]))]}
function padBox(b,w,h){const p=Math.max(3,Math.round(Math.min(b[2]-b[0],b[3]-b[1])*.14));return [Math.max(0,Math.floor(b[0]-p)),Math.max(0,Math.floor(b[1]-p)),Math.min(w,Math.ceil(b[2]+p)),Math.min(h,Math.ceil(b[3]+p))]}
function overlapSmall(a,b){const area=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));return area/Math.max(1,Math.min((a[2]-a[0])*(a[3]-a[1]),(b[2]-b[0])*(b[3]-b[1])))}
function assemble(lines,vertical){const ordered=[...lines].sort(vertical?(a,b)=>b.box[0]-a.box[0]||a.box[1]-b.box[1]:(a,b)=>a.box[1]-b.box[1]||a.box[0]-b.box[0]);return {text:ordered.map(l=>l.text).join(vertical?'':' '),confidence:ordered.reduce((v,l)=>v+l.confidence,0)/Math.max(1,ordered.length)}}
function contextGroups(regions){const sorted=regions.filter(r=>r.confidence>=78&&!r.ocrDisagreement&&!r.learned&&r.pair&&r.source.length<=180&&validTranslation(r.translation)).slice().sort((a,b)=>Math.floor(a.box[1]/130)-Math.floor(b.box[1]/130)||(a.pair==='ko'&&b.pair==='ko'?a.box[0]-b.box[0]:b.box[0]-a.box[0]));const groups=[];let g=[];function close(){if(g.length>1)groups.push(g);g=[]}for(const r of sorted){const prev=g[g.length-1];if(prev&&(prev.pair!==r.pair||g.length>=3||Math.abs((prev.box[0]+prev.box[2]-r.box[0]-r.box[2])/2)>330||Math.abs((prev.box[1]+prev.box[3]-r.box[1]-r.box[3])/2)>220))close();g.push(r)}close();return groups.filter(g=>g.some(r=>reviewWarnings(r.translation,r.source,r.pair).length>0))}
function contextInput(group){return group.map((r,i)=>'[[M'+(101+i)+']] '+r.source).join('\n')}
function contextOutput(output,group){if(typeof output!=='string'||output.length>3000||group.length<2||group.length>3)return null;const matches=[...output.matchAll(/\[\[\s*M\s*(10[1-3])\s*\]\]/gi)];if(matches.length!==group.length||output.slice(0,matches[0].index).trim())return null;const result=[];for(let i=0;i<group.length;i++){if(Number(matches[i][1])!==101+i)return null;const next=i+1<matches.length?matches[i+1].index:output.length;const t=output.slice(matches[i].index+matches[i][0].length,next).trim();const direct=group[i].translation;if(!validTranslation(t)||t.length<Math.max(2,direct.length*.5)||t.length>Math.max(12,direct.length*1.65))return null;const digits=s=>(s.match(/\d+/g)||[]).sort().join('|');if(digits(t)!==digits(direct))return null;result.push(t)}return result}

const PHRASES={
 zh:[['你好','Hello.'],['谢谢','Thank you.'],['对不起','I’m sorry.'],['没关系','It’s okay.'],['没事吧','Are you okay?'],['你没事吧','Are you okay?'],['怎么了','What happened?'],['发生什么事了','What happened?'],['等等','Wait.'],['等一下','Wait a moment.'],['我不知道','I don’t know.'],['我明白了','I understand.'],['原来如此','I see.'],['小心','Watch out!'],['快走','Let’s go!'],['跟我来','Follow me.'],['没问题','No problem.'],['真的吗','Really?'],['为什么','Why?'],['不可能','Impossible!'],['好久不见','Long time no see.'],['你在做什么','What are you doing?'],['这里没问题吗','Is it safe here?'],['没问题吗','Is that okay?'],['别担心','Don’t worry.']],
 'zh-Hant':[['你好','Hello.'],['謝謝','Thank you.'],['對不起','I’m sorry.'],['沒關係','It’s okay.'],['你沒事吧','Are you okay?'],['怎麼了','What happened?'],['等一下','Wait a moment.'],['我不知道','I don’t know.'],['我明白了','I understand.'],['原來如此','I see.'],['小心','Watch out!'],['跟我來','Follow me.'],['真的嗎','Really?'],['為什麼','Why?'],['別擔心','Don’t worry.']],
 ja:[['ありがとう','Thank you.'],['ごめん','I’m sorry.'],['すみません','Excuse me.'],['大丈夫','It’s okay.'],['大丈夫？','Are you okay?'],['どうしたの','What happened?'],['ちょっと待って','Wait a moment.'],['わからない','I don’t know.'],['なるほど','I see.'],['気をつけて','Be careful.'],['本当？','Really?'],['どうして','Why?'],['久しぶり','Long time no see.'],['おはよう','Good morning.'],['行こう','Let’s go.']],
 ko:[['안녕하세요','Hello.'],['고마워','Thank you.'],['미안해','I’m sorry.'],['괜찮아','It’s okay.'],['괜찮아?','Are you okay?'],['무슨 일이야','What happened?'],['잠깐만','Wait a moment.'],['모르겠어','I don’t know.'],['알겠어','I understand.'],['조심해','Be careful.'],['정말?','Really?'],['왜','Why?'],['오랜만이야','Long time no see.'],['가자','Let’s go.']]
};
function phraseKey(pair,text){let t=String(text||'').normalize('NFKC').trim().replace(/\s+/g,' ');if(pair!=='ko')t=t.replace(/([\u3040-\u30ff\u3400-\u9fff])\s+(?=[\u3040-\u30ff\u3400-\u9fff])/gu,'$1');return pair+'\u0000'+t}
const EXTRA={"zh":[["啊","Ah."],["哦","Oh."],["嗯","Mm."],["不","No."],["是","Yes."],["好","Okay."],["喂","Hey!"],["诶","Huh?"],["哈","Ha."],["哎","Oh."],["哼","Hmph."],["什么","What?"],["谁","Who?"],["哪儿","Where?"],["等我","Wait for me."],["走吧","Let’s go."],["快点","Hurry up."],["住手","Stop!"],["放开我","Let go of me."],["救命","Help!"],["回来","Come back."],["进去","Go inside."],["出去","Get out."],["别动","Don’t move."],["别过来","Stay back!"],["听我说","Listen to me."],["我没事","I’m fine."],["你是谁","Who are you?"],["我也是","Me too."],["当然","Of course."],["确实","Indeed."],["也许","Maybe."],["算了","Forget it."],["糟了","Oh no!"],["可恶","Damn it!"],["太好了","That’s great!"],["再见","Goodbye."],["早上好","Good morning."],["晚安","Good night."],["拜托","Please."],["这是陷阱","It’s a trap."],["还活着","Still alive."],["我懂了","I get it."],["没错","That’s right."]],"zh-Hant":[["啊","Ah."],["哦","Oh."],["嗯","Mm."],["不","No."],["是","Yes."],["好","Okay."],["喂","Hey!"],["哼","Hmph."],["什麼","What?"],["誰","Who?"],["哪裡","Where?"],["等我","Wait for me."],["走吧","Let’s go."],["快點","Hurry up."],["住手","Stop!"],["放開我","Let go of me."],["救命","Help!"],["回來","Come back."],["進去","Go inside."],["出去","Get out."],["別動","Don’t move."],["別過來","Stay back!"],["聽我說","Listen to me."],["我沒事","I’m fine."],["你是誰","Who are you?"],["我也是","Me too."],["當然","Of course."],["確實","Indeed."],["也許","Maybe."],["算了","Forget it."],["糟了","Oh no!"],["可惡","Damn it!"],["太好了","That’s great!"],["再見","Goodbye."],["早安","Good morning."],["晚安","Good night."],["拜託","Please."],["這是陷阱","It’s a trap."],["還活著","Still alive."],["沒錯","That’s right."]],"ja":[["え","Huh."],["え?","Huh?"],["あ","Ah."],["う","Uh."],["お","Oh."],["ん","Hm."],["ん?","Hm?"],["はい","Yes."],["いいえ","No."],["うん","Yeah."],["いや","No."],["何","What?"],["誰","Who?"],["どこ","Where?"],["待って","Wait!"],["急いで","Hurry!"],["やめて","Stop!"],["助けて","Help!"],["離して","Let go!"],["こっち","Over here."],["あっち","Over there."],["来て","Come here."],["動くな","Don’t move."],["帰ろう","Let’s go home."],["聞いて","Listen."],["私も","Me too."],["もちろん","Of course."],["たぶん","Maybe."],["まさか","No way."],["よかった","Thank goodness."],["しまった","Oh no."],["くそ","Damn it."],["さようなら","Goodbye."],["またね","See you."],["おやすみ","Good night."],["お願い","Please."],["本当に","Really."],["そうだね","That’s right."],["罠だ","It’s a trap."],["生きてる","Still alive."],["そうか","I see."],["無理","Impossible."],["すごい","Amazing!"],["怖い","Scary."]],"ko":[["어","Uh."],["어?","Huh?"],["아","Ah."],["오","Oh."],["응","Yeah."],["네","Yes."],["예","Yes."],["뭐","What?"],["뭐?","What?"],["왜?","Why?"],["헉","Gasp!"],["흠","Hmm."],["엥","Huh?"],["야","Hey!"],["아니","No."],["아니요","No."],["누구","Who?"],["어디","Where?"],["기다려","Wait!"],["빨리","Hurry!"],["그만","Stop."],["도와줘","Help!"],["놔","Let go!"],["이리 와","Come here."],["저리 가","Go away."],["움직이지 마","Don’t move."],["가지 마","Don’t go."],["들어 봐","Listen."],["나도","Me too."],["당연하지","Of course."],["아마","Maybe."],["설마","No way."],["다행이다","Thank goodness."],["큰일 났다","Oh no."],["젠장","Damn it."],["안녕","Hi."],["잘 자","Good night."],["제발","Please."],["진짜?","Really?"],["맞아","That’s right."],["함정이야","It’s a trap."],["살아 있어","Still alive."],["이해했어","I understand."],["대박","Amazing!"],["무서워","I’m scared."]]};for(const [pair,rows] of Object.entries(EXTRA))PHRASES[pair].push(...rows);
PHRASES.ja.push(
 ['どこへ行くんだ','Where are you going?'],['どこに行くの','Where are you going?'],
 ['どこへ行く','Where are you going?'],['どこに行く','Where are you going?'],
 ['そういえば','Come to think of it…'],['ところで','By the way…'],
 ['それで','So anyway…'],['聞いてるの','Are you listening?'],
 ['聞いてる?','Are you listening?'],['聞いているの','Are you listening?'],
 ['どういうこと','What do you mean?'],['どういうこと?','What do you mean?'],
 ['罠だった','It was a trap.'],['まずい','Oh no…'],['やられた','They got me.'],
 ['何だって','What?!'],['そんな馬鹿な','No way!'],
 ['別れよう','Let’s break up.'],['お前は誰だ','Who are you?'],
 ['見て','Look!'],['見ろ','Look!'],['なんてことだ','Oh my God.']
);
// Exact, reusable everyday Japanese utterances. No fuzzy matches: a missing
// negative, subject or particle can reverse the meaning.
PHRASES.ja.push(
 ['どうした','What happened?'],['何があった','What happened?'],['どういう意味','What do you mean?'],
 ['どういう意味?','What do you mean?'],['何をしている','What are you doing?'],
 ['何してるの','What are you doing?'],['何してる','What are you doing?'],
 ['何を言ってるの','What are you talking about?'],['何言ってんの','What are you talking about?'],
 ['よくわからない','I’m not really sure.'],['さっぱりわからない','I have no idea.'],
 ['知らないよ','I don’t know.'],['そうなの?','Is that so?'],['そうなんだ','I see.'],
 ['そういうことか','So that’s what it means.'],['そんなことない','That’s not true.'],
 ['そんなはずない','That can’t be right.'],['ありえない','No way.'],
 ['しょうがない','It can’t be helped.'],['仕方がない','It can’t be helped.'],
 ['気にしないで','Don’t worry about it.'],['心配しないで','Don’t worry.'],
 ['大丈夫だよ','It’s okay.'],['何でもない','It’s nothing.'],
 ['何でもないよ','It’s nothing.'],['気をつけろ','Watch out!'],
 ['ちょっと待て','Wait a minute!'],['待ってくれ','Wait!'],
 ['もういい','That’s enough.'],['もうやめて','Please stop.'],
 ['やめろ','Stop!'],['行くな','Don’t go!'],['来るな','Stay away!'],
 ['わかった','Got it.'],['分かった','Got it.'],['了解','Understood.'],
 ['冗談だろ','You’re kidding, right?'],['冗談じゃない','This is no joke.'],
 ['本気なの?','Are you serious?'],['まじで?','Seriously?'],['マジで?','Seriously?'],
 ['信じられない','I can’t believe it.'],['どうしよう','What should I do?'],
 ['何とかなる','It’ll work out somehow.'],['どうでもいい','I don’t care.'],
 ['お疲れ様','Good work.'],['お疲れ様です','Thank you for your hard work.'],
 ['いってきます','I’m off.'],['ただいま','I’m home.'],['おかえり','Welcome back.'],
 ['ごめんなさい','I’m sorry.'],['ありがとうございます','Thank you very much.'],
 ['失礼します','Excuse me.'],['お先に失礼します','I’ll be leaving first.']
);
const examples=new Map();for(const [pair,items] of Object.entries(PHRASES))for(const [source,translation] of items)examples.set(phraseKey(pair,source),translation);
function lookupPhrase(pair,source,corrections=[]){const key=phraseKey(pair,source);const row=Array.isArray(corrections)?corrections.find(x=>x&&phraseKey(x.pair,x.source)===key&&validTranslation(x.translation)):null;if(row)return {text:row.translation,kind:'correction'};let value=examples.get(key);if(!value){const raw=String(source).normalize('NFKC').trim();const match=raw.match(/^([\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3])[\s.!?。！？…〜～~—–ー－\-]+$/u);if(match){const glyph=match[1],tail=raw.slice(glyph.length);const question=/[?？]/.test(tail);const base=examples.get(phraseKey(pair,glyph+(question?'?':'')))||examples.get(phraseKey(pair,glyph));if(base){const stem=base.replace(/[.!?…]+$/u,'');value=question?stem+'?':/[!！]/.test(tail)?stem+'!':/\.{2,}|…|[-—–ー〜~]/u.test(tail)?stem+'…':base}}}if(!value){const bare=String(source).normalize('NFKC').trim().replace(/[。.!！]+$/u,'');value=examples.get(phraseKey(pair,bare));if(!value&&/[?？]$/u.test(source)){const candidate=examples.get(phraseKey(pair,source.replace(/[?？]+$/u,'')));if(candidate&&candidate.endsWith('?'))value=candidate}}if(!value&&pair==='ja')value=vocalization(String(source));return value?{text:value,kind:'example'}:null}
function formatEnglish(text,source=''){let t=String(text||'').replace(/[ \t\r\n]+/g,' ').trim().replace(/\s+([,.;:!?])/g,'$1').replace(/([,;:!?])(?=[A-Za-z])/g,'$1 ').replace(/\bi\b/g,'I').replace(/\bi('m|'ve|'ll|'d)\b/gi,(_,x)=>'I'+x.toLowerCase());const common={dont:"don't",doesnt:"doesn't",didnt:"didn't",cant:"can't",couldnt:"couldn't",wont:"won't",wouldnt:"wouldn't",isnt:"isn't",arent:"aren't",wasnt:"wasn't",werent:"weren't",havent:"haven't",hasnt:"hasn't",hadnt:"hadn't",im:"I'm",ive:"I've"};t=t.replace(/\b(dont|doesnt|didnt|cant|couldnt|wont|wouldnt|isnt|arent|wasnt|werent|havent|hasnt|hadnt|im|ive)\b/gi,(x)=>common[x.toLowerCase()]);t=t.replace(/(^|[.!?]\s+)(["'“‘(]*)([a-z])/g,(_,a,b,c)=>a+b+c.toUpperCase());if(!t)return t;const ending=String(source).trim();if(/(?:…|\.{2,})$/u.test(ending)&&!/[?!…]$|\.{2,}$/u.test(t))return t.replace(/[.]$/u,'')+'…';if(!/[.!?…]["'”’)]*$/u.test(t)){const mark=/[?？]$/.test(ending)?'?':/[!！]$/.test(ending)?'!':/^(?:what|why|where|when|who|how|are you|is it|do you|did you|can you|could you|would you|will you|have you)\b/i.test(t)?'?':'.';t+=mark}return t}
function balloonMask(data,w,h,seed,inkBoxes=[],threshold=195){
 const n=w*h;if(n<100||n>3000000||data.length!==n*4||!Array.isArray(seed))return null;const sx=Math.floor(seed[0]),sy=Math.floor(seed[1]);if(sx<0||sy<0||sx>=w||sy>=h)return null;
 const start=sy*w+sx,k0=start*4,base=[data[k0],data[k0+1],data[k0+2]];if(Math.min(...base)<threshold)return null;
 const mask=new Uint8Array(n),exterior=new Uint8Array(n),queue=new Int32Array(n);let head=0,tail=1;queue[0]=start;mask[start]=1;
 const light=i=>{const k=i*4;return data[k+3]>=230&&Math.min(data[k],data[k+1],data[k+2])>=threshold&&Math.max(Math.abs(data[k]-base[0]),Math.abs(data[k+1]-base[1]),Math.abs(data[k+2]-base[2]))<=45};
 while(head<tail){const i=queue[head++],x=i%w,y=(i/w)|0;for(const j of [x?i-1:-1,x<w-1?i+1:-1,y?i-w:-1,y<h-1?i+w:-1])if(j>=0&&!mask[j]&&light(j)){mask[j]=1;queue[tail++]=j}}
 const count=tail;if(count<n*.30||count>n*.995)return null;let rr=0,gg=0,bb=0;for(let i=0;i<n;i++)if(mask[i]){rr+=data[i*4];gg+=data[i*4+1];bb+=data[i*4+2]}const color=[Math.round(rr/count),Math.round(gg/count),Math.round(bb/count)];
 head=tail=0;const push=i=>{if(!mask[i]&&!exterior[i]){exterior[i]=1;queue[tail++]=i}};for(let x=0;x<w;x++){push(x);push((h-1)*w+x)}for(let y=0;y<h;y++){push(y*w);push(y*w+w-1)}
 while(head<tail){const i=queue[head++],x=i%w,y=(i/w)|0;for(const j of [x?i-1:-1,x<w-1?i+1:-1,y?i-w:-1,y<h-1?i+w:-1])if(j>=0)push(j)}
 const filled=new Uint8Array(n);let holes=0;for(let i=0;i<n;i++)if(!exterior[i]){filled[i]=1;if(!mask[i])holes++}if(holes<3||holes>count*.45)return null;
 const visited=new Uint8Array(n),holesMask=new Uint8Array(n);let totalDark=0,totalCovered=0;const recognized=(x,y)=>inkBoxes.some(b=>x>=b[0]-3&&x<b[2]+3&&y>=b[1]-3&&y<b[3]+3);
 for(let i=0;i<n;i++)if(filled[i]&&!mask[i]&&!visited[i]){head=0;tail=1;queue[0]=i;visited[i]=1;while(head<tail){const q=queue[head++],x=q%w,y=(q/w)|0;for(const j of [x?q-1:-1,x<w-1?q+1:-1,y?q-w:-1,y<h-1?q+w:-1])if(j>=0&&filled[j]&&!mask[j]&&!visited[j]){visited[j]=1;queue[tail++]=j}}if(tail>count*.075)return null;let dark=0,covered=0;for(let j=0;j<tail;j++){const k=queue[j];holesMask[k]=1;const p=k*4;if(Math.min(data[p],data[p+1],data[p+2])<175){dark++;if(recognized(k%w,(k/w)|0))covered++}}// An unread second line must not be erased, even if the first line dominates pixel counts.
 if(dark>=3&&covered/dark<.90)return null;totalDark+=dark;totalCovered+=covered}
 if(!inkBoxes.length||totalDark<3||totalCovered/totalDark<.97)return null;
 const margin=Math.max(1,Math.min(4,Math.round(Math.min(w,h)*.018))),safe=new Uint8Array(n),pixels=new Uint8ClampedArray(n*4);let kept=0;
 for(let y=margin;y<h-margin;y++)for(let x=margin;x<w-margin;x++){const i=y*w+x;if(!filled[i])continue;let ok=true;for(let dy=-margin;dy<=margin&&ok;dy++)for(let dx=-margin;dx<=margin;dx++)if(!filled[i+dy*w+dx]){ok=false;break}if(!ok)continue;safe[i]=1;kept++;}
 // Safe text layout and repainting have different footprints. Preserve
 // original paper texture outside the enclosed ink and its antialiased fringe.
 // Allow fractional image scaling and rounded DOM positions without
 // bleeding outside verified interior paper.
 const fringe=Math.min(4,Math.max(2,Math.ceil(Math.min(w,h)*.014)));
 for (let i=0; i<n; i++) {
   if (!holesMask[i]) continue;
   const x=i%w, y=Math.floor(i/w);
   for (let dy=-fringe; dy<=fringe; dy++) {
     if (y+dy<0 || y+dy>=h) continue;
     for (let dx=-fringe; dx<=fringe; dx++) {
       if (x+dx<0 || x+dx>=w) continue;
       const j=i+dy*w+dx, offset=j*4;
       if (!holesMask[j] && (!safe[j] || !mask[j])) continue;
       if (pixels[offset+3]) continue;
       pixels[offset]=color[0]; pixels[offset+1]=color[1];
       pixels[offset+2]=color[2]; pixels[offset+3]=255;
     }
   }
 }
 if(kept<n*.24)return null;const coverage=totalCovered/totalDark;
 // Explicit post-mask verification: no thresholded enclosed ink may survive.
 for(let i=0;i<n;i++)if(holesMask[i]&&(pixels[i*4+3]!==255||Math.min(pixels[i*4],pixels[i*4+1],pixels[i*4+2])<175))return null;
 const hist=new Int32Array(w),stack=[];let best=null,score=0;
 for(let y=0;y<h;y++){for(let x=0;x<w;x++)hist[x]=safe[y*w+x]?hist[x]+1:0;stack.length=0;for(let x=0;x<=w;x++){const v=x===w?0:hist[x];while(stack.length&&hist[stack[stack.length-1]]>v){const i=stack.pop(),hh=hist[i],l=stack.length?stack[stack.length-1]+1:0,r=x,t=y-hh+1,b=y+1,ww=r-l;if(ww<12||hh<12)continue;const dist=Math.abs((l+r)/2-w/2)/w+Math.abs((t+b)/2-h/2)/h;const value=ww*hh*(1-Math.min(.5,dist*.6))*Math.min(1,ww/hh*2.5);if(value>score){score=value;best=[l,t,r,b]}}if(x<w)stack.push(x)}}
 if(!best)return null;const inset=Math.max(1,Math.round(Math.min(best[2]-best[0],best[3]-best[1])*.025));const rect=[best[0]+inset,best[1]+inset,best[2]-inset,best[3]-inset];if(rect[2]-rect[0]<10||rect[3]-rect[1]<10)return null;return {pixels,rect,color,coverage}
}
function validOCRBox(b,min=3){return Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[2]-b[0]>=min&&b[3]-b[1]>=min}
function allowLooseReading(raw,source,manual=false){const a=accept(raw,source,false);if(!a)return false;if(manual)return true;const glyphs=(a.text.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]/gu)||[]).length;return (glyphs>=3&&a.confidence>=65)||(a.pair==='ja'&&glyphs===2&&a.confidence>=88&&!/[A-Za-z0-9]/u.test(a.text))}
function recognitionScore(raw,source,uncertain=false){const a=accept(raw,source,uncertain);if(!a)return -1;const n=(a.text.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]/gu)||[]).length;return a.confidence+Math.min(18,n*2)-(a.uncertain?10:0)}
// Compare independent OCR passes using normalized edit similarity; confidence
// from distinct engines is not calibrated and must not be treated as probability.
function readingSimilarity(a,b){
 const norm=s=>Array.from(String(s||'').normalize('NFKC').replace(/[\s\p{P}]/gu,''));
 const A=norm(a),B=norm(b); if(!A.length||!B.length)return 0;
 let row=Array.from({length:B.length+1},(_,i)=>i);
 for(let i=1;i<=A.length;i++){const next=[i];for(let j=1;j<=B.length;j++)next[j]=Math.min(row[j]+1,next[j-1]+1,row[j-1]+Number(A[i-1]!==B[j-1]));row=next}
 return 1-row[B.length]/Math.max(A.length,B.length)
}
function rankIndependentReadings(readings,source,expected=0){
 const candidates=readings.map(r=>({...r,accepted:accept(r.raw,source,false)}))
 .filter(r=>r.accepted&&selectionReadingComplete(r.accepted,source,expected));
 for(const r of candidates){
   const n=scriptCount(r.accepted.text);
   r.agreement=Math.max(0,...candidates.filter(q=>q!==r&&q.engine!==r.engine).map(q=>readingSimilarity(r.accepted.text,q.accepted.text)));
   // Modest length reward, larger agreement reward. Penalize lengths grossly
   // inconsistent with the independently segmented glyphs, not normal variation.
   r.score=Math.min(92,r.accepted.confidence)+Math.min(8,n*.5)+r.agreement*14-
      (expected>=4&&n>expected*1.65?12:0);
 }
 return candidates.sort((a,b)=>b.score-a.score)
}
function chooseReading(readings,source,uncertain=false){return readings.filter(x=>recognitionScore(x.raw,source,uncertain)>=0).sort((a,b)=>recognitionScore(b.raw,source,uncertain)-recognitionScore(a.raw,source,uncertain))}
// Prefer plausible filled balloons, not whichever artwork happens to be at the top.
// Source-grounded checks. Do not substitute words merely because they seem odd
// for the scene; fantasy names and short dialogue can be entirely legitimate.
// Normalize only for translation. OCR strings and exact user corrections keep
// their original spelling. Keep katakana long vowels, names, quantities and honorifics.
function japaneseDialogueInput(input) {
  if (!/[ぁ-んァ-ヺ一-龯]/u.test(input)) return input;
  let s = input.replace(/^[.・]{2,}(?=[ぁ-んァ-ヺ一-龯])/u, '')
    .replace(/^[「『]([^「『」』]+)[」』]$/u, '$1')
    .replace(/^([あ-ぢつ-んア-ヂツ-ン])[、,]+(?=\1)/u, '')
    .replace(/([ぁ-ん一-龯][ぁ-ん一-龯])っ(?=[!?。、.…]*$)/u, '$1')
    .replace(/([よねなかぞわださ])(?:ぁ+|ぇ+|ぉ+|ー+|〜+|~+)(?=[!?。.]*$)/u, '$1')
    .replace(/[!?]{2,}$/u, marks => marks.includes('?') ? '?' : '!')
    .replace(/([。!?])\.{2,}$/u, '$1');
  // Restore auxiliaries lost in rapid speech. Limit contractions to verb forms
  // with a complete auxiliary or a sentence-ending inflection on the right.
  s = s.replace(/([いっしきぎみびにりちえけげせぜてでねべめれ])てんだ(?=[よねぞかな!?。.]|$)/gu, '$1ているんだ')
    .replace(/([んい])でんだ(?=[よねぞかな!?。.]|$)/gu, '$1でいるんだ')
    .replace(/((?:[しっいきぎみびにりち]て|[んい]で))る(?=(?:んだ|んです|んじゃ|から|けど|よ|の[?。!]|[!?。.]|$))/gu, '$1いる')
    .replace(/(?:なきゃ|なくちゃ)(?=いけない|ならない|駄目|ダメ)/gu, 'なければ')
    .replace(/([あかがさざたなばまらわ])ねぇ(?=[よぞな!?。.]|$)/gu, '$1ない')
    .replace(/じゃねぇ(?=[よぞな!?。.]|$)/gu, 'じゃない')
    .replace(/してぇ(?=[んよぞな!?。.]|$)/gu, 'したい')
    .replace(/しちまった/gu, 'してしまった')
    .replace(/っちまった/gu, 'ってしまった')
    .replace(/んじまった/gu, 'んでしまった');
  return s || input;
}

// A vocalization can be just one syllable repeated with a trailing glottal stop.
// Require the entire bubble to be vocal. Never consume a following sentence.
function vocalization(source) {
  const s = source.normalize('NFKC').trim().replace(/^[.]{2,}|[!?。.〜~ー]+$/gu, '');
  const kana = s.replace(/[ァ-ヶ]/gu, k => String.fromCharCode(k.charCodeAt(0)-96));
  const stop = /っ$/u.test(kana);
  const stem = kana.replace(/っ$/u, '');
  if (/^(?:は[っー\s]*){2,}$/u.test(stem) && (stop || stem.length > 2)) return 'Ha ha!';
  if (/^(?:ふ[っー\s]*){2,}$/u.test(stem)) return 'Heh heh.';
  if (/^え?へ(?:へ|っへ)+$/u.test(stem)) return 'Heh heh.';
  if (/^ひ[ぃい]*$/u.test(stem) && stop) return 'Eek!';
  if (/^う[ぅう]+$/u.test(stem)) return 'Ugh…';
  if (/^ほ[ぉお]+$/u.test(stem)) return 'Oh?';
  if (/^あ[ぁあ]+$/u.test(stem) && /[!！]/u.test(source)) return 'Ah!';
  if (stop && /^[はあえ]$/u.test(stem)) return stem === 'え' ? 'Huh?!' : 'Ah!';
  if (stop && stem==='ふ') return 'Heh.';
  if (stop && stem==='な') return 'Wha—';
  return '';
}

function normalizeSource(text,pair){
 let t=String(text||'').normalize('NFKC').replace(/[\u200b\u200c\u200d\ufeff]/gu,'').trim().replace(/\s+/gu,' ');
 if(pair!=='ko')t=t.replace(/([\u3040-\u30ff\u3400-\u9fff])\s+(?=[\u3040-\u30ff\u3400-\u9fff])/gu,'$1');
 return t.replace(/\s+([、。,.!?！？…])/gu,'$1').replace(/([「『（(])\s+/gu,'$1').replace(/\s+([」』）)])/gu,'$1');
}
function sourceVariant(text,pair){let t=String(text).normalize('NFKC').trim().replace(/^[|=<>\\]+|[|=<>\\]+$/gu,'').trim();if(pair!=='ko')t=t.replace(/([\u3040-\u30ff\u3400-\u9fff])\s+(?=[\u3040-\u30ff\u3400-\u9fff])/gu,'$1');if(pair==='zh'||pair==='zh-Hant'){if(/吗$|嗎$|么$|麼$/u.test(t))t+='？'}return t}
function polishEnglish(text,source=''){
 let t=formatEnglish(text,source);
 const s=String(source).normalize('NFKC');
 // Only resolve a mistranslated term when the source explicitly supports it.
 if(/コードネーム|暗号名|代号|代號|코드\s*네임/u.test(s))t=t.replace(/\b(?:cryptographic name|cipher name|encrypted name|code[- ]?name)\b/gi,m=>/^[A-Z]/.test(m)?'Code name':'code name');
 if(/スパイ|間諜|间谍|스파이/u.test(s))t=t.replace(/\bespionage agent\b/gi,'spy');
 if(/黄昏|たそがれ|タソガレ/u.test(s)&&/コードネーム|暗号名/u.test(s))t=t.replace(/\b(?:dusk|twilight)\b/gi,'Twilight');

 t=t.replace(/\b(I|we|you|they)\s+am\s+agree\b/gi,'$1 agree').replace(/\b(I|we|you|they)\s+are\s+agree\b/gi,'$1 agree')
 .replace(/\b(he|she|it)\s+is\s+agree\b/gi,'$1 agrees')
 .replace(/\b(did not|didn't|didn’t)\s+(went|came|saw|made|took|knew|said|had|was|were|got|gave|found|thought|bought|left|felt|heard)\b/gi,(_,a,b)=>a+' '+({went:'go',came:'come',saw:'see',made:'make',took:'take',knew:'know',said:'say',had:'have',was:'be',were:'be',got:'get',gave:'give',found:'find',thought:'think',bought:'buy',left:'leave',felt:'feel',heard:'hear'}[b.toLowerCase()]))
 .replace(/\b(the)\s+the\b/gi,'$1').replace(/\b(a)\s+a\b/gi,'$1');
 return formatEnglish(t,source)
}
// Conservative review flags, not proof of semantic equivalence.
function semanticWarnings(text,source=''){
 const s=String(source).normalize('NFKC'),t=String(text).normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'"),issues=[];
 const cn=Object.fromEntries(Array.from('零一二三四五六七八九十').map((x,i)=>[x,i]));Object.assign(cn,{'〇':0,'两':2,'兩':2});
 const kr=Object.fromEntries('한 두 세 네 다섯 여섯 일곱 여덟 아홉 열'.split(' ').map((x,i)=>[x,i+1]));Object.assign(kr,Object.fromEntries(Array.from('일이삼사오육칠팔구십').map((x,i)=>[x,i+1])));
 const en=Object.fromEntries('one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ').map((x,i)=>[x,i+1]));
 function num(a){if(/^\d{1,3}$/.test(a))return +a;for(const d of [cn,kr,en])if(Object.hasOwn(d,a))return d[a];const m=a.match(/^([一二三四五六七八九])?十([一二三四五六七八九])?$/);return m?(cn[m[1]]||1)*10+(cn[m[2]]||0):null}
 const jp=[...s.matchAll(/(?<![\d零〇一二三四五六七八九十百千万萬億点.])(\d{1,3}|[一二三四五六七八九]?十[一二三四五六七八九]?|[零〇一二两兩三四五六七八九])\s*(?:个|個)?\s*(時間|小时|小時|分钟|分鐘|分間)(?!半)/gu)];
 const ko=[...s.matchAll(/(?<![\d가-힣.])(\d{1,3}|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|일|이|삼|사|오|육|칠|팔|구|십)\s*(시간|분)(?!\s*반)/gu)];
 const originals=[...jp,...ko].map(m=>({value:num(m[1]),unit:/時間|小时|小時|시간/.test(m[2])?'hour':'minute'})).filter(x=>x.value!==null);
 const outputs=[...t.matchAll(/\b(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\s+(?:whole\s+|full\s+)?(hours?|minutes?)\b/gu)].map(m=>({value:num(m[1]),unit:m[2].replace(/s$/,'')}));
 if(originals.length===1&&outputs.length===1&&originals[0].unit===outputs[0].unit&&originals[0].value!==outputs[0].value&&!/[半約约近]|반|약|쯤/u.test(s)&&!/\b(?:about|almost|around|roughly|half|approximately)\b/.test(t))issues.push('possible changed duration');
 const absolute=/(?:絶対に|絶対)[^。！？?!]{1,30}(?:ない|ません|ぬ)[。！!]*$/u.test(s)||/(?:绝对不|絕對不|绝不会|絕不會|永远不会|永遠不會)[^。！？?!]{1,30}[。！!]*$/u.test(s)||/절대[^.?!。！？]{1,45}(?:않을 거야|않겠다|않아|안 해|안 할 거야)[.!。！]*$/u.test(s);
 const negative=/\b(?:never|not|no|cannot|won't|can't|don't|doesn't|didn't|wouldn't|couldn't|shouldn't|isn't|aren't|ain't|refuse|avoid|prevent|impossible|without|nothing|nobody|neither|nor|forbid|keep)\b/.test(t);
 if(absolute&&!negative&&!/[?？]/.test(s)&&!/(?:ないわけではない|なくはない|不不|않지 않)/u.test(s))issues.push('review absolute negation');
 return issues
}
function qualityWarnings(text,source=''){return [...translationIssues(text,source),...semanticWarnings(text,source)]}
function reviewWarnings(text,source='',pair='ja'){
 const t=String(text||'').trim(),s=String(source||'').normalize('NFKC'),issues=qualityWarnings(t,s);
 if(!validTranslation(t))return issues;
 const glyphs=scriptCount(s),words=t.match(/[A-Za-z]+(?:['’][A-Za-z]+)?/g)||[];
 if(glyphs>=18&&words.length<=2)issues.push('possibly omitted dialogue');
 if(/[?？][」』）)]*$/u.test(s)&&!/\?/.test(t))issues.push('question may be lost');
 if(pair==='ja'&&/(?:ません|なかった|ではない|じゃない|できない|行かない|知らない|分からない|わからない)[。！!…」』]*$/u.test(s)&&!/\b(?:not|no|never|cannot|can't|don't|doesn't|didn't|won't|couldn't|isn't|aren't|wasn't|weren't|without|nothing|nobody|neither|unable|impossible|unknown|unsure|refuse|failed)\b/i.test(t)&&!/[?？]/u.test(s))issues.push('review possible lost negation');
 return [...new Set(issues)];
}
function chooseTranslation(candidates,source,pair){
 const ranked=candidates.filter(c=>c&&validTranslation(c.text)).map((c,i)=>{
  const text=polishEnglish(c.text,source),hard=translationIssues(text,source),warnings=reviewWarnings(text,source,pair);
  return {...c,text,hard,warnings,rank:hard.length*10+warnings.length,i};
 }).sort((a,b)=>a.rank-b.rank||a.i-b.i);
 return ranked[0]||null;
}
function alternateSource(text,pair){
 const raw=String(text||'').trim().replace(/[\u200b\u200c\u200d\ufeff]/gu,'');
 const normalized=normalizeSource(raw,pair);
 if(raw!==normalized)return raw;
 if(pair==='ja'&&/[ぁ-ヿ㐀-鿿]$/u.test(raw)&&scriptCount(raw)>=7)return raw+'。';
 return sourceVariant(raw,pair);
}

function translationIssues(text,source=''){
 const t=String(text||'').trim(),issues=[];
 if(!validTranslation(t))return ['invalid English output'];if(obviousEnglishGarbage(t,source))issues.push('likely untranslated OCR noise');
 const digits=s=>(String(s).normalize('NFKC').match(/\d+/g)||[]).sort().join('|');
 // Missing digits are often legitimate when written out; unexpected new
 // numeric tokens are suspicious only when the source has no numeral at all.
 if(!digits(source)&&digits(t)&&!/[一二三四五六七八九十百千万萬億零〇两兩壱弐参일이삼사오육칠팔구십백천만억한두세네다섯여섯일곱여덟아홉열]/u.test(source))issues.push('unexplained number');
 if(/(?:[=|<>\\[\]{}]|(?:^|\s)\/(?:\s|$))/u.test(t)||/(?:[A-Za-z]\d|\d[A-Za-z]){2,}/u.test(t))issues.push('OCR-like symbols');
 if(/\b(\w{3,})\s+\1\s+\1\b/i.test(t)||/\b(\w{3,}\s+\w{3,})\s+\1\b/i.test(t))issues.push('repeated wording');
 // Very short modal questions without a predicate, e.g. How can bananas?
 // A question may intentionally trail off; don't flag ellipses or known
 // standalone auxiliaries such as "How can you?".
 if(/^(?:how|why)\s+(?:can|could|would|will|should|does|did|do)\s+(?:[a-z]+)[?]$/i.test(t)&&!/\b(?:I|you|he|she|it|we|they|this|that|these|those|anyone|someone|everyone|nobody|one|not)\?$/i.test(t))issues.push('possibly incomplete question');
 if(/\b(?:with|to|from|the|of|and|or|a|an)\s+[.!?]$/i.test(t)&&!/\.\.\.|…/u.test(t))issues.push('possibly incomplete sentence');
 return issues
}
function guidedWindows(lines,w,h,max=12){const out=[];for(const line of [...lines].sort((a,b)=>b.confidence-a.confidence)){const b=line.box;if(!validOCRBox(b)||line.confidence<35)continue;const bw=b[2]-b[0],bh=b[3]-b[1],margin=Math.max(16,Math.min(100,Math.min(bw,bh)*2.5));const a=[Math.max(0,Math.floor(b[0]-margin)),Math.max(0,Math.floor(b[1]-margin)),Math.min(w,Math.ceil(b[2]+margin)),Math.min(h,Math.ceil(b[3]+margin))];if((a[2]-a[0])*(a[3]-a[1])>w*h*.20||out.some(q=>overlapSmall(a,q.box)>.85))continue;out.push({box:a,line});if(out.length>=max)break}return out}
function completedShape(box,prior){return prior.some(b=>iou(box,b)>.55||overlapSmall(box,b)>.92&&((box[2]-box[0])*(box[3]-box[1]))<=((b[2]-b[0])*(b[3]-b[1]))*1.12)}
// Count only clearly segmented upright glyphs; irregular shapes give no estimate.
// Furigana run down the right edge of a kanji column. Require multiple
// small glyphs, tight horizontal spacing and a common vertical span. Keep
// original pixel geometry separately for border and cleanup checks.
function japaneseBodyColumns(data, w, h, columns) {
  if (columns.length < 2) return columns;
  return columns.filter((ruby, index) => {
    const body = columns[index + 1];
    if (!body) return true;
    const em = body[2] - body[0], width = ruby[2] - ruby[0];
    const gap = ruby[0] - body[2];
    if (em < 10 || width > em * .58 || gap < 0 || gap > em * .42) return true;
    if (ruby[1] < body[1] - em * .32 || ruby[3] > body[3] + em * .32) return true;
    const height = ruby[3] - ruby[1];
    if (height < 2.2 * width || height < (body[3] - body[1]) * .35) return true;
    const strip = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      const offset = ((ruby[1] + y) * w + ruby[0]) * 4;
      strip.set(data.subarray(offset, offset + width * 4), y * width * 4);
    }
    return verticalGlyphs(strip, width, height).length < 3;
  });
}
function selectionGlyphCount(data,w,h,cols=verticalColumns(data,w,h)){if(!cols.length||cols.length>5)return 0;let count=0;for(const b of cols){const cw=b[2]-b[0],ch=b[3]-b[1];const p=new Uint8ClampedArray(cw*ch*4);for(let y=0;y<ch;y++)p.set(data.subarray(((b[1]+y)*w+b[0])*4,((b[1]+y)*w+b[2])*4),y*cw*4);const glyphs=verticalGlyphs(p,cw,ch);if(!glyphs.length)return 0;count+=glyphs.length}return count}
function selectionReadingComplete(raw,source,expected){const a=accept(raw,source,false);if(!a)return false;const count=(a.text.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]/gu)||[]).length;return expected<4||count>=Math.ceil(expected*.65)}
function candidateScore(p){const b=p.crop,w=b[2]-b[0],h=b[3]-b[1];return (p.neuralOnly?12:0)+(p.ink?40:0)+(p.textEvidence??0)+Math.min(10,Math.sqrt(w*h)/12)+8*Math.max(0,1-Math.abs((p.fill??.68)-.72)/.4)+(p.clipped?0:2)}
function prioritizeCandidates(items,limit=40){return [...items].sort((a,b)=>candidateScore(b)-candidateScore(a)).slice(0,limit)}
// Split a tight text rectangle into vertical columns by its ink projection.
// Each column must look like a vertical line, not a random narrow mark.
// Split one upright vertical text column into character cells. Reject irregular
// line heights or inconsistent spacing rather than inventing missing glyphs.
function verticalGlyphs(data,w,h){
 if(w<5||h<15||h<w*1.65||data.length!==w*h*4||w*h>400000)return [];
 const runs=[];let start=-1;for(let y=0;y<=h;y++){let ink=0;if(y<h)for(let x=0;x<w;x++){const k=(y*w+x)*4;if(Math.max(data[k],data[k+1],data[k+2])<155)ink++}if(ink&&start<0)start=y;if(!ink&&start>=0){runs.push([start,y]);start=-1}}
 if(runs.length<2||runs.length>24)return [];
 const median=a=>{const b=[...a].sort((x,y)=>x-y);return b[Math.floor(b.length/2)]};
 const heights=runs.map(a=>a[1]-a[0]),mh=median(heights);
 if(mh<5||mh<w*.42||mh>w*1.65||heights.some(v=>v<mh*.52||v>mh*1.65))return [];
 const pitch=median(runs.slice(1).map((a,i)=>a[0]-runs[i][0]));if(pitch<mh*.9||pitch>mh*2.1||runs.slice(1).some((a,i)=>Math.abs(a[0]-runs[i][0]-pitch)>pitch*.38))return [];
 const glyphs=[];for(const [y0,y1] of runs){let lo=w,hi=-1;for(let y=y0;y<y1;y++)for(let x=0;x<w;x++){const k=(y*w+x)*4;if(Math.max(data[k],data[k+1],data[k+2])<155){lo=Math.min(lo,x);hi=Math.max(hi,x)}}if(hi-lo+1<3||hi-lo+1>w)return [];glyphs.push([lo,y0,hi+1,y1])}
 return glyphs
}
function validReflowReading(raw,source,glyphCount){const a=accept(raw,source,false);if(!a||a.confidence<65||/[A-Za-z0-9]/u.test(a.text))return null;const count=(a.text.match(/[\u3040-\u30ff\u3400-\u9fff]/gu)||[]).length;return count===glyphCount?a:null}
function horizontalRows(data,w,h){
 if(w<12||h<8||data.length!==w*h*4||w*h>1000000)return [];
 const transposed=new Uint8ClampedArray(data.length);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const a=(y*w+x)*4,b=(x*h+y)*4;transposed[b]=data[a];transposed[b+1]=data[a+1];transposed[b+2]=data[a+2];transposed[b+3]=data[a+3]}
 return verticalColumns(transposed,h,w).map(b=>[b[1],b[0],b[3],b[2]]).sort((a,b)=>a[1]-b[1]);
}
function verticalColumns(data,w,h){
 if(w<5||h<12||data.length!==w*h*4||w*h>1000000)return [];
 const counts=new Uint32Array(w);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const k=(y*w+x)*4;if(Math.max(data[k],data[k+1],data[k+2])<155)counts[x]++}
 const runs=[];let start=-1;for(let x=0;x<=w;x++){const on=x<w&&counts[x]>=Math.max(1,Math.floor(h*.012));if(on&&start<0)start=x;if(!on&&start>=0){runs.push([start,x]);start=-1}}
 const merged=[];for(const run of runs){const prev=merged.at(-1);if(prev&&run[0]-prev[1]<=Math.max(1,Math.floor(h*.018)))prev[1]=run[1];else merged.push(run)}
 const boxes=[];for(const [x0,x1] of merged){let y0=h,y1=-1,ink=0;for(let y=0;y<h;y++)for(let x=x0;x<x1;x++){const k=(y*w+x)*4;if(Math.max(data[k],data[k+1],data[k+2])<155){y0=Math.min(y0,y);y1=Math.max(y1,y);ink++}}const cw=x1-x0,ch=y1-y0+1;if(cw<3||ch<Math.max(12,cw*1.55)||ink<8)continue;boxes.push([x0,y0,x1,y1+1])}
 if(!boxes.length||boxes.length>9)return [];const total=counts.reduce((a,b)=>a+b,0);let used=0;for(const b of boxes)for(let x=b[0];x<b[2];x++)used+=counts[x];if(used<total*.90)return [];
 return boxes.sort((a,b)=>b[0]-a[0]);
}
function interiorInk(data,w,h,seed,threshold=195){
 const n=w*h;if(n<100||n>1800000||data.length!==n*4||!seed)return null;const sx=seed[0]|0,sy=seed[1]|0;if(sx<0||sx>=w||sy<0||sy>=h)return null;const st=sy*w+sx,k=st*4,base=[data[k],data[k+1],data[k+2]];if(Math.min(...base)<threshold)return null;
 const mask=new Uint8Array(n),outside=new Uint8Array(n),seen=new Uint8Array(n),q=new Int32Array(n);let head=0,tail=1;q[0]=st;mask[st]=1;const neighbors=i=>{const x=i%w,y=(i/w)|0;return [x?i-1:-1,x<w-1?i+1:-1,y?i-w:-1,y<h-1?i+w:-1]};
 while(head<tail){const i=q[head++];for(const j of neighbors(i)){if(j<0||mask[j])continue;const p=j*4;if(Math.min(data[p],data[p+1],data[p+2])<threshold||Math.max(Math.abs(data[p]-base[0]),Math.abs(data[p+1]-base[1]),Math.abs(data[p+2]-base[2]))>45)continue;mask[j]=1;q[tail++]=j}}
 const area=tail;if(area<n*.30||area>n*.999)return null;
 head=tail=0;const push=i=>{if(!mask[i]&&!outside[i]){outside[i]=1;q[tail++]=i}};for(let x=0;x<w;x++){push(x);push((h-1)*w+x)}for(let y=0;y<h;y++){push(y*w);push(y*w+w-1)}while(head<tail){for(const j of neighbors(q[head++]))if(j>=0)push(j)}
 const components=[];for(let i=0;i<n;i++){if(mask[i]||outside[i]||seen[i])continue;head=0;tail=1;q[0]=i;seen[i]=1;let x0=w,y0=h,x1=0,y1=0,dark=0;while(head<tail){const k=q[head++],x=k%w,y=(k/w)|0;x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);if(Math.min(data[k*4],data[k*4+1],data[k*4+2])<165)dark++;for(const j of neighbors(k))if(j>=0&&!mask[j]&&!outside[j]&&!seen[j]){seen[j]=1;q[tail++]=j}}
 if(tail>area*.075)return null;if(dark>=2)components.push([x0,y0,x1+1,y1+1])}
 if(!components.length||components.length>250)return null;const b=union(components),bw=b[2]-b[0],bh=b[3]-b[1];if(bw<3||bh<3||bw*bh>n*.66)return null;return b
}
// Compare the recognised text rectangle with independently detected ink extents.
// This is a geometry check, not a claim that OCR read every character correctly.
function coversInk(boxes,ink){if(!ink||!boxes?.length)return false;const b=union(boxes),w=ink[2]-ink[0],h=ink[3]-ink[1];if(w<=0||h<=0)return false;const pad=Math.max(4,Math.min(w,h)*.12);return b[0]<=ink[0]+pad&&b[1]<=ink[1]+pad&&b[2]>=ink[2]-pad&&b[3]>=ink[3]-pad}
// Treat missing lines in a speech bubble as unresolved rather than independently
// translating them and erasing parts of the same speech bubble.
function belongsToBubble(line,candidate){const a=line.box,b=candidate.crop;const x=(a[0]+a[2])/2,y=(a[1]+a[3])/2;return x>=b[0]&&x<=b[2]&&y>=b[1]&&y<=b[3]&&overlapSmall(a,b)>.6}
const MangaLogic={japaneseBodyColumns,japaneseDialogueInput,vocalization,reviewWarnings,chooseTranslation,alternateSource,scriptCountForOCR:scriptCount,readingSimilarity,rankIndependentReadings,rectangleBlocks,rectanglePaper,blockOwner,wholeBlockReading,glyphRunProposals,textGroups,sameReading,flatColorPatch,luminancePixels,ocrPlausible,obviousEnglishGarbage,semanticWarnings,qualityWarnings,selectionGlyphCount,selectionReadingComplete,guidedWindows,completedShape,sourceVariant,normalizeSource,polishEnglish,translationIssues,candidateScore,prioritizeCandidates,verticalColumns,horizontalRows,verticalGlyphs,validReflowReading,validOCRBox,allowLooseReading,coversInk,belongsToBubble,interiorInk,boxes,language,accept,validTranslation,iou,safePatch,union,padBox,overlapSmall,assemble,contextGroups,contextInput,contextOutput,formatEnglish,phraseKey,lookupPhrase,balloonMask,recognitionScore,chooseReading};
if(typeof module!=='undefined')module.exports=MangaLogic;
