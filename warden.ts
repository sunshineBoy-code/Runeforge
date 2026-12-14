import {foes} from './balance.ts'
import * as T from 'three'
import {Batch,v,turn} from './mesh.ts'
import type {Mob} from './world.ts'
const {sin,cos,PI}=Math
// An empty suit of floating armour. Every part uses the same local pose and yaw.
export function warden(a:Batch,x:number,z:number,yaw:number,t:number,m:Mob,age:number){
 const rage=m.crown===3,phase=m.crown||1
 const fire=m.exposed?0x68ffe4:[0,0xff9637,0x58deff,0xff3616][phase]
 const flash=(m.flash||0)>0
 const brass=flash?0xffefbb:0xcb8844,iron=flash?0xe7c7bc:0x393241,trim=0xf1c582
 const entry=Math.min(1,age/48),lift=(m.exposed?-.42:.105*sin(t*3.4))-3.7*(1-entry)**3
 const charge=m.charge?1-m.charge/foes.bossWarning:0
 const sweep=m.cool&&!m.exposed?Math.max(0,(m.cool-14)/8):0
 const q=turn(yaw),p=(u:number,h:number,w:number)=>v(u,h+lift,w).applyQuaternion(q).add(v(x,0,z))
 const angle=(u:number,h:number,w:number)=>q.clone().multiply(new T.Quaternion().setFromEuler(new T.Euler(u,h,w)))
 a.shadow(x,z,4.4)
 a.ring(fire,x,.1,z,1.27+.06*sin(t*6),'lit')
 if(entry<1){
  a.ring(fire,x,.15,z,3.5*(1-entry)+1.3,'lit')
  for(let i=0;i<20;i++){
   const h=i*PI/10
   a.item('gem',fire,v(x+1.52*sin(h),1.2,z+1.52*cos(h)),.1,3*(1-entry),.1,'glass')
  }
 }
 // Torn mantle, stepped breastplate, furnace and faceless helm.
 for(let i=-5;i<=5;i++){
  const h=i*.32,r=1.11+.08*sin(t*4+i)
  a.link('taper',i%2?0x631a25:0x320f22,p(sin(h)*r,.24+.11*cos(i*4+t),-cos(h)*r),p(.72*sin(h),2.86,-.64*cos(h)),.26)
 }
 for(const [y,r,h,col] of [[1.35,.68,.6,iron],[1.69,.76,.15,brass],[1.92,.67,.36,iron],[2.29,.85,.34,iron],[2.52,.97,.15,brass],[2.7,.88,.32,iron],[2.93,.68,.17,brass]]){
  a.item('taper',col,p(0,y,0),r,h,r*.81,'gild',angle(PI,0,0))
 }
 a.item('gem',brass,p(0,2.39,.71),.49,.74,.18,'gild',q)
 a.item('gem',fire,p(0,2.41,.83),.32,.51,.17,'lit',q)
 a.item('gem',0xfff4cf,p(0,2.4,.98),.095,.36,.084,'lit')
 a.item('oval',iron,p(0,3.37,.05),.54,.62,.5,'gild',q)
 a.item('gem',0x18121b,p(0,3.29,.45),.43,.52,.18,'dull',q)
 a.item('stone',fire,p(0,3.38,.62),.61,.08,.08,'lit',q)
 a.item('gem',brass,p(0,3.6,.61),.1,.38,.07,'gild',q)
 a.item('rim',brass,p(0,3.36,-.63),1.04,1.04,1.04,'gild',angle(PI/2,0,0))
 for(let i=-4;i<=4;i++){
  const h=i*.39
  a.item('gem',i%2?fire:trim,p(1.05*sin(h),3.36+1.05*cos(h),-.63),.085,.19,.088,'lit',angle(0,0,-h))
 }
 for(const s of [-1,1]){
  const horn=p(.79*s,3.98,0)
  a.link('taper',brass,p(.32*s,3.49,0),horn,.2,'gild')
  a.link('tip',trim,horn,p(.68*s,4.52,-.1),.11,'gild')
  const shoulder=p(s*1.05,2.76,0),elbow=p(1.48*s,2.1+.6*charge,-.1)
  const fist=p(s*(1.3-.79*sweep),(m.exposed?1.03:1.68)+1.87*charge+.13*sin(t*4+s),.72+.96*sweep)
  a.link('rod',iron,shoulder,elbow,.29,'gild')
  a.link('taper',brass,elbow,fist,.39,'gild')
  a.item('oval',iron,fist,.39,.43,.4,'gild',q)
  a.item('oval',iron,shoulder,.71,.54,.78,'gild',q)
  a.ring(brass,shoulder.x,shoulder.y,shoulder.z,.75,'gild',2)
  for(let j=0;j<3;j++)a.link('tip',brass,p((.82+.24*j)*s,3.05,.1),p((.99+.39*j)*s,3.7-.1*j+charge*.2,-.22),.18,'gild')
  for(let j=0;j<4;j++){
   const h=t*(rage?3:1.2)+j*PI/2
   a.item('gem',fire,fist.clone().add(v(.46*cos(h),.12*sin(2*h),.46*sin(h))),.055,.18,.055,'lit')
  }
 }
}