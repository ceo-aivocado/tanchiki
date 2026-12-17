import * as T from '../vendor/three.module.js'
import {landscape,loadArt,enamel} from './grove-land.mjs?v=4'

const size=74, depth=size*Math.sin(Math.PI*57/180), X=x=>836+x*size,Y=z=>470.5+z*depth
const $=id=>document.getElementById(id)
function interfaceSetup(){
 document.title='Танчики · Солнечная роща'
 const css=document.createElement('link')
 css.rel='stylesheet';css.href=new URL('grove-play.css?v=4',import.meta.url).href
 document.head.append(css)
 document.querySelector('header strong').textContent='ТАНЧИКИ'
 $('map').prepend(new Option('Солнечная роща','grove'))
 $('experiment').querySelector('[value=legacy]').textContent='Классический бой'
 const row=document.createElement('label')
 row.id='skillRow'
 row.innerHTML='<span>Соперник</span><select id="difficulty" aria-label="Сложность соперника"><option value="relaxed">Спокойный</option><option value="normal">Опытный</option><option value="veteran">Ветеран</option></select>'
 $('experimentInfo').before(row)
 const card=$('overlay').firstElementChild
 const quick=document.createElement('div')
 quick.id='quickKeys'
 quick.textContent='WASD — движение · Клик — выстрел · G — смена снаряда'
 card.insertBefore(quick,$('play'))
 const rules=document.createElement('details'), log=document.createElement('details')
 rules.innerHTML='<summary>Управление и правила</summary>'
 log.innerHTML='<summary>Журнал боёв и настройки теста</summary>'
 rules.append($('instructions'))
 log.append($('seed').parentElement,...['exportRuns','clearRuns','storageStatus','exportPreview'].map($))
 const feedback=document.createElement('details')
 feedback.innerHTML='<summary>Оценить бой и сравнить режимы</summary>'
 feedback.append($('results'))
 const totals=document.createElement('section')
 totals.id='matchTotals'
 $('message').after(totals)
 card.append($('play'),feedback,rules,log)
 $('instructions').children[1].textContent=$('instructions').children[1].textContent.replace('«Лабиринт» или прежние','«Солнечную рощу», «Лабиринт» или')
 $('help').addEventListener('click',()=>{rules.open=true;rules.scrollIntoView({block:'nearest'})})
 $('play').addEventListener('click',()=>{rules.open=log.open=feedback.open=false;$('overlay').scrollTop=0})
 $('play').disabled=true
 $('play').textContent='Загружаем карту…'
 return (m,run)=>{
  const finished=m.status==='finished'
  feedback.hidden=!finished
  rules.hidden=finished
  totals.hidden=!finished
  if(finished){
   const elapsed=Math.floor(m.time)
   const time=Math.floor(elapsed/60)+':'+String(elapsed%60).padStart(2,'0')
   const dmg=m.cfg.baseHP-m.bases[1].hp
   const loss=m.cfg.baseHP-m.bases[0].hp
   totals.replaceChildren()
   for(const [label,value] of [['Время',time],['Урон по базам',dmg+' / '+loss],['Попадания',run?.summary.hits[0]??0]]){
    const cell=document.createElement('div'),num=document.createElement('strong')
    num.textContent=value;cell.append(num,label);totals.append(cell)
   }
   $('title').textContent=m.winner===null?'Ничья':m.bot?(m.winner===0?'Победа!':'База потеряна'):m.winner===0?'Победа бирюзовых':'Победа розовых'
   $('message').textContent='Слева урон бирюзовых, справа — розовых. Попадания посчитаны для бирюзовой команды.'
   $('play').textContent='Ещё один бой'
  }
  row.hidden=!m.bot||m.map!=='grove'||m.experiment!=='legacy'
  quick.hidden=m.version!=='0.3'||m.status==='finished'
  quick.textContent=matchMedia('(pointer:coarse)').matches?'Слева двигайся, справа потяни «Огонь» и отпусти для выстрела.':'WASD — движение · Клик — выстрел · G — смена снаряда'
  card.querySelector('.eyebrow').textContent=$('map').selectedOptions[0]?.textContent||'Танчики'
  if(m.status==='intro'){
   $('title').textContent='Защити базу'
   $('message').textContent=m.bot?'Ты за бирюзовых. Уничтожь розовую базу вместе с двумя помощниками.':'Два игрока за одной клавиатурой. Побеждает тот, кто разрушит базу соперника.'
  }
  if(m.experiment==='legacy')$('experimentInfo').textContent=m.map==='grove'?'Кирпичи и кусты можно разбить. В ящиках спрятаны бонусы.':m.map==='maze'?'Разбивай стены и открывай короткие пути.':'Два маршрута для атаки и обороны.'
 }
}
// Preserve the silhouette while letting the nearer leaves partially cover it.
function underCanopy(material,terrain){
 if(material.userData.groveDepth)return
 material.userData.groveDepth=true
 const paint=material.onBeforeCompile
 material.onBeforeCompile=(shader,renderer)=>{
  paint.call(material,shader,renderer)
  shader.uniforms.groveDepth={value:terrain.rt.depthTexture}
  shader.uniforms.groveColor={value:terrain.rt.texture}
  shader.uniforms.groveSize={value:terrain.resolution}
  shader.fragmentShader='uniform sampler2D groveDepth, groveColor; uniform vec2 groveSize;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec2 screenPos=gl_FragCoord.xy/groveSize;
   float under=smoothstep(.0006,.004,gl_FragCoord.z-texture2D(groveDepth,screenPos).r);
   outgoingLight=mix(outgoingLight,texture2D(groveColor,screenPos).rgb,.48*under);
   #include <opaque_fragment>`)
 }
}
function equip(units,views,file,terrain){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=64
 const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(32,32,5,32,32,32)
 g.addColorStop(0,'#142217d0');g.addColorStop(.6,'#162112a0');g.addColorStop(1,'#16211200')
 ctx.fillStyle=g;ctx.fillRect(0,0,64,64)
 const contact=new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false})
 const foot=new T.PlaneGeometry(1.46,1.64),pivot=new T.CylinderGeometry(.195,.195,.07,20)
 for(const u of units){
  const v=views.get(u.id),k=1.05
  for(const strip of [v.hp,v.hpBack]){
   strip.castShadow=strip.receiveShadow=false
   strip.material=new T.MeshBasicMaterial({color:strip===v.hpBack?0x092a27:u.team?0xff7297:0x4af4e5})
   strip.position.z=-.085
  }
  v.body.clear();v.turret.clear()
  const shade=new T.Mesh(foot,contact)
  shade.rotation.x=-Math.PI/2;shade.position.y=.012;v.body.add(shade)
  const cap=new T.Mesh(pivot,new T.MeshStandardMaterial({color:u.team?0x97183c:0x086669}))
  cap.position.y=.37;v.body.add(cap)
  for(const part of ['lower','upper']){
   const group=new T.Group()
   group.rotation.y=Math.PI/2;group.scale.setScalar(k);group.position.set(0,k*.288,k*.095)
   file.scene.traverse(m=>{
    if(!m.isMesh||!m.name.startsWith(part))return
    const obj=m.clone();obj.material=enamel(m.material,!!u.team);underCanopy(obj.material,terrain)
    obj.castShadow=obj.receiveShadow=true;group.add(obj)
   })
   if(!group.children.length)throw Error('Не найдена часть модели '+part)
   ;(part==='lower'?v.body:v.turret).add(group)
  }
 }
}
function dressBases(views,kit){
 // One instance batch per fort. Both teams use the same proportions.
 const basalt=0x34464a,brass=0xf1b551
 const stone=[0x9f9298,0xb8a6a4,0x90848a,0xb6a399]
 const metal=new T.MeshStandardMaterial({roughness:.59,metalness:.08,flatShading:true,vertexColors:true})
 const shape=new T.Shape()
 for(let i=0;i<10;i++){
  const a=Math.PI/2+i*Math.PI/5,r=i%2?.152:.325
  shape[i?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r)
 }
 shape.closePath()
 const crest=new T.ExtrudeGeometry(shape,{depth:.036,bevelThickness:.018,bevelSize:.014,bevelSegments:1})
 const coin=new T.CylinderGeometry(.452,.495,.142,12),rim=new T.CylinderGeometry(.396,.422,.074,12)
 const trims=new T.MeshStandardMaterial({color:brass,roughness:.41,metalness:.15})
 for(const [team,{g,shield}] of views.entries()){
  g.clear();g.add(shield)
  const enamel=team?0xd82b58:0x0eb7bd,trim=team?0xff6483:0x34e7df
  const stack=[],p=new T.Object3D()
  function block(color,x,h,z,w,t,d,yaw=0){
   p.position.set(x,h,z);p.scale.set(w,t,d);p.rotation.set(0,yaw,0);p.updateMatrix()
   stack.push([p.matrix.clone(),new T.Color(color)])
  }
  block(0x433839,0,.196,0,1.64,.38,1.64)
  block(basalt,0,.455,0,1.51,.27,1.51)
  block(enamel,0,.636,0,1.42,.21,1.42)
  for(let side=0;side<4;side++){
   const a=Math.PI*.5*side,x=Math.cos(a),z=Math.sin(a)
   function face(c,u,h,v,w,t,d){block(c,x*u-z*v,h,z*u+x*v,w,t,d,-a)}
   for(let i=-2;i<=2;i++)face(stone[(side+i+2)%4],i*.34,.21,.742,.321,.34,.244)
   face(basalt,0,.395,.733,.8,.064,.203)
   for(let i=-2;i<=2;i++)face(i===0?brass:stone[(side+i+2)%4],i*.143,.468,.732,.13,.135,.22)
   face(basalt,0,.6,.677,.706,.105,.166)
   face(trim,0,.674,.688,.69,.068,.145)
   face(basalt,.58,.53,.58,.465,.64,.465)
   face(enamel,.58,.70,.58,.431,.414,.431)
   face(trim,.58,.894,.58,.46,.08,.46)
   face(basalt,.58,.949,.58,.353,.062,.353)
   face(brass,.58,.99,.58,.215,.057,.215)
   face(0xffecad,.58,1.025,.58,.14,.032,.14)
  }
  const masonry=new T.InstancedMesh(kit.wood,metal,stack.length)
  stack.forEach(([m,c],i)=>{masonry.setMatrixAt(i,m);masonry.setColorAt(i,c)})
  masonry.receiveShadow=true;g.add(masonry)
  const disk=new T.Mesh(coin,trims);disk.position.y=.77
  const field=new T.Mesh(rim,new T.MeshStandardMaterial({color:team?0x832038:0x14616c}));field.position.y=.868
  const star=new T.Mesh(crest,new T.MeshStandardMaterial({color:0xffe792,emissive:0x563315,roughness:.52}))
  star.rotation.x=-Math.PI/2;star.position.y=.935
  g.add(disk,field,star)
 }
}
function garden(scene,renderer,trees,mapRoad,camera,baseViews,outpostViews,terrain){
 const world=new T.Group(),props=new T.Group()
 world.scale.setScalar(1/size);world.add(props);scene.add(world)
 const kit=landscape(renderer,world,trees,true)
 const bake=terrainPass(scene,renderer,camera,world,terrain)
 // Match the chamfers and warm edge light of the environment on towers and bases.
 function bevel(obj){
  if(obj.isMesh&&['BoxGeometry','ExtrudeGeometry'].includes(obj.geometry.type)&&obj.scale.x>.07){
   obj.geometry=kit.wood
   obj.material=obj.material.clone()
   obj.material.vertexColors=true
  }
 }
 dressBases(baseViews,kit)
 for(const v of outpostViews.values()){
  v.root.traverse(bevel)
  v.hp.castShadow=v.hp.receiveShadow=false
  const hatch=new T.Mesh(new T.CylinderGeometry(.186,.21,.11,10),new T.MeshStandardMaterial({color:0x344746,roughness:.56}))
  hatch.position.set(0,.923,-.046);v.turret.add(hatch)
 }
 const {plant,berries,flowers,tuft,verge,hedge,border,stone,pond,wall,crate,pick,rnd,r}=kit
 let lastKey,previous,revision
 const masonryState=new Map()
 function perimeter(){
  for(const s of [-1,1]){
   for(let i=-11;i<=11;i++){
    const x=X(i),z=Y(6.63*s)
    border(x,z+rnd(-5,5),rnd(74,91),rnd(70,85),rnd(45,75))
    if(i%3===0||i%4===0)plant(pick([0,1,2]),x+rnd(-27,25),z+s*24,s>0?.89:1.12,rnd(-.6,.6),18)
    const inside=Y(s*5.94)
    if(i%3===1||i%3===-2)berries(x,inside,.87)
    if(i%4===0)flowers(x+29,inside,4,.96)
    for(let j=0;j<5;j++)tuft(x+rnd(-29,29),inside+rnd(-6,9),rnd(.54,1.26))
   }
   for(let j=-6;j<=6;j++){
    const x=X(s*10.6),z=Y(j)
    border(x+rnd(-4,5),z,84,78,rnd(57,87))
    if(j%2===0)plant(pick([0,1,2]),x+s*15,z+rnd(-14,19),1.18,rnd(-.7,.7),22)
    if(j%3===0)berries(X(s*10),z,.89)
    if(j%3===1)flowers(X(s*9.79),z,5)
    verge(x,z,47,27,12)
   }
   for(let j=-6;j<=6;j++)plant(pick([0,1,2]),X(j*1.7),Y(s*7.51),rnd(1.16,1.45),rnd(-.7,.65))
   for(let j=-3;j<=3;j++)hedge(X(s*11.7),Y(j*2.1),99,126)
   for(let j=-6;j<=6;j++){
    for(let col=0;col<2;col++)plant(pick([0,1,2]),X(s*(12.8+col*1.16)),Y(j*1.18)+rnd(-13,13),rnd(1.4,1.81),rnd(-1,1))
   }
  }
 }
 function build(m){
  for(const obj of [...props.children]){
   if(obj.isInstancedMesh)obj.dispose()
   else {obj.geometry.dispose();obj.material.dispose()}
   props.remove(obj)
  }
  kit.reset()
  masonryState.clear()
  kit.turf((i,j,px,py)=>{
   const x=Math.round((px-836)/size),z=Math.round((py-470.5)/depth)
   if(Math.abs(x)>9||Math.abs(z)>5)return false
   if(m.map==='grove')return Math.abs(z)===4&&Math.abs(x)<=7||Math.abs(x)===7&&Math.abs(z)<4||Math.abs(z)===1&&Math.abs(x)>2&&Math.abs(x)<7||Math.abs(x)===3&&Math.abs(z)<4
   if(m.experiment==='combined'&&m.map!=='study-lanes-v1')return mapRoad(x,z,m.map)&&Math.abs(z)<5
   return m.map==='maze'?Math.abs(x)===7||Math.abs(z)===3||z===0:Math.abs(z)===3||Math.abs(x)===7
  },size,depth,836-12.5*size,470.5-8.5*depth)
  perimeter()
  let water=0
  for(const w of m.walls){
   const x=X(w.x),y=Y(w.z),a=w.w*size,b=w.d*depth
   if(Number.isFinite(w.hp))kit.own(w.id)
   switch(w.kind){
    case 'pond':pond(x,y,a-10,b-10,water++,props);break
    case 'tree':plant(pick([0,1,2]),x,y,rnd(1.06,1.22),rnd(-.6,.6));flowers(x-23,y+17,3,.9);berries(x+20,y+17,.64);break
    case 'hedge':hedge(x,y,a,b);break
    case 'crate':crate(x,y);break
    case 'brick':{
     const adjacent=(dx,dz)=>m.walls.some(o=>o.kind==='brick'&&o.x===w.x+dx&&o.z===w.z+dz)
     const left=adjacent(-1,0),right=adjacent(1,0),up=adjacent(0,-1),down=adjacent(0,1)
     const vertical=(up||down)&&!left&&!right
     // Bridge only the cosmetic gap between neighbouring collision tiles.
     const width=a+(left+right)*2, height=b+(up+down)*1.7
     wall(x+right-left,y+(down-up)*.85,vertical?height:width,vertical,vertical?width:height,true)
     masonryState.set(w.id,{full:w.hp,stage:-1})
     break
    }
    default:
     if(!Number.isFinite(w.hp))stone(x,y,a,b)
     else if(w.id.startsWith('shed')){crate(x-18,y);crate(x+19,y-5)}
     else if(w.id.startsWith('study-cover')){
      wall(x,y,b,true,a*.6)
      hedge(x,y,a*.8,b*.84)
     }else if(w.id.startsWith('abc-')&&w.d>=2){
      wall(x,y,b,true,a)
      for(const side of [-1,1])plant(pick([0,1,2]),x,y+side*b*.31,.68,rnd(-.3,.4),38)
     }else if(w.id.startsWith('abc-crossroads')&&w.w>1){
      wall(x,y,b,true,a*.6);hedge(x,y,a*.94,b*.94)
     }else if(w.d>w.w)wall(x,y,b,true,a)
     else wall(x,y,a,false,b)
   }
   kit.own(null)
   if(r()<.3)flowers(x+a*.51,y+b*.48,3,.82)
  }
  for(const s of [-1,1]){
   kit.shade(X(s*8.9),Y(0),113,91,.87)
   verge(X(s*8.9),Y(0),67,53,42)
   for(const sign of [-1,1]){
    flowers(X(s*9.62),Y(sign*.91),4,.87)
    tuft(X(s*9.37),Y(sign*.94),1.54)
   }
   if(m.map==='grove'){
    for(const [i,j] of [[-4,3.5],[4.3,-4.3],[7.6,-2.1],[-2.8,-4.86],[8.6,4.45]]){
     berries(X(i*s),Y(j*s),.65)
     flowers(X(i*s)+27,Y(j*s)+7,4,.87)
    }
   }
   if(m.map!=='grove'){
    for(const x of [-7,-4,3,7])plant(pick([0,1,2]),X(x),Y(s*6.26),.92)
    for(let n=0;n<30;n++){
     const x=X(rnd(-9,9)),y=Y(rnd(3.6,5.95)*s)
     tuft(x,y,1.2)
     if(n%6===0)flowers(x,y,4)
    }
    for(const z of [-4,4]){
     hedge(X(s*10.31),Y(z),63,126)
     plant(pick([0,1,2]),X(s*9.3),Y(z*1.51),.87)
    }
    for(const i of [-5,-2,2,5])flowers(X(i),Y(5.42*s),4)
   }
  }
  // Uneven grass islands along exposed seams. Keep the routes and ponds clear.
  for(let i=0;i<160;i++){
   const x=rnd(-9.7,9.7),z=rnd(-5.8,5.8)
   if(m.walls.some(w=>Math.abs(x-w.x)<w.w/2+.18&&Math.abs(z-w.z)<w.d/2+.18))continue
   const s=rnd(.4,.82)
   for(let j=0;j<3;j++)tuft(X(x)+rnd(-9,9),Y(z)+rnd(-4,4),s,pick([kit.mid,kit.lime]))
  }
  kit.commit(props)
  kit.groundTexture.needsUpdate=true
 }
 kit.commit()
 return m=>{
  const key=m.map+'|'+m.version
  if(key!==lastKey){build(m);lastKey=key;previous=null}
  const changed=previous!==m||revision!==m.navRevision
  if(changed){
   for(const w of m.walls)kit.visibility(w.id,w.hp>0)
   previous=m;revision=m.navRevision
  }
  // Damage short of destruction does not invalidate the navigation graph.
  let chipped=false
  if(masonryState.size)for(const w of m.walls){
   const state=masonryState.get(w.id)
   if(!state)continue
   const stage=w.hp<=0?0:w.hp<state.full?1:2
   if(stage===state.stage)continue
   kit.visibility(w.id+':cap',stage===2)
   kit.visibility(w.id+':scar',stage===1)
   state.stage=stage
   chipped=true
  }
  bake(m,changed||chipped)
 }
}
export async function mount({scene,scenery,renderer,sun,match,unitViews,baseViews,mapRoad,camera,outpostViews}){
 const card=interfaceSetup()
 const [trees,tank]=await loadArt(true)
 scenery.visible=false
 renderer.toneMapping=T.NoToneMapping
 renderer.setPixelRatio(Math.min(devicePixelRatio,innerWidth<950?1.5:1.25))
 const sky=scene.children.find(o=>o.isHemisphereLight)
 sky.color.set(0xccdcff);sky.groundColor.set(0xb9a295);sky.intensity=1.33
 sun.color.set(0xffe0aa);sun.intensity=3.56;sun.position.set(10,18,-15)
 Object.assign(sun.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:.1,far:65})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.bias=-.0001;sun.shadow.normalBias=.008
 sun.shadow.mapSize.setScalar(innerWidth<950?1536:2048)
 const fill=new T.DirectionalLight(0xffeed7,.37)
 fill.position.set(-2,4,3);scene.add(fill)
 const terrain={rt:new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)}),resolution:new T.Vector2()}
 equip(match.units,unitViews,tank,terrain)
 const mapUpdate=garden(scene,renderer,trees,mapRoad,camera,baseViews,outpostViews,terrain)
 const {update,hud}=battleFeedback(scene,camera,unitViews)
 return {update(m,events){mapUpdate(m);update(m,events)},hud,card,lightShot,burst}
}

