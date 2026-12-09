"""Opt-in benchmark on a permission-cleared, locally annotated corpus. No web scraping."""
import argparse, base64, json, time, urllib.request, unicodedata, statistics
from pathlib import Path
from collections import defaultdict

def norm(s):return ''.join(c for c in unicodedata.normalize('NFKC',s) if c.isalnum())
def edit(a,b):
    row=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        nxt=[i]
        for j,y in enumerate(b,1):nxt.append(min(nxt[-1]+1,row[j]+1,row[j-1]+(x!=y)))
        row=nxt
    return row[-1]
def iou(a,b):
    inter=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]));area=lambda x:(x[2]-x[0])*(x[3]-x[1]);return inter/max(1,area(a)+area(b)-inter)
def post(root,token,op,data):
    req=urllib.request.Request(root+'/'+op,data=json.dumps(data).encode(),headers={'Content-Type':'application/json','X-MangaTranslator-Token':token});return json.load(urllib.request.urlopen(req,timeout=30))
def run(args):
    import getpass
    token=getpass.getpass('Pairing token: ');manifest=Path(args.manifest).resolve();out=Path(args.out);rows=[];counts=defaultdict(int)
    for line in manifest.read_text(encoding='utf-8').splitlines():
        if not line.strip():continue
        item=json.loads(line);lang=item['language']
        if lang not in ('Japanese','Korean','Chinese') or not item.get('permission') or not item.get('regions'):raise ValueError('Each sample needs explicit permission, language and annotated regions')
        if counts[lang]>=args.per_language:continue
        counts[lang]+=1;start=time.perf_counter();row={'id':item['id'],'language':lang,'reference':item['regions']}
        try:
            path=(manifest.parent/item['image']).resolve();jid=post(args.root,token,'submit',{'image':base64.b64encode(path.read_bytes()).decode(),'settings':{'source':lang,'target':'English','model':args.model}})['id']
            for _ in range(180):
                job=post(args.root,token,'job',{'id':jid})
                if job['state'] not in ('running','queued'):break
                time.sleep(2)
            if job['state']!='done':raise RuntimeError(job.get('error',job['state']))
            predicted=job['regions'];used=set();matched=0;errors=0;characters=0;exact=0
            for ref in item['regions']:
                s=norm(ref['source']);characters+=len(s);choices=[(iou(ref['box'],p['box']),i) for i,p in enumerate(predicted) if i not in used];score,i=max(choices,default=(0,-1))
                if score>=.5:used.add(i);matched+=1;t=norm(predicted[i]['source']);errors+=edit(s,t);exact+=norm(ref.get('translation',''))==norm(predicted[i]['translation'])
                else:errors+=len(s)
            row.update(predicted=[{k:v for k,v in p.items() if k!='clean_patch'} for p in predicted],matched=matched,reference_count=len(item['regions']),prediction_count=len(predicted),edits=errors,characters=characters,exact_translation=exact,seconds=time.perf_counter()-start)
        except Exception as e:row.update(error=str(e),seconds=time.perf_counter()-start)
        rows.append(row);out.write_text(json.dumps({'rows':rows},ensure_ascii=False,indent=2),encoding='utf-8');print(lang,counts[lang], 'ERROR' if 'error' in row else 'OK',flush=True)
    summary={}
    for lang,n in counts.items():
        group=[r for r in rows if r['language']==lang and 'error' not in r];total=lambda k:sum(r[k] for r in group);summary[lang]={'attempted':n,'completed':len(group),'failures':n-len(group),'region_recall':total('matched')/max(1,total('reference_count')),'region_precision':total('matched')/max(1,total('prediction_count')),'character_error_rate':total('edits')/max(1,total('characters')),'exact_translation_rate_not_semantic_accuracy':total('exact_translation')/max(1,total('reference_count')),'median_seconds':statistics.median([r['seconds'] for r in group]) if group else None}
    out.write_text(json.dumps({'summary':summary,'rows':rows},ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(summary,indent=2))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('manifest');p.add_argument('--out',default='real_panel_results.json');p.add_argument('--root',default='http://127.0.0.1:8766');p.add_argument('--model',default='qwen2.5vl:7b');p.add_argument('--per-language',type=int,default=1000);run(p.parse_args())
