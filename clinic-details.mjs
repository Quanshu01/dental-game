/** Small, supported furnishings reused from the chapter's exported assets. */
export async function addClinicDetails({THREE,clinic,loader}) {
  const existing=clinic.getObjectByName('ClinicConceptDetails');if(existing)return existing;
  clinic.updateMatrixWorld(true);
  const group=new THREE.Group();group.name='ClinicConceptDetails';
  const checks=[];const v=()=>new THREE.Vector3();
  const bounds=o=>new THREE.Box3().setFromObject(o);
  const find=name=>clinic.getObjectByName(name)||clinic.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
  const desk=find('A004_Curved_counter'),counter=find('Reviewed006_Cream_countertop');
  if(!desk||!counter)throw new Error('Reception or cabinet support surface missing.');
  const db=bounds(desk),cb=bounds(counter),dc=db.getCenter(v()),cc=cb.getCenter(v());
  const ray=new THREE.Raycaster();
  function topAt(surface,x,z){const box=bounds(surface);ray.set(new THREE.Vector3(x,box.max.y+1,z),new THREE.Vector3(0,-1,0));const hit=ray.intersectObject(surface,true).find(h=>h.face&&h.face.normal.y>.25);return hit?hit.point.y:box.max.y;}
  function place(object,{name,x,z,support,width,height,depth,rotation=0,y}){
    object.name=name;object.rotation.y=rotation;object.position.set(0,0,0);object.scale.setScalar(1);object.updateMatrixWorld(true);
    let b=bounds(object),size=b.getSize(v());const ratios=[];if(width)ratios.push(width/size.x);if(height)ratios.push(height/size.y);if(depth)ratios.push(depth/size.z);object.scale.setScalar(Math.min(...ratios));object.updateMatrixWorld(true);b=bounds(object);const center=b.getCenter(v()),supportY=y??topAt(support,x,z);object.position.set(x-center.x,supportY-b.min.y,z-center.z);group.add(object);object.updateMatrixWorld(true);b=bounds(object);
    object.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    checks.push({name,support:support?.name||'BrushCupInnerFloor',supportY,bottomY:b.min.y,gap:b.min.y-supportY,bounds:{min:b.min.toArray(),max:b.max.toArray()}});return object;
  }
  const loaded=await Promise.all(['reception-monitor','tooth-decoration','toothbrush','picture-book'].map(async file=>(await loader.loadAsync('./assets/'+file+'.glb')).scene));
  // Centre of the actual curved desk top, clear of the plant and vase at its ends.
  place(loaded[0],{name:'ReceptionMonitor',x:dc.x,z:dc.z+.03,support:desk,width:.52,height:.42,depth:.27,rotation:Math.PI});
  const cz=cc.z+.025;
  place(loaded[1],{name:'CabinetToothDecoration',x:cc.x-.47,z:cz,support:counter,width:.27,height:.32,depth:.23});
  // Books lie flat on the lower cream counter, below the separately displayed tools.
  const book=place(loaded[3],{name:'CabinetPictureBook',x:cc.x+.43,z:cz,support:counter,width:.36,height:.09,depth:.27,rotation:.06});
  const bookBox=bounds(book);
  place(loaded[3].clone(true),{name:'CabinetPictureBookTop',x:cc.x+.435,z:cz+.005,support:counter,width:.33,height:.08,depth:.25,rotation:-.08,y:bookBox.max.y});
  // A hollow cup, with the toothbrush handles resting on its inner floor.
  const cup=new THREE.Group();cup.name='ToothbrushCup';
  const cupY=topAt(counter,cc.x-.03,cz),cupHeight=.19,outer=.105,inner=.085;
  const profile=[[0,0],[outer-.012,0],[outer,.012],[outer,cupHeight-.012],[outer-.006,cupHeight],[inner,cupHeight],[inner,.027],[0,.027]].map(([x,y])=>new THREE.Vector2(x,y));
  const shell=new THREE.Mesh(new THREE.LatheGeometry(profile,40),new THREE.MeshStandardMaterial({color:'#d9ad59',roughness:.5}));cup.add(shell);cup.position.set(cc.x-.03,cupY,cz);group.add(cup);cup.updateMatrixWorld(true);shell.castShadow=shell.receiveShadow=true;
  checks.push({name:'ToothbrushCup',support:counter.name,supportY:cupY,bottomY:cupY,gap:0,bounds:{min:bounds(cup).min.toArray(),max:bounds(cup).max.toArray()}});
  for(const [i,offset] of [-.038,.038].entries())place(loaded[2].clone(true),{name:'CupToothbrush'+(i+1),x:cc.x-.03+offset,z:cz,height:.34,width:.07,depth:.08,y:cupY+.027,rotation:i?.12:-.12});
  // The concept's green accents use the original plant assets. Support is measured at
  // the vessel bottom, not at a trailing leaf (which may hang below the pot).
  const [trailing,daisy]=await Promise.all(['trailing-plant','daisy-pot'].map(async file=>(await loader.loadAsync('./assets/'+file+'.glb')).scene));
  function plant(object,{name,x,z,support,y,height,width,depth,rotation=0}){
    object.name=name;object.position.set(0,0,0);object.rotation.set(0,rotation,0);object.scale.setScalar(1);object.updateMatrixWorld(true);const size=bounds(object).getSize(v());object.scale.setScalar(Math.min(height/size.y,width/size.x,depth/size.z));object.updateMatrixWorld(true);
    let vessel=null,index=0;const leafMaterials=[];object.traverse(o=>{if(o.isMesh){if(/Open_vessel/.test(o.name))vessel=o;if(/leaf|vine|stem/i.test(o.name)){const palette=index++%3;if(!leafMaterials[palette]){const material=o.material.clone();material.color.set(['#608d48','#799d56','#527e43'][palette]);material.roughness=.60;material.metalness=0;leafMaterials[palette]=material;}o.material=leafMaterials[palette];}o.castShadow=o.receiveShadow=true;}});if(!vessel)throw new Error('Plant vessel missing');const vb=bounds(vessel),vc=vb.getCenter(v()),supportY=y??topAt(support,x,z);object.position.set(x-vc.x,supportY-vb.min.y,z-vc.z);group.add(object);object.updateMatrixWorld(true);const placed=bounds(vessel);checks.push({name,support:support?.name||'ClinicFloor',supportY,bottomY:placed.min.y,gap:placed.min.y-supportY,bounds:{min:bounds(object).min.toArray(),max:bounds(object).max.toArray()}});return object;
  }
  const cabinet=find('Asset_006'),cabinetBounds=bounds(cabinet),cabinetCenter=cabinetBounds.getCenter(v());
  plant(trailing,{name:'CabinetTrailingPlant',x:cabinetCenter.x,z:cabinetCenter.z+.04,support:cabinet,height:.72,width:.70,depth:.54,rotation:.25});
  const coffeeTable=find('Asset_036');if(coffeeTable){const old=bounds(coffeeTable),center=old.getCenter(v()),world=coffeeTable.getWorldPosition(v()).add(new THREE.Vector3(-2.20-center.x,-old.min.y,2.62-center.z));coffeeTable.position.copy(coffeeTable.parent.worldToLocal(world));coffeeTable.updateMatrixWorld(true);const placed=bounds(coffeeTable);checks.push({name:'WaitingAreaCoffeeTable',support:'ClinicFloor',supportY:0,bottomY:placed.min.y,gap:placed.min.y,bounds:{min:placed.min.toArray(),max:placed.max.toArray()}});}
  const coffee=find('A036_Round_tabletop');if(coffee){const coff=bounds(coffee),center=coff.getCenter(v());plant(daisy,{name:'WaitingAreaDaisyPot',x:center.x-.10,z:center.z+.03,support:coffee,height:.56,width:.34,depth:.30,rotation:-.15});}
  // Pots rest on the existing exterior half of the window sill, outside the walkable room.
  const sill=find('Reviewed001_Window_sill');if(sill){const sb=bounds(sill);for(const [i,z] of [-1.10,.54].entries())plant((i?daisy:trailing).clone(true),{name:'WindowSillPlant'+i,x:sb.max.x-.12,z,support:sill,height:.78,width:.40,depth:.44,rotation:i?.3:-.4});}
  // A soft distant garden is confined to the actual window aperture, just beyond
  // the outer frame. It cannot protrude above the wall or outside the room silhouette.
  // One opaque, depth-tested draw; source windows and walls remain intact.
  const garden=new THREE.Group();garden.name='WindowGardenBackdrop';garden.userData.excludeFromMapFit=true;
  const resolution=192,pixels=new Uint8Array(resolution*resolution*4);
  const foliage=[[.12,.24,.22],[.42,.18,.25],[.78,.28,.27],[.95,.48,.18],[.2,.53,.23],[.58,.46,.22],[.72,.72,.20],[.08,.78,.17]];
  for(let y=0;y<resolution;y++)for(let x=0;x<resolution;x++){const u=x/(resolution-1),v=y/(resolution-1);let coverage=0;for(const [cx,cy,r]of foliage)coverage+=Math.exp(-((u-cx)**2+(v-cy)**2)/(r*r*.42))*.75;coverage=Math.min(.88,coverage);const d=(Math.sin(u*42+v*13)+Math.cos(v*36-u*17))*.012*coverage,base=[233,234,208],leaf=[154,179,119],i=(y*resolution+x)*4;for(let c=0;c<3;c++)pixels[i+c]=Math.round(base[c]*(1-coverage)+leaf[c]*coverage+d*255);pixels[i+3]=255;}
  const gardenMap=new THREE.DataTexture(pixels,resolution,resolution,THREE.RGBAFormat);gardenMap.colorSpace=THREE.SRGBColorSpace;gardenMap.magFilter=THREE.LinearFilter;gardenMap.minFilter=THREE.LinearFilter;gardenMap.needsUpdate=true;
  const vista=new THREE.Mesh(new THREE.PlaneGeometry(2.40,1.76),new THREE.MeshBasicMaterial({map:gardenMap,toneMapped:false}));vista.name='SoftGardenThroughWindow';vista.rotation.y=-Math.PI/2;vista.position.set(3.55,1.75,-.30);garden.add(vista);group.add(garden);
  // The existing left-door floor planter already has a navigation footprint.
  const floorPlant=find('Asset_041');if(floorPlant){let vessel=null;floorPlant.traverse(o=>{if(o.isMesh&&/Open_vessel/.test(o.name))vessel=o;});if(vessel){const old=bounds(vessel),center=old.getCenter(v());const stand=new THREE.Mesh(new THREE.CylinderGeometry(.22,.24,.22,24),new THREE.MeshStandardMaterial({color:'#bf9461',roughness:.65}));stand.name='FloorPlantStand';stand.position.set(center.x,.11,center.z);stand.castShadow=stand.receiveShadow=true;group.add(stand);checks.push({name:'FloorPlantStand',support:'ClinicFloor',supportY:0,bottomY:0,gap:0});plant(floorPlant,{name:'Asset_041',x:center.x,z:center.z,support:stand,y:.22,height:.90,width:.72,depth:.58,rotation:0});}}
  clinic.attach(group);group.userData.contactChecks=checks;group.userData.source='Existing chapter GLB assets; custom hollow toothbrush cup';
  return group;
}
