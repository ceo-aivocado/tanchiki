import * as T from '../vendor/three.module.js'
import {terrain,K,H} from './battle.mjs?orchard3d'
const pi=Math.PI
// Local transforms are batched by material. Stone courses use an irregular
// bevel, roof ridges, lintels, structural timbers and fascias have depth.
export function buildFarm(scene,materials,{height,road,decks}){
 const batches=new Map(),obj=new T.Object3D(),unit=new T.BoxGeometry()
 let seed=98765
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const tint=(color,amount=.25)=>new T.Color(color).multiplyScalar(1+(rand()-.5)*amount)
 const cylinder=new T.CylinderGeometry(.5,.5,1,12),chunk=new T.DodecahedronGeometry(.59)
 const cut=new T.BoxGeometry(1,1,1,3,3,3)
 const p=cut.attributes.position
 for(let j=0;j<p.count;j++){
  const v=new T.Vector3().fromBufferAttribute(p,j)
  const core=v.clone().clampScalar(-.37,.37)
  v.sub(core).normalize().multiplyScalar(.129).add(core)
  p.setXYZ(j,v.x,v.y+.022*Math.sin(v.z*12+v.x*21),v.z)
 }
 cut.computeVertexNormals()
 function put(shape,key,c,x,y,z,w,h,d,ry=0,rx=0,rz=0){
  const id=shape.uuid+key
  if(!batches.has(id))batches.set(id,{shape,key,rows:[]})
  obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.set(rx,ry,rz,'YXZ');obj.updateMatrix()
  batches.get(id).rows.push([obj.matrix.clone(),c])
 }
 const box=(...args)=>put(unit,...args),rock=(...args)=>put(cut,'rock',...args)
 const beam=(...args)=>put(cylinder,...args)
 const stone=()=>tint(0xf6e2ca,.46)
 function stoneRun(x,z,L,alongZ,count,base,thickness=13){
  for(let k=0;k<count;k++){
   let u=-L/2
   while(u<L/2-1){
    const sz=Math.min(L/2-u,11+rand()*14),s=u+sz/2
    const X=x+(alongZ?0:s),Z=z+(alongZ?s:0)
    const h=base??height(X,Z)-3
    if(k<count-1||rand()>.13||base!==undefined){
     rock(stone(),X,h+4.2+k*8.2,Z,sz-.29,8.21+rand()*.7,thickness+rand()*2.8,(alongZ?pi/2:0)+rand()*.109-.054,rand()*.094-.047,rand()*.101-.05)
    }
    u+=sz
   }
  }
 }
 for(const side of [-1,1]){
  const x=806+side*44
  box('rock',0xad9f8d,x,-16,590,9,29,2230)
  stoneRun(x,590,1830,true,3,-20,10)
  for(let j=0;j<160;j++){
   const z=rand()*1570-190
   put(chunk,'rock',tint(0x897952),x-side*5,-12,z,6+rand()*8,4+rand()*7,6+rand()*8,rand()*4)
  }
 }
 // Three decks with passable ramps, stringers, fasteners and wing walls.
 for(const [j,[z,d]] of decks.entries()){
  if(j===1){
   box('paving',0xeed9b9,806,1,z,120,7.8,d)
   for(const side of [-1,1]){
    const edge=z+side*(d/2+2)
    for(let k=-5;k<=5;k++){
     const a=k*.245
     rock(stone(),806+46*Math.sin(a),-45+45*Math.cos(a),edge,11.6,9,12,0,0,-a)
    }
    for(const sign of [-1,1]){
     rock(stone(),806+sign*49,-6,edge,14,25,17)
     rock(0xfff6e9,806+sign*49,8,edge,16,4,19)
    }
    stoneRun(806,edge,103,false,1,3,7)
   }
  }else{
   for(let k=-2;k<=2;k++)box('wood',0x92785a,806,-2,z+d*k*.21,110,11,6)
   for(let k=0;k<13;k++){
    const x=806+(k-6)*8
    box('wood',tint(0xffe8cf,.36),x,3,z,7.81,3.85,d,rand()*.012)
    for(const sign of [-1,1])beam('steel',0x49372b,x,5.08,z+sign*(d*.5-6),1.4,.5,1.4)
   }
   for(const sign of [-1,1]){
    box('wood',0xc5a889,806,6,z+sign*(d*.5-1),108,4,4.4)
    for(const k of [-1,0,1])beam('wood',0xa6967e,806+k*46,-4,z+sign*d/2,6,32,6)
   }
  }
 }
 for(const [n,b] of terrain.entries()){
  if(n<9||n>19)continue
  const [x,y,x1,y1]=b,dx=x1-x,dz=(y1-y)/K
  if(n===12)continue
  stoneRun((x+x1)*.5,(y+y1)*.5/K,Math.max(dx,dz),dx<dz,3,undefined,Math.min(dx,dz,18))
 }
 function crate(x,z,s,level=0){
  const y=height(x,z)+level+s*.5
  box('wood',tint(0xfad19d),x,y,z,s,s,s)
  for(const j of [-1,1]){
   box('wood',0xffedce,x+j*s*.44,y,z,1.8,s+2,s+1)
   box('wood',0xffe4bb,x,y,z+j*s*.44,s+1,s+2,1.7)
   box('wood',0xeacc93,x,y,z+j*s*.51,s*1.23,1.6,1.3,0,0,.74)
  }
  box('wood',0xffe4bb,x,y+s*.55,z,s*1.25,1.5,1.8,.74)
 }
 function shed(x,z,w,d,h,barn){
  const y=height(x,z),e=y+h,roof=barn?'wood':'roof'
  box(barn?'wood':'brick',0xfff0dc,x,y+h/2-2,z,w,h+4,d)
  box('rock',0xc1b49f,x,y+1,z,w+3,8,d+3)
  for(const a of [-1,1]){
   const edge=z+a*d/2,slope=.47
   box(roof,barn?0x938578:0xffe6cf,x,e+d*.125,edge-a*d*.25,w+10,3,(d*.5+6)/Math.cos(slope),a<0?pi:0,slope)
   box('wood',0x6f5138,x,e-1,edge+a*3,w+11,2.4,2.5)
   beam('steel',0x655a46,x,e-.1,edge+a*5,1.7,w+12,1.7,0,0,pi/2)
   beam('steel',0x776251,x+w*.45,y+h*.48,edge+a*4.7,1.7,h,1.7)
   for(let t=-w*.5;t<w*.5;t+=barn?8:3.65){
    if(barn)box('wood',tint(0xd5af84,.45),x+t,e+d*.125+1.8,edge-a*d*.25,1,.86,d*.60,a<0?pi:0,slope)
    else beam('roof',tint(0xffd2a3),x+t,e+d*.125+1.55,edge-a*d*.25,1.35,d*.588,1.35,0,pi/2-a*-slope)
   }
   for(let k=-w/2;k<=w/2;k+=9)box('wood',0x866544,x+k,e-2,edge,2,3,7)
   const door=barn?32:15
   box('plain',0x201f19,x-8,y+12,edge+a*.6,door+3,26,2)
   box('wood',0x958b6f,x-8,y+11.5,edge+a*1.6,door,24,1.3)
   for(const o of [-1,1]){
    box('wood',0xe2bf88,x-8,y+11+o*9,edge+a*2.6,door,2,1.3)
    if(barn)box('wood',0xb5a895,x-8+o*8,y+12,edge+a*2.7,2,27,1.9,0,0,o*.59)
   }
   for(const off of [-.34,.29]){
    const X=x+w*off
    box('plain',0x192728,X,y+18,edge+a*.7,14,16,2.1)
    for(const k of [-1,0,1]){
     box('wood',0xffe8bc,X+k*6,y+18,edge+a*2,1.1,17,1)
     box('wood',0xffe8bc,X,y+18+k*8,edge+a*2,14,1,1)
    }
    box('rock',0xd7c6ab,X,y+9.5,edge+a*2,16,2,4)
    for(const side of [-1,1]){
     box('wood',0x7d9275,X+side*10,y+18,edge+a*1.4,6.1,16,1.7)
     for(const dy of [-5,5])box('steel',0x403f34,X+side*10,y+18+dy,edge+a*2.4,6,1,.6)
    }
   }
   for(const side of [-1,1]){
    const X=x+side*w*.5
    box('wood',0x977654,X,e+d*.115,z+a*d*.253,3,3,d*.63,0,slope*a)
    box('wood',0xc6a87e,X,y+h*.5,edge,3,h,3)
   }
  }
  // Fill the gables with weathered boards.
  for(let k=0;k<d*.25;k+=2)box('wood',0xab9070,x,e+k,z,w,2.1,Math.max(1,d-k*4))
  beam(roof,0xe9cdb1,x,e+.25*d+1.2,z,4,w+11,4,0,0,pi/2)
  if(!barn){
   for(const s of [-1,1]){
    const wall=x+s*w*.5
    box('plain',0x253031,wall,y+19,z,1.6,19,15)
    for(let j=-1;j<2;j++){
     box('wood',0xc5a788,wall+s,y+19,z+j*7,1.5,20,1.5)
     box('wood',0xc5a788,wall+s,y+19+j*9,z,1.6,1.5,16)
    }
    for(let j=0;j<6;j++)box('wood',0x695843,wall+s,e+5+j*1.7,z,1.2,1.15,10)
   }
   box('brick',0xf1d1b1,x-w*.27,e+.2*d,z-8,9,d*.42,10)
   box('rock',0xc7ab91,x-w*.27,e+.41*d,z-8,12,3,13)
   box('plain',0x202020,x-w*.27,e+.41*d+1.7,z-8,7,.7,7)
  }
 }
 shed(409,314/K,139,62,31,true)
 shed(603,264/K,141,106,36,false)
 shed(1326,744/K,131,78,35,false)
 for(const [x,y,s] of [[489,320,18],[507,318,16],[1352,324,20],[1373,328,18],[1096,753,18],[1114,752,16],[682,296,21],[704,295,19],[117,26,20]])crate(x,y/K,s)
 crate(489,320/K,15,18);crate(1352,324/K,14,20)
 function barrel(X,Z){
  const Y=height(X,Z)
  beam('wood',0xeaab7a,X,Y+6,Z,9.5,12,9.5)
  for(const h of [1.4,3.7,8.9,11.6])beam('steel',0x53483e,X,Y+h,Z,9.95,.85,9.95)
  beam('wood',0xe2c797,X,Y+12,Z,8.75,.6,8.75)
  beam('plain',0x3b2f23,X+1.9,Y+12.39,Z,.95,.44,.95)
 }
 for(const [X,Y] of [[466,346],[454,345],[508,308],[546,315],[1292,778],[705,267]])barrel(X,Y/K)
 // Pump plinth, pipes and spoked wheel on the canal side of the brick house.
 const pumpZ=291/K
 rock(0xc5b18b,698,2,pumpZ,29,8,23)
 beam('steel',0x71442c,697,16,pumpZ,8,23,8)
 beam('steel',0x855731,704,26,pumpZ,6,20,6,0,0,pi/2)
 beam('steel',0x603520,716,23,pumpZ,5,10,5)
 for(let j=0;j<20;j++){
  const a=j*pi*.1
  box('steel',0x84492c,697+9*Math.cos(a),19+9*Math.sin(a),pumpZ+6,3.1,1.3,1.75,0,0,a+pi*.5)
  if(j%4===0)box('steel',0xb3723f,697+4*Math.cos(a),19+4*Math.sin(a),pumpZ+6,9,1,1.25,0,0,a)
 }
 // Rusted farm pickup parked next to the plank shed.
 const x=380,z=364/K,y=height(x,z),paint=0x526e74
 const coach=(...args)=>put(cut,'steel',...args)
 coach(0x302d26,x,y+5,z,62,6,24)
 coach(paint,x,y+10,z,64,7,26)
 coach(0x213236,x+9,y+17,z,18,11,24)
 coach(0x768b89,x+8,y+22.6,z,20.5,2.46,27)
 coach(0x839797,x+9,y+23.65,z,15,1.15,21)
 coach(0x415557,x+17.9,y+17.7,z,1.12,9,22,0,0,.23)
 for(const k of [-1,0,1])coach(paint,x+18,y+17.5,z+k*11,1.31,10.4,1.22,0,0,.23)
 box('wood',0x967e5b,x-16,y+13,z,26,1.5,22)
 coach(0x302d24,x+32,y+9,z,1,6,16)
 coach(0xbaa786,x+33,y+5,z,2,2.5,28)
 coach(0x847663,x-32,y+5,z,2,2,27)
 coach(0x647f82,x+24,y+13.9,z,15,2.63,20,0,0,-.08)
 coach(0xadc1ba,x+24,y+15.3,z,14,.48,.62,0,0,-.08)
 for(let k=-4;k<=4;k++)box('steel',0xb3a594,x+32.8,y+9,z+k*1.5,.6,5.6,.56)
 for(const s of [-1,1]){
  coach(0x718987,x+8,y+10,z+s*13,17,7,1)
  coach(0xaaa79b,x+4,y+12,z+s*13.6,3,1,.6)
  coach(paint,x+7,y+17,z+s*12.4,.84,10,1.5)
  coach(0x51504a,x+15,y+16,z+s*14,.8,.8,5)
  coach(0x3f5452,x+15,y+17,z+s*16,1,3,2)
  coach(0xb33a1b,x-32,y+9,z+s*10,1.1,2.5,2.2)
  for(let k=0;k<4;k++)box('wood',0xd1ab8c,x-29+k*8,y+17,z+s*12.8,1,8,1.7)
  for(let k=0;k<2;k++)box('wood',0xcd986c,x-16,y+16+k*3.3,z+s*12,30,2.7,1.42)
  coach(paint,x-16,y+13,z+s*12,30,3,1.8)
  beam('steel',0xb39b74,x+32,y+11,z+s*10,4.55,2,4.55,0,0,pi/2)
  beam('plain',0xffda8f,x+33.2,y+11,z+s*10,3.37,.62,3.37,0,0,pi/2)
  for(const k of [-1,1]){
   beam('plain',0x242522,x+k*21,y+6,z+s*12,12,5,12,0,pi/2)
   beam('steel',0x907653,x+k*21,y+6,z+s*14.6,6,1,6,0,pi/2)
   beam('steel',0x8b8d80,x+k*21,y+6,z+s*15.3,3,.8,3,0,pi/2)
   for(let a=-3;a<=3;a++){
    const arc=a*.385
    coach(0x668689,x+k*21+7.6*Math.sin(arc),y+6+7.6*Math.cos(arc),z+s*13,3.35,1.45,5.5,0,0,-arc)
   }
   for(let a=0;a<16;a++)box('plain',0x373631,x+k*21+5.9*Math.cos(a*pi/8),y+6+5.9*Math.sin(a*pi/8),z+s*12,.7,1.5,5.3,0,0,a*pi/8)
   coach(paint,x+8+k*8,y+17,z+s*12,1.5,11,1.4)
  }
 }
 // Distinctive weathering around the waterline and clumps growing between the stones.
 for(let j=0;j<460;j++){
  const z=rand()*1180
  if(decks.some(([c,w])=>Math.abs(c-z)<w/2+7))continue
  const side=rand()>.5?1:-1,x=806+side*(41+rand()*7)
  put(chunk,'rock',tint(rand()>.55?0xa1a332:0x74802e,.67),x,8.45,z,3+rand()*7,1+rand()*3,3+rand()*6,rand()*5)
  if(j%3===0)put(chunk,'rock',tint(0x686532),806+side*37,-5,z,2.8,8,3+rand()*6,rand())
 }
 // Farm fence outside the movement limits.
 for(const [ax,az,along,len] of [[0,0,true,H/K],[1586,0,true,H/K],[0,0,false,1586],[0,H/K,false,1586]]){
  for(let d=0;d<len;d+=44){
   const X=ax+(along?0:d),Z=az+(along?d:0)
   if(Math.abs(X-806)<68)continue
   const Y=height(X,Z)
   box('wood',0xa28b71,X,Y+8,Z,3,23,3)
   for(const h of [7,15])box('wood',0xd4bb96,X+(along?0:22),Y+h,Z+(along?22:0),45,2.4,1.6,along?pi/2:0)
  }
 }
 for(const {shape,key,rows} of batches.values()){
  const mat=materials[key]
  if(mat.map){
   const repeat={wood:64,brick:48,roof:52,rock:31,paving:60}[key]
   mat.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <uv_vertex>',`
     #include <uv_vertex>
     vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
     vec2 face=abs(normal.y)>.66?dims.xz:(abs(normal.x)>.66?dims.zy:dims.xy);
     vMapUv=uv*face/${repeat.toFixed(1)}+instanceMatrix[3].xz*.015;
     vNormalMapUv=vMapUv;
    `)
   }
   mat.customProgramCacheKey=()=>key
  }
  const mesh=new T.InstancedMesh(shape,mat,rows.length)
  rows.forEach(([M,c],i)=>{mesh.setMatrixAt(i,M);mesh.setColorAt(i,c instanceof T.Color?c:new T.Color(c))})
  mesh.name='Farm · '+key;mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh)
 }
}
