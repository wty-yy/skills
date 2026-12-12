'use strict';

const ZH = {
  "Reported data": "上报数据量",
  "Measured as report request body bytes received by the server; excludes HTTP/TLS overhead.": "按服务端接收的上报请求体字节统计，不含 HTTP/TLS 开销。",
  "Today": "今日",
  "Traffic unavailable. Last recorded values shown.": "流量查询失败，保留上次数据。",
  "All devices": "全部设备",
  "Device filter": "设备筛选",
  "OVERVIEW": "总览",
  "Mon": "周一",
  "Wed": "周三",
  "Fri": "周五",
  "Waiting for device usage": "等待设备上传用量数据",
  "All users · AI usage tracker": "所有用户 · AI 用量统计",
  "MULTI-DEVICE": "多设备同步",
  "Refresh": "刷新",
  "Share": "分享",
  "Copied": "已复制",
  "All-time tokens": "累计 Token",
  "All-time cost": "累计估算费用",
  "Active days": "活跃天数",
  "(1y)": "（近一年）",
  "Devices": "设备",
  "Usage": "用量",
  "Models": "模型",
  "Lifetime": "累计",
  "This month": "本月",
  "Last month": "上月",
  "30d": "近30天",
  "7d": "近7天",
  "Contributions": "贡献记录",
  "Recent year": "最近一年",
  "Daily contribution density across the latest 12 months.": "查看每天的 AI 用量，点击日期查看明细。",
  "Color": "配色",
  "Low": "少",
  "High": "多",
  "DAY BREAKDOWN": "单日明细",
  "Total tokens": "Token 总量",
  "Total": "总量",
  "Unattributed": "未归属",
  "Cost": "费用",
  "Messages": "消息数",
  "Token categories": "Token 构成",
  "Clients and models": "工具与模型",
  "Usage over time": "用量趋势",
  "Range total tokens": "所选范围 Token",
  "Display": "显示",
  "30d average": "30日均值",
  "Daily": "每日",
  "Newest first": "最新在前",
  "Provider": "工具",
  "All": "全部",
  "Usage details": "用量详情",
  "Scope is shown for each fact.": "各项数据的统计范围如下。",
  "Favorite model": "最常用模型",
  "Tools": "工具数",
  "(latest)": "（最新）",
  "Providers": "使用工具",
  "Token mix": "Token 构成",
  "Distribution across input, output and cache tokens.": "输入、输出及缓存 Token 的占比。",
  "Model": "模型",
  "Tokens": "Token",
  "Cache hit": "缓存命中率",
  "Share (cost)": "费用占比",
  "(cost)": "（费用）",
  "Devices · all-time": "设备 · 累计用量",
  "Device": "设备",
  "User": "用户",
  "User usage": "用户使用量",
  "User activity for the selected range.": "按用户查看所选范围内的使用趋势。",
  "Status": "状态",
  "Public · read only": "公开 · 只读",
  "Cost is estimated": "费用按模型价格估算",
  "Auto-refresh 10min": "每10分钟更新",
  "Blue": "蓝色",
  "Green": "绿色",
  "Teal": "青色",
  "Purple": "紫色",
  "Pink": "粉色",
  "Orange": "橙色",
  "Monochrome": "黑白",
  "Input": "输入",
  "Output": "输出",
  "Cache read": "缓存读取",
  "Cache write": "缓存写入",
  "Unclassified": "未分类",
  "Clients": "工具",
  "Updated": "更新于",
  "Waiting for first sync": "等待首次同步",
  "user": "位用户",
  "users": "位用户",
  "device": "台设备",
  "devices": "台设备",
  "active days": "个活跃日",
  "Model activity for the selected range, grouped by provider.": "按模型查看所选范围内的使用趋势。",
  "activity for the selected range.": "在所选范围内的使用趋势。",
  "No client or model detail was recorded for this day.": "当天没有记录工具或模型明细。",
  "Range total cost": "所选范围估算费用",
  "Show less": "收起",
  "Show all": "全部显示",
  "All series hidden": "已隐藏全部曲线",
  "more": "更多",
  "No data yet": "暂无数据",
  "No model usage for this range.": "此范围没有模型用量。",
  "Synced": "同步正常",
  "Awaiting sync": "待更新",
  "Last synced": "最近同步",
  "connected": "台设备",
  "Includes reasoning where reported together": "包含来源合并报告的推理用量",
  "Cache read / total input (including cache writes)": "缓存读取 Token ÷ 总输入 Token（含缓存写入）",
  "Token components were not recorded": "未提供可靠的 Token 拆分",
  "Connection interrupted. Showing the last synced data.": "连接暂时中断，当前显示上次同步的数据。",
  "Unable to load usage. Please refresh later.": "暂时无法加载用量，请稍后刷新。",
  "Page URL": "当前页面地址",
  "Light theme": "切换浅色主题",
  "Dark theme": "切换深色主题",
  "Switch language": "切换语言",
  "Drag to rotate · Scroll to zoom · Double-click to reset": "拖拽旋转 · 滚轮缩放 · 双击复位",
  "Zoom in": "放大",
  "Zoom out": "缩小",
  "Reset view": "复位视角",
  "Group": "分组",
  "Tool": "工具",
  "Usage grouping": "趋势分组",
  "Device activity for the selected range.": "按设备查看所选范围内的使用趋势。",
  "Tool activity for the selected range.": "按工具查看所选范围内的使用趋势。",
  "AGY account": "AGY 账号",
  "AGY account activity for the selected range.": "按脱敏 AGY 账号查看所选范围内的使用趋势。",
  "Monthly share": "月度占比",
  "Compare monthly usage and cost share across family groups, shared AGY accounts, or selected users.": "按家庭组、共享 AGY 账号（脱敏）或指定成员对比月度用量与费用占比。",
  "Scope": "统计范围",
  "Month": "月份",
  "Copy summary": "复制账单",
  "Select members": "选择成员",
  "Select all": "全选",
  "Deselect all": "全不选",
  "Estimated cost": "估算费用",
  "Members": "成员数",
  "Member": "成员",
  "Share (tokens)": "Token 占比",
  "Top model": "主力模型",
  "Family / preset groups": "家庭 / 预设分组",
  "AGY accounts (masked)": "AGY 账号（脱敏）",
  "Custom selection": "自定义选择成员",
  "All members": "全部成员",
  "All tools": "全部工具",
  "AGY + Gemini only": "仅 AGY + Gemini",
  "AGY only": "仅 Antigravity",
  "Shared AGY": "共享 AGY",
  "Preset group": "预设分组",
  "No usage recorded for this selection and month.": "所选范围在该月份暂无用量记录。",
  "Daily trend": "每日趋势",
  "Cumulative": "累计",
  "Share breakdown": "占比分布",
  "Daily average": "日均用量",
  "Peak day": "峰值日",
  "Top member": "最高占比",
  "All members hidden": "已隐藏全部成员",
  "Cumulative total": "累计总量",
  "Daily total": "当日总量",
  "No daily data for this month.": "该月份暂无每日明细数据。",
  "Monthly tokens": "月度 Token",
  "Shared AGY monthly stats": "共享 AGY 账号月度统计",
  "Preset group monthly stats": "预设分组月度统计",
  "Custom members monthly stats": "自定义成员月度统计",
  "All members monthly stats": "全部成员月度统计",
  "member": "位成员",
  "members": "位成员",
  "Quota": "配额窗口",
  "Quota windows": "官方配额重置窗口",
  "Official 5h / 7d provider quota curves across accounts and reset intervals.": "按官方 5h / 7d 重置周期查看各账号配额消耗曲线与成员分摊。",
  "View 5h/7d quota →": "查看 5h/7d 配额窗口 →",
  "Antigravity": "Antigravity",
  "Codex": "Codex",
  "Window period": "周期",
  "Pool": "配额池",
  "Account": "账号",
  "Current used": "当前窗口已用",
  "Peak used": "窗口峰值已用",
  "Live": "进行中",
  "Reset": "已重置",
  "Reset countdown": "重置倒计时",
  "Reset window": "重置周期",
  "Left": "剩余",
  "Burn pace (TTE)": "预计耗尽",
  "Window status": "周期状态",
  "On pace · Safe": "按当前速率安全",
  "Exhausted": "已打满",
  "Hit 100% limit": "已打满",
  "Under limit": "未打满",
  "Awaiting 2nd sample": "待更多采样",
  "Window usage": "本周期用量",
  "No attributed tokens": "暂无归属用量",
  "Official reset intervals": "官方重置周期",
  "Quota curve": "配额消耗曲线",
  "Used %": "已用曲线",
  "Even pace": "匀速参考线",
  "TTE projection": "预计趋势",
  "429 exhaustion anchor": "429 耗尽锚点",
  "Remaining": "剩余",
  "Used": "已用",
  "Elapsed": "已过时长",
  "Burn rate": "阶段速率",
  "Observed": "采样于",
  "Member breakdown (this window)": "本周期成员分摊",
  "Window history": "历史重置窗口",
  "Window [Start → Reset]": "周期 [开始 → 重置]",
  "Peak used %": "峰值已用 %",
  "Source": "数据来源",
  "No quota windows available.": "暂无配额窗口数据。",
  "Only 7d windows available for this account": "该账号仅上报 7d 配额窗口",
  "Only 5h windows available for this account": "该账号仅上报 5h 配额窗口",
  "Current user": "当前用户",
  "windows": "个窗口",
  "window": "个窗口",
  "OAuth": "OAuth",
  "RPC": "RPC",
  "CLI": "CLI",
  "429 Log": "429 日志",
  "Codex JSONL": "Codex 日志",
  "Last window peak (reset)": "上周期峰值（已重置）",
  "Current live window": "当前进行中窗口",
  "429 rate-limit anchor": "429 限流耗尽锚点",
  "Reset cycles": "重置区间",
  "Reset cycle": "重置周期",
  "Reset cycle bands": "重置区间叠加",
  "Auto": "自动",
  "Off": "关闭",
  "Current": "本周",
  "Projected": "按官方周期推算",
  "Official": "官方实测",
  "View bands on chart →": "查看趋势图区间 →",
  "Latest": "近",
  "cycles": "个周期",
  "Clear selection": "取消选中",
  "Reset at": "重置"
};
const t = (value) => state.lang === 'zh' ? ZH[value] || value : value;

const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FMT_COMPACT = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const FMT_EXACT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const FMT_MONEY_STD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'standard', maximumFractionDigits: 2 });
const FMT_MONEY_COMPACT = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 });
const FMT_BYTES_DEC = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const compact = (value) => FMT_COMPACT.format(value || 0);
const exact = (value) => FMT_EXACT.format(value || 0);
const money = (value) => (value >= 1000 ? FMT_MONEY_COMPACT : FMT_MONEY_STD).format(value || 0);
const bytes = (value) => {
  if (value === undefined) return '—';
  const unit = Math.min(4, Math.floor(Math.log10(Math.max(1, value)) / 3));
  return (unit ? FMT_BYTES_DEC : FMT_EXACT).format(value / 1000 ** unit) + ' ' + ['B', 'KB', 'MB', 'GB', 'TB'][unit];
};
const LABELS = { antigravity: 'Antigravity', codex: 'Codex CLI', claude: 'Claude Code', opencode: 'OpenCode', cursor: 'Cursor', openclaw: 'OpenClaw', copilot: 'Copilot', gemini: 'Gemini CLI', grok: 'Grok Build', commandcode: 'Command Code' };
const PALETTES = {
  Blue: ['#1a1f28', '#17345e', '#1f539e', '#2f7df0', '#69a8ff'],
  Green: ['#1a1f28', '#133d27', '#1c663b', '#279e54', '#52d681'],
  Teal: ['#1a1f28', '#133e42', '#1a6f73', '#23a6a8', '#5cd6d1'],
  Purple: ['#1a1f28', '#3c2b5c', '#5e4096', '#865fd1', '#b492f0'],
  Pink: ['#1a1f28', '#52293c', '#8b3b5d', '#cc5e87', '#ee97b6'],
  Orange: ['#1a1f28', '#573619', '#94571c', '#d48631', '#f3ba69'],
  Monochrome: ['#1a1f28', '#39404d', '#626b7b', '#939dac', '#cfd6e2']
};
const LIGHT_PALETTES = {
  Blue: ['#ebedf2', '#cfe2ff', '#8ab8fc', '#3b82f6', '#1d4ed8'],
  Green: ['#ebedf2', '#ccefd9', '#7ad99f', '#22a559', '#15713b'],
  Teal: ['#ebedf2', '#cbeeed', '#74d1cf', '#1f9ea1', '#11696e'],
  Purple: ['#ebedf2', '#e2d7fa', '#b79cf4', '#7e56d9', '#522fa8'],
  Pink: ['#ebedf2', '#f9d5e2', '#ec9ab8', '#d24d7f', '#9a2856'],
  Orange: ['#ebedf2', '#fde2c4', '#f4b572', '#d97724', '#9a4a10'],
  Monochrome: ['#ebedf2', '#cfd5df', '#9aa3b2', '#5f6b7c', '#242c38']
};
const ICON_SUN = '<svg aria-hidden="true" class="btn-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.3M8 13.2v1.3M1.5 8h1.3M13.2 8h1.3M3.4 3.4l.9.9M11.7 11.7l.9.9M12.6 3.4l-.9.9M4.3 11.7l-.9.9"/></svg>';
const ICON_MOON = '<svg aria-hidden="true" class="btn-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13.2 10.2A5.5 5.5 0 0 1 5.8 2.8a5.5 5.5 0 1 0 7.4 7.4Z"/></svg>';
const ICON_SHARE = '<svg aria-hidden="true" class="btn-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 9.5 13 3"/><path d="M9 3h4v4"/><path d="M12.5 9.5v3a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1h3"/></svg>';
const ICON_CHECK = '<svg aria-hidden="true" class="btn-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.2 8.5 6.4 11.6 12.8 4.8"/></svg>';
const USER_COLORS = ['#3b82f6', '#a855f7', '#14b8a6', '#f59e0b', '#ec4899', '#22c55e', '#f97316', '#06b6d4', '#8b5cf6', '#eab308'];
const reducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const numAnims = new Map();
const HEAT3D_DEFAULT = { yaw: 22, pitch: 30, dist: 800, tx: 0, ty: 0 };
const HEAT3D_MIN_DIST = 240, HEAT3D_MAX_DIST = 1280;
const HEAT3D_MIN_PITCH = 10, HEAT3D_MAX_PITCH = 82;
const heat3dCam = { ...HEAT3D_DEFAULT };
const heat3dPointers = new Map();
let heat3dRaf = 0;
let heat3dDrawRaf = 0;
let heat3dMotionRaf = 0;
let heat3dScene = null;
let heat3dDrag = null;
let heat3dPinch = null;
let lastHeat3dTap = null;
let suppressHeat3dClick = false;
let suppressHeat3dDblclick = false;
let suppressHeat3dMenu = false;
let hasEntered = false;
let lastChartKey = '';
let lastDonutKey = '';
let lastShareChartKey = '';
let lastShareDonutKey = '';
let lastHeat3dKey = '';
let lastHeatScrollKey = '';
let heatScrollWasOverflow = false;
let lastTab = 'usage';
let lastUserForControls = 'all';
let themeTransitionTimer = 0;
let indicatorSnapRaf = 0;
const pendingSnapIndicators = new Set();
let chartRectCache = null;
let lastChartRenderWidth = 0;
let lastHoveredIndex = -1;
let chartMoveRaf = 0;
let pendingChartMoveX = null;
let tipShowRaf = 0;
let lastTipX = 0;
let shareChartRectCache = null;
let lastShareChartRenderWidth = 0;
let lastShareHoveredIndex = -1;
let shareChartMoveRaf = 0;
let pendingShareChartMoveX = null;
let shareTipShowRaf = 0;
let lastShareTipX = 0;
let lastQuotaTabVisible = false;
let lastQuotaChartKey = '';
let lastQuotaStripKey = '';
let quotaChartRectCache = null;
let lastQuotaChartRenderWidth = 0;
let lastQuotaHoveredIndex = -1;
let quotaChartMoveRaf = 0;
let pendingQuotaChartMoveX = null;
let quotaTipShowRaf = 0;
let lastQuotaTipX = 0;
let resizeRaf = 0;
let lastStatsEtag = '';
let lastRefreshAt = 0;
let lastUploadEtag = '';
let lastProviderSelectKey = '';
let lastQuotaOverlaySelectKey = '';
let lastDeviceSelectKey = '';
let lastHeatYearKey = '';
let lastUsageCycleStripKey = '';
let lastShareCycleStripKey = '';
const dirtyViews = { usage: true, models: true, share: true, quota: true };
const dirtyUsage = { heat: true, day: true, chart: true, details: true };

function animateNumber(id, target, format, { key = '', duration = 380 } = {}) {
  const el = $(id);
  if (!el) return;
  const prev = numAnims.get(id);
  if (prev?.raf) cancelAnimationFrame(prev.raf);
  if (target === null || !Number.isFinite(target)) {
    numAnims.delete(id);
    el.textContent = '—';
    return;
  }
  if (duration <= 0 || reducedMotion() || (prev && prev.target === target && prev.key === key && !prev.raf) || (!prev && target === 0)) {
    numAnims.set(id, { raf: 0, current: target, target, key });
    el.textContent = format(target);
    return;
  }
  const from = prev && prev.key === key ? prev.current : 0;
  if (from === target) {
    numAnims.set(id, { raf: 0, current: target, target, key });
    el.textContent = format(target);
    return;
  }
  const start = performance.now();
  const entry = { raf: 0, current: from, target, key };
  const step = (now) => {
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    entry.current = p >= 1 ? target : from + (target - from) * eased;
    el.textContent = format(entry.current);
    if (p < 1) entry.raf = requestAnimationFrame(step);
    else entry.raf = 0;
  };
  numAnims.set(id, entry);
  entry.raf = requestAnimationFrame(step);
}

function scrollHeatToEnd() {
  const scroller = $('heatmap')?.closest('.heat-scroll');
  if (!scroller || state.heatView !== '2d') return;
  const overflow = scroller.scrollWidth > scroller.clientWidth + 1;
  heatScrollWasOverflow = overflow;
  if (overflow) scroller.scrollLeft = scroller.scrollWidth;
}

function releaseSnappedIndicators() {
  indicatorSnapRaf = 0;
  for (const el of pendingSnapIndicators) el.classList.remove('no-transition');
  pendingSnapIndicators.clear();
}

function syncIndicators(items) {
  // Phase 1: READ all layout metrics before any DOM writes
  const plans = [];
  for (const { container, selector, indicatorClass, immediate } of items) {
    if (!container) continue;
    const active = container.querySelector(selector);
    const indicator = container.querySelector('.' + indicatorClass);
    if (!active) {
      plans.push({ container, indicator, visible: false });
      continue;
    }
    const width = active.offsetWidth;
    if (width === 0) {
      plans.push({ container, indicator, visible: false });
      continue;
    }
    const height = active.offsetHeight;
    const left = active.offsetLeft;
    const top = active.offsetTop;
    const hasIndicator = container.classList.contains('has-indicator');
    let nextScroll = null;
    if (container.id === 'user-tabs') {
      const cw = container.clientWidth, sw = container.scrollWidth, sl = container.scrollLeft;
      if (sw > cw + 1) {
        const pad = 16, right = left + width;
        let target = sl;
        if (left - pad < sl) target = Math.max(0, left - pad);
        else if (right + pad > sl + cw) target = Math.min(sw - cw, right + pad - cw);
        if (target !== sl) nextScroll = target;
      }
    }
    plans.push({ container, indicator, indicatorClass, visible: true, width, height, left, top, hasIndicator, immediate, nextScroll });
  }

  // Phase 2: WRITE all style/DOM updates
  const rMotion = reducedMotion();
  let anySnapped = false;
  for (const plan of plans) {
    const { container } = plan;
    if (!plan.visible) {
      container.classList.remove('has-indicator');
      if (plan.indicator) plan.indicator.style.opacity = '0';
      continue;
    }
    let indicator = plan.indicator;
    const created = !indicator;
    if (!indicator) {
      indicator = document.createElement('span');
      indicator.className = plan.indicatorClass;
      indicator.setAttribute('aria-hidden', 'true');
      container.prepend(indicator);
    }
    const snap = Boolean(plan.immediate || created || rMotion || !plan.hasIndicator);
    if (snap) {
      indicator.classList.add('no-transition');
      pendingSnapIndicators.add(indicator);
      anySnapped = true;
    } else {
      pendingSnapIndicators.delete(indicator);
      indicator.classList.remove('no-transition');
    }
    indicator.style.width = plan.width + 'px';
    indicator.style.height = plan.height + 'px';
    indicator.style.transform = `translate3d(${plan.left}px, ${plan.top}px, 0)`;
    indicator.style.opacity = '1';
    container.classList.add('has-indicator');
    if (plan.nextScroll !== null) {
      if (snap || rMotion || !container.scrollTo) container.scrollLeft = plan.nextScroll;
      else container.scrollTo({ left: plan.nextScroll, behavior: 'smooth' });
    }
  }
  if (anySnapped && !indicatorSnapRaf) {
    indicatorSnapRaf = requestAnimationFrame(() => {
      indicatorSnapRaf = requestAnimationFrame(releaseSnappedIndicators);
    });
  }
}

function syncIndicator(container, selector, indicatorClass, immediate = false) {
  syncIndicators([{ container, selector, indicatorClass, immediate }]);
}

function syncAllIndicators(immediate = false) {
  const items = [{ container: $('user-tabs'), selector: 'button.active', indicatorClass: 'nav-indicator', immediate }];
  document.querySelectorAll('.segmented').forEach((seg) => items.push({ container: seg, selector: 'button.active', indicatorClass: 'seg-indicator', immediate }));
  syncIndicators(items);
}

function triggerInitialEntrance() {
  if (hasEntered) return;
  hasEntered = true;
  if (reducedMotion()) return;
  const targets = [
    document.querySelector('.profile-card'),
    document.querySelector('.view-toolbar'),
    ...document.querySelectorAll('.left-column > .panel'),
    ...document.querySelectorAll('.right-column > .panel'),
    document.querySelector('.devices-panel')
  ].filter(Boolean);
  targets.forEach((el, idx) => {
    el.style.setProperty('--enter-delay', (idx * 35) + 'ms');
    el.classList.add('anim-enter');
    el.addEventListener('animationend', () => {
      el.classList.remove('anim-enter');
      el.style.removeProperty('--enter-delay');
    }, { once: true });
  });
}

function triggerViewReveal(el) {
  if (!el || reducedMotion()) return;
  if (el.classList.contains('view-enter')) {
    el.classList.remove('view-enter');
    requestAnimationFrame(() => {
      if (!el.hidden) {
        el.classList.add('view-enter');
        el.addEventListener('animationend', () => el.classList.remove('view-enter'), { once: true });
      }
    });
    return;
  }
  el.classList.add('view-enter');
  el.addEventListener('animationend', () => el.classList.remove('view-enter'), { once: true });
}
const PREFS_KEY = 'token-usage-ui-prefs-v1';
const MAX_HIDDEN_SERIES_KEYS = 24;
const VALID_TABS = ['usage', 'models', 'share', 'quota'];
const VALID_PERIODS = ['lifetime', '30d', '7d', 'month', 'last-month'];
const VALID_HEAT_VIEWS = ['2d', '3d'];
const VALID_METRICS = ['tokens', 'cost'];
const VALID_CHART_GROUPS = ['model', 'device', 'client', 'account'];
const VALID_MODEL_SORTS = ['model', 'tokens', 'cost', 'cache', 'share'];
const VALID_MODEL_ORDERS = ['asc', 'desc'];
const VALID_CURVE_MODES = ['daily', 'cumulative'];
const VALID_QUOTA_PROVIDERS = ['all', 'antigravity', 'codex'];
const VALID_QUOTA_KINDS = ['5h', '7d'];

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function sanitizeHiddenSeriesByKey(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const entries = Object.entries(raw).slice(-MAX_HIDDEN_SERIES_KEYS);
  for (const [k, v] of entries) {
    if (typeof k !== 'string' || !k || !Array.isArray(v)) continue;
    const list = [...new Set(v.filter((item) => typeof item === 'string' && item))];
    if (list.length > 0) out[k] = list;
  }
  return out;
}

const query = new URLSearchParams(location.search);
const prefs = loadPrefs();
let savedLanguage = null;
let savedTheme = null;
try {
  savedLanguage = localStorage.getItem('token-usage-language');
  savedTheme = localStorage.getItem('token-usage-theme');
} catch {}
const language = ['zh', 'en'].includes(savedLanguage) ? savedLanguage : /^zh/i.test(navigator.languages?.[0] || navigator.language) ? 'zh' : 'en';

const hasQueryTab = VALID_TABS.includes(query.get('tab'));
const rawQueryUser = (query.get('user') || '').trim();
const hasQueryUser = Boolean(rawQueryUser);
const rawQueryDevice = (query.get('device') || '').trim();
const hasQueryDevice = Boolean(rawQueryDevice);
const rawQueryShareScope = (query.get('shareScope') || '').trim();
const hasQueryShareScope = Boolean(rawQueryShareScope);
const rawQueryMonth = (query.get('month') || '').trim();
const hasQueryMonth = /^\d{4}-\d{2}$/.test(rawQueryMonth);
const rawQueryClients = (query.get('clients') || '').trim();
const hasQueryClients = Boolean(rawQueryClients);
const initialShareUsers = (query.get('users') || '').split(',').map((s) => s.trim()).filter(Boolean);
const hasQueryUsers = initialShareUsers.length > 0;
const hasSavedShareClient = Boolean(prefs && typeof prefs.shareClient === 'string' && prefs.shareClient);
const rawQueryQProv = (query.get('qprov') || '').trim().toLowerCase();
const hasQueryQProv = VALID_QUOTA_PROVIDERS.includes(rawQueryQProv);
const rawQueryQKind = (query.get('qkind') || '').trim().toLowerCase();
const hasQueryQKind = VALID_QUOTA_KINDS.includes(rawQueryQKind);
const rawQueryQAcct = (query.get('qacct') || '').trim();
const hasQueryQAcct = Boolean(rawQueryQAcct);
const rawQueryQPool = (query.get('qpool') || '').trim();
const hasQueryQPool = Boolean(rawQueryQPool);

let initialUser = hasQueryUser
  ? rawQueryUser
  : (hasQueryTab && query.get('tab') === 'share')
    ? 'all'
    : (typeof prefs?.user === 'string' && prefs.user ? prefs.user : 'all');
let initialTab = hasQueryTab
  ? query.get('tab')
  : (VALID_TABS.includes(prefs?.tab) ? prefs.tab : 'usage');
if (initialUser !== 'all' && initialTab === 'share') initialTab = 'usage';

const initialDevice = hasQueryDevice
  ? rawQueryDevice
  : ((prefs?.user && initialUser !== prefs.user) || initialTab === 'share')
    ? 'all'
    : (typeof prefs?.device === 'string' && prefs.device ? prefs.device : 'all');
const initialPeriod = VALID_PERIODS.includes(prefs?.period) ? prefs.period : '30d';
const initialHeatView = VALID_HEAT_VIEWS.includes(prefs?.heatView) ? prefs.heatView : '2d';
const initialYear = (prefs?.year === 'recent' || (typeof prefs?.year === 'string' && /^\d{4}$/.test(prefs.year))) ? prefs.year : 'recent';
const initialColor = Object.hasOwn(PALETTES, prefs?.color) ? prefs.color : 'Blue';
const initialMetric = VALID_METRICS.includes(prefs?.metric) ? prefs.metric : 'tokens';
const initialAverage = typeof prefs?.average === 'boolean' ? prefs.average : false;
const initialNewest = typeof prefs?.newest === 'boolean' ? prefs.newest : false;
const initialChartGroup = VALID_CHART_GROUPS.includes(prefs?.chartGroup) ? prefs.chartGroup : 'model';
const initialProvider = typeof prefs?.provider === 'string' && prefs.provider ? prefs.provider : 'all';
const initialShowAllLegend = typeof prefs?.showAllLegend === 'boolean' ? prefs.showAllLegend : false;
const initialModelSort = VALID_MODEL_SORTS.includes(prefs?.modelSort) ? prefs.modelSort : 'tokens';
const initialModelOrder = VALID_MODEL_ORDERS.includes(prefs?.modelOrder) ? prefs.modelOrder : 'desc';
const initialShareScope = hasQueryShareScope
  ? rawQueryShareScope
  : hasQueryUsers
    ? 'custom'
    : (typeof prefs?.shareScope === 'string' ? prefs.shareScope : '');
const initialShareMonth = hasQueryMonth
  ? rawQueryMonth
  : (typeof prefs?.shareMonth === 'string' && /^\d{4}-\d{2}$/.test(prefs.shareMonth) ? prefs.shareMonth : '');
const initialShareClient = hasQueryClients
  ? rawQueryClients
  : (typeof prefs?.shareClient === 'string' && prefs.shareClient ? prefs.shareClient : 'all');
const initialShareUsersSaved = hasQueryUsers || Boolean(prefs?.shareUsersSaved);
const initialShareUsersSet = hasQueryUsers
  ? new Set(initialShareUsers)
  : (prefs?.shareUsersSaved && Array.isArray(prefs.shareSelectedUsers)
    ? new Set(prefs.shareSelectedUsers.filter((s) => typeof s === 'string' && s))
    : new Set());
const initialShareMetric = VALID_METRICS.includes(prefs?.shareMetric) ? prefs.shareMetric : 'tokens';
const initialShareCurveMode = VALID_CURVE_MODES.includes(prefs?.shareCurveMode) ? prefs.shareCurveMode : 'daily';
const initialShareShowCycles = typeof prefs?.shareShowCycles === 'boolean' ? prefs.shareShowCycles : true;
const initialChartQuotaOverlay = typeof prefs?.chartQuotaOverlay === 'string' && prefs.chartQuotaOverlay ? prefs.chartQuotaOverlay : 'auto';
const initialShareHiddenUsers = Array.isArray(prefs?.shareHiddenUsers)
  ? new Set(prefs.shareHiddenUsers.filter((s) => typeof s === 'string' && s))
  : new Set();
const initialQuotaProvider = hasQueryQProv
  ? rawQueryQProv
  : hasQueryQAcct
    ? 'all'
    : (VALID_QUOTA_PROVIDERS.includes(prefs?.quotaProvider) ? prefs.quotaProvider : 'all');
const initialQuotaKind = hasQueryQKind
  ? rawQueryQKind
  : (VALID_QUOTA_KINDS.includes(prefs?.quotaKind) ? prefs.quotaKind : '5h');
const initialQuotaAccount = hasQueryQAcct
  ? rawQueryQAcct
  : (typeof prefs?.quotaAccount === 'string' ? prefs.quotaAccount : '');
const initialQuotaPool = hasQueryQPool
  ? rawQueryQPool
  : (typeof prefs?.quotaPool === 'string' ? prefs.quotaPool : '');

const state = {
  lang: language,
  theme: savedTheme === 'light' ? 'light' : 'dark',
  user: initialUser,
  device: initialDevice,
  modelSort: initialModelSort,
  modelOrder: initialModelOrder,
  tab: initialTab,
  period: initialPeriod,
  data: null,
  day: '',
  year: initialYear,
  heatView: initialHeatView,
  color: initialColor,
  metric: initialMetric,
  average: initialAverage,
  newest: initialNewest,
  provider: initialProvider,
  chartGroup: initialChartGroup,
  showAllLegend: initialShowAllLegend,
  hiddenSeriesByKey: sanitizeHiddenSeriesByKey(prefs?.hiddenSeriesByKey),
  hiddenSeries: new Set(),
  chartOrder: [],
  chartVisibleOrder: [],
  chartVisibleSet: new Set(),
  fetching: false,
  chartRows: [],
  chartPlot: { left: 50, width: 1 },
  chartVbWidth: 750,
  chartQuotaOverlay: initialChartQuotaOverlay,
  usageSelectedCycleKey: '',
  usageActiveBands: [],
  usageActiveBandSeries: null,
  shareScope: initialShareScope,
  shareMonth: initialShareMonth,
  shareClient: initialShareClient,
  shareSelectedUsers: initialShareUsersSet,
  shareUsersSaved: initialShareUsersSaved,
  shareMetric: initialShareMetric,
  shareCurveMode: initialShareCurveMode,
  shareShowCycles: initialShareShowCycles,
  shareSelectedCycleKey: '',
  shareActiveBands: [],
  shareActiveBandSeries: null,
  shareHiddenUsers: initialShareHiddenUsers,
  shareInitialized: false,
  shareChartRows: [],
  shareChartVisibleOrder: [],
  shareChartVisibleSet: new Set(),
  shareChartOrder: [],
  shareChartPlot: { left: 50, width: 1 },
  shareChartVbWidth: 700,
  quotaProvider: initialQuotaProvider,
  quotaKind: initialQuotaKind,
  quotaAccount: initialQuotaAccount,
  quotaPool: initialQuotaPool,
  quotaWindowKey: '',
  quotaChartPoints: [],
  quotaChartWindow: null,
  quotaChartSeries: null,
  quotaChartWindowMin: 300,
  quotaChartPlot: { left: 44, width: 1, top: 18, bottom: 220 },
  quotaChartVbWidth: 760,
  quotaChartTone: 'ok'
};
lastTab = state.tab;
lastUserForControls = state.user;

function legendContextKey() {
  if (state.user === 'all') return 'overview';
  const prov = state.chartGroup === 'account' ? 'all' : state.provider;
  return `user:${state.user}:${state.chartGroup}:${prov}`;
}

function restoreHiddenSeriesForContext() {
  const saved = state.hiddenSeriesByKey[legendContextKey()];
  state.hiddenSeries = new Set(Array.isArray(saved) ? saved.filter((s) => typeof s === 'string' && s) : []);
}

function syncHiddenSeriesToMap() {
  const key = legendContextKey();
  delete state.hiddenSeriesByKey[key];
  if (state.hiddenSeries.size > 0) {
    state.hiddenSeriesByKey[key] = [...state.hiddenSeries];
    const keys = Object.keys(state.hiddenSeriesByKey);
    while (keys.length > MAX_HIDDEN_SERIES_KEYS) {
      delete state.hiddenSeriesByKey[keys.shift()];
    }
  }
}

function savePrefs() {
  syncHiddenSeriesToMap();
  const payload = {
    v: 1,
    tab: state.tab,
    user: state.user,
    device: state.device,
    period: state.period,
    heatView: state.heatView,
    year: state.year,
    color: state.color,
    metric: state.metric,
    average: state.average,
    newest: state.newest,
    chartGroup: state.chartGroup,
    provider: state.provider,
    showAllLegend: state.showAllLegend,
    modelSort: state.modelSort,
    modelOrder: state.modelOrder,
    shareScope: state.shareScope,
    shareMonth: state.shareMonth,
    shareClient: state.shareClient,
    shareSelectedUsers: [...state.shareSelectedUsers],
    shareUsersSaved: state.shareUsersSaved,
    shareMetric: state.shareMetric,
    shareCurveMode: state.shareCurveMode,
    shareShowCycles: state.shareShowCycles,
    chartQuotaOverlay: state.chartQuotaOverlay,
    shareHiddenUsers: [...state.shareHiddenUsers],
    quotaProvider: state.quotaProvider,
    quotaKind: state.quotaKind,
    quotaAccount: state.quotaAccount,
    quotaPool: state.quotaPool,
    hiddenSeriesByKey: state.hiddenSeriesByKey
  };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(payload));
  } catch {}
}

