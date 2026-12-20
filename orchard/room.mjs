// Reuse the existing two-seat relay. Only the host advances the simulation.
import {clamp,delta,dist} from './battle.mjs?orchard3d'
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
const n=(v,b=1)=>Number.isFinite(v)?clamp(v,-b,b):0
export const invitation=()=>location.hash.match(/^#bridges=([a-f0-9]{32})$/)?.[1]
export function connect(api){
 const key=invitation()||token(),guest=!!invitation(),seat=token()
 const invite=new URL(location.href);invite.hash='bridges='+key
 const url='wss://tanchiki-duels.duel-relay.workers.dev/v1/tnk-'+key
 let ws,paired=false,ready=false,remoteReady=false,other={},last=0,tick=0,acc=[],fire=null,otherSeat
 let retry,sequence=0,old=null,received=0,latest=performance.now(),lag=0
 const show=msg=>api.status(msg,paired&&!ready,paired||guest?null:invite.href)
 function send(type,fields={}){
  if(ws.readyState!==1)return false
  ws.send(JSON.stringify({type,...fields}));return true
 }
 function clear(){
  ready=remoteReady=false;other={};fire=old=null;acc=[];tick=last=lag=received=0
 }
 function freeze(text){
  api.stop();clear();show(text)
 }
 function launch(){
  if(guest||!paired||!ready||!remoteReady)return
  const fresh=api.fresh()
  if(send('start',{fresh,seq:++sequence})){clear();api.play(fresh)}
 }
 function apply(s){
  if(!s||!Array.isArray(s.units)||s.units.length!==2||s.units.some(t=>!Number.isFinite(t?.x)||!Number.isFinite(t.y)||!Number.isFinite(t.gun)||!Number.isFinite(t.a))||
   !Array.isArray(s.shots)||s.shots.length>32||!Array.isArray(s.score)||!Array.isArray(s.walls)||s.walls.length!==api.game().walls.length||!Number.isFinite(s.t))return
  const m=api.game()
  old={from:m.units,to:s.units};received=performance.now()
  m.t=s.t;m.score=s.score;m.done=s.done===true;m.shots=s.shots
  m.walls.forEach((w,j)=>w.hp=n(s.walls[j],2))
  if(m.done){m.units=s.units;old=null}
 }
 function pack(m){
  const {t,units,shots,score,done}=m
  return {t,units,shots,score,done,walls:m.walls.map(w=>w.hp)}
 }
 function packet(data){
  latest=performance.now()
  if(data==='ok')return
  if(data==='left'||data==='waiting'){
   paired=false;freeze(guest?'Ждём создателя комнаты…':data==='left'?'Связь прервалась. Ждём возвращения друга.':'Отправь приглашение другу и оставь эту вкладку открытой.');return
  }
  if(data==='paired'){if(guest)send('join',{seat});return}
  let p
  try{p=JSON.parse(data)}catch{return}
  if(!p||typeof p.type!=='string')return
  if(!guest&&p.type==='join'){
   if(otherSeat&&otherSeat!==p.seat){send('full');return}
   otherSeat=p.seat;paired=true;clear()
   send('welcome',{s:pack(api.game())});show('Друг на связи. Оба нажмите «Готов».');return
  }
  if(guest&&p.type==='welcome'){
   paired=true;clear();apply(p.s);show('Ты играешь за красных. Оба нажмите «Готов».');return
  }
  if(p.type==='full'){show('Эта комната уже занята.');return}
  if(!paired)return
  if(p.type==='pause'){freeze('Бой на паузе. Для продолжения нужны оба игрока.');return}
  if(p.type==='ready'&&!api.playing()){remoteReady=true;if(!ready)show('Соперник готов. Твой ход.');launch();return}
  if(guest&&p.type==='start'&&ready){sequence=p.seq;clear();api.play(!!p.fresh);return}
  if(!api.playing()||p.seq!==sequence)return
  if(!guest&&p.type==='input'){
   other={x:n(p.x),y:n(p.y),aim:n(p.aim,Math.PI)};last=performance.now()
   if(p.fire===true)fire={...other,fire:true,rocket:p.rocket===true}
  }
  if(guest&&p.type==='state'){
   apply(p.s)
   if(Array.isArray(p.events))api.events(p.events.filter(e=>Number.isFinite(e?.x)&&Number.isFinite(e.y)).slice(0,48))
  }
 }
 function open(){
  show('Подключаемся к комнате…')
  const s=ws=new WebSocket(url,(guest?'guest.':'host.')+seat)
  s.onopen=()=>{latest=performance.now()}
  s.onmessage=e=>{if(ws===s)packet(e.data)}
  s.onclose=e=>{
   if(ws!==s)return
   paired=false
   if(e.code===4003||e.code===4004){freeze('В комнате уже двое.');return}
   freeze('Восстанавливаем связь…');retry=setTimeout(open,2150)
  }
 }
 open()
 const timer=setInterval(()=>{
  if(ws.readyState===1){
   if(performance.now()-latest>6500)ws.close()
   else ws.send('check')
  }
  if(paired&&api.playing()&&performance.now()-lag>2900&&lag){send('pause');freeze('Соединение запаздывает. Возобновите бой вдвоём.')}
 },1000)
 window.addEventListener('pagehide',e=>{if(!e.persisted){clearTimeout(retry);clearInterval(timer);ws.onclose=null;ws.close()}})
 return {guest,
  ready(){if(!paired||ready)return;ready=true;send('ready');show('Ждём готовности соперника…');launch()},
  pause(){if(paired){send('pause');freeze('Бой на паузе. Для продолжения нужны оба игрока.')}},
  other(){const c=fire||other;fire=null;return performance.now()-last<380?c:{}},
  control(c,now){
   if(c.fire||now-tick>32){send('input',{seq:sequence,...c});tick=now}
   if(old){
    const t=clamp((now-received)/49,0,1)
    api.game().units=old.to.map((b,i)=>{
     const a=old.from[i]
     if(dist(a,b)>60)return b
     return {...b,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,a:a.a+delta(b.a-a.a)*t,gun:a.gun+delta(b.gun-a.gun)*t}
    })
   }
  },
  publish(m,events,now){
   if(guest){lag=received||now;return}
   lag=last||now
   acc.push(...events)
   if(m.done||now-tick>46&&ws.bufferedAmount<32000){
    send('state',{s:pack(m),seq:sequence,events:acc.splice(0)});tick=now
   }
  }
 }
}
