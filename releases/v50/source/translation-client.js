'use strict';

// One serialized WASM worker holds the active language. The Japanese recovery
// model is lazy, shares the runtime and has its own short idle limit.
const MangaTranslation = (() => {
  let tail = Promise.resolve(), sequence = 0;
  let worker = null;
  // Exact final input, language and decoding mode only. Never reuse a
  // context-dependent output for another input or share across language pairs.
  const results = new Map();
  const maxEntries=512, maxChars=500000;
  let cachedChars=0;
  function cachePut(key,value){
    if(typeof value!=='string'||value.length>12000||key.length>6100)return;
    if(results.has(key))cachedChars-=key.length+results.get(key).length;
    results.delete(key);results.set(key,value);cachedChars+=key.length+value.length;
    while(results.size>maxEntries||cachedChars>maxChars){
      const oldest=results.keys().next().value;
      cachedChars-=oldest.length+results.get(oldest).length;results.delete(oldest);
    }
  }
  function cachedRun(pair,text,signal,beam){
    signal?.throwIfAborted();
    const effective=pair==='ja'&&beam===4?4:1;
    const key=JSON.stringify([pair,effective,text]);
    if(results.has(key)){
      const value=results.get(key);results.delete(key);results.set(key,value);
      return value;
    }
    return run(pair,text,signal,effective).then(value=>{
      signal?.throwIfAborted();cachePut(key,value);return value;
    });
  }
  function run(pair, text, signal, beam=1) {
    signal?.throwIfAborted();
    if (!worker) worker = new Worker(new URL('translation/runtime/translate-worker.js', self.location.href));
    const current = worker;
    return new Promise((resolve, reject) => {
      const id = ++sequence;let settled=false;
      function finish(fn, value, reset = false) {
        if(settled)return;settled=true;
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
        current.onmessage = current.onerror = current.onmessageerror = null;
        if (reset) {
          current.terminate();
          if (worker === current) worker = null;
        }
        fn(value);
      }
      const abort = () => finish(reject, new DOMException('Stopped', 'AbortError'), true);
      const timer = setTimeout(() => finish(reject, Error('The English language model timed out.'), true), 25000);
      current.onerror = event => finish(reject, Error(event.message || 'English model could not start.'), true);
      current.onmessageerror = () => finish(reject, Error('Could not read the English model response.'), true);
      current.onmessage = ({data}) => {
        if (data.id !== id) return;
        if (data.error) finish(reject, Error(data.error), true);
        else finish(resolve, data.text);
      };
      signal?.addEventListener('abort', abort, {once: true});
      if(signal?.aborted){abort();return;}
      try{current.postMessage({id,pair,text,beam});}catch(error){finish(reject,error,true)}
    });
  }
  return {
    translate(pair, text, signal, beam=1) {
      const next = tail.then(() => cachedRun(pair, text, signal, beam));
      tail = next.catch(() => {});
      return next;
    }
  };
})();
