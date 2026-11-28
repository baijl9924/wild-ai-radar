import React, { useState } from 'react';
import { Cloud, GitBranch, Play, X, Check } from 'lucide-react';

interface DeployModalProps {
  open: boolean;
  dark: boolean;
  onClose: () => void;
  onTriggeredGhAction: (msg: string) => void;
}

const GH_CFG_KEY = 'wild_ai_radar_gh_dispatch_v1';

export const DeployModal: React.FC<DeployModalProps> = ({ open, dark, onClose, onTriggeredGhAction }) => {
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(GH_CFG_KEY) || '{}') as { repo?: string; token?: string };
    } catch {
      return {};
    }
  })();

  const [repo, setRepo] = useState(saved.repo || '');
  const [token, setToken] = useState(saved.token || '');
  const [triggering, setTriggering] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!open) return null;

  const saveAndTrigger = async () => {
    localStorage.setItem(GH_CFG_KEY, JSON.stringify({ repo: repo.trim(), token: token.trim() }));
    if (!repo.trim() || !token.trim()) {
      setStatusMsg('请填写仓库名（如 yourname/wild-ai-radar）和具有 Actions 权限的 GitHub PAT。');
      return;
    }
    setTriggering(true);
    setStatusMsg(null);
    try {
      const res = await fetch(
        `https://api.github.com/repos/${repo.trim()}/actions/workflows/scrape-and-deploy.yml/dispatches`,
        {
          method: 'POST',
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${token.trim()}`,
          },
          body: JSON.stringify({ ref: 'main' }),
        },
      );
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`HTTP ${res.status}: ${txt.slice(0, 140)}`);
      }
      setStatusMsg('已成功触发 GitHub Actions 抓取与重建，约 1–2 分钟后刷新页面即可看到最新数据！');
      onTriggeredGhAction('已触发 GitHub Actions 远程抓取');
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : '触发失败');
    } finally {
      setTriggering(false);
    }
  };

  const inputCls = dark
    ? 'w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#A3FF57]/60'
    : 'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-emerald-500';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="免费公网自动更新部署指南"
        className={`relative w-full max-w-2xl rounded-2xl border p-6 shadow-2xl ${
          dark ? 'border-white/12 bg-[#11131B] text-[#F4F3EE] [color-scheme:dark]' : 'border-slate-200 bg-white text-slate-900'
        }`}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-[#A3FF57]" />
            <h2 className="font-display text-lg font-bold">免费公网自动更新部署指南</h2>
          </div>
          <button
            onClick={onClose}
            className={`rounded-lg p-1.5 cursor-pointer ${dark ? 'hover:bg-white/10 text-zinc-400' : 'hover:bg-slate-100 text-slate-500'}`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className={`rounded-xl border p-4 ${dark ? 'border-white/10 bg-white/[0.02]' : 'border-slate-200 bg-slate-50'}`}>
            <div className="flex items-center gap-1.5 font-display text-sm font-bold text-[#A3FF57]">
              <GitBranch className="h-4 w-4" />
              方案 A：GitHub Actions + Pages（0 元最省心）
            </div>
            <ol className={`mt-2 space-y-1.5 text-xs leading-relaxed ${dark ? 'text-zinc-300' : 'text-slate-600'}`}>
              <li>1. 将本项目推送到你的 GitHub 仓库（已内置 <code>.github/workflows/scrape-and-deploy.yml</code>）。</li>
              <li>2. 在仓库 <strong>Settings → Pages → Source</strong> 选择 <strong>GitHub Actions</strong>。</li>
              <li>3. 工作流每 6 小时自动运行 <code>npm run scrape</code> 抓取全部 9 个公开源、自动保留 <code>firstSeenAt</code> 标记「NEW」、并自动发布公网静态站。</li>
            </ol>
          </div>

          <div className={`rounded-xl border p-4 ${dark ? 'border-white/10 bg-white/[0.02]' : 'border-slate-200 bg-slate-50'}`}>
            <div className="flex items-center gap-1.5 font-display text-sm font-bold text-sky-400">
              <Cloud className="h-4 w-4" />
              方案 B：Cloudflare Workers（支持公网实时刷新）
            </div>
            <ol className={`mt-2 space-y-1.5 text-xs leading-relaxed ${dark ? 'text-zinc-300' : 'text-slate-600'}`}>
              <li>1. 已内置 <code>wrangler.jsonc</code> + <code>worker/index.ts</code> + 每 6 小时 Cron Trigger。</li>
              <li>2. 运行 <code>npx wrangler kv namespace create RADAR_KV</code> 并在 <code>wrangler.jsonc</code> 取消 KV 注释。</li>
              <li>3. 执行 <code>npm run cf:deploy</code>，公网直接支持「一键实时抓取」与「在线解析链接收录」。</li>
            </ol>
          </div>
        </div>

        <div className={`mt-4 rounded-xl border p-4 ${dark ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200 bg-slate-50'}`}>
          <div className="text-xs font-semibold">GitHub Pages 远程一键触发抓取（可选）</div>
          <p className={`mt-0.5 text-[11px] ${dark ? 'text-zinc-400' : 'text-slate-500'}`}>
            仅保存在当前浏览器 localStorage，用于直接触发你的 GitHub Actions 工作流。
          </p>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            <input
              value={repo}
              onChange={(e) => setRepo(e.target.value)}
              placeholder="owner/wild-ai-radar"
              className={inputCls}
            />
            <input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="GitHub Fine-grained PAT (actions:write)"
              className={inputCls}
            />
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="text-[11px] text-emerald-400">{statusMsg || ''}</span>
            <button
              onClick={saveAndTrigger}
              disabled={triggering}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#A3FF57] px-3.5 py-1.5 text-xs font-bold text-zinc-950 transition hover:bg-[#b8ff7e] disabled:opacity-60 cursor-pointer"
            >
              {triggering ? <Check className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              远程触发 Actions 抓取
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
