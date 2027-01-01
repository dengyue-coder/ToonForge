<div align="center">

<p align="center">
  <img src="./docs/images/logo.png" alt="ToonForge Logo" width="112" height="112" />
</p>

<h1 align="center">ToonForge（漫构）</h1>

<p align="center">
  <strong>开源 AI 短剧、漫剧与视频创作平台 · 支持多租户 SaaS 商业化部署与自主收款</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square" alt="MIT License" />
  <img src="https://img.shields.io/badge/TypeScript-5+-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Bun-1.4+-14151A?style=flat-square&logo=bun&logoColor=white" alt="Bun" />
  <img src="https://img.shields.io/badge/Vue-3-42B883?style=flat-square&logo=vuedotjs&logoColor=white" alt="Vue 3" />
  <img src="https://img.shields.io/badge/DB-SQLite%20%7C%20MySQL%208.0-00758F?style=flat-square" alt="SQLite and MySQL" />
</p>

</div>

---

## 项目简介

**ToonForge（漫构）** 是一款面向个人创作者与团队/商业站点的 AI 短剧、漫剧及视频创作平台：

- **无限画布创作流**：从小说/灵感 → 剧本拆镜 → 角色与场景设定 → 按镜头出图/出视频 → 剪辑导出，一站式完成。
- **3D 白模预演（TrumanMap）**：粘贴剧本即可 3D 搭景、排机位与走位，预览镜头构图后再生成最终画面。
- **开箱即用的多租户 SaaS 架构**：自带用户注册登录、工作区隔离、独立 SQL 钱包账本、统一模型路由与按量计费（先预占、按实际 Token/张/秒精准结算）。
- **双通道自主收款体系**：
  - **支付宝官方「当面付」全自动到账**：动态下单二维码 + RSA2 公钥验签异步回调 + 主动查单兜底 + 严格金额核对 + 幂等秒入账，无需人工审核。
  - **个人微信 / 支付宝收款码核验台**：唯一订单码 + 用户付款截图上传 + 管理员实收金额二次输入校验（防少付/错付）+ 侧栏待核验红点提醒 + 可选飞书/钉钉/企微/Bark 手机推送。
- **后台可视化运营管理**：在超管后台即可维护上游模型供应商（支持 DeepSeek、APIMart、秘塔、优云智算、唯元智创等兼容接口）、配置模型对外别名与售价、动态修改站点 GitHub/QQ 联系方式与收款配置。

---

## 核心功能一览

| 模块 | 说明 |
| --- | --- |
| **创作端（端口 `10888`）** | 无限画布、文本/图片/视频/音频节点、3D 白模预演、作品探索、个人账号余额与自助充值 |
| **超管后台（端口 `3000`）** | 服务总览、用户管理、充值订单核验台、支付宝当面付配置、供应商管理、模型路由、价格配置、系统与站点配置 |
| **多租户计费引擎** | 支持 `SQLite`（单机默认）与 `MySQL 8.0`；文本按百万 Token 预占结算，图片/音频按次，视频按次或按真实输出秒数结算 |
| **安全边界** | 公开创作端口与后台管理端口物理隔离、密码 Argon2id 哈希、AES-GCM 加密上游凭据、订单入账按 `orderId` 严格幂等 |

---

## 快速开始

### 方式一：云服务器一键部署（推荐，Ubuntu / Debian）

1. 克隆仓库到服务器（例如 `/opt/ToonForge`）：

```bash
git clone https://github.com/dengyue-coder/ToonForge.git /opt/ToonForge
cd /opt/ToonForge/deploy
chmod +x deploy.sh
./deploy.sh
```

一键脚本会自动完成：
- 检测内存（低于 3.5G 时自动创建 4G Swap 虚拟内存防构建 OOM）
- 安装 Docker 与 Docker Compose
- 交互式生成 `deploy/.env`（域名、超管账号密码、32 字节加密主密钥）
- 启动 `ToonForge` 与 `Caddy`（绑定域名后自动申请免费 Let's Encrypt HTTPS 证书）

详细服务器选型、收款配置、模型供应商推荐与运维命令请参阅 [deploy/README.md](./deploy/README.md)。

### 方式二：本地开发运行

需要安装 [Bun](https://bun.sh/) `1.4+` 与 `ffmpeg`：

```bash
# 1. 安装依赖
bun install

# 2. 启动前后端开发服务
bun run dev

# 3. 生产构建（节点、工具、Web 前端、MCP 与独立服务端）
bun run build:server
```

---

## 上线后基础配置步骤

1. 访问超管后台（如 `https://admin.你的域名.com` 或 `http://服务器IP:3000`）登录超级管理员账号。
2. **配置收款**：进入左侧 **「充值订单」**
   - 已有支付宝当面付商户号：在顶部填入 `AppID`、应用私钥、支付宝公钥并开启 **「全自动到账」**（也支持先勾沙箱模式免费测通）。
   - 冷启动个人收款：在下方上传你的微信/支付宝收款码，用户提交付款截图后在核验弹窗输入实收金额一键入账。
3. **配置模型与售价**：依次进入 **「模型服务」→ 供应商管理 → 模型路由 → 价格配置**，添加文本/图片/视频上游模型并设定用户售价。
4. **配置站点信息**：进入 **「系统配置」→「站点信息与收款通知」**，填写你的 GitHub 仓库、QQ 联系方式和可选手机推送 Webhook。

---

## 许可证与致谢

本项目基于 [Toonflow](https://github.com/HBAI-Ltd/Toonflow-app)（MIT License）二次开发，在此基础之上构建了独立的多租户 SaaS 无界面启动、充值订单核验台、支付宝官方当面付全自动到账、动态站点配置与一键云端部署体系。

本项目继续采用 [MIT 许可证](./LICENSE) 开源，保留原始版权声明与许可证文本。
