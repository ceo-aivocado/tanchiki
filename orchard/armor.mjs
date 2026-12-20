import * as T from '../vendor/three.module.js'
import {mergeGeometries} from '../vendor/gltf/BufferGeometryUtils.js'
const pi=Math.PI
// Local axis X points along the barrel. Bake components sharing a finish into
// one buffer so every individual track shoe and bolt doesn't cost a draw call.
function batch(){
 const parts=[]
 function add(g,c,x,y,z,rx=0,ry=0,rz=0){
  if(g.index)g=g.toNonIndexed()
  g.rotateX(rx);g.rotateZ(rz);g.rotateY(ry);g.translate(x,y,z)
  const v=g.attributes.position,colors=[],uv=[],color=new T.Color(c)
  for(let i=0;i<v.count;i++){
   colors.push(color.r,color.g,color.b)
   uv.push((v.getX(i)+v.getY(i)*.43)/50,(v.getZ(i)+v.getY(i)*.64)/50)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  parts.push(g)
 }
 function box(c,x,y,z,l,h,w,rz=0,ry=0,rx=0){add(new T.BoxGeometry(l,h,w),c,x,y,z,rx,ry,rz)}
 function cyl(c,x,y,z,r,l,axis='y',top=r){add(new T.CylinderGeometry(top,r,l,20),c,x,y,z,axis==='z'?pi/2:0,0,axis==='x'?-pi/2:0)}
 function ring(c,x,y,z,r,t,axis='y'){add(new T.TorusGeometry(r,t,5,24),c,x,y,z,axis==='y'?pi/2:0,axis==='x'?pi/2:0)}
 // Each ring describes [height,rear,nose,half-width,rear cut,front cut].
 function plate(c,rings){
  const points=rings.map(([y,a,b,w,p,q])=>[[a,y,-w+p],[a+p,y,-w],[b-q,y,-w],[b,y,-w+q],[b,y,w-q],[b-q,y,w],[a+p,y,w],[a,y,w-p]])
  const arr=[]
  for(let k=1;k<points.length;k++){
   const a=points[k-1],b=points[k]
   for(let j=0;j<8;j++){let n=(j+1)%8;arr.push(...a[j],...b[j],...b[n],...a[j],...b[n],...a[n])}
  }
  const a=points.at(-1)
  for(let i=1;i<7;i++)arr.push(...a[0],...a[i+1],...a[i])
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(arr,3));g.computeVertexNormals()
  add(g,c,0,0,0)
 }
 return {box,cyl,ring,plate,finish(material){
  const g=mergeGeometries(parts);for(const a of parts)a.dispose()
  const o=new T.Mesh(g,material);o.castShadow=o.receiveShadow=true;return o
 }}
}
let steel
export function metal(){
 if(steel)return steel
 const tile=document.createElement('canvas');tile.width=tile.height=512
 const c=tile.getContext('2d')
 c.fillStyle='#ece6da';c.fillRect(0,0,512,512)
 let seed=3129
 const r=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 for(let i=0;i<95;i++){
  const x=r()*512,y=r()*512,d=r()*60
  c.fillStyle=i%4?'#262b2148':'#74634370'
  c.beginPath()
  for(let a=0;a<6.29;a+=.4)c.lineTo(x+d*Math.cos(a)*(r()*.45+.6),y+d*.55*Math.sin(a)*(r()*.6+.55))
  c.fill()
 }
 for(let i=0;i<38000;i++){
  c.fillStyle=i%3?'#302b2144':'#fffde962'
  c.fillRect(r()*512,r()*512,1+r()*2,r()*1.7)
 }
 for(let i=0;i<550;i++){c.fillStyle='#fff3bf85';c.fillRect(r()*512,r()*512,r()*10,.8)}
 const map=new T.CanvasTexture(tile);map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4
 return steel=new T.MeshStandardMaterial({vertexColors:true,map,bumpMap:map,bumpScale:.13,metalness:.35,roughness:.57})
}
export function buildTank(team){
 const root=new T.Group(),paint=team?0xa06b4b:0x7c8866,edge=team?0xbe9168:0xa5aa82,
  stripe=team?0xef492e:0x25bfc5,black=0x242627,steel=0x565747,mud=0x67523c,rim=0xb8a387
 const body=batch(),h=body
 const length=96+Math.PI*11,links=60
 const link=batch()
 link.box(0x463d31,0,0,0,length/links-.12,1.23,7.7)
 link.box(0x706858,0,.76,0,.76,.56,7.96)
 for(const side of [-1,1])link.box(0x98836b,.51,.58,side*3.35,.79,.48,.7)
 const belt=new T.InstancedMesh(link.finish(metal()).geometry,metal(),links*2)
 belt.castShadow=belt.receiveShadow=true;belt.frustumCulled=false;root.add(belt)
 const stamp=new T.Object3D(),arc=5.5*Math.PI,travel=[0,0]
 function animate(distance,turn){
  for(let side=0;side<2;side++){
   const sign=side?1:-1
   travel[side]=(length+travel[side]+distance-sign*turn*15.4)%length
   for(let i=0;i<links;i++){
    let f=(i*length/links+travel[side])%length,x,y,a
    if(f<48){x=f-24;y=11.34;a=0}
    else if(f<48+arc){a=(f-48)/5.5;x=24+Math.sin(a)*5.5;y=5.84+Math.cos(a)*5.5}
    else if(f<96+arc){x=24-(f-48-arc);y=.34;a=Math.PI}
    else{a=Math.PI+(f-96-arc)/5.5;x=-24+Math.sin(a)*5.5;y=5.84+Math.cos(a)*5.5}
    stamp.position.set(x,y,sign*15.4);stamp.rotation.z=-a;stamp.updateMatrix()
    belt.setMatrixAt(side*links+i,stamp.matrix)
   }
  }
  belt.instanceMatrix.needsUpdate=true
 }
 animate(0,0)
 h.plate(paint,[[3,-25,24,11,2,2],[10,-30,31,15,2,3],[13.5,-29,20,14,2,3],[14,-28,19,13,2,2]])
 for(const s of [-1,1]){
  h.box(black,0,6,15*s,50,11,7)
  for(let i=-3;i<=3;i++){
   const x=i*7.8
   h.cyl(black,x,5.7,s*16.1,5.25,5,'z')
   h.cyl(paint,x,5.7,s*18.6,4,1,'z')
   h.ring(mud,x,5.7,s*19.1,3.4,.42,'z')
   h.cyl(steel,x,5.7,s*19.1,1.6,.75,'z')
  }
  h.box(black,-2,11.9,s*15.5,52,1,7.7)
  for(let j=0;j<7;j++){
   let x=-23+7.2*j
   h.box(j===4?stripe:j%3?paint:steel,x,12.8,s*15.4,6.85,1.1,7.65)
   h.box(j===4?stripe:paint,x,10,s*19.15,6.65,5,.85,0,0,-s*.08)
   h.box(edge,x,13.46,s*18.9,6.66,.38,.46)
   if(j!==4)h.box(steel,x,13.56,s*16,5.65,.34,.48)
   for(const dx of [-2.5,2.5])h.cyl(rim,x+dx,13.5,s*17.8,.35,.21)
  }
  h.box(steel,-20,14.1,s*6.3,12,.6,10.3)
  for(let j=0;j<11;j++)h.box(black,-25+j,14.6,s*6.3,.56,.52,9.4)
  h.cyl(black,25,12.2,s*10,1.36,1.4,'x')
  h.cyl(0xffedc1,25.8,12.2,s*10,1,.3,'x')
  h.box(0x902919,-30,10,s*10,1,1.45,3.2)
  h.ring(rim,28,9,s*7,1.2,.35,'x')
  h.box(edge,24.3,12.45,s*6.6,10.8,.32,1.2,-.29)
 }
 for(const s of [-1,1]){
  h.box(steel,-30.3,7,s*8,1.5,6,6)
  h.ring(rim,-31.5,7,s*8,1.83,.51,'x')
  h.cyl(black,-30.6,11,s*4,1.25,2.4,'x')
  h.cyl(mud,-31.5,11,s*4,.9,.38,'x')
  for(let j=0;j<9;j++)h.box(0x584b3a,-23+j*5,9,s*19.7,2,.65,.46)
 }
 h.cyl(black,1,14.3,0,13.7,1.5)
 h.cyl(steel,1,15,0,10.6,1)
 root.add(h.finish(metal()))
 const t=batch(),turret=new T.Group()
 t.plate(steel,[[15,-13,15,10,2,4],[17,-16,16,12.9,3,5.4],[22,-12.7,11,10,2.2,4]])
 t.plate(edge,[[22,-12.7,11,10,2.2,4],[22.65,-12,10,9.4,2,3.7]])
 t.box(black,0,25.3,-5,5,1.6,2.2)
 t.cyl(steel,6,25.4,-5,.51,9,'x')
 t.box(0x70644b,0,25.3,-7,3.2,2,1.9)
 t.box(steel,-12.5,22.85,1.7,2.6,1,8)
 t.cyl(0x756443,-16.3,23.4,4,1.75,9,'z')
 for(const z of [1,7])t.ring(black,-16.3,23.4,z,1.74,.34,'z')
 for(const s of [-1,1]){
  t.box(steel,-16,19,s*5,6,5.5,9.9)
  t.box(paint,-16,21.9,s*5,5.6,.65,9.6)
  for(let j=0;j<3;j++)t.box(edge,-16,22.3,s*(1+j*3.5),5.9,.36,.42)
  t.box(stripe,-6,22.68,s*7.7,4,.36,4.5)
  t.box(stripe,-6,19.9,s*11.37,4,6,.6,0,0,-s*.52)
  t.box(steel,4.9,19,s*11.05,6,3.2,2.1,0,s*.13)
  for(let j=0;j<4;j++)t.cyl(black,3.1+j*1.45,20.7,s*11.5,.64,2.5)
  t.cyl(black,-3,22.95,s*4.7,3.93,.52)
  t.cyl(edge,-3,23.42,s*4.7,3.54,.57)
  t.cyl(paint,-3,23.8,s*4.7,3.12,.3)
  t.box(steel,-3,24.25,s*4.7,.6,.5,2.6)
  t.box(black,4,23,s*5,3.6,1.65,3.65)
  t.box(0x60858c,5.9,23,s*5,.42,1.23,3.2)
  t.box(edge,4,24,s*5,4,.5,4)
  t.cyl(steel,-10,23,s*7,.72,1.85)
  t.cyl(black,-10,29,s*7,.12,s===1?12:8)
 }
 t.box(steel,13,19,0,7,5.8,8.5)
 t.cyl(black,16,19,0,3.4,4,'x')
 turret.add(t.finish(metal()))
 for(let i=0;i<4;i++){
  t.box(0x545142,-14.3,23,-8+i*4.9,6,.46,.6)
  t.box(0x383c32,-18.6,20.2,-8+i*5,.5,4.8,.8)
 }
 for(const s of [-1,1]){
  t.box(0x474638,-7,19,s*12.6,12,3,2.7)
  for(let j=0;j<3;j++){
   t.box(j===1?stripe:edge,-11+j*4,20,s*12.6,3.72,3.23,2.71)
   t.cyl(black,-11+j*4,21.73,s*12.6,.3,.43)
  }
 }
 const g=batch()
 g.cyl(paint,21,19,0,2.75,8,'x',2.04)
 g.cyl(edge,37,19,0,1.63,29,'x',1.27)
 for(const [x,r,l,c] of [[24,2.38,1,black],[31,2.23,5,paint],[42,1.61,1.4,stripe],[44,1.6,1.4,stripe],[51,1.95,3,steel],[52.6,1.5,.17,black]])g.cyl(c,x,19,0,r,l,'x')
 const gun=g.finish(metal());turret.add(gun);root.add(turret)
 return {root,turret,gun,animate}
}
export function wall(w){
 const [x,y,X,Y]=w.b,b=batch(),long=X-x>Y-y,len=long?X-x:(Y-y)/.84
 let seed=x*y
 const ran=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const palette=[0xaa5e3c,0x997358,0x9f4b2b,0xb16a48,0xb48368,0x874735,0xcc8b65]
 b.box(0x625340,0,6,0,len-3,12,14)
 for(let layer=0;layer<5;layer++)for(let j=0;j<2;j++){
  let i=-len/2
  while(i<len/2-.1){
   const size=Math.min(len/2-i,6+ran()*4)
   const c=palette[Math.floor(ran()*palette.length)]
   if(size>1&&(layer<3||ran()>.11+(layer-3)*.21)){
    const mid=i+size/2,z=(j-.5)*9+ran()-.5,h=2+layer*4
    const tilt=ran()*.15-.075
    b.box(c,mid,h,z,size-.24,3.68+ran()*.36,8.6+ran(),tilt,ran()*.08-.04,ran()*.14-.07)
    if(layer>2&&ran()<.35)b.box(0xa89766,mid,h+2,z,2+ran()*4,.52,1.9,tilt,.19,0)
    if(ran()>.58)b.box(0x77723c,mid,h+2,z,ran()*4,1,3,.04,ran())
   }
   i+=size
  }
 }
 for(let j=0;j<54;j++){
  const u=(ran()-.5)*(len+9),v=(j%2?1:-1)*(9+ran()*5)
  if(j%3)b.box(j%2?0x848037:0x626432,u,1.4,v,ran()*2+.5,ran()*6,.56,ran()-.5,ran()*2,ran()-.5)
  else b.box(palette[j%7],u,.75,v,2+ran()*4,1+ran()*3,2+ran()*3,ran(),ran())
 }
 const o=b.finish(metal());o.rotation.y=long?0:Math.PI/2;o.position.set((x+X)/2,0,(y+Y)/1.68)
 return o
}
