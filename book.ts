import {awards,capture,records,type Summary} from './records.ts'
import {levelFromXp} from './progression.ts'
import type {Hero,World} from './world.ts'
const esc=(x:any)=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const time=(ticks:number)=>ticks?(ticks/records.hz).toFixed(2)+' 秒':'—'
const cell=(label:string,value:any)=>'<div><small>'+label+'</small><b>'+esc(value)+'</b></div>'
function detail(d:Summary,kills:number){
 return '<p>'+esc(d.job)+'　·　'+(d.mode!=='endless'?(d.mode==='campaign'?'双章远征 · 第'+d.act+'章　':'第一章　')+esc(d.seed)+'　·　战斗 '+d.battles+' 间':'无尽试炼')+'</p><section class="metrics">'+cell('用时',time(d.ticks))+cell('击杀',kills)+cell('有效伤害',d.damage)+cell('实际治疗',d.healed)+cell('救援',d.rescues)+'</section><h4>法术组合</h4>'+d.kit.map(esc).join('　›　')+'<h4>穿戴装备</h4><div class="gearList">'+d.gear.map(s=>'<span>'+esc(s)+'</span>').join('')+'</div>'
}
export function book(tab:string,d:any){
 if(!d)return '<p>正在读取记录…</p>'
 const b=d.best
 if(tab==='成就')return '<h3>个人最佳</h3><section class="metrics">'+cell('第一章最快',time(b.story))+cell('双章最快',time(b.campaign))+cell('无尽生存',time(b.endless))+cell('单局击杀',+b.kills)+cell('单局伤害',+b.damage)+cell('单局治疗',+b.healed)+cell('单局救援',+b.rescues)+'</section><h3>荣誉徽章</h3>'+awards(b).map(([name,n,goal],i)=>'<div class="hrow"><span>'+(+n>=goal?'◆ ':'◇ ')+name+' · '+['通关','单局击杀','单局伤害','单局治疗','单局救援','无尽秒数'][i]+'</span><b>'+Math.min(+n||0,goal)+' / '+goal+'</b></div>').join('')+'<p>荣誉仅供展示，不增加属性。</p>'
 if(tab==='排行')return ['story','campaign','endless'].map(k=>'<h3>'+(k==='campaign'?'双章远征 · 最快通关':k==='story'?'第一章 · 最快通关':'无尽 · 最久生存')+'　TOP '+records.top+'</h3>'+(d[k].map((r:any,i:number)=>{const lv=levelFromXp(Number(r.xp||0));return '<div class="hrow"><span>'+String(i+1).padStart(2,'0')+'　'+esc(r.nick)+' <small>Lv.'+lv.level+' '+esc(lv.title)+'</small></span><b>'+time(r.ticks)+'　·　'+r.kills+' 击杀</b></div>'}).join('')||'<p>尚无有效成绩</p>')).join('')+'<small>每账号保留最佳成绩，同帧按击杀、结算先后排序。</small>'
 return '<h3>最近 '+records.recent+' 局 · 展开查看构筑</h3>'+(d.recent.map((r:any)=>'<details class="runCard"><summary>'+esc(r.hero)+'　'+(r.result==='won'?'通关':r.result==='lost'?'落败':'离开')+'　'+esc(new Date(r.ended).toLocaleString())+'</summary>'+(r.detail?detail(r.detail,r.kills)+(r.valid?'':'<p>本局不计入荣誉。</p>'):'旧版记录 · '+r.kills+' 击杀 / '+r.seconds+' 秒')+'</details>').join('')||'暂无记录')
}
const panel=document.createElement('dialog')
panel.id='finalReport'
document.body.append(panel)
export function report(w:World,p:Hero,leave:()=>void){
 if(panel.open)return
 panel.innerHTML='<small>ASH SANCTUM　 /　远征结算</small><h2>'+(w.stage==='won'?'圣堂已破':'远征结束')+'</h2>'+detail(capture(w,p),p.kills)+'<button>返回大厅</button>'
 panel.oncancel=e=>e.preventDefault()
 panel.querySelector('button')!.onclick=()=>{panel.close();leave()}
 panel.showModal()
}
export function hideReport(){panel.close()}
