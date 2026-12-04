/** Presentation follows the navigation owner; it never translates actors or replans paths. */
export function createClinicPresentation({THREE,clinic,anchors,greeting,camera}){
 const doctor=clinic.getObjectByName('Asset_009'),girl=clinic.getObjectByName('Asset_010'),arm=greeting?.pivot||clinic.getObjectByName('RuntimeDoctorArmPivot');
 const V=()=>new THREE.Vector3(),previous=V(),position=V(),velocity=V(),target=V(),axis=new THREE.Vector3(...anchors.doctor_raise_hand.axis_world);
 clinic.updateMatrixWorld(true);doctor.getWorldPosition(previous);
 axis.transformDirection(clinic.matrixWorld).transformDirection(new THREE.Matrix4().copy(doctor.matrixWorld).invert());
 const nose=clinic.getObjectByName('A009_Nose'),head=clinic.getObjectByName('A009_Face_head');
 const forward=new THREE.Box3().setFromObject(nose).getCenter(V()).sub(new THREE.Box3().setFromObject(head).getCenter(V()));
 forward.transformDirection(new THREE.Matrix4().copy(doctor.matrixWorld).invert());
 const obstacleBoxes=[4,5,6,7,12,13,15,36,41].map(id=>clinic.getObjectByName('Asset_'+String(id).padStart(3,'0'))).filter(Boolean).map(o=>new THREE.Box3().setFromObject(o));
 const actorBox=new THREE.Box3(),armBox=new THREE.Box3(),girlBox=new THREE.Box3();
 const localHeading=Math.atan2(forward.x,forward.z),wanted=new THREE.Quaternion(),parentQ=new THREE.Quaternion(),turn=new THREE.Quaternion();
 let aimKey='',aimSettled=false;
 let elapsed=3,lastTarget='',wasMoving=false,enabledBefore=false,gesture=0,arrivalCount=0,lastRequest=0;
 function update(state,dt,enabled){
  doctor.getWorldPosition(position);velocity.copy(position).sub(previous);previous.copy(position);
  if(!enabled||!state.freeWalk||!state.doctorEngaged){enabledBefore=false;return false;}
  if(state.paused){if(!greeting&&arm&&gesture)arm.quaternion.multiply(turn.setFromAxisAngle(axis,gesture));return false;}
  const moving=velocity.lengthSq()>1e-8;
  if(!enabledBefore){enabledBefore=true;wasMoving=moving;lastTarget=state.guideTarget||'';elapsed=3;}
  const nextTarget=state.guideTarget||'';if(nextTarget!==lastTarget){lastTarget=nextTarget;elapsed=3;}
  if(state.doctorRequestId&&state.doctorRequestId!==lastRequest){lastRequest=state.doctorRequestId;elapsed=0;}
  if(wasMoving&&!moving){elapsed=0;arrivalCount++;}wasMoving=moving;
  const nearby=girl.getWorldPosition(target).distanceToSquared(position)<8;
  if(moving)target.copy(position).add(velocity);else if(!nearby)target.copy(position).add(forward);
  const before=doctor.quaternion.clone();
  const nextAimKey=[target.x,target.z,position.x,position.z].map(v=>v.toFixed(4)).join('|');if(nextAimKey!==aimKey){aimKey=nextAimKey;aimSettled=false;}
  if((moving||nearby)&&!aimSettled){target.sub(position);const aim=Math.atan2(target.x,target.z),viewDirection=(camera?camera.position.clone():new THREE.Vector3(-5.8,3.65,9)).sub(position),viewYaw=Math.atan2(viewDirection.x,viewDirection.z),bias=moving?0:THREE.MathUtils.clamp(Math.atan2(Math.sin(viewYaw-aim),Math.cos(viewYaw-aim)),-Math.PI/7.2,Math.PI/7.2),yaw=aim+bias-localHeading;doctor.parent.getWorldQuaternion(parentQ);wanted.setFromAxisAngle(new THREE.Vector3(0,1,0),yaw).premultiply(parentQ.invert());doctor.quaternion.slerp(wanted,state.reduced?1:1-Math.exp(-dt*7));if(doctor.quaternion.angleTo(wanted)<1e-5)aimSettled=true;}
  if(before.angleTo(doctor.quaternion)>1e-5){doctor.updateMatrixWorld(true);actorBox.setFromObject(doctor);girlBox.setFromObject(girl).expandByScalar(.04);if(actorBox.intersectsBox(girlBox)||obstacleBoxes.some(b=>actorBox.intersectsBox(b))){doctor.quaternion.copy(before);aimSettled=true;}}
  elapsed+=dt;
  // Lift, hold briefly, then settle. No perpetual idle oscillation or floating feet.
  const envelope=elapsed<.45?elapsed/.45:elapsed<1.6?1:elapsed<2.4?(2.4-elapsed)/.8:0;
  const amount=state.reduced||moving||girl.getWorldPosition(target).distanceToSquared(position)<1.21?0:-.65*Math.max(0,envelope);
  const changed=Math.abs(gesture-amount)>1e-5||before.angleTo(doctor.quaternion)>1e-5;gesture=amount;
  if(greeting){arm.quaternion.identity();if(gesture){greeting.pose(girl);const goal=arm.quaternion.clone();arm.quaternion.identity().slerp(goal,Math.max(0,envelope));}}
  if(arm&&gesture){const rest=greeting?new THREE.Quaternion():arm.quaternion.clone();if(!greeting)arm.quaternion.multiply(turn.setFromAxisAngle(axis,gesture));arm.updateWorldMatrix(true,true);armBox.setFromObject(arm);girlBox.setFromObject(girl);if(armBox.intersectsBox(girlBox)||obstacleBoxes.some(b=>armBox.intersectsBox(b))){arm.quaternion.copy(rest);gesture=0;}}
  if(changed)doctor.userData.collisionPoseRevision=(doctor.userData.collisionPoseRevision||0)+1;
  return changed;
 }
 return {update,stats:()=>({arrivalCount,moving:wasMoving,gestureRadians:gesture,finiteArrivalGesture:true})};
}

