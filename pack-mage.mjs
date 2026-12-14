// Optional reproducible import of the CC0 KayKit rig. Runtime uses public/ember.glb.
import {writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const sha='c89f19f6e707f6e07e4632a08876bd6d0172b082'
const res=await fetch('https://api.github.com/repos/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0/git/blobs/'+sha)
if(!res.ok)throw Error('HTTP '+res.status)
const b=Buffer.from((await res.json()).content,'base64')
if(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')!==sha)throw Error('checksum')
const size=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+size))
const binary=b.subarray(28+size)
const clips=['Idle','Running_A','Walking_A','Walking_Backwards','Running_Strafe_Left','Running_Strafe_Right','Hit_A','Dodge_Forward','Death_A','Spellcast_Shoot','Spellcast_Raise','Spellcasting']
g.animations=g.animations.filter(a=>clips.includes(a.name))
const views=[],accessors=[],meshes=[],blocks=[],index=new Map()
let end=0
function view(id){
 const src=g.bufferViews[id],offset=src.byteOffset||0
 blocks.push(binary.subarray(offset,offset+src.byteLength))
 views.push({...src,byteOffset:end})
 const pad=(4-src.byteLength%4)%4
 blocks.push(Buffer.alloc(pad))
 end+=src.byteLength+pad
 return views.length-1
}
function ref(id){
 if(!index.has(id)){
  const a=g.accessors[id]
  index.set(id,accessors.push({...a,bufferView:view(a.bufferView)})-1)
 }
 return index.get(id)
}
for(const n of g.nodes)if(n.mesh!==undefined){
 if(n.skin===undefined||n.name==='Mage_Head'){delete n.mesh;delete n.skin;continue}
 const m=g.meshes[n.mesh]
 for(const p of m.primitives){
  for(const k in p.attributes)p.attributes[k]=ref(p.attributes[k])
  p.indices=ref(p.indices)
 }
 n.mesh=meshes.push(m)-1
}
for(const s of g.skins)s.inverseBindMatrices=ref(s.inverseBindMatrices)
for(const a of g.animations){
 a.channels=a.channels.filter(ch=>!g.nodes[ch.target.node].name.includes('IK')&&!g.nodes[ch.target.node].name.includes('control-'))
 const old=a.samplers
 a.samplers=a.channels.map((ch,i)=>{
  const s=old[ch.sampler];ch.sampler=i
  return {...s,input:ref(s.input),output:ref(s.output)}
 })
}
for(const im of g.images)im.bufferView=view(im.bufferView)
Object.assign(g,{meshes,accessors,bufferViews:views,buffers:[{byteLength:end}]})
g.asset.copyright='Kay Lousberg / KayKit Adventurers 1.0, CC0-1.0. Adapted for Spell Assembly.'
const json=Buffer.from(JSON.stringify(g)),chunk=Buffer.alloc((json.length+3)&~3,32)
json.copy(chunk)
const words=(...ns)=>{const b=Buffer.alloc(ns.length*4);ns.forEach((n,i)=>b.writeUInt32LE(n,i*4));return b}
writeFileSync('public/ember.glb',Buffer.concat([words(0x46546c67,2,28+chunk.length+end,chunk.length,0x4e4f534a),chunk,words(end,0x004e4942),...blocks]))
console.log(g.animations.length,'clips',end,'bytes')