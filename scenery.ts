import {palette} from './winter.ts'
import {Batch,turn,v} from './mesh.ts'
import {mapX,mapZ,unit} from './layout.ts'
import {colors,lead,exit,props,traps,vault,type Terrain} from './terrain.ts'
import {environment as cfg} from './balance.ts'
import type {Point} from './world.ts'
const {cos,sin,PI}=Math
const tau=PI*2
const tones={ice:0xa1eaff,mana:0xc899ff,water:0x3398cc}
const css=(c:number)=>'#'+c.toString(16).padStart(6,'0')
const ink=0x282538,gold=0xd6a55c,wood=0x73432a
export function fragments(e:Terrain,draw:(x:number,y:number,h:number)=>void){
 let count=0
 for(const q of e.objects)if(q.broken){
  const u=1-q.broken/cfg.fragLife
  for(let i=0;i<cfg.perBreak&&count<cfg.fragments;i++,count++){
   const angle=i*2.4+q.x
   draw(q.x+cos(angle)*u*65,q.y+sin(angle)*u*65,4+sin(PI*u)*(28+i*3))
  }
 }
 return count
}
export function scenery(a:Batch,e:Terrain,t:number){
 const color=e.winter?palette[e.winter-1]:colors[e.bio]
 const box=(c:number,x:number,h:number,z:number,u:number,b:number,d:number,r=0)=>a.item('stone',c,v(x,h,z),u,b,d,'dull',turn(r))
 const rune=(x:number,z:number,c:number)=>{
  a.ring(c,x,.11,z,.87,'lit',.4)
  a.item('gem',c,v(x,1.05+sin(t*2)*.14,z),.31,.75,.31,'lit',turn(t))
  a.ring(gold,x,1,z,.51,'gild')
 }
 for(let i=0;i<12;i++){
  const theta=tau*i/12,x=sin(theta)*9,z=cos(theta)*9
  if(e.winter){
   const u=sin(theta)*19,z0=cos(theta)*14
   if(e.winter===2){
    box(0x31434a,u,1.5,z0,.34,3,.34)
    for(let k=0;k<3;k++){
     a.item('tip',k===2?0xd6f8ff:0x326073,v(u,1.7+k*.88,z0),2.6-k*.6,2.35,2.6-k*.6,'dull')
    }
   }else if(e.winter===3){
    for(const off of [-.52,.52])box(0x839baa,i*2-11,.08,off+6,2,.1,.09)
    box(0x473c36,i*2-11,.06,6,.28,.08,1.68)
    a.item('gem',color,v(u,1,z0),1.2,3,1,'glass')
   }else{
    const h=e.winter===5?4+cos(i*3)*2:e.winter===4?3:1.5
    for(let k=0;k<3;k++)a.item('gem',k===1?0xe3fbff:color,v(u+.54*k,h*.43,z0),.75,h*(k===1?1.4:1),.88,'glass',turn(theta))
    a.ring(color,x,.1,z,.52,'lit',.35)
   }
   continue
  }
  if(e.bio===0){
   for(let j=0;j<3;j++)box(0x716263,x+j*.18,.08,z+.19*j,.37,.12,.28,theta+j)
  }else if(e.bio===1){
   box(ink,x,.1,z,1.22,.18,2.05,theta)
   box(0x757477,x,.22,z,1,.09,1.83,theta)
   box(ink,x,.28,z,.16,.05,1.26,theta);box(ink,x,.29,z,.8,.04,.16,theta)
   a.item('gem',color,v(x,.4,z),.12,.2,.12,'lit')
  }else if(e.bio===2){
   for(let k=0;k<7;k++){
    const p=(j:number)=>v((4.9+j*1.45)*sin(theta+.081*sin(i+j*4)),.095,(4.9+j*1.45)*cos(theta+.081*sin(i+j*4)))
    a.link('rod',0x482019,p(k),p(k+1),.095)
    a.link('rod',k%2?color:0xffad38,p(k).setY(.21),p(k+1).setY(.21),.022+.012*sin(t*3+i+k),'lit')
   }
  }else if(e.bio===3){
   for(let j=0;j<3;j++)a.item('gem',j?color:0x5489c4,v(x+.31*j,.25,z-.13*j),.27,.4+.19*j,.31,'glass',turn(theta))
  }else if(e.bio===4){
   const y=.87+.3*sin(t+i)
   box(wood,x,y,z,.76,.08,.51,theta+t*.2);box(0xffe5a5,x,y+.05,z,.68,.05,.47,theta+t*.2)
   a.ring(color,x,.12,z,.53,'lit',.3)
  }else{
   const h=theta+.08*t*e.phase
   const p=(u:number)=>v(5*sin(u),.13,5*cos(u))
   a.link('rod',color,p(h),p(h+5*PI/6),.02*e.phase,'lit')
  }
 }
 if(e.bio===4)for(let i=0;i<10;i++){
  const u=i*PI/5
  a.link('rod',color,v(4.1*sin(u),.1,4.1*cos(u)),v(4.1*sin(u+PI*.6),.1,4.1*cos(u+PI*.6)),.018,'lit')
 }
 if(e.bio===3)for(let i=0;i<6;i++){
  const u=i*PI/3
  const ice=(r:number,b=0)=>v(r*sin(u)+b*cos(u),.067,r*cos(u)-b*sin(u))
  a.link('rod',0x94d9ff,ice(.6),ice(5.7),.022,'lit')
  for(const sign of [-1,1])for(const y of [2.4,3.7])a.link('rod',0x84bcdb,ice(y),ice(y+1,sign*.87),.019,'lit')
 }
 if(e.bio===5){
  box(ink,0,2,-15.65,4,4,.7)
  for(let j=-3;j<=3;j++)a.item('tip',j%2?gold:color,v(j*.52,4,-15.5),.42,4-.6*Math.abs(j),.42,'gild')
  a.item('oval',color,v(0,5.5,-16),1.56,1.56,.15,'lit')
 }
 for(const q of e.objects)if(q.hp){
  const x=mapX(q.x),z=mapZ(q.y)
  a.shadow(x,z,1.9)
  if(q.crystal){
   for(let i=-1;i<=1;i++)a.item('gem',i?0x49b6ec:0xdbffff,v(x+i*.37,.91,z),.57,i?1.9:2.8,.67,'glass')
   a.ring(0x95f8ff,x,.08,z,.67,'lit')
   continue
  }
  if(q.kind===0){
   a.item('rod',wood,v(x,.57,z),.51,1.13,.51)
   for(const h of [.18,.9])a.ring(gold,x,h,z,.51,'gild',3)
  }else if(q.kind===1){
   box(wood,x,.39,z,1.23,.78,.85)
   for(const h of [.1,.6,.81])box(gold,x,h,z,1.28,.07,.91)
   a.item('gem',0xffcf50,v(x,.52,z+.47),.14,.19,.08,'lit')
  }else if(q.kind===2){
   for(let j=0;j<4;j++)a.item('rod',j===1?gold:0x93858a,v(x,.23+j*.46,z),j?.45:.62,.45,j?.45:.62,'dull',turn(.1*j))
  }else if(q.kind===3){
   box(wood,x,.86,z,1.34,1.72,.63)
   for(let row=0;row<3;row++)for(let j=-2;j<=2;j++)box([0xa0523b,0x3a6158,0xebbd7e][(row+j+3)%3],x+j*.23,.32+row*.52,z+.32,.19,.42,.22)
  }else if(q.kind===6)rune(x,z,0x55ffe1)
  else{
   for(let j=0;j<4;j++)box(j%2?ink:0x555060,x,.28+j*.53,z,1.58,.5,1.53)
   if(q.kind===4)a.item('gem',0x55ffe1,v(x+.81,1,z),.1,.59,.26,'lit')
  }
  if(q.hp===1&&q.kind<5)a.ring(0xffb044,x,.2,z,.63,'lit',.55)
 }
 if(!e.objects[5].hp)rune(mapX(vault.x),mapZ(vault.y),gold)
 for(const q of e.patches){
  const x=mapX(q.x),z=mapZ(q.y),r=q.r/unit,c=q.cool?0xffffff:tones[q.type]
  a.item('disc',c,v(x,.12,z),r,1,r,'glass');a.ring(c,x,.14,z,r,'lit',.27)
  for(let j=0;j<6;j++){
   const u=j*PI/3+(q.type==='mana'?t*.5:0)
   if(q.type==='water')a.ring(c,x,.15,z,.22+(j+t)%6*.25,'lit',.2)
   else a.link('rod',c,v(x,.15,z),v(x+sin(u)*r,.15,z+cos(u)*r),.018,'lit')
  }
 }
 for(const q of e.pads){
  const x=mapX(q.x),z=mapZ(q.y),r=q.r/unit,warning=q.left<=lead&&!q.off
  const c=q.off?0x78dfff:warning||q.flash?0xff4422:0x9a7654
  a.item('disc',warning?0xff3b13:ink,v(x,.12,z),r,1,r,'glass')
  a.ring(c,x,.14,z,r,'lit',.63)
  if(warning)a.ring(0xffd371,x,.16,z,r*(1-q.left/lead),'lit')
  for(let i=0;i<8;i++){
   const k=i*PI/4+(q.kind===3?t:0),dx=x+sin(k)*1.01,dz=z+cos(k)*1.01
   if(q.kind===3)a.link('rod',c,v(dx,.2,dz),v(x+sin(k+2.36),.2,z+cos(k+2.36)),.027,'lit')
   else if(q.kind===1)a.item('gem',c,v(dx,warning?1+q.left*.085:.22,dz),.19,.25,.22)
   else a.item('tip',c,v(dx,q.flash?.98:.22,dz),.18,q.flash?2:.26,.18,q.kind===2?'lit':'gild')
  }
 }
 fragments(e,(x,y,h)=>box(0xb6956a,mapX(x),h/unit,mapZ(y),.15,.19,.15,t))
 a.ring(0xffdd87,mapX(exit.x),.13,mapZ(exit.y),1.22,'lit',.6)
}
type C=CanvasRenderingContext2D
export function markings(c:C,e:Terrain,project:(p:Point,h:number)=>number[],visible:(p:Point)=>boolean){
 c.save();c.textAlign='center';c.lineWidth=3;c.font='bold 13px Microsoft YaHei';c.strokeStyle='#120c0b'
 const say=(p:Point,h:number,label:string,color:string)=>{
  if(!visible(p))return
  const [x,y]=project(p,h);c.strokeText(label,x,y);c.fillStyle=color;c.fillText(label,x,y)
 }
 for(const q of e.pads)if(!q.off&&q.left<=lead)say(q,.45,traps[q.kind]+' '+(Math.ceil(q.left*10/cfg.hz)/10).toFixed(1)+'s','#fff4bd')
 for(const q of e.objects)if(q.hp&&[1,4,6].includes(q.kind))say(q,1.85,props[q.kind],q.kind===1?'#ffd677':'#88ffe1')
 if(!e.objects[5].hp)say(vault,1.8,'密室宝藏','#ffdc8c')
 say(exit,.5,'出口 · 清场开启','#ffe9ac')
 c.restore()
}
export function flatScene(c:C,e:Terrain,t:number,Y:number){
 c.save();c.scale(1,Y)
 const glow=css(e.winter?palette[e.winter-1]:colors[e.bio])
 c.fillStyle=glow+'28';c.fillRect(0,0,1800,1300)
 function circle(p:Point,r:number,color:string,edge:string){
  c.beginPath();c.arc(p.x,p.y,r,0,tau);c.fillStyle=color;c.fill();c.strokeStyle=edge;c.lineWidth=3;c.stroke()
 }
 for(let j=0;j<14;j++){
  const u=tau*j/14
  c.save();c.translate(900,650);c.rotate(u)
  c.fillStyle=glow+'75'
  if(e.bio===2||e.bio===5){c.fillRect(-2,106,5,430);c.rotate(.14);c.fillRect(5,280,3,220)}
  else{c.fillRect(-21,360,42,69);c.fillStyle='#15121d';c.fillRect(-18,363,36,63)
   c.fillStyle=glow;c.textAlign='center';c.font='24px Georgia';c.fillText(['✧','✝','♨','❄','▤','✦'][e.bio],0,399)}
  c.restore()
 }
 for(const q of e.patches)circle(q,q.r,css(tones[q.type])+'70',css(tones[q.type]))
 for(const q of e.pads){
  const warn=q.left<=lead&&!q.off,color=q.off?'#70e4ff':warn||q.flash?'#ff5034':'#bc9969'
  circle(q,q.r,q.flash?'#ffcd6e':warn?'#ed301a94':'#201a22ba',color)
  if(warn)circle(q,q.r*(1-q.left/lead),'transparent','#ffd68a')
  c.save();c.translate(q.x,q.y);if(q.kind===3)c.rotate(t*.002)
  c.fillStyle=color;c.font='bold 28px Georgia';c.textAlign='center';c.fillText(['▲','◆','♨','✦'][q.kind],0,10);c.restore()
 }
 for(const q of e.objects)if(q.hp){
  if(q.crystal){
   c.fillStyle='#6edaff';c.strokeStyle='#ddffff'
   c.beginPath();c.moveTo(q.x,q.y-59);c.lineTo(q.x+q.r,q.y);c.lineTo(q.x,q.y+20);c.lineTo(q.x-q.r,q.y);c.closePath();c.fill();c.stroke();continue
  }
  circle(q,q.r,'#1b1619','#705538')
  const w=q.r*.85
  c.fillStyle=[wood,wood,0x847570,wood,ink,ink,0x367f73].map(css)[q.kind];c.fillRect(q.x-w,q.y-w-13,w*2,w*2)
  c.fillStyle=q.kind>=4?'#8bfadc':'#fadb96'
  c.font='bold 21px Georgia';c.textAlign='center';c.fillText(['≡','▣','Ⅱ','▤','◇','▦','✧'][q.kind],q.x,q.y-5)
 }
 circle(exit,39,'#c9902526','#ffd996')
 if(!e.objects[5].hp)circle(vault,27,'#ffee6599','#ffd996')
 c.fillStyle='#e1b789';fragments(e,(x,y,h)=>c.fillRect(x,y-h,6,6))
 for(let i=0;i<cfg.particles;i++){
  c.fillStyle=glow+'ad';c.fillRect(900+sin(i*71)*786,(i*329-t*.026%1240+1240)%1240,2,3)
 }
 c.restore()
}
