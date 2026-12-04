import {mergeGeometries} from './vendor/jsm/utils/BufferGeometryUtils.js';
/** Batch only opaque static geometry inside each original Asset parent. */
export function optimizeStaticClinic(THREE,clinic){
 clinic.updateMatrixWorld(true);const excluded=new Set(['Asset_006','Asset_009','Asset_010','Asset_012']),assets=[];clinic.traverse(o=>{if(/^Asset_\d+$/.test(o.name)&&!excluded.has(o.name)&&o.visible)assets.push(o);});
 for(const name of ['TrayMouthMirror','TrayTeachingTeeth','CabinetTeachingTools']){const o=clinic.getObjectByName(name);if(o)assets.push(o);}
 for(const child of clinic.getObjectByName('ClinicConceptDetails')?.children||[])if(!assets.includes(child))assets.push(child);
 const oldGeometry=new Set();let sourceMeshes=0,batches=0,mergedTriangles=0;const byAsset=[];
 for(const asset of assets){const buckets=new Map(),inverse=new THREE.Matrix4().copy(asset.matrixWorld).invert();
  asset.traverse(o=>{if(!o.isMesh||o.isSkinnedMesh||!o.visible||Array.isArray(o.material)||o.material.transparent||o.material.opacity<1||Object.keys(o.geometry.morphAttributes).length)return;let p=o.parent;while(p&&p!==asset){if(!p.visible)return;p=p.parent;}const key=o.material.uuid+'|'+Object.keys(o.geometry.attributes).sort().map(n=>n+':'+o.geometry.attributes[n].itemSize+':'+o.geometry.attributes[n].normalized).join(',')+'|'+Boolean(o.geometry.index)+'|'+o.castShadow+'|'+o.receiveShadow;const list=buckets.get(key)||[];list.push(o);buckets.set(key,list);});
  let removed=0,created=0;
  for(const list of buckets.values()){if(list.length<2)continue;const parts=[];for(const object of list){const g=object.geometry.clone(),transform=new THREE.Matrix4().multiplyMatrices(inverse,object.matrixWorld);g.applyMatrix4(transform);
    if(transform.determinant()<0){if(g.index){const a=g.index.array;for(let i=0;i<a.length;i+=3){const t=a[i+1];a[i+1]=a[i+2];a[i+2]=t;}}else for(const a of Object.values(g.attributes)){const values=a.array,k=a.itemSize;for(let i=0;i<a.count;i+=3)for(let j=0;j<k;j++){const t=values[(i+1)*k+j];values[(i+1)*k+j]=values[(i+2)*k+j];values[(i+2)*k+j]=t;}}if(g.attributes.tangent)for(let i=0;i<g.attributes.tangent.count;i++)g.attributes.tangent.setW(i,-g.attributes.tangent.getW(i));}
    parts.push(g);}
   const merged=mergeGeometries(parts,false);parts.forEach(g=>g.dispose());if(!merged)continue;merged.computeBoundingBox();merged.computeBoundingSphere();const object=new THREE.Mesh(merged,list[0].material);object.name='StaticBatch_'+asset.name+'_'+created;object.castShadow=list[0].castShadow;object.receiveShadow=list[0].receiveShadow;object.userData.sourceAsset=asset.name;object.userData.originalParts=list.map(o=>o.name);asset.add(object);for(const source of list){oldGeometry.add(source.geometry);source.removeFromParent();}sourceMeshes+=list.length;batches++;removed+=list.length;created++;mergedTriangles+=(merged.index?.count??merged.attributes.position.count)/3;
  }if(created)byAsset.push({asset:asset.name,sourceMeshes:removed,batches:created});
 }
 const live=new Set();clinic.traverse(o=>{if(o.geometry)live.add(o.geometry);});for(const g of oldGeometry)if(!live.has(g))g.dispose();clinic.updateMatrixWorld(true);
 return {sourceMeshes,batches,drawCallsSaved:sourceMeshes-batches,mergedTriangles,excluded:[...excluded],byAsset,note:'Original Asset roots, rig nodes, authored materials, UV channels and triangle counts retained.'};
}
