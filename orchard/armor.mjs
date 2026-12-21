import * as T from '../vendor/three.module.js'
import {mergeGeometries} from '../vendor/gltf/BufferGeometryUtils.js'
const pi=Math.PI
// Local axis X points along the barrel. Bake components sharing a finish into
// one buffer so every individual track shoe and bolt doesn't cost a draw call.
function batch(armored=false){
 const parts=[]
 function add(g,c,x,y,z,rx=0,ry=0,rz=0){
  if(g.index)g=g.toNonIndexed()
  g.rotateX(rx);g.rotateZ(rz);g.rotateY(ry);g.translate(x,y,z)
  if(armored&&!g.hasAttribute('wear'))g.setAttribute('wear',new T.BufferAttribute(new Float32Array(g.attributes.position.count),1))
  const v=g.attributes.position,colors=[],uv=[],color=new T.Color(c)
  for(let i=0;i<v.count;i++){
   colors.push(color.r,color.g,color.b)
   uv.push((v.getX(i)+v.getY(i)*.43)/50,(v.getZ(i)+v.getY(i)*.64)/50)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  parts.push(g)
 }
 function box(c,x,y,z,l,h,w,rz=0,ry=0,rx=0){
  if(!armored||Math.min(l,h,w)<.8)return add(new T.BoxGeometry(l,h,w),c,x,y,z,rx,ry,rz)
  // Cut a small chamfer around the perimeter. Exposed edges wear faster.
  const g=new T.BoxGeometry(l,h,w,3,3,3),p=g.attributes.position
  const b=Math.min(.49,l*.21,h*.21,w*.21),ext=[l/2,h/2,w/2],wear=[]
  for(let j=0;j<p.count;j++){
   const a=[p.getX(j),p.getY(j),p.getZ(j)]
   const corners=a.filter((v,k)=>Math.abs(v)>ext[k]*.8).length
   const q=a.map((v,k)=>Math.sign(v)*(ext[k]-b+(Math.abs(v)>ext[k]*.8?b/Math.sqrt(corners):0)))
   p.setXYZ(j,...q);wear.push(corners>1?1:0)
  }
  g.setAttribute('wear',new T.Float32BufferAttribute(wear,1))
  const flat=g.toNonIndexed();flat.computeVertexNormals()
  add(flat,c,x,y,z,rx,ry,rz)
 }
 function cyl(c,x,y,z,r,l,axis='y',top=r){add(new T.CylinderGeometry(top,r,l,20),c,x,y,z,axis==='z'?pi/2:0,0,axis==='x'?-pi/2:0)}
 function ring(c,x,y,z,r,t,axis='y'){add(new T.TorusGeometry(r,t,5,24),c,x,y,z,axis==='y'?pi/2:0,axis==='x'?pi/2:0)}
 // Each ring describes [height,rear,nose,half-width,rear cut,front cut].
 function plate(c,rings){
  const points=rings.map(([y,a,b,w,p,q])=>[[a,y,-w+p],[a+p,y,-w],[b-q,y,-w],[b,y,-w+q],[b,y,w-q],[b-q,y,w],[a+p,y,w],[a,y,w-p]])
  const arr=[],wear=[]
  for(let k=1;k<points.length;k++){
   const a=points[k-1],b=points[k]
   for(let i=0;i<48;i++)wear.push(k===points.length-1?1:0)
   for(let j=0;j<8;j++){let n=(j+1)%8;arr.push(...a[j],...b[j],...b[n],...a[j],...b[n],...a[n])}
  }
  const a=points.at(-1)
  for(let i=1;i<7;i++)arr.push(...a[0],...a[i+1],...a[i])
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(arr,3));g.computeVertexNormals()
  if(armored)g.setAttribute('wear',new T.Float32BufferAttribute(wear.concat(Array(18).fill(0)),1))
  add(g,c,0,0,0)
 }
 return {add,box,cyl,ring,plate,finish(material){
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
// Shared paint, bare metal on corners, and earth deposited around the running gear.
// Sample in part coordinates, so scratches follow animated links and turret rotation.
let enamel
function lacquer(){
 if(enamel)return enamel
 const mat=metal().clone()
 mat.metalness=.39;mat.roughness=.43
 mat.onBeforeCompile=s=>{
  s.vertexShader='attribute float wear;varying float edgeWear;varying vec3 part;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   edgeWear=wear;part=position;
  `)
  s.fragmentShader='varying float edgeWear;varying vec3 part;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 surf=part.xz+part.y*vec2(.38,.82);
   float salt=texture2D(map,surf*.041).r;
   float grime=texture2D(map,surf*.016).g;
   float abrasion=edgeWear*smoothstep(.48,.86,salt);
   float mud=(1.-smoothstep(2.,10.,part.y))*(1.-smoothstep(.66,.94,grime));
   diffuseColor.rgb*=.56+.63*grime;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.36,.15),abrasion*.81);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.115,.051)*salt,.71*mud);
  `).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   roughnessFactor=clamp(.56-.27*abrasion+.34*mud+.23*(.76-salt),.23,.93);
  `)
 }
 return enamel=mat
}
export function buildTank(team){
 const root=new T.Group(),paint=team?0x9b3028:0x256265,edge=team?0xc34732:0x378084,
  stripe=team?0xef492e:0x25bfc5,black=0x242627,steel=0x43443b,mud=0x67523c,rim=0xb8a387
 const body=batch(true),h=body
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
 h.box(steel,21.8,13.35,0,4.5,1.35,7,-.29)
 h.box(black,22.7,14.2,0,1.4,.69,5,-.29)
 h.box(0x99b7b1,23,14.27,0,.86,.71,3.6,-.29)
 for(const s of [-1,1]){
  h.box(black,0,6,15*s,50,11,7)
  for(let i=-3;i<=3;i++){
   const x=i*7.8
   h.cyl(black,x,5.7,s*16.1,4.01,5,'z')
   h.cyl(mud,x,5.7,s*18.6,3.55,1,'z')
   h.ring(mud,x,5.7,s*19.1,3.4,.42,'z')
   h.cyl(steel,x,5.7,s*19.1,1.97,.75,'z')
   h.cyl(rim,x,5.7,s*19.58,.92,.43,'z')
   for(let k=0;k<6;k++)h.box(black,x+2.46*Math.cos(k*pi/3),5.7+2.46*Math.sin(k*pi/3),s*19.25,.83,.83,.38,k*pi/3)
  }
  h.box(black,-2,11.9,s*15.5,52,1,7.7)
  for(let j=0;j<7;j++){
   let x=-23+7.2*j
   h.box(j===4?edge:j%3?paint:steel,x,12.8,s*15.4,6.85,1.1,7.65)
   h.box(j===4?edge:paint,x,11,s*19.15,6.65,2.85,.85,0,0,-s*.08)
   h.box(rim,x,13.46,s*18.9,6.66,.38,.46)
   if(j!==4)h.box(steel,x,13.56,s*16,5.65,.34,.48)
   for(const dx of [-2.5,2.5])h.cyl(rim,x+dx,13.5,s*17.8,.35,.21)
  }
  h.box(mud,-20,14.1,s*6.3,12,.6,10.3)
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
 // Tow cable, spare pads, tool chest and asymmetric rolled tarp.
 h.box(mud,-22,14.8,15.1,10.5,3.7,6.1)
 h.box(0x95825c,-22,16.95,15.1,10.9,.9,6.38)
 for(const x of [-25,-19])h.box(steel,x,17.5,15.2,1,.45,6.4)
 for(let j=0;j<4;j++)h.box(steel,-25+j*2.4,14.2,-15,2.1,1.38,5)
 h.cyl(0x79603c,-26.1,16.3,0,1.88,19,'z')
 for(const z of [-6,6])h.ring(black,-26.1,16.3,z,1.91,.33,'z')
 root.add(h.finish(lacquer()))
 const t=batch(true),turret=new T.Group()
 t.plate(paint,[[15,-13,15,10,3,4],[16.7,-16,16,13.85,4,6],[22.9,-14.1,13.5,12.3,4,5],[24.2,-12.7,12.5,11.3,4,4.8]])
 t.plate(edge,[[24.16,-12.7,12.5,11.3,4,4.8],[24.59,-12,12,10.9,3.9,4.7]])
 for(const s of [-1,1]){
  t.box(steel,-16.8,19,s*5.25,6.9,6.9,9.85)
  t.box(paint,-16.8,22.5,s*5.25,7.12,.94,10.1)
  for(let j=0;j<3;j++)t.box(rim,-17,23,s*(1.8+j*3.3),5.4,.34,.42)
  t.box(0x514b3c,-5,19.6,s*13.55,13,4.85,2.7,0,0,-s*.17)
  for(let j=0;j<3;j++){
   t.box(j===1?paint:edge,-9+j*4.3,20,s*14.4,3.95,4.5,2.3,0,0,-s*.18)
   t.cyl(rim,-9+j*4.3,22.38,s*14.1,.39,.32)
  }
  t.box(steel,5.25,19,s*12.6,6.6,3.2,2.3,0,s*.13)
  for(let j=0;j<3;j++){
   t.cyl(black,3.1+j*2,21.5,s*12.3,.86,3.1)
   t.ring(0x937859,3.1+j*2,23.04,s*12.3,.74,.18)
  }
  t.box(black,6.8,25,s*7,4.1,1.3,3.42)
  t.box(0x8eb5bb,8.91,25.25,s*7,.36,.97,2.75)
  t.box(paint,6.9,25.93,s*7,4.67,.62,3.95)
  for(let j=0;j<4;j++)t.cyl(rim,-8+j*3.3,24.63,s*9.38,.41,.32)
 }
 t.cyl(black,-9,25.1,-7.3,1.2,1.6)
 t.cyl(steel,-9,31,-7.3,.155,11)
 t.cyl(black,-1,24.92,0,8.56,.74)
 t.cyl(paint,-1,25.6,0,8.14,1.23)
 t.ring(0xb79762,-1,26.24,0,7.47,.42)
 t.cyl(edge,-1,26.27,0,6.92,.31)
 // Raised enamel unit markings remain legible at combat distance.
 if(team){
  for(const x of [-3.8,.5])for(const s of [-1,1])t.box(0xffefcd,x,26.55,s*2.27,2.2,.3,5.85,0,s*-.54)
 }else{
  const star=new T.Shape()
  for(let i=0;i<10;i++){
   const a=i*pi/5,r=i%2?2.91:6.63
   star[i?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r)
  }
  star.closePath()
  t.add(new T.ExtrudeGeometry(star,{depth:.18,bevelEnabled:false}),0xffca53,-1,26.45,0,-pi/2)
 }
 t.box(steel,13,19.7,0,7.4,7.6,9.8)
 t.cyl(black,16,19.4,0,4.12,4.3,'x')
 t.ring(rim,17.8,19.4,0,3.84,.48,'x')
 turret.add(t.finish(lacquer()))
 const g=batch(true)
 g.cyl(paint,21,19.4,0,3.46,8,'x',2.76)
 g.cyl(edge,35.25,19.4,0,2.21,24,'x',1.87)
 for(const [x,r,l,c] of [[24,3.07,1.4,steel],[30,2.62,5,paint],[41,2.15,1.25,rim],[44,2.14,1.22,rim],[46.4,2.56,1.3,steel]])g.cyl(c,x,19.4,0,r,l,'x')
 for(const x of [27.6,32.52,47.3])g.ring(0xc8a472,x,19.4,0,2.48,.29,'x')
 // Open muzzle with recessed bore and a machined collar.
 for(const [radius,color,side] of [[2.86,steel,1],[1.79,0x171615,-1]]){
  const shell=new T.CylinderGeometry(radius,radius,5.5,24,1,true)
  if(side<0){
   const idx=shell.index.array
   for(let i=0;i<idx.length;i+=3)[idx[i],idx[i+1]]=[idx[i+1],idx[i]]
   for(let i=0;i<shell.attributes.normal.array.length;i++)shell.attributes.normal.array[i]*=-1
  }
  g.add(shell,color,49.45,19.4,0,0,0,-pi/2)
 }
 g.add(new T.RingGeometry(1.79,2.86,24),rim,52.2,19.4,0,0,pi/2)
 g.cyl(0x090908,47.45,19.4,0,1.78,.18,'x')
 const gun=g.finish(lacquer());turret.add(gun);root.add(turret)
 return {root,turret,gun,animate}
}
// Rough fired clay has no lacquer. The light mortar bed stays recessed so
// missing courses, broken corners and the top edge make a readable silhouette.
let clay
function terracotta(){
 if(clay)return clay
 const source=metal().map
 clay=new T.MeshStandardMaterial({vertexColors:true,map:source,bumpMap:source,bumpScale:.85,roughness:.95})
 return clay
}
export function wall(w){
 const [x,y,X,Y]=w.b,b=batch(true),long=X-x>Y-y,len=long?X-x:(Y-y)/.84
 let seed=x*y
 const ran=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const palette=[0x9c5431,0xb77552,0x9a5035,0xab6444,0xb48368,0x885239,0xb2754a]
 // Bonded masonry, with a continuous damaged section rather than loose bricks in mid-air.
 const breach=len*(ran()-.5)*.71
 b.box(0x89735a,0,5,0,len-1,10,15.7)
 for(let layer=0;layer<6;layer++){
  const row=layer*3.35+1.7
  for(let j=0;j<2;j++){
   let i=-len/2
   while(i<len/2-.1){
    let size=i===-len/2&&(layer+j)%2?5:9+ran()*2.9
    if(len/2-i<size+3)size=len/2-i
    const mid=i+size/2,z=(j-.5)*8.59+ran()*.32-.16
    const gap=Math.abs(mid-breach)
    const last=gap<6?3:gap<15?4:5
    if(layer<=last){
     const tilt=(ran()-.5)*(layer===last?.17:.044)
     const c=new T.Color(palette[Math.floor(ran()*palette.length)]).multiplyScalar(.82+ran()*.33)
     b.box(c,mid,row,z,size-.16,3.21+ran()*.16,8.59+ran()*.26,tilt,(ran()-.5)*.056,(ran()-.5)*.061)
     if(layer===last&&ran()<.52){
      const moss=ran()>.55?0x778230:0x777836
      for(let k=0;k<4;k++)b.add(new T.IcosahedronGeometry(.65+ran()*.84,0),moss,mid+(ran()-.5)*size*.74,row+1.25,z+(ran()-.5)*6,.2,ran(),.5)
     }
    }
    i+=size
   }
  }
 }
 for(let j=0;j<56;j++){
  const u=(ran()-.5)*(len+9),v=(j%2?1:-1)*(8+ran()*6)
  if(j%3)b.box(j%2?0x848037:0x626432,u,1.4,v,ran()*1.4+.36,ran()*6,.41,ran()-.5,ran()*2,ran()-.5)
  else b.add(new T.DodecahedronGeometry(.77+ran()*1.8,0),palette[j%7],u,.55,v,ran(),ran(),ran())
 }
 const o=b.finish(terracotta());o.rotation.y=long?0:Math.PI/2;o.position.set((x+X)/2,0,(y+Y)/1.68)
 return o
}
