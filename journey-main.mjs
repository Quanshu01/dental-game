import {createJourneyAudio} from './journey-audio.mjs';
import {createFirstVisitTeacher} from './first-visit-teacher.mjs';
import {LESSONS} from './learning-content.mjs';
import {CHAPTER_INTROS,LAB_COMPLETIONS,DISCOVERY_FACTS,MEDICAL_BOUNDARIES} from './story-scripts.mjs';
import {createLearningGuide} from './learning-guide.mjs';
import {createInteractionCoach} from './interaction-coach.mjs';
import {createWorld} from './renderer.mjs';
import {createBrushLab} from './brush-lab.mjs';
import {createToothAtlas} from './tooth-atlas.mjs';
import {createInstrumentLab} from './instrument-lab.mjs';
import {createChapterLabs} from './chapter-labs.mjs';
import {CHAPTERS,readJourney,completeActivity,nextActivity} from './journey-progress.mjs';

const $=id=>document.getElementById(id);
const facts=DISCOVERY_FACTS;
let notes=new Set();try{notes=new Set(JSON.parse(localStorage.getItem('dental-field-notes-v1')||'[]').filter(x=>facts[x]));}catch{}
const sessionCompleted=new Set();
let instruments,chapters,journey=readJourney(),chapterId=journey.chapter||'visit',mirrorSeen=new Set();
let world,brush,atlas,mode='map',activity=null,near=null,paused=false,captionTimer,switchId=0,mirrorSince=0,lastObserved=null;
let coachStory=null;
const state={educational:true,stage:'journey-map',role:'guide',freeWalk:true,lampOn:false,lampAim:0,chairAmount:0,mirrorX:0,educationTarget:'leaf',toolSelected:'mirror',paused:false,guideTarget:'chair',cabinetOpen:false,reduced:false};

function activeLab(){return mode==='brush'?brush:mode==='atlas'?atlas:['cabinet','tray'].includes(mode)?instruments:['sealant','space','care','trauma'].includes(mode)?chapters:null;}
const introduced=new Set();let learningPaused=false,lastExplanation='',learning,journeyAudio;
function playSfx(kind){journeyAudio?.playSfx?.(kind);}
function setStory(speaker,text,isError=false,quiet=false){coachStory=text?{speaker:speaker||'doctor',text,isError:!!isError,quiet:!!quiet}:null;if(text)lastExplanation=text;coach?.update?.();}
function setIntroStory(key){const intro=CHAPTER_INTROS[key];if(intro)setStory(intro.speaker,intro.line,false);else coachStory=null;}
function lessonKey(){if(activity==='friend'||teacher?.isFriendStory&&mode==='tray')return 'visit';return activity==='mirror'||activity==='inspect'?'mirror':mode==='brush'&&brush?.stats().tool==='floss'?'floss':mode;}
function rawGuide(){return activity==='mirror'?world?.getMirrorGuide?.():activeLab()?.getGuide?.()||activeLab()?.guide?.()||null;}
function demoLabel(){return ['cabinet','tray'].includes(mode)||lessonKey()==='floss'?'▶ 看林医生示范':'▶ 看动作提示';}

const coach=createInteractionCoach({
 getGuide:()=>{
  if(paused||document.querySelector('dialog[open]'))return null;
  const g=rawGuide();
  if(!g)return null;
  const key=lessonKey(),doneCopy=LAB_COMPLETIONS[mode]||LAB_COMPLETIONS[key];
  return {
   ...g,
   demoLabel:demoLabel(),
   outcome:LESSONS[key]?.learned,
   storySpeaker:coachStory?.speaker,
   storyText:coachStory?.text,
   storyIsError:coachStory?.isError,
   completeTitle:doneCopy?.title,
   completeLine:doneCopy?.line
  };
 },
 onDemo:()=>{if(mode==='brush')brush?.demonstrate?.();else if(['cabinet','tray'].includes(mode))instruments?.action('demo');},
 onExplain:()=>learning?.show(),
 onZoom:d=>activeLab()?.zoom?.(d),
 onOverview:()=>{
  const lab=activeLab();
  if(lab?.toggleOverview)lab.toggleOverview();
  else if(['sealant','space','care','trauma'].includes(mode))lab?.action('overview');
  else if(lab?.overview)lab.overview();
  else lab?.zoom?.(-.2);
 }
});

learning=createLearningGuide({
 getLesson:()=>{
  if(!world)return null;
  const key=lessonKey(),base=LESSONS[key]||LESSONS.clinic,g=rawGuide();
  return {
   ...base,
   why:base.why,
   currentAction:g?.action||'',
   lastResult:lastExplanation,
   canDemo:!!g?.source&&!g?.complete&&g?.canDemonstrate!==false&&!(learning?.isOpen()?learningPaused:paused),
   demoLabel:demoLabel(),
   beginLabel:mode==='map'?'开启第一章侦查':'明白了，继续实验'
  };
 },
 onOpenChange:open=>{
  if(!world)return;
  if(open){learningPaused=paused;setPaused(true);$('caption').hidden=true;}
  else setPaused(learningPaused);
  document.body.classList.toggle('learning-open',open);
 },
 onDemo:()=>{if(!paused)coach.demonstrate();},
 onBegin:()=>{introduced.add(lessonKey());setPaused(false);if(mode==='map')chooseChapter('visit');}
});

