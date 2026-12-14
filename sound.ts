import type {Effect} from './world.ts'
let ctx:AudioContext|undefined, master:GainNode, noise:AudioBuffer
import {prefs,savePrefs,options} from './preferences.ts'
import type {World} from './world.ts'
let fx:GainNode,bgm:GainNode
let muted=prefs.muted
export function mix(){
 muted=prefs.muted
 if(!ctx)return
 const t=ctx.currentTime
 master.gain.setTargetAtTime(muted||document.hidden?0:.62*prefs.master/options.max,t,.018)
 fx.gain.setTargetAtTime(prefs.effects/options.max,t,.02)
 bgm.gain.setTargetAtTime(prefs.music/options.max,t,.02)
}
const themes={
 menu:[62,69,74,77,76,69,65,72,69,62,65,69,72,65,64,57],
 fight:[50,57,62,65,57,60,64,67,53,60,65,69,52,59,64,62],
 elite:[48,55,60,63,61,55,58,60,44,51,56,60,43,50,55,59],
 boss:[38,50,57,53,39,51,58,55,41,53,60,56,37,49,56,52]
}
type Theme=keyof typeof themes
let scene:Theme='menu',step=0,next=0,fire=false,crackle=0
const hz=(note:number)=>440*2**((note-69)/12)
function score(){
 if(!ctx||ctx.state!=='running'||document.hidden||muted)return
 const now=ctx.currentTime
 if(fire&&now>=crackle){tone(730,140,.33,.09,true);crackle=now+.35+Math.random()*.4}
 if(next<now)next=now+.025
 const beat={menu:.43,fight:.305,elite:.245,boss:.195}[scene]
 while(next<now+.14){
  const pitch=themes[scene][step%16]+(step%32>=16?5:0),delay=next-now
  const n=hz(pitch)
  tone(n,n,beat*2.7,.13,false,delay,true)
  tone(n*2,n*2.003,beat*1.8,.045,false,delay+.02,true)
  if(step%4===0)tone(n/2,n/2,beat*4,.22,false,delay,true)
  if(scene!=='menu'&&step%2===0)tone(134,43,.2,.2,false,delay,true)
  if(scene==='boss'||scene==='elite')tone(2600,400,.09,.045,true,delay+beat*.45,true)
  step++;next+=beat
 }
}
export function theme(value:Theme){
 if(value!==scene){scene=value;step=0;next=0}
 if(value==='menu')fire=false
}
export function ambience(v:World,old:World|undefined,id:string){
 const node=v.route?.nodes[v.route.trail.at(-1)??0]
 theme(v.stage!=='fight'?'menu':v.room===5||node?.kind==='boss'?'boss':node?.kind==='elite'||v.mobs.some(m=>m.kind==='elite')?'elite':'fight')
 fire=v.stage==='fight'&&v.fires.length>0
 const p=v.people[id],prior=old?.people[id]
 if(!p||!prior||!old)return
 if(v.room!==old.room||v.stage==='fight'&&old.stage!=='fight'){tone(110,880,.74,.18);tone(220,1320,.6,.1,false,.12)}
 if(p.claimed&&!prior.claimed){tone(740,740,.42,.22);tone(1108,1108,.65,.18,false,.12)}
 if(p.worn.some((x,i)=>x!==prior.worn[i])){tone(2300,340,.16,.34,true);tone(460,450,.25,.13)}
 if(v.terrain?.pads.some((t,i)=>t.flash>0&&!old.terrain?.pads[i]?.flash))tone(1700,90,.24,.33,true)
}
export function medal(){[523,659,784,1046].forEach((n,i)=>tone(n,n,.67,.14,false,i*.105))}
export function clickTone(){tone(585,374,.075,.09)}

const last:Partial<Record<Effect['kind'],number>>={}
export function unlock(){
 if(!ctx){
  if(typeof AudioContext==='undefined')return
  ctx=new AudioContext()
  master=ctx.createGain()
  const limiter=ctx.createDynamicsCompressor()
  master.connect(limiter);limiter.connect(ctx.destination)
  fx=ctx.createGain();bgm=ctx.createGain();fx.connect(master);bgm.connect(master)
  master.gain.value=0;mix()
  document.addEventListener('visibilitychange',mix)
  setInterval(score,65)
  noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
  const d=noise.getChannelData(0)
  for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1
 }
 if(ctx.state==='suspended')void ctx.resume()
}
export function mute(){
 prefs.muted=!prefs.muted;mix();savePrefs()
 return muted
}
function tone(from:number,to:number,length:number,volume:number,rush=false,delay=0,music=false){
 if(!ctx||muted)return
 const t=ctx.currentTime+delay,g=ctx.createGain()
 g.gain.setValueAtTime(.0001,t)
 g.gain.exponentialRampToValueAtTime(volume,t+.009)
 g.gain.exponentialRampToValueAtTime(.0001,t+length)
 g.connect(music?bgm:fx)
 const src=rush?ctx.createBufferSource():ctx.createOscillator()
 let hz:AudioParam
 if(src instanceof OscillatorNode){
  src.connect(g);hz=src.frequency
 }else{
  src.buffer=noise
  const f=ctx.createBiquadFilter()
  f.type='lowpass';f.Q.value=2
  src.connect(f);f.connect(g);hz=f.frequency
 }
 hz.setValueAtTime(from,t);hz.exponentialRampToValueAtTime(to,t+length)
 src.start(t);src.stop(t+length+.01)
}
export function chime(){
 tone(164,163,1,.29);tone(329,327,.9,.13,false,.07);tone(987,986,.4,.045,false,.13)
}
export function sound(k:Effect['kind']){
 if(!ctx||muted||ctx.currentTime-(last[k]??-1)<.068)return
 last[k]=ctx.currentTime
 switch(k){
  case 'heal':tone(524,1048,.43,.17);tone(784,1568,.42,.125,false,.11);break
  case 'skill':tone(116,352,.54,.31);tone(232,704,.58,.2,false,.04);break
  case 'slash':tone(4650,249,.21,.63,true);tone(156,47,.17,.25);break
  case 'cast':tone(3700,140,.42,.41,true);tone(180,43,.25,.27);break
  case 'dash':tone(530,5100,.26,.42,true);tone(1300,120,.44,.48,true,.07);break
  case 'blast':tone(115,31,.6,.66);tone(2100,55,.83,.94,true);break
  case 'hurt':tone(195,34,.38,.83);tone(1250,65,.49,.87,true);break
  case 'swipe':tone(1700,330,.31,.27,true);break
  case 'strike':tone(3250,150,.2,.52,true);tone(112,46,.16,.35);break
  case 'kill':tone(2400,130,.52,.64,true);tone(140,36,.37,.53);break
 }
}
let lastCrit=-1
export function criticalSound(){
 if(!ctx||muted||ctx.currentTime-lastCrit<.14)return
 lastCrit=ctx.currentTime
 tone(96,29,.34,.78)
 tone(4100,380,.22,.63,true)
 tone(883,440,.19,.12,false,.014)
}