import * as THREE from 'three';
import { MeshData } from '/home/claude/plumb/src/mesh.js';
const V=(x,y,z=0)=>new THREE.Vector3(x,y,z);
const m=new MeshData();
// rectangle by lines
let r=m.addPolyline([V(0,0),V(100,0),V(100,60),V(0,60)],true);
let fs=m.heal(r.keys);
console.log('faces',fs.length, [...m.f.values()].map(f=>m.faceNormal(f).toArray()));
let res=m.pushPull(fs[0],40); console.log(res, 'faces',m.f.size,'edges',m.e.size,'verts',m.v.size);
// find top face
const top=[...m.f].find(([id,f])=>m.faceNormal(f).z>0.9)[0];
// rect on top
r=m.addPolyline([V(20,20,40),V(50,20,40),V(50,40,40),V(20,40,40)],true);
fs=m.heal(r.keys); console.log('top split', fs, [...m.f].map(([id,f])=>[id,f.outer.length,f.holes.length]));
const inner=fs.find(id=>m.f.get(id).holes.length===0);
res=m.pushPull(inner,-40); console.log('through',res,'faces',m.f.size, [...m.f].map(([id,f])=>[id,f.outer.length,f.holes.length, m.faceNormal(f).toArray().map(x=>+x.toFixed(2))]));
// line across a face splitting: front face y=0
const m2=new MeshData();
r=m2.addPolyline([V(0,0),V(100,0),V(100,60),V(0,60)],true); let f2=m2.heal(r.keys);
r=m2.addPolyline([V(50,0),V(50,60)],false); let f3=m2.heal(r.keys); console.log('split', f3, m2.f.size, [...m2.f.values()].map(f=>m2.faceArea(f)));
// erase splitting edge merges
const k=[...m2.e.keys()].find(k=>{const e=m2.e.get(k);return m2.P(e.a).x===50&&m2.P(e.b).x===50});
m2.deleteEdge(k); console.log('merged', m2.f.size, [...m2.f.values()].map(f=>[m2.faceArea(f), f.outer.length]), m2.v.size);
// pushpull box top translate
const m3=new MeshData(); r=m3.addPolyline([V(0,0),V(10,0),V(10,10),V(0,10)],true); let a=m3.heal(r.keys); m3.pushPull(a[0],10);
const t3=[...m3.f].find(([id,f])=>m3.faceNormal(f).z>0.9)[0]; console.log(m3.pushPull(t3,5), m3.bbox().max);
// offset
const m4=new MeshData(); r=m4.addPolyline([V(0,0),V(10,0),V(10,10),V(0,10)],true); a=m4.heal(r.keys);
const op=m4.offsetLoopPts(a[0],2); const pl=m4.addPolyline(op,true); console.log('offset faces', m4.heal(pl.keys), [...m4.f.values()].map(f=>[m4.faceArea(f),f.holes.length]));
// followme: circle path, rect profile in XZ plane
import { circlePoints } from '/home/claude/plumb/src/mesh.js';
const m5=new MeshData(); const cp=circlePoints(V(0,0,0),V(0,0,1),20,24, V(1,0,0)); const pr=m5.addPolyline(cp,true,{curve:1});
const prof=m5.addPolyline([V(20,0,0),V(25,0,0),V(25,0,5),V(20,0,5)],true); const pf=m5.heal(prof.keys); console.log('prof',pf, m5.f.size);
const made=m5.followMe(pf[0], pr.ids, true); console.log('followme', made.length, m5.f.size, [...m5.e.values()].filter(e=>e.soft).length);
