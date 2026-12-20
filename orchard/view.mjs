import * as T from '../vendor/three.module.js'
import {buildTank,wall} from './armor.mjs'
import {W,H,K,dist,clamp,camera,offset} from './battle.mjs'
const TAU=2*Math.PI
export async function createView(m){
 const canvas=document.querySelector('#world'),fx=document.querySelector('#fx'),g=fx.getContext('2d')
 const web=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-400,400,225,-225,1,3000)
 const slope=Math.sqrt(1-K*K)
 cam.rotation.x=-Math.asin(K)
 web.shadowMap.enabled=true;web.shadowMap.type=T.PCFSoftShadowMap
 const sun=new T.DirectionalLight(0xffe1b0,2.85)
 sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
 Object.assign(sun.shadow.camera,{left:-1000,right:1000,top:940,bottom:-940,near:40,far:3800})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.bias=-.00016;sun.shadow.normalBias=.45
 sun.position.set(1570,1430,-330);sun.target.position.set(793,0,590)
 scene.add(sun,sun.target,new T.HemisphereLight(0xe5edff,0xdab685,1.47))
 const tex=await new T.TextureLoader().loadAsync('./orchard.webp')
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
 const plane=new T.PlaneGeometry(W,H/K)
 // Only the distant terrain near the top and bottom gets lens falloff.
 // Keep all moving geometry, projectiles and controls in focus.
 const terrainMat=new T.MeshBasicMaterial({map:tex})
 const frameHeight={value:1}
 terrainMat.onBeforeCompile=shader=>{
  shader.uniforms.frameHeight=frameHeight
  shader.fragmentShader='uniform float frameHeight;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
    float edge=smoothstep(.37,.52,abs(gl_FragCoord.y/frameHeight-.5));
    vec2 px=vec2(1.0/1586.0,1.0/992.0);
    vec3 base=texture2D(map,vMapUv).rgb;
    vec3 mean=(texture2D(map,vMapUv+px).rgb+texture2D(map,vMapUv-px).rgb+
               texture2D(map,vMapUv+vec2(px.x,-px.y)).rgb+texture2D(map,vMapUv+vec2(-px.x,px.y)).rgb)*.25;
    vec3 focused=max(vec3(.0),base+clamp((base-mean)*.24,-.032,.032));
    diffuseColor.rgb*=mix(focused,textureLod(map,vMapUv,1.65).rgb,edge*.88);
  `)
 }
 const ground=new T.Mesh(plane,terrainMat)
 ground.position.set(W/2,-.13,H/(2*K));ground.rotation.x=-Math.PI/2;scene.add(ground)
 const shadow=new T.Mesh(plane,new T.ShadowMaterial({opacity:.55,color:0x171912}))
 shadow.position.set(W/2,0,H/(2*K));shadow.rotation.x=-Math.PI/2;shadow.receiveShadow=true;scene.add(shadow)
 const tanks=m.units.map((_,i)=>buildTank(i)),walls=m.walls.map(wall)
 scene.add(...walls,...tanks.map(t=>t.root))
 const flash=new T.PointLight(0xffac46,0,150,1.5);scene.add(flash)
 const tracks=new T.InstancedMesh(new T.PlaneGeometry(4.5,7),new T.MeshBasicMaterial({color:0x301a09,transparent:true,opacity:.18,depthWrite:false}),1024)
 tracks.count=0;tracks.frustumCulled=false;scene.add(tracks)
 const stamp=new T.Object3D(),last=[null,null]
 let tr=0,center,wide,high,scale,dpr,left,top,particles=[],shake=0,hurt=0,hit=0,alert=0,elapsed=0
 const sprite=document.createElement('canvas');sprite.width=sprite.height=96
 const pen=sprite.getContext('2d'),rad=pen.createRadialGradient(48,48,0,48,48,48)
 rad.addColorStop(0,'#fff');rad.addColorStop(.55,'#ffffffa0');rad.addColorStop(1,'#ffffff00')
 pen.fillStyle=rad;pen.fillRect(0,0,96,96)
 const alpha=new T.CanvasTexture(sprite)
 const stains=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:0x231609,map:alpha,transparent:true,depthWrite:false,opacity:.81}),72)
 stains.count=0;stains.frustumCulled=false;scene.add(stains)
 let marks=0
 function scorch(e){
  if(e.x>730&&e.x<890&&(e.y<119||e.y>169&&e.y<431||e.y>545&&e.y<772||e.y>838))return
  const d=e.type==='kill'?92:e.rocket?49:29
  const mat=new T.Matrix4().makeRotationX(-Math.PI/2).scale(new T.Vector3(d,d*.86,1)).setPosition(e.x,.16,e.y/K)
  stains.setMatrixAt(marks++%72,mat);stains.count=Math.min(marks,72);stains.instanceMatrix.needsUpdate=true
 }
 const size=()=>{
  dpr=Math.min(devicePixelRatio||1,2.5,Math.sqrt(4900000/(innerWidth*innerHeight)))
  web.setPixelRatio(dpr);web.setSize(innerWidth,innerHeight,false)
  frameHeight.value=canvas.height
  fx.width=Math.round(innerWidth*dpr);fx.height=Math.round(innerHeight*dpr)
  wide=clamp(435*innerWidth/innerHeight,750,935);high=Math.min(950,wide*innerHeight/innerWidth)
  scale=innerWidth/wide
  Object.assign(cam,{left:-wide/2,right:wide/2,top:high/2,bottom:-high/2});cam.updateProjectionMatrix()
 }
 size();window.addEventListener('resize',size)
 function burst(x,y,n,speed,kind,a=0){
  for(let j=0;j<n;j++){
   const r=Math.random()*TAU,d=Math.random()*speed,life=(.39+Math.random()*.6)*(kind==='spark'?.42:kind==='dust'?.7:1)
   particles.push({x,y,vx:Math.cos(r)*d+Math.cos(a)*speed*.15,vy:Math.sin(r)*d+Math.sin(a)*speed*.15,kind,life,max:life,r:1+Math.random()*3})
  }
 }
 function event(e,me){
  if(e.type==='fire'||e.type==='impact'||e.type==='kill'){
   if(e.type!=='fire')scorch(e)
   const power=e.type==='kill'?2:e.rocket?1.4:1
   burst(e.x,e.y-(e.type==='fire'?10:6),e.type==='fire'?6:15,55*power,'smoke',e.a)
   burst(e.x,e.y-7,18*power,135*power,'spark',e.a)
   if(e.wall||e.type==='kill')burst(e.x,e.y,16,97,'debris')
   particles.push({kind:'flash',x:e.x,y:e.y-8,life:.18,max:.18,r:power*(e.type==='fire'?17:30)})
   flash.position.set(e.x,27,e.y/K);flash.intensity=1000*power
   if(e.i===me||e.type==='kill')shake=power*2
  }
  if(e.type==='hit'){if(e.i!==me){hurt=.5;alert=2}else hit=.24}
  if(e.type==='kill'&&e.i!==me)alert=0
 }
 function glow(x,y,size,tint){
  const f=g.createRadialGradient(x,y,0,x,y,size)
  f.addColorStop(0,'#fffdd4');f.addColorStop(.28,tint);f.addColorStop(1,'#ed610000')
  g.fillStyle=f;g.fillRect(x-size,y-size,size*2,size*2)
 }
 function render(m,i,dt,menu=false,aimDistance=152){
  const u=m.units[i],v=m.units[1-i]
  elapsed+=dt
  const target=menu?{x:765,y:475}:camera(u,wide,high)
  if(!center||menu||dist(center,target)>260||dt===0)center=target
  else for(const k of ['x','y'])center[k]+=(target[k]-center[k])*(1-Math.exp(-dt*7))
  const cx=clamp(center.x+(Math.random()-.5)*shake,wide/2,W-wide/2)
  const cy=clamp(center.y+(Math.random()-.5)*shake,high/2,H-high/2)
  left=cx-wide/2;top=cy-high/2
  cam.position.set(cx,K*1450,cy/K+slope*1450)
  flash.intensity*=Math.exp(-dt*20);shake*=Math.exp(-dt*15)
  tanks.forEach(({root,turret,gun},j)=>{
   const t=m.units[j]
   root.visible=!t.dead;root.position.set(t.x,0,t.y/K)
   root.rotation.y=-t.a;turret.rotation.y=t.a-t.gun;gun.position.x=-t.recoil*20
   if(!menu&&root.visible&&(!last[j]||dist(last[j],t)>5.5)){
    last[j]={x:t.x,y:t.y}
    for(const z of [-15,15]){
     const p=offset(t,t.a+Math.PI/2,z)
     stamp.position.set(p.x,.22,p.y/K);stamp.rotation.set(-Math.PI/2,-t.a,0,'YXZ')
     stamp.updateMatrix();tracks.setMatrixAt(tr++%1024,stamp.matrix)
    }
    tracks.count=Math.min(1024,tr);tracks.instanceMatrix.needsUpdate=true
    if(Math.abs(t.v)>15){const p=offset(t,t.a,-Math.sign(t.v)*28);burst(p.x,p.y,2,17,'dust',t.a+Math.PI)}
   }
  })
  walls.forEach((o,j)=>{o.visible=m.walls[j].hp>0;o.scale.y=m.walls[j].hp===1?.54:1})
  web.render(scene,cam)
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,fx.width,fx.height)
  const s=dpr*scale
  g.setTransform(s,0,0,s,-left*s,-top*s)
  g.lineCap='round'
  if(menu)return
  function line(x,y,x2,y2,color,w){g.strokeStyle=color;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke()}
  // Water glints between the three decks, in terrain coordinates.
  for(let j=0;j<110;j++){
   const y=15+(j*71.42)%980,x=756+j*31%107+Math.sin(elapsed*1.2+j)*3
   if(y<110||y>210&&y<409||y>610&&y<761||y>866){
    g.globalAlpha=Math.max(0,Math.sin(elapsed*2.2+j*213))*.38
    line(x,y,x+3+Math.cos(j)*2,y,'#fffbd5',.8)
   }
  }
  g.globalAlpha=1
  for(const t of m.units)if(!t.dead){
   const x=t.x,y=t.y-37
   const c=t===u?'#68f5f0':'#ff6853'
   if(t!==u||t.shield){
    line(x-17,y,x+17,y,'#161511c9',5);line(x-17,y,x-17+t.hp*.34,y,c,3)
   }
   if(t===u){line(x-5,y-7,x,y-3,c,2.4);line(x+5,y-7,x,y-3,c,2.4)}
  }
  if(!u.dead){
   const a=offset(u,u.gun,54),b=offset(u,u.gun,clamp(aimDistance,68,370));a.y-=10;b.y-=10
   g.setLineDash([4,8]);line(a.x,a.y,b.x,b.y,'#ffedb799',1.15);g.setLineDash([])
   const color=hit>0?'#ff6550':u.cd>0?'#e3d8bd':'#fff1b5'
   g.save();g.translate(b.x,b.y);g.shadowBlur=4;g.shadowColor='#181612'
   for(let j=0;j<4;j++){g.rotate(TAU/4);line(6,0,12,0,color,2.3)}
   g.fillStyle=color;g.fillRect(-1.6,-1.6,3.2,3.2);g.restore()
  }
  for(const b of m.shots){
   const p=offset(b,b.a,b.rocket?-26:-14)
   line(p.x,p.y-9,b.x,b.y-9,b.rocket?'#ffac4a':'#fff4be',2.5)
   glow(b.x,b.y-9,b.rocket?13:8,'#ffb138')
   if(b.rocket&&dt)burst(p.x,p.y-9,2,7,'smoke')
  }
  particles=particles.filter(p=>{
   p.life-=dt
   if(p.life<=0)return false
   const f=p.life/p.max
   if(p.kind==='flash'){glow(p.x,p.y,p.r*f,'#ffb22c');return true}
   p.x+=p.vx*dt;p.y+=p.vy*dt
   if(p.kind==='spark')line(p.x,p.y,p.x-p.vx*.044,p.y-p.vy*.044,'#ffcf65',f*2.2)
   else if(p.kind==='debris'){p.vy+=dt*175;g.fillStyle='#933e22';g.fillRect(p.x,p.y,p.r*1.6,p.r)}
   else{
    p.y-=dt*13;g.fillStyle=p.kind==='dust'?'#d0a76e':f>.65?'#f1bc78':'#564f45'
    g.globalAlpha=f*(p.kind==='dust'?.26:.52)
    const radius=p.r*(2+(1-f)*8),fog=g.createRadialGradient(p.x,p.y,0,p.x,p.y,radius)
    fog.addColorStop(0,g.fillStyle);fog.addColorStop(1,g.fillStyle+'00');g.fillStyle=fog
    g.fillRect(p.x-radius,p.y-radius,radius*2,radius*2);g.globalAlpha=1
   }
   return true
  })
  hurt-=dt;hit-=dt;alert-=dt
  if(hurt>0){
   g.strokeStyle='rgba(252,55,17,'+hurt+')';g.lineWidth=17;g.strokeRect(left,top,wide,high)
  }
  if(!v.dead&&!u.dead&&(alert>0||m.t<4)&&(v.x<left||v.x>left+wide||v.y<top||v.y>top+high)){
   const a=Math.atan2(v.y-cy,v.x-cx),d=Math.min((wide*.5-48)/Math.abs(Math.cos(a)),(high*.5-64)/Math.abs(Math.sin(a)))
   g.save();g.translate(cx+d*Math.cos(a),cy+d*Math.sin(a));g.rotate(a)
   line(-6,-8,1,0,'#ff6c4f',4);line(-6,8,1,0,'#ff6c4f',4);g.restore()
  }
 }
 return {render,event,point:(x,y)=>({x:left+x/scale,y:top+y/scale+10}),
 reset(){center=null;last.fill(null);stains.count=marks=tracks.count=tr=0;particles=[];hurt=hit=shake=alert=0}}
}
