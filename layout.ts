import {environment as cfg} from './balance.ts'
import type {World,Point} from './world.ts'
export const unit=40
export const mapX=(x:number)=>(x-900)/unit
export const mapZ=(y:number)=>(y-650)/unit
export function relative(x:number,y:number){
 return {x:(x+y)*Math.SQRT1_2,y:(y-x)*Math.SQRT1_2}
}
export const posts=[
 [-8,0],[0,-8],[8,0],[0,8],
 [-11,6],[6,-11],[11,-6],[-6,11],
 [-14,-9],[14,9],[14,-9],[-14,9]
].map(([x,z],i)=>({x:900+unit*x,y:650+unit*z,r:i<4?24:33,torch:i<4}))
// Keep one immutable collision set per room, including independent multiplayer worlds.
const layouts=[posts,posts,...[
 [[-4,-5],[4,-5],[-4,5],[4,5],[-5,10],[5,10],[-5,-10],[5,-10],[-13,-4],[13,4],[13,-4],[-13,4]],
 [[-6,-6],[6,-6],[6,6],[-6,6],[0,-11],[11,0],[0,11],[-11,0],[-14,-10],[14,10],[14,-10],[-14,10]],
 [[-6,0],[6,0],[0,-10],[0,10],[-8,-6],[8,-6],[8,6],[-8,6],[-15,-4],[15,4],[15,-4],[-15,4]],
 [[-10,0],[0,-10],[10,0],[0,10],[-11,-8],[11,-8],[11,8],[-11,8],[-16,-11],[16,11],[16,-11],[-16,11]]
].map(set=>set.map(([x,z],i)=>({...posts[i],x:900+unit*x,y:650+unit*z})))]
export type Arena=number|Pick<World,'terrain'|'room'>
export function obstacles(room:Arena=0){
 if(typeof room==='number')return layouts[room]??posts
 const base=layouts[room.room]??posts
 return room.terrain?[...base,...room.terrain.objects.filter(x=>x.hp>0)]:base
}
export function clearPosts(p:Point,room:Arena=0){
 for(const q of obstacles(room)){
  const dx=p.x-q.x,dy=p.y-q.y
  if(Math.abs(dx)>50||Math.abs(dy)>50)continue
  const d=Math.hypot(dx,dy),r=q.r+cfg.avatar
  if(d<r){p.x=q.x+(d?dx/d:1)*r;p.y=q.y+(d?dy/d:0)*r}
 }
}
// Use the nearer tangent to guide clicks and pursuit around a pillar.
export function toward(p:Point,target:Point,room:Arena=0){
 const dx=target.x-p.x,dy=target.y-p.y,l=Math.hypot(dx,dy)||1
 const x=dx/l,y=dy/l
 for(const q of obstacles(room)){
  const u=q.x-p.x,v=q.y-p.y,r=q.r+16
  const ahead=u*x+v*y,side=u*y-v*x
  if(ahead<0||ahead>l||ahead>r+85||Math.abs(side)>r)continue
  const sign=side>=0?1:-1
  // Begin the tangent before contact, leaving space for acceleration.
  const angle=Math.atan2(v,u)+sign*Math.asin(Math.min(1,(r+3)/Math.hypot(u,v)))
  return {x:Math.cos(angle),y:Math.sin(angle)}
 }
 return {x,y}
}