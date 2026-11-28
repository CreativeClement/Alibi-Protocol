/* Each segment is a complete MediaRecorder file. Never discard a container's
   first chunk or concatenate independently finalized MP4/WebM files. */
(function(root){
  'use strict';
  function options(stream){
    const video=stream.getVideoTracks().length>0;
    const types=video?['video/mp4','video/webm;codecs=vp8,opus','video/webm']:['audio/mp4','audio/webm;codecs=opus','audio/webm','audio/ogg'];
    const mimeType=types.find(t=>typeof MediaRecorder.isTypeSupported==='function' && MediaRecorder.isTypeSupported(t));
    return {...(mimeType?{mimeType}:{}),...(video?{videoBitsPerSecond:1200000}:{}),audioBitsPerSecond:64000};
  }
  class PhoneRecorder{
    constructor(stream, {onSegment=async()=>{},onState=()=>{},segmentMs=30000}={}){
      this.stream=stream;this.onSegment=onSegment;this.onState=onState;this.segmentMs=segmentMs;
      this.running=false;this.queue=Promise.resolve();this.recorder=null;this.timer=null;this.parts=[];this.started=0;
    }
    start(){
      if(this.running) return;
      if(!this.stream.getTracks().some(t=>t.readyState==='live')) throw Error('No live camera or microphone');
      this.running=true;
      for(const track of this.stream.getTracks()){
        track.addEventListener('ended',()=>{if(this.running){this.onState('interrupted');this.stop().catch(()=>{});}});
        track.addEventListener('mute',()=>{if(this.running)this.onState('interrupted');});
        track.addEventListener('unmute',()=>{if(this.running)this.onState('recording');});
      }
      try{this.begin();}catch(error){this.running=false;throw error;}
    }
    begin(){
      this.parts=[];this.started=Date.now();
      try{this.recorder=new MediaRecorder(this.stream,options(this.stream));}
      catch(error){this.recorder=new MediaRecorder(this.stream);}
      const recorder=this.recorder, parts=this.parts, started=this.started;
      let settle;
      this.finished=new Promise(resolve=>{settle=resolve;});
      recorder.ondataavailable=e=>{if(e.data && e.data.size)parts.push(e.data);};
      recorder.onerror=()=>{this.running=false;this.onState('interrupted');clearTimeout(this.timer);try{recorder.stop();}catch{settle();}};
      recorder.onstop=()=>{
        clearTimeout(this.timer);
        if(this.closingRecorder!==recorder && this.running){this.running=false;this.onState('interrupted');}
        const blob=new Blob(parts,{type:recorder.mimeType||parts[0]?.type||'application/octet-stream'});
        this.queue=this.queue.catch(()=>{}).then(async()=>{if(blob.size)await this.onSegment({blob,started,ended:Date.now(),durationMs:Date.now()-started});});
        this.queue.then(settle,error=>{this.onState('storage-error');settle();});
      };
      recorder.start(1000);
      this.onState(this.stream.getTracks().some(t=>t.muted)?'interrupted':'recording');
      this.timer=setTimeout(()=>this.flush(true).catch(()=>this.onState('interrupted')),this.segmentMs);
    }
    async flush(resume=true){
      if(this.flushing){await this.flushing;return;}
      this.flushing=(async()=>{
        clearTimeout(this.timer);
        this.closingRecorder=this.recorder;
        if(this.recorder && this.recorder.state!=='inactive')this.recorder.stop();
        await this.finished;
        if(resume && this.running)this.begin();
      })();
      try{await this.flushing;}finally{this.flushing=null;}
    }
    async stop(){this.running=false;await this.flush(false);this.onState('stopped');}
  }
  root.AlibiPhoneRecorder=PhoneRecorder;
})(globalThis);