// Cache the fixed camera's terrain colour AND depth. Rebuild it only on resize,
// map change or destruction. Live units, projectiles and indicators still use depth testing.
function terrainPass(scene,renderer,camera,world,{rt,resolution}){
 rt.texture.colorSpace=T.SRGBColorSpace
 const actors=Array.from({length:6},()=>new T.Vector3())
 const mat=new T.ShaderMaterial({
  uniforms:{land:{value:rt.texture},heights:{value:rt.depthTexture},actors:{value:actors},extent:{value:new T.Vector2()}},
  depthFunc:T.AlwaysDepth,
  vertexShader:`varying vec2 vUv;
   void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`uniform sampler2D land, heights;
   uniform vec3 actors[6];uniform vec2 extent;varying vec2 vUv;
   void main(){
    float z=texture2D(heights,vUv).r;
    vec3 color=texture2D(land,vUv).rgb;
    for(int i=0;i<6;i++){
     vec2 delta=(vUv-actors[i].xy)*extent;
     float r=actors[i].z;
     float nearUnit=1.-smoothstep(.62*r,r,length(delta));
     z+=.013*nearUnit;
     vec2 shadow=(delta+vec2(.19,.32)*r)/r;
     color*=1.-.32*(1.-smoothstep(.36,1.13,length(shadow)));
    }
    gl_FragDepth=min(z,1.);
    gl_FragColor=vec4(color,1.);
    #include <colorspace_fragment>
   }`
 })
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat)
 quad.frustumCulled=false;quad.renderOrder=-1000
 scene.add(quad)
 scene.background=new T.Color(0x203f31)
 scene.children.filter(o=>o.isLight).forEach(light=>light.layers.enable(1))
 renderer.shadowMap.autoUpdate=false
 let invalid=true
 renderer.domElement.addEventListener('webglcontextrestored',()=>{invalid=true})
 return (match,changed)=>{
  renderer.getDrawingBufferSize(resolution)
  const multiplier=Math.min(1.3,2400/resolution.x,1600/resolution.y)
  const w=Math.max(1,Math.round(resolution.x*multiplier)),h=Math.max(1,Math.round(resolution.y*multiplier))
  if(invalid||changed||rt.width!==w||rt.height!==h){
   rt.setSize(w,h)
   world.traverse(obj=>obj.layers.set(1))
   const old=camera.layers.mask
   camera.layers.set(1)
   try{
    renderer.shadowMap.needsUpdate=true
    renderer.setRenderTarget(rt);renderer.render(scene,camera)
   }finally{
    renderer.setRenderTarget(null);camera.layers.mask=old
   }
   mat.uniforms.extent.value.set(camera.right-camera.left,camera.top-camera.bottom)
   invalid=false
  }
  match.units.forEach((u,i)=>{
   const p=actors[i]
   p.set(u.x,.19,u.z).project(camera)
   p.set(u.hp>0?.5+p.x*.5:-2,.5+p.y*.5,u.kind==='tank'?.64:.43)
  })
 }
}

// A shared additive halo keeps fast moving shots legible against light grass.
const glows=new Map()
function glow(tint,diameter){
 if(!glows.has(tint)){
  const c=document.createElement('canvas');c.width=c.height=64
  const ctx=c.getContext('2d'),r=ctx.createRadialGradient(32,32,0,32,32,32)
  for(const [d,a] of [[0,1],[.18,.88],[.42,.35],[.7,.12],[1,0]])r.addColorStop(d,'rgba(255,255,255,'+a+')')
  ctx.fillStyle=r;ctx.fillRect(0,0,64,64)
  glows.set(tint,new T.SpriteMaterial({map:new T.CanvasTexture(c),color:tint,blending:T.AdditiveBlending,transparent:true,depthWrite:false}))
 }
 const sprite=new T.Sprite(glows.get(tint));sprite.scale.setScalar(diameter);return sprite
}
function lightShot(obj,team){
 const jet=obj.userData.flame
 const haze=glow(jet?0xff9824:team?0xff632a:0x1eebff,jet?.63:.51)
 if(jet)haze.position.z=-.32
 else{
  const core=glow(0xfff8d2,.25)
  core.position.y=.08;obj.add(core)
 }
 obj.add(haze)
}
function burst(obj){
 const flash=glow(0xff8e1b,4.1)
 flash.position.y=.48
 obj.add(flash)
}

// Pool the short-lived fragments, track marks and hit labels. No simulation
// randomness is consumed by effects, so a recorded seed plays the same round.
function battleFeedback(scene,camera,views){
 const particles=new T.InstancedMesh(new T.DodecahedronGeometry(.5),new T.MeshStandardMaterial({flatShading:true}),120)
 const tracks=new T.InstancedMesh(new T.PlaneGeometry(.14,.07),new T.MeshBasicMaterial({color:0x342913,transparent:true,opacity:.23,depthWrite:false}),256)
 const dummy=new T.Object3D(),scratch=new T.Vector3(),viewport=$('viewport')
 for(const pool of [particles,tracks]){
  pool.count=0;pool.frustumCulled=false;pool.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(pool)
 }
 const labels=Array.from({length:12},()=>{
  const node=document.createElement('b');node.className='damageNumber';node.hidden=true
  viewport.append(node);return {node,until:-1}
 })
 // The flare is a child of the rotating turret, exactly at the GLB bore.
 const barrel=new T.Group()
 barrel.name='barrel-cue'
 barrel.position.set(0,.46,.625)
 const ember=glow(0xff771d,1),spark=glow(0xffef91,.45)
 barrel.add(ember,spark);barrel.visible=false
 views.get('1-0').turret.add(barrel)
 let current,fragments=[],prints=[],cursor=0
 const lastTrack=new Map(),attacked=[0,0],kick=new Map(),hurt=new Map()
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const focus=document.createElement('div');focus.id='groveSignal';focus.hidden=true;viewport.append(focus)
 const mat=new T.MeshBasicMaterial({color:0xe2ff8e,transparent:true,opacity:.98,depthTest:false})
 const pointer=new T.Mesh(new T.ConeGeometry(.108,.155,4),mat)
 pointer.rotation.z=Math.PI;pointer.renderOrder=6;scene.add(pointer)
 function update(m,events){
  if(current!==m){
   current=m;fragments=[];prints=[];lastTrack.clear();kick.clear();hurt.clear()
   attacked.fill(0);cursor=0
   for(const item of labels)item.until=-1
  }
  const now=m.time,live=m.status==='playing'||m.status==='paused'
  for(const e of events){
   if(e.type==='fire')kick.set(e.id,now)
   if(e.type==='baseDamage')attacked[1-e.attacker.team]=now+2
   if(e.type==='hit'&&e.appliedDamage){
    hurt.set(e.target,now)
    const item=labels[cursor++%labels.length]
    Object.assign(item,{x:e.x,z:e.z,until:now+.74})
    item.node.textContent='−'+e.appliedDamage
    item.node.style.color=e.team?'#fff8c1':'#ffb793'
   }
   if(!reduced&&['destroy','death','impact','hit'].includes(e.type)){
    const kind=e.type==='destroy'?m.walls.find(w=>w.id===e.id)?.kind:null
    const colors=kind==='hedge'?[0xa6d342,0x4d8b32,0x96ba36]:kind==='crate'?[0xaa5e31,0xffc074,0x733b20]:e.type==='destroy'?[0xb04c31,0xf9975f,0xd16845]:[0xffce4a,0xff9b1a,0xffed99]
    const n=e.type==='destroy'?17:e.type==='death'?13:6
    for(let j=0;j<n;j++){
     const a=j*2.399+now,speed=.65+((j*7)%11)*.15
     fragments.push({x:e.x,z:e.z,t:now,vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,vy:1.45+(j%5)*.51,size:(n>10?.13:.064)*(1+.21*(j%3)),color:new T.Color(colors[j%3])})
    }
   }
  }
  for(const item of labels){
   const life=item.until-now
   item.node.hidden=!live||life<=0
   if(item.node.hidden)continue
   scratch.set(item.x,1.08+(reduced?0:(.74-life)*1.52),item.z).project(camera)
   item.node.style.left=(50+50*scratch.x)+'%';item.node.style.top=(50-50*scratch.y)+'%'
   item.node.style.opacity=Math.min(1,life*4)
  }
  for(const u of m.units){
   const view=views.get(u.id)
   const recoil=Math.max(0,1-(now-(kick.get(u.id)??-1))/.17)
   const hit=Math.max(0,1-(now-(hurt.get(u.id)??-1))/.18)
   view.turret.position.set(-Math.sin(u.turret)*.071*recoil,hit*.05,-Math.cos(u.turret)*.071*recoil)
   view.body.rotation.z=reduced?0:hit*.072
   if(!live||!u.hp||u.kind!=='tank')continue
   const pos=lastTrack.get(u.id)
   if(pos&&Math.hypot(u.x-pos.x,u.z-pos.z)<.13)continue
   lastTrack.set(u.id,{x:u.x,z:u.z})
   for(const sign of [-1,1])prints.push({x:u.x+sign*.31*Math.cos(u.yaw),z:u.z-sign*.31*Math.sin(u.yaw),yaw:u.yaw,time:now})
  }
  prints=prints.filter(p=>now-p.time<2.5).slice(-256)
  tracks.count=prints.length
  prints.forEach((p,i)=>{
   dummy.position.set(p.x,.014,p.z);dummy.rotation.set(-Math.PI/2,p.yaw,0,'YXZ')
   dummy.scale.setScalar(Math.min(1,(2.5-now+p.time)*1.6));dummy.updateMatrix();tracks.setMatrixAt(i,dummy.matrix)
  })
  tracks.instanceMatrix.needsUpdate=true
  fragments=fragments.filter(p=>now-p.t<.82).slice(-120)
  particles.count=fragments.length
  fragments.forEach((p,i)=>{
   const t=now-p.t
   dummy.position.set(p.x+p.vx*t,Math.max(.06,.44+t*(p.vy-5.8*t)),p.z+p.vz*t)
   dummy.rotation.set(i+6*t,i*1.6+t*8,3*t)
   const k=p.size*Math.min(1,(.82-t)*4)
   dummy.scale.set(k*1.44,k,k*.87);dummy.updateMatrix()
   particles.setMatrixAt(i,dummy.matrix);particles.setColorAt(i,p.color)
  })
  particles.instanceMatrix.needsUpdate=true
  if(particles.instanceColor)particles.instanceColor.needsUpdate=true
  const player=m.units[0],enemy=m.units.find(u=>u.team===1&&u.kind==='tank')
  const until=enemy.brain?.windingUp?enemy.brain.readyAt-now:Infinity
  const flash=1-(now-(kick.get(enemy.id)??-1))/.135
  const charging=m.bot&&until<=.42&&until>=-.04
  barrel.visible=m.status==='playing'&&enemy.hp>0&&(charging||flash>0)
  if(barrel.visible){
   const heat=Math.max(0,1-Math.max(0,until)/.42)
   barrel.scale.setScalar(reduced?.47:flash>0?.56+.54*flash:.26+.48*heat)
  }
  pointer.visible=live&&player.hp>0
  pointer.position.set(player.x,1.28,player.z-.12)
 }
 function hud(m,tanks){
  const p=tanks[0],t=m.time
  for(const u of tanks){
   const btn=$('ammo'+u.team)
   const delay=u.shell==='arc'?m.cfg.tankArcDelay:u.shell==='rapid'?.22:m.cfg.tankShotDelay
   btn.style.setProperty('--progress',Math.max(0,100-100*u.cooldown/delay)+'%')
   $('baseHealth'+u.team).classList.toggle('underFire',t<attacked[u.team])
  }
  const message=p.hp<=0?'Возвращение через '+Math.max(1,Math.ceil(p.respawn))+' с':t<attacked[0]?'База под ударом':t<attacked[1]?'Атакуем базу соперника':''
  focus.hidden=m.status!=='playing'||!message
  if(focus.textContent!==message)focus.textContent=message
  if(m.map==='grove'&&m.status==='playing'){
   $('hint').textContent='WASD — движение     ·     Мышь — прицел     ·     Клик или пробел — огонь     ·     G — смена снаряда     ·     Esc — пауза'
   if(m.bot&&innerWidth>1050){
    const action={attack:'Наступает',defend:'Защищает базу',siege:'Атакует базу',engage:'Ведёт бой',evade:'Уклоняется',breach:'Пробивает проход',regroup:'Отходит',repair:'Ищет ремонт'}
    $('status').textContent+=' · Бот — '+(tanks[1].hp>0?(action[tanks[1].intent]||'В бою'):'Ожидает возвращения')
   }
  }
 }
 return {update,hud}
}
