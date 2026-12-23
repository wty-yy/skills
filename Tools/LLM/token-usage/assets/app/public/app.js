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
  "30d average total": "30日均值合计",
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
  "Account": "账号",
  "Account activity for the selected range.": "按账号查看所选范围内的使用趋势。",
  "No account breakdown for this tool.": "该工具暂无账号维度明细。",
  "AGY account": "AGY 账号",
  "Codex account": "Codex 账号",
  "AGY account activity for the selected range.": "按脱敏 AGY 账号查看所选范围内的使用趋势。",
  "Monthly share": "月度占比",
  "Compare monthly usage and cost share across family groups, shared accounts (AGY / Codex), or selected users.": "按家庭组、共享账号（AGY / Codex）或指定成员对比月度用量与费用占比。",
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
  "Antigravity accounts": "AGY 账号",
  "Codex accounts": "Codex 账号",
  "Other scopes": "其他范围",
  "Other": "其他",
  "AGY accounts (masked)": "AGY 账号（脱敏）",
  "Custom selection": "自定义选择成员",
  "All members": "全部成员",
  "All tools": "全部工具",
  "AGY + Gemini only": "仅 AGY + Gemini",
  "AGY only": "仅 Antigravity",
  "Shared AGY": "共享 AGY",
  "Shared Codex": "共享 Codex",
  "Shared accounts": "共享账号",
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
  "Shared Codex monthly stats": "共享 Codex 账号月度统计",
  "Shared account monthly stats": "共享账号月度统计",
  "Preset group monthly stats": "预设分组月度统计",
  "Custom members monthly stats": "自定义成员月度统计",
  "All members monthly stats": "全部成员月度统计",
  "member": "位成员",
  "members": "位成员",
  "Remaining": "剩余",
  "Used": "已用",
  "Live quota": "当前配额",
  "Reset cycles": "重置区间",
  "Reset cycle": "重置周期",
  "Reset cycle bands": "重置区间叠加",
  "Auto": "自动",
  "Off": "关闭",
  "Current": "本周",
  "Projected": "按官方周期推算",
  "Official": "官方实测",
  "Latest": "近",
  "cycles": "个周期",
  "Clear selection": "取消选中",
  "Reset at": "重置",
  "Click to view Monthly Share": "点击查看月度占比与重置周期",
  "Click to overlay 7d reset cycles on Usage chart": "点击在用量趋势图叠加 7d 重置区间",
  "More active accounts": "其他活跃账号",
  "Outdated": "待更新",
  "Legacy": "旧版",
  "Client version": "客户端版本",
  "Up to date": "最新",
  "All month": "全月",
  "Show full month": "显示全月",
  "No usage in this cycle": "该周期暂无用量",
  "Reset to full month": "恢复整月占比",
  "Invert": "反选",
  "Observed": "观测于",
  "Stale": "旧",
  "ago": "前",
  "Stale quota reading; usage may have changed since observation": "配额数据已陈旧，期间可能已有新消耗"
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
const ICON_CHEVRON = '<svg aria-hidden="true" class="ui-chevron" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.5 6 7.5l3-3"/></svg>';
const ICON_MENU_CHECK = '<svg aria-hidden="true" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2.8 7.4 5.7 10.3 11.4 4.2"/></svg>';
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
let pendingChartMove = null;
let lastUsagePointerType = '';
let lastUsageHoveredBandKey = '';
let tipShowRaf = 0;
let lastTipX = 0;
let shareChartRectCache = null;
let lastShareChartRenderWidth = 0;
let lastShareHoveredIndex = -1;
let shareChartMoveRaf = 0;
let pendingShareChartMove = null;
let lastSharePointerType = '';
let lastShareHoveredBandKey = '';
let shareTipShowRaf = 0;
let lastShareTipX = 0;
let resizeRaf = 0;
let lastStatsEtag = '';
let lastRefreshAt = 0;
let lastUploadEtag = '';
let lastProviderSelectKey = '';
let lastQuotaOverlaySelectKey = '';
let lastDeviceSelectKey = '';
let lastDevicesUserSelectKey = '';
let lastHeatYearKey = '';
let lastProfileQuotaHtml = '';
let lastProfileQuotaVisible = false;
let lastProfileQuotaOverflowEntries = [];
let lastQuotaMoreMenuHtml = '';
let openPopoverKind = '';
let popoverOpenRaf = 0;
let popoverOpenedScrollX = 0;
let popoverOpenedScrollY = 0;
const customSelectMap = new Map();
let activeSelectEntry = null;
let activeSelectOptionBtns = [];
let activeSelectHighlightIdx = -1;
let selectTypeaheadBuf = '';
let selectTypeaheadTimer = 0;
const PROFILE_QUOTA_MAX_INLINE = 3;
const dirtyViews = { usage: true, models: true, share: true };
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
const VALID_TABS = ['usage', 'models', 'share'];
const VALID_PERIODS = ['lifetime', '30d', '7d', 'month', 'last-month'];
const VALID_HEAT_VIEWS = ['2d', '3d'];
const VALID_METRICS = ['tokens', 'cost'];
const VALID_CHART_GROUPS = ['model', 'device', 'client', 'account'];
const VALID_OVERVIEW_CHART_GROUPS = ['user', 'account'];
const VALID_MODEL_SORTS = ['model', 'tokens', 'cost', 'cache', 'share'];
const VALID_MODEL_ORDERS = ['asc', 'desc'];
const VALID_CURVE_MODES = ['daily', 'cumulative'];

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
const rawQueryLang = (query.get('lang') || '').trim();
const queryLanguage = /^zh/i.test(rawQueryLang) ? 'zh' : /^en/i.test(rawQueryLang) ? 'en' : null;
const language = queryLanguage || (['zh', 'en'].includes(savedLanguage) ? savedLanguage : /^zh/i.test(navigator.languages?.[0] || navigator.language) ? 'zh' : 'en');

const rawQueryTab = (query.get('tab') || '').trim();
const hasQueryTab = VALID_TABS.includes(rawQueryTab);
const isStaleQuotaQuery = rawQueryTab === 'quota';
const rawQueryUser = (query.get('user') || '').trim();
const hasQueryUser = Boolean(rawQueryUser);
const rawQueryDevice = (query.get('device') || '').trim();
const hasQueryDevice = Boolean(rawQueryDevice);
const rawQueryPeriod = (query.get('period') || '').trim();
const hasQueryPeriod = VALID_PERIODS.includes(rawQueryPeriod);
const rawQueryGroup = (query.get('group') || '').trim();
const hasQueryChartGroup = VALID_CHART_GROUPS.includes(rawQueryGroup);
const hasQueryOverviewGroup = VALID_OVERVIEW_CHART_GROUPS.includes(rawQueryGroup);
const rawQueryShareScope = (query.get('shareScope') || '').trim();
const hasQueryShareScope = Boolean(rawQueryShareScope);
const rawQueryMonth = (query.get('month') || '').trim();
const hasQueryMonth = /^\d{4}-\d{2}$/.test(rawQueryMonth);
const rawQueryClients = (query.get('clients') || '').trim();
const hasQueryClients = Boolean(rawQueryClients);
const initialShareUsers = (query.get('users') || '').split(',').map((s) => s.trim()).filter(Boolean);
const hasQueryUsers = initialShareUsers.length > 0;
const hasSavedShareClient = Boolean(prefs && typeof prefs.shareClient === 'string' && prefs.shareClient);
const rawQueryQAcct = (query.get('qacct') || '').trim();
let hasStaleQuotaQueryParams = isStaleQuotaQuery
  || query.has('qprov') || query.has('qkind') || query.has('qacct') || query.has('qpool');

const isStaleQuotaAcctKey = /^(?:agy|codex)_/.test(rawQueryQAcct);
let initialUser = hasQueryUser
  ? rawQueryUser
  : ((hasQueryTab && rawQueryTab === 'share') || (isStaleQuotaQuery && isStaleQuotaAcctKey))
    ? 'all'
    : (typeof prefs?.user === 'string' && prefs.user ? prefs.user : 'all');
const isStaleQuotaAcctFallback = (isStaleQuotaQuery || (!hasQueryTab && prefs?.tab === 'quota'))
  && initialUser === 'all'
  && isStaleQuotaAcctKey;
let initialTab = hasQueryTab
  ? rawQueryTab
  : isStaleQuotaAcctFallback
    ? 'share'
    : isStaleQuotaQuery
      ? 'usage'
      : (VALID_TABS.includes(prefs?.tab) ? prefs.tab : 'usage');
if (initialUser !== 'all' && initialTab === 'share') initialTab = 'usage';

const initialDevice = hasQueryDevice
  ? rawQueryDevice
  : ((prefs?.user && initialUser !== prefs.user) || initialTab === 'share')
    ? 'all'
    : (typeof prefs?.device === 'string' && prefs.device ? prefs.device : 'all');
const initialPeriod = hasQueryPeriod
  ? rawQueryPeriod
  : (VALID_PERIODS.includes(prefs?.period) ? prefs.period : '30d');
const initialHeatView = VALID_HEAT_VIEWS.includes(prefs?.heatView) ? prefs.heatView : '2d';
const initialYear = (prefs?.year === 'recent' || (typeof prefs?.year === 'string' && /^\d{4}$/.test(prefs.year))) ? prefs.year : 'recent';
const initialColor = Object.hasOwn(PALETTES, prefs?.color) ? prefs.color : 'Blue';
const initialMetric = VALID_METRICS.includes(prefs?.metric) ? prefs.metric : 'tokens';
const initialAverage = typeof prefs?.average === 'boolean' ? prefs.average : false;
const initialNewest = typeof prefs?.newest === 'boolean' ? prefs.newest : false;
const initialChartGroup = (initialUser !== 'all' && hasQueryChartGroup)
  ? rawQueryGroup
  : (VALID_CHART_GROUPS.includes(prefs?.chartGroup) ? prefs.chartGroup : 'model');
const initialOverviewChartGroup = (initialUser === 'all' && hasQueryOverviewGroup)
  ? rawQueryGroup
  : (VALID_OVERVIEW_CHART_GROUPS.includes(prefs?.overviewChartGroup) ? prefs.overviewChartGroup : 'user');
const initialProvider = typeof prefs?.provider === 'string' && prefs.provider ? prefs.provider : 'all';
const initialShowAllLegend = typeof prefs?.showAllLegend === 'boolean' ? prefs.showAllLegend : false;
const initialModelSort = VALID_MODEL_SORTS.includes(prefs?.modelSort) ? prefs.modelSort : 'tokens';
const initialModelOrder = VALID_MODEL_ORDERS.includes(prefs?.modelOrder) ? prefs.modelOrder : 'desc';
const initialShareScope = hasQueryShareScope
  ? rawQueryShareScope
  : hasQueryUsers
    ? 'custom'
    : isStaleQuotaAcctFallback
      ? 'account:' + rawQueryQAcct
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
const initialChartQuotaOverlay = typeof prefs?.chartQuotaOverlay === 'string' && prefs.chartQuotaOverlay && prefs.chartQuotaOverlay !== 'auto' ? prefs.chartQuotaOverlay : '';
const initialDevicesUser = typeof prefs?.devicesUser === 'string' && prefs.devicesUser ? prefs.devicesUser : 'all';
const initialShareHiddenUsers = Array.isArray(prefs?.shareHiddenUsers)
  ? new Set(prefs.shareHiddenUsers.filter((s) => typeof s === 'string' && s))
  : new Set();

const state = {
  lang: language,
  theme: savedTheme === 'light' ? 'light' : 'dark',
  user: initialUser,
  device: initialDevice,
  devicesUser: initialDevicesUser,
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
  overviewChartGroup: initialOverviewChartGroup,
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
  shareChartPlot: { left: 50, width: 1, top: 16, bandTop: 6 },
  shareChartVbWidth: 700
};
lastTab = state.tab;
lastUserForControls = state.user;

function legendContextKey() {
  if (state.user === 'all') {
    return state.overviewChartGroup === 'account'
      ? `overview:account:${state.provider}`
      : `overview:${state.provider}`;
  }
  return `user:${state.user}:${state.chartGroup}:${state.provider}`;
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
    devicesUser: state.devicesUser,
    period: state.period,
    heatView: state.heatView,
    year: state.year,
    color: state.color,
    metric: state.metric,
    average: state.average,
    newest: state.newest,
    chartGroup: state.chartGroup,
    overviewChartGroup: state.overviewChartGroup,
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
    hiddenSeriesByKey: state.hiddenSeriesByKey
  };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(payload));
  } catch {}
}

const HISTORY_STATE_VERSION = 1;
let isHandlingPopState = false;

function buildHistoryState() {
  return {
    v: HISTORY_STATE_VERSION,
    user: state.user,
    device: state.device,
    tab: state.tab,
    period: state.period,
    chartGroup: state.chartGroup,
    overviewChartGroup: state.overviewChartGroup,
    provider: state.provider,
    shareScope: state.shareScope,
    shareMonth: state.shareMonth,
    shareClient: state.shareClient,
    shareSelectedUsers: [...state.shareSelectedUsers].sort(),
    shareUsersSaved: Boolean(state.shareUsersSaved)
  };
}

function sameHistoryState(a, b) {
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (a.v !== HISTORY_STATE_VERSION || b.v !== HISTORY_STATE_VERSION) return false;
  if (
    a.user !== b.user
    || a.device !== b.device
    || a.tab !== b.tab
    || a.period !== b.period
    || a.chartGroup !== b.chartGroup
    || a.overviewChartGroup !== b.overviewChartGroup
    || a.provider !== b.provider
    || a.shareScope !== b.shareScope
    || a.shareMonth !== b.shareMonth
    || a.shareClient !== b.shareClient
    || Boolean(a.shareUsersSaved) !== Boolean(b.shareUsersSaved)
  ) {
    return false;
  }
  const au = Array.isArray(a.shareSelectedUsers) ? a.shareSelectedUsers : [];
  const bu = Array.isArray(b.shareSelectedUsers) ? b.shareSelectedUsers : [];
  if (au.length !== bu.length) return false;
  for (let i = 0; i < au.length; i++) {
    if (au[i] !== bu[i]) return false;
  }
  return true;
}

function restoreStateFromUrlParams(searchStr) {
  const params = new URLSearchParams(searchStr || '');
  const qUser = (params.get('user') || '').trim();
  const qTab = (params.get('tab') || '').trim();
  const qDevice = (params.get('device') || '').trim();
  const qPeriod = (params.get('period') || '').trim();
  const qGroup = (params.get('group') || '').trim();
  const qScope = (params.get('shareScope') || '').trim();
  const qMonth = (params.get('month') || '').trim();
  const qClients = (params.get('clients') || '').trim();
  const qUsers = (params.get('users') || '').split(',').map((s) => s.trim()).filter(Boolean);

  const user = qUser || 'all';
  let tab = VALID_TABS.includes(qTab) ? qTab : 'usage';
  if (user !== 'all' && tab === 'share') tab = 'usage';
  const device = tab === 'share' ? 'all' : (qDevice || 'all');
  const period = VALID_PERIODS.includes(qPeriod) ? qPeriod : '30d';
  const chartGroup = (user !== 'all' && VALID_CHART_GROUPS.includes(qGroup)) ? qGroup : 'model';
  const overviewChartGroup = (user === 'all' && VALID_OVERVIEW_CHART_GROUPS.includes(qGroup)) ? qGroup : 'user';
  const shareScope = qScope || (qUsers.length > 0 ? 'custom' : '');
  const shareMonth = /^\d{4}-\d{2}$/.test(qMonth) ? qMonth : '';
  const shareClient = qClients || 'all';
  return {
    user,
    device,
    tab,
    period,
    chartGroup,
    overviewChartGroup,
    provider: 'all',
    shareScope,
    shareMonth,
    shareClient,
    shareSelectedUsers: qUsers,
    shareUsersSaved: qUsers.length > 0
  };
}

function syncUrl({ push = false } = {}) {
  if (isHandlingPopState) push = false;
  const url = new URL(location.href);
  const isShareMode = state.tab === 'share' && state.user === 'all';
  if (state.user === 'all') url.searchParams.delete('user');
  else url.searchParams.set('user', state.user);

  if (state.device === 'all' || isShareMode) url.searchParams.delete('device');
  else url.searchParams.set('device', state.device);

  if (state.tab === 'usage') url.searchParams.delete('tab');
  else url.searchParams.set('tab', state.tab);

  if (isShareMode) {
    url.searchParams.delete('period');
    url.searchParams.delete('group');

    if (state.shareScope) url.searchParams.set('shareScope', state.shareScope);
    else url.searchParams.delete('shareScope');

    if (state.shareMonth) url.searchParams.set('month', state.shareMonth);
    else url.searchParams.delete('month');

    const isAcctMode = state.shareScope.startsWith('account:')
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

    if (state.period && state.period !== '30d') url.searchParams.set('period', state.period);
    else url.searchParams.delete('period');

    const activeGroup = state.user === 'all' ? state.overviewChartGroup : state.chartGroup;
    const defaultGroup = state.user === 'all' ? 'user' : 'model';
    if (state.tab === 'usage' && activeGroup && activeGroup !== defaultGroup) {
      url.searchParams.set('group', activeGroup);
    } else {
      url.searchParams.delete('group');
    }
  }

  url.searchParams.delete('qprov');
  url.searchParams.delete('qkind');
  url.searchParams.delete('qacct');
  url.searchParams.delete('qpool');

  const nextSearch = url.search.replace(/%3A/gi, ':').replace(/%2C/gi, ',');
  const nextHref = url.pathname + nextSearch + url.hash;
  const curHref = location.pathname + location.search + location.hash;
  const nextState = buildHistoryState();
  const curState = history.state;
  const hasValidState = Boolean(curState && curState.v === HISTORY_STATE_VERSION);
  if (hasValidState && nextHref === curHref && sameHistoryState(curState, nextState)) return;
  if (push) history.pushState(nextState, '', nextHref);
  else history.replaceState(nextState, '', nextHref);
}

