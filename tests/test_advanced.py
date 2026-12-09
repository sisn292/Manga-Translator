import io, os, sys, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
from PIL import Image, ImageDraw
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'server'))
import advanced

class Advanced(unittest.TestCase):
    def test_fallback(self):
        with patch.dict(os.environ,{'MANGA_ADVANCED_OCR':'0'}):
            self.assertEqual(advanced.recognize(b'bytes','Japanese',lambda raw,source:[source]),['Japanese'])
    def test_auto(self):
        with patch.dict(os.environ,{'MANGA_ADVANCED_OCR':'1'}):
            self.assertEqual(advanced.recognize(b'bytes','Auto',lambda raw,source:[source]),['Auto'])
    def test_disk_cache(self):
        with tempfile.TemporaryDirectory() as td:
            path=Path(td)/'cache.sqlite';a=advanced.DiskCache(path);a.put('k',[{'source':'hello'}]);self.assertEqual(advanced.DiskCache(path).get('k'),[{'source':'hello'}]);a.clear();self.assertIsNone(a.get('k'))
    def test_disabled_disk(self):
        c=advanced.DiskCache();c.put('key',[1]);self.assertIsNone(c.get('key'))
    def test_cleanup(self):
        try:import cv2
        except ImportError:self.skipTest('OpenCV optional')
        img=Image.new('RGB',(100,100),'white');d=ImageDraw.Draw(img);d.rectangle((35,45,60,55),fill='black');b=io.BytesIO();img.save(b,'PNG');r={'box':[200,200,800,800],'source':'hello','translation':'hello','uncertain':False}
        with patch.dict(os.environ,{'MANGA_CLEANUP':'telea'}):
            x=advanced.cleanup(b.getvalue(),[r])[0];self.assertIn('clean_patch',x);self.assertEqual(x['ink'],'#111111');self.assertNotIn('clean_patch',r)
            self.assertNotIn('clean_patch',advanced.cleanup(b.getvalue(),[{**r,'uncertain':True}])[0])
    def test_cleanup_off(self):
        with patch.dict(os.environ,{'MANGA_CLEANUP':'off'}):self.assertEqual(advanced.cleanup(b'',[]),[])
if __name__=='__main__':unittest.main()
