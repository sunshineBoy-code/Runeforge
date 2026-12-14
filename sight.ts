import {winter} from './winter.ts'
import {feel} from './feel.ts'
import type {Point,World} from './world.ts'
import {exit,vault} from './terrain.ts'
import {obstacles} from './layout.ts'
const {min,max,floor}=Math
const radius=460,cell=10,columns=180,rows=130
export class Sight{
 range=radius
 seen=new Uint8Array(columns*rows)
 team:Point[]=[]
 reset(){this.seen.fill(0)}
 distanceSq(x:number,y:number){
  let nearest=Infinity
  for(let i=0;i<this.team.length;i++){
   const p=this.team[i],dx=p.x-x,dy=p.y-y
   nearest=min(nearest,dx*dx+dy*dy)
  }
  return nearest
 }
 visible(p:Point){return this.distanceSq(p.x,p.y)<=this.range*this.range}
 update(w:World){
  const radius=this.range=w.act===2&&w.room===2?winter.vision:460
  const heroes=Object.values(w.people)
  this.team=heroes.filter(p=>p.hp>0)
  if(!this.team.length)this.team=heroes
  for(const p of this.team){
   for(let y=max(0,floor((p.y-radius)/cell));y<min(rows,(p.y+radius)/cell);y++){
    const dy=p.y-(y+.5)*cell
    const dx=Math.sqrt(max(0,radius*radius-dy*dy))
    const lo=max(0,Math.round((p.x-dx)/cell)),hi=min(columns,Math.round((p.x+dx)/cell))
    this.seen.fill(1,y*columns+lo,y*columns+hi)
   }
  }
 }
 explored(x:number,y:number){
  return x>=0&&x<1800&&y>=0&&y<1300&&this.seen[floor(y/cell)*columns+floor(x/cell)]===1
 }
}
type Context=CanvasRenderingContext2D
export class Veil extends Sight{
 layer=document.createElement('canvas')
 ctx=this.layer.getContext('2d')!
 pixels=this.ctx.createImageData(192,108)
 map=false
 constructor(){
  super()
  this.layer.width=192;this.layer.height=108
 }
 cached=''
 refreshed=-Infinity
 reset(){super.reset();this.cached=''}
 // Ground projection is affine along each scanline for the fixed, level camera.
 paint(c:Context,getPoint:(x:number,y:number)=>Point,w:World,id:string){
  const {width,height}=c.canvas
  const {data}=this.pixels
  const now=performance.now(),a=getPoint(0,0),b=getPoint(width,height)
  const key=[width,height,a.x,a.y,b.x,b.y,...this.team.flatMap(p=>[p.x,p.y])].join(',')
  if(this.cached!==key||now-this.refreshed>=feel.fogRefresh){
  this.cached=key;this.refreshed=now
  const drift=now*.00042
  for(let j=0;j<108;j++){
   const y=(j+.5)*height/108,p=getPoint(0,y),q=getPoint(width,y)
   const dx=(q.x-p.x)/192,dy=(q.y-p.y)/192
   for(let i=0;i<192;i++){
    const x=p.x+(i+.5)*dx,z=p.y+(i+.5)*dy
    const r=Math.sqrt(this.distanceSq(x,z))
    const k=(j*192+i)*4
    if(r<270){data[k+3]=0;continue}
    const breeze=Math.sin(.024*x+.019*z+drift)+.65*Math.cos(.038*z-drift)
    const u=min(1,max(0,(r-270+breeze*14)/276)),v=u*u*(3-2*u)
    const memory=(this.explored(x,z)?2:0)+Number(this.explored(x-27,z))+Number(this.explored(x+27,z))+Number(this.explored(x,z-27))+Number(this.explored(x,z+27))
    data[k]=8+breeze*2;data[k+1]=10+breeze*2;data[k+2]=19+breeze*3
    data[k+3]=v*(224-memory*12)
   }
  }
  this.ctx.putImageData(this.pixels,0,0)
  }
  c.drawImage(this.layer,0,0,width,height)
  if(!this.map)return
  c.save()
  const scale=min(1.12,width/600,height/430)
  c.translate(width-20-180*scale,109);c.scale(scale,scale)
  c.fillStyle='#060509e8';c.fillRect(-4,-4,188,138)
  c.strokeStyle='#ad8051';c.lineWidth=1;c.strokeRect(-3,-3,186,136)
  const dot=(p:Point,size:number,color:string)=>{
   c.fillStyle=color;c.beginPath();c.arc(p.x/cell,p.y/cell,size,0,Math.PI*2);c.fill()
  }
  c.fillStyle='#413432'
  for(let j=0;j<rows;j++){
   let start=-1
   for(let i=0;i<=columns;i++){
    if(i<columns&&this.seen[j*columns+i]){if(start<0)start=i}
    else if(start>=0){c.fillRect(start,j,i-start,1);start=-1}
   }
  }
  c.beginPath();c.rect(0,0,180,130);c.clip()
  for(const p of this.team)dot(p,this.range/cell,'#e5bd8030')
  for(const p of obstacles(w))if(this.explored(p.x,p.y))dot(p,p.r/cell,p.torch?'#f4a045':'#110f14')
  if(w.terrain){
   dot(exit,2.5,'#ffc549')
   if(!w.terrain.objects[5].hp)dot(vault,2.7,'#6dffd5')
   for(const q of w.terrain.pads)if(!q.off&&this.visible(q))dot(q,2,'#da723f')
  }
  for(const p of w.mobs)if(this.visible(p))dot(p,1.9,'#ff6752')
  for(const [key,p] of Object.entries(w.people))if(p.hp)dot(p,3.2,key===id?'#fff1b2':'#7cdeff')
  c.restore()
 }
}