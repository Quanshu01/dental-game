import * as THREE from './vendor/build/three.module.js';
import {findFloorPath,isWalkable} from './exploration.mjs';

/** Runtime-only toy articulation. Source meshes stay intact; no skeletal animation implied. */
export function createClinicRig(clinic, scene, anchors) {
  scene.updateMatrixWorld(true);
  const find = name => clinic.getObjectByName(name) || clinic.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
  const doctor = find('Asset_009'), girl = find('Asset_010');
  if (!doctor || !girl) throw new Error('Clinic character asset nodes are missing.');
  if (find('RuntimeChairBackPivot')) throw new Error('Clinic rig already exists.');

  const sourceToWorld = p => clinic.localToWorld(new THREE.Vector3(...p));
  const makePivot = (name, parent, spec) => {
    const meshes = spec.parts.map(find);
    if (meshes.some(o => !o)) throw new Error(`Missing articulated part in ${name}.`);
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.copy(parent.worldToLocal(sourceToWorld(spec.pivot_world)));
    parent.add(pivot);
    scene.updateMatrixWorld(true);
    for (const mesh of meshes) pivot.attach(mesh);
    scene.updateMatrixWorld(true);
    return pivot;
  };
  const back = makePivot('RuntimeChairBackPivot', clinic, anchors.chair_recline);
  back.userData.interactionStation='chair';
  const arm = makePivot('RuntimeDoctorArmPivot', doctor, anchors.doctor_raise_hand);
  const armAxis = new THREE.Vector3(...anchors.doctor_raise_hand.axis_world)
    .transformDirection(clinic.matrixWorld)
    .transformDirection(new THREE.Matrix4().copy(doctor.matrixWorld).invert());
  const armQuaternion = new THREE.Quaternion();
  const homeDoctor = doctor.position.clone(), homeGirl = girl.position.clone();
  const targetPosition = (actor, x, z) => {
    const source = clinic.worldToLocal(actor.getWorldPosition(new THREE.Vector3()));
    source.x = x; source.z = z;
    return actor.parent.worldToLocal(clinic.localToWorld(source));
  };
  // Keep both actors standing. These points leave the chair and instrument cart footprints clear.
  // Doctor z=.50 (rather than .40) avoids the original sleeve overlapping the chair front.
  const guestDoctor = targetPosition(doctor, 1.35, .50);
  const teacherGirl = targetPosition(girl, -.75, .45);
  const guideBounds={minX:-3.18,maxX:3.18,minZ:-2.30,maxZ:3.0}, guideObstacles=[];
  for(const id of [4,5,6,7,12,13,15,36,41]){const o=find(`Asset_${String(id).padStart(3,'0')}`);if(!o)continue;const b=new THREE.Box3().setFromObject(o);if(!b.isEmpty())guideObstacles.push({minX:b.min.x,maxX:b.max.x,minZ:b.min.z,maxZ:b.max.z});}
  const guideStops={sofa:{x:.65,z:1.90},cabinet:{x:-.3,z:-.85},chair:{x:.60,z:-.30},sink:{x:.10,z:-.95},mirror:{x:.65,z:1.35},home:{x:0,z:2.35}};
  const guideLegs=[];
  for(const suffix of ['', '.001']){const leg=find('A009_Trouser_leg'+suffix);if(!leg)continue;const b=new THREE.Box3().setFromObject(leg),joint=new THREE.Group();joint.name='DoctorWalkLeg'+suffix;const pivot=b.getCenter(new THREE.Vector3());pivot.y=b.max.y;joint.position.copy(doctor.worldToLocal(pivot));doctor.add(joint);scene.updateMatrixWorld(true);for(const n of ['Trouser_leg','Trouser_cuff','Trouser_front_seam','Shoe_sole','Shoe_tongue','Shoe_upper']){const part=find('A009_'+n+suffix);if(part)joint.attach(part);}guideLegs.push(joint);}
  let guidePath=[],lastGuide='',walkPhase=0;
  let backAngle = 0, armAngle = 0;
  clinic.userData.runtimeRig = {
    standingRoleSwap: true,
    skinned: false,
    chairPivotSource: anchors.chair_recline.pivot_world,
    guestStandingSourceXZ: [1.35, .50],
    girlStandingSourceXZ: [-.75, .45],
    note: 'Rigid toy articulation; source shapes and foot heights preserved. Not a seated or skinned human animation.'
  };

  function reset() {
    backAngle = armAngle = 0;
    back.rotation.set(0, 0, 0);
    arm.quaternion.identity();
    doctor.position.copy(homeDoctor);
    guidePath=[];lastGuide='';for(const leg of guideLegs)leg.rotation.x=0;
    girl.position.copy(homeGirl);
    scene.updateMatrixWorld(true);
  }

  function update(state = {}, dt = 0, reduced = false) {
    if(state.paused)return false;
    const alpha = reduced ? 1 : 1 - Math.exp(-7 * Math.min(.1, Math.max(0, Number(dt) || 0)));
    const challenge = state.role === 'littleDentist' || state.role === 'challenge';
    const wantedBack = Number.isFinite(state.chairAmount) ? -.3 * state.chairAmount : state.chairReclined ? -.24 : 0;
    const wantedArm = state.stage === 'guestPause' ? -1.85 : 0;
    backAngle += (wantedBack - backAngle) * alpha;
    armAngle += (wantedArm - armAngle) * alpha;
    if (Math.abs(wantedBack - backAngle) < 1e-5) backAngle = wantedBack;
    if (Math.abs(wantedArm - armAngle) < 1e-5) armAngle = wantedArm;
    back.rotation.x = backAngle;
    arm.quaternion.copy(armQuaternion.setFromAxisAngle(armAxis, armAngle));
    if (state.stagedActors) {
      for (const leg of guideLegs) leg.rotation.x = 0;
      return Math.abs(wantedBack - backAngle) > 1e-5 || Math.abs(wantedArm - armAngle) > 1e-5;
    }
    const wantedDoctor = challenge ? guestDoctor : homeDoctor;
    const wantedGirl = challenge ? teacherGirl : homeGirl;
    let guideMoving=false;
    if(state.freeWalk&&state.guideTarget){
      const current=doctor.getWorldPosition(new THREE.Vector3());
      if(lastGuide!==state.guideTarget){lastGuide=state.guideTarget;guidePath=findFloorPath(current,guideStops[lastGuide]||guideStops.home,guideBounds,guideObstacles,.56);}
      if(!state.paused){
        scene.updateMatrixWorld(true);
        const body=new THREE.Box3().setFromObject(doctor),player=girl.getWorldPosition(new THREE.Vector3());
        // The root is offset from the authored body. Test its actual footprint, with
        // player clearance plus a small envelope for the rigid leg gait.
        const clearance=.28;
        const overlaps=(dx=0,dz=0)=>player.x>body.min.x+dx-clearance&&player.x<body.max.x+dx+clearance&&player.z>body.min.z+dz-clearance&&player.z<body.max.z+dz+clearance;
        let next=null;
        if(overlaps()){
          // Recover old saves/current states where the player is already trapped.
          // Move the doctor away along the shortest free separating axis; never push the player.
          const escapes=[{x:player.x-body.max.x-clearance-.01,z:0},{x:player.x-body.min.x+clearance+.01,z:0},{x:0,z:player.z-body.max.z-clearance-.01},{x:0,z:player.z-body.min.z+clearance+.01}].sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z));
          for(const escape of escapes){const target=current.clone().add(new THREE.Vector3(escape.x,0,escape.z));if(!isWalkable(target.x,target.z,guideBounds,guideObstacles,.56))continue;const length=Math.hypot(escape.x,escape.z),step=Math.min(length,.85*Math.min(dt,.05));next=current.clone().add(new THREE.Vector3(escape.x,0,escape.z).multiplyScalar(step/length));lastGuide='';guidePath=[];break;}
        }else if(guidePath.length){
          const dest=guidePath[0],delta=new THREE.Vector3(dest.x-current.x,0,dest.z-current.z),dist=delta.length();
          if(dist<.035)guidePath.shift();else{
            delta.multiplyScalar(Math.min(dist,.65*Math.min(dt,.05))/dist);const candidate=current.clone().add(delta);
            if(!overlaps(delta.x,delta.z)&&Math.hypot(candidate.x-player.x,candidate.z-player.z)>.85&&isWalkable(candidate.x,candidate.z,guideBounds,guideObstacles,.56))next=candidate;
            else if(overlaps(delta.x,delta.z))guidePath=findFloorPath(current,guideStops[lastGuide]||guideStops.home,guideBounds,[...guideObstacles,{minX:player.x-.28,maxX:player.x+.28,minZ:player.z-.28,maxZ:player.z+.28}],.56);
          }
        }
        if(next){doctor.position.copy(doctor.parent.worldToLocal(next));guideMoving=true;}
      }
      if(guideMoving&&!reduced)walkPhase+=dt*8;for(let i=0;i<guideLegs.length;i++)guideLegs[i].rotation.x=guideMoving&&!reduced?Math.sin(walkPhase+i*Math.PI)*.10:0;
    }else doctor.position.lerp(wantedDoctor, alpha);
    if (!state.freeWalk) girl.position.lerp(wantedGirl, alpha);
    if (!state.freeWalk && doctor.position.distanceToSquared(wantedDoctor) < 1e-9) doctor.position.copy(wantedDoctor);
    if (!state.freeWalk && girl.position.distanceToSquared(wantedGirl) < 1e-9) girl.position.copy(wantedGirl);
    return Math.abs(wantedBack - backAngle) > 1e-5 || Math.abs(wantedArm - armAngle) > 1e-5 ||
      guideMoving || (!state.freeWalk && doctor.position.distanceToSquared(wantedDoctor) > 1e-9) || (!state.freeWalk && girl.position.distanceToSquared(wantedGirl) > 1e-9);
  }
  function setVisible(visible) {
    // Scope visibility to our two owned pivots; renderer owns clinic and scene modes.
    back.visible = Boolean(visible);
    arm.visible = Boolean(visible);
  }
  return {update, reset, setVisible};
}

