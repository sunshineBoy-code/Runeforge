import * as T from 'three'
import {Batch,v} from './mesh.ts'
import {mapX,mapZ,unit} from './layout.ts'
import {fireRadius,type Fire,type Effect} from './world.ts'
const {max,min,sin,cos,PI}=Math
const floor=new T.Quaternion().setFromAxisAngle(v(1,0,0),-PI/2)
export function flameField(batch:Batch,f:Fire,t:number,cam:T.Camera){
 const x=mapX(f.x),z=mapZ(f.y),grow=min(1,(f.age+2)/6),fade=min(1,f.t/13)
 const radius=f.r/unit*grow
 const w=radius*2.24
 batch.item('plane',0xffffff,v(x,.054,z),w,w,1,'scorch',floor)
 batch.item('plane',0xe83706,v(x,.073,z),w*fade,w*fade,1,'glow',floor)
 for(let i=0;i<19&&batch.take();i++){
  const h=i*2.397+f.uid,r=radius*(.18+.76*((i*23)%19)/19)
  const s=t*5+i*7.3,u=x+cos(h)*r,y=z+sin(h)*r
  const a=(.35+.11*sin(s*2.1)+.12*cos(s*2.8))*fade*grow
  const top=v(u+.12*sin(s),a+.07,y+.12*cos(s*2))
  batch.link('tip',f.white?0xfffadb:i%3?0xf75309:0xffaf20,v(u,.056,y),top,.098*fade,'lit')
  if(i%2)batch.item('plane',f.white?0xffdb9e:0xff660e,v(u,.22,y),.91*fade,1.21*fade,1,'glow',cam.quaternion)
  const life=(t*1.35+i*.273)%1
  const size=(1-life)*.037*fade
  batch.item('gem',0xffbd45,v(u+sin(s)*.17,a+life*1.38,y),size,size*2,size,'lit')
 }
}
export function burst(a:Batch,e:Effect,cam:T.Camera){
 const x=mapX(e.x),z=mapZ(e.y),life=1-e.t/18
 const big=e.kind==='blast',crit=e.crit,kill=e.kind==='kill'
 if(e.burn&&!kill)return
 const size=big?e.r/unit:crit?1.53:kill?1.1:.69
 const q=1-life
 if(big||crit||kill){
  const extent=size*q*q
  a.item('plane',crit?0xffc456:0xff4d08,v(x,.85,z),extent*3,extent*3,1,'glow',cam.quaternion)
  if(life<.38){
   const r=extent*.59
   a.item('oval',0xffecb2,v(x,.74+life,z),r,r*.82,r,'lit')
  }
 }
 if(crit){
  const s=4*q*q
  a.item('plane',0xffe183,v(x,1.1,z),s*1.9,s*.13,1,'glow',cam.quaternion)
  a.item('plane',0xffc960,v(x,1.1,z),s*.14,s,1,'glow',cam.quaternion)
 }
 for(let i=0;i<(big?27:kill||crit?17:6)&&a.take();i++){
  const h=i*2.4+e.uid,speed=.56+.43*sin(h*28.4)
  const r=size*(1-q*q)*1.64*speed
  const distance=speed*size*.25*q
  const sh=.7+life*(2.8+speed*4)-6*life*life
  if(sh<=.05)continue
  const pos=v(x+sin(h)*r,sh,z+cos(h)*r)
  if(i%3){
   a.link('taper',i%2?0xff9429:0xffdf79,v(pos.x-sin(h)*distance,sh-(.17-.33*life)*q,pos.z-cos(h)*distance),pos,(big?.039:.027)*q,'lit')
  }else{
   const scale=(big?.113:.067)*q
   a.item('gem',kill?0x593c37:0xffad54,pos,scale,scale*1.67,scale,kill?'dull':'lit',cam.quaternion)
  }
 }
}