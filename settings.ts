import {prefs,controls,displayKey,allowed,defaults,savePrefs,options} from './preferences.ts'
import {unlock,clickTone,mix,chime} from './sound.ts'
import './settings.css'
export function settings(reset:()=>void,apply:()=>void){
 const box=document.createElement('dialog')
 box.id='preferences'
 document.body.append(box)
 const $=(s:string)=>document.querySelector<HTMLElement>(s)!
 const trigger=$('#settings')
 const guide=Array.from(document.querySelectorAll('dialog dl dd, #equipment, #prepare, #formulaBar b,#power b')).filter(e=>!e.children.length).map(el=>({el,text:el.textContent||''}))
 const sliders={master:'主音量',music:'背景音乐',effects:'游戏音效'}
 let waiting=''
 function update(){
  apply();mix()
  $('#audio').classList.toggle('off',prefs.muted)
  $('#audio').title=prefs.muted?'开启声音':'静音'
  for(const {el,text} of guide)el.textContent=text.replace(/\b[WASDQERFGCBM]\b|空格/g,c=>displayKey(c==='空格'?'Space':'Key'+c))
 }
 function commit(){
  update()
  const ok=savePrefs()
  if(box.open)$('#prefNote').textContent=ok?'已自动保存在此浏览器 · 联机战斗不会暂停':'浏览器存储不可用，仅本次生效'
 }
 function draw(){
  waiting=''
  box.innerHTML='<header><div><small>ASH SANCTUM　 /　OPTIONS</small><h2>游戏设置</h2></div><button id="prefClose">关闭 Esc</button></header><div class="prefGrid"><section><h3>声音</h3>'+
  Object.entries(sliders).map(([k,label])=>'<label>'+label+'<input type="range" id="vol'+k+'" min="0" max="'+options.max+'" value="'+prefs[k as keyof typeof sliders]+'"><output>'+prefs[k as keyof typeof sliders]+'%</output></label>').join('')+
  '<label>全部静音<input type="checkbox" id="pmute"></label><h3>操作与画面</h3><label>操作模式<select id="pcontrol"><option value="moba">MOBA（右键移动 + QWER 技能）</option><option value="wasd">动作（WASD 移动 + 1234 技能）</option></select></label><label>3D 分辨率<select id="pquality"><option value="auto">自动</option><option value="full">高 · 100%</option><option value="mid">中 · 85%</option><option value="low">低 · 70%</option></select></label><label>装饰粒子<select id="particles"><option value="0">丰富</option><option value="1">适中</option><option value="2">精简</option></select></label><label>显示帧率<input type="checkbox" id="pfps"></label><label>命中标记与连击<input type="checkbox" id="pfeedback"></label></section><section><h3>快捷键（MOBA 模式）</h3><div class="bindGrid">'+
  Object.entries(controls).map(([id,name])=>'<button data-bind="'+id+'">'+name+'<b>'+displayKey(id)+'</b></button>').join('')+
  '</div><p id="bindNote">点击操作后按字母或空格，重复键自动互换。</p></section></div><footer class="prefFoot"><span id="prefNote">此设备自动保存 · 联机战斗不会暂停</span><button id="prefReset">恢复默认</button></footer>'
  for(const k of Object.keys(sliders) as (keyof typeof sliders)[]){
   const input=$('#vol'+k) as HTMLInputElement
   input.oninput=()=>{prefs[k]=Number(input.value);input.nextElementSibling!.textContent=input.value+'%';commit()}
   input.onchange=()=>{if(k!=='music')chime()}
  }
  for(const k of ['fps','feedback','muted'] as const){
   const input=$(k==='muted'?'#pmute':'#p'+k) as HTMLInputElement
   input.checked=prefs[k];input.onchange=()=>{prefs[k]=input.checked;commit()}
  }
  const q=$('#pquality') as HTMLSelectElement,n=$('#particles') as HTMLSelectElement,cm=$('#pcontrol') as HTMLSelectElement
  q.value=prefs.quality;n.value=String(prefs.particles);cm.value=prefs.controlMode
  q.onchange=()=>{prefs.quality=q.value;commit()}
  n.onchange=()=>{prefs.particles=Number(n.value);commit()}
  cm.onchange=()=>{prefs.controlMode=cm.value==='wasd'?'wasd':'moba';commit()}
  $('#prefClose').onclick=()=>box.close()
  $('#prefReset').onclick=()=>{Object.assign(prefs,structuredClone(defaults));draw();commit()}
  for(const b of box.querySelectorAll<HTMLButtonElement>('[data-bind]'))b.onclick=()=>{
   waiting=b.dataset.bind!
   for(const el of box.querySelectorAll('[data-bind]'))el.classList.toggle('capture',el===b)
   $('#bindNote').textContent='为「'+controls[waiting]+'」按下新键，Esc 取消'
  }
 }
 box.onkeydown=e=>{
  e.stopPropagation()
  if(!waiting)return
  e.preventDefault()
  if(e.code==='Escape'){draw();return}
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||!allowed(e.code)){$('#bindNote').textContent='可用 A–Z 或空格，Esc 取消';return}
  const other=Object.keys(controls).find(k=>prefs.bindings[k]===e.code)
  if(other)prefs.bindings[other]=prefs.bindings[waiting]
  prefs.bindings[waiting]=e.code
  draw();commit()
 }
 box.onkeyup=e=>e.stopPropagation()
 box.onclose=()=>{waiting='';trigger.blur()}
 trigger.onclick=()=>{reset();draw();box.showModal()}
 document.addEventListener('click',e=>{if((e.target as Element).closest('button')){unlock();clickTone()}},true)
 document.addEventListener('keydown',e=>{if(!e.repeat)unlock()},{once:true})
 update()
}
