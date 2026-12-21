import * as T from '../vendor/three.module.js'
import {K,H,W,terrain,clamp} from './battle.mjs?orchard3d'
import {buildFarm} from './farm.mjs?harvest'
import {plant} from './plants.mjs?harvest'

// World measures are ~10 units/metre. All meshes use the same elevation function.
const {sin,cos,abs,min,max,exp}=Math
const saturate=x=>clamp(x,0,1)
const smooth=x=>{let t=saturate(x);return t*t*(3-2*t)}
export const decks=[[144/K,50/K],[487.5/K,113/K],[805.5/K,65/K]]
function ramp(x,z){
 const t=abs(x-806)
 if(t>152)return 0
 for(const [c,w] of decks)if(abs(z-c)<w/2+14)return smooth((152-t)/98)*smooth((w/2+14-abs(z-c))/14)
 return 0
}
function road(x,z){
 const y=z*K
 const d=min(abs(y-486+19*sin((x-806)*.009)*sin((x-806)*.005)),abs(y-144-10*sin((x-806)*.012)),abs(y-805-13*sin((x-806)*.01)))/K
 return min(d,abs(x-117-34*sin(z*.008)),abs(x-1507+27*cos(z*.01)),
  abs(x-262-31*sin(z*.013)),abs(x-1235-41*cos(z*.008)),
  Math.hypot(x-633+64*sin(z*.012),max(0,323-y)),
  abs(x-942-58*cos(z*.01)))
}
function natural(x,z){
 const t=abs(x-806),f=smooth((t-55)/100)
 const rise=sin(x*.015+sin(z*.008))*2.9+cos(z*.021+x*.011)*1.55+cos(z*.009-x*.018)*1.12
 return f*(rise+.34*sin(z*.061)*cos(x*.089))+smooth((max(-x,x-W,-z,z-H/K)-15)/170)*(28+12*sin(x*.012+z*.022))
}
export function height(x,z){
 const r=ramp(x,z)
 return natural(x,z)*(1-r)+r*5
}
export function floorMatrix(x,z,heading=0,lift=0){
 const y=height(x,z),a=new T.Vector3(1,(height(x+8,z)-height(x-8,z))/16,0)
 const b=new T.Vector3(0,(height(x,z+8)-height(x,z-8))/16,1)
 const n=b.clone().cross(a).normalize(),f=a.multiplyScalar(cos(heading)).addScaledVector(b,sin(heading)).normalize()
 return new T.Matrix4().makeBasis(f,n,f.clone().cross(n)).setPosition(x,y+lift,z)
}
// CC0 surface scans from Poly Haven, https://polyhaven.com/a/<asset ID>.
// Diffuse and OpenGL normal maps are served locally in WebP format.
const names={field:'grass_ground',road:'stony_dirt_path',rock:'mossy_rock',wood:'weathered_brown_planks',brick:'brick_wall_006',roof:'clay_roof_tiles',paving:'cobblestone_01'}
async function surfaces(){
 const load=new T.TextureLoader(),materials={}
 await Promise.all(Object.entries(names).map(async ([id,name])=>{
  const [map,normalMap]=await Promise.all(['Diffuse','nor_gl'].map(async kind=>{
   const t=await load.loadAsync(new URL('./surfaces/'+name+'_'+kind+'.webp',import.meta.url).href)
   if(kind==='Diffuse')t.colorSpace=T.SRGBColorSpace
   t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4
   return t
  }))
  const k=id==='rock'?.85:id==='roof'?.9:.65
  materials[id]=new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(k,k),roughness:.89})
 }))
 materials.plain=new T.MeshStandardMaterial({roughness:.79})
 materials.steel=new T.MeshStandardMaterial({metalness:.46,roughness:.49})
 return materials
}
function landscape(scene,mat){
 const g=new T.PlaneGeometry(2600,2280,416,365)
 g.rotateX(-Math.PI/2);g.translate(793,0,590)
 const p=g.attributes.position,u=g.attributes.uv,weights=[],colors=[]
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i),d=road(x,z)
  const noise=sin(x*.224+z*.372)+sin(x*.14-z*.127)*1.6+cos(z*.064+x*.059)*2.7
  const q=d+noise,b=smooth((43-q)/21),rut=exp(-(((d-15)/4.6)**2))
  const edge=smooth((abs(x-806)-45)/9)
  p.setY(i,natural(x,z)*(1-ramp(x,z))+5*ramp(x,z)-32*(1-edge)-.62*rut*edge+.12*noise*edge)
  u.setXY(i,x/157,-z/157)
  const tint=.93+.12*sin(.023*x+.018*z)*sin(z*.024)+.04*noise
  let ao=1
  for(const [l,a,r,h,t] of terrain){
   if(t===1)continue
   const dz=max(0,a/K-z,z-h/K),dx=max(0,l-x,x-r)
   if(dx+dz<55)ao=min(ao,.55+.45*smooth((dx+dz)/(t?48:19)))
  }
  weights.push(b,rut)
  colors.push(tint*ao,ao*(1+.05*noise),ao*.92)
 }
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 g.setAttribute('wear',new T.Float32BufferAttribute(weights,2));g.computeVertexNormals()
 const m=mat.field;m.vertexColors=true
 m.onBeforeCompile=s=>{
  s.uniforms.road={value:mat.road.map};s.uniforms.ridges={value:mat.road.normalMap}
  s.vertexShader='attribute vec2 wear;varying vec2 vWear;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vWear=wear;')
  s.fragmentShader='uniform sampler2D road;uniform sampler2D ridges;varying vec2 vWear;\n'+s.fragmentShader
  s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
   vec2 duv=vMapUv*1.21;
   vec3 lawn=texture2D(map,vMapUv).rgb;
   vec3 soil=texture2D(road,duv).rgb;
   float weight=smoothstep(.05,.91,vWear.x+clamp((soil.r-.11)*1.4,-.22,.24));
   float variation=texture2D(map,vMapUv*.25).g;
   float moss=texture2D(map,vMapUv*2.5).g;
   vec3 fineSoil=texture2D(road,duv*2.33).rgb;
   vec3 grass=lawn*vec3(.76,1.08,.32)*(.38+variation*2.5+moss*1.83);
   float tread=smoothstep(.19,.76,vWear.y+(soil.b-.1)*1.92);
   float ruts=smoothstep(.44,.88,vWear.y+(.15-lawn.g)*.68);
   vec3 grit=(mix(soil,fineSoil,.37)*vec3(1.38,1.22,1.05)+vec3(.083,.046,.024))*(1.-.56*tread+.4*ruts);
   // Exposed gravel along two compacted wheel paths, softer in the verge.
   float groove=smoothstep(.16,.56,vWear.y+fineSoil.g*.31);
   grit+=vec3(.054,.032,.016)*weight*(1.-groove);
   grit*=1.-.22*groove+.15*smoothstep(.64,.88,vWear.y);
   diffuseColor.rgb*=mix(grass,grit,weight);
  `).replace('#include <normal_fragment_maps>',`
   vec3 groupNormal=mix(texture2D(normalMap,vNormalMapUv).xyz,texture2D(ridges,duv).xyz,weight)*2.-1.;
   groupNormal.xy*=normalScale;
   normal=normalize(tbn*groupNormal);
  `)
 }
 const mesh=new T.Mesh(g,m);mesh.name='Sloped land and wheel ruts';mesh.receiveShadow=true;scene.add(mesh)
}
function waterway(scene){
 const time={value:0}
 const mat=new T.MeshStandardMaterial({roughness:.23,metalness:.12})
 mat.onBeforeCompile=s=>{
  s.uniforms.seconds=time
  s.vertexShader='varying vec2 stream;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n stream=position.xz;')
  s.fragmentShader='varying vec2 stream; uniform float seconds;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   vec2 p=stream;float t=seconds;
   p+=vec2(1.74*sin(p.y*.195+t*.42)+sin(p.y*.643+t),2.1*sin(p.x*.28+p.y*.043-t*.5)+.78*sin(p.x*.73+p.y*.78+t));
   float rip=sin(p.y*.39+p.x*.073+sin(p.x*.3+t)+t*1.7)+sin(p.y*.66-p.x*.17+sin(p.y*.24-t)+t);
   float flick=sin(p.y*1.3+cos(p.x*.43+t*.43)-t)+sin(p.x*.17-p.y*.43+t);
   float edge=abs(p.x-806.)/46.;
   float v=smoothstep(.0,1.,.48+.13*rip+.17*sin(.1*p.y+.06*p.x+flick*.45));
   diffuseColor.rgb=mix(vec3(.014,.038,.025),vec3(.059,.155,.18),v)*(1.-.82*edge);
   diffuseColor.rgb+=vec3(.08,.09,.11)*pow(max(.0,rip*.5),5.)+vec3(.98,.93,.72)*smoothstep(3.18,3.84,flick+rip);
  `)
 }
 const geo=new T.PlaneGeometry(97,2200,12,256);geo.rotateX(-Math.PI/2);geo.translate(806,-12,590)
 const mesh=new T.Mesh(geo,mat);mesh.receiveShadow=true;mesh.name='Canal';scene.add(mesh)
 return t=>{time.value=t}
}
export async function buildWorld(scene){
 const mat=await surfaces()
 landscape(scene,mat)
 const tick=waterway(scene)
 buildFarm(scene,mat,{height,road,decks})
 const breeze=plant(scene,{height,road,decks})
 return (t,cam,sun)=>{tick(t);breeze(t,cam,sun)}
}
