// Optional development/setup command: node install-neural.mjs
// Downloads third-party model weights and a pinned runtime to this extension folder.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const root=path.dirname(fileURLToPath(import.meta.url)), dest=path.join(root,'neural');
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'manga-neural-'));
await fs.mkdir(dest,{recursive:true});
let prior={};try{prior=JSON.parse(await fs.readFile(path.join(dest,'ready.json'),'utf8'))}catch{}
const hashes={},installed={ready:false,manga:false,paddle:false,lama:false};
async function download(url,file,max=240*1024*1024,expected=null){
 const target=path.join(dest,file),expectedHash=expected||prior.hashes?.[file];
 try{const bytes=await fs.readFile(target),hash=createHash('sha256').update(bytes).digest('hex');if(expectedHash&&hash===expectedHash&&bytes.length>=100&&bytes.length<=max){hashes[file]=hash;console.log('Reusing '+file);return bytes}}catch{}
 let last;for(let attempt=1;attempt<=3;attempt++){try{
 console.log('Downloading '+file+' (attempt '+attempt+'/3)');const res=await fetch(url,{redirect:'follow',signal:AbortSignal.timeout(900000)});if(!res.ok)throw Error('Download failed: '+res.status+' '+url);
 const chunks=[];let size=0;for await(const chunk of res.body){size+=chunk.length;if(size>max)throw Error('Asset exceeds size limit '+file);chunks.push(chunk)}const bytes=Buffer.concat(chunks,size);
 if(bytes.length<100||bytes.subarray(0,100).toString().includes('git-lfs.github.com'))throw Error('Invalid asset '+file);const hash=createHash('sha256').update(bytes).digest('hex');if(expected&&hash!==expected)throw Error('SHA256 mismatch for '+file);
 await fs.writeFile(target+'.part',bytes);await fs.rename(target+'.part',target);hashes[file]=hash;return bytes
 }catch(e){last=e;await fs.rm(target+'.part',{force:true});console.warn(e.message);if(attempt<3)await new Promise(r=>setTimeout(r,2000*attempt))}}throw last
}

try{
 console.log('Installing pinned ONNX Runtime Web and YAML parser (setup only)…');
 const args=['install','--ignore-scripts','--no-audit','--no-fund','--save-exact','onnxruntime-web@1.22.0','js-yaml@4.1.0'];
 const command=process.platform==='win32'?'npm.cmd':'npm';
 const run=spawnSync(command,args,{cwd:temp,stdio:'inherit',shell:process.platform==='win32'});
 if(run.error||run.status!==0)throw Error('npm installation failed. Install Node.js 20 or newer first.');
 const require=createRequire(path.join(temp,'package.json')),yaml=require('js-yaml');
 const ortDir=path.join(temp,'node_modules','onnxruntime-web'),dist=path.join(ortDir,'dist'),runtime=path.join(dest,'runtime');
 await fs.mkdir(runtime,{recursive:true});
 for(const name of await fs.readdir(dist))if(name.endsWith('.wasm')||name.endsWith('.mjs'))await fs.copyFile(path.join(dist,name),path.join(runtime,name));
 await fs.access(path.join(runtime,'ort.wasm.min.mjs'));
 for(const name of ['LICENSE','ThirdPartyNotices.txt'])try{await fs.copyFile(path.join(ortDir,name),path.join(runtime,name))}catch{}
 // Model publisher URLs; known binary hashes are pinned for detector and Manga OCR.
 const base='https://huggingface.co/PaddlePaddle/';
 await download('https://huggingface.co/ogkalu/comic-text-and-bubble-detector/resolve/main/detector-v4-s_int8.onnx','detector.onnx',30*1024*1024,'5fe9e4f576e49d4e7e8b0e029d6d3cdc252abd4694113e1cae120e62c931ea79');
 installed.ready=true;
 async function save(){await fs.writeFile(path.join(dest,'ready.json'),JSON.stringify({...installed,runtime:'1.22.0',hashes},null,2)+'\n')}
 await save();
 try{for(const [key,model] of [['cjk','PP-OCRv5_mobile_rec_onnx'],['ko','korean_PP-OCRv5_mobile_rec_onnx']]){
  const url=base+model+'/resolve/main/';
  const config=yaml.load((await download(url+'inference.yml',key+'.yml',8*1024*1024)).toString('utf8'));
  const dict=config?.PostProcess?.character_dict;if(!Array.isArray(dict)||dict.length<100||config.PostProcess.name!=='CTCLabelDecode')throw Error('Unsupported model config '+model);
  await fs.writeFile(path.join(dest,key+'.json'),JSON.stringify(dict));await download(url+'inference.onnx',key+'.onnx');
 }installed.paddle=true;await save()}catch(e){console.warn('PaddleOCR not installed: '+e.message)}
 try{const url='https://huggingface.co/onnx-community/manga-ocr-base-ONNX/resolve/main/';
 await download(url+'config.json','manga-config.json',1024*1024);
 await download('https://huggingface.co/kha-white/manga-ocr-base/resolve/main/vocab.txt','manga-vocab.txt',1024*1024);
 await download(url+'onnx/encoder_model_quantized.onnx','manga-encoder.onnx',120*1024*1024,'ddd1af56963093795705fa38da6ce7e6567d1658e7c7359db7e13fcd37dbf279');
 await download(url+'onnx/decoder_model_quantized.onnx','manga-decoder.onnx',60*1024*1024,'2e7177d2b0a59f1c612b694ed70c13971bee765cc2b2bc7bc9376e4753652f27');
 installed.manga=true;await save()}catch(e){console.warn('Manga OCR not installed: '+e.message)}
 if(!process.argv.includes('--no-art'))try{await download('https://huggingface.co/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx','lama.onnx',350*1024*1024);installed.lama=true;await save()}catch(e){console.warn('LaMa not installed: '+e.message)}
 console.log('Installed files:',JSON.stringify(installed));console.log('Reload the unpacked extension in chrome://extensions. The optional diagnostic page neural-test.html can check actual inference. File readiness is not an inference test.');if(!installed.paddle||!installed.manga||(!process.argv.includes('--no-art')&&!installed.lama))process.exitCode=1;
}catch(e){console.error(e.message);process.exitCode=1;console.error('The original Tesseract engine remains available.');}
finally{await fs.rm(temp,{recursive:true,force:true})}
