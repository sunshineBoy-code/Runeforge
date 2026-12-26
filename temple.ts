import {colors} from './terrain.ts'
import {environment as cfg} from './balance.ts'
import * as T from 'three'
import {Batch,v,turn} from './mesh.ts'
import {mapX,mapZ,posts,obstacles} from './layout.ts'
const {sin,cos,PI}=Math
const iron=0x302e37,slate=0x58525a,cream=0xa59684,bronze=0xb98749,brass=0xe5b864
export class Temple{
 ready:Promise<void>
 floor?:T.MeshStandardMaterial
 lamps:T.PointLight[]=[]
 blockers:{x:number,z:number,height:number,parts:{mesh:T.InstancedMesh,index:number,matrix:T.Matrix4}[],cut:boolean}[]=[]
 sky=new T.DirectionalLight(0xdce6ff,2)
 constructor(public scene:T.Scene){
  scene.background=new T.Color(0x101219)
  scene.fog=new T.Fog(0x1b1b28,30,53)
  scene.add(new T.HemisphereLight(0xe0ebff,0x997562,1.25))
  const key=this.sky
  key.position.set(-11,19,7);key.castShadow=true
  key.shadow.mapSize.set(1536,1536)
  Object.assign(key.shadow.camera,{left:-25,right:25,bottom:-24,top:24,near:.1,far:62})
  key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=.032;key.shadow.bias=-.00025
  scene.add(key)
  const fill=new T.DirectionalLight(0xffb585,.7);fill.position.set(2,3,-7);scene.add(fill)
  this.ready=new T.TextureLoader().loadAsync('/arena.webp').then(texture=>{
   texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4
   const floor=new T.Mesh(new T.PlaneGeometry(48,34.5),new T.MeshStandardMaterial({
    map:texture,bumpMap:texture,bumpScale:.075,roughness:.77,color:0xcacbd4
   }))
   this.floor=floor.material;floor.rotation.x=-PI/2;floor.receiveShadow=true;scene.add(floor)
  })
  const a=new Batch(scene)
  // Raised bronze inlay and a ring of engraved hour markers.
  for(const r of [4.72,5.03,6.74,7.04]){
   a.ring(0x99704b,0,-.063,0,r,'gild',.36)
  }
  for(let j=0;j<64;j++){
   const h=j*PI/32
   a.item('stone',j%8?0x896340:brass,v(6.91*sin(h),.021,6.91*cos(h)),j%8?.04:.1,.045,j%8?.15:.37,'gild',turn(h))
  }
  // Eight recessed seals in the outer brass track, including forked and split runes.
  for(let i=0;i<8;i++){
   const h=(i+.5)*PI/4
   const tile=(x:number,z:number,y=.042)=>v((6.86+z)*sin(h)+x*cos(h),y,(6.86+z)*cos(h)-x*sin(h))
   const c=tile(0,0)
   a.item('rod',0x332930,c,.576,.046,.576)
   a.ring(0xbd8a50,c.x,.068,c.z,.539,'gild',.6)
   a.ring(0x845130,c.x,.067,c.z,.447,'gild',.5)
   const rune=(x:number,z:number,u:number,w:number)=>a.link('rod',0xe9ab56,tile(x,z,.087),tile(u,w,.087),.021,'lit')
   rune(0,-.34,0,.34)
   for(const sign of [-1,1]){
    const k=i%2?.07:-.06
    rune(0,k,sign*.19,.23)
    if(i%3!==0)rune(sign*.19,.23,sign*.19,.065)
    if(i%3!==1)rune(0,-.31,sign*.14,-.145)
    if(i%3===1)rune(0,-.1,sign*.14,-.255)
   }
  }
  const pillar=(x:number,z:number,h:number)=>{
   a.shadow(x,z,3.8)
   for(const [y,r,l,color] of [[.12,1,.24,iron],[.32,.93,.16,slate],[.49,.79,.22,cream],[.66,.73,.14,bronze],[h-.25,.71,.23,bronze],[h-.06,.85,.22,slate]]){
    a.item('rod',color,v(x,y,z),r,l,r,color===bronze?'gild':'dull')
   }
   a.item('rod',0x494552,v(x,h/2,z),.58,h,.58)
   for(let j=0;j<8;j++){
    const u=x+sin(j*PI/4)*.56,w=z+cos(j*PI/4)*.56
    a.item('rod',0x77717b,v(u,h/2,w),.116,h-.66,.116)
    a.item('tip',bronze,v(u,h-.11,w),.14,.65,.14,'gild')
   }
   a.item('rod',iron,v(x,h+.09,z),.69,.12,.69)
   a.ring(bronze,x,h+.15,z,.58)
   a.ring(0x956b43,x,h*.53,z,.685,'gild',3)
  }
  for(const post of posts){
   const before=new Map([...a.pools].map(([name,m])=>[name,m.count]))
   const record=(x:number,z:number,height:number)=>{
    const parts=[]
    for(const [name,mesh] of a.pools){
     for(let index=before.get(name)??0;index<mesh.count;index++){
      const matrix=new T.Matrix4()
      mesh.getMatrixAt(index,matrix)
      parts.push({mesh,index,matrix})
     }
    }
    this.blockers.push({x,z,height,parts,cut:false})
   }
   const x=mapX(post.x),z=mapZ(post.y)
   if(!post.torch){const height=x*z>0?3.3:4.6;pillar(x,z,height);record(x,z,height);continue}
   a.shadow(x,z,3)
   for(const [y,r,l,color] of [[.09,.79,.18,slate],[.23,.64,.11,bronze],[.45,.47,.43,iron],[.73,.51,.16,bronze],[1,.32,.48,iron],[1.37,.69,.14,bronze]]){
    a.item('rod',color,v(x,y,z),r,l,r,'gild')
   }
   a.item('taper',0x43303a,v(x,1.12,z),.66,.49,.66,'gild',new T.Quaternion().setFromAxisAngle(v(1,0,0),PI))
   a.item('rod',0xff5e0b,v(x,1.47,z),.56,.05,.56,'lit')
   for(let j=0;j<8;j++){
    const dx=sin(j*PI/4),dz=cos(j*PI/4)
    a.link('tip',bronze,v(x+dx*.53,1.17,z+dz*.53),v(x+dx*.78,1.94,z+dz*.78),.116,'gild')
   }
   for(const side of [-1,1])for(let k=0;k<3;k++){
    const angle=(x===0?0:PI/2)+side*(1.35+k*.21),height=.18+.065*((k+side+2)%3)
    const cx=x+.78*sin(angle),cz=z+.78*cos(angle)
    a.item('rod',0xaf8761,v(cx,height/2,cz),.061,height,.061)
    a.item('tip',0xffd587,v(cx,height+.062,cz),.035,.151,.035,'lit')
   }
   const lamp=new T.PointLight(0xff782c,26,8,1.8)
   lamp.position.set(x,2.05,z);if(this.lamps.length<Math.min(cfg.torches,cfg.lights)){scene.add(lamp);this.lamps.push(lamp)}record(x,z,2.55)
  }
  // Lower parapets on the camera side keep the player visible at map edges.
  for(const axis of [0,1])for(const sign of [-1,1]){
   const far=sign<0,span=axis?22.5:16.25,n=axis?22:16
   const position=(u:number,y:number)=>axis?v(u,y,sign*16.75):v(sign*23,y,u)
   for(let j=0;j<n;j++){
    const u=(j+.5-n/2)*span*2/n
    for(let k=0;k<(far?5:1);k++){
     a.item('stone',k===4?slate:0x3a3944,position(u,.32+k*.67),axis?1.99:.94,.65,axis?.94:1.99)
    }
    a.item('stone',bronze,position(u,far?3.38:.67),axis?2:1.06,.09,axis?1.06:2,'gild')
   }
   if(far)for(let j=0;j<=n;j+=4){
    const p=position((j-n/2)*span*2/n,0)
    pillar(p.x,p.z,5.9)
    if(j===n)continue
    // Lancet arches, recessed grilles and amber sconces on the two tall walls.
    const arch=(offset:number,height:number,depth=.56)=>{
     const spot=position(p[axis?'x':'z']+4+offset,height)
     spot[axis?'z':'x']+=depth
     return spot
    }
    const masonry=(w:number,y:number,h:number,d:number,color:number,depth:number)=>{
     a.item('stone',color,arch(0,y,depth),axis?w:d,h,axis?d:w)
    }
    masonry(6,4.22,2.22,.7,0x2c2835,.08)
    masonry(6.4,5.36,.2,.94,0x514957,.11)
    masonry(4.4,1.7,3.25,.07,0x120f17,.502)
    for(const sign of [-1,1]){
     for(let bar=0;bar<4;bar++){
      const u=sign*(.34+bar*.54)
      a.item('rod',0x54434b,arch(u,1.63),.035,3.22,.035,'gild')
     }
     for(const trim of [0,.21]){
      const r=2.26+trim
      const joints=[arch(sign*r,.05),arch(sign*r,2.39),arch(sign*r*.91,3.06),arch(sign*r*.69,3.79),arch(sign*r*.37,4.32),arch(0,4.85+trim)]
      for(let k=1;k<joints.length;k++)a.link('rod',trim?0x5c5362:0xb28455,joints[k-1],joints[k],trim?.172:.076,trim?'dull':'gild')
     }
     a.item('taper',bronze,arch(sign*2.33,2.2,.96),.218,.36,.218,'gild')
     a.item('gem',0xff993b,arch(sign*2.33,2.59,.96),.11,.285,.11,'lit')
     a.item('plane',0xff641a,arch(sign*2.33,2.59,1.01),2.77,2.77,1,'glow',turn(axis?0:PI/2))
    }
    a.item('gem',brass,arch(0,4.71,.76),.189,.403,.189,'gild')
    const f=position(p[axis?'x':'z']+4,2.26)
    if(axis)f.z+=.67;else f.x+=.67
    a.item('stone',0x671321,f,axis?1.75:.08,2.98,axis?.08:1.75)
    f[axis?'z':'x']+=.07
    a.item('gem',bronze,f,.31,1.12,.31,'gild')
   }
  }
  a.finish()
 }
 room=-1
 theme(a:Batch,t:number,room:number,bio:number){
  const glow=colors[bio]??[0xff862b,0xff862b,0x55c8ff,0xb373ff,0x52f4bd,0xff4315][room]
  if(this.room!==room){
   this.room=room
   const set=obstacles(room)
   this.sky.color.setHex([0xdce6ff,0xdce6ff,0x91d6ff,0xd6a4ff,0x98dcca,0xffb693][room])
   this.blockers.forEach((b,i)=>{
    const x=mapX(set[i].x),z=mapZ(set[i].y)
    const delta=new T.Matrix4().makeTranslation(x-b.x,0,z-b.z)
    for(const part of b.parts){
     part.matrix.premultiply(delta)
     part.mesh.setMatrixAt(part.index,part.matrix)
     part.mesh.instanceMatrix.needsUpdate=true
    }
    b.x=x;b.z=z;b.cut=false
    const lamp=this.lamps[i]
    if(lamp){lamp.position.set(x,2.05,z);lamp.color.setHex(glow)}
   })
  }
  if(this.floor)this.floor.color.setHex([0xcacbd4,0x7db6a3,0xc17860,0x96d8ff,0xab91d4,0x956477][bio]??0xcacbd4)
  if(bio>=0)return glow
  if(room===2)for(const s of [-1,1])for(let j=-10;j<=10;j++){
   a.item('stone',0x485a75,v(s*3.9,.045,j*1.4),.55,.05,1.36)
   a.item('stone',glow,v(s*3.9,.08,j*1.4),.07,.025,.77,'lit')
  }
  if(room===3){
   for(let i=0;i<7;i++){
    const phi=i*2*PI/7
    a.link('rod',0x974ed9,v(4.46*sin(phi),.087,4.46*cos(phi)),v(4.46*sin(phi+6*PI/7),.087,4.46*cos(phi+6*PI/7)),.026,'lit')
   }
   a.ring(glow,0,.09,0,4.48,'lit')
   a.ring(glow,0,.09,0,1.13,'lit')
  }
  if(room===4)for(const s of [-1,1])for(let j=-3;j<=3;j++){
   const x=s*11.4,z=j*3.46
   a.item('stone',0x373739,v(x,.06,z),1.81,.12,2.91)
   a.item('stone',0xa48b6b,v(x,.133,z),1.61,.04,2.67,'gild')
   a.item('stone',0x2b3438,v(x,.159,z),1.46,.018,2.53)
   a.item('gem',glow,v(x,.192,z),.19,.044,.69,'lit')
  }
  if(room===5)for(let k=0;k<12;k++){
   const h=k*PI/6
   for(let i=0;i<7;i++){
    const j=h+.16*sin(i*3.6+k)/2
    const spot=(i:number,u:number)=>v((7.2+i)*sin(u),.059,(7.2+i)*cos(u))
    a.link('rod',glow,spot(i,j),spot(i+1,h+.08*sin((i+1)*3.6+k)),.035+.012*sin(i+t*2),'lit')
   }
  }
  return glow
 }
 // Lower foreground obstacles when they intersect the player's sight line.
 animate(a:Batch,t:number,camera:T.Camera,hero:T.Vector3,room=0,bio=-1){
  const glow=this.theme(a,t,room,bio)
  for(const b of this.blockers){
   const dx=b.x-hero.x,dz=b.z-hero.z
   const front=(dx+dz)*Math.SQRT1_2
   const cut=front>.2&&front<.76*b.height+.55&&Math.abs(dx-dz)<1.95
   if(cut===b.cut)continue
   b.cut=cut
   const scale=new T.Matrix4().makeScale(1,.55/b.height,1)
   for(const part of b.parts){
    part.mesh.setMatrixAt(part.index,cut?part.matrix.clone().premultiply(scale):part.matrix)
    part.mesh.instanceMatrix.needsUpdate=true
   }
  }
  for(let i=0;i<8;i++){
   const h=(i+.5)*PI/4,x=6.86*sin(h),z=6.86*cos(h)
   const pulse=.78+.35*sin(t*1.72+i)
   a.item('plane',0x9c430e,v(x,.112,z),pulse,pulse,1,'glow',camera.quaternion)
   for(let k=0;k<3&&a.take();k++){
    const life=(t*.32+k*.337+i*.715)%1,size=.024*(1-life)
    a.item('gem',0xffb55d,v(x+.19*sin(t+k),.13+life*1.08,z+.17*cos(k+t)),size,size*2,size,'lit')
   }
  }
  this.lamps.forEach((light,i)=>{
   const {x,z}=light.position
   if(this.blockers[i].cut){light.intensity=3;return}
   light.intensity=27+2.5*sin(t*13+i)+1.7*cos(t*18-i)
   for(let k=0;k<9;k++){
    const u=x+sin(k*4)*.31,w=z+cos(k*4)*.31
    const h=2.2+.34*cos(t*8+k)+.2*sin(t*17+k)+.27*sin(k)
    a.link('tip',k%3?glow:0xffefcf,v(u,1.44,w),v(u+.18*sin(k+t*5),h,w+.16*cos(t*6+k)),.22,'lit')
    const life=(k*.34+t*.62)%1
    if(a.take())a.item('gem',0xffb452,v(u+sin(t+k)*.37,1.77+life*1.9,w),.018,.066,.018,'lit')
   }
   a.item('plane',glow,v(x,1.89,z),3.6,3.6,1,'glow',camera.quaternion)
  })
 }
}