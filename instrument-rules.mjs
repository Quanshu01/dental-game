export const INSTRUMENTS=[
 {id:'mirror',name:'口镜',purpose:'靠平面镜反射看清被前排牙齿挡住的内侧盲区。想亲自试真实光学反射，点下方「用口镜看另一面」。'},
 {id:'pliers',name:'口腔镊',purpose:'前端两片带纹镊尖专门用来夹持、传递棉球等耗材，绝不是夹牙齿。在教学桌上试着把棉球送到承接碟吧。'},
 {id:'suction',name:'吸唾管',purpose:'靠温和负压吸走口内积聚的唾液和冲洗水——诊室里轻轻的咕噜吸气声就是它在工作。'},
 {id:'syringe',name:'三用喷枪',purpose:'能分别喷水、吹空气或喷气水雾，用来冲洗碎屑和吹干牙面。这里先冲掉牙模上的水溶性紫色练习点，但冲水不能代替刷牙。'},
 {id:'explorer',name:'检查探针',purpose:'供专业医生结合视诊了解牙面细微结构。这里先观察它的弯钩造型，不用尖端戳牙齿。'},
 {id:'curing',name:'光固化灯',purpose:'发出特定蓝光让光敏树脂材料迅速固化变硬。它不是照一下就能修补牙齿，去「窝沟的小雨衣」能看到它的真实本领。'}
];
export const PREPARE=['pliers','syringe','suction'];

export const WORKING_ENDS={mirror:'圆形镜面',pliers:'两片镊尖',suction:'吸唾管口',syringe:'弯曲喷嘴',explorer:'弯钩检查端',curing:'出光口'};
const USES={mirror:'利用镜面反射观察视线盲区',pliers:'夹持和传递棉球等耗材',suction:'靠负压吸走已经积聚的液体',syringe:'提供水流、空气或气水喷雾',explorer:'供专业医生结合视诊了解牙面细节',curing:'用蓝光帮助特定牙科树脂材料固化'};

export function instrumentGoal(state,mode='tray'){
 if(mode==='cabinet'){
  const tool=PREPARE.find(id=>!state.prepared.includes(id));
  return tool
   ?{tool,target:'tray',title:'侦查并备好：'+INSTRUMENTS.find(t=>t.id===tool).name,action:'点选'+INSTRUMENTS.find(t=>t.id===tool).name+'，认清'+WORKING_ENDS[tool]+'的造型，再拖进准备托盘。'}
   :{tool:null,target:null,title:'三件实验装备已备齐 ✓',action:'三件装备已放进准备托盘，快去器械车亲手做实验吧——备好工具还不代表已掌握用途哦！'};
 }
 const rinse={tool:'syringe',target:'model',title:'用三用喷枪冲净紫色练习点',action:'按住三用喷枪，把弯曲喷嘴对准牙模上的紫色练习点并保持按住，水流会冲掉印记；松手立即停水。'};
 const suction={tool:'suction',target:'water',title:'用吸唾管吸走蓝色积水',action:'按住吸唾管，把管口贴近蓝色积水并保持按住，看水滴被负压吸走；松手即停。'};
 if(state.selected==='syringe'&&!state.rinsed)return rinse;
 if(state.selected==='suction'&&!state.rinsed)return {...rinse,title:'桌边现在还是干的，还没有积水',action:'吸唾管专门吸走已有积液。先点选三用喷枪冲洗紫色练习点，等出现蓝色积水后再换吸唾管。'};
 if(state.selected==='suction'&&state.rinsed&&!state.suctioned)return suction;
 if(state.selected!=='pliers'&&state.rinsed&&!state.suctioned)return {...suction,action:'点选吸唾管，把管口贴近蓝色积水保持按住，看水流被吸走；松手就停。'};
 if(state.cotton==='held')return {tool:'pliers',target:'dish',title:'把夹稳的棉球送到承接碟',action:'继续拿稳口腔镊，把镊尖上的棉球拖到承接碟，绿圈亮起后松手放下。'};
 if(state.cotton==='source')return {tool:'pliers',target:'cotton',title:'用口腔镊夹起棉球',action:'点选口腔镊，按住柄部把两片镊尖移到棉球上方，绿圈亮起后松手夹住。'};
 if(!state.rinsed)return {tool:'syringe',target:'model',title:'用三用喷枪冲净紫色练习点',action:'点选三用喷枪，把弯曲喷嘴对准牙模上的紫色练习点并保持按住，水流冲净后松手停水。'};
 if(!state.suctioned)return {tool:'suction',target:'water',title:'用吸唾管吸走蓝色积水',action:'点选吸唾管，把管口贴近蓝色积水并保持按住，感受负压吸水；松手即停。'};
 return {tool:null,target:null,title:'三件器械的配合已全部破解 ✓',action:'你亲手验证了夹持、冲水与负压吸水的分工！可以自由重玩，或进入下一个侦查任务。'};
}

