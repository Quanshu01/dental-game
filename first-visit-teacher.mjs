import {createDoctorCompanion} from './doctor-companion.mjs';

const TOPICS={
 pliers:{
  title:'口腔镊：专门夹持和传递耗材',
  name:'口腔镊',
  intro:'这件叫「口腔镊」，前端两片细尖带防滑细纹。它用来夹取棉球、棉卷等耗材，绝不是用来夹牙齿的。先看示范，或者直接上手试试把棉球递进碟子！',
  try:'按住口腔镊柄部，把亮圈处的两片镊尖移到棉球上方，绿圈亮起松手夹住，再稳稳送到承接碟。',
  result:'干净利落！棉球稳稳送进了承接碟。下次在诊室看到细长的小镊子，你就知道它只是在传递棉球等材料。'
 },
 syringe:{
  title:'三用喷枪：水、空气、气水雾三合一',
  name:'三用喷枪',
  intro:'这支叫「三用喷枪」，能喷水、吹空气，或者喷出气水雾——真诊室里碰到牙齿会凉凉的，用来冲走碎屑或吹干牙面。咱们在牙模上试试冲水！',
  try:'按住三用喷枪，把弯曲喷嘴对准紫色显色点并保持按住，水流会冲掉印记；一松手或移开就停水。',
  result:'紫色显色点被冲掉了，不过桌边留下了一滩蓝色积水！真诊室里冲完水可不用怕呛到，马上该请哪位搭档出场？'
 },
 suction:{
  title:'吸唾管：温和的“负压小吸尘器”',
  name:'吸唾管',
  intro:'这根圆口细管叫「吸唾管」，靠温和的负压吸走口水和冲洗水。真诊室里它发出的轻柔咕噜声，正是它在帮嘴巴保持干爽舒适的信号！',
  try:'按住吸唾管，把前端管口贴近蓝色积水并保持按住，听听声音、看水滴被吸进管口；松手就会停下。',
  result:'蓝色积水吸得一干二净！三用喷枪负责冲净，吸唾管紧跟着负压吸水——它俩在诊室里总是默契搭档。'
 }
};

