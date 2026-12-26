export const roles=['mage','warrior','healer','control'] as const
export type Role=typeof roles[number]
export function roleOf(value:unknown):Role{
 return roles.find(r=>r===value)??'mage'
}
export interface SkillSpec{
 key:'Q'|'W'|'E'|'R'
 name:string
 cd:number
 mp:number
 detail:string
}
export const jobs={
 mage:{
  name:'法师',title:'灰烬法师',en:'EMBER MAGE',hp:100,color:'#ff9448',tint:0xff792d,cd:8,range:208,
  q:'烈焰新星',summary:'远程爆发',detail:'引爆周围烈焰，击退敌人并留下火场',
  attacks:['基础火球','三重火球','追踪火球','爆裂火球','三重追踪','三重追踪爆裂'],
  skills:[
   {key:'Q',name:'爆裂火球',cd:4.5,mp:14,detail:'发射高速爆裂火球，命中爆炸并留下火场'},
   {key:'W',name:'烈焰新星',cd:9,mp:18,detail:'引爆周围烈焰，击退敌人并生成环形火场'},
   {key:'E',name:'炽焰跃迁',cd:11,mp:20,detail:'化火瞬移至鼠标方向，引爆周围火场中的敌人'},
   {key:'R',name:'焚天陨星',cd:40,mp:35,detail:'大招 · 召唤巨型陨石砸落目标区域，高额爆发眩晕并铺开白焰焦土'}
  ] as SkillSpec[]
 },
 warrior:{
  name:'战士',title:'铸誓战士',en:'OATH GUARD',hp:160,color:'#ffd17b',tint:0xffbd58,cd:10,range:280,
  q:'守护战吼',summary:'近战承伤',detail:'嘲讽周围敌人，4 秒内自身减伤 75%',
  attacks:['裂地斩','旋风斩','破阵重击'],
  skills:[
   {key:'Q',name:'破阵冲锋',cd:6,mp:12,detail:'举盾冲锋击退沿途敌人并重击，命中精英/首领返还 30% 冷却'},
   {key:'W',name:'旋风斩',cd:7.5,mp:14,detail:'持续 2 秒高速旋转斩击，期间可自由移动并加速 15%'},
   {key:'E',name:'守护战吼',cd:11,mp:18,detail:'嘲讽周围敌人，4 秒内减伤 75% 并获得护盾与反击格挡'},
   {key:'R',name:'圣誓天降',cd:42,mp:35,detail:'大招 · 跃起砸向目标区域造成震撼击晕，留下 6 秒誓约领域庇护全队'}
  ] as SkillSpec[]
 },
 healer:{
  name:'治疗师',title:'曙光治疗师',en:'DAWN KEEPER',hp:110,color:'#78efbb',tint:0x62ffb9,cd:9,range:320,
  q:'圣光祈愿',summary:'续航护盾',detail:'为自己和周围队友各恢复 38 点生命',
  attacks:['圣光弹','光羽散射','引路星'],
  skills:[
   {key:'Q',name:'圣印光矛',cd:4.5,mp:12,detail:'穿透光矛标记敌人增伤，穿过队友时为其回复生命'},
   {key:'W',name:'圣光祈愿',cd:9,mp:18,detail:'立即治疗周围队友 40 点生命，溢出部分转化为护盾'},
   {key:'E',name:'晨曦加速阵',cd:12,mp:20,detail:'展开 4 秒圣光阵，阵内队友移速 +30%、获盾并回魔'},
   {key:'R',name:'黎明降临',cd:45,mp:40,detail:'大招 · 3 秒移动圣光雨，持续群疗、净化控制并赋予 1 次免疫致命伤害'}
  ] as SkillSpec[]
 },
 control:{
  name:'射手',title:'霜影射手',en:'FROST RANGER',hp:105,color:'#8bddff',tint:0x75dfff,cd:9,range:248,
  q:'霜影后跃',summary:'普攻连射',detail:'平 A 叠攻速、第 4 箭穿透，技能全为走 A 辅助',
  attacks:['霜影箭','霜刺散射','追魂冰晶'],
  skills:[
   {key:'Q',name:'疾风步',cd:7,mp:10,detail:'辅助 · 3.5 秒攻速 +45%、移速 +25%，重置普攻前摇'},
   {key:'W',name:'霜影后跃',cd:9,mp:12,detail:'辅助 · 反向后跳拉扯，原地留下冰环冻结贴脸敌人 1.2 秒'},
   {key:'E',name:'猎手印记',cd:10,mp:14,detail:'辅助 · 标记目标区域 5 秒，减速 40% 且普攻直击伤害 +25%'},
   {key:'R',name:'极影连射',cd:38,mp:30,detail:'大招 · 6 秒攻速 +65%、暴击 +20%，每次平 A 额外分裂 2 支追踪霜箭并吸取生命'}
  ] as SkillSpec[]
 }
}
export const slash=[
 {r:134,half:1.16,damage:39},
 {r:108,half:Math.PI,damage:26},
 {r:171,half:.56,damage:54}
]
export const tips={
 mage:['单发直击 · 第 3 发强化三重','扇形三发','自动追踪','爆炸并留火场','三发自动追踪','三发追踪并爆炸'],
 warrior:['向前横扫','环绕自身攻击','集中攻击前方窄长区域'],
 healer:['命中为附近伤者回血','三发散射','追踪最近的敌人'],
 control:['高攻速平 A · 叠层加速 · 第 4 发穿透','三发散射','追踪最近的敌人']
}
