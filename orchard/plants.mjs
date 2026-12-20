import * as T from '../vendor/three.module.js'
import {terrain,K,H,W} from './battle.mjs?orchard3d'
const {PI,sin,cos,sqrt,abs}=Math,tau=PI*2
const vec=(...p)=>new T.Vector3(...p)
function sprig(){
 const pos=[],color=[],norm=[]
 function pt(p,c,n,t=1){
  pos.push(p.x,p.y,p.z);color.push(c.r*t,c.g*t,c.b*t);norm.push(n.x,n.y,n.z)
 }
 function leaf(o,a,l,w,dy,c){
  const u=vec(cos(a)*l,dy,sin(a)*l),v=vec(-sin(a)*w,0,cos(a)*w)
  const end=o.clone().add(u),mid=o.clone().addScaledVector(u,.5)
  mid.y+=w*.37
  const A=mid.clone().sub(v),B=mid.clone().add(v)
  const n=v.clone().cross(u).normalize()
  if(w<1.5){
   pt(o,c,n,.31);pt(B,c,n,.7);pt(A,c,n);pt(A,c,n);pt(B,c,n,.89);pt(end,c,n,1.18)
   return
  }
  const left=n.clone().addScaledVector(v,-.13).normalize(),right=n.clone().addScaledVector(v,.13).normalize()
  const lo=A.clone().addScaledVector(u,-.21),hi=A.clone().addScaledVector(u,.17)
  const lo2=B.clone().addScaledVector(u,-.18),hi2=B.clone().addScaledVector(u,.14)
  pt(o,c,n,.37);pt(lo2,c,right,.7);pt(lo,c,left,.84)
  pt(lo,c,left,.84);pt(lo2,c,right,.7);pt(hi,c,left,1.1)
  pt(hi,c,left,1.1);pt(lo2,c,right,.7);pt(hi2,c,right,.92)
  pt(hi,c,left,1.1);pt(hi2,c,right,.92);pt(end,c,n,1.25)
 }
 function stem(o,e,r,q,c,sides=6){
  const axis=e.clone().sub(o).normalize()
  const U=axis.clone().cross(vec(.02,.13,1)).normalize(),V=axis.clone().cross(U)
  for(let j=0;j<sides;j++){
   const a=tau*j/sides,b=tau*(j+1)/sides
   const A=U.clone().multiplyScalar(cos(a)).addScaledVector(V,sin(a)),B=U.clone().multiplyScalar(cos(b)).addScaledVector(V,sin(b))
   const f=o.clone().addScaledVector(A,r),g=o.clone().addScaledVector(B,r)
   const h=e.clone().addScaledVector(A,q),i=e.clone().addScaledVector(B,q)
   pt(f,c,A,.67);pt(g,c,B,.72);pt(h,c,A);pt(h,c,A);pt(g,c,B,.72);pt(i,c,B)
  }
 }
 function finish(){
  const g=new T.BufferGeometry()
  for(const [id,data] of [['position',pos],['color',color],['normal',norm]])g.setAttribute(id,new T.Float32BufferAttribute(data,3))
  return g
 }
 return {leaf,stem,finish}
}
export function plant(scene,{height,road,decks}){
 let seed=444
 function r(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const obj=new T.Object3D(),c=new T.Color(),wind={value:0}
 const group=(shape,material,label,cast=true)=>{const rows=[]
  function add(x,y,z,s,angle=0,tint=0xffffff,sy=s,sz=s){
   obj.position.set(x,y,z);obj.scale.set(s,sy,sz);obj.rotation.set(0,angle,0);obj.updateMatrix()
   rows.push([obj.matrix.clone(),new T.Color(tint)])
  }
  function flush(){
   if(!rows.length)return
   const groups=new Map()
   for(const row of rows){
    const e=row[0].elements
    const key=Math.floor((e[12]+105)/468)+10*Math.floor((e[14]+132)/490)
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(row)
   }
   for(const block of groups.values()){
    const mesh=new T.InstancedMesh(shape,material,block.length)
    block.forEach(([M,c],i)=>{mesh.setMatrixAt(i,M);mesh.setColorAt(i,c)})
    mesh.name=label;mesh.castShadow=cast;mesh.receiveShadow=true;scene.add(mesh)
   }
  }
  return {add,flush}
 }
 const leafMat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
 leafMat.onBeforeCompile=s=>{
  s.uniforms.breeze=wind
  s.vertexShader='uniform float breeze;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   transformed.x+=.015*max(0.,position.y-10.)*sin(breeze*1.7+instanceMatrix[3].x*.037+position.z*.11);
  `)
 }
 const plain=new T.MeshLambertMaterial()
 const fruit=group(new T.SphereGeometry(1,7,5),new T.MeshStandardMaterial({roughness:.44}),'Apple clusters',false)
 const stone=group(new T.DodecahedronGeometry(1),plain,'Pebbles and fieldstone',false)
 const blooms=group(new T.IcosahedronGeometry(1,0),plain,'Meadow flowers',false)
 const trees=[]
 for(const b of terrain)if(b[4]==='tree')trees.push([(b[0]+b[2])/2,(b[1]+b[3])/(2*K),.81+r()*.4])
 for(let j=-1;j<=16;j++){
  for(const z of [-66,H/K+75])if(abs(j*105-806)>73)trees.push([j*105+r()*40,z+r()*42,.8+r()*.57])
  if(j<12)for(const x of [-72,W+76])trees.push([x,j*106+r()*40,.87+r()*.54])
 }
 const shades=[0x59752a,0x7a911e,0x9baf32,0x4f6e1b,0x78932b,0xb6ba3a,0x405c19]
 for(let type=0;type<4;type++){
  const tree=sprig(),apples=[]
  const fork=vec(r()*5,20+r()*8,1)
  tree.stem(vec(0,-3,0),fork,6.8,3.8,c.setHex(0x634529),10)
  for(let j=0;j<6;j++){
   const a=j*1.04
   tree.stem(vec(0,9,0),vec(cos(a)*13,-.5,sin(a)*13),3,.8,c.setHex(0x755832))
  }
  for(let j=0;j<11;j++){
   const a=j*2.4,reach=j<7?26+r()*10:5+r()*12
   const joint=vec(cos(a)*reach*.57,30+r()*9,sin(a)*reach*.57)
   const b=vec(cos(a)*reach,(j<7?39:58)+r()*9+type*2,sin(a)*reach)
   tree.stem(fork,joint,2.8,1.7,c.setHex(0x675033))
   tree.stem(joint,b,1.75,.72,c.setHex(0x725436))
   for(let k=0;k<14;k++){
    const q=k*2.4+j,rad=sqrt(r())*20
    const o=b.clone().add(vec(cos(q)*rad,12-rad*.7+r()*10,sin(q)*rad))
    tree.stem(b,o,.64,.11,c.setHex(0x736335),3)
    for(let f=0;f<10;f++){
     const base=o.clone().add(vec(r()*8-4,r()*7-4,r()*8-4))
     c.setHex(shades[Math.floor(r()*shades.length)]).multiplyScalar(.57+.66*(base.y/80))
     tree.leaf(base,f*2.39+k,4+r()*5,1.54+r()*1.16,r()*10-5,c)
    }
    if(r()>.42)apples.push(o.clone().add(vec(0,-3,0)))
   }
  }
  const batch=group(tree.finish(),leafMat,'Apple tree '+type)
  for(let j=type;j<trees.length;j+=4){
   const [x,z,s]=trees[j],y=height(x,z),angle=r()*tau
   batch.add(x,y,z,s,angle,r()>.5?0xfff9e4:0xf2ffe9)
   if(x>0&&x<W&&z>0&&z<H/K){
    for(const a of apples){
     const X=x+s*(a.x*cos(angle)+a.z*sin(angle)),Z=z+s*(a.z*cos(angle)-a.x*sin(angle))
     fruit.add(X,y+a.y*s,Z,1.25+r()*.77,angle,r()>.22?0xd73914:0xff9b27)
    }
    for(let k=0;k<18;k++){
     const X=x+r()*78-39,Z=z+r()*78-39
     fruit.add(X,height(X,Z)+1.3,Z,1.2+r()*.65,0,0xc14513)
    }
   }
  }
  batch.flush()
 }
 const grass=sprig(),bush=sprig()
 for(let k=0;k<22;k++){
  const o=vec(r()*14-7,-.9,r()*14-7)
  grass.leaf(o,r()*tau,1+r()*4,.16+r()*.45,2+r()*5,c.setHex(r()>.5?0xc5b852:0x80962b))
 }
 for(let j=0;j<66;j++){
  const a=j*2.399,l=r()*12
  bush.leaf(vec(cos(a)*l,11-l*.8+r()*5,sin(a)*l),a,3+r()*6,1+r()*1.9,r()*7,c.setHex(shades[j%7]))
 }
 const tufts=group(grass.finish(),leafMat,'Field grasses',false),shrubs=group(bush.finish(),leafMat,'Bramble and herbs',false)
 const pads=group(new T.CylinderGeometry(1,.93,.13,10),plain,'Lily pads',false)
 const plantBush=(x,z,s)=>shrubs.add(x,height(x,z)-2,z,s,r()*tau,r()>.5?0xe4eda3:0xacc682)
 for(let j=0;j<18600;j++){
  const x=r()*(W+130)-65,z=r()*(H/K+120)-60
  const d=road(x,z),y=height(x,z)
  if(abs(x-806)<50)continue
  if(d<27){
   if(r()<.55)stone.add(x,y+.14,z,.5+r()*1.6,r()*6,r()>.5?0x988264:0xd2b48e,.23+r()*.58,.4+r())
   continue
  }
  if(d<36&&r()<.44)continue
  const h=.6+r()*.72
  tufts.add(x,y,z,h,r()*6,r()>.5?0xe5edb1:0xf2ca8a)
  if(j%16===0&&d>46)plantBush(x,z,.39+r()*.47)
  if(j%14===0){
   const tone=[0xffcc28,0xffe08a,0xfff9dd,0xffcb2c,0xd98a81][Math.floor(r()*5)]
   for(let k=0;k<8;k++){
    const X=x+r()*17-8,Z=z+r()*17-8
    blooms.add(X,height(X,Z)+h*(2+r()*2),Z,.55+r()*.48,0,tone,.44,.7)
   }
  }
 }
 for(const [x,z] of trees){
  for(let j=0;j<5;j++)plantBush(x+r()*58-29,z+r()*58-29,.65+r()*.65)
 }
 for(let j=0;j<160;j++){
  const z=r()*H/K
  if(decks.some(([c,w])=>abs(c-z)<w/2+15))continue
  const sign=r()>.5?1:-1,x=806+sign*(24+r()*11)
  pads.add(x,-11.86+r()*.15,z,1.7+r()*2.6,r(),0x698032,.7,2.3)
  if(j%4===0)blooms.add(x,-11,z,1.8,0,0xfff5d4,1.2,1.7)
  tufts.add(806+sign*37,-14,z,2.5,r()*tau)
  if(j%4===0)plantBush(806+sign*56,z,.83)
 }
 for(const q of [fruit,stone,blooms,tufts,shrubs,pads])q.flush()
 return t=>wind.value=t
}
