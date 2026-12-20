// Network positions use the original arena grid. World X,Z = x,y/K.
export const W=1586,H=992,K=.84,ROUND=150,HP=100,R=19
export const clamp=(n,a,b)=>Math.min(b,Math.max(a,n))
export const delta=a=>Math.atan2(Math.sin(a),Math.cos(a))
export const dist=(a,b)=>Math.hypot(a.x-b.x,(a.y-b.y)/K)
export const dir=(a,b)=>Math.atan2((b.y-a.y)/K,b.x-a.x)
export function offset(p,a,d){return {x:p.x+d*Math.cos(a),y:p.y+K*d*Math.sin(a)}}
export const terrain=[
 // canal with passages at y=145,485,805
 [756,0,856,119,1],[756,169,856,431,1],[756,544,856,773,1],[756,838,856,H,1],
 [338,287,480,341],[485,306,512,331],[533,218,678,310],[665,252,727,314],
 [1258,710,1394,778],[442,363,600,385],[1236,269,1394,289],[1381,278,1414,334],[1340,317,1385,342],
 [344,621,358,663],[359,650,529,673],[483,638,535,664],[985,742,1117,765],
 [1323,593,1415,614],[1315,577,1333,630],[1056,330,1090,350],[344,351,414,377],
 ...[[289,236],[395,230],[483,230],[989,250],[1113,260],[171,594],[223,610],[1195,748],[1468,676],
 [137,49],[365,60],[514,55],[666,53],[976,56],[1258,73],[1331,44],[1559,162],
 [41,171],[327,922],[419,933],[578,906],[661,899],[1164,957],[1315,912],[1555,828],
 [503,594],[689,367],[889,624],[1127,370],[311,675],[1202,253],[943,718],[283,411],[1273,571]]
 .map(([x,y])=>[x-19,y-16,x+19,y+16,'tree'])
]
const cover=[[568,410,589,465],[1005,507,1026,562],[626,604,694,624],[941,367,1008,387],
 [369,529,437,549],[1178,430,1246,450],[604,178,626,215],[1029,680,1051,738],
 [249,360,269,422],[1166,593,1186,648],[396,720,470,740],[1155,159,1223,179]]
