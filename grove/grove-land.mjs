import * as T from '../vendor/three.module.js'
import {GLTFLoader} from '../vendor/gltf/GLTFLoader.js'
const {PI,cos,sin,min,max,hypot}=Math,rad=PI/180, sy=sin(57*rad),Z=y=>(y-470.5)/sy,X=x=>x-836
const P=(x,y,h=0)=>new T.Vector3(X(x),h,Z(y))
// Team markings use the original paint coordinates, including shoulder wear.
const colors=new Map()
export function enamel(src,red){
 const key=src.uuid+red
 if(colors.has(key))return colors.get(key)
 const mat=src.clone()
 // The track skirts and forward hull are open sheets viewed from both sides.
 mat.side=T.DoubleSide
 mat.customProgramCacheKey=()=>red?'ruby-crest':'lagoon'
 mat.onBeforeCompile=shader=>{
  const header='varying vec3 armorPoint;\n'
  shader.vertexShader=header+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   armorPoint=vec3(position.z*1.395,(position.y+.288)*1.395,.113-position.x*1.395);`)
  shader.fragmentShader=header+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec3 c=diffuseColor.rgb;
   float a=smoothstep(.12,.44,(min(c.b,c.g)-c.r)/max(.003,max(c.g,c.b)));
   vec3 paint=${red?'vec3(1.45*c.g,0.063*c.b+0.4*c.r,0.264*c.b+0.20*c.r)':'vec3(c.r*0.9,c.g*1.12,c.b*1.29)'};
   diffuseColor.rgb=mix(c,paint,a);
   ${red?`
    vec3 p=armorPoint;
    bool upper=p.y>.48&&p.y<.764&&abs(p.x)>.104;
    bool fender=p.y>.34&&p.y<.467&&abs(p.x)>.269;
    if(upper||fender){
     float stripe=upper?p.z-.094-(p.y-.68)*.21:p.z-.232+(abs(p.x)-.32)*.26;
     float faded=smoothstep(.008,.08,c.r-c.b);
     if(p.x<0.&&stripe>-.082&&stripe<.052){
      float intensity=clamp(c.g*.70+.008,.06,.43);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.47,.073,.267)*intensity,faded);
     }
     vec2 uv=upper?vec2((p.z-.095)/.103,(p.y-.618)/.107):vec2((p.z-.222)/.066,(abs(p.x)-.353)/.056);
     float d=abs(uv.x)+abs(uv.y);
     float aa=clamp(fwidth(d),.009,.13);
     float outline=1.-smoothstep(1.-aa,1.+aa,d);
     float mask=outline*smoothstep(.43-aa,.43+aa,d);
     if(fender)mask*=smoothstep(.4,.42,p.y);
     float chip=fract(sin(dot(floor(p*287.),vec3(17.1,57.3,91.7)))*145.12);
     float show=smoothstep(.012,.09,max(c.r,c.g))*(1.-.66*step(.931,chip));
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.96,.87,.66)*(.84+.16*chip),mask*show);
    }
    // Small ruby lozenge painted on the hatch reads from the game camera.
    if(p.y>.781){
     vec2 q=vec2(p.x+.015,p.z-.04);
     float d=abs(q.x)/.097+abs(q.y)/.105;
     float e=clamp(fwidth(d),.02,.15);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.98,.88,.68),smoothstep(.46-e,.46+e,d)*(1.-smoothstep(1.-e,1.+e,d))*.93);
    }
   `:''}`)
 }
 colors.set(key,mat);return mat
}
// Object-space grain rotates with the part. Each instanced brick carries its
// own offset, so neighbouring blocks never share the same surface markings.
export function surfaceFinish(material,kind){
 if(kind==="stone"){material.roughness=1;material.metalness=0}
 const clay=kind==='clay'
 material.customProgramCacheKey=()=>kind
 material.onBeforeCompile=shader=>{
  const vary='varying vec3 propP; varying float propSeed;\n'
  const armor=kind==='armor'
  const seam=armor?'varying float vLip;\n':''
  shader.vertexShader=(armor?'attribute float lip;\n':'')+seam+vary+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   ${armor?'vLip=lip;':''}
   propP=position;
   propSeed=0.;
   #ifdef USE_INSTANCING
    propSeed=fract(dot(instanceMatrix[3].xyz,vec3(.476,.871,.731)));
   #endif`)
  shader.fragmentShader=seam+vary+`
  float kilnHash(vec3 p){
   p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
  }
  float kiln(vec3 p){
   vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
   vec3 x=vec3(1.,0.,0.),y=x.zxy,z=x.yzx;
   return mix(mix(mix(kilnHash(i),kilnHash(i+x),f.x),mix(kilnHash(i+y),kilnHash(i+y+x),f.x),f.y),
     mix(mix(kilnHash(i+z),kilnHash(i+z+x),f.x),mix(kilnHash(i+z+y),kilnHash(i+z+y+x),f.x),f.y),f.z);
  }
  `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   ${kind==='timber'?`
   // Along the board, with broad grain and a few dark, short fibres.
   vec3 p=propP+propSeed*19.;
   float wave=kiln(p*vec3(5.,1.8,5.));
   float fiber=kiln(p*vec3(27.,3.,27.)+wave*.73);
   float line=sin(34.*p.x+39.*p.z+wave*3.5);
   diffuseColor.rgb*=.82+fiber*.33+.06*line-.24*smoothstep(.76,.87,fiber);
   `:kind==='stone'?`
   // Object-space mineral veins, pits, pale broken ridges and damp feet.
   vec3 st=propP+propSeed*7.2;
   float rock=kiln(st*4.3);
   float grit=kiln(st*25.);
   float pits=kiln(st*104.);
   float dust=kiln(st*182.);
   float band=abs(sin((st.y+.21*st.x-.15*st.z+.11*rock+.022*grit)*14.));
   float seam=(1.-smoothstep(.014,.092,band))*smoothstep(.31,.64,rock);
   float flakes=smoothstep(.69,.84,pits*.54+grit*.31+dust*.15);
   float chip=smoothstep(.62,.81,grit*.34+rock*.24+.42*dust);
   vec3 granite=diffuseColor.rgb*mix(vec3(.48,.49,.59),vec3(1.24,1.17,1.06),rock*.44+grit*.33+pits*.23);
   granite*=.91+.19*dust-.49*flakes-.28*seam;
   granite=mix(granite,vec3(.81,.67,.51),chip*.29+.14*smoothstep(.83,.93,pits));
   float moss=(1.-smoothstep(-.52,-.19,propP.y+.23*(grit-.5)+.33*(rock-.48)))*smoothstep(.38,.67,grit*.57+pits*.43);
   diffuseColor.rgb=mix(granite,vec3(.135,.164,.056)*(.72+rock),.68*moss);
   `:kind==='armor'?`
   vec3 st=propP;
   float speck=kiln(st*148.);
   float fleck=kiln(st*44.);
   float grime=kiln(st*9.);
   float wear=smoothstep(.72,.87,.49*speck+.3*fleck+.21*grime+vLip*.137);
   vec3 shade=diffuseColor.rgb*(.82+.10*speck+.13*grime+.05*fleck+.09*vLip);
   shade=mix(shade,vec3(.087,.063,.052),wear*.73);
   diffuseColor.rgb=mix(shade,vec3(.65,.49,.32),smoothstep(.71,.98,wear)*.86);
   `:clay?`
   vec3 st=propP*vec3(1.65,.72,1.0)+propSeed*21.;
   float soot=kiln(st*4.3);
   float grit=kiln(st*23.);
   float pore=kiln(st*73.);
   vec3 lim=smoothstep(vec3(.37),vec3(.5),abs(propP));
   float rim=clamp(lim.x+lim.y+lim.z-1.,0.,1.);
   float burn=soot*.55+grit*.29+pore*.16;
   vec3 brick=diffuseColor.rgb*mix(vec3(.47,.33,.28),vec3(1.32,1.18,1.02),burn);
   brick*=1.-.52*smoothstep(.77,.9,pore*.69+grit*.31);
   float flakes=smoothstep(.63,.8,grit*.56+pore*.24+soot*.2+.21*rim);
   brick=mix(brick,vec3(.99,.55,.28),flakes*(.19+.37*rim));
   brick+=vec3(.073,.034,.012)*smoothstep(.8,.93,pore);
   diffuseColor.rgb=brick;
   `:`
   float grain=kiln(propP*118.);
   float polish=kiln(propP*vec3(14.,13.,5.));
   float streak=kiln(propP*vec3(135.,130.,7.));
   float rub=kiln(propP*31.)*.58+.42*grain;
   float rim=abs(dot(normalize(vNormal),normalize(vViewPosition)));
   vec3 body=diffuseColor.rgb*(.86+.14*polish+.08*grain+.04*streak);
   float trace=smoothstep(.81,.91,rub+.048*(1.-rim));
   ${kind.startsWith('rocket')?`
   // Project ink directly onto the cylindrical sleeve, including between vertices.
   if(propP.z>-.16&&propP.z<.28){
    float around=atan(propP.y,propP.x);
    vec2 xy=vec2(propP.z-.064,(mod(around-1.05+.785398,1.570796)-.785398)*.27);
    ${kind==='rocketRed'?`
    float d=abs(xy.x)/.148+abs(xy.y)/.123;
    float mask=(1.-smoothstep(.972,1.026,d))*smoothstep(.415,.47,d);
    vec3 ink=vec3(.70,.012,.045);`:`
    float a=xy.x-xy.y*.39;
    float d=min(abs(a+.050)-.013,abs(a-.016)-.033);
    float mask=(1.-smoothstep(-.002,.002,d))*(1.-smoothstep(.104,.108,abs(xy.y)));
    vec3 ink=vec3(.005,.25,.28);`}
    body=mix(body,ink*(.88+grain*.18),mask);
   }`:''}
   diffuseColor.rgb=mix(body,vec3(.49,.41,.32),.63*trace);
   `}`)
  if(kind==='stone')shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   // Perturb lighting only, keeping the hewn silhouette and flat facets.
   vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
   vec3 rn=cross(dy,normal),sn=cross(normal,dx);
   float relief=(grit*.013+pits*.004+dust*.0015-flakes*.003-seam*.004)*length(vViewPosition)*.012;
   float det=dot(dx,rn);
   vec3 delta=(dFdx(relief)*rn+dFdy(relief)*sn)*sign(det);
   normal=normalize(normal-delta/max(abs(det),1.e-9));
  `)
 }
 return material
}
// Render once per design and team. The workshop and flight views share
// the same silhouettes. Small in-flight models omit the fittings.
const ordnance=new Map()
export function projectileModel(type,team,detail=true){
 const key=type+team+detail
 if(ordnance.has(key))return ordnance.get(key).clone()
 const rocket=type==='rocket',N=detail?36:12
 const enamel=team?0xd42349:0x0098a0,lip=team?0xff4e63:0x2acacf,deep=team?0x751c37:0x075362
 const coal=0x172932,iron=0x425664,silver=0x9eafb0,gold=0xeaa342,white=0xffedc5
 const vertices=[],normals=[],colors=[]
 function append(g,color,mat){
  if(mat)g.applyMatrix4(mat)
  const p=g.attributes.position,n=g.attributes.normal,ix=g.index,c=new T.Color(color)
  for(let i=0;i<(ix?ix.count:p.count);i++){
   const j=ix?ix.getX(i):i
   vertices.push(p.getX(j),p.getY(j),p.getZ(j))
   normals.push(n.getX(j),n.getY(j),n.getZ(j));colors.push(c.r,c.g,c.b)
  }
  g.dispose()
 }
 function turn(paint,points){
  const g=new T.LatheGeometry(points.map(([z,r])=>new T.Vector2(r,z)),N)
  append(g.rotateX(PI/2),paint)
 }
 function band(lo,hi,r,c,b=.009){
  turn(c,[[lo,r-b],[lo+b*.65,r],[hi-b*.65,r],[hi,r-b]])
 }
 function frame(angle,r,z){
  const m=new T.Matrix4().makeRotationZ(angle)
  m.setPosition(r*cos(angle),r*sin(angle),z)
  return m
 }
 function plate(points,h,c,angle,r,z,bevel=.005){
  const s=new T.Shape(points.map(([u,v])=>new T.Vector2(u,v)))
  const g=new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:detail,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2})
  // local x follows the projectile, y is radial for the fins
  g.translate(0,0,-h/2).rotateY(-PI/2).rotateZ(-PI/2)
  append(g,c,frame(angle,r,z))
 }
 function bolt(a,r,z,size=.013){
  append(new T.CylinderGeometry(size*.86,size,.009,6).rotateZ(-PI/2),silver,frame(a,r,z))
 }
 if(rocket){
  // Recessed exhaust, ceramic liner, collar and removable panels.
  turn(coal,[[-.849,0],[-.849,.115],[-1.038,.15],[-1.05,.175],[-1.033,.193],[-.886,.179],[-.835,.247],[-.71,.254],[.536,.254],[.581,.234],[.593,0]])
  turn(iron,[[-1.04,.174],[-1.029,.195],[-1.003,.196],[-.993,.189],[-.879,.176]])
  turn(gold,[[-1.038,.152],[-1.052,.161],[-1.052,.175],[-1.037,.186]])
  band(-.955,-.922,.199,silver)
  band(-.882,-.788,.247,iron,.018)
  band(-.778,-.392,.267,enamel,.022)
  band(-.381,-.301,.266,deep)
  band(-.295,-.237,.274,gold)
  band(-.227,.336,.269,white,.013)
  band(.344,.418,.274,deep)
  band(.423,.468,.278,gold)
  band(.475,.555,.268,enamel)
  turn(enamel,[[.56,.249],[.569,.264],[.652,.259],[.742,.238],[.842,.199],[.931,.147],[1.005,.086],[1.042,.04],[1.052,0]])
  for(let i=0;i<4;i++){
   const a=i*PI/2+.27
   plate([[-.914,.226],[-.955,.451],[-.903,.482],[-.789,.473],[-.434,.275],[-.413,.23]],.048,enamel,a,0,0,.013)
   if(detail){
    plate([[-.927,.414],[-.935,.451],[-.898,.469],[-.828,.465],[-.78,.438]],.054,lip,a,0,0,.003)
    plate([[-.761,.246],[-.741,.299],[-.57,.299],[-.456,.256]],.075,deep,a,0,0)
   }
  }
  if(detail){
   for(let i=0;i<12;i++){
    const a=i*PI/6+.27
    bolt(a,.275,.382);bolt(a,.249,-.827,.011)
    if(i%3!==0)for(let j=0;j<3;j++){
     const z=-.705+.073*j
     plate([[z,.26],[z+.005,.274],[z+.033,.274],[z+.038,.26]],.063,coal,a,0,0,.002)
    }
   }
   band(.492,.508,.271,lip,.004)
   band(-.365,-.35,.27,silver,.003)
   band(-.195,-.18,.271,enamel,.003)
   band(.295,.31,.271,enamel,.003)
  }
 }else{
  // Rounded ogive, copper driving rings, recessed heel. The tip faces +Z.
  turn(iron,[[-.81,0],[-.81,.218],[-.799,.251],[-.768,.263],[-.73,.263],[-.707,.238],[-.66,.239],[-.642,.266],[.13,.266],[.14,0]])
  band(-.64,-.526,.285,0xc17c46,.014)
  band(-.516,-.46,.281,gold)
  band(-.445,.069,.273,deep,.012)
  band(.075,.13,.277,white,.006)
  turn(enamel,[[.136,.264],[.256,.26],[.374,.238],[.499,.201],[.616,.147],[.712,.089],[.768,.04],[.786,0]])
  if(detail){
   band(-.317,-.295,.275,silver,.004)
   band(-.281,-.199,.276,enamel,.005)
   turn(gold,[[-.814,0],[-.814,.093],[-.81,.105]])
   band(-.774,-.754,.267,gold,.004)
  }
 }
 const g=new T.BufferGeometry()
 for(const [name,data] of [['position',vertices],['normal',normals],['color',colors]])g.setAttribute(name,new T.Float32BufferAttribute(data,3))
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.39,metalness:.18,side:T.DoubleSide})
 if(detail)surfaceFinish(material,rocket?(team?'rocketRed':'rocketTeal'):'paint')
 const model=new T.Mesh(g,material)
 model.castShadow=model.receiveShadow=detail
 ordnance.set(key,model)
 return model.clone()
}
export function loadArt(inGame=false){
 const loader=new GLTFLoader()
 return Promise.all(['grove-meadow.glb?v=ea39e157','grove-vehicle.glb'].map(f=>loader.loadAsync(new URL(f,import.meta.url).href)))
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
const blade=folded()
const foliage=matte.clone()
foliage.side=T.DoubleSide
foliage.roughness=.78
function put(g,x,y,h,w,d,t,col,ay=0,az=0,ax=0,cast=true,material=g.userData.clay?firedClay:g.userData.stone?granite:g===blade?foliage:g.attributes.color?matte:plain){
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
function chamfer(b,t,rough=0,cap=.005,brickIndex=-1){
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
  // Break the bevel itself. Three points on the shoulder and the lid
  // make a shallow scooped chip with a pale lip and a recessed inner face.
  const chipped=brickIndex>=0&&(i===1+2*(brickIndex%4)||i===1+2*((brickIndex+2)%4)&&brickIndex%3!==1)
  const f=rnd(.925,1.065)
  let top=[rings[3][i],rings[3][j]]
  if(chipped){
   const z=(brickIndex*7+i*3)%11
   const t=.17+.063*z,w=.065+.014*(z%4),dip=.055+.022*(z%5)
   const split=(a,b,row)=>{
    const at=u=>a.map((v,k)=>v+(b[k]-v)*u)
    const m=at(t+.012*row)
    m[1]-=dip*(row===3? .66:1.36)
    m[0]*=1-dip*(row===3?1.28:.41)
    m[2]*=1-dip*(row===3?1.28:.41)
    return [a,at(t-w),m,at(t+w*1.23),b]
   }
   const upper=split(rings[2][i],rings[2][j],2)
   top=split(top[0],top[1],3)
   for(let k=0;k<4;k++){
    const a=upper[k],b=upper[k+1],c=top[k],d=top[k+1]
    const wear=k===1||k===2
    face(a,d,b,wear? .61:1.04,wear?1.49:1.21,wear? .84:1.04)
    face(a,c,d,wear? .88:1.04,wear?1.54:1.21,wear?1.28:1.21)
    face(k<2?rings[1][i]:rings[1][j],a,b,.54,k===2? .68:1.04,k===1? .68:1.04)
   }
   face(rings[1][i],upper[2],rings[1][j],.54,.68,.54)
  }
  for(let k=0;k<(chipped?1:3);k++){
   const a=rings[k],q=rings[k+1],lo=[.39,.54,1.05][k],hi=[.54,1.04,1.21][k]
   face(a[i],q[j],a[j],lo,hi,lo);face(a[i],q[i],q[j],lo,hi,hi)
  }
  for(let k=1;k<top.length;k++)face(top[k-1],[0,.5+cap,0],top[k],k===3?1.41:f,f,k===2?1.41:f)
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
  for(const t of [u,v,w]){
   const shadow=clamp((1.08-t)*1.6,0,1)
   colors.push(t*(1.01-.16*shadow),t*(1-.07*shadow),t*(1.014+.175*shadow))
  }
 }
 const cap=[cx,.54,cz]
 const mixPoint=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
 // Split the shared shoulder and crown edge, so the chip has a floor
 // and two sloping rock faces, rather than a floating mark. Use the
 // original ring noise to leave the layout's random sequence unchanged.
 const nick=outer?Math.floor((cx+.16)*n/.32):1+2*Math.floor((cx+.16)*4/.32)
 for(let i=0;i<n;i++){
  let j=(i+1)%n
  const e=rows[3][i],q=rows[3][j],rim=[e]
  if(i===nick||i===(nick+(outer?4:2))%n||(cz>0&&i===(nick+n-2)%n)){
   const t=.5+ring[i][3]*.18,span=.135+ring[j][2]*.059
   const wear=.81+ring[i][3]*.21
   const tip=mixPoint(mixPoint(e,q,t),cap,wear*(outer?.29:.22))
   tip[1]-=wear*(outer?.16:.112)
   rim.push(mixPoint(e,q,t-span),tip,mixPoint(e,q,t+span*.82))
  }
  rim.push(q)
  for(let k=0;k<3;k++){
   const a=rows[k][i],b=rows[k][j],c=rows[k+1][i],d=rows[k+1][j]
   const lo=[.32,.59,.89][k],hi=[.56,.89,1.1][k],f=rnd(.88,1.07)
   if(k===2&&rim.length>2){
    const foot=mixPoint(a,b,.49+ring[i][3]*.13)
    face(a,c,rim[1],lo,hi*f,1.3)
    face(a,rim[1],foot,lo,1.16,lo)
    face(foot,rim[1],rim[2],.63,.98,.49)
    face(foot,rim[2],rim[3],.84,.69,1.32)
    face(foot,rim[3],b,lo,1.15,lo)
    face(b,rim[3],d,lo,1.14,hi)
   }else{
    face(a,c,d,lo*f,hi*f,hi*f);face(a,d,b,lo,hi,lo)
   }
  }
  const f=rnd(.88,1.09)
  // Light catches just the top edge of a hewn block. Keep the broad
  // facets and the little triangular nicks readable at phone scale.
  for(let s=1;s<rim.length;s++){
   const e=rim[s-1],q=rim[s]
   if(outer){face(e,cap,q,1.09*f,f,1.05*f);continue}
   const inset=(p,k)=>p.map((v,a)=>v+(cap[a]-v)*k+(a===1?.008:0))
   const left=inset(e,.047),right=inset(q,.047)
   const glint=(e[0]+q[0]-e[2]-q[2])>0?1.35:1.1
   face(e,left,right,f,glint,glint);face(e,right,q,f,glint,f)
   face(left,cap,right,1.04*f,f,1.02*f)
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals()
 return g
}
const bricks=Array.from({length:9},(_,i)=>chamfer(rnd(.048,.105),rnd(.075,.14),.041,.008,i))
const firedClay=surfaceFinish(matte.clone(),'clay')
for(const brick of bricks)brick.userData.clay=true
const stones=Array.from({length:8},()=>dressedStone(false))
const rocks=Array.from({length:11},()=>dressedStone(true))
const granite=surfaceFinish(matte.clone(),'stone')
for(const shape of [...stones,...rocks])shape.userData.stone=true
const wood=chamfer(.05,.06,.008)
// Terrain, paths and contact shading in a single world-space texture.
const tex=document.createElement('canvas'),ctx=tex.getContext('2d'),S=inGame&&(devicePixelRatio<2||renderer.capabilities.maxTextureSize<3760)?1.5:2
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
 ctx.fillStyle='#91b634';ctx.fillRect(0,0,W,H)
 const noise=document.createElement('canvas'),nc=noise.getContext('2d')
 for(const [width,a] of [[18,.39],[49,.21],[112,.18],[330,.14],[810,.065]]){
  noise.width=width;noise.height=Math.round(width*H/W)
  const data=nc.createImageData(width,noise.height)
  for(let i=0;i<data.data.length;i+=4){
   const f=r()
   data.data.set([31+175*f,97+119*f,35+43*f,255],i)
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
    ctx.translate(0,d*.08);ctx.scale(1,.84)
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
    const w=rnd(2,8),px=r(),py=r()
    // Keep the dust near the wheel paths instead of a square confetti patch.
    const across=east||west?(north||south?min(Math.abs(px-.5),Math.abs(py-.5)):Math.abs(py-.5)):Math.abs(px-.5)
    ctx.globalAlpha=clamp((.45-across)*3.8,.02,1)
    dot(x+px*cellX,y+py*cellY,w,w*rnd(.6,1.23),pick(['#c7955040','#f6c08b52','#8a5a2b1c','#ffe2ad40']),6)
    ctx.globalAlpha=1
   }
  }
  ctx.fillStyle=pick(['#25472017','#eeed5015','#41731819','#fff08114','#9dad2219']);ctx.fillRect(x,y,cellX,cellY)
  // Short tangles of clover and blades on the edge of the sod.
  // Isolate their random stream so the road and the models stay put.
  const grassSeed=seed
  for(let k=0;k<(road?2:6);k++){
   const cx=x+r()*cellX,cy=y+r()*cellY
   if(road&&Math.abs(cx-x-.5*cellX)<cellX*.36&&Math.abs(cy-y-.5*cellY)<cellY*.36)continue
   const col=pick(['#b4cd4a54','#375f213b','#d0df6847','#597f2847'])
   for(let a=0;a<7;a++){
    const px=cx+rnd(-7,7),py=cy+rnd(-6,6),l=rnd(1.3,4.6)
    dot(px,py,l,l*.75,col,5)
   }
  }
  seed=grassSeed
  // Broken turf seams, small corner notches and a thin sunlit lip.
  for(let edge=0;edge<2;edge++){
   ctx.save();ctx.translate(x,y)
   if(edge)ctx.transform(0,1,1,0,0,0)
   const length=edge?cellY:cellX
   // Let grass overgrow the joints, particularly where the path crosses.
   const cover=.5+.5*sin(7.91*i+2.62*j+edge*12.8)
   ctx.globalAlpha=road?.24:.47+cover*.48
   ctx.fillStyle='#354e1762';ctx.fillRect(0,-.65,length,1.26)
   ctx.fillStyle='#faff9e48';ctx.fillRect(1,.65,length-2,.9)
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
const dark=[0x19533e,0x27633e,0x206541,0x31763b],mid=[0x489535,0x589638,0x76a733,0x419142],lime=[0x96bc33,0xc0ce37,0x81ae28,0xb8c42c,0x689e36]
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
 // Three clusters share a shaded heart. Keep two random samples per leaf
 // and two per berry so neighbouring props don't move between revisions.
 put(leaf,x,y,10*s,18*s,16*s,11*s,0x205131)
 for(let j=0;j<26;j++){
  const outer=j<12,middle=j<21
  const a=j*2.399,v=outer?11:middle?6:3,d=v*s
  const length=s*rnd(outer?21:14,outer?29:22)
  const color=pick(outer?dark:middle?mid:lime),roll=rnd(-.43,.43)
  put(blade,x+cos(a)*d,y+sin(a)*d*sy,s*(outer?17:middle?20:21),
   length,length*1.04,length,color,-a,(outer?-.36:middle?-.12:.19)+roll*.34,roll)
 }
 for(let j=0;j<7;j++){
  const a=j<3?.64:j<5?2.82:4.62,d=rnd(13,14.5)
  const offset=j<3?(j-1)*8.6:(j%2?4.35:-4.35)
  const reach=j===1?d+3:d
  const bx=x+s*(cos(a)*reach+sin(a)*offset),by=y+sy*s*(sin(a)*reach-cos(a)*offset)
  const radius=(4.15+.38*cos(j*2))*s,h=s*(28.7+sin(j*1.5)*1.15)
  put(pebble,bx,by,h-5*s,1.55*s,1.55*s,6*s,0x47732e,a,0,0,false)
  put(leaf,bx,by,h,radius,radius,radius*1.08,pick([0xf43c17,0xd62318,0xff5316]),-a)
  put(pebble,bx+radius*.28,by-radius*.31,h+radius*.85,radius*.32,radius*.32,radius*.2,0xffad58,a,0,0,false)
 }
 tuft(x+9*s,y-6*s,s*.84,mid,19*s)
}
// Each half of the leaf folds along a raised central vein. The tip curls
// down, with warmer light passing through the thin margins.
function folded(){
 const v=[],cols=[]
 const spine=[[0,0,0],[.26,.17,0],[.57,.185,0],[.85,.055,0],[1.04,-.22,0]]
 const edge=[[0,0,0],[.23,.025,.245],[.59,.035,.405],[.88,-.065,.29],[1.04,-.22,0]]
 function face(a,b,c,side){
  for(const p of side===1?[a,b,c]:[a,c,b]){
   const [x,y,z]=p,bright=(.49+.63*x+(z===0?.16:0))*(side===1?1:.91)
   v.push(x,y,z*side)
   cols.push(bright*(.83+.23*x),bright,bright*(1.06-.26*x))
  }
 }
 for(const side of [-1,1])for(let i=0;i<4;i++){
  if(i<3)face(spine[i],edge[i+1],spine[i+1],side)
  if(i>0)face(spine[i],edge[i],edge[i+1],side)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('color',new T.Float32BufferAttribute(cols,3));g.computeVertexNormals()
 return g
}
function hedge(x,y,w,d,breakable=false){
 const base=owner
 shade(x,y,w*.77+10,d*.83+10,.82)
 put(pick(stones),x,y,11,w-5,d/sy-4,24,0x204a37)
 const n=max(1,Math.round(w/38)),m=max(1,Math.round(d/31))
 for(let i=0;i<n;i++)for(let j=0;j<m;j++){
  // Shear away the centre first to expose the planted wall underneath.
  if(breakable){
   const distance=Math.max(Math.abs((i+.5)/n-.5),Math.abs((j+.5)/m-.5))
   owner=base+(distance<=.26?':cap':':outer')
  }
  const xx=x+((i+.5)/n-.5)*w+rnd(-5,5),yy=y+((j+.5)/m-.5)*d+rnd(-4,4)
  const a=rnd(0,6.28),h=rnd(33,47)+3*cos(i*1.9+j*2.2)
  put(leaf,xx,yy,h*.51,w/n*.52,18,15,pick(dark),a,.33)
  for(let k=0;k<17;k++){
   const u=a+(k<7?k*PI*2/7:k<13?(k-7)*PI/3+.43:(k-13)*PI*.5+.7)
   const l=k<7?rnd(25,32):k<13?rnd(20,28):rnd(15,22)
   const pitch=k<7?rnd(-.84,-.49):k<13?rnd(-.26,.16):rnd(.31,.71)
   const palette=k<7?dark:k<13?mid:(cos(u-a)+sin(u)*.5<-.6?mid:lime)
   const depth=k<7?10:k<13?6:3
   put(blade,xx+cos(u)*depth,yy+sin(u)*depth*.86,h+(k<7?-6:k<13?2:8),l,l*rnd(1.14,1.44),l,pick(palette),-u,pitch,rnd(-.42,.42))
  }
 }
 owner=base
 // A fringe of hanging leaves breaks up the dark vertical face at the
 // front. Keep the same random stream for all neighbouring props.
 const resume=seed
 for(let j=0;j<Math.ceil(w/12);j++){
  const xx=x-w*.5+(j+.5)*w/Math.ceil(w/12),yy=y+d*.46
  const length=rnd(14,21),yaw=-PI/2+rnd(-.65,.65)
  put(blade,xx,yy,21+rnd(-3,3),length,length*1.21,length,pick(dark),yaw,rnd(-.91,-.62),rnd(-.4,.4))
  if(j%3!==0)put(blade,xx+4,yy-2,31+rnd(-3,3),length*1.23,length*1.36,length,pick(mid),yaw+.53,-.72,.22)
 }
 seed=resume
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
   const outer=breakable&&layer===2&&!loose&&Math.abs(u-scar)<span*1.68
   if(loose||outer)owner=base+(loose?':cap':':outer')
   const col=pick([0xda7048,0xe8875a,0xdf7950,0xed8960,0xcd623f,0xe87e52])
   place(pick(bricks),u,v,6.8+layer*13.6+rnd(-.58,.58),len-.85,pitch-.62,13.3,col,rnd(-.021,.021),rnd(-.02,.02))
   if(layer===2){
    place(pebble,u+rnd(-.31,.31)*len,v+rnd(-.3,.3)*pitch,40.9,rnd(.7,1.9),.86,.4,pick([0xffbe87,0xa64e33]),r()*3)
    if(loose||outer){
     owner=base+(loose?':scar':':crumble')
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
 if(breakable){
  // Ground-level residue, visible only after destruction. The middle is passable.
  const saved=seed
  owner=base+':rubble'
  for(const side of [-1,1]){
   const centre=side*L*.4
   for(let k=0;k<8;k++){
    const u=centre+rnd(-.13,.13)*L,v=rnd(-.52,.52)*D
    const l=k<3?rnd(9,16):rnd(3,8)
    place(k<3?pick(bricks):pebble,u,v,l*.16,l,l*.69,l*.44,
     pick([0xa14a30,0xd46538,0x7a432e,0xe09568]),rnd(-1,1),rnd(-.23,.23),rnd(-.18,.2))
   }
  }
  seed=saved;owner=base
 }
 verge(x,y,w*.53,d*.47,Math.round(length/11))
}
function stone(x,y,w=55,d=53){
 shade(x,y,w*.98,d*.99,.78)
 // Turn repeated meshes on the grid without swapping rectangular footprints.
 const turn=(Math.round(X(x)/74)+3*Math.round(Z(y)/74))&3
 const W=w*1.035,D=d*1.042/sy
 put(pick(stones),x,y,26,turn%2?D:W,turn%2?W:D,54,pick([0x9996a5,0xa19da9,0xc4aeb1,0xb7a9af]),turn*PI/2+rnd(-.031,.031))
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
const timber=surfaceFinish(matte.clone(),'timber')
function crate(x,y){
 shade(x,y,42,39)
 const beam=(u,v,h,w,d,t,c,a=0,b=0,f=0)=>put(wood,x+u,y+v*sy,h,w,d,t,c,a,b,f,true,timber)
 const iron=(u,v,h,w,d,t,c)=>put(wood,x+u,y+v*sy,h,w,d,t,c)
 beam(0,0,20,42,42,40,0x502f20)
 for(let i=-2;i<=2;i++){
  const col=pick([0xa06136,0xba7347,0x9f5b36])
  beam(i*7.9,0,40.5,7.5,2,39,col,0,0,PI/2)
  for(const s of [-1,1]){
   beam(i*7.9,s*21,21,7.5,1.9,35,col)
   beam(s*21,i*7.9,21,1.9,7.5,35,col)
  }
 }
 for(const s of [-1,1]){
  for(const k of [-1,1]){
   beam(s*20,k*20,22,6.4,6.4,38,0xc78851)
   for(const h of [4,40]){
    iron(20*s,k*20,h,8.5,8.5,7.9,0x434348)
    iron(24.4*s,k*20,h,1.1,2.6,2.6,0xcbaf78)
    iron(s*20,k*24.4,h,2.6,1.1,2.6,0xcbaf78)
   }
   iron(s*20,k*20,44.5,2.6,2.6,1.5,0xdbbb82)
  }
  for(const h of [4,40]){
   beam(0,s*20,h,36,7,7,0xc4844e)
   beam(s*20,0,h,7,36,7,0xb77749)
  }
  beam(0,s*22.7,22,44,2.8,5,0xd69254,0,s*.73)
  beam(s*22.7,0,22,2.8,44,5,0xb47740,0,0,s*.73)
  iron(0,s*19.7,43,8,6,3,0x56545a)
  iron(0,s*23,40,8,3,7,0x484447)
  iron(0,s*24.7,39,3.8,1,4,0xd99b49)
 }
 beam(0,0,42,47,5.6,3.7,0xe09858,.785)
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
