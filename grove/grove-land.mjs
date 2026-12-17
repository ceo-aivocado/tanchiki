import * as T from '../vendor/three.module.js'
import {GLTFLoader} from '../vendor/gltf/GLTFLoader.js'
const {PI,cos,sin,min,max,hypot}=Math,rad=PI/180, sy=sin(57*rad),Z=y=>(y-470.5)/sy,X=x=>x-836
const P=(x,y,h=0)=>new T.Vector3(X(x),h,Z(y))
// Change only the enamel in the fragment shader; keep chips, metal, markings and tracks.
const colors=new Map()
export function enamel(src,red){
 const key=src.uuid+red
 if(colors.has(key))return colors.get(key)
 const mat=src.clone()
 mat.customProgramCacheKey=()=>red?'ruby':'lagoon'
 mat.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec3 c = diffuseColor.rgb;
   float a = smoothstep(0.12,0.44,(min(c.b,c.g)-c.r)/max(0.003,max(c.g,c.b)));
   vec3 paint = ${red?'vec3(1.45*c.g,0.063*c.b+0.4*c.r,0.264*c.b+0.20*c.r)':'vec3(c.r*0.9,c.g*1.12,c.b*1.29)'};
   diffuseColor.rgb = mix(c,paint,a);`)
 }
 colors.set(key,mat);return mat
}
export function loadArt(inGame=false){
 const loader=new GLTFLoader()
 return Promise.all(['grove-meadow.glb','grove-vehicle.glb'].map(f=>loader.loadAsync(new URL(f,import.meta.url).href)))
}
export function landscape(renderer,scene,treeFile,inGame=false){
let seed=20261217, owner=null
const slots=new Map(), hidden=new T.Matrix4().makeScale(0,0,0)
function visibility(id,active){
 const group=slots.get(id)
 if(!group||group.active===active)return
 group.active=active
 for(const {mesh,i,matrix} of group){
  mesh.setMatrixAt(i,active?matrix:hidden)
  mesh.instanceMatrix.needsUpdate=true
 }
}
const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),rnd=(a,b)=>a+(b-a)*r(),pick=a=>a[Math.floor(r()*a.length)],clamp=(a,x,y)=>min(y,max(x,a))
const temp=new T.Object3D(), batches=new Map()
const matte=new T.MeshStandardMaterial({roughness:.91,flatShading:true,vertexColors:true})
const plain=new T.MeshStandardMaterial({roughness:.91,flatShading:true})
const leaf=new T.DodecahedronGeometry(1,0), pebble=new T.IcosahedronGeometry(1,0),box=new T.BoxGeometry()
function put(g,x,y,h,w,d,t,col,ay=0,az=0,ax=0,cast=true,material=g.attributes.color?matte:plain){
 const id=g.uuid+material.uuid+cast
 if(!batches.has(id))batches.set(id,{g,material,cast,items:[]})
 temp.position.copy(P(x,y,h));temp.scale.set(w,t,d);temp.rotation.set(ax,ay,az,'YXZ');temp.updateMatrix()
 batches.get(id).items.push([temp.matrix.clone(),new T.Color(col),owner])
}
function commit(target=scene){
 for(const {g,material,cast,items} of batches.values()){
  const mesh=new T.InstancedMesh(g,material,items.length)
  items.forEach(([matrix,c,id],i)=>{
   mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c)
   if(id!=null){
    if(!slots.has(id))slots.set(id,Object.assign([],{active:true}))
    slots.get(id).push({mesh,i,matrix})
   }
  })
  mesh.receiveShadow=true;mesh.castShadow=cast;mesh.computeBoundingSphere();target.add(mesh)
 }
 batches.clear()
}
// Multi-ring chamfers, slightly broken corners and a shallow faceted crown.
function chamfer(b,t,rough=0,cap=.005){
 const v=[],c=[],corners=[[1,1],[-1,1],[-1,-1],[1,-1]],rings=[]
 const wobble=Array.from({length:8},()=>[rnd(-1,1)*rough,rnd(-1,1)*rough,rnd(-1,1)*rough])
 for(const [h,size,cut] of [[-.5,.47,b],[-.5+t,.5,b],[.5-t,.5,b],[.5,.5-t*.57,b*.8]]){
  const ring=[]
  for(const [i,[x,z]] of corners.entries()){
   const a=[x*(size-cut),h,z*size],l=[x*size,h,z*(size-cut)]
   ring.push(...(i%2?[a,l]:[l,a]))
  }
  rings.push(ring.map((p,i)=>p.map((n,j)=>n+wobble[i][j]*(h>0?1:.51))))
 }
 const face=(a,b,d,f1,f2=f1,f3=f1)=>{v.push(...a,...b,...d);for(const f of [f1,f2,f3])c.push(f,f,f)}
 for(let i=0;i<8;i++){
  const j=(i+1)%8
  for(let k=0;k<3;k++){
   const a=rings[k],q=rings[k+1],lo=[.39,.54,1.05][k],hi=[.54,1.04,1.21][k]
   face(a[i],q[j],a[j],lo,hi,lo);face(a[i],q[i],q[j],lo,hi,hi)
  }
  const f=rnd(.925,1.065)
  face(rings[3][i],[0,.5+cap,0],rings[3][j],f,f,f)
  face(rings[0][i],rings[0][j],[0,-.5,0],.46)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.computeVertexNormals();return g
}

// Chipped blocks are built from offset shoulder rings. The cut faces meet along broad planes.
function dressedStone(outer){
 const n=outer?10:8,verts=[],colors=[],a=rnd(-.14,.14)
 const ring=Array.from({length:n},(_,i)=>{
  const t=outer?a+(i+.5)*2*PI/n+rnd(-.085,.085):a*.3+Math.floor(i/2)*PI/2+(i%2?.997:.574)+rnd(-.052,.052)
  const X=cos(t),Y=sin(t),radius=.5/max(Math.abs(X),Math.abs(Y))
  return [X*radius*rnd(.89,1.04),Y*radius*rnd(.89,1.04),rnd(.4,1),rnd(-1,1)]
 })
 const cx=rnd(-.16,.16),cz=rnd(-.17,.17),mix=outer?.38:rnd(.19,.32)
 const rows=[0,1,2,3].map(row=>ring.map(([x,z,f,v],i)=>{
  const d=[.93,1,.97,1-mix*f][row]
  return [x*d+cx*row*.073,[-.54,-.32+v*.1,.38-mix*f*.6,.45+v*mix*.32][row],z*d+cz*row*.128]
 }))
 function face(a,b,c,u,v,w){
  verts.push(...a,...b,...c)
  for(const t of [u,v,w])colors.push(t*.98,t,t*1.048)
 }
 const cap=[cx,.54,cz]
 for(let i=0;i<n;i++){
  let j=(i+1)%n
  for(let k=0;k<3;k++){
   const a=rows[k][i],b=rows[k][j],c=rows[k+1][i],d=rows[k+1][j]
   const lo=[.38,.65,.9][k],hi=[.58,.9,1.1][k],f=rnd(.88,1.07)
   face(a,c,d,lo*f,hi*f,hi*f);face(a,d,b,lo,hi,lo)
  }
  const f=rnd(.925,1.055)
  face(rows[3][i],cap,rows[3][j],1.09*f,f,1.05*f)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals()
 return g
}
const bricks=Array.from({length:9},()=>chamfer(rnd(.048,.105),rnd(.075,.14),.034,.008))
const stones=Array.from({length:8},()=>dressedStone(false))
const rocks=Array.from({length:11},()=>dressedStone(true))
const wood=chamfer(.05,.06,.008)
// Terrain, paths and contact shading in a single world-space texture.
const tex=document.createElement('canvas'),ctx=tex.getContext('2d'),S=inGame?1.5:2
tex.width=1880*S;tex.height=1120*S;ctx.scale(S,S);ctx.translate(104,89.5)
ctx.fillStyle='#537532';ctx.fillRect(-104,-90,1880,1121)
function dot(x,y,w,d,color,n=6){
 ctx.fillStyle=color;ctx.beginPath()
 const begin=r()*6
 for(let i=0;i<n;i++){const a=begin+i*2*PI/n;ctx.lineTo(x+cos(a)*w*rnd(.74,1.21),y+sin(a)*d*rnd(.82,1.17))}
 ctx.closePath();ctx.fill()
}
function shade(x,y,rx,ry,opacity=.56){
 if(owner!=null)opacity*=.28
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry)
 const g=ctx.createRadialGradient(0,0,.19,0,0,1)
 g.addColorStop(0,'rgba(13,41,31,'+opacity+')');g.addColorStop(.58,'rgba(22,51,24,'+opacity*.64+')');g.addColorStop(1,'rgba(20,44,16,0)')
 ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore()
}

// Layers of turf at different scales, plus patches of lighter ground where it was worn down.
function turf(isPath,cellX=58,cellY=59,offsetX=-22,offsetY=-37){
 const before=seed;seed=741284
 const W=tex.width,H=tex.height
 ctx.save();ctx.setTransform(1,0,0,1,0,0)
 ctx.fillStyle='#92ae3c';ctx.fillRect(0,0,W,H)
 const noise=document.createElement('canvas'),nc=noise.getContext('2d')
 for(const [width,a] of [[18,.47],[49,.28],[112,.19],[330,.13],[810,.065]]){
  noise.width=width;noise.height=Math.round(width*H/W)
  const data=nc.createImageData(width,noise.height)
  for(let i=0;i<data.data.length;i+=4){
   const f=r()
   data.data.set([37+170*f,88+121*f,28+51*f,255],i)
  }
  nc.putImageData(data,0,0);ctx.globalAlpha=a
  ctx.drawImage(noise,0,0,W,H)
 }
 ctx.restore()
 for(let i=-4;i<=35;i++)for(let j=-3;j<=23;j++){
  const x=offsetX+i*cellX,y=offsetY+j*cellY
  const road=isPath(i,j,x+cellX/2,y+cellY/2)
  if(road){
   // Fade the two wheel paths into grass instead of colouring a whole road tile.
   const east=isPath(i+1,j,x+1.5*cellX,y+.5*cellY),west=isPath(i-1,j,x-.5*cellX,y+.5*cellY)
   const south=isPath(i,j+1,x+.5*cellX,y+1.5*cellY),north=isPath(i,j-1,x+.5*cellX,y-.5*cellY)
   const track=(vertical,back,ahead)=>{
    const w=vertical?cellY:cellX,d=vertical?cellX:cellY
    ctx.save();ctx.translate(x,y)
    if(vertical)ctx.transform(0,1,1,0,0,0)
    const g=ctx.createLinearGradient(0,0,0,d)
    for(const [stop,c] of [[0,'#cf974400'],[.21,'#d4a76975'],[.33,'#d8a57098'],[.5,'#cc9e5b54'],[.69,'#d7aa7294'],[1,'#d4974000']])g.addColorStop(stop,c)
    ctx.fillStyle=g
    ctx.fillRect(back?0:w*.32,0,w*(1-(back?0:.32)-(ahead?0:.32)),d)
    ctx.restore()
   }
   if(east||west||!(north||south))track(false,west,east)
   if(north||south)track(true,north,south)
   // Irregular clover and warm stone dust interrupt the hard road boundary.
   for(let side=0;side<4;side++){
    if(isPath(i+[1,0,-1,0][side],j+[0,1,0,-1][side],x+cellX*(.5+[1,0,-1,0][side]),y+cellY*(.5+[0,1,0,-1][side])))continue
    for(let k=0;k<24;k++){
     const px=x+(side%2?r()*cellX:side===0?cellX:0),py=y+(side%2?(side===1?cellY:0):r()*cellY)
     dot(px+rnd(-3,3),py+rnd(-3,3),rnd(2,7),rnd(2,6),pick(['#aeb840a1','#8da538a8','#75933677','#ca9b5199']))
    }
   }
   for(let u=0;u<66;u++){
    let w=rnd(2,9)
    dot(x+r()*cellX,y+r()*cellY,w,w*rnd(.6,1.23),pick(['#c7955030','#f6c08b36','#8a5a2b1c','#ffe2ad29']),6)
   }
  }
  ctx.fillStyle=pick(['#25472010','#eeed5010','#41731813','#fff08111','#9dad221c']);ctx.fillRect(x,y,cellX,cellY)
  // Broken turf seams, small corner notches and a thin sunlit lip.
  for(let edge=0;edge<2;edge++){
   ctx.save();ctx.translate(x,y)
   if(edge)ctx.transform(0,1,1,0,0,0)
   const length=edge?cellY:cellX
   ctx.fillStyle='#32401b53';ctx.fillRect(0,-.5,length,.98)
   ctx.fillStyle='#faff9e56';ctx.fillRect(1,.54,length-2,.78)
   for(let n=0;n<14;n++){
    const px=n<3?rnd(0,5):r()*length,py=rnd(-2.2,2.2),w=rnd(.48,2.26)
    dot(px,py,w,w*.67,pick(['#5060216b','#c4db577d','#485f1b4c','#eff3795d']))
   }
   ctx.restore()
  }
  for(let n=0;n<9;n++){
   const u=x+r()*cellX,v=y+r()*cellY
   for(let k=0;k<5;k++){
    const w=rnd(.65,3.7)
    dot(u+rnd(-6,6),v+rnd(-6,6),w,w*rnd(.38,.9),road?pick(['#9d623547','#eec68374']):pick(['#52801c36','#244e1629','#e1ef6f32','#b2d34d44']))
   }
  }
 }
 for(let i=0;i<720;i++){
  const x=rnd(-50,1730),y=rnd(-20,980)
  for(let j=0;j<9;j++){
   const u=x+rnd(-11,11),v=y+rnd(-8,8)
   ctx.fillStyle=pick(['#345b1f60','#b3d53068','#ccda5656'])
   ctx.beginPath();ctx.moveTo(u-1,v);ctx.lineTo(u+rnd(-3,3),v-rnd(1.4,4.2));ctx.lineTo(u+1,v);ctx.fill()
  }
 }
 seed=before
}
const groundTexture=new T.CanvasTexture(tex)
groundTexture.colorSpace=T.SRGBColorSpace;groundTexture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
const ground=new T.Mesh(new T.PlaneGeometry(1880,1120/sy),new T.MeshStandardMaterial({map:groundTexture,roughness:1}))
ground.rotation.x=-PI/2;ground.receiveShadow=true;scene.add(ground)
put(box,836,470,-38,1878,1118/sy,75,0x495337)


// Hedges, wildflowers and berry bushes. Each layer shades the next.
const dark=[0x173f30,0x205438,0x1b5835,0x2a6736],mid=[0x437e34,0x478235,0x619033,0x348041],lime=[0x96bc33,0xc0ce37,0x81ae28,0xb8c42c,0x689e36]
function tuft(x,y,s=1,palette=mid,h=1){
 const start=rnd(0,6.28)
 for(let j=0;j<6;j++){
  const a=start+j*1.047,l=rnd(4,7)*s
  put(pebble,x+cos(a)*l*.56,y+sin(a)*l*.48,h+l*.27,l,l*.54,l*.34,pick(palette),-a,rnd(.23,.88),0,false)
 }
}
function flowers(x,y,n=3,s=1){
 shade(x,y,24*s,16*s,.46)
 tuft(x,y,1.7*s)
 for(let i=0;i<n;i++){
  const a=i*2.4,cx=x+sin(a)*s*(i?12:0),cy=y+cos(a)*s*(i?10:0),w=s*rnd(.74,1.16)
  tuft(cx,cy,w,lime)
  for(let j=0;j<5;j++){const t=i+j*PI*.4
   put(leaf,cx+cos(t)*3.6*w,cy+sin(t)*3.05*w,7.2*w,2.95*w,2.22*w,1.65*w,0xfff9ef,-t,.19,0,false)}
  put(pebble,cx,cy,8.2*w,2.65*w,2.65*w,2.3*w,0xffad14,0,0,0,false)
 }
}
function berries(x,y,s=1){
 shade(x,y,43*s,37*s)
 for(let j=0;j<26;j++){
  const a=j*2.399,v=(j/26)**.52,d=v*s*28
  put(leaf,x+cos(a)*d,y+sin(a)*d*.8,s*(21-15*v),s*rnd(8,15),s*7,s*7,pick(v>.6?dark:mid),-a,rnd(-.5,.5))
 }
 for(let j=0;j<7;j++){
  const a=j*2.399,d=s*rnd(3,19)
  put(pebble,x+cos(a)*d,y+sin(a)*d*.8,s*(28-d*.31),4.6*s,4.4*s,5*s,pick([0xff3d16,0xdd2b12,0xff6118]),-a)
 }
 tuft(x+9*s,y-6*s,s*1.53,lime,22*s)
}
// Broad, folded leaves grouped in rosettes, with a ridge between the lit faces.
function folded(){
 const v=[],cols=[]
 const sides=[[0,0,0],[.27,.02,-.31],[.64,.01,-.43],[.91,-.06,-.25],[1.08,-.23,0],[.91,-.06,.25],[.64,.01,.43],[.27,.02,.31]]
 for(let i=0;i<8;i++){
  const q=sides[i],p=sides[(i+1)%8]
  v.push(...q,.54,.25,0,...p,...p,.54,-.19,0,...q)
  for(const t of [.64+q[0]*.38,1,.64+p[0]*.38,.5,.38,.54])cols.push(t,t,t)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('color',new T.Float32BufferAttribute(cols,3));g.computeVertexNormals()
 return g
}
const blade=folded()
function hedge(x,y,w,d){
 shade(x,y,w*.77+10,d*.83+10,.82)
 put(pick(stones),x,y,11,w-5,d/sy-4,24,0x204a37)
 const n=max(1,Math.round(w/38)),m=max(1,Math.round(d/31))
 for(let i=0;i<n;i++)for(let j=0;j<m;j++){
  const xx=x+((i+.5)/n-.5)*w+rnd(-5,5),yy=y+((j+.5)/m-.5)*d+rnd(-4,4)
  const a=rnd(0,6.28),h=rnd(33,47)+3*cos(i*1.9+j*2.2)
  put(leaf,xx,yy,h*.69,w/n*.69,22,20,pick(dark),a,.33)
  for(let k=0;k<17;k++){
   const u=k*2.4+a,l=k<7?rnd(27,35):k<13?rnd(23,32):rnd(17,25)
   const pitch=k<7?rnd(-1,-.36):k<13?rnd(-.3,.35):rnd(.38,1.14)
   const palette=k<7?dark:k<13?mid:(cos(u-a)+sin(u)*.5<-.6?mid:lime)
   const depth=k<7?10:k<13?6:3
   put(blade,xx+cos(u)*depth,yy+sin(u)*depth*.86,h+(k<7?-5:k<13?3:10),l,l*rnd(1.03,1.43),l,pick(palette),-u,pitch,rnd(-.42,.42))
  }
 }
 for(let i=0;i<w/9;i++)tuft(x+rnd(-.49,.49)*w,y+d/2+rnd(-3,4),rnd(.85,1.26),dark)
}
function verge(x,y,w,d,n){
 for(let j=0;j<n;j++){
  const a=rnd(0,6.28),xx=x+cos(a)*w*rnd(.48,1.17),yy=y+sin(a)*d*rnd(.6,1.21)
  const l=rnd(2,6)
  put(pebble,xx,yy,l*.21,l,l*.85,l*.45,pick([0x869d32,0x4c8025,0x738131,0x597623,0xb7c337]),a,0,0,false)
  if(j%4===0)tuft(xx,yy,rnd(.4,1.17),pick([mid,lime]))
 }
}
// Running bond. The middle of the cap can break away independently of collision.
function wall(x,y,length,vertical=false,thickness=vertical?46:43,breakable=false){
 const w=vertical?thickness:length,d=vertical?length:thickness
 shade(x,y,w*.64+22,d*.64+20,.75)
 const angle=vertical?-PI/2:0,L=vertical?length/sy:length,D=vertical?thickness:thickness/sy
 const rows=max(2,Math.round(D/22)),pitch=D/rows,span=L/max(1,Math.round(L/35))
 const base=owner,scar=breakable?rnd(-.17,.17)*L:0
 const place=(g,u,v,h,l,b,t,color,yaw=0,roll=0,tilt=0)=>
  put(g,x+(vertical?-v:u),y+sy*(vertical?u:v),h,l,b,t,color,angle+yaw,roll,tilt)
 put(box,x,y,13,w-5,d/sy-5,26,0x783825)
 for(let layer=0;layer<3;layer++)for(let course=0;course<rows;course++){
  const offset=(course+layer)%2?.5:0
  const v=(course+.5)*pitch-D/2
  let start=-L/2
  for(let i=1;start<L/2-.01;i++){
   const cut=(i-offset)*span-L/2
   const end=cut>=L/2-.01?L/2:cut+rnd(-1.3,1.3)
   const len=end-start,u=(start+end)/2
   const loose=breakable&&layer===2&&Math.abs(u-scar)<span*.78&&Math.abs(v)<pitch*.86
   if(loose)owner=base+':cap'
   const col=pick([0xda7048,0xe8875a,0xdf7950,0xed8960,0xcd623f,0xe87e52])
   place(pick(bricks),u,v,6.8+layer*13.6+rnd(-.58,.58),len-.85,pitch-.62,13.3,col,rnd(-.021,.021),rnd(-.02,.02))
   if(layer===2){
    place(pebble,u+rnd(-.31,.31)*len,v+rnd(-.3,.3)*pitch,40.9,rnd(.7,1.9),.86,.4,pick([0xffbe87,0xa64e33]),r()*3)
    if(loose){
     owner=base+':scar'
     place(pick(bricks),u,v,28,len-.8,pitch-.6,3.2,0x602d20)
     for(let k=0;k<5;k++){
      const side=k%2?1:-1
      place(pick(bricks),u+side*len*rnd(.17,.36),v+rnd(-.32,.32)*pitch,31+rnd(-1,2),
       rnd(.15,.36)*len,rnd(4,9),rnd(4,10),pick([0xb35032,0x843820,0xe67e48]),rnd(-1,1),rnd(-.6,.6),rnd(-.45,.45))
     }
     owner=base
    }
   }
   start=end
  }
 }
 verge(x,y,w*.53,d*.47,Math.round(length/11))
}
function stone(x,y,w=55,d=53){
 shade(x,y,w*.98,d*.99,.78)
 put(pick(stones),x,y,26,w*1.035,d*1.042/sy,54,pick([0x9996a5,0xa19da9,0xc4aeb1,0xb7a9af]),rnd(-.031,.031))
 // A few chips and moss hugging one foot keep the large planes readable.
 const saved=seed
 const side=r()>.5?1:-1
 for(let j=0;j<7;j++){
  const t=j/6,xx=x+side*w*(.49-t*.28),yy=y+d*(.22+t*.29)
  const f=rnd(3,7)*(1-.4*t)
  put(pebble,xx,yy,f*.6,f*1.35,f*.95,f,pick([0x938990,0xa49990,0x7b7671,0x677934]),j,0,0,false)
  if(j===1||j===5)tuft(xx,yy+3,.95,mid)
 }
 seed=saved
 verge(x,y,w*.59,d*.55,16)
 for(let j=0;j<5;j++){
  const a=rnd(0,PI*2),l=rnd(3,7)
  put(pebble,x+cos(a)*w*.53,y+sin(a)*d*.54,l*.23,l,l*.83,l*.68,pick([0x848179,0x6d774d,0xa18b7c]),a,0,0,false)
 }
}
function crate(x,y){
 shade(x,y,42,39)
 put(wood,x,y,20,44,46,41,0x673b21)
 for(let i=-2;i<=2;i++)put(wood,x+i*8,y,41,7.5,41,2,pick([0xa06136,0xba7347,0x9f5b36]))
 for(const s of [-1,1]){
  put(wood,x+21*s,y,23,4.4,47,46,0xbf8051)
  put(wood,x,y+s*18,23,43,5,46,0xbb7747)
  put(wood,x,y+s*20,22,51,3,5,0xa46136,0,s*.74)
  for(const k of [-1,1])put(pebble,x+s*20,y+k*17,46,1.7,1.7,1,0x4a3431)
 }
 put(wood,x,y,44,54,6,4,0xd58c53,.78)
}
// A tessellated basin. Vertex colours get deeper towards the rim.
function pond(x,y,w,d,pondID,target=scene){
 shade(x,y,w*.79,d*.77,.71)
 put(box,x,y,1,w,d/sy,2,0x07567e)
 const rows=8,cols=9,verts=[],colors=[],pts=[]
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const u=i/cols,v=j/rows
  const p=P(x+(u-.5)*w+(i%cols?rnd(-7,7):0),y+(v-.5)*d+(j%rows?rnd(-6,6):0),rnd(3.4,6.6))
  const l=min(1,5*min(u,v,1-u,1-v))
  const c=new T.Color(0x005698).lerp(new T.Color(0x00bce9),l).multiplyScalar(rnd(.73,1.18))
  pts.push([p,c])
 }
 function tri(...ids){
  const f=rnd(.81,1.16)
  for(const k of ids){verts.push(...pts[k][0]);colors.push(...pts[k][1].clone().multiplyScalar(f))}
 }
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const a=j*(cols+1)+i,b=a+1,c=a+cols+1,e=c+1
  if(r()<.5){tri(a,c,b);tri(b,c,e)}else{tri(a,c,e);tri(a,e,b)}
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals()
 const water=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.43,emissive:0x003355,emissiveIntensity:.36,flatShading:true}))
 water.receiveShadow=true;target.add(water)
 for(let j=0;j<2;j++){
  const length=j?d:w+22,n=Math.round(length/28),L=length/n
  for(const s of [-1,1])for(let i=0;i<n;i++){
   const off=L*(i+.5-n/2)
   put(pick(bricks),x+(j?s*(w/2+5.5):off),y+(j?off:s*(d/2+5)),8,j?12:L-.18,j?L/sy:13,rnd(15,19),pick([0xb6a396,0xb1a198,0xc7b9ab,0xb7a49d]),rnd(-.04,.04))
  }
 }
 for(const [u,v,a] of [[[.13,.36,.7],[-.35,.37,-1]],[[.07,.27,1],[.32,.04,-1.5]],[[-.27,0,.3],[-.03,.29,1.6]],[[-.22,.09,-.3],[-.34,.31,1]]][pondID]){
  const pad=new T.Mesh(new T.CylinderGeometry(16,16,2.9,18,1,false,a,6.04),new T.MeshStandardMaterial({color:pick([0x83b531,0x88bf2b,0x8cb626]),flatShading:true}))
  pad.position.copy(P(x+u*w,y+v*d,9));pad.castShadow=pad.receiveShadow=true;target.add(pad)
  for(let i=0;i<3;i++)put(pebble,x+u*w+rnd(-9,7),y+v*d+rnd(-7,7),11,1.4,1.4,1.1,0xddffcb,0,0,0,false)
 }
 for(let i=0;i<13;i++)put(pebble,x+rnd(-.34,.34)*w,y+rnd(-.37,.36)*d,6.6,rnd(.8,2.4),.84,.55,0x92fcff,rnd(-.6,.6),0,0,false)
}
function border(x,y,w,d,h){
 shade(x,y,w*.79,d*.8,.88)
 put(pick(rocks),x,y,h*.46,w,d/sy,h,pick([0xa19699,0xb89e95,0x948c98,0x857e91,0xcfae9b]),rnd(-.19,.19),rnd(-.14,.14),rnd(-.17,.17))
 verge(x,y,w*.53,d*.55,11)
}
const treeKit=['Young','Amber','Bower'].map(n=>treeFile.scene.getObjectByName(n))
function plant(k,x,y,s=1,angle=0,h=0){
 const model=treeKit[k]
 const dim=model.scale.clone().multiplyScalar(s*80)
 dim.y*=rnd(.93,1.07)
 const tint=new T.Color().setRGB(rnd(.9,1.14),rnd(.95,1.12),rnd(.9,1.09))
 put(model.geometry,x,y,h,dim.x,dim.z,dim.y,tint,model.rotation.y+angle,0,0,true,model.material)
 shade(x,y,43*s,30*s,.91)
 if(!h)verge(x,y,28*s,21*s,20)
}
return {own:id=>owner=id,reset:()=>{slots.clear();seed=2718;owner=null},visibility,r,pick,rnd,turf,groundTexture,shade,put,commit,bricks,stones,rocks,wood,pebble,leaf,blade,box,tuft,berries,flowers,hedge,wall,stone,crate,pond,border,plant,verge,dark,mid,lime}
}
