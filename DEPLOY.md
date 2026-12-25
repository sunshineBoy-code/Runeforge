# 公网服务器部署指南（Docker Compose + Caddy）

本文档用于将 **Runeforge（符文铸师）** 部署到 Linux 服务器并公开对外访问。内置 MySQL 8.4、Node.js 22 游戏服务与 Caddy 自动 HTTPS 反向代理（支持 WebSocket、gzip/zstd 压缩）。

## 1. 服务器准备

- Linux 服务器（建议 2 核 4 GB 内存及以上，已安装 Docker 与 Docker Compose v2）。
- 开放防火墙端口：`80/tcp`、`443/tcp`（以及可选 `443/udp` HTTP/3）。
- 将你的域名 A 记录解析到服务器公网 IP（如 `game.example.com`）。如暂未绑定域名，可将 `DOMAIN` 留空或设为 `:80`（仅 HTTP）。

## 2. 配置环境变量

```bash
git clone https://github.com/sunshineBoy-code/Runeforge.git
cd Runeforge
cp .env.example .env
```

编辑 `.env`，至少填写以下几项（请使用强密码）：

```env
DOMAIN=game.example.com
MYSQL_ROOT_PASSWORD=替换为你自己的强Root密码
MYSQL_USER=spell_game
MYSQL_PASSWORD=替换为你自己的强应用密码
MYSQL_DATABASE=spell_assembly
MYSQL_POOL_SIZE=16
SPELL_MAX_ROOMS=100
SPELL_MAX_CONNECTIONS_PER_IP=24
```

## 3. 启动服务

```bash
docker compose up -d --build
```

查看运行状态与日志：

```bash
docker compose ps
docker compose logs -f app caddy
```

当 `app` 健康检查为 `healthy` 且 Caddy 申请完 HTTPS 证书后，访问 `https://game.example.com/` 即可进入游戏。

## 4. 日常运维

### 更新发版（优雅停机，自动保存活跃对局）
```bash
git pull
docker compose up -d --build
```

### 备份 MySQL 数据
```bash
docker compose exec -T mysql sh -c 'exec mysqldump -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"' > backup-$(date +%F).sql
```

### 资源优化建议（可选）
`public/` 目录下的 5 张 PNG 贴图合计约 11.7 MB。上线前可使用 `pngquant` / TinyPNG 压缩原图（保持文件名不变），可显著加快公网玩家首屏加载速度。