function syncFormInputsFromState() {
  if ($('heat-color')) $('heat-color').value = state.color;
  if ($('chart-display')) $('chart-display').value = state.average ? 'average' : 'daily';
  syncChartGroupControl();
  if ($('newest-first')) $('newest-first').checked = state.newest;
  if ($('share-show-cycles')) $('share-show-cycles').checked = state.shareShowCycles;
  const overlayEl = $('chart-quota-overlay');
  if (overlayEl && [...overlayEl.options].some((o) => o.value === state.chartQuotaOverlay)) {
    overlayEl.value = state.chartQuotaOverlay;
  }
  syncAllCustomSelects();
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
  lastDevicesUserSelectKey = '';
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
      const dev = { ...user.devices[j], owner: user.name, ownerId: user.id };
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
function accountProvider(acctOrId) {
  if (!acctOrId) return 'antigravity';
  if (typeof acctOrId === 'object') {
    if (acctOrId.provider === 'codex' || acctOrId.pr === 'codex') return 'codex';
    if (acctOrId.provider === 'antigravity' || acctOrId.pr === 'antigravity') return 'antigravity';
    return accountProvider(acctOrId.id || acctOrId.a || '');
  }
  const id = String(acctOrId);
  const acct = accountById.get(id);
  if (acct?.provider === 'codex') return 'codex';
  if (acct?.provider === 'antigravity') return 'antigravity';
  const qMeta = quotaAccountById.get(id);
  if (qMeta?.provider === 'codex') return 'codex';
  if (qMeta?.provider === 'antigravity') return 'antigravity';
  return id.startsWith('codex_') ? 'codex' : 'antigravity';
}

function quotaProviderSortRank(provider) {
  if (provider === 'antigravity') return 0;
  if (provider === 'codex') return 1;
  return 2;
}

function accountSortRank(id) {
  if (id === 'unattributed') return 3;
  return quotaProviderSortRank(accountProvider(id));
}

function compareAccountEntries(a, b) {
  const rankDiff = accountSortRank(a[0]) - accountSortRank(b[0]);
  if (rankDiff !== 0) return rankDiff;
  const valDiff = b[1] - a[1];
  if (valDiff !== 0) return valDiff;
  return accountAlias(a[0]).localeCompare(accountAlias(b[0]), undefined, { numeric: true, sensitivity: 'base' })
    || a[0].localeCompare(b[0]);
}

function aliasHasProviderTag(alias, provTag) {
  const a = String(alias || '').trim();
  const p = String(provTag || '').trim();
  if (!a || !p) return false;
  const escP = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escP}(?:\\s|·|$)`, 'i').test(a) || new RegExp(`(?:\\s|·)${escP}$`, 'i').test(a);
}

function formatAccountWithProvider(alias, provider) {
  const cleanAlias = String(alias || '').trim();
  const provTag = quotaProviderBadge(provider);
  if (!cleanAlias) return provTag;
  if (!provTag || aliasHasProviderTag(cleanAlias, provTag)) return cleanAlias;
  return `${cleanAlias} · ${provTag}`;
}

function normalizePlanTag(plan, provider = '') {
  const raw = String(plan || '').trim();
  if (!raw) return '';
  const isCodex = String(provider || '').trim().toLowerCase() === 'codex';
  const rawLower = raw.toLowerCase();

  if (!isCodex) {
    if (rawLower === 'g1-ultra-lite-tier' || rawLower === 'g1_ultra_lite_tier') return 'Ultra x5';
    if (rawLower === 'g1-ultra-tier' || rawLower === 'g1_ultra_tier') return 'Ultra x20';
    if (rawLower === 'g1-pro-tier' || rawLower === 'g1_pro_tier') return 'Pro';
    if (rawLower === 'g1-plus-tier' || rawLower === 'g1_plus_tier') return 'Plus';
    if (rawLower === 'g1-free-tier' || rawLower === 'g1_free_tier') return 'Free';
  }

  const cleaned = raw
    .replace(/^Google\s+AI\s+/i, '')
    .replace(/^ChatGPT\s+/i, '')
    .replace(/^OpenAI\s+/i, '')
    .replace(/[()]/g, ' ')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  const lower = cleaned.toLowerCase();

  if (isCodex) {
    if (lower === 'pro lite' || lower === 'prolite' || lower === 'pro x5' || lower === 'pro 5x' || lower === 'prox5' || lower === 'pro5x') return 'Pro x5';
    if (lower === 'pro' || lower === 'pro x10' || lower === 'pro 10x' || lower === 'prox10' || lower === 'pro10x') return 'Pro x10';
    if (lower === 'pro max' || lower === 'promax' || lower === 'pro x25' || lower === 'pro 25x' || lower === 'prox25' || lower === 'pro25x') return 'Pro x25';
    if (lower === 'plus') return 'Plus';
    if (lower === 'team') return 'Team';
    if (lower === 'free') return 'Free';
    if (lower === 'enterprise') return 'Enterprise';
    if (lower === 'edu') return 'Edu';
    if (lower === 'go') return 'Go';
    return cleaned;
  }

  if (lower === 'ultra 5x' || lower === 'ultra x5' || lower === 'ultra lite' || lower === 'ultralite' || lower === 'ultra5x' || lower === 'ultrax5') return 'Ultra x5';
  if (lower === 'ultra 20x' || lower === 'ultra x20' || lower === 'ultra20x' || lower === 'ultrax20') return 'Ultra x20';
  if (lower === 'ultra') return 'Ultra';
  if (lower === 'pro') return 'Pro';
  if (lower === 'pro lite' || lower === 'prolite') return 'Pro Lite';
  if (lower === 'pro max' || lower === 'promax') return 'Pro Max';
  if (lower === 'plus') return 'Plus';
  if (lower === 'team') return 'Team';
  if (lower === 'free') return 'Free';
  if (lower === 'enterprise') return 'Enterprise';
  if (lower === 'edu') return 'Edu';
  if (lower === 'go') return 'Go';
  return cleaned;
}

function pickBestRawPlan(plans, provider = '') {
  let bestRaw = '';
  let bestNorm = '';
  for (const candidate of plans) {
    const raw = String(candidate || '').trim();
    if (!raw) continue;
    const norm = normalizePlanTag(raw, provider);
    if (!norm) continue;
    if (!bestRaw) {
      bestRaw = raw;
      bestNorm = norm;
      if (bestNorm !== 'Ultra') break;
    } else if (bestNorm === 'Ultra' && (norm === 'Ultra x5' || norm === 'Ultra x20')) {
      bestRaw = raw;
      bestNorm = norm;
      break;
    }
  }
  return bestRaw;
}

function accountPlanTag(acctOrId) {
  if (!acctOrId || acctOrId === 'unattributed') return '';
  let id = '';
  let objPlan = '';
  let provider = '';
  if (typeof acctOrId === 'object') {
    id = acctOrId.id || acctOrId.a || '';
    objPlan = acctOrId.plan || '';
    provider = acctOrId.provider || acctOrId.pr || '';
  } else {
    id = String(acctOrId);
  }
  if (!provider) provider = accountProvider(acctOrId);
  const candidates = [];
  if (objPlan) candidates.push(objPlan);
  if (id) {
    const aPlan = accountById.get(id)?.plan;
    if (aPlan) candidates.push(aPlan);
    const qPlan = quotaAccountById.get(id)?.plan;
    if (qPlan) candidates.push(qPlan);
    for (const s of state.data?.quotaWindows?.series || []) {
      if (s?.a === id && s.plan) {
        if (!provider && s.pr) provider = s.pr;
        candidates.push(s.plan);
      }
    }
  }
  const bestRaw = pickBestRawPlan(candidates, provider);
  return normalizePlanTag(bestRaw, provider);
}

function formatAgentPlanBadge(provider, planTag) {
  const prov = quotaProviderBadge(provider);
  const plan = String(planTag || '').trim();
  if (prov && plan) {
    return plan.toLowerCase().startsWith(prov.toLowerCase() + ' ') ? plan : `${prov} ${plan}`;
  }
  return plan || prov || '';
}

function formatAccountTitleWithPlan(alias, provider, planTag) {
  const cleanAlias = String(alias || '').trim();
  const badge = formatAgentPlanBadge(provider, planTag);
  if (!cleanAlias) return badge;
  if (!badge) return cleanAlias;
  if (!planTag && aliasHasProviderTag(cleanAlias, badge)) return cleanAlias;
  return `${cleanAlias} · ${badge}`;
}

function planTierClass(planTag) {
  const lower = String(planTag || '').trim().toLowerCase().replace(/^(?:agy|codex)\s+/, '');
  if (!lower) return 'tier-default';
  if (lower.includes('ultra')) return 'tier-ultra';
  if (lower === 'pro' || lower === 'pro lite' || lower === 'pro max' || lower === 'promax' || lower.startsWith('pro ')) return 'tier-pro';
  if (lower === 'plus' || lower === 'team' || lower === 'enterprise' || lower === 'edu') return 'tier-plus';
  if (lower === 'free') return 'tier-free';
  return 'tier-default';
}

function setPlanBadgeEl(el, planTag) {
  if (!el) return;
  const tag = String(planTag || '').trim();
  el.hidden = !tag;
  el.textContent = tag;
  el.className = tag ? `plan-tag ${planTierClass(tag)}` : 'plan-tag';
}

function accountMatchesProvider(acctId, providerFilter = state.provider) {
  if (!providerFilter || providerFilter === 'all') return true;
  if (acctId === 'unattributed') return providerFilter === 'antigravity';
  return accountProvider(acctId) === providerFilter;
}

const userJumpTitle = (name) => state.lang === 'zh'
  ? `点击查看 ${name} 的个人用量详情`
  : `View ${name}'s usage details`;

const accountAlias = (id) => {
  if (id === 'unattributed') return t('Unattributed');
  return accountById.get(id)?.alias || quotaAccountById.get(id)?.alias || id;
};
const accountDisplayLabel = (id) => {
  if (id === 'unattributed') return t('Unattributed');
  return formatAccountWithProvider(accountAlias(id), accountProvider(id));
};
const accountTooltipTitle = (id) => {
  if (id === 'unattributed') return t('Unattributed');
  return formatAccountTitleWithPlan(accountAlias(id), accountProvider(id), accountPlanTag(id));
};
const accountColor = (id) => {
  if (id === 'unattributed') return '#737e90';
  if (accountIndexById.has(id)) return USER_COLORS[accountIndexById.get(id) % USER_COLORS.length];
  return color(id);
};
const userHasAccounts = (userId) => {
  if (!userId || userId === 'all') return false;
  const daily = state.data?.history?.[userId]?.accounts?.daily;
  return Boolean(daily && Object.keys(daily).length > 0);
};
const anyUserHasAccounts = () => (state.data?.users || []).some((u) => userHasAccounts(u.id));
const isOverviewAccountMode = () => state.user === 'all' && state.overviewChartGroup === 'account' && anyUserHasAccounts();
function syncChartGroupControl() {
  const wrap = $('chart-group-wrap');
  const select = $('chart-group');
  if (!wrap || !select) return;
  const isOverview = state.user === 'all';
  const hasAccounts = isOverview ? anyUserHasAccounts() : userHasAccounts(state.user);
  const optUser = $('chart-group-user');
  const optModel = $('chart-group-model');
  const optDevice = $('chart-group-device');
  const optClient = $('chart-group-client');
  const optAccount = $('chart-group-account');
  if (optUser) optUser.hidden = !isOverview;
  if (optModel) optModel.hidden = isOverview;
  if (optDevice) optDevice.hidden = isOverview;
  if (optClient) optClient.hidden = isOverview;
  if (optAccount) {
    optAccount.hidden = !hasAccounts;
    optAccount.textContent = t('Account');
  }
  wrap.hidden = isOverview && !hasAccounts;
  const effectiveVal = isOverview
    ? (hasAccounts && VALID_OVERVIEW_CHART_GROUPS.includes(state.overviewChartGroup) ? state.overviewChartGroup : 'user')
    : (VALID_CHART_GROUPS.includes(state.chartGroup) && (state.chartGroup !== 'account' || hasAccounts) ? state.chartGroup : 'model');
  select.value = effectiveVal;
  select.setAttribute('aria-label', t('Usage grouping'));
  syncCustomSelect(select);
}
const chartLabel = (label) => {
  if (state.user === 'all') return isOverviewAccountMode() ? accountDisplayLabel(label) : (userById.get(label)?.name || label);
  if (state.chartGroup === 'device') return deviceById.get(label)?.name || label;
  if (state.chartGroup === 'account') return accountDisplayLabel(label);
  return LABELS[label] || t(label);
};
const chartColor = (label) => {
  if (state.user === 'all') return isOverviewAccountMode() ? accountColor(label) : userColor(label);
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
  syncCustomSelect($('device-select'));
  if (skipStats) return { sameUsers };
  $('profile-name').textContent = people ? 'Token Usage' : selected[0].name;
  $('profile-avatar').textContent = people ? 'T' : Array.from(selected[0].name)[0].toUpperCase();
  if ($('profile-badge')) $('profile-badge').textContent = t('MULTI-DEVICE');
  setPlanBadgeEl($('profile-plan-badge'), '');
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
  renderProfileQuotaRow();
  return { sameUsers };
}

function applyShareProfile(report) {
  if (!report || state.tab !== 'share' || state.user !== 'all') return;
  $('profile-name').textContent = report.scopeLabel;
  $('profile-avatar').textContent = Array.from(String(report.scopeLabel || 'S').trim())[0]?.toUpperCase() || 'S';
  if ($('profile-badge')) $('profile-badge').textContent = report.badge || t('Monthly share');
  setPlanBadgeEl($('profile-plan-badge'), report.planBadge || report.planTag);
  const baseSubtitle = report.mode === 'accounts'
    ? t(report.provider === 'codex'
      ? 'Shared Codex monthly stats'
      : report.provider === 'antigravity'
        ? 'Shared AGY monthly stats'
        : 'Shared account monthly stats')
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
  renderProfileQuotaRow();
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
  syncCustomSelect($('heat-year'));
  syncCustomSelect($('heat-color'));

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
  const activeDayUsers = state.user === 'all'
    ? users().map((user) => ({ ...user, tokens: row.perUser?.[user.id]?.tokens || 0 })).filter((user) => user.tokens > 0).sort((a, b) => b.tokens - a.tokens)
    : [];
  $('day-users-section').hidden = state.user !== 'all' || activeDayUsers.length === 0;
  $('day-users').innerHTML = activeDayUsers.map((user) => `<div class="breakdown-row"><i class="color-dot" style="background:${userColor(user.id)}"></i><span class="row-name">${esc(user.name)}</span><span class="row-value" title="${exact(user.tokens)}">${compact(user.tokens)}</span></div>`).join('');
  const section = (map, heading) => Object.keys(map).length ? `<div class="breakdown-label">${t(heading)}${heading === 'Models' ? `<span>${t('Cache hit')}</span>` : ''}</div>` + Object.entries(map).filter(([, value]) => value.tokens > 0).sort((a, b) => b[1].tokens - a[1].tokens).slice(0, 6).map(([label, value]) => {
    const rate = cacheText(value.tokens, value.cacheReadTokens || 0, value.outputTokens || 0, isV2 ? (value.unclassifiedTokens ?? 0) : (value.unclassifiedTokens ?? value.tokens));
    return `<div class="breakdown-row"><i class="color-dot" style="background:${color(label)}"></i><span class="row-name" title="${esc(label)}">${esc(LABELS[label] || label)}</span><span class="row-value">${compact(value.tokens)}</span>${heading === 'Models' ? `<span class="cache-rate" title="${esc(rate.title)}">${rate.label}</span>` : ''}</div>`;
  }).join('') : '';
  $('day-breakdown').innerHTML = section(row.perClient, 'Clients') + section(row.perModel, 'Models') || t('No client or model detail was recorded for this day.');
}

function chartData() {
  const key = `${dataVersion}|${state.user}|${state.device}|${state.period}|${state.metric}|${state.average}|${state.newest}|${state.provider}|${state.chartGroup}|${state.overviewChartGroup}|${today()}`;
  if (key === chartDataCacheKey && chartDataCacheVal) return chartDataCacheVal;
  const history = mergeRows(), [start, end] = bounds(), dates = [];
  for (let day = start; day <= end; day = shift(day, 1)) dates.push(day);
  const labels = new Map();
  const overviewAccountMode = isOverviewAccountMode();
  const deviceMode = state.user !== 'all' && state.chartGroup === 'device';
  const clientMode = state.user !== 'all' && state.chartGroup === 'client';
  const accountMode = state.user !== 'all' && state.chartGroup === 'account' && userHasAccounts(state.user);
  const selectedUsers = users();
  const selectedDevices = deviceMode ? selectedUsers.flatMap((user) => user.devices) : [];
  const deviceMaps = deviceMode ? new Map(selectedDevices.map((device) => [device.id, new Map((device.history?.daily || []).map((entry) => [entry.date, entry]))])) : null;
  let overviewAccountMaps = null;
  if (overviewAccountMode) {
    overviewAccountMaps = new Map();
    for (const user of selectedUsers) {
      const uAcctDaily = state.data.history[user.id]?.accounts?.daily;
      if (!uAcctDaily) continue;
      for (const [acctId, list] of Object.entries(uAcctDaily)) {
        if (!accountMatchesProvider(acctId, state.provider)) continue;
        let dateMap = overviewAccountMaps.get(acctId);
        if (!dateMap) {
          dateMap = new Map();
          overviewAccountMaps.set(acctId, dateMap);
        }
        for (const entry of list || []) {
          if (!entry?.date) continue;
          let acc = dateMap.get(entry.date);
          if (!acc) {
            acc = { tokens: 0, cost: 0 };
            dateMap.set(entry.date, acc);
          }
          acc.tokens += entry.tokens || 0;
          acc.cost += entry.cost || 0;
        }
      }
    }
  }
  const accountDaily = accountMode ? (state.data.history[state.user]?.accounts?.daily || {}) : null;
  const accountMaps = accountMode
    ? new Map(Object.entries(accountDaily)
      .filter(([acctId]) => accountMatchesProvider(acctId, state.provider))
      .map(([acctId, list]) => [acctId, new Map((list || []).map((entry) => [entry.date, entry]))]))
    : null;
  const isAccountSeries = overviewAccountMode || accountMode;
  const activeAccountLabels = isAccountSeries ? new Set() : null;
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
      if (activeAccountLabels && (tVal > 0 || cVal > 0)) activeAccountLabels.add(label);
    };
    const reconcileAccountGap = () => {
      if (state.provider !== 'all' && state.provider !== 'antigravity' && state.provider !== 'codex') return;
      const target = state.provider === 'all' ? row : row?.perClient?.[state.provider];
      if (!target) return;
      let sumTok = 0, sumCost = 0;
      for (const label of Object.keys(tokensBySeries)) {
        sumTok += tokensBySeries[label] || 0;
        sumCost += costBySeries[label] || 0;
      }
      const remTok = Math.max(0, Math.round((target.tokens || 0) - sumTok));
      const remCost = Math.max(0, (target.cost || 0) - sumCost);
      if (remTok > 0 || remCost >= 0.005) {
        addSeriesPair(
          'unattributed',
          (tokensBySeries.unattributed || 0) + remTok,
          (costBySeries.unattributed || 0) + (remCost >= 1e-6 ? remCost : 0)
        );
      }
    };
    if (overviewAccountMode) {
      for (const [acctId, map] of overviewAccountMaps.entries()) {
        const src = map.get(date);
        addSeriesPair(acctId, src?.tokens || 0, src?.cost || 0);
      }
      reconcileAccountGap();
    } else if (state.user === 'all') {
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
      reconcileAccountGap();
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
  if (isAccountSeries && activeAccountLabels.has('unattributed')) {
    for (const r of rows) {
      if (!Object.hasOwn(r.values, 'unattributed')) {
        r.values.unattributed = 0;
        r.tokensBySeries.unattributed = 0;
        r.costBySeries.unattributed = 0;
      }
    }
  }
  const order = [...labels]
    .filter(([label]) => !activeAccountLabels || activeAccountLabels.has(label))
    .sort(isAccountSeries ? compareAccountEntries : (a, b) => b[1] - a[1])
    .map(([label]) => label);
  const rawTotal = rows.reduce((sum, row) => sum + row.total, 0);
  if (state.average) {
    const sums = Object.create(null);
    rows.forEach((row, index) => {
      const old = rows[index - 30];
      const avg = Object.create(null);
      const denom = Math.min(index + 1, 30);
      for (const label of order) {
        sums[label] = Math.max(0, (sums[label] || 0) + (row.values[label] || 0) - (old?.values[label] || 0));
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
  const offsetY = (svgRect.height - 260 * scale) / 2;
  chartRectCache = {
    left: svgRect.left,
    top: svgRect.top,
    width: svgRect.width,
    height: svgRect.height,
    containerLeft: cRect.left,
    containerWidth: cRect.width,
    svgOffsetX: svgRect.left - cRect.left,
    scale,
    offsetX,
    offsetY
  };
  return chartRectCache;
}

function usageChartLocalCoords(clientX, clientY) {
  const rect = chartRectCache || measureChartRect();
  if (!rect) return null;
  const scale = rect.scale || 1;
  return {
    x: (clientX - rect.left - rect.offsetX) / scale,
    y: (clientY - rect.top - rect.offsetY) / scale
  };
}

function renderChart({ animate = true } = {}) {
  if ($('usage-view').hidden) return;
  const isOverview = state.user === 'all';
  const hasAccounts = isOverview ? anyUserHasAccounts() : userHasAccounts(state.user);
  if (!isOverview && state.chartGroup === 'account' && !hasAccounts) {
    state.chartGroup = 'model';
    restoreHiddenSeriesForContext();
  } else if (isOverview && state.overviewChartGroup === 'account' && !hasAccounts) {
    state.overviewChartGroup = 'user';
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
      top: svgRect.top,
      width: svgRect.width,
      height: svgRect.height,
      containerLeft: cRect.left,
      containerWidth: cRect.width,
      svgOffsetX: svgRect.left - cRect.left,
      scale,
      offsetX: (svgRect.width - width * scale) / 2,
      offsetY: (svgRect.height - 260 * scale) / 2
    };
  } else {
    chartRectCache = null;
  }

  syncChartGroupControl();
  const overviewAccountMode = isOverview && state.overviewChartGroup === 'account' && hasAccounts;
  const anyAccountMode = overviewAccountMode || (!isOverview && state.chartGroup === 'account' && hasAccounts);
  $('chart-provider').closest('.provider-label').hidden = false;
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
  syncUsageQuotaOverlayControl(usageBandSeries);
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
  const bandTop = 4;
  const top = hasBands ? 38 : 16;
  state.chartPlot.top = top;
  state.chartPlot.bandTop = bandTop;
  state.chartPlot.bottom = bottom;

  svgEl.setAttribute('viewBox', `0 0 ${width} 260`);
  const maximum = visibleOrder.length
    ? Math.max(0, ...rows.map((row) => stackedView ? visibleOrder.reduce((sum, label) => sum + valueAt(row, label), 0) : Math.max(0, ...visibleOrder.map((label) => valueAt(row, label))))) * 1.04 || 1
    : 1;
  const chartKey = `${state.user}|${state.device}|${state.period}|${state.metric}|${state.average}|${state.newest}|${state.provider}|${state.chartGroup}|${state.overviewChartGroup}`;
  const shouldAnimate = animate && !reducedMotion() && chartKey !== lastChartKey && visibleTotal > 0;
  lastChartKey = chartKey;
  let svg = `<title>Usage over time</title><defs><clipPath id="chart-clip"><rect class="chart-clip-rect${shouldAnimate ? ' is-animating' : ''}" x="${left}" y="${hasBands ? top : top - 6}" width="${Math.max(1, right - left + 4)}" height="${bottom - (hasBands ? top : top - 6) + 6}"/></clipPath></defs>`;
  if (hasBands) {
    svg += renderQuotaBandsSvg(usageBands, state.usageSelectedCycleKey, bandTop, bottom, state.chartPlot.left, state.chartPlot.width, {
      interactiveKind: 'usage',
      headerBottom: top,
      metric: state.metric
    });
  }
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
  svg += `<line id="chart-cursor" class="chart-cursor" y1="${top}" y2="${bottom}" style="display:none"/>`;
  svgEl.innerHTML = svg;
  svgEl.classList.toggle('has-bands', hasBands);
  svgEl.classList.remove('is-band-hover');
  lastUsageHoveredBandKey = '';
  svgEl.setAttribute('tabindex', '0');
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
  const unsupportedAccountProvider = anyAccountMode && state.provider !== 'all' && state.provider !== 'antigravity' && state.provider !== 'codex';
  const noAccountDataInRange = anyAccountMode && !unsupportedAccountProvider && order.length === 0;
  $('chart-empty').textContent = allHidden
    ? t('All series hidden')
    : unsupportedAccountProvider
      ? t('No account breakdown for this tool.')
      : (noAccountDataInRange || (rawTotal > 0 && visibleTotal === 0))
        ? t('No data yet')
        : t('Waiting for device usage');
  $('chart-empty').hidden = !allHidden && !unsupportedAccountProvider && !noAccountDataInRange && visibleTotal > 0;
  $('range-total-label').textContent = t(state.metric === 'tokens' ? 'Range total tokens' : 'Range total cost');
  animateNumber('range-total', visibleTotal, (v) => state.metric === 'tokens' ? compact(v) : money(v), { key: state.metric, duration: animate ? 380 : 0 });
  $('range-total').title = state.metric === 'tokens' ? exact(visibleTotal) : money(visibleTotal);
  $('chart-start').textContent = dateLabel(rows[0].date); $('chart-end').textContent = dateLabel(rows.at(-1).date);
  const providerPrefix = state.provider === 'all' ? '' : (LABELS[state.provider] || state.provider) + ' · ';
  $('chart-description').textContent = state.user === 'all'
    ? (overviewAccountMode ? providerPrefix + t('Account activity for the selected range.') : providerPrefix + t('User activity for the selected range.'))
    : state.chartGroup === 'account' ? providerPrefix + t('Account activity for the selected range.')
    : state.chartGroup === 'device' ? providerPrefix + t('Device activity for the selected range.')
    : state.chartGroup === 'client' ? (state.provider === 'all' ? t('Tool activity for the selected range.') : (LABELS[state.provider] || state.provider) + ' ' + t('activity for the selected range.'))
    : state.provider === 'all' ? t('Model activity for the selected range, grouped by provider.') : (LABELS[state.provider] || state.provider) + ' ' + t('activity for the selected range.');
  const legendLimit = (state.user === 'all' || state.chartGroup !== 'model') ? 12 : 6;
  const shown = state.showAllLegend ? order : order.slice(0, legendLimit);
  const hasVisible = order.some((label) => !state.hiddenSeries.has(label));
  const hasHidden = order.some((label) => state.hiddenSeries.has(label));
  $('chart-legend').innerHTML = shown.map((label) => {
    const hidden = state.hiddenSeries.has(label);
    const titleAttr = anyAccountMode ? ` title="${esc(accountTooltipTitle(label))}"` : '';
    const isRealAcct = anyAccountMode && label !== 'unattributed';
    const planTag = isRealAcct ? accountPlanTag(label) : '';
    const badgeText = isRealAcct ? formatAgentPlanBadge(accountProvider(label), planTag) : '';
    const rawName = isRealAcct ? accountAlias(label) : chartLabel(label);
    const showBadge = Boolean(badgeText && !(!planTag && aliasHasProviderTag(rawName, badgeText)));
    const planHtml = showBadge
      ? `<span class="share-plan-tag chart-legend-plan ${planTierClass(badgeText)}">${esc(badgeText)}</span>`
      : '';
    return `<button type="button" class="legend-item${hidden ? ' is-hidden' : ''}" data-series="${esc(label)}" aria-pressed="${!hidden}"${titleAttr}><i class="color-dot" style="background:${chartColor(label)}"></i><span class="legend-item-name">${esc(rawName)}</span>${planHtml}</button>`;
  }).join('')
    + (order.length > legendLimit ? `<button type="button" class="legend-more" id="legend-more">${state.showAllLegend ? t('Show less') : '+ ' + (order.length - legendLimit) + ' ' + t('more')}</button>` : '')
    + (order.length > 0 && hasVisible ? `<button type="button" class="legend-action" id="legend-hide-all">${esc(t('Deselect all'))}</button>` : '')
    + (order.length > 0 ? `<button type="button" class="legend-action" id="legend-invert">${esc(t('Invert'))}</button>` : '')
    + (hasHidden ? `<button type="button" class="legend-reset" id="legend-reset">${esc(t('Show all'))}</button>` : '');
  const clientKeys = Object.keys(periodSummary('lifetime').clients);
  const providerSelectKey = `${state.lang}|${clientKeys.join('\0')}`;
  if (providerSelectKey !== lastProviderSelectKey) {
    lastProviderSelectKey = providerSelectKey;
    $('chart-provider').innerHTML = '<option value="all">' + t('All') + '</option>' + clientKeys.map((label) => `<option value="${esc(label)}">${esc(LABELS[label] || label)}</option>`).join('');
  }
  $('chart-provider').value = state.provider;
  syncCustomSelect($('chart-provider'));
  hideChartTooltip();
}

function computeChartTooltipX(cursorX, tipWidth, containerWidth, pointerX = null) {
  const margin = 8;
  const maxX = Math.max(margin, containerWidth - margin - tipWidth);
  const rightRef = pointerX !== null ? Math.max(cursorX, Math.min(cursorX + 14, pointerX)) : cursorX;
  const leftRef = pointerX !== null ? Math.min(cursorX, Math.max(cursorX - 14, pointerX)) : cursorX;
  const preferRight = rightRef + 20;
  const preferLeft = leftRef - tipWidth - 16;
  let x;
  if (preferRight <= maxX) {
    x = preferRight;
  } else if (preferLeft >= margin) {
    x = preferLeft;
  } else {
    const spaceRight = containerWidth - margin - rightRef;
    const spaceLeft = leftRef - margin;
    x = spaceRight >= spaceLeft ? maxX : margin;
  }
  return Math.round(Math.min(Math.max(margin, x), maxX));
}

function inspectChart(index, clientX = null) {
  const row = state.chartRows[index]; if (!row) return;
  if (!state.chartVisibleOrder.length) { hideChartTooltip(); return; }
  const rect = chartRectCache || measureChartRect();
  if (!rect) return;
  lastHoveredIndex = index;
  const position = state.chartPlot.left + index / Math.max(1, state.chartRows.length - 1) * state.chartPlot.width;
  const format = (value) => state.metric === 'tokens' ? compact(value) + ' Tokens' : money(value);
  const tooltip = $('chart-tooltip');
  const wasHidden = tooltip.hidden;
  const isAcctChart = isOverviewAccountMode() || (state.user !== 'all' && state.chartGroup === 'account');
  const visibleSet = state.chartVisibleSet;
  const isAvg = Boolean(state.average && row.average);
  const seriesValues = isAvg ? row.average : row.values;
  const entries = Object.entries(seriesValues)
    .filter(([label, value]) => visibleSet.has(label) && value > 0)
    .sort(isAcctChart ? compareAccountEntries : (a, b) => b[1] - a[1]);
  let visibleTotal = 0;
  for (const [label, value] of Object.entries(seriesValues)) if (visibleSet.has(label)) visibleTotal += value;
  const cycleRow = tooltipCycleRowHtml(state.usageActiveBands, row.date);
  const heading = isAvg ? `${dateLabel(row.date)} · ${t('30d average')}` : dateLabel(row.date);
  const totalLabel = t(isAvg ? '30d average total' : 'Total');
  const rowsHtml = entries.length > 0
    ? `<dl>${entries.map(([label, value]) => {
      const isRealAcct = isAcctChart && label !== 'unattributed';
      const planTag = isRealAcct ? accountPlanTag(label) : '';
      const badgeText = isRealAcct ? formatAgentPlanBadge(accountProvider(label), planTag) : '';
      const rawName = isRealAcct ? accountAlias(label) : chartLabel(label);
      const showBadge = Boolean(badgeText && !(!planTag && aliasHasProviderTag(rawName, badgeText)));
      const planHtml = showBadge ? `<span class="share-plan-tag chart-tooltip-plan ${planTierClass(badgeText)}">${esc(badgeText)}</span>` : '';
      return `<div><dt><i class="color-dot" style="background:${chartColor(label)}"></i><span class="chart-tooltip-name">${esc(rawName)}</span>${planHtml}</dt><dd>${format(value)}</dd></div>`;
    }).join('')}</dl>`
    : '';
  tooltip.innerHTML = `<strong>${esc(heading)}</strong>${cycleRow}<div class="chart-tooltip-total"><span>${esc(totalLabel)}</span><b>${format(visibleTotal)}</b></div>${rowsHtml}`;
  const cursorX = rect.svgOffsetX + rect.offsetX + position * (rect.scale || 1);
  const pointerX = Number.isFinite(clientX) ? clientX - rect.containerLeft : null;
  const tipWidth = Math.min(316, Math.max(0, rect.containerWidth - 16));
  const tipX = computeChartTooltipX(cursorX, tipWidth, rect.containerWidth, pointerX);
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
  pendingChartMove = null;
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
    const uAcctDaily = state.data?.history?.[user.id]?.accounts?.daily;
    if (uAcctDaily && typeof uAcctDaily === 'object') {
      for (const rows of Object.values(uAcctDaily)) {
        for (const row of rows || []) {
          const m = typeof row?.date === 'string' ? row.date.slice(0, 7) : '';
          if (/^\d{4}-\d{2}$/.test(m) && (row.tokens || 0) > 0) months.add(m);
        }
      }
    }
  }
  return [...months].sort().reverse();
}

function activeAccountIdsForMonth(month) {
  const active = new Set();
  if (!month) return active;
  const monthPrefix = month + '-';
  for (const user of state.data?.users || []) {
    for (const dev of user.devices || []) {
      for (const [acctId, rows] of Object.entries(dev.accountHistory || {})) {
        if (acctId === 'unattributed') continue;
        if ((rows || []).some((r) => r.month === month && (r.tokens || 0) > 0)) {
          active.add(acctId);
        }
      }
    }
    const uAcctDaily = state.data?.history?.[user.id]?.accounts?.daily;
    if (uAcctDaily && typeof uAcctDaily === 'object') {
      for (const [acctId, rows] of Object.entries(uAcctDaily)) {
        if (acctId === 'unattributed' || active.has(acctId)) continue;
        if ((rows || []).some((r) => typeof r?.date === 'string' && r.date.startsWith(monthPrefix) && (r.tokens || 0) > 0)) {
          active.add(acctId);
        }
      }
    }
  }
  return active;
}

function latestActiveMonthForAccount(accountId) {
  if (!accountId || accountId === 'unattributed') return '';
  let latest = '';
  for (const user of state.data?.users || []) {
    for (const dev of user.devices || []) {
      for (const row of dev.accountHistory?.[accountId] || []) {
        if (/^\d{4}-\d{2}$/.test(row?.month) && (row.tokens || 0) > 0 && row.month > latest) {
          latest = row.month;
        }
      }
    }
    for (const row of state.data?.history?.[user.id]?.accounts?.daily?.[accountId] || []) {
      const m = typeof row?.date === 'string' ? row.date.slice(0, 7) : '';
      if (/^\d{4}-\d{2}$/.test(m) && (row.tokens || 0) > 0 && m > latest) {
        latest = m;
      }
    }
  }
  return latest;
}

function shareScopeOptions(month) {
  const groups = state.data?.groups || [];
  const allAccounts = (state.data?.accounts || []).filter((a) => a && a.id && a.id !== 'unattributed');
  const activeIds = month ? activeAccountIdsForMonth(month) : null;
  const accounts = activeIds ? allAccounts.filter((a) => activeIds.has(a.id)) : allAccounts;
  const validValues = new Set(['all', 'custom']);
  for (const g of groups) validValues.add('group:' + g.id);
  for (const a of accounts) validValues.add('account:' + a.id);
  return { groups, accounts, validValues };
}

function resolveDefaultShareScope(month, { firstInit = false } = {}) {
  const { groups, accounts, validValues } = shareScopeOptions(month);
  if (state.shareScope && validValues.has(state.shareScope)) return state.shareScope;
  if (firstInit && hasQueryShareScope && state.shareScope === rawQueryShareScope && state.shareScope.startsWith('account:')) {
    const reqAcctId = state.shareScope.slice(8);
    if (reqAcctId && reqAcctId !== 'unattributed' && (state.data?.accounts || []).some((a) => a?.id === reqAcctId)) {
      return state.shareScope;
    }
  }
  const wasInactiveAccount = Boolean(state.shareScope && state.shareScope.startsWith('account:'));
  if (!wasInactiveAccount && groups.length > 0) return 'group:' + groups[0].id;
  // Prefer a shared account used by more than 1 user in the selected month (or all-time if month not given)
  const acctUsers = new Map();
  const monthPrefix = month ? month + '-' : '';
  const markAcctUser = (acctId, userId) => {
    if (!acctId || acctId === 'unattributed') return;
    let users = acctUsers.get(acctId);
    if (!users) {
      users = new Set();
      acctUsers.set(acctId, users);
    }
    users.add(userId);
  };
  for (const user of state.data?.users || []) {
    for (const dev of user.devices || []) {
      for (const [acctId, rows] of Object.entries(dev.accountHistory || {})) {
        if (acctId === 'unattributed') continue;
        if (month) {
          if ((rows || []).some((r) => r.month === month && (r.tokens || 0) > 0)) {
            markAcctUser(acctId, user.id);
          }
        } else if ((rows || []).some((r) => (r.tokens || 0) > 0)) {
          markAcctUser(acctId, user.id);
        }
      }
    }
    const uAcctDaily = state.data?.history?.[user.id]?.accounts?.daily;
    if (uAcctDaily && typeof uAcctDaily === 'object') {
      for (const [acctId, rows] of Object.entries(uAcctDaily)) {
        if (acctId === 'unattributed' || acctUsers.get(acctId)?.has(user.id)) continue;
        if (month) {
          if ((rows || []).some((r) => typeof r?.date === 'string' && r.date.startsWith(monthPrefix) && (r.tokens || 0) > 0)) {
            markAcctUser(acctId, user.id);
          }
        } else if ((rows || []).some((r) => (r.tokens || 0) > 0)) {
          markAcctUser(acctId, user.id);
        }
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
  let accountProviderVal = '';
  let planTag = '';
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
        const provSet = new Set(accountIds.map((id) => accountProvider(id)));
        accountProviderVal = provSet.size === 1 ? [...provSet][0] : 'mixed';
        const nonEmptyPlans = new Set(accountIds.map((id) => accountPlanTag(id)).filter(Boolean));
        planTag = nonEmptyPlans.size === 1 ? [...nonEmptyPlans][0] : '';
        badge = accountProviderVal === 'codex'
          ? t('Shared Codex')
          : accountProviderVal === 'antigravity'
            ? t('Shared AGY')
            : t('Shared accounts');
      } else {
        mode = 'users';
        userIds = group.users || [];
        badge = t('Preset group');
      }
    }
  } else if (scope.startsWith('account:')) {
    const acctId = scope.slice(8);
    const acct = accountById.get(acctId);
    mode = 'accounts';
    accountIds = [acctId];
    scopeLabel = acct?.alias || quotaAccountById.get(acctId)?.alias || acctId;
    accountProviderVal = accountProvider(acct || acctId);
    planTag = accountPlanTag(acct || acctId);
    badge = t(accountProviderVal === 'codex' ? 'Codex account' : 'AGY account');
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
            let populatedModelsFromAcct = false;
            if (matchedClientKeys.length === 1 && (matchedClientKeys[0] === 'antigravity' || matchedClientKeys[0] === 'codex') && dev.accountHistory) {
              const wantProv = matchedClientKeys[0];
              for (const [acctId, rows] of Object.entries(dev.accountHistory)) {
                if (accountProvider(acctId) !== wantProv) continue;
                const aRow = (rows || []).find((r) => r.month === month);
                if (!aRow) continue;
                for (const [m, stats] of Object.entries(aRow.perModel || {})) {
                  entry.models[m] = (entry.models[m] || 0) + (stats?.tokens || 0);
                  populatedModelsFromAcct = true;
                }
              }
            }
            if (!populatedModelsFromAcct && dTokens > 0 && row.tokens > 0 && dTokens >= row.tokens * 0.99) {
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

  const hasAgyAccount = mode === 'accounts' && accountIds.some((id) => accountProvider(id) === 'antigravity');
  let unattributedSummary = null;
  if (hasAgyAccount) {
    let unattrTotalTokens = 0;
    let unattrTotalCost = 0;
    const unattrUsers = [];
    const unattrDailyByDate = new Map();
    const userMap = new Map((state.data.users || []).map((u) => [u.id, u]));
    for (const member of members) {
      const user = userMap.get(member.id);
      if (!user) continue;
      let uTokens = 0;
      let uCost = 0;
      for (const dev of user.devices || []) {
        const row = (dev.accountHistory?.unattributed || []).find((r) => r.month === month);
        if (!row) continue;
        uTokens += row.tokens || 0;
        uCost += row.cost || 0;
      }
      const dailyRowsUnattr = state.data.history?.[user.id]?.accounts?.daily?.unattributed || [];
      let dailyTokSum = 0;
      let dailyCostSum = 0;
      for (const dRow of dailyRowsUnattr) {
        if (typeof dRow?.date !== 'string' || !dRow.date.startsWith(monthPrefix)) continue;
        const tok = dRow.tokens || 0;
        const cost = dRow.cost || 0;
        if (!(tok > 0 || cost > 0)) continue;
        dailyTokSum += tok;
        dailyCostSum += cost;
        let bucket = unattrDailyByDate.get(dRow.date);
        if (!bucket) {
          bucket = { tokens: 0, cost: 0, byUser: Object.create(null) };
          unattrDailyByDate.set(dRow.date, bucket);
        }
        bucket.tokens += tok;
        bucket.cost += cost;
        const prevUser = bucket.byUser[user.id];
        if (prevUser) {
          prevUser.tokens += tok;
          prevUser.cost += cost;
        } else {
          bucket.byUser[user.id] = { tokens: tok, cost };
        }
      }
      if (uTokens <= 0 && dailyTokSum > 0) {
        uTokens = dailyTokSum;
        uCost = dailyCostSum;
      }
      if (uTokens > 0) {
        unattrTotalTokens += uTokens;
        unattrTotalCost += uCost;
        unattrUsers.push({ id: user.id, name: user.name, tokens: uTokens, costUsd: uCost });
      }
    }
    unattrUsers.sort((a, b) => (b.tokens - a.tokens) || (b.costUsd - a.costUsd) || a.name.localeCompare(b.name));
    unattributedSummary = {
      tokens: unattrTotalTokens,
      costUsd: unattrTotalCost,
      users: unattrUsers,
      dailyByDate: unattrDailyByDate
    };
  }

  const singleProviderForBadge = accountProviderVal && accountProviderVal !== 'mixed' ? accountProviderVal : '';
  const planBadge = planTag ? formatAgentPlanBadge(singleProviderForBadge, planTag) : '';

  return {
    mode, scopeLabel, badge, provider: accountProviderVal, planTag, planBadge, month, clientFilter,
    totalTokens, totalCostUsd, memberCount: members.length, deviceCount, members,
    dailyRows, elapsedDays, activeDays, dailyAvgTokens, dailyAvgCost, peakTokenDay, peakCostDay,
    unattributedSummary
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

function shareGroupMeta(group, nowSec = Math.floor(Date.now() / 1000)) {
  if (!group || group.mode !== 'accounts') {
    return { acctIds: [], provider: '', planTag: '', planBadge: '', singleLive: null };
  }
  const acctIds = [...new Set((group.accounts || []).filter((id) => id && id !== 'unattributed'))];
  const provSet = new Set(acctIds.map((id) => accountProvider(id)).filter(Boolean));
  const provider = provSet.size === 1 ? [...provSet][0] : '';
  const nonEmptyPlans = new Set(acctIds.map((id) => accountPlanTag(id)).filter(Boolean));
  const planTag = nonEmptyPlans.size === 1 ? [...nonEmptyPlans][0] : '';
  const planBadge = formatAgentPlanBadge(provider, planTag);
  const liveAccts = [];
  for (const id of acctIds) {
    const badge = primaryLiveQuotaBadge(id, nowSec);
    if (badge) {
      liveAccts.push({ id, alias: accountAlias(id), provider: accountProvider(id), badge });
    }
  }
  const singleLive = liveAccts.length === 1 ? liveAccts[0] : null;
  return { acctIds, provider, planTag, planBadge, singleLive };
}

function renderShareScopePills(groups, accounts, nowSec = Math.floor(Date.now() / 1000)) {
  const pillsEl = $('share-scope-pills');
  if (!pillsEl) return;
  const agyAccounts = [];
  const codexAccounts = [];
  for (const a of accounts) {
    if (accountProvider(a) === 'codex') codexAccounts.push(a);
    else agyAccounts.push(a);
  }
  const renderAccountPill = (a) => {
    const val = 'account:' + a.id;
    const active = state.shareScope === val;
    const prov = accountProvider(a);
    const planTag = accountPlanTag(a);
    const badgeText = formatAgentPlanBadge(prov, planTag);
    const showBadge = Boolean(badgeText && !(!planTag && aliasHasProviderTag(a.alias, badgeText)));
    const planHtml = showBadge
      ? `<span class="share-plan-tag ${planTierClass(badgeText)}">${esc(badgeText)}</span>`
      : '';
    const liveBadge = primaryLiveQuotaBadge(a.id, nowSec);
    const remText = liveBadge
      ? ((state.lang === 'zh'
        ? `剩 ${formatQuotaPct(liveBadge.remPct)}`
        : `${formatQuotaPct(liveBadge.remPct)} left`)
        + (liveBadge.isStale ? ` ${liveBadge.staleShortTag}` : ''))
      : '';
    const remHtml = liveBadge
      ? `<span class="share-quota-rem quota-tone-${liveBadge.tone}${liveBadge.isStale ? ' is-stale' : ''}">${esc(remText)}</span>`
      : '';
    const titleParts = [formatAccountTitleWithPlan(a.alias, prov, planTag)];
    if (liveBadge) {
      titleParts.push(state.lang === 'zh'
        ? `${liveBadge.kind} ${t('Remaining')} ${liveBadge.remPct.toFixed(1)}% / ${t('Used')} ${liveBadge.pct.toFixed(1)}% (${liveBadge.countdownStr}后重置)`
        : `${liveBadge.kind} ${liveBadge.remPct.toFixed(1)}% ${t('Remaining').toLowerCase()} / ${t('Used')} ${liveBadge.pct.toFixed(1)}% (resets in ${liveBadge.countdownStr})`);
      if (liveBadge.observedSec > 0) {
        titleParts.push(formatQuotaObservedText(liveBadge.obsIso, liveBadge.obsAgeStr));
      }
      if (liveBadge.isStale) {
        titleParts.push(t('Stale quota reading; usage may have changed since observation'));
      }
    }
    const titleText = titleParts.filter(Boolean).join(' · ');
    return `<button type="button" class="share-scope-pill${active ? ' active' : ''}" data-share-scope="${esc(val)}" aria-pressed="${active}" title="${esc(titleText)}"><span class="share-scope-pill-name">${esc(a.alias)}</span>${planHtml}${remHtml}</button>`;
  };

  const rows = [];
  if (agyAccounts.length > 0) {
    rows.push(`<div class="share-scope-group" data-scope-group="antigravity">`
      + `<span class="share-scope-group-label"><span class="share-scope-group-name">AGY</span><span class="share-scope-group-count">${agyAccounts.length}</span></span>`
      + `<div class="share-scope-group-pills">${agyAccounts.map(renderAccountPill).join('')}</div>`
      + `</div>`);
  }
  if (codexAccounts.length > 0) {
    rows.push(`<div class="share-scope-group" data-scope-group="codex">`
      + `<span class="share-scope-group-label"><span class="share-scope-group-name">Codex</span><span class="share-scope-group-count">${codexAccounts.length}</span></span>`
      + `<div class="share-scope-group-pills">${codexAccounts.map(renderAccountPill).join('')}</div>`
      + `</div>`);
  }

  const otherPills = [];
  for (const g of groups) {
    const val = 'group:' + g.id;
    const active = state.shareScope === val;
    const gMeta = shareGroupMeta(g, nowSec);
    const planHtml = gMeta.planBadge
      ? `<span class="share-plan-tag ${planTierClass(gMeta.planBadge)}">${esc(gMeta.planBadge)}</span>`
      : '';
    const liveBadge = gMeta.singleLive?.badge || null;
    const remText = liveBadge
      ? ((state.lang === 'zh'
        ? `剩 ${formatQuotaPct(liveBadge.remPct)}`
        : `${formatQuotaPct(liveBadge.remPct)} left`)
        + (liveBadge.isStale ? ` ${liveBadge.staleShortTag}` : ''))
      : '';
    const remHtml = liveBadge
      ? `<span class="share-quota-rem quota-tone-${liveBadge.tone}${liveBadge.isStale ? ' is-stale' : ''}">${esc(remText)}</span>`
      : '';
    const titleParts = [g.name];
    if (gMeta.acctIds.length > 0) {
      titleParts.push(gMeta.acctIds.map((id) => accountAlias(id)).join(' + '));
    }
    if (gMeta.planBadge) titleParts.push(gMeta.planBadge);
    if (gMeta.singleLive) {
      const b = gMeta.singleLive.badge;
      const srcPrefix = gMeta.acctIds.length > 1 ? `${gMeta.singleLive.alias} ` : '';
      titleParts.push(state.lang === 'zh'
        ? `${srcPrefix}${b.kind} ${t('Remaining')} ${b.remPct.toFixed(1)}% / ${t('Used')} ${b.pct.toFixed(1)}% (${b.countdownStr}后重置)`
        : `${srcPrefix}${b.kind} ${b.remPct.toFixed(1)}% ${t('Remaining').toLowerCase()} / ${t('Used')} ${b.pct.toFixed(1)}% (resets in ${b.countdownStr})`);
      if (b.observedSec > 0) {
        titleParts.push(formatQuotaObservedText(b.obsIso, b.obsAgeStr));
      }
      if (b.isStale) {
        titleParts.push(t('Stale quota reading; usage may have changed since observation'));
      }
    }
    const titleAttr = titleParts.length > 1 ? ` title="${esc(titleParts.join(' · '))}"` : '';
    otherPills.push(`<button type="button" class="share-scope-pill${active ? ' active' : ''}" data-share-scope="${esc(val)}" aria-pressed="${active}"${titleAttr}><span class="share-scope-tag">${esc(t('Group'))}</span><span class="share-scope-pill-name">${esc(g.name)}</span>${planHtml}${remHtml}</button>`);
  }
  const customActive = state.shareScope === 'custom';
  otherPills.push(`<button type="button" class="share-scope-pill${customActive ? ' active' : ''}" data-share-scope="custom" aria-pressed="${customActive}"><span class="share-scope-pill-name">${esc(t('Custom selection'))}</span></button>`);
  const allActive = state.shareScope === 'all';
  otherPills.push(`<button type="button" class="share-scope-pill${allActive ? ' active' : ''}" data-share-scope="all" aria-pressed="${allActive}"><span class="share-scope-pill-name">${esc(t('All members'))}</span></button>`);

  const hasAccountRows = agyAccounts.length > 0 || codexAccounts.length > 0;
  if (hasAccountRows) {
    rows.push(`<div class="share-scope-group" data-scope-group="other">`
      + `<span class="share-scope-group-label"><span class="share-scope-group-name">${esc(t('Other'))}</span></span>`
      + `<div class="share-scope-group-pills">${otherPills.join('')}</div>`
      + `</div>`);
  } else {
    rows.push(`<div class="share-scope-group is-flat" data-scope-group="other">`
      + `<div class="share-scope-group-pills">${otherPills.join('')}</div>`
      + `</div>`);
  }

  pillsEl.innerHTML = rows.join('');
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
    const topMetricTip = `${top.name}: ${isCost ? money(top.costUsd) : exact(top.tokens) + ' tokens'} (${pct})`;
    const topNameHtml = top.id && userById.has(top.id)
      ? `<button type="button" class="user-jump-link share-top-member-name" data-user="${esc(top.id)}" title="${esc(userJumpTitle(top.name) + ' · ' + topMetricTip)}">${esc(top.name)}</button>`
      : `<span class="share-top-member-name">${esc(top.name)}</span>`;
    topEl.innerHTML = `<span class="share-top-member-val"><i class="color-dot" style="background:${top.color}"></i>${topNameHtml}<span class="share-stat-sub">${pct}</span></span>`;
    topEl.title = topMetricTip;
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

function computeShareCycleSlice(report, band) {
  if (!report || !band) return null;
  const tz = timezone();
  const byMember = new Map();
  for (const m of report.members || []) {
    byMember.set(m.id, { ...m, tokens: 0, costUsd: 0 });
  }
  let totalTokens = 0;
  let totalCostUsd = 0;
  let firstDate = '';
  let lastDate = '';
  let dayCount = 0;
  for (const dRow of report.dailyRows || []) {
    if (!dRow?.date) continue;
    const ds = dayStartSecInTz(dRow.date, tz);
    const de = dayStartSecInTz(shift(dRow.date, 1), tz);
    const mid = (ds + de) / 2;
    if (mid < band.startSec || mid >= band.resetSec) continue;
    dayCount++;
    if (!firstDate || dRow.date < firstDate) firstDate = dRow.date;
    if (!lastDate || dRow.date > lastDate) lastDate = dRow.date;
    for (const [uid, entry] of byMember.entries()) {
      const tok = dRow.tokens?.[uid] || 0;
      const cost = dRow.cost?.[uid] || 0;
      if (tok > 0 || cost > 0) {
        entry.tokens += tok;
        entry.costUsd += cost;
        totalTokens += tok;
        totalCostUsd += cost;
      }
    }
  }
  const members = [...byMember.values()].filter((m) => m.tokens > 0 || m.costUsd > 0);
  return { totalTokens, totalCostUsd, members, dayCount, firstDate, lastDate };
}

function renderShareDonut(report, { animate = true } = {}) {
  const isCost = state.shareMetric === 'cost';
  const selBand = state.shareSelectedCycleKey
    ? (state.shareActiveBands || []).find((b) => b.cycleKey === state.shareSelectedCycleKey) || null
    : null;
  const slice = selBand ? computeShareCycleSlice(report, selBand) : null;
  const sourceTotal = slice
    ? (isCost ? slice.totalCostUsd : slice.totalTokens)
    : (isCost ? report.totalCostUsd : report.totalTokens);
  const sourceMembers = slice ? slice.members : report.members;
  const ranked = sourceMembers
    .filter((m) => m.tokens > 0 || (isCost && m.costUsd > 0))
    .sort((a, b) => (isCost ? (b.costUsd - a.costUsd) : (b.tokens - a.tokens)) || (b.tokens - a.tokens) || a.name.localeCompare(b.name));
  const total = sourceTotal;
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
    const donutKey = `${state.shareScope}|${report.month}|${state.shareClient}|${state.shareMetric}|${selBand ? selBand.cycleKey : 'month'}|${total}`;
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
  const metaEl = $('share-donut-meta');
  if (metaEl) {
    if (selBand && slice) {
      const fmtMd = (d) => d ? d.slice(5).replace('-', '/') : '';
      const clampedRange = slice.firstDate && slice.lastDate
        ? (slice.firstDate === slice.lastDate ? fmtMd(slice.firstDate) : `${fmtMd(slice.firstDate)}–${fmtMd(slice.lastDate)}`)
        : '';
      const cycleTip = state.lang === 'zh'
        ? `重置周期 ${selBand.rangeLabel}（${clampedRange ? `月内 ${clampedRange} · ${slice.dayCount}天` : '月内 0 天'} · ${t('Reset at')} ${selBand.resetLabel}）`
        : `Reset cycle ${selBand.rangeLabel} (${clampedRange ? `in month ${clampedRange} · ${slice.dayCount}d` : '0 days in month'} · ${t('Reset at')} ${selBand.resetLabel})`;
      metaEl.classList.add('is-cycle-active');
      metaEl.removeAttribute('title');
      metaEl.innerHTML = `<span class="share-donut-cycle-pill" title="${esc(cycleTip)}">${esc(selBand.rangeLabel)}</span>`
        + `<button type="button" class="share-donut-cycle-reset" data-share-cycle="" title="${esc(t('Reset to full month'))}">${esc(t('Show full month'))}</button>`;
    } else {
      metaEl.classList.add('is-cycle-active');
      metaEl.innerHTML = `<span>${esc(t(isCost ? 'Share (cost)' : 'Share (tokens)'))}</span>`
        + `<span class="share-donut-cycle-pill is-full-month">${esc(t('All month'))}</span>`;
      metaEl.removeAttribute('title');
    }
  }
  if (selBand && (total <= 0 || ranked.length === 0)) {
    $('share-donut-legend').innerHTML = `<div class="share-donut-empty">${esc(t('No usage in this cycle'))}</div>`;
  } else {
    $('share-donut-legend').innerHTML = ranked.map((m) => {
      const val = isCost ? m.costUsd : m.tokens;
      const pct = total > 0 ? (val / total * 100).toFixed(1) : '0.0';
      return `<div title="${esc(m.name)}: ${isCost ? money(val) : exact(val) + ' tokens'} (${pct}%)"><dt><i class="color-dot" style="background:${m.color}"></i><span>${esc(m.name)}</span></dt><dd>${isCost ? money(val) : compact(val)}<small>${pct}%</small></dd></div>`;
    }).join('');
  }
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
  const offsetY = (svgRect.height - 240 * scale) / 2;
  shareChartRectCache = {
    left: svgRect.left,
    top: svgRect.top,
    width: svgRect.width,
    height: svgRect.height,
    containerLeft: cRect.left,
    containerWidth: cRect.width,
    svgOffsetX: svgRect.left - cRect.left,
    scale,
    offsetX,
    offsetY
  };
  return shareChartRectCache;
}

function shareChartLocalCoords(clientX, clientY) {
  const rect = shareChartRectCache || measureShareChartRect();
  if (!rect) return null;
  const scale = rect.scale || 1;
  return {
    x: (clientX - rect.left - rect.offsetX) / scale,
    y: (clientY - rect.top - rect.offsetY) / scale
  };
}

function findBandAtLocalX(bands, localX) {
  if (!bands || bands.length === 0) return null;
  for (const b of bands) {
    if (localX >= b.xStart && localX <= b.xStart + b.xWidth) return b;
  }
  return null;
}

function findShareBandAtLocalX(localX) {
  return findBandAtLocalX(state.shareActiveBands, localX);
}

function hideShareChartTooltip() {
  if (shareChartMoveRaf) { cancelAnimationFrame(shareChartMoveRaf); shareChartMoveRaf = 0; }
  pendingShareChartMove = null;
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
      top: svgRect.top,
      width: svgRect.width,
      height: svgRect.height,
      containerWidth: cRect.width,
      scale,
      offsetX: (svgRect.width - width * scale) / 2,
      offsetY: (svgRect.height - height * scale) / 2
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
  state.shareChartPlot = { left, width: Math.max(1, right - left), top: 16, bandTop: 6 };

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
  const bandTop = 4;
  const top = hasBands ? 38 : 14;
  state.shareChartPlot.top = top;
  state.shareChartPlot.bandTop = bandTop;
  state.shareChartPlot.bottom = bottom;

  let visibleMonthTokens = 0;
  let visibleMonthCost = 0;
  for (const id of visibleOrder) {
    const m = memberById.get(id);
    if (m) {
      visibleMonthTokens += m.tokens || 0;
      visibleMonthCost += m.costUsd || 0;
    }
  }
  const visibleMonthTotal = isCost ? visibleMonthCost : visibleMonthTokens;
  const todayStr = today();
  const isCurrentMonth = report.month === todayStr.slice(0, 7);
  let visibleTodayTokens = 0;
  let visibleTodayCost = 0;
  if (isCurrentMonth && visibleOrder.length > 0) {
    const todayRow = report.dailyRows.find((r) => r.date === todayStr);
    if (todayRow) {
      for (const id of visibleOrder) {
        visibleTodayTokens += todayRow.tokens?.[id] || 0;
        visibleTodayCost += todayRow.cost?.[id] || 0;
      }
    }
  }
  const visibleTodayVal = isCost ? visibleTodayCost : visibleTodayTokens;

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
  let defs = `<clipPath id="share-chart-clip"><rect class="chart-clip-rect${shouldAnimate ? ' is-animating' : ''}" x="${left - 4}" y="${hasBands ? top : top - 6}" width="${Math.max(1, right - left + 10)}" height="${bottom - (hasBands ? top : top - 6) + 8}"/></clipPath>`;
  visibleOrder.forEach((id, idx) => {
    const c = memberById.get(id)?.color || userColor(id);
    defs += `<linearGradient id="share-grad-${idx}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${c}" stop-opacity="0.22"/><stop offset="100%" stop-color="${c}" stop-opacity="0.01"/></linearGradient>`;
  });

  let svg = `<title>${esc(t('Daily trend'))}</title><defs>${defs}</defs>`;
  if (hasBands) {
    svg += renderQuotaBandsSvg(shareBands, state.shareSelectedCycleKey, bandTop, bottom, state.shareChartPlot.left, state.shareChartPlot.width, {
      interactiveKind: 'share',
      headerBottom: top,
      metric: state.shareMetric
    });
  }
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
  svg += `<line id="share-chart-cursor" class="chart-cursor" y1="${top}" y2="${bottom}" style="display:none"/>`;
  svgEl.innerHTML = svg;
  svgEl.classList.toggle('has-bands', hasBands);
  svgEl.classList.remove('is-band-hover');
  lastShareHoveredBandKey = '';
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
    seriesColorFn: (id) => memberById.get(id)?.color || userColor(id),
    fallbackAccountId: !matchedShareSeries ? resolveShareQuotaAccountId() : ''
  });

  const allHidden = order.length > 0 && visibleOrder.length === 0;
  const hasAnyData = peakVal > 0;
  $('share-chart-empty').textContent = allHidden ? t('All members hidden') : (report.totalTokens > 0 && !hasAnyData ? t('No data yet') : t('No daily data for this month.'));
  $('share-chart-empty').hidden = !allHidden && hasAnyData;

  const trendMetaEl = $('share-trend-meta');
  if (visibleOrder.length === 0) {
    trendMetaEl.textContent = '—';
    trendMetaEl.title = '';
  } else if (isCurrentMonth) {
    const todayShort = isCost ? money(visibleTodayVal) : compact(visibleTodayVal);
    const todayWithUnit = isCost ? money(visibleTodayVal) : `${compact(visibleTodayVal)} Tokens`;
    const monthShort = isCost ? money(visibleMonthTotal) : compact(visibleMonthTotal);
    if (isCum) {
      trendMetaEl.textContent = state.lang === 'zh'
        ? `累计 ${monthShort} · 今日 ${todayShort}`
        : `Cum. ${monthShort} · Today ${todayShort}`;
    } else {
      trendMetaEl.textContent = state.lang === 'zh'
        ? `今日 ${todayWithUnit}`
        : `Today ${todayWithUnit}`;
    }
    trendMetaEl.title = state.lang === 'zh'
      ? `今日（${todayStr}）：${exact(visibleTodayTokens)} tokens (${money(visibleTodayCost)}) · 本月可见累计：${exact(visibleMonthTokens)} tokens (${money(visibleMonthCost)})`
      : `Today (${todayStr}): ${exact(visibleTodayTokens)} tokens (${money(visibleTodayCost)}) · Visible month total: ${exact(visibleMonthTokens)} tokens (${money(visibleMonthCost)})`;
  } else {
    const monthWithUnit = isCost ? money(visibleMonthTotal) : `${compact(visibleMonthTotal)} Tokens`;
    trendMetaEl.textContent = state.lang === 'zh'
      ? `本月 ${monthWithUnit}`
      : `Month ${monthWithUnit}`;
    trendMetaEl.title = state.lang === 'zh'
      ? `${report.month} 可见累计：${exact(visibleMonthTokens)} tokens (${money(visibleMonthCost)})`
      : `${report.month} visible total: ${exact(visibleMonthTokens)} tokens (${money(visibleMonthCost)})`;
  }

  $('share-chart-start').textContent = n > 0 ? monthDayLabel(rows[0].date) : '';
  $('share-chart-mid').textContent = n >= 5 ? monthDayLabel(rows[Math.floor((n - 1) / 2)].date) : '';
  $('share-chart-end').textContent = n > 1 ? monthDayLabel(rows[n - 1].date) : '';

  const hasVisible = visibleOrder.length > 0;
  const hasHidden = order.some((id) => state.shareHiddenUsers.has(id));
  $('share-chart-legend').innerHTML = activeMembers.map((m) => {
    const hidden = state.shareHiddenUsers.has(m.id);
    return `<button type="button" class="legend-item${hidden ? ' is-hidden' : ''}" data-share-series="${esc(m.id)}" aria-pressed="${!hidden}"><i class="color-dot" style="background:${m.color}"></i><span class="legend-item-name">${esc(m.name)}</span></button>`;
  }).join('')
    + (order.length > 0 && hasVisible ? `<button type="button" class="legend-action" id="share-legend-hide-all">${esc(t('Deselect all'))}</button>` : '')
    + (order.length > 0 ? `<button type="button" class="legend-action" id="share-legend-invert">${esc(t('Invert'))}</button>` : '')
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

function inspectShareChart(index, clientX = null) {
  const row = state.shareChartRows[index];
  if (!row || !state.shareChartVisibleOrder.length) {
    hideShareChartTooltip();
    return;
  }
  const rect = shareChartRectCache || measureShareChartRect();
  if (!rect) return;
  lastShareHoveredIndex = index;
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
    .filter(([, value]) => value > 0)
    .sort((a, b) => b[1] - a[1]);

  const tooltip = $('share-chart-tooltip');
  const wasHidden = tooltip.hidden;
  const heading = dateLabel(row.date) + (isCum ? ` · ${t('Cumulative')}` : '');
  const cycleRow = tooltipCycleRowHtml(state.shareActiveBands, row.date);
  const totalLabel = t(isCum ? 'Cumulative total' : 'Daily total');
  const rowsHtml = entries.length > 0
    ? `<dl>${entries.map(([id, value]) => {
      const pct = visibleTotal > 0 ? (value / visibleTotal * 100).toFixed(1) : '0.0';
      const name = userById.get(id)?.name || id;
      return `<div><dt><i class="color-dot" style="background:${userColor(id)}"></i><span>${esc(name)}</span></dt><dd>${fmt(value)}<span class="chart-tooltip-pct">${pct}%</span></dd></div>`;
    }).join('')}</dl>`
    : '';
  tooltip.innerHTML = `<strong>${esc(heading)}</strong>${cycleRow}<div class="chart-tooltip-total"><span>${esc(totalLabel)}</span><b>${fmt(visibleTotal)}</b></div>${rowsHtml}`;

  const cursorX = rect.svgOffsetX + rect.offsetX + position * (rect.scale || 1);
  const pointerX = Number.isFinite(clientX) ? clientX - rect.containerLeft : null;
  const tipWidth = Math.min(316, Math.max(0, rect.containerWidth - 16));
  const tipX = computeChartTooltipX(cursorX, tipWidth, rect.containerWidth, pointerX);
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

function renderMonthlyShare({ pushHistory = false } = {}) {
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
  const months = availableShareMonths();
  if (!state.shareMonth || !months.includes(state.shareMonth)) state.shareMonth = months[0];
  $('share-month').innerHTML = months.map((m) => `<option value="${esc(m)}">${esc(m)}</option>`).join('');
  $('share-month').value = state.shareMonth;
  syncCustomSelect($('share-month'));

  const { groups, accounts } = shareScopeOptions(state.shareMonth);
  state.shareScope = resolveDefaultShareScope(state.shareMonth, { firstInit });
  if (firstInit && !hasQueryClients && !hasSavedShareClient) syncClientForGroup(state.shareScope);

  const agyAccounts = [];
  const codexAccounts = [];
  for (const a of accounts) {
    if (accountProvider(a) === 'codex') codexAccounts.push(a);
    else agyAccounts.push(a);
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const formatAccountOpt = (a) => {
    const planTag = accountPlanTag(a);
    const liveBadge = primaryLiveQuotaBadge(a.id, nowSec);
    const remStr = liveBadge
      ? ((state.lang === 'zh'
        ? `剩 ${formatQuotaPct(liveBadge.remPct)}`
        : `${formatQuotaPct(liveBadge.remPct)} left`)
        + (liveBadge.isStale ? ` ${liveBadge.staleShortTag}` : ''))
      : '';
    const label = [formatAccountTitleWithPlan(a.alias, accountProvider(a), planTag), remStr].filter(Boolean).join(' · ');
    return `<option value="account:${esc(a.id)}">${esc(label)}</option>`;
  };
  const formatGroupOpt = (g) => {
    const gMeta = shareGroupMeta(g, nowSec);
    const liveBadge = gMeta.singleLive?.badge || null;
    const remStr = liveBadge
      ? ((state.lang === 'zh'
        ? `剩 ${formatQuotaPct(liveBadge.remPct)}`
        : `${formatQuotaPct(liveBadge.remPct)} left`)
        + (liveBadge.isStale ? ` ${liveBadge.staleShortTag}` : ''))
      : '';
    const label = [g.name, gMeta.planBadge, remStr].filter(Boolean).join(' · ');
    return `<option value="group:${esc(g.id)}">${esc(label)}</option>`;
  };
  let scopeHtml = '';
  if (groups.length > 0) {
    scopeHtml += `<optgroup label="${esc(t('Family / preset groups'))}">${groups.map(formatGroupOpt).join('')}</optgroup>`;
  }
  if (agyAccounts.length > 0) {
    scopeHtml += `<optgroup label="${esc(t('Antigravity accounts'))}">${agyAccounts.map(formatAccountOpt).join('')}</optgroup>`;
  }
  if (codexAccounts.length > 0) {
    scopeHtml += `<optgroup label="${esc(t('Codex accounts'))}">${codexAccounts.map(formatAccountOpt).join('')}</optgroup>`;
  }
  scopeHtml += `<optgroup label="${esc(t('Other scopes'))}"><option value="custom">${esc(t('Custom selection'))}</option><option value="all">${esc(t('All members'))}</option></optgroup>`;
  $('share-scope').innerHTML = scopeHtml;
  $('share-scope').value = state.shareScope;
  syncCustomSelect($('share-scope'));
  renderShareScopePills(groups, accounts, nowSec);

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
  syncCustomSelect($('share-client'));

  const report = computeMonthlyShareReport(state.shareScope, state.shareMonth, state.shareClient);
  latestMonthlyShare = report;

  applyShareProfile(report);
  syncUrl({ push: pushHistory });

  $('share-badge').hidden = !report.badge;
  if (report.badge) $('share-badge').textContent = report.badge;
  setPlanBadgeEl($('share-plan-badge'), report.planBadge || report.planTag);
  $('share-client-wrap').hidden = report.mode === 'accounts';

  const unattrEl = $('share-unattributed-note');
  if (unattrEl) {
    const uSum = report.unattributedSummary;
    const showUnattr = Boolean(uSum && uSum.tokens > 0);
    unattrEl.hidden = !showUnattr;
    if (showUnattr) {
      const tokText = compact(uSum.tokens);
      const costText = money(uSum.costUsd);
      const fullUsersTitle = uSum.users.map((u) => `${u.name}: ${exact(u.tokens)} tokens (${money(u.costUsd)})`).join(' · ');
      const userLinksHtml = uSum.users.map((u) => {
        const tip = state.lang === 'zh'
          ? `点击前往 ${u.name} 个人页「用量趋势 → 分组：账号」查看未归属：${exact(u.tokens)} tokens (${money(u.costUsd)})`
          : `Open ${u.name}'s Usage over time → Group: Account: ${exact(u.tokens)} tokens (${money(u.costUsd)})`;
        return `<button type="button" class="share-unattr-link" data-unattr-user="${esc(u.id)}" data-unattr-month="${esc(report.month)}" title="${esc(tip)}"><span class="share-unattr-link-name">${esc(u.name)}</span> <span class="share-unattr-link-val">${esc(compact(u.tokens))}</span></button>`;
      }).join('');
      const noteHtml = state.lang === 'zh'
        ? `仅含启用账号追踪后的已归属用量；成员本月另有 <strong title="${esc(fullUsersTitle)}">${esc(tokText)}</strong> (${esc(costText)}) 追踪前未归属数据：<span class="share-unattr-links">${userLinksHtml}</span> — 点击成员前往个人页「用量趋势 → 分组：账号」查看「未归属」。`
        : `Includes only attributed usage after account tracking started; members also have <strong title="${esc(fullUsersTitle)}">${esc(tokText)}</strong> (${esc(costText)}) pre-tracking unattributed usage this month: <span class="share-unattr-links">${userLinksHtml}</span> — click a member to open Usage over time → Group: Account.`;
      unattrEl.innerHTML = `<svg aria-hidden="true" class="share-unattributed-note-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.25"/><path d="M8 7.2v3.6"/><circle cx="8" cy="4.9" r="0.6" fill="currentColor" stroke="none"/></svg><span class="share-unattributed-note-text">${noteHtml}</span>`;
      unattrEl.removeAttribute('title');
    } else {
      unattrEl.innerHTML = '';
      unattrEl.removeAttribute('title');
    }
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
      + (allUsers.length > 0 ? `<button type="button" class="share-member-pill share-pill-action share-pill-muted" id="share-invert-selection">${esc(t('Invert'))}</button>` : '')
      + (hasSelected ? `<button type="button" class="share-member-pill share-pill-action share-pill-muted" id="share-deselect-all">${esc(t('Deselect all'))}</button>` : '');
  }

  renderShareKpisAndBar(report);

  const activeMembers = report.members.filter((m) => m.tokens > 0);
  const visualsEl = $('share-visuals');
  const wasVisualsHidden = visualsEl.hidden;
  visualsEl.hidden = activeMembers.length === 0;
  if (activeMembers.length > 0) {
    renderShareChart();
    renderShareDonut(report);
    syncShareSegmentedIndicators(wasVisualsHidden);
  } else {
    state.shareSelectedCycleKey = '';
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
    const memberTitleHtml = m.id && userById.has(m.id)
      ? `<button type="button" class="user-jump-link share-member-title" data-user="${esc(m.id)}" title="${esc(userJumpTitle(m.name))}">${esc(m.name)}</button>`
      : `<span class="share-member-title">${esc(m.name)}</span>`;
    return `<tr>
      <td><div class="share-member-name"><i class="color-dot" style="background:${m.color}"></i><div>${memberTitleHtml}${subLine}</div></div></td>
      <td title="${exact(m.tokens)}">${compact(m.tokens)}</td>
      <td><span class="share-pct-cell"><strong>${pct}%</strong><span class="share-mini-bar"><i style="width:${pct}%;background:${m.color}"></i></span></span></td>
      <td>${money(m.costUsd)}</td>
      <td>${costPct}</td>
      <td class="cache-hit-cell" title="${esc(rate.title)}">${rate.label}</td>
      <td class="share-model-cell" title="${esc(m.topModel || '')}">${m.topModel ? esc(m.topModel) : '—'}</td>
    </tr>`;
  }).join('');
  $('share-empty').hidden = report.totalTokens > 0;
  renderDevices();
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
    } else if (kind === 'shortDate') {
      fmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, month: '2-digit', day: '2-digit' });
    } else if (kind === 'isoDate') {
      fmt = new Intl.DateTimeFormat('sv-SE', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
    } else {
      fmt = new Intl.DateTimeFormat('sv-SE', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
    }
    quotaFmtCache.set(key, fmt);
  }
  return fmt;
}

function formatQuotaClock(sec) {
  return getQuotaFormatter('clock').format(new Date(sec * 1000)).replace(/^24:/, '00:');
}

function formatQuotaShortDate(sec) {
  return getQuotaFormatter('shortDate').format(new Date(sec * 1000));
}

function formatQuotaIsoDate(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '';
  return getQuotaFormatter('isoDate').format(new Date(sec * 1000));
}

function formatQuotaIsoDateTime(sec) {
  return getQuotaFormatter('isoDt').format(new Date(sec * 1000)).replace(/\b24:/, '00:');
}

function formatResetCountdown(remainingSec) {
  const sec = Math.max(0, Math.floor(Number(remainingSec) || 0));
  if (sec < 60) return '<1m';
  const totalMin = Math.floor(sec / 60);
  if (totalMin < 60) return `${totalMin}m`;
  if (totalMin < 1440) {
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (m === 0) return `${h}h`;
    return state.lang === 'zh' ? `${h}h${m}m` : `${h}h ${m}m`;
  }
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  if (h === 0) return state.lang === 'zh' ? `${d}天` : `${d}d`;
  return state.lang === 'zh' ? `${d}天${h}h` : `${d}d ${h}h`;
}

function formatObservedAge(ageSec) {
  return formatResetCountdown(ageSec);
}

function formatQuotaObservedText(obsIso, obsAgeStr) {
  if (!obsIso) return '';
  return state.lang === 'zh'
    ? `${t('Observed')} ${obsIso} (${obsAgeStr}${t('ago')})`
    : `${t('Observed')} ${obsIso} (${obsAgeStr} ${t('ago')})`;
}

function accountHasUsageAfterDate(accountId, obsDate) {
  if (!accountId || !obsDate) return false;
  const hist = state.data?.history;
  if (!hist || typeof hist !== 'object') return false;
  for (const u of Object.values(hist)) {
    const rows = u?.accounts?.daily?.[accountId];
    if (!Array.isArray(rows) || rows.length === 0) continue;
    for (const entry of rows) {
      if ((entry?.tokens || 0) > 0 && typeof entry.date === 'string' && entry.date > obsDate) {
        return true;
      }
    }
  }
  return false;
}

function evaluateQuotaObservation(accountId, kind, observedSecRaw, nowSec = Math.floor(Date.now() / 1000)) {
  const observedSec = Number.isFinite(observedSecRaw) && observedSecRaw > 0 ? observedSecRaw : 0;
  const obsAgeSec = observedSec > 0 ? Math.max(0, nowSec - observedSec) : 0;
  const obsDate = observedSec > 0 ? formatQuotaIsoDate(observedSec) : '';
  const hasUsageAfterObs = Boolean(obsDate && accountHasUsageAfterDate(accountId, obsDate));
  const isStale = observedSec > 0 && (
    kind === '5h'
      ? obsAgeSec >= 3 * 3600
      : (obsAgeSec >= 24 * 3600 || (obsAgeSec >= 6 * 3600 && hasUsageAfterObs))
  );
  const obsAgeStr = observedSec > 0 ? formatObservedAge(obsAgeSec) : '';
  const obsIso = observedSec > 0 ? formatQuotaIsoDateTime(observedSec) : '';
  const staleTag = isStale ? (state.lang === 'zh' ? `旧·${obsAgeStr}` : `stale · ${obsAgeStr}`) : '';
  const staleShortTag = isStale ? (state.lang === 'zh' ? '(旧)' : '(stale)') : '';
  return { observedSec, obsAgeSec, obsDate, hasUsageAfterObs, isStale, obsAgeStr, obsIso, staleTag, staleShortTag };
}

function formatCompactQuotaAlias(alias) {
  const raw = String(alias || '').trim();
  if (!raw) return '';
  return raw
    .replace(/^共享账号\s+/u, '')
    .replace(/^Shared account\s+/i, '')
    .replace(/^(Codex)\s+账号\s+/iu, '$1 ');
}

function formatQuotaPct(val) {
  const n = Math.max(0, Math.min(100, Number(val) || 0));
  if (n >= 99.95) return '100%';
  if (n <= 0.05) return '0%';
  return `${n.toFixed(1)}%`;
}

function formatCompactQuotaPlan(plan, provider = '') {
  return normalizePlanTag(plan, provider);
}

function quotaProviderBadge(provider) {
  if (provider === 'antigravity') return 'AGY';
  if (provider === 'codex') return 'Codex';
  return LABELS[provider] || provider || '';
}

function isProfileQuotaEntryActive({ accountId }) {
  const isShareAccount = accountById.has(accountId);
  const activeId = (state.chartQuotaOverlay && state.chartQuotaOverlay !== 'auto')
    ? state.chartQuotaOverlay
    : (state.usageActiveBandSeries?.a || '');
  return !isShareAccount && state.tab === 'usage' && activeId === accountId;
}

function paletteSwatchColor(name) {
  const pal = (state.theme === 'light' ? LIGHT_PALETTES : PALETTES)[name];
  return pal ? pal[3] : '';
}

function positionFloatingPopover(triggerEl, menuEl, { align = 'start', minWidth = 0, maxWidth = 360, preferredMaxHeight = 320, gap = 6 } = {}) {
  if (!triggerEl || !menuEl) return;
  if (popoverOpenRaf) { cancelAnimationFrame(popoverOpenRaf); popoverOpenRaf = 0; }
  popoverOpenedScrollX = window.scrollX;
  popoverOpenedScrollY = window.scrollY;
  menuEl.classList.remove('is-open', 'is-above');
  menuEl.style.minWidth = '';
  menuEl.style.maxWidth = '';
  menuEl.style.maxHeight = '';
  menuEl.hidden = false;

  const tRect = triggerEl.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 8;
  const clampedMaxW = Math.max(120, Math.min(maxWidth, vw - margin * 2));
  const clampedMinW = Math.min(clampedMaxW, Math.max(tRect.width, minWidth));
  menuEl.style.minWidth = Math.round(clampedMinW) + 'px';
  menuEl.style.maxWidth = Math.round(clampedMaxW) + 'px';

  const spaceBelow = vh - tRect.bottom - gap - margin;
  const spaceAbove = tRect.top - gap - margin;
  const capH = Math.min(preferredMaxHeight, Math.floor(vh * 0.55));
  const naturalH = menuEl.scrollHeight;
  const placeAbove = !(spaceBelow >= Math.min(naturalH, capH) || spaceBelow >= spaceAbove);
  const availH = Math.max(100, placeAbove ? spaceAbove : spaceBelow);
  menuEl.style.maxHeight = Math.round(Math.min(capH, availH)) + 'px';

  const mRect = menuEl.getBoundingClientRect();
  const top = placeAbove
    ? Math.max(margin, tRect.top - gap - mRect.height)
    : Math.min(vh - margin - mRect.height, tRect.bottom + gap);
  let left = align === 'end' ? (tRect.right - mRect.width) : tRect.left;
  left = Math.max(margin, Math.min(left, vw - margin - mRect.width));

  menuEl.style.left = Math.round(left) + 'px';
  menuEl.style.top = Math.round(top) + 'px';
  menuEl.classList.toggle('is-above', placeAbove);

  if (reducedMotion()) {
    menuEl.classList.add('is-open');
  } else {
    popoverOpenRaf = requestAnimationFrame(() => {
      popoverOpenRaf = 0;
      if (!menuEl.hidden) menuEl.classList.add('is-open');
    });
  }
}

function closeCustomSelect({ restoreFocus = false } = {}) {
  if (openPopoverKind !== 'select') return;
  if (popoverOpenRaf) { cancelAnimationFrame(popoverOpenRaf); popoverOpenRaf = 0; }
  clearTimeout(selectTypeaheadTimer);
  selectTypeaheadBuf = '';
  const menuEl = $('ui-select-menu');
  if (menuEl) {
    menuEl.classList.remove('is-open', 'is-above');
    menuEl.hidden = true;
    menuEl.innerHTML = '';
  }
  const entry = activeSelectEntry;
  if (entry) {
    entry.trigger.classList.remove('is-open');
    entry.trigger.setAttribute('aria-expanded', 'false');
    entry.trigger.removeAttribute('aria-activedescendant');
    entry.pillParent?.classList.remove('is-select-open');
  }
  activeSelectEntry = null;
  activeSelectOptionBtns = [];
  activeSelectHighlightIdx = -1;
  openPopoverKind = '';
  if (restoreFocus && entry?.trigger?.isConnected) {
    entry.trigger.focus({ preventScroll: true });
  }
}

function closeQuotaMoreMenu({ restoreFocus = false } = {}) {
  if (openPopoverKind !== 'quota') return;
  if (popoverOpenRaf) { cancelAnimationFrame(popoverOpenRaf); popoverOpenRaf = 0; }
  const menuEl = $('quota-more-menu');
  if (menuEl) {
    menuEl.classList.remove('is-open', 'is-above');
    menuEl.hidden = true;
    menuEl.innerHTML = '';
  }
  lastQuotaMoreMenuHtml = '';
  const trigger = $('quota-more-trigger');
  if (trigger) {
    trigger.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
  }
  openPopoverKind = '';
  if (restoreFocus && trigger?.isConnected) {
    trigger.focus({ preventScroll: true });
  }
}

function closeAllPopovers(opts = { restoreFocus: false }) {
  closeCustomSelect(opts);
  closeQuotaMoreMenu(opts);
}

function buildCustomSelectMenuHtml(selectEl) {
  const isColor = selectEl.id === 'heat-color';
  const curVal = selectEl.value;
  let html = '';
  let optIdx = 0;
  let hasRendered = false;
  let prevWasGroup = false;

  const renderOption = (opt) => {
    const val = opt.value;
    const selected = val === curVal;
    const label = opt.textContent.trim();
    const swatch = isColor ? paletteSwatchColor(val) : '';
    const swatchHtml = swatch ? `<i class="ui-select-swatch" style="background:${swatch}" aria-hidden="true"></i>` : '';
    const id = `ui-select-opt-${optIdx++}`;
    return `<button type="button" class="ui-select-option${selected ? ' is-selected' : ''}" id="${id}" role="option" aria-selected="${selected}" data-select-value="${esc(val)}" tabindex="-1"${opt.disabled ? ' disabled' : ''}>`
      + swatchHtml
      + `<span class="ui-select-option-label">${esc(label)}</span>`
      + `<span class="ui-select-check" aria-hidden="true">${selected ? ICON_MENU_CHECK : ''}</span>`
      + `</button>`;
  };

  for (const child of selectEl.children) {
    if (child.hidden) continue;
    if (child.tagName === 'OPTGROUP') {
      const visibleOpts = [...child.children].filter((o) => o.tagName === 'OPTION' && !o.hidden);
      if (visibleOpts.length === 0) continue;
      html += `<div class="ui-select-group-label${hasRendered ? ' has-divider' : ''}" role="presentation">${esc(child.label)}</div>`;
      for (const opt of visibleOpts) html += renderOption(opt);
      hasRendered = true;
      prevWasGroup = true;
    } else if (child.tagName === 'OPTION') {
      if (prevWasGroup) {
        html += `<div class="ui-select-divider" role="separator"></div>`;
        prevWasGroup = false;
      }
      html += renderOption(child);
      hasRendered = true;
    }
  }
  return html;
}

function setSelectHighlight(idx, { scroll = true } = {}) {
  const total = activeSelectOptionBtns.length;
  if (!total || !activeSelectEntry) return;
  const clamped = Math.max(0, Math.min(total - 1, idx));
  if (activeSelectHighlightIdx >= 0 && activeSelectOptionBtns[activeSelectHighlightIdx]) {
    activeSelectOptionBtns[activeSelectHighlightIdx].classList.remove('is-highlighted');
  }
  activeSelectHighlightIdx = clamped;
  const btn = activeSelectOptionBtns[clamped];
  if (!btn) return;
  btn.classList.add('is-highlighted');
  activeSelectEntry.trigger.setAttribute('aria-activedescendant', btn.id);
  if (scroll) {
    const menuEl = $('ui-select-menu');
    if (menuEl && menuEl.scrollHeight > menuEl.clientHeight) {
      const top = btn.offsetTop;
      const bottom = top + btn.offsetHeight;
      if (top < menuEl.scrollTop) menuEl.scrollTop = Math.max(0, top - 4);
      else if (bottom > menuEl.scrollTop + menuEl.clientHeight) menuEl.scrollTop = bottom - menuEl.clientHeight + 4;
    }
  }
}

function openCustomSelect(entry, initialFocusMode = 'selected') {
  if (!entry || entry.select.disabled) return;
  const menuEl = $('ui-select-menu');
  if (!menuEl) return;
  closeAllPopovers({ restoreFocus: false });
  hideChartTooltip();
  hideShareChartTooltip();

  menuEl.innerHTML = buildCustomSelectMenuHtml(entry.select);
  activeSelectOptionBtns = [...menuEl.querySelectorAll('.ui-select-option:not(:disabled)')];
  if (activeSelectOptionBtns.length === 0) {
    menuEl.innerHTML = '';
    return;
  }

  openPopoverKind = 'select';
  activeSelectEntry = entry;
  activeSelectHighlightIdx = -1;
  entry.trigger.classList.add('is-open');
  entry.trigger.setAttribute('aria-expanded', 'true');
  entry.pillParent?.classList.add('is-select-open');

  const anchorEl = entry.pillParent || entry.trigger;
  const minWidth = entry.select.id === 'heat-color' ? 140 : 120;
  positionFloatingPopover(anchorEl, menuEl, {
    align: 'start',
    minWidth,
    maxWidth: 340,
    preferredMaxHeight: 320
  });

  let initIdx = 0;
  if (initialFocusMode === 'last') {
    initIdx = activeSelectOptionBtns.length - 1;
  } else if (initialFocusMode === 'selected') {
    const selIdx = activeSelectOptionBtns.findIndex((b) => b.classList.contains('is-selected'));
    initIdx = selIdx >= 0 ? selIdx : 0;
  }
  setSelectHighlight(initIdx, { scroll: true });
  entry.trigger.focus({ preventScroll: true });
}

function commitCustomSelectValue(value) {
  const entry = activeSelectEntry;
  if (!entry) return;
  const changed = entry.select.value !== value;
  entry.select.value = value;
  syncCustomSelect(entry.select);
  closeCustomSelect({ restoreFocus: true });
  if (changed) {
    entry.select.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

function enhanceSelect(selectEl) {
  if (!selectEl || !selectEl.parentNode || customSelectMap.has(selectEl)) return;
  const wrapper = document.createElement('span');
  wrapper.className = 'ui-select';
  if (selectEl.id) wrapper.dataset.uiSelectFor = selectEl.id;

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'ui-select-trigger';
  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', 'ui-select-menu');
  if (selectEl.id) trigger.dataset.selectFor = selectEl.id;

  let swatchEl = null;
  if (selectEl.id === 'heat-color') {
    swatchEl = document.createElement('i');
    swatchEl.className = 'ui-select-swatch';
    swatchEl.setAttribute('aria-hidden', 'true');
    trigger.appendChild(swatchEl);
  }
  const valueEl = document.createElement('span');
  valueEl.className = 'ui-select-value';
  trigger.appendChild(valueEl);
  trigger.insertAdjacentHTML('beforeend', ICON_CHEVRON);

  selectEl.parentNode.insertBefore(wrapper, selectEl);
  wrapper.appendChild(trigger);
  wrapper.appendChild(selectEl);

  selectEl.classList.add('ui-select-native');
  selectEl.tabIndex = -1;
  selectEl.setAttribute('aria-hidden', 'true');

  const pillParent = wrapper.closest('.display-label, .group-label, .provider-label, .quota-overlay-label, .devices-user-label');
  customSelectMap.set(selectEl, { select: selectEl, wrapper, trigger, swatchEl, valueEl, pillParent });
  syncCustomSelect(selectEl);
}

function initCustomSelects() {
  document.querySelectorAll('select[id]').forEach((el) => enhanceSelect(el));
}

function syncCustomSelect(selectEl) {
  if (!selectEl) return;
  const entry = customSelectMap.get(selectEl);
  if (!entry) return;
  const opts = [...selectEl.options];
  const selectedOpt = opts.find((o) => o.value === selectEl.value && !o.hidden)
    || opts.find((o) => o.selected && !o.hidden)
    || opts.find((o) => !o.hidden);
  const fullLabel = selectedOpt ? selectedOpt.textContent.trim() : '';
  const label = (selectedOpt?.dataset?.triggerLabel || fullLabel).trim();
  if (entry.valueEl.textContent !== label) entry.valueEl.textContent = label;
  entry.trigger.title = fullLabel;
  entry.trigger.disabled = Boolean(selectEl.disabled);
  const ariaLabel = selectEl.getAttribute('aria-label');
  if (ariaLabel) entry.trigger.setAttribute('aria-label', ariaLabel);
  if (entry.swatchEl) {
    const swatch = paletteSwatchColor(selectEl.value);
    entry.swatchEl.style.backgroundColor = swatch || 'transparent';
    entry.swatchEl.hidden = !swatch;
  }
  if (openPopoverKind === 'select' && activeSelectEntry === entry) {
    if (selectEl.disabled || selectEl.closest('[hidden]')) {
      closeCustomSelect({ restoreFocus: false });
    } else {
      const menuEl = $('ui-select-menu');
      if (menuEl) {
        menuEl.innerHTML = buildCustomSelectMenuHtml(selectEl);
        activeSelectOptionBtns = [...menuEl.querySelectorAll('.ui-select-option:not(:disabled)')];
        if (activeSelectOptionBtns.length === 0) {
          closeCustomSelect({ restoreFocus: false });
        } else {
          const selIdx = activeSelectOptionBtns.findIndex((b) => b.classList.contains('is-selected'));
          setSelectHighlight(selIdx >= 0 ? selIdx : Math.min(activeSelectHighlightIdx, activeSelectOptionBtns.length - 1), { scroll: false });
        }
      }
    }
  }
}

function syncAllCustomSelects() {
  for (const selectEl of customSelectMap.keys()) syncCustomSelect(selectEl);
}

function buildQuotaMoreMenuHtml(overflowEntries) {
  const hasAnyActive = overflowEntries.some((entry) => isProfileQuotaEntryActive(entry));
  const rows = overflowEntries.map(({ accountId, meta, badges }) => {
    const primary = badges.find((b) => b.kind === '7d') || badges[0];
    const secondary = badges.find((b) => b.kind !== primary.kind) || null;
    const isShareAccount = accountById.has(accountId);
    const isActive = isProfileQuotaEntryActive({ accountId, meta });
    const tip = buildCompactQuotaChipTooltip(meta, badges, isShareAccount);
    const planTag = accountPlanTag(accountId) || formatCompactQuotaPlan(meta.plan || primary.plan, meta.provider);
    const badgeText = formatAgentPlanBadge(meta.provider, planTag);
    const planHtml = badgeText
      ? `<span class="share-plan-tag quota-more-plan-tag ${planTierClass(badgeText)}">${esc(badgeText)}</span>`
      : '';
    const secondaryHtml = secondary
      ? `<span class="quota-more-item-sep">·</span><span class="quota-more-item-secondary">${esc(secondary.valPart)} · ${esc(secondary.countdownStr)}</span>`
      : '';
    const checkHtml = hasAnyActive
      ? `<span class="quota-more-item-check" aria-hidden="true">${isActive ? ICON_MENU_CHECK : ''}</span>`
      : '';
    const staleHtml = primary.isStale
      ? `<span class="quota-stale-tag">${esc(primary.staleTag)}</span>`
      : '';
    return `<button type="button" class="quota-more-item${isActive ? ' is-active' : ''}${primary.isStale ? ' is-stale' : ''}" role="menuitem" tabindex="-1" data-profile-quota-account="${esc(accountId)}" data-profile-quota-provider="${esc(meta.provider)}" title="${esc(tip)}">`
      + `<span class="quota-more-item-main">`
      + `<span class="quota-more-item-head">`
      + `<i class="quota-more-item-dot tone-${primary.tone}" aria-hidden="true"></i>`
      + `<span class="quota-more-item-name">${esc(meta.alias)}</span>`
      + `</span>`
      + `<span class="quota-more-item-sub">`
      + planHtml
      + secondaryHtml
      + `</span>`
      + `</span>`
      + `<span class="quota-more-item-right">`
      + `<span class="quota-more-item-stats">`
      + `<span class="quota-more-item-primary">`
      + `<strong class="quota-more-item-val quota-tone-${primary.tone}">${esc(primary.valPart)}</strong>`
      + `<span class="quota-more-item-reset">· ${esc(primary.countdownStr)}</span>`
      + `</span>`
      + staleHtml
      + `</span>`
      + checkHtml
      + `</span>`
      + `</button>`;
  }).join('');
  return `<div class="quota-more-header"><span>${esc(t('More active accounts'))} (${overflowEntries.length})</span></div>`
    + `<div class="quota-more-list">${rows}</div>`;
}

function openQuotaMoreMenu(focusTarget = 'none') {
  const trigger = $('quota-more-trigger');
  const menuEl = $('quota-more-menu');
  if (!trigger || !menuEl || lastProfileQuotaOverflowEntries.length === 0) return;
  closeAllPopovers({ restoreFocus: false });
  hideChartTooltip();
  hideShareChartTooltip();

  const html = buildQuotaMoreMenuHtml(lastProfileQuotaOverflowEntries);
  menuEl.innerHTML = html;
  lastQuotaMoreMenuHtml = html;
  openPopoverKind = 'quota';
  trigger.classList.add('is-open');
  trigger.setAttribute('aria-expanded', 'true');

  positionFloatingPopover(trigger, menuEl, {
    align: 'start',
    minWidth: 344,
    maxWidth: 420,
    preferredMaxHeight: 360
  });

  if (focusTarget === 'first' || focusTarget === 'last') {
    const items = [...menuEl.querySelectorAll('.quota-more-item:not(:disabled)')];
    const targetItem = focusTarget === 'last' ? items[items.length - 1] : items[0];
    targetItem?.focus({ preventScroll: true });
  }
}

function activateProfileQuotaAccount(accountId) {
  const isShareAccount = accountById.has(accountId);
  if (isShareAccount) {
    const months = availableShareMonths();
    let nextMonth = (state.shareMonth && months.includes(state.shareMonth)) ? state.shareMonth : months[0];
    if (!activeAccountIdsForMonth(nextMonth).has(accountId)) {
      const latestMonth = latestActiveMonthForAccount(accountId);
      if (latestMonth) nextMonth = latestMonth;
    }
    const nextScope = 'account:' + accountId;
    if (state.tab === 'share' && state.user === 'all' && state.shareScope === nextScope && state.shareMonth === nextMonth) {
      return;
    }
    state.user = 'all';
    state.device = 'all';
    state.tab = 'share';
    state.shareMonth = nextMonth;
    state.shareScope = nextScope;
    state.shareSelectedCycleKey = '';
    restoreHiddenSeriesForContext();
    savePrefs();
    syncUrl({ push: true });
    render();
  } else {
    if (state.tab === 'usage' && state.chartQuotaOverlay === accountId) return;
    state.chartQuotaOverlay = accountId;
    state.usageSelectedCycleKey = '';
    if (state.tab !== 'usage') {
      const prevTab = state.tab;
      if (prevTab === 'share') hideShareChartTooltip();
      state.tab = 'usage';
      savePrefs();
      syncUrl({ push: true });
      if (prevTab === 'share') {
        renderProfile({ syncNav: false });
        renderDevices();
      }
      renderControls();
      dirtyViews.usage = true;
      dirtyUsage.chart = true;
      flushActiveTab();
      renderProfileQuotaRow();
    } else {
      savePrefs();
      renderChart({ animate: false });
      renderProfileQuotaRow();
    }
  }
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

function getUserQuotaAccountIds(userId) {
  if (!userId || userId === 'all') return null;
  const allowed = new Set();
  for (const s of getQuotaSeriesForUser(userId)) {
    if (s?.a) allowed.add(s.a);
  }
  const userAcctDaily = state.data?.history?.[userId]?.accounts?.daily;
  if (userAcctDaily && typeof userAcctDaily === 'object') {
    for (const acctId of Object.keys(userAcctDaily)) {
      if (acctId && acctId !== 'unattributed') allowed.add(acctId);
    }
  }
  const userObj = userById.get(userId);
  for (const dev of userObj?.devices || []) {
    const acctHist = dev.accountHistory;
    if (!acctHist || typeof acctHist !== 'object') continue;
    for (const [acctId, rows] of Object.entries(acctHist)) {
      if (acctId && acctId !== 'unattributed' && Array.isArray(rows) && rows.length > 0) {
        allowed.add(acctId);
      }
    }
  }
  return allowed;
}

function compareScoreTuplesDesc(a, b) {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const av = a[i] || 0;
    const bv = b[i] || 0;
    if (av !== bv) return bv - av;
  }
  return 0;
}

function accountRecentUsageScore(acctId, userId = state.user, candidateSeries = null, acctOrderMap = null, cut7 = '', cut14 = '') {
  const todayStr = today();
  const c7 = cut7 || shift(todayStr, -6);
  const c14 = cut14 || shift(todayStr, -13);
  const userIds = (userId && userId !== 'all')
    ? [userId]
    : (state.data?.users || []).map((u) => u.id);
  const byDay = new Map();
  let totalTok = 0;
  for (const uid of userIds) {
    for (const r of state.data?.history?.[uid]?.accounts?.daily?.[acctId] || []) {
      const tok = r?.tokens || 0;
      if (tok > 0 && typeof r.date === 'string') {
        totalTok += tok;
        byDay.set(r.date, (byDay.get(r.date) || 0) + tok);
      }
    }
  }
  let d7 = 0;
  let d14 = 0;
  let tok7 = 0;
  let tok14 = 0;
  let lastDate = '';
  for (const [dt, tok] of byDay) {
    if (dt >= c7) { d7++; tok7 += tok; }
    if (dt >= c14) { d14++; tok14 += tok; }
    if (dt > lastDate) lastDate = dt;
  }
  let latestObs = 0;
  const seriesArr = Array.isArray(candidateSeries)
    ? candidateSeries
    : (candidateSeries ? [candidateSeries] : (state.data?.quotaWindows?.series || []).filter((s) => s?.a === acctId));
  for (const s of seriesArr) {
    for (const w of s?.w || []) {
      if ((w?.o || 0) > latestObs) latestObs = w.o;
    }
  }
  const dateNum = lastDate ? Number(lastDate.replace(/-/g, '')) : 0;
  const provRank = quotaProviderSortRank(accountProvider(acctId));
  const orderIdx = acctOrderMap && acctOrderMap.has(acctId) ? acctOrderMap.get(acctId) : 9999;
  return [d7, d14, tok7, tok14, dateNum, latestObs, totalTok, -provRank, -orderIdx];
}

function accountHasUsageInRange(acctId, userId, startDate, endDate) {
  const userIds = (userId && userId !== 'all')
    ? [userId]
    : (state.data?.users || []).map((u) => u.id);
  for (const uid of userIds) {
    for (const r of state.data?.history?.[uid]?.accounts?.daily?.[acctId] || []) {
      if ((r?.tokens || 0) > 0 && typeof r.date === 'string' && r.date >= startDate && r.date <= endDate) {
        return true;
      }
    }
  }
  return false;
}

function getAvailable7dAccounts(userId = state.user) {
  const all7d = getAll7dQuotaSeries();
  if (!all7d.length) return [];
  const allowedIds = (userId && userId !== 'all') ? getUserQuotaAccountIds(userId) : null;
  if (allowedIds && allowedIds.size === 0) return [];
  const byAcct = new Map();
  const order = [];
  const seen = new Set();
  const has7dSet = new Set(all7d.map((s) => s.a));
  const acctOrderMap = new Map((state.data?.quotaWindows?.accounts || []).map((a, idx) => [a.id, idx]));
  for (const a of state.data?.quotaWindows?.accounts || []) {
    if (a?.id && has7dSet.has(a.id) && (!allowedIds || allowedIds.has(a.id)) && !seen.has(a.id)) {
      seen.add(a.id);
      order.push(a.id);
    }
  }
  for (const s of all7d) {
    if (s.a && (!allowedIds || allowedIds.has(s.a)) && !seen.has(s.a)) {
      seen.add(s.a);
      order.push(s.a);
    }
  }
  const [rangeStart, rangeEnd] = bounds();
  const nowSec = Math.floor(Date.now() / 1000);
  const todayStr = today();
  const cut7 = shift(todayStr, -6);
  const cut14 = shift(todayStr, -13);
  for (const acctId of order) {
    const chosen = pick7dSeriesForAccount(acctId, all7d);
    if (!chosen) continue;
    const meta = quotaAccountMeta(acctId, chosen);
    const planTag = accountPlanTag(acctId) || normalizePlanTag(meta.plan, meta.provider);
    const isFreePlan = planTag.toLowerCase() === 'free';
    const hasRangeUsage = accountHasUsageInRange(acctId, userId, rangeStart, rangeEnd);
    const hasLive = !isFreePlan && liveAccountQuotaBadges(acctId, nowSec).length > 0;
    if (!hasRangeUsage && !hasLive) continue;
    const _freqScore = accountRecentUsageScore(acctId, userId, chosen, acctOrderMap, cut7, cut14);
    byAcct.set(acctId, { ...meta, series: chosen, _freqScore });
  }
  const accounts = [...byAcct.values()];
  accounts.sort((a, b) => compareScoreTuplesDesc(a._freqScore, b._freqScore));
  return accounts;
}

function ensureValidChartQuotaOverlay() {
  if (!state.chartQuotaOverlay || state.chartQuotaOverlay === 'auto' || state.chartQuotaOverlay === 'off') {
    if (state.chartQuotaOverlay === 'auto') state.chartQuotaOverlay = '';
    return false;
  }
  if (getAll7dQuotaSeries().length === 0) return false;
  const avail7d = getAvailable7dAccounts(state.user);
  if (!avail7d.some((a) => a.id === state.chartQuotaOverlay)) {
    state.chartQuotaOverlay = '';
    return true;
  }
  return false;
}

function pickPrimary7dSeriesByProvider(provider, userId = state.user, seriesList = getAll7dQuotaSeries()) {
  const provAll = seriesList.filter((s) => s.pr === provider);
  if (!provAll.length) return null;
  let pool = provAll;
  if (userId && userId !== 'all') {
    const allowedIds = getUserQuotaAccountIds(userId);
    if (!allowedIds || allowedIds.size === 0) return null;
    pool = provAll.filter((s) => allowedIds.has(s.a));
    if (pool.length === 0) return null;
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

function syncUsageQuotaOverlayControl(activeSeries = state.usageActiveBandSeries) {
  const wrap = $('chart-quota-wrap');
  const select = $('chart-quota-overlay');
  if (!wrap || !select) return;
  const avail = getAvailable7dAccounts(state.user);
  if (avail.length === 0) {
    if (state.chartQuotaOverlay && state.chartQuotaOverlay !== 'off') {
      state.chartQuotaOverlay = '';
    }
    wrap.hidden = true;
    return;
  }
  wrap.hidden = false;
  const items = avail.map((acct) => {
    const cleanAlias = String(acct.alias || '').replace(/\s*\(7d\)\s*$/i, '').trim() || acct.id;
    const planTag = accountPlanTag(acct) || normalizePlanTag(acct.plan, acct.provider);
    const shortLabel = formatAccountWithProvider(cleanAlias, acct.provider);
    const label = formatAccountTitleWithPlan(cleanAlias, acct.provider, planTag);
    return { id: acct.id, label, shortLabel };
  });
  const selectKey = `${state.lang}|${state.user}|${state.period}|${items.map((it) => `${it.id}:${it.label}`).join('\0')}`;
  if (selectKey !== lastQuotaOverlaySelectKey) {
    lastQuotaOverlaySelectKey = selectKey;
    const opts = items.map((it) => `<option value="${esc(it.id)}" data-trigger-label="${esc(it.shortLabel)}">${esc(it.label)}</option>`);
    opts.push(`<option value="off">${esc(t('Off'))}</option>`);
    select.innerHTML = opts.join('');
  }
  let displayVal = 'off';
  if (state.chartQuotaOverlay === 'off') {
    displayVal = 'off';
  } else if (state.chartQuotaOverlay && state.chartQuotaOverlay !== 'auto' && avail.some((a) => a.id === state.chartQuotaOverlay)) {
    displayVal = state.chartQuotaOverlay;
  } else if (activeSeries?.a && avail.some((a) => a.id === activeSeries.a)) {
    displayVal = activeSeries.a;
  } else if (state.chartQuotaOverlay && state.chartQuotaOverlay !== 'auto') {
    state.chartQuotaOverlay = '';
  }
  select.value = displayVal;
  select.setAttribute('aria-label', t('Reset cycle bands'));
  syncCustomSelect(select);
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

function pickMostRecent7dSeries(userId = state.user, seriesList = getAll7dQuotaSeries(), providerFilter = '', allowedAcctSet = null) {
  let pool = providerFilter ? seriesList.filter((s) => s.pr === providerFilter) : seriesList;
  if (!pool.length) return null;
  if (userId && userId !== 'all') {
    const userAllowed = getUserQuotaAccountIds(userId);
    if (!userAllowed || userAllowed.size === 0) return null;
    pool = pool.filter((s) => userAllowed.has(s.a));
    if (!pool.length) return null;
  }
  if (allowedAcctSet) {
    pool = pool.filter((s) => allowedAcctSet.has(s.a));
    if (!pool.length) return null;
  }
  const acctIds = [...new Set(pool.map((s) => s.a))];
  const acctOrderMap = new Map((state.data?.quotaWindows?.accounts || []).map((a, idx) => [a.id, idx]));
  const todayStr = today();
  const cut7 = shift(todayStr, -6);
  const cut14 = shift(todayStr, -13);
  let bestSeries = null;
  let bestScore = null;
  for (const acctId of acctIds) {
    const candidate = pick7dSeriesForAccount(acctId, pool);
    if (!candidate) continue;
    const score = accountRecentUsageScore(acctId, userId, candidate, acctOrderMap, cut7, cut14);
    if (!bestScore || compareScoreTuplesDesc(score, bestScore) < 0) {
      bestScore = score;
      bestSeries = candidate;
    }
  }
  return bestSeries;
}

function resolveUsageQuotaSeries(visibleOrder = []) {
  if (state.chartQuotaOverlay === 'off') return null;
  const availAccts = getAvailable7dAccounts(state.user);
  if (!availAccts.length) return null;
  const availSet = new Set(availAccts.map((a) => a.id));
  const all7d = getAll7dQuotaSeries().filter((s) => availSet.has(s.a));
  if (!all7d.length) return null;
  const userAllowed = state.user !== 'all' ? getUserQuotaAccountIds(state.user) : null;
  if (state.chartQuotaOverlay && state.chartQuotaOverlay !== 'auto') {
    if (!userAllowed || userAllowed.has(state.chartQuotaOverlay)) {
      const explicit = pick7dSeriesForAccount(state.chartQuotaOverlay, all7d);
      if (explicit) return explicit;
    }
  }
  if (isOverviewAccountMode() || (state.user !== 'all' && state.chartGroup === 'account')) {
    const visibleAccts = (visibleOrder || []).filter((id) => id && id !== 'unattributed');
    if (visibleAccts.length === 1) return pick7dSeriesForAccount(visibleAccts[0], all7d);
    if (visibleAccts.length > 1) {
      const matched = pickMostRecent7dSeries(state.user, all7d, '', new Set(visibleAccts));
      if (matched) return matched;
    }
    return null;
  }
  if (state.provider === 'codex' || state.provider === 'antigravity') {
    return pickMostRecent7dSeries(state.user, all7d, state.provider);
  }
  return pickMostRecent7dSeries(state.user, all7d);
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
        observedAtSec: Number.isFinite(obs.o) && obs.o > 0 ? obs.o : 0,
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
          observedAtSec: Number.isFinite(obs.o) && obs.o > 0 ? obs.o : 0,
          officialTokens: obs.t || 0,
          officialCost: obs.c || 0,
          officialMembers: obs.m || null,
          src: obs.src || 'oauth'
        });
      }
    }
  }
  selectedObs.reverse();

  // Only emit observed 7d windows overlapping the visible chart range (no projected bands without records)
  const rawBands = [];
  for (const b of selectedObs) {
    if (b.startSec < lastDayEndSec && b.resetSec > firstDayStartSec) {
      rawBands.push(b);
    }
  }
  if (rawBands.length === 0) return [];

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
    const remPct = peakPct !== null
      ? Math.max(0, Math.min(100, 100 - peakPct))
      : null;
    const isCurrent = b.startSec <= nowSec && nowSec < b.resetSec;
    const obsInfo = evaluateQuotaObservation(series.a || '', '7d', b.observedAtSec, nowSec);
    const isStale = isCurrent && obsInfo.isStale;

    bands.push({
      ...b,
      cycleKey: String(b.resetSec),
      x1,
      x2,
      xStart,
      xWidth,
      xStartRaw: x1Raw,
      xResetRaw: x2Raw,
      hasStartDivider: x1Raw > plotLeft + 2 && x1Raw < plotRight - 2,
      hasResetDivider: x2Raw > plotLeft + 2 && x2Raw < plotRight - 2,
      value: totalValue,
      tokens: totalTokens,
      cost: totalCost,
      dayCount,
      bySeries,
      rangeLabel: `${formatQuotaShortDate(b.startSec)}–${formatQuotaShortDate(b.resetSec)}`,
      resetLabel: `${formatQuotaShortDate(b.resetSec)} ${formatQuotaClock(b.resetSec)}`,
      resetFullLabel: formatQuotaIsoDateTime(b.resetSec),
      isCurrent,
      isStale,
      observedAtSec: obsInfo.observedSec,
      obsAgeSec: obsInfo.obsAgeSec,
      obsAgeStr: obsInfo.obsAgeStr,
      obsIso: obsInfo.obsIso,
      staleTag: isStale ? obsInfo.staleTag : '',
      staleShortTag: isStale ? obsInfo.staleShortTag : '',
      peakPct,
      remPct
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
    else if (ch.charCodeAt(0) > 127) w += 11.2;
    else w += 6.9;
  }
  return w;
}

function renderQuotaBandsSvg(bands, selectedKey, bandTop, bottom, plotLeft = 50, plotWidth = 600, { interactiveKind = '', headerBottom = 38, metric = 'tokens' } = {}) {
  if (!bands || bands.length === 0) return '';
  const bandH = Math.max(1, bottom - bandTop);
  const headerH = Math.max(1, headerBottom - bandTop);
  const plotRight = plotLeft + Math.max(1, plotWidth);
  const LABEL_CLEARANCE = 6;
  const isCost = metric === 'cost';
  let rects = '';
  let headers = '';
  let dividers = '';
  let hitRects = '';
  const seenDividerXs = [];
  const labelCandidates = [];

  const pushDivider = (xRaw, isCurrent) => {
    if (seenDividerXs.some((prev) => Math.abs(prev - xRaw) < 2)) return;
    seenDividerXs.push(xRaw);
    const xStr = xRaw.toFixed(1);
    dividers += `<line class="quota-band-divider${isCurrent ? ' is-current' : ''}" x1="${xStr}" x2="${xStr}" y1="${bandTop}" y2="${bottom}"/>`;
  };

  for (let i = 0; i < bands.length; i++) {
    const b = bands[i];
    const isSel = Boolean(selectedKey && b.cycleKey === selectedKey);
    const cls = `quota-band ${i % 2 === 0 ? 'is-even' : 'is-odd'}${b.isCurrent ? ' is-current' : ''}${isSel ? ' is-selected' : ''}`;
    rects += `<rect class="${cls}" data-cycle-key="${esc(b.cycleKey)}" x="${b.xStart.toFixed(1)}" y="${bandTop}" width="${b.xWidth.toFixed(1)}" height="${bandH}"/>`;
    const hdrCls = `quota-band-header${b.isCurrent ? ' is-current' : ''}${isSel ? ' is-selected' : ''}`;
    const hdrW = Math.max(0, b.xWidth - 1);
    const hdrH = Math.max(0, headerH - 0.5);
    headers += `<rect class="${hdrCls}" data-cycle-header="${esc(b.cycleKey)}" x="${(b.xStart + 0.5).toFixed(1)}" y="${(bandTop + 0.5).toFixed(1)}" width="${hdrW.toFixed(1)}" height="${hdrH.toFixed(1)}"/>`;
    if (b.hasStartDivider) pushDivider(b.xStartRaw, b.isCurrent);
    if (b.hasResetDivider) pushDivider(b.xResetRaw, b.isCurrent);
    if (b.xWidth >= 26) {
      labelCandidates.push({ b, isSel });
    }
    if (interactiveKind && b.xWidth >= 2) {
      const valText = isCost ? money(b.cost) : compact(b.tokens);
      const isBandStale = Boolean(b.isCurrent && b.isStale);
      const staleSuffix = isBandStale && b.staleShortTag ? ` ${b.staleShortTag}` : '';
      const remPart = b.remPct !== null
        ? (state.lang === 'zh' ? ` · 剩 ${Math.round(b.remPct)}%${staleSuffix}` : ` · ${Math.round(b.remPct)}% left${staleSuffix}`)
        : '';
      const obsPart = b.observedAtSec > 0
        ? ` · ${b.isCurrent ? formatQuotaObservedText(b.obsIso, b.obsAgeStr) : `${t('Observed')} ${b.obsIso}`}`
        : '';
      const staleWarnPart = isBandStale
        ? ` · ${t('Stale quota reading; usage may have changed since observation')}`
        : '';
      const actionHint = interactiveKind === 'share'
        ? (state.lang === 'zh' ? '点击筛选该周期占比分布' : 'Click to filter share breakdown')
        : (state.lang === 'zh' ? '点击查看该周期明细' : 'Click to inspect cycle details');
      const tip = `${b.rangeLabel}${remPart}${obsPart}${staleWarnPart} · ${valText} · ${actionHint}`;
      const minHitW = 18;
      let hitX = b.xStart;
      let hitW = b.xWidth;
      if (hitW < minHitW) {
        const cx = b.xStart + b.xWidth / 2;
        hitX = Math.max(plotLeft, Math.min(plotRight - minHitW, cx - minHitW / 2));
        hitW = Math.min(minHitW, plotRight - hitX);
      }
      hitRects += `<rect class="quota-band-hit${isSel ? ' is-selected' : ''}" data-band-kind="${esc(interactiveKind)}" data-band-key="${esc(b.cycleKey)}" x="${hitX.toFixed(1)}" y="${bandTop}" width="${hitW.toFixed(1)}" height="${headerH}"><title>${esc(tip)}</title></rect>`;
    }
  }

  labelCandidates.sort((a, b) => {
    if (a.isSel !== b.isSel) return a.isSel ? -1 : 1;
    if (a.b.isCurrent !== b.b.isCurrent) return a.b.isCurrent ? -1 : 1;
    return b.b.xWidth - a.b.xWidth;
  });

  const placedLabels = [];
  for (const { b, isSel } of labelCandidates) {
    const valText = isCost ? money(b.cost) : compact(b.tokens);
    const roundedRem = b.remPct !== null ? Math.round(b.remPct) : null;
    const isBandStale = Boolean(b.isCurrent && b.isStale);
    const toneCls = b.peakPct !== null ? ` quota-tone-${quotaTone(b.peakPct)}${isBandStale ? ' is-stale' : ''}` : '';
    const remLong = roundedRem !== null
      ? ((state.lang === 'zh' ? `剩 ${roundedRem}%` : `${roundedRem}% left`) + (isBandStale && b.staleShortTag ? ` ${b.staleShortTag}` : ''))
      : '';
    const remShort = roundedRem !== null ? `${roundedRem}%` : '';

    // Each option is an array of lines; each line is an array of { text, cls } segments
    const options = [];
    if (remLong) {
      options.push([
        [{ text: b.rangeLabel, cls: 'quota-band-label-range' }],
        [{ text: remLong, cls: `quota-band-rem${toneCls}` }, { text: ' · ', cls: 'quota-band-sep' }, { text: valText, cls: 'quota-band-val' }]
      ]);
      options.push([
        [{ text: b.rangeLabel, cls: 'quota-band-label-range' }],
        [{ text: remShort, cls: `quota-band-rem${toneCls}` }, { text: ' · ', cls: 'quota-band-sep' }, { text: valText, cls: 'quota-band-val' }]
      ]);
      options.push([
        [{ text: b.rangeLabel, cls: 'quota-band-label-range' }],
        [{ text: remLong, cls: `quota-band-rem${toneCls}` }]
      ]);
      options.push([
        [{ text: remLong, cls: `quota-band-rem${toneCls}` }],
        [{ text: valText, cls: 'quota-band-val' }]
      ]);
      options.push([
        [{ text: remShort, cls: `quota-band-rem${toneCls}` }],
        [{ text: valText, cls: 'quota-band-val' }]
      ]);
      options.push([
        [{ text: remShort, cls: `quota-band-rem${toneCls}` }]
      ]);
    } else {
      options.push([
        [{ text: b.rangeLabel, cls: 'quota-band-label-range' }],
        [{ text: valText, cls: 'quota-band-val' }]
      ]);
      options.push([
        [{ text: b.rangeLabel, cls: 'quota-band-label-range' }]
      ]);
      options.push([
        [{ text: valText, cls: 'quota-band-val' }]
      ]);
    }

    const cx = b.xStart + b.xWidth / 2;
    for (const lines of options) {
      const estW = Math.max(...lines.map((segs) => estimateBandLabelWidth(segs.map((s) => s.text).join(''))));
      if (estW + 6 > b.xWidth) continue;
      const minX = cx - estW / 2;
      const maxX = cx + estW / 2;
      if (minX < plotLeft + 2 || maxX > plotRight - 2) continue;
      const collides = placedLabels.some((p) => !(maxX + LABEL_CLEARANCE <= p.minX || minX >= p.maxX + LABEL_CLEARANCE));
      if (collides) continue;
      placedLabels.push({ b, isSel, cx, minX, maxX, lines });
      break;
    }
  }

  placedLabels.sort((a, b) => a.cx - b.cx);
  let labels = '';
  for (const { b, isSel, cx, lines } of placedLabels) {
    const lblCls = `quota-band-label${b.isCurrent ? ' is-current' : ''}${isSel ? ' is-selected' : ''}`;
    const cxStr = cx.toFixed(1);
    const renderSegs = (segs) => segs.map((s) => `<tspan class="${s.cls}">${esc(s.text)}</tspan>`).join('');
    if (lines.length === 2) {
      labels += `<g class="${lblCls}" data-cycle-label="${esc(b.cycleKey)}">`
        + `<text class="quota-band-label-line is-primary" x="${cxStr}" y="${bandTop + 13}" text-anchor="middle">${renderSegs(lines[0])}</text>`
        + `<text class="quota-band-label-line is-meta" x="${cxStr}" y="${bandTop + 26}" text-anchor="middle">${renderSegs(lines[1])}</text>`
        + `</g>`;
    } else {
      labels += `<g class="${lblCls}" data-cycle-label="${esc(b.cycleKey)}">`
        + `<text class="quota-band-label-line is-primary" x="${cxStr}" y="${bandTop + 20}" text-anchor="middle">${renderSegs(lines[0])}</text>`
        + `</g>`;
    }
  }

  return `<g class="quota-bands-layer">${rects}${headers}${dividers}${labels}${hitRects}</g>`;
}

function buildCycleDetailHtml(band, kind, metric, seriesLabelFn, seriesColorFn) {
  if (!band) return '';
  const isCost = metric === 'cost';
  const dataAttr = kind === 'share' ? 'data-share-cycle' : 'data-usage-cycle';
  const resetPart = `(${t('Reset at')} ${band.resetLabel})`;
  const isBandStale = Boolean(band.isCurrent && band.isStale);
  const remLabel = band.remPct !== null
    ? ((state.lang === 'zh'
      ? `剩 ${Math.round(band.remPct)}%`
      : `${Math.round(band.remPct)}% left`)
      + (isBandStale && band.staleShortTag ? ` ${band.staleShortTag}` : ''))
    : '';
  const remTitleParts = [];
  if (band.remPct !== null) {
    remTitleParts.push(state.lang === 'zh'
      ? `${t('Remaining')} ${band.remPct.toFixed(1)}% / ${t('Used')} ${band.peakPct.toFixed(1)}%`
      : `${band.remPct.toFixed(1)}% ${t('Remaining').toLowerCase()} / ${t('Used')} ${band.peakPct.toFixed(1)}%`);
    if (band.observedAtSec > 0) {
      remTitleParts.push(band.isCurrent
        ? formatQuotaObservedText(band.obsIso, band.obsAgeStr)
        : `${t('Observed')} ${band.obsIso}`);
    }
    if (isBandStale) {
      remTitleParts.push(t('Stale quota reading; usage may have changed since observation'));
    }
  }
  const remTitle = remTitleParts.join(' · ');
  const srcPart = band.remPct !== null
    ? `<span class="quota-cycle-detail-badge quota-tone-${quotaTone(band.peakPct)}${isBandStale ? ' is-stale' : ''}" title="${esc(remTitle)}">${esc(remLabel)}</span>`
    : `<span class="quota-cycle-detail-muted">${esc(t('Projected'))}</span>`;
  const totalLead = state.lang === 'zh' ? '共' : t('Total');
  const totalPrimary = isCost ? money(band.cost) : compact(band.tokens);
  const totalSecondary = isCost ? compact(band.tokens) : money(band.cost);
  let unattrBadgeHtml = '';
  const unattrDaily = kind === 'share' && latestMonthlyShare?.mode === 'accounts'
    ? latestMonthlyShare.unattributedSummary?.dailyByDate
    : null;
  if (unattrDaily && unattrDaily.size > 0) {
    const tz = timezone();
    const visibleUsers = state.shareChartVisibleSet instanceof Set ? state.shareChartVisibleSet : null;
    let cycleUnattrTokens = 0;
    let cycleUnattrCost = 0;
    const cycleUnattrByUser = Object.create(null);
    for (const [date, entry] of unattrDaily.entries()) {
      const ds = dayStartSecInTz(date, tz);
      const de = dayStartSecInTz(shift(date, 1), tz);
      const mid = (ds + de) / 2;
      if (mid < band.startSec || mid >= band.resetSec) continue;
      if (visibleUsers && entry.byUser) {
        for (const [uid, uVal] of Object.entries(entry.byUser)) {
          if (!visibleUsers.has(uid)) continue;
          const tok = uVal?.tokens || 0;
          const cost = uVal?.cost || 0;
          if (tok <= 0 && cost <= 0) continue;
          cycleUnattrTokens += tok;
          cycleUnattrCost += cost;
          cycleUnattrByUser[uid] = (cycleUnattrByUser[uid] || 0) + tok;
        }
      } else {
        cycleUnattrTokens += entry.tokens || 0;
        cycleUnattrCost += entry.cost || 0;
        for (const [uid, uVal] of Object.entries(entry.byUser || {})) {
          if ((uVal?.tokens || 0) > 0) cycleUnattrByUser[uid] = (cycleUnattrByUser[uid] || 0) + uVal.tokens;
        }
      }
    }
    if (cycleUnattrTokens > 0) {
      const valStr = isCost && cycleUnattrCost > 0 ? money(cycleUnattrCost) : compact(cycleUnattrTokens);
      const badgeLabel = state.lang === 'zh' ? `+${valStr} 未归属` : `+${valStr} unattributed`;
      const perUserStr = Object.entries(cycleUnattrByUser)
        .sort((a, b) => b[1] - a[1])
        .map(([uid, tok]) => `${seriesLabelFn(uid)} ${compact(tok)}`)
        .join(' · ');
      const badgeTitle = state.lang === 'zh'
        ? `本周期内成员另有 ${exact(cycleUnattrTokens)} tokens (${money(cycleUnattrCost)}) 启用账号追踪前未归属用量${perUserStr ? `（${perUserStr}）` : ''}，未计入当前账号统计。`
        : `Members also have ${exact(cycleUnattrTokens)} tokens (${money(cycleUnattrCost)}) pre-tracking unattributed usage in this cycle${perUserStr ? ` (${perUserStr})` : ''}, excluded from this account's attributed total.`;
      unattrBadgeHtml = `<span class="quota-cycle-detail-unattr" title="${esc(badgeTitle)}">${esc(badgeLabel)}</span>`;
    }
  }
  const denom = isCost ? band.cost : band.tokens;
  const entries = Object.entries(band.bySeries || {})
    .map(([id, vals]) => {
      const val = isCost ? vals.cost : vals.tokens;
      const pct = denom > 0 ? Math.round(val / denom * 100) : 0;
      return { id, vals, val, pct };
    })
    .filter((item) => item.val > 0 && item.pct > 0)
    .sort((a, b) => (b.val - a.val) || (b.vals.tokens - a.vals.tokens));
  const shown = entries.slice(0, 5);
  const extra = entries.length - shown.length;
  const breakdownHtml = shown.map(({ id, pct }) => (
    `<span class="quota-cycle-detail-member"><i class="color-dot" style="background:${seriesColorFn(id)}"></i><span>${esc(seriesLabelFn(id))}</span><b>${pct}%</b></span>`
  )).join('') + (extra > 0 ? `<span class="quota-cycle-detail-muted">+${extra}</span>` : '');
  return `<div class="quota-cycle-detail-main">`
    + `<strong class="quota-cycle-detail-range">${esc(band.rangeLabel)}</strong>`
    + `<span class="quota-cycle-detail-muted">${esc(resetPart)}</span>`
    + `<span class="quota-cycle-detail-sep">·</span>${srcPart}`
    + `<span class="quota-cycle-detail-sep">·</span>`
    + `<span class="quota-cycle-detail-total">${esc(totalLead)} <b>${esc(totalPrimary)}</b> <span class="quota-cycle-detail-muted">(${esc(totalSecondary)})</span></span>`
    + unattrBadgeHtml
    + (breakdownHtml ? `<span class="quota-cycle-detail-sep">·</span><span class="quota-cycle-detail-members">${breakdownHtml}</span>` : '')
    + `</div>`
    + `<button type="button" class="quota-cycle-clear" ${dataAttr}="" aria-label="${esc(t('Clear selection'))}" title="${esc(t('Clear selection'))}">×</button>`;
}

function resolveShareQuotaAccountId() {
  if (state.shareScope.startsWith('account:')) return state.shareScope.slice(8);
  if (state.shareScope.startsWith('group:')) {
    const group = (state.data?.groups || []).find((g) => g.id === state.shareScope.slice(6));
    if (group?.mode === 'accounts' && (group.accounts || []).length === 1) return group.accounts[0];
  }
  return '';
}

function liveAccountQuotaBadges(accountId, nowSec = Math.floor(Date.now() / 1000)) {
  const qw = state.data?.quotaWindows;
  if (!accountId || !qw || !Array.isArray(qw.series) || qw.series.length === 0) return [];
  const acctSeries = qw.series.filter((s) => s && s.a === accountId && Array.isArray(s.w) && s.w.length > 0);
  if (acctSeries.length === 0) return [];

  const poolRank = (s) => {
    if (s.pr === 'antigravity' && s.pl === 'gemini') return 0;
    if (s.pr === 'codex' && s.pl === 'codex') return 0;
    return Object.hasOwn(QUOTA_POOL_ORDER, s.pl) ? QUOTA_POOL_ORDER[s.pl] + 1 : 50;
  };

  const badges = [];
  for (const kind of ['5h', '7d']) {
    const candidates = [];
    for (const s of acctSeries) {
      if (s.k !== kind) continue;
      const liveWins = s.w.filter((w) => w && Number.isFinite(w.s) && Number.isFinite(w.r) && w.s <= nowSec && nowSec < w.r);
      if (liveWins.length === 0) continue;
      liveWins.sort((a, b) => ((b.o || 0) - (a.o || 0)) || ((b.r || 0) - (a.r || 0)) || ((b.s || 0) - (a.s || 0)));
      candidates.push({ series: s, win: liveWins[0], rank: poolRank(s) });
    }
    if (candidates.length === 0) continue;
    candidates.sort((a, b) => (a.rank - b.rank) || ((b.win.o || 0) - (a.win.o || 0)) || ((b.win.r || 0) - (a.win.r || 0)));
    const { series, win } = candidates[0];
    const rawP = Array.isArray(win.p) ? win.p : [];
    const rawU = Number.isFinite(win.u)
      ? win.u
      : (rawP.length >= 2 ? Number(rawP[rawP.length - 1]) || 0 : 0);
    const pct = Math.max(0, Math.min(100, rawU / 10));
    const remPct = Math.max(0, 100 - pct);
    const tone = quotaTone(pct);
    const meta = quotaAccountMeta(accountId, series);
    const poolLabel = series.lb || series.pl || '';
    const plan = accountPlanTag(accountId) || normalizePlanTag(meta.plan || series.plan, meta.provider || series.pr);
    const remainingSec = Math.max(0, win.r - nowSec);
    const countdownStr = formatResetCountdown(remainingSec);
    const resetStr = remainingSec < 86400
      ? formatQuotaClock(win.r)
      : `${formatQuotaShortDate(win.r)} ${formatQuotaClock(win.r)}`;
    const pctStr = formatQuotaPct(remPct);
    const valPart = state.lang === 'zh'
      ? `${kind} 剩 ${pctStr}`
      : `${kind} ${pctStr} left`;
    const resetPart = state.lang === 'zh'
      ? `· ${countdownStr}后重置 (${resetStr})`
      : `· resets in ${countdownStr} (${resetStr})`;
    const obsInfo = evaluateQuotaObservation(accountId, kind, win.o, nowSec);
    const { observedSec, obsAgeSec, obsAgeStr, obsIso, hasUsageAfterObs, isStale, staleTag, staleShortTag } = obsInfo;
    const tipParts = [];
    if (poolLabel) tipParts.push(poolLabel);
    if (plan) tipParts.push(plan);
    tipParts.push(state.lang === 'zh'
      ? `${t('Remaining')} ${remPct.toFixed(1)}% / ${t('Used')} ${pct.toFixed(1)}%`
      : `${remPct.toFixed(1)}% ${t('Remaining').toLowerCase()} / ${t('Used')} ${pct.toFixed(1)}%`);
    tipParts.push(`${t('Reset at')} ${formatQuotaIsoDateTime(win.r)}`);
    if (observedSec > 0) {
      tipParts.push(formatQuotaObservedText(obsIso, obsAgeStr));
    }
    if (isStale) {
      tipParts.push(t('Stale quota reading; usage may have changed since observation'));
    }
    badges.push({
      kind,
      pct,
      remPct,
      tone,
      poolLabel,
      plan,
      resetSec: win.r,
      remainingSec,
      countdownStr,
      resetStr,
      observedSec,
      obsAgeSec,
      obsAgeStr,
      obsIso,
      hasUsageAfterObs,
      isStale,
      staleTag,
      staleShortTag,
      valPart,
      resetPart,
      text: `${valPart} ${resetPart}`,
      title: tipParts.join(' · ')
    });
  }
  return badges;
}

function primaryLiveQuotaBadge(accountId, nowSec = Math.floor(Date.now() / 1000)) {
  const badges = liveAccountQuotaBadges(accountId, nowSec);
  return badges.find((b) => b.kind === '7d') || badges[0] || null;
}

function renderLiveQuotaPillsHtml(badges) {
  return badges.map((b) => `<span class="quota-live-pill tone-${b.tone}${b.isStale ? ' is-stale' : ''}" data-quota-live-kind="${b.kind}" title="${esc(b.title)}">`
    + `<i class="quota-live-pill-dot" aria-hidden="true"></i>`
    + `<strong class="quota-live-pill-val">${esc(b.valPart)}</strong> `
    + `<span class="quota-live-pill-reset">${esc(b.resetPart)}</span>`
    + (b.isStale ? `<span class="quota-stale-tag">${esc(b.staleTag)}</span>` : '')
    + `</span>`).join('');
}

function renderLiveQuotaBadgesHtml(accountId, nowSec = Math.floor(Date.now() / 1000)) {
  const badges = liveAccountQuotaBadges(accountId, nowSec);
  if (badges.length === 0) return '';
  return `<div class="quota-live-badges" data-quota-live-account="${esc(accountId)}" aria-label="${esc(t('Live quota'))}">`
    + renderLiveQuotaPillsHtml(badges)
    + `</div>`;
}

function getOrderedQuotaAccountIds() {
  const qw = state.data?.quotaWindows;
  if (!qw) return [];
  const order = [];
  const seen = new Set();
  for (const a of qw.accounts || []) {
    if (a?.id && !seen.has(a.id)) {
      seen.add(a.id);
      order.push(a.id);
    }
  }
  for (const s of qw.series || []) {
    if (s?.a && !seen.has(s.a)) {
      seen.add(s.a);
      order.push(s.a);
    }
  }
  return order;
}

function pickLiveQuotaAccountByProvider(provider, userFilterSet = null, nowSec = Math.floor(Date.now() / 1000)) {
  const qw = state.data?.quotaWindows;
  if (!qw || !Array.isArray(qw.series) || qw.series.length === 0) return '';
  const ordered = getOrderedQuotaAccountIds();
  let bestId = '';
  let bestScore = null;
  for (let idx = 0; idx < ordered.length; idx++) {
    const acctId = ordered[idx];
    const meta = quotaAccountMeta(acctId);
    if (meta.provider !== provider) continue;
    const badges = liveAccountQuotaBadges(acctId, nowSec);
    if (badges.length === 0) continue;
    const acctSeries = qw.series.filter((s) => s && s.a === acctId && Array.isArray(s.w));
    let memberTok = 0;
    let totalTok = 0;
    let latestLiveObs = 0;
    for (const s of acctSeries) {
      for (const w of s.w) {
        totalTok += w?.t || 0;
        if (Number.isFinite(w?.s) && Number.isFinite(w?.r) && w.s <= nowSec && nowSec < w.r) {
          if ((w.o || 0) > latestLiveObs) latestLiveObs = w.o || 0;
        }
        if (userFilterSet && userFilterSet.size > 0 && w?.m) {
          for (const uid of userFilterSet) {
            const entry = Object.hasOwn(w.m, uid) ? w.m[uid] : null;
            if (Array.isArray(entry)) memberTok += entry[0] || 0;
          }
        }
      }
    }
    const has7d = badges.some((b) => b.kind === '7d') ? 1 : 0;
    const score = [memberTok > 0 ? 1 : 0, has7d, latestLiveObs, totalTok, -idx];
    if (!bestScore || score.some((v, i) => v !== bestScore[i] && v > bestScore[i] && score.slice(0, i).every((x, j) => x === bestScore[j]))) {
      bestScore = score;
      bestId = acctId;
    }
  }
  return bestId;
}

function getProfileLiveQuotaEntries(userId = state.user, nowSec = Math.floor(Date.now() / 1000)) {
  const ordered = getOrderedQuotaAccountIds();
  if (ordered.length === 0) return [];
  const allowedIds = (userId && userId !== 'all') ? getUserQuotaAccountIds(userId) : null;
  if (allowedIds && allowedIds.size === 0) return [];
  const acctOrderMap = new Map(ordered.map((id, idx) => [id, idx]));
  const todayStr = today();
  const cut7 = shift(todayStr, -6);
  const cut14 = shift(todayStr, -13);
  const entries = [];
  for (const acctId of ordered) {
    if (allowedIds && !allowedIds.has(acctId)) continue;
    const badges = liveAccountQuotaBadges(acctId, nowSec);
    if (badges.length === 0) continue;
    const _freqScore = accountRecentUsageScore(acctId, userId, null, acctOrderMap, cut7, cut14);
    entries.push({ accountId: acctId, meta: quotaAccountMeta(acctId), badges, _freqScore });
  }
  if (userId && userId !== 'all') {
    entries.sort((a, b) => compareScoreTuplesDesc(a._freqScore, b._freqScore));
  } else {
    entries.sort((a, b) => {
      const aPinned = (acctOrderMap.get(a.accountId) ?? 9999) < PROFILE_QUOTA_MAX_INLINE ? 1 : 0;
      const bPinned = (acctOrderMap.get(b.accountId) ?? 9999) < PROFILE_QUOTA_MAX_INLINE ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      if (aPinned && bPinned) return (acctOrderMap.get(a.accountId) ?? 9999) - (acctOrderMap.get(b.accountId) ?? 9999);
      return compareScoreTuplesDesc(a._freqScore, b._freqScore);
    });
  }
  return entries;
}

function buildCompactQuotaChipTooltip(meta, badges, isShareAccount) {
  const lines = [];
  const plan = accountPlanTag(meta.id) || normalizePlanTag(meta.plan || badges.find((b) => b.plan)?.plan, meta.provider);
  lines.push(formatAccountTitleWithPlan(meta.alias, meta.provider, plan));
  for (const b of badges) {
    const dt = formatQuotaIsoDateTime(b.resetSec);
    const obsPart = b.observedSec > 0 ? ` · ${formatQuotaObservedText(b.obsIso, b.obsAgeStr)}` : '';
    if (state.lang === 'zh') {
      lines.push(`${b.kind} ${t('Remaining')} ${b.remPct.toFixed(1)}% / ${t('Used')} ${b.pct.toFixed(1)}% · ${b.countdownStr}后重置 (${dt})${obsPart}`);
    } else {
      lines.push(`${b.kind} ${b.remPct.toFixed(1)}% ${t('Remaining').toLowerCase()} / ${t('Used')} ${b.pct.toFixed(1)}% · resets in ${b.countdownStr} (${dt})${obsPart}`);
    }
  }
  if (badges.some((b) => b.isStale)) {
    lines.push(t('Stale quota reading; usage may have changed since observation'));
  }
  lines.push(t(isShareAccount ? 'Click to view Monthly Share' : 'Click to overlay 7d reset cycles on Usage chart'));
  return lines.join('\n');
}

function renderProfileQuotaRow(nowSec = Math.floor(Date.now() / 1000)) {
  const rowEl = $('profile-quota-row');
  if (!rowEl || !state.data) return;

  let html = '';
  let overflowEntries = [];
  if (state.tab === 'share' && state.user === 'all') {
    const directAcctId = resolveShareQuotaAccountId();
    if (directAcctId) {
      const badges = liveAccountQuotaBadges(directAcctId, nowSec);
      if (badges.length > 0) html = renderLiveQuotaPillsHtml(badges);
    } else if (state.shareClient === 'codex') {
      const group = state.shareScope.startsWith('group:')
        ? (state.data?.groups || []).find((g) => g.id === state.shareScope.slice(6))
        : null;
      const isCodexShareScope = state.shareScope === 'all'
        || state.shareScope === 'custom'
        || Boolean(group && group.mode !== 'accounts');
      if (isCodexShareScope) {
        const matchedSeries = resolveShareQuotaSeries();
        let codexAcctId = matchedSeries?.pr === 'codex' && liveAccountQuotaBadges(matchedSeries.a, nowSec).length > 0
          ? matchedSeries.a
          : '';
        if (!codexAcctId) {
          codexAcctId = pickLiveQuotaAccountByProvider(
            'codex',
            state.shareScope === 'custom' ? state.shareSelectedUsers : null,
            nowSec
          );
        }
        if (codexAcctId) {
          const badges = liveAccountQuotaBadges(codexAcctId, nowSec);
          if (badges.length > 0) {
            const meta = quotaAccountMeta(codexAcctId);
            const shortAlias = formatCompactQuotaAlias(meta.alias);
            const planTag = accountPlanTag(codexAcctId) || normalizePlanTag(meta.plan, meta.provider);
            const badgeText = formatAgentPlanBadge(meta.provider, planTag);
            const showBadge = Boolean(badgeText && !(!planTag && aliasHasProviderTag(shortAlias, badgeText)));
            const planHtml = showBadge
              ? `<span class="share-plan-tag profile-quota-plan-tag ${planTierClass(badgeText)}">${esc(badgeText)}</span>`
              : '';
            html = `<span class="profile-quota-label" title="${esc(meta.alias)}">${esc(shortAlias)}</span>${planHtml}`
              + renderLiveQuotaPillsHtml(badges);
          }
        }
      }
    }
  } else {
    const entries = getProfileLiveQuotaEntries(state.user, nowSec);
    if (entries.length > 0) {
      const inlineEntries = entries.slice(0, PROFILE_QUOTA_MAX_INLINE);
      overflowEntries = entries.slice(PROFILE_QUOTA_MAX_INLINE);
      const inlineHtml = inlineEntries.map(({ accountId, meta, badges }) => {
        const primary = badges.find((b) => b.kind === '7d') || badges[0];
        const shortAlias = formatCompactQuotaAlias(meta.alias);
        const planTag = accountPlanTag(accountId) || normalizePlanTag(meta.plan || primary.plan, meta.provider);
        const badgeText = formatAgentPlanBadge(meta.provider, planTag);
        const showBadge = Boolean(badgeText && !(!planTag && aliasHasProviderTag(shortAlias, badgeText)));
        const planHtml = showBadge
          ? `<span class="share-plan-tag profile-quota-plan-tag ${planTierClass(badgeText)}">${esc(badgeText)}</span>`
          : '';
        const isShareAccount = accountById.has(accountId);
        const isActive = isProfileQuotaEntryActive({ accountId, meta });
        const tip = buildCompactQuotaChipTooltip(meta, badges, isShareAccount);
        const acctHtml = showBadge ? esc(shortAlias) : `${esc(shortAlias)}:`;
        return `<button type="button" class="quota-live-pill is-clickable tone-${primary.tone}${isActive ? ' is-active' : ''}${primary.isStale ? ' is-stale' : ''}" data-profile-quota-account="${esc(accountId)}" data-profile-quota-provider="${esc(meta.provider)}" title="${esc(tip)}">`
          + `<i class="quota-live-pill-dot" aria-hidden="true"></i>`
          + `<span class="quota-live-pill-acct">${acctHtml}</span> `
          + (planHtml ? planHtml + ' ' : '')
          + `<strong class="quota-live-pill-val">${esc(primary.valPart)}</strong> `
          + `<span class="quota-live-pill-reset">· ${esc(primary.countdownStr)}</span>`
          + (primary.isStale ? `<span class="quota-stale-tag">${esc(primary.staleTag)}</span>` : '')
          + `</button>`;
      }).join('');
      let moreHtml = '';
      if (overflowEntries.length > 0) {
        const activeOverflow = overflowEntries.find((entry) => isProfileQuotaEntryActive(entry)) || null;
        const triggerTitle = activeOverflow
          ? `${t('More active accounts')} (${overflowEntries.length}) · ${activeOverflow.meta.alias}`
          : `${t('More active accounts')} (${overflowEntries.length})`;
        moreHtml = `<button type="button" id="quota-more-trigger" class="quota-live-pill quota-more-trigger is-clickable${activeOverflow ? ' is-active' : ''}" aria-haspopup="menu" aria-expanded="false" aria-controls="quota-more-menu" title="${esc(triggerTitle)}">`
          + (activeOverflow ? '<i class="quota-more-active-dot" aria-hidden="true"></i>' : '')
          + `<span>+${overflowEntries.length} ${esc(t('more'))}</span>`
          + ICON_CHEVRON
          + `</button>`;
      }
      html = inlineHtml + moreHtml;
    }
  }

  lastProfileQuotaOverflowEntries = overflowEntries;

  if (!html) {
    if (openPopoverKind === 'quota') closeQuotaMoreMenu({ restoreFocus: false });
    if (!rowEl.hidden || lastProfileQuotaVisible) {
      rowEl.hidden = true;
      rowEl.innerHTML = '';
      lastProfileQuotaHtml = '';
      lastProfileQuotaVisible = false;
    }
    return;
  }

  rowEl.setAttribute('aria-label', t('Live quota'));
  if (!lastProfileQuotaVisible || rowEl.hidden) {
    rowEl.hidden = false;
    lastProfileQuotaVisible = true;
  }
  if (html !== lastProfileQuotaHtml) {
    rowEl.innerHTML = html;
    lastProfileQuotaHtml = html;
  }

  if (openPopoverKind === 'quota') {
    if (overflowEntries.length === 0) {
      closeQuotaMoreMenu({ restoreFocus: false });
    } else {
      const trigger = $('quota-more-trigger');
      if (trigger) {
        trigger.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');
      }
      const menuEl = $('quota-more-menu');
      const nextMenuHtml = buildQuotaMoreMenuHtml(overflowEntries);
      if (menuEl && nextMenuHtml !== lastQuotaMoreMenuHtml) {
        const prevItems = [...menuEl.querySelectorAll('.quota-more-item')];
        const focusedIdx = prevItems.indexOf(document.activeElement);
        menuEl.innerHTML = nextMenuHtml;
        lastQuotaMoreMenuHtml = nextMenuHtml;
        if (focusedIdx >= 0) {
          const nextItems = [...menuEl.querySelectorAll('.quota-more-item')];
          nextItems[Math.min(focusedIdx, nextItems.length - 1)]?.focus({ preventScroll: true });
        }
      }
    }
  }
}

function refreshLiveQuotaCountdowns(nowSec = Math.floor(Date.now() / 1000)) {
  if (!state.data) return;
  renderProfileQuotaRow(nowSec);
  for (const containerId of ['usage-quota-cycles', 'share-quota-cycles']) {
    const wrap = $(containerId);
    if (!wrap || wrap.hidden) continue;
    const badgesEl = wrap.querySelector('.quota-live-badges[data-quota-live-account]');
    if (!badgesEl) continue;
    const acctId = badgesEl.dataset.quotaLiveAccount;
    const badges = liveAccountQuotaBadges(acctId, nowSec);
    if (badges.length === 0) {
      if (badgesEl.closest('.quota-cycles-head.is-live-only')) {
        wrap.hidden = true;
        wrap.innerHTML = '';
      } else {
        badgesEl.remove();
      }
      continue;
    }
    const nextHtml = renderLiveQuotaPillsHtml(badges);
    if (badgesEl.innerHTML !== nextHtml) badgesEl.innerHTML = nextHtml;
    badgesEl.setAttribute('aria-label', t('Live quota'));
  }
}

function renderQuotaCyclesStrip({ containerEl, kind, series, bands, selectedKey, metric, newest, seriesLabelFn, seriesColorFn, fallbackAccountId = '' }) {
  if (!containerEl) return;
  const hasBands = Boolean(series && bands && bands.length > 0);
  const liveAcctId = hasBands ? series.a : fallbackAccountId;
  const liveBadgesHtml = liveAcctId ? renderLiveQuotaBadgesHtml(liveAcctId) : '';
  if (!hasBands && !liveBadgesHtml) {
    containerEl.hidden = true;
    containerEl.innerHTML = '';
    return;
  }
  const formatCycleStripAlias = (meta) => {
    return String(meta?.alias || '').replace(/\s*\(7d\)\s*$/i, '').trim() || meta?.id || '';
  };
  const cyclePlanBadgeHtml = (acctId, metaObj) => {
    const pt = accountPlanTag(acctId) || normalizePlanTag(metaObj?.plan, metaObj?.provider);
    const badgeText = formatAgentPlanBadge(metaObj?.provider || accountProvider(acctId), pt);
    const cleanAlias = formatCycleStripAlias(metaObj);
    if (!badgeText || (!pt && aliasHasProviderTag(cleanAlias, badgeText))) return '';
    return `<span class="share-plan-tag quota-cycles-plan-tag ${planTierClass(badgeText)}">${esc(badgeText)}</span>`;
  };
  if (!hasBands) {
    const meta = quotaAccountMeta(liveAcctId);
    containerEl.hidden = false;
    containerEl.innerHTML = `<div class="quota-cycles-head is-live-only">`
      + `<div class="quota-cycles-title"><span class="quota-cycles-label">${esc(formatCycleStripAlias(meta))}</span>${cyclePlanBadgeHtml(liveAcctId, meta)}</div>`
      + liveBadgesHtml
      + `</div>`;
    return;
  }
  const meta = quotaAccountMeta(series.a, series);
  const selBand = selectedKey ? bands.find((b) => b.cycleKey === selectedKey) || null : null;
  const detailHtml = selBand ? buildCycleDetailHtml(selBand, kind, metric, seriesLabelFn, seriesColorFn) : '';

  containerEl.hidden = false;
  containerEl.innerHTML = `<div class="quota-cycles-head">`
    + `<div class="quota-cycles-title">`
    + `<span class="quota-cycles-label">${esc(t('Reset cycles'))} · ${esc(formatCycleStripAlias(meta))}</span>`
    + cyclePlanBadgeHtml(series.a, meta)
    + `</div>`
    + liveBadgesHtml
    + `</div>`
    + `<div class="quota-cycle-detail" id="${kind}-quota-cycle-detail"${selBand ? '' : ' hidden=""'}>${detailHtml}</div>`;
}

function setHoveredQuotaBand(kind, cycleKey) {
  const isShare = kind === 'share';
  const nextKey = cycleKey || '';
  const prevKey = isShare ? lastShareHoveredBandKey : lastUsageHoveredBandKey;
  if (nextKey === prevKey) return;
  if (isShare) lastShareHoveredBandKey = nextKey;
  else lastUsageHoveredBandKey = nextKey;

  const svgEl = $(isShare ? 'share-daily-chart' : 'usage-chart');
  if (!svgEl) return;
  svgEl.classList.toggle('is-band-hover', Boolean(nextKey));
  svgEl.querySelectorAll('.quota-band[data-cycle-key]').forEach((el) => {
    el.classList.toggle('is-hovered', Boolean(nextKey && el.dataset.cycleKey === nextKey));
  });
  svgEl.querySelectorAll('.quota-band-header[data-cycle-header]').forEach((el) => {
    el.classList.toggle('is-hovered', Boolean(nextKey && el.dataset.cycleHeader === nextKey));
  });
  svgEl.querySelectorAll('.quota-band-label[data-cycle-label]').forEach((el) => {
    el.classList.toggle('is-hovered', Boolean(nextKey && el.dataset.cycleLabel === nextKey));
  });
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
    svgEl.querySelectorAll('.quota-band-header[data-cycle-header]').forEach((el) => {
      el.classList.toggle('is-selected', Boolean(nextKey && el.dataset.cycleHeader === nextKey));
    });
    svgEl.querySelectorAll('.quota-band-label[data-cycle-label]').forEach((el) => {
      el.classList.toggle('is-selected', Boolean(nextKey && el.dataset.cycleLabel === nextKey));
    });
    svgEl.querySelectorAll('.quota-band-hit[data-band-key]').forEach((el) => {
      el.classList.toggle('is-selected', Boolean(nextKey && el.dataset.bandKey === nextKey));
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

  if (isShare && latestMonthlyShare) {
    renderShareDonut(latestMonthlyShare, { animate: false });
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
  const staleMark = b.isCurrent && b.isStale ? (state.lang === 'zh' ? ' · 旧' : ' · stale') : '';
  const pctPart = b.remPct !== null
    ? (state.lang === 'zh' ? ` (剩 ${Math.round(b.remPct)}%${staleMark})` : ` (${Math.round(b.remPct)}% left${staleMark})`)
    : '';
  return `<div class="chart-tooltip-cycle"><span>${esc(t('Reset cycle'))} ${esc(b.rangeLabel)}${esc(pctPart)}</span></div>`;
}

function quotaTone(pct) {
  return pct >= 85 ? 'danger' : pct >= 60 ? 'warn' : 'ok';
}

function quotaAccountMeta(accountId, fallbackSeries = null) {
  const qMeta = quotaAccountById.get(accountId);
  const aMeta = accountById.get(accountId);
  const provider = qMeta?.provider || aMeta?.provider || fallbackSeries?.pr || (String(accountId).startsWith('codex_') ? 'codex' : 'antigravity');
  const plan = pickBestRawPlan([aMeta?.plan, qMeta?.plan, fallbackSeries?.plan], provider);
  return {
    id: accountId,
    alias: qMeta?.alias || aMeta?.alias || accountId,
    provider,
    plan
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

function getSortedSeriesWindows(series) {
  if (!series || !Array.isArray(series.w)) return [];
  return series.w.slice().sort((a, b) => ((a.r || 0) - (b.r || 0)) || ((a.s || 0) - (b.s || 0)));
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

function getShareDeviceAccountIds() {
  if (state.tab !== 'share' || state.user !== 'all') return null;
  if (state.shareScope.startsWith('account:')) {
    const acctId = state.shareScope.slice(8);
    return acctId ? [acctId] : null;
  }
  if (state.shareScope.startsWith('group:')) {
    const group = (state.data?.groups || []).find((g) => g.id === state.shareScope.slice(6));
    if (group?.mode === 'accounts') {
      const ids = (group.accounts || []).filter((id) => id && id !== 'unattributed');
      return ids.length > 0 ? ids : null;
    }
  }
  return null;
}

function renderDevices() {
  const isShareMode = state.tab === 'share' && state.user === 'all';
  const shareAccountIds = getShareDeviceAccountIds();
  const allUsers = state.data?.users || [];
  let baseList;
  if (shareAccountIds) {
    const acctSet = new Set(shareAccountIds);
    baseList = allDevicesList.filter((device) => {
      const hist = device.accountHistory;
      if (!hist || typeof hist !== 'object') return false;
      for (const acctId of acctSet) {
        const rows = hist[acctId];
        if (Array.isArray(rows) && rows.some((r) => (r?.tokens || 0) > 0 || (r?.cost || 0) > 0)) return true;
      }
      return false;
    });
  } else {
    baseList = isShareMode
      ? allDevicesList
      : users().flatMap((user) => user.devices.map((device) => ({ ...device, owner: user.name, ownerId: user.id })));
  }
  const filterUsers = shareAccountIds
    ? (() => {
      const ownerIds = new Set(baseList.map((d) => d.ownerId).filter(Boolean));
      return allUsers.filter((u) => ownerIds.has(u.id));
    })()
    : allUsers;
  const showUserFilter = state.user === 'all' && (isShareMode || state.device === 'all') && filterUsers.length > 1;
  const filterWrap = $('devices-user-wrap');
  const filterSelect = $('devices-user');
  if (filterWrap) filterWrap.hidden = !showUserFilter;
  const activeDevicesUser = (showUserFilter && state.devicesUser !== 'all' && filterUsers.some((u) => u.id === state.devicesUser))
    ? state.devicesUser
    : 'all';
  if (showUserFilter && filterSelect) {
    if (state.devicesUser !== 'all' && !userById.has(state.devicesUser)) state.devicesUser = 'all';
    const selKey = `${dataVersion}|${state.lang}|${filterUsers.map((u) => u.id).join(',')}`;
    if (selKey !== lastDevicesUserSelectKey) {
      lastDevicesUserSelectKey = selKey;
      filterSelect.innerHTML = `<option value="all">${esc(t('All'))}</option>`
        + filterUsers.map((u) => `<option value="${esc(u.id)}">${esc(u.name)}</option>`).join('');
    }
    filterSelect.value = activeDevicesUser;
    filterSelect.setAttribute('aria-label', state.lang === 'zh' ? '按用户筛选设备' : 'Filter devices by user');
    syncCustomSelect(filterSelect);
  }
  const list = activeDevicesUser !== 'all'
    ? baseList.filter((device) => device.ownerId === activeDevicesUser)
    : baseList;
  $('devices-total').textContent = list.length + ' ' + t('connected'); $('devices-empty').hidden = list.length > 0;
  const deviceUploads = new Map((uploadData?.users || []).flatMap((user) => user.devices.map((device) => [device.id, device])));
  const trafficTitle = uploadFailed ? t('Traffic unavailable. Last recorded values shown.') : uploadData ? formatDateTime(uploadData.generatedAt, uploadData.timeZone) : '';
  const escTrafficTitle = esc(trafficTitle);
  const labelToday = t('Today'), labelMonth = t('This month'), labelLastSynced = t('Last synced');
  const labelSynced = t('Synced'), labelStale = t('Awaiting sync');
  const labelOutdated = t('Outdated'), labelLegacy = t('Legacy');
  const labelClientVersion = t('Client version'), labelUpToDate = t('Up to date');
  const latestClientVersion = typeof state.data?.latestClientVersion === 'string' ? state.data.latestClientVersion.trim() : '';
  const latestShort = latestClientVersion.slice(0, 8);
  $('devices-list').innerHTML = list.map((device) => {
    const traffic = deviceUploads.get(device.id);
    const trafficRows = `<span class="device-upload-line"><span>${labelToday}</span><strong title="${traffic ? exact(traffic.todayBytes) + ' B' : ''}">${bytes(traffic?.todayBytes)}</strong></span><span class="device-upload-line"><span>${labelMonth}</span><strong title="${traffic ? exact(traffic.monthBytes) + ' B' : ''}">${bytes(traffic?.monthBytes)}</strong></span>`;
    const allTime = device.periods?.allTime;
    const totalTokens = allTime?.totalTokens || 0;
    const costUsd = allTime?.costUsd || 0;
    const devVer = typeof device.clientVersion === 'string' ? device.clientVersion.trim() : '';
    let versionTag = '';
    let versionPill = '';
    if (latestClientVersion) {
      if (devVer && devVer === latestClientVersion) {
        const shortVer = devVer.slice(0, 8);
        const verTitle = state.lang === 'zh'
          ? `${labelClientVersion}: ${devVer} (${labelUpToDate})`
          : `${labelClientVersion}: ${devVer} (latest)`;
        versionTag = ` · <span class="device-version" title="${esc(verTitle)}">v${esc(shortVer)}</span>`;
      } else if (devVer) {
        const shortVer = devVer.slice(0, 8);
        const outdatedTitle = state.lang === 'zh'
          ? `当前 v${shortVer}，最新 v${latestShort}（下次同步自动更新）`
          : `Current v${shortVer}, latest v${latestShort} (auto-updates on next sync)`;
        versionTag = ` · <span class="device-version" title="${esc(outdatedTitle)}">v${esc(shortVer)}</span>`;
        versionPill = `<span class="version-pill is-outdated" title="${esc(outdatedTitle)}">${esc(labelOutdated)}</span>`;
      } else {
        const legacyTitle = state.lang === 'zh'
          ? '旧版客户端（不支持自动更新，建议按最新 Skill 升级一次）'
          : 'Legacy client (auto-update unsupported; upgrade once using the latest skill)';
        versionPill = `<span class="version-pill is-legacy" title="${esc(legacyTitle)}">${esc(labelLegacy)}</span>`;
      }
    }
    const statusPill = `<span class="status-pill${device.stale ? ' stale' : ''}">${device.stale ? labelStale : labelSynced}</span>`;
    const statusHtml = versionPill ? `<span class="device-status-group">${statusPill}${versionPill}</span>` : statusPill;
    const ownerHtml = device.ownerId && userById.has(device.ownerId) && state.user !== device.ownerId
      ? `<button type="button" class="user-jump-link device-owner-link" data-user="${esc(device.ownerId)}" title="${esc(userJumpTitle(device.owner))}">${esc(device.owner)}</button>`
      : esc(device.owner);
    return `<tr><td><span class="device-title">${esc(device.name)}</span><span class="device-subtitle">${esc(device.platform)}${versionTag} · ${labelLastSynced} ${relative(device.updatedAt)}</span></td><td>${ownerHtml}</td><td>${statusHtml}</td><td title="${exact(totalTokens)}">${compact(totalTokens)}</td><td>${money(costUsd)}</td><td>${device.activeDays ?? '—'}</td><td class="device-upload-cell" title="${escTrafficTitle}">${trafficRows}</td></tr>`;
  }).join('');
}

function renderControls({ includeNav = false, navImmediate = false, immediateAll = false } = {}) {
  const tabChanged = state.tab !== lastTab;
  const userChanged = state.user !== lastUserForControls;
  lastTab = state.tab;
  lastUserForControls = state.user;
  const shareTabBtn = $('tab-share');
  if (shareTabBtn) shareTabBtn.hidden = state.user !== 'all';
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
  const viewToolbar = document.querySelector('.view-toolbar');
  if (viewToolbar) viewToolbar.dataset.activeTab = state.tab;
  const rangeTabs = document.querySelector('.range-tabs-toolbar');
  if (rangeTabs) rangeTabs.hidden = state.tab === 'share';
  if (tabChanged) triggerViewReveal(state.tab === 'usage' ? $('usage-view') : state.tab === 'models' ? $('models-view') : $('share-view'));
  const items = [];
  if (includeNav) items.push({ container: $('user-tabs'), selector: 'button.active', indicatorClass: 'nav-indicator', immediate: immediateAll || navImmediate });
  document.querySelectorAll('.segmented').forEach((seg) => {
    const snapSeg = immediateAll
      || (userChanged && seg.classList.contains('section-tabs'))
      || (tabChanged && (seg.closest('#usage-view') !== null || seg.closest('#share-view') !== null));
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
      renderDevices();
      return;
    }
    renderMonthlyShare();
    dirtyViews.share = false;
  }
}

function validateStateForData() {
  let contextChanged = false;
  if (state.user !== 'all' && !userById.has(state.user)) {
    state.user = 'all';
    contextChanged = true;
  }
  if (!VALID_TABS.includes(state.tab)) {
    state.tab = 'usage';
  }
  if (state.user !== 'all' && state.tab === 'share') {
    state.tab = 'usage';
  }
  if (state.device !== 'all' && !deviceIndexByScope.get(state.user)?.has(state.device)) {
    state.device = 'all';
  }
  if (state.devicesUser !== 'all' && !userById.has(state.devicesUser)) {
    state.devicesUser = 'all';
  }
  if (state.year !== 'recent') {
    const nowYear = today().slice(0, 4);
    const yearSet = new Set([nowYear]);
    for (const date of mergeRows().keys()) yearSet.add(date.slice(0, 4));
    if (!yearSet.has(state.year)) state.year = 'recent';
  }
  if (!VALID_CHART_GROUPS.includes(state.chartGroup)) {
    state.chartGroup = 'model';
    contextChanged = true;
  }
  if (!VALID_OVERVIEW_CHART_GROUPS.includes(state.overviewChartGroup)) {
    state.overviewChartGroup = 'user';
    contextChanged = true;
  }
  if (state.user !== 'all' && state.chartGroup === 'account' && !userHasAccounts(state.user)) {
    state.chartGroup = 'model';
    contextChanged = true;
  }
  if (state.user === 'all' && state.overviewChartGroup === 'account' && !anyUserHasAccounts()) {
    state.overviewChartGroup = 'user';
    contextChanged = true;
  }
  if (state.provider !== 'all') {
    const clients = periodSummary('lifetime').clients || {};
    if (!Object.hasOwn(clients, state.provider)) {
      state.provider = 'all';
      contextChanged = true;
    }
  }
  ensureValidChartQuotaOverlay();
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
  flushActiveTab();
  hasStaleQuotaQueryParams = false;
  syncUrl();
  if (state.tab !== 'share' || state.user !== 'all') renderDevices();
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
      refreshLiveQuotaCountdowns();
      $('notice').hidden = true;
      return;
    }
    const next = await response.json();
    if (!etag && state.data && next?.generatedAt && next.generatedAt === state.data.generatedAt && next.schemaVersion === state.data.schemaVersion) {
      refreshLiveQuotaCountdowns();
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
  const selectOptBtn = event.target.closest('#ui-select-menu .ui-select-option');
  if (selectOptBtn && !selectOptBtn.disabled) {
    commitCustomSelectValue(selectOptBtn.dataset.selectValue);
    return;
  }
  const selectTrigger = event.target.closest('.ui-select-trigger');
  if (selectTrigger && !selectTrigger.disabled) {
    const selectEl = selectTrigger.dataset.selectFor ? $(selectTrigger.dataset.selectFor) : null;
    const entry = selectEl ? customSelectMap.get(selectEl) : null;
    if (entry) {
      if (openPopoverKind === 'select' && activeSelectEntry === entry) closeCustomSelect({ restoreFocus: true });
      else openCustomSelect(entry, 'selected');
    }
    return;
  }
  const labelFor = event.target.closest('label[for]');
  if (labelFor) {
    const targetSelect = $(labelFor.htmlFor);
    const entry = targetSelect ? customSelectMap.get(targetSelect) : null;
    if (entry) {
      event.preventDefault();
      if (openPopoverKind === 'select' && activeSelectEntry === entry) closeCustomSelect({ restoreFocus: true });
      else openCustomSelect(entry, 'selected');
      return;
    }
  }
  const quotaMoreTrigger = event.target.closest('#quota-more-trigger');
  if (quotaMoreTrigger && !quotaMoreTrigger.disabled) {
    if (openPopoverKind === 'quota') closeQuotaMoreMenu({ restoreFocus: false });
    else openQuotaMoreMenu('none');
    return;
  }
  const target = event.target.closest('[data-profile-quota-account],[data-unattr-user],[data-user],[data-tab],[data-period],[data-view],[data-metric],[data-share-metric],[data-share-curve],[data-share-scope],[data-share-series],[data-share-cycle],[data-usage-cycle],[data-day],[data-sort],[data-series],[data-share-user],#share-select-all,#share-invert-selection,#share-deselect-all,#share-legend-hide-all,#share-legend-invert,#share-legend-reset,#legend-more,#legend-hide-all,#legend-invert,#legend-reset');
  if (!target || target.disabled || !state.data) return;
  if (target.dataset.unattrUser !== undefined) {
    const uid = target.dataset.unattrUser;
    if (!uid || !userById.has(uid)) return;
    const targetMonth = (target.dataset.unattrMonth || state.shareMonth || '').trim();
    const nowMonth = today().slice(0, 7);
    const prevMonth = shift(nowMonth + '-01', -1).slice(0, 7);
    const nextPeriod = targetMonth === nowMonth
      ? 'month'
      : targetMonth === prevMonth
        ? 'last-month'
        : 'lifetime';
    closeAllPopovers({ restoreFocus: false });
    hideShareChartTooltip();
    state.user = uid;
    state.tab = 'usage';
    state.device = 'all';
    state.provider = 'all';
    state.chartGroup = 'account';
    state.period = nextPeriod;
    state.showAllLegend = false;
    state.usageSelectedCycleKey = '';
    state.day = bounds(nextPeriod)[1];
    ensureValidChartQuotaOverlay();
    restoreHiddenSeriesForContext();
    state.hiddenSeries.delete('unattributed');
    savePrefs();
    syncUrl({ push: true });
    render();
    const chartPanel = $('usage-chart')?.closest('.chart-panel') || $('usage-chart');
    if (chartPanel?.scrollIntoView) {
      requestAnimationFrame(() => {
        const r = chartPanel.getBoundingClientRect();
        if (r.top < 0 || r.top > window.innerHeight * 0.65) {
          chartPanel.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
        }
      });
    }
    return;
  }
  if (target.dataset.profileQuotaAccount !== undefined) {
    const accountId = target.dataset.profileQuotaAccount;
    const provider = target.dataset.profileQuotaProvider || '';
    closeQuotaMoreMenu({ restoreFocus: false });
    activateProfileQuotaAccount(accountId, provider);
    return;
  }
  if (target.dataset.shareCycle !== undefined) {
    toggleQuotaCycleSelection('share', target.dataset.shareCycle);
    return;
  }
  if (target.dataset.usageCycle !== undefined) {
    toggleQuotaCycleSelection('usage', target.dataset.usageCycle);
    return;
  }
  if (target.dataset.shareScope !== undefined) {
    const nextScope = target.dataset.shareScope;
    if (state.shareScope === nextScope) return;
    state.shareScope = nextScope;
    state.shareSelectedCycleKey = '';
    syncClientForGroup(state.shareScope);
    savePrefs();
    renderMonthlyShare({ pushHistory: true });
    return;
  }
  if (target.dataset.shareMetric !== undefined) {
    if (state.shareMetric === target.dataset.shareMetric) return;
    state.shareMetric = target.dataset.shareMetric;
    savePrefs();
    syncShareSegmentedIndicators(false);
    if (latestMonthlyShare) {
      renderShareKpisAndBar(latestMonthlyShare);
      renderShareChart();
      renderShareDonut(latestMonthlyShare);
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
  if (target.id === 'share-legend-invert') {
    const restoreFocus = target.matches(':focus-visible');
    for (const id of state.shareChartOrder) {
      if (state.shareHiddenUsers.has(id)) state.shareHiddenUsers.delete(id);
      else state.shareHiddenUsers.add(id);
    }
    savePrefs();
    renderShareChart({ animate: false });
    if (restoreFocus) ($('share-legend-invert') || $('share-chart-legend').querySelector('button[data-share-series]'))?.focus({ preventScroll: true });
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
  if (target.id === 'share-invert-selection') {
    for (const u of state.data.users || []) {
      if (state.shareSelectedUsers.has(u.id)) state.shareSelectedUsers.delete(u.id);
      else state.shareSelectedUsers.add(u.id);
    }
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
  if (target.id === 'legend-invert') {
    const restoreFocus = target.matches(':focus-visible');
    for (const label of state.chartOrder) {
      if (state.hiddenSeries.has(label)) state.hiddenSeries.delete(label);
      else state.hiddenSeries.add(label);
    }
    savePrefs();
    renderChart({ animate: false });
    if (restoreFocus) ($('legend-invert') || $('chart-legend').querySelector('button[data-series]'))?.focus({ preventScroll: true });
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
    if (!VALID_TABS.includes(nextTab)) return;
    if (nextTab === 'share' && state.user !== 'all') return;
    if (state.tab === nextTab) return;
    closeAllPopovers({ restoreFocus: false });
    const prevTab = state.tab;
    if (prevTab === 'usage') {
      if (heat3dRaf) { cancelAnimationFrame(heat3dRaf); heat3dRaf = 0; }
      if (heat3dDrawRaf) { cancelAnimationFrame(heat3dDrawRaf); heat3dDrawRaf = 0; }
      stopHeat3dMotion();
      hideChartTooltip();
    } else if (prevTab === 'share') {
      hideShareChartTooltip();
    }
    state.tab = nextTab;
    savePrefs();
    syncUrl({ push: true });
    if (prevTab === 'share') renderProfile({ syncNav: false });
    else if (nextTab !== 'share') renderProfileQuotaRow();
    if (prevTab === 'share') renderDevices();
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
    syncUrl({ push: true });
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
    const uid = target.dataset.user;
    if (!uid || (uid !== 'all' && !userById.has(uid)) || state.user === uid) return;
    const fromJumpLink = target.classList.contains('user-jump-link');
    closeAllPopovers({ restoreFocus: false });
    hideShareChartTooltip();
    state.user = uid;
    if (state.user !== 'all' && state.tab === 'share') state.tab = 'usage';
    state.usageSelectedCycleKey = '';
    state.device = 'all';
    state.provider = 'all';
    state.showAllLegend = false;
    if (state.user !== 'all' && state.chartGroup === 'account' && !userHasAccounts(state.user)) state.chartGroup = 'model';
    if (state.user === 'all' && state.overviewChartGroup === 'account' && !anyUserHasAccounts()) state.overviewChartGroup = 'user';
    ensureValidChartQuotaOverlay();
    restoreHiddenSeriesForContext();
    state.day = heatDays().end;
    savePrefs();
    syncUrl({ push: true });
    render();
    if (fromJumpLink && window.scrollY > 80) {
      window.scrollTo(0, 0);
    }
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
  syncUrl({ push: true });
  render();
});
$('devices-user')?.addEventListener('change', (event) => {
  state.devicesUser = event.target.value;
  savePrefs();
  renderDevices();
});
$('heat-color').addEventListener('change', (event) => { state.color = event.target.value; savePrefs(); renderHeat(); });
$('chart-display').addEventListener('change', (event) => { state.average = event.target.value === 'average'; savePrefs(); renderChart(); });
$('chart-group').addEventListener('change', (event) => {
  const next = event.target.value;
  if (state.user === 'all') {
    if (!VALID_OVERVIEW_CHART_GROUPS.includes(next)) return;
    state.overviewChartGroup = next;
  } else {
    if (!VALID_CHART_GROUPS.includes(next)) return;
    state.chartGroup = next;
  }
  state.showAllLegend = false;
  state.usageSelectedCycleKey = '';
  restoreHiddenSeriesForContext();
  savePrefs();
  syncUrl();
  renderChart();
});
$('chart-provider').addEventListener('change', (event) => {
  state.provider = event.target.value;
  state.usageSelectedCycleKey = '';
  restoreHiddenSeriesForContext();
  savePrefs();
  syncUrl();
  renderChart();
});
$('chart-quota-overlay').addEventListener('change', (event) => {
  state.chartQuotaOverlay = event.target.value;
  state.usageSelectedCycleKey = '';
  savePrefs();
  renderChart({ animate: false });
  renderProfileQuotaRow();
});
$('newest-first').addEventListener('change', (event) => { state.newest = event.target.checked; savePrefs(); renderChart(); });
$('usage-chart').addEventListener('pointerdown', (event) => {
  lastUsagePointerType = event.pointerType || '';
});
$('usage-chart').addEventListener('pointerenter', (event) => { if (event.pointerType !== 'touch') measureChartRect(); });
$('usage-chart').addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch' || !state.chartRows.length) return;
  const hitEl = event.target.closest?.('rect.quota-band-hit[data-band-kind="usage"]');
  if (hitEl?.dataset?.bandKey) {
    setHoveredQuotaBand('usage', hitEl.dataset.bandKey);
    hideChartTooltip();
    return;
  }
  pendingChartMove = { x: event.clientX, y: event.clientY };
  if (chartMoveRaf) return;
  chartMoveRaf = requestAnimationFrame(() => {
    chartMoveRaf = 0;
    if (!pendingChartMove) return;
    const { x, y } = pendingChartMove;
    pendingChartMove = null;
    if (state.usageActiveBands.length > 0) {
      const pt = usageChartLocalCoords(x, y);
      const plotTop = state.chartPlot.top || 38;
      const bandTop = state.chartPlot.bandTop ?? 4;
      const plotBottom = state.chartPlot.bottom || 246;
      const band = (pt && pt.y >= bandTop && pt.y <= plotBottom) ? findBandAtLocalX(state.usageActiveBands, pt.x) : null;
      setHoveredQuotaBand('usage', band ? band.cycleKey : '');
      if (pt && pt.y < plotTop) {
        hideChartTooltip();
        return;
      }
    } else {
      setHoveredQuotaBand('usage', '');
    }
    const idx = chartIndexFromClientX(x);
    if (idx !== lastHoveredIndex) inspectChart(idx, x);
  });
});
$('usage-chart').addEventListener('pointerleave', (event) => {
  if (event.pointerType !== 'touch') {
    setHoveredQuotaBand('usage', '');
    hideChartTooltip();
  }
});
$('usage-chart').addEventListener('pointercancel', () => {
  setHoveredQuotaBand('usage', '');
  hideChartTooltip();
});
$('usage-chart').addEventListener('click', (event) => {
  const hitEl = event.target.closest?.('rect.quota-band-hit[data-band-kind="usage"]');
  if (hitEl && hitEl.dataset.bandKey) {
    hideChartTooltip();
    toggleQuotaCycleSelection('usage', hitEl.dataset.bandKey);
    return;
  }
  measureChartRect();
  const index = chartIndexFromClientX(event.clientX), row = state.chartRows[index];
  if (state.usageActiveBands.length > 0 && lastUsagePointerType !== 'touch') {
    const pt = usageChartLocalCoords(event.clientX, event.clientY);
    const plotTop = state.chartPlot.top || 38;
    const bandTop = state.chartPlot.bandTop ?? 4;
    const plotLeft = state.chartPlot.left ?? 50;
    const plotRight = plotLeft + (state.chartPlot.width || 0);
    if (pt && pt.x >= plotLeft && pt.x <= plotRight && pt.y >= bandTop) {
      let band = findBandAtLocalX(state.usageActiveBands, pt.x);
      if (!band && pt.y >= plotTop && row) {
        band = findBandForDate(state.usageActiveBands, row.date);
      }
      if (band) {
        toggleQuotaCycleSelection('usage', band.cycleKey);
        if (pt.y < plotTop) {
          hideChartTooltip();
          return;
        }
        if (row) { selectHeatDayInPlace(row.date); renderDay(); }
        return;
      }
    }
  }
  if (state.usageSelectedCycleKey) {
    const pt = lastUsagePointerType === 'touch' ? usageChartLocalCoords(event.clientX, event.clientY) : null;
    if (lastUsagePointerType !== 'touch' || !pt || !findBandAtLocalX(state.usageActiveBands, pt.x)) {
      toggleQuotaCycleSelection('usage', '');
    }
  }
  if (row) { inspectChart(index, event.clientX); selectHeatDayInPlace(row.date); renderDay(); }
});
$('usage-chart').addEventListener('keydown', (event) => { let index = Number(event.currentTarget.dataset.index || 0); if (event.key === 'ArrowRight') index++; else if (event.key === 'ArrowLeft') index--; else if (event.key === 'Home') index = 0; else if (event.key === 'End') index = state.chartRows.length - 1; else if (event.key === 'Escape') { hideChartTooltip(); if (state.usageSelectedCycleKey) toggleQuotaCycleSelection('usage', ''); return; } else return; event.preventDefault(); inspectChart(Math.max(0, Math.min(state.chartRows.length - 1, index))); });
$('share-daily-chart').addEventListener('pointerdown', (event) => {
  lastSharePointerType = event.pointerType || '';
});
$('share-daily-chart').addEventListener('pointerenter', (event) => { if (event.pointerType !== 'touch') measureShareChartRect(); });
$('share-daily-chart').addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch' || !state.shareChartRows.length) return;
  const hitEl = event.target.closest?.('rect.quota-band-hit[data-band-kind="share"]');
  if (hitEl?.dataset?.bandKey) {
    setHoveredQuotaBand('share', hitEl.dataset.bandKey);
    hideShareChartTooltip();
    return;
  }
  pendingShareChartMove = { x: event.clientX, y: event.clientY };
  if (shareChartMoveRaf) return;
  shareChartMoveRaf = requestAnimationFrame(() => {
    shareChartMoveRaf = 0;
    if (!pendingShareChartMove) return;
    const { x, y } = pendingShareChartMove;
    pendingShareChartMove = null;
    if (state.shareActiveBands.length > 0) {
      const pt = shareChartLocalCoords(x, y);
      const plotTop = state.shareChartPlot.top || 38;
      const bandTop = state.shareChartPlot.bandTop ?? 4;
      const plotBottom = state.shareChartPlot.bottom || 224;
      const band = (pt && pt.y >= bandTop && pt.y <= plotBottom) ? findShareBandAtLocalX(pt.x) : null;
      setHoveredQuotaBand('share', band ? band.cycleKey : '');
      if (pt && pt.y < plotTop) {
        hideShareChartTooltip();
        return;
      }
    } else {
      setHoveredQuotaBand('share', '');
    }
    const idx = shareChartIndexFromClientX(x);
    if (idx !== lastShareHoveredIndex) inspectShareChart(idx, x);
  });
});
$('share-daily-chart').addEventListener('pointerleave', (event) => {
  if (event.pointerType !== 'touch') {
    setHoveredQuotaBand('share', '');
    hideShareChartTooltip();
  }
});
$('share-daily-chart').addEventListener('pointercancel', () => {
  setHoveredQuotaBand('share', '');
  hideShareChartTooltip();
});
$('share-daily-chart').addEventListener('click', (event) => {
  const hitEl = event.target.closest?.('rect.quota-band-hit[data-band-kind="share"]');
  if (hitEl && hitEl.dataset.bandKey) {
    hideShareChartTooltip();
    toggleQuotaCycleSelection('share', hitEl.dataset.bandKey);
    return;
  }
  measureShareChartRect();
  if (state.shareActiveBands.length > 0 && lastSharePointerType !== 'touch') {
    const pt = shareChartLocalCoords(event.clientX, event.clientY);
    const plotTop = state.shareChartPlot.top || 38;
    const plotLeft = state.shareChartPlot.left ?? 50;
    const plotRight = plotLeft + (state.shareChartPlot.width || 0);
    if (pt && pt.x >= plotLeft && pt.x <= plotRight && pt.y >= (state.shareChartPlot.bandTop ?? 4)) {
      let band = findShareBandAtLocalX(pt.x);
      if (!band && pt.y >= plotTop) {
        const idx = shareChartIndexFromClientX(event.clientX);
        const row = state.shareChartRows[idx];
        if (row) band = findBandForDate(state.shareActiveBands, row.date);
      }
      if (band) {
        toggleQuotaCycleSelection('share', band.cycleKey);
        return;
      }
    }
  }
  if (state.shareSelectedCycleKey) {
    const pt = lastSharePointerType === 'touch' ? shareChartLocalCoords(event.clientX, event.clientY) : null;
    if (lastSharePointerType !== 'touch' || !pt || !findShareBandAtLocalX(pt.x)) {
      toggleQuotaCycleSelection('share', '');
    }
  }
  const index = shareChartIndexFromClientX(event.clientX);
  if (state.shareChartRows[index]) inspectShareChart(index, event.clientX);
});
$('share-daily-chart').addEventListener('keydown', (event) => {
  if (!state.shareChartRows.length) return;
  let index = Number(event.currentTarget.dataset.index || 0);
  if (event.key === 'ArrowRight') index++;
  else if (event.key === 'ArrowLeft') index--;
  else if (event.key === 'Home') index = 0;
  else if (event.key === 'End') index = state.shareChartRows.length - 1;
  else if (event.key === 'Escape') {
    hideShareChartTooltip();
    if (state.shareSelectedCycleKey) toggleQuotaCycleSelection('share', '');
    return;
  }
  else return;
  event.preventDefault();
  inspectShareChart(Math.max(0, Math.min(state.shareChartRows.length - 1, index)));
});
const CYCLE_BLANK_IGNORE_SEL = 'button,a,input,select,label,[role="button"],[role="option"],[role="menuitem"],.ui-select,#usage-chart,#usage-quota-cycle-detail,#chart-tooltip,#share-daily-chart,#share-quota-cycle-detail,#share-chart-tooltip';
$('usage-chart')?.closest?.('.chart-panel')?.addEventListener('click', (event) => {
  if (!state.usageSelectedCycleKey) return;
  if (event.target.closest?.(CYCLE_BLANK_IGNORE_SEL)) return;
  if (window.getSelection?.()?.toString?.()) return;
  toggleQuotaCycleSelection('usage', '');
});
$('share-view')?.addEventListener('click', (event) => {
  if (!state.shareSelectedCycleKey) return;
  if (event.target.closest?.(CYCLE_BLANK_IGNORE_SEL)) return;
  if (window.getSelection?.()?.toString?.()) return;
  toggleQuotaCycleSelection('share', '');
});
document.addEventListener('pointerdown', (event) => {
  if (!event.target.closest('#usage-chart,#chart-tooltip')) hideChartTooltip();
  if (!event.target.closest('#share-daily-chart,#share-chart-tooltip')) hideShareChartTooltip();
  if (openPopoverKind === 'select' && activeSelectEntry) {
    const menuEl = $('ui-select-menu');
    const parentLabel = activeSelectEntry.wrapper.closest('label');
    const labelFor = event.target.closest('label[for]');
    const isOwnLabel = Boolean(parentLabel && parentLabel.contains(event.target))
      || Boolean(labelFor && labelFor.htmlFor === activeSelectEntry.select.id);
    if ((!menuEl || !menuEl.contains(event.target)) && !activeSelectEntry.trigger.contains(event.target) && !isOwnLabel) {
      closeCustomSelect({ restoreFocus: false });
    }
  } else if (openPopoverKind === 'quota') {
    const menuEl = $('quota-more-menu');
    const trigger = $('quota-more-trigger');
    if ((!menuEl || !menuEl.contains(event.target)) && (!trigger || !trigger.contains(event.target))) {
      closeQuotaMoreMenu({ restoreFocus: false });
    }
  }
});
$('ui-select-menu')?.addEventListener('pointerdown', (event) => {
  if (event.target.closest('.ui-select-option')) event.preventDefault();
});
$('ui-select-menu')?.addEventListener('pointermove', (event) => {
  if (openPopoverKind !== 'select') return;
  const optBtn = event.target.closest('.ui-select-option:not(:disabled)');
  if (!optBtn) return;
  const idx = activeSelectOptionBtns.indexOf(optBtn);
  if (idx >= 0 && idx !== activeSelectHighlightIdx) setSelectHighlight(idx, { scroll: false });
});
document.addEventListener('change', (event) => {
  if (event.target?.matches?.('select.ui-select-native')) syncCustomSelect(event.target);
});
document.addEventListener('keydown', (event) => {
  if (openPopoverKind === 'select' && activeSelectEntry) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeCustomSelect({ restoreFocus: true });
      return;
    }
    if (event.key === 'Tab') {
      closeCustomSelect({ restoreFocus: false });
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelectHighlight(activeSelectHighlightIdx + 1);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelectHighlight(activeSelectHighlightIdx - 1);
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      setSelectHighlight(0);
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      setSelectHighlight(activeSelectOptionBtns.length - 1);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const btn = activeSelectOptionBtns[activeSelectHighlightIdx];
      if (btn) commitCustomSelectValue(btn.dataset.selectValue);
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      selectTypeaheadBuf += event.key.toLowerCase();
      clearTimeout(selectTypeaheadTimer);
      selectTypeaheadTimer = setTimeout(() => { selectTypeaheadBuf = ''; }, 500);
      const start = Math.max(0, activeSelectHighlightIdx);
      const total = activeSelectOptionBtns.length;
      for (let i = 0; i < total; i++) {
        const idx = (start + i) % total;
        const text = (activeSelectOptionBtns[idx].querySelector('.ui-select-option-label')?.textContent || '').trim().toLowerCase();
        if (text.startsWith(selectTypeaheadBuf)) {
          setSelectHighlight(idx);
          break;
        }
      }
      return;
    }
    return;
  }
  if (openPopoverKind === 'quota') {
    const menuEl = $('quota-more-menu');
    const items = menuEl ? [...menuEl.querySelectorAll('.quota-more-item:not(:disabled)')] : [];
    const curIdx = items.indexOf(document.activeElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      closeQuotaMoreMenu({ restoreFocus: true });
      return;
    }
    if (event.key === 'Tab') {
      const trigger = $('quota-more-trigger');
      closeQuotaMoreMenu({ restoreFocus: false });
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
      return;
    }
    if (!items.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      items[(curIdx + 1 + items.length) % items.length]?.focus();
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      items[curIdx <= 0 ? items.length - 1 : curIdx - 1]?.focus();
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      items[0]?.focus();
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1]?.focus();
      return;
    }
    if ((event.key === 'Enter' || event.key === ' ') && curIdx >= 0) {
      event.preventDefault();
      items[curIdx].click();
      return;
    }
    return;
  }
  const trigger = event.target?.closest?.('.ui-select-trigger');
  if (trigger && !trigger.disabled) {
    const selectEl = trigger.dataset.selectFor ? $(trigger.dataset.selectFor) : null;
    const entry = selectEl ? customSelectMap.get(selectEl) : null;
    if (!entry) return;
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      openCustomSelect(entry, 'selected');
    } else if (event.key === 'Home') {
      event.preventDefault();
      openCustomSelect(entry, 'first');
    } else if (event.key === 'End') {
      event.preventDefault();
      openCustomSelect(entry, 'last');
    }
    return;
  }
  const quotaTrigger = event.target?.closest?.('#quota-more-trigger');
  if (quotaTrigger && !quotaTrigger.disabled) {
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
      event.preventDefault();
      openQuotaMoreMenu('first');
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      openQuotaMoreMenu('last');
    }
  }
});
window.addEventListener('scroll', (event) => {
  if (!openPopoverKind) return;
  if (openPopoverKind === 'select') {
    const menuEl = $('ui-select-menu');
    if (menuEl && (event.target === menuEl || menuEl.contains(event.target))) return;
  } else if (openPopoverKind === 'quota') {
    const menuEl = $('quota-more-menu');
    if (menuEl && (event.target === menuEl || menuEl.contains(event.target))) return;
  }
  const isViewportScroll = event.target === document
    || event.target === document.documentElement
    || event.target === document.body
    || event.target === window;
  if (isViewportScroll && Math.abs(window.scrollX - popoverOpenedScrollX) <= 2 && Math.abs(window.scrollY - popoverOpenedScrollY) <= 2) {
    return;
  }
  closeAllPopovers({ restoreFocus: false });
}, { capture: true, passive: true });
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
  renderMonthlyShare({ pushHistory: true });
});
$('share-month').addEventListener('change', (event) => {
  state.shareMonth = event.target.value;
  state.shareSelectedCycleKey = '';
  renderMonthlyShare({ pushHistory: true });
  savePrefs();
});
$('share-client').addEventListener('change', (event) => {
  state.shareClient = event.target.value;
  state.shareSelectedCycleKey = '';
  savePrefs();
  renderMonthlyShare({ pushHistory: true });
});
$('share-show-cycles').addEventListener('change', (event) => {
  state.shareShowCycles = event.target.checked;
  if (!state.shareShowCycles) state.shareSelectedCycleKey = '';
  savePrefs();
  renderShareChart({ animate: false });
  if (latestMonthlyShare) renderShareDonut(latestMonthlyShare, { animate: false });
});
let shareCopyTimer = 0;
$('share-copy').addEventListener('click', async () => {
  if (!latestMonthlyShare) return;
  const r = latestMonthlyShare;
  const isAcctMode = r.mode === 'accounts';
  const provLabel = r.provider === 'codex'
    ? 'Codex'
    : r.provider === 'antigravity'
      ? 'AGY'
      : t('Shared accounts');
  const acctMeta = r.planBadge || [provLabel, r.planTag].filter(Boolean).join(' ');
  const toolNote = isAcctMode
    ? acctMeta
    : r.clientFilter === 'all'
      ? t('All tools')
      : r.clientFilter === 'agy_gemini'
        ? 'AGY + Gemini'
        : (LABELS[r.clientFilter] || r.clientFilter);
  const scopeTitle = isAcctMode && acctMeta
    ? `${r.scopeLabel} (${acctMeta})`
    : r.scopeLabel;
  const header = isAcctMode
    ? (state.lang === 'zh'
      ? `【${scopeTitle} · ${r.month} 月度用量占比】\n总计：${exact(r.totalTokens)} tokens（估算 ${money(r.totalCostUsd)}）`
      : `[${scopeTitle} · ${r.month} Monthly Usage Share]\nTotal: ${exact(r.totalTokens)} tokens (${money(r.totalCostUsd)})`)
    : (state.lang === 'zh'
      ? `【${r.scopeLabel} · ${r.month} 月度用量占比（${toolNote}）】\n总计：${exact(r.totalTokens)} tokens（估算 ${money(r.totalCostUsd)}）`
      : `[${r.scopeLabel} · ${r.month} Monthly Usage Share (${toolNote})]\nTotal: ${exact(r.totalTokens)} tokens (${money(r.totalCostUsd)})`);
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
  } else if (state.tab === 'share') {
    dirtyUsage.chart = true;
    dirtyViews.usage = true;
    const shareSvg = $('share-daily-chart');
    const nextShareWidth = shareSvg ? Math.round(shareSvg.getBoundingClientRect().width) : 0;
    if (nextShareWidth > 0 && nextShareWidth !== lastShareChartRenderWidth) renderShareChart({ animate: false });
  } else {
    dirtyUsage.chart = true;
    dirtyViews.usage = true;
    dirtyViews.share = true;
  }
  syncAllIndicators(true);
}
window.addEventListener('resize', () => {
  closeAllPopovers({ restoreFocus: false });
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
  if (document.hidden) return;
  if (Date.now() - lastRefreshAt >= 60000) {
    refresh();
    refreshUploads();
  } else if (state.data) {
    refreshLiveQuotaCountdowns();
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
  syncAllCustomSelects();
}
$('language-toggle').addEventListener('click', () => { closeAllPopovers({ restoreFocus: false }); state.lang = state.lang === 'zh' ? 'en' : 'zh'; try { localStorage.setItem('token-usage-language', state.lang); } catch {} try { const u = new URL(location.href); if (u.searchParams.has('lang')) { u.searchParams.set('lang', state.lang === 'zh' ? 'zh-CN' : 'en'); history.replaceState(null, '', u); } } catch {} translatePage(); render({ immediateIndicators: true }); });
$('theme-toggle').addEventListener('click', () => {
  closeAllPopovers({ restoreFocus: false });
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
window.addEventListener('popstate', (event) => {
  isHandlingPopState = true;
  try {
    closeAllPopovers({ restoreFocus: false });
    hideChartTooltip();
    hideShareChartTooltip();
    const prevTab = state.tab;
    const st = event.state;
    const src = (st && typeof st === 'object' && st.v === HISTORY_STATE_VERSION)
      ? st
      : restoreStateFromUrlParams(location.search);

    state.user = typeof src.user === 'string' && src.user ? src.user : 'all';
    state.tab = VALID_TABS.includes(src.tab) ? src.tab : 'usage';
    if (state.user !== 'all' && state.tab === 'share') state.tab = 'usage';
    state.device = (state.tab === 'share' || typeof src.device !== 'string' || !src.device) ? 'all' : src.device;
    state.period = VALID_PERIODS.includes(src.period) ? src.period : '30d';
    state.chartGroup = VALID_CHART_GROUPS.includes(src.chartGroup) ? src.chartGroup : 'model';
    state.overviewChartGroup = VALID_OVERVIEW_CHART_GROUPS.includes(src.overviewChartGroup) ? src.overviewChartGroup : 'user';
    state.provider = typeof src.provider === 'string' && src.provider ? src.provider : 'all';
    state.shareScope = typeof src.shareScope === 'string' ? src.shareScope : '';
    state.shareMonth = (typeof src.shareMonth === 'string' && /^\d{4}-\d{2}$/.test(src.shareMonth)) ? src.shareMonth : '';
    state.shareClient = typeof src.shareClient === 'string' && src.shareClient ? src.shareClient : 'all';
    const restoredUsers = Array.isArray(src.shareSelectedUsers)
      ? src.shareSelectedUsers.filter((s) => typeof s === 'string' && s)
      : [];
    state.shareSelectedUsers = new Set(restoredUsers);
    state.shareUsersSaved = Boolean(src.shareUsersSaved) || (state.shareScope === 'custom' && restoredUsers.length > 0);

    state.shareSelectedCycleKey = '';
    state.usageSelectedCycleKey = '';
    state.showAllLegend = false;

    if (prevTab === 'usage' && state.tab !== 'usage') {
      if (heat3dRaf) { cancelAnimationFrame(heat3dRaf); heat3dRaf = 0; }
      if (heat3dDrawRaf) { cancelAnimationFrame(heat3dDrawRaf); heat3dDrawRaf = 0; }
      stopHeat3dMotion();
    }

    restoreHiddenSeriesForContext();
    if (state.data) {
      state.day = bounds()[1];
    }
    savePrefs();
    syncFormInputsFromState();
    if (state.data) {
      render();
    } else {
      renderControls({ immediateAll: true });
      syncUrl();
    }
  } finally {
    isHandlingPopState = false;
  }
});
initCustomSelects();
syncFormInputsFromState();
translatePage();
renderControls({ immediateAll: true });
syncUrl();
