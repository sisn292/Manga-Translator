'use strict';

async function readOrderedColumns(surface,box,source,signal,deadline=Infinity) {
  const [x,y,right,bottom]=box.map(Math.round);
  const w=right-x,h=bottom-y;
  if (!['Japanese','Auto','Chinese','Traditional Chinese'].includes(source) || w<12 || h<22 || h<w*.82) return null;
  const data=surface.getContext('2d',{willReadFrequently:true}).getImageData(x,y,w,h).data;
  let columns=MangaLogic.verticalColumns(data,w,h);
  if (source==='Japanese') columns=MangaLogic.japaneseBodyColumns(data,w,h,columns);
  if(columns.length<2 || columns.length>7) return null;
  // Upright Japanese manga runs down each column, starting with the rightmost.
  // Independent column reads avoid row-wise interleaving in wide balloons.
  const parts=[];
  for(const col of columns){
    if(performance.now()>=deadline)return null;
    const bounds=[x+col[0],y+col[1],x+col[2],y+col[3]];
    const tile=crop(surface,bounds,16,true);
    const raw=await ocr(tile,true,5,signal);
    const a=MangaLogic.accept(raw,source,false);
    if(!a || a.confidence<68) return null;
    parts.push({...a,box:bounds});
  }
  return {...MangaLogic.assemble(parts,true),lines:parts,engine:'Vertical column OCR'};
}

