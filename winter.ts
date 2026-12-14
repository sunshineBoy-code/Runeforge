import {stats} from './gear.ts'
import {environment,foes} from './balance.ts'
import {connected,onIce,safe} from './terrain.ts'
import {obstacles} from './layout.ts'
import type {Hero,World,Point} from './world.ts'
export const winter=Object.freeze({
 hp:1.30,damage:1.15,cold:100,slow:.4,freeze:environment.hz,immune:3*environment.hz,
 phase2:.70,phase3:.35,warning:Math.ceil(.8*environment.hz),
 bossCap:foes.bossDamage,summons:foes.summons,hit:18,iceGain:1,warm:2,interval:6,
 vision:350,wallRadius:24,wallCount:6,wallHp:2,period:[0,120,102,88]
})
export const regions=['冰封遗迹','霜寒森林','深渊矿井','冰晶圣殿','极寒王座']
export const hints=['冰面滑行 · 离冰回暖','迷雾缩短视距 · 靠近队友','留意落石 · 远离预警','击碎冰墙 · 打开通道','暴风雪中寻找安全区']
export const palette=[0x80caff,0x72dec8,0x829be7,0xc79bff,0x48dfff]
export const species=['霜骨战士','冰晶射手','极地猎犬','寒霜法师','冰甲巨人','亡魂祭司','霜刃执行者','冰晶守卫','深渊召唤师','霜骨君王']
export function cold(p:Hero,amount:number){
 if(p.chill||p.thaw||!p.hp)return
 if(amount>0)amount*=1-stats(p).resist/100
 p.cold=Math.min(winter.cold,Math.max(0,(p.cold||0)+amount))
 if(p.cold>=winter.cold){p.chill=winter.freeze;p.cold=0;p.request=false;p.spellAim=null;p.tap=undefined;p.buffer=0}
}
export function weather(w:World,p:Hero){
 if(w.act!==2||w.ticks%winter.interval)return
 const heat=w.fires.some(f=>Math.hypot(f.x-p.x,f.y-p.y)<f.r)
 const storm=w.mobs.some(m=>m.kind==='boss'&&m.crown===3)
 cold(p,heat?-winter.warm*3:onIce(w,p)?winter.iceGain:storm?1:-winter.warm)
}
export function wall(w:World,target:Point){
 const a=w.terrain
 if(!a)return false
 const team=Object.values(w.people).filter(p=>p.hp)
 const r=winter.wallRadius
 if(a.objects.filter(q=>q.crystal&&q.hp).length>=winter.wallCount)return false
 for(let i=0;i<8;i++){
  const theta=i*Math.PI/4
  const x=Math.round(target.x+210*Math.cos(theta)),y=Math.round(target.y+210*Math.sin(theta))
  const tile={x,y,r,torch:false,kind:2,hp:winter.wallHp,broken:0,crystal:true}
  if(x<95||x>1705||y<95||y>1205||safe(tile,r))continue
  const blocks=obstacles(w)
  if(blocks.some(q=>Math.hypot(q.x-x,q.y-y)<r+q.r+44)||[...team,...w.mobs].some(q=>Math.hypot(q.x-x,q.y-y)<r+60))continue
  if(!connected([...blocks,tile],[...team,...a.pads,...a.patches]))continue
  a.objects.push(tile);return true
 }
 return false
}
