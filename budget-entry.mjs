
import {Dungeon} from './scene3.ts'
import {environment as cfg} from './balance.ts'
import {fragments,flatScene} from './scenery.ts'
import {generate} from './route.ts'
import {build} from './terrain.ts'
window.check=async()=>{
 const d=new Dungeon(document.createElement('canvas'))
 await d.ready
 const a=build(generate('budget'))
 const c=document.createElement('canvas').getContext('2d')
 let ambient=0
 const rect=c.fillRect.bind(c)
 c.fillRect=(x,y,w,h)=>{if(w===2&&h===3)ambient++;rect(x,y,w,h)}
 flatScene(c,a,0,.76)
 for(const q of a.objects)q.broken=cfg.fragLife
 let pieces=0
 fragments(a,()=>pieces++)
 let budget=0
 for(let i=0;i<10000;i++)if(d.batch.take())budget++
 let lamps=0;d.scene.traverse(q=>{if(q.isPointLight)lamps++})
 d.batch.reset()
 return [ambient,pieces,budget,lamps,d.batch.particles]
}
