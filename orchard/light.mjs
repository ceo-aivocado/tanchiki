import * as T from '../vendor/three.module.js'

import {RGBELoader} from './RGBELoader.mjs'

// Outdoor radiance only. The HDR sky illuminates the 3D scene and is never
// drawn behind it. Source: https://polyhaven.com/a/kloppenheim_06 (CC0).
export async function daylight(web,scene){
 const url=new URL('./surfaces/kloppenheim_06_1k.hdr',import.meta.url)
 const gen=new T.PMREMGenerator(web)
 try{
  gen.compileEquirectangularShader()
  const env=await new RGBELoader().loadAsync(url.href)
  env.mapping=T.EquirectangularReflectionMapping
  scene.environment=gen.fromEquirectangular(env).texture
  scene.environmentRotation.y=1.52
  scene.environmentIntensity=.47
  env.dispose()
 }catch(error){
  console.warn('Sky reflections unavailable',error)
  scene.add(new T.HemisphereLight(0xfff5e5,0xd3b481,.52))
 }finally{gen.dispose()}
}
// Depth-aware contact shadows and very light lens falloff. The central play
// area is always rendered at full resolution. Labels are composed afterwards.
export function lens(web,scene,cam,mobile){
 const hdr=web.extensions.has('EXT_color_buffer_float')
 const target=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),
  type:hdr?T.HalfFloatType:T.UnsignedByteType,samples:mobile?0:2})
 const film=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,2)
 const u={picture:{value:target.texture},depth:{value:target.depthTexture},px:{value:new T.Vector2()},radius:{value:1},gain:{value:1}}
 const mat=new T.ShaderMaterial({
  uniforms:u,depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 tc;void main(){tc=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`
   varying vec2 tc;uniform sampler2D picture,depth;uniform vec2 px;uniform float radius,gain;
   float z(vec2 p){return texture2D(depth,p).r*2999.;}
   void main(){
    vec3 c=texture2D(picture,tc).rgb;
    float eye=z(tc),occ=0.;
    vec3 halation=vec3(0.);
    float angle=6.283*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    vec2 axis=vec2(cos(angle),sin(angle));
    for(int j=0;j<5;j++){
     float d=1.35+float(j)*1.55;
     vec2 off=px*axis*d*radius;
     float left=eye-z(tc-off),right=eye-z(tc+off);
     vec3 bright=texture2D(picture,tc+off*1.18).rgb;
     halation+=min(vec3(1.35),max(bright-vec3(.56,.5,.44),vec3(0.)));
     float shade=smoothstep(.3,4.,left+right);
     occ+=shade*(1.-smoothstep(9.,38.,max(abs(left),abs(right))));
     axis=mat2(.362,-.932,.932,.362)*axis;
    }
    // Tilted focal band, with a gradual falloff toward the foreground corners.
    float edge=smoothstep(.307,.575,abs(tc.y-.5)+pow(abs(tc.x-.5)*2.,4.)*.079)*gain;
    if(edge>.008){
     vec2 a=px*edge*min(5.8,1.95*radius);
     vec3 sum=c;
     for(int j=0;j<10;j++){
      float v=float(j)*2.4;
      sum+=texture2D(picture,tc+a*vec2(cos(v),sin(v))*sqrt(float(j+1)*.1)).rgb;
     }
     c=mix(c,sum/11.,smoothstep(.0,.47,edge));
    }
    // Keep small sun glints while compressing the brightest sky reflections.
    c*=1.-occ*.093;
    c*=1.14-.42*dot(tc-.5,tc-.5);
    c+=halation*vec3(.052,.043,.032);
    // A little aerial perspective on the furthest rows of trees.
    c=mix(c,vec3(.79,.654,.466),.044*smoothstep(1500.,1825.,eye));
    vec3 excess=max(c-.61,vec3(0.));
    c=min(c,vec3(.61))+excess/(1.+excess*2.42);
    c=pow(max(c,vec3(0.)),vec3(1.015,1.035,1.051));
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
   }`
 })
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat);quad.frustumCulled=false;film.add(quad)
 return (menu)=>{
  const {width:w,height:h}=web.domElement
  if(target.width!==w||target.height!==h)target.setSize(w,h)
  u.px.value.set(1/w,1/h);u.radius.value=Math.min(3,w*cam.zoom/(cam.right-cam.left));u.gain.value=menu?1:.55
  web.setRenderTarget(target);web.render(scene,cam)
  web.setRenderTarget(null);web.render(film,ortho)
 }
}
