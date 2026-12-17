import * as THREE from './vendor/three.module.js';
import {createMatch,tankLevel,RANKS,handlingLimits,applyHandling,weaponCooldown,start,setPaused,step,trajectory,projectilePose,VERSIONS,availableWeapons} from './hybrid-state.mjs?v=grove-17';
import {BUILD_ID,DEFENSE,PROFILES,ARMOR,MAPS,mapRoad,supplyForecast,parseSeed} from './hybrid-experiments.mjs?v=20261008-t040-1';
import {createRun,recordStep,recordEvent,finishRun,createStore} from './hybrid-session.mjs?v=20261008-t040-1';
const $=id=>document.getElementById(id),viewport=$('viewport');
const params=new URLSearchParams(location.search);
const online=params.get('pvp')==='1';
let room=null;
if(online){
 for(const [k,v] of Object.entries({art:'grove',experiment:'combined',map:'abc-forts-v1',bot:'0',v:'0.3',seed:'20261006'}))params.set(k,v);
 params.delete('review');
 document.body.classList.add('online');
}
const myTeam=()=>match.localTeam??0;
const myTank=()=>match.units.find(u=>u.kind==='tank'&&u.team===myTeam());
const useGrove=(params.get('art')??document.body.dataset.art)==='grove'&&params.get('review')!=='tank';
let art=null,dirty=true,mouseFire=null;
const difficulty=['relaxed','normal','veteran'].includes(params.get('difficulty'))?params.get('difficulty'):'normal';
function classicMap(value){
 if(useGrove&&(!value||value==='grove'||MAPS[value]))return 'grove';
 return value==='lanes'?'lanes':'maze';
}
let requestedExperiment=PROFILES[params.get('experiment')]?params.get('experiment'):'legacy',setupError='',initialSeed=20261006;try{initialSeed=parseSeed(params.get('seed'));}catch(e){setupError=e.message;}
const initialVersion=VERSIONS.includes(params.get('v'))?params.get('v'):VERSIONS.at(-1);if(requestedExperiment!=='legacy'&&initialVersion!=='0.3')setupError='Этот вариант работает в версии 0.3. Нажми «Перейти на 0.3».';
let run=null,pendingOrders={},lastSavedSecond=-1;
const runStore=createStore({getItem(key){return window.localStorage.getItem(key);},setItem(key,val){window.localStorage.setItem(key,val);}});
let match=createMatch({version:VERSIONS.includes(params.get('v'))?params.get('v'):VERSIONS.at(-1),bot:params.get('bot')!=='0',map:requestedExperiment==='combined'?params.get('map'):classicMap(params.get('map')),experiment:initialVersion==='0.3'?requestedExperiment:'legacy',config:{seed:initialSeed,...(useGrove?{adaptiveGuard:true,difficulty}:{})}});
const handlingKey='tanchiki-handling-v1';
let savedHandling;
try{savedHandling=JSON.parse(localStorage.getItem(handlingKey));}catch{}
let handling=applyHandling(match,savedHandling);
// Aim feel and display resolution belong to this device, even when joining a duel.
const deviceKey='tanchiki-device-v1';
const defaultAim=50;
let aimSensitivity=defaultAim,quality='native';
try{
 const local=JSON.parse(localStorage.getItem(deviceKey));
 if(local?.aim>=5&&local.aim<=100&&Number.isFinite(local.aim))aimSensitivity=local.aim;
 if(['native','4k','eco'].includes(local?.quality))quality=local.quality;
}catch{}
let keys=new Set(),pointers=new Map(),tapUntil=new Map(),released=new Set(),pendingFire=false,fireGesture=null,stickGesture=null,stick={x:0,z:0},stickAim=null,aimPoint=null,accumulator=0,last=performance.now(),muted=true,soundChosen=false,audio,notice='',noticeUntil=0,endReveal=0;
let quarterTurn=0;
const portrait=matchMedia('(orientation:portrait) and (max-width:900px), (orientation:portrait) and (pointer:coarse)');
const scene=new THREE.Scene();scene.background=new THREE.Color(0x668645);
const camera=new THREE.OrthographicCamera(-12,12,8,-8,.1,100);camera.position.set(0,24,14);camera.lookAt(0,0,0);
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;viewport.prepend(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xf2f4d9,0x3b5734,1.5));
const sun=new THREE.DirectionalLight(0xffe7b8,3);sun.position.set(10,19,-9);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-13;sun.shadow.camera.right=13;sun.shadow.camera.top=11;sun.shadow.camera.bottom=-11;sun.shadow.normalBias=.025;scene.add(sun);
const colors=[0x24bbce,0xe45b78],materials=new Map();
function mat(color){if(!materials.has(color))materials.set(color,new THREE.MeshStandardMaterial({color,roughness:.75,flatShading:true}));return materials.get(color);}
const boxGeo=new THREE.BoxGeometry(1,1,1),wheelGeo=new THREE.CylinderGeometry(1,1,1,10),leafGeo=new THREE.DodecahedronGeometry(1,0),rockGeo=new THREE.IcosahedronGeometry(1,0),ballGeo=new THREE.SphereGeometry(.08,8,6),ringGeo=new THREE.TorusGeometry(1,.025,4,40),noseGeo=new THREE.CylinderGeometry(0,1,1,6);
// Reuse the original prototype's shared bevelled hull construction and polygon palette.
const hullShape=new THREE.Shape();hullShape.moveTo(-.5,-.5);hullShape.lineTo(.5,-.5);hullShape.lineTo(.5,.5);hullShape.lineTo(-.5,.5);hullShape.closePath();
const hullGeo=new THREE.ExtrudeGeometry(hullShape,{depth:.8,bevelEnabled:true,bevelThickness:.1,bevelSize:.08,bevelSegments:1,steps:1});hullGeo.rotateX(Math.PI/2);hullGeo.center();hullGeo.computeBoundingBox();const hullSize=hullGeo.boundingBox.getSize(new THREE.Vector3());hullGeo.scale(1/hullSize.x,1/hullSize.y,1/hullSize.z);
function mesh(parent,geo,color,x,y,z,sx=1,sy=1,sz=1){const o=new THREE.Mesh(geo,mat(color));o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
function box(p,c,x,y,z,sx,sy,sz){return mesh(p,boxGeo,c,x,y,z,sx,sy,sz);}
const scenery=new THREE.Group();scene.add(scenery);
box(scenery,0x436a37,0,-.275,0,22,.5,14);
const tiles=new THREE.InstancedMesh(boxGeo,mat(0xffffff),19*11),dummy=new THREE.Object3D();tiles.receiveShadow=true;
for(let row=0,n=0;row<11;row++)for(let col=0;col<19;col++,n++){
 const x=col-9,z=row-5;dummy.position.set(x,-.025,z);dummy.scale.set(.998,.03,.998);dummy.updateMatrix();tiles.setMatrixAt(n,dummy.matrix);
 const lane=Math.abs(Math.abs(z)-3.5)<1;tiles.setColorAt(n,new THREE.Color(lane?[0xb1b47c,0xb8b882][n%2]:[0x739844,0x7b9e47,0x81a64b][n%3]));
}scenery.add(tiles);let floorKey='';
for(let i=0;i<30;i++){
 const x=-10.3+(i%15)*1.48,z=i<15?-6.6:6.6;
 for(let j=0;j<3;j++)mesh(scenery,leafGeo,[0x44772e,0x699828,0x8faf37][j],x+(j-1)*.22,.25+j*.1,z,.35,.35,.38);
 if(i%2===0)mesh(scenery,rockGeo,0xa0a88c,x+.45,.13,z,.22,.2,.28);
}
const wallViews=new Map(),baseViews=[],unitViews=new Map(),shotViews=new Map(),pickupViews=new Map(),flashes=[];
function createTank(u){
 const root=new THREE.Group(),body=new THREE.Group(),turret=new THREE.Group();root.add(body,turret);scene.add(root);const c=colors[u.team],scale=u.kind==='tank'?1:.66;
 for(const side of [-1,1]){
  box(body,0x24453e,side*.28,.14,0,.18,.25,.76);
  for(let j=-2;j<=2;j++){const wheel=mesh(body,wheelGeo,0x738675,side*.385,.14,j*.14,.075,.03,.075);wheel.rotation.z=Math.PI/2;}
  mesh(body,hullGeo,c,side*.28,.28,0,.19,.06,.74);
 }
 mesh(body,hullGeo,c,0,.28,0,.6,.25,.69);box(body,0x275950,0,.414,-.22,.28,.025,.12);
 mesh(turret,hullGeo,c,0,.48,0,.48,.23,.45);
 mesh(turret,wheelGeo,0x345f4b,-.06,.62,-.05,.105,.03,.105);
 const cannon=mesh(turret,wheelGeo,c,0,.49,.37,.067,.45,.067);cannon.rotation.x=Math.PI/2;
 const muzzle=mesh(turret,wheelGeo,0x183f3b,0,.49,.604,.049,.012,.049);muzzle.rotation.x=Math.PI/2;
 const launcher=new THREE.Group();launcher.position.set(0,.49,0);turret.add(launcher);
 for(const side of [-1,1]){
  mesh(launcher,hullGeo,0x36584d,side*.13,0,.06,.2,.18,.66);
  box(launcher,0x112f2e,side*.13,0,.4,.14,.12,.025);
  box(launcher,c,side*.13,.095,.04,.035,.025,.68);
  const loaded=mesh(launcher,wheelGeo,0xf4e9c4,side*.13,0,.15,.045,.4,.045);loaded.rotation.x=Math.PI/2;
 }
 box(body,0xf6df8d,-.22,.33,.34,.07,.055,.035);box(body,0xf6df8d,.22,.33,.34,.07,.055,.035);
 body.scale.setScalar(scale);turret.scale.setScalar(scale);
 const hpBack=box(root,0x244432,0,.95*scale,0,.7,.04,.075),hp=box(root,c,0,.95*scale+.025,0,.7,.035,.075);
 const halo=new THREE.Mesh(ringGeo,new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:.8}));halo.rotation.x=-Math.PI/2;halo.position.y=.04;halo.scale.setScalar(u.r+.12);root.add(halo);
 const front=new THREE.Group();front.position.y=.045;root.add(front);front.visible=false;
 const sector=new THREE.Mesh(new THREE.RingGeometry(.5,.85,24,1,-Math.PI/2-Math.PI/3,2*Math.PI/3),new THREE.MeshBasicMaterial({color:0xb4f994,transparent:true,opacity:.42,side:THREE.DoubleSide,depthWrite:false}));sector.rotation.x=-Math.PI/2;front.add(sector);
 const charges=[-.075,.075].map(x=>{const pip=new THREE.Mesh(ballGeo,new THREE.MeshBasicMaterial({color:0xe5ffd5}));pip.position.set(x,.95,0);pip.scale.setScalar(.55);root.add(pip);pip.visible=false;return pip;});
 return {root,body,turret,cannon,muzzle,launcher,hp,hpBack,halo,front,sector,charges};
}
for(const u of match.units)unitViews.set(u.id,createTank(u));
// Keep the procedural vehicles available if the optional model cannot load.
if(!useGrove&&['localhost','127.0.0.1'].includes(location.hostname))import('./teal-tank.js').then(async ({loadTank,mountTank})=>{
 const parts=await loadTank();
 for(const u of match.units)if(u.kind==='tank')mountTank(unitViews.get(u.id),parts,u.team);
 viewport.dataset.tank='tripo';
 if(params.get('review')==='tank'&&match.status==='intro'){
  const {reviewTank}=await import('./tank-review.js');
  if(match.status==='intro')reviewTank({renderer,scene,view:unitViews.get(myTank().id)});
 }
}).catch(error=>console.warn('Tank preview:',error));
for(const b of match.bases){
 const g=new THREE.Group();g.position.set(b.x,0,b.z);scene.add(g);
 mesh(g,hullGeo,0xe6cf99,0,.23,0,1.7,.45,1.7);mesh(g,hullGeo,colors[b.team],0,.68,0,1.22,.6,1.22);
 for(let j=0;j<4;j++)box(g,0xf0dbb0,(j%2-.5)*1.02,1.1,(Math.floor(j/2)-.5)*1.02,.28,.36,.28);
 box(g,0x285446,0,1.1,0,.6,.25,.6);const flag=box(g,colors[b.team],.1,1.7,0,.55,.3,.03);box(g,0x284c3b,-.18,1.5,0,.035,.85,.035);baseViews.push({g,flag});
}
const outpostViews=new Map();
for(const t of createMatch({version:'0.3',experiment:'combined'}).outposts){
 const root=new THREE.Group(),turret=new THREE.Group();scene.add(root);root.add(turret);
 mesh(root,hullGeo,0x7b8570,0,.25,0,.98,.5,.98);box(root,0x3c554b,0,.53,0,.73,.11,.73);
 for(const side of [-1,1])box(root,colors[t.team],side*.39,.35,0,.08,.22,.6);
 mesh(turret,hullGeo,colors[t.team],0,.73,0,.6,.32,.55);box(turret,0x1d3f3a,0,.74,.47,.12,.12,.52);
 const hp=box(root,colors[t.team],0,1.2,0,.8,.04,.07);
 const rubble=mesh(root,rockGeo,0x697462,0,.16,0,.6,.28,.6);rubble.visible=false;
 const zone=new THREE.Mesh(new THREE.RingGeometry(DEFENSE.range-.025,DEFENSE.range,64),new THREE.MeshBasicMaterial({color:colors[t.team],transparent:true,opacity:.25,side:THREE.DoubleSide,depthWrite:false}));zone.rotation.x=-Math.PI/2;zone.position.y=.06;root.add(zone);
 outpostViews.set(t.id,{root,turret,hp,rubble,zone,team:t.team});
}
for(const v of baseViews){const shield=new THREE.Mesh(new THREE.SphereGeometry(1.15,12,8),new THREE.MeshBasicMaterial({color:0xb9edda,transparent:true,opacity:.17,wireframe:true,depthWrite:false}));shield.position.y=.55;shield.scale.y=1.3;v.g.add(shield);v.shield=shield;}
if(!useGrove)for(const w of [...createMatch({version:'0.3'}).walls,...createMatch({version:'0.3',map:'lanes'}).walls,...Object.keys(MAPS).flatMap(map=>createMatch({version:'0.3',experiment:'combined',map}).walls)]){
 if(wallViews.has(w.id))continue;
 const g=new THREE.Group();g.position.set(w.x,0,w.z);scene.add(g);
 if(w.id.startsWith('rock'))mesh(g,rockGeo,0x999e8c,0,w.h/2,0,w.w*.62,w.h*.66,w.d*.65);
 else if(w.id.startsWith('maze')){
  const bricks=new THREE.InstancedMesh(hullGeo,mat(0xffffff),9);bricks.castShadow=true;bricks.receiveShadow=true;
  for(let layer=0,n=0;layer<3;layer++)for(let col=0;col<3;col++,n++){dummy.position.set((col-1)*w.w/3,w.h*(layer+.5)/3,0);dummy.scale.set(w.w/3-.02,w.h/3-.015,w.d);dummy.updateMatrix();bricks.setMatrixAt(n,dummy.matrix);bricks.setColorAt(n,new THREE.Color([0xd9824e,0xe7975c,0xf0ac70][layer]));}g.add(bricks);
 }
 else if(w.id.startsWith('shed')){
  box(g,0xd1a477,0,w.h*.4,0,w.w,w.h*.8,w.d);mesh(g,hullGeo,0x6a7865,0,w.h-.125,0,w.w*1.15,.25,w.d*1.15);box(g,0x514e39,0,.3,w.d/2+.015,.32,.6,.03);box(g,0xf1db96,-.4,.55,w.d/2+.015,.2,.22,.03);
 }
 else for(let layer=0;layer<3;layer++)for(let col=0;col<3;col++)mesh(g,hullGeo,[0xd9824e,0xe7975c,0xf0ac70][layer],(col-1)*w.w/3,w.h*(layer+.5)/3,0,w.w/3-.02,w.h/3-.015,w.d);
 wallViews.set(w.id,g);
}
// One sight for the local driver. Its corners share a single draw call and
// stay legible against sunlit tiles and dark canopies without covering the target.
function driverSight(){
 const vertices=[],tints=[];
 function polygon(points,color,quarter){
  const c=new THREE.Color(color),a=quarter*Math.PI/2,x=Math.cos(a),z=Math.sin(a);
  const face=points.map(([u,v])=>new THREE.Vector2(u*x-v*z,u*z+v*x));
  for(const tri of THREE.ShapeUtils.triangulateShape(face,[]))for(const i of tri){
   vertices.push(face[i].x,0,face[i].y);tints.push(c.r,c.g,c.b);
  }
 }
 for(let i=0;i<4;i++){
  // Chamfered enamel jaws with a dark lip, bevel and inner brass tooth.
  polygon([[.15,.54],[.21,.61],[.49,.61],[.61,.49],[.61,.21],[.54,.15],[.42,.22],[.42,.38],[.38,.42],[.22,.42]],0x072e34,i);
  polygon([[.193,.528],[.24,.565],[.475,.565],[.565,.475],[.565,.24],[.528,.193],[.459,.24],[.459,.40],[.40,.459],[.24,.459]],0x19dcca,i);
  polygon([[.21,.53],[.24,.565],[.475,.565],[.565,.475],[.565,.24],[.529,.206],[.529,.459],[.459,.529]],0xaffff2,i);
  polygon([[.21,.527],[.459,.527],[.397,.46],[.24,.46]],0x009995,i);
  polygon([[-.086,.52],[0,.315],[.086,.52]],0x153739,i);
  polygon([[-.049,.49],[0,.385],[.049,.49]],0xffdf72,i);
  polygon([[0,0],[.139,0],[0,.139]],0x0a3638,i);
  polygon([[0,0],[.092,0],[0,.092]],i<2?0xffbd39:0xfff8b1,i);
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 g.setAttribute('color',new THREE.Float32BufferAttribute(tints,3));
 const sight=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,depthTest:false,side:THREE.DoubleSide,toneMapped:false}));
 sight.name='driver-sight';sight.renderOrder=12;sight.visible=false;scene.add(sight);
 return sight;
}
const sight=driverSight();
// Project only the driver's shot. Use the same substeps as the simulation
// and a broad phase so high arcs skip the bulk of the terrain checks.
const sightWalls=[];
function arcStop(t){
 const n=Math.max(2,Math.ceil(Math.hypot(t.vx,t.vz)*1.4/(60*.08)));
 const steps=Math.round(60*t.time)*n;
 const minX=Math.min(t.ox,t.x),maxX=Math.max(t.ox,t.x),minZ=Math.min(t.oz,t.z),maxZ=Math.max(t.oz,t.z);
 sightWalls.length=0;
 let ceiling=0;
 for(const w of match.walls){
  if(w.hp<=0||w.x+w.w/2+.07<minX||w.x-w.w/2-.07>maxX||w.z+w.d/2+.07<minZ||w.z-w.d/2-.07>maxZ)continue;
  sightWalls.push(w);ceiling=Math.max(ceiling,w.h+.07);
 }
 if(!sightWalls.length)return null;
 for(let i=1;i<=steps;i++){
  const f=i/steps,y=t.heightAt(f*t.time);
  if(y>ceiling)continue;
  const travel=f*(.6+.4*f),x=t.ox+(t.x-t.ox)*travel,z=t.oz+(t.z-t.oz)*travel;
  for(const w of sightWalls)if(y<=w.h+.07&&Math.abs(x-w.x)<=w.w/2+.07&&Math.abs(z-w.z)<=w.d/2+.07)return {x,y,z,f};
 }
 return null;
}
function updateSight(u){
 sight.visible=match.version==='0.3'&&u.hp>0&&match.status==='playing';
 dots.visible=false;
 if(!sight.visible)return;
 const arc=u.shell==='arc',pixelScale=(camera.right-camera.left)/Math.max(1,viewport.clientWidth);
 const size=Math.max(arc?1:.59,pixelScale*(arc?29:19));
 sight.scale.setScalar(size);
 sight.material.opacity=weaponCooldown(u)>0?.72:1;
 if(arc){
  const t=trajectory(match,u),stop=arcStop(t);
  if(stop){
   sight.position.set(stop.x,Math.max(.04,stop.y),stop.z);
   if(stop.f<.12)sight.scale.setScalar(size*.69);
  }else sight.position.set(t.x,.04,t.z);
  dots.count=stop?Math.min(18,Math.floor(20*stop.f)):18;
  dots.visible=dots.count>0;
  for(let i=0;i<dots.count;i++){
   const f=(i+1)/20,travel=.6*f+.4*f*f;
   dummy.position.set(t.ox+(t.x-t.ox)*travel,t.heightAt(f*t.time),t.oz+(t.z-t.oz)*travel);
   dummy.scale.setScalar(.38);dummy.updateMatrix();dots.setMatrixAt(i,dummy.matrix);
  }
  dots.instanceMatrix.needsUpdate=true;
 }else{
  const range=(u.shell==='rocket'?match.cfg.rocketRange:match.cfg.directRange)+u.r+.08;
  const dx=Math.sin(u.turret),dz=Math.cos(u.turret);
  for(let r=u.r+.08;;r=Math.min(range,r+.07)){
   const x=u.x+dx*r,z=u.z+dz*r;
   sight.position.set(x,.04,z);
   if(r>=range||Math.abs(x)>=match.cfg.width/2||Math.abs(z)>=match.cfg.height/2||
    match.walls.some(w=>w.hp>0&&w.h+.07>=.35&&Math.abs(x-w.x)<=w.w*.5+.07&&Math.abs(z-w.z)<=w.d*.5+.07))break;
  }
 }
}
const dots=new THREE.InstancedMesh(ballGeo,new THREE.MeshBasicMaterial({color:0xe8f3b3}),18);dots.castShadow=false;scene.add(dots);
const fxMat=new THREE.MeshBasicMaterial({color:0xffd382,transparent:true,opacity:.8});
const flameMat=new THREE.MeshBasicMaterial({color:0xffbd51,transparent:true,opacity:.9,depthWrite:false});
const smokeTrail=new THREE.InstancedMesh(rockGeo,new THREE.MeshBasicMaterial({color:0xc6c5b1,transparent:true,opacity:.55,depthWrite:false}),128);
smokeTrail.count=0;scene.add(smokeTrail);
const trailPuffs=Array.from({length:128},()=>({life:0,x:0,y:0,z:0}));let trailCursor=0;
const rocketAxis=new THREE.Vector3(0,0,1),rocketDirection=new THREE.Vector3();
function createRocket(team){
 const g=new THREE.Group();
 const body=mesh(g,wheelGeo,0xf2e8c7,0,0,0,.075,.43,.075);body.rotation.x=Math.PI/2;
 const nose=mesh(g,noseGeo,colors[team],0,0,.3,.085,.17,.085);nose.rotation.x=Math.PI/2;
 const band=mesh(g,wheelGeo,colors[team],0,0,.08,.081,.07,.081);band.rotation.x=Math.PI/2;
 box(g,colors[team],0,0,-.17,.28,.025,.16);box(g,colors[team],0,0,-.17,.025,.28,.16);
 const flame=new THREE.Mesh(ballGeo,flameMat);flame.position.z=-.29;flame.scale.set(.8,.8,2.8);g.add(flame);
 g.userData.flame=flame;g.userData.trailClock=0;return g;
}
function animateRocketTrail(dt){
 if((match.status!=='playing'&&match.status!=='finished')||waitingForTurn()||document.hidden)return;
 let count=0;for(const p of trailPuffs){if(p.life<=0)continue;p.life=Math.max(0,p.life-dt);if(!p.life)continue;
  dummy.position.set(p.x,p.y+(.7-p.life)*.16,p.z);dummy.rotation.set(0,0,0);dummy.scale.setScalar((.065+(.7-p.life)*.15)*Math.min(1,p.life/.15));dummy.updateMatrix();smokeTrail.setMatrixAt(count++,dummy.matrix);
 }smokeTrail.count=count;smokeTrail.instanceMatrix.needsUpdate=true;
}
function beep(type){if(muted)return;try{audio||=new(window.AudioContext||window.webkitAudioContext)();audio.resume();const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type=['baseDestroyed','launch'].includes(type)?'sawtooth':'triangle';o.frequency.setValueAtTime(type==='fire'?300:type==='baseDestroyed'?70:type==='launch'?150:95,t);o.frequency.exponentialRampToValueAtTime(35,t+.16);g.gain.setValueAtTime(type==='baseDestroyed'?.06:.025,t);g.gain.exponentialRampToValueAtTime(.001,t+.18);o.connect(g).connect(audio.destination);o.start();o.stop(t+.19);}catch{}}
const baseScreen=new THREE.Vector3();
function createBaseFX(b){
 const root=new THREE.Group();root.position.set(b.x,0,b.z);root.visible=false;scene.add(root);
 const debris=new THREE.InstancedMesh(hullGeo,mat(0xe1c38b),24);debris.castShadow=true;debris.receiveShadow=true;root.add(debris);
 const smokeMat=new THREE.MeshBasicMaterial({color:0x535b48,transparent:true,opacity:.5,depthWrite:false});
 const smoke=new THREE.InstancedMesh(rockGeo,smokeMat,8);root.add(smoke);
 const fireMat=new THREE.MeshBasicMaterial({color:0xffd477,transparent:true,opacity:1,depthWrite:false});
 const fireball=new THREE.Mesh(ballGeo,fireMat);fireball.position.y=.7;root.add(fireball);
 const shockMat=new THREE.MeshBasicMaterial({color:0xffdf99,transparent:true,opacity:.8,depthWrite:false});
 const shock=new THREE.Mesh(ringGeo,shockMat);shock.rotation.x=-Math.PI/2;shock.position.y=.045;root.add(shock);
 const light=new THREE.PointLight(0xffaa44,0,5,2);light.position.y=1;root.add(light);
 const ruins=new THREE.Group();ruins.position.set(b.x,0,b.z);scene.add(ruins);ruins.visible=false;
 mesh(ruins,wheelGeo,0x374333,0,.01,0,1.1,.02,1.1);
 for(let i=0;i<10;i++){const a=i*2.39996,r=.25+(i%3)*.23;const chunk=mesh(ruins,hullGeo,i%2?0xc8af7f:0x887b61,Math.cos(a)*r,.09,Math.sin(a)*r,.2+(i%3)*.07,.13,.24);chunk.rotation.y=a;}
 return {root,debris,smoke,smokeMat,fireball,fireMat,shock,shockMat,light,ruins,age:-1};
}
for(let i=0;i<2;i++)baseViews[i].fx=createBaseFX(match.bases[i]);
function animateBaseFX(dt){
 const animate=(match.status==='playing'||match.status==='finished')&&!waitingForTurn()&&!document.hidden;
 for(const v of baseViews){const f=v.fx;if(f.age<0)continue;if(animate)f.age=Math.min(2.8,f.age+dt);const t=f.age;if(t>=2.8){f.root.visible=false;f.light.intensity=0;continue;}
  f.root.visible=t<2.8;f.ruins.visible=true;
  f.fireball.visible=t<.65;f.fireball.scale.setScalar((.1+Math.sin(Math.min(1,t/.65)*Math.PI)*1.1)/.08);f.fireMat.opacity=Math.max(0,1-t/.65);
  f.shock.visible=t<1;f.shock.scale.setScalar(.4+t*3.2);f.shockMat.opacity=Math.max(0,.85*(1-t));f.light.intensity=Math.max(0,18*(1-t/.7));
  for(let i=0;i<24;i++){const a=i*2.39996,speed=.55+(i%5)*.25,land=Math.min(t,1.1),r=.2+speed*land;dummy.position.set(Math.cos(a)*r,Math.max(.08,.4+(2.5+i%3*.4)*t-4.5*t*t),Math.sin(a)*r);dummy.rotation.set(t*(i%3+1),a+t,t*.5);dummy.scale.set(.15+(i%3)*.045,.12,.18);dummy.updateMatrix();f.debris.setMatrixAt(i,dummy.matrix);}f.debris.instanceMatrix.needsUpdate=true;
  f.smokeMat.opacity=Math.max(0,.45*(1-t/2.8));
  for(let i=0;i<8;i++){const a=i*2.39996,r=.15+(i%3)*.15+t*.15;dummy.position.set(Math.cos(a)*r,.5+t*.85+i*.06,Math.sin(a)*r);dummy.rotation.set(0,a,0);dummy.scale.setScalar(.2+t*.38+i*.025);dummy.updateMatrix();f.smoke.setMatrixAt(i,dummy.matrix);}f.smoke.instanceMatrix.needsUpdate=true;
 }
 if(endReveal>0&&animate){endReveal=Math.max(0,endReveal-dt);if(endReveal===0)updateCard();}
}
function clearInput(){padShot=null;centerPad();mouseFire=null;pendingOrders={};keys.clear();pointers.clear();tapUntil.clear();released.clear();pendingFire=false;fireGesture=stickGesture=stickAim=null;stick.x=stick.z=0;aimPoint=null;$('moveKnob').style.transform='translate(-50%,-50%)';$('fireKnob').style.transform='translate(-50%,-50%)';}
function pause(){if(online){room?.pause();return;}if(match.status==='playing'){setPaused(match,true);if(run){recordEvent(run,{type:'pause',paused:true},match.time);runStore.put(run);}clearInput();updateCard();}else if(match.status==='paused'&&!waitingForTurn()){setPaused(match,false);if(run)recordEvent(run,{type:'pause',paused:false},match.time);clearInput();updateCard();}}
function clearFeedback(){for(const id of ['fun','clarity','controlRating','feedbackNote'])$(id).value='';}
// Reopening the address should select the same rules and map, including
// an ABC map chosen after the game opened in classic mode.
function updateSetupLink(){
 if(online||!useGrove||setupError||!window.history?.replaceState)return;
 const link=new URL(location.href);
 for(const [key,value] of Object.entries({v:match.version,experiment:match.experiment,map:match.map,bot:match.bot?1:0,seed:match.cfg.seed,difficulty:match.cfg.difficulty||difficulty})){
  link.searchParams.set(key,String(value));
 }
 if(link.href!==location.href)window.history.replaceState(window.history.state,'',link);
}
function reset(reason='reset'){if(typeof reason!=='string')reason='reset';finalize(reason);clearFeedback();clearInput();for(const f of flashes)scene.remove(f.mesh);flashes.length=0;notice='';noticeUntil=0;endReveal=0;for(const p of trailPuffs)p.life=0;smokeTrail.count=0;trailCursor=0;for(const v of baseViews){v.fx.age=-1;v.fx.root.visible=false;v.fx.ruins.visible=false;v.fx.light.intensity=0;}let experiment=$('experiment').value||'legacy',seed=20261006;setupError='';try{seed=parseSeed($('seed').value);}catch(e){setupError=e.message;}if(experiment!=='legacy'&&$('version').value!=='0.3')setupError='Этот вариант работает в версии 0.3. Нажми «Перейти на 0.3».';match=createMatch({version:$('version').value,bot:$('bot').checked,map:experiment==='combined'?$('map').value:classicMap($('map').value),experiment:$('version').value==='0.3'?experiment:'legacy',config:{seed,...(useGrove?{adaptiveGuard:true,difficulty:$('difficulty')?.value||difficulty}:{})}});applyHandling(match,handling);run=null;accumulator=0;updateCard();updateSetupLink();}
function updateCard(help=false){
 dirty=true;
 const overlay=(match.status!=='playing'&&!(match.status==='finished'&&endReveal>0))||help;$('overlay').hidden=!overlay;document.body.dataset.overlay=String(overlay);document.body.dataset.version=match.version;document.body.dataset.experiment=match.experiment;$('map').disabled=match.version!=='0.3'||!['legacy','combined'].includes(match.experiment);for(const option of $('map').options||[])option.disabled=match.experiment==='combined'?!MAPS[option.value]:match.experiment==='legacy'?!!MAPS[option.value]:option.value!=='study-lanes-v1';$('map').value=match.map;$('experimentInfo').textContent=match.experiment==='combined'?'Броня спереди: 2 заряда, восстановление после 3с без попаданий и 2м движения. X / кнопка маршрута меняет путь будущих миньонов. Ремонт +2♥ сверху и 3 ракеты снизу появляются на 20с, затем каждые 45с и исчезают через 20с. Ремонт не восстанавливает броню. Ракеты обходят броню.':match.experiment==='legacy'?'Прежняя игра с лабиринтом и находками.':match.experiment==='control'?'Два фиксированных пути, пополнение поровну, без находок.':match.experiment==='supply'?'Ремонт +2♥ сверху и 3 прямые ракеты снизу: появление на 20-й секунде и каждые 45 секунд; исчезновение через 20 секунд. Предупреждение за 10 секунд. На полном здоровье или запасе 6 ракет находка остаётся. Только главные танки; без брони и приказов.':match.experiment==='armor'?'Фронт ±60° поглощает 1 урона, запас — 2 заряда. Бок, тыл и ракеты обходят броню. Оба заряда восстанавливаются после 3 секунд без попаданий И 2 метров движения. Корпус поворачивает до 180°/с; башня независима. Это опыт броня + поворот, сравни с L0.':'Та же общая основа. X / Numpad0 или кнопка меняют путь будущего пополнения. Вышедших миньонов не отзывают.';$('setupError').textContent=setupError;$('use03').hidden=!setupError.includes('0.3');$('play').disabled=!!setupError;$('results').hidden=!(run?.finishReason);$('storageStatus').textContent=runStore.error||`В журнале: ${runStore.runs.length} из 20 матчей. Хранение только на этом устройстве.`;if(run?.finishReason)$('resultText').textContent=`${PROFILES[match.experiment].label} · ${run.rulesetId} · ${run.buildId} · ${run.completed?(run.winner===null?'Ничья':`Победила команда ${run.winner+1}`):'Прерван, без поражения'} · ${run.timeSim.toFixed(1)} с. Урон базам: бирюзовый танк ${run.summary.baseDamage[0].tank}, миньоны ${run.summary.baseDamage[0].minion}; розовый танк ${run.summary.baseDamage[1].tank}, миньоны ${run.summary.baseDamage[1].minion}.`;
 $('instructions').hidden=match.status==='finished';
 $('title').textContent=match.status==='finished'?(match.winner===null?'Обе базы разрушены.':`${match.winner===0?'Бирюзовая':'Розовая'} команда победила.`):match.status==='paused'?'Бой на паузе.':'Прикрой свою базу.';
 $('message').textContent=match.status==='finished'?'Победа определяется только разрушением базы. Запусти новый бой или сравни другую версию.':match.status==='paused'?'Базы, танки, миньоны и снаряды ждут. Продолжи явно, когда будешь готов.':match.map==='maze'?'Пробирайся к базе через лабиринт. Малые танки патрулируют, выбирают повороты и постепенно наступают. Кирпичи можно разбить, открыв короткий путь.':'Два маршрута, два автоматических помощника и один танк у каждого игрока. Миньонов нельзя игнорировать: они сносят базу.';
 $('play').textContent=match.status==='finished'?'Повторить этот вариант':match.status==='paused'?'Продолжить':'Начать бой';$('pause').textContent=match.status==='paused'?'▶':'Ⅱ';
 if(match.status==='playing')closeHandling();
 art?.card(match,run);
 fitBattleScreen();
 room?.paint();
}
$('version').innerHTML=VERSIONS.map(v=>`<option value="${v}">${v}</option>`).join('');$('version').value=match.version;$('map').value=match.map;$('bot').checked=match.bot;$('experiment').value=requestedExperiment;$('seed').value=String(initialSeed);
$('version').addEventListener('change',()=>reset('variant_change'));$('map').addEventListener('change',()=>{reset('variant_change');if(!useGrove&&match.experiment==='combined'&&window.history?.replaceState){const link=new URL(window.location.href);link.searchParams.set('map',match.map);window.history.replaceState(null,'',link);}});$('experiment').addEventListener('change',()=>reset('variant_change'));$('seed').addEventListener('change',()=>reset('variant_change'));$('use03').addEventListener('click',()=>{$('version').value='0.3';reset('variant_change');});$('bot').addEventListener('change',()=>{if(match.experiment!=='legacy'){reset('mode_change');return;}match.bot=$('bot').checked;updateSetupLink();for(const code of Object.values(maps[1])){keys.delete(code);released.delete(code);tapUntil.delete(code);}updateCard();});$('reset').addEventListener('click',()=>{if(!online)reset()});$('pause').addEventListener('click',pause);
$('help').addEventListener('click',()=>{if(match.status==='playing')pause();else updateCard(true);});
$('play').addEventListener('click',()=>{if(online||waitingForTurn()||setupError)return;if(match.status==='finished'){if(run){run.selectedReplay=match.experiment;runStore.put(run);}reset();}if(match.status==='intro'){clearFeedback();start(match);run=createRun(match,{inputType:'keyboard',screen:{width:window.innerWidth||viewport.clientWidth,height:window.innerHeight||viewport.clientHeight}});lastSavedSecond=-1;recordEvent(run,{type:'start'},match.time);for(const u of match.units)recordEvent(run,{type:'spawn',id:u.id,team:u.team,kind:u.kind},0);runStore.put(run);}else if(match.status==='paused'){setPaused(match,false);recordEvent(run,{type:'pause',paused:false},match.time);}clearInput();if(!soundChosen){soundChosen=true;muted=false;$('sound').setAttribute('aria-pressed','true');$('sound').setAttribute('aria-label','Выключить звук');}beep('fire');updateCard();viewport.focus({preventScroll:true});});
$('sound').addEventListener('click',()=>{soundChosen=true;muted=!muted;$('sound').setAttribute('aria-pressed',String(!muted));$('sound').setAttribute('aria-label',muted?'Включить звук':'Выключить звук');beep('fire');});
const maps=[{up:'KeyW',down:'KeyS',left:'KeyA',right:'KeyD',fire:'Space',aimLeft:'KeyQ',aimRight:'KeyE',far:'KeyR',near:'KeyF'},{up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight',fire:'Enter',aimLeft:'Comma',aimRight:'Period',far:'ShiftRight',near:'Slash'}];
const macKeyboard=/Mac|iPhone|iPad|iPod/i.test(navigator.userAgentData?.platform||navigator.platform);
const rocketCode=macKeyboard?'MetaRight':'ControlRight';
const rocketLabel=macKeyboard?'Правый ⌘':'Правый Ctrl';
const managed=new Set([...maps.flatMap(m=>Object.values(m)),'KeyT','Backslash','KeyG','Minus','KeyX','Numpad0','Escape']);
function toggle(team,what){if(online)team=myTeam();if(team===1&&match.bot)return;const u=match.units.find(u=>u.team===team&&u.kind==='tank');if(what==='arc')u.high=!u.high;else{const options=availableWeapons(u);u.shell=options[(options.indexOf(u.shell)+1)%options.length];}}
document.addEventListener('keydown',e=>{
 if($('speedPanel')&&!$('speedPanel').hidden){
  if(e.code==='Escape'){e.preventDefault();closeHandling();}
  return;
 }
 if(e.target instanceof HTMLSelectElement||e.target instanceof HTMLInputElement||e.target.isContentEditable)return;
 // A modifier is a single trigger. Never latch it or depend on a keyup from the OS.
 if(e.code===rocketCode){
  if(match.version!=='0.3'||match.status!=='playing'||waitingForTurn()||myTank().hp<=0)return;
  e.preventDefault();
  if(!e.repeat){padShot=padWeapon(rocketPad,myTank());pendingFire=true;}
  return;
 }
 if(!managed.has(e.code))return;
 if(e.target instanceof HTMLButtonElement&&match.status!=='playing'&&['Space','Enter'].includes(e.code))return;
 e.preventDefault();if(e.code==='Escape'){if(!e.repeat)pause();return;}if(match.status!=='playing'||waitingForTurn())return;
 if(['KeyX','Numpad0'].includes(e.code)){if(!e.repeat)queueOrder(e.code==='KeyX'?0:1);return;}
 if(!e.repeat){if(e.code==='KeyT')toggle(0,'arc');if(e.code==='Backslash')toggle(1,'arc');if(e.code==='KeyG')toggle(0,'shell');if(e.code==='Minus')toggle(1,'shell');}
 if(e.code==='KeyQ'||e.code==='KeyE'){aimPoint=null;stickAim=null;}
 keys.add(e.code);released.delete(e.code);tapUntil.set(e.code,performance.now()+80);
});
document.addEventListener('keyup',e=>released.add(e.code));
const moveStick=$('moveStick'),fireButton=$('fireButton');
function validGesture(e){if(run)run.inputType=e.pointerType==='touch'?'touch':e.pointerType==='mouse'?'keyboard+mouse':run.inputType;window.getSelection?.()?.removeAllRanges();return match.status==='playing'&&!waitingForTurn()&&e.button===0;}
function moveJoystick(e){
 if(!stickGesture||stickGesture.id!==e.pointerId)return;
 const {dx,dy}=pointerDelta(e,stickGesture),d=Math.hypot(dx,dy),radius=38;
 const strength=d<7?0:Math.min(1,(d-7)/(radius-7));stick.x=d?dx/d*strength:0;stick.z=d?dy/d*strength:0;
 const scale=d?Math.min(radius,d)/d:0;$('moveKnob').style.transform=`translate(calc(-50% + ${dx*scale}px),calc(-50% + ${dy*scale}px))`;
}
function endDrive(){
 const g=stickGesture;
 stickGesture=null;stick.x=stick.z=0;
 $('moveKnob').style.transform='translate(-50%,-50%)';
 if(g&&moveStick.hasPointerCapture(g.id))moveStick.releasePointerCapture(g.id);
}
moveStick.addEventListener('pointerdown',e=>{
 e.preventDefault();if(!validGesture(e))return;
 if(stickGesture)endDrive();
 const r=moveStick.getBoundingClientRect();
 stickGesture={id:e.pointerId,touch:e.pointerType==='touch',...gamePoint(r.left+r.width/2,r.top+r.height/2)};
 try{moveStick.setPointerCapture(e.pointerId);}catch{/* Window listeners still own this pointer. */}
 moveJoystick(e);
});
window.addEventListener('pointermove',e=>{
 if(stickGesture?.id!==e.pointerId)return;
 if(e.cancelable)e.preventDefault();moveJoystick(e);
},true);
for(const event of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(event,e=>{
 if(stickGesture?.id===e.pointerId)endDrive();
},true);
const handLayout=matchMedia('(pointer:coarse), (max-width:900px)');
const twin=()=>useGrove&&handLayout.matches;
const rocketPad=$('rocketSelect');
let padShot=null;
if(useGrove)handLayout.addEventListener('change',()=>{clearInput();dirty=true;resize();});
function centerPad(){
 if(!useGrove){$('fireKnob').style.transform='translate(-50%,-50%)';return;}
 for(const el of [fireButton,rocketPad]){
  el.classList.remove('aiming','cancelled');
  const knob=el.querySelector('.pad-knob,#fireKnob');
  if(knob)knob.style.transform='translate(-50%,-50%)';
 }
}
function manualDirection(dx,dy){
 const vertical=camera.position.y/Math.hypot(camera.position.y,camera.position.z);
 return Math.atan2(dx,dy/vertical);
}
// Limit fine corrections in real time, independent of pointer-event frequency.
// Even a full thumb sweep respects the slider. Wrap at ±π along the shorter arc.
function smoothGunAim(dt){
 const g=fireGesture;
 if(!g?.target||g.cancel)return;
 const {aim,range}=g.target;
 const softness=1-aimSensitivity/200;
 const delta=aim-g.bearing;
 const angle=Math.atan2(Math.sin(delta),Math.cos(delta));
 const limit=dt*2.1*(1-softness)/softness;
 const correction=angle*(1-Math.exp(-dt/(.15*softness)));
 g.bearing+=Math.max(-limit,Math.min(limit,correction));
 stickAim={aim:g.bearing,range};
}
function aimJoystick(e){
 const g=fireGesture;
 if(!g||g.id!==e.pointerId)return;
 const {dx,dy}=pointerDelta(e,g),d=Math.hypot(dx,dy);
 if(g.twin&&g.dragged){
  g.cancel=d<10;g.pad.classList.toggle('cancelled',g.cancel);
  if(g.cancel){g.target=null;g.knob.style.transform='translate(-50%,-50%)';return;}
 }
 const gun=g.twin&&g.pad===fireButton;
 if(d<(gun?12:9)){
  if(gun&&g.target){g.target=null;stickAim={aim:myTank().turret,range:myTank().range};}
  return;
 }
 g.dragged=true;
 const aim=manualDirection(dx,dy);
 const gameHeight=viewport.clientHeight;
 const range=g.twin?2+6*Math.min(1,(d-9)/Math.max(37,Math.min(65,gameHeight*.14,dy>0?gameHeight-g.y-14:65))):2+6*Math.min(1,d/90);
 aimPoint=null;
 if(gun){
  if(!g.target)g.bearing=myTank().turret;
  g.target={aim,range};
  stickAim={aim:g.bearing,range};
 }else{
  g.target=null;stickAim={aim,range};
 }
 const scale=Math.min(g.twin?g.pad.clientWidth*.32:26,d)/d;
 g.knob.style.transform=`translate(calc(-50% + ${dx*scale}px),calc(-50% + ${dy*scale}px))`;
}
function padWeapon(pad,u){
 if(match.version!=='0.3')return 'direct';
 if(pad===rocketPad)return u.ammo.rocket>0?'rocket':'arc';
 return u.ammo.rapid>0?'rapid':'direct';
}
function prepareShot(pad){
 const u=myTank();
 if(match.version==='0.3'){u.shell=padWeapon(pad,u);u.high=true;}
}
for(const pad of [fireButton,rocketPad]){
 pad.addEventListener('pointerdown',e=>{
  if(pad===rocketPad&&(!twin()||myTank().rocketCooldown>0))return;
  e.preventDefault();
  if(!validGesture(e)||myTank().hp<=0)return;
  // A fresh weapon press always supersedes an interrupted gesture.
  if(fireGesture)endPad();
  const touch=twin();
  if(touch){prepareShot(pad);aimPoint=null;}
  fireGesture={id:e.pointerId,touch:e.pointerType==='touch',...gamePoint(e.clientX,e.clientY),pad,twin:touch,weapon:myTank().shell,knob:touch?pad.querySelector('.pad-knob,#fireKnob'):$('fireKnob'),
   started:performance.now(),repeat:touch&&pad===fireButton&&$('gunStyle')?.value==='hold'};
  if(touch)pad.classList.add('aiming');
  try{pad.setPointerCapture(e.pointerId);}catch{/* Window listeners still own this pointer. */}
 });
}
function endPad(released=false){
 const g=fireGesture;
 fireGesture=null;centerPad();
 if(g?.twin&&(!released||g.cancel))stickAim=null;
 if(g?.pad.hasPointerCapture(g.id))g.pad.releasePointerCapture(g.id);
}
// Releases may be retargeted to the canvas or browser chrome on mobile.
window.addEventListener('pointermove',e=>{
 if(fireGesture?.id!==e.pointerId)return;
 if(!e.buttons&&e.pointerType==='mouse'){endPad();return;}
 if(e.cancelable)e.preventDefault();
 aimJoystick(e);
},true);
window.addEventListener('pointerup',e=>{
  const g=fireGesture;
  if(g?.id!==e.pointerId)return;
  if(e.cancelable)e.preventDefault();aimJoystick(e);endPad(true);
  if(!g.cancel&&!g.repeating&&match.status==='playing'&&!waitingForTurn()&&myTank().hp>0){
   if(g.twin)padShot=g.weapon;
   pendingFire=true;
  }
},true);
for(const event of ['pointercancel','lostpointercapture'])window.addEventListener(event,e=>{
 if(fireGesture?.id===e.pointerId)endPad();
},true);
for(const event of ['touchend','touchcancel'])window.addEventListener(event,e=>{
 const g=fireGesture,drive=stickGesture,live=Array.from(e.touches);
 // Let pointerup finish first. Never reset the other thumb on release.
 if(g?.touch&&!live.some(t=>g.pad.contains(t.target)))
  setTimeout(()=>{if(g===fireGesture)endPad();},0);
 if(drive?.touch&&!live.some(t=>moveStick.contains(t.target)))
  setTimeout(()=>{if(drive===stickGesture)endDrive();},0);
},{capture:true,passive:true});
window.addEventListener('pagehide',clearInput);
for(const event of ['selectstart','contextmenu','dragstart'])document.addEventListener(event,e=>{if(e.target.closest?.('main,#rotate')&&!e.target.closest?.('textarea,input'))e.preventDefault();});
$('arc').addEventListener('click',()=>{if(match.status==='playing')toggle(0,'arc');});
$('shell').addEventListener('click',()=>{if(match.status!=='playing')return;const u=myTank();u.shell=u.shell==='direct'&&u.ammo.rapid>0?'rapid':'direct';fireGesture=null;pendingFire=false;$('fireKnob').style.transform='translate(-50%,-50%)';});
$('rocketSelect').addEventListener('click',()=>{if(twin()||match.status!=='playing')return;const u=myTank();u.shell=u.shell==='arc'&&u.ammo.rocket>0?'rocket':'arc';fireGesture=null;pendingFire=false;$('fireKnob').style.transform='translate(-50%,-50%)';});
for(const team of [0,1])$('ammo'+team).addEventListener('click',()=>{if(match.status==='playing')toggle(team,'shell');});
window.addEventListener('blur',()=>{clearInput();if(match.status==='playing')pause();});document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInput();if(match.status==='playing')pause();}});
// Rotate the existing surface, keeping the same WebRTC session and match.
function waitingForTurn(){return portrait.matches && !quarterTurn;}
function setTurn(direction){
 clearInput();
 quarterTurn=portrait.matches?direction:0;
 if(quarterTurn)document.body.dataset.turn=String(quarterTurn);
 else delete document.body.dataset.turn;
 fitBattleScreen();
 resize();
}
$('topLeft').onclick=()=>setTurn(1);
$('topRight').onclick=()=>setTurn(-1);
$('flipGame').onclick=()=>setTurn(-quarterTurn);
portrait.addEventListener('change',()=>{
 setTurn(0);
 if(waitingForTurn()){
  if(online)room?.pause();
  else if(match.status==='playing')pause();
 }
});
// The two thumbs control separate pads. Keep Safari's native page gestures
// available in menus, but never let a pinch take over a live match.
const surface=document.querySelector('main'),screenView=window.visualViewport;
const inTouchBattle=()=>match.status==='playing'&&twin()&&!waitingForTurn();
function guardGesture(e){
 if(inTouchBattle()&&e.cancelable)e.preventDefault();
}
for(const event of ['gesturestart','gesturechange','gestureend']){
 document.addEventListener(event,guardGesture,{capture:true,passive:false});
}
document.addEventListener('touchmove',e=>{
 if(e.touches.length>1)guardGesture(e);
},{capture:true,passive:false});

