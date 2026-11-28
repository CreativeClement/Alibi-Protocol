const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
(async()=>{
const track={readyState:'live',muted:false,addEventListener(){}};const stream={getVideoTracks:()=>[track],getTracks:()=>[track]};
class SafariRecorder {static isTypeSupported(type){return type==='video/mp4';}constructor(stream,options={}){this.state='inactive';this.mimeType=options.mimeType||'video/mp4';assert.equal(this.mimeType,'video/mp4');}start(){this.state='recording';}stop(){this.state='inactive';queueMicrotask(()=>{this.ondataavailable({data:new Blob(['fake-mp4'],{type:'video/mp4'})});this.onstop();});}}
const context={MediaRecorder:SafariRecorder,Blob,setTimeout,clearTimeout,console};vm.createContext(context);vm.runInContext(fs.readFileSync('phone-recorder.js','utf8'),context);
const states=[],clips=[];const r=new context.AlibiPhoneRecorder(stream,{onState:s=>states.push(s),onSegment:s=>clips.push(s),segmentMs:60000});r.start();await r.flush(true);assert.equal(clips[0].blob.type,'video/mp4');assert.equal(r.recorder.state,'recording');r.recorder.stop();await new Promise(resolve=>setTimeout(resolve,10));assert.equal(r.running,false);assert.ok(states.includes('interrupted'));await r.stop();
console.log('PASS: Safari-style MP4-only recording, finalized segment restart and unexpected-stop warning. Codec contract test, not Safari hardware.');
})().catch(e=>{console.error(e);process.exitCode=1});