function syncUrl() {
  const url = new URL(location.href);
  const isShareMode = state.tab === 'share' && state.user === 'all';
  const isOverviewQuotaMode = state.tab === 'quota' && state.user === 'all';
  if (state.user === 'all') url.searchParams.delete('user');
  else url.searchParams.set('user', state.user);

  if (state.device === 'all' || isShareMode || isOverviewQuotaMode) url.searchParams.delete('device');
  else url.searchParams.set('device', state.device);

  if (state.tab === 'usage') url.searchParams.delete('tab');
  else url.searchParams.set('tab', state.tab);

  if (isShareMode) {
    if (state.shareScope) url.searchParams.set('shareScope', state.shareScope);
    else url.searchParams.delete('shareScope');

    if (state.shareMonth) url.searchParams.set('month', state.shareMonth);
    else url.searchParams.delete('month');

    const isAcctMode = latestMonthlyShare?.mode === 'accounts'
      || state.shareScope.startsWith('account:')
      || (state.shareScope.startsWith('group:') && (state.data?.groups || []).find((g) => g.id === state.shareScope.slice(6))?.mode === 'accounts');
    if (!isAcctMode && state.shareClient && state.shareClient !== 'all') {
      url.searchParams.set('clients', state.shareClient);
    } else {
      url.searchParams.delete('clients');
    }

    if (state.shareScope === 'custom' && state.shareSelectedUsers.size > 0) {
      url.searchParams.set('users', [...state.shareSelectedUsers].join(','));
    } else {
      url.searchParams.delete('users');
    }
  } else {
    url.searchParams.delete('shareScope');
    url.searchParams.delete('month');
    url.searchParams.delete('clients');
    url.searchParams.delete('users');
  }

  if (state.tab === 'quota') {
    if (state.quotaProvider && state.quotaProvider !== 'all') url.searchParams.set('qprov', state.quotaProvider);
    else url.searchParams.delete('qprov');

    if (state.quotaKind) url.searchParams.set('qkind', state.quotaKind);
    else url.searchParams.delete('qkind');

    if (state.quotaAccount) url.searchParams.set('qacct', state.quotaAccount);
    else url.searchParams.delete('qacct');

    if (state.quotaPool) url.searchParams.set('qpool', state.quotaPool);
    else url.searchParams.delete('qpool');
  } else {
    url.searchParams.delete('qprov');
    url.searchParams.delete('qkind');
    url.searchParams.delete('qacct');
    url.searchParams.delete('qpool');
  }

  const nextSearch = url.search.replace(/%3A/gi, ':').replace(/%2C/gi, ',');
  const nextHref = url.pathname + nextSearch + url.hash;
  const curHref = location.pathname + location.search + location.hash;
  if (nextHref !== curHref) history.replaceState(null, '', nextHref);
}

function syncFormInputsFromState() {
  if ($('heat-color')) $('heat-color').value = state.color;
  if ($('chart-display')) $('chart-display').value = state.average ? 'average' : 'daily';
  if ($('chart-group')) $('chart-group').value = state.chartGroup;
  if ($('newest-first')) $('newest-first').checked = state.newest;
  if ($('share-show-cycles')) $('share-show-cycles').checked = state.shareShowCycles;
  const overlayEl = $('chart-quota-overlay');
  if (overlayEl && [...overlayEl.options].some((o) => o.value === state.chartQuotaOverlay)) {
    overlayEl.value = state.chartQuotaOverlay;
  }
}

restoreHiddenSeriesForContext();
let latestMonthlyShare = null;
let dataVersion = 0;
let userById = new Map();
let userIndexById = new Map();
let deviceById = new Map();
let allDevicesList = [];
let userDevicesMap = new Map();
let deviceIndexByScope = new Map();
let accountById = new Map();
let accountIndexById = new Map();
let quotaAccountById = new Map();
let latestQuotaSelection = null;
const quotaFmtCache = new Map();
const dayStartSecCache = new Map();
const tzPartsFmtCache = new Map();
let usersCacheKey = '';
let usersCacheVal = null;
let mergeRowsCacheKey = '';
let mergeRowsCacheVal = null;
const periodSummaryCache = new Map();
let chartDataCacheKey = '';
let chartDataCacheVal = null;
let cachedTodayTz = '';
let cachedTodayFmt = null;
let cachedDateLang = '';
let cachedDateShortFmt = null;
let cachedDateLongFmt = null;
let cachedMonthShortFmt = null;
let cachedMonthDayFmt = null;
const dateTimeFmtCache = new Map();

function ensureDateFormats() {
  if (cachedDateLang === state.lang && cachedDateShortFmt) return;
  cachedDateLang = state.lang;
  const loc = state.lang === 'zh' ? 'zh-CN' : 'en-US';
  cachedDateShortFmt = new Intl.DateTimeFormat(loc, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  cachedDateLongFmt = new Intl.DateTimeFormat(loc, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
  cachedMonthShortFmt = new Intl.DateTimeFormat(loc, { month: 'short', timeZone: 'UTC' });
  cachedMonthDayFmt = new Intl.DateTimeFormat(loc, { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

const timezone = () => state.data?.timeZone || 'Asia/Shanghai';
const today = () => {
  const tz = timezone();
  if (tz !== cachedTodayTz || !cachedTodayFmt) {
    cachedTodayTz = tz;
    cachedTodayFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  }
  return cachedTodayFmt.format(new Date());
};
const shift = (day, delta) => new Date(Date.parse(day + 'T12:00:00Z') + delta * 86400000).toISOString().slice(0, 10);
const dateLabel = (day, long = false) => {
  ensureDateFormats();
  return (long ? cachedDateLongFmt : cachedDateShortFmt).format(new Date(day + 'T12:00:00Z'));
};
const monthLabel = (day) => {
  ensureDateFormats();
  return cachedMonthShortFmt.format(new Date(day + 'T12:00:00Z'));
};
const monthDayLabel = (day) => {
  ensureDateFormats();
  return cachedMonthDayFmt.format(new Date(day + 'T12:00:00Z'));
};
const formatDateTime = (iso, tz, hour12) => {
  const key = `${state.lang}|${tz || ''}|${hour12 === undefined ? '' : hour12}`;
  let fmt = dateTimeFmtCache.get(key);
  if (!fmt) {
    if (dateTimeFmtCache.size > 16) dateTimeFmtCache.clear();
    const opts = { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' };
    if (hour12 !== undefined) opts.hour12 = hour12;
    fmt = new Intl.DateTimeFormat(state.lang === 'zh' ? 'zh-CN' : 'en-US', opts);
    dateTimeFmtCache.set(key, fmt);
  }
  return fmt.format(new Date(iso));
};

function normalizeBreakdownInPlace(map) {
  if (!map || typeof map !== 'object') return;
  for (const entry of Object.values(map)) {
    if (entry && entry.unclassifiedTokens === undefined) entry.unclassifiedTokens = 0;
  }
}

function normalizeHistoryRowV2(row) {
  if (!row || typeof row !== 'object') return;
  if (row.unclassifiedTokens === undefined) row.unclassifiedTokens = 0;
  if (row.perClient) normalizeBreakdownInPlace(row.perClient);
  if (row.perModel) normalizeBreakdownInPlace(row.perModel);
}

function mergeHistoryBuckets(rowLists, key, bucketOf, isV2) {
  const byBucket = Object.create(null);
  const order = [];
  for (const list of rowLists) {
    for (const src of list || []) {
      const bucket = bucketOf(src);
      if (!bucket) continue;
      let dst = byBucket[bucket];
      if (!dst) {
        dst = {
          [key]: bucket,
          tokens: 0, cost: 0, unpricedTokens: 0, messages: 0,
          cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, unclassifiedTokens: 0,
          perClient: Object.create(null), perModel: Object.create(null)
        };
        byBucket[bucket] = dst;
        order.push(bucket);
      }
      const tokens = src.tokens || 0;
      dst.tokens += tokens;
      dst.cost += src.cost || 0;
      dst.unpricedTokens += src.unpricedTokens || 0;
      dst.messages += src.messages || 0;
      dst.cacheReadTokens += src.cacheReadTokens || 0;
      dst.cacheWriteTokens += src.cacheWriteTokens || 0;
      dst.outputTokens += src.outputTokens || 0;
      dst.unclassifiedTokens += isV2 ? (src.unclassifiedTokens ?? 0) : (src.unclassifiedTokens ?? tokens);
      for (const mapKey of ['perClient', 'perModel']) {
        const srcMap = src[mapKey];
        if (!srcMap) continue;
        const dstMap = dst[mapKey];
        for (const [label, entry] of Object.entries(srcMap)) {
          if (!entry) continue;
          let acc = dstMap[label];
          if (!acc) {
            acc = { tokens: 0, cost: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, unclassifiedTokens: 0 };
            dstMap[label] = acc;
          }
          const eTokens = entry.tokens || 0;
          acc.tokens += eTokens;
          acc.cost += entry.cost || 0;
          acc.cacheReadTokens += entry.cacheReadTokens || 0;
          acc.cacheWriteTokens += entry.cacheWriteTokens || 0;
          acc.outputTokens += entry.outputTokens || 0;
          acc.unclassifiedTokens += isV2 ? (entry.unclassifiedTokens ?? 0) : (entry.unclassifiedTokens ?? eTokens);
        }
      }
    }
  }
  order.sort();
  return order.map((b) => byBucket[b]);
}

function combineRawPeriods(sources) {
  const result = emptyPeriod();
  for (const source of sources) {
    if (!source) continue;
    result.componentsAvailable &&= (source.totalTokens || 0) === 0 || Boolean(source.componentsAvailable);
    result.totalTokens += source.totalTokens || 0;
    result.costUsd += source.costUsd || 0;
    result.cacheReadTokens += source.cacheReadTokens || 0;
    result.cacheWriteTokens += source.cacheWriteTokens || 0;
    result.outputTokens += source.outputTokens || 0;
    result.unclassifiedTokens += source.unclassifiedTokens || 0;
    result.unpricedTokens += source.unpricedTokens || 0;
    for (const mapKey of ['clients', 'clientCosts', 'models', 'modelCosts', 'modelCacheReads', 'modelCacheWrites', 'modelOutputs', 'modelUnclassifiedTokens']) {
      const srcMap = source[mapKey];
      if (!srcMap) continue;
      const dstMap = result[mapKey];
      for (const [label, count] of Object.entries(srcMap)) dstMap[label] = (dstMap[label] || 0) + count;
    }
  }
  return result;
}

function normalizeStats(raw) {
  if (!raw || typeof raw !== 'object') return raw;
  const isV2 = raw.schemaVersion === 2;
  if (!Array.isArray(raw.users)) raw.users = [];
  if (!raw.history || typeof raw.history !== 'object') raw.history = {};
  for (const user of raw.users) {
    if (!Array.isArray(user.devices)) user.devices = [];
    if (!user.periods || typeof user.periods !== 'object') user.periods = {};
    if (!user.periods.allTime) user.periods.allTime = emptyPeriod();
    if (!user.periods.month) user.periods.month = emptyPeriod();
    for (const dev of user.devices) {
      if (!dev.periods || typeof dev.periods !== 'object') dev.periods = {};
      if (!dev.periods.allTime) dev.periods.allTime = emptyPeriod();
      if (!dev.periods.month) dev.periods.month = emptyPeriod();
      if (!dev.history || typeof dev.history !== 'object') dev.history = { daily: [], monthly: [] };
      if (!Array.isArray(dev.history.daily)) dev.history.daily = [];
      if (isV2) {
        for (const row of dev.history.daily) normalizeHistoryRowV2(row);
        if (dev.accountHistory && typeof dev.accountHistory === 'object') {
          for (const rows of Object.values(dev.accountHistory)) {
            for (const row of rows || []) normalizeHistoryRowV2(row);
          }
        }
      }
      if (!Array.isArray(dev.history.monthly)) {
        dev.history.monthly = mergeHistoryBuckets([dev.history.daily], 'month', (r) => typeof r?.date === 'string' ? r.date.slice(0, 7) : '', isV2);
      } else if (isV2) {
        for (const row of dev.history.monthly) normalizeHistoryRowV2(row);
      }
    }
    const uHist = raw.history[user.id] || (raw.history[user.id] = {});
    if (!Array.isArray(uHist.daily)) {
      if (user.devices.length === 0) uHist.daily = [];
      else if (user.devices.length === 1) uHist.daily = user.devices[0].history.daily;
      else uHist.daily = mergeHistoryBuckets(user.devices.map((d) => d.history.daily), 'date', (r) => r?.date || '', isV2);
    } else if (isV2) {
      for (const row of uHist.daily) normalizeHistoryRowV2(row);
    }
    if (isV2 && uHist.accounts?.daily && typeof uHist.accounts.daily === 'object') {
      for (const rows of Object.values(uHist.accounts.daily)) {
        for (const row of rows || []) normalizeHistoryRowV2(row);
      }
    }
  }
  if (!raw.periods || typeof raw.periods !== 'object') {
    raw.periods = {
      month: combineRawPeriods(raw.users.map((u) => u.periods?.month)),
      allTime: combineRawPeriods(raw.users.map((u) => u.periods?.allTime))
    };
  }
  return raw;
}

function setStatsData(raw) {
  const prevTz = state.data?.timeZone || 'Asia/Shanghai';
  state.data = normalizeStats(raw);
  dataVersion++;
  usersCacheKey = '';
  usersCacheVal = null;
  mergeRowsCacheKey = '';
  mergeRowsCacheVal = null;
  periodSummaryCache.clear();
  chartDataCacheKey = '';
  chartDataCacheVal = null;
  lastProviderSelectKey = '';
  lastQuotaOverlaySelectKey = '';
  lastDeviceSelectKey = '';
  lastHeatYearKey = '';
  if ((state.data?.timeZone || 'Asia/Shanghai') !== prevTz) {
    cachedTodayTz = '';
    cachedTodayFmt = null;
    dateTimeFmtCache.clear();
    quotaFmtCache.clear();
    dayStartSecCache.clear();
    tzPartsFmtCache.clear();
  }
  userById = new Map();
  userIndexById = new Map();
  deviceById = new Map();
  allDevicesList = [];
  userDevicesMap = new Map();
  deviceIndexByScope = new Map();
  const allDevIdx = new Map();
  deviceIndexByScope.set('all', allDevIdx);
  const allUsers = state.data?.users || [];
  for (let i = 0; i < allUsers.length; i++) {
    const user = allUsers[i];
    userById.set(user.id, user);
    userIndexById.set(user.id, i);
    const uDevs = [];
    const uDevIdx = new Map();
    for (let j = 0; j < (user.devices || []).length; j++) {
      const dev = { ...user.devices[j], owner: user.name };
      uDevs.push(dev);
      uDevIdx.set(dev.id, j);
      allDevIdx.set(dev.id, allDevicesList.length);
      allDevicesList.push(dev);
      deviceById.set(dev.id, dev);
    }
    userDevicesMap.set(user.id, uDevs);
    deviceIndexByScope.set(user.id, uDevIdx);
  }
  accountById = new Map();
  accountIndexById = new Map();
  const allAccounts = state.data?.accounts || [];
  for (let i = 0; i < allAccounts.length; i++) {
    accountById.set(allAccounts[i].id, allAccounts[i]);
    accountIndexById.set(allAccounts[i].id, i);
  }
  quotaAccountById = new Map();
  const qAccounts = state.data?.quotaWindows?.accounts || [];
  for (let i = 0; i < qAccounts.length; i++) {
    if (qAccounts[i]?.id) quotaAccountById.set(qAccounts[i].id, qAccounts[i]);
  }
}

const availableUsers = () => {
  if (state.user === 'all') return state.data.users;
  const user = userById.get(state.user);
  return user ? [user] : [];
};
const availableDevices = () => state.user === 'all' ? allDevicesList : (userDevicesMap.get(state.user) || []);
function users() {
  const key = `${dataVersion}|${state.user}|${state.device}`;
  if (key === usersCacheKey && usersCacheVal) return usersCacheVal;
  let result;
  if (state.device === 'all') {
    result = availableUsers();
  } else {
    result = [];
    for (const user of availableUsers()) {
      const device = user.devices.find((entry) => entry.id === state.device);
      if (device) result.push({ ...user, periods: device.periods, devices: [device] });
    }
  }
  usersCacheKey = key;
  usersCacheVal = result;
  return result;
}
const sorted = (map) => Object.entries(map || {}).filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1]);

function color(name) {
  const hash = Array.from(name).reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 0);
  const jitter = ((hash >> 3) % 29) - 14;
  const baseHue = /gpt|codex|openai/.test(name) ? 158 : /claude/.test(name) ? 19 : /deepseek/.test(name) ? 192 : /gemini/.test(name) ? 264 : 205 + hash % 70;
  const hue = (baseHue + jitter + 360) % 360;
  const sat = 54 + ((hash >> 5) % 20);
  const light = 46 + (hash % 18);
  return `hsl(${hue} ${sat}% ${light}%)`;
}

const userColor = (id) => {
  const index = userIndexById.get(id) ?? 0;
  return USER_COLORS[index % USER_COLORS.length];
};
const deviceColor = (id) => {
  const index = deviceIndexByScope.get(state.user)?.get(id) ?? 0;
  return USER_COLORS[index % USER_COLORS.length];
};
const accountAlias = (id) => {
  if (id === 'unattributed') return t('Unattributed');
  return accountById.get(id)?.alias || id;
};
const accountColor = (id) => {
  if (id === 'unattributed') return '#737e90';
  const index = accountIndexById.get(id) ?? 0;
  return USER_COLORS[index % USER_COLORS.length];
};
const userHasAgyAccounts = (userId) => {
  if (!userId || userId === 'all') return false;
  const daily = state.data?.history?.[userId]?.accounts?.daily;
  return Boolean(daily && Object.keys(daily).length > 0);
};
const chartLabel = (label) => {
  if (state.user === 'all') return userById.get(label)?.name || label;
  if (state.chartGroup === 'device') return deviceById.get(label)?.name || label;
  if (state.chartGroup === 'account') return accountAlias(label);
  return LABELS[label] || t(label);
};
const chartColor = (label) => {
  if (state.user === 'all') return userColor(label);
  if (state.chartGroup === 'device') return deviceColor(label);
  if (state.chartGroup === 'account') return accountColor(label);
  return color(label);
};

function mergeRows(selectedUsers) {
  const useCache = selectedUsers === undefined;
  const key = useCache ? `${dataVersion}|${state.user}|${state.device}` : '';
  if (useCache && key === mergeRowsCacheKey && mergeRowsCacheVal) return mergeRowsCacheVal;
  const list = useCache ? users() : selectedUsers;
  const isV2 = state.data?.schemaVersion === 2;
  const result = new Map();
  for (const user of list) {
    const daily = (state.device === 'all' ? state.data.history[user.id]?.daily : user.devices[0]?.history?.daily) || [];
    for (const source of daily) {
      let row = result.get(source.date);
      if (!row) {
        row = { date: source.date, tokens: 0, cost: 0, messages: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, unclassifiedTokens: 0, perClient: Object.create(null), perModel: Object.create(null), perUser: Object.create(null) };
        result.set(source.date, row);
      }
      row.perUser[user.id] = source;
      const srcTokens = source.tokens || 0;
      row.tokens += srcTokens;
      row.cost += source.cost || 0;
      row.messages += source.messages || 0;
      row.cacheReadTokens += source.cacheReadTokens || 0;
      row.cacheWriteTokens += source.cacheWriteTokens || 0;
      row.outputTokens += source.outputTokens || 0;
      row.unclassifiedTokens += isV2 ? (source.unclassifiedTokens ?? 0) : (source.unclassifiedTokens ?? srcTokens);
      for (const mapKey of ['perClient', 'perModel']) {
        const srcMap = source[mapKey];
        if (!srcMap) continue;
        const dstMap = row[mapKey];
        for (const [label, entry] of Object.entries(srcMap)) {
          let old = dstMap[label];
          if (!old) {
            old = { tokens: 0, cost: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, unclassifiedTokens: 0 };
            dstMap[label] = old;
          }
          const eTokens = entry.tokens || 0;
          old.tokens += eTokens;
          old.cost += entry.cost || 0;
          old.cacheReadTokens += entry.cacheReadTokens || 0;
          old.cacheWriteTokens += entry.cacheWriteTokens || 0;
          old.outputTokens += entry.outputTokens || 0;
          old.unclassifiedTokens += isV2 ? (entry.unclassifiedTokens ?? 0) : (entry.unclassifiedTokens ?? eTokens);
        }
      }
    }
  }
  if (useCache) {
    mergeRowsCacheKey = key;
    mergeRowsCacheVal = result;
  }
  return result;
}

function bounds(mode = state.period) {
  const end = today();
  if (mode === '7d') return [shift(end, -6), end];
  if (mode === '30d') return [shift(end, -29), end];
  if (mode === 'month') return [end.slice(0, 7) + '-01', end];
  if (mode === 'last-month') { const last = shift(end.slice(0, 7) + '-01', -1); return [last.slice(0, 7) + '-01', last]; }
  const dates = [...mergeRows().keys()].sort();
  const cutoff = shift(end, -365);
  return [dates.length && dates[0] < cutoff ? dates[0] : cutoff, end];
}

function emptyPeriod() { return { totalTokens: 0, costUsd: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, unclassifiedTokens: 0, unpricedTokens: 0, componentsAvailable: true, clients: Object.create(null), clientCosts: Object.create(null), models: Object.create(null), modelCosts: Object.create(null), modelCacheReads: Object.create(null), modelCacheWrites: Object.create(null), modelOutputs: Object.create(null), modelUnclassifiedTokens: Object.create(null) }; }

function periodSummary(mode = state.period) {
  const key = `${dataVersion}|${state.user}|${state.device}|${mode}|${today()}`;
  const cached = periodSummaryCache.get(key);
  if (cached) return cached;
  const result = emptyPeriod();
  if (mode === 'lifetime' || mode === 'month') {
    const pKey = mode === 'lifetime' ? 'allTime' : 'month';
    for (const user of users()) {
      const source = user.periods?.[pKey];
      if (!source) continue;
      result.componentsAvailable &&= (source.totalTokens || 0) === 0 || Boolean(source.componentsAvailable);
      result.totalTokens += source.totalTokens || 0;
      result.costUsd += source.costUsd || 0;
      result.cacheReadTokens += source.cacheReadTokens || 0;
      result.cacheWriteTokens += source.cacheWriteTokens || 0;
      result.outputTokens += source.outputTokens || 0;
      result.unclassifiedTokens += source.unclassifiedTokens || 0;
      result.unpricedTokens += source.unpricedTokens || 0;
      for (const mapKey of ['clients', 'clientCosts', 'models', 'modelCosts', 'modelCacheReads', 'modelCacheWrites', 'modelOutputs', 'modelUnclassifiedTokens']) {
        const srcMap = source[mapKey];
        if (!srcMap) continue;
        const dstMap = result[mapKey];
        for (const [label, count] of Object.entries(srcMap)) dstMap[label] = (dstMap[label] || 0) + count;
      }
    }
  } else {
    const [start, end] = bounds(mode);
    for (const [date, row] of mergeRows()) if (date >= start && date <= end) {
      result.totalTokens += row.tokens; result.costUsd += row.cost;
      result.cacheReadTokens += row.cacheReadTokens || 0;
      result.cacheWriteTokens += row.cacheWriteTokens || 0;
      result.outputTokens += row.outputTokens || 0;
      result.unclassifiedTokens += row.unclassifiedTokens || 0;
      for (const [label, count] of Object.entries(row.perClient)) {
        result.clients[label] = (result.clients[label] || 0) + count.tokens;
        result.clientCosts[label] = (result.clientCosts[label] || 0) + count.cost;
      }
      for (const [label, count] of Object.entries(row.perModel)) {
        result.models[label] = (result.models[label] || 0) + count.tokens;
        result.modelCosts[label] = (result.modelCosts[label] || 0) + count.cost;
        result.modelCacheReads[label] = (result.modelCacheReads[label] || 0) + (count.cacheReadTokens || 0);
        result.modelCacheWrites[label] = (result.modelCacheWrites[label] || 0) + (count.cacheWriteTokens || 0);
        result.modelOutputs[label] = (result.modelOutputs[label] || 0) + (count.outputTokens || 0);
        result.modelUnclassifiedTokens[label] = (result.modelUnclassifiedTokens[label] || 0) + (count.unclassifiedTokens || 0);
      }
    }
  }
  if (periodSummaryCache.size > 32) periodSummaryCache.clear();
  periodSummaryCache.set(key, result);
  return result;
}

function relative(value) {
  if (!value) return state.lang === 'zh' ? '尚未同步' : 'not synced';
  const seconds = Math.max(0, (Date.now() - Date.parse(value)) / 1000);
  if (state.lang === 'zh') return seconds < 60 ? '刚刚' : seconds < 3600 ? Math.floor(seconds / 60) + '分钟前' : seconds < 86400 ? Math.floor(seconds / 3600) + '小时前' : Math.floor(seconds / 86400) + '天前';
  return seconds < 60 ? 'just now' : seconds < 3600 ? Math.floor(seconds / 60) + 'm ago' : seconds < 86400 ? Math.floor(seconds / 3600) + 'h ago' : Math.floor(seconds / 86400) + 'd ago';
}

function renderProfile({ syncNav = true, skipStats = false } = {}) {
  const selected = users(), all = periodSummary('lifetime'), people = state.user === 'all';
  const tabItems = [{ id: 'all', name: 'OVERVIEW' }, ...state.data.users];
  const tabsEl = $('user-tabs');
  const existingButtons = [...tabsEl.querySelectorAll('button[data-user]')];
  const sameUsers = existingButtons.length === tabItems.length && existingButtons.every((btn, i) => btn.dataset.user === tabItems[i].id);
  if (sameUsers) {
    existingButtons.forEach((btn, i) => {
      const active = state.user === tabItems[i].id;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active);
      btn.textContent = tabItems[i].id === 'all' ? t(tabItems[i].name) : tabItems[i].name;
    });
  } else {
    tabsEl.innerHTML = tabItems.map((user) => `<button data-user="${esc(user.id)}" class="${state.user === user.id ? 'active' : ''}" aria-pressed="${state.user === user.id}">${esc(user.id === 'all' ? t(user.name) : user.name)}</button>`).join('');
  }
  if (syncNav) syncIndicator(tabsEl, 'button.active', 'nav-indicator', !sameUsers);
  const devices = selected.flatMap((user) => user.devices);
  const last = devices.map((device) => device.updatedAt).filter(Boolean).sort().at(-1);
  $('updated-at').textContent = last ? t('Updated') + ' ' + formatDateTime(last, timezone(), state.lang !== 'zh') : t('Waiting for first sync');
  $('display-timezone').textContent = timezone();
  renderUploadSummary();
  const devSelectKey = `${dataVersion}|${state.user}|${state.lang}`;
  if (devSelectKey !== lastDeviceSelectKey) {
    lastDeviceSelectKey = devSelectKey;
    $('device-select').innerHTML = `<option value="all">${t('All devices')}</option>` + availableDevices().map((device) => `<option value="${esc(device.id)}">${esc((state.user === 'all' ? device.owner + ' · ' : '') + device.name)}</option>`).join('');
  }
  $('device-select').value = state.device;
  $('device-select').setAttribute('aria-label', t('Device filter'));
  if (skipStats) return { sameUsers };
  $('profile-name').textContent = people ? 'Token Usage' : selected[0].name;
  $('profile-avatar').textContent = people ? 'T' : Array.from(selected[0].name)[0].toUpperCase();
  if ($('profile-badge')) $('profile-badge').textContent = t('MULTI-DEVICE');
  $('profile-handle').textContent = people ? t('All users · AI usage tracker') : '@' + selected[0].name;
  $('profile-meta').textContent = `${selected.length} ${t(selected.length === 1 ? 'user' : 'users')} · ${devices.length} ${t(devices.length === 1 ? 'device' : 'devices')}`;
  if ($('profile-stats')) $('profile-stats').classList.remove('is-share-mode');
  if ($('profile-upload-cell')) $('profile-upload-cell').hidden = false;
  if ($('profile-device-cell')) $('profile-device-cell').hidden = false;
  if ($('summary-tokens-label')) $('summary-tokens-label').textContent = t('All-time tokens');
  if ($('summary-cost-label')) $('summary-cost-label').textContent = t('All-time cost');
  if ($('summary-days-label')) $('summary-days-label').innerHTML = `<span>${esc(t('Active days'))}</span><small id="summary-days-scope">${esc(t('(1y)'))}</small>`;
  if ($('summary-devices-label')) $('summary-devices-label').textContent = t('Devices');
  animateNumber('summary-tokens', all.totalTokens, compact, { key: 'tokens' }); $('summary-tokens').title = exact(all.totalTokens);
  animateNumber('summary-cost', all.unpricedTokens && !all.costUsd ? null : all.costUsd, money, { key: 'cost' });
  const nowDay = today(), cutoff1y = shift(nowDay, -364);
  let activeDays1y = 0;
  for (const [date, row] of mergeRows()) if (date >= cutoff1y && date <= nowDay && row.tokens > 0) activeDays1y++;
  animateNumber('summary-days', activeDays1y, (v) => String(Math.round(v)), { key: 'days' });
  animateNumber('summary-devices', devices.length, (v) => String(Math.round(v)), { key: 'devices' });
  document.title = (people ? 'Overview' : selected[0].name) + ' · Token Usage';
  return { sameUsers };
}

function applyShareProfile(report) {
  if (!report || state.tab !== 'share' || state.user !== 'all') return;
  $('profile-name').textContent = report.scopeLabel;
  $('profile-avatar').textContent = Array.from(String(report.scopeLabel || 'S').trim())[0]?.toUpperCase() || 'S';
  if ($('profile-badge')) $('profile-badge').textContent = report.badge || t('Monthly share');
  const baseSubtitle = report.mode === 'accounts'
    ? t('Shared AGY monthly stats')
    : state.shareScope.startsWith('group:')
      ? t('Preset group monthly stats')
      : state.shareScope === 'custom'
        ? t('Custom members monthly stats')
        : t('All members monthly stats');
  const toolSuffix = report.mode !== 'accounts' && state.shareClient && state.shareClient !== 'all'
    ? ' · ' + (state.shareClient === 'agy_gemini' ? 'AGY + Gemini' : (LABELS[state.shareClient] || state.shareClient))
    : '';
  $('profile-handle').textContent = `${report.month} · ${baseSubtitle}${toolSuffix}`;
  $('profile-meta').textContent = `${report.memberCount} ${t(report.memberCount === 1 ? 'member' : 'members')} · ${report.deviceCount} ${t(report.deviceCount === 1 ? 'device' : 'devices')}`;
  if ($('profile-stats')) $('profile-stats').classList.add('is-share-mode');
  if ($('profile-upload-cell')) $('profile-upload-cell').hidden = true;
  if ($('profile-device-cell')) $('profile-device-cell').hidden = true;
  if ($('summary-tokens-label')) $('summary-tokens-label').textContent = t('Monthly tokens');
  if ($('summary-cost-label')) $('summary-cost-label').textContent = t('Estimated cost');
  if ($('summary-days-label')) $('summary-days-label').innerHTML = `<span>${esc(t('Active days'))}</span> <small>(${esc(report.month)})</small>`;
  if ($('summary-devices-label')) $('summary-devices-label').textContent = t('Devices');
  animateNumber('summary-tokens', report.totalTokens, compact, { key: 'tokens' });
  $('summary-tokens').title = exact(report.totalTokens);
  animateNumber('summary-cost', report.totalCostUsd, money, { key: 'cost' });
  animateNumber('summary-days', report.activeDays, (v) => String(Math.round(v)), { key: 'days' });
  animateNumber('summary-devices', report.deviceCount, (v) => String(Math.round(v)), { key: 'devices' });
  document.title = `${report.scopeLabel} · ${report.month} · Token Usage`;
}

function heatDays() {
  const nowDay = today();
  const start = state.year === 'recent' ? shift(nowDay, -364) : state.year + '-01-01';
  const end = state.year === 'recent' || state.year === nowDay.slice(0, 4) ? nowDay : state.year + '-12-31';
  const monday = shift(start, -(new Date(start + 'T12:00:00Z').getUTCDay() + 6) % 7);
  const count = Math.ceil((Date.parse(end) - Date.parse(monday) + 86400000) / (7 * 86400000)) * 7;
  return { start, end, days: Array.from({ length: count }, (_, index) => shift(monday, index)) };
}

function shadeHex(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

function normalizeYaw(deg) {
  return ((deg % 360) + 540) % 360 - 180;
}

function isHeat3dDefault() {
  return Math.abs(normalizeYaw(heat3dCam.yaw - HEAT3D_DEFAULT.yaw)) < 0.5
    && Math.abs(heat3dCam.pitch - HEAT3D_DEFAULT.pitch) < 0.5
    && Math.abs(heat3dCam.dist - HEAT3D_DEFAULT.dist) < 2
    && Math.abs(heat3dCam.tx - HEAT3D_DEFAULT.tx) < 1
    && Math.abs(heat3dCam.ty - HEAT3D_DEFAULT.ty) < 1;
}

function syncHeat3dControls() {
  const resetBtn = $('heat-3d-reset');
  if (resetBtn) resetBtn.disabled = isHeat3dDefault();
  const zoomInBtn = $('heat-3d-zoom-in');
  if (zoomInBtn) zoomInBtn.disabled = heat3dCam.dist <= HEAT3D_MIN_DIST + 1;
  const zoomOutBtn = $('heat-3d-zoom-out');
  if (zoomOutBtn) zoomOutBtn.disabled = heat3dCam.dist >= HEAT3D_MAX_DIST - 1;
}

function stopHeat3dMotion() {
  if (heat3dMotionRaf) { cancelAnimationFrame(heat3dMotionRaf); heat3dMotionRaf = 0; }
}

function reorderHeat3dBars(svg, baseEl, bars) {
  const n = bars.length;
  if (svg.childElementCount === 0) {
    const frag = document.createDocumentFragment();
    frag.appendChild(baseEl);
    for (let i = 0; i < n; i++) {
      bars[i].domIdx = i;
      frag.appendChild(bars[i].g);
    }
    svg.appendChild(frag);
    return;
  }
  if (svg.firstElementChild !== baseEl) svg.insertBefore(baseEl, svg.firstElementChild);

  let sorted = true;
  for (let i = 1; i < n; i++) {
    if (bars[i].domIdx < bars[i - 1].domIdx) { sorted = false; break; }
  }
  if (sorted) return;

  // Longest Increasing Subsequence gives the minimum possible SVG insertBefore moves
  const tails = new Int32Array(n);
  const prev = new Int32Array(n);
  let lisLen = 0;
  for (let i = 0; i < n; i++) {
    const val = bars[i].domIdx;
    let lo = 0, hi = lisLen;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (bars[tails[mid]].domIdx < val) lo = mid + 1;
      else hi = mid;
    }
    prev[i] = lo > 0 ? tails[lo - 1] : -1;
    tails[lo] = i;
    if (lo === lisLen) lisLen++;
  }
  const inLis = new Uint8Array(n);
  for (let k = tails[lisLen - 1]; k !== -1; k = prev[k]) inLis[k] = 1;
  for (let i = n - 1; i >= 0; i--) {
    if (!inLis[i]) svg.insertBefore(bars[i].g, i + 1 < n ? bars[i + 1].g : null);
    bars[i].domIdx = i;
  }
}

function setBarFace(bar, pathEl, dKey, fKey, nextD, nextFill) {
  if (bar[dKey] !== nextD) {
    bar[dKey] = nextD;
    pathEl.setAttribute('d', nextD);
  }
  if (nextD && bar[fKey] !== nextFill) {
    bar[fKey] = nextFill;
    pathEl.setAttribute('fill', nextFill);
  }
}

function drawHeat3D() {
  if (!heat3dScene || state.heatView !== '3d' || state.tab !== 'usage') return;
  const svg = $('heat-3d');
  const { bars, baseEl, palette, rx, ry, halfSize } = heat3dScene;
  const vbW = 680, vbH = 260, cxMid = vbW / 2, cyMid = vbH / 2, focal = 720, tz = 22;
  const yawRad = heat3dCam.yaw * Math.PI / 180;
  const pitchRad = heat3dCam.pitch * Math.PI / 180;
  const cosY = Math.cos(yawRad), sinY = Math.sin(yawRad);
  const cosP = Math.cos(pitchRad), sinP = Math.sin(pitchRad);

  const camX = heat3dCam.tx + heat3dCam.dist * cosP * sinY;
  const camY = heat3dCam.ty + heat3dCam.dist * cosP * cosY;
  const camZ = tz + heat3dCam.dist * sinP;

  const rX = cosY, rY = -sinY;
  const uX = -sinP * sinY, uY = -sinP * cosY, uZ = cosP;
  const fX = -cosP * sinY, fY = -cosP * cosY, fZ = -sinP;

  const camKey = `${heat3dCam.yaw.toFixed(3)}|${heat3dCam.pitch.toFixed(3)}|${heat3dCam.dist.toFixed(2)}|${heat3dCam.tx.toFixed(2)}|${heat3dCam.ty.toFixed(2)}|${state.theme}`;
  const camChanged = camKey !== heat3dScene.lastCamKey;

  let shades = heat3dScene.shades;
  if (camChanged || !shades) {
    // Camera-relative studio key light for smooth 360-degree directional shading
    const lx = -0.40 * rX + 0.56 * uX - 0.72 * fX;
    const ly = -0.40 * rY + 0.56 * uY - 0.72 * fY;
    const lz = 0.56 * uZ - 0.72 * fZ;
    const light = state.theme === 'light';
    const shadeForDot = (d) => Math.max(0.58, Math.min(light ? 1.0 : 1.06, (light ? 0.80 : 0.76) + d * (light ? 0.18 : 0.24)));
    const mTop = shadeForDot(lz);
    const mPosX = shadeForDot(lx), mNegX = shadeForDot(-lx);
    const mPosY = shadeForDot(ly), mNegY = shadeForDot(-ly);
    shades = palette.map((hex) => [
      shadeHex(hex, mTop),
      shadeHex(hex, mPosX),
      shadeHex(hex, mNegX),
      shadeHex(hex, mPosY),
      shadeHex(hex, mNegY)
    ]);
    heat3dScene.shades = shades;
  }

  const projectPoint = (wx, wy, wz, clampNear = false) => {
    const dx = wx - camX, dy = wy - camY, dz = wz - camZ;
    let cz = dx * fX + dy * fY + dz * fZ;
    if (cz <= 15) {
      if (!clampNear) return null;
      cz = 15;
    }
    const cxp = dx * rX + dy * rY;
    const cyp = dx * uX + dy * uY + dz * uZ;
    const inv = focal / cz;
    return [cxMid + cxp * inv, cyMid - cyp * inv];
  };

  if (camChanged) {
    // Update ground base plate behind all bars
    const bx0 = -rx - 8, bx1 = rx + 8, by0 = -ry - 8, by1 = ry + 8;
    const bp0 = projectPoint(bx0, by0, 0, true);
    const bp1 = projectPoint(bx1, by0, 0, true);
    const bp2 = projectPoint(bx1, by1, 0, true);
    const bp3 = projectPoint(bx0, by1, 0, true);
    const nextPoints = `${bp0[0].toFixed(1)},${bp0[1].toFixed(1)} ${bp1[0].toFixed(1)},${bp1[1].toFixed(1)} ${bp2[0].toFixed(1)},${bp2[1].toFixed(1)} ${bp3[0].toFixed(1)},${bp3[1].toFixed(1)}`;
    if (heat3dScene.basePoints !== nextPoints) {
      heat3dScene.basePoints = nextPoints;
      baseEl.setAttribute('points', nextPoints);
    }

    // Exact Euclidean distance-based back-to-front Painter's sort on XY column plane
    for (const bar of bars) {
      const dx = camX - bar.wx, dy = camY - bar.wy;
      bar.distSq = dx * dx + dy * dy;
    }
    bars.sort((a, b) => b.distSq - a.distSq);
    reorderHeat3dBars(svg, baseEl, bars);
  }

  for (const bar of bars) {
    const h = bar.curH;
    if (!camChanged && bar.lastDrawnH === h) continue;
    bar.lastDrawnH = h;

    const x0 = bar.wx - halfSize, x1 = bar.wx + halfSize;
    const y0 = bar.wy - halfSize, y1 = bar.wy + halfSize;

    const b00 = projectPoint(x0, y0, 0), b10 = projectPoint(x1, y0, 0);
    const b11 = projectPoint(x1, y1, 0), b01 = projectPoint(x0, y1, 0);
    const t00 = projectPoint(x0, y0, h), t10 = projectPoint(x1, y0, h);
    const t11 = projectPoint(x1, y1, h), t01 = projectPoint(x0, y1, h);

    if (!b00 || !b10 || !b11 || !b01 || !t00 || !t10 || !t11 || !t01) {
      if (!bar.hidden) { bar.hidden = true; bar.g.style.display = 'none'; }
      continue;
    }
    if (bar.hidden) { bar.hidden = false; bar.g.style.display = ''; }

    const [topFill, posXFill, negXFill, posYFill, negYFill] = shades[bar.level];

    // True per-bar perspective view-vector face culling with incremental attribute diff
    if (camX > x1) {
      setBarFace(bar, bar.pX, 'dX', 'fX', `M${b10[0].toFixed(1)},${b10[1].toFixed(1)}L${b11[0].toFixed(1)},${b11[1].toFixed(1)}L${t11[0].toFixed(1)},${t11[1].toFixed(1)}L${t10[0].toFixed(1)},${t10[1].toFixed(1)}Z`, posXFill);
    } else if (camX < x0) {
      setBarFace(bar, bar.pX, 'dX', 'fX', `M${b01[0].toFixed(1)},${b01[1].toFixed(1)}L${b00[0].toFixed(1)},${b00[1].toFixed(1)}L${t00[0].toFixed(1)},${t00[1].toFixed(1)}L${t01[0].toFixed(1)},${t01[1].toFixed(1)}Z`, negXFill);
    } else {
      setBarFace(bar, bar.pX, 'dX', 'fX', '', '');
    }

    if (camY > y1) {
      setBarFace(bar, bar.pY, 'dY', 'fY', `M${b01[0].toFixed(1)},${b01[1].toFixed(1)}L${b11[0].toFixed(1)},${b11[1].toFixed(1)}L${t11[0].toFixed(1)},${t11[1].toFixed(1)}L${t01[0].toFixed(1)},${t01[1].toFixed(1)}Z`, posYFill);
    } else if (camY < y0) {
      setBarFace(bar, bar.pY, 'dY', 'fY', `M${b10[0].toFixed(1)},${b10[1].toFixed(1)}L${b00[0].toFixed(1)},${b00[1].toFixed(1)}L${t00[0].toFixed(1)},${t00[1].toFixed(1)}L${t10[0].toFixed(1)},${t10[1].toFixed(1)}Z`, negYFill);
    } else {
      setBarFace(bar, bar.pY, 'dY', 'fY', '', '');
    }

    if (camZ > h) {
      setBarFace(bar, bar.pTop, 'dTop', 'fTop', `M${t00[0].toFixed(1)},${t00[1].toFixed(1)}L${t10[0].toFixed(1)},${t10[1].toFixed(1)}L${t11[0].toFixed(1)},${t11[1].toFixed(1)}L${t01[0].toFixed(1)},${t01[1].toFixed(1)}Z`, topFill);
    } else {
      setBarFace(bar, bar.pTop, 'dTop', 'fTop', '', '');
    }
  }

  if (camChanged) {
    heat3dScene.lastCamKey = camKey;
    const yawStr = heat3dCam.yaw.toFixed(1);
    const pitchStr = heat3dCam.pitch.toFixed(1);
    const distStr = String(Math.round(heat3dCam.dist));
    if (heat3dScene.lastYawStr !== yawStr) { heat3dScene.lastYawStr = yawStr; svg.dataset.yaw = yawStr; }
    if (heat3dScene.lastPitchStr !== pitchStr) { heat3dScene.lastPitchStr = pitchStr; svg.dataset.pitch = pitchStr; }
    if (heat3dScene.lastDistStr !== distStr) { heat3dScene.lastDistStr = distStr; svg.dataset.dist = distStr; }
    syncHeat3dControls();
  }
}

function requestHeat3dDraw() {
  if (heat3dDrawRaf) return;
  heat3dDrawRaf = requestAnimationFrame(() => {
    heat3dDrawRaf = 0;
    drawHeat3D();
  });
}

function animateHeat3dTo(target, duration = 280) {
  stopHeat3dMotion();
  const endYaw = target.yaw ?? heat3dCam.yaw;
  const endPitch = Math.max(HEAT3D_MIN_PITCH, Math.min(HEAT3D_MAX_PITCH, target.pitch ?? heat3dCam.pitch));
  const endDist = Math.max(HEAT3D_MIN_DIST, Math.min(HEAT3D_MAX_DIST, target.dist ?? heat3dCam.dist));
  const endTx = target.tx ?? heat3dCam.tx;
  const endTy = target.ty ?? heat3dCam.ty;
  if (reducedMotion()) {
    heat3dCam.yaw = normalizeYaw(endYaw);
    heat3dCam.pitch = endPitch;
    heat3dCam.dist = endDist;
    heat3dCam.tx = endTx;
    heat3dCam.ty = endTy;
    drawHeat3D();
    return;
  }
  const sYaw = heat3dCam.yaw, sPitch = heat3dCam.pitch, sDist = heat3dCam.dist, sTx = heat3dCam.tx, sTy = heat3dCam.ty;
  const dYaw = normalizeYaw(endYaw - sYaw), dPitch = endPitch - sPitch, dDist = endDist - sDist, dTx = endTx - sTx, dTy = endTy - sTy;
  const startTime = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    heat3dCam.yaw = p >= 1 ? normalizeYaw(endYaw) : normalizeYaw(sYaw + dYaw * eased);
    heat3dCam.pitch = p >= 1 ? endPitch : sPitch + dPitch * eased;
    heat3dCam.dist = p >= 1 ? endDist : sDist + dDist * eased;
    heat3dCam.tx = p >= 1 ? endTx : sTx + dTx * eased;
    heat3dCam.ty = p >= 1 ? endTy : sTy + dTy * eased;
    drawHeat3D();
    if (p < 1) heat3dMotionRaf = requestAnimationFrame(step);
    else heat3dMotionRaf = 0;
  };
  heat3dMotionRaf = requestAnimationFrame(step);
}

function resetHeat3dView() {
  if (isHeat3dDefault()) {
    stopHeat3dMotion();
    Object.assign(heat3dCam, HEAT3D_DEFAULT);
    drawHeat3D();
    return;
  }
  animateHeat3dTo(HEAT3D_DEFAULT, 320);
}

function zoomHeat3d(factor) {
  if (!heat3dScene || state.heatView !== '3d') return;
  const nextDist = Math.max(HEAT3D_MIN_DIST, Math.min(HEAT3D_MAX_DIST, heat3dCam.dist * factor));
  animateHeat3dTo({ dist: nextDist }, 220);
}

function selectHeatDayInPlace(nextDay) {
  const prevDay = state.day;
  state.day = nextDay;
  if (prevDay === nextDay) return;
  const light = state.theme === 'light';
  const selStroke = light ? '#1d4ed8' : '#dbeafe';
  const idleStroke = light ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.06)';
  if (heat3dScene) {
    for (const bar of heat3dScene.bars) {
      if (bar.date === prevDay || bar.date === nextDay) {
        const active = bar.date === nextDay;
        bar.pTop.setAttribute('stroke', active ? selStroke : idleStroke);
        bar.pTop.setAttribute('stroke-width', active ? '1.25' : '0.4');
      }
    }
  }
  const prevCell = $('heatmap').querySelector(`[data-day="${prevDay}"]`);
  if (prevCell) { prevCell.classList.remove('selected'); prevCell.setAttribute('tabindex', '-1'); prevCell.setAttribute('aria-pressed', 'false'); }
  const nextCell = $('heatmap').querySelector(`[data-day="${nextDay}"]`);
  if (nextCell && !nextCell.disabled) { nextCell.classList.add('selected'); nextCell.setAttribute('tabindex', '0'); nextCell.setAttribute('aria-pressed', 'true'); }
}

