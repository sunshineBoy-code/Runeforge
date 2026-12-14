export const roles=['mage','warrior','healer','control'] as const
export type Role=typeof roles[number]
export function roleOf(value:unknown):Role{
 return roles.find(r=>r===value)??'mage'
}
export const jobs={
 mage:{name:'法师',title:'灰烬法师',en:'EMBER MAGE',hp:100,color:'#ff9448',tint:0xff792d,cd:8,range:208,q:'烈焰新星',summary:'远程爆发',detail:'引爆周围烈焰，击退敌人并留下火场',attacks:['基础火球','三重火球','追踪火球','爆裂火球','三重追踪','三重追踪爆裂']},
 warrior:{name:'战士',title:'铸誓战士',en:'OATH GUARD',hp:160,color:'#ffd17b',tint:0xffbd58,cd:10,range:280,q:'守护战吼',summary:'近战承伤',detail:'嘲讽周围敌人，4 秒内自身减伤 75%',attacks:['裂地斩','旋风斩','破阵重击']},
 healer:{name:'治疗师',title:'曙光治疗师',en:'DAWN KEEPER',hp:110,color:'#78efbb',tint:0x62ffb9,cd:9,range:320,q:'圣光祈愿',summary:'命中回血',detail:'为自己和周围队友各恢复 38 点生命',attacks:['圣光弹','光羽散射','引路星']},
 control:{name:'控制师',title:'霜环控制师',en:'FROST BINDER',hp:105,color:'#8bddff',tint:0x75dfff,cd:9,range:248,q:'极寒禁锢',summary:'远程减速',detail:'打断周围敌人，冻结最多 1.5 秒并使其易伤',attacks:['寒冰箭','霜刺散射','追魂冰晶']}
}
export const slash=[
 {r:134,half:1.16,damage:39},
 {r:108,half:Math.PI,damage:26},
 {r:171,half:.56,damage:54}
]
export const tips={
 mage:['单发直击','扇形三发','自动追踪','爆炸并留火场','三发自动追踪','三发追踪并爆炸'],
 warrior:['向前横扫','环绕自身攻击','集中攻击前方窄长区域'],
 healer:['命中为附近伤者回血','三发散射','追踪最近的敌人'],
 control:['命中减速 45%','三发散射','追踪最近的敌人']
}