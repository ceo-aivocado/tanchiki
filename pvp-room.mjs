// New invitations use a Cloudflare WebSocket room. Old direct links keep
// their original PeerJS transport. The host phone simulates both modes.
const relayURL='wss://tanchiki-duels.duel-relay.workers.dev/v1/'
const rtc={iceServers:[{urls:'stun:stun.l.google.com:19302'}]}
const $=id=>document.getElementById(id)
const randomKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
const number=(v,a,b)=>Number.isFinite(v)?Math.min(b,Math.max(a,v)):0
const cleanControl=c=>{
 const r={x:number(c.x,-1,1),z:number(c.z,-1,1),turn:number(c.turn,-1,1),
  rangeDelta:number(c.rangeDelta,-1,1),manualPads:c.manualPads===true,fire:c.fire===true}
 if(Number.isFinite(c.aim))r.aim=number(c.aim,-Math.PI,Math.PI)
 if(Number.isFinite(c.range))r.range=number(c.range,2,8)
 if(['up','down','split'].includes(c.order))r.order=c.order
 return r
}
const round=v=>Number.isFinite(v)?Math.round(v*1000)/1000:v
// The static geometry, spawn points and navigation graph are already on both
// devices. Ship only changing fields, keeping the same scene objects in place.
const fields=['x','z','yaw','turret','vx','vz','hp','shield','respawn','cooldown','range','high','shell','ammo','armor','assignedLane','stage','rocketCooldown']
function snapshot(m,events){
 return {t:round(m.time),revision:m.navRevision,winner:m.winner,finished:m.status==='finished',paused:m.status==='paused',
  u:m.units.map(u=>fields.map(k=>round(u[k]))),
  b:m.bases.map(b=>[b.hp,b.protected]),o:m.outposts.map(o=>[o.hp,round(o.turret)]),
  w:m.walls.map(w=>w.hp),orders:m.teamOrders,shots:m.shots.map(s=>Object.fromEntries(Object.entries(s).map(([k,v])=>[k,round(v)]))),
  supply:m.supply.nextSpawn,pickups:m.pickups,events}
}
function receiveState(m,s,animate){
 if(!Array.isArray(s.u)||s.u.length!==m.units.length||s.u.some(row=>!Array.isArray(row)||row.length<fields.length)||!Number.isFinite(s.t)||!Array.isArray(s.shots)||s.shots.length>256||!Array.isArray(s.events)||s.events.length>512)throw Error('state')
 m.time=s.t;m.navRevision=s.revision;m.teamOrders=s.orders;m.pickups=s.pickups;m.supply.nextSpawn=s.supply
 const paths=[]
 function track(obj,old){
  if(animate&&Math.hypot(old.x-obj.x,old.z-obj.z)<1.5)paths.push({obj,x:obj.x,z:obj.z,old})
 }
 m.units.forEach((u,i)=>{
  const old={x:u.x,z:u.z,yaw:u.yaw,turret:u.turret,range:u.range}
  fields.forEach((k,j)=>{
   // The guest chooses the weapon locally. An in-flight previous packet
   // must never overwrite a weapon selected during an aiming gesture.
   if(u.id==='1-0'&&(k==='shell'||k==='high'))return
   u[k]=s.u[i][j]
  })
  if(animate&&u.kind==='tank'&&u.hp>0&&Math.hypot(u.x-old.x,u.z-old.z)<1.5){
   const delta=angle=>Math.atan2(Math.sin(angle),Math.cos(angle))
   paths.push({obj:u,x:u.x,z:u.z,old,gun:delta(u.turret-old.turret),hull:delta(u.yaw-old.yaw),range:u.range-old.range})
  }else track(u,old)
 })
 m.bases.forEach((b,i)=>{[b.hp,b.protected]=s.b[i]})
 m.outposts.forEach((o,i)=>{[o.hp,o.turret]=s.o[i]})
 m.walls.forEach((w,i)=>w.hp=s.w[i])
 const prev=new Map(m.shots.map(v=>[v.id,v]))
 m.shots=s.shots
 for(const shot of m.shots)if(prev.has(shot.id))track(shot,prev.get(shot.id))
 if(s.finished){m.winner=s.winner;m.status='finished'}
 return paths
}
export async function openRoom(api){
 const url=new URL(location.href)
 let key=url.hash.slice(1).match(/^duel=([a-f0-9]{32})$/)?.[1]
 const creating=!key
 const relay=creating?url.searchParams.get('net')!=='direct':url.searchParams.get('net')==='cf'
 if(!relay)await import('./vendor/peerjs-1.5.5.min.js')
 if(creating)key=randomKey()
 url.search=relay?'?pvp=1&net=cf':'?pvp=1';url.hash='duel='+key
 history.replaceState(null,'',url)
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('tanchiki/forts/'+key))
 const room='tnk-'+Array.from(new Uint8Array(hash).slice(0,16),b=>b.toString(16).padStart(2,'0')).join('')
 const sid='seat-'+room
 let seat=randomKey()
 try{seat=sessionStorage.getItem(sid)||seat;sessionStorage.setItem(sid,seat)}catch{}
 let peer,link,otherSeat,host=true,active=false,ready=false,otherReady=false,reason='',failed=false
 let socket=null,lastRelay=0,lastCheck=0
 if(relay){
  host=creating
  try{
   if(creating)sessionStorage.setItem(sid+'-host',seat)
   else host=sessionStorage.getItem(sid+'-host')===seat
  }catch{}
 }
 document.body.dataset.transport=relay?'cloudflare':'direct'
 let serial=0,mode='connecting',latest=0,lastSent=0,lastInput=0,roundId=0,guestBusy=false
 let remote={},fire=null,order=null,pending=[],paths=[],receivedAt=0,guestEvents=[],connectingAt=0
 let timer,dialTimer
 const controls=$('play'),card=$('overlay').firstElementChild
 const box=document.createElement('div')
 box.id='duelDesk'
 box.innerHTML='<div id="seats"><span>Бирюза</span><span>Рубин</span></div><div id="invite"><button id="sendInvite">Поделиться</button><button id="copyInvite">Скопировать ссылку</button></div><input id="inviteText" readonly hidden aria-label="Ссылка на бой"><small id="copyHint" role="status"></small>'
 controls.before(box)
 const home=document.createElement('a')
 home.id='exitRoom';home.href='./';home.textContent='Выйти из комнаты'
 controls.after(home)
 // A host who opened a legacy GitHub bookmark keeps their browser session,
 // but new Cloudflare invitations always launch the game on the Worker.
 const inviteURL=relay?new URL('/'+url.search+url.hash,'https://tanchiki-duels.duel-relay.workers.dev').href:url.href
 $('inviteText').value=inviteURL
 async function copy(){
  try{await navigator.clipboard.writeText(inviteURL);$('copyHint').textContent='Ссылка скопирована. Отправь её другу.'}
  catch{$('inviteText').hidden=false;$('inviteText').select();$('copyHint').textContent='Скопируй выделенную ссылку.'}
 }
 $('copyInvite').onclick=copy
 $('sendInvite').hidden=!navigator.share
 $('sendInvite').onclick=async()=>{
  try{await navigator.share({title:'Танчики · Крепости',text:'Сыграем один на один?',url:inviteURL})}
  catch(e){if(e.name!=='AbortError')copy()}
 }
 function paint(){
  const m=api.game(),mine=host?0:1
  m.localTeam=mine
  document.body.dataset.team=String(mine)
  document.body.dataset.connection=mode
  if(m.status==='playing')return
  card.querySelector('.eyebrow').textContent=relay?'Крепости  /  1 × 1  ·  Cloudflare':'Крепости  /  1 × 1'
  const over=m.status==='finished',paused=m.status==='paused'
  const title=failed?'Не удалось войти':mode==='connecting'?'Соединяем игроков…':
   over?m.winner===null?'Ничья':m.winner===mine?'Победа!':'База потеряна':
   paused?'Бой на паузе':active?'Оба в комнате':host?'Пригласи друга':'Ждём друга'
  $('title').textContent=title
  $('message').textContent=reason||(active?
   (ready?'Ждём готовности соперника.':otherReady?'Соперник готов. Твой ход.':paused?'Для продолжения нужны оба игрока.':over?'Нажмите «Реванш» вдвоём, чтобы сыграть ещё раз.':'Разрушь базу соперника. У каждого по два помощника.'):
   mode==='connecting'?'Устанавливаем связь…':host?'Отправь ссылку другу и вернись в эту вкладку.':'Создатель комнаты ещё не подключён.')
  const names=['Бирюза','Рубин']
  Array.from($('seats').children).forEach((s,i)=>{
   const local=mine===i
   s.className=(local||active?'online ':'')+(local?'you':'')
   s.textContent=names[i]+(mode==='connecting'||failed?'':local?' · ты':active?' · друг':' · ждём')+((local?ready:otherReady)?' ✓':'')
  })
  $('invite').hidden=$('seats').hidden=failed||mode==='connecting'
  $('invite').hidden||=active||!host
  if($('invite').hidden){$('copyHint').textContent='';$('inviteText').hidden=true}
  controls.hidden=!failed&&!active
  controls.disabled=ready&&!failed
  controls.textContent=failed?'Попробовать снова':ready?'Ты готов ✓':over?'Реванш':paused?'Продолжить':'Готов к бою'
 }
 function send(data){
  if(!link?.open)return false
  try{link.send(data);return true}catch{return false}
 }
 function neutral(){
  remote={};order=fire=null;pending=[];guestEvents=[];paths=[];lastSent=lastInput=0
  ready=otherReady=false
 }
 function freeze(msg=''){
  neutral();reason=msg
  if(api.game().status==='playing')api.setStatus('paused')
  paint()
 }
 function pause(){
  if(!active||api.game().status!=='playing'&&!ready)return
  send({type:'pause'});freeze()
 }
 function drop(msg){
  active=false;mode='waiting'
  const old=link;link=null;if(!relay)old?.close()
  freeze(msg)
 }
 function fail(msg){
  failed=true;mode='failed';clearTimeout(dialTimer)
  drop(msg);mode='failed';paint()
  socket?.close()
 }
 function go(fresh,id){
  neutral();roundId=id;reason=''
  if(fresh)api.restart()
  api.game().localTeam=host?0:1
  api.setStatus('playing')
  if(document.hidden||api.portrait())pause()
 }
 function tryStart(){
  if(!host||!ready||!otherReady||!active)return
  if(document.hidden||api.portrait()){pause();return}
  const fresh=api.game().status==='finished'
  const id=roundId+1
  if(send({type:'start',fresh,id,handling:api.handling()}))go(fresh,id)
 }
 controls.addEventListener('click',e=>{
  e.stopImmediatePropagation()
  if(failed){location.reload();return}
  if(!active||ready||api.portrait())return
  api.unlock();ready=true;reason=''
  send({type:'ready',handling:api.handling()});paint();tryStart()
 },true)
 function onPacket(p){
  if(!p||typeof p.type!=='string')return
  latest=performance.now()
  if(p.type==='ping'){send({type:'pong'});return}
  if(p.type==='pause'){if(api.game().status!=='finished')freeze();return}
  const m=api.game()
  if(!host&&p.type==='handling'&&m.status!=='playing'){
   ready=otherReady=false
   api.setHandling(p.handling)
   reason='Создатель изменил настройки. Подтверди готовность.'
   paint();return
  }
  if(p.type==='ready'&&m.status!=='playing'){
   if(!Number.isFinite(p.handling?.reload)){
    reason='У соперника старая версия игры. Попроси его обновить страницу и снова открыть приглашение.'
    paint();return
   }
   // A ready message and a settings change can cross in flight.
   if(host&&p.handling&&(p.handling.move!==api.handling().move||p.handling.turn!==api.handling().turn||p.handling.reload!==api.handling().reload))return
   otherReady=true;paint();tryStart();return
  }
  if(!host&&p.type==='start'&&ready&&m.status!=='playing'&&Number.isSafeInteger(p.id)){
   api.setHandling(p.handling);go(p.fresh,p.id);return
  }
  if(m.status!=='playing'||p.id!==roundId)return
  if(host&&p.type==='input'&&p.c){
   const c=cleanControl(p.c)
   c.shell=['arc','direct','rocket','rapid'].includes(p.c.shell)?p.c.shell:'direct'
   c.high=p.c.high!==false
   if(c.fire)fire=c
   if(c.order)order=c.order
   remote=c;lastInput=latest
  }else if(!host&&p.type==='state'){
   try{
    paths=receiveState(m,p.s,!p.s.finished)
    receivedAt=latest
    guestEvents.push(...p.s.events)
    if(p.s.finished){ready=otherReady=false;api.finish(guestEvents);guestEvents=[];paint()}
   }catch{fail('Версии игры различаются. Откройте ссылку заново.')}
  }
 }
 function connected(c){
  link=c;active=true;mode='connected';reason='';latest=performance.now()
  failed=false;retries=0;clearTimeout(dialTimer);neutral()
  if(host)send({type:'welcome',handling:api.handling(),s:snapshot(api.game(),[])})
  paint()
 }
 // Keep the relay socket while a peer leaves and re-enters. No invitation
 // fragment is sent to the Worker, only its digest and a per-tab seat.
 function openRelay(){
  if(failed)return
  connectingAt=lastRelay=lastCheck=performance.now()
  mode='connecting';paint()
  const ws=socket=new WebSocket(relayURL+room,(host?'host.':'guest.')+seat)
  const channel={
   get open(){return ws===socket&&ws.readyState===WebSocket.OPEN},
   get dataChannel(){return ws},
   send(data){ws.send(JSON.stringify(data))}
  }
  ws.onmessage=({data})=>{
   if(ws!==socket||failed)return
   lastRelay=performance.now()
   if(data==='ok')return
   if(data==='waiting'||data==='left'){
    retries=0
    drop(data==='left'?'Связь прервалась. Ждём возвращения соперника.':'')
    return
   }
   if(data==='paired'){
    if(active)drop('Восстанавливаем связь…')
    mode='connecting';connectingAt=performance.now();paint()
    if(!host)channel.send({type:'join',seat})
    return
   }
   let p
   try{p=JSON.parse(data)}catch{return}
   if(active){onPacket(p);return}
   if(host&&p.type==='join'){
    if(otherSeat&&otherSeat!==p.seat){channel.send({type:'full'});return}
    otherSeat=p.seat
    connected(channel)
   }else if(!host&&p.type==='welcome'){
    try{
     api.setHandling(p.handling);receiveState(api.game(),p.s,false)
     api.setStatus(p.s.finished?'finished':p.s.paused?'paused':'intro')
     connected(channel)
    }catch{fail('Обновите игру на обоих устройствах.')}
   }else if(p.type==='full')fail('Оба места заняты. Создай новую комнату.')
  }
  ws.onclose=e=>{
   if(ws!==socket||failed)return
   if(e.code===4003||e.code===4004){fail('Оба места заняты. Вернись в свою вкладку или создай новую комнату.');return}
   reconnectRelay()
  }
 }
 function reconnectRelay(){
  const old=socket;socket=null;old?.close()
  clearTimeout(dialTimer)
  if(++retries>5){fail('Нет связи с Cloudflare. Проверь интернет и повтори вход.');return}
  drop('Восстанавливаем связь с Cloudflare…')
  mode='connecting';paint()
  dialTimer=setTimeout(openRelay,Math.min(retries*800,4000))
 }
 function bind(c,inbound){
  let claimed=false
  const timeout=setTimeout(()=>{if(!claimed)c.close()},18000)
  c.on('open',()=>{if(!inbound)c.send({type:'join',key,seat,protocol:1})})
  c.on('data',p=>{
   if(claimed){if(c===link)onPacket(p);return}
   if(!p||!c.open)return
   if(inbound){
    if(p.type!=='join'||p.key!==key||p.protocol!==1||typeof p.seat!=='string'||p.seat.length!==32){c.close();return}
    if(active&&p.seat===otherSeat){
     if(performance.now()-latest<2300){
      c.send({type:'retry'});setTimeout(()=>c.close(),500);return
     }
     drop('Повторное подключение…')
    }
    if(active||otherSeat&&p.seat!==otherSeat){
     c.send({type:'full'});setTimeout(()=>c.close(),550);return
    }
    otherSeat=p.seat
   }else{
    if(p.type==='retry'){c.close();retry();return}
    if(p.type==='full'){fail('Оба места заняты. Для другой пары создай новую комнату.');c.close();return}
    if(p.type!=='welcome'||active||failed){c.close();return}
    try{
     api.setHandling(p.handling);receiveState(api.game(),p.s,false)
     api.setStatus(p.s.finished?'finished':p.s.paused?'paused':'intro')
    }catch{fail('Обновите игру на обоих устройствах.');return}
   }
   claimed=true;clearTimeout(timeout);connected(c)
  })
  const closed=()=>{
   clearTimeout(timeout)
   if(link!==c)return
   drop('Связь прервалась. Ждём возвращения соперника.')
   if(!host&&!failed)retry()
  }
  c.on('error',closed);c.on('close',closed)
 }
 let retries=0
 function retry(){
  if(failed||active||host)return
  clearTimeout(dialTimer)
  if(++retries>4){fail('Нет связи с другом. Проверьте, что его вкладка открыта, и повторите вход.');return}
  dialTimer=setTimeout(dial,1600)
 }
 function dial(){
  if(active||host||failed)return
  if(!peer?.open){retry();return}
  const c=peer.connect(room,{serialization:'json',reliable:true})
  if(!c){retry();return}
  bind(c,false)
  clearTimeout(dialTimer)
  dialTimer=setTimeout(()=>{if(!active){c.close();retry()}},15000)
 }
 function open(asHost){
  const attempt=++serial
  host=asHost;connectingAt=performance.now();mode='connecting';paint()
  peer?.destroy()
  try{peer=new Peer(asHost?room:'tnk-g-'+randomKey(),{debug:0,config:rtc})}
  catch{fail('Этот браузер не поддерживает соединение. Открой ссылку в Safari или Chrome.');return}
  peer.on('open',()=>{
   if(serial!==attempt||failed||active)return
   if(host){mode='waiting';reason='';paint()}
   else dial()
  })
  peer.on('connection',c=>{if(host&&serial===attempt&&!failed)bind(c,true);else c.close()})
  peer.on('error',e=>{
   if(serial!==attempt||failed||active)return
   if(e.type==='unavailable-id'&&host){if(otherSeat)fail('Комната уже занята. Создай новую игру.');else open(false);return}
   if(!host&&e.type==='peer-unavailable'){retry();return}
   if(e.type==='webrtc'||e.type==='network')return
   fail('Не удалось связаться с комнатой. Проверь подключение и повтори вход.')
  })
  peer.on('disconnected',()=>{
   if(serial!==attempt||failed)return
   if(!active&&mode!=='connecting'){mode='connecting';connectingAt=performance.now();paint()}
   setTimeout(()=>{if(peer.disconnected&&!peer.destroyed&&serial===attempt&&!failed)peer.reconnect()},1200)
  })
 }
 function watch(){
  if(failed)return
  const now=performance.now(),age=now-latest
  if(relay){
   if(!socket)return
   if(now-lastRelay>12500||(mode==='connecting'&&now-connectingAt>14000)||(active&&age>10500)){
    reconnectRelay();return
   }
   if(socket.readyState===WebSocket.OPEN&&now-lastCheck>5000){
    socket.send('check');lastCheck=now
   }
  }
  if(active){
   if(age>2600&&api.game().status==='playing'){
    send({type:'pause'});freeze('Потеряна связь. Бой остановлен.')
   }
   if(age>10500){
    drop('Соперник отключился. Ждём его возвращения.')
    if(!host)retry()
   }else send({type:'ping'})
  }else if(!relay&&mode==='connecting'&&performance.now()-connectingAt>23000){
   fail('Прямое соединение не установлено. Оставьте обе вкладки открытыми. Попробуйте Wi-Fi вместо мобильной сети.')
  }
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){pause();return}
  watch()
 })
 window.addEventListener('pagehide',e=>{
  if(e.persisted){pause();return}
  clearInterval(timer);clearTimeout(dialTimer);serial++;peer?.destroy()
  const old=socket;socket=null;old?.close()
 })
 if(relay)openRelay();else open(true)
 timer=setInterval(watch,850)
 return {
  get guest(){return !host},get ready(){return ready},paint,pause,
  handlingChanged(){
   if(!host||ready||!active||api.game().status==='playing')return
   otherReady=false
   send({type:'handling',handling:api.handling()});paint()
  },
  hostControls(local){
   const current=performance.now()-lastInput<350
   const cmd=current?(fire||remote):{}
   const u=api.game().units.find(u=>u.id==='1-0')
   if(cmd.shell){
    u.shell=['rocket','rapid'].includes(cmd.shell)&&!u.ammo[cmd.shell]?'direct':cmd.shell
    u.high=cmd.high
   }
   const other={...cmd,fire:current&&!!fire,order:current?order:undefined}
   order=fire=null
   return {0:local,1:other}
  },
  publish(now,events){
   const m=api.game(),end=m.status==='finished'
   pending.push(...events)
   if(!active||!end&&(now-lastSent<45||link.dataChannel?.bufferedAmount>48000))return
   if(end){ready=otherReady=false}
   if(send({type:'state',id:roundId,s:snapshot(m,pending)})){pending=[];lastSent=now}
  },
  guestFrame(now,c){
   const m=api.game(),u=m.units.find(u=>u.id==='1-0')
   if(c.fire||c.order||now-lastSent>=30){
    if(send({type:'input',id:roundId,c:{...c,shell:u.shell,high:u.high}}))lastSent=now
   }
   const f=number((now-receivedAt)/50,0,1)
   // Interpolate both guns from the host's simulation, including the
   // guest's own sight. Local aim is an order, not an instant gun bearing.
   for(const {obj,x,z,old,gun,hull,range} of paths){
    obj.x=old.x+(x-old.x)*f;obj.z=old.z+(z-old.z)*f
    if(gun!==undefined){
     obj.turret=old.turret+gun*f
     obj.yaw=old.yaw+hull*f
     obj.range=old.range+range*f
    }
   }
   const batch=guestEvents;guestEvents=[];return batch
  }
 }
}