function renderHeat() {
  if (state.tab !== 'usage') {
    dirtyUsage.heat = true;
    dirtyViews.usage = true;
    return;
  }
  if (heat3dRaf) { cancelAnimationFrame(heat3dRaf); heat3dRaf = 0; }
  if (heat3dDrawRaf) { cancelAnimationFrame(heat3dDrawRaf); heat3dDrawRaf = 0; }
  const is3d = state.heatView === '3d';
  if (!is3d) stopHeat3dMotion();
  const rows = mergeRows(), palette = (state.theme === 'light' ? LIGHT_PALETTES : PALETTES)[state.color].slice(), { start, end, days } = heatDays();
  const nowYear = today().slice(0, 4);
  const yearSet = new Set([nowYear]);
  for (const date of rows.keys()) yearSet.add(date.slice(0, 4));
  const years = [...yearSet].sort().reverse();
  const heatYearKey = `${state.lang}|${years.join(',')}`;
  if (heatYearKey !== lastHeatYearKey) {
    lastHeatYearKey = heatYearKey;
    $('heat-year').innerHTML = '<option value="recent">' + t('Recent year') + '</option>' + years.map((year) => `<option>${year}</option>`).join('');
  }
  $('heat-year').value = state.year;

  let peak = 0;
  for (let i = 0; i < days.length; i++) {
    const tok = rows.get(days[i])?.tokens || 0;
    if (tok > peak) peak = tok;
  }
  const heat3dKey = `${state.user}|${state.device}|${state.year}|${state.color}|${state.heatView}`;
  const animate3d = is3d && heat3dKey !== lastHeat3dKey && !reducedMotion();
  lastHeat3dKey = heat3dKey;
  const weeks = days.length / 7;
  const svg3d = $('heat-3d');
  $('heatmap').parentElement.hidden = is3d;
  $('heat-months').hidden = is3d;
  svg3d.toggleAttribute('hidden', !is3d);
  $('heat-3d-bar').toggleAttribute('hidden', !is3d);

  let activeCount = 0;
  const heatScrollKey = `${state.user}|${state.device}|${state.year}|${state.heatView}`;

  if (!is3d) {
    heat3dScene = null;
    if (svg3d.childElementCount > 0) svg3d.replaceChildren();
    let months = '', previous = '';
    const cells = new Array(days.length);
    for (let index = 0; index < days.length; index++) {
      const date = days[index];
      const count = rows.get(date)?.tokens || 0;
      const outside = date < start || date > end;
      if (!outside && count > 0) activeCount++;
      const level = count > 0 ? Math.min(4, 1 + Math.floor(Math.sqrt(count / (peak || 1)) * 3)) : 0;
      if (index % 7 === 0) {
        const month = date.slice(0, 7);
        months += `<span>${month !== previous && (index > 0 || Number(date.slice(8)) <= 7) ? monthLabel(date) : ''}</span>`;
        previous = month;
      }
      const countExact = exact(count);
      const isSelected = date === state.day;
      cells[index] = `<button class="heat-cell${outside ? ' outside' : ''}${isSelected ? ' selected' : ''}" style="background:${palette[level]}" data-day="${date}" tabindex="${isSelected && !outside ? 0 : -1}" aria-pressed="${isSelected}" aria-label="${date}: ${countExact} tokens" title="${date}: ${countExact} tokens"${outside ? ' disabled' : ''}></button>`;
    }
    const heatmapEl = $('heatmap');
    const monthsEl = $('heat-months');
    heatmapEl.innerHTML = cells.join('');
    heatmapEl.style.gridTemplateColumns = `repeat(${weeks},minmax(6px,1fr))`;
    monthsEl.style.gridTemplateColumns = `repeat(${weeks},minmax(6px,1fr))`;
    monthsEl.innerHTML = months;
    if (heatScrollKey !== lastHeatScrollKey) {
      lastHeatScrollKey = heatScrollKey;
      requestAnimationFrame(scrollHeatToEnd);
    } else {
      requestAnimationFrame(() => {
        const scroller = $('heatmap')?.closest('.heat-scroll');
        heatScrollWasOverflow = Boolean(scroller && scroller.scrollWidth > scroller.clientWidth + 1);
      });
    }
  } else {
    lastHeatScrollKey = heatScrollKey;
    heatScrollWasOverflow = false;
    const step = 11, halfSize = 4.5, cx = (weeks - 1) * step / 2, cy = 3 * step;
    const NS = 'http://www.w3.org/2000/svg';
    const baseEl = document.createElementNS(NS, 'polygon');
    baseEl.setAttribute('class', 'heat-3d-base');
    const bars = [];
    const light = state.theme === 'light';
    const selStroke = light ? '#1d4ed8' : '#dbeafe';
    const idleStroke = light ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.06)';
    for (let index = 0; index < days.length; index++) {
      const date = days[index];
      const outside = date < start || date > end;
      if (outside) continue;
      const count = rows.get(date)?.tokens || 0;
      if (count > 0) activeCount++;
      const level = count > 0 ? Math.min(4, 1 + Math.floor(Math.sqrt(count / (peak || 1)) * 3)) : 0;
      const week = Math.floor(index / 7), day = index % 7;
      const targetH = count > 0 ? 5 + Math.pow(count / (peak || 1), .65) * 86 : 1.5;
      const curH = animate3d ? 1.5 : targetH;
      const isSelected = date === state.day;
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('data-day', date);
      g.setAttribute('role', 'button');
      g.setAttribute('aria-label', `${date}: ${exact(count)} tokens`);
      const titleEl = document.createElementNS(NS, 'title');
      titleEl.textContent = `${date}: ${compact(count)} tokens`;
      const pX = document.createElementNS(NS, 'path');
      const pY = document.createElementNS(NS, 'path');
      const pTop = document.createElementNS(NS, 'path');
      pTop.setAttribute('stroke', isSelected ? selStroke : idleStroke);
      pTop.setAttribute('stroke-width', isSelected ? '1.25' : '0.4');
      pTop.setAttribute('stroke-linejoin', 'round');
      g.append(titleEl, pX, pY, pTop);
      bars.push({
        date, g, pX, pY, pTop,
        wx: week * step - cx, wy: day * step - cy, week, targetH, curH, level, distSq: 0, domIdx: -1,
        hidden: false, dX: '', fX: '', dY: '', fY: '', dTop: '', fTop: '', lastDrawnH: -1
      });
    }
    svg3d.setAttribute('viewBox', '0 0 680 260');
    svg3d.replaceChildren();
    heat3dScene = {
      bars, baseEl, palette, rx: cx + halfSize, ry: cy + halfSize, halfSize, weeks,
      basePoints: '', lastCamKey: '', shades: null, lastYawStr: '', lastPitchStr: '', lastDistStr: ''
    };
    drawHeat3D();
    if (animate3d) {
      const active = bars.filter((bar) => bar.targetH > 1.5);
      if (active.length) {
        const startTime = performance.now(), duration = 420;
        const tick = (now) => {
          let pending = false;
          for (const bar of active) {
            const elapsed = now - startTime - bar.week * 4.5;
            if (elapsed <= 0) { pending = true; continue; }
            const p = Math.min(1, elapsed / duration);
            if (p < 1) pending = true;
            const eased = 1 - Math.pow(1 - p, 3);
            bar.curH = p >= 1 ? bar.targetH : 1.5 + (bar.targetH - 1.5) * eased;
          }
          drawHeat3D();
          if (pending) heat3dRaf = requestAnimationFrame(tick);
          else heat3dRaf = 0;
        };
        heat3dRaf = requestAnimationFrame(tick);
      }
    }
  }
  $('heat-active').textContent = activeCount + ' ' + t('active days');
  $('heat-range').textContent = dateLabel(start) + ' – ' + dateLabel(end);
  $('palette-preview').innerHTML = palette.slice(1).map((value) => `<i style="background:${value}"></i>`).join(''); $('heat-scale').innerHTML = palette.map((value) => `<i style="background:${value}"></i>`).join('');
}

function categories(source, total) {
  const read = source.cacheReadTokens || 0, write = source.cacheWriteTokens || 0, output = source.outputTokens || 0;
  const unknown = source.unclassifiedTokens ?? (state.data?.schemaVersion === 2 ? 0 : Math.max(0, total - read - write - output));
  return [['Input', Math.max(0, total - read - write - output - unknown), '#38b7bb'], ['Output', output, '#9177df'], ['Cache read', read, '#3694ff'], ['Cache write', write, '#ebaa64'], ['Unclassified', unknown, '#737e90']];
}

function cacheHit(tokens, cached, output, unknown = 0, available = true) {
  const input = Math.max(0, tokens - output);
  return available && unknown === 0 && input > 0 ? Math.min(1, cached / input) : null;
}

function cacheText(tokens, cached, output, unknown = 0, available = true) {
  const rate = cacheHit(tokens, cached, output, unknown, available);
  return { label: rate === null ? '—' : (rate * 100).toFixed(1) + '%', title: rate === null ? t('Token components were not recorded') : t('Cache read / total input (including cache writes)') + ': ' + exact(cached) + ' / ' + exact(tokens - output) };
}

function renderDay() {
  const row = mergeRows().get(state.day) || { tokens: 0, cost: 0, messages: 0, unclassifiedTokens: 0, perClient: {}, perModel: {} };
  const isV2 = state.data?.schemaVersion === 2;
  $('day-title').textContent = dateLabel(state.day, true);
  animateNumber('day-tokens', row.tokens, (v) => exact(Math.round(v)), { key: 'day-tokens', duration: 280 });
  animateNumber('day-cost', row.cost, money, { key: 'day-cost', duration: 280 });
  $('day-messages').textContent = row.messages || !row.tokens ? exact(row.messages) : '—';
  const overall = cacheText(row.tokens, row.cacheReadTokens || 0, row.outputTokens || 0, row.unclassifiedTokens || 0);
  $('day-cache-hit').textContent = overall.label; $('day-cache-hit').title = overall.title;
  $('day-categories').innerHTML = categories(row, row.tokens).map(([label, value, fill]) => `<div class="category"><span class="category-label"${label === 'Output' ? ` title="${esc(t('Includes reasoning where reported together'))}"` : ''}><i class="color-dot" style="background:${fill}"></i>${t(label)}</span><strong title="${exact(value)}">${compact(value)}</strong></div>`).join('');
  $('day-users-section').hidden = state.user !== 'all';
  $('day-users').innerHTML = state.user === 'all' ? users().map((user) => ({ ...user, tokens: row.perUser?.[user.id]?.tokens || 0 })).sort((a, b) => b.tokens - a.tokens).map((user) => `<div class="breakdown-row"><i class="color-dot" style="background:${userColor(user.id)}"></i><span class="row-name">${esc(user.name)}</span><span class="row-value" title="${exact(user.tokens)}">${compact(user.tokens)}</span></div>`).join('') : '';
  const section = (map, heading) => Object.keys(map).length ? `<div class="breakdown-label">${t(heading)}${heading === 'Models' ? `<span>${t('Cache hit')}</span>` : ''}</div>` + Object.entries(map).filter(([, value]) => value.tokens > 0).sort((a, b) => b[1].tokens - a[1].tokens).slice(0, 6).map(([label, value]) => {
    const rate = cacheText(value.tokens, value.cacheReadTokens || 0, value.outputTokens || 0, isV2 ? (value.unclassifiedTokens ?? 0) : (value.unclassifiedTokens ?? value.tokens));
    return `<div class="breakdown-row"><i class="color-dot" style="background:${color(label)}"></i><span class="row-name" title="${esc(label)}">${esc(LABELS[label] || label)}</span><span class="row-value">${compact(value.tokens)}</span>${heading === 'Models' ? `<span class="cache-rate" title="${esc(rate.title)}">${rate.label}</span>` : ''}</div>`;
  }).join('') : '';
  $('day-breakdown').innerHTML = section(row.perClient, 'Clients') + section(row.perModel, 'Models') || t('No client or model detail was recorded for this day.');
}

function chartData() {
  const key = `${dataVersion}|${state.user}|${state.device}|${state.period}|${state.metric}|${state.average}|${state.newest}|${state.provider}|${state.chartGroup}|${today()}`;
  if (key === chartDataCacheKey && chartDataCacheVal) return chartDataCacheVal;
  const history = mergeRows(), [start, end] = bounds(), dates = [];
  for (let day = start; day <= end; day = shift(day, 1)) dates.push(day);
  const labels = new Map();
  const deviceMode = state.user !== 'all' && state.chartGroup === 'device';
  const clientMode = state.user !== 'all' && state.chartGroup === 'client';
  const accountMode = state.user !== 'all' && state.chartGroup === 'account' && userHasAgyAccounts(state.user);
  const selectedUsers = users();
  const selectedDevices = deviceMode ? selectedUsers.flatMap((user) => user.devices) : [];
  const deviceMaps = deviceMode ? new Map(selectedDevices.map((device) => [device.id, new Map((device.history?.daily || []).map((entry) => [entry.date, entry]))])) : null;
  const accountDaily = accountMode ? (state.data.history[state.user]?.accounts?.daily || {}) : null;
  const accountMaps = accountMode ? new Map(Object.entries(accountDaily).map(([acctId, list]) => [acctId, new Map((list || []).map((entry) => [entry.date, entry]))])) : null;
  const metricKey = state.metric;
  const rows = dates.map((date) => {
    const row = history.get(date);
    const values = Object.create(null);
    const tokensBySeries = Object.create(null);
    const costBySeries = Object.create(null);
    const addSeriesPair = (label, tok, costVal) => {
      const tVal = tok || 0;
      const cVal = costVal || 0;
      tokensBySeries[label] = tVal;
      costBySeries[label] = cVal;
      values[label] = metricKey === 'cost' ? cVal : tVal;
    };
    if (state.user === 'all') {
      for (const user of selectedUsers) {
        const entry = row?.perUser[user.id];
        const src = state.provider === 'all' ? entry : entry?.perClient?.[state.provider];
        addSeriesPair(user.id, src?.tokens || 0, src?.cost || 0);
      }
    } else if (accountMode) {
      for (const [acctId, map] of accountMaps.entries()) {
        const src = map.get(date);
        addSeriesPair(acctId, src?.tokens || 0, src?.cost || 0);
      }
    } else if (deviceMode) {
      for (const device of selectedDevices) {
        const entry = deviceMaps.get(device.id)?.get(date);
        const src = state.provider === 'all' ? entry : entry?.perClient?.[state.provider];
        addSeriesPair(device.id, src?.tokens || 0, src?.cost || 0);
      }
    } else if (clientMode) {
      if (state.provider === 'all') {
        for (const [label, entry] of Object.entries(row?.perClient || {})) {
          addSeriesPair(label, entry?.tokens || 0, entry?.cost || 0);
        }
      } else {
        const src = row?.perClient?.[state.provider];
        addSeriesPair(state.provider, src?.tokens || 0, src?.cost || 0);
      }
    } else if (state.provider === 'all') {
      let sumTok = 0, sumCost = 0;
      for (const [label, entry] of Object.entries(row?.perModel || {})) {
        const tVal = entry?.tokens || 0;
        const cVal = entry?.cost || 0;
        addSeriesPair(label, tVal, cVal);
        sumTok += tVal;
        sumCost += cVal;
      }
      const remTok = Math.max(0, (row?.tokens || 0) - sumTok);
      const remCost = Math.max(0, (row?.cost || 0) - sumCost);
      if ((metricKey === 'cost' ? remCost : remTok) > 0) addSeriesPair('Unattributed', remTok, remCost);
    } else {
      const src = row?.perClient?.[state.provider];
      addSeriesPair(state.provider, src?.tokens || 0, src?.cost || 0);
    }
    let total = 0;
    for (const [label, value] of Object.entries(values)) {
      labels.set(label, (labels.get(label) || 0) + value);
      total += value;
    }
    return { date, values, tokensBySeries, costBySeries, total };
  });
  const order = [...labels].sort((a, b) => b[1] - a[1]).map(([label]) => label), rawTotal = rows.reduce((sum, row) => sum + row.total, 0);
  if (state.average) {
    const sums = Object.create(null);
    rows.forEach((row, index) => {
      const old = rows[index - 30];
      const avg = Object.create(null);
      const denom = Math.min(index + 1, 30);
      for (const label of order) {
        sums[label] = (sums[label] || 0) + (row.values[label] || 0) - (old?.values[label] || 0);
        avg[label] = sums[label] / denom;
      }
      row.average = avg;
    });
  }
  chartDataCacheKey = key;
  chartDataCacheVal = { rows: state.newest ? rows.reverse() : rows, order, rawTotal };
  return chartDataCacheVal;
}

function measureChartRect() {
  const svg = $('usage-chart');
  const container = svg?.parentElement;
  if (!svg || !container) return null;
  const svgRect = svg.getBoundingClientRect();
  const cRect = container.getBoundingClientRect();
  if (!svgRect.width || !svgRect.height) return null;
  const vbW = state.chartVbWidth || Math.max(220, svgRect.width);
  const scale = Math.min(svgRect.width / vbW, svgRect.height / 260);
  const offsetX = (svgRect.width - vbW * scale) / 2;
  chartRectCache = {
    left: svgRect.left,
    width: svgRect.width,
    height: svgRect.height,
    containerWidth: cRect.width,
    scale,
    offsetX
  };
  return chartRectCache;
}

