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
await fs.writeFile(path.join(dest,'ready.json'),'{"ready":false}\n');
const hashes={};
async function download(url,file,max=240*1024*1024){console.log('Downloading '+file);const res=await fetch(url,{redirect:'follow',signal:AbortSignal.timeout(240000)});if(!res.ok)throw Error('Download failed: '+res.status+' '+url);const bytes=Buffer.from(await res.arrayBuffer());if(bytes.length<100||bytes.length>max||bytes.subarray(0,100).toString().includes('git-lfs.github.com'))throw Error('Invalid asset '+file);hashes[file]=createHash('sha256').update(bytes).digest('hex');await fs.writeFile(path.join(dest,file),bytes);return bytes}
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
 const base='https://huggingface.co/PaddlePaddle/';
 for(const [key,model] of [['cjk','PP-OCRv5_mobile_rec_onnx'],['ko','korean_PP-OCRv5_mobile_rec_onnx']]){
  const url=base+model+'/resolve/main/';
  const config=yaml.load((await download(url+'inference.yml',key+'.yml',8*1024*1024)).toString('utf8'));
  const dict=config?.PostProcess?.character_dict;if(!Array.isArray(dict)||dict.length<100||config.PostProcess.name!=='CTCLabelDecode')throw Error('Unsupported model config '+model);
  await fs.writeFile(path.join(dest,key+'.json'),JSON.stringify(dict));
  await download(url+'inference.onnx',key+'.onnx');
 }
 // Original model author; quantized export with images/orig_target_sizes inputs.
 await download('https://huggingface.co/ogkalu/comic-text-and-bubble-detector/resolve/main/detector-v4-s_int8.onnx','detector.onnx');
 await fs.writeFile(path.join(dest,'ready.json'),JSON.stringify({ready:true,runtime:'1.22.0',hashes},null,2)+'\n');
 console.log('Model files installed. Reload the unpacked Chrome extension. Local neural inference is experimental.');
}catch(e){console.error(e.message);process.exitCode=1;console.error('The original Tesseract engine remains available.');}
finally{await fs.rm(temp,{recursive:true,force:true})}
