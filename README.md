<div align="center">

# 符文铸师 · Runeforge

**基于 Three.js 与 Socket.IO 的 3D 多人协作 Roguelike 动作战斗游戏**

[![Version](https://img.shields.io/badge/version-0.9.1-orange.svg)](#)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL2-black?logo=threedotjs)](https://threejs.org/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-30Hz%20Sync-010101?logo=socket.io)](https://socket.io/)
[![MySQL](https://img.shields.io/badge/MySQL-8.4-4479A1?logo=mysql&logoColor=white)](https://www.mysql.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[核心特色](#-核心特色) · [快速开始](#-快速开始) · [职业与玩法](#-职业与玩法) · [按键操作](#-按键操作) · [技术架构](#-技术架构) · [文档索引](#-文档索引)

<br />

<img src="public/cover.png" alt="Runeforge Cover" width="760" />

</div>

---

## ✨ 核心特色

- **3D / 2D 双视图自由切换**：默认采用 Three.js WebGL 2 三维渲染（GLB 骨骼动画、实时阴影、动态披风与环境光照），同时支持 `?mode=2d` 切换 Phaser 二维视图，同一房间内不同视图可自由联机。
- **256 种法术自由拼装**：按 `B` 自由组合 **核心 × 形态 × 元素 × 触发** 四类符文，实时铸造专属 `4` 技能；支持品质合成、职业亲和与局内商店刷新。
- **双章随机地下城远征**：支持单章 **灰烬圣堂**、双章远征（**灰烬圣堂 → 霜骨深渊**）及 **无尽试炼**。支持种子复现（`?seed=ASH-600`）、全队投票选路、环境机关交互、三阶段首领破防、冰霜装备套装与副符文构筑。
- **1–4 人实时协作与完整社交大厅**：内置账号注册登录、角色管理（最多 4 角色）、公开/密码房组队、好友系统、队伍聊天、战绩成就与全服排行榜。
- **权威同步与断点续局**：服务端以 30 Hz 权威计算碰撞、伤害与独立掉落；支持倒地 3 秒救援、意外断线 90 秒席位保留，以及基于 MySQL 8 的自动快照与 24 小时内「保存并离开 / 继续对局」。
- **公网生产部署就绪**：内置 Docker Compose + Caddy 自动 HTTPS 反代、登录/建房限流、并发连接保护与优雅停机自动存档。

---

## 🚀 快速开始

### 方式一：Linux 服务器公网部署（推荐）

使用 Docker Compose 一键拉起 **MySQL 8.4 + Node.js 游戏服务 + Caddy 自动 HTTPS**：

```bash
git clone https://github.com/sunshineBoy-code/Runeforge.git
cd Runeforge
cp .env.example .env
# 编辑 .env，填写你的域名 (DOMAIN) 与数据库强密码
docker compose up -d --build
```

完整部署、域名配置、发版更新与数据备份说明见 **[DEPLOY.md](DEPLOY.md)**。

### 方式二：本地开发 / 局域网运行

**环境要求**：Node.js 22.17+、MySQL 8

```bash
git clone https://github.com/sunshineBoy-code/Runeforge.git
cd Runeforge
npm ci
cp .env.example .env.local
# 在 .env.local 中配置 MYSQL_HOST / MYSQL_USER / MYSQL_PASSWORD / MYSQL_DATABASE
npm run db:check
npm run build
npm start
```

启动后访问 `http://127.0.0.1:5173/`（Windows 用户也可双击 `Setup.cmd` / `Play.cmd`）。

---

## ⚔️ 职业与玩法

### 四大职业（共 8 条流派 · 70 张强化卡）

| 职业 | 基础生命 | 普通攻击（左键）与招式（`1` / `2`） | 职业技能 `3` | 核心机制 |
| :--- | :---: | :--- | :--- | :--- |
| **法师** | 100 | 左键 基础火球 · `1` 三重追踪 · `2` 爆裂火球 | **烈焰新星**：范围伤害并生成持续火场 | 高爆发直击与火场灼烧 |
| **战士** | 160 | 左键 裂地斩 · `1` 旋风斩 · `2` 破阵重击 | **守护战吼**：嘲讽 7 米内敌人并获得 75% 减伤 | 前排承伤、动量与格挡反击 |
| **治疗师** | 110 | 左键 圣光弹 · `1` 光羽散射 · `2` 引路星 | **圣光祈愿**：治疗自身与 8 米内存活队友 | 命中回血、护盾与团队续航 |
| **控制师** | 105 | 左键 寒冰箭 · `1` 霜刺散射 · `2` 追魂冰晶 | **极寒禁锢**：冻结 6.2 米内敌人并附加易伤 | 减速控场、霜印与碎冰爆发 |

### 游戏模式

- **第一章 · 灰烬圣堂**：9 站随机路线（战斗、精英、商店、营地、事件与密室），击败三阶段「堕落守门人」通关。
- **双章远征 · 霜骨深渊**：通关第一章后全队无缝进入第二章，解锁寒冷机制、冰霜套装装备与双副符文系统。
- **无尽试炼**：自由开放全部 16 枚基础符文，挑战生存极限与全服排行榜。

---

## 🎮 按键操作

| 按键 | 功能 | 按键 | 功能 |
| :---: | :--- | :---: | :--- |
| `W A S D` / `方向键` | 移动（按住 `Shift` 步行） | `鼠标左键` | 普通攻击（瞄准鼠标，按住连发） |
| `1` / `2` | 释放职业招式一 / 招式二（朝鼠标方向） | `3` / `4` | 职业技能 / 释放自创拼装法术 |
| `Space` | 闪避（含无敌帧，支持预输入） | `R`（按住 3 秒） | 救援倒地队友 |
| `F` | 场景交互（破坏/符文石/密室宝藏） | `G` | 在鼠标位置发送集合标记 |
| `B` | 打开法术拼装与符文商店 | `C` | 打开装备、套装与属性面板 |
| `Tab` / `M` | 查看地下城路线 / 切换小地图 | `滚轮` / `Esc` | 缩放 3D 镜头 / 关闭弹窗 |

---

## 🏗️ 技术架构

| 层级 | 技术选型 | 说明 |
| :--- | :--- | :--- |
| **客户端渲染** | Three.js (WebGL 2) + Phaser 3 | 3D 骨骼动画与 2D 精灵双模式，Vite 6 + TypeScript 打包 |
| **游戏服务端** | Node.js 22 (`--experimental-strip-types`) + Socket.IO | 30 Hz 服务端权威模拟、独立掉落隐私隔离、优雅停机存档 |
| **数据持久化** | MySQL 8 (`mysql2`) | 11 张表存储账号、会话、角色、大厅房间、战绩排行与对局快照 |
| **生产部署** | Docker Compose + Caddy 2 | 多阶段最小化镜像、自动 HTTPS、zstd/gzip 压缩、WebSocket 反代 |

### 常用开发与验证命令

```bash
npm run build        # TypeScript 类型检查 + Vite 生产构建
npm test             # 运行全部 15 套核心单元测试（含 10,000 种子路线与冰霜构筑回归）
npm run db:check     # 验证 MySQL 连接与读写权限
npm run start:server # 直接启动服务端（不经本地守护脚本）
```

---

## 📚 文档索引

- [DEPLOY.md](DEPLOY.md) — Linux 服务器 Docker Compose + Caddy 公网部署指南
- [START-HERE.md](START-HERE.md) — 本地换机与手动环境配置说明
- [Routes.md](Routes.md) — 全职业流派、70 张强化卡与数值模拟说明
- [Acceptance-0.9.1.md](Acceptance-0.9.1.md) — V0.9.1 冰霜构筑、传说装备触发链与硬性验收记录
- 历史版本验收：[V0.9.0](Acceptance-0.9.0.md) · [V0.8.3](Acceptance-0.8.3.md) · [V0.8.2](Acceptance-0.8.2.md) · [V0.7.2](Acceptance-0.7.2.md) · [V0.6.0](Acceptance-0.6.0.md) · [V0.5.0](Acceptance-0.5.0.md)

---

## 🎨 美术致谢与开源协议

- 角色基础网格、骨骼与动作改编自 Kay Lousberg 的 [KayKit Adventurers Character Pack 1.0](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0)（CC0 协议，见 [KayKit-License.txt](KayKit-License.txt)）。
- 本项目源代码基于 **[MIT License](LICENSE)** 开源。