function renderChart({ animate = true } = {}) {
  if ($('usage-view').hidden) return;
  const hasAccounts = userHasAgyAccounts(state.user);
  if (state.user !== 'all' && state.chartGroup === 'account' && !hasAccounts) {
    state.chartGroup = 'model';
    restoreHiddenSeriesForContext();
  }
  // Measure SVG and container BEFORE any DOM writes inside renderChart to avoid forced sync reflow
  const svgEl = $('usage-chart');
  const svgRect = svgEl.getBoundingClientRect();
  const cRect = svgEl.parentElement.getBoundingClientRect();
  const width = Math.max(220, svgRect.width), left = 50, right = width - 8, bottom = 246;
  lastChartRenderWidth = Math.round(svgRect.width);
  state.chartVbWidth = width;
  if (svgRect.width && svgRect.height) {
    const scale = Math.min(svgRect.width / width, svgRect.height / 260);
    chartRectCache = {
      left: svgRect.left,
      width: svgRect.width,
      height: svgRect.height,
      containerWidth: cRect.width,
      scale,
      offsetX: (svgRect.width - width * scale) / 2
    };
  } else {
    chartRectCache = null;
  }

  $('chart-group-account').hidden = !hasAccounts;
  $('chart-group-wrap').hidden = state.user === 'all';
  $('chart-group').value = state.chartGroup;
  $('chart-group').setAttribute('aria-label', t('Usage grouping'));
  $('chart-provider').closest('.provider-label').hidden = state.user !== 'all' && state.chartGroup === 'account';
  syncUsageQuotaOverlayControl();
  const { rows, order, rawTotal } = chartData();
  state.chartRows = rows;
  state.chartOrder = order;
  const visibleOrder = order.filter((label) => !state.hiddenSeries.has(label));
  state.chartVisibleOrder = visibleOrder;
  state.chartVisibleSet = new Set(visibleOrder);
  const visibleTotal = rows.reduce((sum, row) => sum + visibleOrder.reduce((rowSum, label) => rowSum + (row.values[label] || 0), 0), 0);
  const valueAt = (row, label) => (state.average ? row.average : row.values)[label] || 0;
  const stackedView = state.user !== 'all' && state.chartGroup === 'model';
  state.chartPlot = { left, width: Math.max(1, right - left) };

  const usageBandSeries = resolveUsageQuotaSeries(visibleOrder);
  const usageBands = usageBandSeries
    ? buildQuotaCycleBands(
      usageBandSeries,
      rows.map((r) => r.date),
      rows,
      state.chartVisibleSet,
      state.metric,
      timezone(),
      state.newest,
      state.chartPlot
    )
    : [];
  state.usageActiveBandSeries = usageBandSeries;
  state.usageActiveBands = usageBands;
  if (state.usageSelectedCycleKey && !usageBands.some((b) => b.cycleKey === state.usageSelectedCycleKey)) {
    state.usageSelectedCycleKey = '';
  }

  const hasBands = usageBands.length > 0;
  const bandTop = 6;
  const top = hasBands ? 26 : 16;

  svgEl.setAttribute('viewBox', `0 0 ${width} 260`);
  const maximum = visibleOrder.length
    ? Math.max(0, ...rows.map((row) => stackedView ? visibleOrder.reduce((sum, label) => sum + valueAt(row, label), 0) : Math.max(0, ...visibleOrder.map((label) => valueAt(row, label))))) * 1.04 || 1
    : 1;
  const chartKey = `${state.user}|${state.device}|${state.period}|${state.metric}|${state.average}|${state.newest}|${state.provider}|${state.chartGroup}`;
  const shouldAnimate = animate && !reducedMotion() && chartKey !== lastChartKey && visibleTotal > 0;
  lastChartKey = chartKey;
  let svg = `<title>Usage over time</title><defs><clipPath id="chart-clip"><rect class="chart-clip-rect${shouldAnimate ? ' is-animating' : ''}" x="${left}" y="${top - 6}" width="${Math.max(1, right - left + 4)}" height="${bottom - top + 12}"/></clipPath></defs>`;
  if (hasBands) svg += renderQuotaBandsSvg(usageBands, state.usageSelectedCycleKey, bandTop, bottom, state.chartPlot.left, state.chartPlot.width);
  for (let i = 0; i < 5; i++) { const y = top + (bottom - top) * i / 4, value = maximum * (1 - i / 4); svg += `<line x1="${left}" y1="${y}" x2="${right}" y2="${y}" class="chart-grid"/><text x="${left - 8}" y="${y + 4}" text-anchor="end" class="chart-axis-label">${state.metric === 'tokens' ? compact(value) : money(value)}</text>`; }
  const stacked = rows.map(() => 0), x = (index) => left + index / Math.max(1, rows.length - 1) * (right - left), y = (value) => bottom - value / maximum * (bottom - top);
  let series = '', curves = '';
  for (const label of visibleOrder) {
    const lower = stackedView ? stacked.slice() : rows.map(() => 0); rows.forEach((row, index) => { stacked[index] = (stackedView ? stacked[index] : 0) + valueAt(row, label); });
    const upper = stacked.map((value, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)},${y(value).toFixed(1)}`).join('');
    const lowerPath = lower.map((value, index) => [x(index), y(value)]).reverse().map(([px, py]) => `L${px.toFixed(1)},${py.toFixed(1)}`).join('');
    const seriesColor = chartColor(label);
    series += `<path d="${upper}${lowerPath}Z" fill="${seriesColor}" fill-opacity="${stackedView ? .34 : .14}"/>`;
    const curve = `<path d="${upper}" fill="none" stroke="${seriesColor}" stroke-width="${stackedView ? 1.25 : 2}" stroke-opacity=".92"/>`;
    if (stackedView) series += curve; else curves += curve;
  }
  svg += `<g clip-path="url(#chart-clip)">${series}${curves}</g>`;
  svg += `<line id="chart-cursor" class="chart-cursor" y1="${hasBands ? bandTop : top}" y2="${bottom}" style="display:none"/>`;
  svgEl.innerHTML = svg; svgEl.setAttribute('tabindex', '0');
  renderQuotaCyclesStrip({
    containerEl: $('usage-quota-cycles'),
    kind: 'usage',
    series: usageBandSeries,
    bands: usageBands,
    selectedKey: state.usageSelectedCycleKey,
    metric: state.metric,
    newest: state.newest,
    seriesLabelFn: chartLabel,
    seriesColorFn: chartColor
  });
  const allHidden = order.length > 0 && visibleOrder.length === 0;
  $('chart-empty').textContent = allHidden ? t('All series hidden') : rawTotal > 0 && visibleTotal === 0 ? t('No data yet') : t('Waiting for device usage');
  $('chart-empty').hidden = !allHidden && visibleTotal > 0;
  $('range-total-label').textContent = t(state.metric === 'tokens' ? 'Range total tokens' : 'Range total cost');
  animateNumber('range-total', visibleTotal, (v) => state.metric === 'tokens' ? compact(v) : money(v), { key: state.metric, duration: animate ? 380 : 0 });
  $('range-total').title = state.metric === 'tokens' ? exact(visibleTotal) : money(visibleTotal);
  $('chart-start').textContent = dateLabel(rows[0].date); $('chart-end').textContent = dateLabel(rows.at(-1).date);
  const providerPrefix = state.provider === 'all' ? '' : (LABELS[state.provider] || state.provider) + ' · ';
  $('chart-description').textContent = state.user === 'all' ? providerPrefix + t('User activity for the selected range.')
    : state.chartGroup === 'account' ? t('AGY account activity for the selected range.')
    : state.chartGroup === 'device' ? providerPrefix + t('Device activity for the selected range.')
    : state.chartGroup === 'client' ? (state.provider === 'all' ? t('Tool activity for the selected range.') : (LABELS[state.provider] || state.provider) + ' ' + t('activity for the selected range.'))
    : state.provider === 'all' ? t('Model activity for the selected range, grouped by provider.') : (LABELS[state.provider] || state.provider) + ' ' + t('activity for the selected range.');
  const legendLimit = (state.user === 'all' || state.chartGroup !== 'model') ? 12 : 6;
  const shown = state.showAllLegend ? order : order.slice(0, legendLimit);
  const hasVisible = order.some((label) => !state.hiddenSeries.has(label));
  const hasHidden = order.some((label) => state.hiddenSeries.has(label));
  $('chart-legend').innerHTML = shown.map((label) => {
    const hidden = state.hiddenSeries.has(label);
    return `<button type="button" class="legend-item${hidden ? ' is-hidden' : ''}" data-series="${esc(label)}" aria-pressed="${!hidden}"><i class="color-dot" style="background:${chartColor(label)}"></i><span>${esc(chartLabel(label))}</span></button>`;
  }).join('')
    + (order.length > legendLimit ? `<button type="button" class="legend-more" id="legend-more">${state.showAllLegend ? t('Show less') : '+ ' + (order.length - legendLimit) + ' ' + t('more')}</button>` : '')
    + (order.length > 0 && hasVisible ? `<button type="button" class="legend-action" id="legend-hide-all">${esc(t('Deselect all'))}</button>` : '')
    + (hasHidden ? `<button type="button" class="legend-reset" id="legend-reset">${esc(t('Show all'))}</button>` : '');
  const clientKeys = Object.keys(periodSummary('lifetime').clients);
  const providerSelectKey = `${state.lang}|${clientKeys.join('\0')}`;
  if (providerSelectKey !== lastProviderSelectKey) {
    lastProviderSelectKey = providerSelectKey;
    $('chart-provider').innerHTML = '<option value="all">' + t('All') + '</option>' + clientKeys.map((label) => `<option value="${esc(label)}">${esc(LABELS[label] || label)}</option>`).join('');
  }
  $('chart-provider').value = state.provider;
  hideChartTooltip();
}

function inspectChart(index) {
  const row = state.chartRows[index]; if (!row) return;
  if (!state.chartVisibleOrder.length) { hideChartTooltip(); return; }
  const rect = chartRectCache || measureChartRect();
  if (!rect) return;
  lastHoveredIndex = index;
  const width = rect.width;
  const position = state.chartPlot.left + index / Math.max(1, state.chartRows.length - 1) * state.chartPlot.width;
  const format = (value) => state.metric === 'tokens' ? compact(value) + ' Tokens' : money(value);
  const tooltip = $('chart-tooltip');
  const wasHidden = tooltip.hidden;
  const showAll = state.user === 'all' || state.chartGroup === 'device' || state.chartGroup === 'account';
  const visibleSet = state.chartVisibleSet;
  const entries = Object.entries(row.values).filter(([label, value]) => visibleSet.has(label) && (showAll || value > 0)).sort((a, b) => b[1] - a[1]);
  let visibleTotal = 0;
  for (const [label, value] of Object.entries(row.values)) if (visibleSet.has(label)) visibleTotal += value;
  const cycleRow = tooltipCycleRowHtml(state.usageActiveBands, row.date);
  tooltip.innerHTML = `<strong>${dateLabel(row.date)}</strong>${cycleRow}<div class="chart-tooltip-total"><span>${t('Total')}</span><b>${format(visibleTotal)}</b></div><dl>${entries.map(([label, value]) => `<div><dt><i class="color-dot" style="background:${chartColor(label)}"></i><span>${esc(chartLabel(label))}</span></dt><dd>${format(value)}</dd></div>`).join('')}</dl>`;
  const tipWidth = Math.min(288, Math.max(0, rect.containerWidth - 16));
  const preferRight = position + 16;
  const preferLeft = position - tipWidth - 16;
  const leftPos = preferRight + tipWidth <= width + 12 ? preferRight : Math.max(8, preferLeft);
  const tipX = Math.round(Math.min(Math.max(8, leftPos), Math.max(8, width + 12 - tipWidth)));
  lastTipX = tipX;
  if (wasHidden) {
    if (tipShowRaf) { cancelAnimationFrame(tipShowRaf); tipShowRaf = 0; }
    if (reducedMotion()) {
      tooltip.classList.remove('no-glide');
      tooltip.style.transform = `translate3d(${tipX}px, 0, 0)`;
      tooltip.hidden = false;
      tooltip.classList.add('is-visible');
    } else {
      tooltip.classList.add('no-glide');
      tooltip.style.transform = `translate3d(${tipX}px, 4px, 0)`;
      tooltip.hidden = false;
      tipShowRaf = requestAnimationFrame(() => {
        tipShowRaf = 0;
        if (tooltip.hidden) return;
        tooltip.classList.remove('no-glide');
        tooltip.classList.add('is-visible');
        tooltip.style.transform = `translate3d(${lastTipX}px, 0, 0)`;
      });
    }
  } else if (tipShowRaf) {
    tooltip.style.transform = `translate3d(${tipX}px, 4px, 0)`;
  } else {
    tooltip.style.transform = `translate3d(${tipX}px, 0, 0)`;
  }
  const cursor = $('chart-cursor');
  if (cursor) {
    cursor.style.display = '';
    cursor.setAttribute('x1', position);
    cursor.setAttribute('x2', position);
  }
  $('usage-chart').dataset.index = index;
}

function chartIndexFromClientX(clientX) {
  const rect = chartRectCache || measureChartRect();
  if (!rect || !state.chartRows.length) return 0;
  const localX = (clientX - rect.left - rect.offsetX) / (rect.scale || 1);
  return Math.max(0, Math.min(state.chartRows.length - 1, Math.round((localX - state.chartPlot.left) / state.chartPlot.width * (state.chartRows.length - 1))));
}

function chartIndex(event) {
  return chartIndexFromClientX(event.clientX);
}

function hideChartTooltip() {
  if (chartMoveRaf) { cancelAnimationFrame(chartMoveRaf); chartMoveRaf = 0; }
  pendingChartMoveX = null;
  if (tipShowRaf) { cancelAnimationFrame(tipShowRaf); tipShowRaf = 0; }
  lastHoveredIndex = -1;
  const tooltip = $('chart-tooltip');
  tooltip.classList.remove('is-visible', 'no-glide');
  tooltip.hidden = true;
  if ($('chart-cursor')) $('chart-cursor').style.display = 'none';
}

function renderDetails() {
  const all = periodSummary('lifetime'), current = periodSummary(), models = Object.create(null);
  const cutoff1y = shift(today(), -364);
  for (const [date, row] of mergeRows()) if (date >= cutoff1y) for (const [label, value] of Object.entries(row.perModel)) models[label] = (models[label] || 0) + value.tokens;
  $('favorite-model').textContent = sorted(models)[0]?.[0] || '—'; $('favorite-model').title = $('favorite-model').textContent;
  $('tools-count').textContent = Object.keys(all.clients).length; $('models-count').textContent = Object.keys(all.models).length;
  $('tool-tags').innerHTML = Object.keys(all.clients).map((label) => `<span>${esc(label)}</span>`).join('') || '<span>' + t('No data yet') + '</span>';
  const mix = categories(current, current.totalTokens); let start = 0;
  const donut = $('mix-donut');
  donut.style.background = current.totalTokens ? `conic-gradient(${mix.map(([, value, fill]) => { const old = start; start += value / current.totalTokens * 100; return `${fill} ${old}% ${start}%`; }).join(',')})` : state.theme === 'light' ? '#e5e9f0' : '#1b2029';
  const donutKey = `${state.user}|${state.device}|${state.period}|${current.totalTokens}`;
  if (donutKey !== lastDonutKey && !reducedMotion() && current.totalTokens > 0) {
    if (donut.classList.contains('is-animating')) {
      donut.classList.remove('is-animating');
      requestAnimationFrame(() => {
        donut.classList.add('is-animating');
        donut.addEventListener('animationend', () => donut.classList.remove('is-animating'), { once: true });
      });
    } else {
      donut.classList.add('is-animating');
      donut.addEventListener('animationend', () => donut.classList.remove('is-animating'), { once: true });
    }
  }
  lastDonutKey = donutKey;
  animateNumber('mix-total', current.totalTokens, compact, { key: 'mix-tokens' });
  $('mix-legend').innerHTML = mix.map(([label, value, fill]) => `<div><dt><i class="color-dot" style="background:${fill}"></i>${t(label)}</dt><dd>${compact(value)}<small>${(current.totalTokens ? value / current.totalTokens * 100 : 0).toFixed(1)}%</small></dd></div>`).join('');
}

function renderModels() {
  const value = periodSummary();
  const metric = ([name, tokens]) => state.modelSort === 'model' ? name : state.modelSort === 'tokens' ? tokens
    : state.modelSort === 'cache' ? cacheHit(tokens, value.modelCacheReads[name] || 0, value.modelOutputs[name] || 0, value.modelUnclassifiedTokens[name] || 0, value.componentsAvailable || Object.hasOwn(value.modelUnclassifiedTokens, name))
    : state.modelSort === 'share' ? value.costUsd > 0 ? (value.modelCosts[name] || 0) / value.costUsd : null : value.modelCosts[name] ?? null;
  const models = Object.entries(value.models).sort((a, b) => {
    const first = metric(a), second = metric(b);
    if (first === null || second === null) return first === second ? a[0].localeCompare(b[0]) : first === null ? 1 : -1;
    const difference = typeof first === 'string' ? first.localeCompare(second, undefined, { numeric: true }) : first - second;
    return (state.modelOrder === 'asc' ? difference : -difference) || a[0].localeCompare(b[0]);
  });
  document.querySelectorAll('.models-table th[data-sort]').forEach((header) => {
    const active = header.dataset.sort === state.modelSort;
    header.setAttribute('aria-sort', active ? state.modelOrder === 'asc' ? 'ascending' : 'descending' : 'none');
    header.querySelector('.sort-indicator').textContent = active ? state.modelOrder === 'asc' ? '↑' : '↓' : '↕';
  });
  $('models-list').innerHTML = models.map(([name, tokens]) => {
    const rate = cacheText(tokens, value.modelCacheReads[name] || 0, value.modelOutputs[name] || 0, value.modelUnclassifiedTokens[name] || 0, value.componentsAvailable || Object.hasOwn(value.modelUnclassifiedTokens, name));
    return `<tr><td><i class="color-dot" style="background:${color(name)}"></i><span title="${esc(name)}">${esc(name)}</span></td><td title="${exact(tokens)}">${compact(tokens)}</td><td>${Object.hasOwn(value.modelCosts, name) ? money(value.modelCosts[name]) : '—'}</td><td class="cache-hit-cell" title="${esc(rate.title)}">${rate.label}</td><td>${value.costUsd ? ((value.modelCosts[name] || 0) / value.costUsd * 100).toFixed(1) + '%' : '—'}</td></tr>`;
  }).join('');
  $('models-empty').hidden = models.length > 0;
}

async function copyTextSafe(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand('copy');
  area.remove();
  if (!ok) throw new Error('copy failed');
}

function availableShareMonths() {
  const currentMonth = today().slice(0, 7);
  const months = new Set([currentMonth]);
  for (const user of state.data?.users || []) {
    for (const dev of user.devices || []) {
      for (const row of dev.history?.monthly || []) {
        if (/^\d{4}-\d{2}$/.test(row.month) && row.tokens > 0) months.add(row.month);
      }
      for (const rows of Object.values(dev.accountHistory || {})) {
        for (const row of rows || []) {
          if (/^\d{4}-\d{2}$/.test(row.month) && row.tokens > 0) months.add(row.month);
        }
      }
    }
  }
  return [...months].sort().reverse();
}

function shareScopeOptions() {
  const groups = state.data?.groups || [];
  const accounts = state.data?.accounts || [];
  const validValues = new Set(['all', 'custom']);
  for (const g of groups) validValues.add('group:' + g.id);
  for (const a of accounts) validValues.add('account:' + a.id);
  return { groups, accounts, validValues };
}

function resolveDefaultShareScope() {
  const { groups, accounts, validValues } = shareScopeOptions();
  if (state.shareScope && validValues.has(state.shareScope)) return state.shareScope;
  if (groups.length > 0) return 'group:' + groups[0].id;
  // Prefer a shared AGY account used by more than 1 user if present
  const acctUsers = new Map();
  for (const user of state.data?.users || []) {
    for (const dev of user.devices || []) {
      for (const acctId of Object.keys(dev.accountHistory || {})) {
        if (acctId === 'unattributed') continue;
        if (!acctUsers.has(acctId)) acctUsers.set(acctId, new Set());
        acctUsers.get(acctId).add(user.id);
      }
    }
  }
  const sharedAcct = accounts.find((a) => (acctUsers.get(a.id)?.size || 0) >= 2);
  if (sharedAcct) return 'account:' + sharedAcct.id;
  if (accounts.length > 0) return 'account:' + accounts[0].id;
  return 'all';
}

function clientFilterList(value) {
  if (!value || value === 'all') return null;
  if (value === 'agy_gemini') return ['antigravity', 'gemini'];
  return value.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
}

function monthDates(month, maxObservedDate = '') {
  if (!/^\d{4}-\d{2}$/.test(month)) return [];
  const year = Number(month.slice(0, 4));
  const mon = Number(month.slice(5, 7));
  const lastDayNum = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  const lastDate = `${month}-${String(lastDayNum).padStart(2, '0')}`;
  const nowDay = today();
  let endDate = month === nowDay.slice(0, 7) ? (nowDay < lastDate ? nowDay : lastDate) : lastDate;
  if (maxObservedDate && maxObservedDate > endDate && maxObservedDate <= lastDate) endDate = maxObservedDate;
  const endNum = Math.max(1, Number(endDate.slice(8, 10)));
  const dates = new Array(endNum);
  for (let d = 1; d <= endNum; d++) dates[d - 1] = `${month}-${String(d).padStart(2, '0')}`;
  return dates;
}

function computeMonthlyShareReport(scope, month, clientFilter) {
  const groups = state.data?.groups || [];
  let mode = 'users';
  let scopeLabel = t('All members');
  let badge = '';
  let accountIds = [];
  let userIds = null;
  let clients = clientFilterList(clientFilter);

  if (scope.startsWith('group:')) {
    const group = groups.find((g) => g.id === scope.slice(6));
    if (group) {
      scopeLabel = group.name;
      if (group.mode === 'accounts') {
        mode = 'accounts';
        accountIds = group.accounts || [];
        badge = t('Shared AGY');
      } else {
        mode = 'users';
        userIds = group.users || [];
        badge = t('Preset group');
      }
    }
  } else if (scope.startsWith('account:')) {
    const acctId = scope.slice(8);
    mode = 'accounts';
    accountIds = [acctId];
    scopeLabel = accountById.get(acctId)?.alias || acctId;
    badge = t('AGY account');
  } else if (scope === 'custom') {
    mode = 'users';
    userIds = [...state.shareSelectedUsers];
    scopeLabel = t('Custom selection');
  }

  const membersRaw = [];
  let deviceCount = 0;
  const dailyByDate = new Map();
  let maxObservedDate = '';
  const monthPrefix = month + '-';

  const addDaily = (date, uid, tok, cost) => {
    if (!(tok > 0 || cost > 0)) return;
    if (date > maxObservedDate) maxObservedDate = date;
    let bucket = dailyByDate.get(date);
    if (!bucket) {
      bucket = { tokens: Object.create(null), cost: Object.create(null), totalTokens: 0, totalCost: 0 };
      dailyByDate.set(date, bucket);
    }
    bucket.tokens[uid] = (bucket.tokens[uid] || 0) + tok;
    bucket.cost[uid] = (bucket.cost[uid] || 0) + cost;
    bucket.totalTokens += tok;
    bucket.totalCost += cost;
  };

  if (mode === 'accounts') {
    const acctSet = new Set(accountIds);
    for (const user of state.data.users || []) {
      const entry = {
        id: user.id, name: user.name, color: userColor(user.id),
        tokens: 0, costUsd: 0, messages: 0,
        cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, unclassifiedTokens: 0,
        models: Object.create(null), breakdown: []
      };
      const matchedDevs = new Set();
      for (const dev of user.devices || []) {
        const acctHist = dev.accountHistory || {};
        for (const acctId of acctSet) {
          const row = (acctHist[acctId] || []).find((r) => r.month === month);
          if (!row || !row.tokens) continue;
          matchedDevs.add(dev.id);
          entry.tokens += row.tokens || 0;
          entry.costUsd += row.cost || 0;
          entry.messages += row.messages || 0;
          entry.cacheReadTokens += row.cacheReadTokens || 0;
          entry.cacheWriteTokens += row.cacheWriteTokens || 0;
          entry.outputTokens += row.outputTokens || 0;
          entry.unclassifiedTokens += row.unclassifiedTokens || 0;
          for (const [m, stats] of Object.entries(row.perModel || {})) {
            entry.models[m] = (entry.models[m] || 0) + (stats?.tokens || 0);
          }
          const label = acctSet.size > 1 ? `${dev.name} · ${accountById.get(acctId)?.alias || acctId}` : dev.name;
          entry.breakdown.push({ name: label, tokens: row.tokens || 0, costUsd: row.cost || 0 });
        }
      }
      const uAcctDaily = state.data.history?.[user.id]?.accounts?.daily;
      if (uAcctDaily) {
        for (const acctId of acctSet) {
          for (const dRow of uAcctDaily[acctId] || []) {
            if (typeof dRow?.date === 'string' && dRow.date.startsWith(monthPrefix)) {
              addDaily(dRow.date, user.id, dRow.tokens || 0, dRow.cost || 0);
            }
          }
        }
      }
      if (entry.tokens > 0) {
        deviceCount += matchedDevs.size;
        membersRaw.push(entry);
      }
    }
  } else {
    const userSet = userIds ? new Set(userIds) : null;
    const clientSet = clients && clients.length > 0 ? new Set(clients) : null;
    for (const user of state.data.users || []) {
      if (userSet && !userSet.has(user.id)) continue;
      const entry = {
        id: user.id, name: user.name, color: userColor(user.id),
        tokens: 0, costUsd: 0, messages: 0,
        cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, unclassifiedTokens: 0,
        models: Object.create(null), breakdown: []
      };
      const devs = user.devices || [];
      deviceCount += devs.length;
      for (const dev of devs) {
        const row = (dev.history?.monthly || []).find((r) => r.month === month);
        let dTokens = 0, dCost = 0, dCr = 0, dCw = 0, dOut = 0, dUncl = 0;
        if (row) {
          if (!clientSet) {
            dTokens = row.tokens || 0;
            dCost = row.cost || 0;
            dCr = row.cacheReadTokens || 0;
            dCw = row.cacheWriteTokens || 0;
            dOut = row.outputTokens || 0;
            dUncl = row.unclassifiedTokens ?? 0;
            entry.messages += row.messages || 0;
            for (const [m, stats] of Object.entries(row.perModel || {})) {
              entry.models[m] = (entry.models[m] || 0) + (stats?.tokens || 0);
            }
          } else {
            const matchedClientKeys = [];
            for (const [c, stats] of Object.entries(row.perClient || {})) {
              if (!clientSet.has(c.toLowerCase())) continue;
              if ((stats?.tokens || 0) > 0) matchedClientKeys.push(c.toLowerCase());
              dTokens += stats?.tokens || 0;
              dCost += stats?.cost || 0;
              dCr += stats?.cacheReadTokens || 0;
              dCw += stats?.cacheWriteTokens || 0;
              dOut += stats?.outputTokens || 0;
              dUncl += stats?.unclassifiedTokens ?? 0;
            }
            if (matchedClientKeys.length === 1 && matchedClientKeys[0] === 'antigravity' && dev.accountHistory) {
              for (const rows of Object.values(dev.accountHistory)) {
                const aRow = (rows || []).find((r) => r.month === month);
                if (!aRow) continue;
                for (const [m, stats] of Object.entries(aRow.perModel || {})) {
                  entry.models[m] = (entry.models[m] || 0) + (stats?.tokens || 0);
                }
              }
            } else if (dTokens > 0 && row.tokens > 0 && dTokens >= row.tokens * 0.99) {
              for (const [m, stats] of Object.entries(row.perModel || {})) {
                entry.models[m] = (entry.models[m] || 0) + (stats?.tokens || 0);
              }
            }
          }
        }
        entry.tokens += dTokens;
        entry.costUsd += dCost;
        entry.cacheReadTokens += dCr;
        entry.cacheWriteTokens += dCw;
        entry.outputTokens += dOut;
        entry.unclassifiedTokens += dUncl;
        if (dTokens > 0) entry.breakdown.push({ name: dev.name, tokens: dTokens, costUsd: dCost });
      }
      for (const dRow of state.data.history?.[user.id]?.daily || []) {
        if (typeof dRow?.date !== 'string' || !dRow.date.startsWith(monthPrefix)) continue;
        if (!clientSet) {
          addDaily(dRow.date, user.id, dRow.tokens || 0, dRow.cost || 0);
        } else {
          let dayTok = 0, dayCost = 0;
          for (const [c, stats] of Object.entries(dRow.perClient || {})) {
            if (!clientSet.has(c.toLowerCase())) continue;
            dayTok += stats?.tokens || 0;
            dayCost += stats?.cost || 0;
          }
          addDaily(dRow.date, user.id, dayTok, dayCost);
        }
      }
      membersRaw.push(entry);
    }
  }

  membersRaw.sort((a, b) => (b.tokens - a.tokens) || (b.costUsd - a.costUsd) || a.name.localeCompare(b.name));
  const totalTokens = membersRaw.reduce((s, m) => s + m.tokens, 0);
  const totalCostUsd = membersRaw.reduce((s, m) => s + m.costUsd, 0);
  const members = membersRaw.map((m) => ({
    ...m,
    tokenShare: totalTokens > 0 ? m.tokens / totalTokens : 0,
    costShare: totalCostUsd > 0 ? m.costUsd / totalCostUsd : 0,
    topModel: sorted(m.models)[0]?.[0] || null,
    breakdown: m.breakdown.sort((a, b) => b.tokens - a.tokens)
  }));

  const dates = monthDates(month, maxObservedDate);
  let activeDays = 0;
  let peakTokenDay = null;
  let peakCostDay = null;
  const dailyRows = dates.map((date) => {
    const bucket = dailyByDate.get(date);
    const row = bucket
      ? { date, tokens: bucket.tokens, cost: bucket.cost, totalTokens: bucket.totalTokens, totalCost: bucket.totalCost }
      : { date, tokens: Object.create(null), cost: Object.create(null), totalTokens: 0, totalCost: 0 };
    if (row.totalTokens > 0) activeDays++;
    if (row.totalTokens > 0 && (!peakTokenDay || row.totalTokens > peakTokenDay.value)) {
      peakTokenDay = { date, value: row.totalTokens };
    }
    if (row.totalCost > 0 && (!peakCostDay || row.totalCost > peakCostDay.value)) {
      peakCostDay = { date, value: row.totalCost };
    }
    return row;
  });
  const elapsedDays = dates.length;
  const dailyAvgTokens = elapsedDays > 0 ? totalTokens / elapsedDays : 0;
  const dailyAvgCost = elapsedDays > 0 ? totalCostUsd / elapsedDays : 0;

  return {
    mode, scopeLabel, badge, month, clientFilter,
    totalTokens, totalCostUsd, memberCount: members.length, deviceCount, members,
    dailyRows, elapsedDays, activeDays, dailyAvgTokens, dailyAvgCost, peakTokenDay, peakCostDay
  };
}

function syncClientForGroup(scope) {
  if (!scope.startsWith('group:')) return;
  const group = (state.data?.groups || []).find((g) => g.id === scope.slice(6));
  if (!group || group.mode !== 'users') return;
  const cs = (group.clients || []).map((c) => c.toLowerCase());
  if (cs.length === 0) state.shareClient = 'all';
  else if (cs.length === 2 && cs.includes('antigravity') && cs.includes('gemini')) state.shareClient = 'agy_gemini';
  else if (cs.length === 1) state.shareClient = cs[0];
}

function syncShareSegmentedIndicators(immediate = false) {
  for (const [attr, prop, val] of [['share-metric', 'shareMetric', state.shareMetric], ['share-curve', 'shareCurve', state.shareCurveMode]]) {
    document.querySelectorAll(`[data-${attr}]`).forEach((btn) => {
      const active = btn.dataset[prop] === val;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active);
    });
  }
  const items = [];
  document.querySelectorAll('#share-view .segmented').forEach((seg) => {
    items.push({ container: seg, selector: 'button.active', indicatorClass: 'seg-indicator', immediate });
  });
  if (items.length) syncIndicators(items);
}

function renderShareScopePills(groups, accounts) {
  const pillsEl = $('share-scope-pills');
  if (!pillsEl) return;
  const pills = [];
  for (const g of groups) {
    const val = 'group:' + g.id;
    const active = state.shareScope === val;
    pills.push(`<button type="button" class="share-scope-pill${active ? ' active' : ''}" data-share-scope="${esc(val)}" aria-pressed="${active}"><span class="share-scope-tag">${esc(t('Group'))}</span><span>${esc(g.name)}</span></button>`);
  }
  for (const a of accounts) {
    const val = 'account:' + a.id;
    const active = state.shareScope === val;
    pills.push(`<button type="button" class="share-scope-pill${active ? ' active' : ''}" data-share-scope="${esc(val)}" aria-pressed="${active}"><span class="share-scope-tag">AGY</span><span>${esc(a.alias)}</span></button>`);
  }
  const customActive = state.shareScope === 'custom';
  pills.push(`<button type="button" class="share-scope-pill${customActive ? ' active' : ''}" data-share-scope="custom" aria-pressed="${customActive}"><span>${esc(t('Custom selection'))}</span></button>`);
  const allActive = state.shareScope === 'all';
  pills.push(`<button type="button" class="share-scope-pill${allActive ? ' active' : ''}" data-share-scope="all" aria-pressed="${allActive}"><span>${esc(t('All members'))}</span></button>`);
  pillsEl.innerHTML = pills.join('');
}

function renderShareKpisAndBar(report) {
  const isCost = state.shareMetric === 'cost';
  $('share-member-count').textContent = String(report.memberCount);

  const avgEl = $('share-daily-avg');
  if (report.totalTokens > 0) {
    avgEl.textContent = isCost ? money(report.dailyAvgCost) : compact(report.dailyAvgTokens);
    avgEl.title = `${exact(Math.round(report.dailyAvgTokens))} tokens · ${money(report.dailyAvgCost)} (${report.activeDays}/${report.elapsedDays} ${t('active days')})`;
  } else {
    avgEl.textContent = '—';
    avgEl.title = '';
  }

  const peakEl = $('share-peak-day');
  const peak = isCost ? report.peakCostDay : report.peakTokenDay;
  if (peak && peak.value > 0) {
    peakEl.textContent = `${monthDayLabel(peak.date)} · ${isCost ? money(peak.value) : compact(peak.value)}`;
    peakEl.title = `${dateLabel(peak.date, true)} · ${isCost ? money(peak.value) : exact(peak.value) + ' tokens'}`;
  } else {
    peakEl.textContent = '—';
    peakEl.title = '';
  }

  const topEl = $('share-top-member');
  const metricVal = (m) => isCost ? m.costUsd : m.tokens;
  const metricShare = (m) => isCost ? m.costShare : m.tokenShare;
  const metricTotal = isCost ? report.totalCostUsd : report.totalTokens;
  const ranked = report.members.filter((m) => metricVal(m) > 0).sort((a, b) => (metricVal(b) - metricVal(a)) || (b.tokens - a.tokens) || a.name.localeCompare(b.name));
  if (ranked.length > 0 && metricTotal > 0) {
    const top = ranked[0];
    const pct = (metricShare(top) * 100).toFixed(1) + '%';
    topEl.innerHTML = `<span class="share-top-member-val"><i class="color-dot" style="background:${top.color}"></i><span class="share-top-member-name">${esc(top.name)}</span><span class="share-stat-sub">${pct}</span></span>`;
    topEl.title = `${top.name}: ${isCost ? money(top.costUsd) : exact(top.tokens) + ' tokens'} (${pct})`;
  } else {
    topEl.textContent = '—';
    topEl.title = '';
  }

  $('share-bar-wrap').hidden = ranked.length === 0 || metricTotal <= 0;
  $('share-bar').innerHTML = ranked.map((m) => {
    const pct = (metricShare(m) * 100);
    return `<div class="share-bar-segment" style="width:${pct.toFixed(2)}%;background:${m.color}" title="${esc(m.name)}: ${isCost ? money(m.costUsd) : compact(m.tokens)} (${pct.toFixed(1)}%)"></div>`;
  }).join('');
  $('share-bar-legend').innerHTML = ranked.map((m) => `<span><i class="color-dot" style="background:${m.color}"></i>${esc(m.name)} <strong>${(metricShare(m) * 100).toFixed(1)}%</strong></span>`).join('');
}

function renderShareDonut(report, { animate = true } = {}) {
  const isCost = state.shareMetric === 'cost';
  const total = isCost ? report.totalCostUsd : report.totalTokens;
  const ranked = report.members
    .filter((m) => m.tokens > 0)
    .sort((a, b) => (isCost ? (b.costUsd - a.costUsd) : (b.tokens - a.tokens)) || (b.tokens - a.tokens) || a.name.localeCompare(b.name));
  let start = 0;
  const donut = $('share-donut');
  if (donut) {
    if (total > 0 && ranked.length > 0) {
      const stops = [];
      for (const m of ranked) {
        const val = isCost ? m.costUsd : m.tokens;
        if (!(val > 0)) continue;
        const old = start;
        start += val / total * 100;
        stops.push(`${m.color} ${old.toFixed(3)}% ${start.toFixed(3)}%`);
      }
      donut.style.background = stops.length ? `conic-gradient(${stops.join(',')})` : (state.theme === 'light' ? '#e5e9f0' : '#1b2029');
    } else {
      donut.style.background = state.theme === 'light' ? '#e5e9f0' : '#1b2029';
    }
    const donutKey = `${state.shareScope}|${report.month}|${state.shareClient}|${state.shareMetric}|${total}`;
    if (animate && donutKey !== lastShareDonutKey && !reducedMotion() && total > 0) {
      if (donut.classList.contains('is-animating')) {
        donut.classList.remove('is-animating');
        requestAnimationFrame(() => {
          donut.classList.add('is-animating');
          donut.addEventListener('animationend', () => donut.classList.remove('is-animating'), { once: true });
        });
      } else {
        donut.classList.add('is-animating');
        donut.addEventListener('animationend', () => donut.classList.remove('is-animating'), { once: true });
      }
    }
    lastShareDonutKey = donutKey;
  }
  $('share-donut-total').textContent = isCost ? money(total) : compact(total);
  $('share-donut-total').title = isCost ? money(total) : exact(total);
  $('share-donut-unit').textContent = isCost ? 'USD' : 'TOKENS';
  $('share-donut-meta').textContent = t(isCost ? 'Share (cost)' : 'Share (tokens)');
  $('share-donut-legend').innerHTML = ranked.map((m) => {
    const val = isCost ? m.costUsd : m.tokens;
    const pct = total > 0 ? (val / total * 100).toFixed(1) : '0.0';
    return `<div title="${esc(m.name)}: ${isCost ? money(val) : exact(val) + ' tokens'} (${pct}%)"><dt><i class="color-dot" style="background:${m.color}"></i><span>${esc(m.name)}</span></dt><dd>${isCost ? money(val) : compact(val)}<small>${pct}%</small></dd></div>`;
  }).join('');
}

function measureShareChartRect() {
  const svg = $('share-daily-chart');
  const container = svg?.parentElement;
  if (!svg || !container) return null;
  const svgRect = svg.getBoundingClientRect();
  const cRect = container.getBoundingClientRect();
  if (!svgRect.width || !svgRect.height) return null;
  const vbW = state.shareChartVbWidth || Math.max(220, svgRect.width);
  const scale = Math.min(svgRect.width / vbW, svgRect.height / 240);
  const offsetX = (svgRect.width - vbW * scale) / 2;
  shareChartRectCache = {
    left: svgRect.left,
    width: svgRect.width,
    height: svgRect.height,
    containerWidth: cRect.width,
    scale,
    offsetX
  };
  return shareChartRectCache;
}

function hideShareChartTooltip() {
  if (shareChartMoveRaf) { cancelAnimationFrame(shareChartMoveRaf); shareChartMoveRaf = 0; }
  pendingShareChartMoveX = null;
  if (shareTipShowRaf) { cancelAnimationFrame(shareTipShowRaf); shareTipShowRaf = 0; }
  lastShareHoveredIndex = -1;
  const tooltip = $('share-chart-tooltip');
  if (tooltip) {
    tooltip.classList.remove('is-visible', 'no-glide');
    tooltip.hidden = true;
  }
  const cursor = $('share-chart-cursor');
  if (cursor) cursor.style.display = 'none';
}

function renderShareChart({ animate = true } = {}) {
  const report = latestMonthlyShare;
  if (!report || $('share-view').hidden || $('share-visuals').hidden) return;
  const svgEl = $('share-daily-chart');
  if (!svgEl) return;

  // Measure SVG and container BEFORE DOM writes to prevent forced sync reflow
  const svgRect = svgEl.getBoundingClientRect();
  const cRect = svgEl.parentElement.getBoundingClientRect();
  const width = Math.max(220, svgRect.width), height = 240;
  const left = 50, right = width - 10, bottom = height - 16;
  lastShareChartRenderWidth = Math.round(svgRect.width);
  state.shareChartVbWidth = width;
  if (svgRect.width && svgRect.height) {
    const scale = Math.min(svgRect.width / width, svgRect.height / height);
    shareChartRectCache = {
      left: svgRect.left,
      width: svgRect.width,
      height: svgRect.height,
      containerWidth: cRect.width,
      scale,
      offsetX: (svgRect.width - width * scale) / 2
    };
  } else {
    shareChartRectCache = null;
  }

  const isCost = state.shareMetric === 'cost';
  const isCum = state.shareCurveMode === 'cumulative';
  const activeMembers = report.members
    .filter((m) => m.tokens > 0)
    .sort((a, b) => (isCost ? (b.costUsd - a.costUsd) : (b.tokens - a.tokens)) || (b.tokens - a.tokens) || a.name.localeCompare(b.name));
  const order = activeMembers.map((m) => m.id);
  const memberById = new Map(activeMembers.map((m) => [m.id, m]));
  const visibleOrder = order.filter((id) => !state.shareHiddenUsers.has(id));
  state.shareChartOrder = order;
  state.shareChartVisibleOrder = visibleOrder;
  state.shareChartVisibleSet = new Set(visibleOrder);

  const srcKey = isCost ? 'cost' : 'tokens';
  const running = Object.create(null);
  const rows = report.dailyRows.map((dRow) => {
    const values = Object.create(null);
    let total = 0;
    for (const id of order) {
      const dayVal = dRow[srcKey][id] || 0;
      const val = isCum ? (running[id] = (running[id] || 0) + dayVal) : dayVal;
      values[id] = val;
      if (state.shareChartVisibleSet.has(id)) total += val;
    }
    return { date: dRow.date, values, total };
  });
  state.shareChartRows = rows;
  state.shareChartPlot = { left, width: Math.max(1, right - left) };

  const matchedShareSeries = resolveShareQuotaSeries();
  const toggleWrap = $('share-show-cycles-wrap');
  if (toggleWrap) toggleWrap.hidden = !matchedShareSeries;
  if ($('share-show-cycles')) $('share-show-cycles').checked = state.shareShowCycles;
  const activeShareSeries = matchedShareSeries && state.shareShowCycles ? matchedShareSeries : null;
  const shareBands = activeShareSeries
    ? buildQuotaCycleBands(
      activeShareSeries,
      report.dailyRows.map((r) => r.date),
      report.dailyRows,
      state.shareChartVisibleSet,
      state.shareMetric,
      timezone(),
      false,
      state.shareChartPlot
    )
    : [];
  state.shareActiveBandSeries = activeShareSeries;
  state.shareActiveBands = shareBands;
  if (state.shareSelectedCycleKey && !shareBands.some((b) => b.cycleKey === state.shareSelectedCycleKey)) {
    state.shareSelectedCycleKey = '';
  }

  const hasBands = shareBands.length > 0;
  const bandTop = 6;
  const top = hasBands ? 26 : 16;

  let visibleMonthTotal = 0;
  for (const id of visibleOrder) {
    const m = memberById.get(id);
    if (m) visibleMonthTotal += isCost ? m.costUsd : m.tokens;
  }

  let peakVal = 0;
  if (visibleOrder.length > 0) {
    for (const row of rows) {
      for (const id of visibleOrder) {
        const v = row.values[id] || 0;
        if (v > peakVal) peakVal = v;
      }
    }
  }
  const maximum = peakVal > 0 ? peakVal * 1.06 : 1;

  const chartKey = `${state.shareScope}|${report.month}|${state.shareClient}|${state.shareMetric}|${state.shareCurveMode}`;
  const shouldAnimate = animate && !reducedMotion() && chartKey !== lastShareChartKey && peakVal > 0;
  lastShareChartKey = chartKey;

  svgEl.setAttribute('viewBox', `0 0 ${width} ${height}`);
  let defs = `<clipPath id="share-chart-clip"><rect class="chart-clip-rect${shouldAnimate ? ' is-animating' : ''}" x="${left - 4}" y="${top - 6}" width="${Math.max(1, right - left + 10)}" height="${bottom - top + 14}"/></clipPath>`;
  visibleOrder.forEach((id, idx) => {
    const c = memberById.get(id)?.color || userColor(id);
    defs += `<linearGradient id="share-grad-${idx}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${c}" stop-opacity="0.22"/><stop offset="100%" stop-color="${c}" stop-opacity="0.01"/></linearGradient>`;
  });

  let svg = `<title>${esc(t('Daily trend'))}</title><defs>${defs}</defs>`;
  if (hasBands) svg += renderQuotaBandsSvg(shareBands, state.shareSelectedCycleKey, bandTop, bottom, state.shareChartPlot.left, state.shareChartPlot.width);
  for (let i = 0; i < 5; i++) {
    const y = top + (bottom - top) * i / 4;
    const value = maximum * (1 - i / 4);
    svg += `<line x1="${left}" y1="${y}" x2="${right}" y2="${y}" class="chart-grid"/><text x="${left - 8}" y="${y + 4}" text-anchor="end" class="chart-axis-label">${isCost ? money(value) : compact(value)}</text>`;
  }

  const n = rows.length;
  const x = (index) => n <= 1 ? left + (right - left) / 2 : left + index / (n - 1) * (right - left);
  const y = (value) => bottom - value / maximum * (bottom - top);

  let areas = '', lines = '';
  if (n > 0 && visibleOrder.length > 0) {
    visibleOrder.forEach((id, idx) => {
      const c = memberById.get(id)?.color || userColor(id);
      if (n === 1) {
        const px = x(0), py = y(rows[0].values[id] || 0);
        areas += `<line x1="${px.toFixed(1)}" y1="${bottom}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="${c}" stroke-width="2" stroke-opacity="0.35"/>`;
        lines += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4" fill="${c}" stroke="var(--bg-panel)" stroke-width="1.5"/>`;
      } else {
        const upper = rows.map((row, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(row.values[id] || 0).toFixed(1)}`).join('');
        areas += `<path d="${upper}L${x(n - 1).toFixed(1)},${bottom}L${x(0).toFixed(1)},${bottom}Z" fill="url(#share-grad-${idx})"/>`;
        lines += `<path d="${upper}" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.92"/>`;
      }
    });
  }

  svg += `<g clip-path="url(#share-chart-clip)">${areas}${lines}</g>`;
  svg += `<line id="share-chart-cursor" class="chart-cursor" y1="${hasBands ? bandTop : top}" y2="${bottom}" style="display:none"/>`;
  svgEl.innerHTML = svg;
  svgEl.setAttribute('tabindex', '0');
  svgEl.removeAttribute('data-index');
  renderQuotaCyclesStrip({
    containerEl: $('share-quota-cycles'),
    kind: 'share',
    series: activeShareSeries,
    bands: shareBands,
    selectedKey: state.shareSelectedCycleKey,
    metric: state.shareMetric,
    newest: false,
    seriesLabelFn: (id) => userById.get(id)?.name || id,
    seriesColorFn: (id) => memberById.get(id)?.color || userColor(id)
  });

  const allHidden = order.length > 0 && visibleOrder.length === 0;
  const hasAnyData = peakVal > 0;
  $('share-chart-empty').textContent = allHidden ? t('All members hidden') : (report.totalTokens > 0 && !hasAnyData ? t('No data yet') : t('No daily data for this month.'));
  $('share-chart-empty').hidden = !allHidden && hasAnyData;

  $('share-trend-meta').textContent = visibleOrder.length > 0
    ? (isCost ? money(visibleMonthTotal) : compact(visibleMonthTotal) + ' Tokens')
    : '—';

  $('share-chart-start').textContent = n > 0 ? monthDayLabel(rows[0].date) : '';
  $('share-chart-mid').textContent = n >= 5 ? monthDayLabel(rows[Math.floor((n - 1) / 2)].date) : '';
  $('share-chart-end').textContent = n > 1 ? monthDayLabel(rows[n - 1].date) : '';

  const hasVisible = visibleOrder.length > 0;
  const hasHidden = order.some((id) => state.shareHiddenUsers.has(id));
  $('share-chart-legend').innerHTML = activeMembers.map((m) => {
    const hidden = state.shareHiddenUsers.has(m.id);
    return `<button type="button" class="legend-item${hidden ? ' is-hidden' : ''}" data-share-series="${esc(m.id)}" aria-pressed="${!hidden}"><i class="color-dot" style="background:${m.color}"></i><span>${esc(m.name)}</span></button>`;
  }).join('')
    + (order.length > 0 && hasVisible ? `<button type="button" class="legend-action" id="share-legend-hide-all">${esc(t('Deselect all'))}</button>` : '')
    + (hasHidden ? `<button type="button" class="legend-reset" id="share-legend-reset">${esc(t('Show all'))}</button>` : '');

  hideShareChartTooltip();
}

