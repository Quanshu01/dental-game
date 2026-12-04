/** Living clinic staging: seated toy-joint poses for Xiaohe (sofa & dental chair with
 * live recline linkage), anatomical left-hand stop signal, Dr. Lin station positioning,
 * patient POV, and animated faucet water at the washbasin — derived from authored GLB bounds.
 */
export function createClinicInteractions({THREE,clinic}){
 const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
 const find=n=>clinic.getObjectByName(n)||clinic.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(n));
 const girl=find('Asset_010'),doctor=find('Asset_009'),chair=find('Asset_012'),sofa=find('Asset_005'),sink=find('Asset_007');
 if(!girl||!doctor)return null;

 clinic.updateMatrixWorld(true);
 const restGirlPos=girl.position.clone(),restGirlQuat=girl.quaternion.clone();
 const restDoctorPos=doctor.position.clone(),restDoctorQuat=doctor.quaternion.clone();
 let savedGirlPos=null,savedGirlQuat=null,savedDoctorPos=null,savedDoctorQuat=null;

 // Measure Xiaohe's exact authored local forward & swing axes from face -> button nose.
 const face=find('A010_Face'),nose=find('A010_Button_nose');
 const boxOf=o=>new THREE.Box3().setFromObject(o);
 const worldDirToLocal=(obj,dir)=>dir.clone().transformDirection(new THREE.Matrix4().copy(obj.matrixWorld).invert()).normalize();
 const girlForwardWorld=(face&&nose?boxOf(nose).getCenter(V()).sub(boxOf(face).getCenter(V())):V(0,0,1));
 girlForwardWorld.y=0;girlForwardWorld.normalize();
 const girlYawOffset=Math.atan2(girlForwardWorld.x,girlForwardWorld.z);
 // swingAxis = cross(forward, up):
 // - rotating downward limb (0,-1,0) by +angle swings it FORWARD (+forward)
 // - rotating upward torso  (0,+1,0) by +angle leans it BACKWARD (-forward)
 const swingAxisWorld=V().crossVectors(girlForwardWorld,V(0,1,0)).normalize();
 const girlLegAxis=worldDirToLocal(girl,swingAxisWorld);

 // Doctor authored forward axis
 const docFace=find('A009_Face_head'),docNose=find('A009_Nose');
 const docForwardWorld=(docFace&&docNose?boxOf(docNose).getCenter(V()).sub(boxOf(docFace).getCenter(V())):V(0,0,1));
 docForwardWorld.y=0;docForwardWorld.normalize();
 const docYawOffset=Math.atan2(docForwardWorld.x,docForwardWorld.z);

 // Build unified hip sit pivots wrapping shorts legs + ExploreLeg_side (or raw leg/shoe meshes)
 const hipPivots=[];
 const girlWorldBox=boxOf(girl);
 const shorts1=find('A010_Shorts_leg_1');
 const hipWorldY=shorts1?boxOf(shorts1).max.y-.045:girlWorldBox.min.y+.66;
 const hipHeightFromFloor=hipWorldY-girlWorldBox.min.y;
 const girlCenterXZ=girlWorldBox.getCenter(V());
 const girlPelvisLocal=girl.worldToLocal(V(girlCenterXZ.x,hipWorldY,girlCenterXZ.z));

 for(const side of ['-1','1']){
  const shorts=find('A010_Shorts_leg_'+side),cuff=find('A010_Shorts_rolled_cuff_'+side),exploreLeg=find('ExploreLeg_'+side);
  const items=[shorts,cuff].filter(Boolean);
  if(exploreLeg){
   items.push(exploreLeg);
  }else{
   const re=new RegExp('^A010_(Leg|Sock|Sock_cuff|Blue_upper|Sole|Shoe_seam|Strap|Toe_cap)_'+side+'(?:_|$)');
   girl.traverse(o=>{if(o.isMesh&&re.test(o.name))items.push(o);});
  }
  if(!items.length)continue;
  const sb=boxOf(shorts||items[0]),sc=sb.getCenter(V());
  const pivot=new THREE.Group();pivot.name='SitHipPivot_'+side;
  pivot.position.copy(girl.worldToLocal(V(sc.x,hipWorldY,sc.z)));
  girl.add(pivot);clinic.updateMatrixWorld(true);
  for(const o of items)pivot.attach(o);
  hipPivots.push(pivot);
 }

 // Anatomical LEFT arm is side '1' (verified via dot(anatomicalLeft) = +0.184).
 // Wrap RuntimeCompanionArm (if present) or raw Sleeve_1 chain so pause raises her true left hand
 // without breaking companionRig animations when unpaused.
 let leftArmPivot=null;
 const existingLeftArm=find('RuntimeCompanionArm');
 if(existingLeftArm){
  leftArmPivot=new THREE.Group();leftArmPivot.name='SitLeftArmPivot';
  leftArmPivot.position.copy(existingLeftArm.position);
  girl.add(leftArmPivot);clinic.updateMatrixWorld(true);
  leftArmPivot.attach(existingLeftArm);
 }else{
  const leftArmNames=['Sleeve_1','Sleeve_cuff_1','Cuff_seam_1','Palm_1','Thumb_1','Finger_1_0','Finger_1_1','Finger_1_2','Finger_1_3'];
  const leftArmParts=leftArmNames.map(n=>find('A010_'+n)).filter(Boolean);
  if(leftArmParts.length>=5){
   const sb=boxOf(leftArmParts[0]),sc=sb.getCenter(V());
   leftArmPivot=new THREE.Group();leftArmPivot.name='SitLeftArmPivot';
   leftArmPivot.position.copy(girl.worldToLocal(V(sc.x,sb.max.y-.06,sc.z)));
   girl.add(leftArmPivot);clinic.updateMatrixWorld(true);
   for(const o of leftArmParts)leftArmPivot.attach(o);
  }
 }

 const getHeadGroup=()=>find('RuntimeCompanionHead');

 // Exact furniture anchors derived from raycast-verified mesh bounds
 const seatMesh=find('Reviewed012_seat_leg_upholstery'),backMesh=find('Reviewed012_back_upholstery');
 const seatBox=seatMesh?boxOf(seatMesh):new THREE.Box3(V(1.46,.53,-1.21),V(2.18,.93,-.13));
 const backBox=backMesh?boxOf(backMesh):new THREE.Box3(V(1.46,.86,-1.40),V(2.18,1.66,-1.12));
 // Flat dental-chair seat top is at y=0.933; offset pelvis +0.055 so shorts sit cleanly on cushion without sinking.
 const chairPelvisWorld=V(seatBox.getCenter(V()).x,seatBox.max.y+.055,backBox.max.z+.15);

 const sofaSeat=find('Reviewed005_seat_cushion_2'),sofaBack=find('Reviewed005_back_cushion_2');
 const sofaSeatBox=sofaSeat?boxOf(sofaSeat):new THREE.Box3(V(-2.48,.34,.92),V(-1.64,.56,1.85));
 const sofaBackBox=sofaBack?boxOf(sofaBack):new THREE.Box3(V(-2.52,.54,.85),V(-1.93,1.20,1.35));
 const sofaDir=sofaSeatBox.getCenter(V()).sub(sofaBackBox.getCenter(V()));sofaDir.y=0;sofaDir.normalize();
 const sofaYaw=Math.atan2(sofaDir.x,sofaDir.z);
 const sofaPelvisWorld=sofaSeatBox.getCenter(V()).addScaledVector(sofaDir,.15);
 sofaPelvisWorld.y=sofaSeatBox.max.y+.055;

 // Animated washbasin faucet water at Asset_007
 const spoutMesh=find('Reviewed007_Spout_outlet_ring'),drainMesh=find('Reviewed007_Designed_drain_rim');
 const spoutPos=spoutMesh?boxOf(spoutMesh).getCenter(V()):V(.78,1.112,-1.94);
 const drainY=drainMesh?boxOf(drainMesh).max.y+.012:.746;
 const streamHeight=Math.max(.18,spoutPos.y-drainY);
 const sinkGroup=new THREE.Group();sinkGroup.name='SinkWaterInteraction';sinkGroup.visible=false;
 const streamMat=new THREE.MeshPhysicalMaterial({color:'#5cc8f2',roughness:.10,transmission:.25,transparent:true,opacity:.88});
 const streamMesh=new THREE.Mesh(new THREE.CylinderGeometry(.018,.024,streamHeight,16),streamMat);
 streamMesh.position.set(spoutPos.x,drainY+streamHeight/2,spoutPos.z);
 sinkGroup.add(streamMesh);
 const rippleMat=new THREE.MeshBasicMaterial({color:'#8ee2ff',transparent:true,opacity:.85,side:THREE.DoubleSide,depthWrite:false});
 const ripple1=new THREE.Mesh(new THREE.RingGeometry(.035,.065,28),rippleMat);ripple1.rotation.x=-Math.PI/2;ripple1.position.set(spoutPos.x,drainY+.008,spoutPos.z);sinkGroup.add(ripple1);
 const ripple2=new THREE.Mesh(new THREE.RingGeometry(.024,.045,24),rippleMat.clone());ripple2.rotation.x=-Math.PI/2;ripple2.position.set(spoutPos.x,drainY+.010,spoutPos.z);sinkGroup.add(ripple2);
 const droplets=[];
 const dropGeo=new THREE.SphereGeometry(.018,10,8),dropMat=new THREE.MeshStandardMaterial({color:'#7fd9f7',roughness:.18,transparent:true,opacity:.92});
 for(let i=0;i<6;i++){const d=new THREE.Mesh(dropGeo,dropMat);d.position.set(spoutPos.x,drainY+streamHeight*(i/6),spoutPos.z);sinkGroup.add(d);droplets.push(d);}
 clinic.updateMatrixWorld(true);
 const sinkLocal=new THREE.Group();sinkLocal.name='SinkWaterLocal';clinic.add(sinkLocal);
 clinic.updateMatrixWorld(true);
 sinkLocal.attach(sinkGroup);

 let pose='stand',doctorSpot='default',sinkOn=false,pov=false,paused=false,chairAmount=0,targetChairAmount=0;
 let waterTime=0,legAngle=0,reclineAngle=0,leftHandAngle=0,snapNext=false;
 const legQ=new THREE.Quaternion(),armQ=new THREE.Quaternion(),up=V(0,1,0);

 function placeGirlAtPelvis(worldPelvis,targetYaw,reclineRad,alpha=1){
  const parentQ=girl.parent.getWorldQuaternion(new THREE.Quaternion());
  const yawQ=new THREE.Quaternion().setFromAxisAngle(up,targetYaw-girlYawOffset);
  const leanQ=new THREE.Quaternion().setFromAxisAngle(girlLegAxis,reclineRad);
  const targetLocalQ=parentQ.clone().invert().multiply(yawQ.clone().multiply(parentQ.clone().multiply(restGirlQuat)).multiply(leanQ));
  const prevQ=girl.quaternion.clone(),prevP=girl.position.clone();
  // Solve exact local position for target orientation first, then ease both position & rotation smoothly!
  girl.quaternion.copy(targetLocalQ);
  girl.updateMatrixWorld(true);
  const currentPelvis=girlPelvisLocal.clone().applyMatrix4(girl.matrixWorld);
  const deltaWorld=worldPelvis.clone().sub(currentPelvis);
  const targetLocalP=girl.parent.worldToLocal(girl.getWorldPosition(V()).add(deltaWorld));
  if(alpha<1){
   girl.quaternion.copy(prevQ).slerp(targetLocalQ,alpha);
   girl.position.copy(prevP).lerp(targetLocalP,alpha);
  }else{
   girl.position.copy(targetLocalP);
  }
  girl.updateMatrixWorld(true);
  return girl.position.distanceTo(targetLocalP)>1e-3||girl.quaternion.angleTo(targetLocalQ)>1e-3;
 }

 function placeDoctorAt(worldXZ,lookAtWorld,alpha=1){
  const parentQ=doctor.parent.getWorldQuaternion(new THREE.Quaternion());
  const cur=doctor.getWorldPosition(V());
  const dest=V(worldXZ.x,cur.y,worldXZ.z);
  const targetLocalP=doctor.parent.worldToLocal(dest);
  let targetLocalQ=doctor.quaternion.clone();
  const dir=lookAtWorld.clone().sub(dest);dir.y=0;
  if(dir.lengthSq()>1e-4){
   const yaw=Math.atan2(dir.x,dir.z);
   const turn=new THREE.Quaternion().setFromAxisAngle(up,yaw-docYawOffset);
   const worldQ=turn.multiply(parentQ.clone().multiply(restDoctorQuat));
   targetLocalQ=parentQ.clone().invert().multiply(worldQ);
  }
  if(alpha<1){
   doctor.position.lerp(targetLocalP,alpha);
   doctor.quaternion.slerp(targetLocalQ,alpha);
  }else{
   doctor.position.copy(targetLocalP);
   doctor.quaternion.copy(targetLocalQ);
  }
  doctor.updateMatrixWorld(true);
  return doctor.position.distanceTo(targetLocalP)>1e-3||doctor.quaternion.angleTo(targetLocalQ)>1e-3;
 }

 const STAND_UP_SPOTS={
  sofa:{x:-.65,z:1.10},
  chair:{x:.92,z:-.45},
  sink:{x:.70,z:-1.38},
  cart:{x:1.72,z:2.02},
  mirror:{x:1.72,z:2.02}
 };

 const DOCTOR_STATIONS={
  sofa:{pos:V(-.88,0,1.35),look:sofaPelvisWorld},
  chair:{pos:V(.62,0,-.35),look:chairPelvisWorld},
  sink:{pos:V(.10,0,-1.08),look:V(spoutPos.x,.95,-1.80)},
  cart:{pos:V(.96,0,.78),look:V(1.65,.95,1.40)}
 };

 function setState(next={}){
  const prevPose=pose,prevDoc=doctorSpot;
  if('pose' in next)pose=next.pose||'stand';
  if('doctorSpot' in next)doctorSpot=next.doctorSpot||'default';
  if('sinkOn' in next)sinkOn=!!next.sinkOn;
  if('pov' in next)pov=!!next.pov;
  if('paused' in next)paused=!!next.paused;
  if('chairAmount' in next)targetChairAmount=Math.max(0,Math.min(1,Number(next.chairAmount)||0));
  if(next.immediate)snapNext=true;

  // Save/restore pre-staging standing positions unless keepPosition is set (for continuous guided walking without teleport!).
  if(prevPose==='stand'&&pose!=='stand'){
   savedGirlPos=girl.position.clone();savedGirlQuat=girl.quaternion.clone();
  }else if(prevPose!=='stand'&&pose==='stand'){
   if(!next.keepPosition){
    girl.position.copy(savedGirlPos||restGirlPos);
    girl.quaternion.copy(savedGirlQuat||restGirlQuat);
   }
   savedGirlPos=null;savedGirlQuat=null;
   legAngle=0;reclineAngle=0;
   for(const p of hipPivots)p.quaternion.identity();
   clinic.updateMatrixWorld(true);
  }
  if(prevDoc==='default'&&doctorSpot!=='default'){
   savedDoctorPos=doctor.position.clone();savedDoctorQuat=doctor.quaternion.clone();
  }else if(prevDoc!=='default'&&doctorSpot==='default'){
   if(!next.keepPosition){
    doctor.position.copy(savedDoctorPos||restDoctorPos);
    doctor.quaternion.copy(savedDoctorQuat||restDoctorQuat);
   }
   savedDoctorPos=null;savedDoctorQuat=null;
   clinic.updateMatrixWorld(true);
  }

  sinkGroup.visible=sinkOn;
  const head=getHeadGroup();
  if(head)head.visible=!(pov&&pose==='chair');
 }

 function getCameraView(kind){
  if(kind==='sofa-stage'){
   return {pos:V(.78,2.25,5.28),target:V(-2.22,1.06,1.72)};
  }
  if(kind==='chair-stage'){
   return {pos:V(-.70,2.38,3.15),target:V(.62,1.25,-.78)};
  }
  if(kind==='chair-pov'){
   // Eye-level view from Xiaohe's headrest looking warmly toward Dr. Lin and the clinic ceiling/lamp.
   const t=chairAmount;
   const eye=V(chairPelvisWorld.x,1.69-.06*t,-1.00-.20*t);
   const look=V(1.06,1.52+.10*t,-.38+.04*t);
   return {pos:eye,target:look};
  }
  if(kind==='sink-stage'){
   return {pos:V(-.20,2.16,2.12),target:V(.05,1.15,-1.65)};
  }
  if(kind==='cart-stage'){
   return {pos:V(-1.35,2.58,4.65),target:V(.52,1.26,1.35)};
  }
  return null;
 }

 function update(dt=0,reduced=false){
  const clampedDt=Math.min(.05,Math.max(0,dt));
  let moving=false;
  const instant=reduced||snapNext;
  snapNext=false;
  const alpha=instant?1:1-Math.exp(-8.5*clampedDt);

  // Smoothly track chairAmount for synchronized seated torso recline
  if(!paused&&Math.abs(targetChairAmount-chairAmount)>1e-4){
   chairAmount+=(targetChairAmount-chairAmount)*alpha;
   if(Math.abs(targetChairAmount-chairAmount)<1e-4)chairAmount=targetChairAmount;
   moving=true;
  }

  // Chair backrest already starts ~13 deg reclined (0.20 rad), then reclines +0.30 rad as chairAmount -> 1.
  // Total world leg forward angle = wantRecline + wantLeg = 1.28 rad (~17 deg below horizontal, resting cleanly on top of the sloped legrest).
  const wantRecline=pose==='chair'?.20+.30*chairAmount:0;
  const wantLeg=pose==='chair'?1.28-wantRecline:pose==='sofa'?.82:0;
  if(Math.abs(wantLeg-legAngle)>1e-4){
   legAngle+=(wantLeg-legAngle)*alpha;
   if(Math.abs(wantLeg-legAngle)<1e-4)legAngle=wantLeg;
   moving=true;
  }
  if(Math.abs(wantRecline-reclineAngle)>1e-4){
   reclineAngle+=(wantRecline-reclineAngle)*alpha;
   if(Math.abs(wantRecline-reclineAngle)<1e-4)reclineAngle=wantRecline;
   moving=true;
  }
  if(pose!=='stand'||legAngle>1e-4){
   legQ.setFromAxisAngle(girlLegAxis,legAngle);
   for(const p of hipPivots)p.quaternion.copy(legQ);
  }

  // Anatomical left-hand stop signal when paused (1.85 rad keeps hand clearly raised & clear of the overhead lamp arm).
  const wantHand=paused?1.85:0;
  if(leftArmPivot&&(Math.abs(wantHand-leftHandAngle)>1e-4||paused)){
   leftHandAngle+=(wantHand-leftHandAngle)*alpha;
   if(Math.abs(wantHand-leftHandAngle)<1e-4)leftHandAngle=wantHand;
   armQ.setFromAxisAngle(girlLegAxis,leftHandAngle);
   leftArmPivot.quaternion.copy(armQ);
   if(Math.abs(wantHand-leftHandAngle)>1e-4)moving=true;
  }

  // Apply seated/station poses smoothly in clinic space (no harsh 1-frame teleports!)
  const poseAlpha=instant?1:1-Math.exp(-9*clampedDt);
  if(pose==='chair'){
   if(placeGirlAtPelvis(chairPelvisWorld,0,reclineAngle,poseAlpha))moving=true;
  }else if(pose==='sofa'){
   if(placeGirlAtPelvis(sofaPelvisWorld,sofaYaw,0,poseAlpha))moving=true;
  }else if(pose==='sink'){
   // Stand right-front of washbasin facing inward toward faucet so the silver spout and water stream remain 100% unobstructed.
   if(placeGirlAtPelvis(V(.95,hipHeightFromFloor,-1.42),Math.PI+.35,0,poseAlpha))moving=true;
  }else if(pose==='cart'){
   if(placeGirlAtPelvis(V(1.16,hipHeightFromFloor,1.52),1.28,0,poseAlpha))moving=true;
  }

  if(doctorSpot!=='default'&&DOCTOR_STATIONS[doctorSpot]){
   const st=DOCTOR_STATIONS[doctorSpot];
   if(placeDoctorAt(st.pos,st.look,poseAlpha))moving=true;
  }

  // Animate sink faucet water stream & ripples
  if(sinkOn&&!paused){
   waterTime+=clampedDt;
   streamMesh.scale.x=1+.08*Math.sin(waterTime*18);
   streamMesh.scale.z=1+.08*Math.cos(waterTime*16);
   const r1=(waterTime*1.3)%1,r2=((waterTime*1.3)+.5)%1;
   ripple1.scale.setScalar(.6+r1*1.4);ripple1.material.opacity=.7*(1-r1);
   ripple2.scale.setScalar(.6+r2*1.4);ripple2.material.opacity=.65*(1-r2);
   droplets.forEach((d,i)=>{
    const t=((waterTime*2.4)+i/droplets.length)%1;
    d.position.set(spoutPos.x+Math.sin(waterTime*9+i)*.008,spoutPos.y-t*streamHeight,spoutPos.z+Math.cos(waterTime*7+i)*.008);
   });
   moving=true;
  }

  const head=getHeadGroup();
  if(head)head.visible=!(pov&&pose==='chair');

  return moving;
 }

 function reset(){
  pose='stand';doctorSpot='default';sinkOn=false;pov=false;paused=false;chairAmount=0;targetChairAmount=0;
  savedGirlPos=null;savedGirlQuat=null;savedDoctorPos=null;savedDoctorQuat=null;
  legAngle=0;reclineAngle=0;leftHandAngle=0;
  sinkGroup.visible=false;
  for(const p of hipPivots)p.quaternion.identity();
  if(leftArmPivot)leftArmPivot.quaternion.identity();
  const head=getHeadGroup();if(head)head.visible=true;
  girl.position.copy(restGirlPos);girl.quaternion.copy(restGirlQuat);
  doctor.position.copy(restDoctorPos);doctor.quaternion.copy(restDoctorQuat);
  clinic.updateMatrixWorld(true);
 }

 return {
  setState,
  update,
  reset,
  getCameraView,
  standUpSpot:fromPose=>STAND_UP_SPOTS[fromPose]||STAND_UP_SPOTS.sofa,
  isGirlStaged:()=>pose!=='stand',
  isDoctorStaged:()=>doctorSpot!=='default',
  isPov:()=>pov&&pose==='chair',
  stats:()=>({pose,doctorSpot,sinkOn,pov,paused,chairAmount:+chairAmount.toFixed(3),legAngle:+legAngle.toFixed(3),reclineAngle:+reclineAngle.toFixed(3),leftHandAngle:+leftHandAngle.toFixed(3),hasLeftArm:!!leftArmPivot,hipPivotCount:hipPivots.length})
 };
}
