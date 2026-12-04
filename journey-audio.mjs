/** Original music-box score + gentle procedural SFX + device speech. No external audio or remote API. */
export const MUSIC_SCORE=[
 [76,79,81,79,76,null,74,72],[72,76,79,null,76,74,72,null],
 [77,81,84,81,79,null,77,76],[74,77,79,null,74,null,71,74],
 [76,79,84,83,81,null,79,76],[72,76,79,81,79,76,74,null],
 [77,76,74,72,74,null,76,79],[74,71,72,null,72,null,null,null],
 [79,81,84,null,83,81,79,null],[76,79,81,79,76,null,74,72],
 [77,81,79,77,76,null,74,76],[74,77,79,77,74,null,71,null],
 [76,79,81,84,83,81,79,76],[77,79,81,null,79,76,74,null],
 [77,76,74,72,74,76,79,74],[72,null,76,null,72,null,null,null]
];
const CHORDS=[[48,52,55],[45,48,52],[41,45,48],[43,47,50]];

export function readAudioPreferences(storage){
 try{
  const s=JSON.parse(storage?.getItem('dental-audio-v1')||'{}');
  return {
   music:s.music!==false,
   voice:s.voice!==false,
   sfx:s.sfx!==false,
   musicVolume:Number.isFinite(s.musicVolume)?Math.max(0,Math.min(.6,s.musicVolume)):.23,
   voiceVolume:Number.isFinite(s.voiceVolume)?Math.max(0,Math.min(1,s.voiceVolume)):.85,
   voiceName:typeof s.voiceName==='string'?s.voiceName:''
  };
 }catch{
  return {music:true,voice:true,sfx:true,musicVolume:.23,voiceVolume:.85,voiceName:''};
 }
}

export function chooseChineseVoice(voices,name){
 const list=voices.filter(v=>/^zh([_-]|$)/i.test(v.lang));
 return list.find(v=>v.name===name)||list.find(v=>/ting.?ting|婷婷|xiaoxiao|晓晓/i.test(v.name))||list.find(v=>/^zh[-_]CN$/i.test(v.lang))||list[0]||null;
}

export function normalizeNarrationText(text){
 return String(text||'').replace(/[✓→↗✋]/g,'').replace(/\*\*/g,'').replace(/\s+/g,' ').trim();
}

export function shouldAutoSpeak(spokenSet,text,{allowRepeat=false}={}){
 const normalized=normalizeNarrationText(text);
 if(!normalized)return false;
 if(!allowRepeat&&spokenSet?.has(normalized))return false;
 return true;
}

