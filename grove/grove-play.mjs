import {tankLevel,RANKS,TWIN_GUN,projectilePose,usesLauncher,weaponCooldown} from '../hybrid-state.mjs?v=grove-17'
import * as T from '../vendor/three.module.js'
import {landscape,loadArt,enamel,projectileModel,surfaceFinish} from './grove-land.mjs?v=11'

const size=74, depth=size*Math.sin(Math.PI*57/180), X=x=>836+x*size,Y=z=>470.5+z*depth
const $=id=>document.getElementById(id)
// Use the former setup row for live scores on short landscape displays.
// The same map, bot and rules controls remain available whenever play is paused.
function compactScore(){
 const strip=document.createElement('section')
 strip.id='battleStrip'
 strip.setAttribute('aria-label','Состояние боя')
 const scores=[0,1].map(team=>{
  const side=document.createElement('div')
  side.className=team?'ruby':'aqua'
  side.innerHTML='<strong></strong><span></span><i></i>'
  strip.append(side)
  return {side,top:side.children[0],bottom:side.children[1]}
 })
 const timer=document.createElement('time')
 strip.insertBefore(timer,scores[1].side)
 document.querySelector('header').prepend(strip)
 const short=matchMedia('(pointer:coarse), (max-width:900px)')
 const set=(el,value)=>{if(el.textContent!==value)el.textContent=value}
 return (m,tanks,attacked)=>{
  if(!short.matches||m.status!=='playing')return false
  const t=Math.floor(m.time)
  set(timer,Math.floor(t/60)+':'+String(t%60).padStart(2,'0'))
  const p=tanks[m.localTeam??0]
  const info={arc:p.range.toFixed(1)+' м'}
  const label=m.version==='0.3'?info[p.shell]||'':''
  if(timer.dataset.weapon!==label)timer.dataset.weapon=label
  for(const [i,{side,top,bottom}] of scores.entries()){
   const tank=tanks[i],base=m.bases[i]
   const alive=m.units.filter(u=>u.team===i&&u.kind==='minion'&&u.hp>0).length
   const life=tank.hp>0?tank.hp+' ♥':Math.max(1,Math.ceil(tank.respawn))+' с'
   const armor=tank.armor?' · ◈ '+tank.armor.charges:''
   const level=tankLevel(tank)
   const xp=m.cfg.progression?'★'+level+(tank===p&&level<3?' '+tank.xp+'/'+RANKS[level].xp:'')+' · ':level>1?'★'+level+' · ':''
   set(top,xp+life+'  ·  База '+base.hp+armor)
   set(bottom,'Отряд '+alive+'/'+m.cfg.minions+(base.protected?'  ·  Щит':''))
   side.style.setProperty('--base',100*base.hp/m.cfg.baseHP+'%')
   side.classList.toggle('danger',m.time<attacked[i])
  }
  return true
 }
}
function thumbControls(){
 const gun=$('fireButton'),rocket=$('rocketSelect')
 gun.setAttribute('aria-label','Пушка. Потяни, чтобы навести, отпусти для выстрела')
 rocket.setAttribute('aria-label','Ракета. Потяни для выбора направления и дальности, отпусти для пуска')
 const icon=path=>'<svg aria-hidden="true" viewBox="0 0 40 40" fill="currentColor">'+path+'</svg>'
 gun.innerHTML='<span id="fireKnob" class="pad-knob"></span>'+icon('<path d="M13 6Q20 -2 27 6L28 24H12Z M12 26H28V30H12Z M10 32H30V36H10Z"/><path fill="#963c18" d="M16 8h2v13h-2z"/>')+'<span id="fireLabel">Пушка</span>'
 rocket.innerHTML='<span class="pad-knob"></span>'+icon('<path fill-rule="evenodd" d="M20 1Q10 10 14 26H26Q30 10 20 1M20 11a4 4 0 1 1-.01 8A4 4 0 0 1 20 11M11 17L6 25V33L13 27ZM29 17L34 25V33L27 27ZM16 28L20 39L24 28Z"/>')+'<span id="rocketLabel">Ракета</span>'
 const mode=document.createElement('label')
 mode.id='gunMode'
 mode.innerHTML='<span>Пушка</span><select id="gunStyle" aria-label="Как стрелять из пушки"><option value="lift">При отпускании</option><option value="hold">При удержании</option></select>'
 $('skillRow').after(mode)
 const tip=document.createElement('p')
 tip.id='thumbGuide'
 tip.textContent='Слева двигай танк. Тап по полю задаёт направление один раз. Справа потяни пушку или ракету для наведения. Чем дальше тянешь ракету, тем дальше она летит. Верни палец к центру для отмены. Быстрый тап стреляет по направлению ствола. Пушка и ракета перезаряжаются отдельно. Чувствительность пушки настраивается отдельно от поворота башни.'
 $('instructions').prepend(tip)
 const note=document.createElement('div')
 note.id='thumbHint'
 const select=$('gunStyle')
 const explain=()=>{note.textContent=select.value==='hold'?'Удерживай пушку для стрельбы. Ракету отпусти для пуска.':'Потяни пушку или ракету и отпусти. Верни к центру для отмены.'}
 try{select.value=localStorage.getItem('grove-gun-style')==='hold'?'hold':'lift'}catch{}
 select.onchange=()=>{explain();try{localStorage.setItem('grove-gun-style',select.value)}catch{}}
 explain()
 $('play').after(note)
}
function interfaceSetup(controls){
 document.title='Танчики · Солнечная роща'
 const css=document.createElement('link')
 css.rel='stylesheet';css.href=new URL('grove-play.css?v=12',import.meta.url).href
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
 quick.textContent=controls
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
 // Keep the launch action above the long descriptions on short displays.
 const smallMenu=matchMedia('(max-height:550px)')
 function arrangeMenu(){
  if(smallMenu.matches){
   ($('thumbHint')||$('play')).after($('defenseInfo'),$('experimentInfo'))
  }else{
   $('experimentSetup').before($('defenseInfo'))
   row.after($('experimentInfo'))
  }
 }
 smallMenu.addEventListener('change',arrangeMenu)
 arrangeMenu()
 $('instructions').children[1].textContent=$('instructions').children[1].textContent.replace('«Лабиринт» или прежние','«Солнечную рощу», «Лабиринт» или')
 thumbControls()
 $('help').addEventListener('click',()=>{rules.open=true;rules.scrollIntoView({block:'nearest'})})
 $('play').addEventListener('click',()=>{rules.open=log.open=feedback.open=false;$('overlay').scrollTop=0})
 $('play').disabled=true
 $('play').textContent='Загружаем карту…'
 return (m,run)=>{
  const finished=m.status==='finished'
  if($('createRoom'))$('createRoom').hidden=m.status==='paused'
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
  const configurable=m.experiment==='combined'||(m.experiment==='legacy'&&['grove','maze'].includes(m.map))
  row.hidden=!m.bot||m.version!=='0.3'||!configurable
  quick.hidden=m.version!=='0.3'||m.status==='finished'
  quick.textContent=matchMedia('(pointer:coarse)').matches?'Слева движение, справа пушка и ракета.':controls
  card.querySelector('.eyebrow').textContent=$('map').selectedOptions[0]?.textContent||'Танчики'
  document.body.classList.toggle('driving',m.status==='playing')
  if(m.status==='intro'){
   $('title').textContent='Защити базу'
   $('message').textContent=m.bot?'Ты за бирюзовых. Уничтожь розовую базу вместе с двумя помощниками.':'Два игрока за одной клавиатурой. Побеждает тот, кто разрушит базу соперника.'
  }
  if(m.status==='paused')$('message').textContent='Здесь можно поменять настройки. Смена карты начнёт новый бой.'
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
  if(u.kind==='tank')installRanks(v,u.team,terrain)
 }
}
// Keep the rotating assembly separate. Static fittings are baked into a
// single vertex-colour mesh per assembly, shared by the game and the desk.
const tooling=new Map()
const gunmetal=0x354454,boot=0x202934,black=0x101c27,rivet=0xacbac0,brass=0xf1a842,ivory=0xffefd0,amber=0xffc44f
const livery=team=>team?[0xc6274b,0xf14760,0x781b3b]:[0x09969d,0x20cbca,0x145567]
function foundry(key,design){
 if(tooling.has(key))return tooling.get(key).clone()
 const pos=[],norm=[],rgb=[],edge=[]
 const transform=new T.Object3D(),v=new T.Vector3(),n=new T.Vector3()
 function add(geo,tint,x,y,z,ax=0,ay=0,az=0){
  transform.rotation.set(ax,ay,az,'YXZ')
  const color=new T.Color(tint),{position,normal,lip}=geo.attributes
  for(let i=0;i<(geo.index?.count??position.count);i++){
   const j=geo.index?geo.index.getX(i):i
   v.fromBufferAttribute(position,j).applyQuaternion(transform.quaternion)
   n.fromBufferAttribute(normal,j).applyQuaternion(transform.quaternion)
   pos.push(v.x+x,v.y+y,v.z+z);norm.push(n.x,n.y,n.z)
   rgb.push(color.r,color.g,color.b)
   edge.push(lip?lip.getX(j):0)
  }
  geo.dispose()
 }
 // Cut corners, sloping shoulder and a narrow highlight bevel.
 function block(c,x,y,z,w,h,d,cut=.08,yaw=0,taper=0,tilt=0){
  const g=new T.BufferGeometry(),pts=[],rims=[],b=Math.min(w,h,d)*.115
  const rings=[[0,b],[b,0],[h-b,taper],[h,taper+b]].map(([t,inset])=>{
   const a=w/2-inset,f=d/2-inset,r=Math.min(a,f)*Math.min(.86,cut*2)
   return [[-a+r,-f],[a-r,-f],[a,-f+r],[a,f-r],[a-r,f],[-a+r,f],[-a,f-r],[-a,-f+r]].map(([i,j])=>[i,t-h/2,j])
  })
  function face(a,b,c,lip){pts.push(...a,...b,...c);rims.push(lip,lip,lip)}
  for(let i=0;i<8;i++){
   const j=(i+1)%8
   for(let k=0;k<3;k++){
    const a=rings[k],b=rings[k+1],lip=k===1?(i%2?.45:0):1
    face(a[i],b[i],b[j],lip);face(a[i],b[j],a[j],lip)
   }
   face([0,h/2,0],rings[3][j],rings[3][i],0)
   face([0,-h/2,0],rings[0][i],rings[0][j],0)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  g.setAttribute('lip',new T.Float32BufferAttribute(rims,1));g.computeVertexNormals()
  add(g,c,x,y,z,tilt,yaw)
 }
 function drum(c,x,y,z,r,h,top=r,ax=0,az=0,sides=16){
  add(new T.CylinderGeometry(top,r,h,sides),c,x,y,z,ax,0,az)
 }
 function plate(c,coords,x,y,z,depth,ax=0,ay=0,az=0){
  const shape=new T.Shape(coords.map(([u,t])=>new T.Vector2(u,t)))
  const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:depth*.18,bevelThickness:depth*.18,bevelSegments:1})
  add(g,c,x,y,z,ax,ay,az)
 }
 function badge(team,x,y,z,s,roof=false){
  const tilt=roof?-Math.PI/2:0
  if(team){
   const gem=f=>[[0,f],[-f,0],[0,-f],[f,0]]
   plate(ivory,gem(s),x,y,z,.007,tilt)
   plate(0xa61a41,gem(s*.47),x,y+(roof?.01:0),z+(roof?0:.01),.005,tilt)
  }else for(const a of [-.42,.32]){
   const w=a<0?.45:.24
   plate(ivory,[[a-w,-.68],[a,-.68],[a+.55,.68],[a-w+.55,.68]].map(p=>p.map(t=>t*s)),x,y,z,.007,tilt)
  }
 }
 design({add,block,drum,plate,badge})
 const g=new T.BufferGeometry()
 for(const [name,arr] of [['position',pos],['normal',norm],['color',rgb],['lip',edge]])g.setAttribute(name,new T.Float32BufferAttribute(arr,name==='lip'?1:3))
 const m=surfaceFinish(new T.MeshStandardMaterial({vertexColors:true,roughness:.53,metalness:.16,side:T.DoubleSide}),'armor')
 const obj=new T.Mesh(g,m);obj.name=key;obj.castShadow=obj.receiveShadow=true
 tooling.set(key,obj)
 return obj.clone()
}
// Armoured fittings stay in the local coordinates of the chassis or turret.
// Leave the original vehicle's open bore and tread surfaces exposed.
function starShape(r){
 return Array.from({length:10},(_,i)=>{
  const a=i*Math.PI/5,d=i%2?r*.49:r
  return [Math.sin(a)*d,Math.cos(a)*d]
 })
}
function rankGear(team,level,terrain){
 const heavy=level===3,[hue,light,deep]=livery(team)
 const chassis=foundry('rank-hull-'+team+'-'+level,({block:B,drum:D})=>{
  for(const side of [-1,1]){
   const x=side*(heavy?.341:.32)
   // Slotted, segmented side skirts with a small exposed strip of tread.
   B(deep,x,.315,-.008,heavy?.163:.13,.114,.734,.12)
   const n=heavy?4:3
   for(let i=0;i<n;i++){
    const z=-.35+(i+.5)*.70/n
    B(hue,x,.38,z,heavy?.17:.133,.085,.70/n-.009,.14,0,.008)
    B(light,x+side*.054,.423,z,.014,.008,.70/n-.05,.15)
    D(i===0?brass:rivet,x-side*.029,.425,z-.043,.014,.009,.014,0,0,6)
   }
   B(heavy?brass:ivory,x,.425,.26,heavy?.15:.12,.012,.043,.05)
   if(heavy){
    B(boot,side*.185,.371,-.371,.165,.148,.152,.16)
    for(let j=0;j<3;j++)B(gunmetal,side*.185,.454,-.42+j*.044,.126,.026,.019)
    B(deep,side*.165,.234,.419,.345,.18,.104,.15,side*.14,.013,-.18)
    B(rivet,side*.169,.311,.45,.311,.029,.046,.08,side*.14)
   }
   B(black,side*.235,.361,.375,.102,.071,.05)
   B(amber,side*.235,.374,.401,.071,.037,.017)
  }
 })
 const turret=foundry('rank-turret-'+team+'-'+level,({add,block:B,drum:D,plate})=>{
  for(const side of [-1,1]){
   const x=side*(heavy?.212:.19)
   // Angular cheek armour and inset inspection covers.
   B(deep,x,.472,.002,heavy?.166:.116,.162,.391,.21,side*-.055,.015)
   B(hue,x,.544,.023,heavy?.16:.111,.102,.35,.19,side*-.07,.012)
   B(light,x,.59,.03,heavy?.12:.075,.019,.252,.17)
   B(heavy?brass:ivory,x,.603,.087,heavy?.115:.071,.012,.044)
   if(heavy)B(brass,x,.604,.026,.11,.012,.025)
   B(boot,side*.119,.504,-.223,.17,.134,.141,.18)
   B(gunmetal,side*.119,.574,-.223,.145,.026,.121,.13)
   for(let j=0;j<3;j++)B(black,side*.119,.588,-.262+j*.035,.114,.012,.018)
   if(heavy){
    B(hue,side*.101,.491,.188,.126,.157,.191,.21,side*.21,.018)
    D(rivet,side*.107,.573,.196,.022,.012,.022,0,0,8)
   }
  }
  if(heavy){
   // A wide cast turret replaces the GLB upper section, including its original gun.
   D(boot,0,.37,0,.229,.077,.216,0,0,16)
   B(deep,0,.456,-.006,.483,.184,.452,.26,0,.023)
   B(hue,0,.537,-.015,.443,.139,.409,.24,0,.032)
   B(light,0,.598,-.009,.371,.024,.34,.31)
   B(gunmetal,0,.46,.215,.459,.192,.12,.19,0,.012)
   B(hue,0,.56,.19,.402,.045,.16,.17)
   B(deep,0,.49,-.242,.23,.131,.081,.2)
   for(let i=-2;i<=2;i++)B(boot,i*.037,.498,-.284,.017,.067,.013)
   for(const side of [-1,1]){
    D(boot,side*TWIN_GUN.offset,TWIN_GUN.height,.266,.116,.088,.11,Math.PI/2,0,12)
    D(brass,side*TWIN_GUN.offset,.582,.224,.019,.01,.019,0,0,6)
   }
   B(gunmetal,0,.509,.284,.039,.122,.045)
   B(amber,0,.527,.31,.02,.035,.01)
  }
  D(deep,0,.605,-.01,heavy?.159:.132,.043,heavy?.15:.126)
  D(heavy?brass:light,0,.632,-.01,heavy?.143:.12,.018)
  D(hue,0,.643,-.01,heavy?.12:.113,.014)
  if(heavy)plate(0xffdc65,starShape(.104),0,.652,-.01,.009,-Math.PI/2)
  else for(const z of [-.051,.023]){
   plate(ivory,[[-.075,-.03],[0,.01],[.075,-.03],[.075,.007],[0,.047],[-.075,.007]],0,.653,z,.009,-Math.PI/2)
  }
 })
 const gun=foundry('rank-gun-'+team+'-'+level,({add,drum:D})=>{
  const band=(c,z,r,l)=>D(c,0,TWIN_GUN.height,z,r,l,r,Math.PI/2,0,16)
  band(gunmetal,.274,heavy?.101:.087,.111)
  band(hue,.361,heavy?.084:.069,.126)
  band(heavy?brass:ivory,.409,heavy?.086:.072,.028)
  band(gunmetal,.476,heavy?.068:.059,.103)
  band(deep,.543,heavy?.09:.077,.061)
  band(light,.568,heavy?.091:.079,.016)
  const radius=heavy?.096:.082,lip=heavy?.018:.015,depth=heavy?.083:.055
  band(gunmetal,.593,radius-.008,.044)
  band(black,.616,radius-.033,.002)
  // Face the inner wall inward so the bore stays open at oblique angles.
  const bore=radius-2*lip-(heavy?.008:.004)
  add(new T.CylinderGeometry(bore,bore,depth,20,1,true,0,-2*Math.PI),black,0,TWIN_GUN.height,.617+depth/2,Math.PI/2)
  for(let i=0;i<(heavy?3:2);i++){
   const ring=new T.TorusGeometry(radius-i*.004-lip,lip,6,20)
   add(ring,i===1?deep:gunmetal,0,TWIN_GUN.height,.626+lip*1.83*i)
  }
 })
 for(const mesh of [chassis,turret,gun])underCanopy(mesh.material,terrain)
 const barrels=heavy?[gun,gun.clone()]:[gun]
 for(const [i,mesh] of barrels.entries()){
  mesh.position.x=heavy?(i?1:-1)*TWIN_GUN.offset:0
  turret.add(mesh)
  if(heavy){
   const spark=glow(0xffcc51,.52)
   spark.position.set(0,TWIN_GUN.height,TWIN_GUN.tip+.02)
   spark.visible=false;mesh.add(spark)
  }
 }
 return {chassis,turret,barrels}
}
function installRanks(v,team,terrain){
 const original=v.turret.children[0]
 const gear=[null,null,rankGear(team,2,terrain),rankGear(team,3,terrain)]
 for(const part of gear.slice(2)){v.body.add(part.chassis);v.turret.add(part.turret)}
 let current=0
 v.setRank=level=>{
  if(level===current)return
  current=level
  original.visible=level!==3
  const size=RANKS[level-1].scale
  v.body.scale.setScalar(size);v.turret.scale.setScalar(size)
  for(let i=2;i<=3;i++)gear[i].chassis.visible=gear[i].turret.visible=i===level
  v.hp.position.y=.975*size;v.hpBack.position.y=.95*size
  for(const pip of v.charges)pip.position.y=.95*size
  v.front.scale.setScalar(size);v.halo.scale.setScalar(.48*size)
 }
 v.twinBarrels=gear[3].barrels
 v.setRank(1)
}
function dressBases(views){
 for(const [team,{g,shield}] of views.entries()){
  const [hue,light,deep]=livery(team)
  const base=foundry('headquarters-'+team,({add,block:B,drum:D,plate,badge})=>{
   // Armoured motor pool and inset roll-up door.
   B(boot,0,.086,0,1.74,.17,1.6,.12)
   B(0x7a7975,0,.194,0,1.69,.16,1.54,.105)
   B(deep,0,.415,-.018,1.57,.425,1.44,.11,0,.055)
   B(boot,0,.317,.674,.89,.565,.178)
   B(black,0,.311,.773,.77,.485,.045)
   for(let i=0;i<6;i++)B(i%2?0x52616a:0x63727a,0,.119+i*.069,.795,.706,.062,.035)
   B(boot,0,.049,.859,.82,.097,.277,.05,0,.01,.24)
   for(let i=-3;i<=3;i++)B(i===0?brass:0x76818a,i*.099,.093,.857,.053,.017,.18,.07,0,0,.24)
   B(hue,0,.622,.637,.989,.144,.425,.12)
   B(boot,0,.622,.846,.61,.085,.03)
   for(let i=-1;i<=1;i++)B(i===0?ivory:amber,i*.18,.627,.864,.15,.044,.017)
   for(const s of [-1,1]){
    B(gunmetal,s*.441,.334,.711,.12,.55,.208)
    for(let j=0;j<3;j++)B(brass,s*.441,.19+.132*j,.815,.096,.058,.02)
    // Separate forward guardhouses, with recessed observation slots.
    for(const f of [-1,1]){
     const x=s*.651,z=f*.51
     B(boot,x,.297,z,.428,.453,.54,.18,0,.032)
     B(hue,x,.477,z,.402,.35,.53,.19,0,.028)
     B(black,x,.669,z,.338,.108,.432,.16)
     B(0x53859a,x,.684,z,.348,.046,.442,.18)
     B(light,x,.777,z,.409,.14,.503,.17,0,.025)
     B(deep,x,.842,z,.251,.027,.307,.185)
     for(let k=-1;k<2;k++)B(gunmetal,x,.86,z+.075*k,.184,.025,.047)
     B(gunmetal,x,.418,z+f*.256,.223,.147,.067)
     B(amber,x,.431,z+f*.291,.16,.067,.024)
    }
    B(gunmetal,s*.786,.416,0,.154,.45,.54)
    for(let i=0;i<5;i++)B(0x84909a,s*.869,.264+.072*i,0,.026,.037,.393)
    B(hue,s*.786,.661,0,.191,.077,.49)
    for(const f of [-1,1])D(rivet,s*.786,.708,f*.166,.032,.016,.032,0,0,6)
   }
   // Set-back command deck with continuous blue glass and sun visor.
   B(gunmetal,0,.66,-.143,1.276,.16,1.046,.135)
   B(hue,0,.783,-.165,1.184,.215,.962,.135,0,.041)
   B(black,0,.965,-.176,1.064,.223,.841,.15)
   B(0x22566b,0,.971,-.174,1.077,.146,.86,.15)
   B(0x5ba6b2,0,1.013,-.174,1.079,.032,.862,.15)
   for(const s of [-1,1]){
    for(const i of [-1,0,1])B(boot,i*.317,.973,-.175+s*.432,.044,.205,.053)
    B(boot,s*.54,.973,-.17,.04,.207,.059)
   }
   B(deep,0,1.085,-.176,1.223,.082,1.012,.128)
   B(light,0,1.146,-.176,1.223,.123,1.012,.13,0,.04)
   B(hue,0,1.202,-.176,1.074,.043,.856,.122)
   B(deep,0,.721,.491,.475,.081,.286,.14)
   badge(team,0,.766,.491,.122,true)
   // Radar dish and feed on one side, signal pole on the other.
   D(boot,.223,1.25,-.238,.238,.068,.217)
   D(0x788b94,.223,1.309,-.238,.17,.093,.13)
   const angle=.88
   const dish=new T.LatheGeometry([[.001,0],[.09,.01],[.172,.044],[.235,.096],[.242,.112],[.255,.107],[.254,.08],[.182,.019],[.073,-.026],[.001,-.031]].map(([r,y])=>new T.Vector2(r,y)),20)
   add(dish,0xc3d0ce,.223,1.46,-.201,angle)
   D(boot,.223,1.524,-.123,.015,.231,.015,angle)
   D(brass,.223,1.601,-.031,.043,.068,.036,angle)
   D(boot,-.329,1.26,-.413,.093,.117,.059)
   D(rivet,-.329,1.481,-.413,.021,.53,.012)
   D(amber,-.329,1.764,-.413,.036,.045)
   plate(hue,[[0,0],[-.356,-.025],[-.287,-.12],[-.357,-.218],[0,-.194]],-.341,1.709,-.414,.017)
   badge(team,-.476,1.61,-.39,.079)
   for(let i=0;i<4;i++)B(gunmetal,-.28,1.235,-.13+i*.067,.292,.035,.038)
   B(boot,0,.403,-.744,.764,.353,.092)
   for(let i=0;i<6;i++)B(0x71828b,0,.273+i*.053,-.798,.68,.026,.035)
  })
  g.clear();g.add(shield,base)
 }
}
function dressFort(v,team){
 const [hue,light,deep]=livery(team)
 const footing=foundry('pillbox-'+team,({block:B,drum:D})=>{
  B(boot,0,.071,0,1,.14,.99,.19)
  B(0x89837e,0,.216,0,.997,.284,.991,.175,0,.072)
  B(gunmetal,0,.36,0,.905,.06,.903,.175)
  B(hue,0,.427,0,.871,.109,.871,.18,0,.024)
  for(const s of [-1,1]){
   for(const t of [-1,1]){
    B(deep,.355*s,.246,.356*t,.211,.355,.211,.13,-s*t*.785,.021)
    B(light,.355*s,.429,.356*t,.185,.066,.173,.1,-s*t*.785)
    D(rivet,.355*s,.471,.356*t,.036,.019,.036,0,0,6)
   }
   B(boot,0,.235,s*.462,.433,.143,.069)
   B(black,0,.243,s*.5,.368,.079,.013)
   for(let i=-1;i<=1;i++)B(i===0?ivory:amber,i*.108,.25,s*.51,.081,.045,.015)
   B(gunmetal,s*.464,.225,0,.082,.213,.456)
   for(let i=-2;i<=2;i++)B(black,s*.507,.227,i*.08,.028,.122,.046)
  }
  D(boot,0,.486,0,.413,.063,.403)
  D(brass,0,.524,0,.37,.026)
  D(gunmetal,0,.557,0,.358,.047,.34)
 })
 const head=foundry('rotating-gun-'+team,({add,block:B,drum:D,badge})=>{
  B(deep,0,.597,-.013,.706,.108,.622,.19)
  B(hue,0,.733,-.035,.745,.31,.653,.18,0,.066)
  B(light,0,.876,-.036,.612,.056,.528,.19)
  D(boot,-.052,.916,-.069,.192,.052,.184)
  D(hue,-.052,.951,-.069,.178,.049,.159)
  badge(team,-.052,.977,-.069,.122,true)
  for(let i=-1;i<2;i++)B(gunmetal,.213,.909,-.091+i*.061,.075,.02,.034)
  B(boot,0,.74,-.346,.364,.157,.089)
  for(let i=-2;i<=2;i++)B(0x79898b,i*.062,.745,-.394,.031,.109,.016)
  for(const s of [-1,1]){
   B(deep,s*.323,.716,-.049,.099,.208,.286,.11)
   B(hue,s*.369,.734,-.049,.046,.154,.25,.13)
   for(let j=-1;j<=1;j++)B(boot,s*.395,.728,-.054+j*.063,.016,.094,.027)
   B(gunmetal,s*.216,.739,.234,.116,.159,.106)
   B(amber,s*.216,.743,.29,.076,.061,.022)
  }
  // Hollow stepped muzzle. The bore darkens toward a recessed end.
  const barrel=(c,sections)=>{
   const geom=new T.LatheGeometry(sections.map(([z,r])=>new T.Vector2(r,z)),20)
   add(geom,c,0,.741,0,Math.PI/2)
  }
  barrel(gunmetal,[[.216,.141],[.293,.153],[.332,.131],[.349,.112],[.361,.086],[.61,.086]])
  barrel(light,[[.329,.128],[.35,.129],[.36,.113],[.363,.096]])
  barrel(hue,[[.36,.091],[.385,.099],[.563,.099],[.582,.096]])
  barrel(brass,[[.528,.101],[.553,.101]])
  barrel(boot,[[.565,.092],[.587,.117],[.721,.117],[.736,.101],[.736,.078]])
  barrel(hue,[[.594,.118],[.605,.123],[.688,.123],[.698,.117]])
  barrel(black,[[.736,.078],[.65,.067],[.588,.063],[.588,0]])
 })
 v.root.clear();v.root.add(footing,v.turret)
 v.turret.clear();v.turret.add(head)
 v.turret.userData.enamel=hue
 for(const node of [v.hp,v.zone,v.rubble])if(node)v.root.add(node)
}
function supplyModel(type){
 if(type==='star')return foundry('experience-star',({drum:D,plate})=>{
  D(boot,0,.11,0,.305,.1,.305,0,0,12)
  D(brass,0,.174,0,.299,.062,.272,0,0,12)
  D(0x844114,0,.207,0,.24,.018,.24,0,0,12)
  plate(0xe07a0a,starShape(.336),0,.238,0,.058,-Math.PI/2)
  plate(0xffdc36,starShape(.299),0,.308,0,.026,-Math.PI/2)
  plate(0xfff695,starShape(.18),0,.34,0,.009,-Math.PI/2)
 })
 const kind=type==='rockets'?'rocket':type
 return foundry('field-kit-'+kind,({block:B,drum:D,plate})=>{
  const [hue,light,deep]=kind==='repair'?[0x359662,0x6ad37c,0x22604c]:kind==='rocket'?[0xe38622,0xffb937,0x985128]:[0x8853bc,0xc68af9,0x563778]
  B(boot,0,.039,0,.528,.072,.443,.093)
  B(hue,0,.167,0,.51,.242,.42,.085)
  B(black,0,.265,0,.533,.038,.447,.087)
  B(light,0,.32,0,.537,.085,.446,.085,0,.01)
  B(deep,0,.362,0,.373,.018,.322,.129)
  B(hue,0,.371,0,.349,.017,.298,.132)
  for(const s of [-1,1]){
   for(const t of [-1,1]){
    const x=s*.218,z=t*.178
    B(gunmetal,x,.166,z,.099,.241,.091,.095)
    B(boot,x,.062,z,.113,.093,.106,.11)
    B(gunmetal,x,.319,z,.109,.105,.098,.098)
    D(rivet,x,.375,z,.017,.012,.017,0,0,6)
    D(rivet,x,.101,t*.232,.014,.011,.014,Math.PI/2,0,6)
   }
   // Inset grab handles and reinforced latch loops.
   B(deep,s*.256,.17,0,.013,.138,.214)
   B(black,s*.265,.178,0,.015,.077,.172)
   B(gunmetal,s*.278,.21,0,.026,.026,.171)
   for(const t of [-1,1]){
    B(boot,t*.132,.251,s*.226,.069,.139,.028)
    B(brass,t*.132,.242,s*.244,.042,.073,.019)
    B(rivet,t*.132,.296,s*.243,.063,.018,.018)
    B(boot,t*.132,.241,s*.256,.017,.031,.009)
   }
   B(deep,0,.156,s*.211,.154,.128,.016)
   B(gunmetal,0,.161,s*.223,.138,.109,.011)
  }
  function icon(x,y,z,s,ax,ay){
   const draw=points=>plate(ivory,points.map(([u,t])=>[u*s,t*s]),x,y,z,s*.072,ax,ay)
   if(kind==='repair')draw([[-.32,1],[.32,1],[.32,.32],[1,.32],[1,-.32],[.32,-.32],[.32,-1],[-.32,-1],[-.32,-.32],[-1,-.32],[-1,.32],[-.32,.32]])
   else if(kind==='rapid')draw([[.02,1.09],[.73,1.09],[.13,.22],[.72,.22],[-.52,-1.13],[-.18,-.18],[-.76,-.18]])
   else for(const u of [-.61,0,.61])draw([[u-.2,-.82],[u+.2,-.82],[u+.2,.43],[u,.92],[u-.2,.43]])
  }
  icon(0,.381,0,.114,-Math.PI/2,0)
  for(const s of [-1,1])icon(0,.161,s*.23,.043,0,s<0?Math.PI:0)
 })
}
// Older maps describe geometry with ids rather than a material tag.
function wallMaterial(w){
 if(!w||!Number.isFinite(w.hp))return null
 return w.kind||(w.id.startsWith('shed')?'crate':'brick')
}
// Wreckage lies below the tank tracks once the route through a fort opens.
// One small instance buffer per fort, shared by the flying and settled pieces.
function fortCollapse(v,geo){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const intact=v.root.children.filter(o=>![v.turret,v.hp,v.rubble,v.zone].includes(o))
 const wreck=new T.InstancedMesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.93}),22)
 const pose=new T.Object3D(),color=new T.Color()
 wreck.frustumCulled=false
 wreck.receiveShadow=true
 wreck.instanceMatrix.setUsage(T.DynamicDrawUsage)
 v.root.remove(v.rubble)
 v.root.add(wreck)
 v.rubble=wreck
 const enamel=new T.Color(v.turret.userData.enamel).multiplyScalar(.44)
 const ash=[0x282326,0x514139,0x413433,0x64554b,0x776556]
 for(let i=0;i<wreck.count;i++){
  wreck.setColorAt(i,i===1||i===5||i===14?enamel:color.setHex(i===2?0x273139:ash[i%ash.length]))
 }
 let last,at,settled
 return m=>{
  if(last!==m){last=m;at=null}
  if(!v.root.visible||!wreck.visible){
   if(!intact[0].visible)for(const piece of intact)piece.visible=true
   at=null
   return
  }
  if(at==null){
   at=m.time;settled=false
   for(const piece of intact)piece.visible=false
  }
  if(settled)return
  const t=reduced?1.2:m.time-at
  settled=t>=1.2
  const phase=v.root.position.x*.45+v.root.position.z
  for(let i=0;i<wreck.count;i++){
   const a=phase+i*2.4
   if(!i){
    pose.position.set(0,.015,0)
    pose.rotation.set(0,.12,0)
    pose.scale.set(.71,.046,.61)
   }else{
    const plate=i===1,barrel=i===2
    const speed=plate?3.15:barrel?3.95:1.22+(i%6)*.43
    const start=i<=2?.7:.32,land=(speed+Math.sqrt(speed*speed+28*start))/14
    const flight=Math.min(t,land),bounce=Math.min(.15,Math.max(0,t-land))
    const height=start+flight*(speed-7*flight)+bounce*(1.05-7*bounce)
    const r=(.14+((i*13)%19)*.035)*(flight/land+.86*bounce)
    const w=.11+(i%4)*.049
    pose.position.set(Math.sin(a)*r,.068+height,Math.cos(a)*r)
    pose.rotation.set(.14+Math.sin(flight/land*Math.PI)*(i%3+1),a+flight*4,(i%3-1)*.15)
    if(plate)pose.scale.set(.39,.095,.31)
    else if(barrel)pose.scale.set(.095,.084,.49)
    else pose.scale.set(w,.055+w*.22,w*.73)
   }
   pose.updateMatrix()
   wreck.setMatrixAt(i,pose.matrix)
  }
  wreck.instanceMatrix.needsUpdate=true
 }
}
function garden(scene,renderer,trees,mapRoad,camera,baseViews,outpostViews,terrain){
 const world=new T.Group(),props=new T.Group()
 world.scale.setScalar(1/size);world.add(props);scene.add(world)
 const kit=landscape(renderer,world,trees,true)
 const bake=terrainPass(scene,renderer,camera,world,terrain)
 dressBases(baseViews)
 const collapses=[]
 for(const v of outpostViews.values()){
  dressFort(v,v.team)
  v.hp.castShadow=v.hp.receiveShadow=false
  collapses.push(fortCollapse(v,kit.wood))
 }
 const {berries,flowers,tuft,verge,hedge,border,stone,pond,wall,crate,pick,rnd,r}=kit
 // Leave a sightline to each base. The wider Bower canopy still spans
 // more than its neighbours. Keep trunk centres on the collision tiles.
 const plant=(species,x,y,scale,angle=0,height=0)=>{
  const atBase=Math.abs(x-X(0))>7.5*size&&Math.abs(y-Y(0))<2.4*depth
  const spacing=species!==2 ? 1 : atBase ? .78 : .88
  kit.plant(species,x,y,scale*spacing,angle,height)
 }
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
   for(let j=-6;j<=6;j++)plant(pick([0,1,2]),X(j*1.7),Y(s*7.51),rnd(1.16,1.45)*(s<0?.78:1),rnd(-.7,.65))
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
     else if(wallMaterial(w)==='crate'){crate(x-18,y);crate(x+19,y-5)}
     else{
      masonryState.set(w.id,{full:w.hp,stage:-1})
      const planted=w.id.startsWith('study-cover')||w.id.startsWith('abc-crossroads')&&w.w>1
      const vertical=b>a
      wall(x,y,vertical?b:a,vertical,(vertical?a:b)*(planted?.75:1),true)
      if(planted)hedge(x,y,a*.8,b*.82,true)
      else if(w.id.startsWith('abc-')&&w.d>=2){
       for(const side of [-1,1])plant(pick([0,1,2]),x,y+side*b*.31,.68,rnd(-.3,.4),38)
      }
     }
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
     flowers(X(i*s)+27,Y(j*s)+7,4,1.04)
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
  for(const update of collapses)update(m)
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
   const stage=w.hp<=0?0:w.hp<=state.full/2?1:w.hp<state.full?2:3
   if(stage===state.stage)continue
   kit.visibility(w.id+':cap',stage===3)
   kit.visibility(w.id+':scar',stage===2||stage===1)
   kit.visibility(w.id+':outer',stage>=2)
   kit.visibility(w.id+':crumble',stage===1)
   kit.visibility(w.id+':rubble',stage===0)
   state.stage=stage
   chipped=true
  }
  bake(m,changed||chipped)
 }
}
export async function mount({scene,scenery,renderer,sun,match,unitViews,baseViews,mapRoad,camera,outpostViews,rocketLabel}){
 const controls=`WASD — движение · Мышь или трекпад — прицел · Пробел — пушка · ${rocketLabel} — ракета`
 const card=interfaceSetup(controls)
 const [trees,tank]=await loadArt(true)
 scenery.visible=false
 renderer.toneMapping=T.NoToneMapping
 const sky=scene.children.find(o=>o.isHemisphereLight)
 sky.color.set(0xc1dbff);sky.groundColor.set(0xb6acaa);sky.intensity=1.56
 sun.color.set(0xffe0aa);sun.intensity=4.3;sun.position.set(11,16.3,-19.5)
 Object.assign(sun.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:.1,far:65})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.bias=-.0001;sun.shadow.normalBias=.008;sun.shadow.radius=2
 sun.shadow.mapSize.setScalar(Math.min(2048,renderer.capabilities.maxTextureSize))
 const fill=new T.DirectionalLight(0xffeed7,.43)
 fill.position.set(-2,4,3);scene.add(fill)
 const terrain={rt:new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)}),resolution:new T.Vector2()}
 equip(match.units,unitViews,tank,terrain)
 const mapUpdate=garden(scene,renderer,trees,mapRoad,camera,baseViews,outpostViews,terrain)
 const {update,hud}=battleFeedback(scene,camera,unitViews,controls)
 return {update(m,events){mapUpdate(m);update(m,events)},hud,card,lightShot,burst,supplyModel}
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
  const multiplier=Math.min(1.3,Math.max(1,2400/Math.max(resolution.x,resolution.y)))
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
function lightShot(obj,team,shot){
 const jet=obj.userData.flame
 const haze=glow(team?0xff6114:0x00caff,jet?.84:.62)
 if(jet){
  const body=projectileModel('rocket',team,false)
  body.scale.setScalar(.29)
  obj.clear();obj.add(body,jet)
  jet.position.z=-.36
  haze.position.z=-.38
  const fire=glow(0xfff5ae,.37);fire.position.z=-.3;obj.add(fire)
  obj.scale.setScalar(.98)
  const exhaust=glow(0xff892d,.52)
  exhaust.position.z=-.52;obj.add(exhaust)
 }
 else{
  obj.rotation.y=Math.atan2(shot.vx,shot.vz)
  const body=projectileModel('shell',team,false)
  obj.geometry=body.geometry
  if(shot.weapon!=='rapid')obj.material=body.material
  obj.scale.setScalar(.245)
  haze.position.z=-.105
  const core=glow(0xfff8d2,.19)
  core.position.set(0,.17,.11);obj.add(core)
 }
 obj.add(haze)
}
function burst(obj){
 const flash=glow(0xff8e1b,4.1)
 flash.position.y=.48
 obj.add(flash)
}

