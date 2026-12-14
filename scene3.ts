import {palette} from './winter.ts'
import {feel,pose} from './feel.ts'
import {countdown} from './tactics.ts'
import {foes} from './balance.ts'
import {environment as cfg} from './balance.ts'
import {scenery,markings} from './scenery.ts'
import {colors as biomeColors,lead} from './terrain.ts'
import {jobs,slash,type Role} from './roles.ts'
import * as T from 'three'
import {type Hero,type Point,type World,reach,windup,swingAngle} from './world.ts'
import {mapX,mapZ,unit,clearPosts} from './layout.ts'
import {tints} from './forge.ts'
import {warden} from './warden.ts'
import {caption,colors as lootColors} from './chapter.ts'
import {Temple} from './temple.ts'
import {Batch,v,turn} from './mesh.ts'
import {Mage,loadMage} from './mage.ts'
import {Horde} from './actors3.ts'
import {Veil} from './sight.ts'
import {burst,flameField} from './pyre.ts'
import {sound,criticalSound} from './sound.ts'
const {cos,sin,PI,abs,max,min,exp}=Math
const clamp=(x:number,l:number,h:number)=>min(h,max(l,x))
const colors=[0xff5e0b,0xff9a18,0x28f6d1,0xff3114,0x509aff,0xe353ff]
const hitPlane=new T.Plane(v(0,1,0),0)
const offset=v(Math.SQRT1_2*cos(.94),sin(.94),Math.SQRT1_2*cos(.94))
type Pose=Point & {yaw:number}
export class Dungeon{
 scene=new T.Scene()
 monsters=new Horde(this.scene)
 veil=new Veil()
 lastFreeze=-1e3
 source?:Awaited<ReturnType<typeof loadMage>>
 heroes=new Map<string,Mage>()
 portrait?:Mage
 previewYaw=.36
 previewZoom=5.18
 demo(active:boolean,role:Role="mage"){
  this.monsters.begin();this.monsters.finish()
  if(this.portrait){this.portrait.dispose();this.portrait=undefined}
  if(active&&this.source){
   this.reset()
   this.portrait=new Mage(this.source,role);this.scene.add(this.portrait.root)
  }
 }
 inspect(h:Hero,t:number,d:number,beast?:{charge:number,cool:number,hit:number,s:number,death:number}){
  if(!this.portrait)return
  if(innerWidth!==this.width||innerHeight!==this.height)this.resize()
  const a=this.batch,cam=this.camera
  const r=this.previewZoom
  const angle=.34
  cam.position.set(r*sin(angle),1.91,r*cos(angle))
  cam.lookAt(0,1.38,0)
  cam.setViewOffset(innerWidth,innerHeight,innerWidth>.9*innerHeight?-innerWidth*.13:0,0,innerWidth,innerHeight)
  cam.updateMatrixWorld()
  this.portrait.root.visible=!beast
  if(!beast)this.portrait.update(h,t,d)
  this.portrait.root.rotation.y+=this.previewYaw+angle
  a.reset()
  this.temple.animate(a,t,cam,v())
  this.monsters.begin()
  if(beast)this.monsters.next().pose(a,0,0,this.previewYaw+angle,t,beast,beast.death)
  else a.shadow(0,0,2.2)
  this.monsters.finish()
  a.ring(0xe3a55b,0,.04,0,1.26,'gild',.58)
  this.lights.forEach(l=>l.intensity=0)
  const bright=this.lights[0],edge=this.lights[1]
  bright.position.set(-1.8,2.3,1.4);bright.intensity=9;bright.color.setHex(0xffb781)
  edge.position.set(1.3,3,-1.3);edge.intensity=19;edge.color.setHex(0x98c9ff)
  if(!beast&&h.role!=='warrior'&&(h.fire>3||h.focus)){
   const pos=this.portrait.gear.hand.getWorldPosition(v())
   a.item('plane',jobs[h.role].tint,pos,1.4,1.4,1,'glow',cam.quaternion)
   a.item('oval',jobs[h.role].tint,pos,.12,.12,.12,'lit')
   const glow=this.lights[2];glow.position.copy(pos);glow.color.setHex(jobs[h.role].tint);glow.intensity=1.6
  }
  a.finish();this.gl.render(this.scene,cam)
  cam.clearViewOffset()
 }
 camera=new T.PerspectiveCamera(39,1,.15,85)
 gl:T.WebGLRenderer
 temple:Temple
 ready:Promise<void>
 batch=new Batch(this.scene)
 aim=new T.Raycaster()
 target=v()
 room=0
 arena?:World
 radius=22
 zoom=22
 lights:T.PointLight[]=[]
 poses=new Map<string,Pose>()
 trails=new Map<string,T.Vector3[]>()
 shake=0
 last=0
 width=0
 height=0
 constructor(canvas:HTMLCanvasElement){
  this.gl=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  this.gl.shadowMap.enabled=true;this.gl.shadowMap.type=T.PCFShadowMap
  this.temple=new Temple(this.scene)
  this.ready=Promise.all([this.temple.ready,loadMage()]).then(([,model])=>{this.source=model;this.gl.render(this.scene,this.camera)})
  for(let j=0;j<cfg.lights-this.temple.lamps.length;j++){
   const l=new T.PointLight(0xff7b31,0,5,2)
   this.lights.push(l);this.scene.add(l)
  }
  this.resize()
  this.reset()
 }
 resize(){
  this.width=innerWidth;this.height=innerHeight
  this.gl.setSize(innerWidth,innerHeight,false)
  this.camera.aspect=innerWidth/innerHeight
  this.camera.updateProjectionMatrix()
 }
 reset(){
  for(const hero of this.heroes.values())hero.dispose()
  this.heroes.clear()
  this.monsters.begin();this.monsters.finish()
  this.veil.reset();this.lastFreeze=-1e3
  this.target.set(0,0,0);this.last=0;this.shake=0
  this.poses.clear();this.trails.clear()
  this.camera.position.copy(offset).multiplyScalar(this.radius)
  this.camera.lookAt(this.target);this.camera.updateMatrixWorld()
 }
 wheel(amount:number){this.zoom=clamp(this.zoom+Math.sign(amount)*1.5,8,29)}
 projectFloor(mouse:Point,height=0){
  this.aim.setFromCamera(new T.Vector2(mouse.x/innerWidth*2-1,1-mouse.y/innerHeight*2),this.camera)
  hitPlane.constant=-height
  const hit=this.aim.ray.intersectPlane(hitPlane,v())??this.target
  return {x:hit.x*unit+900,y:hit.z*unit+650}
 }
 worldPoint(mouse:Point,height=0){
  const p=this.projectFloor(mouse,height)
  if(!height){
   p.x=clamp(p.x,35,1765);p.y=clamp(p.y,35,1265);clearPosts(p,this.arena??this.room)
  }
  return p
 }
 snapshot(w:World,id:string,vibrate:boolean){
  this.arena=w;this.room=w.room;this.veil.update(w)
  for(const f of w.fx){
   if(f.uid<=this.last)continue
   this.last=f.uid
   if(f.id&&f.id!==id)continue
   if(f.burn&&f.kind==='strike')continue
   if(f.crit){
    criticalSound()
    const time=performance.now()
    if(vibrate&&time-this.lastFreeze>feel.shakeGap){
     this.lastFreeze=time
     this.shake=max(this.shake,.19)
    }
   }
   sound(f.kind)
   if(vibrate)this.shake=max(this.shake,({hurt:.17,blast:.09,kill:.07,strike:.04,swipe:0,cast:0,dash:0,skill:.08,heal:0,slash:.025})[f.kind])
  }
  if(!vibrate){this.shake=0}
 }
 draw(c:CanvasRenderingContext2D,ms:number,delta:number,w:World,id:string,dest?:Point){
  const me=w.people[id];if(!me)return
  if(innerWidth!==this.width||innerHeight!==this.height)this.resize()
  c.clearRect(0,0,this.width,this.height)
  const follow=me.hp?me:Object.values(w.people).find(p=>p.hp>0)||me
  const t=ms*.001,a=this.batch,cam=this.camera,d=min(80,delta)
  const focus=v(mapX(follow.x),1.13,mapZ(follow.y))
  const boss=w.mobs.find(m=>m.kind==='boss')
  if(boss&&this.veil.visible(boss)){
   const shift=v(mapX(boss.x),1.13,mapZ(boss.y)).sub(focus)
   focus.add(shift.multiplyScalar(.31).clampLength(0,this.radius*.119))
  }
  this.target.lerp(focus,1-exp(-d/84))
  this.radius+=(this.zoom-this.radius)*(1-exp(-d/125))
  this.shake*=exp(-d/95)
  cam.position.copy(this.target).addScaledVector(offset,this.radius)
  cam.lookAt(this.target)
  cam.position.add(v(this.shake*sin(ms),this.shake*cos(ms),0))
  cam.updateMatrixWorld()
  a.reset()
  this.temple.animate(a,t,cam,v(mapX(follow.x),0,mapZ(follow.y)),w.room,w.terrain?.bio)
  if(w.terrain){
   scenery(a,w.terrain,t)
   const shade=w.act===2?palette[w.room-1]:biomeColors[w.terrain.bio]
   this.temple.sky.color.setHex(shade).lerp(new T.Color(0xffffff),.6)
   this.temple.lamps.forEach(l=>l.color.setHex(shade))
   this.scene.fog?.color.setHex(shade).multiplyScalar(.13)
  }
  const label=(p:Point,h:number)=>{
   const pos=v(mapX(p.x),h,mapZ(p.y)).project(cam)
   return [(pos.x+1)*.5*this.width,(1-pos.y)*.5*this.height]
  }
  const next=new Map<string,Pose>()
  const smooth=(obj:Point,key:string,angle:number)=>{
   const y=PI/2-angle
   const prev=this.poses.get(key)??{...obj,yaw:y}
   const k=1-exp(-d/25)
   const yaw=prev.yaw+Math.atan2(sin(y-prev.yaw),cos(y-prev.yaw))*(1-exp(-d/42))
   const p={x:prev.x+(obj.x-prev.x)*k,y:prev.y+(obj.y-prev.y)*k,yaw}
   next.set(key,p);return p
  }
  c.textAlign='center';c.lineWidth=3;c.strokeStyle='#1b100a'
  const text=(x:number,y:number,n:string,color:string,size:number)=>{
   c.fillStyle=color;c.font='bold '+size+'px Georgia,SimSun'
   c.strokeText(n,x,y);c.fillText(n,x,y)
  }
  for(const f of w.fields){
   const r=f.r/unit,x=mapX(f.x),z=mapZ(f.y)
   a.item('disc',0x186cbb,v(x,.08,z),r,1,r,'glass')
   a.ring(0x7bdffe,x,.09,z,r,'lit',.5)
   for(let i=0;i<18&&a.take();i++){
    const h=i*.349+t*.33
    a.item('gem',0x89edff,v(x+cos(h)*r,.2+.17*sin(i+t*4),z+r*sin(h)),.047,.19,.047,'lit')
   }
  }
  for(const h of w.danger){
   const end=h.end??h,rot=Math.atan2(end.y-h.y,end.x-h.x),progress=1-h.t/h.total
   c.save();c.beginPath()
   for(let j=0;j<=42;j++){
    const q=j<21?end:h,u=rot+(j<21?j/20-.5:(j-21)/20+.5)*PI
    const [x,y]=label({x:q.x+h.r*cos(u),y:q.y+h.r*sin(u)},.13)
    if(j)c.lineTo(x,y);else c.moveTo(x,y)
   }
   c.closePath();c.fillStyle='rgba(235,26,14,'+(.13+progress*.35)+')';c.fill()
   c.lineWidth=2.5;c.strokeStyle=progress>.76?'#fff0b1':'#ff6339';c.stroke();c.restore()
   const [tx,ty]=label(end,.2)
   text(tx,ty+23,countdown(h.t),'#ffdb96',15)
   a.ring(0xff5232,mapX(end.x),.12,mapZ(end.y),h.r/unit*progress,'lit')
  }
  if(dest)a.ring(0xffecad,mapX(dest.x),.07,mapZ(dest.y),.31,'lit',2)
  this.monsters.begin()
  for(const m of w.mobs){
   if(!this.veil.visible(m))continue
   const p=smooth(m,'m'+m.uid,m.a||0)
   if(m.kind==='boss')warden(a,mapX(p.x),mapZ(p.y),p.yaw,t,m,w.roomTime)
   else this.monsters.next().pose(a,mapX(p.x),mapZ(p.y),p.yaw,m.ice?0:t,m.ice?{...m,s:0}:m)
   if(m.species!==undefined){
    const king=m.species===9,elite=m.kind==='elite',h=king?4.2:elite?2.8:1.74
    const count=king?9:elite?5:2
    for(let i=0;i<count;i++){
     const u=i*2*PI/count+t*.7,r=king?1.16:elite?.85:.48
     a.item('gem',i%2?0xdfffff:palette[m.species%5],v(mapX(p.x)+r*sin(u),h+.13*cos(t*3+i),mapZ(p.y)+r*cos(u)),.14,king?.98:.44,.14,'lit')
    }
   }
   if(m.frost||m.ice||m.slow){
    a.ring(0x7ee3ff,mapX(p.x),.11,mapZ(p.y),.83,'lit')
    if(m.ice)for(let j=0;j<6;j++){
     const h=j*PI/3
     a.item('gem',0x6bc7ff,v(mapX(p.x)+.59*sin(h),.79,mapZ(p.y)+.59*cos(h)),.39,1.1+.31*cos(4*h),.39,'glass')
    }
   }else if(m.taunt)a.item('gem',0xffbe48,v(mapX(p.x),2.72,mapZ(p.y)),.09,.18,.09,'lit')
   const [x,y]=label(p,m.kind==='boss'?4.8:m.kind==='elite'?3.5:m.kind==='hound'?1.87:2.62)
   if(m.species!==undefined&&m.kind!=='boss'||m.kind==='elite'||m.kind==='caller'||m.kind==='hex'||m.kind==='bulwark')text(x,y-8,caption(m),m.kind==='elite'?'#ffe07d':'#e3d4ff',13)
   const stacks=m.marks?.[id]?.n
   if(stacks)text(x,y-(m.kind==='ghoul'||m.kind==='hound'?7:24),'◆'.repeat(stacks),me.role==='healer'?'#80ffb7':'#96e6ff',15)
   if(m.immunity)text(x,y+22,'免控','#ffe4ac',12)
   if(m.kind==='boss'&&!m.charge)continue
   c.fillStyle='#10090a';c.fillRect(x-23,y,46,6)
   c.fillStyle=m.charge?'#ffbd64':'#cb3827';c.fillRect(x-22,y+1,44*m.hp/(m.maxHp||40),4)
   if(m.charge){
    const r=reach/unit,q=turn(-(m.a||0)),total=m.kind==='boss'?foes.bossWarning:windup,k=1-m.charge/total
    text(x,y+19,countdown(m.charge),'#ffcb88',14)
    a.item('arc',0xcf1f0c,v(mapX(m.x),.065,mapZ(m.y)),r,r,r,'glass',q)
    a.item('arc',0xff6222,v(mapX(m.x),.075,mapZ(m.y)),r*k,1,r*k,'glass',q)
    // A contrasting projected rim stays readable even on overlapping fire.
    c.save();c.beginPath()
    for(let j=0;j<=22;j++){
     const heading=(m.a||0)-swingAngle+2*swingAngle*j/22
     const [sx,sy]=label({x:m.x+reach*cos(heading),y:m.y+reach*sin(heading)},.09)
     if(!j)c.moveTo(sx,sy)
     else c.lineTo(sx,sy)
    }
    c.lineWidth=5;c.strokeStyle='#400514c9';c.stroke()
    c.lineWidth=2.4;c.strokeStyle=k>.78?'#fff4cd':'#ff513c';c.stroke();c.restore()
   }
  }
  for(const e of w.fx)if(e.kind==='kill'&&this.veil.visible(e)){
   const fall=1-e.t/18,r=fall*(e.crit?1.18:.52)
   this.monsters.next().pose(a,mapX(e.x)+cos(e.a)*r,mapZ(e.y)+sin(e.a)*r,PI/2-(e.facing||0),t,{s:0,kind:e.deadKind},fall)
   for(let i=0;i<14;i++){
    const u=(i*2.39+e.uid),h=fall*(1.25+i%3),size=(1-fall)*.087
    a.item('gem',i%2?0xff8d32:0x392332,v(mapX(e.x)+sin(u)*fall,h,mapZ(e.y)+cos(u)*fall),size,size*1.6,size,'lit')
   }
  }
  this.monsters.finish()
  const traces=new Map<string,T.Vector3[]>()
  const trail=(key:string,loc:T.Vector3,n:number)=>{
   const path=this.trails.get(key)??[]
   if(!path[0]||path[0].distanceToSquared(loc)>.015)path.unshift(loc)
   if(path.length>n)path.pop()
   traces.set(key,path);return path
  }
  for(const [key,actor] of this.heroes)if(!w.people[key]){actor.dispose();this.heroes.delete(key)}
  for(const [key,h] of Object.entries(w.people)){
   const p=smooth(h,key,h.dash?Math.atan2(h.dy,h.dx):h.aim)
   let actor=this.heroes.get(key)
   if(!actor){
    actor=new Mage(this.source!,h.role)
    this.heroes.set(key,actor);this.scene.add(actor.root)
   }
   actor.update({...h,...p},t,d*.001)
   a.shadow(mapX(p.x),mapZ(p.y),2.3)
   if(h.ping){
    a.ring(0x71ffdc,mapX(h.ping.x),.18,mapZ(h.ping.y),.75,'lit')
    const [sx,sy]=label(h.ping,1.1)
    text(sx,sy,'◆ 集合 '+(h.slot+1),'#99ffeb',16)
   }
   if(!h.hp){
    a.ring(0xff6656,mapX(h.x),.15,mapZ(h.y),.92,'lit')
    const [sx,sy]=label(h,1.2)
    text(sx,sy,'✚ '+(h.slot+1),'#ffdfad',18)
    continue
   }
   a.ring(key===id?0xffcb78:0x8ee6ff,mapX(p.x),.05,mapZ(p.y),.72,'lit',.5)
   if(h.chill)for(let j=0;j<6;j++){
    const angle=j*PI/3
    a.item('gem',0x85e8ff,v(mapX(p.x)+sin(angle)*.57,1.05,mapZ(p.y)+cos(angle)*.57),.48,1.38,.48,'glass')
   }
   if(h.ward){
    a.item('oval',0x69bce4,v(mapX(p.x),1.33,mapZ(p.y)),1.19,1.48,1.19,'glass')
    a.ring(0xb3f5ff,mapX(p.x),.12,mapZ(p.y),1.08,'lit')
   }
   if(h.guard){
    a.ring(0xffbd56,mapX(p.x),.14,mapZ(p.y),1.15,'lit')
    for(let k=0;k<7;k++)a.item('gem',0xffd379,v(mapX(p.x)+sin(k*.898+t)*1.07,.71,mapZ(p.y)+cos(k*.898+t)*1.07),.086,.36,.086,'glass')
   }
   const action=pose(h)
   if(action.active&&action.progress<.5&&(h.poseTicks||h.role!=='warrior')){
    const size=(h.poseTicks?1.65:1.32)*(1-action.progress*2)
    a.item('plane',h.poseTicks?(action.raise?0xffda88:0x92e7ff):h.role==='mage'?colors[h.input.b]:jobs[h.role].tint,actor.hand,size,size,1,'glow',cam.quaternion)
   }
   const path=trail(key,v(mapX(p.x),.9,mapZ(p.y)),10)
   if(h.dash||h.inv>2&&h.cd>38)for(let i=1;i<path.length;i++){
    a.item('oval',0xe78f36,path[i],.38-i*.025,.82-i*.034,.36-i*.03,'glass')
    a.link('taper',0xffd780,path[i],path[i-1],.085,'lit')
   }
   if(key!==id){
    const [x,y]=label(p,3.1);text(x,y,jobs[h.role].name+' '+(h.slot+1),jobs[h.role].color,14)
    c.fillStyle='#0c0709';c.fillRect(x-27,y+3,54,6)
    c.fillStyle='#72e8ae';c.fillRect(x-26,y+4,52*h.hp/h.maxHp,4)
   }
  }
  let lightIndex=0
  const light=(pos:T.Vector3,color:number,power:number)=>{
   if(lightIndex>=this.lights.length)return
   const lamp=this.lights[lightIndex++];lamp.position.copy(pos);lamp.color.setHex(color);lamp.intensity=power
  }
  const halo=(pos:T.Vector3,color:number,size:number)=>a.item('plane',color,pos,size,size,1,'glow',cam.quaternion)
  const lit=(p:Point)=>this.veil.visible(p)
  if(w.terrain)for(const pad of w.terrain.pads)if(lit(pad)&&!pad.off&&(pad.flash||pad.left<=lead))
   light(v(mapX(pad.x),1.4,mapZ(pad.y)),0xff471c,pad.flash?32:9+5*sin(t*10))
  for(const item of w.drops)if(lit(item)){
   const x=mapX(item.x),z=mapZ(item.y),color=lootColors[item.kind]
   const pos=v(x,.36+.08*sin(4*t+item.uid),z)
   a.shadow(x,z,.86)
   if(item.kind==='gold')a.item('rod',color,pos,.154,.067,.154,'lit',new T.Quaternion().setFromEuler(new T.Euler(1.1,t*4,0)))
   else if(item.kind==='relic'){
    a.item('gem',color,pos,.23,.46,.23,'lit',turn(t*3))
    a.item('rod',color,v(x,1.84,z),.079,3.6,.079,'glass')
    a.ring(color,x,.09,z,.51,'lit')
    for(let j=0;j<7;j++)a.item('gem',0xffdfff,v(x+.2*sin(t+j),((t+j*.7)%3.3),z+.2*cos(t+j)),.025,.1,.025,'lit')
   }else a.item('oval',color,pos,.21,.21,.21,'lit')
   halo(pos,color,item.kind==='gold'?.78:1.65)
  }
  for(const e of w.fx)if((e.kind==='blast'||e.crit)&&e.t>=10&&lit(e)){
   light(v(mapX(e.x),1.35,mapZ(e.y)),e.crit?0xffb03c:0xff591b,35*(e.t-9)/9)
  }
  for(const f of w.fires)if(lit(f)){
   flameField(a,f,t,cam)
   if(lightIndex<cfg.fireLights)light(v(mapX(f.x),.94,mapZ(f.y)),0xff5414,min(1,f.t/10)*(7+2*sin(t*14+f.uid)))
  }
  for(const b of w.shots){
   if(!lit(b))continue
   const key='b'+b.uid,p=smooth(b,key,b.a),color=b.power?0xffec77:b.role==='mage'?colors[b.b]:jobs[b.role].tint
   const pos=v(mapX(p.x),1.13,mapZ(p.y))
   const origin=this.heroes.get(b.id)?.hand
   if(b.t>=39&&origin){
    pos.lerp(origin,(b.t-38)*.21)
    if(!this.trails.has(key))this.trails.set(key,[origin.clone()])
   }
   const path=trail(key,pos,10)
   for(let j=1;j<path.length;j++)a.link('rod',color,path[j],path[j-1],.158*(1-j/10),'lit')
   if(b.role==='control'){
    const tail=pos.clone().add(v(-.57*cos(b.a),0,-.57*sin(b.a)))
    a.link('tip',0xddffff,tail,pos.clone().add(v(.42*cos(b.a),0,.42*sin(b.a))),.185,'lit')
    for(const s of [-1,1])a.link('tip',0x42baff,tail.clone().add(v(s*.22*sin(b.a),.08,-s*.22*cos(b.a))),pos,.079,'lit')
   }else if(b.role==='healer'){
    a.item('rim',0xffeeae,pos,.29,.29,.29,'lit',new T.Quaternion().setFromEuler(new T.Euler(0,-b.a,PI/2,'YXZ')))
    a.item('gem',0xfaffda,pos,.14,.27,.14,'lit')
   }else{
    a.item('oval',0xffefbc,pos,.21,.21,.21,'lit')
    for(let j=1;j<=4;j++)a.item('gem',b.power?0xfff1a2:0xff8e30,pos.clone().add(v(-.16*j*cos(b.a),.126*sin(t*20+j),-.16*j*sin(b.a))),.093,.17,.093,'lit')
   }
   halo(pos,color,1.8);light(pos,color,8)
  }
  for(const o of w.magic.orbs)if(lit(o)){
   const pos=v(mapX(o.x),1.14,mapZ(o.y)),color=tints[o.kit[2]]
   const path=trail('E'+o.uid,pos,9)
   for(let j=1;j<path.length;j++)a.link('rod',color,path[j],path[j-1],.19*(1-j/9),'lit')
   const core=o.kit[0]
   if(core===0)a.item('oval',color,pos,.33,.33,.33,'lit')
   if(core===1)a.link('tip',0xdfffff,pos.clone().add(v(-.62*cos(o.a),0,-.62*sin(o.a))),pos.clone().add(v(.57*cos(o.a),0,.57*sin(o.a))),.18,'lit')
   if(core===2)for(let i=0;i<3;i++)a.ring(color,pos.x,.55+.37*i,pos.z,.37+.17*i,'lit')
   if(core===3)for(const s of [0,1])a.item('stone',0xfff9c7,pos,s?.67:.13,s?.13:.88,.13,'lit',turn(.79))
   halo(pos,color,2.4);light(pos,color,12)
  }
  this.trails=traces;this.poses=next
  const totals=new Map<string,{x:number,y:number,life:number,n:number,kill:boolean,crit:boolean,burn:boolean}>()
  for(const e of w.fx){
   if(!lit(e))continue
   const u=1-e.t/18,x=mapX(e.x),z=mapZ(e.y)
   if(e.kind==='heal'){
    const [px,py]=label(e,3.38+u)
    text(px,py,'+'+e.amount,'#80ffc6',22)
    halo(v(x,1+u,z),0x4fffa3,(1-u)*2.2)
    for(let k=0;k<8;k++)a.item('gem',0x8affc8,v(x+sin(k*2.4)*.81,u*2.6,z+cos(k*2.4)*.81),.044,.16,.044,'lit')
    continue
   }
   if(e.kind==='skill'&&e.role){
    const tint=jobs[e.role].tint,r=e.r/unit*(1-(1-u)**4)
    if(e.role==='healer'){
     for(const h of Object.values(w.people))if(h.hp&&Math.hypot(h.x-e.x,h.y-e.y)<=e.r){
      const px=mapX(h.x),pz=mapZ(h.y)
      a.item('rod',0x90ffcb,v(px,1.81,pz),.34*(1-u),3.62,.34*(1-u),'glass')
      a.ring(0xffedaa,px,.45+u*2.4,pz,.91*(1-u),'lit')
     }
    }else if(e.role==='control'){
     for(let j=0;j<18&&a.take();j++){
      const h=j*PI/9
      a.link('tip',j%2?0x69ceff:0xc1efff,v(x+r*sin(h),.07,z+r*cos(h)),v(x+1.08*r*sin(h),.08+1.42*sin(PI*u),z+1.08*r*cos(h)),.14*(1-u),'glass')
     }
    }else if(e.role==='mage'){
     for(let j=0;j<24&&a.take();j++){
      const h=j*PI/12
      a.link('tip',j%2?0xffac26:0xf6460c,v(x+r*sin(h),.05,z+r*cos(h)),v(x+r*sin(h+.09),1.36*(1-u),z+r*cos(h+.09)),.21*(1-u),'lit')
     }
    }else for(let j=0;j<8;j++){
     const h=j*PI/4
     a.item('stone',0xffc45b,v(x+1.41*sin(h),.15+.86*(1-u),z+1.41*cos(h)),.77,1.57*(1-u),.08,'glass',turn(h))
    }
    if(r>.02)a.ring(tint,x,.106,z,r,'glass',.8)
    for(let k=0;k<42&&a.take();k++){
     const h=k*PI/21,l=(1-u)*.117
     const pos=v(x+r*sin(h),.14+.65*u,z+r*cos(h))
     a.item('gem',tint,pos,l,l*(2+sin(k)),l,'lit')
     if(k%3===0)halo(pos,tint,1.36*(1-u))
    }
    halo(v(x,1.1,z),tint,3*(1-u));light(v(x,1.85,z),tint,22*(1-u))
    continue
   }
   if(e.kind==='slash'){
    const sweep=slash[e.variant??0],f=min(1,u*2.1)
    if(e.variant===1)for(let j=0;j<24&&a.take();j++){
     const h=j*PI/6+10*u,rad=e.r/unit*(.6+.38*j/24)
     a.link('rod',0xffc975,v(x+rad*cos(h),.21+j*.046,z+rad*sin(h)),v(x+rad*cos(h+.49),.256+j*.046,z+rad*sin(h+.49)),.059*(1-u),'lit')
    }
    const pt=(j:number)=>{
     const angle=e.a+sweep.half*(j/12-1),r=e.r/unit*(.79+.21*f)
     return v(x+r*cos(angle),.68+.22*sin(j*PI/24),z+r*sin(angle))
    }
    if(f<1){
     for(let k=1;k<=24;k++){
      const amp=(1-f)*(.04+.066*sin(k*PI/24))
      a.link('rod',0xffe4a2,pt(k-1),pt(k),amp,'lit')
      if(k%3===0)halo(pt(k),0xff9825,.9*(1-f))
     }
    }
    continue
   }
   if(e.kind==='blast'){
    const r=(1-(1-u)**5)*e.r/unit
    if(r>.01&&u<.72)a.ring(e.tint??0xff8a23,x,.14,z,r,'lit',2*(1-u))
    halo(v(x,.7,z),e.tint??0xff6d18,4*(1-u))
   }
   if(e.kind==='swipe'&&u<.29){
    const r=reach/unit
    a.item('arc',0xffbd85,v(x,.48,z),r,1,r,'glass',turn(-e.a))
   }
   if(e.n||e.r)burst(a,e,cam)
   if(e.n){
    const key=[e.x,e.y,e.t].join(':')
    const cell=totals.get(key)??{x:e.x,y:e.y,life:1-u,n:0,kill:false,crit:false,burn:!!e.burn}
    cell.n+=e.n;cell.crit ||= !!e.crit;cell.kill ||= e.kind==='kill';totals.set(key,cell)
   }
  }
  for(;lightIndex<this.lights.length;lightIndex++)this.lights[lightIndex].intensity=0
  const written:Point[]=[]
  for(const e of totals.values()){
   let [x,y]=label(e,2.4)
   y-=55*(1-e.life)
   for(let i=0;i<3&&written.some(p=>abs(p.x-x)<32&&abs(p.y-y)<21);i++)y-=22
   written.push({x,y});c.globalAlpha=min(1,e.life*2)
   if(e.crit)text(x,y,'暴击 '+Math.round(e.n),'#ffdc62',28+6*e.life)
   else text(x,y,String(Math.round(e.n)),e.kill?'#ffcd65':e.burn?'#ff9555':'#fff3de',e.kill?26:e.burn?15:19)
  }
  c.globalAlpha=1
  for(let j=0;j<cfg.particles;j++){
   const x=sin(j*13)*21,z=sin(j*28)*16,h=(j*.31+t*.4)%4
   a.item('gem',w.terrain?biomeColors[w.terrain.bio]:0xe39053,v(x,h,z),.013,.028,.013,'lit')
  }
  a.finish()
  this.gl.render(this.scene,cam)
  if(w.terrain)markings(c,w.terrain,label,p=>this.veil.visible(p))
  this.veil.paint(c,(x,y)=>this.projectFloor({x,y}),w,id)
  if(me.hurt||me.hp<=me.maxHp*.25){
   const g=c.createRadialGradient(innerWidth/2,innerHeight/2,innerHeight*.2,innerWidth/2,innerHeight/2,max(innerWidth,innerHeight)*.6)
   g.addColorStop(0,'#72000000');g.addColorStop(1,'#bd0b08')
   c.globalAlpha=me.hurt?.72*me.hurt/9:.26+.1*sin(t*5)
   c.fillStyle=g;c.fillRect(0,0,innerWidth,innerHeight);c.globalAlpha=1
  }
 }
}