let mirrorDemoToken=0,mirrorMoved=false;const mirrorDemoGoals={};
function cancelMirrorDemo(){mirrorDemoToken++;}
async function demonstrateMirror(){
 const token=++mirrorDemoToken,start=state.mirrorX;let elapsed=0,last=performance.now(),hold=0,found=false;
 await new Promise(resolve=>{
  function frame(now){
   if(token!==mirrorDemoToken||activity!=='mirror'){resolve();return;}
   const dt=Math.min(50,now-last);last=now;
   if(!paused){
    elapsed+=dt;
    if(!found){
     state.mirrorX=.95-1.9*Math.min(1,elapsed/3800);sync('mirror');
     if(world.getObservedTarget()===state.educationTarget){found=true;mirrorDemoGoals[state.educationTarget]=state.mirrorX;}
    }else hold+=dt;
    if((found&&hold>1600)||elapsed>6000){state.mirrorX=start;sync('mirror');mirrorSince=performance.now();lastObserved=null;resolve();return;}
   }
   requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
 });
}

const teacher=createFirstVisitTeacher({
 onResponse:action=>world.setCompanionAction?.(action),
 onSfx:playSfx,
 onTour:place=>{
  if(place.startsWith('auto-walk:')){
   const station=place.slice(10);
   playSfx('pick');
   world.walkToStation?.(station);
   return;
  }
  if(place==='walk-chair'||place==='walk-sink'||place==='walk-cart'){
   const station=place==='walk-chair'?'chair':place==='walk-sink'?'sink':'mirror';
   state.chairAmount=0;state.guideTarget=station;playSfx('pick');
   world.startGuidedWalk?.(station);
   sync('room');
   showUI();
   return;
  }
  world.clearGuidedWalk?.();
  let nextFocus='chair-stage';
  if(place==='sofa'){
   state.chairAmount=0;
   world.setClinicStaging?.({pose:'sofa',doctorSpot:'sofa',sinkOn:false,pov:false,chairAmount:0});
   nextFocus='sofa-stage';
  }else if(place==='interests'){
   state.chairAmount=0;playSfx('pick');
   world.setClinicStaging?.({pose:'cart',doctorSpot:'cart',sinkOn:false,pov:false,chairAmount:0});
   nextFocus='cart-stage';
  }else if(place==='chair'){
   state.chairAmount=0;playSfx('pick');
   world.setClinicStaging?.({pose:'chair',doctorSpot:'chair',sinkOn:false,pov:false,chairAmount:0});
   nextFocus='chair-stage';
  }else if(place==='move'){
   state.chairAmount=1;discover('chair');playSfx('pick');
   const inPov=!!world.stats?.().clinicStaging?.pov;
   world.setClinicStaging?.({pose:'chair',doctorSpot:'chair',sinkOn:false,pov:inPov,chairAmount:1});
   nextFocus=inPov?'chair-pov':'chair-stage';
  }else if(place==='pov-on'||place==='pov-off'){
   const inPov=place==='pov-on';playSfx('pick');
   world.setClinicStaging?.({pose:'chair',doctorSpot:'chair',sinkOn:false,pov:inPov,chairAmount:state.chairAmount});
   nextFocus=inPov?'chair-pov':'chair-stage';
  }else if(place==='light'){
   state.lampOn=!state.lampOn;discover('lamp');playSfx('pick');
   const inPov=!!world.stats?.().clinicStaging?.pov;
   nextFocus=inPov?'chair-pov':'chair-stage';
  }else if(place==='sink'||place==='water-on'||place==='water-off'){
   const waterOn=place==='water-on';
   state.chairAmount=0;playSfx(waterOn?'water':'pick');
   world.setClinicStaging?.({pose:'sink',doctorSpot:'sink',sinkOn:waterOn,pov:false,chairAmount:0});
   nextFocus='sink-stage';
  }
  sync(nextFocus);
  world.focus(nextFocus);
  showUI();
 },
 onLook:offset=>world.lookAtTeachingModel(offset),
 onRevealMirror:()=>{world.setMirrorAvailable(true);world.focus('mirror');playSfx('pick');},
 onFriendComplete:()=>{completed('visit');},
 getLab:()=>instruments,
 getPaused:()=>paused,
 enter,
 mirrorDemo:demonstrateMirror,
 cancelMirrorDemo,
 getMirrorTarget:()=>state.educationTarget
});

function introduce(){
 learning.refresh();
 const key=lessonKey();
 if(['map','cabinet','tray','mirror'].includes(key))return;
 if(!introduced.has(key)){introduced.add(key);if(!coachStory){const lesson=LESSONS[key];if(lesson)say(lesson.question||lesson.why);}}
}

function say(text,keep=false){
 lastExplanation=text;
 $('caption').textContent=text;
 $('caption').hidden=false;
 clearTimeout(captionTimer);
 if(!keep)captionTimer=setTimeout(()=>$('caption').hidden=true,10000);
}
function discover(id){
 if(!facts[id]||notes.has(id))return;
 notes.add(id);
 try{localStorage.setItem('dental-field-notes-v1',JSON.stringify([...notes]));}catch{}
 $('journalCount').textContent=notes.size;
 playSfx('discover');
 say('侦探笔记已收录 · '+facts[id][0]);
}
for(const id of journey.done)if(facts[id])notes.add(id);
function saveJourney(){try{localStorage.setItem('dental-journey-v2',JSON.stringify(journey));}catch{}}
function completed(id){
 sessionCompleted.add(id);
 if(facts[id])discover(id);
 if(journey.done.includes(id)){renderJourney();return;}
 journey=completeActivity(journey,id);
 saveJourney();renderJourney();
}
function renderJourney(){
 const chapter=CHAPTERS.find(c=>c.id===chapterId)||CHAPTERS[0];
 $('chapterLabel').textContent=chapter.title;
 const groups=CHAPTERS.map(c=>{
  const group=document.createElement('div');
  group.className='chapter-group'+(c.id===chapterId?' current':'');
  const req=c.activities.filter(a=>!a.optional),doneCnt=req.filter(a=>journey.done.includes(a.id)).length;
  const heading=document.createElement('div');heading.className='chapter-group-title';
  const strong=document.createElement('strong');strong.textContent=c.title;
  const stat=document.createElement('span');stat.textContent=`${doneCnt}/${req.length}`;
  heading.append(strong,stat);
  group.append(heading);
  const ordered=[...c.activities].sort((a,b)=>Number(!!a.optional)-Number(!!b.optional));
  for(const a of ordered){
   const isCurrent=a.id==='visit'?(mode==='clinic'&&activity==='friend'):(mode===a.id||activity===a.id);
   const b=document.createElement('button');
   b.textContent=(journey.done.includes(a.id)?'✓ ':'')+a.title;
   b.classList.toggle('selected',isCurrent);
   if(a.optional)b.classList.add('optional');
   b.setAttribute('aria-pressed',String(isCurrent));
   b.onclick=()=>{$('chaptersMenu').hidden=true;enter(a.id==='visit'?'friend':a.id);};
   group.append(b);
  }
  return group;
 });
 const footer=document.createElement('div');footer.className='chapter-menu-footer';
 const roamBtn=document.createElement('button');
 roamBtn.textContent='在诊室自由逛逛 ↗';
 roamBtn.classList.toggle('selected',mode==='clinic'&&!activity);
 roamBtn.onclick=()=>{$('chaptersMenu').hidden=true;enter('clinic');};
 const mapBtn=document.createElement('button');
 mapBtn.textContent='回到首页地图';
 mapBtn.onclick=()=>{$('chaptersMenu').hidden=true;enter('map');};
 footer.append(roamBtn,mapBtn);
 $('chapterSteps').replaceChildren(...groups,footer);
 $('chapterStatus').textContent=`${chapter.activities.filter(a=>!a.optional&&journey.done.includes(a.id)).length} / ${chapter.activities.filter(a=>!a.optional).length} 项已完成`;
 const current=activity==='mirror'?'mirror':mode;
 const next=nextActivity(journey,chapterId,current);
 $('nextActivity').hidden=!sessionCompleted.has(current);
 $('nextActivity').textContent=next?'下一站 · '+next.title+' →':'翻看完整侦探笔记 ✓';
 $('nextActivity').onclick=()=>{if(next)enter(next.id);else{renderNotes();openSheet('notebook');}};
 document.querySelectorAll('[data-chapter]').forEach(b=>{
  const c=CHAPTERS.find(c=>c.id===b.dataset.chapter);
  const required=c.activities.filter(a=>!a.optional),done=required.filter(a=>journey.done.includes(a.id)).length;
  const first=CHAPTERS.find(c=>c.activities.some(a=>!a.optional&&!journey.done.includes(a.id)));
  b.classList.toggle('suggested',c.id===first?.id);
  b.querySelector('small').textContent=c.id===first?.id?(done?'继续这一章侦查 →':'从这里开始探险 →'):done+' / '+required.length+' 已完成';
 });
}
function chooseChapter(id){
 if(id==='visit'){enter('friend');return;}
 chapterId=id;journey.chapter=id;saveJourney();$('chaptersMenu').hidden=true;
 const c=CHAPTERS.find(c=>c.id===id);
 enter(c.activities.find(a=>!journey.done.includes(a.id))?.id||c.activities[0].id);
}
function sync(focus='room'){world?.sync(state,{focus,mirrorEnabled:activity==='mirror'&&!paused,target:state.educationTarget});}
function title(area,heading,hint){$('areaName').textContent=area;$('activityTitle').textContent=heading;$('activityHint').textContent=hint;}
function showUI(){
 document.body.dataset.mode=mode;
 document.body.classList.toggle('is-paused',paused);
 const inRoom=mode==='clinic'&&!activity;
 const guidedWalk=mode==='clinic'&&activity==='friend'&&!!teacher.walkTarget;
 const canWalkUI=inRoom||guidedWalk;
 $('welcome').hidden=mode!=='map';
 $('coverageGuide').hidden=mode!=='brush';
 $('map').hidden=mode!=='map';
 $('activity').hidden=mode==='map';
 $('roomControls').hidden=!canWalkUI;
 $('walkHelp').hidden=!canWalkUI;
 $('nearDock').hidden=!canWalkUI||!near;
 $('pause').hidden=mode==='map';
 $('toolbar').hidden=activity==='friend'||(!activity&&['clinic','map'].includes(mode));
 $('chapterPath').hidden=mode==='map';
 renderJourney();
 $('touchMove').hidden=!canWalkUI||!matchMedia('(pointer:coarse)').matches;
 $('pause').textContent=paused?'▶ 继续探索':'✋ 举手暂停';
 $('viewport').style.pointerEvents=paused?'none':'';
}
function nearChange(value){near=value;$('nearText').textContent=value?.label||'';showUI();}
function toolbar(label,controls,backLabel='↩ 返回诊室',primaryCount=2){
 $('toolTitle').textContent=label;
 $('tools').replaceChildren(...controls.slice(0,primaryCount));
 $('extraControls').replaceChildren(...controls.slice(primaryCount));
 $('toolsExtra').hidden=controls.length<=primaryCount;
 $('back').textContent=backLabel;
 $('toolbar').hidden=false;
}
function button(label,fn,selected){
 const b=document.createElement('button');b.textContent=label;b.onclick=()=>{if(!paused)fn();};
 b.classList.toggle('selected',!!selected);
 if(typeof selected==='boolean')b.setAttribute('aria-pressed',String(selected));
 return b;
}
function slider(label,min,max,step,value,fn){
 const l=document.createElement('label');l.append(label);
 const input=document.createElement('input');input.type='range';Object.assign(input,{min,max,step,value});
 input.setAttribute('aria-label',label);input.oninput=()=>{if(!paused)fn(+input.value);};
 l.append(input);return l;
}
function stopLabs(){brush?.hide();atlas?.hide();instruments?.hide();chapters?.hide();world.setLabActive(false);}
function returnRoom(){
 const keepSpot=mode==='clinic'&&['sofa','chair','sink','friend'].includes(activity);
 teacher.leave();world.setMirrorAvailable(true);learning?.hide();lastExplanation='';coachStory=null;
 ++switchId;paused=false;state.paused=false;state.chairAmount=0;
 brush?.setPaused?.(false);atlas?.setPaused?.(false);instruments?.setPaused(false);chapters?.setPaused(false);
 activity=null;mode='clinic';stopLabs();state.stage='journey-room';sync();world.explore(keepSpot);
 title('01 / 自由侦查诊室','诊室里的每样设备都能走近互动','WASD 或点击地面靠近沙发、牙椅、洗手台或器械车，按 E 真正坐上去或动手体验。');
 $('activityProgress').textContent='候诊沙发 · 牙科椅 · 洗手台 · 检查灯 · 器械车 · 工具柜';
 showUI();introduce();
}

async function enter(area){
 journeyAudio?.cancel();
 if(area.startsWith('intro-')){
  const choice=area.slice(6),keepStory=teacher.isFriendStory,expected=switchId+1;
  await enter('tray');
  if(switchId===expected&&mode==='tray'){
   if(keepStory)teacher.startWorkshop();
   teacher.startTopic(choice);
  }
  return;
 }
 if(area==='friend-workshop'){
  const expected=switchId+1;
  await enter('tray');
  if(switchId!==expected||mode!=='tray'||!instruments)return;
  instruments.reset();
  teacher.startWorkshop();
  title('01 / 器械搭档实验','亲手验证：冲水、吸水与夹棉的分工','');
  return;
 }
 if(['friend','friend-return','friend-rest','friend-interests','friend-celebrate'].includes(area)){
  if(area==='friend'){state.chairAmount=0;state.lampOn=false;}
  $('chaptersMenu').hidden=true;learning?.hide();teacher.leave();coachStory=null;++switchId;
  paused=false;state.paused=false;stopLabs();mode='clinic';activity='friend';
  state.stage='journey-friend';chapterId='visit';journey.chapter='visit';saveJourney();
  const seatedEntry=area==='friend'||area==='friend-interests'||area==='friend-rest';
  world.setMirrorAvailable(true);
  if(area==='friend-interests'){
   world.setClinicStaging?.({pose:'cart',doctorSpot:'cart',sinkOn:false,pov:false,chairAmount:0,immediate:true});
   sync('cart-stage');
   world.focus('cart-stage');
  }else if(seatedEntry){
   world.setClinicStaging?.({pose:'sofa',doctorSpot:'sofa',sinkOn:false,pov:false,chairAmount:0,immediate:true});
   sync('sofa-stage');
   world.focus('sofa-stage');
  }else{
   world.setClinicStaging?.({reset:true});
   sync('friend-return');
   world.focus('friend-return');
  }
  title('01 / 初次探访','陪小禾破解第一次看牙的秘密','');
  $('activityProgress').textContent='';showUI();$('toolbar').hidden=true;$('caption').hidden=true;
  if(area==='friend-celebrate'){
   teacher.celebrate();world.setCompanionAction?.('encourage');
  }else if(area==='friend-interests'){
   teacher.startFriend('interests');
  }else{
   teacher.startFriend(area==='friend-return');
   if(area==='friend-return')world.setCompanionAction?.('encourage');
  }
  return;
 }
 if(area==='friend-model'){
  teacher.leave();learning?.hide();coachStory=null;++switchId;
  paused=false;state.paused=false;stopLabs();world.setClinicStaging?.({reset:true});mode='clinic';
  mirror('leaf');
  return;
 }
 if(area==='mirror-star'){teacher.leave();mirror('star');return;}
 if(area==='visit-recap'){renderNotes();openSheet('notebook');return;}

 teacher.leave();teacher.endFriendStory();world.setMirrorAvailable(true);learning?.hide();
 lastExplanation='';coachStory=null;const request=++switchId;$('chaptersMenu').hidden=true;
 paused=false;state.paused=false;activity=null;stopLabs();
 for(const lab of [brush,atlas,instruments,chapters])lab?.setPaused(false);
 $('caption').hidden=true;$('toolsExtra').open=false;
 const owner=CHAPTERS.find(c=>c.activities.some(a=>a.id===area));
 if(owner){chapterId=owner.id;journey.chapter=owner.id;saveJourney();}
 if(area==='clinic'){returnRoom();return;}
 if(area==='mirror'){world.setClinicStaging?.({reset:true});mode='clinic';mirror();return;}
 if(area==='map'){mode='map';state.stage='journey-map';world.setClinicStaging?.({reset:true});sync();world.explore();world.stopWalking();world.focus('map');showUI();introduce();return;}

 mode=area;world.setLabActive(true,area);showUI();
 title(CHAPTERS.find(c=>c.id===chapterId).title,'准备 3D 实验台…','');
 $('activityProgress').textContent='';$('toolbar').hidden=true;
 try{
  if(area==='brush'){
   if(!brush)brush=createBrushLab({...world.getLabContext(),onProgress:brushProgress,onSfx:playSfx});
   await brush.ready;if(request!==switchId)return;
   brush.show();
   title('02 / 保护牙齿','消灭刷牙盲区大侦查','转动牙模找出漏网死角；按住紫色显色点轻刷，双击牙面可放大。');
   setIntroStory(brush.stats().tool==='floss'?'floss':'brush');
   brushTools();
  }else if(area==='atlas'){
   if(!atlas)atlas=createToothAtlas({
    ...world.getLabContext(),
    onSfx:playSfx,
    onDiscover:info=>{
     if(info.event!=='rejected')discover(info.id);
     setStory(info.event==='rejected'?'doctor':'xiaohe',info.description,info.event==='rejected',!!info.quiet);
     if(info.assemblyComplete||info.explorationComplete){
      completed('atlas');
      setStory('xiaohe',LAB_COMPLETIONS.atlas.line,false,false);
     }
     if(info.event==='explored'||info.event==='assembled')atlasTools();
    }
   });
   await atlas.ready;if(request!==switchId)return;
   atlas.show();
   const assembly=atlas.stats().assembly;
   if(!assembly.active&&!assembly.complete)atlas.exploreLayers?.();
   atlasTools();
   title('03 / 换牙的秘密',assembly.active&&!assembly.complete?'由内向外拼装牙冠三层':'亲手拆解：牙冠里面藏着哪三层？','按住各层左右拉开再拖回中央；拖空白处旋转，滚轮可缩放。');
   setIntroStory('atlas');
  }else if(['cabinet','tray'].includes(area)){
   if(!instruments)instruments=createInstrumentLab({
    ...world.getLabContext(),
    onSfx:playSfx,
    onProgress:p=>{
     if(['cabinet','tray'].includes(mode)){
      $('activityProgress').textContent=`${p.completed||0} / ${p.total||3} 项已完成`;
      if(p.objective)$('activityHint').textContent=p.objective;
      instrumentTools();
     }
    },
    onFeedback:p=>{
     const msg=typeof p==='string'?p:p.message||p.feedback||'';
     if(mode==='cabinet'){
      const isErr=/还没|朝向|没有|只准备/.test(msg);
      const quietHover=/已到目标|位置准确|正在把工作端/.test(msg);
      setStory('doctor',msg,isErr,quietHover);
     }else say(msg);
    },
    onComplete:p=>{
     completed(p.mode);
     if(p.mode==='cabinet')setStory('xiaohe',LAB_COMPLETIONS.cabinet.line,false);
     else say('口腔镊夹棉、三用喷枪冲水、吸唾管负压吸水：三件搭档的分工全摸清了！');
    },
    onMirror:()=>enter('mirror')
   });
   await instruments.ready;if(request!==switchId)return;
   instruments.show(area);instrumentTools();
   title('01 / 初次探访',area==='cabinet'?'工具柜：破解器械前端形状密码':'器械实验室：亲手验证三件搭档',instruments.getGuide?.()?.action||'点选器械观察工作端与功能。');
   if(area==='cabinet')setIntroStory('cabinet');
  }else{
   if(!chapters)chapters=createChapterLabs({
    ...world.getLabContext(),
    onSfx:playSfx,
    onProgress:p=>{
     if(mode===p.mode){
      $('activityProgress').textContent=`${p.stage} / ${p.total} · 已解锁`;
      if(p.objective)$('activityHint').textContent=p.objective;
      chapterTools();
     }
    },
    onFeedback:p=>{
     if(mode===p.mode){
      const msg=p.message||'';
      const quietDrag=/位置对准啦|再把工作端|稳住光固化灯头|刷头正好落在|这段窝沟铺好啦（[23]\/3）|光固化灯对准进度/.test(msg);
      setStory(p.speaker||'doctor',msg,p.ok===false,quietDrag);
     }
    },
    onComplete:p=>{
     completed(p.mode);
     const doneCopy=LAB_COMPLETIONS[p.mode];
     if(doneCopy)setStory('xiaohe',doneCopy.line,false);
    }
   });
   await chapters.ready;if(request!==switchId)return;
   chapters.show(area);chapterTools();
   const headings={
    sealant:['窝沟的小雨衣','观察磨牙深窝沟，把工具拖到牙模上体验封闭因果。'],
    space:['给新牙留位置','亲手推推缺牙旁的邻牙，再看保持器如何稳住空间。'],
    care:['换牙与安心护理','对比稳固与晃动乳牙，练习提问沟通和术后防咬唇。'],
    trauma:['牙齿碰伤黄金急救','先找成人求助，分辨恒牙保冠护根与乳牙绝不复位。']
   };
   title(CHAPTERS.find(c=>c.id===chapterId).title,...headings[area]);
   const st=chapters.stats().states[area];
   $('activityHint').textContent=chapters.stats().objective;
   $('activityProgress').textContent=`${st.index} / ${chapters.actions().filter(a=>'current'in a).length} · 已解锁`;
   setIntroStory(area);
  }
  showUI();
  if(area==='tray')teacher.startTray();
  introduce();
 }catch(error){
  if(request!==switchId)return;
  console.error(error);
  if(area==='brush'){brush?.dispose();brush=null;}
  else if(area==='atlas'){atlas?.dispose?.();atlas=null;}
  else if(['cabinet','tray'].includes(area)){instruments?.dispose?.();instruments=null;}
  else{chapters?.dispose?.();chapters=null;}
  returnRoom();
  say('这个实验台暂时没打开：'+error.message+'。可以从章节菜单重新进入。');
 }
}

function instrumentTools(){
 if(!instruments)return;
 const actions=instruments.actions(),selected=instruments.stats().selected;
 const controls=actions.map(a=>{
  const b=button(a.label,()=>{
   if(a.id==='reset')sessionCompleted.delete(mode);
   instruments.action(a.id);
   if(a.id==='reset'&&mode==='tray'){if(teacher.isFriendStory)teacher.startWorkshop();else teacher.startTray();}
   instrumentTools();renderJourney();
  },a.selected);
  b.disabled=!!a.disabled;return b;
 });
 let primary=mode==='tray'?4:6;
 if(selected==='mirror'){controls.splice(primary,0,button('用口镜看背面 →',()=>enter('mirror')));primary++;}
 else if(selected==='curing'){controls.splice(primary,0,button('去窝沟封闭看它固化 →',()=>enter('sealant')));primary++;}
 toolbar(mode==='cabinet'?'认清工作端，备齐三件实验装备':'夹棉、冲水、吸水，亲手试分工',controls,'↩ 回到诊室',primary);
}
function chapterTools(){
 if(!chapters)return;
 toolbar('直接点选或拖动 3D 物件（键盘可用下方辅助）',[...chapters.actions()].sort((a,b)=>Number(!!b.current)-Number(!!a.current)||Number(a.id!=='rotate')-Number(b.id!=='rotate')).map(a=>button((a.done?'✓ ':'')+a.label,()=>{if(a.id==='replay')sessionCompleted.delete(mode);chapters.action(a.id);chapterTools();renderJourney();},a.current)),'↩ 回到诊室',0);
}
function brushProgress(p){
 if(mode!=='brush')return;
 $('activityProgress').textContent=`${p.cleaned} / ${p.total} 处死角已清理`;
 if(p.feedback)$('activityHint').textContent=p.feedback;
 $('coverageCounts').textContent=Object.entries(p.byZone||{}).map(([k,z])=>({outer:'外侧',inner:'舌侧',chewing:'咬合面',gaps:'牙缝'}[k])+` ${z.cleaned}/${z.total}`).join(' · ');
 $('findMissed').hidden=p.complete;
 if(p.tool==='floss'&&brush?.stats().floss?.stage&&brush.stats().floss.stage!=='enter'&&coachStory?.text===CHAPTER_INTROS.floss.line){
  setStory('doctor','',false,false);
 }
 for(const [id,z]of Object.entries(p.byZone||{})){
  if(z.total&&z.cleaned===z.total&&!notes.has(id)){
   discover(id);
   const zoneWin={
    outer:'正面外侧全亮晶晶啦！转过牙模去查靠舌头的内侧死角吧。',
    inner:'最容易被忽略的舌侧也搞定啦！别忘了后牙凹凸不平的咬合面。',
    chewing:'大磨牙的咬合面深沟刷干净了！再去试试牙刷毛进不去的窄牙缝吧。',
    gaps:'牙缝左右两面牙墙都用 C 形牙线清干净啦！'
   }[id];
   if(zoneWin&&!p.complete)setStory('xiaohe',zoneWin,false);
  }
 }
 if(p.complete){
  $('activityHint').textContent='外侧、舌侧、咬合面和牙缝全部侦查清零！可以转动回看。';
  completed('brush');
  setStory('xiaohe',LAB_COMPLETIONS.brush.line,false);
 }
}
function brushTools(){
 const s=brush.stats();
 $('activityTitle').textContent=s.tool==='floss'?'牙线 C 形贴面清理牙缝':'消灭刷牙盲区大侦查';
 toolbar(s.tool==='floss'?'轻柔入缝 · 左右 C 形贴面':'拖空白转牙模 · 找漏掉的死角',[
  button('牙刷',()=>{brush.setTool('brush');setIntroStory('brush');brushTools();},s.tool==='brush'),
  button('牙线',()=>{brush.setTool('floss');setIntroStory('floss');brushTools();introduce();},s.tool==='floss'),
  button('锁定下一处',nextBrushTarget),
  button('外侧',()=>{brush.setTool('brush');brush.setView('outer');brushTools();}),
  button('舌侧',()=>{brush.setTool('brush');brush.setView('inner');brushTools();}),
  button('咬合面',()=>{brush.setTool('brush');brush.setView('chewing');brushTools();}),
  button('轻刷一小段',()=>brush.strokeSelected()),
  button('重新侦查',()=>{sessionCompleted.delete('brush');brush.reset();setIntroStory('brush');renderJourney();})
 ],'↩ 回到诊室',3);
}
function atlasTools(){
 const st=atlas.stats(),a=st.assembly;
 if(st.exploring){
  $('activityProgress').textContent=st.explorationComplete?'三层结构已复原 ✓':'分别拉开三层，再拖回中央合拢';
  toolbar('拖动各层拆看 · 拖空白转动 · 滚轮缩放',[
   button('重新拆看',()=>{atlas.exploreLayers();setIntroStory('atlas');atlasTools();}),
   button('挑战由内向外拼装',()=>{atlas.startAssembly();setStory('doctor','挑战开始！先从最里面的牙髓放起，再套牙本质，最后盖上坚硬的牙釉质。',false);atlasTools();}),
   button('一键展开对比',()=>atlas.setSpread(1))
  ],'↩ 回到诊室',2);
  return;
 }
 const controls=['enamel','dentin','pulp'].map((id,i)=>button(['牙釉质','牙本质','牙髓'][i],()=>atlas.selectLayer(id)));
 if(a.active&&!a.complete){
  controls.push(
   button('放入中央虚线',()=>{
    const r=atlas.placeSelected();
    if(!r.ok)setStory('doctor',r.reason==='order'?'顺序反啦！先放最核心的牙髓，再套中间的牙本质，最后盖上最外层的牙釉质。':'先点选一层结构，再把它放进中央虚线。',true);
    atlasTools();
   }),
   button('重新拼装',()=>{sessionCompleted.delete('atlas');atlas.startAssembly();atlasTools();renderJourney();})
  );
  $('activityProgress').textContent=`已拼好 ${a.placed.length} / 3 层 · 由内向外`;
  toolbar('拖进虚线轮廓 · 或选层后按“放入中央虚线”',controls,'↩ 回到诊室',3);
 }else{
  controls.push(
   button('展开对比',()=>atlas.setSpread(1)),
   button('合拢观察',()=>atlas.setSpread(0)),
   button('↶',()=>atlas.rotate(-.25)),
   button('↷',()=>atlas.rotate(.25)),
   button('亲手由内向外拼',()=>{sessionCompleted.delete('atlas');atlas.startAssembly();atlasTools();renderJourney();setStory('doctor','从最里面开始：先把感知冷热的牙髓放入中央，再一层层往外包合！',false);})
  );
  $('activityProgress').textContent=a.complete?'三层全部拼合完成 ✓':'牙冠上部三层剖面 · 拖动旋转观察';
  toolbar('拖结构层展开 · 拖空白旋转',[controls[3],controls[4],...controls.slice(0,3),...controls.slice(5)],'↩ 回到诊室',2);
 }
}

function inspect(){
 teacher.leave();world.setMirrorAvailable(true);activity='inspect';state.stage='journey-inspect';
 sync('inspect');world.focus('inspect');
 title('01 / 认识口镜','细看这面口腔小圆镜','圆形镜面、弯颈、细柄连成一件精巧的光学工具。转着看清细节，再去牙模上测反射！');
 $('activityProgress').textContent='';
 toolbar('拆解口镜构造',[
  ...['圆形镜面','弯颈','细柄','看整体'].map((label,i)=>button(label,()=>{world.inspectPart(['head','neck','handle','all'][i]);discover('mirror');})),
  button('↶',()=>world.rotateInspect(-.3)),
  button('↷',()=>world.rotateInspect(.3)),
  button('去牙模上测反射 →',()=>mirror('leaf'))
 ]);
 world.inspectPart('all');showUI();
}
function mirror(target='leaf'){
 world.setMirrorAvailable(!(teacher.isFriendStory&&target==='leaf'));
 activity='mirror';state.stage='journey-mirror-'+target;state.educationTarget=target;
 state.mirrorX=target==='leaf'?.65:-.65;state.paused=false;paused=false;mirrorSince=0;
 sync('mirror');world.focus('mirror');
 title('01 / 口镜光学反射','利用平面镜反射看透视线盲区','滑动口镜，把藏在牙齿背面的练习靶标映进镜面。');
 $('activityProgress').textContent='绿叶 / 蓝星为光学反射练习靶标';
 mirrorTools();showUI();teacher.startMirror();
 if(teacher.isFriendStory)title('01 / 陪小禾破案','靠口镜反射照出牙齿背面的靶标','');
 introduce();
}
function mirrorTools(){
 toolbar('口镜光学实验',[
  button('找绿叶',()=>mirror('leaf'),state.educationTarget==='leaf'),
  button('找蓝星',()=>mirror('star'),state.educationTarget==='star'),
  button('← 向左滑',()=>moveMirror(-.12)),
  button('向右滑 →',()=>moveMirror(.12)),
  button(state.lampOn?'关灯对比':'开灯对比',()=>{state.lampOn=!state.lampOn;playSfx('pick');sync('mirror');mirrorTools();}),
  button('近看口镜构造',inspect)
 ]);
}
function moveMirror(delta){
 if(teacher.active&&teacher.phase==='recognize')teacher.beginTry();
 state.mirrorX=Math.max(-1.1,Math.min(1.1,state.mirrorX+delta));sync('mirror');
 const input=$('tools').querySelector('input');if(input)input.value=state.mirrorX;
}
function interact(id){
 if(mode!=='clinic'||paused)return;
 if(activity==='friend'&&teacher.walkTarget){
  if(id===teacher.walkTarget){teacher.arrive(id);return;}
  say('先跟着地面的金色光点走去当前目标点看看吧！也可以随时点左上角按钮直接走过去。');
  return;
 }
 if(activity)return;
 state.guideTarget=({sofa:'sofa',mirror:'cabinet',cabinet:'cabinet',sink:'cabinet',chair:'home',lamp:'home',doctor:'cabinet'})[id]||'cabinet';
 sync();
 if(id==='mirror'||id==='cabinet'){enter(id==='cabinet'?'cabinet':'tray');return;}
 if(id==='doctor'){
  world.requestDoctorExplanation?.();
  say('林医生：随时欢迎提问！可以去沙发开启主线侦查，也可以直接坐上牙椅、拧开洗手台水龙头或去器械车动手做实验。');
  return;
 }
 activity=id;state.stage='journey-'+id;
 if(id==='sofa'){
  world.setClinicStaging?.({pose:'sofa',doctorSpot:'sofa',sinkOn:false,pov:false,chairAmount:0});
  sync('sofa-stage');world.focus('sofa-stage');playSfx('pick');
  title('01 / 候诊区沙发','先坐在候诊沙发歇一会儿','进入诊室不着急立刻看牙，可以先在候诊区和林医生聊清流程，心里更有底。');
  toolbar('候诊区体验',[
   button('开启第一章 · 诊室探险故事 →',()=>enter('friend')),
   button('起身继续逛诊室',returnRoom)
  ],'↩ 起身逛诊室',2);
 }else if(id==='sink'){
  let waterOn=true;
  world.setClinicStaging?.({pose:'sink',doctorSpot:'sink',sinkOn:true,pov:false,chairAmount:0});
  sync('sink-stage');world.focus('sink-stage');playSfx('water');
  title('01 / 诊室洗手台','看看看牙前的卫生准备','真诊室里，手卫生、防护用品和器械灭菌各有严格流程；刷牙与牙线练习在第二章「保护牙齿」。');
  const buildSink=()=>toolbar('诊室洗手台互动',[
   button(waterOn?'🚰 关掉水龙头':'🚰 打开水龙头',()=>{waterOn=!waterOn;world.setClinicStaging?.({pose:'sink',doctorSpot:'sink',sinkOn:waterOn,pov:false});playSfx(waterOn?'water':'pick');buildSink();},waterOn),
   button('去第二章学刷牙与牙线 →',()=>enter('brush'))
  ],'↩ 返回诊室',2);
  buildSink();
 }else if(id==='chair'){
  let inPov=false;
  world.setClinicStaging?.({pose:'chair',doctorSpot:'chair',sinkOn:false,pov:false,chairAmount:state.chairAmount});
  sync('chair-stage');world.focus('chair-stage');playSfx('pick');
  title('01 / 牙科综合治疗椅','小禾坐上牙椅：亲手控制椅背联动','拖动滑杆看椅背带着小禾平稳后仰，还可以切到躺椅第一视角或随时点「✋ 举手暂停」。');
  const buildChair=()=>toolbar('牙椅实时互动',[
   slider('椅背角度',0,1,.01,state.chairAmount,v=>{if(Math.abs(v-state.chairAmount)>.005)discover('chair');state.chairAmount=v;sync(inPov?'chair-pov':'chair-stage');}),
   button(inPov?'↩ 切回旁边看小禾':'👀 切到小禾躺椅第一视角',()=>{inPov=!inPov;world.setClinicStaging?.({pose:'chair',doctorSpot:'chair',sinkOn:false,pov:inPov,chairAmount:state.chairAmount});playSfx('pick');world.focus(inPov?'chair-pov':'chair-stage');buildChair();},inPov),
   button(state.lampOn?'💡 关闭检查灯':'💡 打开检查灯',()=>{state.lampOn=!state.lampOn;discover('lamp');playSfx('pick');sync(inPov?'chair-pov':'chair-stage');buildChair();},state.lampOn),
   button('平稳坐起',()=>{if(state.chairAmount>.01)discover('chair');state.chairAmount=0;playSfx('pick');sync(inPov?'chair-pov':'chair-stage');buildChair();})
  ],'↩ 走下牙椅',2);
  buildChair();
 }else{
  sync(id);world.focus(id);
  title('01 / 口腔检查灯','看看精准照明怎么帮医生看清','开灯关灯对比一下，也可以微调光线落点。');
  const build=()=>toolbar('口腔检查灯',[
   button(state.lampOn?'关闭检查灯':'打开检查灯',()=>{state.lampOn=!state.lampOn;playSfx('pick');discover('lamp');sync('lamp');build();}),
   slider('调整光照方向',-1.8,1.8,.02,state.lampAim,v=>{state.lampAim=v;sync('lamp');})
  ]);
  build();
 }
 showUI();
}
function setPaused(value){
 const changed=paused!==value;
 paused=value;state.paused=value;
 brush?.setPaused?.(value);atlas?.setPaused?.(value);instruments?.setPaused(value);chapters?.setPaused(value);
 if(value)world.stopWalking();
 else if(mode==='clinic'&&!activity)world.explore(true);
 else if(mode==='clinic'&&activity==='friend'&&teacher.walkTarget)world.startGuidedWalk?.(teacher.walkTarget,'stand');
 if(mode==='clinic')sync(activity==='inspect'?'inspect':activity==='mirror'?'mirror':activity==='friend'?'friend':activity||'room');
 showUI();
 if(value&&!learning?.isOpen()){
  if(changed)playSfx('pause');
  say('✋ 收到你的暂停信号！所有动作已停下。喘口气歇会儿，准备好了点右上角「▶ 继续探索」。',true);
 }else $('caption').hidden=true;
}
function renderNotes(){
 $('journeyRecap').replaceChildren(...CHAPTERS.map(c=>{
  const article=document.createElement('article');article.className='journey-recap';
  const h=document.createElement('h3');h.textContent=c.title;article.append(h);
  for(const a of c.activities){
   const b=document.createElement('button');
   b.textContent=(journey.done.includes(a.id)?'✓ ':'○ ')+a.title;
   b.onclick=()=>{closeSheet('notebook');enter(a.id==='visit'?'friend':a.id);};
   article.append(b);
  }
  return article;
 }));
 const entries=Object.entries(facts).filter(([id])=>notes.has(id));
 $('notes').replaceChildren();
 if(!entries.length){
  const empty=document.createElement('article');empty.className='note pending';
  const h=document.createElement('h3');h.textContent='你的第一条侦探笔记正在路上';
  const p=document.createElement('p');p.textContent='去任意章节动手做完实验，解锁的科学原理会自动收集到这里！';
  empty.append(h,p);$('notes').append(empty);
 }
 for(const[id,[name,text]]of entries){
  const card=document.createElement('article');card.className='note';
  const h=document.createElement('h3');h.textContent=name;
  const p=document.createElement('p');p.textContent=text;
  card.append(h,p);
  if(['leaf','star','inner','outer','chewing','enamel'].includes(id)){
   const action=document.createElement('button');action.className='note-action';
   const clean=['leaf','star','enamel'].includes(id);
   action.textContent=clean?'去清理这个盲区 →':'拆开看看外层护着什么 →';
   action.onclick=async()=>{
    closeSheet('notebook');
    await enter(clean?'brush':'atlas');
    if(clean&&mode==='brush'){brush.setTool('brush');brush.setView(id==='enamel'?'outer':'inner');brushTools();}
    else if(mode==='atlas')atlas.selectLayer('enamel');
   };
   card.append(action);
  }
  $('notes').append(card);
 }
 const list=$('medicalBoundariesList');
 if(list&&!list.children.length){
  list.replaceChildren(...MEDICAL_BOUNDARIES.map(item=>{
   const block=document.createElement('div');block.className='boundary-item';
   const h=document.createElement('h4');h.textContent=item.title;
   const p=document.createElement('p');p.textContent=item.body;
   block.append(h,p);return block;
  }));
 }
}

let pausedBeforeSheet=false;
function openSheet(id){learning?.hide();if($(id).open)return;pausedBeforeSheet=paused;setPaused(true);$('caption').hidden=true;$(id).showModal();}
function closeSheet(id){$(id).close();setPaused(pausedBeforeSheet);}

document.querySelectorAll('[data-chapter]').forEach(b=>b.onclick=()=>chooseChapter(b.dataset.chapter));
$('chapterMenuToggle').onclick=()=>{$('chaptersMenu').hidden=!$('chaptersMenu').hidden;};
document.addEventListener('pointerdown',e=>{if(!$('chaptersMenu').hidden&&!e.target.closest?.('#chapterPath'))$('chaptersMenu').hidden=true;});
$('quality').onchange=e=>world.setQuality?.(e.target.value);
$('resetJourney').onclick=()=>{
 teacher.leave();teacher.endFriendStory();introduced.clear();learningPaused=false;sessionCompleted.clear();coachStory=null;journeyAudio?.resetHistory?.();
 journey={chapter:'visit',done:[]};chapterId='visit';mirrorSeen.clear();saveJourney();
 brush?.reset();atlas?.setPaused(false);atlas?.exploreLayers();instruments?.reset();
 for(const k of ['sealant','space','care','trauma'])chapters?.reset(k);
 renderJourney();closeSheet('preferences');enter('map');
};
function nextBrushTarget(){
 if(paused||!brush)return;
 const st=brush.stats();
 if(st.tool==='brush'&&['outer','inner','chewing'].every(k=>st.byZone[k].cleaned===st.byZone[k].total)&&st.byZone.gaps.cleaned<st.byZone.gaps.total){
  brush.setTool('floss');setIntroStory('floss');
 }else if(st.tool==='floss'&&st.byZone.gaps.cleaned===st.byZone.gaps.total){
  brush.setTool('brush');setIntroStory('brush');
 }
 brush.selectNext();brushTools();introduce();
}
$('findMissed').onclick=nextBrushTarget;
$('journalCount').textContent=notes.size;
document.querySelectorAll('[data-area]').forEach(b=>b.onclick=()=>enter(b.dataset.area));
$('home').onclick=()=>enter('map');
$('back').onclick=()=>returnRoom();
$('interact').onclick=()=>world.interact();
$('orbitLeft').onclick=()=>world.rotateCamera(-.35);
$('orbitRight').onclick=()=>world.rotateCamera(.35);
$('orbitReset').onclick=()=>world.resetCamera();
$('pause').onclick=()=>{if(!learning.isOpen())setPaused(!paused);};
$('journal').onclick=()=>{renderNotes();openSheet('notebook');};
$('closeJournal').onclick=()=>closeSheet('notebook');
$('settings').onclick=()=>openSheet('preferences');
$('closeSettings').onclick=()=>closeSheet('preferences');
for(const id of ['notebook','preferences'])$(id).addEventListener('cancel',e=>{e.preventDefault();closeSheet(id);});
$('clearNotes').onclick=()=>{notes.clear();try{localStorage.removeItem('dental-field-notes-v1');}catch{}$('journalCount').textContent=0;say('侦探笔记已清空，可以重新收集发现。');};
$('reduced').onchange=e=>{state.reduced=e.target.checked;world.setReduced(state.reduced);};
$('light').onchange=e=>world.setLighting(e.target.value);
$('retry').onclick=()=>location.reload();
document.querySelectorAll('[data-move]').forEach(b=>{
 b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);world?.setMove(b.dataset.move,true);};
 b.onpointerup=b.onpointercancel=()=>world?.setMove(b.dataset.move,false);
});
addEventListener('keydown',e=>{
 if(e.defaultPrevented||learning?.isOpen())return;
 if(e.key==='Escape'&&!$('notebook').open&&!$('preferences').open){if(activity)returnRoom();else if(mode!=='map')enter('map');}
});