/** Connected toy joints on the authored girl. No skinning, foot motion or idle loop. */
export function createCompanionRig(clinic) {
 const girl=clinic.getObjectByName('Asset_010'),find=n=>clinic.getObjectByName(n)||clinic.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(n));
 const headParts=[];
 girl.traverse(o=>{if(o.isMesh&&/^A010_(Bow|Brow|Button_nose|Center|Ear|Eye|Face|Left_fringe|Right_fringe|Nape_curl|Ponytail|Scalp_hair|Side_swept_lock|Smile|Temple|Tongue|Upper_teeth)/.test(o.name))headParts.push(o);});
 const neck=find('A010_Neck'),sleeve=find('A010_Sleeve_1');
 if(!neck||!sleeve||headParts.length<20)throw new Error('Companion requires complete authored face, hair and shoulder assembly');
 clinic.updateMatrixWorld(true);
 const head=new THREE.Group();head.name='RuntimeCompanionHead';
 const joint=new THREE.Box3().setFromObject(neck).getCenter(new THREE.Vector3());head.position.copy(girl.worldToLocal(joint));head.position.y+=.018;girl.add(head);clinic.updateMatrixWorld(true);for(const part of headParts)head.attach(part);
 const arm=new THREE.Group();arm.name='RuntimeCompanionArm';
 // Authored sleeve starts inside the jacket at this shoulder socket. The whole
 // sleeve/cuff/hand chain is attached together; fingers never rotate separately.
 arm.position.set(.115,.738,-.0024);girl.add(arm);clinic.updateMatrixWorld(true);
 const armNames=['Sleeve_1','Sleeve_cuff_1','Cuff_seam_1','Palm_1','Thumb_1',...Array.from({length:4},(_,i)=>'Finger_1_'+i)];
 for(const n of armNames){const o=find('A010_'+n);if(!o)throw new Error('Missing connected companion hand '+n);arm.attach(o);}
 let action='settle',time=0,active=false;
 const rest=new THREE.Quaternion(),headStart=new THREE.Quaternion(),armStart=new THREE.Quaternion(),goalHead=new THREE.Quaternion(),goalArm=new THREE.Quaternion(),euler=new THREE.Euler();
 function request(next='settle'){
  action=['greet','watch','encourage','settle'].includes(next)?next:'settle';time=0;active=true;headStart.copy(head.quaternion);armStart.copy(arm.quaternion);
  return {action,locomotion:false,articulation:'connected-rigid-toy'};
 }
 function update(dt,paused=false,reduced=false){
  if(!active||paused)return false;
  time+=Math.max(0,Math.min(.05,dt));
  const duration=action==='greet'?2.8:action==='encourage'?2.1:1.1;
  const ease=t=>{t=THREE.MathUtils.clamp(t,0,1);return t*t*(3-2*t);};
  const enter=ease(time/.32),exit=action==='watch'?1:1-ease((time-duration+.55)/.55),weight=enter*exit;
  let pitch=0,yaw=0,tilt=0,lift=0,wave=0;
  if(action==='greet'){lift=-.58*weight;wave=.12*Math.sin(Math.max(0,time-.3)*9)*weight;tilt=.045*weight;}
  if(action==='watch'){pitch=.065*enter;yaw=-.10*enter;tilt=-.035*enter;}
  if(action==='encourage'){pitch=.085*Math.sin(time*7)*weight;lift=-.34*weight;tilt=.025*weight;}
  if(reduced){pitch=action==='watch'?.065:0;yaw=action==='watch'?-.10:0;tilt=0;lift=0;wave=0;}
  goalHead.setFromEuler(euler.set(pitch,yaw,tilt));goalArm.setFromEuler(euler.set(lift,0,-wave));
  head.quaternion.copy(headStart).slerp(goalHead,enter);arm.quaternion.copy(armStart).slerp(goalArm,enter);
  if(reduced||time>=duration){head.quaternion.copy(action==='watch'?goalHead:rest);arm.quaternion.copy(rest);active=false;}
  clinic.updateMatrixWorld(true);return true;
 }
 function reset(){action='settle';time=0;active=false;head.quaternion.identity();arm.quaternion.identity();}
 return {request,update,reset,stats:()=>({action,active,time:+time.toFixed(3),headRadians:head.quaternion.angleTo(rest),armRadians:arm.quaternion.angleTo(rest),headParts:headParts.length,armParts:armNames.length,footMotion:false,skinned:false})};
}
