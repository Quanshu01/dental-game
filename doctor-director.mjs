/** A requested explanation is separate from the player's current activity/station. */
export function createDoctorDirector(){
 let remaining=0,requestId=0;
 return {
  request(){remaining=4;requestId++;return {mode:'fixed-teaching-point',requestId,navigation:false};},
  cancel(){remaining=0;},
  advance(dt,paused=false){if(!paused)remaining=Math.max(0,remaining-Math.max(0,Math.min(.1,dt)));},
  rigState(state){return state.freeWalk?{...state,guideTarget:null}:state;},
  presentationState(state){return {...state,guideTarget:null,doctorEngaged:remaining>0,doctorRequestId:requestId};},
  stats(){return {mode:'fixed-teaching-point',implicitNavigation:false,engaged:remaining>0,requestId};}
 };
}
