const fs=require('fs'),http=require('http'),assert=require('assert/strict'),vm=require('vm');
const {chromium}=require('playwright');
const root=__dirname;
const server=http.createServer((req,res)=>{let path=new URL(req.url,'http://localhost').pathname;if(path==='/')path='/index.html';if(path==='/app')path='/alibi.html';try{const data=fs.readFileSync(root+path);res.setHeader('Content-Type',path.endsWith('.js')?'text/javascript':path.endsWith('.html')?'text/html':'application/octet-stream');res.end(data);}catch{res.statusCode=404;res.end('Not found');}});
(async()=>{
for(const f of ['index.html','alibi.html','app.html'])for(const m of fs.readFileSync(root+'/'+f,'utf8').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){if(!/src=|ld\+json/.test(m[1]))new vm.Script(m[2]);}
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const b=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chrome',headless:true});
try{
const p=await b.newPage({viewport:{width:390,height:844}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.route('**/*',r=>r.request().url().endsWith('/leaflet.js')?r.abort():r.request().url().startsWith(origin)?r.continue():r.abort());
await p.goto(origin);await p.waitForTimeout(150);
assert.equal(await p.locator('.fu').evaluateAll(es=>es.filter(e=>getComputedStyle(e).opacity==='0').length),0);
await p.locator('#menuBtn').click();assert.ok(await p.locator('#mobMenu').evaluate(e=>e.classList.contains('on')));
await p.goto(origin+'/app');await p.waitForTimeout(100);
// Fresh local test context only: exercise product controls without accepting live terms.
await p.evaluate(()=>document.getElementById('legal-gate').remove());
assert.match(await p.locator('#map').textContent(),/Map unavailable/);
await p.evaluate(async()=>{await startEmergency();await endEmergency();renderVault();});
assert.equal(await p.evaluate(()=>getVaultEntries().length),1);
assert.equal(await p.locator('#vault-hashed').textContent(),'0%');
await p.evaluate(async()=>{activeAudioBlob=new Blob(['evidence-content'],{type:'audio/webm'});await saveToVault(await sha256(activeAudioBlob),'audio/webm');renderVault();});
const id=await p.evaluate(()=>getVaultEntries()[0].id);
assert.equal(await p.evaluate(async id=>(await AlibiEvidence.get(id))[0].blob.text(),id),'evidence-content');
await p.reload();assert.equal(await p.evaluate(async id=>(await AlibiEvidence.get(id))[0].blob.text(),id),'evidence-content');
await p.evaluate(async()=>{const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('alibi-evidence',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});await new Promise((resolve,reject)=>{const tx=db.transaction('media','readwrite');tx.objectStore('media').put([{name:'legacy',blob:new Blob(['legacy-recording'],{type:'audio/webm'})}],'legacy-compat');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});db.close();});
assert.equal(await p.evaluate(async()=>(await AlibiEvidence.get('legacy-compat'))[0].blob.text()),'legacy-recording');
await p.evaluate(()=>{document.getElementById('legal-gate').remove();switchTab('vault');});
assert.ok(await p.getByRole('button',{name:'MEDIA',exact:true}).isVisible());
await p.evaluate(async()=>{activeAudioBlob=new Blob(['failed']);const original=AlibiEvidence.put;AlibiEvidence.put=async()=>{throw Error('Quota exceeded')};await saveToVault('A'.repeat(64),'audio/webm');AlibiEvidence.put=original;});
assert.equal(await p.evaluate(()=>getVaultEntries()[0].mediaStored),false);
await p.evaluate(async id=>{window.confirm=()=>true;await deleteEntry(id);},id);
assert.equal(await p.evaluate(async id=>await AlibiEvidence.get(id),id),undefined);
assert.deepEqual(errors,[]);
console.log('PASS: script syntax, landing visible with all CDNs blocked, mobile menu, map fallback, mic-denied metadata, hash accuracy, persistent media across refresh, storage-failure state, media deletion.');

}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());

