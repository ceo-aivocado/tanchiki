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
 // Quarried stones. Shared corner displacements keep the six faces welded,
 // while broken bevels and sloping beds catch light from different directions.
 const blocks=Array.from({length:7},(_,variant)=>{
  const g=new T.BoxGeometry(1,1,1,3,3,3)
  const p=g.attributes.position
  for(let j=0;j<p.count;j++){
   const a=[p.getX(j),p.getY(j),p.getZ(j)]
   const seed=a[0]*11+a[1]*67+a[2]*103+variant*29
   const n=a.reduce((v,t)=>v+(Math.abs(t)>.4?1:0),0)
   const b=a.map((v,k)=>{
    const r=Math.sin(seed*17.37+4*k)
    const corner=.104+.054*Math.cos(seed*1.4+k)
    const limit=Math.abs(v)>.4?.5-corner*(1-1/Math.sqrt(n)):.5-corner*1.16
    return Math.sign(v)*(limit+r*.024)
   })
   p.setXYZ(j,...b)
  }
  const f=g.toNonIndexed();f.computeVertexNormals();g.dispose()
  return f
 })
 function stoneBlock(X,Y,Z,l,h,d,rot,c){
  const shape=blocks[Math.floor(rand()*blocks.length)]
  put(shape,'ashlar',c,X,Y,Z,l,h,d,rot+rand()*.083-.042,(rand()-.5)*.107,(rand()-.5)*.094)
 }
 function stoneRun(x,z,L,alongZ,count,base,thickness=13){
  const rad=alongZ?pi/2:0,bank=base!==undefined,wet=base<0
  const at=(u,v)=>[x+(alongZ?v:u),z+(alongZ?u:v)]
  const shades=[0xe8d9ba,0xc4beaf,0xffe9bd,0xd2cfbf,0xcabeaa,0xfff8ed]
  for(let k=0;k<count;k++){
   let u=-L/2
   while(u<L/2-1){
    const remain=L/2-u
    let sz=9+rand()*(bank?11:14)
    if(remain<sz+7)sz=remain
    const mid=u+sz/2,[X,Z]=at(mid,(rand()-.5)*1.23)
    const h=base??height(X,Z)-2.35
    const broken=!bank&&k===count-1&&Math.cos(mid*.093+x*.017+z*.032)>.67
    const tall=broken?2.3+rand()*2.9:7.9+rand()*1.24
    const t=tint(shades[Math.floor(rand()*shades.length)],.43).multiplyScalar(k===0?.67:1.15)
    const bottom=h+k*8.21
    stoneBlock(X,bottom+tall*.5,Z,sz-.38,tall,thickness+rand()*2.83,rad,t)
    if(k===count-1){
     const cap=bottom+tall
     if(rand()<.62){
      const f=rand()>.5?1:-1
      for(let j=0;j<3+rand()*6;j++){
       const [px,pz]=at(mid+(rand()-.5)*sz*.79,f*thickness*(.24+rand()*.21))
       put(chunk,'plain',tint(rand()<.5?0x687322:0x939035,.72),px,cap-.18+rand()*.72,pz,1+rand()*5,.9+rand()*1.7,1.6+rand()*4,rand()*pi)
      }
     }
     if(!bank||wet){
      for(let j=0;j<4;j++){
       const [a,b]=at(mid+rand()*sz-sz*.5,(thickness*.5+rand()*6)*(rand()>.5?-1:1))
       if(wet&&Math.abs(a-806)<47)continue
       put(chunk,'rock',stone(),a,height(a,b)+.18,b,1.5+rand()*4,1.4+rand()*2.6,2+rand()*3,rand()*pi)
      }
     }
    }
    u+=sz
   }
  }
  if(!bank&&L>35){
   const n=Math.ceil(L/105)
   for(let i=0;i<=n;i++){
    const [X,Z]=at((L-15)*(i/n-.5),0)
    const baseY=height(X,Z)+20
    stoneBlock(X,baseY+3,Z,15,7,thickness+3,rad,stone())
    stoneBlock(X,baseY+8,Z,17,4.2,thickness+4,rad,tint(0xf8edcb))
   }
  }
 }
 for(const side of [-1,1]){
  const x=806+side*44
  box('rock',0xad9f8d,x,-16,590,9,29,2230)
  // Openings under the three decks keep their ramps free of curb stones.
  let start=-325
  for(const [c,w] of [...decks,[1505,0]]){
   const end=c-w/2-1
   stoneRun(x,(start+end)/2,end-start,true,3,-20,10)
   start=c+w/2+1
  }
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
    for(let j=0;j<10;j++){
     const u=z-d/2+(j+.5)*d/10
     stoneBlock(806+side*56,4.7,u,7.2,1.34,d/10-.25,0,tint(0xf7e4bf))
    }
   }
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
    for(const sign of [-1,1]){
     stoneBlock(806+sign*49,14,edge,13,11,13,0,tint(0xfff3dd))
     stoneBlock(806+sign*49,21,edge,16,4.2,15,0,tint(0xffefd1))
    }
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
  const y=height(x,z),e=y+h,roof=barn?'iron':'roof'
  if(barn){
   // Open front bay: plank walls, floor, timber braces, crates in shadow.
   box('wood',0xb09b82,x,y+h/2,z-9,w,h,d-19)
   box('wood',0x9a896e,x+w*.205,y+h/2,z+d/2-9,w*.59,h,18)
   box('wood',0xd7b98c,x-w*.48,y+h/2,z+d/2-9,5,h,20)
   box('plain',0x28241b,x-w*.284,y+h/2,z+d/2-17.9,w*.36,h,1.2)
   box('wood',0xba946e,x-w*.28,y+.6,z+d/2-8,w*.39,1.6,21)
   crate(x-w*.157,z+d/2-8,11)
   crate(x-w*.25,z+d/2-11,9)
   for(let k=0;k<18;k++){
    const X=x-w*.072+4.43*k
    box('wood',tint(0xeec693,.5),X,y+h/2,z+d/2+.2,4.31,h-1,1.28)
   }
   for(const o of [-.475,-.09,.12,.48]){
    box('wood',0xf5deb0,x+w*o,y+h/2,z+d/2+1.5,2.9,h+2.5,3.2)
    box('wood',0xe3ae72,x+w*o+(o<-.4?5:-5),e-4,z+d/2+1,14,2,2.6,0,0,o<-.4?.77:-.77)
   }
   box('wood',0xffe1a9,x,e-1,z+d/2+2,w,3,3.2)
  }else{
   box('brick',0xf7dcc1,x,y+h/2-2,z,w,h+4,d)
   box('rubble',0xe2d4c0,x,y+1.7,z,w+3,11,d+3)
   for(const side of [-1,1])for(const dir of [-1,1]){
    for(let k=0;k<7;k++){
     const X=x+dir*(w/2-2),Z=z+side*(d/2-2)
     stoneBlock(X,y+7.4+k*4.1,Z,k%2?8:5.8,3.94,k%2?5.8:8,0,tint(0xffe5c5))
    }
   }
  }
  for(const a of [-1,1]){
   const edge=z+a*d/2,slope=.47
   box(roof,barn?0x9c856a:0xe6b691,x,e+d*.125,edge-a*d*.25,w+10,3,(d*.5+6)/Math.cos(slope),a<0?pi:0,slope)
   box('wood',0x6f5138,x,e-1,edge+a*3,w+11,2.4,2.5)
   beam('steel',0x655a46,x,e-.1,edge+a*5,1.7,w+12,1.7,0,0,pi/2)
   beam('steel',0x776251,x+w*.45,y+h*.48,edge+a*4.7,1.7,h,1.7)
   const run=d*.5+5,rise=Math.tan(slope),pitchLength=run/Math.cos(slope)
   if(barn){
    // Individual sheets over timber battens. The seams and rust run downhill.
    const shades=[0xbd805d,0xb2a497,0xc2b19b,0xb47052,0x968277,0xc18e69]
    const count=13,step=(w+10)/count
    for(let k=0;k<count;k++){
     const X=x-(w+10)*.5+(k+.5)*step,offset=rand()*.88
     const tint=new T.Color(shades[Math.floor(rand()*shades.length)]).multiplyScalar(2.63)
     box('iron',tint,X,e+1.84+d*.125,edge-a*d*.25,step+.11,.63,pitchLength+offset,a<0?pi:0,slope)
     box('steel',0xbaa88d,X-step/2,e+2.23+d*.125,edge-a*d*.25,.61,.75,pitchLength+.58,a<0?pi:0,slope)
     for(const portion of [.18,.86]){
      const r=(portion-.5)*run
      box('steel',0x725d47,X-step/2,e+2.8+d*.125-r*rise,edge-a*d*.25+a*r,.91,.68,.93)
     }
    }
   }else{
    // Courses overlap like actual fired tiles. The short flanges catch grazing light.
    const courses=Math.ceil(run/5.8),stride=pitchLength/courses
    for(let k=0;k<courses;k++){
     const dist=(k+.5)*run/courses,yp=e+d*.125+2.05+(run/2-dist)*rise
     const Z=z+a*(dist-2.5)
     box('roof',tint(0xffdfbf,.22),x,yp,Z,w+9,.96,stride+1.1,a<0?pi:0,slope-.093)
     box('plain',0x8a4930,x,yp-stride*.195,Z+a*stride*.41,w+9,.58,.67)
    }
    for(let k=0;k<19;k++){
     const dx=(k-9)*(w+8)/19
     beam('roof',tint(0xffe1c2,.37),x+dx,e+2.49+d*.125,edge-a*d*.25,1.66,pitchLength,1.66,0,pi/2+a*slope)
    }
   }
   for(const sign of [-1,1]){
    box('wood',0xe6bd89,x+sign*(w*.5+4.5),e+d*.125,edge-a*d*.25,2.2,4.4,pitchLength+.9,a<0?pi:0,slope)
   }
   for(let k=-w/2;k<=w/2;k+=9)box('wood',0x866544,x+k,e-2,edge,2,3,7)
   if(barn&&a===1){
    for(const offset of [.012,.289]){
     const X=x+w*offset
     box('plain',0x191f20,X,y+16,edge+1.2,18,16,1.3)
     for(let k=-1;k<=1;k++){
      box('wood',0xfce7b5,X+8*k,y+16,edge+2.25,1.21,17,1)
      box('wood',0xfce7b5,X,y+16+8*k,edge+2.25,17,1.21,1)
     }
    }
    continue
   }
   const door=barn?32:16
   box('plain',0x201f19,x-8,y+12,edge+a*.6,door+3,26,2)
   box('wood',0x958b6f,x-8,y+11.5,edge+a*1.6,door,24,1.3)
   for(const o of [-1,1]){
    box('wood',0xe2bf88,x-8,y+11+o*9,edge+a*2.6,door,2,1.3)
    if(barn)box('wood',0xb5a895,x-8+o*8,y+12,edge+a*2.7,2,27,1.9,0,0,o*.59)
   }
   if(!barn){
    // Arched lintel and shallow porch, metal straps and two dressed steps.
    for(const side of [-1,1]){
     const X=x-8+side*10
     box('wood',0xf6cd96,X,y+13,edge+a*2,2.12,26,2.8)
     box('wood',0xe5cda0,X,y+24,edge+a*6,2,12,1.91,0,a*.75)
    }
    box('iron',0xead2ba,x-8,y+28,edge+a*6,28,1.65,15,0,a*.3)
    box('wood',0xffdb93,x-8,y+25.73,edge+a*13,28,2,1.69)
    for(let k=0;k<2;k++)stoneBlock(x-8,y+1.5+k*2.5,edge+a*(9-k*4),23-k*2,3.1,6,0,tint(0xe7d6b4))
    for(let k=0;k<5;k++)box('wood',tint(0xd7a07a,.44),x-14+k*3,y+12.5,edge+a*2.4,2.85,22,1.1)
    for(const k of [-1,1])box('steel',0x41382d,x-10,y+13+k*6,edge+a*3.1,10,1,1)
   }
   for(const off of [-.34,.29]){
    const X=x+w*off
    box('steel',0x35494b,X,y+18,edge+a*.7,14,16,2.1)
    for(const side of [-1,1])for(const row of [-1,1]){
     box('glass',tint(row===1?0x6c8884:0x2e4743,.45),X+side*3,y+18+row*4,edge+a*1.78,5.48,7.2,.16,0,.015*side)
    }
    if(!barn)for(let k=-4;k<=4;k++){
     const theta=k*.205
     box('plain',tint(k===0?0xf5d0a0:0xce8b62,.36),X+10*Math.sin(theta),y+17.6+10*Math.cos(theta),edge+a*1.2,2.13,3.96,2.62,0,0,-theta)
    }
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
  const caps=Math.ceil((w+12)/8),span=(w+12)/caps
  for(let j=0;j<caps;j++){
   const dx=(j-(caps-1)/2)*span
   beam(barn?'steel':'roof',tint(barn?0xab8568:0xffd0a8,.25),x+dx,e+d*.25+2.6,z,4.8,span+.29,4.8,0,0,pi/2)
  }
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
   const chimney=x-w*.27
   box('brick',0xf1d1b1,chimney,e+.2*d,z-8,9,d*.42,10)
   box('plain',0x49453c,chimney,e+.238*d,z-8,12,1.12,13,0,-.47)
   for(const side of [-1,1]){
    const X=x+side*w*.5
    box('wood',0x392a1f,X+side*.94,e+d*.094,z,1.9,10,12)
    for(let j=0;j<5;j++)box('wood',0xeac58b,X+side*1.82,e+d*.058+j*1.93,z,2,1.06,13,0,0,side*.36)
    for(let k=-4;k<=4;k++){
     const a=k*.21
     box('plain',tint(0xd99a67,.36),X+side*1.3,y+19+10*Math.cos(a),z+10*Math.sin(a),2.7,4.1,2.19,0,a)
    }
   }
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
 for(let j=0;j<230;j++){
  const z=rand()*1180
  if(decks.some(([c,w])=>Math.abs(c-z)<w/2+7))continue
  const side=rand()>.5?1:-1,x=806+side*(41+rand()*7)
  put(chunk,'rock',tint(rand()>.55?0xa1a332:0x74802e,.67),x,4.76,z,3+rand()*7,1+rand()*3,3+rand()*6,rand()*5)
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
   const repeat={wood:54,brick:83,roof:99,rock:31,paving:61,ashlar:128,rubble:71,iron:52}[key]
   mat.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <uv_vertex>',`
     #include <uv_vertex>
     vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
     vec2 face=abs(normal.y)>.66?dims.xz:(abs(normal.x)>.66?dims.zy:dims.xy);
     vMapUv=uv*face/${repeat.toFixed(1)}+instanceMatrix[3].xz*.015;
     ${key==='ashlar'?`
     vec3 w=position*dims;
     vec2 localFace=abs(normal.y)>.66?w.xz:(abs(normal.x)>.66?w.zy:w.xy);
     vMapUv=localFace/48.+instanceMatrix[3].xz*.051;
     `:''}
     vNormalMapUv=vMapUv;
    `)
    if(key==='iron'||key==='ashlar'||key==='roof'){
    s.uniforms.patina={value:materials.rock.map}
    s.fragmentShader='uniform sampler2D patina;\n'+s.fragmentShader.replace('#include <map_fragment>',`
     #include <map_fragment>
     float fleck=texture2D(patina,vMapUv*2.31).g;
     float stain=texture2D(patina,vMapUv*.8).r;
     ${key==='iron'?`
      float oxidation=smoothstep(.145,.29,stain+.39*fleck);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.106,.037)*(.65+fleck),.83*oxidation);
     `:key==='ashlar'?`
      diffuseColor.rgb*=vec3(1.15,1.22,1.53)*(.72+fleck*1.66);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.065,.082,.017),.69*smoothstep(.21,.39,stain+.52*fleck));
     `:`
      diffuseColor.rgb*=.75+1.88*fleck;
     `}
    `)
    }
   }
   mat.customProgramCacheKey=()=>key
  }
  const mesh=new T.InstancedMesh(shape,mat,rows.length)
  rows.forEach(([M,c],i)=>{mesh.setMatrixAt(i,M);mesh.setColorAt(i,c instanceof T.Color?c:new T.Color(c))})
  mesh.name='Farm · '+key;mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh)
 }
}
