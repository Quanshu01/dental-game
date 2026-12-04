/** Navigable floor and rigid toy walk cycle. No physics or skeletal-human claims. */
export function isWalkable(x,z,bounds,obstacles,radius=.22){
 if(x<bounds.minX+radius||x>bounds.maxX-radius||z<bounds.minZ+radius||z>bounds.maxZ-radius)return false;
 return !obstacles.some(b=>x>b.minX-radius&&x<b.maxX+radius&&z>b.minZ-radius&&z<b.maxZ+radius);
}
/** Permit outward recovery only when a moving guide already overlaps the player. */
export function canStepFromOverlap(from,to,bounds,obstacles,doctorBox,radius=.23){
 if(!doctorBox)return isWalkable(to.x,to.z,bounds,obstacles,radius);
 if(!isWalkable(to.x,to.z,bounds,obstacles.filter(b=>b!==doctorBox),radius))return false;
 const b=doctorBox;
 const separation=p=>Math.max(b.minX-radius-p.x,p.x-b.maxX-radius,b.minZ-radius-p.z,p.z-b.maxZ-radius);
 if(separation(from)>=0)return isWalkable(to.x,to.z,bounds,obstacles,radius);
 const cx=(b.minX+b.maxX)/2,cz=(b.minZ+b.maxZ)/2;
 return (to.x-from.x)*(from.x-cx)>=0&&(to.z-from.z)*(from.z-cz)>=0&&separation(to)>separation(from)+1e-9;
}
export function findFloorPath(start,end,bounds,obstacles,radius=.22){
 const step=.16, nx=Math.ceil((bounds.maxX-bounds.minX)/step)+1,nz=Math.ceil((bounds.maxZ-bounds.minZ)/step)+1;
 const point=i=>({x:bounds.minX+(i%nx)*step,z:bounds.minZ+Math.floor(i/nx)*step});
 const nearest=p=>{let best=-1,d=Infinity;for(let i=0;i<nx*nz;i++){const q=point(i);if(!isWalkable(q.x,q.z,bounds,obstacles,radius))continue;let v=(p.x-q.x)**2+(p.z-q.z)**2;if(v<d){d=v;best=i;}}return best;};
 const from=nearest(start);let to=nearest(end);if(from<0||to<0)return [];
 const queue=[from],prev=new Map([[from,-1]]);let cursor=0;
 while(cursor<queue.length){let i=queue[cursor++];if(i===to)break;const x=i%nx,z=Math.floor(i/nx);for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){let xx=x+dx,zz=z+dz,j=zz*nx+xx;if(xx<0||xx>=nx||zz<0||zz>=nz||prev.has(j))continue;const p=point(j);if(!isWalkable(p.x,p.z,bounds,obstacles,radius))continue;prev.set(j,i);queue.push(j);}}
 if(!prev.has(to)){let best=Infinity;for(const i of prev.keys()){const p=point(i),d=(p.x-end.x)**2+(p.z-end.z)**2;if(d<best){best=d;to=i;}}}const path=[];for(let i=to;i!==from;i=prev.get(i))path.unshift(point(i));if(isWalkable(end.x,end.z,bounds,obstacles,radius)&&Math.hypot(point(to).x-end.x,point(to).z-end.z)<step*1.5)path.push({...end});return path;
}
/** Explicit pointing wins; a nearby guide must not steal an object's prompt. */
export function chooseInteractionStation(stations,position,clickedStation=null){
 const candidates=stations.map(station=>{const b=station.box;return {station,distance:Math.hypot(Math.max(b.min.x-position.x,0,position.x-b.max.x),Math.max(b.min.z-position.z,0,position.z-b.max.z))};}).filter(c=>c.distance<(c.station.id==='lamp'?.6:.85));
 const clicked=candidates.find(c=>c.station.id===clickedStation);if(clicked)return clicked;
 const props=candidates.filter(c=>c.station.id!=='doctor');
 const lamp=props.find(c=>c.station.id==='lamp');if(lamp)return lamp;
 return (props.length?props:candidates).sort((a,b)=>a.distance-b.distance)[0]||null;
}
export function stationForObject(object,stations){
 for(let o=object;o;o=o.parent){
  const id=o.userData?.interactionStation;
  const station=stations.find(s=>id?s.id===id:s.object===o);if(station)return station;
 }
 return null;
}
export function createExploration({THREE,scene,clinic,camera,canvas,onNear=()=>{},onInteract=()=>{},onMissionArrive=()=>{}}){
 scene.updateMatrixWorld(true);const girl=clinic.getObjectByName('Asset_010');if(!girl)throw Error('Missing player Asset_010');
 const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),home=girl.position.clone(),homeQ=girl.quaternion.clone();
 const startWorld=girl.getWorldPosition(V()),floorY=new THREE.Box3().setFromObject(girl).min.y;
 const radius=.23,bounds={minX:-3.18,maxX:3.18,minZ:-2.30,maxZ:3.0};
 const boxes=new Map(),obstacles=[];
 for(const id of [4,5,6,7,9,12,13,15,36,41]){const obj=clinic.getObjectByName(`Asset_${String(id).padStart(3,'0')}`);if(!obj)continue;const b=new THREE.Box3().setFromObject(obj);if(b.isEmpty())continue;const box={minX:b.min.x,maxX:b.max.x,minZ:b.min.z,maxZ:b.max.z};boxes.set(id,box);obstacles.push(box);}
 const stations=[['doctor','问问林医生',9],['sofa','坐候诊沙发 / 开启主线',5],['chair','坐上牙科椅试试',12],['mirror','去器械车做实验',15],['sink','去洗手台开水龙头',7],['cabinet','打开工具柜',6]].map(([id,label,asset])=>{const o=clinic.getObjectByName(`Asset_${String(asset).padStart(3,'0')}`);const b=o?new THREE.Box3().setFromObject(o):null;return {id,label,object:o,box:b};}).filter(s=>s.box&&!s.box.isEmpty());
 // The doctor is a moving body: reuse one box in the obstacle list and refresh
 // both its trigger and footprint from the current world transform, never its old spot.
 const doctorStation=stations.find(s=>s.id==='doctor'),doctorBox=boxes.get(9);
 const doctorMatrix=new THREE.Matrix4();doctorMatrix.elements.fill(NaN);let doctorPoseRevision=-1;
 function refreshDoctor(){
  if(!doctorStation)return;
  const o=doctorStation.object;o.updateWorldMatrix(true,false);const revision=o.userData.collisionPoseRevision||0;
  if(doctorMatrix.equals(o.matrixWorld)&&doctorPoseRevision===revision)return;
  doctorPoseRevision=revision;o.updateWorldMatrix(false,true);doctorMatrix.copy(o.matrixWorld);doctorStation.box.setFromObject(o);
  const b=doctorStation.box;
  if(doctorBox)Object.assign(doctorBox,{minX:b.min.x,maxX:b.max.x,minZ:b.min.z,maxZ:b.max.z});
 }
 // A floor-mounted lamp pedal gives the overhead fixture a reachable physical control.
 const pedal=new THREE.Group();pedal.name='ExploreLampPedal';pedal.visible=false;pedal.position.set(1.14,floorY,.45);scene.add(pedal);
 const pedalBody=new THREE.Mesh(new THREE.BoxGeometry(.27,.055,.35),new THREE.MeshStandardMaterial({color:'#d4a34a',roughness:.45,metalness:.25}));pedalBody.position.y=.04;pedalBody.castShadow=true;pedal.add(pedalBody);
 const pedalTop=new THREE.Mesh(new THREE.BoxGeometry(.22,.02,.27),new THREE.MeshStandardMaterial({color:'#f9d77f',roughness:.65}));pedalTop.position.y=.075;pedal.add(pedalTop);
 const lampStem=new THREE.Mesh(new THREE.CylinderGeometry(.009,.009,.12,8),new THREE.MeshStandardMaterial({color:'#637d75'}));lampStem.rotation.x=Math.PI/2;lampStem.position.set(0,.091,.015);pedal.add(lampStem);
 const lampIcon=new THREE.Mesh(new THREE.ConeGeometry(.045,.045,12),new THREE.MeshStandardMaterial({color:'#637d75'}));lampIcon.rotation.x=Math.PI/2;lampIcon.position.set(0,.095,-.055);pedal.add(lampIcon);
 const pedalRing=new THREE.Mesh(new THREE.RingGeometry(.23,.26,40),new THREE.MeshBasicMaterial({color:'#f6cb63',side:THREE.DoubleSide,transparent:true,opacity:.85,depthWrite:false}));pedalRing.rotation.x=-Math.PI/2;pedalRing.position.y=.012;pedal.add(pedalRing);
 scene.updateMatrixWorld(true);stations.push({id:'lamp',label:'踩亮口腔检查灯',object:pedal,box:new THREE.Box3().setFromObject(pedalBody)});
 // Articulated lower legs and shoes stay attached to two hip pivots; original mesh geometry is untouched.
 const legs=[];
 for(const side of ['-1','1']){const parts=[];girl.traverse(o=>{if(o.isMesh&&new RegExp('^A010_(Leg|Sock|Sock_cuff|Blue_upper|Sole|Shoe_seam|Strap|Toe_cap)_'+side+'(?:_|$)').test(o.name))parts.push(o);});if(!parts.length)continue;
  const leg=parts.find(o=>o.name===`A010_Leg_${side}`);if(!leg)continue;const bb=new THREE.Box3().setFromObject(leg);const p=bb.getCenter(V());p.y=bb.max.y;const joint=new THREE.Group();joint.name='ExploreLeg_'+side;joint.position.copy(girl.worldToLocal(p));girl.add(joint);scene.updateMatrixWorld(true);for(const o of parts)joint.attach(o);legs.push(joint);
 }
 const halo=new THREE.Mesh(new THREE.RingGeometry(.28,.34,48),new THREE.MeshBasicMaterial({color:'#f4c566',transparent:true,opacity:.8,depthWrite:false,side:THREE.DoubleSide}));halo.name='ExplorePlayerHalo';halo.visible=false;halo.rotation.x=-Math.PI/2;halo.position.y=floorY+.015;scene.add(halo);
 const destination=new THREE.Mesh(new THREE.RingGeometry(.12,.17,32),new THREE.MeshBasicMaterial({color:'#fff2a4',transparent:true,opacity:.9,depthWrite:false,side:THREE.DoubleSide}));destination.rotation.x=-Math.PI/2;destination.visible=false;scene.add(destination);
 const beacon=new THREE.Mesh(new THREE.RingGeometry(.40,.44,48),new THREE.MeshBasicMaterial({color:'#a2e8bd',transparent:true,opacity:.7,depthWrite:false,side:THREE.DoubleSide}));beacon.rotation.x=-Math.PI/2;beacon.visible=false;scene.add(beacon);
 const MISSION_SPOTS={sofa:{x:-.65,z:1.10},chair:{x:.92,z:-.45},sink:{x:.70,z:-1.38},mirror:{x:1.72,z:2.02},cabinet:{x:-.46,z:-1.34}};
 const missionRing=new THREE.Mesh(new THREE.RingGeometry(.34,.45,48),new THREE.MeshBasicMaterial({color:'#2fa884',transparent:true,opacity:.88,depthWrite:false,side:THREE.DoubleSide}));missionRing.name='ExploreMissionRing';missionRing.rotation.x=-Math.PI/2;missionRing.visible=false;scene.add(missionRing);
 const missionArrow=new THREE.Mesh(new THREE.ConeGeometry(.14,.28,16),new THREE.MeshStandardMaterial({color:'#f2b84b',emissive:'#c98a1d',emissiveIntensity:.35,roughness:.35}));missionArrow.name='ExploreMissionArrow';missionArrow.rotation.x=Math.PI;missionArrow.visible=false;scene.add(missionArrow);
 const dotGeo=new THREE.CircleGeometry(.055,16),dotMat=new THREE.MeshBasicMaterial({color:'#f2c15a',transparent:true,opacity:.82,depthWrite:false,side:THREE.DoubleSide});
 const missionDots=Array.from({length:14},(_,i)=>{const d=new THREE.Mesh(dotGeo,dotMat);d.name='ExploreMissionDot_'+i;d.rotation.x=-Math.PI/2;d.visible=false;scene.add(d);return d;});
 let missionTarget=null,missionTime=0,missionDwell=0,missionBreadcrumbTimer=0;
 let enabled=false,reduced=false,path=[],near=null,keys=new Set(),walkTime=0,gait=0,lastNear='',pointer=null,returningCamera=false;
 let clickedStation=null,stalled=0;let facing=0;const ray=new THREE.Raycaster(),plane=new THREE.Plane(V(0,1,0),-floorY),hit=V(),position=startWorld.clone();
 // Keep the camera on the dollhouse's open front. A lower, nearer perspective
 // gives furniture depth while the weighted follow target keeps the room readable.
 const cameraDefaults={yaw:-28*Math.PI/180,pitch:23*Math.PI/180,distance:8.6};
 let cameraYaw=cameraDefaults.yaw,cameraPitch=cameraDefaults.pitch,cameraDistance=cameraDefaults.distance,orbitPointer=null;
 const camOffset=V(),look=V(),desired=V(),right=V(),forward=V(),movement=V();
 function rotateCamera(delta){if(!Number.isFinite(delta))return;cameraYaw=THREE.MathUtils.clamp(cameraYaw+delta,cameraDefaults.yaw-35*Math.PI/180,cameraDefaults.yaw+35*Math.PI/180);returningCamera=true;}
 function resetCamera(){cameraYaw=cameraDefaults.yaw;cameraPitch=cameraDefaults.pitch;cameraDistance=cameraDefaults.distance;returningCamera=true;}
 function cameraTarget(){
  look.set(position.x*.65,1.15,position.z*.52);
  camOffset.set(Math.sin(cameraYaw)*Math.cos(cameraPitch)*cameraDistance,Math.sin(cameraPitch)*cameraDistance,Math.cos(cameraYaw)*Math.cos(cameraPitch)*cameraDistance);
  desired.copy(look).add(camOffset);desired.z=Math.max(3.8,desired.z);
 }

 const headingQ=new THREE.Quaternion(),up=V(0,1,0);
 function clear(){pointer=null;orbitPointer=null;clickedStation=null;stalled=0;keys.clear();path=[];destination.visible=false;}
 function refreshMissionVisuals(recomputeTrail=false){
  const spot=missionTarget?MISSION_SPOTS[missionTarget]:null;
  const show=enabled&&!!spot;
  missionRing.visible=show;
  missionArrow.visible=show;
  if(!show){for(const d of missionDots)d.visible=false;return;}
  const station=stations.find(s=>s.id===missionTarget);
  missionRing.position.set(spot.x,floorY+.026,spot.z);
  const pulse=reduced?1:1+.10*Math.sin(missionTime*4.5);
  missionRing.scale.setScalar(pulse);
  const ax=station?(station.box.min.x+station.box.max.x)/2:spot.x;
  const az=station?(station.box.min.z+station.box.max.z)/2:spot.z;
  const ay=(station?Math.min(2.05,station.box.max.y+.36):1.65)+(reduced?0:.08*Math.sin(missionTime*4));
  missionArrow.position.set(ax,ay,az);
  if(!reduced)missionArrow.rotation.y=missionTime*1.8;
  if(recomputeTrail){
   const trail=findFloorPath(position,spot,bounds,obstacles,radius);
   const usable=trail.length>2?trail.slice(1,-1):[];
   const step=Math.max(1,Math.ceil(usable.length/missionDots.length));
   let idx=0;
   for(let i=0;i<usable.length&&idx<missionDots.length;i+=step){
    missionDots[idx].position.set(usable[i].x,floorY+.022,usable[i].z);
    missionDots[idx].visible=true;idx++;
   }
   for(;idx<missionDots.length;idx++)missionDots[idx].visible=false;
  }
 }
 function setMissionTarget(stationId){
  missionTarget=stationId&&MISSION_SPOTS[stationId]?stationId:null;
  missionDwell=0;missionBreadcrumbTimer=0;
  refreshMissionVisuals(true);
 }
 function walkToStation(stationId){
  if(!enabled)return false;
  const spot=MISSION_SPOTS[stationId];
  const station=stations.find(s=>s.id===stationId);
  if(!spot&&!station)return false;
  refreshDoctor();
  const goal=spot||{x:(station.box.min.x+station.box.max.x)/2,z:(station.box.min.z+station.box.max.z)/2};
  clickedStation=stationId;
  path=findFloorPath(position,goal,bounds,obstacles,radius);
  if(path.length){
   const p=path[path.length-1];
   destination.position.set(p.x,floorY+.02,p.z);
   destination.visible=true;
   return true;
  }
  return false;
 }
 function placeAt(x,z,yaw=null){
  const safe=isWalkable(x,z,bounds,obstacles,radius)?{x,z}:(findFloorPath(startWorld,{x,z},bounds,obstacles,radius).at(-1)||{x:startWorld.x,z:startWorld.z});
  position.set(safe.x,floorY,safe.z);
  girl.position.copy(girl.parent.worldToLocal(position.clone()));
  if(Number.isFinite(yaw)){facing=yaw;headingQ.setFromAxisAngle(up,facing-Math.PI/7.2);girl.quaternion.copy(headingQ).multiply(homeQ);}
  clear();gait=0;for(const l of legs)l.rotation.x=0;
  clinic.updateMatrixWorld(true);
 }
 function setEnabled(value){enabled=Boolean(value);clear();halo.visible=enabled;pedal.visible=enabled;beacon.visible=false;if(enabled){position.copy(girl.getWorldPosition(V()));position.y=floorY;returningCamera=true;refreshMissionVisuals(true);}else{near=null;lastNear='';onNear(null);for(const leg of legs)leg.rotation.x=0;refreshMissionVisuals(false);}}
 function setReduced(value){reduced=Boolean(value);if(reduced){gait=0;for(const leg of legs)leg.rotation.x=0;}}
 function interact(){if(enabled&&near)onInteract(near.id);}
 function setMove(id,pressed){const k=({up:'w',down:'s',left:'a',right:'d'})[id]||id;if(pressed){clickedStation=null;keys.add(k);path=[];destination.visible=false;}else keys.delete(k);}
 function keydown(e){if(!enabled||e.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;let k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','shift'].includes(k)){e.preventDefault();clickedStation=null;keys.add(k);path=[];destination.visible=false;}if((k==='q'||k==='r')&&!e.repeat){e.preventDefault();rotateCamera((k==='q'?-1:1)*Math.PI/8);}if(k==='e'&&!e.repeat){e.preventDefault();interact();}}
 function keyup(e){keys.delete(e.key.toLowerCase());}
 function down(e){if(!enabled)return;if(e.button===2){e.preventDefault();clear();orbitPointer={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture?.(e.pointerId);}else if(e.button===0&&!orbitPointer)pointer=[e.clientX,e.clientY];}
 function orbitMove(e){if(!enabled||!orbitPointer||e.pointerId!==orbitPointer.id)return;e.preventDefault();rotateCamera(-(e.clientX-orbitPointer.x)*.006);cameraPitch=THREE.MathUtils.clamp(cameraPitch+(e.clientY-orbitPointer.y)*.004,18*Math.PI/180,33*Math.PI/180);orbitPointer.x=e.clientX;orbitPointer.y=e.clientY;}
 function wheel(e){if(!enabled)return;e.preventDefault();cameraDistance=THREE.MathUtils.clamp(cameraDistance+e.deltaY*.006,6.8,10.4);returningCamera=true;}
 function contextMenu(e){if(enabled)e.preventDefault();}
 function cancelPointer(){pointer=null;orbitPointer=null;}

 function release(e){if(orbitPointer&&e.pointerId===orbitPointer.id){orbitPointer=null;pointer=null;return;}if(e.button!==0||!enabled||!pointer)return;let moved=Math.hypot(pointer[0]-e.clientX,pointer[1]-e.clientY);pointer=null;if(moved>10)return;const r=canvas.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),camera);if(!ray.ray.intersectPlane(plane,hit))return;
  refreshDoctor();clickedStation=null;let target={x:hit.x,z:hit.z};const intersections=ray.intersectObjects([...clinic.children,pedal],true);const picked=intersections.find(i=>!isPlayer(i.object));if(picked){const station=stationForObject(picked.object,stations);if(station){clickedStation=station.id;const b=station.box;target={x:Math.max(b.min.x,Math.min(position.x,b.max.x)),z:Math.max(b.min.z,Math.min(position.z,b.max.z))};}}
  path=findFloorPath(position,target,bounds,obstacles,radius);if(path.length){const p=path[path.length-1];destination.position.set(p.x,floorY+.02,p.z);destination.visible=true;}
 }
 function isPlayer(o){while(o){if(o===girl)return true;o=o.parent;}return false;}
 addEventListener('keydown',keydown);addEventListener('keyup',keyup);addEventListener('blur',clear);canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointerup',release);canvas.addEventListener('pointermove',orbitMove);canvas.addEventListener('pointercancel',cancelPointer);canvas.addEventListener('wheel',wheel,{passive:false});canvas.addEventListener('contextmenu',contextMenu);
 function update(dt){if(!enabled)return false;refreshDoctor();dt=Math.min(Math.max(dt,0),.05);movement.set(0,0,0);forward.copy(camera.position).sub(position);forward.y=0;forward.normalize();right.set(forward.z,0,-forward.x);
  const x=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft')),z=Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'));movement.addScaledVector(right,x).addScaledVector(forward,z);
  if(!movement.lengthSq()&&path.length){const p=path[0];movement.set(p.x-position.x,0,p.z-position.z);if(movement.length()<.07){path.shift();if(!path.length)destination.visible=false;movement.set(0,0,0);}}
  let moved=false;if(movement.lengthSq()>.00001){movement.normalize();const step=(keys.has('shift')?1.8:1.25)*dt;let nx=position.x+movement.x*step,nz=position.z+movement.z*step;if(canStepFromOverlap(position,{x:nx,z:position.z},bounds,obstacles,doctorBox,radius)){moved||=Math.abs(nx-position.x)>.00001;position.x=nx;}if(canStepFromOverlap(position,{x:position.x,z:nz},bounds,obstacles,doctorBox,radius)){moved||=Math.abs(nz-position.z)>.00001;position.z=nz;}
   const wanted=Math.atan2(movement.x,movement.z);facing+=Math.atan2(Math.sin(wanted-facing),Math.cos(wanted-facing))*(reduced?1:Math.min(1,dt*13));headingQ.setFromAxisAngle(up,facing-Math.PI/7.2);girl.quaternion.copy(headingQ).multiply(homeQ);
  }
  // A walking guide may temporarily cross a clicked route. Replan toward the
  // original destination instead of walking in place against a stale route.
  if(path.length&&!moved&&movement.lengthSq()>.00001){stalled+=dt;if(stalled>.3){const end={...path[path.length-1]};path=findFloorPath(position,end,bounds,obstacles,radius);stalled=0;if(!path.length)destination.visible=false;}}else stalled=0;
  girl.position.copy(girl.parent.worldToLocal(position.clone()));gait=reduced?0:THREE.MathUtils.damp(gait,moved?1:0,14,dt);if(moved&&!reduced)walkTime+=dt*10;for(let i=0;i<legs.length;i++)legs[i].rotation.x=Math.sin(walkTime+i*Math.PI)*.22*gait;
  halo.position.set(position.x,floorY+.015,position.z);halo.material.opacity=reduced?.7:.65+.1*Math.sin(walkTime*.5);
  cameraTarget();const cameraChanged=camera.position.distanceTo(desired)>.0001;camera.position.lerp(desired,reduced?1:1-Math.exp(-dt*(returningCamera?5:7)));camera.lookAt(look);if(camera.position.distanceTo(desired)<.02)returningCamera=false;
  const selected=chooseInteractionStation(stations,position,clickedStation),best=selected?.station,dist=selected?.distance;
  near=best?{id:best.id,label:best.label,distance:dist}:null;beacon.visible=!!best;if(best){const b=best.box;beacon.position.set((b.min.x+b.max.x)/2,floorY+.022,(b.min.z+b.max.z)/2);}
  const signature=near?.id||'';if(signature!==lastNear){lastNear=signature;onNear(near);}
  let missionActive=false;
  if(missionTarget&&MISSION_SPOTS[missionTarget]){
   missionActive=true;
   missionTime+=dt;missionBreadcrumbTimer+=dt;
   refreshMissionVisuals(moved||missionBreadcrumbTimer>.25);
   if(missionBreadcrumbTimer>.25)missionBreadcrumbTimer=0;
   const spot=MISSION_SPOTS[missionTarget];
   const dist=Math.hypot(position.x-spot.x,position.z-spot.z);
   if(dist<.58||(near?.id===missionTarget&&!moved)){
    missionDwell+=dt;
    if(missionDwell>=.16){
     const arrived=missionTarget;
     missionTarget=null;missionDwell=0;refreshMissionVisuals(false);
     onMissionArrive(arrived);
    }
   }else missionDwell=0;
  }
  return moved||gait>.001||returningCamera||cameraChanged||(missionActive&&!reduced);
 }
 function reset(){girl.position.copy(home);girl.quaternion.copy(homeQ);position.copy(startWorld);clear();missionTarget=null;missionDwell=0;refreshMissionVisuals(false);facing=0;gait=0;for(const l of legs)l.rotation.x=0;}
 function dispose(){setEnabled(false);removeEventListener('keydown',keydown);removeEventListener('keyup',keyup);removeEventListener('blur',clear);canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointerup',release);canvas.removeEventListener('pointermove',orbitMove);canvas.removeEventListener('pointercancel',cancelPointer);canvas.removeEventListener('wheel',wheel);canvas.removeEventListener('contextmenu',contextMenu);pedal.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});scene.remove(pedal);for(const o of [halo,destination,beacon,missionRing,missionArrow,...missionDots]){scene.remove(o);o.geometry.dispose();o.material.dispose();}}
 return {diagnostics:()=>({enabled,path:path.slice(0,3),keys:[...keys],clickedStation,missionTarget,obstacles,camera:{yaw:cameraYaw,pitch:cameraPitch,distance:cameraDistance}}),rotateCamera,resetCamera,setMissionTarget,walkToStation,placeAt,update,setEnabled,setReduced,interact,setMove,reset,getPosition:()=>({x:position.x,y:position.y,z:position.z}),dispose};
}
