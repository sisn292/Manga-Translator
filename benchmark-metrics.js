'use strict';
const BenchmarkMetrics=(()=>{
const normSource=s=>String(s||'').normalize('NFKC').replace(/[\s\p{P}]/gu,'');
const normEnglish=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/’/g,"'").replace(/[^\p{L}\p{N}']+/gu,' ').trim();
function distance(a,b){a=Array.from(a);b=Array.from(b);let prev=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));prev=next}return prev[b.length]}
function ocr(ref,actual){const a=normSource(ref),b=normSource(actual),characters=Array.from(a).length,errors=distance(a,b);return {errors,characters,cer:characters?errors/characters:null,exact:characters>0&&a===b}}
function counts(s,n){const a=Array.from(s),out=new Map();for(let i=0;i<=a.length-n;i++){const k=a.slice(i,i+n).join('');out.set(k,(out.get(k)||0)+1)}return out}
function charF(a,b){a=normEnglish(a);b=normEnglish(b);if(!a||!b)return 0;let sum=0,used=0;for(let n=1;n<=4;n++){const x=counts(a,n),y=counts(b,n),nx=Math.max(0,Array.from(a).length-n+1),ny=Math.max(0,Array.from(b).length-n+1);if(!nx&&!ny)continue;let common=0;for(const [k,v] of x)common+=Math.min(v,y.get(k)||0);sum+=2*common/(nx+ny);used++}return used?sum/used:0}
function english(refs,actual){return {exact:!!actual&&refs.some(r=>normEnglish(r)===normEnglish(actual)),similarity:Math.max(0,...refs.map(r=>charF(r,actual)))}}
function area(x){return Math.max(0,x[2]-x[0])*Math.max(0,x[3]-x[1])}
function iou(a,b){const i=area([Math.max(a[0],b[0]),Math.max(a[1],b[1]),Math.min(a[2],b[2]),Math.min(a[3],b[3])]);return i/Math.max(1,area(a)+area(b)-i)}
function validBox(b){return Array.isArray(b)&&b.length===4&&b.every(v=>Number.isFinite(v)&&v>=0&&v<=1000)&&b[2]>b[0]&&b[3]>b[1]}
function match(expected,actual,threshold=.3){const candidates=[];expected.forEach((r,i)=>actual.forEach((a,j)=>{if(!validBox(a.box))return;const score=iou(r.box,a.box);if(score>=threshold)candidates.push({i,j,score})}));candidates.sort((a,b)=>b.score-a.score);const seenI=new Set(),seenJ=new Set(),pairs=[];for(const p of candidates){if(seenI.has(p.i)||seenJ.has(p.j))continue;seenI.add(p.i);seenJ.add(p.j);pairs.push(p)}return {pairs,matched:pairs.length,missing:expected.length-pairs.length,extra:actual.length-pairs.length}}
function summarize(rows){const n=rows.length,matched=rows.filter(r=>r.found).length,characters=rows.reduce((a,r)=>a+r.ocr.characters,0),errors=rows.reduce((a,r)=>a+r.ocr.errors,0),present=rows.filter(r=>r.found);return {expected:n,matched,coverage:n?matched/n:null,cer:characters?errors/characters:null,exactOCR:rows.filter(r=>r.ocr.exact).length,meanReferenceSimilarity:n?rows.reduce((a,r)=>a+r.english.similarity,0)/n:null,grammarFlags:present.filter(r=>r.issues.length).length,grammarChecked:present.length}}
return {ocr,english,iou,validBox,match,summarize};
})();if(typeof module!=='undefined')module.exports=BenchmarkMetrics;