/** Preserve original maps/UVs while assigning distinct surface responses. */
export function refineClinicMaterials({THREE,clinic}){
 const replacements=new Map(),families={fabric:0,wood:0,wall:0,ceramic:0,leather:0,metal:0,skin:0,hair:0,eyes:0};
 const size=128,data=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4;data[i]=128+Math.round(12*Math.sin(x*Math.PI/4));data[i+1]=128+Math.round(12*Math.sin(y*Math.PI/4));data[i+2]=254;data[i+3]=255;}
 const weave=new THREE.DataTexture(data,size,size);weave.wrapS=weave.wrapT=THREE.RepeatWrapping;weave.repeat.set(8,8);weave.generateMipmaps=true;weave.minFilter=THREE.LinearMipmapLinearFilter;weave.needsUpdate=true;
 const materials=new Set();clinic.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);});
 for(const m of materials){const name=m.name;
  if(/^(skin|Peach_skin|Inner_ear|cheek)$/.test(name)){const skin=new THREE.MeshPhysicalMaterial();THREE.MeshStandardMaterial.prototype.copy.call(skin,m);skin.metalness=0;skin.roughness=.64;skin.specularIntensity=.30;skin.specularColor.set('#fff1e3');replacements.set(m,skin);families.skin++;
  }else if(/^(hair|hairLight|Chestnut_hair|Chestnut_highlights)$/.test(name)){m.metalness=0;m.roughness=.57;m.envMapIntensity=.45;families.hair++;
  }else if(name==='Eyes_espresso'){m.roughness=.17;m.envMapIntensity=.9;families.eyes++;
  }else if(/blue_cloth|blue_weave|Coral_cotton|Denim_blue|^coat$/.test(name)){
   const fabric=new THREE.MeshPhysicalMaterial();THREE.MeshStandardMaterial.prototype.copy.call(fabric,m);fabric.sheen=name==='coat'?.16:.26;fabric.sheenRoughness=.86;fabric.sheenColor.copy(m.color).lerp(new THREE.Color('#fff4e7'),.35);fabric.metalness=0;fabric.roughness=.88;
   if(!fabric.normalMap){fabric.normalMap=weave;fabric.normalScale.set(.22,.22);}replacements.set(m,fabric);families.fabric++;
  }else if(/oak/i.test(name)){m.metalness=0;m.roughness=/end/i.test(name)?.86:.72;m.envMapIntensity=.65;families.wood++;
  }else if(/room_(sage|ivory|plaster)|Authored_sage/.test(name)){m.metalness=0;m.roughness=.98;m.envMapIntensity=.35;if(m.normalMap)m.normalScale.multiplyScalar(.65);families.wall++;
  }else if(/ceramic/.test(name)){m.roughness=.32;m.metalness=0;m.envMapIntensity=.9;families.ceramic++;
  }else if(name==='blue_leather'){m.roughness=.62;m.metalness=0;m.envMapIntensity=.55;families.leather++;
  }else if(/stainless|sink_silver|door_brass/.test(name)){m.metalness=.82;m.roughness=.28;m.envMapIntensity=1.1;families.metal++;}
 }
 clinic.traverse(o=>{if(!o.isMesh)return;o.material=Array.isArray(o.material)?o.material.map(m=>replacements.get(m)||m):replacements.get(o.material)||o.material;});
 return {families,sourceMapsPreserved:true,addedTextureBytes:data.byteLength,addedRenderPasses:0};
}