export function instrumentFeedback(state,id,target,mode='tray',reason='task'){
 const tool=INSTRUMENTS.find(t=>t.id===id),goal=instrumentGoal(state,mode);
 if(!tool)return goal.title+'。'+goal.action;
 const intro=tool.name+'用来'+USES[id]+'。';
 if(mode==='cabinet'){
  if(state.prepared.includes(id))return tool.name+'已经在准备托盘里待命了，再看看其他器械的前端构造吧。';
  if(!PREPARE.includes(id))return intro+'今天实验托盘只需备齐夹棉、冲水和吸水三件搭档。可以先转着看清细节，再挑口腔镊。';
  return intro+'亮圈标出的就是它的'+WORKING_ENDS[id]+'。把它拖进下方托盘松手；稍后到器械车亲手验证用法。';
 }
 if(id==='suction'&&!state.rinsed)return '吸唾管用来靠负压吸走液体，不过现在桌边还没有冲洗积水。先选三用喷枪冲掉紫点，出现蓝色积水后再请吸唾管出场。';
 if(id==='pliers'&&target==='dish'&&state.cotton==='source')return '口腔镊还没有夹住棉球，空镊子没法传递耗材。先把两片镊尖移到棉球上方，绿圈亮起松手夹住，再送到碟子里。';
 if((id==='pliers'&&state.cotton==='dish')||(id==='syringe'&&state.rinsed)||(id==='suction'&&state.suctioned))return tool.name+'这一步已经完成啦！'+goal.action;
 const expected={cotton:'pliers',dish:'pliers',model:'syringe',water:'suction'}[target];
 if(expected&&expected!==id){
  const targetAction={
   cotton:'夹棉球要靠口腔镊的两片镊尖。点选口腔镊，把镊尖移到棉球上方。',
   dish:state.cotton==='held'?'送棉球需要拿稳口腔镊。换回口腔镊，把夹住的棉球移到承接碟。':'承接碟是专门放棉球的。先选口腔镊把棉球夹起来再送过去。',
   model:state.rinsed?'牙模上的紫点已经冲干净啦。换吸唾管，把管口移到蓝色积水处。':'冲掉紫色练习点需要三用喷枪的水流。选三用喷枪，把弯曲喷嘴对准紫点。',
   water:state.rinsed?'这滩蓝色积水正好交给吸唾管！选吸唾管，把管口贴近水滴。':'这里现在还没有积水。先选三用喷枪冲掉紫色练习点看看。'
  }[target];
  return intro+targetAction;
 }
 if(['mirror','explorer','curing'].includes(id))return intro+(id==='mirror'?'想看真实平面镜反射，点下方「用口镜看另一面」。':id==='explorer'?'可以拖空白处转着观察它的细长弯钩，不用尖端戳牙。':'这张桌没有光敏材料；去第二章「窝沟的小雨衣」能亲眼看它固化材料！');
 if(reason==='aligned')return WORKING_ENDS[id]+'的朝向还不太对：要让前端工作端对准目标，不能拿柄部去碰。按住柄部再微调靠近试试。';
 if(reason==='contact')return WORKING_ENDS[id]+'还没贴近'+({cotton:'棉球',dish:'承接碟',model:'紫色练习点',water:'蓝色积水',tray:'准备托盘'}[target]||'目标')+'。按住柄部继续拖近，等圆圈变绿再松手。';
 return intro+goal.action;
}

export function initialInstrumentState(){return {prepared:[],seen:[],selected:null,cotton:'source',rinsed:false,suctioned:false};}

export function instrumentStep(state,id,target,mode='tray'){
 const s={...state,prepared:[...state.prepared],seen:[...state.seen]};let feedback='',changed=false;
 if(!INSTRUMENTS.some(t=>t.id===id))return {state:s,changed,feedback:instrumentFeedback(s,id,target,mode)};
 s.selected=id;if(!s.seen.includes(id))s.seen.push(id);
 if(mode==='cabinet'){
  if(target==='tray'&&PREPARE.includes(id)){
   if(!s.prepared.includes(id)){s.prepared.push(id);changed=true;}
   feedback=INSTRUMENTS.find(t=>t.id===id).name+'已放进托盘！'+instrumentGoal(s,'cabinet').action;
  }else feedback=instrumentFeedback(s,id,target,mode);
 }else if(id==='pliers'&&target==='cotton'&&s.cotton==='source'){
  s.cotton='held';changed=true;feedback='夹稳棉球了！顺手把它稳稳送到承接碟里吧。';
 }else if(id==='pliers'&&target==='dish'&&s.cotton==='held'){
  s.cotton='dish';changed=true;feedback='棉球稳稳送达！口腔镊的职责就是精准夹持和传递耗材。';
 }else if(id==='syringe'&&target==='model'&&!s.rinsed){
  s.rinsed=true;changed=true;feedback='紫色练习点被水流冲净了，桌边留下了一滩蓝色积水——冲水方便清洁碎屑，但不能代替每天刷牙哦。';
 }else if(id==='suction'&&target==='water'&&s.rinsed&&!s.suctioned){
  s.suctioned=true;changed=true;feedback='蓝色积水被吸唾管一扫而空！喷枪送水、吸管带走积水，这就是它俩在诊室的默契配合。';
 }else feedback=instrumentFeedback(s,id,target,mode);
 return {state:s,changed,feedback};
}

export function instrumentSummary(s,mode){const completed=mode==='cabinet'?s.prepared.length:Number(s.cotton==='dish')+Number(s.rinsed)+Number(s.suctioned);return {completed,total:3,complete:completed===3,scope:mode==='cabinet'?'recognition-and-preparation':'observed-functions'};}

/** A drop is valid only when the actual working end reaches the intended surface. */
export function instrumentContact({tool,target,tip,point,mode='tray',axisAlignment=1}){
 const allowed=mode==='cabinet'?target==='tray'&&PREPARE.includes(tool):({cotton:'pliers',dish:'pliers',model:'syringe',water:'suction'}[target]===tool);
 if(!tip||!point)return {allowed,near:false,valid:false,distance:Infinity};
 const distance=Math.hypot(tip.x-point.x,tip.y-point.y,tip.z-point.z),radius=target==='water'?.34:target==='tray'?.40:.25;
 const near=mode==='cabinet'?Math.abs(tip.x)<=2.55&&Math.abs(tip.z-1.55)<=.62:distance<=radius,aligned=mode==='cabinet'||axisAlignment>=.45;
 return {allowed,near,aligned,valid:allowed&&near&&aligned,distance};
}