export function createJourneyAudio({getNarration=()=>null,getPaused=()=>false}={}){
 const $=id=>document.getElementById(id),synth=globalThis.speechSynthesis;
 let storage;try{storage=localStorage;}catch{}
 const prefs=readAudioPreferences(storage);
 const spoken=new Set();
 let ctx,mix,sfxMix,noiseBuf=null,started=false,disposed=false,speaking=false,voiceToken=0,voice=null,voices=[],next=0,step=0,wasStopped=true,lastKey='',candidate='',changedAt=0,lastSpoken='',current=null,error='',notesScheduled=0,sfxPlayed=0;
 const beat=60/100,activeNodes=new Set();

 function save(){try{storage?.setItem('dental-audio-v1',JSON.stringify(prefs));}catch{}}
 function musicAllowed(){return started&&prefs.music&&!document.hidden&&!getPaused();}
 function gain(){
  if(mix&&ctx)mix.gain.setTargetAtTime(musicAllowed()?prefs.musicVolume*(speaking?.22:1):0,ctx.currentTime,.12);
  if(sfxMix&&ctx)sfxMix.gain.setTargetAtTime(started&&prefs.sfx&&!document.hidden?Math.max(.18,Math.min(.55,prefs.musicVolume*1.45+.12)):0,ctx.currentTime,.06);
 }
 function ensureNoise(){
  if(noiseBuf||!ctx)return noiseBuf;
  const len=Math.floor(ctx.sampleRate*.4),buf=ctx.createBuffer(1,len,ctx.sampleRate),data=buf.getChannelData(0);
  for(let i=0;i<len;i++)data[i]=Math.random()*2-1;
  noiseBuf=buf;return noiseBuf;
 }
 function tone(note,time,duration,volume,type='sine',target=mix){
  if(!ctx||!target)return;
  const osc=ctx.createOscillator(),env=ctx.createGain();
  osc.type=type;osc.frequency.value=typeof note==='number'?440*2**((note-69)/12):440;
  env.gain.setValueAtTime(0,time);env.gain.linearRampToValueAtTime(volume,time+.015);env.gain.exponentialRampToValueAtTime(.0001,time+duration);
  osc.connect(env);env.connect(target);osc.start(time);osc.stop(time+duration+.04);
  activeNodes.add(osc);osc.onended=()=>{activeNodes.delete(osc);osc.disconnect();env.disconnect();};
  if(target===mix)notesScheduled++;
 }
 function playSfx(kind){
  if(disposed||!started||!prefs.sfx||document.hidden||!ctx||ctx.state!=='running'||!sfxMix)return false;
  if(getPaused()&&kind!=='pause')return false;
  const now=ctx.currentTime+.01;
  sfxPlayed++;
  if(kind==='pick'){
   tone(74,now,.09,.22,'triangle',sfxMix);
  }else if(kind==='place'){
   tone(72,now,.10,.20,'triangle',sfxMix);
   tone(76,now+.07,.14,.22,'sine',sfxMix);
  }else if(kind==='discover'){
   tone(72,now,.14,.20,'sine',sfxMix);
   tone(76,now+.08,.16,.22,'sine',sfxMix);
   tone(79,now+.16,.24,.24,'sine',sfxMix);
  }else if(kind==='complete'){
   [72,76,79,84].forEach((n,i)=>tone(n,now+i*.09,.30,.24,'sine',sfxMix));
  }else if(kind==='pause'){
   tone(76,now,.18,.20,'sine',sfxMix);
   tone(72,now+.13,.26,.18,'sine',sfxMix);
  }else if(kind==='cure'){
   tone(76,now,.28,.16,'sine',sfxMix);
   tone(83,now+.06,.34,.18,'triangle',sfxMix);
  }else if(kind==='nudge'){
   tone(64,now,.10,.15,'triangle',sfxMix);
   tone(60,now+.08,.14,.14,'triangle',sfxMix);
  }else if(kind==='spray'||kind==='brush'||kind==='suction'||kind==='water'){
   const buf=ensureNoise();if(!buf)return true;
   const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),env=ctx.createGain();
   src.buffer=buf;
   if(kind==='spray'){
    filter.type='bandpass';filter.frequency.setValueAtTime(2200,now);filter.Q.value=1.4;
    env.gain.setValueAtTime(.001,now);env.gain.linearRampToValueAtTime(.14,now+.04);env.gain.exponentialRampToValueAtTime(.001,now+.25);
   }else if(kind==='water'){
    filter.type='bandpass';filter.frequency.setValueAtTime(1150,now);filter.frequency.linearRampToValueAtTime(1450,now+.32);filter.Q.value=1.1;
    env.gain.setValueAtTime(.001,now);env.gain.linearRampToValueAtTime(.11,now+.06);env.gain.exponentialRampToValueAtTime(.001,now+.36);
   }else if(kind==='brush'){
    filter.type='highpass';filter.frequency.setValueAtTime(2600,now);
    env.gain.setValueAtTime(.001,now);env.gain.linearRampToValueAtTime(.09,now+.025);env.gain.exponentialRampToValueAtTime(.001,now+.14);
   }else{
    filter.type='bandpass';filter.frequency.setValueAtTime(480,now);filter.frequency.exponentialRampToValueAtTime(760,now+.20);filter.Q.value=3.2;
    env.gain.setValueAtTime(.001,now);env.gain.linearRampToValueAtTime(.16,now+.05);env.gain.exponentialRampToValueAtTime(.001,now+.24);
   }
   src.connect(filter);filter.connect(env);env.connect(sfxMix);
   src.start(now);src.stop(now+.28);
   activeNodes.add(src);src.onended=()=>{activeNodes.delete(src);src.disconnect();filter.disconnect();env.disconnect();};
  }
  return true;
 }
 function schedule(){
  if(!ctx||ctx.state!=='running'||!musicAllowed()){wasStopped=true;gain();return;}
  if(wasStopped){next=ctx.currentTime+.06;wasStopped=false;}
  gain();
  while(next<ctx.currentTime+.18){
   const bar=Math.floor(step/8)%MUSIC_SCORE.length,pos=step%8,n=MUSIC_SCORE[bar][pos];
   if(n){tone(n,next,.65,.14);tone(n+12,next,.28,.018);}
   const chord=CHORDS[bar%4];
   if(pos===0||pos===4)tone(chord[0],next,1.1,.13,'triangle');
   if(pos%2===0)tone(chord[1+(pos/2)%2]+12,next,.65,.07,'triangle');
   next+=beat/2;step++;
  }
 }
 function stopSpeech(){voiceToken++;synth?.cancel();speaking=false;gain();}
 function updateStatus(){
  const node=$('voiceStatus');
  if(node)node.textContent=error||(!synth?'此浏览器不支持语音，文字讲解仍可正常使用。':voice?'系统中文语音 · '+voice.name+' · 可随时试听更换':'设备暂无可用中文语音，仍可畅快阅读文字讲解。');
  const button=$('listenAgain');if(button)button.disabled=!voice;
 }
 function loadVoices(){
  const hadVoice=!!voice;voices=synth?.getVoices?.()||[];voice=chooseChineseVoice(voices,prefs.voiceName);
  if(!hadVoice&&voice)lastKey='';
  const select=$('narratorVoice');
  if(select){
   select.replaceChildren();
   for(const v of voices.filter(v=>/^zh([_-]|$)/i.test(v.lang))){const o=document.createElement('option');o.value=v.name;o.textContent=v.name;select.append(o);}
   select.disabled=!voice;if(voice)select.value=voice.name;
  }
  updateStatus();
 }
 function speak(text,friend=false,manual=false){
  const clean=normalizeNarrationText(text);
  if(!clean||!voice||!started||document.hidden||(!manual&&(!prefs.voice||getPaused())))return;
  if(manual){const n=getNarration();candidate=lastKey=n?.key||clean;}
  spoken.add(clean);
  stopSpeech();
  const token=voiceToken,u=new SpeechSynthesisUtterance(clean);
  u.voice=voice;u.lang=voice.lang;u.volume=prefs.voiceVolume;u.rate=.94;u.pitch=friend?1.10:1.02;
  u.onstart=()=>{if(token!==voiceToken)return;speaking=true;error='';gain();updateStatus();};
  u.onend=()=>{if(token!==voiceToken)return;speaking=false;gain();};
  u.onerror=e=>{if(token!==voiceToken)return;speaking=false;gain();if(!['canceled','interrupted'].includes(e.error)){error='语音暂未播放成功，可点「试听声音」重试。';updateStatus();}};
  lastSpoken=clean;synth.speak(u);
 }
 async function unlock(){
  if(disposed)return;
  started=true;
  if(!ctx&&globalThis.AudioContext){
   try{
    ctx=new AudioContext();
    mix=ctx.createGain();mix.gain.value=0;mix.connect(ctx.destination);
    sfxMix=ctx.createGain();sfxMix.gain.value=0;sfxMix.connect(ctx.destination);
   }catch{}
  }
  if(ctx?.state==='suspended'&&!document.hidden)await ctx.resume().catch(()=>{});
  loadVoices();schedule();
 }
 function poll(){
  if(disposed)return;
  schedule();current=getNarration();
  const clean=normalizeNarrationText(current?.text);
  const key=current?.quiet?'':(current?.key||clean||'');
  const fresh=!!clean&&!current?.quiet&&shouldAutoSpeak(spoken,clean,{allowRepeat:!!current?.allowRepeat});
  if(key!==candidate){
   candidate=key;changedAt=performance.now();
   if(fresh&&key!==lastKey&&!speaking)stopSpeech();
  }
  if(document.hidden||getPaused()){if(speaking||synth?.pending)stopSpeech();return;}
  if(started&&prefs.voice&&voice&&fresh&&key&&key!==lastKey&&performance.now()-changedAt>650){
   lastKey=key;
   speak(clean,current.friend);
  }
 }
 function visibility(){stopSpeech();wasStopped=true;gain();if(document.hidden)ctx?.suspend().catch(()=>{});else if(started)ctx?.resume().catch(()=>{});}
 const start=()=>{if(!started)unlock();};
 document.addEventListener('pointerdown',start,{capture:true});
 document.addEventListener('keydown',start,{capture:true});
 document.addEventListener('visibilitychange',visibility);
 synth?.addEventListener?.('voiceschanged',loadVoices);
 for(const [id,key]of [['musicEnabled','music'],['voiceEnabled','voice'],['sfxEnabled','sfx']]){
  const el=$(id);
  if(el){
   el.checked=prefs[key];
   el.onchange=()=>{
    prefs[key]=el.checked;save();unlock();
    if(key==='voice'){stopSpeech();if(prefs.voice&&current)speak(current.text,current.friend);}
    if(key==='sfx'&&prefs.sfx)playSfx('discover');
    gain();
   };
  }
 }
 for(const [id,key]of [['musicVolume','musicVolume'],['voiceVolume','voiceVolume']]){
  const el=$(id);if(el){el.value=String(prefs[key]);el.oninput=()=>{prefs[key]=+el.value;save();gain();};}
 }
 if($('narratorVoice'))$('narratorVoice').onchange=e=>{prefs.voiceName=e.target.value;save();loadVoices();stopSpeech();};
 if($('voicePreview'))$('voicePreview').onclick=async()=>{await unlock();speak('你好呀小侦探！我是林医生，今天会陪你和小禾一起拆解牙科诊室里的科学原理。不着急，随时按自己的节奏探索。',false,true);};
 if($('listenAgain'))$('listenAgain').onclick=async()=>{await unlock();const n=getNarration();if(n)speak(n.text,n.friend,true);};
 loadVoices();const timer=setInterval(poll,120);
 return {
  cancel:()=>{stopSpeech();lastKey='';candidate='';},
  resetHistory:()=>{spoken.clear();lastKey='';candidate='';},
  playSfx,
  stats:()=>({started,musicEnabled:prefs.music,voiceEnabled:prefs.voice,sfxEnabled:prefs.sfx,audioState:ctx?.state||'idle',musicPlaying:!!ctx&&ctx.state==='running'&&musicAllowed(),speaking,voice:voice?.name||null,notesScheduled,sfxPlayed,spokenCount:spoken.size,lastSpoken,error}),
  dispose(){
   disposed=true;clearInterval(timer);stopSpeech();
   for(const n of activeNodes){try{n.stop();}catch{}}
   ctx?.close();
   document.removeEventListener('pointerdown',start,true);
   document.removeEventListener('keydown',start,true);
   document.removeEventListener('visibilitychange',visibility);
   synth?.removeEventListener?.('voiceschanged',loadVoices);
  }
 };
}
