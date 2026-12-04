/** Close observation uses the authored mouth mirror and dental model, in the clinic. */
export function createDentalObservation({THREE,Reflector,clinic,teethSource,mirrorSource,camera,support}){
 const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
 const group=new THREE.Group();group.name='DentalObservationAtInstrumentCart';group.visible=false;clinic.add(group);
 const teeth=teethSource.clone(true);teeth.name='DentalTeachingModel';teeth.position.set(0,0,0);teeth.rotation.set(0,0,0);teeth.scale.setScalar(1);teeth.updateMatrixWorld(true);
 const box=new THREE.Box3().setFromObject(teeth),size=box.getSize(V()),center=box.getCenter(V()),scale=.52/size.x;
 teeth.scale.setScalar(scale);teeth.position.set(support.x-center.x*scale,support.y-box.min.y*scale,support.z-center.z*scale);group.add(teeth);
 teeth.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
 const marks={};
 for(const [kind,name] of [['leaf','Tooth_81'],['star','Tooth_71']]){
  const tooth=teeth.getObjectByName(name);if(!tooth)throw Error('Dental teaching surface missing: '+name);
  const shape=new THREE.Shape();if(kind==='star'){for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,r=i%2?.0036:.008;const p=[Math.cos(a)*r,Math.sin(a)*r];i?shape.lineTo(...p):shape.moveTo(...p);}shape.closePath();}else{shape.moveTo(0,-.008);shape.quadraticCurveTo(-.010,.002,0,.008);shape.quadraticCurveTo(.010,.002,0,-.008);}
  const mark=new THREE.Mesh(new THREE.ShapeGeometry(shape),new THREE.MeshStandardMaterial({color:kind==='star'?'#0769ce':'#168348',roughness:.65,side:THREE.FrontSide}));mark.name='TeachingSurface_'+kind;mark.position.set(0,.075,-.0135);mark.rotation.y=Math.PI;mark.receiveShadow=true;tooth.add(mark);marks[kind]=mark;
 }
 const activeMirror=mirrorSource.clone(true);activeMirror.name='HeldMouthMirror';activeMirror.position.set(0,0,0);activeMirror.rotation.set(0,0,0);activeMirror.scale.setScalar(3);group.add(activeMirror);
 // Reuse the girl's authored hand and sleeve for an explicit held-tool pose.
 // Idle inspection remains supported on the real tray; the working mirror is not a freestanding prop.
 const palmSource=clinic.getObjectByName('A010_Palm_1'),cuffSource=clinic.getObjectByName('A010_Sleeve_cuff_1');
 if(palmSource&&cuffSource){clinic.updateMatrixWorld(true);const palmBox=new THREE.Box3().setFromObject(palmSource),palmCenter=palmBox.getCenter(V()),cuffCenter=new THREE.Box3().setFromObject(cuffSource).getCenter(V()),hand=new THREE.Group();hand.name='AuthoredGirlHandHoldingMirror';
  for(const name of ['Palm_1','Thumb_1','Finger_1_0','Finger_1_1','Finger_1_2','Finger_1_3','Sleeve_cuff_1','Sleeve_1']){const source=clinic.getObjectByName('A010_'+name);if(!source)continue;const part=source.clone(true);source.matrixWorld.decompose(part.position,part.quaternion,part.scale);part.position.sub(palmCenter);part.castShadow=true;hand.add(part);}
  const ps=palmBox.getSize(V());hand.scale.setScalar(.065/(Math.max(ps.x,ps.y,ps.z)*3));hand.quaternion.setFromUnitVectors(cuffCenter.sub(palmCenter).normalize(),V(0,-1,0));hand.position.set(0,-.035,.005);activeMirror.add(hand);
 }
 const glass=activeMirror.getObjectByName('reflective_glass');if(!glass)throw Error('Authored mirror glass is missing');glass.visible=false;
 const reflector=new Reflector(new THREE.CircleGeometry(.00948,64),{textureWidth:1024,textureHeight:1024,color:new THREE.Color(.5,.5,.5),clipBias:.00001});reflector.name='ActualMouthMirrorReflection';reflector.position.set(0,.071625,-.00052);activeMirror.add(reflector);
 const inspectMirror=mirrorSource.clone(true);inspectMirror.position.set(0,0,0);inspectMirror.rotation.set(-Math.PI/2,0,0);inspectMirror.scale.setScalar(3.3);group.add(inspectMirror);
 let cachedObservationKey='',cachedObservation=null,rayEvaluations=0;
 let inspectAngle=-.65,currentMode='mirror',targetKind='leaf',lampOn=false,mirrorValue=0,part='all',mirrorAvailable=true;
 const inspectParts={head:['mirror_rim','mirror_back','reflective_glass'],neck:['bent_neck','tapered_shoulder'],handle:['handle','rounded_handle_end']};
 function fitInspect(){inspectMirror.position.set(0,0,0);inspectMirror.rotation.set(-Math.PI/2,0,0);inspectMirror.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(V(0,1,0),inspectAngle));inspectMirror.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(inspectMirror),c=b.getCenter(V());inspectMirror.position.set(support.x-c.x,support.y+.005-b.min.y,support.z-c.z);inspectMirror.updateMatrixWorld(true);}
 fitInspect();
 const practical=new THREE.SpotLight('#fff1d4',0,3,.62,.8,2);practical.position.set(support.x-.35,support.y+.7,support.z+.5);practical.target.position.set(support.x,support.y+.14,support.z+.09);group.add(practical,practical.target);
 const headSource=V(0,.071625,-.00052),mirrorNormal=V(),headWorld=V();
 const observationCamera=V(support.x,1.4,support.z+1.0),observationLook=V(support.x,support.y+.15,support.z+.03);
 function updatePose(){
  group.updateMatrixWorld(true);
  const target=marks[targetKind].getWorldPosition(V()),sign=targetKind==='leaf'?-1:1;
  const referenceHead=teeth.localToWorld(V(sign*.03,.14,.10));headWorld.copy(teeth.localToWorld(V(mirrorValue*.055,.14,.10)));
  mirrorNormal.copy(observationCamera).sub(referenceHead).normalize().add(target.clone().sub(referenceHead).normalize()).normalize();
  const tangent=V().crossVectors(V(0,1,0),mirrorNormal).normalize();
  const localY=tangent.multiplyScalar(targetKind==='leaf'?1:-1),localX=V().crossVectors(localY,mirrorNormal).normalize();
  const q=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(localX,localY,mirrorNormal));activeMirror.quaternion.copy(q);activeMirror.position.copy(headWorld).sub(headSource.clone().multiplyScalar(3).applyQuaternion(q));activeMirror.updateMatrixWorld(true);

 }
 function setMirrorAvailable(available){mirrorAvailable=!!available;activeMirror.visible=currentMode==='mirror'&&mirrorAvailable;cachedObservationKey='';cachedObservation=null;return mirrorAvailable;}
 function setMode(mode){currentMode=mode;group.visible=['mirror','inspect'].includes(mode);teeth.visible=mode==='mirror';activeMirror.visible=mode==='mirror'&&mirrorAvailable;inspectMirror.visible=mode==='inspect';updatePose();}
 function sync(state){targetKind=state.educationTarget==='star'?'star':'leaf';lampOn=!!state.lampOn;mirrorValue=Math.max(-1.1,Math.min(1.1,state.mirrorX??0));marks.leaf.visible=targetKind==='leaf';marks.star.visible=targetKind==='star';practical.intensity=currentMode==='inspect'?2.5:lampOn?4:0;updatePose();}
 function getInspectView(which=part){part=inspectParts[which]?which:'all';fitInspect();const b=new THREE.Box3();if(part==='all')b.setFromObject(inspectMirror);else for(const name of inspectParts[part]){const o=inspectMirror.getObjectByName(name);if(o)b.union(new THREE.Box3().setFromObject(o));}const c=b.getCenter(V()),s=b.getSize(V()),distance=Math.max(.20,(part==='all'?s.length()*2.75:Math.max(s.x,s.y,s.z)*2.0));return {pos:c.clone().add(V(.12,.68,.8).normalize().multiplyScalar(distance)),target:c.clone().add(V(0,-distance*(part==='all'?.18:.065),0))};}
 function calculateObservedTarget(){
  rayEvaluations++;
  if(currentMode!=='mirror'||!mirrorAvailable)return null;group.updateMatrixWorld(true);const target=marks[targetKind].getWorldPosition(V()),normal=V(0,0,1).transformDirection(reflector.matrixWorld),head=reflector.getWorldPosition(V());
  const virtualCamera=camera.position.clone().addScaledVector(normal,-2*camera.position.clone().sub(head).dot(normal)),line=target.clone().sub(virtualCamera),denom=line.dot(normal);if(Math.abs(denom)<1e-7)return null;const t=head.clone().sub(virtualCamera).dot(normal)/denom;if(t<=0||t>=1)return null;const crossing=virtualCamera.clone().addScaledVector(line,t),local=reflector.worldToLocal(crossing.clone());if(Math.hypot(local.x,local.y)>.0073)return null;
  // A geometrically valid reflected ray only counts when its mirror crossing is on screen.
  camera.updateMatrixWorld();const screen=crossing.clone().project(camera);if(Math.abs(screen.x)>1||Math.abs(screen.y)>1||screen.z< -1||screen.z>1)return null;
  const ray=new THREE.Raycaster(crossing,target.clone().sub(crossing).normalize(),.0005,crossing.distanceTo(target)-.0006);const hits=ray.intersectObject(teeth,true).filter(h=>h.object!==marks[targetKind]);if(hits.length)return null;
  const visibleRay=new THREE.Raycaster(camera.position,crossing.clone().sub(camera.position).normalize(),.01,camera.position.distanceTo(crossing)-.001);if(visibleRay.intersectObject(teeth,true).length)return null;
  return targetKind;
 }
 function getObservedTarget(){if(!mirrorAvailable)return null;const key=[currentMode,mirrorAvailable,targetKind,mirrorValue,...camera.position.toArray(),...camera.quaternion.toArray(),camera.aspect,camera.fov].join('|');if(key!==cachedObservationKey){cachedObservationKey=key;cachedObservation=calculateObservedTarget();}return cachedObservation;}
 function mirrorView(){const direction=V(0,1.4-observationLook.y,support.z+1-observationLook.z),baseDistance=direction.length(),distance=Math.max(baseDistance,.62/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov)/2)*Math.max(.3,camera.aspect)*.92));observationCamera.copy(observationLook).add(direction.normalize().multiplyScalar(distance));cachedObservationKey='';updatePose();return {pos:observationCamera.clone(),target:observationLook.clone()};}
 // Compare nearby viewpoints before introducing the tool, without rotating the teaching model.
 // This only demonstrates the current view; it does not claim all inner surfaces require a mirror.
 function getDirectView(offset=0){const view=mirrorView(),side=Math.max(-1,Math.min(1,Number.isFinite(offset)?offset:0)),direction=view.pos.clone().sub(view.target);direction.applyAxisAngle(V(0,1,0),side*.18);return {pos:view.target.clone().add(direction),target:view.target.clone()};}
 function mirrorPixelsPerUnit(width){camera.updateMatrixWorld();const a=teeth.localToWorld(V(0,.14,.10)).project(camera),b=teeth.localToWorld(V(.055,.14,.10)).project(camera);return (b.x-a.x)*width*.5;}
 return {getMirrorCenter:()=>reflector.getWorldPosition(V()),mirrorPixelsPerUnit,setMode,setMirrorAvailable,getDirectView,sync,getObservedTarget,getInspectView,rotateInspect:delta=>{inspectAngle+=delta;return getInspectView(part);},mirrorView,diagnostics:()=>({mode:currentMode,mirrorAvailable,mirrorVisible:group.visible&&activeMirror.visible,inspectVisible:group.visible&&inspectMirror.visible,head:headWorld.toArray(),normal:mirrorNormal.toArray(),observed:getObservedTarget(),toothScale:scale,rayEvaluations,aspect:camera.aspect})};
}
