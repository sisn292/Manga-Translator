"""Optional local Tesseract OCR evidence for the vision model."""
import csv
import io
import os
import re
import shutil
import subprocess
import time
from functools import lru_cache
from pathlib import Path
from PIL import Image, ImageOps

LANGS = {'Japanese': ('jpn',), 'Korean': ('kor',), 'Chinese': ('chi_sim', 'chi_tra'), 'Auto': ('jpn', 'kor', 'chi_sim', 'chi_tra')}
CJK = re.compile(r'[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]')

@lru_cache(maxsize=1)
def executable():
    candidate = os.environ.get('MANGA_TESSERACT') or shutil.which('tesseract')
    if not candidate and os.name == 'nt':
        default = Path(os.environ.get('ProgramFiles', r'C:\Program Files')) / 'Tesseract-OCR' / 'tesseract.exe'
        if default.is_file(): candidate = str(default)
    return candidate

@lru_cache(maxsize=1)
def available_languages():
    if not executable(): return frozenset()
    try:
        p = subprocess.run([executable(), '--list-langs'], capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=5, check=True)
        return frozenset(p.stdout.splitlines()[1:])
    except (OSError, subprocess.SubprocessError): return frozenset()

def parse_tsv(tsv, width, height):
    groups = {}
    for row in csv.DictReader(io.StringIO(tsv), delimiter='\t'):
        try:
            text = row['text'].strip()
            conf = float(row['conf'])
            if row['level'] != '5' or not text or conf < 30: continue
            x,y,w,h = [int(row[k]) for k in ('left','top','width','height')]
            if w <= 0 or h <= 0: continue
            key = tuple(row[k] for k in ('block_num','par_num','line_num'))
            groups.setdefault(key, []).append((text,conf,x,y,x+w,y+h))
        except (KeyError, ValueError, AttributeError, TypeError): continue
    out = []
    for words in groups.values():
        text = ' '.join(w[0] for w in words)
        if not CJK.search(text): continue
        box = [max(0,min(1000,round(v))) for v in (min(w[2] for w in words)*1000/width,min(w[3] for w in words)*1000/height,max(w[4] for w in words)*1000/width,max(w[5] for w in words)*1000/height)]
        if box[2] <= box[0] or box[3] <= box[1]: continue
        out.append({'text':text[:500], 'box':box, 'confidence':round(sum(w[1] for w in words)/len(words),1)})
    return out

def overlap(a,b):
    x=max(a[0],b[0]);y=max(a[1],b[1]);r=min(a[2],b[2]);d=min(a[3],b[3])
    return max(0,r-x)*max(0,d-y)/max(1,min((a[2]-a[0])*(a[3]-a[1]),(b[2]-b[0])*(b[3]-b[1])))

def recognize(raw, source='Auto', budget=18):
    """Bounded optional OCR. Empty output safely falls back to vision-only."""
    installed=available_languages()
    langs=[x for x in LANGS.get(source, LANGS['Auto']) if x in installed]
    if not langs: return []
    try:
        with Image.open(io.BytesIO(raw)) as im:
            im=ImageOps.autocontrast(ImageOps.grayscale(im))
            if max(im.size)<400: im=im.resize((im.width*2,im.height*2),Image.Resampling.LANCZOS)
            width,height=im.size
            buf=io.BytesIO();im.save(buf,format='PNG');pixels=buf.getvalue()
    except (OSError,ValueError): return []
    passes=[('+'.join(langs),'11')]
    if source in ('Japanese','Chinese','Korean'):
        vertical=[x+'_vert' for x in langs if x+'_vert' in installed]
        if vertical: passes.append(('+'.join(vertical),'5'))
    deadline=time.monotonic()+budget
    result=[]
    for lang,psm in passes:
        remaining=deadline-time.monotonic()
        if remaining<=0: break
        try:
            p=subprocess.run([executable(),'stdin','stdout','-l',lang,'--psm',psm,'tsv'],input=pixels,capture_output=True,timeout=remaining,check=True,env={**os.environ,'OMP_THREAD_LIMIT':'1'})
            items=parse_tsv(p.stdout.decode('utf-8',errors='replace'),width,height)
            if psm=='5': items=[i for i in items if len(i['text'].replace(' ',''))>=2 and (i['box'][3]-i['box'][1])*height>1.4*(i['box'][2]-i['box'][0])*width and not any(overlap(i['box'],j['box'])>.7 for j in result)]
            result.extend(items)
        except (OSError,subprocess.SubprocessError): continue
    kept=[]
    for item in sorted(result,key=lambda x:x['confidence'],reverse=True):
        if not any(overlap(item['box'],old['box'])>.7 for old in kept): kept.append(item)
        if len(kept)>=50: break
    return sorted(kept,key=lambda x:(x['box'][1],x['box'][0]))
