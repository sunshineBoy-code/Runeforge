export const controls:Record<string,string>={KeyW:'向上',KeyS:'向下',KeyA:'向左',KeyD:'向右',Space:'闪避',KeyQ:'职业技能',KeyE:'施法',KeyR:'救援',KeyG:'标记',KeyF:'交互',KeyC:'装备',KeyB:'拼装',KeyM:'地图'}
export const options={storage:'spell-options-083',max:100,quality:['auto','full','mid','low'],particles:[1,.65,.35]}
export const defaults={master:72,music:38,effects:80,muted:false,quality:'auto',particles:0,fps:false,feedback:true,bindings:Object.fromEntries(Object.keys(controls).map(k=>[k,k]))}
export function parsePrefs(raw:string){
 const p=structuredClone(defaults)
 try{
  const v=JSON.parse(raw)
  for(const k of ['master','music','effects'] as const)if(Number.isFinite(v[k]))p[k]=Math.max(0,Math.min(options.max,Math.round(v[k])))
  for(const k of ['muted','fps','feedback'] as const)if(typeof v[k]==='boolean')p[k]=v[k]
  if(options.quality.includes(v.quality))p.quality=v.quality
  if(Number.isInteger(v.particles)&&options.particles[v.particles])p.particles=v.particles
  const keys=Object.keys(controls).map(k=>v.bindings?.[k])
  if(keys.every(x=>typeof x==='string'&&allowed(x))&&new Set(keys).size===keys.length)Object.keys(controls).forEach((k,i)=>p.bindings[k]=keys[i])
 }catch{}
 return p
}
export function allowed(code:string){return /^(Key[A-Z]|Space)$/.test(code)}
function load(){try{return parsePrefs(localStorage.getItem(options.storage)||'{}')}catch{return parsePrefs('{}')}}
export const prefs=load()
let prefsListener:((raw:string)=>void)|undefined
export function onPrefsSaved(fn:(raw:string)=>void){prefsListener=fn}
export function serializePrefs(){return JSON.stringify(prefs)}
export function applyPrefs(raw:string){
 const next=parsePrefs(raw)
 Object.assign(prefs,next,{bindings:{...next.bindings}})
 try{localStorage.setItem(options.storage,JSON.stringify(prefs))}catch{}
}
export function savePrefs(){
 const raw=JSON.stringify(prefs)
 prefsListener?.(raw)
 try{localStorage.setItem(options.storage,raw);return true}catch{return false}
}
export const displayKey=(key:string)=>prefs.bindings[key]?.replace('Key','').replace('Space','空格')||key
export function action(code:string){return Object.keys(controls).find(k=>prefs.bindings[k]===code)??(allowed(code)?'':code)}
export function budget(n:number){return Math.floor(n*options.particles[prefs.particles])}
