import * as T from 'three'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {windup} from './world.ts'
import {v,Batch} from './mesh.ts'
const {sin,cos,PI,max,min}=Math
const hide=0x57414c,skin=0x87636a,plate=0xd5b795,brass=0xaf7240,ink=0x201923,bone=0xebe0bf
// Author the rest mesh in model space. The joint rings share weights across adjacent bones.
function createDevourer(){
 const joints:T.Bone[]=[],pos:number[]=[],rgb:number[]=[],indices:number[]=[],weights:number[]=[],faces:number[]=[]
 const rest:T.Vector3[]=[]
 function joint(name:string,p:T.Vector3,parent=-1){
  const j=new T.Bone()
  j.name=name;j.position.copy(p)
  if(parent>=0){j.position.sub(rest[parent]);joints[parent].add(j)}
  rest.push(p);joints.push(j);return joints.length-1
 }
 const hips=joint('hips',v(0,.76,-.12)),rib=joint('rib',v(0,1.26,.11),hips)
 const skull=joint('skull',v(0,1.44,.46),rib),jaw=joint('jaw',v(0,1.35,.62),skull)
 const hue=new T.Color()
 function vertex(p:T.Vector3,c:number,id:number,aux=id,k=0,brightness=1){
  pos.push(p.x,p.y,p.z)
  hue.setHex(c).multiplyScalar(brightness)
  rgb.push(hue.r,hue.g,hue.b)
  indices.push(id,aux,0,0);weights.push(1-k,k,0,0)
 }
 type Ring=[T.Vector3,number,number,number,number?]
 function carve(rows:Ring[],n=9,other=0){
  const start=pos.length/3
  const axis=rows[rows.length-1][0].clone().sub(rows[0][0]).normalize()
  const u=v().crossVectors(axis,Math.abs(axis.z)>.88?v(0,1,0):v(0,0,1)).normalize()
  const w=v().crossVectors(axis,u)
  rows.forEach(([center,r,c,id,k],i)=>{
   for(let j=0;j<n;j++){
    const h=2*PI*j/n
    vertex(center.clone().addScaledVector(u,r*cos(h)).addScaledVector(w,r*sin(h)),c,id,other,k,1+.09*cos(h*3))
    if(i){
     const p=start+(i-1)*n+j,q=start+(i-1)*n+(j+1)%n
     faces.push(p,q,p+n,q,q+n,p+n)
    }
   }
  })
 }
 function bulb(id:number,c:number,p:T.Vector3,rx:number,ry:number,rz:number,tilt=0,pitch=0){
  const start=pos.length/3,n=9
  for(let i=0;i<=5;i++){
   const h=PI*i/5
   for(let j=0;j<n;j++){
    const a=2*PI*j/n
    const point=v(rx*sin(h)*cos(a),-ry*cos(h),rz*sin(h)*sin(a))
    point.applyEuler(new T.Euler(pitch,0,tilt)).add(p)
    vertex(point,c,id,id,0,.84-.19*cos(h))
    if(i){
     const q=start+(i-1)*n+j,r=start+(i-1)*n+(j+1)%n
     faces.push(q,q+n,r,r,q+n,r+n)
    }
   }
  }
 }
 function thorn(id:number,c:number,from:T.Vector3,to:T.Vector3,r:number,end=bone,bend=0){
  const mid=from.clone().lerp(to,.55);mid.z+=bend
  carve([[from,r,c,id],[mid,r*.59,c,id],[to,.002,end,id]],6)
 }
 carve([[v(0,.55,-.12),.14,ink,hips],[v(0,.75,-.13),.34,hide,hips],[v(0,.97,-.07),.246,ink,hips,.43],[v(0,1.25,.08),.432,hide,rib],[v(0,1.46,.11),.413,skin,rib],[v(0,1.65,.11),.24,hide,rib],[v(0,1.67,.18),0,hide,rib]],12,rib)
 for(let i=0;i<5;i++){
  const z=-.39+i*.105,y=1.08+i*.14
  thorn(rib,brass,v(0,y,z+.1),v(0,y+.2+i*.025,z-.24),.108)
 }
 bulb(skull,ink,v(0,1.46,.53),.321,.331,.344)
 bulb(skull,plate,v(0,1.554,.59),.298,.248,.305)
 bulb(skull,ink,v(0,1.435,.783),.282,.143,.131)
 bulb(jaw,hide,v(0,1.276,.727),.227,.098,.197)
 bulb(jaw,plate,v(0,1.232,.761),.192,.071,.18)
 thorn(skull,plate,v(0,1.65,.813),v(0,1.378,.979),.107)
 bulb(rib,ink,v(0,1.295,.468),.173,.195,.074)
 for(const s of [-1,1]){
  const P=(x:number,y:number,z:number)=>v(s*x,y,z)
  bulb(skull,bone,P(.155,1.554,.839),.18,.056,.09,s*.33)
  bulb(skull,plate,P(.238,1.393,.769),.061,.105,.081,s*-.31)
  thorn(skull,bone,P(.174,1.405,.844),P(.136,1.205,.942),.047)
  thorn(jaw,plate,P(.072,1.303,.859),P(.065,1.394,.934),.036)
  carve([[P(.202,1.64,.55),.133,brass,skull],[P(.36,1.736,.532),.126,ink,skull],
   [P(.474,1.91,.395),.083,hide,skull],[P(.497,2.074,.293),.057,brass,skull],
   [P(.423,2.255,.144),.001,bone,skull]],8)
  thorn(skull,brass,P(.218,1.49,.47),P(.53,1.678,.18),.09)
  bulb(rib,skin,P(.238,1.345,.352),.25,.175,.16,s*.23)
  for(let i=0;i<3;i++){
   const y=1.25-i*.115
   thorn(rib,plate,P(.36-i*.037,y,.21-i*.044),P(.064,y-.104,.506-i*.069),.065,brass,.067)
  }
  const upper=joint('arm'+s,P(.489,1.423,.079),rib)
  const elbow=joint('elbow'+s,P(.712,.905,.176),upper)
  const fist=joint('fist'+s,P(.727,.437,.472),elbow)
  bulb(upper,hide,rest[upper],.326,.318,.305)
  bulb(upper,plate,P(.506,1.525,.071),.34,.202,.323,s*-.24)
  for(let i=0;i<3;i++){
   thorn(upper,brass,P(.495,1.61,.253-.174*i),P(.762+i*.081,1.84+.128*sin(i*2),.166-.26*i),.105)
  }
  carve([[rest[upper],.21,hide,upper],[P(.653,1.121,.126),.21,skin,upper],[rest[elbow],.137,hide,upper,.5],[P(.737,.71,.305),.211,hide,elbow],[P(.727,.53,.412),.157,ink,elbow],[rest[fist],.122,brass,elbow]],9,elbow)
  thorn(elbow,brass,P(.779,.76,.23),P(.918,.946,-.083),.113)
  bulb(fist,ink,P(.729,.381,.516),.179,.162,.175)
  for(let i=-1;i<2;i++){
   thorn(fist,plate,P(.73+i*.102,.335,.553),P(.671+i*.137,.077+.03*i,.669),.056,bone,.099)
  }
  const thigh=joint('leg'+s,P(.198,.739,-.116),hips)
  const knee=joint('knee'+s,P(.315,.432,.171),thigh)
  const foot=joint('foot'+s,P(.363,.115,-.169),knee)
  carve([[rest[thigh],.155,hide,thigh],[P(.267,.606,.007),.196,skin,thigh],[rest[knee],.118,hide,thigh,.5],[P(.344,.291,-.034),.128,ink,knee],[rest[foot],.085,hide,knee]],8,knee)
  bulb(knee,plate,P(.321,.438,.194),.133,.15,.105)
  bulb(foot,ink,P(.363,.094,-.054),.15,.107,.247)
  for(let i=-1;i<2;i++)thorn(foot,plate,P(.36+.075*i,.087,.054),P(.36+.1*i,.024,.234),.055)
 }
 const geo=new T.BufferGeometry()
 geo.setIndex(faces)
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
 geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
 geo.computeVertexNormals()
 const body=new T.SkinnedMesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.69,metalness:.22,flatShading:true,side:T.DoubleSide}))
 body.add(joints[0]);body.updateMatrixWorld()
 body.bind(new T.Skeleton(joints))
 body.castShadow=body.receiveShadow=true;body.frustumCulled=false
 return body
}

