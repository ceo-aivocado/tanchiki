import {create,step,dir,dist,clamp,delta,ROUND} from './battle.mjs?orchard3d'
import {createView} from './view.mjs?sunlane'
import {connect,invitation} from './room.mjs?orchard3d'
const $=id=>document.getElementById(id),touch=matchMedia('(pointer:coarse),(hover:none)').matches
let m=create(),view,state='menu',team=0,net=null
let dtBank=0,last=0,tip='',tipEnd=0,muted=false,audio,noise,heldMouse,mouse,queued,aim,range=152
const pointers=new Map(),keys=new Set()
const me=()=>m.units[team],away=()=>m.units[1-team]
const how=touch?'Слева — движение. Веди пальцем справа, чтобы навести ствол. Потяни кнопку оружия и отпусти для выстрела.':'WASD или стрелки — движение. Мышь — прицел. Пробел или ЛКМ — пушка. Правый ⌘, Ctrl или ПКМ — ракета.'
$('how').textContent=how
function unlock(){
 if(muted)return
 try{
  if(!audio){
   audio=new (window.AudioContext||window.webkitAudioContext)()
   noise=audio.createBuffer(1,audio.sampleRate,audio.sampleRate)
   const data=noise.getChannelData(0)
   for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
  }
  audio.resume().catch(()=>{})
 }catch{muted=true}
}
function sound(e){
 if(!audio||muted||e.type==='hit')return
 const t=audio.currentTime,fire=e.type==='fire',dur=e.type==='kill'?.94:fire?.38:.28
 const vol=clamp(1-dist(e,me())/640,.07,.75)
 const low=audio.createOscillator(),env=audio.createGain()
 low.type='triangle';low.frequency.setValueAtTime(fire?146:85,t);low.frequency.exponentialRampToValueAtTime(31,t+dur)
 env.gain.setValueAtTime(vol*.76,t);env.gain.exponentialRampToValueAtTime(.0001,t+dur)
 low.connect(env).connect(audio.destination);low.start(t);low.stop(t+dur)
 const src=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain()
 src.buffer=noise;filter.type='lowpass';filter.frequency.setValueAtTime(fire?2400:1250,t);filter.frequency.exponentialRampToValueAtTime(150,t+dur)
 gain.gain.setValueAtTime(vol*.9,t);gain.gain.exponentialRampToValueAtTime(.0001,t+dur)
 src.connect(filter).connect(gain).connect(audio.destination);src.start(t);src.stop(t+dur)
}
$('sound').onclick=()=>{muted=!muted;$('sound').textContent=muted?'Звук выкл.':'Звук вкл.';unlock()}
function neutral(){
 keys.clear();pointers.clear();heldMouse=mouse=queued=aim=null;range=152
 $('stick').firstElementChild.style.transform=''
 for(const id of ['gun','rocket'])$(id).classList.remove('held')
}
function mode(next){
 state=next;document.body.dataset.mode=next
 $('tour').hidden=true
 neutral();dtBank=0;last=performance.now()
 $('menu').hidden=next==='playing';$('hud').hidden=next!=='playing'
 $('field').style.cursor=next==='playing'?'crosshair':'auto'
 if(next==='playing')return
 if(net){$('play').disabled=false;$('play').textContent='Готов'}
 else $('duel').hidden=next==='pause'
 if(next==='pause'){
  $('title').textContent='Пауза';$('message').textContent='Осталось '+clock()+'   ·   Счёт '+score()
  $('play').textContent='Продолжить'
 }
 if(next==='end'){
  const diff=m.score[team]-m.score[1-team]
  $('title').textContent=diff===0?'Ничья':diff>0?'Победа':'Поражение'
  $('message').textContent='Итоговый счёт   '+score()+'   ·   Время вышло'
  $('play').textContent=net?'Реванш':'Ещё бой'
 }
}
function online(){
 $('tour').hidden=true
 team=invitation()?1:0
 $('leave').hidden=false
 $('how').textContent=team?'Ты управляешь танком с красной полосой.':'Ты управляешь танком с бирюзовой полосой.'
 function status(msg,ready,link){
  $('play').disabled=!ready
  $('play').hidden=!ready&&!msg.startsWith('Ждём готовности')
  $('play').textContent=ready?'Готов':'Ждём…'
  $('duel').hidden=!link
  $('invite').hidden=true
  $('message').textContent=msg
  if(!link)return
  $('duel').textContent=navigator.share?'Пригласить друга':'Копировать ссылку'
  $('duel').onclick=async()=>{
   try{
    if(navigator.share)await navigator.share({title:'Три моста · Дуэль',url:link})
    else {await navigator.clipboard.writeText(link);$('duel').textContent='Ссылка скопирована'}
   }catch(e){
    if(e.name==='AbortError')return
    $('invite').value=link;$('invite').hidden=false;$('invite').select()
   }
  }
 }
 net=connect({game:()=>m,fresh:()=>state!=='pause'&&m.t===0||m.done,playing:()=>state==='playing',
  play:start,stop(){if(state==='playing')mode('pause')},events,status})
}
function score(){return m.score[team]+' : '+m.score[1-team]}
function clock(){
 const n=Math.max(0,Math.ceil(ROUND-m.t))
 return [Math.floor(n/60),n%60].map(v=>String(v).padStart(2,'0')).join(':')
}
function start(fresh=true){
 if(fresh){m=create();tipEnd=0;view.reset()}
 mode('playing')
 hud();view.render(m,team,0,false,range)
}
function pause(){
 if(state==='playing'){mode('pause');net?.pause()}
}
$('pause').onclick=pause
$('play').onclick=()=>{unlock();if(net)net.ready();else start(state!=='pause')}
window.addEventListener('blur',pause)
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
window.addEventListener('resize',()=>{if(innerHeight>innerWidth)pause()})
window.addEventListener('contextmenu',e=>e.preventDefault())
for(const name of ['gesturestart','gesturechange','gestureend','touchmove'])document.addEventListener(name,e=>e.preventDefault(),{passive:false})
function fire(rocket,wait=false){
 queued={rocket,until:m.t+(wait?1.35:.16),wait}
}
window.addEventListener('keydown',e=>{
 if(e.code==='Escape'){pause();return}
 if(state!=='playing'||!['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','MetaRight','ControlRight'].includes(e.code))return
 e.preventDefault();keys.add(e.code)
 if(!e.repeat&&['ControlRight','MetaRight','Space'].includes(e.code))fire(e.code!=='Space')
})
window.addEventListener('keyup',e=>{keys.delete(e.code);if(e.key==='Meta')keys.clear()})
function pointer(e){
 const p=pointers.get(e.pointerId)
 if(!p){
  if(e.pointerType==='mouse'&&state==='playing'){mouse={x:e.clientX,y:e.clientY}}
  return
 }
 const x=e.clientX-p.x,y=e.clientY-p.y,d=Math.hypot(x,y)
 if(p.id==='stick'){
  const r=$('stick').offsetWidth*.38
  p.dx=x/Math.max(d,r);p.dy=y/Math.max(d,r)
  $('stick').firstElementChild.style.transform='translate('+p.dx*r+'px,'+p.dy*r+'px)'
 }else if(d>9){
  const a=view.direction(x,y).theta
  aim=p.dragged?delta(aim+delta(a-aim)*.39):a
  p.dragged=true;mouse=null;range=175
 }
}
window.addEventListener('pointerdown',e=>{
 if(state!=='playing'||e.target.closest('#pause'))return
 const btn=e.target.closest('#weapons button')
 if(e.pointerType==='mouse'&&!btn){
  pointer(e);heldMouse=e.button===2?'rocket':'gun';fire(heldMouse==='rocket');return
 }
 const id=btn?.id||(e.clientX<innerWidth*.46?'stick':'look')
 if([...pointers.values()].some(p=>p.id===id))return
 let x=e.clientX,y=e.clientY
 if(id==='stick'&&e.target.closest('#stick')){
  const rect=$('stick').getBoundingClientRect();x=rect.x+rect.width/2;y=rect.y+rect.height/2
 }
 pointers.set(e.pointerId,{id,x,y,dx:0,dy:0})
 btn?.classList.add('held');e.target.setPointerCapture?.(e.pointerId);pointer(e)
})
window.addEventListener('pointermove',pointer)
function up(e){
 if(e.pointerType==='mouse')heldMouse=null
 const p=pointers.get(e.pointerId)
 if(!p)return
 pointers.delete(e.pointerId)
 if(p.id==='stick')$('stick').firstElementChild.style.transform=''
 else if(p.id==='look'){
  if(!p.dragged&&e.type==='pointerup'){mouse={x:e.clientX,y:e.clientY};aim=dir(me(),view.point(mouse.x,mouse.y));mouse=null}
 }else{
  $(p.id).classList.remove('held')
  if(e.type==='pointerup')fire(p.id==='rocket',p.dragged)
 }
}
for(const name of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(name,up)
function command(){
 const down=(a,b)=>Number(keys.has(a)||keys.has(b))
 const p=[...pointers.values()].find(p=>p.id==='stick')
 const x=p?.dx??(down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')),y=p?.dy??(down('KeyS','ArrowDown')-down('KeyW','ArrowUp'))
 if(mouse){
  const dest=view.point(mouse.x,mouse.y)
  aim=dir(me(),dest);range=dist(me(),dest)
 }
 if(queued&&(queued.until<m.t||me().dead))queued=null
 const d=view.direction(x,y)
 const c={x:d.x,y:d.y,aim:aim??me().gun,fire:false,rocket:false}
 if(queued){
  if(!queued.wait||Math.abs(delta(c.aim-me().gun))<.055){c.fire=true;c.rocket=queued.rocket;queued=null}
 }else if(keys.has('Space')||heldMouse==='gun')c.fire=true
 return c
}
function events(list){
 for(const e of list){
  view.event(e,team);sound(e)
  if(e.type==='kill'){
   tip=e.i===team?'Цель уничтожена   +1':'Танк подбит'
   tipEnd=m.t+2
  }
 }
}
const timeEl=document.querySelector('time')
function hud(){
 const u=me()
 timeEl.textContent=clock();timeEl.style.color=m.t>135?'#ffac70':''
 $('own').textContent=m.score[team];$('foe').textContent=m.score[1-team]
 $('armor').querySelector('strong').textContent=u.hp
 $('armor').querySelector('i').style.width=u.hp+'%'
 $('feed').textContent=u.dead?'Танк подбит   ·   Возврат через '+Math.ceil(u.dead):m.t<tipEnd?tip:u.shield?'Защита   '+Math.ceil(u.shield)+' с':''
 for(const [id,value] of [['gun',u.cd],['rocket',u.rc]]){
  $(id).classList.toggle('cool',value>0)
  $(id).querySelector('span').textContent=value>0?(id==='rocket'?Math.ceil(value):value.toFixed(1)):''
 }
}
function frame(now){
 const elapsed=Math.max(0,(now-last)/1000);last=now
 if(state==='playing'){
  if(elapsed>1.5){pause();requestAnimationFrame(frame);return}
  dtBank+=elapsed
  const batch=[]
  while(dtBank>=1/60&&!m.done){
   const cmd=command()
   if(net?.guest)net.control(cmd,now)
   else{
    step(m,1/60,cmd,net?.other())
    batch.push(...m.events.splice(0))
   }
   dtBank-=1/60
  }
  events(batch);net?.publish(m,batch,now)
  view.render(m,team,Math.min(elapsed,.1),false,range);hud()
  if(m.done)mode('end')
 }
 requestAnimationFrame(frame)
}
async function init(){
 view=await createView(m)
 const preview=create()
 Object.assign(preview.units[0],{x:656,y:562,a:-.81,gun:-.62})
 Object.assign(preview.units[1],{x:935,y:411,a:2.53,gun:2.56})
 // The orchard view stages both vehicles near the farm for side-by-side inspection.
 // Only preview coordinates change. Match spawns and the live simulation are untouched.
 const bridgePose=preview.units.map(t=>({...t}))
 const orchardPose=[{x:558,y:528,a:-1.07,gun:-1.05},{x:703,y:421,a:2.21,gun:2.38}]
 const places=[
  [766,545,.35,.63,715],[522,358,-.51,.54,447],
  [1042,299,.74,.58,395],[656,562/.84,-.42,.47,248],
  [665,535,.52,.54,811]
 ]
 let orbit=null,drag=null
 const paint=()=>{if(state==='menu')view.render(preview,team,0,true,152,orbit);else view.render(m,team,0,false,range)}
 const choose=i=>{
  preview.units.forEach((t,j)=>Object.assign(t,(i===4?orchardPose:bridgePose)[j]))
  const [x,z,angle,k,width]=places[i]
  orbit={x,z,angle,k,width}
  for(const b of $('places').children)b.setAttribute('aria-pressed',String(+b.dataset.view===i))
  paint()
 }
 const zoom=f=>{if(orbit){orbit.width=clamp(orbit.width*f,184,890);paint()}}
 function inspect(i){
  $('menu').hidden=true;$('explore').hidden=false;choose(i)
 }
 $('tour').onclick=()=>inspect(0)
 function leave(){
  preview.units.forEach((t,j)=>Object.assign(t,bridgePose[j]))
  orbit=drag=null;$('explore').hidden=true;$('menu').hidden=false;paint()
 }
 $('back').onclick=leave
 $('in').onclick=()=>zoom(.78);$('out').onclick=()=>zoom(1.28)
 $('places').onclick=e=>{if(e.target.dataset.view!==undefined)choose(+e.target.dataset.view)}
 $('explore').onwheel=e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY*.002,-.18,.18)))}
 $('explore').onpointerdown=e=>{
  if(e.target.closest('button'))return
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,...orbit}
  $('explore').setPointerCapture(e.pointerId)
 }
 $('explore').onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return
  orbit.angle=drag.angle+(drag.x-e.clientX)*.008
  orbit.k=clamp(drag.k+(e.clientY-drag.y)*.002,.42,.97)
  paint()
 }
 $('explore').onlostpointercapture=()=>{drag=null}
 window.addEventListener('keydown',e=>{if(orbit&&e.code==='Escape')leave()})
 $('world').addEventListener('webglcontextlost',e=>{e.preventDefault();pause()})
 $('world').addEventListener('webglcontextrestored',()=>requestAnimationFrame(paint))
 paint();window.addEventListener('resize',paint)
 $('play').textContent='Против бота';$('play').disabled=false
 if(invitation())online()
 else {$('duel').hidden=false;$('duel').onclick=online;$('tour').hidden=false}
 const preset=new URLSearchParams(location.search).get('view')
 if(!net&&['3d','garden'].includes(preset)){
  inspect(preset==='garden'?4:0)
 }
 requestAnimationFrame(frame)
}
init().catch(e=>{$('message').textContent='Не удалось загрузить игровую сцену. '+e.message;$('play').textContent='Повторить';$('play').disabled=false;$('play').onclick=()=>location.reload();console.error(e)})
