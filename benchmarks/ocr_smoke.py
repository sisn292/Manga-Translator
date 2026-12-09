"""Synthetic OCR smoke test, not a real manga or translation benchmark."""
import sys,io,concurrent.futures,unicodedata,argparse
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'server'));import ocr
samples={'Japanese':['こんにちは','今日はいい天気です','ありがとう','また明日会いましょう','大丈夫ですか'], 'Korean':['안녕하세요','오늘은 날씨가 좋아요','감사합니다','내일 다시 만나요','괜찮아요'], 'Chinese':['你好朋友','今天天气很好','谢谢你的帮助','我们明天见面','你还好吗']}
parser=argparse.ArgumentParser();parser.add_argument('--font',default='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc');args=parser.parse_args()
def run(task):
    lang,text,size=task; im=Image.new('RGB',(680,320),'#ccc');d=ImageDraw.Draw(im);d.ellipse((20,20,660,300),fill='white',outline='black',width=3);f=ImageFont.truetype(args.font,size,index={'Japanese':0,'Korean':1,'Chinese':2}[lang]);d.text((340,160),text,font=f,fill='black',anchor='mm');b=io.BytesIO();im.save(b,format='PNG');r=ocr.recognize(b.getvalue(),lang);norm=lambda s: ''.join(c for c in unicodedata.normalize('NFKC',s) if c.isalnum());return lang,norm(text) in norm(''.join(x['text'] for x in r))
jobs=[(l,t,s) for l,ts in samples.items() for t in ts for s in (28,40)]
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool: results=list(pool.map(run,jobs))
for l in samples: print(l,sum(hit for lang,hit in results if lang==l),'/',sum(lang==l for lang,hit in results))
