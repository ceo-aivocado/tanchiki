import * as T from '../vendor/three.module.js'
import {K,H,W,terrain,clamp} from './battle.mjs?orchard3d'
import {buildFarm} from './farm.mjs?sunlane'
import {plant} from './plants.mjs?sunlane'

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
// Signed offsets from each road family, in world units. Keep both at
// junctions so a through lane leaves continuous wheel marks across a fork.
function lanes(x,z){
 const y=z*K,dx=x-806
 const a=(y-144-10*sin(dx*.012))/K
 const b=(y-486+19*sin(dx*.009)*sin(dx*.005)+18*sin(dx*.021)*smooth((abs(dx)-100)/120))/K
 const c=(y-805-13*sin(dx*.01))/K
 const across=abs(b)<abs(a)&&abs(b)<abs(c)?b:abs(a)<abs(c)?a:c
 const routes=[x-117-34*sin(z*.008),x-1507+27*cos(z*.01),x-262-31*sin(z*.013),
   x-1235-41*cos(z*.008),x-942-58*cos(z*.01)]
 let down=routes.reduce((a,b)=>abs(a)<abs(b)?a:b)
 // The pump lane winds around the apple tree, then joins the lower road.
 const orchard=x-633+64*sin(z*.012)-62*Math.exp(-(((z-437)/74)**2))
 const end=max(0,369-z)
 const lane=Math.hypot(orchard,end)
 let apron=170
 if(x>210&&x<560&&z>340&&z<660){
  // Worn earth on the approach to the open barn and beside the truck.
  apron=Math.hypot((x-405)*.48,(z-436)*.9)
  const fork=x-395-51*sin((z-437)*.011)
  const access=Math.hypot(fork,max(0,429-z,z-584))
  if(access<abs(down))down=Math.sign(fork||1)*access
 }
 if(lane<abs(down))down=Math.sign(orchard||1)*lane
 return [across,down,apron]
}
function road(x,z){
 const [u,v,yard]=lanes(x,z)
 return min(abs(u),abs(v),yard*.64)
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
const names={track:'aerial_mud_1',iron:'corrugated_iron_02',ashlar:'mossy_sandstone',rubble:'old_stone_wall_02',field:'grass_ground',road:'stony_dirt_path',rock:'mossy_rock',wood:'weathered_brown_planks',brick:'brick_wall_006',roof:'clay_roof_tiles',paving:'cobblestone_01'}
async function surfaces(){
 const load=new T.TextureLoader(),materials={}
 await Promise.all(Object.entries(names).map(async ([id,name])=>{
  const [map,normalMap]=await Promise.all(['Diffuse','nor_gl'].map(async kind=>{
   const t=await load.loadAsync(new URL('./surfaces/'+name+'_'+kind+'.webp',import.meta.url).href)
   if(kind==='Diffuse')t.colorSpace=T.SRGBColorSpace
   t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4
   return t
  }))
  const k=['ashlar','rubble','iron','rock'].includes(id)?1.12:id==='roof'?.9:.72
  materials[id]=new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(k,k),roughness:.89})
 }))
 materials.iron.metalness=.34;materials.iron.roughness=.61
 materials.glass=new T.MeshStandardMaterial({roughness:.18,metalness:.51})
 materials.plain=new T.MeshStandardMaterial({roughness:.79})
 materials.steel=new T.MeshStandardMaterial({metalness:.46,roughness:.49})
 return materials
}
function landscape(scene,mat){
 const g=new T.PlaneGeometry(2600,2280,416,365)
 g.rotateX(-Math.PI/2);g.translate(793,0,590)
 const p=g.attributes.position,u=g.attributes.uv,weights=[],colors=[]
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i),[a,b,yard]=lanes(x,z),d=min(abs(a),abs(b))
  const noise=sin(x*.224+z*.372)+sin(x*.14-z*.127)*1.6+cos(z*.064+x*.059)*2.7
  const rut=exp(-(((d-14)/5.4)**2))
  const shoulder=smooth((d-24)/9)*(1-smooth((d-34)/9))
  const edge=smooth((abs(x-806)-45)/9)
  p.setY(i,natural(x,z)*(1-ramp(x,z))+5*ramp(x,z)-32*(1-edge)+(.81*shoulder-.91*rut+.078*noise)*edge*(1-ramp(x,z)))
  u.setXY(i,x/157,-z/157)
  const tint=.93+.12*sin(.023*x+.018*z)*sin(z*.024)+.04*noise
  let ao=1
  for(const [l,a,r,h,t] of terrain){
   if(t===1)continue
   const dz=max(0,a/K-z,z-h/K),dx=max(0,l-x,x-r)
   if(dx+dz<55)ao=min(ao,.55+.45*smooth((dx+dz)/(t?48:19)))
  }
  // Saturate outside the lanes before interpolating. Zero crossings at
  // equidistant lane boundaries are rejected by the independent coverage.
  weights.push(clamp(a,-64,64),clamp(b,-64,64),min(65,d),min(100,yard))
  colors.push(tint*ao,ao*(1+.05*noise),ao*.92)
 }
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 g.setAttribute('wear',new T.Float32BufferAttribute(weights,4));g.computeVertexNormals()
 const m=mat.field;m.vertexColors=true
 m.onBeforeCompile=s=>{
  s.uniforms.road={value:mat.road.map};s.uniforms.ridges={value:mat.road.normalMap}
  s.vertexShader='attribute vec4 wear;varying vec4 vWear;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vWear=wear;')
  s.uniforms.tracks={value:mat.track.map};s.uniforms.imprint={value:mat.track.normalMap}
  s.fragmentShader='uniform sampler2D road,ridges,tracks,imprint;varying vec4 vWear;\n'+s.fragmentShader
  s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
   vec2 world=vMapUv*vec2(157.,-157.);
   vec2 duv=vMapUv*1.36;
   vec3 lawn=texture2D(map,vMapUv).rgb;
   vec3 soil=texture2D(road,duv).rgb;
   vec3 fine=texture2D(road,duv*2.79).rgb;
   float variation=texture2D(map,vMapUv*.25).g;
   float moss=texture2D(map,vMapUv*2.5).g;
   float offset=clamp((soil.r-.12)*9.+(moss-.13)*5.,-2.,2.);
   float scatter=sin(dot(world,vec2(.083,.117)))+cos(world.y*.194+world.x*.04);
   float rim=vWear.z+offset*2.12+scatter*1.4+sin(world.x*.1+world.y*.12)*1.88;
   float yard=1.-smoothstep(23.,62.,vWear.w+offset*3.);
   float weight=max(1.-smoothstep(23.,40.,rim),yard);
   vec2 crossRoad=vWear.xy+vec2(sin(world.x*.069),cos(world.y*.081))*1.25+offset*.46;
   vec2 gap=abs(crossRoad)-vec2(14.25);
   vec2 pair=exp(-gap*gap*.044)*(1.-smoothstep(23.,40.,vWear.z));
   float rut=max(pair.x,pair.y);
   // Longitudinal UVs follow the lane centre. Sample both directions at
   // intersections so the repeating relief never jumps by ninety degrees.
   vec2 u=vec2(world.x/103.,crossRoad.x/97.+.044);
   vec2 v=vec2(world.y/103.,crossRoad.y/97.+.696);
   vec2 tracksRG=vec2(texture2D(tracks,u).r,texture2D(tracks,v).r);
   float marks=clamp(dot(pair,tracksRG*17.),0.,1.);
   float fleck=clamp((fine.r+soil.g)*1.67,.08,.74);
   float crushed=max(pair.x*pair.x,pair.y*pair.y);
   float dry=smoothstep(.32,.82,marks+fleck*.69);
   vec3 grass=lawn*vec3(.74,1.06,.31)*(.32+variation*2.4+moss*1.96);
   float shoulder=smoothstep(21.,29.,rim)*(1.-smoothstep(29.,42.,rim));
   vec3 grit=mix(soil,fine,.24)*vec3(1.33,1.12,.91)+vec3(.109,.059,.026);
   grit*=1.-.48*rut+.19*marks-.31*shoulder+.17*dry;
   grit+=vec3(.085,.061,.032)*crushed*(.55+fleck);
   grit*=.77+1.34*variation;
   float tuft=(1.-smoothstep(3.,10.,vWear.z))*(1.-smoothstep(.0,.7,yard));
   grit=mix(grit,grass,tuft*smoothstep(.12,.275,variation+.3*moss)*.81);
   grit*=.92+.16*dry+.075*scatter;
   grass*=.88+.09*scatter+.96*moss;
   diffuseColor.rgb*=mix(grass,grit,weight);
  `).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   roughnessFactor=clamp(.93-.37*rut+.13*moss,.42,1.);
  `).replace('#include <normal_fragment_maps>',`
   vec3 groupNormal=mix(texture2D(normalMap,vNormalMapUv).xyz,texture2D(ridges,duv).xyz,weight)*2.-1.;
   vec2 tx=texture2D(imprint,u).xy*2.-1.,tz=texture2D(imprint,v).yx*2.-1.;
   groupNormal.xy=groupNormal.xy*normalScale+1.42*(tx*pair.x+tz*pair.y);
   groupNormal.xy+=.105*vec2(gap.y*pair.y,-gap.x*pair.x)*sign(crossRoad.yx)*weight;
   normal=normalize(tbn*groupNormal);
  `)
 }
 const mesh=new T.Mesh(g,m);mesh.name='Sloped land and wheel ruts';mesh.receiveShadow=true;scene.add(mesh)
}
function waterway(scene){
 const time={value:0}
 const mat=new T.MeshStandardMaterial({roughness:.30,metalness:.025})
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
   diffuseColor.rgb+=vec3(.047,.06,.062)*pow(max(.0,rip*.5),5.);
  `).replace('#include <normal_fragment_maps>',`
   // Break up the sun's reflection with wave slopes in world space. Preserve
   // the water colour even when a low angle reflects the sun into the lens.
   float wave=sin(p.x*.64+p.y*.16+t)+.41*sin(p.y*2.3-p.x*1.12-t*1.7);
   vec3 rippleN=vec3(.081*wave+.047*flick,1.,.13*rip+.028*flick);
   normal=normalize(mat3(viewMatrix)*rippleN);
  `).replace('#include <opaque_fragment>',`
   vec3 spec=reflectedLight.directSpecular+reflectedLight.indirectSpecular;
   outgoingLight-=spec;
   outgoingLight+=spec/(1.+spec*1.96);
   outgoingLight+=vec3(1.,.93,.72)*smoothstep(3.36,3.93,flick+rip)*(1.-edge);
   #include <opaque_fragment>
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
