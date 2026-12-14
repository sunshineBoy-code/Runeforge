import type {Hero,World} from './world.ts'

import {feel} from './balance.ts'
export {feel}
export function queueQ(w:World,p:Hero){
 if(w.stage!=='fight'||!p.hp||p.chill||p.request||p.skill>feel.queue)return false
 return p.request=true
}
export function cancel(p:Hero){
 p.saving='';p.aidTicks=0
 p.request=p.input.roll=p.input.cast=false
 p.input.x=p.input.y=p.buffer=0
 p.tap=undefined;p.spellAim=null
}
export function pose(h:Hero){
 const special=h.poseTicks>0
 const duration=special?(h.raising?feel.qPose:feel.ePose):h.fireTotal
 const left=special?h.poseTicks:h.fire
 const active=h.hp>0&&!h.chill&&!h.dash&&h.hurt<=3&&left>0
 return {active,raise:special&&h.raising,aim:special?h.poseAim:h.aim,
  progress:1-left/Math.max(1,duration)}
}
export class Meter{
 tier=0
 slow=0
 fast=0
 elapsed=0
 count=0
 fps=0
 sample(ms:number){
  if(ms<=0||ms>feel.sample){this.elapsed=this.count=this.slow=this.fast=0;return false}
  this.elapsed+=ms;this.count++
  if(this.elapsed<feel.sample)return false
  const avg=this.elapsed/this.count
  this.fps=Math.round(1000/avg)
  this.elapsed=this.count=0
  this.slow=avg>feel.slow?this.slow+1:0
  this.fast=avg<feel.fast?this.fast+1:0
  if(this.slow>=feel.down){this.tier=Math.min(feel.scales.length-1,this.tier+1);this.slow=0}
  if(this.fast>=feel.up){this.tier=Math.max(0,this.tier-1);this.fast=0}
  return true
 }
}
export class Hits{
 uid=0
 total=0
 last=-Infinity
 crit=false
 kill=false
 read(w:World,id:string,now:number){
  if(this.uid>w.seq)this.uid=0
  for(const f of w.fx){
   if(f.uid<=this.uid||f.id!==id||!f.direct)continue
   if(now-this.last>=feel.combo)this.total=0
   if(this.last!==now)this.crit=this.kill=false
   this.total++;this.crit||=!!f.crit;this.kill||=f.kind==='kill';this.last=now
  }
  this.uid=w.seq
 }
 draw(c:CanvasRenderingContext2D,x:number,y:number,now:number){
  const age=now-this.last
  if(age>=feel.combo)return
  const life=this.crit||this.kill?feel.critical:feel.hit
  c.save()
  if(age<life){
   c.translate(x,y);c.globalAlpha=Math.min(1,(1-age/life)*2)
   c.strokeStyle=this.kill?'#ff895c':this.crit?'#ffd36e':'#fff7e3'
   c.shadowColor='#170a07';c.shadowBlur=3;c.lineWidth=this.crit?3:2
   c.beginPath()
   for(let i=0;i<4;i++){c.moveTo(5,5);const r=this.crit?13:10;c.lineTo(r,r);c.rotate(Math.PI/2)}
   c.stroke()
  }
  c.restore()
  if(this.total<2)return
  c.save();c.translate(c.canvas.width/2,c.canvas.height*.29)
  c.globalAlpha=Math.min(1,4*(1-age/feel.combo))
  c.textAlign='center';c.font='bold 16px sans-serif';c.shadowColor='#000';c.shadowBlur=5
  c.fillStyle='#ffde95';c.fillText(this.total+' 连击',0,0)
  c.fillRect(-34,6,68*(1-age/feel.combo),2);c.restore()
 }
}
