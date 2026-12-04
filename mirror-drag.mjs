/** Pointer deltas are calibrated to the mirror's projected travel, not swipe thresholds. */
export function createMirrorDrag({canvas,canDrag,pixelsPerUnit,onDelta}){
 let active=null;
 function cancel(){const pointer=active?.id;active=null;if(pointer!==undefined&&canvas.hasPointerCapture?.(pointer))canvas.releasePointerCapture(pointer);}
 function down(e){if(!canDrag()||e.button!==undefined&&e.button!==0||active)return;const scale=pixelsPerUnit();if(!Number.isFinite(scale)||Math.abs(scale)<1)return;active={id:e.pointerId,x:e.clientX,scale};canvas.setPointerCapture?.(e.pointerId);e.preventDefault?.();}
 function move(e){if(!active||e.pointerId!==active.id)return;if(!canDrag()){cancel();return;}const dx=e.clientX-active.x;active.x=e.clientX;if(dx)onDelta(dx/active.scale);e.preventDefault?.();}
 function end(e){if(active&&e.pointerId===active.id)cancel();}
 canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);canvas.addEventListener('lostpointercapture',end);
 return {cancel,get active(){return !!active;},dispose(){cancel();for(const [name,handler]of [['pointerdown',down],['pointermove',move],['pointerup',end],['pointercancel',end],['lostpointercapture',end]])canvas.removeEventListener(name,handler);}};
}
