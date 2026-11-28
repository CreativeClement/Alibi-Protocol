const fs=require('fs'),http=require('http'),assert=require('assert/strict'),vm=require('vm');
const {chromium,devices}=require('playwright');
const server=http.createServer((req,res)=>{let path=new URL(req.url,'http://localhost').pathname;if(path==='/app')path='/alibi.html';if(path==='/phone-check')path='/phone-check.html';try{res.setHeader('Content-Type',path.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(__dirname+path));}catch{res.statusCode=404;res.end();}});
async function decoded(page,blobId){return page.evaluate(async id=>{
  const files=await AlibiEvidence.get(id),dimensions=[];
  for(const file of files){
    const video=document.createElement('video'),url=URL.createObjectURL(file.blob);video.muted=true;video.playsInline=true;video.src=url;
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Playback timed out')),10000);video.onloadedmetadata=()=>{clearTimeout(timer);resolve();};video.onerror=()=>{clearTimeout(timer);reject(Error('Undecodable clip'));};});
    await video.play();dimensions.push({width:video.videoWidth,height:video.videoHeight,bytes:file.blob.size,mime:file.blob.type});video.pause();URL.revokeObjectURL(url);
  }return dimensions;
},blobId);}
(async()=>{
  for(const f of ['alibi.html','phone-check.html'])for(const m of fs.readFileSync(__dirname+'/'+f,'utf8').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))if(!/src=/.test(m[1]))new vm.Script(m[2]);
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chrome',headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  try{
    for(const profile of ['iPhone 13','Pixel 7']){
      const context=await browser.newContext({...devices[profile],permissions:['camera','microphone']});
      const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
      await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
      await page.goto(origin+'/app');
      await page.evaluate(()=>document.getElementById('legal-gate').remove());
      await page.evaluate(async()=>{window.cameraCalls=[];const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async constraints=>{cameraCalls.push(constraints);return original(constraints);};await startEmergency();});
      assert.equal(await page.evaluate(()=>cameraCalls.length),1);
      assert.equal(await page.evaluate(()=>dashcamStream.getVideoTracks().length),1);
      assert.equal(await page.evaluate(()=>dashcamStream.getAudioTracks().length),1);
      // Record actual synthetic A/V bytes through Chrome's real encoder, then finalize.
      await page.waitForTimeout(1800);await page.evaluate(()=>endEmergency());
      const id=await page.evaluate(()=>getVaultEntries()[0].id),files=await decoded(page,id);
      assert.ok(files.length>=1);assert.ok(files.every(f=>f.width>0&&f.height>0&&f.bytes>0));
      await page.reload();assert.ok((await decoded(page,id)).length>=1);
      await page.evaluate(()=>document.getElementById('legal-gate').remove());
      await page.evaluate(async()=>{const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async constraints=>{if(constraints.audio)throw new DOMException('Microphone denied','NotAllowedError');return original(constraints);};await stopDashcam();await startEmergency();});
      assert.match(await page.locator('#rec-text').textContent(),/NO AUDIO/);
      await page.waitForTimeout(1100);await page.evaluate(()=>endEmergency());
      const silentId=await page.evaluate(()=>getVaultEntries()[0].id);assert.ok((await decoded(page,silentId)).length>=1);
      await page.evaluate(()=>stopDashcam());assert.deepEqual(errors,[]);
      await context.close();console.log('PASS:',profile,'mobile layout, one camera stream, real encoded video/audio, finalized playable clips, reload persistence, mic-denied video-only fallback. Chromium emulation; not physical hardware.');
    }
    const context=await browser.newContext({permissions:['camera','microphone']}),page=await context.newPage();
    await page.goto(origin+'/phone-check');await page.getByRole('button',{name:'START 10-SECOND TEST'}).click();await page.waitForTimeout(1200);await page.getByRole('button',{name:'STOP & SAVE'}).click();await page.waitForFunction(()=>result.storage&&result.playback);await page.reload();await page.getByRole('button',{name:'LOAD SAVED TEST'}).click();await page.waitForFunction(()=>result.restoredAfterLoad&&result.playback);await context.close();
    console.log('PASS: physical-phone test page capture, playback and restore controls.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
