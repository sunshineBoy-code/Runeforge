import {World,player,distance,angle} from './world.ts'
import {roles} from './roles.ts'
import {reward} from './chapter.ts'
import {toward} from './layout.ts'
import {paths} from './paths.ts'
export function simulate(path:number,seed:number,party=1){
 const random=Math.random
 let state=seed
 Math.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
 const w=new World()
 w.room=1
 for(let j=0;j<party;j++){
  const i=path===8?j*2:path
  const p=player(roles[i>>1],i)
  p.slot=j;p.x+=j*43;w.people['p'+j]=p
 }
 const time:number[]=[]
 let last=0
 for(let frame=0;frame<48000;frame++){
  if(w.stage==='pick'){
   time.push(Math.floor((w.ticks-last)/30));last=w.ticks
   for(const p of Object.values(w.people)){if(p.hp<p.maxHp-10)reward(w,p,w.room,-2);reward(w,p,w.room,(seed+p.path+w.room)%2)}
   w.step();continue
  }
  if(w.stage!=='fight')break
  for(const p of Object.values(w.people)){
   if(!p.hp)continue
   const i=p.input
   const enemies=w.mobs.slice().sort((a,b)=>distance(a,p)-distance(b,p))
   const m=enemies[0];if(!m)continue
   const d=distance(p,m),a=angle(p,m),melee=p.role==='warrior'
   i.a=a
   i.b=[5,p.stars===3?0:1+Math.floor(p.round%2),p.counter?2:enemies.filter(q=>distance(q,p)<104).length>1?1:2,p.motion>2.9?1:2,1,p.round%4===3?2:1,p.round%2, p.round%4===3?0:1][p.path]
   i.cast=d<(melee?152:366)
   const risk=enemies.find(q=>q.charge&&q.charge<6&&distance(q,p)<101)
   const lethal=w.danger.find(h=>h.t<8&&distance(p,h.end||h)<h.r+25)
   p.request=!p.skill&&(p.role==='healer'?p.hp<p.maxHp-27:p.role==='warrior'?!!risk:d<(p.role==='mage'?198:239))
   const k=toward(p,m,w.room)
   if(d>(melee?135:265)){i.x=k.x;i.y=k.y}
   else{
    const v=d<(melee?78:175)?-.72:0
    i.x=Math.cos(a)*v-Math.sin(a);i.y=Math.sin(a)*v+Math.cos(a)
    if(!melee&&(p.x<125||p.y<125||p.x>1675||p.y>1175)){
     i.x=(900-p.x)/900;i.y=(650-p.y)/650
    }
   }
   if((risk||lethal)&&!p.cd&&!p.request){
    i.roll=true
    if(!lethal){i.x=-Math.cos(a);i.y=-Math.sin(a)}
   }
  }
  w.step()
 }
 Math.random=random
 return [paths[path]?.name||'混合四人',seed,party,w.stage,w.room,Math.round(w.ticks/30),time.join('/'),Object.values(w.people).map(p=>Math.round(p.hp)).join('/'),w.mobs.length]
}
const seeds=process.argv.includes('--extended')?[47,48,49,50,51,52,53,54]:[47,48]
for(let i=0;i<8;i++)for(const seed of seeds)console.log(simulate(i,seed).join(' '))
for(const i of [8,4,7,6,0,2])console.log(simulate(i,77,4).join(' '))