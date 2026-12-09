"""Optional neural OCR, conservative cleanup and bounded cache utilities."""
import base64, functools, io, os, re, sqlite3, time, unicodedata, json
from pathlib import Path
from PIL import Image, ImageOps

@functools.lru_cache(maxsize=3)
def paddle(lang):
    from paddleocr import PaddleOCR
    return PaddleOCR(lang=lang,use_doc_orientation_classify=False,use_doc_unwarping=False,use_textline_orientation=True,device='cpu')

@functools.lru_cache(maxsize=1)
def manga():
    from manga_ocr import MangaOcr
    return MangaOcr(force_cpu=True)

@functools.lru_cache(maxsize=1)
def lama():
    from simple_lama_inpainting import SimpleLama
    return SimpleLama()

def normalized(s):
    return ''.join(c for c in unicodedata.normalize('NFKC',s) if c.isalnum())

def recognize(raw,source,fallback):
    # Optional models may download weights on first use; explicit opt-in only.
    if os.environ.get('MANGA_ADVANCED_OCR')!='1' or source=='Auto':
        return fallback(raw,source)
    try:
        import numpy as np
        im=Image.open(io.BytesIO(raw)).convert('RGB');w,h=im.size
        lang={'Japanese':'japan','Korean':'korean','Chinese':'ch'}[source]
        items=[]
        for res in paddle(lang).predict(np.asarray(im)[:,:,::-1].copy()):
            for t,c,b in zip(res['rec_texts'],res['rec_scores'],res['rec_boxes']):
                x,y,x2,y2=map(int,b);x=max(0,x);y=max(0,y);x2=min(w,x2);y2=min(h,y2)
                if x2<=x or y2<=y or float(c)<.45 or not normalized(t):continue
                item={'text':str(t)[:300],'box':[round(x*1000/w),round(y*1000/h),round(x2*1000/w),round(y2*1000/h)],'confidence':round(float(c)*100,1),'engine':'PaddleOCR'}
                if source=='Japanese':
                    try:
                        crop=im.crop((max(0,x-3),max(0,y-3),min(w,x2+3),min(h,y2+3)))
                        if crop.width>=12 and crop.height>=12:
                            other=str(manga()(crop))[:300]
                            if normalized(other) and normalized(other)!=normalized(t):item['alternate']=other
                    except Exception: pass
                items.append(item)
        if items:return items[:60]
    except Exception: pass
    return fallback(raw,source)

def cleanup(raw,regions):
    """Reversible region patches; conservative masks. No claim of pixel-perfect restoration."""
    if os.environ.get('MANGA_CLEANUP','telea')=='off':return regions
    try:
        import cv2
        import numpy as np
        im=np.asarray(Image.open(io.BytesIO(raw)).convert('RGB'));h,w=im.shape[:2]
    except (ImportError,OSError,ValueError):return regions
    out=[];total=0
    for region in regions:
        r=dict(region);a,b,c,d=r['box'];x,y,x2,y2=round(a*w/1000),round(b*h/1000),round(c*w/1000),round(d*h/1000)
        try:
            patch=im[y:y2,x:x2].copy();ph,pw=patch.shape[:2]
            if min(ph,pw)<12 or ph*pw>350000 or r.get('uncertain'):out.append(r);continue
            border=np.concatenate([patch[:2].reshape(-1,3),patch[-2:].reshape(-1,3),patch[:,:2].reshape(-1,3),patch[:,-2:].reshape(-1,3)])
            bg=np.median(border,axis=0);spread=np.percentile(np.max(np.abs(border.astype(float)-bg),axis=1),85)
            # Only clean relatively uniform speech backgrounds; retain basic overlay fallback otherwise.
            if spread>35:out.append(r);continue
            dist=np.max(np.abs(patch.astype(float)-bg),axis=2);mask=(dist>max(35,spread+15)).astype('uint8')*255
            mask=cv2.dilate(mask,np.ones((3,3),np.uint8),iterations=1)
            fraction=float(np.mean(mask>0))
            if not .002<fraction<.60:out.append(r);continue
            if os.environ.get('MANGA_CLEANUP')=='lama':
                try:clean=np.asarray(lama()(Image.fromarray(patch),Image.fromarray(mask)).convert('RGB').resize((pw,ph)))
                except Exception:clean=cv2.inpaint(patch,mask,3,cv2.INPAINT_TELEA)
            else:clean=cv2.inpaint(patch,mask,3,cv2.INPAINT_TELEA)
            clean=np.where(mask[:,:,None]>0,clean,patch).astype('uint8')
            buf=io.BytesIO();Image.fromarray(clean).save(buf,format='WEBP',quality=88);encoded=base64.b64encode(buf.getvalue()).decode()
            if len(encoded)<=120000 and total+len(encoded)<=900000:
                r['clean_patch']=encoded;r['ink']='#111111' if float(bg.mean())>125 else '#ffffff';total+=len(encoded)
        except Exception:pass
        out.append(r)
    return out

class DiskCache:
    """Opt-in local SQLite result cache, seven-day TTL, bounded to 256 entries."""
    def __init__(self,path=None):self.path=Path(path) if path else None
    def connection(self):
        self.path.parent.mkdir(parents=True,exist_ok=True);db=sqlite3.connect(self.path,timeout=3)
        db.execute('CREATE TABLE IF NOT EXISTS translations (key TEXT PRIMARY KEY, data TEXT NOT NULL, at REAL NOT NULL)');return db
    def get(self,key):
        if not self.path:return None
        try:
            with self.connection() as db:
                row=db.execute('SELECT data FROM translations WHERE key=? AND at>?',(key,time.time()-604800)).fetchone()
                return json.loads(row[0]) if row else None
        except (OSError,sqlite3.Error,ValueError):return None
    def put(self,key,value):
        if not self.path:return
        try:
            data=json.dumps(value,ensure_ascii=False)
            if len(data.encode())>1000000:return
            with self.connection() as db:
                db.execute('INSERT OR REPLACE INTO translations VALUES (?,?,?)',(key,data,time.time()));db.execute('DELETE FROM translations WHERE at<?',(time.time()-604800,));db.execute('DELETE FROM translations WHERE key IN (SELECT key FROM translations ORDER BY at DESC LIMIT -1 OFFSET 256)')
        except (OSError,sqlite3.Error,ValueError):pass
    def clear(self):
        if not self.path:return
        try:
            with self.connection() as db:db.execute('DELETE FROM translations')
        except (OSError,sqlite3.Error):pass
