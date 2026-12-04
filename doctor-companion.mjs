/** Short, situated character guidance: no modal, focus trap, or implied clinical training. */
export function createDoctorCompanion({onAction=()=>{}}={}){
 const styleId='doctor-companion-styles';let ownedStyle=null;
 if(!document.getElementById(styleId)){ownedStyle=document.createElement('link');ownedStyle.id=styleId;ownedStyle.rel='stylesheet';ownedStyle.href=new URL('./doctor-companion.css',import.meta.url).href;document.head.append(ownedStyle);}
 const root=document.createElement('section');root.id='doctorCompanion';root.hidden=true;root.setAttribute('aria-label','角色陪伴引导');
 root.innerHTML='<div class="doctor-avatar" aria-hidden="true">林</div><div class="doctor-companion-body"><div class="doctor-companion-meta"><span class="doctor-speaker">林医生 · 儿牙医生</span><span class="doctor-phase"></span><span class="doctor-progress"></span></div><div class="doctor-companion-copy" aria-live="polite" aria-atomic="true"><h2></h2><p class="doctor-line"></p><p class="doctor-feedback" hidden></p></div><div class="doctor-actions"></div></div>';
 document.body.append(root);
 const phaseNode=root.querySelector('.doctor-phase'),progressNode=root.querySelector('.doctor-progress'),titleNode=root.querySelector('h2'),lineNode=root.querySelector('.doctor-line'),feedbackNode=root.querySelector('.doctor-feedback'),actionsNode=root.querySelector('.doctor-actions');
 let disposed=false,currentActions=new Map();
 const phaseNames={
  welcome:'初次见面',
  'doctor-greet':'看牙约定',
  'tour-room':'认识诊室',
  'walk-chair':'诊室带路',
  'walk-sink':'诊室带路',
  'walk-cart':'诊室带路',
  'tour-chair':'牙科椅原理',
  'tour-move':'体验放低',
  'tour-sink':'卫生准备',
  'tour-stop-test':'举手暂停暗号',
  'tour-lamp':'检查灯对比',
  interests:'侦查任务板',
  direct:'发现盲区',
  return:'分享发现',
  question:'发现问题',
  recognize:'认识原理',
  recognition:'认识原理',
  identify:'认识原理',
  intro:'认识原理',
  demo:'林医生示范',
  demonstration:'林医生示范',
  try:'轮到你试',
  practice:'轮到你试',
  result:'侦查结果',
  success:'侦查结果',
  complete:'侦探通关',
  choice:'挑一件揭秘'
 };
 function text(node,value){const next=value==null?'':String(value);if(node.textContent!==next)node.textContent=next;}
 function show(value={}){
  if(disposed)return;
  const {phase='',title='',line='',feedback='',progress='',actions=[],speaker='林医生 · 儿牙医生',avatar='林'}=value;
  text(root.querySelector('.doctor-speaker'),speaker);
  text(root.querySelector('.doctor-avatar'),avatar);
  root.dataset.speaker=speaker;
  root.setAttribute('aria-label',speaker+'的引导');
  root.hidden=false;
  document.body.classList.add('doctor-guided');
  root.dataset.phase=phase;
  text(phaseNode,phaseNames[phase]||phase);phaseNode.hidden=!phase;
  text(progressNode,progress);progressNode.hidden=!progress;
  text(titleNode,title);titleNode.hidden=!title;
  text(lineNode,line);lineNode.hidden=!line;
  text(feedbackNode,feedback);feedbackNode.hidden=!feedback;
  const list=Array.isArray(actions)?actions.slice(0,3):[],ids=new Set(list.map(a=>String(a.id)));
  for(const [id,b]of currentActions)if(!ids.has(id)){b.remove();currentActions.delete(id);}
  for(const [index,a]of list.entries()){
   const id=String(a.id);let b=currentActions.get(id);
   if(!b){b=document.createElement('button');b.type='button';b.dataset.action=id;b.onclick=()=>{if(!disposed&&!root.hidden&&!b.disabled)onAction(id);};currentActions.set(id,b);}
   text(b,a.label||id);b.disabled=!!a.disabled;b.classList.toggle('secondary',!!a.secondary);
   if(actionsNode.children[index]!==b)actionsNode.insertBefore(b,actionsNode.children[index]||null);
  }
  actionsNode.hidden=!list.length;
 }
 function hide(){if(disposed)return;root.hidden=true;document.body.classList.remove('doctor-guided');}
 return {show,hide,isVisible:()=>!disposed&&!root.hidden,dispose(){if(disposed)return;hide();disposed=true;root.remove();ownedStyle?.remove();currentActions.clear();}};
}