export function createFirstVisitTeacher({
 getLab,
 getPaused,
 enter,
 mirrorDemo,
 cancelMirrorDemo,
 getMirrorTarget,
 onTour=()=>{},
 onLook=()=>{},
 onRevealMirror=()=>{},
 onFriendComplete=()=>{},
 onResponse=()=>{},
 onSfx=()=>{}
}){
 let active=false,kind='',phase='choice',topic=null,feedback='',lastFeedback='',demoSeen=false,observed=null,session=0,friendStory=false,storySeen=new Set(),looked=false,mood='curious',lampToggled=false,povMode=false,waterOn=false;
 const card=createDoctorCompanion({onAction:act});

 const WALK_TARGETS={'walk-chair':'chair','walk-sink':'sink','walk-cart':'mirror'};
 function walkTarget(){return active&&kind==='friend'?WALK_TARGETS[phase]||null:null;}
 function done(s,id){return id==='pliers'?s.cotton==='dish':id==='syringe'?s.rinsed:s.suctioned;}
 function setPhase(value){phase=value;feedback='';lastFeedback=getLab()?.stats().feedback||'';render();}
 function mirrorDone(){return storySeen.has('leaf')&&storySeen.has('star');}
 function workshopDone(s){return !!(s?.rinsed&&s?.suctioned&&s?.cotton==='dish');}

 function render(){
  if(!active)return;
  const watching=phase==='demo'||phase==='choice';
  document.body.classList.toggle('teaching-watching',watching);
  const s=getLab()?.stats()||{};
  let data={
   speaker:'林医生 · 儿牙医生',
   avatar:'林',
   phase,
   progress:friendStory?'01 诊室侦查 · 陪小禾破解未知':'先了解原理 → 亲手在牙模试',
   actions:[]
  };

  if(kind==='workshop'){
   const water=s.rinsed&&!s.suctioned,complete=workshopDone(s);
   const doneCount=Number(s.cotton==='dish')+Number(s.rinsed)+Number(s.suctioned);
   const action=s.selected==='pliers'
    ?(s.cotton==='held'
      ?'夹稳啦！继续拖住口腔镊，把棉球送到承接碟，绿圈亮起后松手放下。'
      :'口腔镊专门夹棉球，不夹牙齿。拖住镊柄把两片镊尖移到棉球，绿圈亮起后松手夹起。')
    :s.selected==='suction'
     ?(s.rinsed
       ?'把吸唾管口贴近蓝色积水并保持按住，感受负压把水滴吸走；一松手就会停止。'
       :'吸唾管专门吸走已有积液。桌边现在还是干的，先点「三用喷枪」冲掉紫点看看！')
     :'按住三用喷枪把弯曲喷嘴移到紫色显色点，保持按住就会喷水冲洗，松手立刻停水。';
   data={
    ...data,
    speaker:complete?'小禾 · 探险搭档':'林医生 · 儿牙医生',
    avatar:complete?'禾':'林',
    phase:complete?'result':'try',
    progress:`器械搭档实验 · ${doneCount}/3 完成`,
    title:complete
     ?'三件器械的配合，全被我们破解啦！'
     :s.demonstrating
      ?'仔细看工作端怎么接触目标'
      :water
       ?'水冲干净了，怎么把蓝色积水带走？'
       :s.cotton==='held'
        ?'棉球夹住了，送到承接碟里吧'
        :s.selected==='suction'
         ?'轮到吸唾管：用负压带走积水'
         :s.selected==='pliers'
          ?'轮到口腔镊：用镊尖传递棉球'
          :'轮到三用喷枪：控制水流冲净显色点',
    line:complete
     ?'原来口腔镊递棉球、三用喷枪冲水吹气、吸唾管用负压吸干积水——下次在诊室听到滋滋和咕噜声，我完全知道医生正在做什么了！'
     :s.demonstrating
      ?(s.guide?.action||'先看器械前端怎样工作，示范不会代替你的操作，看完就轮到你试。')
      :action,
    feedback:/还没|朝向|需要|没有|空镊/.test(s.feedback||'')?s.feedback:'',
    actions:complete
     ?[{id:'workshop-finish',label:'回去和小禾总结收获 ✓'},{id:'mirror',label:mirrorDone()?'再玩一次口镜反射':'顺便揭秘口镜反射',secondary:true}]
     :[{id:'workshop-demo',label:'看林医生示范当前工具',secondary:true},{id:'back-interests',label:'先回诊室看看',secondary:true}]
   };
  }else if(kind==='friend'){
   if(phase==='welcome'){
    data={
     ...data,
     speaker:'小禾 · 探险搭档',
     avatar:'禾',
     progress:'第 1 站 · 候诊沙发初遇',
     title:'第一次进牙科诊室，先坐在沙发上聊聊？',
     line:'说实话，我刚进门坐在沙发上也有点打鼓——主要是不知道大椅子会不会突然倒下去，那些亮晶晶的工具又是干嘛的。咱们一起把诊室摸清，把未知变成已知就不怕了！',
     actions:[
      {id:'mood-nervous',label:'我也有点紧张，先认识诊室'},
      {id:'mood-curious',label:'我很好奇！请林医生带路'},
      {id:'roam',label:'先自己在房间逛逛',secondary:true}
     ]
    };
   }else if(phase==='doctor-greet'){
    data={
     ...data,
     progress:'第 2 站 · 诊室安全约定',
     title:'欢迎两位小侦探，我是林医生',
     line:mood==='nervous'
      ?'进陌生诊室有点紧张太正常了，很多人第一次来都这样。今天咱们先不急着看牙，把诊室里的设备逐个看明白；任何时候想休息或提问，直接点右上角「✋ 举手暂停」，小禾就会举起左手，我立刻停下来等你！'
      :'带着好奇心来探索最棒了！今天诊室里的牙椅、洗手台和器械都能亲眼看懂、亲手试。右上角「✋ 举手暂停」全程有效，任何时候想歇两秒都可以！',
     actions:[
      {id:'walk-chair',label:'起身走去蓝色牙科椅 →'},
      {id:'walk-cart',label:'直接走去器械车',secondary:true}
     ]
    };
   }else if(phase==='walk-chair'){
    data={
     ...data,
     speaker:'林医生 · 诊室带路',
     avatar:'林',
     progress:'第 3 站 · 自己走到牙科椅',
     title:'跟着地面光点，走去蓝色牙科椅吧！',
     line:'用 WASD 走动，或者直接点击地板 / 蓝色牙椅让小禾一步步走过去——我先在牙椅旁等你！',
     actions:[
      {id:'auto-walk',label:'让小禾自己走过去 ↗'},
      {id:'tour-chair',label:'直接到达牙椅',secondary:true}
     ]
    };
   }else if(phase==='tour-chair'){
    data={
     ...data,
     progress:'第 3 站 · 坐上牙科综合治疗椅',
     title:'小禾坐稳啦：为什么看牙要仰躺？',
     line:'小禾已经坐上蓝色牙椅啦！椅背和头枕会平稳联动，慢慢放低后脖子不用费力仰着，我也能清楚看清后排牙齿。每次移动前我都会提前告知——准备好了就一起把椅背放低吧！',
     actions:[
      {id:'tour-move',label:'准备好了，平稳放低椅背'},
      {id:'walk-sink',label:'起身走去洗手台看看',secondary:true}
     ]
    };
   }else if(phase==='tour-move'){
    data={
     ...data,
     speaker:povMode?'小禾 · 躺椅第一视角':'林医生 · 儿牙医生',
     avatar:povMode?'禾':'林',
     progress:povMode?'第 3 站 · 换位体验：躺在牙椅上看诊室':'第 3 站 · 牙椅放低与头顶检查灯',
     title:povMode?'原来躺在牙椅上，看到的是这样的画面！':'椅背正带着小禾平稳后仰',
     line:povMode
      ?'抬头刚好能看见林医生温柔站在一旁，还有头顶的暖色检查灯——一点也不吓人，也没有突然失重的感觉！你可以开关检查灯感受明暗，想停随时点右上角「✋ 举手暂停」。'
      :'你看，椅背降落得很稳很慢，小禾的双腿稳稳搁在椅垫上。点下方可以切进小禾的第一视角亲自感受，或者开关头顶检查灯看看“精准打光”的效果！',
     actions:[
      {id:'tour-pov',label:povMode?'↩ 切回旁边看小禾':'👀 切到小禾躺椅第一视角'},
      {id:'tour-light',label:lampToggled?'💡 切换头顶检查灯':'💡 打开检查灯看看明暗',secondary:true},
      {id:'walk-sink',label:'起身走去洗手台看看 →',secondary:!povMode&&!lampToggled}
     ]
    };
   }else if(phase==='walk-sink'){
    data={
     ...data,
     speaker:'林医生 · 诊室带路',
     avatar:'林',
     progress:'第 4 站 · 自己走到洗手台',
     title:'跟着光点走去绿色洗手台吧！',
     line:'用 WASD 或直接点击旁边的绿色洗手台让小禾走过去，看看每次检查前这里在做哪些卫生准备。',
     actions:[
      {id:'auto-walk',label:'让小禾自己走过去 ↗'},
      {id:'tour-sink',label:'直接到达洗手台',secondary:true}
     ]
    };
   }else if(phase==='tour-sink'){
    data={
     ...data,
     progress:'第 4 站 · 洗手台与卫生准备',
     title:'每次检查前，洗手台都在做什么准备？',
     line:waterOn
      ?'清澈的水流下来啦！真诊室里，医生在每次检查前都会严格洗手、戴好手套，器械也会规范灭菌——干净卫生，是安心看牙的第一步。'
      :'看牙前可不只是准备牙椅哦！打开洗手台的水龙头试试看——真诊室里的手卫生、防护用品和器械灭菌各有严格流程，咱们听听水流声再进器械站吧！',
     actions:[
      {id:'tour-water',label:waterOn?'🚰 关掉水龙头省水':'🚰 打开水龙头试试',secondary:waterOn},
      {id:'walk-cart',label:'诊室摸清了！走去器械车 →',secondary:!waterOn}
     ]
    };
   }else if(phase==='walk-cart'){
    data={
     ...data,
     speaker:'小禾 · 探险搭档',
     avatar:'禾',
     progress:'第 5 站 · 走去器械侦查车',
     title:'穿过诊室，走去带亮光的器械车吧！',
     line:'用 WASD 或点击那台放着教学牙模和圆镜的小推车走过去，我们马上亲手拆解器械原理！',
     actions:[
      {id:'auto-walk',label:'让小禾自己走过去 ↗'},
      {id:'interests',label:'直接到达器械车',secondary:true}
     ]
    };
   }else if(phase==='interests'){
    data={
     ...data,
     speaker:'小禾 · 探险搭档',
     avatar:'禾',
     progress:'侦查任务板 · 自由选顺序',
     title:'诊室环境摸清了，先拆解哪组器械？',
     line:'桌上有两组最有意思的装备：能靠光学反射看穿背面盲区的「口镜」，还有分工合作的「三件器械搭档」。你想先试哪个？',
     actions:[
      {id:'interest-workshop',label:workshopDone(s)?'✓ 三件器械搭档（再玩一次）':'三件器械搭档（夹棉·冲水·吸水）'},
      {id:'interest-mirror',label:mirrorDone()?'✓ 口镜光学反射（再玩一次）':'口镜反射实验（照出背面靶标）'},
      {id:'roam',label:'在诊室自由走走',secondary:true}
     ]
    };
   }else if(phase==='return'){
    data={
     ...data,
     speaker:'小禾 · 探险搭档',
     avatar:'禾',
     progress:'口镜盲区已破解 ✓',
     title:'哇，原来口镜是靠平面镜反射看背面的！',
     line:'牙齿根本不用转，移动小圆镜的角度，藏在内侧的图案就自己现身了！接下来我们去器械车试试喷枪、吸唾管和口腔镊怎么打配合吧？',
     actions:[
      {id:'interest-workshop',label:'去试三件器械搭档 →'},
      {id:'revisit',label:'再玩一次口镜',secondary:true}
     ]
    };
   }else if(phase==='complete'){
    data={
     ...data,
     speaker:'小禾 · 探险搭档',
     avatar:'禾',
     progress:'第一章 · 诊室小侦探通关 ✓',
     title:'心里彻底有底了！看牙原来没那么神秘',
     line:'我知道牙椅会平稳放低、有疑问能直接问林医生、想停随时举左手；连喷枪、吸唾管和口镜的原理都摸清了！下一章咱们去查查“天天刷牙怎么还有死角”吧？',
     actions:[
      {id:'protect',label:'下一章：保护牙齿（刷牙与窝沟封闭）→'},
      {id:mirrorDone()?'roam':'interest-mirror',label:mirrorDone()?'在诊室自由逛逛':'顺便体验口镜反射',secondary:true},
      {id:'tools',label:'再玩器械实验室',secondary:true}
     ]
    };
   }
  }else if(kind==='mirror'){
   const star=getMirrorTarget()==='star';
   if(phase==='direct'){
    data={
     ...data,
     speaker:'小禾 · 探险搭档',
     avatar:'禾',
     progress:'光学盲区侦查',
     title:'从正面看，牙齿内侧被挡住了！',
     line:looked
      ?'左右歪头都试过了，前排牙齿还是把靠舌头那一面挡得严严实实。看来得请林医生拿出光学小工具来帮忙！'
      :'林医生在牙模靠舌头的内侧贴了观察靶标。咱们先靠左、靠右直接瞄一眼，看能不能不靠工具看见它？',
     actions:[
      {id:'look-left',label:'靠左瞄一眼'},
      {id:'look-right',label:'靠右瞄一眼'},
      {id:'ask-doctor',label:'请林医生借口镜'}
     ]
    };
   }else if(phase==='recognize'){
    data={
     ...data,
     progress:'认识口镜 · 平面镜反射',
     title:'口镜怎么帮眼睛“拐弯”看背面？',
     line:'这面细柄小圆镜叫「口镜」，靠镜面把光线折射过来，不挪牙模也能看清被遮挡的内侧牙面。你可以直接上手滑一滑，也可以先看我示范！',
     actions:[
      {id:'try-now',label:'直接自己找绿叶'},
      {id:'demo',label:'先看林医生示范',secondary:true},
      {id:friendStory?'friend-return-early':'choose',label:friendStory?'回任务板':'换个工具',secondary:true}
     ]
    };
   }else if(phase==='demo'){
    data={
     ...data,
     progress:'观察反射角度变化',
     title:'盯住圆形镜面，别只看镜柄',
     line:'林医生正在缓慢滑动口镜。留意镜面移动到哪个位置时，内侧的绿叶靶标会完整映出来——这次演示不计入你的发现，看完马上轮到你！'
    };
   }else if(phase==='try'){
    data={
     ...data,
     progress:star?'挑战 2/2 · 切换另一侧角度':'挑战 1/2 · 找出镜中绿叶',
     title:star?'目标换到另一侧了：找出镜中蓝星':'轮到你：滑动口镜映出绿叶',
     line:'按住小圆镜左右慢慢滑，盯紧镜面里的反射影像。让贴纸完整出现在圆镜里稍停片刻，发现就会自动记录！',
     feedback,
     actions:[
      {id:'demo',label:'看林医生示范',secondary:true},
      {id:friendStory?'friend-return-early':'choose',label:friendStory?'回任务板':'换个实验',secondary:true}
     ]
    };
   }else if(phase==='result'){
    data={
     ...data,
     speaker:friendStory?'小禾 · 探险搭档':'林医生 · 儿牙医生',
     avatar:friendStory?'禾':'林',
     progress:star?'两侧盲区都破案了 ✓':'第 1 处发现 ✓',
     title:star?'两边靶标都照出来了！':'镜子里映出绿叶啦！',
     line:star
      ?'太酷了！牙模纹丝不动，只要调整口镜的位置和角度，左右内侧盲区就能一览无余。医生检查时轻轻挪动小圆镜，用的就是这个原理！'
      :'你没碰牙模，只靠改变口镜位置就看见了背面的绿叶。现在靶标换到另一侧了，自己调角度把蓝星也找出来吧！',
     actions:star
      ?[{id:friendStory?'tell-friend':'finish',label:friendStory?'回去和小禾分享发现':'打开我的发现册'},{id:friendStory?'interest-workshop':'choose',label:friendStory?'去试三件器械搭档':'去试别的器械',secondary:true}]
      :[{id:'star',label:'换另一侧，自己找蓝星 →'},{id:friendStory?'friend-return-early':'choose',label:friendStory?'先歇会儿':'换个实验',secondary:true}]
    };
   }
  }else if(phase==='choice'){
   data={
    ...data,
    progress:'器械原理实验室',
    title:'桌上的牙科器械，想先破解哪一件？',
    line:'弄懂每件工具的科学原理和声音来源，进诊室心里就有谱了。挑一个最让你好奇的问题，在教学牙模上亲手试！',
    actions:[
     {id:'pliers',label:done(s,'pliers')?'✓ 口腔镊 · 夹持棉球':'口腔镊：怎么夹起棉球？'},
     {id:s.rinsed?'suction':'syringe',label:s.suctioned?'✓ 喷枪＋吸唾管配合':s.rinsed?'吸唾管：留下的水去哪？':'三用喷枪：冲水怎么停？'},
     {id:'mirror',label:'口镜：怎么照出牙齿背面？',secondary:true}
    ]
   };
  }else{
   const t=TOPICS[topic];if(!t)return;
   if(phase==='recognize'){
    data={
     ...data,
     title:t.title,
     line:t.intro,
     actions:[
      {id:'try-now',label:'直接上手试一试'},
      {id:'demo',label:'先看林医生示范',secondary:true},
      {id:'choose',label:'换个器械',secondary:true}
     ]
    };
   }else if(phase==='demo'){
    data={
     ...data,
     title:'林医生示范 · '+t.name,
     line:s.guide?.action||'先看工作端如何精准接触目标、带来什么变化，看完就轮到你亲手操作。'
    };
   }else if(phase==='try'){
    data={
     ...data,
     title:s.cotton==='held'&&topic==='pliers'?'棉球已经夹住，送去承接碟吧':'轮到你 · '+t.name,
     line:topic==='pliers'&&s.cotton==='held'?'稳住口腔镊，把镊尖夹着的棉球拖到承接碟上方，绿圈亮起就松手。':t.try,
     feedback,
     actions:[
      {id:'demo',label:'看林医生示范',secondary:true},
      {id:'choose',label:'换个器械',secondary:true}
     ]
    };
   }else if(phase==='result'){
    data={
     ...data,
     speaker:topic==='syringe'?'林医生 · 儿牙医生':'小禾 · 探险搭档',
     avatar:topic==='syringe'?'林':'禾',
     title:topic==='syringe'?'水冲净了，桌边的积水交给谁？':'这件器械的原理搞懂啦！',
     line:topic==='syringe'?'紫点被冲掉了，桌边留下了一滩蓝色积水。要想把积水带走，下一步该选哪件工具？':t.result,
     feedback,
     actions:topic==='syringe'
      ?[{id:'suction',label:'换吸唾管把水吸走 →'},{id:'more-water',label:'再多喷点水试试',secondary:true}]
      :[{id:'choose',label:'继续破解下一件器械'},{id:'mirror',label:'去试口镜反射',secondary:true}]
    };
   }
  }

  if(kind==='tray'&&phase==='try'&&s.selected&&s.selected!==topic){
   const names={mirror:'口镜',pliers:'口腔镊',syringe:'三用喷枪',suction:'吸唾管',explorer:'检查探针',curing:'光固化灯'};
   const uses={mirror:'利用镜面反射观察盲区',pliers:'夹持和传递棉球等耗材',syringe:'提供水流、空气或气水雾',suction:'靠负压吸走积液',explorer:'供专业医生精细检查牙面',curing:'用蓝光固化特定牙科树脂材料'};
   const needs={pliers:'夹起并传递棉球',syringe:'冲洗紫色显色点',suction:'吸走留下的蓝色积水'};
   data.feedback=`你现在拿起的是${names[s.selected]}，它负责${uses[s.selected]}。眼下想${needs[topic]}，需要换回${TOPICS[topic].name}；或者也可以直接换个实验题。`;
   data.title='现在手里拿的是'+names[s.selected];
   data.line='当前侦查任务：'+TOPICS[topic].title;
   data.actions=[{id:'return-tool',label:'换回'+TOPICS[topic].name},{id:'choose',label:'我想换个器械',secondary:true}];
  }
  if(kind==='tray'&&phase==='result'&&workshopDone(s)){
   data.actions=[{id:'workshop-finish',label:'回去和小禾总结收获 ✓'},{id:'choose',label:'留在桌面继续玩',secondary:true}];
  }
  card.show(data);
 }

 async function act(id){
  if(!active||getPaused())return;
  if(id==='mood-nervous'||id==='mood-curious'){
   mood=id==='mood-nervous'?'nervous':'curious';
   onTour('sofa');
   setPhase('doctor-greet');
   return;
  }
  if(id==='with-friend'){await enter('friend-workshop');return;}
  if(id==='back-interests'){await enter('friend-interests');return;}
  if(id==='auto-walk'){
   const target=walkTarget();
   if(target)onTour('auto-walk:'+target);
   return;
  }
  if(WALK_TARGETS[id]){
   povMode=false;waterOn=false;
   setPhase(id);
   onTour(id);
   return;
  }
  if(id==='tour-pov'){
   povMode=!povMode;
   onTour(povMode?'pov-on':'pov-off');
   render();
   return;
  }
  if(id==='tour-water'){
   waterOn=!waterOn;
   onTour(waterOn?'water-on':'water-off');
   render();
   return;
  }
  if(id.startsWith('tour-')){
   if(id==='tour-light')lampToggled=true;
   if(id==='tour-chair'){povMode=false;}
   if(id==='tour-sink'){povMode=false;waterOn=false;}
   if(id!=='tour-light')setPhase(id);
   onTour(id.slice(5));
   if(id==='tour-light')render();
   return;
  }
  if(id==='interests'){povMode=false;waterOn=false;setPhase('interests');onTour('interests');return;}
  if(id==='interest-workshop'){await enter('friend-workshop');return;}
  if(id==='interest-mirror'){await enter('friend-model');return;}
  if(id.startsWith('interest-')){const choice=id.slice(9);await enter(choice==='mirror'?'friend-model':'intro-'+choice);return;}
  if(id==='try-now'){setPhase('try');return;}
  if(id.startsWith('take-')){getLab().teach(id.slice(5));return;}
  if(id==='workshop-demo'){getLab().demonstrate();return;}
  if(id==='workshop-finish'){
   const s=getLab().stats();
   if(workshopDone(s)){onSfx('complete');onFriendComplete();await enter('friend-celebrate');}
   return;
  }
  if(id==='look-left'||id==='look-right'){looked=true;onLook(id==='look-left'?-1:1);render();return;}
  if(id==='ask-doctor'){onRevealMirror();setPhase('recognize');return;}
  if(id==='tell-friend'){if(mirrorDone())await enter('friend-return');return;}
  if(id==='friend-return-early'){await enter('friend-interests');return;}
  if(id==='revisit'){await enter('friend-model');return;}
  if(id==='tell-moved'){feedback='牙模一直纹丝未动，发生变化的是口镜反射过来的观察角度。';render();return;}
  if(id==='tell-reflection'){if(!mirrorDone())return;onFriendComplete();setPhase('complete');return;}
  if(id==='roam'){await enter('clinic');return;}
  if(id==='tools'){friendStory=false;await enter('tray');return;}
  if(id==='protect'){friendStory=false;await enter('brush');return;}

  if(id==='choose'){if(kind==='mirror'){await enter('tray');return;}setPhase('choice');return;}
  if(id==='return-tool'){getLab().teach(topic);feedback='';lastFeedback=getLab().stats().feedback;render();return;}
  if(id==='more-water'){onSfx('nudge');feedback='再喷水只会让桌边的积水越来越多！要想把已有的水带走，得靠能产生负压的吸唾管。';render();return;}
  if(id==='mirror'){await enter(friendStory?'friend-model':'mirror');return;}
  if(id==='star'){await enter('mirror-star');return;}
  if(id==='finish'){await enter('visit-recap');return;}
  if(TOPICS[id]){topic=id;kind='tray';phase='recognize';feedback='';getLab().teach(id);lastFeedback=getLab().stats().feedback;render();return;}
  if(id==='demo'){
   phase='demo';feedback='';demoSeen=false;render();
   if(kind==='mirror'){
    const startedSession=session;
    await mirrorDemo();
    if(active&&session===startedSession&&kind==='mirror'&&phase==='demo')setPhase('try');
   }else{
    getLab().teach(topic);
    if(!getLab().demonstrate())setPhase('try');
   }
  }
 }

 const timer=setInterval(()=>{
  if(!active||getPaused())return;
  if(kind==='workshop'){render();return;}
  if(kind==='tray'){
   const s=getLab()?.stats();if(!s)return;
   if(phase==='demo'){
    if(s.demonstrating){demoSeen=true;render();}
    else if(demoSeen)setPhase(done(s,topic)?'result':'try');
   }else if(phase==='try'){
    if(s.animating){feedback='';render();return;}
    if(done(s,topic)){onSfx('discover');setPhase('result');return;}
    if(s.feedback&&s.feedback!==lastFeedback){
     lastFeedback=s.feedback;
     feedback=/松手试试|已经松手|正在把工作端|现在轮到你|棉球夹住|棉球被夹住/.test(s.feedback)?'':s.feedback;
    }
    render();
   }
  }
 },120);

 return {
  startWorkshop(){session++;active=true;friendStory=true;kind='workshop';phase='try';feedback='';getLab().teach('syringe');render();},
  celebrate(){session++;active=true;friendStory=true;kind='friend';phase='complete';onResponse('encourage');render();},
  startFriend(modeOrReturning=false){
   session++;active=true;friendStory=true;kind='friend';feedback='';
   if(modeOrReturning==='interests'){phase='interests';}
   else if(modeOrReturning===true){phase=mirrorDone()?'return':'welcome';}
   else{phase='welcome';storySeen.clear();looked=false;lampToggled=false;povMode=false;waterOn=false;}
   render();
  },
  get isFriendStory(){return friendStory;},
  endFriendStory(){friendStory=false;},
  startTopic(id){this.startTray();topic=id;kind='tray';getLab().teach(id);setPhase('recognize');},
  startTray(){session++;active=true;kind='tray';topic=null;phase='choice';feedback='';render();},
  startMirror(){session++;active=true;kind='mirror';phase=getMirrorTarget()==='star'?'try':friendStory?'direct':'recognize';feedback='';observed=null;render();},
  leave(){session++;active=false;cancelMirrorDemo();card.hide();document.body.classList.remove('teaching-watching');},
  get active(){return active;},
  get allowScoring(){return !active||phase==='try'||phase==='result';},
  get allowInput(){return !active||phase==='try'||phase==='recognize';},
  get phase(){return phase;},
  get walkTarget(){return walkTarget();},
  arrive(stationId){
   if(!active||kind!=='friend'||getPaused())return false;
   if(phase==='walk-chair'&&stationId==='chair'){act('tour-chair');return true;}
   if(phase==='walk-sink'&&stationId==='sink'){act('tour-sink');return true;}
   if(phase==='walk-cart'&&stationId==='mirror'){act('interests');return true;}
   return false;
  },
  observe(id){
   if(active&&kind==='mirror'&&phase==='try'&&['leaf','star'].includes(id)&&id===getMirrorTarget()&&observed!==id){
    observed=id;if(friendStory)storySeen.add(id);onSfx('discover');setPhase('result');
   }
  },
  beginTry(){if(active&&phase==='recognize')setPhase('try');},
  correctMirror(message){if(active&&kind==='mirror'&&phase==='try'){feedback=message;render();}},
  refresh:render,
  dispose(){session++;active=false;cancelMirrorDemo();document.body.classList.remove('teaching-watching');clearInterval(timer);card.dispose();},
  restart(){if(kind==='tray')this.startTray();else this.startMirror();}
 };
}