journeyAudio=createJourneyAudio({
 getPaused:()=>paused&&!$('preferences').open,
 getNarration:()=>{
  const card=$('doctorCompanion');
  if(card&&!card.hidden){
   const fbEl=card.querySelector('.doctor-feedback');
   const fbTxt=fbEl&&!fbEl.hidden?fbEl.textContent?.trim():'';
   if(fbTxt)return {key:mode+'|fb|'+fbTxt,text:fbTxt,friend:card.dataset.speaker?.startsWith('小禾')};
   const text=[card.querySelector('h2')?.textContent,card.querySelector('.doctor-line')?.textContent].filter(Boolean).join('。');
   return {key:mode+'|'+activity+'|'+text,text,friend:card.dataset.speaker?.startsWith('小禾')};
  }
  const coachEl=$('interactionCoach');
  if(coachEl&&!coachEl.hidden){
   const isXiaohe=coachEl.dataset.speaker==='小禾';
   if(coachStory?.text){
    const storyFriend=coachStory.speaker==='xiaohe'||String(coachStory.speaker).startsWith('小禾');
    return {key:mode+'|story|'+coachStory.text,text:coachStory.text,friend:storyFriend,quiet:!!coachStory.quiet};
   }
   const titleTxt=coachEl.querySelector('strong')?.textContent||'';
   const actTxt=coachEl.querySelector('.coach-action')?.textContent||'';
   if(mode==='brush'&&brush?.stats().tool!=='floss')return {key:'brush|idle',text:[titleTxt,actTxt].filter(Boolean).join('。'),friend:isXiaohe,quiet:true};
   const text=[titleTxt,actTxt].filter(Boolean).join('。');
   return {key:mode+'|coach|'+text,text,friend:isXiaohe};
  }
  const guide=rawGuide();
  if(guide){const text=[guide.title,guide.action].filter(Boolean).join('。');return {key:mode+'|'+guide.stage+'|'+text,text};}
  return null;
 }
});

