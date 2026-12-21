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
  if(w<1.15){
   // A bent blade catches skylight even when viewed against its back.
   n.y+=1.4;n.normalize()
   const a=mid.clone().addScaledVector(v,-.66),b=mid.clone().addScaledVector(v,.66)
   a.y+=dy*.22;b.y+=dy*.22
   pt(o,c,n,.19);pt(b,c,n,.69);pt(a,c,n,.87)
   pt(a,c,n,.87);pt(b,c,n,.69);pt(end,c,n,1.65)
   return
  }
  // Fold each blade about a raised centre vein. Sunlight grazes the two sides independently.
  const ridge=mid.clone();ridge.y+=w*.26
  for(const sign of [-1,1]){
   const side=n.clone().addScaledVector(v,sign*.23).normalize()
   const l=mid.clone().addScaledVector(v,sign*.91),h=mid.clone().addScaledVector(v,sign*.85)
   l.addScaledVector(u,-.208);h.addScaledVector(u,.142)
   l.y-=w*.36;h.y-=w*.28
   const strip=[[o,.27],[l,.67],[h,1.07],[end,1.23]]
   for(let i=0;i<3;i++){
    const [a,ac]=strip[sign===1?i:i+1],[b,bc]=strip[sign===1?i+1:i]
    pt(ridge,c,n,1.12);pt(a,c,side,ac);pt(b,c,side,bc)
   }
  }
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
 const casters=[]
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
    const key=Math.floor((e[12]+105)/305)+10*Math.floor((e[14]+132)/311)
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(row)
   }
   for(const block of groups.values()){
    const mesh=new T.InstancedMesh(shape,material,block.length)
    block.forEach(([M,c],i)=>{mesh.setMatrixAt(i,M);mesh.setColorAt(i,c)})
    mesh.name=label;mesh.castShadow=cast;mesh.receiveShadow=true;scene.add(mesh)
    if(cast){
     mesh.computeBoundingBox()
     casters.push({mesh,bounds:mesh.boundingBox.clone(),swept:new T.Box3()})
    }
   }
  }
  return {add,flush}
 }
 const leafMat=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,specular:0x373122,shininess:23})
 leafMat.onBeforeCompile=s=>{
  s.uniforms.breeze=wind
  s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',`
   #include <normal_fragment_begin>
   // Thin leaves transmit some of the backlight.
   normal *= faceDirection;
  `).replace('#include <opaque_fragment>',`
   outgoingLight+=diffuseColor.rgb*vec3(.116,.096,.036);
   #include <opaque_fragment>
  `)
  s.vertexShader='uniform float breeze;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   transformed.x+=.007*max(0.,position.y-10.)*sin(breeze*1.7+instanceMatrix[3].x*.037+position.z*.11);
  `)
 }
 const plain=new T.MeshLambertMaterial()
 const fruit=group(new T.SphereGeometry(1,9,7),new T.MeshStandardMaterial({roughness:.24}),'Apple clusters',true)
 const stone=group(new T.DodecahedronGeometry(1),plain,'Pebbles and fieldstone',false)
 const blooms=group(new T.IcosahedronGeometry(1,0),plain,'Meadow flowers',false)
 const trees=[]
 for(const b of terrain)if(b[4]==='tree')trees.push([(b[0]+b[2])/2,(b[1]+b[3])/(2*K),.81+r()*.4])
 for(let j=-1;j<=16;j++){
  for(const z of [-66,H/K+75])if(abs(j*105-806)>73)trees.push([j*105+r()*40,z+r()*42,.8+r()*.57])
  if(j<12)for(const x of [-72,W+76])trees.push([x,j*106+r()*40,.87+r()*.54])
 }
 const shades=[0x486125,0x697c22,0x95a230,0x39561c,0x667d21,0xb3ae42,0x34491b]
 for(let type=0;type<4;type++){
  const tree=sprig(),apples=[]
  const bend=vec(3-type,15,2-type),fork=vec(-2+r()*5,27+r()*6,1)
  tree.stem(vec(0,-3,0),bend,6.6,4.2,c.setHex(0x533c2a),10)
  for(let k=0;k<10;k++){
   const a=k*tau/10,ray=vec(cos(a),0,sin(a))
   const line=bend.clone().addScaledVector(ray,4.03)
   const start=vec(0,-1,0).addScaledVector(ray,6.21)
   tree.stem(start,line,.72,.36,c.setHex(k%2?0x382a20:0x775636),3)
   tree.stem(line,fork.clone().addScaledVector(ray,3.39),.38,.18,c,3)
  }
  tree.stem(bend,fork,4.4,3.45,c.setHex(0x654c34),9)
  for(let j=0;j<6;j++){
   const a=j*1.04
   tree.stem(vec(0,8,0),vec(cos(a)*11,-1,sin(a)*11),3,.8,c.setHex(0x513e2d))
  }
  for(let j=0;j<12;j++){
   const a=j*2.4+type*.7,reach=j<7?29+r()*12:6+r()*16
   const joint=vec(cos(a)*reach*.5,36+r()*8,sin(a)*reach*.5)
   const b=vec(cos(a)*reach,(j<7?53:69)+r()*9+type*1.5,sin(a)*reach)
   tree.stem(j%3?fork:bend,joint,2.6,1.67,c.setHex(0x60452c))
   tree.stem(joint,b,1.84,.81,c.setHex(0x725436))
   for(let k=0;k<15;k++){
    const q=k*2.4+j,rad=sqrt(r())*21
    const o=b.clone().add(vec(cos(q)*rad,12-rad*.76+r()*10,sin(q)*rad))
    tree.stem(b,o,.64,.11,c.setHex(0x68502d),3)
    for(let f=0;f<8;f++){
     const angle=f*2.39+k
     const base=o.clone().add(vec(cos(angle)*r()*3,r()*5-2,sin(angle)*r()*3))
     c.setHex(shades[Math.floor(r()*shades.length)]).multiplyScalar(.68+.45*(base.y/86))
     tree.leaf(base,angle,4+r()*4.7,1.3+r()*.91,r()*9-4,c)
    }
    if(rad>14&&r()>.32){
     const end=o.clone().add(vec(2.7*cos(q),-.4-r()*1.8,2.7*sin(q)))
     tree.stem(o,end,.44,.21,c.setHex(0x66502b),3)
     tree.leaf(end,q+.9,5.4,1.64,2,c.setHex(0x809125))
     apples.push(end)
    }
   }
  }
  const batch=group(tree.finish(),leafMat,'Apple tree '+type)
  for(let j=type;j<trees.length;j+=4){
   const [x,z,s]=trees[j],y=height(x,z),angle=r()*tau
   batch.add(x,y,z,s,angle,r()>.5?0xfff9e4:0xf2ffe9)
   if(x>0&&x<W&&z>0&&z<H/K){
    for(const a of apples){
     const X=x+s*(a.x*cos(angle)+a.z*sin(angle)),Z=z+s*(a.z*cos(angle)-a.x*sin(angle))
     const size=(2.15+r()*1.03)*s
     fruit.add(X,y+a.y*s-size*.82,Z,size,angle,r()>.21?0xd2180c:0xe06212,size*1.07)
    }
    for(let k=0;k<12;k++){
     const X=x+r()*65-32,Z=z+r()*65-32
     fruit.add(X,height(X,Z)+1.54,Z,1.7+r()*.69,0,0xb32612)
    }
   }
  }
  batch.flush()
 }
 const grass=sprig(),bush=sprig(),spray=sprig()
 for(let k=0;k<22;k++){
  const o=vec(r()*17-8,-.65,r()*17-8)
  grass.leaf(o,r()*tau,1.5+r()*4,.19+r()*.29,1.3+r()*4,c.setHex(r()>.44?0xb5ae48:0x6e8a27))
 }
 for(let j=0;j<98;j++){
  const a=j*2.399,l=sqrt(r())*14
  bush.leaf(vec(cos(a)*l,14-l*.87+r()*5,sin(a)*l),a,3+r()*4,1.25+r()*1.25,r()*6,c.setHex(shades[j%7]))
 }
 // Clustered heads and bent stalks, one shared geometry for all flower patches.
 for(let k=0;k<9;k++){
  const a=k*2.399,d=sqrt(r())*10,o=vec(cos(a)*d,0,sin(a)*d)
  const end=o.clone().add(vec(cos(a)*2,3+r()*5-d*.19,sin(a)*2))
  spray.stem(o,end,.22,.12,c.setHex(0x7c882e),3)
  for(let j=0;j<5;j++){
   const t=j*tau/5+k
   spray.leaf(end,t,.69+r()*.8,.55,.33+r()*.45,c.setHex(0xffffff).multiplyScalar(1.9))
  }
 }
 const tufts=group(grass.finish(),leafMat,'Field grasses',false),shrubs=group(bush.finish(),leafMat,'Bramble and herbs',false)
 const flowers=group(spray.finish(),leafMat,'Wildflower drifts',false)
 function patch(x,z,size,pink=false){
  const color=pink?0xff7ea4:r()>.45?0xffc52a:0xffefcb
  flowers.add(x,height(x,z)-.3,z,size,r()*tau,color)
 }
 const pads=group(new T.CylinderGeometry(1,.93,.13,10),plain,'Lily pads',false)
 const plantBush=(x,z,s)=>shrubs.add(x,height(x,z)-2,z,s,r()*tau,r()>.5?0xe4eda3:0xacc682)
 for(let j=0;j<18200;j++){
  const x=r()*(W+130)-65,z=r()*(H/K+120)-60
  const d=road(x,z),y=height(x,z)
  if(abs(x-806)<50)continue
  if(d<27){
   if(r()<.55)stone.add(x,y+.14,z,.5+r()*1.6,r()*6,r()>.5?0x988264:0xd2b48e,.23+r()*.58,.4+r())
   continue
  }
  if(d<36&&r()<.44)continue
  const h=.59+r()*.58+.19*cos(x*.12+z*.08)
  tufts.add(x,y,z,h,r()*6,r()>.5?0xe5edb1:0xe6bc7f)
  if(j%16===0&&d>46)plantBush(x,z,.39+r()*.47)
  if(j%8===0)patch(x,z,.53+r()*.52)
 }
 for(const [x,z] of trees){
  for(let j=0;j<3;j++)plantBush(x+r()*54-27,z+r()*54-27,.39+r()*.42)
  for(let j=0;j<9;j++){
   const a=j*2.4,d=25+r()*32
   patch(x+cos(a)*d,z+sin(a)*d,.8+r()*.62,j%3===0)
  }
 }
 for(const [l,a,b,h,kind] of terrain){
  if(kind)continue
  for(let x=l;x<b;x+=12+r()*16){
   const z=(r()>.5?a/K-7:h/K+8)
   plantBush(x,z,.52+r()*.57)
   patch(x,z+6,1+r()*.57,true)
  }
 }
 for(let j=0;j<160;j++){
  const z=r()*H/K
  if(decks.some(([c,w])=>abs(c-z)<w/2+15))continue
  const sign=r()>.5?1:-1,x=806+sign*(24+r()*11)
  pads.add(x,-11.86+r()*.15,z,1.7+r()*2.6,r(),0x698032,.7,2.3)
  if(j%4===0)blooms.add(x,-11,z,1.8,0,0xfff5d4,1.2,1.7)
  tufts.add(806+sign*37,-14,z,2.5,r()*tau)
  if(j%4===0)plantBush(806+sign*56,z,.83)
  if(j%3===0){
   patch(806+sign*59,z,1.28,j%2===0)
   tufts.add(806+sign*53,height(806+sign*53,z),z,1.75,r()*tau,0xe9e1a1,2.68,1.54)
  }
 }
 // Pockets of bramble, taller grass and wild rose where the field meets the lanes.
 for(let j=0;j<4600;j++){
  const x=r()*W,z=r()*H/K,d=road(x,z)
  if(d<31||d>63||abs(x-806)<53)continue
  const size=(.86+.33*cos(x*.056+z*.1)+.28*r())
  tufts.add(x,height(x,z),z,size*1.25,r()*tau,0xe6e094,size*1.8,size*1.23)
  if(size>1.06&&r()<.38){
   const roses=r()<.34
   if(roses)plantBush(x,z,.62*size)
   for(let k=0;k<3;k++)patch(x+12*r()-6,z+12*r()-6,size*(roses?1.23:.88),roses)
  }
 }
 // Ivy fans over the crest and trails down the sides of intact boundary walls.
 const ivy=sprig()
 for(let n=0;n<6;n++){
  let start=vec((r()-.5)*12,0,-4-r()*6)
  const length=6+Math.floor(5*r())
  for(let k=0;k<length;k++){
   const end=vec(start.x+(r()-.5)*4.1,k<3?.9:1-(k-2)*1.83,k<3?start.z+3.2:.8+r()*1.4)
   ivy.stem(start,end,.28,.21,c.setHex(0x4c5725),3)
   for(let m=0;m<3;m++){
    ivy.leaf(end,(m===1?PI:0)+r()*.71,1.8+r()*2.65,1.21+r()*.64,(r()-.61)*3.6,c.setHex(shades[Math.floor(r()*7)]))
   }
   start=end
  }
 }
 const climbers=group(ivy.finish(),leafMat,'Trailing ivy',true)
 for(const [index,b] of terrain.entries()){
  if(index<9||index>19||index===12)continue
  const [l,a,h,e]=b
  const along=e-a>h-l,length=along?(e-a)/K:h-l
  for(let at=20;at<length-11;at+=26+r()*27){
   const x=along?h:l+at,z=along?a/K+at:e/K
   const mid=at-length*.5
   const drop=cos(mid*.093+(l+h)*.0085+(a+e)*.016/K)>.67?4.4:0
   climbers.add(x,height(x,z)+22.6-drop,z,.66+r()*.57,along?PI*.5:0,0xdbed87)
   plantBush(x,z+4,.74)
  }
 }
 climbers.flush()
 for(const q of [fruit,stone,blooms,tufts,shrubs,pads,flowers])q.flush()
 // A tree outside the viewport can still shade the ground inside it.
 // Extend each tile's bounds along the actual sun ray down to canal level.
 const frustum=new T.Frustum(),projection=new T.Matrix4(),ray=new T.Vector3()
 return (t,cam,sun)=>{
  wind.value=t
  cam.updateMatrixWorld()
  frustum.setFromProjectionMatrix(projection.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
  ray.subVectors(sun.target.position,sun.position)
  for(const {mesh,bounds,swept} of casters){
   const distance=(bounds.max.y+18)/Math.max(1,-ray.y)
   swept.copy(bounds)
   for(const k of ['x','z'])swept[ray[k]<0?'min':'max'][k]+=ray[k]*distance
   swept.min.y=-18
   mesh.castShadow=frustum.intersectsBox(swept.expandByScalar(2))
  }
 }
}