let template:ReturnType<typeof createDevourer>|undefined
type Pose={flash?:number,shielded?:boolean,kind?:string,charge?:number,cool?:number,hit?:number,stagger?:boolean,s:number,uid?:number}
export class Devourer{
 body=clone(template??=createDevourer()) as ReturnType<typeof createDevourer>
 bones=Object.fromEntries(this.body.skeleton.bones.map(j=>[j.name,j]))
 constructor(scene:T.Scene){
  this.body.material=this.body.material.clone()
  scene.add(this.body)
 }
 pose(a:Batch,x:number,z:number,yaw:number,t:number,m:Pose,death=0){
  const b=this.bones,body=this.body
  const charge=(m.charge?1-(m.charge-1)/windup:0)
  const sweep=m.cool&&m.cool<=22?max(0,(m.cool-14)/8):0
  const hit=(m.hit||0)/(m.stagger?6:4)
  const stride=(charge||sweep||death||hit)?0:min(1,m.s/72)
  const phase=t*9+(m.uid||0)*2.4,wave=sin(phase)*stride
  const fall=min(1,death*1.75)**1.6
  const scale=1-max(0,(death-.56)/.44)**2
  body.position.set(x,0,z)
  body.rotation.y=yaw
  const boss=m.kind==='boss',elite=m.kind==='elite',hex=m.kind==='hex',hound=m.kind==='hound'
  const size=boss?1.82:elite?1.31:hound?.72:1
  body.scale.setScalar(scale*size)
  if(hex)body.scale.x*=.75
  body.material.color.setHex(boss?0xff7045:elite?0xf2ab51:hex?0xb17aff:hound?0x87b0cf:0xffffff)
  if(boss||elite||hex){
   const tint=hex?0xb279ff:boss?0xff653b:0xffc854
   const h=size*2.19
   a.ring(tint,x,.085,z,size*.92,'lit',.6)
   a.ring(tint,x,h,z,size*.45,'lit',.55)
   for(let j=0;j<5;j++){
    const theta=t*1.67+2*PI*j/5
    a.item('gem',tint,v(x+sin(theta)*size*.45,h+.09+sin(t*3+j)*.067,z+cos(theta)*size*.45),.078,.245,.078,'lit')
   }
  }
  const at=(u:number,y:number,w:number)=>v(x+u*cos(yaw)+w*sin(yaw),y,z+w*cos(yaw)-u*sin(yaw))
  if(!death&&m.kind==='bulwark'){
   const q=new T.Quaternion().setFromAxisAngle(v(0,1,0),yaw)
   const h=m.shielded?1.03:.59
   a.item('stone',0x283545,at(0,h,.69),1.48,1.46,.22,'gild',q)
   for(const s of [-1,1])a.item('stone',0xcba26d,at(.71*s,h,.82),.095,1.46,.07,'gild',q)
   a.item('gem',m.shielded?0x7cdeff:0x926942,at(0,h,.85),.38,.61,.14,'lit',q)
  }
  if(!death&&m.kind==='caller'){
   a.item('taper',0x471968,at(0,.73,0),.67,1.42,.65)
   for(let j=0;j<4;j++)a.item('gem',0xf6a2ff,at(.72*sin(t*2+j*PI/2),1.9+.1*sin(t*5+j),.72*cos(t*2+j*PI/2)),.1,.28,.1,'lit')
  }
  if(hound)body.scale.set(.7*scale,.58*scale,.97*scale)
  body.material.emissive.setHex(m.flash?0xfff3d5:death?0xc8330a:charge?0xab2105:0xff7028)
  body.material.emissiveIntensity=m.flash?1.23:death?death*1.42:hit*.9+charge*.42
  b.hips.position.y=.752+.043*Math.abs(wave)+.021*sin(t*3)-.087*charge-.54*fall
  b.hips.position.z=-.12-.26*fall
  b.hips.rotation.set(-1.43*fall,0,.17*fall)
  b.rib.rotation.set(.085+.041*sin(t*3)-.39*charge+.47*sweep-.57*hit,.19*wave+.38*charge-.37*sweep,hit*.14)
  b.skull.rotation.set(-.09+.18*charge-.21*sweep+.34*fall,.08*sin(phase*.37),-.11*wave)
  b.jaw.rotation.x=.08+.43*charge+.17*sweep+.12*sin(t*3)
  for(const s of [-1,1]){
   b['arm'+s].rotation.set(.52*wave*s-2.54*charge-1.11*sweep+.52*hit-.45*fall,-s*(.18*charge+.32*sweep),s*(.05+.56*charge+.86*fall))
   b['elbow'+s].rotation.x=-.16-.14*wave*s+.82*charge+.39*sweep
   b['fist'+s].rotation.x=-.1+.54*sweep
   b['leg'+s].rotation.x=-.63*wave*s-.15*charge+.38*fall
   b['knee'+s].rotation.x=max(0,wave*s)*.66+.17*charge+.38*fall
   b['foot'+s].rotation.x=.25*wave*s
  }
  body.updateMatrixWorld()
  a.shadow(x,z,2.35*scale)
  if(death>.61)return
  const q=b.skull.getWorldQuaternion(new T.Quaternion())
  for(const sign of [-1,1]){
   const p=b.skull.localToWorld(v(.138*sign,.026,.434))
   a.item('gem',0xffd678,p,.088,.033,.042,'lit',q.clone().multiply(new T.Quaternion().setFromAxisAngle(v(0,0,1),sign*.33)))
   a.item('plane',0xff3204,p,.36,.32,1,'glow',q)
  }
  a.item('gem',charge?0xffe587:0xff580e,b.rib.localToWorld(v(0,.06,.426)),.087,.177,.067,'lit',b.rib.getWorldQuaternion(q))
 }
}
// Reuse skeletons between waves. A fallen body only stays for the short ash animation.
export class Horde{
 pool:Devourer[]=[]
 used=0
 constructor(private scene:T.Scene){}
 begin(){this.used=0}
 next(){
  const mob=this.pool[this.used]??=new Devourer(this.scene)
  mob.body.visible=true;this.used++
  return mob
 }
 finish(){for(let j=this.used;j<this.pool.length;j++)this.pool[j].body.visible=false}
}