// Standalone WebKit can still magnify the visual viewport without resizing
// the layout viewport. Fit the existing surface into the visible rectangle.
// The canvas, simulation, audio and live socket stay mounted throughout.
let fittedScale=1;
function fitBattleScreen(){
 const v=screenView;
 if(!v||!inTouchBattle()||!(v.scale>1.002&&v.width>0&&v.height>0)){
  if(fittedScale!==1){
   fittedScale=1;
   surface.removeAttribute('data-fit');
   for(const name of ['--fit-w','--fit-h','--fit-transform'])surface.style.removeProperty(name);
  }
  return;
 }
 fittedScale=v.scale;
 const left=v.offsetLeft+(quarterTurn===1?v.width:0);
 const top=v.offsetTop+(quarterTurn===-1?v.height:0);
 surface.style.setProperty('--fit-w',(quarterTurn?v.height:v.width)*v.scale+'px');
 surface.style.setProperty('--fit-h',(quarterTurn?v.width:v.height)*v.scale+'px');
 surface.style.setProperty('--fit-transform',`translate(${left}px,${top}px) scale(${1/v.scale}) rotate(${90*quarterTurn}deg)`);
 surface.dataset.fit='';
}
let fitFrame=0,lastDensity=devicePixelRatio;
function scheduleFit(){
 if(!fitFrame)fitFrame=requestAnimationFrame(()=>{fitFrame=0;fitBattleScreen();if(lastDensity!==devicePixelRatio)resize();});
}
screenView?.addEventListener('resize',scheduleFit);
screenView?.addEventListener('scroll',scheduleFit);
window.addEventListener('resize',scheduleFit);
window.addEventListener('pageshow',scheduleFit);

