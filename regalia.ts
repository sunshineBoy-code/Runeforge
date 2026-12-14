import {jobs,type Role} from './roles.ts'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const {sin,cos,PI,abs}=Math
const gold=0xcd9446,ink=0x211b24,steel=0x4b4852,leather=0x492d26
const fabricColors={mage:0x951729,warrior:0x42475d,healer:0x128471,control:0x204d9f}
const silk=new T.MeshStandardMaterial({vertexColors:true,roughness:.91,side:T.DoubleSide})
const metal=new T.MeshStandardMaterial({vertexColors:true,metalness:.53,roughness:.32,side:T.DoubleSide})
const hot=new T.MeshBasicMaterial({vertexColors:true})
const kit=new Map<Role,T.Group>()
// Turn an elliptical cross section with hand-set widths, depths and offsets.
function shell(rows:number[][],crease=0){
 const a:number[]=[],idx:number[]=[]
 const n=32
 rows.forEach(([y,w,d,z=0],i)=>{
  for(let j=0;j<n;j++){
   const u=2*PI*j/n,m=1+crease*sin(8*u)
   a.push(w*sin(u)*m,y,z+d*cos(u)*m)
   const k=i*n+j,l=i*n+(j+1)%n
   if(i)idx.push(k-n,l-n,k,l-n,l,k)
  }
 })
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(a,3));g.setIndex(idx);g.computeVertexNormals()
 return g
}
class Parts{
 bins=new Map<T.Material,T.BufferGeometry[]>()
 add(geo:T.BufferGeometry,col:number,mat:T.Material=metal){
  const g=geo.index?geo.toNonIndexed():geo
  g.deleteAttribute('uv')
  const c=new T.Color(col),buff=new Float32Array(g.attributes.position.count*3)
  for(let i=0;i<buff.length;i+=3)c.toArray(buff,i)
  g.setAttribute('color',new T.BufferAttribute(buff,3))
  if(!this.bins.has(mat))this.bins.set(mat,[])
  this.bins.get(mat)!.push(g)
 }
 wire(points:number[][],r=.008,color=gold){
  const curve=new T.CatmullRomCurve3(points.map(([x,y,z])=>v(x,y,z)))
  this.add(new T.TubeGeometry(curve,Math.max(points.length*3,10),r,5,false),color)
 }
 gem(x:number,y:number,z:number,w:number,h:number,color:number,mat:T.Material=metal){
  this.add(new T.OctahedronGeometry(1).scale(w,h,w).translate(x,y,z),color,mat)
 }
 finish(name:string){
  const group=new T.Group();group.name=name
  for(const [mat,gs] of this.bins){
   const m=new T.Mesh(mergeGeometries(gs),mat)
   m.castShadow=mat!==hot;m.receiveShadow=true;group.add(m)
   gs.forEach(g=>g.dispose())
  }
  return group
 }
}
function make(index:Role){
 const red=fabricColors[index],head=new Parts(),chest=new Parts()
 let staff=new Parts()
 const accent=jobs[index].tint
 head.add(shell([[-.07,.305,.302],[.07,.29,.305],[.26,.248,.255],[.42,.225,.234],[.51,.143,.155,-.048],[.575,.06,.1,-.108],[.59,0,0,-.19]],.047),red,silk)
 head.add(shell([[-.042,.163,.07,.23],[.122,.215,.09,.25],[.293,.187,.066,.241],[.418,.012,.016,.239]]),0x0d0a11,silk)
 for(const s of [-1,1]){
  const arch=[[0,.436,.24],[.121*s,.36,.271],[.208*s,.283,.248],[.218*s,.12,.243],[.204*s,.012,.257],[.125*s,-.055,.306]]
  head.wire(arch,.026,ink);head.wire(arch.map(([x,y,z])=>[x,y,z+.023]),.011)
  head.wire([[0,.455,.22],[.194*s,.304,.198],[.269*s,.126,.118],[.282*s,.048,.067]],.008)
  head.add(new T.SphereGeometry(1,10,8).scale(.043,.013,.02).rotateZ(.27*s).translate(s*.079,.214,.331),accent,hot)
  head.wire([[0,.237,.34],[s*.08,.251,.334],[s*.17,.298,.29]],.014,steel)
  head.wire([[0,.032,.326],[s*.09,.102,.325],[s*.166,.16,.3]],.009,0x76523c)
  head.wire([[0,.584,-.106],[s*.135,.447,-.21],[s*.177,.257,-.19],[s*.257,.022,-.168]],.009)
  // Segmented, overlapping metal pauldrons.
  for(let j=0;j<3;j++){
   const x=s*(.39-.037*j),y=.042+j*.084
   const q=.228-.02*j
   const piece=shell([[0,q,.236],[.06,q*.94,.22],[.146,.11,.125],[.157,0,0]])
   chest.add(piece.rotateZ(-s*.24).translate(x,y,0),j===2?steel:ink)
   chest.add(shell([[0,q+.004,.238],[.017,q+.004,.238]]).rotateZ(-s*.24).translate(x,y,0),gold)
  }
  chest.gem(s*.39,.31,0,.048,.123,gold)
  chest.gem(s*.514,.208,.008,.033,.084,gold)
  chest.wire([[s*.32,.16,.223],[s*.194,.077,.324],[0,-.084,.387]],.016)
  chest.wire([[s*.32,.122,.226],[s*.2,-.015,.305],[0,-.123,.378]],.011)
  chest.wire([[s*.31,.116,-.19],[s*.238,.054,-.357],[0,-.136,-.396]],.013)
  staff.wire([[0,.63,0],[s*.103,.784,0],[s*.168,.92,0],[s*.109,1.087,0],[0,1.186,0]],.022)
  staff.wire([[0,.72,0],[s*.187,.779,0],[s*.217,.931,0],[s*.244,1.07,0]],.012)
  staff.gem(s*.216,.924,0,.029,.073,gold)
 }
 head.gem(0,.431,.257,.038,.081,gold)
 head.gem(0,.432,.28,.022,.043,accent,hot)
 chest.add(shell([[.085,.372,.381],[.148,.425,.391],[.251,.38,.375],[.314,.26,.279]],.05),red,silk)
 chest.gem(0,.076,.404,.095,.163,gold)
 chest.gem(0,.09,.459,.048,.099,accent,hot)
 chest.gem(0,.021,-.421,.107,.151,gold)
 chest.add(shell([[-.35,.384,.34],[-.29,.37,.35],[-.226,.351,.326]]),leather,silk)
 for(const y of [-.35,-.23])chest.add(shell([[y,.385,.353],[y+.017,.386,.354]]),gold)
 chest.gem(0,-.28,.347,.094,.1,gold)
 staff.add(shell([[-.796,0,0],[-.74,.029,.029],[.31,.024,.024],[.63,.046,.046],[.74,.017,.017]]),leather,silk)
 for(const y of [-.747,-.694,-.16,-.12,.12,.19,.46,.527,.59,.62,.69]){
  staff.add(new T.CylinderGeometry(.048,.041,.034,12).translate(0,y,0),gold)
 }
 staff.gem(0,.917,0,.08,.171,accent,hot)
 staff.gem(0,1.188,0,.035,.094,gold)
 staff.gem(0,-.785,0,.038,.111,gold)
 const set=new T.Group()
 if(index==='mage'){
  for(const side of [-1,1]){
   head.wire([[side*.22,.22,.04],[side*.38,.38,-.11],[side*.43,.59,-.24],[side*.36,.71,-.26]],.036)
   head.gem(side*.36,.71,-.26,.034,.084,accent,hot)
   chest.add(new T.OctahedronGeometry(1).scale(.094,.22,.1).rotateZ(-side*.73).translate(side*.485,.29,0),0xc25526)
  }
 }else if(index==='warrior'){
  for(const side of [-1,1]){
   for(let j=0;j<3;j++){
    const pl=shell([[0,.19,.24],[.055,.199,.26],[.172,.138,.168],[.213,0,0]])
    chest.add(pl.rotateZ(-side*.4).translate(side*(.56-.05*j),.036+.098*j,0),j===2?gold:steel)
   }
  }
  head.add(new T.OctahedronGeometry(1).scale(.074,.219,.339).rotateX(-.36).translate(0,.6,-.09),0xa62d29,silk)
  staff=new Parts()
  const blade=new Parts()
  const silver=0xc8ced8
  head.add(shell([[.291,.298,.306],[.354,.268,.286],[.482,.22,.213],[.596,.125,.162],[.65,0,0]]),steel)
  head.wire([[0,.302,.337],[0,.572,.156],[0,.663,0],[0,.56,-.19]],.038)
  head.add(shell([[-.044,.218,.101,.216],[.12,.244,.105,.24],[.17,.23,.078,.258]]),steel)
  for(const s of [-1,1]){
   head.wire([[s*.22,.28,.04],[s*.348,.356,-.025],[s*.451,.56,-.11]],.059)
   head.wire([[0,.276,.345],[s*.14,.305,.332],[s*.274,.369,.07]],.027)
   head.wire([[s*.059,.03,.327],[s*.068,.139,.354]],.014,ink)
   chest.add(new T.OctahedronGeometry(.236).scale(1,.88,1.26).translate(s*.463,.174,0),steel)
   blade.wire([[0,.174,0],[s*.157,.146,0],[s*.21,.219,0]],.029)
  }
  staff.add(new T.CylinderGeometry(.454,.454,.085,12).rotateX(Math.PI/2).translate(0,0,.109),gold)
  staff.add(new T.CylinderGeometry(.404,.404,.097,12).rotateX(Math.PI/2).translate(0,0,.125),steel)
  staff.add(new T.TorusGeometry(.319,.015,6,24).translate(0,0,.187),gold)
  staff.gem(0,0,.209,.155,.306,gold);staff.gem(0,0,.281,.084,.163,accent,hot)
  for(let i=0;i<8;i++)staff.gem(.37*sin(i*PI/4),.37*cos(i*PI/4),.171,.024,.023,gold)
  blade.add(new T.CylinderGeometry(.037,.033,.46,8),leather)
  blade.add(shell([[.155,.059,.036],[.285,.099,.046],[.916,.073,.035],[1.17,.001,.001]]),silver)
  blade.wire([[0,.21,.048],[0,.48,.05],[0,.9,.039]],.012,accent)
  blade.gem(0,-.241,0,.06,.078,gold)
  set.add(blade.finish('Blade'))
 }else if(index==='healer'){
  for(const s of [-1,1])for(let j=0;j<5;j++){
   const tip=new T.OctahedronGeometry(1).scale(.077,.343-.035*j,.06).rotateZ(-s*(.47+j*.17))
   chest.add(tip.translate(s*(.47+j*.038),.34-.094*j,-.32),j%2?0xe1bf80:0xfff3d3)
  }
  head.add(new T.TorusGeometry(.34,.025,6,36).rotateX(PI/2).translate(0,.667,0),0xffe49a,hot)
  head.add(new T.TorusGeometry(.287,.012,6,36).rotateX(PI/2).translate(0,.666,0),gold)
  for(const s of [-1,1])for(let i=0;i<3;i++){
   chest.add(new T.OctahedronGeometry(1).scale(.085,.237,.108).rotateZ(-s*.73).translate(s*(.444+i*.06),.22-i*.075,-.062*i),0xffead2)
   head.add(new T.OctahedronGeometry(1).scale(.052,.134,.044).rotateZ(-s*.49).translate(s*(.245+i*.041),.346-i*.069,.049),0xffefc4)
  }
  staff.add(new T.TorusGeometry(.262,.022,6,32).translate(0,.913,0),gold)
  staff.add(new T.BoxGeometry(.36,.043,.046).translate(0,.926,.039),accent,hot)
 }else if(index==='control'){
  for(const s of [-1,1])for(let j=0;j<3;j++){
   chest.add(new T.OctahedronGeometry(1).scale(.086,.359-.048*j,.079).rotateZ(-s*(.57+j*.28)).translate(s*(.45+j*.057),.27-.061*j,-.184),j===1?0xa7f4ff:0x3b87c8)
  }
  for(let i=-2;i<=2;i++){
   const h=.266-.046*abs(i)
   head.add(new T.OctahedronGeometry(1).scale(.077,h,.068).rotateZ(-i*.32).translate(i*.126,.459-.038*abs(i),.166),0x73beef)
   head.gem(i*.126,.434-.038*abs(i),.231,.026,.087,accent,hot)
  }
  for(const s of [-1,1]){
   staff.gem(s*.255,.99,0,.052,.227,accent,hot)
   chest.add(new T.OctahedronGeometry(1).scale(.12,.28,.119).rotateZ(-s*.61).translate(s*.493,.222,0),0x65b7ea)
  }
 }
 set.add(head.finish('Cowl'),chest.finish('Mantle'),staff.finish('Scepter'))
 return set
}
const nx=24,ny=20
function cloth(index:Role){
 const g=new T.PlaneGeometry(1,1,nx,ny)
 const colors=[]
 for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
  const edge=Math.min(i,nx-i)
  const trim=edge===1||j===ny-1||j===ny-3&&edge%4===0||Math.abs(i-12)+Math.abs(j-7)===4
  const c=new T.Color(trim?gold:fabricColors[index]).multiplyScalar(.86+.18*cos(i*1.18))
  colors.push(c.r,c.g,c.b)
 }
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 const m=new T.Mesh(g,silk);m.name='Cloak';m.frustumCulled=false;m.castShadow=m.receiveShadow=true
 return m
}
export function equip(rig:T.Object3D,index:Role){
 if(!kit.has(index))kit.set(index,make(index))
 const set=kit.get(index)!.clone(),cape=cloth(index)
 const bone=(name:string)=>rig.getObjectByName(name)!
 const staff=set.getObjectByName('Scepter')!
 bone('head').add(set.getObjectByName('Cowl')!)
 bone('chest').add(set.getObjectByName('Mantle')!,cape)
 bone('handslotl').add(staff)
 for(const part of staff.children)part.position.y=.105
 const hand=bone('handslotr')
 const blade=set.getObjectByName('Blade')
 if(blade)hand.add(blade)
 const q=new T.Quaternion(),facing=new T.Quaternion(),axis=v(1,0,0)
 let wind=0
 return {
  hand,
  dispose(){cape.geometry.dispose()},
  pose(t:number,speed:number,sway:number,cast:number,down:number,dt:number,fire:number){
   const mesh=cape.geometry,arr=mesh.attributes.position
   wind+=(speed-wind)*(1-Math.exp(-dt*7))
   for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    const u=i/nx*2-1,b=j/ny
    const lift=wind*.34+down*.51
    const ripple=.046*sin(t*6+u*4-b*5)*b+.028*sin(6*PI*u+.5*b)
    arr.setXYZ(j*(nx+1)+i,u*(.31+b*.16)+sway*b*b*.21,
      .204-b*(1.025-lift)+b*b*(.082*abs(u)+.032*sin(u*13+t*3)),
      -.349+.112*u*u-.107*b-b*b*(.57*wind+.18*down)+ripple)
   }
   arr.needsUpdate=true;mesh.computeVertexNormals()
   staff.parent!.getWorldQuaternion(q)
   rig.getWorldQuaternion(facing)
   staff.quaternion.copy(q.invert()).multiply(facing).multiply(q.setFromAxisAngle(axis,.18+speed*.42+.14*cast+down*1.13))
   if(blade){
    staff.quaternion.copy(staff.parent!.getWorldQuaternion(q).invert()).multiply(facing)
    const phase=fire?1-fire/10:0
    blade.quaternion.copy(hand.getWorldQuaternion(q).invert()).multiply(facing)
      .multiply(new T.Quaternion().setFromEuler(new T.Euler(.42+1.12*sin(phase*PI),0,.5-1.34*sin(phase*PI*2))))
   }
   staff.scale.setScalar(1-.52*down)
  }
 }
}