/** The child's side arm, distinct from the existing clinical stop-hand rig. */
export function createMapGreeting({THREE,clinic}){
 const doctor=clinic.getObjectByName('Asset_009'),find=name=>clinic.getObjectByName(name)||clinic.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
 const shoulder=find('A009_Rounded_shoulder'),palm=find('A009_Palm');
 const parts=['Coat_sleeve','Folded_cuff','Palm','Thumb','Finger','Finger.001','Finger.002','Finger.003'].map(n=>find('A009_'+n));
 if(!doctor||!shoulder||!palm||parts.some(p=>!p))throw new Error('Map greeting arm requires the authored shoulder, sleeve and hand parts');
 clinic.updateMatrixWorld(true);const center=o=>new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
 const pivot=new THREE.Group();pivot.name='RuntimeMapGreetingArmPivot';pivot.position.copy(doctor.worldToLocal(center(shoulder)));doctor.add(pivot);clinic.updateMatrixWorld(true);for(const part of parts)pivot.attach(part);clinic.updateMatrixWorld(true);
 const rest=pivot.worldToLocal(center(palm)).normalize();
 function pose(girl){pivot.quaternion.identity();clinic.updateMatrixWorld(true);const origin=pivot.getWorldPosition(new THREE.Vector3()),toward=center(girl).sub(origin);toward.y=-.58;toward.normalize();toward.transformDirection(new THREE.Matrix4().copy(doctor.matrixWorld).invert());const q=new THREE.Quaternion().setFromUnitVectors(rest,toward),angle=2*Math.acos(Math.min(1,Math.abs(q.w)));pivot.quaternion.slerp(q,Math.min(1,.72/Math.max(.001,angle)));clinic.updateMatrixWorld(true);}
 const obstacles=[4,5,6,7,12,13,15,36,41].map(id=>clinic.getObjectByName('Asset_'+String(id).padStart(3,'0'))).filter(Boolean).map(o=>new THREE.Box3().setFromObject(o));const unguardedPose=pose;
 function safePose(girl){unguardedPose(girl);const goal=pivot.quaternion.clone(),player=new THREE.Box3().setFromObject(girl).expandByScalar(.04);for(const factor of [1,.75,.5,.25,0]){pivot.quaternion.identity().slerp(goal,factor);clinic.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(pivot);if(!box.intersectsBox(player)&&!obstacles.some(b=>box.intersectsBox(b)))break;}}
 return {pivot,pose:safePose};
}