// Map all pointer positions back to unscaled landscape game pixels.
function gamePoint(x,y){
 if(fittedScale!==1){
  x=(x-screenView.offsetLeft)*fittedScale;
  y=(y-screenView.offsetTop)*fittedScale;
 }
 if(quarterTurn===1)return {x:y,y:surface.clientHeight-x};
 if(quarterTurn===-1)return {x:surface.clientWidth-y,y:x};
 return {x,y};
}
function pointerDelta(e,origin){
 const pos=gamePoint(e.clientX,e.clientY);
 return {dx:pos.x-origin.x,dy:pos.y-origin.y};
}
const ray=new THREE.Raycaster(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),0),hit=new THREE.Vector3();
function aimAt(e){
 if(useGrove&&fireGesture)return;
 stickAim=null;
 const canvas=renderer.domElement,r=canvas.getBoundingClientRect();
 const {dx,dy}=pointerDelta(e,gamePoint(r.left+r.width/2,r.top+r.height/2));
 ray.setFromCamera(new THREE.Vector2(dx*2/canvas.clientWidth,-dy*2/canvas.clientHeight),camera);if(!ray.ray.intersectPlane(plane,hit))return;
 if(useGrove&&(e.pointerType!=='mouse'||(twin()&&matchMedia('(pointer:coarse)').matches))){
  // A touch gives a bearing once. Driving past a tapped spot never turns the gun.
  aimPoint=null;
  const p=myTank(),dx=hit.x-p.x,dz=hit.z-p.z;
  if(Math.hypot(dx,dz)>.1)stickAim={aim:Math.atan2(dx,dz),range:Math.hypot(dx,dz)};
 }else aimPoint={x:hit.x,z:hit.z};
}
renderer.domElement.addEventListener('pointerdown',e=>{if(match.status==='playing'&&match.version!=='0.1'){e.preventDefault();renderer.domElement.setPointerCapture(e.pointerId);aimAt(e);
 if(art&&e.pointerType==='mouse'&&e.button===0){mouseFire=e.pointerId;pendingFire=true;viewport.focus({preventScroll:true});}}});