function shareChartIndexFromClientX(clientX) {
  const rect = shareChartRectCache || measureShareChartRect();
  const n = state.shareChartRows.length;
  if (!rect || !n) return 0;
  if (n === 1) return 0;
  const localX = (clientX - rect.left - rect.offsetX) / (rect.scale || 1);
  return Math.max(0, Math.min(n - 1, Math.round((localX - state.shareChartPlot.left) / state.shareChartPlot.width * (n - 1))));
}

function inspectShareChart(index) {
  const row = state.shareChartRows[index];
  if (!row || !state.shareChartVisibleOrder.length) {
    hideShareChartTooltip();
    return;
  }
  const rect = shareChartRectCache || measureShareChartRect();
  if (!rect) return;
  lastShareHoveredIndex = index;
  const width = rect.width;
  const n = state.shareChartRows.length;
  const position = n <= 1
    ? state.shareChartPlot.left + state.shareChartPlot.width / 2
    : state.shareChartPlot.left + index / (n - 1) * state.shareChartPlot.width;
  const isCost = state.shareMetric === 'cost';
  const isCum = state.shareCurveMode === 'cumulative';
  const fmt = (value) => isCost ? money(value) : compact(value) + ' Tokens';
  const visibleTotal = row.total || 0;
  const entries = state.shareChartVisibleOrder
    .map((id) => [id, row.values[id] || 0])
    .sort((a, b) => b[1] - a[1]);

  const tooltip = $('share-chart-tooltip');
  const wasHidden = tooltip.hidden;
  const heading = dateLabel(row.date) + (isCum ? ` · ${t('Cumulative')}` : '');
  const cycleRow = tooltipCycleRowHtml(state.shareActiveBands, row.date);
  const totalLabel = t(isCum ? 'Cumulative total' : 'Daily total');
  tooltip.innerHTML = `<strong>${esc(heading)}</strong>${cycleRow}<div class="chart-tooltip-total"><span>${esc(totalLabel)}</span><b>${fmt(visibleTotal)}</b></div><dl>${entries.map(([id, value]) => {
    const pct = visibleTotal > 0 ? (value / visibleTotal * 100).toFixed(1) : '0.0';
    const name = userById.get(id)?.name || id;
    return `<div><dt><i class="color-dot" style="background:${userColor(id)}"></i><span>${esc(name)}</span></dt><dd>${fmt(value)}<span class="chart-tooltip-pct">${pct}%</span></dd></div>`;
  }).join('')}</dl>`;

  const tipWidth = Math.min(288, Math.max(0, rect.containerWidth - 16));
  const preferRight = position + 16;
  const preferLeft = position - tipWidth - 16;
  const leftPos = preferRight + tipWidth <= width + 12 ? preferRight : Math.max(8, preferLeft);
  const tipX = Math.round(Math.min(Math.max(8, leftPos), Math.max(8, width + 12 - tipWidth)));
  lastShareTipX = tipX;

  if (wasHidden) {
    if (shareTipShowRaf) { cancelAnimationFrame(shareTipShowRaf); shareTipShowRaf = 0; }
    if (reducedMotion()) {
      tooltip.classList.remove('no-glide');
      tooltip.style.transform = `translate3d(${tipX}px, 0, 0)`;
      tooltip.hidden = false;
      tooltip.classList.add('is-visible');
    } else {
      tooltip.classList.add('no-glide');
      tooltip.style.transform = `translate3d(${tipX}px, 4px, 0)`;
      tooltip.hidden = false;
      shareTipShowRaf = requestAnimationFrame(() => {
        shareTipShowRaf = 0;
        if (tooltip.hidden) return;
        tooltip.classList.remove('no-glide');
        tooltip.classList.add('is-visible');
        tooltip.style.transform = `translate3d(${lastShareTipX}px, 0, 0)`;
      });
    }
  } else if (shareTipShowRaf) {
    tooltip.style.transform = `translate3d(${tipX}px, 4px, 0)`;
  } else {
    tooltip.style.transform = `translate3d(${tipX}px, 0, 0)`;
  }

  const cursor = $('share-chart-cursor');
  if (cursor) {
    cursor.style.display = '';
    cursor.setAttribute('x1', position);
    cursor.setAttribute('x2', position);
  }
  $('share-daily-chart').dataset.index = index;
}

function renderMonthlyShare() {
  if (!state.data) return;
  if (state.tab !== 'share' || state.user !== 'all') {
    dirtyViews.share = true;
    return;
  }
  const firstInit = !state.shareInitialized;
  if (firstInit) {
    state.shareInitialized = true;
    if (!state.shareUsersSaved && state.shareSelectedUsers.size === 0) {
      for (const u of state.data.users || []) state.shareSelectedUsers.add(u.id);
    }
  }
  const { groups, accounts } = shareScopeOptions();
  state.shareScope = resolveDefaultShareScope();
  if (firstInit && !hasQueryClients && !hasSavedShareClient) syncClientForGroup(state.shareScope);

  let scopeHtml = '';
  if (groups.length > 0) {
    scopeHtml += `<optgroup label="${esc(t('Family / preset groups'))}">${groups.map((g) => `<option value="group:${esc(g.id)}">${esc(g.name)}</option>`).join('')}</optgroup>`;
  }
  if (accounts.length > 0) {
    scopeHtml += `<optgroup label="${esc(t('AGY accounts (masked)'))}">${accounts.map((a) => `<option value="account:${esc(a.id)}">${esc(a.alias)}</option>`).join('')}</optgroup>`;
  }
  scopeHtml += `<option value="custom">${esc(t('Custom selection'))}</option>`;
  scopeHtml += `<option value="all">${esc(t('All members'))}</option>`;
  $('share-scope').innerHTML = scopeHtml;
  $('share-scope').value = state.shareScope;
  renderShareScopePills(groups, accounts);

  const months = availableShareMonths();
  if (!state.shareMonth || !months.includes(state.shareMonth)) state.shareMonth = months[0];
  $('share-month').innerHTML = months.map((m) => `<option value="${esc(m)}">${esc(m)}</option>`).join('');
  $('share-month').value = state.shareMonth;

  const allClients = Object.keys(state.data?.periods?.allTime?.clients || {}).sort();
  const clientOpts = [
    ['all', t('All tools')],
    ['agy_gemini', t('AGY + Gemini only')],
    ['antigravity', t('AGY only')],
    ...allClients.filter((c) => c !== 'antigravity').map((c) => [c, LABELS[c] || c])
  ];
  $('share-client').innerHTML = clientOpts.map(([val, label]) => `<option value="${esc(val)}">${esc(label)}</option>`).join('');
  if (!clientOpts.some(([v]) => v === state.shareClient)) state.shareClient = 'all';
  $('share-client').value = state.shareClient;

  const report = computeMonthlyShareReport(state.shareScope, state.shareMonth, state.shareClient);
  latestMonthlyShare = report;

  applyShareProfile(report);
  syncUrl();

  $('share-badge').hidden = !report.badge;
  if (report.badge) $('share-badge').textContent = report.badge;
  $('share-client-wrap').hidden = report.mode === 'accounts';
  const openQuotaBtn = $('share-open-quota');
  if (openQuotaBtn) {
    let matchAcctId = '';
    if (state.shareScope.startsWith('account:')) {
      const candidateId = state.shareScope.slice(8);
      if (getQuotaSeriesForUser('all').some((s) => s.a === candidateId)) matchAcctId = candidateId;
    }
    openQuotaBtn.hidden = !matchAcctId;
    openQuotaBtn.dataset.openQuotaAccount = matchAcctId;
  }

  const isCustom = state.shareScope === 'custom';
  $('share-member-picker').hidden = !isCustom;
  if (isCustom) {
    const allUsers = state.data.users || [];
    const allSelected = allUsers.length > 0 && allUsers.every((u) => state.shareSelectedUsers.has(u.id));
    const hasSelected = state.shareSelectedUsers.size > 0;
    $('share-member-pills').innerHTML = allUsers.map((u) => {
      const active = state.shareSelectedUsers.has(u.id);
      return `<button type="button" class="share-member-pill${active ? ' active' : ''}" data-share-user="${esc(u.id)}" aria-pressed="${active}"><i class="color-dot" style="background:${userColor(u.id)}"></i><span>${esc(u.name)}</span></button>`;
    }).join('')
      + (!allSelected ? `<button type="button" class="share-member-pill share-pill-action" id="share-select-all">${esc(t('Select all'))}</button>` : '')
      + (hasSelected ? `<button type="button" class="share-member-pill share-pill-action share-pill-muted" id="share-deselect-all">${esc(t('Deselect all'))}</button>` : '');
  }

  renderShareKpisAndBar(report);

  const activeMembers = report.members.filter((m) => m.tokens > 0);
  const visualsEl = $('share-visuals');
  const wasVisualsHidden = visualsEl.hidden;
  visualsEl.hidden = activeMembers.length === 0;
  if (activeMembers.length > 0) {
    renderShareDonut(report);
    renderShareChart();
    syncShareSegmentedIndicators(wasVisualsHidden);
  } else {
    state.shareActiveBands = [];
    state.shareActiveBandSeries = null;
    if ($('share-show-cycles-wrap')) $('share-show-cycles-wrap').hidden = true;
    if ($('share-quota-cycles')) { $('share-quota-cycles').hidden = true; $('share-quota-cycles').innerHTML = ''; }
    hideShareChartTooltip();
  }

  $('share-list').innerHTML = report.members.map((m) => {
    const pct = (m.tokenShare * 100).toFixed(1);
    const costPct = report.totalCostUsd > 0 ? (m.costShare * 100).toFixed(1) + '%' : '—';
    const rate = cacheText(m.tokens, m.cacheReadTokens, m.outputTokens, m.unclassifiedTokens);
    const subLine = m.breakdown.length > 0
      ? `<span class="share-member-devices">${m.breakdown.slice(0, 4).map((d) => `${esc(d.name)} (${compact(d.tokens)})`).join(' · ')}${m.breakdown.length > 4 ? ` +${m.breakdown.length - 4}` : ''}</span>`
      : '';
    return `<tr>
      <td><div class="share-member-name"><i class="color-dot" style="background:${m.color}"></i><div><span class="share-member-title">${esc(m.name)}</span>${subLine}</div></div></td>
      <td title="${exact(m.tokens)}">${compact(m.tokens)}</td>
      <td><span class="share-pct-cell"><strong>${pct}%</strong><span class="share-mini-bar"><i style="width:${pct}%;background:${m.color}"></i></span></span></td>
      <td>${money(m.costUsd)}</td>
      <td>${costPct}</td>
      <td class="cache-hit-cell" title="${esc(rate.title)}">${rate.label}</td>
      <td class="share-model-cell" title="${esc(m.topModel || '')}">${m.topModel ? esc(m.topModel) : '—'}</td>
    </tr>`;
  }).join('');
  $('share-empty').hidden = report.totalTokens > 0;
}

const QUOTA_POOL_ORDER = { gemini: 0, claude_gpt: 1, gemini_argon: 2, codex: 0 };

function getQuotaFormatter(kind) {
  const tz = timezone();
  const key = `${state.lang}|${tz}|${kind}`;
  let fmt = quotaFmtCache.get(key);
  if (!fmt) {
    if (quotaFmtCache.size > 24) quotaFmtCache.clear();
    const loc = state.lang === 'zh' ? 'zh-CN' : 'en-US';
    if (kind === 'clock') {
      fmt = new Intl.DateTimeFormat(loc, { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false });
    } else if (kind === 'md') {
      fmt = new Intl.DateTimeFormat(loc, { timeZone: tz, month: 'short', day: 'numeric' });
    } else if (kind === 'shortDate') {
      fmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, month: '2-digit', day: '2-digit' });
    } else if (kind === 'isoDt') {
      fmt = new Intl.DateTimeFormat('sv-SE', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
    } else {
      fmt = new Intl.DateTimeFormat(loc, { timeZone: tz, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
    }
    quotaFmtCache.set(key, fmt);
  }
  return fmt;
}

function formatQuotaClock(sec) {
  return getQuotaFormatter('clock').format(new Date(sec * 1000)).replace(/^24:/, '00:');
}

function formatQuotaMonthDay(sec) {
  return getQuotaFormatter('md').format(new Date(sec * 1000));
}

function formatQuotaShortDate(sec) {
  return getQuotaFormatter('shortDate').format(new Date(sec * 1000));
}

function formatQuotaDateTime(sec) {
  return getQuotaFormatter('dt').format(new Date(sec * 1000)).replace(/\b24:/, '00:');
}

function formatQuotaIsoDateTime(sec) {
  return getQuotaFormatter('isoDt').format(new Date(sec * 1000)).replace(/\b24:/, '00:');
}

const QUOTA_7D_PERIOD_SEC = 7 * 86400;

function getTzPartsFormatter(timeZone) {
  let fmt = tzPartsFmtCache.get(timeZone);
  if (!fmt) {
    if (tzPartsFmtCache.size > 12) tzPartsFmtCache.clear();
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    });
    tzPartsFmtCache.set(timeZone, fmt);
  }
  return fmt;
}

function tzWallAsUtcMs(ms, fmt) {
  const parts = fmt.formatToParts(new Date(ms));
  let y = 1970, m = 1, d = 1, hh = 0, mm = 0, ss = 0;
  for (const p of parts) {
    if (p.type === 'year') y = Number(p.value);
    else if (p.type === 'month') m = Number(p.value);
    else if (p.type === 'day') d = Number(p.value);
    else if (p.type === 'hour') hh = Number(p.value) % 24;
    else if (p.type === 'minute') mm = Number(p.value);
    else if (p.type === 'second') ss = Number(p.value);
  }
  return Date.UTC(y, m - 1, d, hh, mm, ss);
}

function dayStartSecInTz(dateStr, timeZone = timezone()) {
  const tz = timeZone || 'Asia/Shanghai';
  const key = `${tz}|${dateStr}`;
  const cached = dayStartSecCache.get(key);
  if (cached !== undefined) return cached;
  if (dayStartSecCache.size > 1600) dayStartSecCache.clear();
  const y = Number(dateStr.slice(0, 4));
  const m = Number(dateStr.slice(5, 7));
  const d = Number(dateStr.slice(8, 10));
  const utcMs = Date.UTC(y, m - 1, d, 0, 0, 0);
  const fmt = getTzPartsFormatter(tz);
  const offset1 = tzWallAsUtcMs(utcMs, fmt) - utcMs;
  const candidate = utcMs - offset1;
  const offset2 = tzWallAsUtcMs(candidate, fmt) - candidate;
  const sec = Math.floor((utcMs - offset2) / 1000);
  dayStartSecCache.set(key, sec);
  return sec;
}

function getAll7dQuotaSeries() {
  const qw = state.data?.quotaWindows;
  if (!qw || !Array.isArray(qw.series) || qw.series.length === 0) return [];
  return qw.series.filter((s) => s && s.k === '7d' && Array.isArray(s.w) && s.w.length > 0);
}

function pick7dSeriesForAccount(accountId, seriesList = getAll7dQuotaSeries()) {
  if (!accountId || !seriesList.length) return null;
  const candidates = seriesList.filter((s) => s.a === accountId);
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    const oa = Object.hasOwn(QUOTA_POOL_ORDER, a.pl) ? QUOTA_POOL_ORDER[a.pl] : 50;
    const ob = Object.hasOwn(QUOTA_POOL_ORDER, b.pl) ? QUOTA_POOL_ORDER[b.pl] : 50;
    if (oa !== ob) return oa - ob;
    const ra = a.w.reduce((best, w) => Math.max(best, w?.r || 0), 0);
    const rb = b.w.reduce((best, w) => Math.max(best, w?.r || 0), 0);
    return rb - ra;
  });
  return candidates[0];
}

function getAvailable7dAccounts() {
  const all7d = getAll7dQuotaSeries();
  if (!all7d.length) return [];
  const byAcct = new Map();
  const order = [];
  const seen = new Set();
  const has7dSet = new Set(all7d.map((s) => s.a));
  for (const a of state.data?.quotaWindows?.accounts || []) {
    if (a?.id && has7dSet.has(a.id) && !seen.has(a.id)) {
      seen.add(a.id);
      order.push(a.id);
    }
  }
  for (const s of all7d) {
    if (s.a && !seen.has(s.a)) {
      seen.add(s.a);
      order.push(s.a);
    }
  }
  for (const acctId of order) {
    const chosen = pick7dSeriesForAccount(acctId, all7d);
    if (!chosen) continue;
    const meta = quotaAccountMeta(acctId, chosen);
    byAcct.set(acctId, { ...meta, series: chosen });
  }
  return [...byAcct.values()];
}

function pickPrimary7dSeriesByProvider(provider, userId = state.user, seriesList = getAll7dQuotaSeries()) {
  const provAll = seriesList.filter((s) => s.pr === provider);
  if (!provAll.length) return null;
  let pool = provAll;
  if (userId && userId !== 'all') {
    const userScoped = getQuotaSeriesForUser(userId).filter((s) => s.k === '7d' && s.pr === provider);
    if (userScoped.length > 0) pool = userScoped;
  }
  const acctIds = [...new Set(pool.map((s) => s.a))];
  const acctOrderMap = new Map((state.data?.quotaWindows?.accounts || []).map((a, idx) => [a.id, idx]));
  let bestSeries = null;
  let bestScore = null;
  for (const acctId of acctIds) {
    const candidate = pick7dSeriesForAccount(acctId, pool);
    if (!candidate) continue;
    let userTok = 0;
    let totalTok = 0;
    let latestObs = 0;
    for (const w of candidate.w || []) {
      totalTok += w?.t || 0;
      if (w?.o > latestObs) latestObs = w.o;
      if (userId && userId !== 'all' && w?.m && Object.hasOwn(w.m, userId)) {
        const entry = w.m[userId];
        if (Array.isArray(entry)) userTok += entry[0] || 0;
      }
    }
    const orderIdx = acctOrderMap.has(acctId) ? acctOrderMap.get(acctId) : 9999;
    const score = [userTok, totalTok, latestObs, -orderIdx];
    if (!bestScore || score[0] > bestScore[0]
      || (score[0] === bestScore[0] && score[1] > bestScore[1])
      || (score[0] === bestScore[0] && score[1] === bestScore[1] && score[2] > bestScore[2])
      || (score[0] === bestScore[0] && score[1] === bestScore[1] && score[2] === bestScore[2] && score[3] > bestScore[3])) {
      bestScore = score;
      bestSeries = candidate;
    }
  }
  return bestSeries;
}

function syncUsageQuotaOverlayControl() {
  const wrap = $('chart-quota-wrap');
  const select = $('chart-quota-overlay');
  if (!wrap || !select) return;
  const avail = getAvailable7dAccounts();
  if (avail.length === 0) {
    wrap.hidden = true;
    return;
  }
  wrap.hidden = false;
  const selectKey = `${state.lang}|${avail.map((a) => `${a.id}:${a.alias}`).join('\0')}`;
  if (selectKey !== lastQuotaOverlaySelectKey) {
    lastQuotaOverlaySelectKey = selectKey;
    const opts = [`<option value="auto">${esc(t('Auto'))}</option>`];
    for (const acct of avail) {
      const label = /\(7d\)\s*$/i.test(acct.alias) ? acct.alias : `${acct.alias} (7d)`;
      opts.push(`<option value="${esc(acct.id)}">${esc(label)}</option>`);
    }
    opts.push(`<option value="off">${esc(t('Off'))}</option>`);
    select.innerHTML = opts.join('');
  }
  const validVal = state.chartQuotaOverlay === 'auto'
    || state.chartQuotaOverlay === 'off'
    || avail.some((a) => a.id === state.chartQuotaOverlay);
  select.value = validVal ? state.chartQuotaOverlay : 'auto';
  select.setAttribute('aria-label', t('Reset cycle bands'));
}

function resolveShareQuotaSeries() {
  const all7d = getAll7dQuotaSeries();
  if (!all7d.length) return null;
  if (state.shareScope.startsWith('account:')) {
    return pick7dSeriesForAccount(state.shareScope.slice(8), all7d);
  }
  if (state.shareScope.startsWith('group:')) {
    const group = (state.data?.groups || []).find((g) => g.id === state.shareScope.slice(6));
    if (group?.mode === 'accounts') {
      return (group.accounts || []).length === 1 ? pick7dSeriesForAccount(group.accounts[0], all7d) : null;
    }
    return state.shareClient === 'codex' ? pickPrimary7dSeriesByProvider('codex', 'all', all7d) : null;
  }
  if ((state.shareScope === 'all' || state.shareScope === 'custom') && state.shareClient === 'codex') {
    return pickPrimary7dSeriesByProvider('codex', 'all', all7d);
  }
  return null;
}

function resolveUsageQuotaSeries(visibleOrder = []) {
  const all7d = getAll7dQuotaSeries();
  if (!all7d.length || state.chartQuotaOverlay === 'off') return null;
  if (state.chartQuotaOverlay && state.chartQuotaOverlay !== 'auto') {
    const explicit = pick7dSeriesForAccount(state.chartQuotaOverlay, all7d);
    if (explicit) return explicit;
  }
  if (state.user !== 'all' && state.chartGroup === 'account') {
    const visibleAgy = (visibleOrder || []).filter((id) => id && id !== 'unattributed');
    if (visibleAgy.length === 1) return pick7dSeriesForAccount(visibleAgy[0], all7d);
    for (const acctId of visibleAgy) {
      const matched = pick7dSeriesForAccount(acctId, all7d);
      if (matched) return matched;
    }
    return null;
  }
  if (state.provider === 'codex') return pickPrimary7dSeriesByProvider('codex', state.user, all7d);
  if (state.provider === 'antigravity') return pickPrimary7dSeriesByProvider('antigravity', state.user, all7d);
  return null;
}

function buildQuotaCycleBands(series, dates, rows, visibleSet, metric, timeZone, newest, plot) {
  if (!series || !Array.isArray(series.w) || series.w.length === 0 || !Array.isArray(dates) || dates.length === 0) return [];
  const obsList = getSortedSeriesWindows(series).filter((w) => w && Number.isFinite(w.r) && w.r > 0);
  if (obsList.length === 0) return [];

  const tz = timeZone || 'Asia/Shanghai';
  const chronDates = newest ? dates.slice().reverse() : dates.slice();
  if (chronDates.length > 1 && chronDates[0] > chronDates[chronDates.length - 1]) chronDates.reverse();
  const n = chronDates.length;

  const dayStarts = new Array(n);
  const dayEnds = new Array(n);
  const dayMids = new Array(n);
  for (let i = 0; i < n; i++) {
    const ds = dayStartSecInTz(chronDates[i], tz);
    const de = dayStartSecInTz(shift(chronDates[i], 1), tz);
    dayStarts[i] = ds;
    dayEnds[i] = de;
    dayMids[i] = (ds + de) / 2;
  }
  const firstDayStartSec = dayStarts[0];
  const lastDayEndSec = dayEnds[n - 1];

  // Anchor-first backward greedy selection of strictly non-overlapping observed 7d windows
  const OBS_JITTER_SEC = 3600;
  const MAX_PROJ_SLOTS = 120;
  const selectedObs = [];
  for (let i = obsList.length - 1; i >= 0; i--) {
    const obs = obsList[i];
    const oReset = obs.r;
    const oStart = Number.isFinite(obs.s) && obs.s > 0 && obs.s < oReset
      ? obs.s
      : oReset - QUOTA_7D_PERIOD_SEC;
    if (selectedObs.length === 0) {
      selectedObs.push({
        startSec: oStart,
        resetSec: oReset,
        peakUsedTenths: Number.isFinite(obs.u) ? obs.u : null,
        observed: true,
        officialTokens: obs.t || 0,
        officialCost: obs.c || 0,
        officialMembers: obs.m || null,
        src: obs.src || 'oauth'
      });
      continue;
    }
    const nextStart = selectedObs[selectedObs.length - 1].startSec;
    if (oReset <= nextStart + OBS_JITTER_SEC) {
      const clampedReset = Math.min(oReset, nextStart);
      if (oStart < clampedReset) {
        selectedObs.push({
          startSec: oStart,
          resetSec: clampedReset,
          peakUsedTenths: Number.isFinite(obs.u) ? obs.u : null,
          observed: true,
          officialTokens: obs.t || 0,
          officialCost: obs.c || 0,
          officialMembers: obs.m || null,
          src: obs.src || 'oauth'
        });
      }
    }
  }
  selectedObs.reverse();

  const rawBands = [];
  const pushProjected = (slotStart, slotReset) => {
    if (slotStart < slotReset && slotStart < lastDayEndSec && slotReset > firstDayStartSec) {
      rawBands.push({
        startSec: slotStart,
        resetSec: slotReset,
        peakUsedTenths: null,
        observed: false,
        officialTokens: 0,
        officialCost: 0,
        officialMembers: null,
        src: 'projected'
      });
    }
  };

  // 1. Backward projected tail before oldest selected observed window
  const oldestStart = selectedObs[0].startSec;
  if (firstDayStartSec < oldestStart) {
    const stepsBack = Math.min(MAX_PROJ_SLOTS, Math.ceil((oldestStart - firstDayStartSec) / QUOTA_7D_PERIOD_SEC));
    for (let k = stepsBack; k >= 1; k--) {
      const slotReset = oldestStart - (k - 1) * QUOTA_7D_PERIOD_SEC;
      pushProjected(slotReset - QUOTA_7D_PERIOD_SEC, slotReset);
    }
  }

  // 2. Selected observed backbone + projected slots strictly inside >=7d internal gaps
  for (let i = 0; i < selectedObs.length; i++) {
    if (i > 0) {
      const gapStart = selectedObs[i - 1].resetSec;
      const gapEnd = selectedObs[i].startSec;
      const gapLen = gapEnd - gapStart;
      if (gapLen >= QUOTA_7D_PERIOD_SEC) {
        const gapSlots = Math.min(MAX_PROJ_SLOTS, Math.floor(gapLen / QUOTA_7D_PERIOD_SEC));
        for (let k = gapSlots; k >= 1; k--) {
          const slotReset = gapEnd - (k - 1) * QUOTA_7D_PERIOD_SEC;
          const slotStart = slotReset - QUOTA_7D_PERIOD_SEC;
          if (slotStart >= gapStart) pushProjected(slotStart, slotReset);
        }
      }
    }
    const b = selectedObs[i];
    if (b.startSec < lastDayEndSec && b.resetSec > firstDayStartSec) {
      rawBands.push(b);
    }
  }

  // 3. Forward projected tail after newest selected observed window
  const newestReset = selectedObs[selectedObs.length - 1].resetSec;
  if (lastDayEndSec > newestReset) {
    const stepsFwd = Math.min(MAX_PROJ_SLOTS, Math.ceil((lastDayEndSec - newestReset) / QUOTA_7D_PERIOD_SEC));
    for (let k = 1; k <= stepsFwd; k++) {
      const slotStart = newestReset + (k - 1) * QUOTA_7D_PERIOD_SEC;
      pushProjected(slotStart, slotStart + QUOTA_7D_PERIOD_SEC);
    }
  }

  const plotLeft = plot?.left ?? 50;
  const plotWidth = Math.max(1, plot?.width ?? 1);
  const plotRight = plotLeft + plotWidth;

  const tsToXRaw = (tsSec) => {
    if (n === 1) {
      const span = Math.max(1, dayEnds[0] - dayStarts[0]);
      const frac = (tsSec - dayStarts[0]) / span;
      const u = newest ? (1 - frac) : frac;
      return plotLeft + u * plotWidth;
    }
    let fracIdx;
    if (tsSec <= dayMids[0]) {
      fracIdx = (tsSec - dayMids[0]) / Math.max(1, dayEnds[0] - dayStarts[0]);
    } else if (tsSec >= dayMids[n - 1]) {
      fracIdx = (n - 1) + (tsSec - dayMids[n - 1]) / Math.max(1, dayEnds[n - 1] - dayStarts[n - 1]);
    } else {
      let lo = 0, hi = n - 2;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (tsSec < dayMids[mid]) hi = mid - 1;
        else if (tsSec > dayMids[mid + 1]) lo = mid + 1;
        else { lo = mid; break; }
      }
      const j = Math.max(0, Math.min(n - 2, lo));
      fracIdx = j + (tsSec - dayMids[j]) / Math.max(1, dayMids[j + 1] - dayMids[j]);
    }
    const u = newest ? ((n - 1) - fracIdx) / (n - 1) : fracIdx / (n - 1);
    return plotLeft + u * plotWidth;
  };

  const rowEntries = (rows || []).map((row) => {
    const ds = dayStartSecInTz(row.date, tz);
    const de = dayStartSecInTz(shift(row.date, 1), tz);
    return {
      mid: (ds + de) / 2,
      tokMap: row.tokensBySeries || row.tokens || (metric === 'tokens' ? row.values : null),
      costMap: row.costBySeries || row.cost || (metric === 'cost' ? row.values : null),
      valMap: metric === 'cost'
        ? (row.costBySeries || row.cost || row.values)
        : (row.tokensBySeries || row.tokens || row.values)
    };
  });

  const nowSec = Math.floor(Date.now() / 1000);
  const bands = [];
  for (const b of rawBands) {
    const x1Raw = tsToXRaw(b.startSec);
    const x2Raw = tsToXRaw(b.resetSec);
    const x1 = Math.max(plotLeft, Math.min(plotRight, x1Raw));
    const x2 = Math.max(plotLeft, Math.min(plotRight, x2Raw));
    const xStart = Math.min(x1, x2);
    const xWidth = Math.abs(x2 - x1);

    let totalValue = 0;
    let totalTokens = 0;
    let totalCost = 0;
    let dayCount = 0;
    const bySeries = Object.create(null);
    for (const r of rowEntries) {
      if (r.mid < b.startSec || r.mid >= b.resetSec) continue;
      dayCount++;
      if (!visibleSet || visibleSet.size === 0) continue;
      for (const id of visibleSet) {
        const v = r.valMap?.[id] || 0;
        const tok = r.tokMap?.[id] || 0;
        const cost = r.costMap?.[id] || 0;
        if (v === 0 && tok === 0 && cost === 0) continue;
        totalValue += v;
        totalTokens += tok;
        totalCost += cost;
        let acc = bySeries[id];
        if (!acc) {
          acc = { value: 0, tokens: 0, cost: 0 };
          bySeries[id] = acc;
        }
        acc.value += v;
        acc.tokens += tok;
        acc.cost += cost;
      }
    }

    if (xWidth <= 0.5 && dayCount === 0) continue;

    const peakPct = b.observed && b.peakUsedTenths !== null
      ? Math.max(0, Math.min(100, b.peakUsedTenths / 10))
      : null;

    bands.push({
      ...b,
      cycleKey: String(b.resetSec),
      x1,
      x2,
      xStart,
      xWidth,
      xResetRaw: x2Raw,
      hasResetDivider: x2Raw > plotLeft + 2 && x2Raw < plotRight - 2,
      value: totalValue,
      tokens: totalTokens,
      cost: totalCost,
      dayCount,
      bySeries,
      rangeLabel: `${formatQuotaShortDate(b.startSec)}–${formatQuotaShortDate(b.resetSec)}`,
      resetLabel: `${formatQuotaShortDate(b.resetSec)} ${formatQuotaClock(b.resetSec)}`,
      resetFullLabel: formatQuotaIsoDateTime(b.resetSec),
      isCurrent: b.startSec <= nowSec && nowSec < b.resetSec,
      peakPct
    });
  }

  return bands;
}

function estimateBandLabelWidth(text) {
  let w = 0;
  for (const ch of text) {
    if (ch === ' ') w += 3.6;
    else if (ch === '·') w += 4.6;
    else if (ch === '%') w += 9.2;
    else if (ch === '/' || ch === '–' || ch === '-') w += 5.6;
    else w += 6.9;
  }
  return w;
}

