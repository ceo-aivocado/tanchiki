import * as T from '../vendor/three.module.js'

// Low-frequency radiance from sky, grass and the sunlit tree line. Used only
// for reflections and indirect diffuse illumination, never drawn as scenery.
export function daylight(web,scene){
 const W=256,H=128,data=new Float32Array(W*H*4)
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  const y=Math.sin(Math.PI*(j/H-.5)),x=i/W*2*Math.PI
  const treeLine=.065+.055*Math.sin(x*9)+.044*Math.sin(x*21)+.018*Math.cos(x*48)
  const c=y<0?[.38,.34,.19]:y<treeLine?[.12,.18,.054]:[1.3-y*.83,1.53-y*.71,1.7-y*.39]
  const dot=Math.sqrt(1-y*y)*(.368*Math.cos(x-Math.PI)-.609*Math.sin(x-Math.PI))+.702*y
  const haze=3*Math.pow(Math.max(0,dot),24)+17*Math.pow(Math.max(0,dot),330)
  data.set([c[0]+haze,c[1]+haze*.87,c[2]+haze*.65,1],(j*W+i)*4)
 }
 const env=new T.DataTexture(data,W,H,T.RGBAFormat,T.FloatType)
 env.mapping=T.EquirectangularReflectionMapping;env.needsUpdate=true
 const gen=new T.PMREMGenerator(web),sky=gen.fromEquirectangular(env)
 scene.environment=sky.texture;scene.environmentIntensity=.48
 gen.dispose();env.dispose()
}
// Depth-aware contact shadows and very light lens falloff. The central play
// area is always rendered at full resolution. Labels are composed afterwards.
export function lens(web,scene,cam,mobile){
 const target=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),samples:mobile?0:2})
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
    float angle=6.283*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    vec2 axis=vec2(cos(angle),sin(angle));
    for(int j=0;j<5;j++){
     float d=1.35+float(j)*1.55;
     vec2 off=px*axis*d*radius;
     float left=eye-z(tc-off),right=eye-z(tc+off);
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
    c*=1.-occ*.086;
    c*=1.19-.49*dot(tc-.5,tc-.5);
    c=pow(max(c,vec3(0.)),vec3(1.023,1.062,1.075));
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