if(useGrove)for(const event of ['pointerup','pointercancel','lostpointercapture']){
 renderer.domElement.addEventListener(event,e=>{if(e.pointerId===mouseFire){mouseFire=null;if(event==='pointercancel')pendingFire=false;}});
}
renderer.domElement.addEventListener('pointermove',e=>{if(match.status==='playing'&&(e.buttons||e.pointerType==='mouse')&&match.version!=='0.1')aimAt(e);});
function inputs(){for(const code of released)if(performance.now()>=(tapUntil.get(code)||0)){keys.delete(code);released.delete(code);tapUntil.delete(code);}const result=Object.fromEntries((online?maps.slice(0,1):maps).map((map,team)=>{
 const active=a=>keys.has(map[a]);
 const u=online?myTank():match.units.find(u=>u.team===team&&u.kind==='tank');
 if(team===0&&fireGesture?.twin&&u.hp<=0)endPad();
 const repeating=team===0&&fireGesture?.repeat&&!fireGesture.cancel&&performance.now()-fireGesture.started>=220;
 if(repeating){fireGesture.repeating=true;prepareShot(fireButton);}
 // Preserve the trajectory shown while aiming, even if ammo was picked up mid-drag.
 const primary=team===0&&active('fire');
 const queued=team===0&&padShot;
 if(queued){u.shell=queued;u.high=true;padShot=null;}
 else if(primary||(team===0&&twin()&&fireGesture?.pad!==rocketPad))prepareShot(fireButton);
 const c={x:Number(active('right'))-Number(active('left'))+(team===0?stick.x:0),z:Number(active('down'))-Number(active('up'))+(team===0?stick.z:0),fire:repeating||active('fire')||(team===0&&(pendingFire||mouseFire!==null)),turn:Number(active('aimRight'))-Number(active('aimLeft')),rangeDelta:Number(active('far'))-Number(active('near'))};
 if(team===0&&(twin()||primary||queued))c.manualPads=true;
 if(team===0&&stickAim&&!c.turn)Object.assign(c,stickAim);
 else if(team===0&&aimPoint&&!c.turn){c.aim=Math.atan2(aimPoint.x-u.x,aimPoint.z-u.z);c.range=Math.hypot(aimPoint.x-u.x,aimPoint.z-u.z);}
 else if(team===0&&twin()&&!fireGesture&&!queued&&!c.turn&&Math.hypot(stick.x,stick.z)>.1)c.aim=Math.atan2(stick.x,stick.z);
 // The launch direction belongs only to this command. The projectile now
 // travels on its own, leaving the other thumb and the gun free.
 if(team===0&&twin()&&(queued==='arc'||queued==='rocket')&&!fireGesture)stickAim=null;
 return [team,c];
}));for(const team of [0,1])if(pendingOrders[team])result[team].order=pendingOrders[team];pendingOrders={};pendingFire=false;return result;}
function resize(){
 dirty=true;
 const w=viewport.clientWidth,h=viewport.clientHeight;
 if(!w||!h)return;
 const native=window.devicePixelRatio||1;
 lastDensity=native;
 const longest=Math.max(w,h);
 const requested=quality==='4k'?3840/longest:quality==='eco'?Math.min(native,1.5):native;
 const ratio=Math.min(requested,Math.min(3840,renderer.capabilities.maxTextureSize)/longest,Math.sqrt(3840*2160/(w*h)));
 renderer.setDrawingBufferSize(w,h,ratio);
 const aspect=w/h,v=useGrove?Math.max(twin()?5.59:5.88,10.78/aspect):Math.max(7.5,11.5/aspect);camera.left=-v*aspect;camera.right=v*aspect;camera.top=v;camera.bottom=-v;camera.updateProjectionMatrix();}
