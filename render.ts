import {budget} from './preferences.ts'
import {feel,pose} from './feel.ts'
import {environment as cfg} from './balance.ts'
import {flatScene,markings} from './scenery.ts'
import {jobs,slash} from './roles.ts'
import {tints} from './forge.ts'
import {colors as lootColors,caption} from './chapter.ts'
import {obstacles} from './layout.ts'
import {type World,type Point,type Effect,type Hero,type Mob,type Bolt,project as Y,windup,reach,swingAngle} from './world.ts'
import {Veil} from './sight.ts'
import {fireRadius} from './world.ts'
import {sound,criticalSound} from './sound.ts'

const {sin,cos,PI,max,min,abs}=Math
const tau=2*PI
const clamp=(v:number,lo:number,hi:number)=>max(lo,min(hi,v))
type C=CanvasRenderingContext2D
// Atlas bounds measured in a 750 by 500 reference grid. The pivot stays on the floor.
const frames=[
 [9,12,142,238,84,108],[162,28,358,223,274,98],[364,35,586,225,464,93],[586,16,739,234,665,101],
 [3,286,144,479,65,66],[150,284,355,470,250,63],[356,250,516,485,427,79],[518,290,750,476,597,65],
 [11,18,146,178,92,102],[190,20,368,150,280,88],[388,22,539,178,476,102],[579,21,747,156,666,88],
 [31,230,145,336,88,62],[181,226,370,331,267,58],[400,231,547,337,467,62],[573,223,744,338,651,64]
]
const colors=['#ff6612','#ff9e17','#21fae7','#ff3d10','#528bff','#ee56ff']
function oval(c:C,x:number,y:number,w:number,h:number,color:string){
 c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fill()
}
function glow(c:C,x:number,y:number,r:number,color:string){
 const g=c.createRadialGradient(x,y,0,x,y,r)
 g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00')
 c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
}
function text(c:C,s:string,x:number,y:number,size:number,color:string){
 c.font='bold '+size+'px Georgia, SimSun';c.textAlign='center'
 c.lineWidth=3;c.strokeStyle='#120b08dd';c.strokeText(s,x,y)
 c.fillStyle=color;c.fillText(s,x,y)
}
function arc(c:C,x:number,y:number,r:number,start:number,end:number,stroke:string,width:number,fill?:string){
 c.beginPath()
 if(fill)c.moveTo(x,y)
 c.arc(x,y,r,start,end)
 if(fill){c.closePath();c.fillStyle=fill;c.fill()}
 c.strokeStyle=stroke;c.lineWidth=width;c.stroke()
}
function sprite(c:C,img:HTMLImageElement,frame:number,x:number,y:number,left:boolean){
 const [a,b,d,e,p,size]=frames[frame]
 const k=size/(e-b),sx=img.width/750,sy=img.height/(frame<8?500:375)
 c.save();c.translate(x,y)
 if(left)c.scale(-1,1)
 c.drawImage(img,a*sx,b*sy,(d-a)*sx,(e-b)*sy,(a-p)*k,-size,(d-a)*k,size)
 c.restore()
}
function flame(c:C,x:number,y:number,t:number){
 const f=sin(t/98+x)+cos(t/44+y)
 glow(c,x,y,82+f*5,'#ff67164a')
 glow(c,x,y,32,'#ff6b1388')
 for(let j=0;j<5;j++){
  const u=x+sin(t/85+j)*4,v=y-j*(2+f*.28)
  oval(c,u,v,7-j,7-j,j<2?'#fff198':'#ff921883')
 }
}
let remaining=0
function sparks(c:C,x:number,y:number,r:number,t:number,count:number,color:string,seed:number){
 c.strokeStyle=color;c.lineWidth=1.6;c.beginPath()
 for(let i=0;i<count&&remaining-- > 0;i++){
  const a=i*2.4+seed,d=r*(.6+.4*cos(8*i))*t
  c.moveTo(x+cos(a)*d,y+sin(a)*d*.82)
  c.lineTo(x+cos(a)*(d+7),y+sin(a)*(d+7)*.82)
 }
 c.stroke()
}
import {countdown} from './tactics.ts'
import {foes} from './balance.ts'
function marker(c:C,m:Mob){
 const a=m.a||0,q=1-m.charge!/(m.kind==='boss'?foes.bossWarning:windup)
 c.save();c.translate(m.x,m.y*Y);c.scale(1,Y)
 arc(c,0,0,reach,a-swingAngle,a+swingAngle,'#f56946df',1.6,'#940f095c')
 arc(c,0,0,reach*q,a-swingAngle,a+swingAngle,'#ffa86d',1,'#ef391952')
 c.restore()
}
function bolt(c:C,b:Bolt){
 const color=b.role==="mage"?colors[b.b]:jobs[b.role].color,x=b.x,y=b.y*Y-27
 c.save()
 c.globalCompositeOperation='lighter'
 glow(c,x,y+22,64,color+'45')
 c.translate(x,y);c.rotate(Math.atan2(sin(b.a)*Y,cos(b.a)))
 glow(c,0,0,30,color+'dd')
 for(let i=0;i<9;i++){
  const dx=-i*6,dy=sin(b.t*2+i*17)*i
  oval(c,dx,dy,11-i,8-i*.84,color+'58')
  oval(c,dx,dy*.55,8-i*.8,5-i*.56,'#ffd69293')
 }
 oval(c,1,0,9,6,'#fff4d9')
 c.restore()
}
function enemy(c:C,m:Mob,still:HTMLImageElement,run:HTMLImageElement,time:number){
 const x=m.x,y=m.y*Y,left=cos(m.a||0)<0
 const phase=sin(time*.015+(m.uid||0)),charging=!!m.charge
 const frame=charging?6:(m.cool||0)>15?7:m.cool||m.hit?4:12+Math.floor(time*.009+(m.uid||0))%4
 const img=frame>=12?run:still
 const bob=charging?0:abs(phase)*2
 oval(c,x,y,27,10,'#070305aa')
 const offset=(m.cool||0)>15?(left?-8:8):0
 if(m.species!==undefined){
  const k=m.species
  const h=[1,.93,.57,1.06,1.22,1,1.1,1.13,1.14,1.42][k]
  c.save();c.translate(x,y);c.scale(k===4||k===9?1.38:k===2?1.14:1,h)
  sprite(c,img,frame,offset,-bob,left)
  const hue=['#b9ecff','#62c3ff','#aaadff','#76faff','#8dbfff','#8cebc3','#ffd294','#81dcff','#eaacff','#dbffff'][k]
  glow(c,0,-43,44,hue+'43')
  c.strokeStyle=hue;c.fillStyle=hue;c.lineWidth=2
  if(k===1){c.beginPath();c.arc(left?-30:30,-39,26,left?1.8:-1.3,left?4.4:1.3);c.closePath();c.stroke()}
  if(k===4||k===7){c.beginPath();c.moveTo(-21,-55);c.lineTo(21,-55);c.lineTo(16,-23);c.lineTo(0,-12);c.lineTo(-16,-23);c.closePath();c.stroke()}
  if(k===3||k===5||k===8){c.beginPath();c.arc(0,-70,22,0,Math.PI*2);c.stroke()}
  const count=k===9?7:k>=6?4:k===2?3:2
  for(let i=0;i<count;i++){
   const dx=(i-(count-1)/2)*9,dy=k===2?-49:-65
   c.beginPath();c.moveTo(dx-4,dy);c.lineTo(dx,dy-12-4*cos(i));c.lineTo(dx+4,dy);c.fill()
  }
  c.restore()
 }else sprite(c,img,frame,x+offset,y-bob,left)
 if(m.hit||m.flash){
  c.save();c.globalAlpha=Math.max(m.hit||0,m.flash||0)*.12;c.globalCompositeOperation='lighter'
  sprite(c,img,frame,x+offset,y-bob,left);c.restore()
 }
 if(m.ice||m.slow||m.frost){
  glow(c,x,y-32,m.ice?68:38,m.ice?'#66e2ffc2':'#66e2ff80')
  oval(c,x,y,27,7,'#7adfff82')
 }else if(m.taunt)text(c,'◆',x,y-94,12,'#ffd78e')
 if(charging)glow(c,x,y-52,37,'#ff4b215c')
 c.fillStyle='#120804';c.fillRect(x-20,y-88,40,5)
 c.fillStyle=charging?'#ffb079':'#c73725';c.fillRect(x-19,y-87,38*m.hp/(m.maxHp||40),3)
}
function hero(c:C,p:Hero,still:HTMLImageElement,run:HTMLImageElement,mine:boolean,t:number){
 const action=pose(p)
 const x=p.x,y=p.y*Y,left=cos(action.active?action.aim:p.aim)<0,dir=left?-1:1
 const moving=!!(p.input.x||p.input.y),casting=action.active&&action.progress<.65
 const phase=Math.sin(p.stride*.085)
 const frame=p.dash?1:casting?2:moving?8+Math.floor(p.stride/18)%4:0
 const img=frame>=8?run:still
 const bob=moving?abs(phase)*5:sin(t*.004)*1.1
 glow(c,x,y-42,70,mine?'#120804dc':'#090c12ab')
 oval(c,x,y+1,36,13,'#090608ba')
 c.save();c.translate(x,y+1);c.scale(1,.42)
 arc(c,0,0,36,0,tau,mine?'#ffdf9cef':'#9adfffbb',2.1);c.restore()
 if(!mine){
  text(c,jobs[p.role].name+' '+(p.slot+1),x,y-107,13,jobs[p.role].color)
  c.fillStyle='#1a0e12';c.fillRect(x-24,y-102,48,5)
  c.fillStyle='#83f9b6';c.fillRect(x-24,y-102,48*p.hp/p.maxHp,4)
 }
 if(p.ward)glow(c,x,y-45,84,'#78e4ffac')
 if(p.guard)glow(c,x,y-46,89,'#ffd457ad')
 if(p.dash){
  c.save()
  for(let j=1;j<5;j++){
   c.globalAlpha=.32/j
   sprite(c,img,1,x-p.dx*17*j,y-p.dy*17*j*Y,left)
  }
  c.restore()
 }
 const wave=casting?sin(action.progress*Math.PI/.65):0
 const ox=x+dir*wave*(action.raise?2:6)
 if(casting&&p.poseTicks){
  c.save();c.globalAlpha=1-action.progress
  arc(c,x+dir*24,y-(action.raise?84:51),9+wave*15,0,tau,action.raise?'#ffda88':'#92e7ff',2)
  c.restore()
 }
 c.save()
 c.filter='brightness(1.36) saturate(1.35) drop-shadow(0px -1px 1px #e0b382)'
 c.filter+=' hue-rotate('+({mage:0,warrior:35,control:190,healer:125}[p.role])+'deg)'
 sprite(c,img,frame,ox,y-bob-(action.raise?wave*6:0),left)
 c.restore()
 if(p.hurt>4){
  c.save();c.globalCompositeOperation='lighter';c.globalAlpha=.4
  sprite(c,img,frame,ox,y-bob-(action.raise?wave*6:0),left);c.restore()
 }
 const hand=frame===2?51:frame===0?-5:frame===1?12:20
 glow(c,ox+hand*dir,y-bob-(frame===2?73:52),casting?52:26,jobs[p.role].color+'85')
}
function impact(c:C,f:Effect){
 const x=f.x,y=f.y*Y,t=1-f.t/18
 c.save();c.globalAlpha=1-t
 if(f.kind==='heal'){
  glow(c,x,y-35,66,'#56ffaf86');text(c,'+'+f.amount,x,y-112-t*35,22,'#70ffb4')
 }else if(f.kind==='skill'&&f.role){
  c.translate(x,y);c.scale(1,Y)
  arc(c,0,0,f.r*(1-(1-t)**4),0,tau,jobs[f.role].color,4,jobs[f.role].color+'2b')
 }else if(f.kind==='slash'){
  const attack=slash[f.variant??0]
  c.translate(x,y-20);c.scale(1,Y)
  arc(c,0,0,attack.r*(.76+.24*t),f.a-attack.half,f.a+attack.half,'#ffda86',6,'#ed983329')
 }else if(f.kind==='blast'){
  c.globalCompositeOperation='lighter'
  const r=f.r*(1-(1-t)**5)
  glow(c,x,y,123,'#ff550289')
  sparks(c,x,y-20,158,t,24,'#ffc776',f.uid)
  c.translate(x,y);c.scale(1,Y)
  arc(c,0,0,r,0,tau,'#ffb847',3*(1-t))
  for(let i=0;i<13&&remaining-- > 0;i++)glow(c,cos(i*2.4)*r*.8,sin(i*2.4)*r*.8,22,'#ff7424aa')
 }else if(f.kind==='swipe'&&t<.42){
  c.translate(x,y);c.scale(1,Y)
  c.globalAlpha=1-t*2.3
  for(let i=0;i<3;i++)arc(c,0,0,reach-i*11,f.a-.94,f.a+.96,'#ffd5ad',3-i*.8)
 }else if(f.kind==='dash'){
  c.translate(x,y);c.scale(1,Y);c.rotate(f.a)
  for(let i=0;i<6;i++)oval(c,45+t*54,11*sin(i*8),54*(1-t),1,'#f8cd9277')
 }else if(f.kind==='cast'&&t<.26){
  glow(c,x+cos(f.a)*26,y-35+sin(f.a)*21,42,'#ff983354')
 }else if(f.kind==='strike'||f.kind==='kill'||f.kind==='hurt'){
  const kill=f.kind==='kill'
  if(kill){
   oval(c,x,y,23+t*15,10+t*8,'#3b0807c9')
   for(let i=1;i<12;i++)oval(c,x+cos(i*4)*i*4,y+sin(i*4)*i*3,3,2,'#410907')
  }
  c.globalCompositeOperation='lighter'
  glow(c,x,y-35,kill?53:34,'#ff742981')
  sparks(c,x,y-36,kill?130:62,Math.sqrt(t),kill?18:8,kill?'#ff853b':'#ffce74',f.uid)
 }
 c.restore()
}
export class Renderer{
 veil=new Veil()
 lastFreeze=-1e3
 floor=new Image()
 atlas=new Image()
 run=new Image()
 ready:Promise<void>
 cam={x:900,y:650*Y}
 factor=1
 shake=0
 last=0
 ghosts=new Map<string,Point>()
 constructor(){
  this.floor.src='/arena.webp';this.atlas.src='/actors.webp';this.run.src='/stride.webp'
  this.ready=Promise.all([this.floor.decode(),this.atlas.decode(),this.run.decode()]).then(()=>{})
 }
 reset(){this.last=0;this.veil.reset();this.lastFreeze=-1e3;this.ghosts.clear();this.cam={x:900,y:650*Y}}
 snapshot(w:World,id:string,vibrate:boolean){
  this.veil.update(w)
  for(const f of w.fx){
   if(f.uid<=this.last)continue
   this.last=f.uid
   if(f.id&&f.id!==id)continue
   if(f.burn&&f.kind==='strike')continue
   if(f.crit){
    criticalSound()
    const now=performance.now()
    if(vibrate&&now-this.lastFreeze>feel.shakeGap){this.shake=8;this.lastFreeze=now}
   }
   sound(f.kind)
   if(vibrate)this.shake=max(this.shake,({hurt:7,blast:4,kill:3,strike:1.5,swipe:0,cast:0,dash:0,skill:3,heal:0,slash:1})[f.kind])
  }
  if(!vibrate)this.shake=0
 }
 worldPoint(p:Point){
  return {x:clamp((p.x-innerWidth/2)/this.factor+this.cam.x,35,1765),
  y:clamp(((p.y-innerHeight/2)/this.factor+this.cam.y)/Y,35,1265)}
 }
 draw(c:C,t:number,delta:number,w:World,id:string,dest?:Point){
  remaining=budget(cfg.combatParticles)
  const me=w.people[id]
  if(!me)return
  const target=me.hp?me:Object.values(w.people).find(p=>p.hp>0)||me
  const sw=c.canvas.width,sh=c.canvas.height
  const z=this.factor=max(sw/1370,sh/750,min(sw/1100,sh/620))
  const hw=sw/z/2,hh=sh/z/2
  const speed=1-Math.exp(-delta/85)
  this.cam.x+=speed*(clamp(target.x,hw-126,1926-hw)-this.cam.x)
  this.cam.y+=speed*(clamp(target.y*Y+4,hh-77,1065-hh)-this.cam.y)
  this.shake*=Math.exp(-delta/85)
  c.save()
  c.translate(sw/2+sin(t*1.45)*this.shake,sh/2+cos(t*.76)*this.shake)
  c.scale(z,z);c.translate(-this.cam.x,-this.cam.y)
  c.drawImage(this.floor,-140,-90,2080,1168)
  c.fillStyle=['#06091228','#06091228','#1a496f36','#67218d39','#32696139','#b1231433'][w.room];c.fillRect(-140,-90,2080,1168)
  for(const [x,y] of [[198,-22],[1680,-22],[136,928],[1680,920]])flame(c,x,y,t)
  for(const [x,y] of [[490,295],[1286,285],[512,707],[1275,717]]){
   oval(c,x,y,25,11,'#0e0709aa')
   for(let i=0;i<6;i++){
    const px=x+sin(i*8)*18,py=y+cos(i*8)*7,h=9+(i*13)%19
    c.fillStyle='#643a1d';c.fillRect(px-3,py-h,7,h)
    c.fillStyle='#dfa667';c.fillRect(px-2,py-h,4,h-2)
    oval(c,px,py-h-4,1.6,4+sin(t*.019+i),'#fff6c3')
   }
   glow(c,x,y-8,145+sin(t*.009+x)*8,'#ff841f46')
   glow(c,x,y-20,46,'#ff992757')
  }
  if(w.terrain)flatScene(c,w.terrain,t,Y)
  for(const p of obstacles(w.room)){
   oval(c,p.x,p.y*Y,p.r,p.r*Y,'#17171c')
   oval(c,p.x,p.y*Y-10,p.r,p.r*Y,'#927554')
   oval(c,p.x,p.y*Y-11,p.r-4,(p.r-4)*Y,'#37333c')
   if(p.torch)flame(c,p.x,p.y*Y-20,t)
  }
  if(w.terrain)markings(c,w.terrain,(p,h)=>[p.x,p.y*Y-h*32],p=>this.veil.visible(p))
  for(const d of w.drops)if(this.veil.visible(d)){
   const color='#'+lootColors[d.kind].toString(16),x=d.x,y=d.y*Y-12+3*sin(t*.005+d.uid)
   glow(c,x,y,31,color+'aa')
   if(d.kind==='relic'){
    c.fillStyle=color+'7f';c.fillRect(x-4,y-90,8,90)
    text(c,'紫晶',x,y-97,14,'#f3c9ff')
   }
   oval(c,x,y,7,d.kind==='gold'?4:7,color)
   oval(c,x-2,y-2,2,2,'#ffffdc')
  }
  for(const f of w.fields)oval(c,f.x,f.y*Y,f.r,f.r*Y,'#56cdee6b')
  for(const h of w.danger){
   c.save();c.scale(1,Y)
   c.lineCap='round';c.beginPath();c.moveTo(h.x,h.y);c.lineTo(h.end?.x??h.x+.01,h.end?.y??h.y)
   c.lineWidth=2*h.r;c.strokeStyle='rgba(255,45,18,'+(.24+.38*(1-h.t/h.total))+')';c.stroke()
   arc(c,h.end?.x??h.x,h.end?.y??h.y,h.r,0,tau,'#ffca7d',3);c.restore()
   const end=h.end||h
   text(c,countdown(h.t),end.x,(end.y+h.r)*Y+14,15,'#ffdb96')
  }
  if(dest){
   oval(c,dest.x,dest.y*Y,13,6,'#ffdd8666')
   oval(c,dest.x,dest.y*Y,5,2,'#ffe7b4')
  }
  // Ground fire stays below attack telegraphs, combatants and projectiles.
  for(const f of w.fires)if(this.veil.visible(f)){
   const k=min(1,f.t/10,(f.age+1)/5)
   c.save();c.globalAlpha=k
   oval(c,f.x,f.y*Y,f.r,f.r*Y,'#41100b99')
   glow(c,f.x,f.y*Y,f.r*1.28,f.white?'#fff1c993':'#ff430679')
   for(let i=0;i<13&&remaining-- > 0;i++){
    const angle=i*2.4+f.uid,r=f.r*(.2+i*.057),y=f.y*Y+sin(angle)*r*Y
    const life=(t*.0014+i*.473)%1,x=f.x+cos(angle)*r
    oval(c,x,y-5,4,8+4*sin(t*.01+i),'#ff8426ac')
    oval(c,x+3*sin(t*.009+i),y-39*life,1.8,3,'#ffd476')
   }
   c.restore()
  }
  const blasts:Effect[]=[]
  for(const e of w.fx)if(e.kind==='blast'&&this.veil.visible(e)){
   if(blasts.some(f=>abs(e.t-f.t)<3&&Math.hypot(e.x-f.x,e.y-f.y)<48))continue
   blasts.push(e);impact(c,e)
  }
  for(const m of w.mobs)if(m.charge&&this.veil.visible(m))marker(c,m)
  const actors:{y:number,paint:()=>void}[]=[]
  const next=new Map<string,Point>()
  const ease=(obj:Point,key:string)=>{
   const prev=this.ghosts.get(key)??obj
   const f=1-Math.exp(-delta/22)
   const p={x:prev.x+(obj.x-prev.x)*f,y:prev.y+(obj.y-prev.y)*f}
   next.set(key,p);return p
  }
  for(const m of w.mobs){
   if(!this.veil.visible(m))continue
   const s={...m,...ease(m,'m'+m.uid)}
   actors.push({y:s.y,paint:()=>{
    enemy(c,s,this.atlas,this.run,t)
    const mark=m.marks?.[id]?.n||0
    const label=caption(m)
    if(m.immunity)text(c,'免控',s.x,s.y*Y-112,12,'#ffe4ac')
    if(m.charge)text(c,countdown(m.charge),s.x,s.y*Y+24,14,'#ffcb88')
    if(mark||label)text(c,label+'◆'.repeat(mark),s.x,s.y*Y-95,14,mark?'#8feeff':'#ffcb88')
   }})
  }
  for(const [key,p] of Object.entries(w.people))if(p.hp){
   const q={...p,...ease(p,key)}
   actors.push({y:q.y,paint:()=>hero(c,q,this.atlas,this.run,key===id,t)})
  }
  for(const h of Object.values(w.people)){
   if(h.ping){
    const {x,y}=h.ping
    arc(c,x,y*Y,25,0,tau,'#7effec',3)
    text(c,'◆ 集合 '+(h.slot+1),x,y*Y-31,16,'#99ffeb')
   }
   if(!h.hp){
    oval(c,h.x,h.y*Y,32,18,'#a73636b8')
    text(c,'✚ '+(h.slot+1),h.x,h.y*Y,18,'#ffdfad')
   }
  }
  this.ghosts=next
  actors.sort((a,b)=>a.y-b.y).forEach(q=>q.paint())
  for(const o of w.magic.orbs)if(this.veil.visible(o)){
   const x=o.x,y=o.y*Y-27,color='#'+tints[o.kit[2]].toString(16)
   glow(c,x,y,52,color+'ee')
   for(let j=1;j<=6;j++)oval(c,x-j*6*cos(o.a),y-j*6*sin(o.a)*Y,10-j,10-j,color+'88')
   text(c,['●','◆','◎','✦'][o.kit[0]],x,y+7,26,'#fff9de')
  }
  for(const b of w.shots)if(this.veil.visible(b))bolt(c,{...b,...ease(b,"b"+b.uid)})
  for(const e of w.fx)if(e.kind!=='blast'&&this.veil.visible(e)&&(!e.burn||e.kind==='kill'))impact(c,e)
  const totals=new Map<string,{x:number,y:number,life:number,n:number,kill:boolean,crit:boolean,burn:boolean}>()
  for(const e of w.fx)if(e.n&&this.veil.visible(e)){
   const key=[e.x,e.y,e.t].join(':')
   const cell=totals.get(key)??{x:e.x,y:e.y,life:e.t/18,n:0,kill:false,crit:false,burn:!!e.burn}
   cell.n+=e.n;cell.crit ||= !!e.crit;cell.kill ||= e.kind==='kill'
   totals.set(key,cell)
  }
  const labels:Point[]=[]
  for(const e of totals.values()){
   const y=e.y*Y-92-45*(1-e.life)
   const p={x:e.x,y}
   for(let i=0;i<3&&labels.some(q=>abs(q.x-p.x)<32&&abs(q.y-p.y)<21);i++)p.y-=22
   labels.push(p)
   c.globalAlpha=min(1,e.life*2)
   if(e.crit)text(c,'暴击 '+Math.round(e.n),p.x,p.y,30,'#ffdc62')
   else text(c,String(Math.round(e.n)),p.x,p.y,e.kill?24:e.burn?15:19,e.kill?'#ffcd65':e.burn?'#ff9555':'#fff1db')
  }
  c.globalAlpha=1
  if(!w.terrain)for(let i=1;i<=feel.ambient;i++){
   const x=(i*313+t*.021)%2030-100,y=1066-(i*109+t*.035)%1150
   glow(c,x,y,5,'#ff722582');oval(c,x,y,1,1.5,'#ffbb70ab')
  }
  c.restore()
  this.veil.paint(c,(x,y)=>({x:(x-sw/2)/z+this.cam.x,y:((y-sh/2)/z+this.cam.y)/Y}),w,id)
  if(me.hurt||me.hp<=me.maxHp*.25){
   const g=c.createRadialGradient(sw/2,sh/2,sh*.2,sw/2,sh/2,max(sw,sh)*.6)
   g.addColorStop(0,'#72000000');g.addColorStop(1,'#bd0b08')
   c.globalAlpha=me.hurt?.72*me.hurt/9:.26+.1*sin(t*.005);c.fillStyle=g;c.fillRect(0,0,sw,sh);c.globalAlpha=1
  }
 }
}