// Paint a short wake behind live projectiles, never ahead of them.
// All the light beads share one draw call. Stop at the actual launch point.
function tracerPool(scene,camera){
 const born=new WeakMap(),pose=new T.Object3D()
 const color=[new T.Color(0x57faff),new T.Color(0xff9225)]
 const flare=new T.Color(0xffd572)
 const sprite=glow(0xffffff,1)
 const pool=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
  map:sprite.material.map,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false
 }),384)
 pool.frustumCulled=false
 pool.instanceMatrix.setUsage(T.DynamicDrawUsage)
 pool.count=0
 scene.add(pool)
 return m=>{
  let n=0
  pose.quaternion.copy(camera.quaternion)
  for(const shot of m.shots){
   if(!born.has(shot))born.set(shot,m.time)
   const elapsed=shot.ballistic?shot.age:m.time-born.get(shot)
   const jet=shot.ballistic||shot.weapon==='rocket'
   const length=shot.ballistic?.36:shot.weapon==='rapid'?.069:.128
   for(let i=1;i<=15&&n<pool.instanceMatrix.count;i++){
    const t=length*i/15
    if(t>elapsed)break
    if(shot.ballistic){
     const p=projectilePose(shot,shot.age-t)
     pose.position.set(p.x,p.y,p.z)
    }else pose.position.set(shot.x-t*shot.vx,shot.y,shot.z-t*shot.vz)
    const radius=(i<7?.27:i%3===0?.24:.105)*(1-i/24)*(jet?1.36:1)
    pose.scale.setScalar(radius)
    pose.updateMatrix()
    pool.setMatrixAt(n,pose.matrix)
    pool.setColorAt(n++,jet&&i<=4?flare:color[shot.team])
   }
  }
  pool.count=n
  if(n){pool.instanceMatrix.needsUpdate=true;pool.instanceColor.needsUpdate=true}
 }
}

