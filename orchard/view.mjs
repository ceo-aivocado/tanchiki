import * as T from '../vendor/three.module.js'
import {buildTank,wall} from './armor.mjs?sunlane'
import {W,H,K,dist,clamp,camera,offset,delta} from './battle.mjs?orchard3d'
import {buildWorld,height,floorMatrix} from './land.mjs?sunlane'
import {daylight,lens} from './light.mjs?sunlane'
const TAU=2*Math.PI
export async function createView(m){
 const canvas=document.querySelector('#world'),fx=document.querySelector('#fx'),g=fx.getContext('2d')
 const web=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'})
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-400,400,225,-225,1,3000)
 const pitch=.62,slope=Math.sqrt(1-pitch*pitch),yaw=.408,C=Math.cos(yaw),S=Math.sin(yaw)
 const mobile=matchMedia('(pointer:coarse)').matches
 const shadowSize=mobile?2048:3072
 web.shadowMap.enabled=true;web.shadowMap.type=T.PCFSoftShadowMap
 const sun=new T.DirectionalLight(0xffe2b9,6.55)
 sun.castShadow=true;sun.shadow.mapSize.set(shadowSize,shadowSize)
 Object.assign(sun.shadow.camera,{left:-1070,right:1070,top:960,bottom:-960,near:30,far:3800})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.bias=-.00012;sun.shadow.normalBias=.48
 sun.position.set(1540,825,-315);sun.target.position.set(793,0,590)
 scene.background=new T.Color(0x8a9253)
 const ibl=web.extensions.has('EXT_color_buffer_float')
 scene.add(sun,sun.target,new T.HemisphereLight(0xbfd2fe,0xe6b47b,ibl?.73:1.49))
 const sky=ibl?daylight(web,scene):null
 const draw=lens(web,scene,cam,mobile)
 const [tick]=await Promise.all([buildWorld(scene),sky])
 // Only foreground scenery between the camera and the player's own vehicle
 // fades. World collisions, shadows and the opponent's concealment remain.
 const focus={value:new T.Vector4(-100,-100,0,1)}
 const covered=new Set()
 scene.traverse(o=>{
  if(!o.isInstancedMesh||covered.has(o.material))return
  const mat=o.material,compile=mat.onBeforeCompile
  covered.add(mat)
  mat.onBeforeCompile=function(shader,renderer){
   compile.call(this,shader,renderer)
   shader.uniforms.focus=focus
   shader.fragmentShader='uniform vec4 focus;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
    #include <clipping_planes_fragment>
    if(gl_FragCoord.z<focus.z){
      float d=length((gl_FragCoord.xy-focus.xy)*vec2(1.,1.25))*focus.w;
      if(d<49. && fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.005837))))>smoothstep(30.,49.,d))discard;
    }
   `)
  }
 })
 const tanks=m.units.map((_,i)=>buildTank(i)),walls=m.walls.map(wall)
 for(const o of walls)o.position.y=height(o.position.x,o.position.z)-.65
 scene.add(...walls,...tanks.map(t=>t.root))
 const debris=new T.InstancedMesh(new T.BoxGeometry(),walls[0].material.clone(),480)
 debris.material.vertexColors=false;debris.count=0;debris.castShadow=debris.receiveShadow=true
 debris.frustumCulled=false;scene.add(debris)
 const debrisPose=new T.Object3D(),pieces=[]
 function fracture(o,n){
  for(let i=0;i<n&&pieces.length<480;i++){
   const r=Math.random,phi=r()*TAU,speed=9+r()*49,along=(r()-.5)*45
   const x=o.position.x+along*Math.cos(o.rotation.y),z=o.position.z-along*Math.sin(o.rotation.y)
   debris.setColorAt(pieces.length,new T.Color([0xab5d36,0x9d6445,0xcd8b68,0x904426][i%4]))
   pieces.push({x,y:o.position.y+8+r()*11,z,vx:Math.cos(phi)*speed,vy:16+r()*45,vz:Math.sin(phi)*speed,
    angle:phi,w:2+r()*5,h:1+r()*2.1,settled:false})
  }
  debris.count=pieces.length
  if(debris.instanceColor)debris.instanceColor.needsUpdate=true
 }
 function settle(dt){
  let moved=false
  for(let j=0;j<pieces.length;j++){
   const p=pieces[j]
   if(p.settled)continue
   moved=true;p.vy-=153*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt
   const base=height(p.x,p.z)+p.h*.45
   if(p.y<base){
    p.y=base;p.vy*=-.22;p.vx*=.48;p.vz*=.48
    if(p.vy<6)p.settled=true
   }
   debrisPose.position.set(p.x,p.y,p.z)
   debrisPose.scale.set(p.w,p.h,p.w*.63)
   debrisPose.rotation.set(p.settled?.06:p.y*.14,p.angle,p.settled?.1:p.y*.24)
   debrisPose.updateMatrix();debris.setMatrixAt(j,debrisPose.matrix)
  }
  if(moved)debris.instanceMatrix.needsUpdate=true
 }
 const flash=new T.PointLight(0xffac46,0,150,1.5);scene.add(flash)
 // Each imprint carries the tread's two shoes and the narrow connecting rib.
 const tread=document.createElement('canvas');tread.width=tread.height=64
 const ink=tread.getContext('2d')
 ink.fillStyle='#ffffff62';ink.fillRect(0,5,64,54)
 ink.fillStyle='#ffffffeb'
 for(const y of [7,36])ink.fillRect(9,y,42,21)
 ink.fillRect(22,1,11,62)
 const tracks=new T.InstancedMesh(new T.PlaneGeometry(5.6,8),new T.MeshBasicMaterial({
  map:new T.CanvasTexture(tread),color:0x301a09,transparent:true,opacity:.41,depthWrite:false,
  polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
 }),1024)
 tracks.count=0;tracks.frustumCulled=false;scene.add(tracks)
 const last=[null,null],lastAngle=[null,null]
 let tr=0,center,wide,high,scale,dpr,left,top,particles=[],shake=0,hurt=0,hit=0,alert=0,elapsed=0
 const sprite=document.createElement('canvas');sprite.width=sprite.height=96
 const pen=sprite.getContext('2d'),rad=pen.createRadialGradient(48,48,0,48,48,48)
 rad.addColorStop(0,'#fff');rad.addColorStop(.55,'#ffffffa0');rad.addColorStop(1,'#ffffff00')
 pen.fillStyle=rad;pen.fillRect(0,0,96,96)
 const alpha=new T.CanvasTexture(sprite)
 const contact=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
  map:alpha,color:0x160e08,transparent:true,opacity:.73,depthWrite:false,
  polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
 }),tanks.length+walls.length)
 contact.frustumCulled=false;scene.add(contact)
 const stains=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:0x231609,map:alpha,transparent:true,depthWrite:false,opacity:.81}),72)
 stains.count=0;stains.frustumCulled=false;scene.add(stains)
 const decal=new T.Matrix4().makeRotationX(-Math.PI/2)
 let marks=0
 function scorch(e){
  if(e.x>755&&e.x<857&&(e.y<119||e.y>169&&e.y<431||e.y>545&&e.y<772||e.y>838))return
  const d=e.type==='kill'?92:e.rocket?49:29
  const mat=floorMatrix(e.x,e.y/K,0,.48).multiply(decal).scale(new T.Vector3(d,d*.86,1))
  stains.setMatrixAt(marks++%72,mat);stains.count=Math.min(marks,72);stains.instanceMatrix.needsUpdate=true
 }
 let cx=793,cy=496
 function screen(p,h=0){
  const x=p.x-cx,z=(p.y-cy)/K
  return {x:cx+x*C-z*S,y:cy+pitch*(x*S+z*C)-slope*(h+height(p.x,p.y/K))}
 }
 function world(x,y){
  const u=x/scale-wide*.5,v=y/scale-high*.5
  let h=0,X,Z
  for(let k=0;k<3;k++){
   const f=(v+(19+h)*slope)/pitch
   X=cx+u*C+f*S;Z=cy/K-u*S+f*C;h=height(X,Z)
  }
  return {x:X,y:Z*K}
 }
 function orient(x,y,z,angle,k,zoom=1){
  const len=Math.sqrt(1-k*k)
  cam.position.set(x+len*Math.sin(angle)*1450,y+k*1450,z+len*Math.cos(angle)*1450)
  cam.lookAt(x,y,z)
  if(cam.zoom!==zoom){cam.zoom=zoom;cam.updateProjectionMatrix()}
 }
 const size=()=>{
  dpr=Math.min(devicePixelRatio||1,2.5,Math.sqrt(4900000/(innerWidth*innerHeight)))
  web.setPixelRatio(dpr);web.setSize(innerWidth,innerHeight,false)

  fx.width=Math.round(innerWidth*dpr);fx.height=Math.round(innerHeight*dpr)
  wide=clamp(425*innerWidth/innerHeight,720,910);high=Math.min(950,wide*innerHeight/innerWidth)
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
   const pos=screen(e,e.type==='fire'?19:10)
   const E={x:pos.x,y:pos.y,anchorX:e.x,anchorY:e.y}
   burst(E.x,E.y,e.type==='fire'?6:15,55*power,'smoke',e.a)
   burst(E.x,E.y,18*power,135*power,'spark',e.a)
   if(e.type==='kill')burst(E.x,E.y,16,97,'debris')
   particles.push({kind:'flash',x:E.x,y:E.y,life:.18,max:.18,r:power*(e.type==='fire'?17:30)})
   flash.position.set(e.x,27+height(e.x,e.y/K),e.y/K);flash.intensity=1000*power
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
 function render(m,i,dt,menu=false,aimDistance=152,orbit=null){
  const u=m.units[i],v=m.units[1-i]
  const oldX=cx,oldY=cy
  elapsed+=dt
  const target=menu?{x:650,y:441}:camera(u,wide*.7,high*.77)
  if(!center||menu||dist(center,target)>260||dt===0)center=target
  else for(const k of ['x','y'])center[k]+=(target[k]-center[k])*(1-Math.exp(-dt*7))
  cx=center.x+(Math.random()-.5)*shake
  cy=center.y+(Math.random()-.5)*shake
  if(!menu){
   const dx=u.x-cx,dz=(u.y-cy)/K
   const side=clamp(dx*C-dz*S,-wide*.29,wide*.29)
   const depth=clamp(dx*S+dz*C,-high*.23/pitch,high*.26/pitch)
   cx=u.x-side*C-depth*S;cy=u.y-K*(-side*S+depth*C)
  }
  left=cx-wide/2;top=cy-high/2
  if(orbit)orient(orbit.x,18,orbit.z,orbit.angle,orbit.k,wide/orbit.width)
  else orient(cx,0,cy/K,yaw,menu?.59:pitch,menu?.97:1)
  const dx=cx-oldX,dz=(cy-oldY)/K
  for(const p of particles){p.x+=dx-dx*C+dz*S;p.y+=dz*K-pitch*(dx*S+dz*C)}
  flash.intensity*=Math.exp(-dt*20);shake*=Math.exp(-dt*15)
  tanks.forEach(({root,turret,gun,animate},j)=>{
   const t=m.units[j]
   if(!menu&&!t.dead){
    const turn=lastAngle[j]===null?0:delta(t.a-lastAngle[j])
    if(Math.abs(t.v)>.1||turn)animate(t.v*dt,turn)
    lastAngle[j]=t.a
   }else lastAngle[j]=null
   root.visible=!t.dead
   root.matrixAutoUpdate=false;root.matrix.copy(floorMatrix(t.x,t.y/K,t.a,.2));root.matrixWorldNeedsUpdate=true
   turret.rotation.y=t.a-t.gun;gun.position.x=-t.recoil*20
   if(!menu&&root.visible&&(!last[j]||dist(last[j],t)>5.5)){
    last[j]={x:t.x,y:t.y}
    for(const z of [-15,15]){
     const p=offset(t,t.a+Math.PI/2,z)
     tracks.setMatrixAt(tr++%1024,floorMatrix(p.x,p.y/K,t.a,.56).multiply(decal))
    }
    tracks.count=Math.min(1024,tr);tracks.instanceMatrix.needsUpdate=true
    if(Math.abs(t.v)>15){const p=screen(offset(t,t.a,-Math.sign(t.v)*28));burst(p.x,p.y,2,17,'dust',t.a+yaw+Math.PI)}
   }
  })
  walls.forEach((o,j)=>{
   const hp=m.walls[j].hp
   if(!menu&&o.visible&&(hp===0||hp===1&&o.scale.y===1))fracture(o,hp?10:26)
   o.visible=hp>0;o.scale.y=hp===1?.54:1
  })
  let n=0
  for(const t of m.units)if(!t.dead)contact.setMatrixAt(n++,floorMatrix(t.x,t.y/K,t.a,1.02).multiply(decal).scale(new T.Vector3(87,60,1)))
  for(const o of walls)if(o.visible)contact.setMatrixAt(n++,floorMatrix(o.position.x,o.position.z,-o.rotation.y,.91).multiply(decal).scale(new T.Vector3(99,38,1)))
  contact.count=n;contact.instanceMatrix.needsUpdate=true
  settle(dt)
  const pos=screen(u,13)
  const deep=1450-slope*((u.x-cx)*S+(u.y-cy)*C/K)-pitch*height(u.x,u.y/K)
  focus.value.set((pos.x-left)*scale*dpr,(top+high-pos.y)*scale*dpr,menu||u.dead?0:(deep-1)/2999,1/(scale*dpr))
  tick(elapsed,cam,sun)
  draw(menu)
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,fx.width,fx.height)
  const s=dpr*scale
  g.setTransform(s,0,0,s,-left*s,-top*s)
  g.lineCap='round'
  if(menu)return
  function line(x,y,x2,y2,color,w){g.strokeStyle=color;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke()}
  for(const t of m.units)if(!t.dead){
   const {x,y}=screen(t,53)
   const c=t===u?'#68f5f0':'#ff6853'
   if(t!==u||t.shield){
    line(x-17,y,x+17,y,'#161511c9',5);line(x-17,y,x-17+t.hp*.34,y,c,3)
   }
   if(t===u){line(x-5,y-7,x,y-3,c,2.4);line(x+5,y-7,x,y-3,c,2.4)}
  }
  if(!u.dead){
   const a=screen(offset(u,u.gun,54),19),b=screen(offset(u,u.gun,clamp(aimDistance,68,370)),19)
   g.setLineDash([4,8]);line(a.x,a.y,b.x,b.y,'#ffedb799',1.15);g.setLineDash([])
   const color=hit>0?'#ff6550':u.cd>0?'#e3d8bd':'#fff1b5'
   g.save();g.translate(b.x,b.y);g.shadowBlur=4;g.shadowColor='#181612'
   for(let j=0;j<4;j++){g.rotate(TAU/4);line(6,0,12,0,color,2.3)}
   g.fillStyle=color;g.fillRect(-1.6,-1.6,3.2,3.2);g.restore()
  }
  for(const shot of m.shots){
   const b={...shot,...screen(shot,19)},p=screen(offset(shot,b.a,b.rocket?-26:-14),19)
   line(p.x,p.y,b.x,b.y,b.rocket?'#ffac4a':'#fff4be',2.5)
   glow(b.x,b.y,b.rocket?13:8,'#ffb138')
   if(b.rocket&&dt)burst(p.x,p.y,2,7,'smoke')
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
  const enemy=screen(v,14)
  if(!v.dead&&!u.dead&&(alert>0||m.t<4)&&(enemy.x<left||enemy.x>left+wide||enemy.y<top||enemy.y>top+high)){
   const a=Math.atan2(enemy.y-cy,enemy.x-cx),d=Math.min((wide*.5-48)/Math.abs(Math.cos(a)),(high*.5-64)/Math.abs(Math.sin(a)))
   g.save();g.translate(cx+d*Math.cos(a),cy+d*Math.sin(a));g.rotate(a)
   line(-6,-8,1,0,'#ff6c4f',4);line(-6,8,1,0,'#ff6c4f',4);g.restore()
  }
 }
 return {render,event,point:world,
 direction(x,y){
  const theta=Math.atan2(y/pitch,x)-yaw,l=Math.min(1,Math.hypot(x,y))
  return {x:l*Math.cos(theta),y:l*Math.sin(theta),theta}
 },
 reset(){center=null;last.fill(null);lastAngle.fill(null);stains.count=marks=tracks.count=tr=0;debris.count=pieces.length=0;particles=[];hurt=hit=shake=alert=0}}
}
