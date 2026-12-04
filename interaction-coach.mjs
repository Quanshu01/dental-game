/** Unified situated character coach for Chapters 2-4 & labs; demonstrations never alter game state. */
export function createInteractionCoach({getGuide,onDemo,onZoom,onOverview,onExplain,getReduced=()=>document.getElementById('reduced')?.checked??globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false}){
 const root=document.createElement('section');root.id='interactionCoach';root.hidden=true;root.setAttribute('aria-label','角色陪伴与动手指引');
 root.innerHTML='<div class="coach-head"><div class="coach-avatar" aria-hidden="true">林</div><div class="coach-meta"><span class="coach-speaker">林医生 · 儿牙医生</span><span class="coach-kicker">当前侦查步骤</span></div></div><div class="coach-copy"><strong></strong><p class="coach-action"></p><p class="coach-story" hidden></p><small class="coach-purpose" hidden></small></div><div class="coach-actions"><button data-action="demo">▶ 看一遍示范</button><button data-action="explain">原理小卡</button><details class="coach-view"><summary>调整视角</summary><div><button data-action="overview">全景 / 近看</button><button data-action="in" aria-label="放大操作模型">＋</button><button data-action="out" aria-label="缩小操作模型">−</button></div></details></div>';
 const overlay=document.createElement('div');overlay.id='gestureOverlay';overlay.setAttribute('aria-hidden','true');overlay.innerHTML='<div class="coach-pin source"><b>1</b><span></span></div><div class="coach-pin target"><b>2</b><span></span></div><div class="coach-finger">☝</div>';
 document.body.append(root,overlay);
 let started=0,lastKey='',enabled=true,demonstrating=false;
 const source=overlay.querySelector('.source'),target=overlay.querySelector('.target'),finger=overlay.querySelector('.coach-finger');
 const avatarNode=root.querySelector('.coach-avatar'),speakerNode=root.querySelector('.coach-speaker'),kickerNode=root.querySelector('.coach-kicker'),titleNode=root.querySelector('strong'),actionNode=root.querySelector('.coach-action')||root.querySelector('p'),storyNode=root.querySelector('.coach-story');
 root.querySelector('[data-action=explain]').onclick=()=>onExplain?.();
 const demonstrate=()=>{const g=enabled?getGuide():null;if(!g||g.dragging||g.complete||g.canDemonstrate===false)return;started=performance.now();demonstrating=!getReduced();if(demonstrating)onDemo?.();update();};
 root.querySelector('[data-action=demo]').onclick=demonstrate;
 function canMoveView(){const g=enabled?getGuide():null;return !!g&&!g.dragging&&g.canZoom!==false;}
 root.querySelector('[data-action=overview]').onclick=()=>{if(canMoveView())onOverview?.();};
 root.querySelector('[data-action=in]').onclick=()=>{if(canMoveView())onZoom?.(.2);};
 root.querySelector('[data-action=out]').onclick=()=>{if(canMoveView())onZoom?.(-.2);};
 function point(el,p){
  el.hidden=!p||!Number.isFinite(p.x)||p.y<185||p.y>innerHeight-115||p.x<10||p.x>innerWidth-10;
  if(!el.hidden){
   const ox=p.labelOffsetX||0,oy=p.labelOffsetY||0;
   el.classList?.toggle('offset-pin',!!(ox||oy));
   el.style.setProperty?.('--leader-length',Math.hypot(ox,oy)+'px');
   el.style.setProperty?.('--leader-angle',Math.atan2(-oy,-ox)+'rad');
   el.style.left=(p.x+ox)+'px';el.style.top=(p.y+oy)+'px';
   el.querySelector('span').textContent=p.label||'';
  }
 }
 function update(){
  const raw=enabled?getGuide():null,g=raw?{...raw}:null,reduced=!!getReduced();
  if(reduced)demonstrating=false;
  root.querySelector('[data-action=demo]').textContent=reduced?'查看起点与目标':g?.demoLabel||'▶ 看拖动提示';
  root.hidden=!g;overlay.hidden=!g;
  if(!g){demonstrating=false;return;}
  for(const id of ['overview','in','out'])root.querySelector('[data-action='+id+']').hidden=g.canZoom===false;
  const who=g.storySpeaker||g.speaker||(g.complete?'xiaohe':'doctor');
  const isXiaohe=who==='xiaohe'||String(who).startsWith('小禾');
  if(avatarNode)avatarNode.textContent=isXiaohe?'禾':'林';
  if(speakerNode)speakerNode.textContent=isXiaohe?'小禾 · 探险搭档':'林医生 · 儿牙医生';
  if(root.dataset)root.dataset.speaker=isXiaohe?'小禾':'林医生';
  if(kickerNode)kickerNode.textContent=g.complete?'侦探收获 ✓':g.storyIsError?'小提醒':'当前侦查步骤';
  if(g.complete){
   g.title=g.completeTitle||g.title||'本关原理全部解锁 ✓';
   g.action=g.completeLine||g.outcome||'可以转动模型再观察，或点右下角继续下一站！';
  }
  const purpose=root.querySelector('.coach-purpose');purpose.hidden=true;purpose.textContent=g.purpose||'';
  root.querySelector('.coach-view').hidden=g.canZoom===false;
  const key=[g.title,g.action,g.storyText||'',g.storyIsError?'err':''].join('|');
  if(key!==lastKey){
   lastKey=key;started=performance.now();demonstrating=false;
   if(titleNode)titleNode.textContent=g.title||'动手试试';
   if(actionNode)actionNode.textContent=g.action||'';
   if(storyNode){
    const showStory=!g.complete&&g.storyText&&g.storyText!==g.action;
    storyNode.textContent=showStory?g.storyText:'';
    storyNode.hidden=!showStory;
    storyNode.classList?.toggle('is-nudge',!!g.storyIsError);
   }
  }
  point(source,g.dragging||g.complete?null:g.source);
  point(target,g.complete?null:g.target);
  const close=g.source&&g.target&&Math.hypot(g.source.x-g.target.x,g.source.y-g.target.y)<115;
  source.querySelector('span').style.top=close?'-32px':'32px';
  root.querySelector('[data-action=demo]').hidden=g.complete||!g.source||g.canDemonstrate===false;
  const elapsed=performance.now()-started;
  finger.hidden=!demonstrating||!g.source||g.dragging||elapsed>4500;
  if(elapsed>4500)demonstrating=false;
  if(!finger.hidden){
   finger.style.transform='translate(-25%,-10%)';
   const t=(elapsed%1500)/1500,p=g.source,q=g.target||p;let x=p.x,y=p.y;
   if(g.gesture==='scrub'||g.gesture==='rotate')x+=Math.sin(t*Math.PI*4)*23;
   else if(g.gesture==='vertical')y+=Math.sin(t*Math.PI*4)*18;
   else if(g.gesture==='tap'){finger.style.transform=`translate(-25%,-10%) scale(${1-.15*Math.sin(t*Math.PI*2)})`;}
   else{x+=(q.x-p.x)*Math.min(1,t*1.3);y+=(q.y-p.y)*Math.min(1,t*1.3);}
   finger.style.left=x+'px';finger.style.top=y+'px';
  }
 }
 const timer=setInterval(update,90);
 return {update,demonstrate,setEnabled(v){enabled=v;update();},dispose(){clearInterval(timer);root.remove();overlay.remove();}};
}
