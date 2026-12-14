import {budget} from './preferences.ts'
import {environment as cfg} from './balance.ts'
import * as T from 'three'
export const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const up=v(0,1,0)
const shapes={
 stone:new T.BoxGeometry(), oval:new T.IcosahedronGeometry(1,1),
 gem:new T.OctahedronGeometry(1), rod:new T.CylinderGeometry(1,1,1,10),
 taper:new T.CylinderGeometry(.57,1,1,10), tip:new T.ConeGeometry(1,1,8),
 rim:new T.TorusGeometry(1,.04,5,32).rotateX(Math.PI/2),
 disc:new T.CircleGeometry(1,24).rotateX(-Math.PI/2),
 arc:new T.CircleGeometry(1,32,-.96,1.92).rotateX(-Math.PI/2),
 plane:new T.PlaneGeometry(1,1)
}
type Shape=keyof typeof shapes
const grad=document.createElement('canvas');grad.width=grad.height=96
const ctx=grad.getContext('2d')!,g=ctx.createRadialGradient(48,48,0,48,48,48)
g.addColorStop(0,'white');g.addColorStop(.28,'#ffffff87');g.addColorStop(1,'#ffffff00')
ctx.fillStyle=g;ctx.fillRect(0,0,96,96)
const blur=new T.CanvasTexture(grad)
const mark=document.createElement('canvas')
mark.width=mark.height=256
const brush=mark.getContext('2d')!
brush.translate(128,128)
const ash=brush.createRadialGradient(0,0,2,0,0,127)
ash.addColorStop(0,'#471106db');ash.addColorStop(.46,'#260c09e8');ash.addColorStop(.75,'#5a170aa6');ash.addColorStop(1,'#21080900')
brush.fillStyle=ash;brush.fillRect(-128,-128,256,256)
for(let i=0;i<43;i++){
 const h=i*2.4,r=12+(i*17)%72
 brush.save();brush.rotate(h);brush.beginPath();brush.moveTo(r,0)
 for(let j=1;j<6;j++)brush.lineTo(r+j*6,Math.sin(i+12*j*j)*6)
 brush.lineWidth=i%3?.9:2;brush.strokeStyle=i%3?'#ff4e1277':'#ffa32ea1';brush.stroke();brush.restore()
}
const coal=new T.CanvasTexture(mark);coal.colorSpace=T.SRGBColorSpace
const paints={
 scorch:new T.MeshBasicMaterial({map:coal,transparent:true,depthWrite:false}),
 dull:new T.MeshStandardMaterial({roughness:.86,flatShading:true}),
 gild:new T.MeshStandardMaterial({metalness:.48,roughness:.39,flatShading:true}),
 lit:new T.MeshBasicMaterial(),
 glass:new T.MeshBasicMaterial({transparent:true,opacity:.44,depthWrite:false,side:T.DoubleSide}),
 shade:new T.MeshBasicMaterial({map:blur,transparent:true,depthWrite:false}),
 glow:new T.MeshBasicMaterial({map:blur,transparent:true,blending:T.AdditiveBlending,depthWrite:false})
}
type Paint=keyof typeof paints
const m4=new T.Matrix4(),s=v(),mid=v(),yAxis=v(),rot=new T.Quaternion(),rgb=new T.Color()
// Each shape/material pair costs one draw call, independent of the enemy count.
export class Batch{
 pools=new Map<string,T.InstancedMesh>()
 constructor(private scene:T.Scene){}
 particles=0
 take(){if(this.particles>=budget(cfg.combatParticles))return false;this.particles++;return true}
 reset(){this.particles=0;for(const m of this.pools.values())m.count=0}
 finish(){for(const m of this.pools.values()){
  m.visible=m.count>0;m.instanceMatrix.needsUpdate=true
  if(m.instanceColor)m.instanceColor.needsUpdate=true
 }}
 item(shape:Shape,c:number,p:T.Vector3,x:number,y:number,z:number,paint:Paint='dull',q?:T.Quaternion){
  const key=shape+paint
  let m=this.pools.get(key)
  if(!m){
   m=new T.InstancedMesh(shapes[shape],paints[paint],shape==='plane'?cfg.meshPlanes:cfg.meshOther)
   m.name=key;m.count=0;m.frustumCulled=false
   m.instanceMatrix.setUsage(T.DynamicDrawUsage)
   m.castShadow=m.receiveShadow=paint==='dull'||paint==='gild'
   m.renderOrder=paint==='glow'?3:paint==='glass'?2:0
   this.scene.add(m);this.pools.set(key,m)
  }
  if(m.count>=m.instanceMatrix.count)return
  m4.compose(p,q??rot.identity(),s.set(x,y,z))
  m.setColorAt(m.count,rgb.setHex(c))
  m.setMatrixAt(m.count++,m4)
 }
 link(shape:Shape,c:number,a:T.Vector3,b:T.Vector3,r:number,paint:Paint='dull'){
  const len=yAxis.subVectors(b,a).length()
  if(len<.0001)return
  this.item(shape,c,mid.lerpVectors(a,b,.5),r,len,r,paint,rot.setFromUnitVectors(up,yAxis.normalize()))
 }
 ring(c:number,x:number,y:number,z:number,r:number,paint:Paint='gild',thick=1){
  this.item('rim',c,v(x,y,z),r,r*thick,r,paint)
 }
 shadow(x:number,z:number,width:number){
  this.item('plane',0x030307,v(x,.035,z),width,width,1,'shade',rot.setFromAxisAngle(v(1,0,0),-Math.PI/2))
 }
}
export function turn(angle:number){return new T.Quaternion().setFromAxisAngle(up,angle)}