new ResizeObserver(resize).observe(viewport);
function visual(dt,events=[]){
 $('defenseInfo').hidden=match.experiment!=='combined';
 let ti=0;for(const [id,v] of outpostViews){const t=match.outposts?.find(t=>t.id===id),label=$('outpostLabel'+ti++);v.root.visible=!!t;label.hidden=!t||t.hp<=0;if(!t)continue;
 v.root.position.set(t.x,0,t.z);v.turret.rotation.y=t.turret;v.turret.visible=v.hp.visible=v.zone.visible=t.hp>0;v.rubble.visible=t.hp<=0;v.hp.scale.x=.8*t.hp/t.maxHP;v.hp.position.x=-(.8-v.hp.scale.x)/2;
 baseScreen.set(t.x,1.35,t.z).project(camera);label.style.left=((baseScreen.x*.5+.5)*viewport.clientWidth)+'px';label.style.top=((-baseScreen.y*.5+.5)*viewport.clientHeight)+'px';label.textContent=`ДОТ ${t.hp}/${t.maxHP}`;label.style.borderColor=t.team===0?'#49e3de':'#ff84a3';
 }

 const floorStamp=match.map+':'+match.navRevision;
 if(!useGrove&&floorKey!==floorStamp){
  floorKey=floorStamp;
  for(let row=0,n=0;row<11;row++)for(let col=0;col<19;col++,n++){
   const x=col-9,z=row-5,covered=match.walls.some(w=>w.hp>0&&Math.abs(x-w.x)<w.w/2&&Math.abs(z-w.z)<w.d/2);
   const road=match.experiment==='combined'&&match.map!=='study-lanes-v1'?mapRoad(x,z,match.map):match.experiment!=='legacy'?Math.abs(Math.abs(z)-3)<1||Math.abs(x)>=6:match.map==='maze'?!covered&&Math.abs(x)<8:Math.abs(Math.abs(z)-3.5)<1;
   tiles.setColorAt(n,new THREE.Color(road?[0xb1b47c,0xb8b882][n%2]:[0x739844,0x7b9e47,0x81a64b][n%3]));
  }tiles.instanceColor.needsUpdate=true;
 }

 if(art)art.update(match,events);
 else{
  for(const v of wallViews.values())v.visible=false;
  for(const w of match.walls)wallViews.get(w.id).visible=w.hp>0;
 }
 const lootColors={star:0xffc339,rocket:0xffb442,rapid:0xbd8aff,repair:0x89f599},lootIds=new Set(match.pickups.map(p=>p.id));
 for(const [id,v] of pickupViews)if(!lootIds.has(id)){scene.remove(v);pickupViews.delete(id);}
 for(const p of match.pickups){let v=pickupViews.get(p.id);if(!v){if(art)v=art.supplyModel(p.type);else{v=new THREE.Group();mesh(v,hullGeo,lootColors[p.type],0,.25,0,.48,.42,.48);if(p.type==='repair'){box(v,0xffffff,0,.47,0,.32,.025,.09);box(v,0xffffff,0,.48,0,.09,.025,.32);}else{const o=mesh(v,wheelGeo,0xffffff,0,.48,0,.055,.33,.055);o.rotation.z=Math.PI/2;}}scene.add(v);pickupViews.set(p.id,v);}v.position.set(p.x,.05+Math.sin(match.time*3)*.06,p.z);v.rotation.y=p.type==='star'?Math.sin(match.time*2)*.18:match.time*.8;}
 for(const u of match.units){const v=unitViews.get(u.id);v.root.visible=u.hp>0;v.root.position.set(u.x,0,u.z);v.body.rotation.y=u.yaw;v.turret.rotation.y=u.turret;v.hp.scale.x=.7*u.hp/u.maxHP;v.hp.position.x=-(.7-v.hp.scale.x)/2;v.halo.visible=u.kind==='tank'&&u.shield>0;
  v.front.visible=!!u.armor&&u.hp>0;v.front.rotation.y=u.yaw;if(u.armor){v.sector.material.color.set(u.armor.charges?0xb4f994:0xff8862);v.sector.material.opacity=u.armor.charges?.42:.16;}v.charges.forEach((pip,i)=>{pip.visible=!!u.armor&&u.hp>0;if(u.armor)pip.material.color.set(i<u.armor.charges?0xe5ffd5:0x70463d);});
  if(art)continue;
  const missileMode=match.version==='0.3'&&u.shell==='arc';v.launcher.visible=missileMode;v.cannon.visible=v.muzzle.visible=!missileMode;
  if(missileMode){const t=trajectory(match,u);v.launcher.rotation.x=-Math.atan2(t.vy,Math.hypot(t.vx,t.vz)*.6);}
 }
 match.bases.forEach((b,i)=>{
  baseViews[i].shield.material.opacity=match.time===0?.17:Math.max(.17,baseViews[i].shield.material.opacity-dt*.5);baseViews[i].shield.visible=!!b.protected&&b.hp>0;baseViews[i].g.visible=b.hp>0;const health=$('baseHealth'+i),ratio=b.hp/b.maxHP;
  baseScreen.set(b.x,2.05,b.z).project(camera);
  health.style.left=Math.max(58,Math.min(viewport.clientWidth-58,(baseScreen.x*.5+.5)*viewport.clientWidth))+'px';
  health.style.top=Math.max(55,Math.min(viewport.clientHeight-20,(-baseScreen.y*.5+.5)*viewport.clientHeight))+'px';
  health.className='base-health '+(i===0?'blue':'pink')+(ratio<=1/3?' critical':'')+(b.hp===0?' destroyed':'');
  health.setAttribute('aria-valuenow',String(b.hp));health.setAttribute('aria-valuemax',String(b.maxHP));
  $('baseLabel'+i).textContent=`БАЗА ${b.hp}/${b.maxHP}`;$('baseFill'+i).style.width=(ratio*100)+'%';$('baseFill'+i).style.backgroundColor=ratio<=1/3?'#ff685e':i===0?'#49e3de':'#ff84a3';
 });
 if(match.outposts){const vr=viewport.getBoundingClientRect();match.outposts.forEach((t,i)=>{const label=$('outpostLabel'+i);if(label.hidden)return;const lr=label.getBoundingClientRect(),br=$('baseHealth'+t.team).getBoundingClientRect();if(lr.top<br.bottom&&lr.bottom>br.top&&lr.left<br.right&&lr.right>br.left)label.style.left=(t.team===0?br.right-vr.left+lr.width/2+6:br.left-vr.left-lr.width/2-6)+'px';});}
 const living=new Set(match.shots.map(s=>s.id));
 for(const [id,v] of shotViews)if(!living.has(id)){scene.remove(v);shotViews.delete(id);}
 for(const s of match.shots){
  let v=shotViews.get(s.id);if(!v){v=s.ballistic||s.weapon==='rocket'?createRocket(s.team):new THREE.Mesh(ballGeo,mat(s.weapon==='rapid'?0xbd8aff:s.team===0?0xa6f4ef:0xffb5c4));art?.lightShot(v,s.team,s);scene.add(v);shotViews.set(s.id,v);}v.position.set(s.x,s.y,s.z);
  if(v.userData.flame){const pose=s.ballistic?projectilePose(s):{vx:s.vx,vy:0,vz:s.vz};rocketDirection.set(pose.vx,pose.vy,pose.vz).normalize();v.quaternion.setFromUnitVectors(rocketAxis,rocketDirection);v.userData.flame.scale.z=2.4+Math.sin(match.time*43)*.6;
   if(match.status==='playing'&&!waitingForTurn()&&!document.hidden&&dt>0){v.userData.trailClock+=dt;while(v.userData.trailClock>=.045){v.userData.trailClock-=.045;const age=s.ballistic?Math.max(0,s.age-v.userData.trailClock):0,p=s.ballistic?projectilePose(s,age):{x:s.x-s.vx*v.userData.trailClock,y:s.y,z:s.z-s.vz*v.userData.trailClock};const puff=trailPuffs[trailCursor++%trailPuffs.length];Object.assign(puff,{life:.7,x:p.x-rocketDirection.x*.3,y:p.y-rocketDirection.y*.3,z:p.z-rocketDirection.z*.3});}}
  }

 }
 for(const e of events){if(e.type==='baseShieldDisabled'){notice=(e.team===myTeam()?'Наша':'Вражеская')+' база открыта';noticeUntil=match.time+4;}if(e.type==='baseBlocked'){baseViews[e.team].shield.material.opacity=.4;}if(e.type==='baseDestroyed'){const f=baseViews[e.team].fx;if(f.age<0){f.age=0;f.root.visible=true;f.ruins.visible=true;endReveal=2.6;beep('baseDestroyed');updateCard();}}if(e.type==='supply_collect'&&e.unitId===myTank().id){notice=e.resourceType==='repair'?`Ремонт +${e.healthEffect}♥`:`Запас +${e.ammoEffect} ракет`;noticeUntil=match.time+4;}if(!['supply','combined'].includes(match.experiment)&&e.type==='collect'&&e.id===myTank().id){notice={rocket:'Найдено: 3 ракеты',rapid:'Найдено: 12 скорострельных',repair:'Ремонт +2♥'}[e.loot];noticeUntil=match.time+4;}if(['fire','towerFire','hit','impact','death','destroy','outpostDestroyed','baseBlocked','collect','shield_absorb','shield_recharge'].includes(e.type)){
 if(art&&['hit','impact','death','destroy','outpostDestroyed'].includes(e.type)){beep(e.type);continue;}
 const fx=new THREE.Mesh(rockGeo,fxMat);fx.position.set(e.x,e.muzzleY??.2,e.z);fx.scale.setScalar(e.type==='fire'?.18:.32);art?.burst(fx);scene.add(fx);flashes.push({mesh:fx,life:.2});beep(e.type==='fire'&&e.weapon==='arc'?'launch':e.type);if(e.type==='impact'&&e.r){fx.scale.setScalar(.4);flashes.at(-1).life=.35;const wave=new THREE.Mesh(ringGeo,fxMat);wave.rotation.x=-Math.PI/2;wave.position.set(e.x,.04,e.z);wave.scale.setScalar(.25);scene.add(wave);flashes.push({mesh:wave,life:.35});}}}
 if(match.status==='playing'||match.status==='finished')for(let i=flashes.length-1;i>=0;i--){const f=flashes[i];f.life-=dt;f.mesh.scale.multiplyScalar(1+dt*4);if(f.life<=0){scene.remove(f.mesh);flashes.splice(i,1);}}
 animateRocketTrail(dt);animateBaseFX(dt);
 const tanks=[0,1].map(team=>match.units.find(u=>u.team===team&&u.kind==='tank'));
 updateSight(tanks[myTeam()]);
 const describe=(team)=>{const u=tanks[team],mins=match.units.filter(v=>v.team===team&&v.kind==='minion'&&v.hp>0).length;const level=tankLevel(u),rank=match.cfg.progression?RANKS[level-1].name+' ★ '+u.xp+'/'+(RANKS[level]?.xp??7)+'\n':level>1?RANKS[level-1].name+'\n':'';
 return rank+`БАЗА ${match.bases[team].hp}/${match.cfg.baseHP} · ТАНК ${u.hp>0?u.hp+'♥':Math.max(0,u.respawn).toFixed(1)+'с'} · МИНЬОНЫ ${mins}/${match.cfg.minions}${match.outposts?'\n'+(match.bases[team].protected?'Защита: 2 ДОТа':'База открыта · '+match.outposts.filter(t=>t.team===team&&t.hp>0).length+' ДОТ'):''}${u.armor?'\nБРОНЯ '+u.armor.charges+'/2'+(u.armor.charges<2?' · '+Math.max(0,ARMOR.rechargeSeconds-(match.time-u.armor.lastHit)).toFixed(1)+'с / '+Math.max(0,ARMOR.rechargeDistance-u.armor.moved).toFixed(1)+'м':''):''}`;};
 $('blueScore').textContent=describe(0);$('pinkScore').textContent=describe(1);
 $('status').textContent=match.status==='playing'?`v${match.version} · ${Math.floor(match.time)}с`:match.status==='finished'?'БАЗА РАЗРУШЕНА':'ЛОКАЛЬНЫЙ БОЙ';
 $('rules').textContent=`v${match.version} · ${match.experiment!=='legacy'?PROFILES[match.experiment].label+' · '+(MAPS[match.map]?.label||'Два пути'):match.map==='grove'?'Солнечная роща':match.map==='maze'?'Лабиринт':'Полосы'} · ${online?(myTeam()?'Ты за Рубин':'Ты за Бирюзу'):match.bot?'Бирюзовый vs AI':'Два человека / одна клавиатура'}`;
 if(!twin()){
  $('arc').textContent=tanks[myTeam()].high?'ВЫСОКАЯ':'НИЗКАЯ';
 }
 const seconds=t=>(Math.ceil(t*10)/10).toFixed(1).replace('.',',')+' с';
 const weaponName=u=>({arc:'РАКЕТНАЯ ДУГА',direct:'ПРЯМОЙ',rocket:`ПРЯМАЯ РАКЕТА ×${u.ammo.rocket}`,rapid:`СКОРОСТР. ×${u.ammo.rapid}`}[u.shell]);
 if(twin()&&$('rocketLabel')){
  const p=tanks[myTeam()];
  for(const [pad,name,label] of [[fireButton,'Пушка','fireLabel'],[rocketPad,'Ракета','rocketLabel']]){
   const g=fireGesture?.pad===pad?fireGesture:null;
   const extra=pad===rocketPad?p.ammo.rocket:p.ammo.rapid;
   const remaining=weaponCooldown(p,padWeapon(pad,p));
   const text=g?.cancel?'Отмена':remaining>0?seconds(remaining):name+(extra?' ×'+extra:'');
   if($(label).textContent!==text)$(label).textContent=text;
   pad.classList.toggle('cooling',remaining>0);
   if(pad===rocketPad&&pad.getAttribute('aria-disabled')!==String(remaining>0))pad.setAttribute('aria-disabled',String(remaining>0));
   pad.removeAttribute('aria-pressed');
  }
 }else{
  $('shell').textContent=tanks[myTeam()].shell==='rapid'?'СКОРОСТР.':'СНАРЯД';$('shell').setAttribute('aria-pressed',String(['direct','rapid'].includes(tanks[myTeam()].shell)));$('rocketSelect').setAttribute('aria-pressed',String(['arc','rocket'].includes(tanks[myTeam()].shell)));
  // Keep the icon and draggable knob when a wide viewport becomes narrow.
  const p=tanks[myTeam()],remaining=weaponCooldown(p);
  rocketPad.removeAttribute('aria-disabled');rocketPad.classList.remove('cooling');
  ($('rocketLabel')||rocketPad).textContent=p.rocketCooldown>0?seconds(p.rocketCooldown):p.shell==='rocket'?`РАКЕТА ×${p.ammo.rocket}`:'РАКЕТА';
  $('fireLabel').textContent=fireGesture?'ОТПУСТИ':remaining>0?seconds(remaining):'ОГОНЬ';$('arc').disabled=tanks[myTeam()].shell!=='arc';
 }
 $('ammo1').hidden=match.bot||online;
 for(const team of [0,1])$('ammo'+team).textContent=`${team+1}: ${weaponName(tanks[team])}`;
 const launcher=tanks[myTeam()].rocketCooldown;
 if(!twin()&&match.version==='0.3'&&match.status==='playing'&&launcher>0)$('status').textContent+=' · Ракета через '+seconds(launcher);
 $('status').textContent+=match.version==='0.3'&&match.status==='playing'?` · ${tanks[myTeam()].shell==='arc'?(tanks[myTeam()].high?'ВЫСОКАЯ':'НИЗКАЯ')+' '+tanks[myTeam()].range.toFixed(1)+'м':weaponName(tanks[myTeam()])}`:'';
 if(!useGrove&&match.bot&&match.status==='playing'&&match.map!=='grove')$('status').textContent+=` · AI: ${tanks[1].intent==='defend'?'ЗАЩИТА':'АТАКА'}`;
 if(notice&&match.time<noticeUntil)$('status').textContent+=` · ${notice}`;
 $('hint').textContent=match.version==='0.1'?'WASD / Пробел · Стрелки / Enter · Esc — пауза':`Q/E · ,/. башни | v${match.version}${match.version==='0.3'?` · Пробел — пушка · ${rocketLabel} — ракета · R/F и / Shift дальность · T/\\ дуга · G/− снаряд`:''} · касание поля: прицел`;
 updateStudyHUD(tanks);
 if(art)art.hud(match,tanks,events,match.time<noticeUntil?notice:'');
 if(online){
  $('ammo0').textContent=weaponName(tanks[myTeam()]);
  $('order0').setAttribute('aria-label',myTeam()?'Маршрут Рубина':'Маршрут Бирюзы');
 }
 $('stats').textContent=`${renderer.info.render.calls} calls · ${renderer.info.render.triangles} triangles`;
 viewport.dataset.snapshot=JSON.stringify({version:match.version,experiment:match.experiment,teamOrders:match.teamOrders,map:match.map,status:match.status,time:match.time,winner:match.winner,bases:match.bases.map(b=>b.hp),baseShields:match.bases.map(b=>!!b.protected),outposts:match.outposts,units:match.units.map(u=>({id:u.id,x:u.x,z:u.z,yaw:u.yaw,armor:u.armor,hp:u.hp,respawn:u.respawn,vx:u.vx,vz:u.vz,turret:u.turret,range:u.range,high:u.high,shell:u.shell,xp:u.xp,level:tankLevel(u),ammo:u.ammo,cooldown:u.cooldown,rocketCooldown:u.rocketCooldown,intent:u.intent,turns:u.turns,lane:u.assignedLane,stage:u.stage})),pickups:match.pickups,supply:supplyForecast(match),walls:match.walls.filter(w=>Number.isFinite(w.hp)).map(w=>({id:w.id,hp:w.hp})),shots:match.shots.map(s=>({x:s.x,z:s.z,y:s.y,ballistic:s.ballistic,owner:s.owner,weapon:s.weapon,remainingRange:s.remainingRange})),trailPuffs:smokeTrail.count,baseFX:baseViews.map(v=>v.fx.age),geometries:renderer.info.memory.geometries});
}
function finalize(reason){if(run&&!run.finishReason){finishRun(run,match,reason);runStore.put(run);}}
function queueOrder(team){if(online)team=0;if(!['orders','combined'].includes(match.experiment)||match.status!=='playing'||(match.bot&&team===1))return;const choices=['split','up','down'],current=pendingOrders[team]||match.teamOrders[online?myTeam():team];pendingOrders[team]=choices[(choices.indexOf(current)+1)%3];if(fireGesture){fireGesture=null;centerPad();} }
$('order0').addEventListener('pointerdown',()=>queueOrder(0));$('order1').addEventListener('pointerdown',()=>queueOrder(1));
// Keep the pickup countdown off a passing turret or the player's sight.
// Reserve a small margin for the muzzle flare even at phone scale.
const supplyProjection=new THREE.Vector3();
function supplyOverlap(x,y,scale){
 function overlaps(obj,height,radius){
  supplyProjection.set(obj.x,height,obj.z).project(camera);
  const dx=Math.abs((supplyProjection.x-x)*(camera.right-camera.left)*.5);
  const dy=Math.abs((supplyProjection.y-y)*camera.top-11/scale);
  return dx<radius+44/scale&&dy<radius+12/scale;
 }
 return match.units.some(u=>u.hp>0&&overlaps(u,.46,u.kind==='tank'?.91:.49))
  ||sight.visible&&overlaps(sight.position,sight.position.y,sight.scale.x*.58);
}
function updateStudyHUD(tanks){
 const supplies=supplyForecast(match);
 for(const i of [0,1]){
  const p=supplies[i],label=$('supplyPoint'+i);
  label.hidden=!p||!['playing','paused'].includes(match.status);
  if(label.hidden)continue;
  baseScreen.set(p.x,.8,p.z).project(camera);
  const w=viewport.clientWidth,h=viewport.clientHeight;
  label.style.left=(baseScreen.x*.5+.5)*w+'px';
  label.style.top=(-baseScreen.y*.5+.5)*h+'px';
  const text=`${p.type==='repair'?'✚ +2♥':'🚀 +3'} · ${Math.ceil(p.seconds)}с`;
  if(label.textContent!==text)label.textContent=text;
  label.dataset.active=String(p.active||p.warning);
  label.style.opacity=art&&supplyOverlap(baseScreen.x,baseScreen.y,h/(camera.top*2))?'0':'';
 }
 $('supplyStatus').hidden=!['supply','combined'].includes(match.experiment)||match.status!=='playing';$('supplyStatus').textContent=supplies.map(p=>`${p.type==='repair'?'↑ Ремонт +2♥':'↓ Ракеты +3'}: ${p.active?'исчезнет':p.warning?'скоро':'через'} ${Math.ceil(p.seconds)}с`).join(' · ');const study=match.experiment!=='legacy',names={split:'поровну',up:'верх',down:'низ'};$('ordersPanel').hidden=!['orders','combined'].includes(match.experiment)||match.status!=='playing';$('order1').hidden=match.bot||online;$('orderStatus1').hidden=online;if(study){for(const team of [0,1])$('order'+team).textContent=`Маршрут: ${names[match.teamOrders[online?myTeam():team]]}`;$('orderStatus1').textContent=`${match.bot?'AI':'Розовый'}: ${names[match.teamOrders[1]]}`;} $('studyStatus').hidden=!study||match.status!=='playing';if(study)$('studyStatus').textContent=[0,1].map(team=>{const mins=match.units.filter(u=>u.team===team&&u.kind==='minion');const paths=mins.map(u=>u.hp>0?(u.assignedLane==='up'?'↑':u.assignedLane==='down'?'↓':'↔'):`${Math.max(0,u.respawn).toFixed(1)}с`).join(' ');const threatened=match.units.some(u=>u.team!==team&&u.hp>0&&u.x*(team===0?1:-1)<0);return `${team===0?'Бирюз.':'Роз.'}: ${paths}${threatened?' · БАЗА ПОД УГРОЗОЙ':''}`;}).join(' | ');}
