# 野生 AI 比赛雷达 · Wild AI Radar

自动聚合国内外小众 AI 黑客松、Vibe Coding、Agent / MCP / Skill 创意赛与海外线上美元赛的免费公网雷达站。

在线使用：https://baijl9924.github.io/wild-ai-radar/

## 核心能力

- **39 大公开数据源实时抓取 + 手动收录库（共 40 通道）**：
  - 国内 AI 赛事聚合与核验雷达：**AI赛事雷达 ye4wzp**、**HowFun 核验雷达（race.howfun.cn）**、**赛讯 / AIVS 实时创作雷达（aivs.one）**、**全球AI大赛（aicontest.nietzsci.com，自带大陆可报核验与实时人数）**、**赛氪网 AI/编程赛（Saikr）**、**AIBetas 赛事日历**、**AITOP100**、**站酷 ZCOOL**、**设计竞赛网**、**我爱竞赛网**、**全球征集网**、**大学生竞赛网**、**HackerTrip**、**活动行**、**联谱 Lianpu**、**奖金猎人（港澳台/华语）**、**WaytoAGI**、**量子位快讯 RSS**
  - 国内大厂与开源社区：**AtomGit / GitCode 开源征稿与活动（实时统计当季 Issue 数）**、**魔搭社区 ModelScope**、**阿里云天池**、**DataFountain**、**腾讯云竞赛**
  - 国内外论坛与开源小赏金：**稀土掘金（含官方活动 API）**、**V2EX 论坛**、**DEV.to 官方挑战赛（直连 `/challenges` 活跃与即将开赛页）**、**Hacker News 极客论坛**、**GitHub AI & 全栈开源小赏金（自动过滤 60+ 评论刷爆帖与僵尸帖）**
  - 海外线上美元赛、AI 向善与小赏金：**AgentDeadlines（AI Agent & 顶级基准/黑客松双页）**、**GTM Hackathons（官方 JSON 真现金核验目录）**、**Starfield Labs（原 Lablab.ai）**、**Devpost（11 通道覆盖 + 自动验真假现金/Momen代金券/地区资格限制）**、**DrivenData（AI for Social Good）**、**HackerEarth**、**TAIKAI（欧洲/全球）**、**Lablab.ai**、**HackQuest**、**MLH 2027**、**Superteam Earn（按最低提交数优先排序，直抓 6 人抢 15 席类 USDC 赏金）**
  - **手动收录**：支持粘贴腾讯文档、飞书文档、公众号等链接，自动解析公开元数据并入库（`data/manual-submissions.json`）
- **智能去重、假现金排雷与「低竞争捡漏」**：跨平台合并同一比赛、保留多源出处标签；自动识别 Devpost/HN/第三方雷达中的「仅代金券/非现金」与「资格受限」坑；支持一键筛选 **🎯 低竞争捡漏（≤180人真奖）** 与 **按参赛人数最少排序**。
- **实时倒计时与新发现高亮**：跨抓取周期自动保留 `firstSeenAt`，高亮 72h 内新冒出的野生赛事与 7 天内即将截稿赛事。
- **双视图 + 导出**：卡片 / 紧凑表格双视图，一键复制 Markdown 表格或导出 CSV。

## 本地运行

```bash
npm install
npm run scrape   # 先抓一次最新数据生成 public/data/events.json
npm run dev      # 同时启动本地抓取 API (8787) + 前端看板 (5173)
```

## 免费公网自动更新部署

### 方案 A：GitHub Actions + GitHub Pages（零成本最省心）
1. 将本仓库推到 GitHub（分支名 `main`）。
2. 打开仓库 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**。
3. 内置 `.github/workflows/scrape-and-deploy.yml` 会每 **6 小时**自动抓取并更新公网页面，也支持在 Actions 页或前端面板里手动一键触发。

### 方案 B：Cloudflare Workers + Cron Triggers（公网支持实时刷新 & 在线收录）
1. 可选创建 KV 持久化命名空间：
   ```bash
   npx wrangler kv namespace create RADAR_KV
   ```
   将返回的 ID 填入 `wrangler.jsonc` 并取消 `kv_namespaces` 注释。
2. 构建并部署：
   ```bash
   npm run cf:deploy
   ```
   Cloudflare Cron Trigger 会每 6 小时自动在边缘刷新数据，公网用户也可直接点击「一键刷新抓取」和「手动收录链接」。