try{
 world=await createWorld($('viewport'),{
  exploration:true,
  progress:p=>{$('loadProgress').value=p*100;},
  onNear:nearChange,
  onInteract:interact,
  onMissionArrive:station=>{if(mode==='clinic'&&activity==='friend'&&!paused)teacher.arrive(station);},
  onMirror:d=>{if(activity==='mirror'&&!paused){mirrorMoved=true;moveMirror(d*.15);}},
  onPick:()=>{}
 });
 $('loading').hidden=true;
 await enter('map');
}catch(error){
 console.error(error);
 $('loadText').textContent='打开遇到了问题：'+error.message;
 $('retry').hidden=false;
}

$('viewport').addEventListener('pointerup',()=>{
 if(!mirrorMoved)return;
 mirrorMoved=false;
 if(activity!=='mirror'||paused||!teacher.allowInput)return;
 requestAnimationFrame(()=>{
  if(activity!=='mirror'||world.getObservedTarget())return;
  const goal=mirrorDemoGoals[state.educationTarget],direction=Number.isFinite(goal)?(state.mirrorX>goal?'向左':'向右'):'左右';
  teacher.correctMirror('镜面还没映出贴纸。按住小圆镜'+direction+'慢慢滑动，眼睛盯住圆镜里的反射影像，不用碰牙模。');
 });
});

setInterval(()=>{
 if(activity!=='mirror'||paused||!teacher.allowScoring||$('notebook').open||$('preferences').open)return;
 const observed=world.getObservedTarget();
 if(observed!==lastObserved){lastObserved=observed;mirrorSince=performance.now();}
 if(observed&&performance.now()-mirrorSince>700){
  discover(observed);mirrorSeen.add(observed);teacher.observe(observed);
  if(!teacher.isFriendStory&&mirrorSeen.has('leaf')&&mirrorSeen.has('star'))completed('mirror');
 }
},180);

window.dentalJourney={
 get audio(){return journeyAudio.stats();},
 get state(){return {mode,activity,paused,notes:[...notes],...state};},
 get journey(){return structuredClone(journey);},
 get instruments(){return instruments?.stats();},
 get chapters(){return chapters?.stats();},
 get diagnostics(){return world?.stats();},
 get brush(){return brush?.stats();},
 get atlas(){return atlas?.stats();}
};
