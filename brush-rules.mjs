export const BRUSH_ZONES=['outer','inner','chewing','gaps'];
export function cleaningDelta({pressed=false,distance=0,dt=0,reversed=false,tool='brush',zone='outer'}={}){
 if(!pressed||!reversed||dt<=0||distance<.002||distance>.30)return 0;
 if((zone==='gaps')!==(tool==='floss'))return 0;
 return Math.min(.14,distance/.32,dt*2.3);
}
export function cleaningSummary(spots){const byZone={};for(const zone of BRUSH_ZONES){const items=spots.filter(s=>s.zone===zone);byZone[zone]={cleaned:items.filter(s=>s.remaining<=.001).length,total:items.length};}const total=spots.length,cleaned=spots.filter(s=>s.remaining<=.001).length;return {cleaned,total,byZone,complete:total>0&&cleaned===total};}
export function applyCleaning(spot,stroke){const amount=cleaningDelta({...stroke,zone:spot.zone});const before=spot.remaining;spot.remaining=Math.max(0,before-amount);return before-spot.remaining;}