const DOCTOR_HEAD_PART=/^A009_(Face_head|Nose|Smile_mouth|Tongue|Upper_teeth|Ear|Eye|Eyebrow|Cheek_blush|Bun_fold|Front_swept_lock|Rear_swept_lock|Hair_scalp|Low_hair_bun)/;

/** Bake a restrained toy proportion adjustment into runtime copies, before rigging.
 * Root scale stays uniform: subsequent attach(), yaw and shoulder articulation do not shear.
 */
export function refineDoctorProportions({THREE,clinic,anchors}){
 const doctor=clinic.getObjectByName('Asset_009');clinic.updateMatrixWorld(true);
 const before=new THREE.Box3().setFromObject(doctor),origin=before.getCenter(new THREE.Vector3());origin.y=before.min.y;
 const deformation=new THREE.Matrix4().makeTranslation(origin.x,origin.y,origin.z).multiply(new THREE.Matrix4().makeScale(1.065,.88,1.065)).multiply(new THREE.Matrix4().makeTranslation(-origin.x,-origin.y,-origin.z));
 let meshes=0;doctor.traverse(o=>{if(!o.isMesh)return;const transform=new THREE.Matrix4().copy(o.matrixWorld).invert().multiply(deformation).multiply(o.matrixWorld);o.geometry=o.geometry.clone().applyMatrix4(transform);o.geometry.computeBoundingBox();o.geometry.computeBoundingSphere();meshes++;});
 const pivot=clinic.localToWorld(new THREE.Vector3(...anchors.doctor_raise_hand.pivot_world)).applyMatrix4(deformation);anchors.doctor_raise_hand.pivot_world=clinic.worldToLocal(pivot).toArray();
 // The complete hand scales about the cuff socket, preserving all finger/palm joins.
 const find=name=>clinic.getObjectByName(name)||clinic.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));let refinedHands=0;
 for(const side of [0,1]){const suffix=side?'.001':'',cuff=find('A009_Folded_cuff'+suffix);if(!cuff)continue;const wrist=new THREE.Box3().setFromObject(cuff).getCenter(new THREE.Vector3()),handTransform=new THREE.Matrix4().makeTranslation(wrist.x,wrist.y,wrist.z).multiply(new THREE.Matrix4().makeScale(.88,.88,.88)).multiply(new THREE.Matrix4().makeTranslation(-wrist.x,-wrist.y,-wrist.z));
  const names=['Palm'+suffix,'Thumb'+suffix,...Array.from({length:4},(_,i)=>{const n=side*4+i;return 'Finger'+(n?'.'+String(n).padStart(3,'0'):'');})];
  for(const name of names){const part=find('A009_'+name);if(!part)throw new Error('Missing connected hand part '+name);const transform=new THREE.Matrix4().copy(part.matrixWorld).invert().multiply(handTransform).multiply(part.matrixWorld);part.geometry.applyMatrix4(transform);part.geometry.computeBoundingBox();part.geometry.computeBoundingSphere();}refinedHands++;
 }
 // Move every face/hair component through one affine transform around the neck.
 // Independent nose/eye scaling would open seams and distort the authored expression.
 const neck=find('A009_Neck'),headParts=[];doctor.traverse(o=>{if(o.isMesh&&DOCTOR_HEAD_PART.test(o.name))headParts.push(o);});
 if(!neck||headParts.length<30)throw new Error('Incomplete connected doctor head');
 const neckBox=new THREE.Box3().setFromObject(neck),headJoint=neckBox.getCenter(new THREE.Vector3());headJoint.y=neckBox.max.y-.025;
 const headScale=1.08,headTransform=new THREE.Matrix4().makeTranslation(...headJoint.toArray()).multiply(new THREE.Matrix4().makeScale(headScale,headScale,headScale)).multiply(new THREE.Matrix4().makeTranslation(...headJoint.clone().negate().toArray()));
 let headColorVertices=0;for(const part of headParts){const transform=new THREE.Matrix4().copy(part.matrixWorld).invert().multiply(headTransform).multiply(part.matrixWorld);part.geometry.applyMatrix4(transform);part.geometry.computeBoundingBox();part.geometry.computeBoundingSphere();headColorVertices+=part.geometry.getAttribute('color')?.count||0;}
 clinic.updateMatrixWorld(true);const after=new THREE.Box3().setFromObject(doctor);
 return {meshes,refinedHands,handScale:.88,headScale,headParts:headParts.length,headColorVertices,headJoint:headJoint.toArray(),before:before.getSize(new THREE.Vector3()).toArray(),after:after.getSize(new THREE.Vector3()).toArray(),footDelta:after.min.y-before.min.y,rootScaleUnchanged:true,sourceGLBUnchanged:true};
}

