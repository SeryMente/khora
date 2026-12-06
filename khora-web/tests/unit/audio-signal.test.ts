import test from "node:test";
import assert from "node:assert/strict";
import {advanceAudioSignal,audioSignalMessage,audioTrackCondition,initialAudioSignal,MIN_RMS,QUIET_MS,RECOVERY_MS,MAX_SAMPLE_GAP_MS} from "../../lib/client/audio-signal.js";
const live={readyState:"live" as const,enabled:true,muted:false};
const ended={...live,readyState:"ended" as const};
const quiet=(start=0,end=QUIET_MS)=>{let s=initialAudioSignal();for(let t=start;t<=end;t+=250)s=advanceAudioSignal(s,t,0,"ready");return s;};
test("no track or ended track is not silence",()=>{
 assert.equal(audioTrackCondition([]),"ended");assert.equal(audioTrackCondition([ended]),"ended");
 assert.equal(advanceAudioSignal(quiet(),7000,null,"ended").status,"ended");
});
test("explicit mute and disabled track are immediate, mixed usable tracks are not muted",()=>{
 assert.equal(audioTrackCondition([{...live,muted:true}]),"muted");
 assert.equal(audioTrackCondition([{...live,enabled:false}]),"muted");
 assert.equal(audioTrackCondition([{...live,enabled:false},live,ended]),"ready");
 assert.equal(advanceAudioSignal(initialAudioSignal(),0,null,"muted").status,"muted");
});
test("a transient pause never triggers a warning",()=>{
 assert.equal(quiet(0,QUIET_MS-250).status,"checking");
 assert.equal(audioSignalMessage("checking"),"");
});
test("continuous low signal reaches advisory threshold exactly",()=>{
 assert.equal(quiet().status,"quiet");assert.match(audioSignalMessage("quiet"),/Señal muy baja/);
});
test("normal signal interrupts quiet accumulation",()=>{
 let s=quiet(0,QUIET_MS-250);
 s=advanceAudioSignal(s,QUIET_MS,MIN_RMS,"ready");assert.equal(s.status,"signal");
 s=advanceAudioSignal(s,QUIET_MS+250,0,"ready");assert.equal(s.quietSince,QUIET_MS+250);assert.equal(s.status,"checking");
});
test("signal recovery from quiet is sustained, and a single spike does not dismiss it",()=>{
 let s=quiet();s=advanceAudioSignal(s,QUIET_MS+40,.05,"ready");assert.equal(s.status,"quiet");
 s=advanceAudioSignal(s,QUIET_MS+80,0,"ready");assert.equal(s.status,"quiet");
 s=advanceAudioSignal(s,QUIET_MS+120,.05,"ready");assert.equal(s.status,"quiet");
 s=advanceAudioSignal(s,QUIET_MS+120+RECOVERY_MS,.05,"ready");assert.equal(s.status,"signal");
});
test("a hidden tab, discontinuity or backwards clock cannot manufacture a silence interval",()=>{
 let s=quiet(0,QUIET_MS-250);
 s=advanceAudioSignal(s,QUIET_MS+MAX_SAMPLE_GAP_MS+1,0,"ready");assert.equal(s.status,"checking");assert.equal(s.quietSince,QUIET_MS+MAX_SAMPLE_GAP_MS+1);
 s=advanceAudioSignal(s,1,0,"ready");assert.equal(s.quietSince,1);assert.equal(s.status,"checking");
 assert.equal(advanceAudioSignal(initialAudioSignal(),100000,0,"ready").status,"checking");
});
test("unavailable and invalid samples never become a mute diagnosis",()=>{
 for(const value of [null,NaN,Infinity,-1])assert.equal(advanceAudioSignal(quiet(),QUIET_MS+250,value,"ready").status,"unavailable");
 assert.equal(advanceAudioSignal(quiet(),NaN,0,"ready").status,"unavailable");
 let s=advanceAudioSignal(quiet(),QUIET_MS+250,null,"ready");
 s=advanceAudioSignal(s,QUIET_MS+500,0,"ready");assert.equal(s.status,"checking");
});
test("after explicit mute or ended state a new usable stream starts with fresh evidence",()=>{
 for(const condition of ["muted","ended"] as const){
  const s=advanceAudioSignal(quiet(),QUIET_MS+250,null,condition);
  assert.equal(advanceAudioSignal(s,QUIET_MS+500,0,"ready").status,"checking");
 }
 assert.equal(audioSignalMessage("signal"),"");
});
