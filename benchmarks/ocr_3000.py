"""3,000 synthetic lines across 60 sheets; not real comic evaluation."""
import argparse, concurrent.futures, csv, io, json, os, random, subprocess, unicodedata, time
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
SAMPLES={'Japanese':['こんにちは','今日はいい天気です','ありがとう','また明日会いましょう','大丈夫ですか','もう帰ろう','本当に好きです','どうしたの','少し待ってください','一緒に行こう'], 'Korean':['안녕하세요','오늘은 날씨가 좋아요','감사합니다','내일 다시 만나요','괜찮아요','이제 집에 가자','정말 좋아해요','무슨 일이야','잠깐 기다려 주세요','같이 가자'], 'Chinese':['你好朋友','今天天气很好','谢谢你的帮助','我们明天见面','你还好吗','我们回家吧','我真的喜欢你','发生什么事了','请稍等一下','我们一起去吧']}
CODES={'Japanese':'jpn','Korean':'kor','Chinese':'chi_sim'}
INDEX={'Japanese':0,'Korean':1,'Chinese':2}
def norm(s):return ''.join(c for c in unicodedata.normalize('NFKC',s) if c.isalnum())
def edit(a,b):
    row=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        nxt=[i]
        for j,y in enumerate(b,1):nxt.append(min(nxt[-1]+1,row[j]+1,row[j-1]+(x!=y)))
        row=nxt
    return row[-1]
def sheet(task):
    lang,k,font=task;rng=random.Random(10000*INDEX[lang]+k);truth=[];im=Image.new('L',(640,50*52),255);d=ImageDraw.Draw(im)
    for i in range(50):
        text=SAMPLES[lang][(i+k)%10];f=ImageFont.truetype(font,rng.choice((20,24,28,32,36)),index=INDEX[lang]);truth.append(text);d.text((25+rng.randint(0,16),52*i+26),text,font=f,fill=rng.choice((0,20,50,80)),anchor='lm')
    buf=io.BytesIO();im.save(buf,format='PNG');start=time.perf_counter()
    p=subprocess.run(['tesseract','stdin','stdout','-l',CODES[lang],'--psm','6','tsv'],input=buf.getvalue(),capture_output=True,check=True,timeout=90,env={**os.environ,'OMP_THREAD_LIMIT':'1'});rows=[[] for _ in truth]
    for w in csv.DictReader(io.StringIO(p.stdout.decode()),delimiter='\t'):
        if w['level']=='5' and w['text'].strip():
            index=int((int(w['top'])+int(w['height'])/2)//52)
            if 0<=index<len(rows):rows[index].append((int(w['left']),w['text']))
    result=[]
    for i,(expected,words) in enumerate(zip(truth,rows)):
        predicted=''.join(w[1] for w in sorted(words));a,b=norm(expected),norm(predicted);result.append(dict(language=lang,sheet=k,row=i,expected=expected,predicted=predicted,exact=a==b,edits=edit(a,b),characters=len(a)))
    return result,time.perf_counter()-start
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--font',default='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc');p.add_argument('--out',default='ocr_3000_results.json');p.add_argument('--workers',type=int,default=4);a=p.parse_args();tasks=[(l,k,a.font) for l in SAMPLES for k in range(20)];rows=[];times=[]
    with concurrent.futures.ThreadPoolExecutor(max_workers=a.workers) as pool:
        for r,t in pool.map(sheet,tasks):rows+=r;times.append(t);print(f'{len(rows)}/3000',flush=True)
    summary={l:{'samples':len(s),'exact':sum(x['exact'] for x in s),'character_error_rate':sum(x['edits'] for x in s)/sum(x['characters'] for x in s)} for l in SAMPLES if (s:=[x for x in rows if x['language']==l])};report={'method':'Tesseract psm 6 on synthetic line sheets; 10 repeated phrases per language, varied font size, contrast and x position; no translation or art detection','summary':summary,'sum_sheet_seconds':sum(times),'rows':rows};Path(a.out).write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8');print(summary)
