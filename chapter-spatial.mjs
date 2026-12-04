/** Authored tabletop constraints, in illustrative scene units; never clinical forces or times. */
export function chapterDropTarget(mode,id){
 if(mode==='sealant'&&id==='isolate')return {x:-1.02,y:.18,z:0,radius:.45,label:'牙旁隔湿位置'};
 if(mode==='sealant'&&['clean','dry','coat','cure'].includes(id))return {x:0,z:0,radius:1.15,label:'教学牙模'};
 if(mode==='space'&&id==='place')return {x:1.25,y:.55,z:0,radius:.48,label:'缺牙区与右侧带环位置'};
 if(mode==='care'&&['gauze','review'].includes(id))return {x:0,y:.12,z:.95,radius:.62,label:'成人核对托盘'};
 if(mode==='trauma'&&id==='milk')return {x:2,z:.4,radius:.65,label:'牛奶杯'};
 if(mode==='trauma'&&id==='urgent')return {x:-1.15,y:.45,z:-.8,radius:.65,label:'求助电话旁'};
 if(mode==='trauma'&&id==='noReplant')return {x:0,y:.12,z:1.15,radius:.65,label:'交给成人的托盘'};
 return null;
}
export function matchesChapterTarget(point,target){return !!point&&!!target&&Math.hypot(point.x-target.x,point.z-target.z)<=target.radius;}
export function neighborPosition(delta,maintained){return maintained?1.25:Math.max(.83,Math.min(1.25,1.25+delta));}
export function observedNeighborAttempt(delta){return Number.isFinite(delta)&&delta<=-.24;}
export function dwellReady(start,now,inside){return inside&&Number.isFinite(start)&&now-start>=650;}

export function workingEndContact(point,surface,maxGap=.23){return !!point&&!!surface&&Number.isFinite(point.y)&&Number.isFinite(surface.y)&&Math.hypot(point.x-surface.x,point.z-surface.z)<=.12&&point.y-surface.y>=-.08&&point.y-surface.y<=maxGap;}
export function storageScaleFactor(tooth,cup){return Math.min(.38,cup.x*.50/tooth.x,cup.z*.50/tooth.z,cup.y*.58/tooth.y);}
export function sealantTintWeight(red){return Math.max(0,Math.min(1,(red-.85)/.04));}

/** Teaching target footprint shared by visible rings and contact scoring; not a clinical width. */
export const COAT_TARGET_RADIUS=.16;
export function coatTargetContact(surface,target){return !!surface&&!!target&&Number.isFinite(surface.y)&&Number.isFinite(target.y)&&Math.hypot(surface.x-target.x,surface.z-target.z)<=COAT_TARGET_RADIUS&&Math.abs(surface.y-target.y)<=.12;}