$('compare').textContent='L0 — исходные «Два пути»';$('compare').addEventListener('click',()=>{if(run){run.selectedReplay='control';runStore.put(run);}$('experiment').value='control';reset('variant_change');});
for(const id of ['fun','clarity','controlRating','feedbackNote'])$(id).addEventListener('change',()=>{if(!run)return;const rating=id=>{const n=Number($(id).value);return n>=1&&n<=7&&Number.isInteger(n)?n:null;};run.feedback={fun:rating('fun'),clarity:rating('clarity'),control:rating('controlRating'),note:$('feedbackNote').value.slice(0,500)};runStore.put(run);});
$('exportRuns').addEventListener('click',()=>{if(run)runStore.put(run);$('exportPreview').hidden=false;$('exportPreview').value=runStore.export();const blob=new Blob([runStore.export()],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='tanchiki-results.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);});$('clearRuns').addEventListener('click',()=>{runStore.clear();updateCard();});
window.addEventListener('pagehide',()=>{if(run)runStore.put(run);});
function closeHandling(){
 const panel=$('speedPanel');
 if(!panel||panel.hidden)return;
 panel.hidden=true;
 $('overlay').firstElementChild.hidden=false;
 $('overlay').scrollTop=0;
}
function setRoomHandling(values){
 handling=applyHandling(match,values);dirty=true;
 if($('speedPanel')&&!$('speedPanel').hidden)showHandling(true);
}
function settingInput(key){
 return $(key.endsWith('Damage')?key:key+'Speed');
}
function showHandling(keepDevice=false){
 const panel=$('speedPanel'),guest=online&&room?.guest;
 const locked=online&&(!room||guest||room.ready);
 $('speedNote').textContent=guest?'Настройки обоих танков выбирает создатель комнаты.':
  locked?'Правила боя зафиксированы до следующей паузы.':
  online?'Настройки действуют для обоих игроков.':'Настройки действуют для тебя и соперника.';
 for(const key of Object.keys(handlingLimits)){
  const input=settingInput(key);
  input.disabled=locked;input.value=handling[key];input.oninput();
 }
 $('progression').disabled=locked;$('progression').checked=!!handling.progression;
 for(const el of panel.querySelectorAll('[name=startLevel]')){
  el.disabled=locked;el.checked=Number(el.value)===handling.startLevel;
 }
 if(!keepDevice){
  $('aimSensitivity').value=aimSensitivity;$('aimSensitivity').oninput();
  $('displayQuality').value=quality;
 }
 $('speedReset').hidden=locked;
 $('overlay').firstElementChild.hidden=true;
 panel.hidden=false;
 $('overlay').scrollTop=0;
}
function setupHandling(){
 const overlay=$('overlay'),eyebrow=overlay.querySelector('.eyebrow');
 const row=document.createElement('div');
 row.id='speedRow';
 eyebrow.before(row);row.append(eyebrow);
 const button=document.createElement('button');
 button.id='speedOpen';button.setAttribute('aria-controls','speedPanel');
 button.innerHTML='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 7h4m5 0h9M3 17h10m5 0h3"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/></svg>Настройки';
 button.onclick=()=>showHandling();row.append(button);
 const panel=document.createElement('section');
 panel.hidden=true;panel.id='speedPanel';panel.className='card';
 panel.setAttribute('aria-labelledby','speedTitle');
 panel.innerHTML=`<div class="settings-head"><h2 id="speedTitle">Настройки танка</h2>
 <label class="rank-option" for="progression">Прокачка <input type="checkbox" role="switch" id="progression"></label></div>
 <div class="rank-row" role="radiogroup" aria-labelledby="rankTitle">
  <span id="rankTitle">Стартовый уровень</span>
  <div class="rank-choices">${RANKS.map(({name},i)=>`
   <label><input type="radio" name="startLevel" value="${i+1}"><span><b>${['I','II','III'][i]}</b> ${name}</span></label>`).join('')}
  </div>
 </div>
 <p id="speedNote"></p>
 <div class="tank-settings">
 <div>
 <label for="moveSpeed">Движение <output id="moveValue" for="moveSpeed"></output></label>
 <input id="moveSpeed" type="range">
 <label for="turnSpeed">Поворот башни <output id="turnValue" for="turnSpeed"></output></label>
 <input id="turnSpeed" type="range">
 <label for="reloadSpeed">Перезарядка ракеты <output id="reloadValue" for="reloadSpeed"></output></label>
 <input id="reloadSpeed" type="range">
 </div>
 <div>
 <label for="rocketDamage">Урон ракеты <output id="rocketDamageValue" for="rocketDamage"></output></label>
 <input id="rocketDamage" type="range">
 <label for="shellDamage">Урон снаряда <output id="shellDamageValue" for="shellDamage"></output></label>
 <input id="shellDamage" type="range">
 <div class="touch-aim">
 <label for="aimSensitivity">Чувствительность пушки <output id="aimValue" for="aimSensitivity"></output></label>
 <input id="aimSensitivity" type="range" min="5" max="100" step="5">
 </div>
 </div>
 </div>
 <div class="device-actions">
 <label for="displayQuality">Графика
 <select id="displayQuality">
  <option value="native">По экрану</option>
  <option value="4k">4K</option>
  <option value="eco">Экономная</option>
 </select></label>
 <div class="speedActions"><button id="speedReset">Сбросить</button><button id="speedDone">Готово</button></div>
 </div>`;
 overlay.append(panel);
 const guide=document.createElement('p');
 guide.textContent='Прокачка за бой. Миньон даёт 1 очко, звезда и танк соперника — 2, ДОТ — 3. Ветеран (3) стреляет более быстрыми снарядами. Гвардеец (7) стреляет из двух пушек и быстрее ломает кирпичи. При гибели теряешь ступень до стартового уровня. Без прокачки уровень фиксирован.';
 $('instructions').append(guide);
 function explainRank(){
  const selected=Number(panel.querySelector('[name=startLevel]:checked').value);
  const name=RANKS[selected-1].name;
  $('speedNote').textContent=(!$('progression').checked||selected===3)
   ?`Оба танка останутся на уровне «${name}» весь бой.`
   :`Оба танка начнут с уровня «${name}» и не опустятся ниже.`;
 }
 $('progression').onchange=explainRank;
 for(const el of panel.querySelectorAll('[name=startLevel]'))el.onchange=explainRank;
 const aim=$('aimSensitivity');
 aim.oninput=()=>{
  const text=aim.value+'%';
  $('aimValue').value=text;aim.setAttribute('aria-valuetext',text);
  aim.style.setProperty('--fill',100*(aim.valueAsNumber-5)/95+'%');
 };
 for(const key of Object.keys(handlingLimits)){
  const input=settingInput(key),{min,max,step}=handlingLimits[key];
  Object.assign(input,{min,max,step});
  input.oninput=()=>{
   const text=key==='reload'?input.value.replace('.',',')+' с':key==='move'?input.value+'%':key==='turn'?input.value+'°/с':input.value;
   $(key+'Value').value=text;
   input.setAttribute('aria-valuetext',text);
   input.style.setProperty('--fill',100*(input.valueAsNumber-min)/(max-min)+'%');
  };
 }
 $('speedReset').onclick=()=>{
  $('progression').checked=true;
  panel.querySelector('[name=startLevel][value="1"]').checked=true;
  explainRank();
  aim.value=defaultAim;aim.oninput();$('displayQuality').value='native';
  for(const key of Object.keys(handlingLimits)){
   const input=settingInput(key);input.value=handlingLimits[key].initial;input.oninput();
  }
 };
 $('speedDone').onclick=()=>{
  const nextQuality=$('displayQuality').value;
  if(aim.valueAsNumber!==aimSensitivity||nextQuality!==quality){
   aimSensitivity=aim.valueAsNumber;
   if(quality!==nextQuality){quality=nextQuality;resize();}
   try{localStorage.setItem(deviceKey,JSON.stringify({aim:aimSensitivity,quality}));}catch{}
  }
  if(!$('moveSpeed').disabled&&(!online||room&&!room.guest&&!room.ready)){
   const settings=Object.keys(handlingLimits);
   const values=Object.fromEntries(settings.map(key=>[key,settingInput(key).valueAsNumber]));
   values.progression=Number($('progression').checked);
   values.startLevel=Number(panel.querySelector('[name=startLevel]:checked').value);
   if(Object.keys(values).some(key=>values[key]!==handling[key])){
    handling=applyHandling(match,values);dirty=true;
    if(run)recordEvent(run,{type:'handling',...handling},match.time);
    try{localStorage.setItem(handlingKey,JSON.stringify(handling));}catch{}
    room?.handlingChanged();
   }
  }
  closeHandling();button.focus({preventScroll:true});
 };
}
async function connectRoom(){
 $('play').disabled=true;
 $('title').textContent='Подключение…';$('message').textContent='';$('play').textContent='Соединяемся…';
 try{
  const {openRoom}=await import('./pvp-room.mjs?v=8');
  room=await openRoom({
   game:()=>match,handling:()=>handling,setHandling:setRoomHandling,portrait:()=>waitingForTurn(),
   unlock(){
    if(!soundChosen){soundChosen=true;muted=false;$('sound').setAttribute('aria-pressed','true');$('sound').setAttribute('aria-label','Выключить звук');}
    beep('fire');
   },
   setStatus(status){
    clearInput();accumulator=0;last=performance.now();match.status=status;
    updateCard();if(status==='playing')viewport.focus({preventScroll:true});
   },
   restart(){reset('rematch');},
   finish(events){clearInput();visual(0,events);updateCard();}
  });
  room.paint();
 }catch(e){
  console.error(e);$('title').textContent='Комната недоступна';
  $('message').textContent='Обнови страницу или открой ссылку в Safari или Chrome.';
  $('play').textContent='Обновить';$('play').disabled=false;
  $('play').onclick=()=>location.reload();
 }
}
function begin(){
 if(art)smokeTrail.material.opacity=.23;
 updateCard();resize();visual(0);last=performance.now();
 requestAnimationFrame(frame);
}
if(useGrove){
 document.querySelector('main').inert=true;
 $('play').disabled=true;
 $('title').textContent='Загружаем карту…';
 import('./grove/grove-play.mjs?v=22')
 .then(module=>module.mount({scene,scenery,renderer,sun,match,unitViews,baseViews,mapRoad,camera,outpostViews,rocketLabel}))
 .then(result=>{
  art=result;viewport.dataset.tank='grove';$('difficulty').value=match.cfg.difficulty||difficulty;$('difficulty').addEventListener('change',()=>reset('variant_change'));$('map').value=match.map;
  setupHandling();begin();document.querySelector('main').inert=false;
  if(online)connectRoom();
  else{
   const invite=document.createElement('a');
   invite.href=location.hostname==='ceo-aivocado.github.io'?'https://tanchiki-duels.duel-relay.workers.dev/?pvp=1':'?pvp=1';
   invite.id='createRoom';invite.textContent='Играть с другом · 1 × 1';
   $('play').after(invite);
  }
 }).catch(error=>{
  console.error(error);$('title').textContent='Карта не загрузилась';
  $('message').textContent='Обнови страницу. Если ошибка повторится, открой обычную тестовую версию.';
 });
}else begin();
Object.defineProperty(window,'hybrid',{get:()=>({handling:{...handling},difficulty:match.cfg.difficulty,version:match.version,map:match.map,status:match.status,time:match.time,winner:match.winner,bot:match.bot,bases:match.bases.map(b=>({team:b.team,hp:b.hp})),units:match.units.map(u=>({id:u.id,x:u.x,z:u.z,yaw:u.yaw,armor:u.armor,hp:u.hp,respawn:u.respawn,vx:u.vx,vz:u.vz,turret:u.turret,range:u.range,high:u.high,shell:u.shell,xp:u.xp,level:tankLevel(u),ammo:u.ammo,cooldown:u.cooldown,rocketCooldown:u.rocketCooldown,intent:u.intent,turns:u.turns,lane:u.assignedLane,stage:u.stage})),pickups:match.pickups,supply:supplyForecast(match),walls:match.walls.filter(w=>Number.isFinite(w.hp)).map(w=>({id:w.id,hp:w.hp})),shots:match.shots.map(s=>({x:s.x,z:s.z,y:s.y,ballistic:s.ballistic,owner:s.owner,weapon:s.weapon,remainingRange:s.remainingRange})),trailPuffs:smokeTrail.count,baseFX:baseViews.map(v=>v.fx.age),geometries:renderer.info.memory.geometries,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles})});
function frame(now){
 const dt=Math.min((now-last)/1000,.1);last=now;let events=[];
 if(art&&!dirty&&match.status!=='playing'&&endReveal<=0){requestAnimationFrame(frame);return;}
 dirty=false;
 if(waitingForTurn()&&match.status==='playing')pause();
 if(match.status==='playing'){
  smoothGunAim(dt);
  if(room?.guest)events=room.guestFrame(now,inputs()[0]);
  else{
   accumulator+=dt;
   while(accumulator>=1/60&&match.status==='playing'){
    const local=inputs();
    step(match,1/60,room?room.hostControls(local[0]):local);
    recordStep(run,match);events.push(...match.events);accumulator-=1/60;
   }
   room?.publish(now,events);
  }
  if(match.status==='finished'){finalize(match.winner===null?'draw':'base_destroyed');clearInput();updateCard();}else if(run&&Math.floor(match.time)!==lastSavedSecond){lastSavedSecond=Math.floor(match.time);runStore.put(run);}
 }else accumulator=0;
 visual(dt,events);renderer.render(scene,camera);requestAnimationFrame(frame);
}
