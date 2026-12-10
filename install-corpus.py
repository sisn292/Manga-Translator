"""Optional local Tatoeba dictionary installer. Python 3.9+, standard library only."""
import argparse, bz2, csv, json, pathlib, re, tempfile, unicodedata, urllib.request, sys
from datetime import datetime, timezone
ROOT=pathlib.Path(__file__).resolve().parent
BASE="https://downloads.tatoeba.org/exports/per_language/"
LANGS={"jpn":"ja","kor":"ko","cmn":"zh"}
LICENSE="https://creativecommons.org/licenses/by/2.0/fr/"
def key(text,lang):
    t=" ".join(unicodedata.normalize("NFKC",text).split())
    if lang!="ko":
        t=re.sub(r"([\u3040-\u30ff\u3400-\u9fff])\s+(?=[\u3040-\u30ff\u3400-\u9fff])",r"\1",t)
    return t
def acceptable(a,b,lang):
    script={"ja":r"[\u3040-\u30ff\u3400-\u9fff]","ko":r"[\uac00-\ud7a3]","zh":r"[\u3400-\u9fff]"}[lang]
    return (2<=len(a)<=180 and 2<=len(b)<=350 and re.search(script,a) and re.search("[A-Za-z]",b)
        and not re.search(r"[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]",b)
        and not re.search(r"https?://|www\.",a+" "+b,re.I)
        and sorted(re.findall(r"\d+",unicodedata.normalize("NFKC",a)))==sorted(re.findall(r"\d+",b)))
def collect(rows,lang):
    # A normalized source with incompatible English variants is omitted.
    entries={}; conflicts=set()
    for sid,a,eid,b in rows:
        a=a.strip(); b=b.strip()
        if not (sid.isdigit() and eid.isdigit() and acceptable(a,b,lang)): continue
        k=key(a,lang)
        if k in conflicts: continue
        old=entries.get(k)
        if old and old[1]!=b:
            conflicts.add(k); del entries[k]
        elif not old: entries[k]=[a,b,sid,eid]
    return [entries[k] for k in sorted(entries)[:250000]],len(conflicts)
def download(url,path):
    print("Downloading",url,flush=True)
    request=urllib.request.Request(url,headers={"User-Agent":"MangaTranslator-Tatoeba-local-import/1.0"})
    with urllib.request.urlopen(request,timeout=90) as response,path.open("wb") as f:
        size=0
        while True:
            chunk=response.read(1024*1024)
            if not chunk: break
            size+=len(chunk)
            if size>350*1024*1024: raise ValueError("Download exceeds safety limit")
            f.write(chunk)
def sentence_file(tmp,lang):
    p=tmp/(lang+".bz2")
    download(BASE+lang+"/"+lang+"_sentences_detailed.tsv.bz2",p)
    out={}
    with bz2.open(p,"rt",encoding="utf-8",newline="") as f:
        for row in csv.reader(f,delimiter="\t",quoting=csv.QUOTE_NONE):
            if len(row)>=3 and row[0].isdigit() and row[1]==lang and len(row[2])<=350:
                out[row[0]]=row[2]
    return out
def linked_rows(tmp,lang,source,english):
    # The language-specific export contains sentence IDs, not sentence text.
    p=tmp/(lang+"-eng.bz2")
    download(BASE+lang+"/"+lang+"-eng_links.tsv.bz2",p)
    with bz2.open(p,"rt",encoding="utf-8",newline="") as f:
        for row in csv.reader(f,delimiter="\t",quoting=csv.QUOTE_NONE):
            if len(row)!=2: continue
            a,b=row
            if a in source and b in english: yield a,source[a],b,english[b]
            elif b in source and a in english: yield b,source[b],a,english[a]
def custom_rows(path):
    # Official custom sentence pair export: source ID, source text, target ID, target text.
    with open(path,encoding="utf-8-sig",newline="") as f:
        for row in csv.reader(f,delimiter="\t",quoting=csv.QUOTE_NONE):
            if len(row)==4: yield tuple(row)
def save(lang,rows):
    entries,conflicts=collect(rows,lang)
    if not entries: raise ValueError("No valid sentence pairs. Check export format/language.")
    out=ROOT/"corpus";out.mkdir(exist_ok=True)
    payload={"schema":1,"source":"Tatoeba","license":LICENSE,
             "retrieved":datetime.now(timezone.utc).isoformat(),"language":lang,
             "rows":entries,"excludedConflicts":conflicts}
    p=out/(lang+".json"); tmp=p.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
    tmp.replace(p)
    print(lang,":",len(entries),"unique usable source phrases;",conflicts,"ambiguous phrases excluded")
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--language",choices=["all","ja","ko","zh"],default="all")
    p.add_argument("--file",type=pathlib.Path,help="Import a downloaded four-column Tatoeba TSV instead")
    p.add_argument("--self-test",action="store_true")
    args=p.parse_args()
    if args.self_test:
        rows=[("1","테스트 문장","2","Test sentence."),("1","테스트 문장","2","Test sentence."),("3","다른 문장","4","Another sentence."),("3","다른 문장","5","Different sentence."),("6","숫자 5","7","Number 6.")]
        assert collect(rows,"ko")==([["테스트 문장","Test sentence.","1","2"]],1)
        print("Synthetic importer self-test passed.");return
    if args.file:
        if args.language=="all": p.error("--file requires --language ja, ko or zh")
        save(args.language,custom_rows(args.file));return
    failures=[]
    with tempfile.TemporaryDirectory(prefix="manga-tatoeba-") as d:
        tmp=pathlib.Path(d); english=sentence_file(tmp,"eng")
        for code,lang in LANGS.items():
            if args.language not in ("all",lang):continue
            try: save(lang,linked_rows(tmp,code,sentence_file(tmp,code),english))
            except Exception as e: failures.append(lang);print(lang,":",e,file=sys.stderr)
    if failures:
        print("Failed:",", ".join(failures),". Use https://tatoeba.org/en/downloads custom sentence pairs and --file instead.",file=sys.stderr)
        sys.exit(1)
    print("Finished. Reload Manga Translator in chrome://extensions/.")
if __name__=="__main__":main()