// Start with visible balloon interiors while the detector warms. Detector output
// adds captions and free text. Whole-page OCR also handles scans without a balloon.
async function scanPage(surface, settings, job, start) {
  const {width, height} = surface;
  const {source} = settings;
  const signal = job.controller.signal;
  const pixels = surface.getContext('2d', {willReadFrequently: true}).getImageData(0, 0, width, height).data;
  job.stage = 'Finding speech bubbles';
  const detection = standardOnly ? Promise.resolve(null) : bounded(MangaNeural.scan(surface, source, signal),24000,signal).catch(() => null);
  const shapes = MangaLogic.boxes(pixels, width, height).slice(0, 40);
  for (const shape of shapes) {
    shape.ink = inkCrop(surface, shape);
  }
  const rectangles=MangaLogic.rectangleBlocks(pixels,width,height);
  const balloons=[...rectangles,...shapes.filter(shape=>shape.ink&&!rectangles.some(r=>MangaLogic.overlapSmall(r.crop,shape.crop)>.85))];
  const covered = [], tried = new Set(), unresolved=[];
  const norm = box => box.map((v,i) => Math.max(0, Math.min(1000, Math.round(v*1000/(i%2?height:width)))));
  const overlaps = box => covered.some(old => {
    const area=b=>(b[2]-b[0])*(b[3]-b[1]);
    const share=MangaLogic.overlapSmall(box,old);
    // Suppress tiny second-pass OCR fragments of a sentence that has already been read.
    // A larger candidate around a short neighbour can still contain new dialogue.
    return MangaLogic.iou(box,old)>.55 || (share>.90 && area(box)<=area(old)) ||
      (share>.85 && Math.min(area(box),area(old))/Math.max(area(box),area(old))>.60);
  });
  const hasTime = () => performance.now()-start < (standardOnly ? 48000 : 55000);
  let pagePair = null;
  let textEvidence = [];
  // Standalone tiny "words" over detailed art are a common source of
  // spurious text cards. Trust a real balloon, detector or manual selection.
  function unsupportedFragment(accepted, box, shape, engine){
    if(shape || !job.neural || accepted.pair!=='ja' ||
        !['Page OCR','Recovery OCR'].includes(engine) ||
        MangaLogic.scriptCountForOCR(accepted.text)>3) return false;
    if(textEvidence.some(t=>MangaLogic.overlapSmall(box,t.box)>.48)) return false;
    const [x,y,right,bottom]=box;
    let paper=0,ink=0,n=0;
    for(let v=y;v<bottom;v+=2)for(let u=x;u<right;u+=2){
      const i=(v*width+u)*4,l=(pixels[i]+pixels[i+1]+pixels[i+2])/3;
      paper+=Number(l>222);ink+=Number(l<35);n++;
    }
    return accepted.confidence<84 || Math.max(ink,paper)<n*.6;
  }
  async function translateAccepted(accepted,learned,signal=job.controller.signal){
    job.stage = 'Translating dialogue';
    const began = performance.now();
    let rawEnglish;
    try {rawEnglish=learned?.text || await translated(accepted.text, accepted.pair, signal);}
    catch(error){abortCheck(signal);job.translationFailures=(job.translationFailures||0)+1;return null;}
    abortCheck(signal);
    job.translationMs += performance.now()-began;
    if(!learned&&hasTime()&&(!MangaLogic.validTranslation(rawEnglish)||MangaLogic.obviousEnglishGarbage(rawEnglish,accepted.text))){
      const variant=MangaLogic.alternateSource(accepted.text,accepted.pair);
      try{rawEnglish=await translated(variant,accepted.pair,signal,{raw:true,bundled:true})}catch(error){abortCheck(signal)}
    }
    let english='',issues=[];
    if(MangaLogic.validTranslation(rawEnglish)&&!MangaLogic.obviousEnglishGarbage(rawEnglish,accepted.text)){
      english=learned?.kind==='correction'?rawEnglish.trim():MangaLogic.polishEnglish(rawEnglish,accepted.text);
      issues=learned?.kind==='correction'?[]:MangaLogic.reviewWarnings(english,accepted.text,accepted.pair);
      if(issues.length&&!learned&&hasTime()){
        const alt=await retryTranslation(accepted.text,accepted.pair,english,issues,signal);
        if(alt){english=alt.text;issues=alt.warnings}
      }
    }
    if(learned?.kind!=='correction'&&MangaLogic.translationIssues(english,accepted.text).length){
      const recovered=!learned&&hasTime()?await recoverJapaneseTranslation(accepted.text,accepted.pair,signal):null;
      if(!recovered)return null;
      english=recovered.text;issues=recovered.warnings;
    }
    if(!MangaLogic.validTranslation(english))return null;
    return {english,issues,rawEnglish};
  }
  async function show(raw, box, shape, geometry, engine, allowPlate = false, review = {}) {
    const accepted = MangaLogic.accept(raw, source, false);
    if (!accepted || overlaps(box) || accepted.confidence < (allowPlate ? 63 : 57)) return false;
    if(unsupportedFragment(accepted,box,shape,engine))return false;
    // Never commit a fragment of an identified bubble or narration box.
    if(shape?.ink && !MangaLogic.coversInk(geometry,shape.ink))return false;
    if (source === 'Auto') {
      if (/[ぁ-ヿ]/u.test(accepted.text)) pagePair = 'ja';
      if (/[가-힣]/u.test(accepted.text)) pagePair = 'ko';
      if (pagePair === 'ja' && accepted.pair === 'zh') accepted.pair = 'ja';
    }
    const learned=MangaLogic.lookupPhrase(accepted.pair,accepted.text,settings.corrections);
    const translatedResult=await translateAccepted(accepted,learned);if(!translatedResult)return false;
    let output = shape?.rectangle ? await rectangleCleanup(surface,shape) : shape && geometry.length ? await fullBubble(surface, shape, geometry) : null;
    // Keep original artwork and unread text when a known shape cannot be cleaned safely.
    if(shape&&!output)return false;
    if (!output) {
      const padded = MangaLogic.padBox(box, width, height);
      let background = await patch(surface, padded);
      if (background) output = {box:padded, clean_patch:background, patch_type:'webp'};
      else if (allowPlate && accepted.confidence >= 76) {
        // On textured art, use a compact and reversible text card.
        output = {box:padded, textCard:true};
      } else return false;
    }
    covered.push(box);
    const region={...output,box:norm(output.box),source:accepted.text,pair:accepted.pair,
      confidence:accepted.confidence,learned:learned?.kind||null,selectedEngine:engine,
      ocrDisagreement:!!review.disagreement,ocrAlternatives:review.alternatives||[],ink:'#111111'};
    const {english,issues,rawEnglish}=translatedResult;
    job.regions.push({...region,translation:english,uncertain:accepted.confidence<72||issues.length>0||!!review.disagreement,semanticWarnings:issues,rawTranslation:rawEnglish});
    return true;
  }
  async function read(box, shape, detected = false) {
    abortCheck(signal);
    if(shape?.ink)box=shape.ink;
    if (!MangaLogic.validOCRBox(box, 6) || overlaps(box) || !hasTime()) return;
    const key = box.join(',')+'|'+detected;
    if (tried.has(key)) return;
    tried.add(key);
    job.stage = 'Reading speech bubbles';
    const [x,y,r,b] = box, bw=r-x, bh=b-y;
    const cjk = ['Japanese','Auto','Chinese','Traditional Chinese'].includes(source);
    let expected=0,columns=[],ruby=false;
    if(cjk && bh>=bw*.70 && bw*bh<=1000000){
      const data=surface.getContext('2d',{willReadFrequently:true}).getImageData(x,y,bw,bh).data;
      columns=MangaLogic.verticalColumns(data,bw,bh);
      if(columns.length){
        if(source==='Japanese'||(source==='Auto'&&pagePair==='ja')){
          const body=MangaLogic.japaneseBodyColumns(data,bw,bh,columns);
          ruby=body.length<columns.length;
          columns=body;
        }
        expected=MangaLogic.selectionGlyphCount(data,bw,bh,columns);
      }
    }
    // Unconfirmed shapes in hair and screentones often trigger every OCR
    // fallback. Keep them eligible for the independent whole-page text pass.
    if (!detected && shape && !shape.rectangle && job.neural && source==='Japanese' && !expected && !columns.length) return;
    const direction = cjk && (columns.length>0 || bh>bw*1.14 || (source==='Japanese'&&bh>bw*.85));
    const readings=[];
    const addReading=(raw,geom,engine)=>{
      if(!raw||!MangaLogic.accept(raw,source,false))return;
      if(shape?.ink&&!MangaLogic.coversInk(geom,shape.ink))return;
      readings.push({raw,geom,engine});
    };
    const specialist=source==='Auto'?(pagePair?({ja:'Japanese',ko:'Korean',zh:'Chinese'}[pagePair]||null):null):source;
    // A manga recognizer reads the entire sentence, not independent characters.
    // Try it first for detector-approved or vertical Japanese blocks.
    if(!standardOnly && specialist && (detected||direction||specialist==='Korean'||specialist.includes('Chinese'))){
      const rec=await bounded(MangaNeural.readRegion(surface,MangaLogic.padBox(box,width,height),specialist,signal),8000,signal).catch(()=>null);
      abortCheck(signal);
      if(rec)addReading(rec,rec.lines?.map(l=>l.box)||[box],rec.engine);
    }
    if(ruby && readings.length && expected && readings[0].raw.confidence>=80){
      const count=MangaLogic.scriptCountForOCR(readings[0].raw.text);
      if(count===expected && await show(readings[0].raw,box,shape,readings[0].geom,readings[0].engine,detected||!!shape)) return;
    }
    async function tess(v,mode){
      if(!hasTime()&&readings.length)return;
      const tile=crop(surface,box,16,true),began=performance.now();
      try{
        const raw=await ocr(tile,v,mode,signal);
        const all=readLines(raw,v,20),good=all.filter(l=>MangaLogic.accept(l,source,false));
        const geom=good.map(l=>l.box.map((q,i)=>Math.round((i%2?y:x)+Math.max(0,Math.min(1,(q-16)/(i%2?tile.height-32:tile.width-32)))*(i%2?bh:bw))));
        // Do not silently discard a substantial unrecognized line.
        if(all.some(l=>!good.includes(l)&&MangaLogic.scriptCountForOCR(l.text)>=2))return;
        if(good.length)addReading(MangaLogic.assemble(good,v),geom,'Tesseract '+(v?'vertical':'horizontal'));
        else if(!shape)addReading(raw,[],'Tesseract '+(v?'vertical':'horizontal'));
      }catch(error){abortCheck(signal);job.ocrFailures=(job.ocrFailures||0)+1}
      finally{job.ocrMs+=performance.now()-began}
    }
    const best=()=>MangaLogic.rankIndependentReadings(readings,source,expected);
    // For a clean high-confidence complete neural reading, skip extra work
    // unless the glyph count suggests a truncated answer.
    if(!best().length||best()[0].accepted.confidence<88||expected>=6&&best()[0].accepted.text.length<expected*.85){
      await tess(direction,direction?5:6);
    }
    const first=best()[0];
    if(hasTime()&&direction&&columns.length>=2&&columns.length<=7&&(!first||first.accepted.confidence<80||expected>=6&&first.accepted.text.length<expected*.85)&&((job.columnRetries||0)<5)){
      job.columnRetries=(job.columnRetries||0)+1;
      try{
        const ordered=await readOrderedColumns(surface,box,source,signal,start+(standardOnly?48000:55000));
        if(ordered)addReading(ordered,ordered.lines.map(l=>l.box),ordered.engine);
      }catch(error){abortCheck(signal)}
    }
    if(hasTime()&&(!best().length||best()[0].accepted.confidence<68)&&((job.orientationRetries||0)<6)&&cjk){
      job.orientationRetries=(job.orientationRetries||0)+1;
      await tess(!direction,direction?6:5);
    }
    const ranked=best();
    for(const candidate of ranked){
      const alternatives=ranked.filter(q=>q!==candidate&&q.engine!==candidate.engine);
      const conflict=alternatives.some(q=>q.accepted.confidence>=75&&candidate.accepted.confidence>=75&&MangaLogic.readingSimilarity(candidate.accepted.text,q.accepted.text)<.65);
      const review={disagreement:conflict,alternatives:alternatives.slice(0,2).map(q=>({text:q.accepted.text,engine:q.engine,confidence:q.accepted.confidence}))};
      if(await show(candidate.raw,box,shape,candidate.geom,candidate.engine,detected||!!shape,review))return;
      if(!hasTime())break;
    }
  }
  const sorted = balloons.sort((a,b)=>Number(!!b.rectangle)-Number(!!a.rectangle)||a.crop[1]-b.crop[1]||b.crop[0]-a.crop[0]);
  job.total = sorted.length;
  // Read a few inexpensive interiors immediately, then prioritise detected text before decorative shapes consume the budget.
  const attemptedShapes=new Set();
  async function readShape(shape){
    if(attemptedShapes.has(shape)||overlaps(shape.ink)||!hasTime())return;
    attemptedShapes.add(shape);
    await read(shape.ink,shape);job.processed++;
    if(!overlaps(shape.ink))unresolved.push({box:shape.ink,shape});
  }
  const lead = sorted.filter(shape => shape.rectangle).slice(0,2);
  for (const shape of lead) await readShape(shape);
  const model=await detection;
  abortCheck(signal);
  job.neural=!!model;
  if(model)textEvidence=[...model.texts,...model.free];
  job.neuralFallback=!model;
  const targets=[];
  if(model){
    for(const item of [...model.texts,...model.free]){
      const shape=balloons.find(s=>MangaLogic.belongsToBubble(item,s));
      targets.push({box:shape?.ink||item.box,shape,score:item.score});
    }
    // Some pages yield an outer speech balloon but no inner text detection.
    for(const shell of model.bubbles){
      if(targets.some(t=>MangaLogic.belongsToBubble({box:t.box},{crop:shell.box})))continue;
      const known=balloons.find(s=>MangaLogic.iou(s.crop,shell.box)>.42);
      if(known){targets.push({box:known.ink,shape:known,score:shell.score});continue}
      const [x,y,r,b]=shell.box, w=r-x,h=b-y;
      if(w<16||h<16||w*h>width*height*.4)continue;
      const data=surface.getContext('2d',{willReadFrequently:true}).getImageData(x,y,w,h).data;
      // Find the local ink inside a closed balloon at looser brightness thresholds.
      let found=null;
      for(const threshold of [205,184]){
        for(const part of MangaLogic.boxes(data,w,h,threshold,true)){
          if(!part.seed)continue;
          const move=bb=>bb.map((v,i)=>v+(i%2?y:x));
          const shape={...part,crop:move(part.crop),box:move(part.box)};
          shape.ink=inkCrop(surface,shape);
          if(shape.ink){found=shape;break}
        }
        if(found)break;
      }
      const padX=Math.max(2,Math.round(w*.14)),padY=Math.max(2,Math.round(h*.12));
      targets.push({box:found?.ink||[x+padX,y+padY,r-padX,b-padY],shape:found,score:shell.score});
    }
  }
  targets.sort((a,b)=>b.score-a.score);
  job.total+=targets.length;
  const priorityTargets=targets.slice(0,48);
  for(const {box,shape} of priorityTargets){
    if(!hasTime())break;
    if(!overlaps(box)){await read(box,shape,true);if(!overlaps(box))unresolved.push({box,shape});}
    job.processed++;
  }
  // A detector assignment overrides purely geometric screening. Do not
  // rerun an identical failed crop before the independent recovery pass.
  for(const shape of sorted.slice(0,40)){
    if (priorityTargets.some(item => item.shape === shape)) continue;
    await readShape(shape);
  }
  // Always try a page pass if the two detectors found no readable text. When
  // there are gaps, reuse its recognised lines without running another crop OCR.
  const lines=[];
  const modes=source==='Japanese'?[true,false]:source==='Korean'?[false]:[false,true];
  for (const verticalMode of modes) {
    if (!hasTime() || (verticalMode && lines.length && source!=='Japanese' && job.regions.length)) break;
    job.stage='Checking remaining text';
    try { lines.push(...await pageLines(surface,verticalMode,signal,settings.pageKey)); }
    catch(error){abortCheck(signal);job.ocrFailures=(job.ocrFailures||0)+1;job.pageOCRFailures=(job.pageOCRFailures||0)+1;}
    for(const group of MangaLogic.textGroups(lines,source,width,height).slice(0,35)){
      const box=group.box;
      if(overlaps(box)||!hasTime())continue;
      const shape=balloons.find(s=>MangaLogic.belongsToBubble({box},s));
      await show(group.raw,box,shape,group.lines.map(l=>l.box),'Page OCR',true);
    }
  }
  // A second local crop pass covers rotated columns, reversed contrast and short
  // captions when the primary read produced no English. Never create text for an unread region.
  const queued=unresolved.filter((item,i,all)=>!overlaps(item.box)&&!all.slice(0,i).some(a=>MangaLogic.iou(a.box,item.box)>.72));
  for(const {box,shape} of queued.slice(0,14)){
    if(!hasTime())break;
    abortCheck(signal);
    job.stage='Reading missed speech bubbles';
    const area=MangaLogic.padBox(box,width,height),tile=crop(surface,area,14,false),vertical=source!=='Korean'&&(box[3]-box[1])>(box[2]-box[0])*1.05;
    const ctx=tile.getContext('2d',{willReadFrequently:true}),px=ctx.getImageData(0,0,tile.width,tile.height);
    let dim=0,total=0;
    for(let y=14;y<tile.height-14;y+=4)for(let x=14;x<tile.width-14;x+=4){const j=(y*tile.width+x)*4;total++;if(Math.max(...px.data.subarray(j,j+3))<125)dim++}
    if(total&&dim/total>.5){for(let y=14;y<tile.height-14;y++)for(let x=14;x<tile.width-14;x++){const j=(y*tile.width+x)*4;for(let k=0;k<3;k++)px.data[j+k]=255-px.data[j+k]}ctx.putImageData(px,0,0)}
    let raw;try{raw=await ocr(tile,vertical,vertical?5:11,signal)}catch(error){abortCheck(signal);job.ocrFailures=(job.ocrFailures||0)+1;continue}
    const lines=readLines(raw,vertical,32);
    const reading=lines.length?MangaLogic.assemble(lines,vertical):raw;
    const aw=area[2]-area[0],ah=area[3]-area[1];
    const geom=lines.map(l=>l.box.map((v,i)=>Math.round((i%2?area[1]:area[0])+Math.max(0,Math.min(1,(v-14)/(i%2?tile.height-28:tile.width-28)))*(i%2?ah:aw))));
    await show(reading,box,shape,geom,'Recovery OCR',true);
  }
  const ocrPartial=!hasTime();
  if (settings.context && job.regions.length > 1 && hasTime()) {
    job.stage = 'Checking nearby dialogue';
    for(const group of MangaLogic.contextGroups(job.regions).slice(0,3)){
      if(!hasTime())break;
      try {
        const raw=await translated(MangaLogic.contextInput(group),group[0].pair,signal);
        const revised=MangaLogic.contextOutput(raw,group);
        if(revised)group.forEach((line,i)=>{
          if(line.learned || !MangaLogic.validTranslation(revised[i]) || MangaLogic.reviewWarnings(revised[i],line.source,line.pair).length) return;
          const value=MangaLogic.polishEnglish(revised[i],line.source);
          if(!MangaLogic.reviewWarnings(line.translation,line.source,line.pair).length||MangaLogic.reviewWarnings(value,line.source,line.pair).length)return;
          if(value!==line.translation){line.directTranslation=line.translation;line.translation=value;line.contextual=true;line.semanticWarnings=[];line.uncertain=!!line.ocrDisagreement||line.confidence<78;}
        });
      }catch(error){abortCheck(signal);}
    }
  }
  job.partial=ocrPartial||(!job.regions.length&&!!job.pageOCRFailures);
  job.missed=[...balloons.map(p=>p.ink),...targets.map(t=>t.box)].filter((box,i,all)=>!overlaps(box)&&!all.slice(0,i).some(other=>MangaLogic.iou(other,box)>.65)).length;
  // A second full scan is expensive. Geometric guesses in the background
  // alone do not warrant one when the model's actual text is covered.
  job.retrySuggested = !model || !job.regions.length || textEvidence.some(
    item=>item.score>=.61&&!overlaps(item.box) &&
      !covered.some(old=>MangaLogic.overlapSmall(item.box,old)>.48));
  job.detected=balloons.length;
  job.processed=Math.min(job.total,job.processed);
}