/** Choose once, before the scene becomes visible and before colliders/rig homes are built. */
export function placeDoctorAtTeachingPoint({THREE,clinic,anchors}){
 const doctor=clinic.getObjectByName('Asset_009'),girl=clinic.getObjectByName('Asset_010');clinic.updateMatrixWorld(true);
 const original=doctor.getWorldPosition(new THREE.Vector3()),obstacles=[4,5,6,7,12,13,15,36,41].map(id=>clinic.getObjectByName('Asset_'+String(id).padStart(3,'0'))).filter(Boolean).map(o=>new THREE.Box3().setFromObject(o)),player=new THREE.Box3().setFromObject(girl).expandByScalar(.12);
 let chosen=null;for(const [x,z]of [[.65,1.5],[.35,1.7],[.1,1.65],[-.25,-.55]]){doctor.position.copy(doctor.parent.worldToLocal(new THREE.Vector3(x,original.y,z)));clinic.updateMatrixWorld(true);const body=new THREE.Box3().setFromObject(doctor);if(body.intersectsBox(player)||obstacles.some(b=>body.intersectsBox(b)))continue;chosen=doctor.getWorldPosition(new THREE.Vector3());break;}
 if(!chosen){doctor.position.copy(doctor.parent.worldToLocal(original));throw new Error('No collision-free doctor teaching point');}
 const delta=chosen.clone().sub(original),pivot=clinic.localToWorld(new THREE.Vector3(...anchors.doctor_raise_hand.pivot_world)).add(delta);anchors.doctor_raise_hand.pivot_world=clinic.worldToLocal(pivot).toArray();
 return {position:chosen.toArray(),placement:'initial-load-only',automaticNavigation:false,clearedFurniture:true,clearedPlayer:true};
}

export function createMapHeadPose({THREE,clinic}){
 const doctor=clinic.getObjectByName('Asset_009'),neck=clinic.getObjectByName('A009_Neck'),parts=[];
 doctor.traverse(o=>{if(o.isMesh&&DOCTOR_HEAD_PART.test(o.name))parts.push(o);});
 if(!neck||parts.length<10)throw new Error('Incomplete doctor head assembly');
 clinic.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(neck),joint=box.getCenter(new THREE.Vector3());joint.y=box.max.y-.025;
 const pivot=new THREE.Group();pivot.name='RuntimeMapDoctorHeadPivot';pivot.position.copy(doctor.worldToLocal(joint));doctor.add(pivot);clinic.updateMatrixWorld(true);for(const part of parts)pivot.attach(part);clinic.updateMatrixWorld(true);
 function pose(girl){pivot.quaternion.identity();clinic.updateMatrixWorld(true);const target=new THREE.Box3().setFromObject(girl).getCenter(new THREE.Vector3()),center=pivot.getWorldPosition(new THREE.Vector3());target.sub(center);target.y=0;target.normalize();const right=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),target).normalize().transformDirection(new THREE.Matrix4().copy(doctor.matrixWorld).invert());pivot.quaternion.setFromAxisAngle(right,.10);}
 return {pivot,pose,parts:parts.length};
}
