const fs=require('fs'),http=require('http'),assert=require('assert/strict');const {chromium,webkit,devices}=require('playwright');const safari=process.env.TEST_ENGINE==='webkit';
const server=http.createServer((req,res)=>{let p=new URL(req.url,'http://localhost').pathname;if(p==='/app')p='/alibi.html';try{res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(__dirname+p));}catch{res.statusCode=404;res.end();}});
const originPoint={lat:42.3601,lng:-71.0589};
function routeData(lng=-71.054,lat=42.365){return {code:'Ok',routes:[{distance:780,duration:120,geometry:{type:'LineString',coordinates:[[-71.0589,42.3601],[-71.058,42.361],[-71.0558,42.363],[lng,lat]]},legs:[{steps:[{name:'Congress Street',distance:200,duration:30,maneuver:{type:'depart',location:[-71.0589,42.3601]}},{name:'Main Street',distance:580,duration:90,maneuver:{type:'turn',modifier:'right',location:[-71.058,42.361]}},{name:'',distance:0,duration:0,maneuver:{type:'arrive',location:[lng,lat]}}]}]}]};}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;const browser=await (safari?webkit:chromium).launch(safari?{headless:true}:{channel:'chrome',headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});try{for(const profile of (safari?['iPhone 13']:['iPhone 13','Pixel 7'])){
 const context=await browser.newContext({...devices[profile],viewport:{width:390,height:844},deviceScaleFactor:2,permissions:safari?[]:['camera','microphone'],reducedMotion:'reduce'});const page=await context.newPage(),errors=[];let seenNearby=false;
 page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(()=>{window.pushGPS=null;Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(cb){cb({timestamp:Date.now(),coords:{latitude:42.3601,longitude:-71.0589,accuracy:8,speed:0,heading:null,altitude:0}});},watchPosition(cb){window.pushGPS=coords=>cb({timestamp:Date.now(),coords:{latitude:42.3601,longitude:-71.0589,accuracy:8,speed:0,heading:null,altitude:0,...coords}});return 1;},clearWatch(){}}});});
 await page.route('**/*',async r=>{const u=new URL(r.request().url());
  if(u.hostname==='nominatim.openstreetmap.org'){if(u.pathname.includes('reverse'))return r.fulfill({json:{address:{state:'Massachusetts'}}});seenNearby ||= u.searchParams.has('viewbox');return r.fulfill({json:[{display_name:'Boston Public Garden, Boston, MA',lat:'42.365',lon:'-71.054'}]});}
  if(u.hostname==='router.project-osrm.org')return r.fulfill({json:routeData()});
  if(u.pathname==='/api/legal-guidance')return r.fulfill({json:{guidance:'<img src=x onerror="window.__bad=true"> Keep calm.',fallback:false,sources:[{title:'ACLU: Stopped by Police',url:'https://www.aclu.org/know-your-rights/stopped-by-police'}]}});
  if(u.origin===origin)return r.continue();
  if(process.env.UPDATE_PREVIEWS && u.hostname.endsWith('tile.openstreetmap.org'))return r.continue();
  return r.abort();
 });
 await page.goto(origin+'/app');await page.evaluate(()=>document.getElementById('legal-gate').remove());
 assert.equal(await page.evaluate(()=>typeof L.map),'function');
 assert.equal(await page.locator('#tab-vault').isVisible(),true);
 await page.evaluate(()=>pushGPS({speed:0}));assert.equal(await page.locator('#speed-val').textContent(),'0');
 await page.evaluate(()=>pushGPS({speed:null}));assert.equal(await page.locator('#speed-val').textContent(),'—');
 assert.equal(await page.evaluate(()=>buildLoc({coords:{latitude:1,longitude:1,speed:null,heading:null,accuracy:null}}).acc),null);
 await page.evaluate(()=>doSearch('gas station near me'));assert.ok(seenNearby);assert.ok(await page.getByRole('button',{name:'Boston Public Garden, Boston, MA',exact:true}).isVisible());
 await page.getByRole('button',{name:'Boston Public Garden, Boston, MA',exact:true}).click();await page.waitForFunction(()=>navigating);
 assert.equal(await page.locator('#turn-header').isVisible(),true);
 await page.evaluate(()=>pushGPS({latitude:42.365,longitude:-71.054,speed:0}));assert.equal(await page.evaluate(()=>navigating),false);assert.equal(await page.locator('#turn-header').isVisible(),false);
 await page.evaluate(()=>calcRoute(42.365,-71.054));
 await page.evaluate(()=>cancelNav());assert.equal(await page.locator('#search-wrap').isVisible(),true);
 const pending=page.route('**/route/v1/**',async r=>{await new Promise(resolve=>setTimeout(resolve,150));try{await r.fulfill({json:routeData()});}catch{}});await pending;
 await page.evaluate(()=>{calcRoute(42.365,-71.054);cancelNav();});await page.waitForTimeout(220);assert.equal(await page.evaluate(()=>navigating),false);await page.unroute('**/route/v1/**');
 // Verify all static inline action functions exist after full initialization.
 const missing=await page.evaluate(()=>[...document.querySelectorAll('[onclick]')].flatMap(e=>[...e.getAttribute('onclick').matchAll(/\b([A-Za-z_]\w*)\s*\(/g)].map(m=>m[1])).filter(name=>!['if','catch','getElementById'].includes(name)&&typeof window[name]!=='function'));assert.deepEqual([...new Set(missing)],[]);
 await page.evaluate(async()=>{pushGPS({latitude:42.3601,longitude:-71.0589,speed:15.2});await calcRoute(42.365,-71.054);});
 if(process.env.UPDATE_PREVIEWS && profile==='iPhone 13'){
  await page.waitForTimeout(2200);await page.waitForFunction(()=>!document.querySelector('#toast-container')?.children.length);const sharp=require('sharp');await sharp(await page.screenshot()).webp({quality:86}).toFile(__dirname+'/app-drive.webp');
 }
 await page.evaluate(()=>startEmergency());await page.evaluate(()=>pushGPS({latitude:42.3604,longitude:-71.0584,speed:0}));
 await page.evaluate(()=>fetchLegalGuidance());assert.equal(await page.locator('#ai-response-text img').count(),0);assert.ok((await page.locator('#ai-response-text').textContent()).includes('<img'));assert.equal(await page.evaluate(()=>window.__bad),undefined);
 if(process.env.UPDATE_PREVIEWS && profile==='iPhone 13'){await page.evaluate(()=>{document.getElementById('ai-response-text').textContent='Stay calm and keep your hands visible. General rights information is available here; it does not replace an attorney.';document.getElementById('em-scroll').scrollTop=0;});const sharp=require('sharp');await sharp(await page.screenshot()).webp({quality:86}).toFile(__dirname+'/app-shield.webp');}
 await page.waitForTimeout(1200);await page.evaluate(()=>endEmergency());const saved=await page.evaluate(()=>getVaultEntries()[0]);assert.ok(saved.encounterGPS.length>=1);assert.equal(saved.encounterGPS[0].speed,0);if(!safari)assert.ok(saved.media.length>=1);else assert.equal(saved.media.length,0);
 await page.route('**/api/legal-guidance',r=>r.fulfill({status:503,json:{error:'unavailable'}}));await page.evaluate(()=>fetchLegalGuidance());assert.ok((await page.locator('#ai-error').textContent()).includes('offline'));assert.equal(await page.locator('#ai-ask-btn').isEnabled(),true);
 if(process.env.UPDATE_PREVIEWS && profile==='iPhone 13'){await page.evaluate(()=>switchTab('vault'));await page.waitForFunction(()=>!document.querySelector('#toast-container')?.children.length);const sharp=require('sharp');await sharp(await page.screenshot()).webp({quality:86}).toFile(__dirname+'/app-vault.webp');}
 await page.evaluate(()=>stopDashcam());
 let archiveId=saved.id;
 if(safari)archiveId=await page.evaluate(async()=>{activeAudioBlob=new Blob(['archive-only test fixture'],{type:'audio/mp4'});await saveToVault(await sha256(activeAudioBlob),'audio/mp4');return getVaultEntries()[0].id;});
 await page.evaluate(()=>{document.getElementById('cam-denied-overlay').classList.remove('show');switchTab('vault');});
 const downloadPromise=page.waitForEvent('download',{timeout:8000}).catch(error=>({eventError:error}));try{await page.getByRole('button',{name:'MEDIA',exact:true}).first().click({timeout:3000});}catch(error){console.log('Click debug:',error.message,await page.evaluate(async id=>({entry:getVaultEntries().find(e=>e.id===id),files:(await AlibiEvidence.get(id))?.length,zip:!!window.fflate}),archiveId)); await page.screenshot({path:__dirname+'/../webkit-export-debug.png'});throw error;}let download;try{download=await downloadPromise;if(download.eventError)throw download.eventError;}catch(error){console.log('Archive debug:',await page.locator('#toast-container').textContent(),await page.evaluate(async id=>({files:(await AlibiEvidence.get(id))?.length,zip:!!window.fflate}),archiveId));throw error;}
 assert.ok(download.suggestedFilename().endsWith('.zip'));
 const archive=require('./evidence-zip.js').unzipSync(fs.readFileSync(await download.path()));const manifest=JSON.parse(Buffer.from(archive['evidence.json']).toString());assert.ok(manifest.files.length>=1);
 for(const file of manifest.files)assert.equal(require('crypto').createHash('sha256').update(archive[file.filename]).digest('hex').toUpperCase(),file.sha256.toUpperCase());
 await page.reload();await page.evaluate(()=>{document.getElementById('legal-gate').remove();switchTab('vault');});if(!safari)assert.ok(await page.getByRole('button',{name:'MEDIA',exact:true}).first().isVisible());assert.deepEqual(errors,[]);await context.close();console.log('PASS:',safari?'WebKit (capture APIs unavailable; tested safe fallback)':profile,'map loads without CDNs; nearby search; GPS zero/unknown; routing, arrival and cancel race; all static actions; Shield GPS evidence; AI safe rendering and outage recovery; Vault after refresh.');
}}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());

