// Percentages are percentage points. One shared source for simulation and UI.
export const limits=Object.freeze({crit:60,cdr:35,move:30,armor:40,depth:1,endlessSlots:30,guard:80,ward:30,totalWard:80,resist:50,splash:35,targets:3})
export const baseCrit=18
export const slots=['武器','头盔','护甲','手套','鞋子','饰品']
export const sets=['炽焰法师','不灭壁垒','晨曦圣徒','极寒领主','永冬之誓','碎冰猎手','霜灵使者']
export const frostNames=[
 ['雪刃','冰原盔','霜皮甲','雪纹手套','踏雪靴','寒玉坠'],
 ['寒潮杖','凝露冠','冰泉甲','霜流护手','雾凇靴','蓝冰戒'],
 ['霜魂锋','极夜冠','冰川铠','寒月手套','冬灵靴','霜语坠'],
 ['碎冰者','霜骨王冠','永冬法袍','极寒之心','寒星之靴','深渊之戒']
]
export const frostLegend=['对冻结目标追加 20%','冻结回蓝 8','寒冷抵抗 +25%','生命低于 30% 获得 20 盾','闪避留下减速冰径','直击击杀释放冰晶冲击']
export const iceRunes=['寒霜 · 直击减速并积寒冻结','碎冰 · 对冻结追加 10%','冰晶 · 命中追击','冰环 · 命中范围减速','冰盾 · Q 获得 8 盾','冰脉 · 冻结回蓝 5','霜爆 · 直击击杀爆炸','极寒 · 普通冻结 +9 帧']
export const iceJobs={mage:'冰火融合 · 火击寒冷敌人爆裂',warrior:'冰甲反击 · 格挡冰环',healer:'冰霜庇护 · 有效治疗附加 6 盾',control:'冰封领域 · 冻结 +6 帧'}
export const iceCfg={slots:2,proc:30,heart:450,trail:60,radius:145,slow:36,shieldTime:120,chillHits:3}
export const perks=[
 ['火球、烈焰直击及灼烧 +10%','灼烧击杀对附近敌人造成 18 伤害'],
 ['生命上限 +20','成功格挡获得 12 点护盾，持续 4 秒'],
 ['治疗 +10%','溢出治疗的 40% 转为护盾'],
 ['冰枪、寒霜直击 +10%','冻结或施加霜印时冲击附近敌人，造成 14 伤害'],
 ['寒冷抵抗 +15%','冻结获得 8 盾'],['对冻结伤害 +10%','破冰冲击'],['回蓝速度 +15%','Q 施放追踪冰晶']
]
export const legends=[
 ['雷鸣','直击暴击时对另一目标造成 18 伤害'],
 ['星井','释放 Q 恢复 10 魔力'],
 ['守夜','释放 Q 获得 12 点护盾，持续 4 秒'],
 ['炙印','直击暴击对原目标追加 9 伤害'],
 ['踏浪','闪避起点冲击，造成 12 伤害'],
 ['余烬之心','E 引爆留下 2 秒火场，每半秒 5 伤害']
]
export const labels={power:'直击',mana:'最大魔力',hp:'最大生命',crit:'暴击率',move:'移速',element:'火冰直击',cdr:'冷却缩减',armor:'装备减伤',attack:'攻速',heal:'治疗',dash:'闪避冷却缩减'}
export type Stat=keyof typeof labels
export const main:Stat[]=['power','mana','hp','crit','move','element']
export const values:Record<Stat,number[]>={
 power:[4,6,8,10],mana:[6,10,14,18],hp:[8,12,16,20],crit:[4,6,8,10],move:[4,6,8,10],element:[5,8,11,14],
 cdr:[0,4,6,8],armor:[0,4,6,8],attack:[0,6,10,14],heal:[0,5,8,10],dash:[0,5,8,10]
}
export const resale=[1,2,3,5]

export const expedition=Object.freeze({
 minNodes:12,maxNodes:18,minSteps:7,maxSteps:10,maxElite:2,minCamp:1,minShop:1,
 seedChars:32,party:4,votes:1,perProduct:1,healthFloor:1,perFight:6,bonusWaves:2,
 campHeal:40,revive:40,shopItem:6,shopPotion:4,potionHeal:30,shopRune:4,
 sacrifice:[20,35],eventCoins:9,jackpot:35,treasureGold:6,secretGold:8,
 packs:[5,6,6,5,5],packPerAlly:2.55,enemyBase:1.61,bossHp:7480,partyBoss:62,partyMob:15,partyElite:55
})

export const environment=Object.freeze({
 hz:30,warning:36,minWarning:30,hitGap:30,maxPercent:10,safe:155,avatar:14,
 chain:1,arcTargets:3,arcDamage:16,arcRange:185,arcCooldown:60,
 cycle:168,stagger:24,flash:12,trapRadius:68,trapCount:5,trapDamage:[7,9,10,8],
 useRange:92,propCount:7,fragLife:18,particles:96,combatParticles:420,fragments:36,perBreak:9,
 torches:4,lights:10,fireLights:4,meshPlanes:1200,meshOther:3200,
 treasure:3,secret:6,iceAccel:16,iceBrake:10,manaPerSec:10,revivals:2,
 grid:25,tries:8
})

// Simulation values in ticks. Presentation timings in milliseconds.
export const checkpoint=Object.freeze({schema:1,intervalMs:5000,retentionHours:24,regroupMs:10000})
export const squad=Object.freeze({
 reserveSeconds:90,rescueRange:100,rescueTicks:90,revives:1,lifePercent:35,
 invincible:60,signalTicks:120,signalCooldown:60
})
export const foes=Object.freeze({
 melee:3,traits:2,drain:2,move:25,warning:24,bossWarning:36,bossDamage:35,
 control:45,protection:60,fullProtection:90,freeze:12,thaw:120,
 summons:8,exposure:150,vulnerability:25,breakEvery:2,lock:60,
 memory:180,healWeight:.65,distanceWeight:.32,flank:85,guardRange:270,
 escort:58,restore:18,restoreRange:260,restoreCD:150,
 rageAt:.5,rageSpeed:20,rageDamage:1.2,swift:25,barrier:12,element:5,
 bossBase:90,bossSpeed:25,phase2:.66,phase3:.33,period:[0,138,110,91],
 minionsPerHero:2,packLimit:32,callLimit:2
})
export const feel=Object.freeze({
 queue:3, tap:4, qPose:13, ePose:10, hit:130, critical:210, combo:1500,
 heartbeat:500, shakeGap:165, ambient:94, fogRefresh:50,
 scales:Object.freeze([1,.85,.7]), sample:1000, slow:25, fast:18, down:2, up:4
})