function renderQuotaBandsSvg(bands, selectedKey, bandTop, bottom, plotLeft = 50, plotWidth = 600) {
  if (!bands || bands.length === 0) return '';
  const bandH = Math.max(1, bottom - bandTop);
  const plotRight = plotLeft + Math.max(1, plotWidth);
  const LABEL_CLEARANCE = 10;
  let rects = '';
  let dividers = '';
  const seenDividers = new Set();
  const labelCandidates = [];

  for (let i = 0; i < bands.length; i++) {
    const b = bands[i];
    const isSel = Boolean(selectedKey && b.cycleKey === selectedKey);
    const cls = `quota-band ${i % 2 === 0 ? 'is-even' : 'is-odd'}${b.isCurrent ? ' is-current' : ''}${isSel ? ' is-selected' : ''}`;
    rects += `<rect class="${cls}" data-cycle-key="${esc(b.cycleKey)}" x="${b.xStart.toFixed(1)}" y="${bandTop}" width="${b.xWidth.toFixed(1)}" height="${bandH}"/>`;
    if (b.hasResetDivider) {
      const xKey = b.xResetRaw.toFixed(1);
      if (!seenDividers.has(xKey)) {
        seenDividers.add(xKey);
        dividers += `<line class="quota-band-divider${b.isCurrent ? ' is-current' : ''}" x1="${xKey}" x2="${xKey}" y1="${bandTop}" y2="${bottom}"/>`;
      }
    }
    if (b.xWidth >= 72) {
      labelCandidates.push({ b, isSel });
    }
  }

  labelCandidates.sort((a, b) => {
    if (a.isSel !== b.isSel) return a.isSel ? -1 : 1;
    if (a.b.isCurrent !== b.b.isCurrent) return a.b.isCurrent ? -1 : 1;
    if (a.b.observed !== b.b.observed) return a.b.observed ? -1 : 1;
    return b.b.xWidth - a.b.xWidth;
  });

  const placedLabels = [];
  for (const { b, isSel } of labelCandidates) {
    const options = b.peakPct !== null
      ? [`${b.rangeLabel} · ${Math.round(b.peakPct)}%`, b.rangeLabel]
      : [b.rangeLabel];
    const cx = b.xStart + b.xWidth / 2;
    for (const text of options) {
      const estW = estimateBandLabelWidth(text);
      if (estW + 6 > b.xWidth) continue;
      const minX = cx - estW / 2;
      const maxX = cx + estW / 2;
      if (minX < plotLeft + 4 || maxX > plotRight - 4) continue;
      const collides = placedLabels.some((p) => !(maxX + LABEL_CLEARANCE <= p.minX || minX >= p.maxX + LABEL_CLEARANCE));
      if (collides) continue;
      placedLabels.push({ b, isSel, cx, minX, maxX, text });
      break;
    }
  }

  placedLabels.sort((a, b) => a.cx - b.cx);
  let labels = '';
  for (const { b, isSel, cx, text } of placedLabels) {
    const lblCls = `quota-band-label${b.isCurrent ? ' is-current' : ''}${isSel ? ' is-selected' : ''}`;
    labels += `<text class="${lblCls}" data-cycle-label="${esc(b.cycleKey)}" x="${cx.toFixed(1)}" y="${bandTop + 12}" text-anchor="middle">${esc(text)}</text>`;
  }

  return `<g class="quota-bands-layer">${rects}${dividers}${labels}</g>`;
}

function buildCycleDetailHtml(band, kind, metric, seriesLabelFn, seriesColorFn) {
  if (!band) return '';
  const isCost = metric === 'cost';
  const dataAttr = kind === 'share' ? 'data-share-cycle' : 'data-usage-cycle';
  const resetPart = `(${t('Reset at')} ${band.resetLabel})`;
  const srcPart = band.peakPct !== null
    ? `<span class="quota-cycle-detail-badge quota-tone-${quotaTone(band.peakPct)}">${esc(t('Official'))} ${Math.round(band.peakPct)}%</span>`
    : `<span class="quota-cycle-detail-muted">${esc(t('Projected'))}</span>`;
  const totalLead = state.lang === 'zh' ? '共' : t('Total');
  const totalPrimary = isCost ? money(band.cost) : compact(band.tokens);
  const totalSecondary = isCost ? compact(band.tokens) : money(band.cost);
  const entries = Object.entries(band.bySeries || {})
    .filter(([, vals]) => (isCost ? vals.cost : vals.tokens) > 0)
    .sort((a, b) => ((isCost ? b[1].cost : b[1].tokens) - (isCost ? a[1].cost : a[1].tokens)) || (b[1].tokens - a[1].tokens));
  const denom = isCost ? band.cost : band.tokens;
  const shown = entries.slice(0, 5);
  const extra = entries.length - shown.length;
  const breakdownHtml = shown.map(([id, vals]) => {
    const val = isCost ? vals.cost : vals.tokens;
    const pct = denom > 0 ? Math.round(val / denom * 100) : 0;
    return `<span class="quota-cycle-detail-member"><i class="color-dot" style="background:${seriesColorFn(id)}"></i><span>${esc(seriesLabelFn(id))}</span><b>${pct}%</b></span>`;
  }).join('') + (extra > 0 ? `<span class="quota-cycle-detail-muted">+${extra}</span>` : '');
  return `<div class="quota-cycle-detail-main">`
    + `<strong class="quota-cycle-detail-range">${esc(band.rangeLabel)}</strong>`
    + `<span class="quota-cycle-detail-muted">${esc(resetPart)}</span>`
    + `<span class="quota-cycle-detail-sep">·</span>${srcPart}`
    + `<span class="quota-cycle-detail-sep">·</span>`
    + `<span class="quota-cycle-detail-total">${esc(totalLead)} <b>${esc(totalPrimary)}</b> <span class="quota-cycle-detail-muted">(${esc(totalSecondary)})</span></span>`
    + (breakdownHtml ? `<span class="quota-cycle-detail-sep">·</span><span class="quota-cycle-detail-members">${breakdownHtml}</span>` : '')
    + `</div>`
    + `<button type="button" class="quota-cycle-clear" ${dataAttr}="" aria-label="${esc(t('Clear selection'))}" title="${esc(t('Clear selection'))}">×</button>`;
}

function renderQuotaCyclesStrip({ containerEl, kind, series, bands, selectedKey, metric, newest, seriesLabelFn, seriesColorFn }) {
  if (!containerEl) return;
  if (!series || !bands || bands.length === 0) {
    containerEl.hidden = true;
    containerEl.innerHTML = '';
    return;
  }
  const MAX_CHIPS = 10;
  const truncated = bands.length > MAX_CHIPS;
  const shown = truncated ? bands.slice(-MAX_CHIPS) : bands.slice();
  if (newest) shown.reverse();
  const meta = quotaAccountMeta(series.a, series);
  const dataAttr = kind === 'share' ? 'data-share-cycle' : 'data-usage-cycle';
  const isCost = metric === 'cost';

  const chipsHtml = shown.map((b) => {
    const isSel = Boolean(selectedKey && b.cycleKey === selectedKey);
    const valText = isCost ? money(b.cost) : compact(b.tokens);
    const statusText = b.observed && b.peakPct !== null
      ? `${t('Official')} ${b.peakPct.toFixed(1)}%`
      : t('Projected');
    const tip = `${t('Reset at')}: ${b.resetFullLabel} · ${statusText} · ${compact(b.tokens)} Tokens (${money(b.cost)})`;
    return `<button type="button" class="quota-cycle-chip${b.isCurrent ? ' is-current' : ''}${isSel ? ' is-selected' : ''}${b.observed ? ' is-observed' : ' is-projected'}" ${dataAttr}="${esc(b.cycleKey)}" aria-pressed="${isSel}" title="${esc(tip)}">`
      + (b.isCurrent ? '<i class="quota-cycle-dot" aria-hidden="true"></i>' : '')
      + `<span class="quota-cycle-range">${esc(b.rangeLabel)}</span>`
      + (b.isCurrent ? `<span class="quota-cycle-tag">${esc(t('Current'))}</span>` : '')
      + (b.peakPct !== null ? `<span class="quota-cycle-pct quota-tone-${quotaTone(b.peakPct)}">${Math.round(b.peakPct)}%</span>` : '')
      + `<span class="quota-cycle-val">${esc(valText)}</span>`
      + `</button>`;
  }).join('');

  const countHint = truncated
    ? (state.lang === 'zh' ? `${t('Latest')} ${shown.length}/${bands.length} ${t('cycles')}` : `${t('Latest')} ${shown.length} / ${bands.length}`)
    : '';
  const selBand = selectedKey ? bands.find((b) => b.cycleKey === selectedKey) || null : null;
  const detailHtml = selBand ? buildCycleDetailHtml(selBand, kind, metric, seriesLabelFn, seriesColorFn) : '';

  containerEl.hidden = false;
  containerEl.innerHTML = `<div class="quota-cycles-head">`
    + `<span class="quota-cycles-label">${esc(t('Reset cycles'))} · ${esc(meta.alias)} (7d)</span>`
    + (countHint ? `<span class="quota-cycles-count">${esc(countHint)}</span>` : '')
    + `</div>`
    + `<div class="quota-cycles-strip" role="group" aria-label="${esc(t('Reset cycles'))}">${chipsHtml}</div>`
    + `<div class="quota-cycle-detail" id="${kind}-quota-cycle-detail"${selBand ? '' : ' hidden=""'}>${detailHtml}</div>`;

  const stripKey = `${kind}|${series.a}|${bands.length}|${bands[bands.length - 1]?.cycleKey || ''}|${newest ? 1 : 0}`;
  const prevKey = kind === 'share' ? lastShareCycleStripKey : lastUsageCycleStripKey;
  if (stripKey !== prevKey) {
    if (kind === 'share') lastShareCycleStripKey = stripKey;
    else lastUsageCycleStripKey = stripKey;
    const stripEl = containerEl.querySelector('.quota-cycles-strip');
    if (stripEl && !newest) {
      requestAnimationFrame(() => {
        if (stripEl.scrollWidth > stripEl.clientWidth + 1) stripEl.scrollLeft = stripEl.scrollWidth;
      });
    }
  }
}

function toggleQuotaCycleSelection(kind, cycleKey) {
  const isShare = kind === 'share';
  const prevKey = isShare ? state.shareSelectedCycleKey : state.usageSelectedCycleKey;
  const nextKey = (!cycleKey || prevKey === cycleKey) ? '' : cycleKey;
  if (isShare) state.shareSelectedCycleKey = nextKey;
  else state.usageSelectedCycleKey = nextKey;

  const svgEl = $(isShare ? 'share-daily-chart' : 'usage-chart');
  if (svgEl) {
    svgEl.querySelectorAll('.quota-band[data-cycle-key]').forEach((el) => {
      el.classList.toggle('is-selected', Boolean(nextKey && el.dataset.cycleKey === nextKey));
    });
    svgEl.querySelectorAll('.quota-band-label[data-cycle-label]').forEach((el) => {
      el.classList.toggle('is-selected', Boolean(nextKey && el.dataset.cycleLabel === nextKey));
    });
  }

  const containerEl = $(isShare ? 'share-quota-cycles' : 'usage-quota-cycles');
  const attrName = isShare ? 'shareCycle' : 'usageCycle';
  const attrSel = isShare ? 'button[data-share-cycle]' : 'button[data-usage-cycle]';
  if (containerEl) {
    containerEl.querySelectorAll(attrSel).forEach((btn) => {
      if (!btn.dataset[attrName]) return;
      const active = Boolean(nextKey && btn.dataset[attrName] === nextKey);
      btn.classList.toggle('is-selected', active);
      btn.setAttribute('aria-pressed', active);
    });
  }

  const detailEl = $(`${kind}-quota-cycle-detail`);
  if (detailEl) {
    const bands = isShare ? state.shareActiveBands : state.usageActiveBands;
    const selBand = nextKey ? bands.find((b) => b.cycleKey === nextKey) || null : null;
    if (selBand) {
      const metric = isShare ? state.shareMetric : state.metric;
      const labelFn = isShare ? ((id) => userById.get(id)?.name || id) : chartLabel;
      const colorFn = isShare ? userColor : chartColor;
      detailEl.innerHTML = buildCycleDetailHtml(selBand, kind, metric, labelFn, colorFn);
      detailEl.hidden = false;
    } else {
      detailEl.hidden = true;
      detailEl.innerHTML = '';
    }
  }
}

function findBandForDate(bands, dateStr) {
  if (!bands || bands.length === 0 || !dateStr) return null;
  const tz = timezone();
  const s = dayStartSecInTz(dateStr, tz);
  const e = dayStartSecInTz(shift(dateStr, 1), tz);
  const mid = (s + e) / 2;
  for (const b of bands) {
    if (b.startSec <= mid && mid < b.resetSec) return b;
  }
  return null;
}

function tooltipCycleRowHtml(bands, dateStr) {
  const b = findBandForDate(bands, dateStr);
  if (!b) return '';
  const pctPart = b.peakPct !== null ? ` (${Math.round(b.peakPct)}%)` : '';
  return `<div class="chart-tooltip-cycle"><span>${esc(t('Reset cycle'))} ${esc(b.rangeLabel)}${esc(pctPart)}</span></div>`;
}

function formatQuotaDurationMin(mins) {
  const total = Math.max(0, Math.round(mins));
  if (total >= 1440) {
    const d = Math.floor(total / 1440);
    const h = Math.floor((total % 1440) / 60);
    return h > 0 ? `${d}d ${h}h` : `${d}d`;
  }
  if (total >= 60) {
    const h = Math.floor(total / 60);
    const m = total % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  return `${total}m`;
}

function formatQuotaDurationSec(sec) {
  if (sec <= 0) return '0m';
  if (sec < 60) return '<1m';
  return formatQuotaDurationMin(Math.ceil(sec / 60));
}

function formatQuotaRange(startSec, resetSec, kind) {
  if (kind === '7d') {
    return `${formatQuotaMonthDay(startSec)} → ${formatQuotaMonthDay(resetSec)}`;
  }
  const sameDay = formatQuotaShortDate(startSec) === formatQuotaShortDate(resetSec);
  if (sameDay) {
    return `${formatQuotaShortDate(startSec)} ${formatQuotaClock(startSec)} → ${formatQuotaClock(resetSec)}`;
  }
  return `${formatQuotaShortDate(startSec)} ${formatQuotaClock(startSec)} → ${formatQuotaShortDate(resetSec)} ${formatQuotaClock(resetSec)}`;
}

function quotaTone(pct) {
  return pct >= 85 ? 'danger' : pct >= 60 ? 'warn' : 'ok';
}

function quotaStrokeVar(tone) {
  return tone === 'danger' ? 'var(--danger)' : tone === 'warn' ? 'var(--warning)' : 'var(--success)';
}

function quotaSourceLabel(src) {
  if (src === 'oauth') return t('OAuth');
  if (src === 'rpc') return t('RPC');
  if (src === 'cli') return t('CLI');
  if (src === 'log429') return t('429 Log');
  if (src === 'codex_jsonl') return t('Codex JSONL');
  return src || '—';
}

function quotaProviderShort(pr) {
  if (pr === 'antigravity') return 'AGY';
  if (pr === 'codex') return 'Codex';
  return pr || '';
}

function quotaAccountMeta(accountId, fallbackSeries = null) {
  const qMeta = quotaAccountById.get(accountId);
  const aMeta = accountById.get(accountId);
  return {
    id: accountId,
    alias: qMeta?.alias || aMeta?.alias || accountId,
    provider: qMeta?.provider || fallbackSeries?.pr || (String(accountId).startsWith('codex_') ? 'codex' : 'antigravity'),
    plan: qMeta?.plan || fallbackSeries?.plan || ''
  };
}

function getQuotaSeriesForUser(userId = state.user) {
  const qw = state.data?.quotaWindows;
  if (!qw || !Array.isArray(qw.series) || qw.series.length === 0) return [];
  const valid = qw.series.filter((s) => s && Array.isArray(s.w) && s.w.length > 0);
  if (userId === 'all') return valid;
  return valid.filter((s) => s.w.some((win) => {
    const entry = win?.m && Object.hasOwn(win.m, userId) ? win.m[userId] : null;
    return Array.isArray(entry) && ((entry[0] || 0) > 0 || (entry[1] || 0) > 0);
  }));
}

function hasQuotaForUser(userId = state.user) {
  return getQuotaSeriesForUser(userId).length > 0;
}

function getSortedSeriesWindows(series) {
  if (!series || !Array.isArray(series.w)) return [];
  return series.w.slice().sort((a, b) => ((a.r || 0) - (b.r || 0)) || ((a.s || 0) - (b.s || 0)));
}

function decodeQuotaPoints(win, series) {
  const spanMin = win && win.r > win.s ? Math.round((win.r - win.s) / 60) : 0;
  const windowMin = Math.max(1, spanMin || series?.wm || (series?.k === '7d' ? 10080 : 300));
  const rawP = Array.isArray(win?.p) ? win.p : [];
  const pts = [];
  for (let i = 0; i + 1 < rawP.length; i += 2) {
    const dtMin = Math.max(0, Math.min(windowMin, Number(rawP[i]) || 0));
    const usedTenths = Math.max(0, Math.min(1000, Number(rawP[i + 1]) || 0));
    pts.push({
      dtMin,
      usedTenths,
      pct: usedTenths / 10,
      tsSec: (win?.s || 0) + Math.round(dtMin * 60),
      localRate: null
    });
  }
  if (pts.length === 0 && Number.isFinite(win?.u)) {
    const dtMin = win.o && win.s ? Math.max(0, Math.min(windowMin, (win.o - win.s) / 60)) : windowMin;
    const usedTenths = Math.max(0, Math.min(1000, Number(win.u) || 0));
    pts.push({
      dtMin,
      usedTenths,
      pct: usedTenths / 10,
      tsSec: (win?.s || 0) + Math.round(dtMin * 60),
      localRate: null
    });
  }
  pts.sort((a, b) => a.dtMin - b.dtMin);
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) {
      const dtH = (pts[i].dtMin - pts[i - 1].dtMin) / 60;
      pts[i].localRate = dtH > 0 ? Math.max(0, (pts[i].pct - pts[i - 1].pct) / dtH) : null;
    } else if (pts[0].dtMin > 0 && win?.src !== 'log429') {
      pts[0].localRate = Math.max(0, pts[0].pct / (pts[0].dtMin / 60));
    }
  }
  return { windowMin, pts };
}

function computeQuotaProjection(win, series, pts, windowMin, nowSec) {
  const isLive = Boolean(win && win.r > nowSec);
  const rawU = Number.isFinite(win?.u) ? win.u : (pts.length ? pts[pts.length - 1].usedTenths : 0);
  const peakPct = Math.max(0, Math.min(100, rawU / 10));
  let ratePerHour = null;
  let willExhaustBeforeReset = false;
  let beforeResetMin = 0;
  let exhaustTsSec = 0;
  let projEndMin = windowMin;
  let projEndPct = peakPct;
  let hasProjection = false;

  if (isLive && pts.length >= 2 && peakPct < 99.5) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    const dtH = (last.dtMin - first.dtMin) / 60;
    if (dtH > 0) {
      ratePerHour = Math.max(0, (last.pct - first.pct) / dtH);
      hasProjection = true;
      if (ratePerHour > 0.01) {
        const hoursTo100 = (100 - last.pct) / ratePerHour;
        const exhaustMin = last.dtMin + hoursTo100 * 60;
        if (exhaustMin < windowMin) {
          willExhaustBeforeReset = true;
          beforeResetMin = Math.max(1, windowMin - exhaustMin);
          exhaustTsSec = win.s + Math.round(exhaustMin * 60);
          projEndMin = exhaustMin;
          projEndPct = 100;
        } else {
          projEndMin = windowMin;
          projEndPct = Math.min(100, last.pct + ratePerHour * ((windowMin - last.dtMin) / 60));
        }
      } else {
        projEndMin = windowMin;
        projEndPct = last.pct;
      }
    }
  }

  return { isLive, peakPct, ratePerHour, willExhaustBeforeReset, beforeResetMin, exhaustTsSec, projEndMin, projEndPct, hasProjection };
}

function resolveQuotaSelection() {
  const scopedSeries = getQuotaSeriesForUser(state.user);
  if (scopedSeries.length === 0) return null;

  const availableProviders = ['antigravity', 'codex'].filter((p) => scopedSeries.some((s) => s.pr === p));
  for (const s of scopedSeries) {
    if (s.pr && !availableProviders.includes(s.pr)) availableProviders.push(s.pr);
  }

  if (availableProviders.length === 1) {
    if (state.quotaProvider !== 'all' && state.quotaProvider !== availableProviders[0]) {
      state.quotaProvider = availableProviders[0];
    }
  } else if (state.quotaProvider !== 'all' && !availableProviders.includes(state.quotaProvider)) {
    state.quotaProvider = 'all';
  }

  const effectiveProvider = availableProviders.length === 1 ? availableProviders[0] : state.quotaProvider;
  const providerSeries = effectiveProvider === 'all'
    ? scopedSeries
    : scopedSeries.filter((s) => s.pr === effectiveProvider);

  const acctOrder = [];
  const acctSeen = new Set();
  const providerAcctSet = new Set(providerSeries.map((s) => s.a));
  for (const a of state.data?.quotaWindows?.accounts || []) {
    if (a?.id && providerAcctSet.has(a.id) && !acctSeen.has(a.id)) {
      acctSeen.add(a.id);
      acctOrder.push(a.id);
    }
  }
  for (const s of providerSeries) {
    if (s.a && !acctSeen.has(s.a)) {
      acctSeen.add(s.a);
      acctOrder.push(s.a);
    }
  }

  if (!acctOrder.includes(state.quotaAccount)) {
    state.quotaAccount = acctOrder[0] || '';
  }

  const acctSeries = providerSeries.filter((s) => s.a === state.quotaAccount);
  const acctKinds = ['5h', '7d'].filter((k) => acctSeries.some((s) => s.k === k));
  if (!acctKinds.includes(state.quotaKind)) {
    state.quotaKind = acctKinds[0] || '5h';
  }

  const poolSeries = acctSeries
    .filter((s) => s.k === state.quotaKind)
    .sort((a, b) => {
      const oa = Object.hasOwn(QUOTA_POOL_ORDER, a.pl) ? QUOTA_POOL_ORDER[a.pl] : 50;
      const ob = Object.hasOwn(QUOTA_POOL_ORDER, b.pl) ? QUOTA_POOL_ORDER[b.pl] : 50;
      return (oa - ob) || String(a.lb || a.pl).localeCompare(String(b.lb || b.pl));
    });

  if (!poolSeries.some((s) => s.pl === state.quotaPool)) {
    state.quotaPool = poolSeries[0]?.pl || '';
  }

  const activeSeries = poolSeries.find((s) => s.pl === state.quotaPool) || poolSeries[0];
  const windows = getSortedSeriesWindows(activeSeries);
  let activeWindow = windows.find((w) => String(w.r) === state.quotaWindowKey);
  if (!activeWindow) {
    activeWindow = windows[windows.length - 1] || null;
    state.quotaWindowKey = activeWindow ? String(activeWindow.r) : '';
  }

  return {
    scopedSeries,
    availableProviders,
    effectiveProvider,
    providerSeries,
    acctOrder,
    acctSeries,
    acctKinds,
    poolSeries,
    activeSeries,
    windows,
    activeWindow
  };
}

function syncQuotaSegmentedIndicators(immediate = false) {
  const items = [];
  document.querySelectorAll('#quota-view .segmented').forEach((seg) => {
    items.push({ container: seg, selector: 'button.active', indicatorClass: 'seg-indicator', immediate });
  });
  if (items.length) syncIndicators(items);
}

function measureQuotaChartRect() {
  const svg = $('quota-window-chart');
  const container = svg?.parentElement;
  if (!svg || !container) return null;
  const svgRect = svg.getBoundingClientRect();
  const cRect = container.getBoundingClientRect();
  if (!svgRect.width || !svgRect.height) return null;
  const vbW = state.quotaChartVbWidth || Math.max(240, svgRect.width);
  const scale = Math.min(svgRect.width / vbW, svgRect.height / 248);
  const offsetX = (svgRect.width - vbW * scale) / 2;
  quotaChartRectCache = {
    left: svgRect.left,
    padLeft: svgRect.left - cRect.left,
    width: svgRect.width,
    height: svgRect.height,
    containerWidth: cRect.width,
    scale,
    offsetX
  };
  return quotaChartRectCache;
}

function hideQuotaChartTooltip() {
  if (quotaChartMoveRaf) { cancelAnimationFrame(quotaChartMoveRaf); quotaChartMoveRaf = 0; }
  pendingQuotaChartMoveX = null;
  if (quotaTipShowRaf) { cancelAnimationFrame(quotaTipShowRaf); quotaTipShowRaf = 0; }
  lastQuotaHoveredIndex = -1;
  const tooltip = $('quota-chart-tooltip');
  if (tooltip) {
    tooltip.classList.remove('is-visible', 'no-glide');
    tooltip.hidden = true;
  }
  const cursor = $('quota-chart-cursor');
  if (cursor) cursor.style.display = 'none';
  const dot = $('quota-chart-dot');
  if (dot) dot.style.display = 'none';
}

