import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {addClinicDetails} from './clinic-details.mjs';
import {createDentalObservation} from './dental-observation.mjs';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {optimizeStaticClinic} from './static-scene-optimizer.mjs';
import {createDoctorDirector} from './doctor-director.mjs';
import {createMirrorDrag} from './mirror-drag.mjs';
import {createClinicPresentation,refineClinicMaterials,createMapGreeting,refineDoctorProportions,createMapHeadPose,placeDoctorAtTeachingPoint} from './clinic-presentation.mjs';
import {createClinicRig,createCompanionRig} from './rig.mjs';
import {createExploration} from './exploration.mjs';
import {createClinicInteractions} from './clinic-interactions.mjs';
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
export async function createWorld(container,{progress,onPick,onMirror,onNear,onInteract,onMissionArrive,exploration=false}){
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;container.appendChild(renderer.domElement);
 const gl=renderer.getContext(),gpuTimer=gl.getExtension('EXT_disjoint_timer_query_webgl2'),debugInfo=gl.getExtension('WEBGL_debug_renderer_info'),gpuQueries=[],gpuDurations=[];
 const deviceInfo={vendor:debugInfo?gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL):gl.getParameter(gl.VENDOR),renderer:debugInfo?gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),timerQuerySupported:!!gpuTimer,pixelRatio:renderer.getPixelRatio(),devicePixelRatio,hardwareConcurrency:navigator.hardwareConcurrency,deviceMemoryGB:navigator.deviceMemory??null};
 function pollGpu(){if(!gpuTimer)return;const disjoint=gl.getParameter(gpuTimer.GPU_DISJOINT_EXT);for(let i=gpuQueries.length-1;i>=0;i--){const query=gpuQueries[i];if(!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))continue;if(!disjoint){gpuDurations.push(gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6);if(gpuDurations.length>120)gpuDurations.shift();}gl.deleteQuery(query);gpuQueries.splice(i,1);}}
 const scene=new THREE.Scene();scene.background=new THREE.Color('#f2ead9');scene.fog=new THREE.Fog('#f2ead9',22,40);
 const pm=new THREE.PMREMGenerator(renderer);const env=new RoomEnvironment();scene.environment=pm.fromScene(env,.04).texture;scene.environmentIntensity=.30;env.dispose();pm.dispose();
 const camera=new THREE.PerspectiveCamera(34,innerWidth/innerHeight,.05,70);camera.position.set(-7.8,7.4,10.8);
 const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,1,0);controls.enableDamping=true;controls.dampingFactor=.09;controls.minDistance=3;controls.maxDistance=18;controls.minPolarAngle=.28;controls.maxPolarAngle=1.4;controls.enablePan=false;
 // Metre-scale window-side sunlight. Existing window mullions cast the actual shadows.
 const hemi=new THREE.HemisphereLight('#fff5e6','#c3a782',.68);scene.add(hemi);
 const key=new THREE.DirectionalLight('#ffe8c5',3.6);key.position.set(6.8,5.4,-2.5);key.target.position.set(.3,0,1.4);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-4.6,right:4.6,top:4.6,bottom:-4.6,near:.1,far:20});key.shadow.bias=-.00008;key.shadow.normalBias=.004;key.shadow.radius=2.3;scene.add(key,key.target);
 const fill=new THREE.DirectionalLight('#e5edff',.55);fill.position.set(-4,4,5);scene.add(fill);
 // Broad warm room bounce preserves the cream walls and the shadow-side wood tones.
 const bounce=new THREE.DirectionalLight('#ffe8c9',.25);bounce.position.set(-2.5,2.5,4);bounce.target.position.set(.4,1,-.6);scene.add(bounce,bounce.target);
 let lighting='sunny',quality='balanced',lastShadowAt=-Infinity;
 const qualityPresets={high:{dpr:1.5,shadowHz:30},balanced:{dpr:1.5,shadowHz:15},performance:{dpr:1,shadowHz:10}};
 const transmissionMaterials=[];
 function applyGlassQuality(){for(const {material,transmission,transparent,opacity,depthWrite} of transmissionMaterials){const physical=quality==='high';material.transmission=physical?transmission:0;material.transparent=physical?transparent:true;material.opacity=physical?opacity:.28;material.depthWrite=physical?depthWrite:false;material.needsUpdate=true;}}
 function setQuality(value){quality=Object.hasOwn(qualityPresets,value)?value:'balanced';renderer.setPixelRatio(Math.min(devicePixelRatio,qualityPresets[quality].dpr));renderer.setSize(innerWidth,innerHeight);deviceInfo.pixelRatio=renderer.getPixelRatio();applyGlassQuality();dirty=80;return quality;}

 const ground=new THREE.Mesh(new THREE.PlaneGeometry(100,100),new THREE.MeshStandardMaterial({color:'#e9dfcb',roughness:.95}));ground.rotation.x=-Math.PI/2;ground.position.y=-.45;ground.receiveShadow=false;scene.add(ground);
 const outsideShadow=new THREE.Mesh(new THREE.PlaneGeometry(100,100),new THREE.ShadowMaterial({color:'#887357',opacity:.13,depthWrite:false}));outsideShadow.name='SoftExteriorContactShadow';outsideShadow.position.z=.001;outsideShadow.receiveShadow=true;ground.add(outsideShadow);
 const loader=new GLTFLoader();const clinic=(await loader.loadAsync('./assets/clinic-contact.glb',e=>progress(e.total?e.loaded/e.total:.2))).scene;scene.add(clinic);clinic.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
 // Preserve the authored image maps; improve oblique sampling and material-scale relief.
 const authoredMaterials=new Set();clinic.traverse(o=>{if(o.isMesh)for(const material of Array.isArray(o.material)?o.material:[o.material])authoredMaterials.add(material);});
 for(const material of authoredMaterials){if(material.transmission>0)transmissionMaterials.push({material,transmission:material.transmission,transparent:material.transparent,opacity:material.opacity,depthWrite:material.depthWrite});for(const key of ['map','normalMap','roughnessMap','metalnessMap'])if(material[key])material[key].anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());if(/oak/i.test(material.name)){material.metalness=0;if(material.normalMap)material.normalScale.multiplyScalar(1.6);}if(/blue_cloth|blue_weave/i.test(material.name)){material.metalness=0;if(material.normalMap)material.normalScale.multiplyScalar(1.35);}if(material.name==='blue_leather'){material.metalness=0;material.roughness=.95;}}
 applyGlassQuality();
 const materialRefinement=refineClinicMaterials({THREE,clinic});
 await addClinicDetails({THREE,clinic,loader});
 const anchors=await fetch('./assets/interaction-anchors.json').then(r=>r.json());const doctorProportions=refineDoctorProportions({THREE,clinic,anchors});const doctorPlacement=placeDoctorAtTeachingPoint({THREE,clinic,anchors});const rig=createClinicRig(clinic,scene,anchors);const companionRig=createCompanionRig(clinic);
 const spot=new THREE.SpotLight('#ffe4a1',0,5,Math.PI/5,.6,2);const emitter=clinic.getObjectByName('A014_amber_window');const emitterPoint=emitter?new THREE.Box3().setFromObject(emitter).getCenter(V()):V(2.3,1.65,-1.3);spot.position.copy(emitterPoint);spot.position.z+=.05;spot.castShadow=false;spot.shadow.mapSize.set(1024,1024);spot.shadow.bias=-.0001;spot.shadow.normalBias=.003;spot.target.position.set(1.8,.9,-.2);scene.add(spot,spot.target);
 const teeth=(await loader.loadAsync('./assets/teeth.glb')).scene;const prop=(await loader.loadAsync('./assets/mirror.glb')).scene;
 // Fit props using the transformed bounds, then place their lowest point on a real support.
 function fitOn(object,width,x,y,z,rotation=0){object.position.set(0,0,0);object.scale.setScalar(1);object.rotation.set(rotation,0,0);object.updateMatrixWorld(true);let b=new THREE.Box3().setFromObject(object),sz=b.getSize(V(0,0,0));object.scale.setScalar(width/Math.max(sz.x,sz.z));object.updateMatrixWorld(true);b.setFromObject(object);const c=b.getCenter(V(0,0,0));object.position.set(x-c.x,y-b.min.y,z-c.z);object.updateMatrixWorld(true);return object;}
 const cart=clinic.getObjectByName('Asset_015'), shelf=clinic.getObjectByName('A015_upper_empty_shelf');
 const shelfBox=new THREE.Box3().setFromObject(shelf||cart),cartX=(shelfBox.min.x+shelfBox.max.x)/2,cartZ=(shelfBox.min.z+shelfBox.max.z)/2,cartY=shelfBox.max.y;
 const tray=new THREE.Mesh(new RoundedBoxGeometry(.69,.035,.43,2,.02),new THREE.MeshStandardMaterial({color:'#d8e2da',metalness:.25,roughness:.4}));tray.name='PreparedInstrumentTray';tray.position.set(cartX,cartY+.018,cartZ);clinic.add(tray);
 const displayTeeth=(await loader.loadAsync('./assets/teeth-display.glb')).scene,displayMirror=(await loader.loadAsync('./assets/mirror-display.glb')).scene;
 const cartMirror=fitOn(displayMirror.clone(true),.36,cartX-.18,cartY+.036,cartZ,-Math.PI/2);cartMirror.name='TrayMouthMirror';clinic.add(cartMirror);
 const cartTeeth=fitOn(displayTeeth.clone(true),.28,cartX+.16,cartY+.036,cartZ);cartTeeth.name='TrayTeachingTeeth';clinic.add(cartTeeth);
 const cabinet=clinic.getObjectByName('Asset_006');const cabinetShelf=clinic.getObjectByName('Reviewed006_Thick_inset_wood_shelf');const cabinetBox=new THREE.Box3().setFromObject(cabinetShelf||cabinet),cabY=cabinetBox.max.y,cabZ=(cabinetBox.min.z+cabinetBox.max.z)/2;
 const cabinetTools=new THREE.Group();cabinetTools.name='CabinetTeachingTools';clinic.add(cabinetTools);
 const cabinetMirror=fitOn(displayMirror.clone(true),.39,-.94,cabY+.005,cabZ,-Math.PI/2);cabinetTools.add(cabinetMirror);
 for(const [file,x,width] of [['tweezers-display',-.54,.34],['probe-display',-.17,.31],['syringe',.12,.24]]){try{const tool=(await loader.loadAsync('./assets/'+file+'.glb')).scene;fitOn(tool,width,x,cabY+.005,cabZ,Math.PI/2);tool.name='Display_'+file.replace('-display','');cabinetTools.add(tool);}catch(error){console.warn('Tool display unavailable',file,error);}}
 const cabinetDoors=[];
 const findRuntime=name=>clinic.getObjectByName(name)||clinic.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
 for(const suffix of ['', '.001']){const door=findRuntime('Reviewed006_Rounded_lower_door'+suffix),knob=findRuntime('Reviewed006_Round_wood_knob'+suffix);if(!door)continue;const db=new THREE.Box3().setFromObject(door),left=db.getCenter(V()).x<-.5,pivot=new THREE.Group();pivot.name='CabinetDoorPivot'+suffix;pivot.position.set(left?db.min.x:db.max.x,db.min.y,db.max.z);clinic.add(pivot);scene.updateMatrixWorld(true);pivot.attach(door);if(knob)pivot.attach(knob);pivot.userData.interactionStation='cabinet';cabinetDoors.push({pivot,sign:left?-1:1});}
 for(const [object,station] of [[cabinetTools,'cabinet'],[tray,'mirror'],[cartMirror,'mirror'],[cartTeeth,'mirror']])object.userData.interactionStation=station;
 const observation=createDentalObservation({THREE,Reflector,clinic,teethSource:teeth,mirrorSource:prop,camera,support:{x:cartX,y:cartY+.036,z:cartZ}});
 const doctorDirector=createDoctorDirector();
 let walker=null,walking=false,labActive=false,mapView=false,friendView=false,stagedView=null;
 if(exploration)walker=createExploration({THREE,scene,clinic,camera,canvas:renderer.domElement,onNear,onInteract,onMissionArrive});
 const clinicInteractions=createClinicInteractions({THREE,clinic});
 const mapGreeting=createMapGreeting({THREE,clinic}),mapHead=createMapHeadPose({THREE,clinic});
 const presentation=createClinicPresentation({THREE,clinic,anchors,greeting:mapGreeting,camera});
 const optimization=optimizeStaticClinic(THREE,clinic);
 let state=null,view=null,mode='room',override=null,transition=null,dirty=80,previous=performance.now(),lastStage='',mirrorTarget=0;let dragStart=null;
 // These are CPU submission timings and observed animation-frame intervals, not GPU timings.
 const frameIntervals=[],renderDurations=[],renderStamps=[],tickDurations=[],logicDurations=[];let lastRenderAt=0,longFrames=0,inactiveGaps=0;
 const sample=(list,value)=>{list.push(value);if(list.length>120)list.shift();};
 function renderFrame(){pollGpu();const shadowRequested=renderer.shadowMap.needsUpdate,shadowDue=performance.now()-lastShadowAt>=1000/qualityPresets[quality].shadowHz;if(shadowRequested&&!shadowDue)renderer.shadowMap.needsUpdate=false;const query=gpuTimer&&gpuQueries.length<8?gl.createQuery():null;if(query)gl.beginQuery(gpuTimer.TIME_ELAPSED_EXT,query);const begin=performance.now();renderer.render(scene,camera);if(shadowRequested&&shadowDue)lastShadowAt=performance.now();else if(shadowRequested)renderer.shadowMap.needsUpdate=true;const end=performance.now();if(query){gl.endQuery(gpuTimer.TIME_ELAPSED_EXT);gpuQueries.push(query);}sample(renderDurations,end-begin);lastRenderAt=end;renderStamps.push(end);while(renderStamps.length&&renderStamps[0]<end-2000)renderStamps.shift();}
 function performanceStats(){const now=performance.now(),mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0,p95=a=>a.length?[...a].sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor(a.length*.95))]:0;const frameMs=mean(frameIntervals),recent=renderStamps.filter(t=>t>now-2000);return {gpuMs:gpuDurations.length?+mean(gpuDurations).toFixed(2):null,gpuP95Ms:gpuDurations.length?+p95(gpuDurations).toFixed(2):null,gpuSamples:gpuDurations.length,rafFps:frameMs?+(1000/frameMs).toFixed(1):0,recentRenderFps:+(recent.length/2).toFixed(1),frameMs:+frameMs.toFixed(2),frameP95Ms:+p95(frameIntervals).toFixed(2),tickCpuMs:+mean(tickDurations).toFixed(2),tickCpuP95Ms:+p95(tickDurations).toFixed(2),logicCpuMs:+mean(logicDurations).toFixed(2),logicCpuP95Ms:+p95(logicDurations).toFixed(2),renderCpuMs:+mean(renderDurations).toFixed(2),renderCpuP95Ms:+p95(renderDurations).toFixed(2),frameSamples:frameIntervals.length,longFramesOver100Ms:longFrames,excludedGapsOver1s:inactiveGaps,renderSamples:renderDurations.length,lastRenderAgeMs:Math.round(now-lastRenderAt),parked:now-lastRenderAt>250,timingScope:'Whole tick CPU and pre-render logic CPU measured separately from RAF interval; render CPU excludes GPU completion. Render FPS uses trailing 2 s; static scenes park.'};}
 function setLighting(value){lighting=value==='soft'?'soft':'sunny';const sunny=lighting==='sunny';key.intensity=sunny?3.45:2.3;hemi.intensity=sunny?.80:.88;fill.intensity=sunny?.60:.75;bounce.intensity=sunny?.35:.36;for(const light of [key,hemi,fill,bounce])light.visible=!labActive;scene.environmentIntensity=labActive?.15:sunny?.22:.28;key.shadow.radius=sunny?2.3:3.5;renderer.shadowMap.needsUpdate=true;dirty=80;}
 const viewpoints={map:{pos:V(-5.8,3.65,9.0),target:V(0,1.1,.2)},room:{pos:exploration?V(-4.139,4.510,7.605):V(-7.8,7.4,10.8),target:exploration?V(-.4225,1.15,.6152):V(0,1,0)},chair:{pos:V(-1.6,3.6,5.4),target:V(1.8,1.12,-.7)},lamp:{pos:V(.1,3.6,4),target:V(2.25,1.65,-1.1)},mirror:{pos:V(0,3.0,7),target:V(0,1,-.15)},model:{pos:V(0,3.7,5),target:V(0,.95,-.15)},inspect:{pos:V(.6,2.8,4.2),target:V(0,1.1,0)}};
 function mapRoomBounds(){const box=new THREE.Box3();clinic.traverse(o=>{if(!o.isMesh)return;for(let p=o;p;p=p.parent)if(p.userData.excludeFromMapFit)return;box.union(new THREE.Box3().setFromObject(o));});return box;}
 function mapViewpoint(){const base=viewpoints.map;if(camera.aspect>=.8)return {pos:base.pos.clone(),target:base.target.clone()};const target=base.target.clone(),back=base.pos.clone().sub(target).normalize(),right=V().crossVectors(V(0,1,0),back).normalize(),up=V().crossVectors(back,right).normalize(),box=mapRoomBounds(),tan=Math.tan(THREE.MathUtils.degToRad(camera.fov)*.5);let distance=base.pos.distanceTo(target);for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){const p=V(x,y,z).sub(target),depth=p.dot(back);distance=Math.max(distance,depth+Math.abs(p.dot(right))/(tan*camera.aspect*.90),depth+Math.abs(p.dot(up))/(tan*.84));}return {pos:target.clone().addScaledVector(back,distance),target};}
 // Frame the authored standing girl. Runtime head/shoulder joints retain the
 // connected source assemblies and do not move the planted feet.
 function friendViewpoint(){
   clinic.updateMatrixWorld(true);
   const girl=clinic.getObjectByName('Asset_010'),face=clinic.getObjectByName('A010_Face'),nose=clinic.getObjectByName('A010_Button_nose');
   if(!girl||!face||!nose)return viewpoints.room;
   const faceBox=new THREE.Box3().setFromObject(face),head=faceBox.getCenter(V()),size=faceBox.getSize(V());
   const forward=new THREE.Box3().setFromObject(nose).getCenter(V()).sub(head);forward.y=0;forward.normalize();
   if(forward.lengthSq()<.5)forward.set(0,0,1);
   const tan=Math.tan(THREE.MathUtils.degToRad(camera.fov)*.5);
   // On a 650 x 737 screen the complete face starts below the y=290 guide.
   // A horizontal eye-level view also keeps the counter out of the foreground.
   const distance=Math.max(size.y/(2*tan*.27),size.x/(2*tan*camera.aspect*.34),2.4);
   const screenHeadY=Math.max(.565,Math.min(.64,290/innerHeight+.17));
   const offset=(screenHeadY-.5)*2*distance*tan;
   const target=head.clone().add(V(0,offset,0)),pos=target.clone().addScaledVector(forward,distance);
   return {pos,target};
 }
 function friendDiagnostics(){
   const girl=clinic.getObjectByName('Asset_010'),face=clinic.getObjectByName('A010_Face');if(!girl||!face)return null;
   const b=new THREE.Box3().setFromObject(face);camera.updateMatrixWorld();const projected=[];
   for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){const p=V(x,y,z).project(camera);projected.push({x:(p.x+1)*innerWidth/2,y:(1-p.y)*innerHeight/2});}
   return {asset:'Asset_010',pose:'connected-rigid-toy',animated:companionRig.stats().active,gesture:companionRig.stats(),active:friendView,headScreenBounds:{left:Math.min(...projected.map(p=>p.x)),right:Math.max(...projected.map(p=>p.x)),top:Math.min(...projected.map(p=>p.y)),bottom:Math.max(...projected.map(p=>p.y))},position:girl.getWorldPosition(V()).toArray()};
 }
 let mapDoctorSnapshot=null;
 const mapArmAxis=V(...anchors.doctor_raise_hand.axis_world).transformDirection(clinic.matrixWorld).transformDirection(new THREE.Matrix4().copy(clinic.getObjectByName('Asset_009').matrixWorld).invert());
 function markDoctorPose(){const doctor=clinic.getObjectByName('Asset_009');doctor.userData.collisionPoseRevision=(doctor.userData.collisionPoseRevision||0)+1;}
 function restoreMapDoctor(){if(!mapDoctorSnapshot)return;for(const item of mapDoctorSnapshot){item.object.position.copy(item.position);item.object.quaternion.copy(item.quaternion);}mapDoctorSnapshot=null;markDoctorPose();clinic.updateMatrixWorld(true);renderer.shadowMap.needsUpdate=true;}
 function faceActor(actor,other,noseName,headName,cameraBias=0){
   clinic.updateMatrixWorld(true);const nose=clinic.getObjectByName(noseName),head=clinic.getObjectByName(headName);if(!nose||!head)return;
   const center=o=>new THREE.Box3().setFromObject(o).getCenter(V()),from=center(head),forward=center(nose).sub(from),toward=new THREE.Box3().setFromObject(other).getCenter(V()).sub(from);
   const actorYaw=Math.atan2(toward.x,toward.z),cameraDirection=viewpoints.map.pos.clone().sub(from),cameraYaw=Math.atan2(cameraDirection.x,cameraDirection.z),delta=THREE.MathUtils.euclideanModulo(cameraYaw-actorYaw+Math.PI,Math.PI*2)-Math.PI;const yaw=actorYaw+THREE.MathUtils.clamp(delta,-cameraBias,cameraBias)-Math.atan2(forward.x,forward.z),parentQ=actor.parent.getWorldQuaternion(new THREE.Quaternion()),turn=new THREE.Quaternion().setFromAxisAngle(V(0,1,0),yaw);
   actor.quaternion.premultiply(parentQ.clone().invert().multiply(turn).multiply(parentQ));clinic.updateMatrixWorld(true);
 }
 function poseMapDoctor(){
   if(mapDoctorSnapshot)return;const doctor=clinic.getObjectByName('Asset_009'),girl=clinic.getObjectByName('Asset_010');if(!doctor||!girl)return;
   const posed=[doctor,girl];doctor.traverse(o=>{if(/^DoctorWalkLeg|^RuntimeDoctorArmPivot|^RuntimeMapGreetingArmPivot|^RuntimeMapDoctorHeadPivot/.test(o.name))posed.push(o);});mapDoctorSnapshot=posed.map(object=>({object,position:object.position.clone(),quaternion:object.quaternion.clone()}));
   for(const o of posed)if(o!==doctor&&o!==girl)o.quaternion.identity();clinic.updateMatrixWorld(true);
   const obstacles=[4,5,6,7,12,13,15,36,41].map(id=>clinic.getObjectByName('Asset_'+String(id).padStart(3,'0'))).filter(Boolean).map(o=>new THREE.Box3().setFromObject(o));
   const beforeTurn=doctor.quaternion.clone();faceActor(doctor,girl,'A009_Nose','A009_Face_head',THREE.MathUtils.degToRad(25));
   const doctorBox=new THREE.Box3().setFromObject(doctor),girlBox=new THREE.Box3().setFromObject(girl).expandByScalar(.04);if(doctorBox.intersectsBox(girlBox)||obstacles.some(b=>doctorBox.intersectsBox(b)))doctor.quaternion.copy(beforeTurn);
   const girlBefore=girl.quaternion.clone();
   faceActor(girl,doctor,'A010_Button_nose','A010_Face',THREE.MathUtils.degToRad(48));const turnedGirl=new THREE.Box3().setFromObject(girl);if(turnedGirl.intersectsBox(new THREE.Box3().setFromObject(doctor))||obstacles.some(b=>turnedGirl.intersectsBox(b)))girl.quaternion.copy(girlBefore);
   const arm=clinic.getObjectByName('RuntimeDoctorArmPivot');if(arm)arm.quaternion.identity();mapGreeting.pose(girl);mapHead.pose(girl);markDoctorPose();
   clinic.updateMatrixWorld(true);renderer.shadowMap.needsUpdate=true;
 }

 const LAB_BACKDROPS={
  tray:{pos:[.4,-2.3,-5.8],rotY:.14,fogNear:8.5,fogFar:18.5},
  cabinet:{pos:[.4,-2.3,-5.8],rotY:.14,fogNear:8.5,fogFar:18.5},
  brush:{pos:[.2,-2.6,-7.8],rotY:.08,fogNear:8.5,fogFar:20},
  atlas:{pos:[1.6,-2.1,-8.8],rotY:-.22,fogNear:7.5,fogFar:17.2},
  sealant:{pos:[.3,-2.4,-6.2],rotY:.10,fogNear:8.5,fogFar:21},
  space:{pos:[.3,-2.4,-6.2],rotY:.10,fogNear:8.5,fogFar:21},
  care:{pos:[.3,-2.4,-6.2],rotY:-.10,fogNear:8.5,fogFar:21},
  trauma:{pos:[.3,-2.4,-6.2],rotY:.12,fogNear:8.5,fogFar:21}
 };
 function setClinicStaging(next={}){
  if(!clinicInteractions)return;
  if(next.reset)clinicInteractions.reset();
  else clinicInteractions.setState(next);
  if(!labActive)clinicInteractions.update(0,!!state?.reduced);
  renderer.shadowMap.needsUpdate=true;dirty=80;
 }
 function focus(name,manual=false){if(labActive)return;mirrorDrag?.cancel();if(name!=='room'||mode!=='room'||mapView){doctorDirector.cancel();mapGreeting.pivot.quaternion.identity();markDoctorPose();}if(name!=='map')restoreMapDoctor();else if(clinicInteractions?.isGirlStaged()||clinicInteractions?.isDoctorStaged())clinicInteractions.reset();const stagedCam=clinicInteractions?.getCameraView(name);stagedView=stagedCam?name:null;mapView=name==='map';friendView=name==='friend'||name==='friend-return';if(mapView)poseMapDoctor();camera.fov=stagedView==='chair-pov'?50:mapView?36:34;camera.updateProjectionMatrix();walking=false;walker?.setEnabled(false);if(friendView){walker?.reset();companionRig.request(name==='friend-return'?'encourage':'greet');}else companionRig.reset();if(manual)override=name;const p=stagedCam||(friendView?friendViewpoint():name==='map'?mapViewpoint():['mirror','model'].includes(name)?observation.mirrorView():name==='inspect'?observation.getInspectView('all'):viewpoints[name]||viewpoints.room);mode=['mirror','model'].includes(name)?'observation':name==='inspect'?'inspect':'room';clinic.visible=true;observation.setMode(mode==='observation'?'mirror':mode);cartMirror.visible=mode==='room';cartTeeth.visible=mode==='room';rig.setVisible?.(true);setLighting(lighting);controls.enabled=mode!=='observation'&&!friendView&&stagedView!=='chair-pov';controls.minDistance=stagedView?1.4:mode==='room'?3:.10;controls.maxDistance=mapView?Math.max(18,p.pos.distanceTo(p.target)*1.2):mode==='room'?18:2;if(scene.fog){scene.fog.near=mapView?Math.max(22,p.pos.distanceTo(p.target)+8):22;scene.fog.far=mapView?Math.max(40,p.pos.distanceTo(p.target)+28):40;}
 transition={from:camera.position.clone(),to:p.pos.clone(),fromTarget:controls.target.clone(),target:p.target.clone(),t:0};if(state?.reduced){camera.position.copy(p.pos);controls.target.copy(p.target);camera.lookAt(controls.target);camera.updateMatrixWorld();transition=null;}dirty=80;}
 function sync(next,v){state=next;view=v;if(state.paused||!view?.mirrorEnabled)mirrorDrag?.cancel();clinicInteractions?.setState({chairAmount:state.chairAmount??0,paused:!!state.paused});spot.intensity=state.lampOn&&!labActive?35:0;spot.target.position.x=1.8+(state.lampAim??0);spot.target.updateMatrixWorld();mirrorTarget=Number.isFinite(state.mirrorX)?state.mirrorX:[-.70,0,.70][state.mirrorPosition??1];if(state.stage!==lastStage){override=null;focus(v.focus);lastStage=state.stage;}observation.sync({...state,mirrorX:mirrorTarget,educationTarget:state.educationTarget||(['mirrorDemo','replayDemo','pausePractice'].includes(state.stage)?'leaf':'star')});cabinetMirror.visible=true;dirty=80;renderer.shadowMap.needsUpdate=true;if(!mirrorDrag?.active)renderFrame();}
 controls.addEventListener('change',()=>{dirty=5;});controls.addEventListener('start',()=>{transition=null;dirty=80;});
 let legacyDrag=0;const mirrorDrag=createMirrorDrag({canvas:renderer.domElement,canDrag:()=>!labActive&&mode==='observation'&&!!view?.mirrorEnabled&&!state?.paused,pixelsPerUnit:()=>observation.mirrorPixelsPerUnit(renderer.domElement.getBoundingClientRect().width),onDelta:delta=>{if(Number.isFinite(state?.mirrorX))onMirror(delta/.15);else{legacyDrag+=delta;while(Math.abs(legacyDrag)>=.7){const step=Math.sign(legacyDrag);onMirror(step);legacyDrag-=step*.7;}}}});addEventListener('blur',()=>mirrorDrag.cancel());
 const ray=new THREE.Raycaster();renderer.domElement.addEventListener('pointerdown',e=>{if(labActive||friendView||mode==='observation')return;dragStart={x:e.clientX,y:e.clientY};});renderer.domElement.addEventListener('pointerup',e=>{if(labActive){dragStart=null;return;}if(walking){dragStart=null;return;}if(!dragStart)return;const dx=e.clientX-dragStart.x,dy=e.clientY-dragStart.y;if(mode==='observation'){dragStart=null;return;}if(Math.hypot(dx,dy)>9){dragStart=null;return;}dragStart=null;if(mode!=='room')return;ray.setFromCamera(new THREE.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),camera);let hit=ray.intersectObjects(clinic.children,true)[0];if(hit){let o=hit.object;while(o&&!/^Asset_\d+$/.test(o.name))o=o.parent;if(o)onPick(Number(o.name.slice(6)));}});
 function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);if(friendView&&!labActive){transition=null;const p=friendViewpoint();camera.position.copy(p.pos);controls.target.copy(p.target);camera.lookAt(controls.target);camera.updateMatrixWorld();}else if(mapView&&!labActive){transition=null;const p=mapViewpoint();controls.maxDistance=Math.max(18,p.pos.distanceTo(p.target)*1.2);if(scene.fog){scene.fog.near=Math.max(22,p.pos.distanceTo(p.target)+8);scene.fog.far=Math.max(40,p.pos.distanceTo(p.target)+28);}camera.position.copy(p.pos);controls.target.copy(p.target);controls.update();}else if(mode==='observation'&&!labActive){transition=null;const p=observation.mirrorView();camera.position.copy(p.pos);controls.target.copy(p.target);camera.lookAt(controls.target);camera.updateMatrixWorld();}dirty=80;}addEventListener('resize',resize);
 function tick(now){const tickStart=performance.now();requestAnimationFrame(tick);const rawFrameMs=now-previous,dt=Math.min(rawFrameMs/1000,.05);previous=now;if(!state)return;if(rawFrameMs>0&&rawFrameMs<1000){sample(frameIntervals,rawFrameMs);if(rawFrameMs>100)longFrames++;}else if(rawFrameMs>=1000)inactiveGaps++;let moving=false;if(transition){transition.t+=dt/(state.reduced?.001:.8);let t=Math.min(transition.t,1),ease=t*t*(3-2*t);camera.position.lerpVectors(transition.from,transition.to,ease);controls.target.lerpVectors(transition.fromTarget,transition.target,ease);if(mode==='observation'||friendView||stagedView==='chair-pov'){camera.lookAt(controls.target);camera.updateMatrixWorld();}if(t>=1)transition=null;moving=true;}for(const {pivot,sign} of cabinetDoors){const goal=exploration&&(state.educational||state.cabinetOpen)?sign*1.05:0;const before=pivot.rotation.y;pivot.rotation.y=state.reduced?goal:THREE.MathUtils.damp(before,goal,8,dt);if(Math.abs(before-goal)>.001)renderer.shadowMap.needsUpdate=true;moving=Math.abs(before-goal)>.001||moving;}if(!labActive){const companionMoving=companionRig.update(dt,!!state.paused,!!state.reduced);if(companionMoving)renderer.shadowMap.needsUpdate=true;moving=companionMoving||moving;const staged=Boolean(clinicInteractions?.isGirlStaged()||clinicInteractions?.isDoctorStaged());const rigMoving=mapView||friendView||mode!=='room'?false:rig.update({...doctorDirector.rigState(state),stagedActors:staged},dt,!!state.reduced);if(rigMoving)renderer.shadowMap.needsUpdate=true;moving=rigMoving||moving;doctorDirector.advance(dt,state.paused);const presenting=presentation.update(doctorDirector.presentationState(state),dt,!mapView&&!friendView&&mode==='room'&&!staged);if(presenting)renderer.shadowMap.needsUpdate=true;moving=presenting||moving;const stagingMoving=clinicInteractions?clinicInteractions.update(dt,!!state.reduced):false;if(stagingMoving){renderer.shadowMap.needsUpdate=true;moving=true;}if(stagedView==='chair-pov'&&!transition&&clinicInteractions){const povCam=clinicInteractions.getCameraView('chair-pov');if(povCam){camera.position.copy(povCam.pos);controls.target.copy(povCam.target);camera.lookAt(controls.target);camera.updateMatrixWorld();}}if(walking){const walkMoving=walker.update(dt);if(walkMoving)renderer.shadowMap.needsUpdate=true;moving=walkMoving||moving;}else if(controls.enabled)controls.update();}sample(logicDurations,performance.now()-tickStart);if(dirty>0||moving){renderFrame();dirty--;}sample(tickDurations,performance.now()-tickStart);}
 requestAnimationFrame(tick);resize();
 function explore(keepSpot=false){const wasPose=clinicInteractions?.stats?.().pose;clinicInteractions?.setState({pose:'stand',doctorSpot:'default',pov:false,sinkOn:false,keepPosition:keepSpot});if(keepSpot&&wasPose&&wasPose!=='stand'){const spot=clinicInteractions.standUpSpot(wasPose);walker?.placeAt?.(spot.x,spot.z);}stagedView=null;walker?.setMissionTarget?.(null);focus('room');transition=null;controls.enabled=false;walking=true;walker?.setEnabled(true);dirty=80;}
 function startGuidedWalk(stationId,fromPose=null){
  const activePose=fromPose||clinicInteractions?.stats?.().pose;
  clinicInteractions?.setState({pose:'stand',doctorSpot:'default',pov:false,sinkOn:false,keepPosition:true});
  if(activePose&&activePose!=='stand'&&clinicInteractions){
   const spot=clinicInteractions.standUpSpot(activePose);
   walker?.placeAt?.(spot.x,spot.z);
  }
  stagedView=null;mapView=false;friendView=false;mode='room';
  mirrorDrag?.cancel();companionRig.reset();doctorDirector.cancel();restoreMapDoctor();
  camera.fov=34;camera.updateProjectionMatrix();
  clinic.visible=true;observation.setMode('room');cartMirror.visible=true;cartTeeth.visible=true;
  setLighting(lighting);
  transition=null;controls.enabled=false;walking=true;
  walker?.setEnabled(true);
  walker?.setMissionTarget?.(stationId);
  renderer.shadowMap.needsUpdate=true;dirty=80;
 }
 function walkToStation(stationId){const ok=walker?.walkToStation?.(stationId);dirty=80;return !!ok;}
 function clearGuidedWalk(){walker?.setMissionTarget?.(null);dirty=80;}
 function setLabActive(value,labKind=''){companionRig.reset();doctorDirector.cancel();mapGreeting.pivot.quaternion.identity();markDoctorPose();mirrorDrag.cancel();walker?.setMissionTarget?.(null);labActive=!!value;if(labActive){restoreMapDoctor();clinicInteractions?.reset();stagedView=null;mapView=false;friendView=false;camera.fov=34;camera.updateProjectionMatrix();const b=LAB_BACKDROPS[labKind]||{pos:[.3,-2.4,-6.2],rotY:.1,fogNear:8.5,fogFar:21};clinic.position.set(...b.pos);clinic.rotation.set(0,b.rotY,0);clinic.updateMatrixWorld(true);scene.fog=new THREE.Fog('#f2ead9',b.fogNear,b.fogFar);}else{clinic.position.set(0,0,0);clinic.rotation.set(0,0,0);clinic.updateMatrixWorld(true);scene.fog=new THREE.Fog('#f2ead9',22,40);}renderer.shadowMap.needsUpdate=true;transition=null;walking=false;walker?.setEnabled(false);controls.enabled=false;clinic.visible=true;ground.visible=!labActive;spot.intensity=!labActive&&state?.lampOn?35:0;observation.setMode('room');setLighting(lighting);dirty=80;if(!labActive)explore();}
 function inspectPart(part){const p=observation.getInspectView(part);transition=null;camera.position.copy(p.pos);controls.target.copy(p.target);controls.update();dirty=80;}
 function requestDoctorExplanation(){const result=doctorDirector.request();dirty=80;return result;}
 function getMirrorGuide(){if(labActive||mode!=='observation'||state?.paused)return null;camera.updateMatrixWorld();const p=observation.getMirrorCenter().project(camera),rect=renderer.domElement.getBoundingClientRect(),visible=Math.abs(p.x)<=1&&Math.abs(p.y)<=1&&p.z>=-1&&p.z<=1;return {source:visible?{x:rect.left+(p.x+1)*rect.width/2,y:rect.top+(1-p.y)*rect.height/2,label:'按住镜面'}:null,gesture:'scrub',title:'口镜 · 观察另一面',action:'按住镜面左右慢慢移动，让图案映入镜中',dragging:mirrorDrag.active,canZoom:false,complete:false};}
 function visibleGeometryBudget(){const groups={};scene.traverseVisible(o=>{if(!o.isMesh)return;let a=o;while(a.parent&&a.parent!==clinic&&a.parent!==scene)a=a.parent;const name=a.name||a.type;groups[name]=(groups[name]||0)+(o.geometry.index?.count??o.geometry.attributes.position?.count??0)/3;});return groups;}
 function setMirrorAvailable(value){observation.setMirrorAvailable(value);dirty=80;}
 function lookAtTeachingModel(offset){const p=observation.getDirectView(offset);transition=null;camera.position.copy(p.pos);controls.target.copy(p.target);camera.lookAt(controls.target);camera.updateMatrixWorld();dirty=80;}
 return {sync,explore,startGuidedWalk,walkToStation,clearGuidedWalk,setClinicStaging,setCompanionAction:action=>{const result=companionRig.request(action);dirty=80;return result;},setMirrorAvailable,lookAtTeachingModel,requestDoctorExplanation,getMirrorGuide,setLabActive,getLabContext:()=>({THREE,scene,camera,canvas:renderer.domElement,loader,invalidate:()=>{dirty=80;renderer.shadowMap.needsUpdate=true;}}),inspectPart,rotateInspect:delta=>{const p=observation.rotateInspect(delta);transition=null;camera.position.copy(p.pos);controls.target.copy(p.target);controls.update();dirty=80;},getObservedTarget:()=>observation.getObservedTarget(),setLighting,setQuality,rotateCamera:delta=>{walker?.rotateCamera?.(delta);dirty=80;},resetCamera:()=>{walker?.resetCamera?.();dirty=80;},setMove:(id,pressed)=>walker?.setMove(id,pressed),stopWalking:()=>{walking=false;walker?.setEnabled(false);},interact:()=>walker?.interact(),resetPlayer:()=>walker?.reset(),setReduced:v=>walker?.setReduced?.(v),getPosition:()=>walker?.getPosition(),focus:(n)=>focus(n,true),returnTask:()=>{override=null;focus(view.focus);},stats:()=>({device:deviceInfo,quality,shadowUpdateHz:qualityPresets[quality].shadowHz,runtimeAsset:'clinic-contact.glb',contactShading:{offlineSamples:32,extraRuntimePasses:0,extraRuntimeDrawCalls:0},doctor:doctorDirector.stats(),doctorPlacement,presentation:presentation.stats(),doctorProportions,materialRefinement,clinicStaging:clinicInteractions?.stats()||null,visibleGeometry:visibleGeometryBudget(),triangles:renderer.info.render.triangles,calls:renderer.info.render.calls,navigation:walker?.diagnostics(),loaded:true,labActive,mapView,stagedView,friend:friendDiagnostics(),mapDoctorTemporary:!!mapDoctorSnapshot,doctorPosition:clinic.getObjectByName('Asset_009')?.getWorldPosition(V()).toArray(),optimization,performance:performanceStats(),mode,lighting,lightRig:{key:key.intensity,hemisphere:hemi.intensity,fill:fill.intensity,bounce:bounce.intensity,environment:scene.environmentIntensity,shadowBias:key.shadow.bias,shadowNormalBias:key.shadow.normalBias,sunPosition:key.position.toArray(),sunTarget:key.target.position.toArray(),shadowFilter:'PCF',shadowRadius:key.shadow.radius},exposure:renderer.toneMappingExposure,mirrorX:mirrorTarget,observation:observation.diagnostics(),camera:camera.position.toArray(),clinicVisible:clinic.visible,walking,hidden:document.hidden,stage:state?.stage,canvas:[renderer.domElement.width,renderer.domElement.height],frames:renderer.info.render.frame}),dispose:()=>{mirrorDrag.dispose();for(const q of gpuQueries)gl.deleteQuery(q);renderer.dispose();}};
}
