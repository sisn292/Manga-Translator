import base64, io, json, sys, threading, time, unittest, urllib.request, urllib.error
from pathlib import Path
from unittest.mock import patch
from PIL import Image
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'server'))
import app

BOX={'box':[150,200,600,450],'source':'안녕하세요','translation':'Hello','uncertain':False}

def image():
    data=io.BytesIO(); Image.new('RGB',(100,100),'white').save(data,'PNG'); return base64.b64encode(data.getvalue()).decode()

class Validation(unittest.TestCase):
    def test_image(self): self.assertTrue(app.decode_image(image()).startswith(b'\x89PNG'))
    def test_invalid_image(self):
        with self.assertRaises(app.UserError): app.decode_image('not an image')
    def test_settings(self):
        self.assertEqual(app.settings({})['target'],'English')
        for bad in [{'model':'cloud'},{'source':'Unknown'},{'glossary':'a'*2001}]:
            with self.assertRaises(app.UserError): app.settings(bad)
    def test_boxes(self):
        self.assertEqual(app.validate_regions({'regions':[BOX,BOX]}),[BOX])
        with self.assertRaises(app.UserError): app.validate_regions({'regions':[{**BOX,'box':[0,0,1100,20]}]})
        self.assertEqual(app.validate_regions({'regions':[]}),[])
    def test_cache_key(self):
        raw=app.decode_image(image());s=app.settings({});self.assertNotEqual(app.cache_key(raw,s),app.cache_key(raw,{**s,'target':'French'}))
    def test_request_contract(self):
        with patch.object(app,'ollama',return_value={'message':{'content':json.dumps({'regions':[BOX]})}}) as call:
            self.assertEqual(app.translate(app.decode_image(image()),app.settings({})),[BOX]);payload=call.call_args.args[1];self.assertEqual(payload['model'],'qwen2.5vl:3b');self.assertTrue(payload['messages'][1]['images'][0]);self.assertFalse(payload['stream'])

class HTTP(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.original=app.PORT;cls.server=app.ThreadingHTTPServer(('127.0.0.1',0),app.Handler);app.PORT=cls.server.server_port
        cls.url=f'http://127.0.0.1:{app.PORT}';cls.thread=threading.Thread(target=cls.server.serve_forever,daemon=True);cls.thread.start()
    @classmethod
    def tearDownClass(cls): cls.server.shutdown();cls.server.server_close();app.PORT=cls.original
    def setUp(self):
        with app.LOCK: app.JOBS.clear();app.CACHE.clear()
    def post(self,path,data=None,token=True,origin=None):
        headers={'Content-Type':'application/json'}
        if token:headers['X-MangaTranslator-Token']=app.TOKEN
        if origin:headers['Origin']=origin
        req=urllib.request.Request(self.url+'/'+path,data=json.dumps(data or {}).encode(),headers=headers)
        try:
            with urllib.request.urlopen(req,timeout=3) as response:return response.status,json.load(response)
        except urllib.error.HTTPError as e:return e.code,json.load(e)
    def wait_job(self,jid):
        for i in range(200):
            _,r=self.post('job',{'id':jid})
            if r['state'] not in ('running','queued'):return r
            time.sleep(.01)
        self.fail('Job timed out')
    def test_token(self): self.assertEqual(self.post('health',token=False)[0],403)
    def test_web_origin(self): self.assertEqual(self.post('health',origin='https://evil.example')[0],403)
    def test_health(self):
        with patch.object(app,'ollama',return_value={'models':[{'name':'qwen2.5vl:3b'}]}):self.assertEqual(self.post('health',origin='chrome-extension://'+'a'*32)[1]['models'],['qwen2.5vl:3b'])
    def test_job_and_cache(self):
        with patch.object(app,'translate',return_value=[BOX]) as model:
            code,res=self.post('submit',{'image':image()});self.assertEqual(code,200);r=self.wait_job(res['id']);self.assertEqual(r['regions'],[BOX]);self.assertFalse(r['cached']);_,res=self.post('submit',{'image':image()});self.assertTrue(self.wait_job(res['id'])['cached']);self.assertEqual(model.call_count,1)
    def test_cancel(self):
        gate=threading.Event()
        def delayed(*args):gate.wait(2);return [BOX]
        with patch.object(app,'translate',side_effect=delayed):
            _,res=self.post('submit',{'image':image()});self.assertEqual(self.post('cancel',res)[1]['state'],'cancelled');gate.set();time.sleep(.05);self.assertEqual(self.post('job',res)[1]['state'],'cancelled');self.assertFalse(app.CACHE)
    def test_model_failure(self):
        with patch.object(app,'translate',side_effect=app.UserError('Model unavailable')):
            _,res=self.post('submit',{'image':image()});r=self.wait_job(res['id']);self.assertEqual(r['state'],'error');self.assertEqual(r['error'],'Model unavailable')
    def test_demo(self):
        with urllib.request.urlopen(self.url+'/demo') as r:self.assertIn(b'Try your first translation',r.read())
    def test_clear(self): self.assertTrue(self.post('clear')[1]['cleared'])
if __name__=='__main__':unittest.main()