function quotaPointIndexFromClientX(clientX) {
  const rect = quotaChartRectCache || measureQuotaChartRect();
  const pts = state.quotaChartPoints;
  if (!rect || !pts.length) return 0;
  if (pts.length === 1) return 0;
  const localX = (clientX - rect.left - rect.offsetX) / (rect.scale || 1);
  const plot = state.quotaChartPlot;
  const targetMin = ((localX - plot.left) / Math.max(1, plot.width)) * state.quotaChartWindowMin;
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const d = Math.abs(pts[i].dtMin - targetMin);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function inspectQuotaChart(index) {
  const pts = state.quotaChartPoints;
  const pt = pts[index];
  const win = state.quotaChartWindow;
  if (!pt || !win) {
    hideQuotaChartTooltip();
    return;
  }
  const rect = quotaChartRectCache || measureQuotaChartRect();
  if (!rect) return;
  lastQuotaHoveredIndex = index;
  const plot = state.quotaChartPlot;
  const px = plot.left + (pt.dtMin / Math.max(1, state.quotaChartWindowMin)) * plot.width;
  const py = plot.bottom - (pt.pct / 100) * (plot.bottom - plot.top);
  const remPct = Math.max(0, 100 - pt.pct);
  const rateText = pt.localRate !== null ? `${pt.localRate.toFixed(1)}%/h` : '—';
  const elapsedText = `${formatQuotaDurationMin(pt.dtMin)} / ${formatQuotaDurationMin(state.quotaChartWindowMin)}`;
  const tone = quotaTone(pt.pct);

  const tooltip = $('quota-chart-tooltip');
  const wasHidden = tooltip.hidden;
  tooltip.innerHTML = `<strong>${esc(formatQuotaDateTime(pt.tsSec))}</strong>`
    + `<div class="chart-tooltip-total"><span>${esc(t('Used'))}</span><b class="quota-tone-${tone}">${pt.pct.toFixed(1)}%</b></div>`
    + `<dl>`
    + `<div><dt><span>${esc(t('Remaining'))}</span></dt><dd>${remPct.toFixed(1)}%</dd></div>`
    + `<div><dt><span>${esc(t('Elapsed'))}</span></dt><dd>${esc(elapsedText)}</dd></div>`
    + `<div><dt><span>${esc(t('Burn rate'))}</span></dt><dd>${esc(rateText)}</dd></div>`
    + (win.src === 'log429' ? `<div><dt><span>${esc(t('Source'))}</span></dt><dd class="quota-tone-danger">${esc(t('429 rate-limit anchor'))}</dd></div>` : '')
    + `</dl>`;

  const svgPx = (rect.padLeft || 0) + rect.offsetX + px * rect.scale;
  const tipWidth = Math.min(264, Math.max(0, rect.containerWidth - 16));
  const preferRight = svgPx + 14;
  const preferLeft = svgPx - tipWidth - 14;
  const leftPos = preferRight + tipWidth <= rect.containerWidth - 8 ? preferRight : Math.max(8, preferLeft);
  const tipX = Math.round(Math.min(Math.max(8, leftPos), Math.max(8, rect.containerWidth - 8 - tipWidth)));
  lastQuotaTipX = tipX;

  if (wasHidden) {
    if (quotaTipShowRaf) { cancelAnimationFrame(quotaTipShowRaf); quotaTipShowRaf = 0; }
    if (reducedMotion()) {
      tooltip.classList.remove('no-glide');
      tooltip.style.transform = `translate3d(${tipX}px, 0, 0)`;
      tooltip.hidden = false;
      tooltip.classList.add('is-visible');
    } else {
      tooltip.classList.add('no-glide');
      tooltip.style.transform = `translate3d(${tipX}px, 4px, 0)`;
      tooltip.hidden = false;
      quotaTipShowRaf = requestAnimationFrame(() => {
        quotaTipShowRaf = 0;
        if (tooltip.hidden) return;
        tooltip.classList.remove('no-glide');
        tooltip.classList.add('is-visible');
        tooltip.style.transform = `translate3d(${lastQuotaTipX}px, 0, 0)`;
      });
    }
  } else if (quotaTipShowRaf) {
    tooltip.style.transform = `translate3d(${tipX}px, 4px, 0)`;
  } else {
    tooltip.style.transform = `translate3d(${tipX}px, 0, 0)`;
  }

  const cursor = $('quota-chart-cursor');
  if (cursor) {
    cursor.style.display = '';
    cursor.setAttribute('x1', px.toFixed(1));
    cursor.setAttribute('x2', px.toFixed(1));
  }
  const dot = $('quota-chart-dot');
  if (dot) {
    dot.style.display = '';
    dot.setAttribute('cx', px.toFixed(1));
    dot.setAttribute('cy', py.toFixed(1));
    dot.setAttribute('stroke', quotaStrokeVar(tone));
  }
  $('quota-window-chart').dataset.index = String(index);
}

function renderQuotaChart({ animate = true } = {}) {
  const sel = latestQuotaSelection;
  if (!sel || !sel.activeWindow || $('quota-view').hidden) return;
  const svgEl = $('quota-window-chart');
  if (!svgEl) return;

  // Measure SVG and container BEFORE DOM writes to prevent forced sync reflow
  const svgRect = svgEl.getBoundingClientRect();
  const cRect = svgEl.parentElement.getBoundingClientRect();
  const width = Math.max(240, svgRect.width);
  const height = 248;
  const left = 44;
  const right = width - 14;
  const top = 18;
  const bottom = 216;
  lastQuotaChartRenderWidth = Math.round(svgRect.width);
  state.quotaChartVbWidth = width;
  if (svgRect.width && svgRect.height) {
    const scale = Math.min(svgRect.width / width, svgRect.height / height);
    quotaChartRectCache = {
      left: svgRect.left,
      padLeft: svgRect.left - cRect.left,
      width: svgRect.width,
      height: svgRect.height,
      containerWidth: cRect.width,
      scale,
      offsetX: (svgRect.width - width * scale) / 2
    };
  } else {
    quotaChartRectCache = null;
  }

  const win = sel.activeWindow;
  const series = sel.activeSeries;
  const nowSec = Math.floor(Date.now() / 1000);
  const { windowMin, pts } = decodeQuotaPoints(win, series);
  const proj = computeQuotaProjection(win, series, pts, windowMin, nowSec);
  const tone = quotaTone(proj.peakPct);
  const strokeColor = quotaStrokeVar(tone);

  state.quotaChartPoints = pts;
  state.quotaChartWindow = win;
  state.quotaChartSeries = series;
  state.quotaChartWindowMin = windowMin;
  state.quotaChartPlot = { left, width: Math.max(1, right - left), top, bottom };
  state.quotaChartTone = tone;

  const plotW = Math.max(1, right - left);
  const plotH = bottom - top;
  const xOfMin = (m) => left + (Math.max(0, Math.min(windowMin, m)) / windowMin) * plotW;
  const yOfPct = (pct) => bottom - (Math.max(0, Math.min(100, pct)) / 100) * plotH;

  const chartKey = `${series.pr}|${series.a}|${series.pl}|${series.k}|${win.r}|${pts.length}|${state.theme}`;
  const shouldAnimate = animate && !reducedMotion() && chartKey !== lastQuotaChartKey && pts.length > 1;
  lastQuotaChartKey = chartKey;

  svgEl.setAttribute('viewBox', `0 0 ${width} ${height}`);
  let defs = `<clipPath id="quota-chart-clip"><rect class="chart-clip-rect${shouldAnimate ? ' is-animating' : ''}" x="${left - 8}" y="${top - 8}" width="${plotW + 16}" height="${plotH + 16}"/></clipPath>`;
  defs += `<linearGradient id="quota-curve-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${strokeColor}" stop-opacity="0.22"/><stop offset="100%" stop-color="${strokeColor}" stop-opacity="0.01"/></linearGradient>`;

  let svg = `<title>${esc(t('Quota curve'))}</title><defs>${defs}</defs>`;

  // Y-axis gridlines: 0%, 25%, 50%, 75%, 100%
  for (const pct of [0, 25, 50, 75, 100]) {
    const py = yOfPct(pct);
    const isLimit = pct === 100;
    svg += `<line x1="${left}" y1="${py.toFixed(1)}" x2="${right}" y2="${py.toFixed(1)}" class="${isLimit ? 'quota-limit-line' : 'chart-grid'}"/>`;
    svg += `<text x="${left - 8}" y="${(py + 3.5).toFixed(1)}" text-anchor="end" class="${isLimit ? 'quota-limit-label' : 'chart-axis-label'}">${pct}%</text>`;
  }

  // X-axis labels across exact official interval [startSec -> resetSec]
  const tickCount = width < 440 ? 3 : 5;
  for (let i = 0; i < tickCount; i++) {
    const frac = i / (tickCount - 1);
    const tx = left + frac * plotW;
    const ts = Math.round(win.s + frac * (win.r - win.s));
    const label = series.k === '7d' ? formatQuotaMonthDay(ts) : formatQuotaClock(ts);
    const anchor = i === 0 ? 'start' : i === tickCount - 1 ? 'end' : 'middle';
    svg += `<text x="${tx.toFixed(1)}" y="${bottom + 18}" text-anchor="${anchor}" class="chart-axis-label">${esc(label)}</text>`;
  }

  // Diagonal sustainable-pace reference line (0% @ start -> 100% @ reset)
  svg += `<line x1="${xOfMin(0).toFixed(1)}" y1="${yOfPct(0).toFixed(1)}" x2="${xOfMin(windowMin).toFixed(1)}" y2="${yOfPct(100).toFixed(1)}" class="quota-pace-guide"/>`;

  // Static "now" line on live windows
  if (proj.isLive && nowSec > win.s && nowSec < win.r) {
    const nowMin = (nowSec - win.s) / 60;
    const nx = xOfMin(nowMin);
    svg += `<line x1="${nx.toFixed(1)}" y1="${top}" x2="${nx.toFixed(1)}" y2="${bottom}" class="quota-now-line"/>`;
  }

  // Observed curve / 429 anchor / live projection tail
  let body = '';
  const isLog429Anchor = win.src === 'log429' && pts.length <= 1;
  if (isLog429Anchor && pts.length === 1) {
    const pt = pts[0];
    const px = xOfMin(pt.dtMin);
    const py = yOfPct(pt.pct);
    const r = 6.5;
    body += `<line x1="${px.toFixed(1)}" y1="${(py + r).toFixed(1)}" x2="${px.toFixed(1)}" y2="${bottom}" class="quota-429-stem"/>`;
    body += `<polygon points="${px.toFixed(1)},${(py - r).toFixed(1)} ${(px + r).toFixed(1)},${py.toFixed(1)} ${px.toFixed(1)},${(py + r).toFixed(1)} ${(px - r).toFixed(1)},${py.toFixed(1)}" class="quota-429-diamond"/>`;
    const lblX = px + 11 > right - 64 ? px - 11 : px + 11;
    const lblAnchor = px + 11 > right - 64 ? 'end' : 'start';
    body += `<text x="${lblX.toFixed(1)}" y="${(py + 3.5).toFixed(1)}" text-anchor="${lblAnchor}" class="quota-429-label">429 · ${pt.pct.toFixed(0)}%</text>`;
  } else if (pts.length >= 1) {
    if (pts[0].dtMin > 0 && pts[0].pct > 0) {
      body += `<line x1="${xOfMin(0).toFixed(1)}" y1="${yOfPct(0).toFixed(1)}" x2="${xOfMin(pts[0].dtMin).toFixed(1)}" y2="${yOfPct(pts[0].pct).toFixed(1)}" class="quota-lead-line" stroke="${strokeColor}"/>`;
    }
    if (pts.length >= 2) {
      const linePath = pts.map((pt, i) => `${i ? 'L' : 'M'}${xOfMin(pt.dtMin).toFixed(1)},${yOfPct(pt.pct).toFixed(1)}`).join('');
      const areaPath = `${linePath}L${xOfMin(pts[pts.length - 1].dtMin).toFixed(1)},${bottom}L${xOfMin(pts[0].dtMin).toFixed(1)},${bottom}Z`;
      body += `<path d="${areaPath}" fill="url(#quota-curve-grad)"/>`;
      body += `<path d="${linePath}" fill="none" stroke="${strokeColor}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    if (pts.length <= 24) {
      for (const pt of pts) {
        body += `<circle cx="${xOfMin(pt.dtMin).toFixed(1)}" cy="${yOfPct(pt.pct).toFixed(1)}" r="${pts.length === 1 ? 4.5 : 3}" fill="var(--bg-panel)" stroke="${strokeColor}" stroke-width="1.8"/>`;
      }
    } else {
      const last = pts[pts.length - 1];
      body += `<circle cx="${xOfMin(last.dtMin).toFixed(1)}" cy="${yOfPct(last.pct).toFixed(1)}" r="3.5" fill="var(--bg-panel)" stroke="${strokeColor}" stroke-width="2"/>`;
    }
    if (proj.hasProjection) {
      const last = pts[pts.length - 1];
      const lx = xOfMin(last.dtMin), ly = yOfPct(last.pct);
      const ex = xOfMin(proj.projEndMin), ey = yOfPct(proj.projEndPct);
      const projStroke = proj.willExhaustBeforeReset ? 'var(--danger)' : strokeColor;
      body += `<line x1="${lx.toFixed(1)}" y1="${ly.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" class="quota-proj-line" stroke="${projStroke}" stroke-opacity="${proj.willExhaustBeforeReset ? 0.9 : 0.65}"/>`;
      if (proj.willExhaustBeforeReset) {
        body += `<circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="4" fill="var(--bg-panel)" stroke="var(--danger)" stroke-width="1.8"/>`;
      }
    }
  }

  svg += `<g clip-path="url(#quota-chart-clip)">${body}</g>`;
  svg += `<line id="quota-chart-cursor" class="chart-cursor" y1="${top}" y2="${bottom}" style="display:none"/>`;
  svg += `<circle id="quota-chart-dot" class="quota-focus-dot" r="4.5" style="display:none"/>`;
  svgEl.innerHTML = svg;
  svgEl.setAttribute('tabindex', '0');
  svgEl.removeAttribute('data-index');

  $('quota-chart-empty').hidden = pts.length > 0;
  const acctMeta = quotaAccountMeta(series.a, series);
  $('quota-curve-meta').textContent = `${acctMeta.alias} · ${series.lb || series.pl} · ${series.k}`;

  const legendParts = [];
  if (isLog429Anchor) {
    legendParts.push(`<span class="quota-legend-key"><i class="quota-swatch-diamond"></i>${esc(t('429 exhaustion anchor'))}</span>`);
  } else {
    legendParts.push(`<span class="quota-legend-key"><i class="quota-swatch-line tone-${tone}"></i>${esc(t('Used %'))}</span>`);
  }
  legendParts.push(`<span class="quota-legend-key"><i class="quota-swatch-pace"></i>${esc(t('Even pace'))}</span>`);
  if (proj.hasProjection) {
    legendParts.push(`<span class="quota-legend-key"><i class="quota-swatch-proj${proj.willExhaustBeforeReset ? '' : ' is-safe'}"></i>${esc(t('TTE projection'))}</span>`);
  }
  legendParts.push(`<span class="quota-src-tag${win.src === 'log429' ? ' is-429' : ''}">${esc(quotaSourceLabel(win.src))}</span>`);
  $('quota-curve-legend').innerHTML = legendParts.join('');

  hideQuotaChartTooltip();
}

function renderQuotaWindowDetails(sel, nowSec) {
  const { activeSeries: series, activeWindow: win, windows } = sel;
  const { windowMin, pts } = decodeQuotaPoints(win, series);
  const proj = computeQuotaProjection(win, series, pts, windowMin, nowSec);
  const tone = quotaTone(proj.peakPct);
  const pctStr = proj.peakPct.toFixed(1) + '%';
  const acctMeta = quotaAccountMeta(series.a, series);
  const plan = series.plan || acctMeta.plan || '';

  // Header plan badge
  const planBadge = $('quota-plan-badge');
  if (planBadge) {
    planBadge.hidden = !plan;
    if (plan) planBadge.textContent = plan;
  }

  // Cell 1: Current / Peak used %
  $('quota-kpi-used-label').textContent = t(proj.isLive ? 'Current used' : 'Peak used');
  $('quota-kpi-used').innerHTML = `<span class="quota-kpi-main quota-tone-${tone}">${pctStr}</span>`
    + (plan ? `<span class="quota-plan-badge" title="${esc(plan)}">${esc(plan)}</span>` : '')
    + `<span class="quota-state-pill ${proj.isLive ? 'is-live' : 'is-reset'}">${esc(t(proj.isLive ? 'Live' : 'Reset'))}</span>`;
  $('quota-kpi-used-sub').textContent = win.o ? `${t('Observed')} ${formatQuotaDateTime(win.o)}` : `${series.lb || series.pl} · ${series.k}`;

  // Cell 2: Reset countdown / Reset window
  $('quota-kpi-reset-label').textContent = t(proj.isLive ? 'Reset countdown' : 'Reset window');
  const fullRangeStr = `${formatQuotaDateTime(win.s)} → ${formatQuotaDateTime(win.r)}`;
  if (proj.isLive) {
    const remSec = Math.max(0, win.r - nowSec);
    const cdText = state.lang === 'zh'
      ? `剩余 ${formatQuotaDurationSec(remSec)} · ${formatQuotaClock(win.r)}`
      : `${formatQuotaDurationSec(remSec)} left · ${formatQuotaClock(win.r)}`;
    $('quota-kpi-reset').innerHTML = `<span class="quota-kpi-main">${esc(cdText)}</span>`;
    $('quota-kpi-reset').title = fullRangeStr;
    $('quota-kpi-reset-sub').textContent = formatQuotaRange(win.s, win.r, series.k);
  } else {
    const compactRange = formatQuotaRange(win.s, win.r, series.k);
    $('quota-kpi-reset').innerHTML = `<span class="quota-kpi-main">${esc(compactRange)}</span>`;
    $('quota-kpi-reset').title = fullRangeStr;
    $('quota-kpi-reset-sub').textContent = `${series.k} · ${quotaSourceLabel(win.src)}`;
  }

  // Cell 3: Burn pace (TTE) / Historical status
  $('quota-kpi-pace-label').textContent = t(proj.isLive ? 'Burn pace (TTE)' : 'Window status');
  if (proj.isLive) {
    if (proj.peakPct >= 99.5) {
      $('quota-kpi-pace').innerHTML = `<span class="quota-kpi-main quota-tone-danger">${esc(t('Exhausted'))}</span>`;
      $('quota-kpi-pace-sub').textContent = `100% · ${quotaSourceLabel(win.src)}`;
    } else if (proj.hasProjection && proj.ratePerHour !== null) {
      if (proj.willExhaustBeforeReset) {
        const dur = formatQuotaDurationMin(proj.beforeResetMin);
        const label = state.lang === 'zh' ? `预计重置前 ${dur} 耗尽` : `Exhausts ${dur} before reset`;
        $('quota-kpi-pace').innerHTML = `<span class="quota-kpi-main quota-tone-danger" title="${esc(label)}">${esc(label)}</span>`;
        const clock = formatQuotaClock(proj.exhaustTsSec);
        $('quota-kpi-pace-sub').textContent = state.lang === 'zh'
          ? `${proj.ratePerHour.toFixed(1)}%/h · 预计 ${clock} 耗尽`
          : `${proj.ratePerHour.toFixed(1)}%/h · ~${clock}`;
      } else {
        $('quota-kpi-pace').innerHTML = `<span class="quota-kpi-main quota-tone-ok">${esc(t('On pace · Safe'))}</span>`;
        const endStr = state.lang === 'zh' ? `预计结束 ${proj.projEndPct.toFixed(0)}%` : `~${proj.projEndPct.toFixed(0)}% at reset`;
        $('quota-kpi-pace-sub').textContent = `${proj.ratePerHour.toFixed(1)}%/h · ${endStr}`;
      }
    } else {
      $('quota-kpi-pace').innerHTML = `<span class="quota-kpi-muted">${esc(t('Awaiting 2nd sample'))}</span>`;
      $('quota-kpi-pace-sub').textContent = `${pts.length} pt · ${quotaSourceLabel(win.src)}`;
    }
  } else {
    const hitLimit = win.u >= 990 || win.src === 'log429';
    $('quota-kpi-pace').innerHTML = `<span class="quota-kpi-main ${hitLimit ? 'quota-tone-danger' : 'quota-tone-ok'}">${esc(t(hitLimit ? 'Hit 100% limit' : 'Under limit'))}</span>`;
    $('quota-kpi-pace-sub').textContent = `${t('Peak used')} ${pctStr}`;
  }

  // Cell 4: Window usage (tokens & cost; highlight current user on single-user view)
  const totalTok = win.t || 0;
  const totalCost = win.c || 0;
  if (totalTok > 0 || totalCost > 0) {
    if (state.user !== 'all') {
      const uEntry = win.m && Object.hasOwn(win.m, state.user) ? win.m[state.user] : null;
      const uTok = Array.isArray(uEntry) ? (uEntry[0] || 0) : 0;
      const uCost = Array.isArray(uEntry) ? (uEntry[1] || 0) : 0;
      const uPct = totalTok > 0 ? (uTok / totalTok * 100).toFixed(1) : '0.0';
      const uName = userById.get(state.user)?.name || state.user;
      $('quota-kpi-usage').innerHTML = `<span class="quota-kpi-main">${compact(uTok)}</span><span class="quota-kpi-sub">/ ${compact(totalTok)}</span>`;
      $('quota-kpi-usage').title = `${uName}: ${exact(uTok)} tokens (${money(uCost)}) / ${t('Total')}: ${exact(totalTok)} tokens (${money(totalCost)})`;
      $('quota-kpi-usage-sub').textContent = `${uName} ${uPct}% (${money(uCost)}) · ${t('Total')} ${money(totalCost)}`;
    } else {
      $('quota-kpi-usage').innerHTML = `<span class="quota-kpi-main">${compact(totalTok)}</span><span class="quota-unit">Tokens</span>`;
      $('quota-kpi-usage').title = `${exact(totalTok)} tokens · ${money(totalCost)}`;
      $('quota-kpi-usage-sub').textContent = money(totalCost);
    }
  } else {
    $('quota-kpi-usage').innerHTML = '<span class="quota-kpi-muted">—</span>';
    $('quota-kpi-usage').title = '';
    $('quota-kpi-usage-sub').textContent = t('No attributed tokens');
  }

  // Timeline strip metadata + active state
  $('quota-strip-meta').textContent = `${windows.length} ${t(windows.length === 1 ? 'window' : 'windows')} · ${series.k}`;
  $('quota-window-range-meta').textContent = formatQuotaRange(win.s, win.r, series.k);

  // Per-member breakdown for selected window
  const memberEntries = Object.entries(win.m || {})
    .filter(([, vals]) => Array.isArray(vals) && ((vals[0] || 0) > 0 || (vals[1] || 0) > 0))
    .map(([uid, vals]) => ({
      id: uid,
      name: userById.get(uid)?.name || uid,
      color: userColor(uid),
      tokens: vals[0] || 0,
      cost: vals[1] || 0
    }))
    .sort((a, b) => (b.tokens - a.tokens) || (b.cost - a.cost) || a.name.localeCompare(b.name));

  const membersWrap = $('quota-members-wrap');
  if (memberEntries.length > 0) {
    membersWrap.hidden = false;
    const sumTok = memberEntries.reduce((s, m) => s + m.tokens, 0);
    const sumCost = memberEntries.reduce((s, m) => s + m.cost, 0);
    const denom = sumTok > 0 ? sumTok : sumCost;
    $('quota-members-meta').textContent = `${memberEntries.length} ${t(memberEntries.length === 1 ? 'member' : 'members')} · ${compact(sumTok)} Tokens · ${money(sumCost)}`;
    $('quota-members-bar').innerHTML = memberEntries.map((m) => {
      const val = sumTok > 0 ? m.tokens : m.cost;
      const pct = denom > 0 ? (val / denom * 100) : 0;
      return `<div class="share-bar-segment" style="width:${pct.toFixed(2)}%;background:${m.color}" title="${esc(m.name)}: ${compact(m.tokens)} tokens · ${money(m.cost)} (${pct.toFixed(1)}%)"></div>`;
    }).join('');
    $('quota-members-chips').innerHTML = memberEntries.map((m) => {
      const val = sumTok > 0 ? m.tokens : m.cost;
      const pct = denom > 0 ? (val / denom * 100).toFixed(1) : '0.0';
      const isCur = state.user !== 'all' && m.id === state.user;
      return `<span class="quota-member-chip${isCur ? ' is-current-user' : ''}" title="${esc(m.name)}: ${exact(m.tokens)} tokens · ${money(m.cost)}"><i class="color-dot" style="background:${m.color}"></i><span>${esc(m.name)}</span><strong>${pct}%</strong><span>${compact(m.tokens)} · ${money(m.cost)}</span></span>`;
    }).join('');
  } else {
    membersWrap.hidden = true;
  }

  // Render curve
  renderQuotaChart();
}

function selectQuotaWindowInPlace(nextKey) {
  if (!latestQuotaSelection) return;
  const target = latestQuotaSelection.windows.find((w) => String(w.r) === String(nextKey));
  if (!target) return;
  state.quotaWindowKey = String(target.r);
  latestQuotaSelection.activeWindow = target;

  $('quota-window-strip')?.querySelectorAll('button[data-quota-window]').forEach((btn) => {
    const active = btn.dataset.quotaWindow === state.quotaWindowKey;
    btn.classList.toggle('is-selected', active);
    btn.setAttribute('aria-selected', active);
  });
  $('quota-history-list')?.querySelectorAll('tr[data-quota-window]').forEach((row) => {
    const active = row.dataset.quotaWindow === state.quotaWindowKey;
    row.classList.toggle('is-selected', active);
    row.setAttribute('aria-selected', active);
  });

  renderQuotaWindowDetails(latestQuotaSelection, Math.floor(Date.now() / 1000));
}

function renderQuotaView({ persist = false, snapIndicators = false } = {}) {
  if (!state.data) return;
  if (state.tab !== 'quota') {
    dirtyViews.quota = true;
    return;
  }
  const sel = resolveQuotaSelection();
  latestQuotaSelection = sel;

  const emptyEl = $('quota-empty');
  const sections = ['quota-account-bar', 'quota-stats', 'quota-strip-section', 'quota-curve-section', 'quota-history-section'];
  if (!sel || !sel.activeWindow) {
    for (const id of sections) if ($(id)) $(id).hidden = true;
    if ($('quota-members-wrap')) $('quota-members-wrap').hidden = true;
    if ($('quota-open-trend')) $('quota-open-trend').hidden = true;
    if (emptyEl) emptyEl.hidden = false;
    hideQuotaChartTooltip();
    return;
  }
  for (const id of sections) if ($(id)) $(id).hidden = false;
  if (emptyEl) emptyEl.hidden = true;

  if (persist) savePrefs();
  syncUrl();

  const nowSec = Math.floor(Date.now() / 1000);
  const { availableProviders, effectiveProvider, providerSeries, acctOrder, acctKinds, poolSeries, activeSeries, windows, activeWindow } = sel;

  const openTrendBtn = $('quota-open-trend');
  if (openTrendBtn) {
    const has7dForAcct = Boolean(activeSeries && pick7dSeriesForAccount(activeSeries.a));
    openTrendBtn.hidden = !has7dForAcct;
    openTrendBtn.dataset.trendAccount = has7dForAcct ? activeSeries.a : '';
    openTrendBtn.dataset.trendProvider = has7dForAcct ? (activeSeries.pr || '') : '';
  }

  // 1. Provider segmented toggle (hide unavailable providers gracefully)
  const provContainer = $('quota-provider-tabs');
  if (provContainer) {
    const singleProv = availableProviders.length <= 1;
    provContainer.querySelectorAll('button[data-quota-provider]').forEach((btn) => {
      const pv = btn.dataset.quotaProvider;
      const visible = pv === 'all' ? !singleProv : availableProviders.includes(pv);
      btn.hidden = !visible;
      const active = visible && (singleProv ? pv === effectiveProvider : pv === state.quotaProvider);
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active);
    });
  }

  // 2. Window Kind segmented toggle (5h / 7d)
  const kindContainer = $('quota-kind-tabs');
  if (kindContainer) {
    kindContainer.querySelectorAll('button[data-quota-kind]').forEach((btn) => {
      const kv = btn.dataset.quotaKind;
      const supported = acctKinds.includes(kv);
      const active = kv === state.quotaKind;
      btn.disabled = !supported;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active);
      btn.title = supported ? '' : t(kv === '5h' ? 'Only 7d windows available for this account' : 'Only 5h windows available for this account');
    });
  }

  // 3. Pool pills (shown only when selected account + kind has > 1 pool)
  const poolEl = $('quota-pool-pills');
  if (poolEl) {
    poolEl.hidden = poolSeries.length <= 1;
    if (poolSeries.length > 1) {
      poolEl.innerHTML = poolSeries.map((s) => {
        const active = s.pl === state.quotaPool;
        return `<button type="button" class="quota-pool-pill${active ? ' active' : ''}" data-quota-pool="${esc(s.pl)}" aria-pressed="${active}">${esc(s.lb || s.pl)}</button>`;
      }).join('');
    }
  }

  // 4. Account quick-switch pills with live % badges
  const acctPillsEl = $('quota-account-pills');
  if (acctPillsEl) {
    const showProvTag = availableProviders.length > 1 && state.quotaProvider === 'all';
    acctPillsEl.innerHTML = acctOrder.map((acctId) => {
      const aSeriesList = providerSeries.filter((s) => s.a === acctId);
      const meta = quotaAccountMeta(acctId, aSeriesList[0]);
      const matchExact = aSeriesList.find((s) => s.k === state.quotaKind && s.pl === state.quotaPool);
      const matchKind = aSeriesList.filter((s) => s.k === state.quotaKind);
      const candidateList = matchExact ? [matchExact] : (matchKind.length ? matchKind : aSeriesList);
      let badgeWin = null;
      let badgeSeries = candidateList[0];
      let bestU = -1;
      for (const s of candidateList) {
        const sortedW = getSortedSeriesWindows(s);
        const latest = sortedW[sortedW.length - 1];
        if (!latest) continue;
        const uVal = Number(latest.u) || 0;
        if (badgeWin === null || uVal > bestU) {
          bestU = uVal;
          badgeWin = latest;
          badgeSeries = s;
        }
      }
      const pct = badgeWin ? Math.max(0, Math.min(100, (badgeWin.u || 0) / 10)) : null;
      const pctLabel = pct === null ? '—' : `${Math.round(pct)}%`;
      const isLiveBadge = Boolean(badgeWin && badgeWin.r > nowSec);
      const toneClass = pct === null ? 'tone-muted' : `tone-${quotaTone(pct)}`;
      const kindSuffix = badgeSeries && badgeSeries.k !== state.quotaKind ? ` ${badgeSeries.k}` : '';
      const active = acctId === state.quotaAccount;
      const titleStr = `${meta.alias}${meta.plan ? ' · ' + meta.plan : ''}${pct !== null ? ` · ${pct.toFixed(1)}% (${badgeSeries.k} · ${t(isLiveBadge ? 'Current live window' : 'Last window peak (reset)')})` : ''}`;
      return `<button type="button" class="quota-account-pill${active ? ' active' : ''}" data-quota-account="${esc(acctId)}" aria-pressed="${active}" title="${esc(titleStr)}">`
        + (showProvTag ? `<span class="quota-prov-tag">${esc(quotaProviderShort(meta.provider))}</span>` : '')
        + `<span class="quota-account-name">${esc(meta.alias)}</span>`
        + `<span class="quota-pct-badge ${toneClass}">${esc(pctLabel + kindSuffix)}</span>`
        + `</button>`;
    }).join('');
  }

  // 5. Official Window Timeline Selector Strip (oldest left -> newest right)
  const stripEl = $('quota-window-strip');
  const stripKey = `${activeSeries.pr}|${activeSeries.a}|${activeSeries.pl}|${activeSeries.k}|${windows.length}|${windows.at(-1)?.r || 0}`;
  if (stripEl) {
    stripEl.innerHTML = windows.map((w) => {
      const pct = Math.max(0, Math.min(100, (w.u || 0) / 10));
      const tone = quotaTone(pct);
      const isLive = w.r > nowSec;
      const isFull = (w.u || 0) >= 990;
      const is429 = w.src === 'log429';
      const selected = String(w.r) === state.quotaWindowKey;
      const barH = Math.max(4, Math.round(pct));
      const shortLabel = activeSeries.k === '7d' ? formatQuotaShortDate(w.s) : formatQuotaClock(w.s);
      const tip = `${formatQuotaDateTime(w.s)} → ${formatQuotaDateTime(w.r)} · ${pct.toFixed(1)}%${w.t ? ' · ' + compact(w.t) + ' tokens' : ''}`;
      return `<button type="button" role="option" class="quota-bar-btn${selected ? ' is-selected' : ''}${isLive ? ' is-live' : ''}${isFull ? ' is-full' : ''}${is429 ? ' is-429' : ''}" data-quota-window="${w.r}" aria-selected="${selected}" title="${esc(tip)}">`
        + `<span class="quota-bar-pct">${Math.round(pct)}%</span>`
        + `<span class="quota-bar-track"><span class="quota-bar-fill tone-${tone}" style="height:${barH}%"></span>${isFull ? '<span class="quota-bar-cap"></span>' : ''}</span>`
        + `<span class="quota-bar-label">${isLive ? '<i class="quota-live-dot"></i>' : ''}${esc(shortLabel)}</span>`
        + `</button>`;
    }).join('');
    if (stripKey !== lastQuotaStripKey) {
      lastQuotaStripKey = stripKey;
      requestAnimationFrame(() => {
        if (stripEl.scrollWidth > stripEl.clientWidth + 1) stripEl.scrollLeft = stripEl.scrollWidth;
      });
    }
  }

  // 6. Official Window History Table (newest first)
  const historyList = $('quota-history-list');
  if (historyList) {
    const descWindows = windows.slice().reverse();
    $('quota-history-meta').textContent = `${descWindows.length} ${t(descWindows.length === 1 ? 'window' : 'windows')}`;
    historyList.innerHTML = descWindows.map((w) => {
      const pct = Math.max(0, Math.min(100, (w.u || 0) / 10));
      const tone = quotaTone(pct);
      const isLive = w.r > nowSec;
      const selected = String(w.r) === state.quotaWindowKey;
      const mEntries = Object.entries(w.m || {})
        .filter(([, vals]) => Array.isArray(vals) && ((vals[0] || 0) > 0 || (vals[1] || 0) > 0))
        .sort((a, b) => ((b[1][0] || 0) - (a[1][0] || 0)) || ((b[1][1] || 0) - (a[1][1] || 0)));
      const totalM = mEntries.reduce((s, [, vals]) => s + (vals[0] || 0), 0);
      let topMemberHtml = '—';
      if (mEntries.length > 0) {
        const [topUid, topVals] = mEntries[0];
        const topName = userById.get(topUid)?.name || topUid;
        const topPct = totalM > 0 ? ((topVals[0] || 0) / totalM * 100).toFixed(0) + '%' : '';
        topMemberHtml = `<span class="quota-top-member"><i class="color-dot" style="background:${userColor(topUid)}"></i><span>${esc(topName)}</span>${topPct ? `<span class="share-stat-sub">${topPct}</span>` : ''}</span>`;
      }
      let tokCell = w.t > 0 ? compact(w.t) : '—';
      let tokTitle = w.t > 0 ? exact(w.t) : '';
      if (state.user !== 'all' && w.t > 0) {
        const uVals = w.m && Object.hasOwn(w.m, state.user) ? w.m[state.user] : null;
        const uTok = Array.isArray(uVals) ? (uVals[0] || 0) : 0;
        tokCell = `${compact(uTok)} <span class="share-stat-sub">/ ${compact(w.t)}</span>`;
        tokTitle = `${userById.get(state.user)?.name || state.user}: ${exact(uTok)} / ${exact(w.t)}`;
      }
      return `<tr class="quota-history-row${selected ? ' is-selected' : ''}" data-quota-window="${w.r}" tabindex="0" aria-selected="${selected}">`
        + `<td><span class="quota-window-cell" title="${esc(formatQuotaDateTime(w.s) + ' → ' + formatQuotaDateTime(w.r))}">${esc(formatQuotaRange(w.s, w.r, activeSeries.k))}${isLive ? `<span class="quota-state-pill is-live">${esc(t('Live'))}</span>` : ''}</span></td>`
        + `<td><span class="share-pct-cell"><strong class="quota-tone-${tone}">${pct.toFixed(1)}%</strong><span class="share-mini-bar"><i style="width:${pct.toFixed(1)}%;background:${quotaStrokeVar(tone)}"></i></span></span></td>`
        + `<td title="${esc(tokTitle)}">${tokCell}</td>`
        + `<td>${(w.c > 0 || w.t > 0) ? money(w.c || 0) : '—'}</td>`
        + `<td>${topMemberHtml}</td>`
        + `<td><span class="quota-src-tag${w.src === 'log429' ? ' is-429' : ''}">${esc(quotaSourceLabel(w.src))}</span></td>`
        + `</tr>`;
    }).join('');
  }

  // 7. KPI strip, member breakdown, and primary SVG curve
  renderQuotaWindowDetails(sel, nowSec);
  syncQuotaSegmentedIndicators(snapIndicators);
}

let uploadData = null;
let uploadFetching = false;
let uploadFailed = false;

function renderUploadSummary() {
  const selected = new Set(users().flatMap((user) => user.devices.map((device) => device.id)));
  const devices = (uploadData?.users || []).flatMap((user) => user.devices).filter((device) => selected.has(device.id));
  for (const [id, key] of [['summary-upload-today', 'todayBytes'], ['summary-upload-month', 'monthBytes']]) {
    const total = devices.reduce((sum, device) => sum + device[key], 0);
    $(id).textContent = uploadData ? bytes(total) : '—';
    $(id).title = uploadData ? exact(total) + ' B' : '';
  }
  $('summary-upload').title = uploadFailed ? t('Traffic unavailable. Last recorded values shown.') : uploadData ? formatDateTime(uploadData.generatedAt, uploadData.timeZone) : '';
}

async function refreshUploads() {
  if (uploadFetching) return;
  uploadFetching = true;
  let shouldRender = false;
  try {
    const response = await fetch('/api/public/uploads', { cache: 'no-cache', signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const etag = response.headers.get('etag');
    if (etag && etag === lastUploadEtag && uploadData) {
      if (uploadFailed) { uploadFailed = false; shouldRender = true; }
      return;
    }
    const next = await response.json();
    if (!etag && uploadData && next?.generatedAt && next.generatedAt === uploadData.generatedAt) {
      if (uploadFailed) { uploadFailed = false; shouldRender = true; }
      return;
    }
    lastUploadEtag = etag || '';
    uploadData = next;
    uploadFailed = false;
    shouldRender = true;
  } catch {
    if (!uploadFailed) shouldRender = true;
    uploadFailed = true;
  } finally {
    uploadFetching = false;
    if (shouldRender && state.data) { renderUploadSummary(); renderDevices(); }
  }
}

function renderDevices() {
  const isShareMode = state.tab === 'share' && state.user === 'all';
  const isOverviewQuotaMode = state.tab === 'quota' && state.user === 'all';
  const list = (isShareMode || isOverviewQuotaMode)
    ? allDevicesList
    : users().flatMap((user) => user.devices.map((device) => ({ ...device, owner: user.name })));
  $('devices-total').textContent = list.length + ' ' + t('connected'); $('devices-empty').hidden = list.length > 0;
  const deviceUploads = new Map((uploadData?.users || []).flatMap((user) => user.devices.map((device) => [device.id, device])));
  const trafficTitle = uploadFailed ? t('Traffic unavailable. Last recorded values shown.') : uploadData ? formatDateTime(uploadData.generatedAt, uploadData.timeZone) : '';
  const escTrafficTitle = esc(trafficTitle);
  const labelToday = t('Today'), labelMonth = t('This month'), labelLastSynced = t('Last synced');
  const labelSynced = t('Synced'), labelStale = t('Awaiting sync');
  $('devices-list').innerHTML = list.map((device) => {
    const traffic = deviceUploads.get(device.id);
    const trafficRows = `<span class="device-upload-line"><span>${labelToday}</span><strong title="${traffic ? exact(traffic.todayBytes) + ' B' : ''}">${bytes(traffic?.todayBytes)}</strong></span><span class="device-upload-line"><span>${labelMonth}</span><strong title="${traffic ? exact(traffic.monthBytes) + ' B' : ''}">${bytes(traffic?.monthBytes)}</strong></span>`;
    const allTime = device.periods?.allTime;
    const totalTokens = allTime?.totalTokens || 0;
    const costUsd = allTime?.costUsd || 0;
    return `<tr><td><span class="device-title">${esc(device.name)}</span><span class="device-subtitle">${esc(device.platform)} · ${labelLastSynced} ${relative(device.updatedAt)}</span></td><td>${esc(device.owner)}</td><td><span class="status-pill${device.stale ? ' stale' : ''}">${device.stale ? labelStale : labelSynced}</span></td><td title="${exact(totalTokens)}">${compact(totalTokens)}</td><td>${money(costUsd)}</td><td>${device.activeDays ?? '—'}</td><td class="device-upload-cell" title="${escTrafficTitle}">${trafficRows}</td></tr>`;
  }).join('');
}

function renderControls({ includeNav = false, navImmediate = false, immediateAll = false } = {}) {
  const tabChanged = state.tab !== lastTab;
  const userChanged = state.user !== lastUserForControls;
  lastTab = state.tab;
  lastUserForControls = state.user;
  const shareTabBtn = $('tab-share');
  if (shareTabBtn) shareTabBtn.hidden = state.user !== 'all';
  const quotaTabBtn = $('tab-quota');
  const quotaTabVisible = Boolean(state.data && hasQuotaForUser(state.user));
  const quotaTabVisChanged = quotaTabVisible !== lastQuotaTabVisible;
  lastQuotaTabVisible = quotaTabVisible;
  if (quotaTabBtn) quotaTabBtn.hidden = !quotaTabVisible;
  for (const [attribute, prop, value] of [
    ['tab', 'tab', state.tab],
    ['period', 'period', state.period],
    ['view', 'view', state.heatView],
    ['metric', 'metric', state.metric],
    ['share-metric', 'shareMetric', state.shareMetric],
    ['share-curve', 'shareCurve', state.shareCurveMode]
  ]) {
    document.querySelectorAll('[data-' + attribute + ']').forEach((button) => {
      const active = button.dataset[prop] === value;
      button.classList.toggle('active', active);
      button.setAttribute(attribute === 'tab' ? 'aria-selected' : 'aria-pressed', active);
    });
  }
  $('usage-view').hidden = state.tab !== 'usage';
  $('models-view').hidden = state.tab !== 'models';
  $('share-view').hidden = state.tab !== 'share';
  if ($('quota-view')) $('quota-view').hidden = state.tab !== 'quota';
  const rangeTabs = document.querySelector('.range-tabs');
  if (rangeTabs) rangeTabs.hidden = state.tab === 'share' || state.tab === 'quota';
  if (tabChanged) triggerViewReveal(state.tab === 'usage' ? $('usage-view') : state.tab === 'models' ? $('models-view') : state.tab === 'share' ? $('share-view') : $('quota-view'));
  const items = [];
  if (includeNav) items.push({ container: $('user-tabs'), selector: 'button.active', indicatorClass: 'nav-indicator', immediate: immediateAll || navImmediate });
  document.querySelectorAll('.segmented').forEach((seg) => {
    const snapSeg = immediateAll
      || ((userChanged || quotaTabVisChanged) && seg.classList.contains('section-tabs'))
      || (tabChanged && (seg.closest('#usage-view') !== null || seg.closest('#share-view') !== null || seg.closest('#quota-view') !== null));
    items.push({ container: seg, selector: 'button.active', indicatorClass: 'seg-indicator', immediate: snapSeg });
  });
  syncIndicators(items);
}

function flushActiveTab() {
  if (state.tab === 'usage') {
    if (!dirtyViews.usage) return;
    if (dirtyUsage.heat) { renderHeat(); dirtyUsage.heat = false; }
    if (dirtyUsage.day) { renderDay(); dirtyUsage.day = false; }
    if (dirtyUsage.chart) { renderChart(); dirtyUsage.chart = false; }
    if (dirtyUsage.details) { renderDetails(); dirtyUsage.details = false; }
    dirtyViews.usage = false;
  } else if (state.tab === 'models') {
    if (!dirtyViews.models) return;
    renderModels();
    dirtyViews.models = false;
  } else if (state.tab === 'share') {
    if (!dirtyViews.share) {
      if (latestMonthlyShare) {
        applyShareProfile(latestMonthlyShare);
        syncUrl();
        syncShareSegmentedIndicators(true);
      }
      return;
    }
    renderMonthlyShare();
    dirtyViews.share = false;
  } else if (state.tab === 'quota') {
    if (!dirtyViews.quota) {
      syncUrl();
      syncQuotaSegmentedIndicators(true);
      return;
    }
    renderQuotaView({ snapIndicators: true });
    dirtyViews.quota = false;
  }
}

function validateStateForData() {
  let contextChanged = false;
  if (state.user !== 'all' && !userById.has(state.user)) {
    state.user = 'all';
    contextChanged = true;
  }
  if (state.user !== 'all' && state.tab === 'share') {
    state.tab = 'usage';
  }
  if (state.tab === 'quota' && !hasQuotaForUser(state.user)) {
    state.tab = 'usage';
  }
  if (state.device !== 'all' && !deviceIndexByScope.get(state.user)?.has(state.device)) {
    state.device = 'all';
  }
  if (state.year !== 'recent') {
    const nowYear = today().slice(0, 4);
    const yearSet = new Set([nowYear]);
    for (const date of mergeRows().keys()) yearSet.add(date.slice(0, 4));
    if (!yearSet.has(state.year)) state.year = 'recent';
  }
  if (state.user !== 'all' && state.chartGroup === 'account' && !userHasAgyAccounts(state.user)) {
    state.chartGroup = 'model';
    contextChanged = true;
  }
  if (state.provider !== 'all') {
    const clients = periodSummary('lifetime').clients || {};
    if (!Object.hasOwn(clients, state.provider)) {
      state.provider = 'all';
      contextChanged = true;
    }
  }
  if (state.chartQuotaOverlay !== 'auto' && state.chartQuotaOverlay !== 'off') {
    const avail7d = getAvailable7dAccounts();
    if (avail7d.length > 0 && !avail7d.some((a) => a.id === state.chartQuotaOverlay)) {
      state.chartQuotaOverlay = 'auto';
    }
  }
  if (contextChanged) restoreHiddenSeriesForContext();

  for (const uid of [...state.shareHiddenUsers]) {
    if (!userById.has(uid)) state.shareHiddenUsers.delete(uid);
  }
  const hadSelected = state.shareSelectedUsers.size > 0;
  for (const uid of [...state.shareSelectedUsers]) {
    if (!userById.has(uid)) state.shareSelectedUsers.delete(uid);
  }
  if (!state.shareInitialized) {
    if (!state.shareUsersSaved || (hadSelected && state.shareSelectedUsers.size === 0)) {
      for (const u of state.data.users || []) state.shareSelectedUsers.add(u.id);
    }
  } else if (hadSelected && state.shareSelectedUsers.size === 0) {
    for (const u of state.data.users || []) state.shareSelectedUsers.add(u.id);
  }
  syncFormInputsFromState();
}

function render({ immediateIndicators = false } = {}) {
  if (!state.data) return;
  validateStateForData();
  if (!state.day) state.day = bounds()[1];
  dirtyViews.usage = true;
  dirtyViews.models = true;
  dirtyViews.share = true;
  dirtyViews.quota = true;
  dirtyUsage.heat = true;
  dirtyUsage.day = true;
  dirtyUsage.chart = true;
  dirtyUsage.details = true;
  const { sameUsers } = renderProfile({ syncNav: false, skipStats: state.tab === 'share' && state.user === 'all' });
  renderControls({ includeNav: true, navImmediate: !sameUsers, immediateAll: immediateIndicators });
  if (state.tab !== 'usage') {
    if (heat3dRaf) { cancelAnimationFrame(heat3dRaf); heat3dRaf = 0; }
    if (heat3dDrawRaf) { cancelAnimationFrame(heat3dDrawRaf); heat3dDrawRaf = 0; }
    stopHeat3dMotion();
    hideChartTooltip();
  }
  if (state.tab !== 'share') {
    hideShareChartTooltip();
  }
  if (state.tab !== 'quota') {
    hideQuotaChartTooltip();
  }
  flushActiveTab();
  renderDevices();
  triggerInitialEntrance();
}

async function refresh() {
  if (state.fetching) return; state.fetching = true; $('refresh').disabled = true; $('refresh').classList.add('is-loading');
  try {
    const response = await fetch('/api/public/stats', { cache: 'no-cache', signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    lastRefreshAt = Date.now();
    const etag = response.headers.get('etag');
    if (etag && etag === lastStatsEtag && state.data) {
      $('notice').hidden = true;
      return;
    }
    const next = await response.json();
    if (!etag && state.data && next?.generatedAt && next.generatedAt === state.data.generatedAt && next.schemaVersion === state.data.schemaVersion) {
      $('notice').hidden = true;
      return;
    }
    lastStatsEtag = etag || '';
    setStatsData(next);
    render();
    $('notice').hidden = true;
  } catch { $('notice').textContent = t(state.data ? 'Connection interrupted. Showing the last synced data.' : 'Unable to load usage. Please refresh later.'); $('notice').hidden = false; }
  finally { state.fetching = false; $('refresh').disabled = false; $('refresh').classList.remove('is-loading'); }
}

document.addEventListener('click', (event) => {
  if (suppressHeat3dClick && event.target.closest('#heat-3d')) return;
  const target = event.target.closest('[data-user],[data-tab],[data-period],[data-view],[data-metric],[data-share-metric],[data-share-curve],[data-share-scope],[data-share-series],[data-share-cycle],[data-usage-cycle],[data-quota-provider],[data-quota-kind],[data-quota-pool],[data-quota-account],[data-quota-window],[data-day],[data-sort],[data-series],[data-share-user],#share-open-quota,#quota-open-trend,#share-select-all,#share-deselect-all,#share-legend-hide-all,#share-legend-reset,#legend-more,#legend-hide-all,#legend-reset');
  if (!target || target.disabled || !state.data) return;
  if (target.dataset.shareCycle !== undefined) {
    toggleQuotaCycleSelection('share', target.dataset.shareCycle);
    return;
  }
  if (target.dataset.usageCycle !== undefined) {
    toggleQuotaCycleSelection('usage', target.dataset.usageCycle);
    return;
  }
  if (target.id === 'quota-open-trend') {
    const acctId = target.dataset.trendAccount;
    const prov = target.dataset.trendProvider;
    if (!acctId) return;
    hideQuotaChartTooltip();
    const jumpToShare = state.user === 'all' && prov === 'antigravity' && accountById.has(acctId);
    if (jumpToShare) {
      state.shareScope = 'account:' + acctId;
      state.shareShowCycles = true;
      state.shareSelectedCycleKey = '';
      const activeWin = latestQuotaSelection?.activeWindow;
      if (activeWin?.s) {
        const winMonth = formatQuotaIsoDateTime(activeWin.s).slice(0, 7);
        if (availableShareMonths().includes(winMonth)) state.shareMonth = winMonth;
      }
      state.tab = 'share';
      dirtyViews.share = true;
      savePrefs();
      syncUrl();
      renderProfile({ syncNav: false, skipStats: true });
      renderDevices();
      renderControls();
      flushActiveTab();
      return;
    }
    state.chartQuotaOverlay = acctId;
    state.usageSelectedCycleKey = '';
    if (state.provider !== 'all' && state.provider !== prov) {
      const clients = periodSummary('lifetime').clients || {};
      state.provider = prov && Object.hasOwn(clients, prov) ? prov : 'all';
      restoreHiddenSeriesForContext();
    }
    state.tab = 'usage';
    dirtyViews.usage = true;
    dirtyUsage.chart = true;
    savePrefs();
    syncUrl();
    renderProfile({ syncNav: false });
    renderDevices();
    renderControls();
    flushActiveTab();
    return;
  }
  if (target.id === 'share-open-quota') {
    const acctId = target.dataset.openQuotaAccount;
    if (!acctId) return;
    const allSeries = getQuotaSeriesForUser('all');
    const matched = allSeries.filter((s) => s.a === acctId);
    if (matched.length === 0) return;
    hideShareChartTooltip();
    state.quotaProvider = matched[0].pr || 'antigravity';
    state.quotaAccount = acctId;
    state.quotaWindowKey = '';
    if (matched.some((s) => s.k === '5h')) state.quotaKind = '5h';
    else state.quotaKind = matched[0].k || '7d';
    state.tab = 'quota';
    dirtyViews.quota = true;
    renderProfile({ syncNav: false });
    renderDevices();
    renderControls();
    renderQuotaView({ persist: true, snapIndicators: true });
    dirtyViews.quota = false;
    return;
  }
  if (target.dataset.quotaProvider !== undefined) {
    const nextProv = target.dataset.quotaProvider;
    if (state.quotaProvider === nextProv) return;
    state.quotaProvider = nextProv;
    state.quotaWindowKey = '';
    renderQuotaView({ persist: true });
    return;
  }
  if (target.dataset.quotaKind !== undefined) {
    const nextKind = target.dataset.quotaKind;
    if (state.quotaKind === nextKind) return;
    state.quotaKind = nextKind;
    state.quotaWindowKey = '';
    renderQuotaView({ persist: true });
    return;
  }
  if (target.dataset.quotaPool !== undefined) {
    const nextPool = target.dataset.quotaPool;
    if (state.quotaPool === nextPool) return;
    state.quotaPool = nextPool;
    state.quotaWindowKey = '';
    renderQuotaView({ persist: true });
    return;
  }
  if (target.dataset.quotaAccount !== undefined) {
    const nextAcct = target.dataset.quotaAccount;
    if (state.quotaAccount === nextAcct) return;
    state.quotaAccount = nextAcct;
    state.quotaWindowKey = '';
    renderQuotaView({ persist: true });
    return;
  }
  if (target.dataset.quotaWindow !== undefined) {
    if (state.quotaWindowKey === target.dataset.quotaWindow) return;
    selectQuotaWindowInPlace(target.dataset.quotaWindow);
    return;
  }
  if (target.dataset.shareScope !== undefined) {
    const nextScope = target.dataset.shareScope;
    if (state.shareScope === nextScope) return;
    state.shareScope = nextScope;
    state.shareSelectedCycleKey = '';
    syncClientForGroup(state.shareScope);
    savePrefs();
    renderMonthlyShare();
    return;
  }
  if (target.dataset.shareMetric !== undefined) {
    if (state.shareMetric === target.dataset.shareMetric) return;
    state.shareMetric = target.dataset.shareMetric;
    savePrefs();
    syncShareSegmentedIndicators(false);
    if (latestMonthlyShare) {
      renderShareKpisAndBar(latestMonthlyShare);
      renderShareDonut(latestMonthlyShare);
      renderShareChart();
    }
    return;
  }
  if (target.dataset.shareCurve !== undefined) {
    if (state.shareCurveMode === target.dataset.shareCurve) return;
    state.shareCurveMode = target.dataset.shareCurve;
    savePrefs();
    syncShareSegmentedIndicators(false);
    if (latestMonthlyShare) renderShareChart();
    return;
  }
  if (target.dataset.shareSeries !== undefined) {
    const restoreFocus = target.matches(':focus-visible');
    const uid = target.dataset.shareSeries;
    if (state.shareHiddenUsers.has(uid)) state.shareHiddenUsers.delete(uid);
    else state.shareHiddenUsers.add(uid);
    savePrefs();
    renderShareChart({ animate: false });
    if (restoreFocus) [...$('share-chart-legend').querySelectorAll('button[data-share-series]')].find((btn) => btn.dataset.shareSeries === uid)?.focus({ preventScroll: true });
    return;
  }
  if (target.id === 'share-legend-hide-all') {
    const restoreFocus = target.matches(':focus-visible');
    for (const id of state.shareChartOrder) state.shareHiddenUsers.add(id);
    savePrefs();
    renderShareChart({ animate: false });
    if (restoreFocus) ($('share-legend-reset') || $('share-chart-legend').querySelector('button[data-share-series]'))?.focus({ preventScroll: true });
    return;
  }
  if (target.id === 'share-legend-reset') {
    const restoreFocus = target.matches(':focus-visible');
    state.shareHiddenUsers.clear();
    savePrefs();
    renderShareChart({ animate: false });
    if (restoreFocus) $('share-chart-legend').querySelector('button[data-share-series]')?.focus({ preventScroll: true });
    return;
  }
  if (target.dataset.shareUser !== undefined) {
    const uid = target.dataset.shareUser;
    if (state.shareSelectedUsers.has(uid)) state.shareSelectedUsers.delete(uid);
    else state.shareSelectedUsers.add(uid);
    state.shareUsersSaved = true;
    savePrefs();
    renderMonthlyShare();
    return;
  }
  if (target.id === 'share-select-all') {
    for (const u of state.data.users || []) state.shareSelectedUsers.add(u.id);
    state.shareUsersSaved = true;
    savePrefs();
    renderMonthlyShare();
    return;
  }
  if (target.id === 'share-deselect-all') {
    state.shareSelectedUsers.clear();
    state.shareUsersSaved = true;
    savePrefs();
    renderMonthlyShare();
    return;
  }
  if (target.dataset.series !== undefined) {
    const restoreFocus = target.matches(':focus-visible');
    const key = target.dataset.series;
    if (state.hiddenSeries.has(key)) state.hiddenSeries.delete(key);
    else state.hiddenSeries.add(key);
    savePrefs();
    renderChart({ animate: false });
    if (restoreFocus) [...$('chart-legend').querySelectorAll('button[data-series]')].find((btn) => btn.dataset.series === key)?.focus({ preventScroll: true });
    return;
  }
  if (target.id === 'legend-hide-all') {
    const restoreFocus = target.matches(':focus-visible');
    for (const label of state.chartOrder) state.hiddenSeries.add(label);
    savePrefs();
    renderChart({ animate: false });
    if (restoreFocus) ($('legend-reset') || $('chart-legend').querySelector('button[data-series]'))?.focus({ preventScroll: true });
    return;
  }
  if (target.id === 'legend-reset') {
    const restoreFocus = target.matches(':focus-visible');
    state.hiddenSeries.clear();
    savePrefs();
    renderChart({ animate: false });
    if (restoreFocus) $('chart-legend').querySelector('button[data-series]')?.focus({ preventScroll: true });
    return;
  }
  if (target.id === 'legend-more') {
    const restoreFocus = target.matches(':focus-visible');
    state.showAllLegend = !state.showAllLegend;
    savePrefs();
    renderChart({ animate: false });
    if (restoreFocus) $('legend-more')?.focus({ preventScroll: true });
    return;
  }
  if (target.dataset.sort) {
    state.modelOrder = state.modelSort === target.dataset.sort && state.modelOrder === 'desc' ? 'asc' : 'desc';
    state.modelSort = target.dataset.sort;
    savePrefs();
    renderModels();
    return;
  }
  if (target.dataset.day) {
    selectHeatDayInPlace(target.dataset.day);
    renderDay();
    return;
  }
  if (target.dataset.metric) {
    if (state.metric === target.dataset.metric) return;
    state.metric = target.dataset.metric;
    savePrefs();
    renderControls();
    renderChart();
    return;
  }
  if (target.dataset.view) {
    if (state.heatView === target.dataset.view) return;
    state.heatView = target.dataset.view;
    savePrefs();
    renderControls();
    renderHeat();
    return;
  }
  if (target.dataset.tab) {
    const nextTab = target.dataset.tab;
    if (nextTab === 'share' && state.user !== 'all') return;
    if (nextTab === 'quota' && !hasQuotaForUser(state.user)) return;
    if (state.tab === nextTab) return;
    const prevTab = state.tab;
    if (prevTab === 'usage') {
      if (heat3dRaf) { cancelAnimationFrame(heat3dRaf); heat3dRaf = 0; }
      if (heat3dDrawRaf) { cancelAnimationFrame(heat3dDrawRaf); heat3dDrawRaf = 0; }
      stopHeat3dMotion();
      hideChartTooltip();
    } else if (prevTab === 'share') {
      hideShareChartTooltip();
    } else if (prevTab === 'quota') {
      hideQuotaChartTooltip();
    }
    state.tab = nextTab;
    savePrefs();
    syncUrl();
    if (prevTab === 'share') renderProfile({ syncNav: false });
    if (prevTab === 'share' || nextTab === 'share' || prevTab === 'quota' || nextTab === 'quota') renderDevices();
    renderControls();
    flushActiveTab();
    return;
  }
  if (target.dataset.period) {
    if (state.period === target.dataset.period) return;
    state.period = target.dataset.period;
    const nextDay = bounds()[1];
    if (state.period === 'month') { state.shareMonth = today().slice(0, 7); dirtyViews.share = true; }
    else if (state.period === 'last-month') { state.shareMonth = shift(today().slice(0, 7) + '-01', -1).slice(0, 7); dirtyViews.share = true; }
    savePrefs();
    renderControls();
    if (state.tab === 'usage') {
      if (nextDay !== state.day) {
        selectHeatDayInPlace(nextDay);
        renderDay();
      }
      renderChart();
      renderDetails();
      dirtyUsage.day = false;
      dirtyUsage.chart = false;
      dirtyUsage.details = false;
      dirtyViews.models = true;
    } else if (state.tab === 'models') {
      state.day = nextDay;
      dirtyUsage.heat = true;
      dirtyUsage.day = true;
      dirtyUsage.chart = true;
      dirtyUsage.details = true;
      dirtyViews.usage = true;
      renderModels();
      dirtyViews.models = false;
    } else {
      state.day = nextDay;
      dirtyUsage.heat = true;
      dirtyUsage.day = true;
      dirtyUsage.chart = true;
      dirtyUsage.details = true;
      dirtyViews.usage = true;
      dirtyViews.models = true;
    }
    return;
  }
  if (target.dataset.user) {
    if (state.user === target.dataset.user) return;
    state.user = target.dataset.user;
    if (state.user !== 'all' && state.tab === 'share') state.tab = 'usage';
    if (state.tab === 'quota' && !hasQuotaForUser(state.user)) state.tab = 'usage';
    state.quotaWindowKey = '';
    state.usageSelectedCycleKey = '';
    state.device = 'all';
    state.provider = 'all';
    state.showAllLegend = false;
    if (state.user !== 'all' && state.chartGroup === 'account' && !userHasAgyAccounts(state.user)) state.chartGroup = 'model';
    restoreHiddenSeriesForContext();
    state.day = heatDays().end;
    savePrefs();
    syncUrl();
    render();
  }
});
$('heat-3d').addEventListener('pointerdown', (event) => {
  if ((event.pointerType === 'mouse' && event.button !== 0 && event.button !== 2) || !heat3dScene || state.heatView !== '3d') return;
  stopHeat3dMotion();
  const svg = $('heat-3d');
  heat3dPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  try { svg.setPointerCapture(event.pointerId); } catch {}
  svg.classList.add('is-dragging');
  if (heat3dPointers.size === 2) {
    const [a, b] = [...heat3dPointers.values()];
    heat3dPinch = { lastDist: Math.hypot(b.x - a.x, b.y - a.y) };
    heat3dDrag = null;
    lastHeat3dTap = null;
    return;
  }
  if (heat3dPointers.size === 1) {
    const isPan = event.shiftKey || (event.pointerType === 'mouse' && event.button === 2);
    heat3dDrag = {
      id: event.pointerId,
      mode: isPan ? 'pan' : 'orbit',
      button: event.button,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      lastT: performance.now(),
      vx: 0,
      vy: 0,
      moved: false,
      targetDay: isPan ? '' : (event.target.closest('[data-day]')?.dataset.day || '')
    };
  }
});
$('heat-3d').addEventListener('pointermove', (event) => {
  if (heat3dPointers.has(event.pointerId)) {
    heat3dPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }
  if (heat3dPointers.size === 2 && heat3dPinch) {
    const [a, b] = [...heat3dPointers.values()];
    const newDist = Math.hypot(b.x - a.x, b.y - a.y);
    if (newDist > 10 && heat3dPinch.lastDist > 10) {
      heat3dCam.dist = Math.max(HEAT3D_MIN_DIST, Math.min(HEAT3D_MAX_DIST, heat3dCam.dist * (heat3dPinch.lastDist / newDist)));
      heat3dPinch.lastDist = newDist;
      requestHeat3dDraw();
    }
    return;
  }
  if (!heat3dDrag || event.pointerId !== heat3dDrag.id) return;
  const dx = event.clientX - heat3dDrag.lastX;
  const dy = event.clientY - heat3dDrag.lastY;
  const dist = Math.hypot(event.clientX - heat3dDrag.startX, event.clientY - heat3dDrag.startY);
  if (!heat3dDrag.moved && dist >= 5) heat3dDrag.moved = true;
  if (heat3dDrag.moved) {
    const now = performance.now();
    const dt = Math.max(8, now - heat3dDrag.lastT);
    if (heat3dDrag.mode === 'pan') {
      const yawRad = heat3dCam.yaw * Math.PI / 180;
      const cosY = Math.cos(yawRad), sinY = Math.sin(yawRad);
      const panScale = heat3dCam.dist / 700;
      const maxX = heat3dScene ? heat3dScene.rx : 290;
      const maxY = heat3dScene ? heat3dScene.ry + 80 : 120;
      heat3dCam.tx = Math.max(-maxX, Math.min(maxX, heat3dCam.tx - (dx * cosY + dy * sinY) * panScale));
      heat3dCam.ty = Math.max(-maxY, Math.min(maxY, heat3dCam.ty + (dx * sinY - dy * cosY) * panScale));
    } else {
      const dYaw = -dx * 0.42;
      const dPitch = dy * 0.32;
      heat3dCam.yaw = normalizeYaw(heat3dCam.yaw + dYaw);
      heat3dCam.pitch = Math.max(HEAT3D_MIN_PITCH, Math.min(HEAT3D_MAX_PITCH, heat3dCam.pitch + dPitch));
      heat3dDrag.vx = heat3dDrag.vx * 0.5 + (dYaw / dt) * 16 * 0.5;
      heat3dDrag.vy = heat3dDrag.vy * 0.5 + (dPitch / dt) * 16 * 0.5;
    }
    heat3dDrag.lastT = now;
    requestHeat3dDraw();
  }
  heat3dDrag.lastX = event.clientX;
  heat3dDrag.lastY = event.clientY;
});
function endHeat3dDrag(event, cancelled = false) {
  const svg = $('heat-3d');
  heat3dPointers.delete(event.pointerId);
  try { if (svg.hasPointerCapture?.(event.pointerId)) svg.releasePointerCapture(event.pointerId); } catch {}
  if (heat3dPointers.size < 2) heat3dPinch = null;
  if (heat3dPointers.size === 0) svg.classList.remove('is-dragging');
  if (!heat3dDrag || event.pointerId !== heat3dDrag.id) return;
  const drag = heat3dDrag;
  heat3dDrag = null;
  if (drag.moved) {
    lastHeat3dTap = null;
    suppressHeat3dClick = true;
    setTimeout(() => { suppressHeat3dClick = false; }, 0);
    if (drag.button === 2) {
      suppressHeat3dMenu = true;
      setTimeout(() => { suppressHeat3dMenu = false; }, 50);
    }
    if (!cancelled && drag.mode === 'orbit' && !reducedMotion() && (performance.now() - drag.lastT) < 80 && (Math.abs(drag.vx) > 0.25 || Math.abs(drag.vy) > 0.25)) {
      let vx = Math.max(-8, Math.min(8, drag.vx));
      let vy = Math.max(-5, Math.min(5, drag.vy));
      const glide = () => {
        vx *= 0.90;
        vy *= 0.90;
        if (Math.abs(vx) < 0.08 && Math.abs(vy) < 0.08) { heat3dMotionRaf = 0; return; }
        heat3dCam.yaw = normalizeYaw(heat3dCam.yaw + vx);
        heat3dCam.pitch = Math.max(HEAT3D_MIN_PITCH, Math.min(HEAT3D_MAX_PITCH, heat3dCam.pitch + vy));
        drawHeat3D();
        heat3dMotionRaf = requestAnimationFrame(glide);
      };
      heat3dMotionRaf = requestAnimationFrame(glide);
    }
  } else if (!cancelled && drag.mode === 'orbit') {
    const now = performance.now();
    const isDouble = lastHeat3dTap && (now - lastHeat3dTap.t) < 320 && Math.hypot(event.clientX - lastHeat3dTap.x, event.clientY - lastHeat3dTap.y) < 12;
    if (isDouble) {
      lastHeat3dTap = null;
      suppressHeat3dClick = true;
      suppressHeat3dDblclick = true;
      setTimeout(() => { suppressHeat3dClick = false; suppressHeat3dDblclick = false; }, 50);
      resetHeat3dView();
      return;
    }
    lastHeat3dTap = { t: now, x: event.clientX, y: event.clientY };
    if (drag.targetDay && state.data) {
      suppressHeat3dClick = true;
      setTimeout(() => { suppressHeat3dClick = false; }, 0);
      selectHeatDayInPlace(drag.targetDay);
      renderDay();
    }
  }
}
$('heat-3d').addEventListener('pointerup', (event) => endHeat3dDrag(event, false));
$('heat-3d').addEventListener('pointercancel', (event) => endHeat3dDrag(event, true));
$('heat-3d').addEventListener('contextmenu', (event) => { if (suppressHeat3dMenu || heat3dDrag?.button === 2) event.preventDefault(); });
$('heat-3d').addEventListener('wheel', (event) => {
  if (!heat3dScene || state.heatView !== '3d') return;
  event.preventDefault();
  stopHeat3dMotion();
  const delta = event.deltaMode === 1 ? event.deltaY * 24 : event.deltaY;
  heat3dCam.dist = Math.max(HEAT3D_MIN_DIST, Math.min(HEAT3D_MAX_DIST, heat3dCam.dist * Math.exp(delta * 0.0012)));
  requestHeat3dDraw();
}, { passive: false });
$('heat-3d').addEventListener('dblclick', (event) => {
  event.preventDefault();
  if (suppressHeat3dDblclick) return;
  resetHeat3dView();
});
$('heat-3d-zoom-in').addEventListener('click', () => zoomHeat3d(0.8));
$('heat-3d-zoom-out').addEventListener('click', () => zoomHeat3d(1.25));
$('heat-3d-reset').addEventListener('click', resetHeat3dView);
$('heat-year').addEventListener('change', (event) => { state.year = event.target.value; savePrefs(); renderHeat(); });
$('device-select').addEventListener('change', (event) => {
  state.device = event.target.value;
  state.provider = 'all';
  restoreHiddenSeriesForContext();
  savePrefs();
  syncUrl();
  render();
});
$('heat-color').addEventListener('change', (event) => { state.color = event.target.value; savePrefs(); renderHeat(); });
$('chart-display').addEventListener('change', (event) => { state.average = event.target.value === 'average'; savePrefs(); renderChart(); });
$('chart-group').addEventListener('change', (event) => {
  state.chartGroup = event.target.value;
  state.showAllLegend = false;
  restoreHiddenSeriesForContext();
  savePrefs();
  renderChart();
});
$('chart-provider').addEventListener('change', (event) => {
  state.provider = event.target.value;
  restoreHiddenSeriesForContext();
  savePrefs();
  renderChart();
});
$('chart-quota-overlay').addEventListener('change', (event) => {
  state.chartQuotaOverlay = event.target.value;
  state.usageSelectedCycleKey = '';
  savePrefs();
  renderChart({ animate: false });
});
$('newest-first').addEventListener('change', (event) => { state.newest = event.target.checked; savePrefs(); renderChart(); });
$('usage-chart').addEventListener('pointerenter', (event) => { if (event.pointerType !== 'touch') measureChartRect(); });
$('usage-chart').addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch' || !state.chartRows.length) return;
  pendingChartMoveX = event.clientX;
  if (chartMoveRaf) return;
  chartMoveRaf = requestAnimationFrame(() => {
    chartMoveRaf = 0;
    if (pendingChartMoveX === null) return;
    const x = pendingChartMoveX;
    pendingChartMoveX = null;
    const idx = chartIndexFromClientX(x);
    if (idx !== lastHoveredIndex) inspectChart(idx);
  });
});
$('usage-chart').addEventListener('pointerleave', (event) => { if (event.pointerType !== 'touch') hideChartTooltip(); });
$('usage-chart').addEventListener('pointercancel', hideChartTooltip);
$('usage-chart').addEventListener('click', (event) => {
  measureChartRect();
  const index = chartIndexFromClientX(event.clientX), row = state.chartRows[index];
  if (row) { inspectChart(index); selectHeatDayInPlace(row.date); renderDay(); }
});
$('usage-chart').addEventListener('keydown', (event) => { let index = Number(event.currentTarget.dataset.index || 0); if (event.key === 'ArrowRight') index++; else if (event.key === 'ArrowLeft') index--; else if (event.key === 'Home') index = 0; else if (event.key === 'End') index = state.chartRows.length - 1; else if (event.key === 'Escape') { hideChartTooltip(); return; } else return; event.preventDefault(); inspectChart(Math.max(0, Math.min(state.chartRows.length - 1, index))); });
$('share-daily-chart').addEventListener('pointerenter', (event) => { if (event.pointerType !== 'touch') measureShareChartRect(); });
$('share-daily-chart').addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch' || !state.shareChartRows.length) return;
  pendingShareChartMoveX = event.clientX;
  if (shareChartMoveRaf) return;
  shareChartMoveRaf = requestAnimationFrame(() => {
    shareChartMoveRaf = 0;
    if (pendingShareChartMoveX === null) return;
    const x = pendingShareChartMoveX;
    pendingShareChartMoveX = null;
    const idx = shareChartIndexFromClientX(x);
    if (idx !== lastShareHoveredIndex) inspectShareChart(idx);
  });
});
$('share-daily-chart').addEventListener('pointerleave', (event) => { if (event.pointerType !== 'touch') hideShareChartTooltip(); });
$('share-daily-chart').addEventListener('pointercancel', hideShareChartTooltip);
$('share-daily-chart').addEventListener('click', (event) => {
  measureShareChartRect();
  const index = shareChartIndexFromClientX(event.clientX);
  if (state.shareChartRows[index]) inspectShareChart(index);
});
$('share-daily-chart').addEventListener('keydown', (event) => {
  if (!state.shareChartRows.length) return;
  let index = Number(event.currentTarget.dataset.index || 0);
  if (event.key === 'ArrowRight') index++;
  else if (event.key === 'ArrowLeft') index--;
  else if (event.key === 'Home') index = 0;
  else if (event.key === 'End') index = state.shareChartRows.length - 1;
  else if (event.key === 'Escape') { hideShareChartTooltip(); return; }
  else return;
  event.preventDefault();
  inspectShareChart(Math.max(0, Math.min(state.shareChartRows.length - 1, index)));
});
$('quota-window-chart').addEventListener('pointerenter', (event) => { if (event.pointerType !== 'touch') measureQuotaChartRect(); });
$('quota-window-chart').addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch' || !state.quotaChartPoints.length) return;
  pendingQuotaChartMoveX = event.clientX;
  if (quotaChartMoveRaf) return;
  quotaChartMoveRaf = requestAnimationFrame(() => {
    quotaChartMoveRaf = 0;
    if (pendingQuotaChartMoveX === null) return;
    const x = pendingQuotaChartMoveX;
    pendingQuotaChartMoveX = null;
    const idx = quotaPointIndexFromClientX(x);
    if (idx !== lastQuotaHoveredIndex) inspectQuotaChart(idx);
  });
});
$('quota-window-chart').addEventListener('pointerleave', (event) => { if (event.pointerType !== 'touch') hideQuotaChartTooltip(); });
$('quota-window-chart').addEventListener('pointercancel', hideQuotaChartTooltip);
$('quota-window-chart').addEventListener('click', (event) => {
  measureQuotaChartRect();
  const index = quotaPointIndexFromClientX(event.clientX);
  if (state.quotaChartPoints[index]) inspectQuotaChart(index);
});
$('quota-window-chart').addEventListener('keydown', (event) => {
  if (!state.quotaChartPoints.length) return;
  let index = lastQuotaHoveredIndex;
  if (event.key === 'ArrowRight') index = index < 0 ? 0 : index + 1;
  else if (event.key === 'ArrowLeft') index = index < 0 ? state.quotaChartPoints.length - 1 : index - 1;
  else if (event.key === 'Home') index = 0;
  else if (event.key === 'End') index = state.quotaChartPoints.length - 1;
  else if (event.key === 'Escape') { hideQuotaChartTooltip(); return; }
  else return;
  event.preventDefault();
  inspectQuotaChart(Math.max(0, Math.min(state.quotaChartPoints.length - 1, index)));
});
$('quota-history-list').addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const row = event.target.closest('tr[data-quota-window]');
  if (!row) return;
  event.preventDefault();
  selectQuotaWindowInPlace(row.dataset.quotaWindow);
});
document.addEventListener('pointerdown', (event) => {
  if (!event.target.closest('#usage-chart,#chart-tooltip')) hideChartTooltip();
  if (!event.target.closest('#share-daily-chart,#share-chart-tooltip')) hideShareChartTooltip();
  if (!event.target.closest('#quota-window-chart,#quota-chart-tooltip')) hideQuotaChartTooltip();
});
$('heatmap').addEventListener('keydown', (event) => {
  const delta = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[event.key];
  if (delta === undefined && !['Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const { start, end } = heatDays();
  let nextDay = event.key === 'Home' ? start : event.key === 'End' ? end : shift(state.day, delta);
  if (nextDay < start) nextDay = start;
  if (nextDay > end) nextDay = end;
  selectHeatDayInPlace(nextDay);
  renderDay();
  $('heatmap').querySelector(`[data-day="${nextDay}"]`)?.focus();
});
$('refresh').addEventListener('click', () => { refresh(); refreshUploads(); });
let shareResetTimer = 0;
$('share').addEventListener('click', async () => { try { await copyTextSafe(location.href); clearTimeout(shareResetTimer); $('share').innerHTML = ICON_CHECK + '<span data-i18n="Copied">' + esc(t('Copied')) + '</span>'; shareResetTimer = setTimeout(() => { $('share').innerHTML = ICON_SHARE + '<span data-i18n="Share">' + esc(t('Share')) + '</span>'; }, 1500); } catch { $('notice').textContent = t('Page URL') + ': ' + location.href; $('notice').hidden = false; } });
$('share-scope').addEventListener('change', (event) => {
  state.shareScope = event.target.value;
  state.shareSelectedCycleKey = '';
  syncClientForGroup(state.shareScope);
  savePrefs();
  renderMonthlyShare();
});
$('share-month').addEventListener('change', (event) => { state.shareMonth = event.target.value; state.shareSelectedCycleKey = ''; savePrefs(); renderMonthlyShare(); });
$('share-client').addEventListener('change', (event) => { state.shareClient = event.target.value; state.shareSelectedCycleKey = ''; savePrefs(); renderMonthlyShare(); });
$('share-show-cycles').addEventListener('change', (event) => {
  state.shareShowCycles = event.target.checked;
  if (!state.shareShowCycles) state.shareSelectedCycleKey = '';
  savePrefs();
  renderShareChart({ animate: false });
});
let shareCopyTimer = 0;
$('share-copy').addEventListener('click', async () => {
  if (!latestMonthlyShare) return;
  const r = latestMonthlyShare;
  const toolNote = r.mode === 'accounts' ? 'AGY'
    : r.clientFilter === 'all' ? t('All tools')
      : r.clientFilter === 'agy_gemini' ? 'AGY + Gemini'
        : (LABELS[r.clientFilter] || r.clientFilter);
  const header = state.lang === 'zh'
    ? `【${r.scopeLabel} · ${r.month} 月度用量占比（${toolNote}）】\n总计：${exact(r.totalTokens)} tokens（估算 ${money(r.totalCostUsd)}）`
    : `[${r.scopeLabel} · ${r.month} Monthly Usage Share (${toolNote})]\nTotal: ${exact(r.totalTokens)} tokens (${money(r.totalCostUsd)})`;
  const lines = r.members.map((m) => `- ${m.name}: ${compact(m.tokens)} tokens (${(m.tokenShare * 100).toFixed(1)}%) | ${money(m.costUsd)} (${r.totalCostUsd > 0 ? (m.costShare * 100).toFixed(1) + '%' : '—'})`);
  try {
    await copyTextSafe([header, ...lines].join('\n'));
    clearTimeout(shareCopyTimer);
    $('share-copy').innerHTML = ICON_CHECK + '<span data-i18n="Copied">' + esc(t('Copied')) + '</span>';
    shareCopyTimer = setTimeout(() => { $('share-copy').innerHTML = '<span data-i18n="Copy summary">' + esc(t('Copy summary')) + '</span>'; }, 1500);
  } catch {
    $('notice').textContent = [header, ...lines].join(' | ');
    $('notice').hidden = false;
  }
});
function handleResize() {
  resizeRaf = 0;
  chartRectCache = null;
  shareChartRectCache = null;
  quotaChartRectCache = null;
  if (!state.data) return;
  if (state.tab === 'usage') {
    const svg = $('usage-chart');
    const nextWidth = svg ? Math.round(svg.getBoundingClientRect().width) : 0;
    const scroller = $('heatmap')?.closest('.heat-scroll');
    const isOverflow = Boolean(scroller && state.heatView === '2d' && scroller.scrollWidth > scroller.clientWidth + 1);
    if (nextWidth > 0 && nextWidth !== lastChartRenderWidth) renderChart({ animate: false });
    if (isOverflow && !heatScrollWasOverflow) scrollHeatToEnd();
    heatScrollWasOverflow = isOverflow;
    dirtyViews.share = true;
    dirtyViews.quota = true;
  } else if (state.tab === 'share') {
    dirtyUsage.chart = true;
    dirtyViews.usage = true;
    dirtyViews.quota = true;
    const shareSvg = $('share-daily-chart');
    const nextShareWidth = shareSvg ? Math.round(shareSvg.getBoundingClientRect().width) : 0;
    if (nextShareWidth > 0 && nextShareWidth !== lastShareChartRenderWidth) renderShareChart({ animate: false });
  } else if (state.tab === 'quota') {
    dirtyUsage.chart = true;
    dirtyViews.usage = true;
    dirtyViews.share = true;
    const quotaSvg = $('quota-window-chart');
    const nextQuotaWidth = quotaSvg ? Math.round(quotaSvg.getBoundingClientRect().width) : 0;
    if (nextQuotaWidth > 0 && nextQuotaWidth !== lastQuotaChartRenderWidth) renderQuotaChart({ animate: false });
  } else {
    dirtyUsage.chart = true;
    dirtyViews.usage = true;
    dirtyViews.share = true;
    dirtyViews.quota = true;
  }
  syncAllIndicators(true);
}
window.addEventListener('resize', () => {
  if (!resizeRaf) resizeRaf = requestAnimationFrame(handleResize);
});
document.fonts?.ready.then(() => {
  syncAllIndicators(true);
  const scroller = $('heatmap')?.closest('.heat-scroll');
  if (scroller && state.heatView === '2d' && scroller.scrollWidth > scroller.clientWidth + 1 && scroller.scrollLeft >= scroller.scrollWidth - scroller.clientWidth - 24) {
    scrollHeatToEnd();
  }
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Date.now() - lastRefreshAt >= 60000) {
    refresh();
    refreshUploads();
  }
});
setInterval(() => {
  if (!document.hidden) {
    refresh();
    refreshUploads();
  }
}, 600000);
refresh();
refreshUploads();

function translatePage() {
  document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
  document.documentElement.dataset.theme = state.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', state.theme === 'light' ? '#f3f5f8' : '#0b0d10');
  document.querySelectorAll('[data-i18n]').forEach((element) => { element.textContent = t(element.dataset.i18n); });
  document.querySelectorAll('[data-i18n-title]').forEach((element) => { element.title = t(element.dataset.i18nTitle); });
  $('language-toggle').textContent = state.lang === 'zh' ? 'EN' : '中文';
  $('language-toggle').title = t('Switch language');
  $('theme-toggle').innerHTML = state.theme === 'dark' ? ICON_SUN : ICON_MOON;
  $('theme-toggle').title = t(state.theme === 'dark' ? 'Light theme' : 'Dark theme');
  $('theme-toggle').setAttribute('aria-label', $('theme-toggle').title);
  $('heat-3d-zoom-in')?.setAttribute('aria-label', t('Zoom in'));
  $('heat-3d-zoom-out')?.setAttribute('aria-label', t('Zoom out'));
}
$('language-toggle').addEventListener('click', () => { state.lang = state.lang === 'zh' ? 'en' : 'zh'; try { localStorage.setItem('token-usage-language', state.lang); } catch {} translatePage(); render({ immediateIndicators: true }); });
$('theme-toggle').addEventListener('click', () => {
  if (!reducedMotion()) {
    document.documentElement.classList.add('theme-transitioning');
    clearTimeout(themeTransitionTimer);
    themeTransitionTimer = setTimeout(() => document.documentElement.classList.remove('theme-transitioning'), 220);
  }
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('token-usage-theme', state.theme); } catch {}
  translatePage();
  render();
});
syncFormInputsFromState();
translatePage();
renderControls({ immediateAll: true });