// Small shared batches, one per material, even when several walls break at once.
function blastPool(scene,camera,reduced){
 const dummy=new T.Object3D(),tint=new T.Color(),plumes=[]
 function pool(geo,material,count){
  const obj=new T.InstancedMesh(geo,material,count)
  obj.count=0;obj.frustumCulled=false;obj.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(obj)
  return obj
 }
 const pebble=new T.IcosahedronGeometry(.5,0)
 const hot=pool(pebble,new T.MeshBasicMaterial({toneMapped:false}),192)
 const soot=pool(pebble,new T.MeshStandardMaterial({flatShading:true,transparent:true,depthWrite:false,opacity:.68}),144)
 const light=pool(new T.PlaneGeometry(),new T.MeshBasicMaterial({map:glow(0xffffff,1).material.map,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}),48)
 const towardViewer=new T.Vector3(0,0,1).applyQuaternion(camera.quaternion)
 const chips=pool(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial({flatShading:true}),160)
 const batches=[hot,soot,light,chips]
 function stamp(group,color,x,y,z,w,h=w,d=w){
  if(group.count===group.instanceMatrix.count)return
  dummy.position.set(x,y,z)
  dummy.scale.set(w,h,d)
  dummy.updateMatrix()
  group.setMatrixAt(group.count,dummy.matrix)
  group.setColorAt(group.count++,tint.setHex(color))
 }
 let last,clock=0,endedAt=0
 return (m,events)=>{
  if(m!==last){plumes.length=0;last=m;endedAt=0}
  if(m.status==='finished'&&!endedAt)endedAt=performance.now()
  clock=m.time+(endedAt?(performance.now()-endedAt)/1000:0)
  for(const e of events){
   if(!['impact','death','destroy','outpostDestroyed','hit'].includes(e.type))continue
   if(e.type==='hit'&&!e.appliedDamage)continue
   const wall=e.type==='destroy'?m.walls.find(w=>w.id===e.id):null
   const kind=wallMaterial(wall)
   const size=kind==='hedge'?.35:wall?.86:e.type==='death'||e.type==='outpostDestroyed'?1.05:e.r?1.14:.42
   // An explosion can produce multiple hit events at the very same point.
   if((e.type==='hit'||e.type==='impact')&&!e.r&&plumes.some(p=>clock===p.time&&Math.hypot(e.x-p.x,e.z-p.z)<.56))continue
   // Break a long barricade along its footprint, with a short ripple of dust.
   const span=kind==='brick'?Math.max(wall.w,wall.d):0
   const sections=Math.max(1,Math.round(span/1.18))
   for(let i=0;i<sections;i++){
    const offset=((i+.5)/sections-.5)*span
    const x=e.x+(wall&&wall.w>wall.d?offset:0),z=e.z+(wall&&wall.w<=wall.d?offset:0)
    plumes.push({x,z,y:Math.max(.32,e.y||0),size,time:clock+(reduced?0:.056*Math.abs(offset)),kind,radius:e.r||0,phase:x*5.9+z})
   }
  }
  if(plumes.length>24)plumes.splice(0,plumes.length-24)
  for(const b of batches)b.count=0
  for(let i=plumes.length-1;i>=0;i--){
   const {x,y,z,size,time,kind,phase,radius}=plumes[i],t=clock-time
   if(t<0)continue
   const solid=kind==='brick'||kind==='crate',leaf=kind==='hedge'
   if(t>(reduced?.15:solid?1.7:.77)){plumes.splice(i,1);continue}
   const pulse=Math.max(0,1-t/.31)
   if(pulse>0){
    dummy.quaternion.copy(camera.quaternion)
    stamp(light,leaf?0xd4ff80:0xff8722,x,y+.27,z,size*(reduced?1.1:2.85)*pulse)
    // Keep a hot core in front of the cooling lobes, even when flying
    // armour crosses the centre. Keep the ground and skyline in depth.
    if(size>.7&&!reduced){
     const lift=size*.72
     stamp(light,0xff9516,x+towardViewer.x*lift,y+.23+t+towardViewer.y*lift,z+towardViewer.z*lift,size*2.15*Math.sqrt(pulse))
    }
   }
   if(reduced)continue
   if(pulse>0&&!leaf){
    // Rounded, overlapping fire lobes, with a hot centre and cooling edges.
    for(let k=0;k<6;k++){
     const a=phase+k*2.4,spread=size*(.08+t*(1.23+.32*(k%3)))
     dummy.rotation.set(a,t*6,k)
     stamp(hot,k%2?0xff6610:0xffad1b,x+Math.cos(a)*spread,y+.08+t*(.9+k*.09),z+Math.sin(a)*spread,size*(.52+.09*(k%3))*Math.sqrt(pulse))
    }
    stamp(hot,0xfff9ac,x,y+.29+t,z,size*.88*pulse)
    for(let k=0;k<8;k++){
     const a=k*2.4+phase,r=(.21+t*(3+k%4))*size
     dummy.rotation.set(0,a,0)
     stamp(hot,k%2?0xffed76:0xff9a24,x+r*Math.sin(a),y+t*2,z+r*Math.cos(a),.048,.05,size*.48*Math.sqrt(pulse))
    }
   }
   // Low dust kicked out by a ground strike follows the actual blast radius.
   if(radius&&y<1&&t<.5){
    const life=t/.5
    for(let k=0;k<12;k++){
     const a=phase+k*Math.PI/6,r=radius*(.28+.72*(1-(1-life)**3))*(.94+.05*Math.sin(4*a))
     const w=(.3+.07*(k%3))*Math.sin(Math.PI*life)
     dummy.rotation.set(.15,-a,k*.22)
     stamp(soot,k%2?0xc79b62:0xe6bd7e,x+r*Math.cos(a),.065+.17*life,z+r*Math.sin(a),w*.63,w*.49,w)
    }
   }
   if(t>.08&&t<.74&&!leaf){
    for(let k=0;k<5;k++){
     const a=phase+2.4*k,r=size*(.36+t*.68)
     dummy.rotation.set(k,t,a)
     stamp(soot,solid?0xba7452:k%2?0x65503e:0x493938,x+Math.sin(a)*r+t*.19,y+t*(.71+k*.15),z+r*Math.cos(a),size*.53*Math.sin((t-.08)/.66*Math.PI))
    }
   }
   if(solid){
    // Gravity, one short rebound, then resting shards that shrink away.
    for(let k=0;k<8;k++){
     const a=phase+k*2.4,v=1.25+k%4*.67,span=(v+Math.sqrt(v*v+10.8))/12
     const bounce=Math.max(0,t-span),s=Math.min(t,span),r=(.96+(k*7%9)*.25)*(s+.33*Math.min(bounce,.16))
     const h=.45+s*(v-6*s)+Math.max(0,bounce*(.95-6*bounce))
     const w=(.12+.034*(k%4))*Math.min(1,(1.7-t)*2.5)
     dummy.rotation.set(Math.max(0,1-bounce*7)*s*8,a,Math.max(0,1-bounce*7)*k)
     stamp(chips,kind==='brick'?(k%2?0xe57345:0xad4628):0xb57437,x+Math.cos(a)*r,.046+h,z+Math.sin(a)*r,w*(kind==='crate'?2.1:1.22),w*.52,w*(kind==='crate'?.31:.76))
    }
   }
  }
  for(const b of batches)if(b.count){b.instanceMatrix.needsUpdate=true;b.instanceColor.needsUpdate=true}
 }
}
// Pool the short-lived fragments, track marks and hit labels. No simulation
// randomness is consumed by effects, so a recorded seed plays the same round.
function battleFeedback(scene,camera,views,controls){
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
 const ember=glow(0xff5714,1.22),spark=glow(0xffed85,.48)
 barrel.add(ember,spark);barrel.visible=false
 views.get('1-0').turret.add(barrel)
 let current,fragments=[],prints=[],cursor=0
 const compact=compactScore(),tracers=tracerPool(scene,camera)
 const lastTrack=new Map(),attacked=[0,0],kick=new Map(),hurt=new Map()
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const blasts=blastPool(scene,camera,reduced)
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
  blasts(m,events)
  if(!reduced)tracers(m)
  const now=m.time,live=m.status==='playing'||m.status==='paused'
  for(const e of events){
   if(e.type==='experience'){
    const item=labels[cursor++%labels.length]
    Object.assign(item,{x:e.x,z:e.z,until:now+.95,target:null})
    item.node.textContent=e.promoted?'★ '+RANKS[e.level-1].name:'+'+e.points+' ★'
    item.node.style.color='#ffdf62'
   }
   if(e.type==='fire')kick.set(e.barrel?e.id+'/'+e.barrel:e.id,now)
   if(e.type==='baseDamage')attacked[1-e.attacker.team]=now+2
   if(e.type==='shield_absorb'&&!e.appliedDamage){
    const shield=labels[cursor++%labels.length]
    Object.assign(shield,{x:e.x,z:e.z,until:now+.74,target:null})
    shield.node.textContent='Броня'
    shield.node.style.color='#a8edff'
   }
   if(e.type==='hit'&&e.appliedDamage){
    hurt.set(e.target,now)
    // Merge rapid hits on one vehicle so adjacent numbers do not overlap.
    const prior=labels.find(l=>l.target===e.target&&l.until>now+.39)
    const item=prior||labels[cursor++%labels.length]
    const total=(prior?.total||0)+e.appliedDamage
    Object.assign(item,{x:e.x,z:e.z,until:now+.74,target:e.target,total})
    item.node.textContent='−'+total
    item.node.style.color=e.target===String(m.localTeam??0)+'-0'?'#ff9f86':e.attacker?.id===String(m.localTeam??0)+'-0'?'#fff199':e.team?'#fff9cc':'#ffcab0'
   }
   if(!reduced&&['destroy','death','impact','hit'].includes(e.type)){
    const kind=e.type==='destroy'?wallMaterial(m.walls.find(w=>w.id===e.id)):null
    const colors=kind==='hedge'?[0xa6d342,0x4d8b32,0x96ba36]:kind==='crate'?[0xaa5e31,0xffc074,0x733b20]:e.type==='destroy'?[0xb04c31,0xf9975f,0xd16845]:[0xffce4a,0xff9b1a,0xffed99]
    const n=kind==='hedge'?19:e.type==='destroy'?9:e.type==='death'?13:4
    const chunk=kind==='brick'||kind==='crate'
    for(let j=0;j<n;j++){
     const a=j*2.399+now,speed=.65+((j*7)%11)*.15
     fragments.push({leaf:kind==='hedge',x:e.x,z:e.z,t:now,vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,vy:1.45+(j%5)*.51,size:(chunk&&j%3===0?.255:n>10?.13:.064)*(1+.21*(j%3)),color:new T.Color(colors[j%3])})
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
   if(view.setRank)view.setRank(tankLevel(u))
   if(view.twinBarrels&&tankLevel(u)===3){
    for(const [i,gun] of view.twinBarrels.entries()){
     const elapsed=now-(kick.get(u.id+'/'+(i?1:-1))??-1)
     gun.position.z=reduced?0:-.066*Math.max(0,1-elapsed/.15)
     gun.children[0].visible=live&&elapsed<.105
    }
   }
   const recoil=Math.max(0,1-(now-(kick.get(u.id)??-1))/.17)
   const hit=Math.max(0,1-(now-(hurt.get(u.id)??-1))/.18)
   view.turret.position.set(-Math.sin(u.turret)*.071*recoil,hit*.05,-Math.cos(u.turret)*.071*recoil)
   view.body.rotation.z=reduced?0:hit*.072
   if(!live||!u.hp||u.kind!=='tank')continue
   const pos=lastTrack.get(u.id)
   if(pos&&Math.hypot(u.x-pos.x,u.z-pos.z)<.13)continue
   lastTrack.set(u.id,{x:u.x,z:u.z})
   const tread=.31*view.body.scale.x
   for(const sign of [-1,1])prints.push({x:u.x+sign*tread*Math.cos(u.yaw),z:u.z-sign*tread*Math.sin(u.yaw),yaw:u.yaw,time:now})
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
   dummy.scale.set(k*1.44,p.leaf?k*.27:k,k*.87);dummy.updateMatrix()
   particles.setMatrixAt(i,dummy.matrix);particles.setColorAt(i,p.color)
  })
  particles.instanceMatrix.needsUpdate=true
  if(particles.instanceColor)particles.instanceColor.needsUpdate=true
  const mine=m.localTeam??0
  const player=m.units.find(u=>u.team===mine&&u.kind==='tank'),enemy=m.units.find(u=>u.team!==mine&&u.kind==='tank')
  if(barrel.parent!==views.get(enemy.id).turret)views.get(enemy.id).turret.add(barrel)
  const until=enemy.brain?.windingUp?enemy.brain.readyAt-now:enemy.primedUntil>now?enemy.primedUntil-now:Infinity
  const flash=1-(now-(kick.get(enemy.id)??-1))/.135
  const charging=m.bot&&until<=.42&&until>=-.04
  barrel.position.x=tankLevel(enemy)===3?-TWIN_GUN.offset:0
  barrel.position.z=tankLevel(enemy)===3?TWIN_GUN.tip:.625
  barrel.visible=m.status==='playing'&&enemy.hp>0&&(charging||flash>0)
  if(barrel.visible){
   const heat=Math.max(0,1-Math.max(0,until)/.42)
   // A warm-up stays smaller than the discharge. Keep it visible on
   // short viewports without adding any target indicator to the ground.
   const phone=Math.min(1.24,Math.max(1,480/viewport.clientHeight))
   barrel.scale.setScalar(phone*(reduced?.55:flash>0?.78+.57*flash:.4+.41*heat))
  }
  pointer.visible=live&&player.hp>0
  pointer.position.set(player.x,1.28*RANKS[tankLevel(player)-1].scale,player.z-.12)
 }
 function hud(m,tanks,events,notice){
  const p=tanks[m.localTeam??0],t=m.time
  const mobile=compact(m,tanks,attacked)
  for(const u of tanks){
   const shown=u.team===0&&m.localTeam===1?p:u
   const delay=usesLauncher(shown)?m.cfg.tankArcDelay:shown.shell==='rapid'?.22:m.cfg.tankShotDelay
   $('ammo'+u.team).style.setProperty('--progress',Math.max(0,100-100*weaponCooldown(shown)/delay)+'%')
   $('baseHealth'+u.team).classList.toggle('underFire',t<attacked[u.team])
  }
  const message=p.hp<=0?'Возвращение через '+Math.max(1,Math.ceil(p.respawn))+' с':t<attacked[p.team]?'База под ударом':t<attacked[1-p.team]?'Атакуем базу соперника':mobile?notice:''
  focus.hidden=m.status!=='playing'||!message
  if(focus.textContent!==message)focus.textContent=message
  if(m.map==='grove'&&m.status==='playing'){
   $('hint').textContent=m.version==='0.3'?controls+' · G — смена оружия для клика · Esc — пауза':'WASD — движение · Пробел — пушка · Esc — пауза'

  }
 }
 return {update,hud}
}

// The local model desk uses the same base and collapsed fort as the game.
export {dressBases,dressFort,fortCollapse,supplyModel}
