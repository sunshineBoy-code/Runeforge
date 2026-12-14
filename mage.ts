import {pose} from './feel.ts'
import type {Role} from './roles.ts'
import {has} from './paths.ts'
import * as T from 'three'
import {GLTFLoader,type GLTF} from 'three/addons/loaders/GLTFLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {equip} from './regalia.ts'
import {mapX,mapZ} from './layout.ts'
import type {Hero} from './world.ts'
const {PI,cos,sin,atan2,abs,min,max,exp}=Math
const shortest=(a:number)=>atan2(sin(a),cos(a))
const upper=/^(spine|chest|head|hand|wrist|upperarm|lowerarm)/
export async function loadMage(){
 const source=await new GLTFLoader().loadAsync('/ember.glb')
 const fabric=new T.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:.17})
 source.scene.traverse(obj=>{
  if(!(obj instanceof T.SkinnedMesh))return
  const pos=obj.geometry.attributes.position,colors=[]
  for(let i=0;i<pos.count;i++){
   const y=pos.getY(i),x=abs(pos.getX(i)),z=pos.getZ(i)
   let col=0x332637
   if(obj.name.includes('Arm'))col=x>.76?0x3a2824:x>.54?0x5a5254:0x2d2a37
   if(obj.name.includes('Leg'))col=y<.15?0x291e21:0x49332b
   if(obj.name.includes('Body'))col=y<.41?0x946034:y<.69?0x342839:y>.99?0x4c4344:0x282635
   colors.push(...new T.Color(col).multiplyScalar(1+.1*sin(x*29+z*17)).toArray())
  }
  obj.geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  obj.material=fabric;obj.castShadow=obj.receiveShadow=true;obj.frustumCulled=false
 })
 return source
}
export class Mage{
 root:T.Object3D
 mixer:T.AnimationMixer
 gear:ReturnType<typeof equip>
 actions=new Map<string,T.AnimationAction>()
 heading=0
 initialized=false
 down=0
 hand=new T.Vector3()
 constructor(source:GLTF,role:Role){
  this.root=clone(source.scene)
  this.root.scale.set(1.23,1.55,1.23)
  this.gear=equip(this.root,role)
  if(role==='warrior')this.root.scale.set(1.42,1.55,1.42)
  this.mixer=new T.AnimationMixer(this.root)
  for(const clip of source.animations){
   for(const half of ['U','L']){
    const tracks=clip.tracks.filter(t=>upper.test(t.name)===(half==='U'))
    const action=this.mixer.clipAction(new T.AnimationClip(half+clip.name,clip.duration,tracks))
    action.paused=true;action.setEffectiveWeight(0).play()
    this.actions.set(half+clip.name,action)
   }
  }
 }
 dispose(){
  this.root.removeFromParent()
  this.mixer.stopAllAction();this.mixer.uncacheRoot(this.root)
  this.gear.dispose()
  this.root.traverse(o=>{if(o instanceof T.SkinnedMesh)o.skeleton.dispose()})
 }
 update(h:Hero,t:number,dt:number){
  const moving=h.speed>8,dash=h.dash>0||h.cd===(h.dashTotal||60)-5,dead=h.hp<=0
  const action=pose(h),firing=!dash&&action.active
  if(dead)this.down=min(1,this.down+dt/.8)
  else this.down=0
  const dir=PI/2-atan2(h.vy,h.vx)
  const aim=PI/2-(firing?action.aim:h.aim)
  const desired=dash?atan2(h.dx,h.dy):firing?aim:moving?dir:aim
  if(!this.initialized){this.heading=desired;this.initialized=true}
  const delta=shortest(desired-this.heading)
  if(!dead)this.heading+=delta*(1-exp(-dt*(dash?43:firing?32:15)))
  this.root.position.set(mapX(h.x),0,mapZ(h.y))
  this.root.rotation.y=this.heading
  const rel=shortest(dir-this.heading)
  const lateral=abs(sin(rel))>.7
  let walk='Idle'
  if(moving)walk=!firing?(h.speed<143?'Walking_A':'Running_A'):
    lateral?(sin(rel)>0?'Running_Strafe_Left':'Running_Strafe_Right'):cos(rel)<0?'Walking_Backwards':'Running_A'
  const goals=new Map<string,number>()
  const phase=walk==='Idle'?(t*.72)%1:(h.stride/(walk.startsWith('Walking')?83:125))%1
  for(const half of ['L','U']){
   let name=walk,f=phase
   if(dead){name='Death_A';f=this.down}
   else if(dash){name='Dodge_Forward';f=(6-h.dash)/6}
   else if(half==='U'&&h.hurt>3){name='Hit_A';f=(10-h.hurt)/8}
   else if(half==='U'&&firing){name=action.raise?'Spellcast_Raise':'Spellcast_Shoot';f=.225+.69*action.progress}
   else if(half==='U'&&h.focus){name='Spellcast_Raise';f=.23+.09*sin(t*2)}
   goals.set(half+name,min(.9999,f))
  }
  const blend=1-exp(-dt*(dash||firing&&action.progress===0?52:23))
  for(const [key,act] of this.actions){
   const fraction=goals.get(key)
   if(fraction!==undefined)act.time=act.getClip().duration*fraction
   const target=fraction===undefined?0:1
   const weight=act.weight+(target-act.weight)*blend
   act.setEffectiveWeight(weight<.001?0:weight>.999?1:weight)
  }
  this.mixer.update(0)
  const spine=this.root.getObjectByName('spine')!
  if(firing)spine.rotateY(max(-.68,min(.68,shortest(aim-this.heading))))
  if(firing){
   const u=action.progress,wave=sin(PI*u)
   if(h.role==='warrior'){
    spine.rotateY(sin(u*PI*2)*.8)
    spine.rotateX(wave*.29)
    if(!h.poseTicks&&h.input.b===1)this.root.rotation.y+=u*PI*2
   }else if(h.role==='healer'){
    spine.rotateX(-.21*wave)
    this.root.position.y+=wave*.092
   }else if(h.role==='control'){
    spine.rotateZ(-.17*wave);spine.rotateY(-.51*wave)
   }else spine.rotateX(.19*wave)
  }
  this.gear.pose(t,dash?1:min(1,h.speed/246),max(-1,min(1,delta)),firing?1:0,this.down,dt,firing?10*(1-action.progress):0)
  this.gear.hand.getWorldPosition(this.hand)
 }
}