function spawn(i,n=0){
 const y=[486,143,807][n%3],x=i===0?(n?275:314):(n?1302:1277)
 return {x,y,a:i?Math.PI:0,gun:i?Math.PI:0,v:0,hp:HP,cd:0,rc:0,shield:n?2.2:0,dead:0,recoil:0}
}
export function create(){
 return {t:0,score:[0,0],units:[spawn(0),spawn(1)],walls:cover.map(b=>({b,hp:2})),shots:[],events:[],seq:0,
 brain:{next:0,goal:null,aim:Math.PI,seen:0},done:false}
}
function hit(b,p,r){
 const dx=p.x-clamp(p.x,b[0],b[2]),dy=(p.y-clamp(p.y,b[1],b[3]))/K
 return dx*dx+dy*dy<=r*r
}
export function block(m,p,r=R,shell=false){
 if(p.x<r+10||p.x>W-r-10||p.y<r*K+12||p.y>H-r*K-12)return true
 for(const b of terrain)if(!(shell&&b[4]===1)&&hit(b,p,r))return true
 for(const w of m.walls)if(w.hp>0&&hit(w.b,p,r))return w
 return false
}
export function sight(m,a,b,shell=true){
 const N=Math.ceil(dist(a,b)/(shell?6:9))
 for(let i=1;i<=N;i++)if(block(m,{x:a.x+(b.x-a.x)*i/N,y:a.y+(b.y-a.y)*i/N},shell?2:R+1,shell))return false
 return true
}
// Uniform cost flood with clearance. Smooth toward farthest reachable node.
const stride=16,cols=Math.ceil(W/stride),rows=Math.ceil(H/stride)
function node(i){return {x:(i%cols)*stride+8,y:Math.floor(i/cols)*stride+8}}
function nearest(m,p){
 let best=1e9,id=-1
 const k=Math.floor(p.x/stride)+Math.floor(p.y/stride)*cols
 for(let x=-3;x<=3;x++)for(let y=-3;y<=3;y++){
  const j=k+x+y*cols,q=node(j),d=dist(q,p)
  if(d<best&&!block(m,q,R+1)&&sight(m,p,q,false)){best=d;id=j}
 }
 return id
}
export function route(m,a,b){
 if(sight(m,a,b,false))return b
 const start=nearest(m,a),end=nearest(m,b)
 if(start<0||end<0)return null
 const prev=new Int32Array(cols*rows).fill(-1),q=[start]
 prev[start]=start
 for(let j=0;j<q.length&&prev[end]<0;j++){
  const i=q[j]
  for(const n of [i+1,i-1,i+cols,i-cols]){
   if(prev[n]!==-1)continue
   const v=node(n)
   if(block(m,v,R+1)){prev[n]=-2;continue}
   prev[n]=i;q.push(n)
  }
 }
 if(prev[end]<0)return null
 let k=end
 while(k!==start&&!sight(m,a,node(k),false))k=prev[k]
 return node(k)
}
function bot(m,dt){
 const [p,u]=m.units,b=m.brain,d=dist(u,p),t=m.t
 if(p.dead||u.dead){b.seen=0;b.next=0;return {}}
 const clear=sight(m,u,p),visible=d<361&&clear
 b.seen=visible?b.seen+dt:0
 if(t>=b.next){
  const predicted=offset(p,p.a,p.v*Math.min(.55,d/470)*.67)
  b.aim=dir(u,predicted)+Math.sin(t*3.4)*.066+Math.sin(t*.93)*.04
  b.goal=route(m,u,p)
  b.next=t+.27
 }
 let a=b.goal?dir(u,b.goal):dir(u,p),power=1
 if(visible&&d<236){
  const side=Math.sin(t*.92)>0?1:-1
  a=dir(u,p)+side*(d<122?2.77:1.48)
  power=block(m,offset(u,a,38),R+3)?0:.57
 }
 const shoot=visible&&b.seen>.85&&Math.abs(delta(b.aim-u.gun))<.075&&p.shield<=0
 const rocket=shoot&&u.rc<=0&&d>135&&t>13&&b.seen>1.65
 return {x:Math.cos(a)*power,y:Math.sin(a)*power,aim:b.aim,fire:shoot&&(rocket||u.cd<=0&&Math.sin(t*2)>.05),rocket}
}
function move(m,i,c,dt){
 const u=m.units[i],other=m.units[1-i]
 if(u.dead>0){
  u.dead=Math.max(0,u.dead-dt)
  if(!u.dead){
   let n=m.score[1-i],s=spawn(i,n)
   if(dist(s,other)<310)s=spawn(i,n+1)
   Object.assign(u,s);m.brain.next=0;m.brain.seen=0
  }
  return
 }
 for(const k of ['cd','rc','shield','recoil'])u[k]=Math.max(0,u[k]-dt)
 let v=0
 const mag=Math.min(1,Math.hypot(c.x||0,c.y||0))
 if(mag>.09){
  let da=delta(Math.atan2(c.y,c.x)-u.a),back=Math.abs(da)>Math.PI*.57
  if(back)da=delta(da+Math.PI)
  u.a=delta(u.a+clamp(da,-3.4*dt,3.4*dt))
  v=(back?-68:81)*mag*Math.max(0,Math.cos(da))
 }
 u.v+=clamp(v-u.v,-190*dt,190*dt)
 const target=offset(u,u.a,u.v*dt)
 for(const k of ['x','y']){
  const old=u[k];u[k]=target[k]
  if(block(m,u)||(!other.dead&&dist(u,other)<46))u[k]=old
 }
 if(Number.isFinite(c.aim))u.gun=delta(u.gun+clamp(delta(c.aim-u.gun),-2.73*dt,2.73*dt))
 const rocket=!!c.rocket
 if(c.fire&&!(rocket?u.rc:u.cd)&&u.recoil<.01){
  if(rocket)u.rc=10;else u.cd=1.12
  u.recoil=.19;u.shield=0
   const pos=offset(u,u.gun,52)
  m.events.push({...pos,type:'fire',i,rocket,a:u.gun})
  m.shots.push({x:u.x,y:u.y,i,a:u.gun,rocket,d:0,id:m.seq++})
 }
}
function impact(m,s,w,opponent){
 const {i,x,y,rocket}=s
 if(w?.b){
  w.hp=Math.max(0,w.hp-(rocket?2:1))
  if(!w.hp)m.brain.next=0
 }
 m.events.push({type:'impact',x,y,rocket,wall:!!w?.b,i})
 if(opponent&&!opponent.shield&&!opponent.dead){
  opponent.hp=Math.max(0,opponent.hp-(rocket?55:26))
  m.events.push({type:'hit',i,x,y})
  if(!opponent.hp){
   m.score[i]++;opponent.dead=3.25;opponent.v=0
   m.events.push({type:'kill',i,x:opponent.x,y:opponent.y})
  }
 }
}
export function step(m,dt,local={},away=null){
 if(m.done)return
 dt=Math.min(ROUND-m.t,dt);m.t+=dt
 const enemy=away??bot(m,dt)
 move(m,0,local,dt);move(m,1,enemy,dt)
 m.shots=m.shots.filter(s=>{
  const target=m.units[1-s.i],range=s.rocket?465:388
  // Sweep the barrel too: even at point blank a wall stops a shot.
  let left=(s.d===0?52:0)+(s.rocket?252:395)*dt
  while(left>0){
   const ds=Math.min(4,left);left-=ds;s.d+=ds
   Object.assign(s,offset(s,s.a,ds))
   const w=block(m,s,2,true),direct=!target.dead&&dist(s,target)<21
   if(w||direct||s.d>=range){
    impact(m,s,w,!w&&(direct||s.rocket&&dist(s,target)<47)?target:null)
    return false
   }
  }
  return true
 })
 if(m.t>=ROUND-1e-8){m.done=true;m.t=ROUND}
}
export function camera(u,width,height){
 return {x:clamp(u.x,width/2,W-width/2),y:clamp(u.y,height/2,H-height/2)}
}
