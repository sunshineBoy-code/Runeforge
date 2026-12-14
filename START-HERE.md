# V0.9.1 换机说明

安装 Node.js 22.17 或兼容 22.x、MySQL 8、Chrome。解压至可写目录，双击 Setup.cmd，在打开的 .env.local 配置数据库连接后保存关闭。数据库用户需具备建表和读写权限。默认模板为 spell_assembly，可改成既有的 anhei。缺库且无建库权限时需预建空库。已有项目请保留原 .env.local 与 saves。不要用两个进程同时写同一游戏端口的存档。

手动执行 npm ci、node --experimental-strip-types restore.mjs、npm run db:check、npm run build、npm test、npm start。打开 http://127.0.0.1:5173/ 。后续双击 Play.cmd。

anhei-0.8.2.sql 是十一张表的结构，不含账号、密码及玩家记录。旧版升级只需从 0.8.1 补建 spell_modes 和 spell_records。未提交的结算文件请在原机完成补写后再换机。阅读 README.md 和 Acceptance-0.9.1.md 查看入口、验收记录及剩余测试。