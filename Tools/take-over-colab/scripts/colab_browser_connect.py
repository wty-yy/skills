#!/usr/bin/env python3
"""Visual Chrome CDP controller for connecting a Google Colab GPU runtime.

Supports two visible-browser modes (never headless, so human operators can
handle CAPTCHA or one-time Google sign-in directly in Chrome):

  1. Dedicated Chrome mode (DEFAULT, recommended):
     Launches/reuses a separate visible Chrome instance with its own non-default
     `--user-data-dir` (`~/.local/share/take-over-colab/chrome-profiles/<slot>`)
     and `--remote-debugging-port` (default: 9223).
       - ZERO "Allow remote debugging?" permission popups (official Chrome CDP
         automation path for non-default user-data-dir).
       - ZERO focus-stealing or tab interference with your daily Chrome window.
       - Sign into the Colab Google account once; cookies persist across runs.

  2. Attach-existing mode (`--mode attach`):
     Connects to an already-running Chrome via `DevToolsActivePort` (or
     `--cdp-url`), resolving the Chrome profile directory from `Local State`.

Core state machine:
  - Verifies the Colab page's signed-in Google account matches `--account`.
  - Checks `Manage sessions` and terminates stray/extra sessions so no
    duplicate runtimes burn Compute Units.
  - Selects `--target-gpu` (default: G4) in `Change runtime type` and clicks
    Connect.
  - Rejects GPUs below `--min-tier` (default: A100, so L4/T4 are disconnected
    and retried with G4, while A100/G4/H100 are accepted).
  - Refreshes the page if connection state stays unchanged for >=
    `--stuck-timeout` seconds, then cleans up stray sessions.
  - Detects GPU-unavailable dialogs or CPU / no-accelerator fallbacks ->
    dismisses/disconnects -> waits `--no-gpu-wait` seconds (default: 300s / 5m)
    -> retries repeatedly.
  - Detects interactive CAPTCHA / human verification -> NEVER clicks or
    bypasses; emits bell + desktop notification, pauses automation and stuck
    timer, and waits passively for the user to solve it in Chrome.

Requires: Python 3.10+, `playwright` Python package (no Playwright browser
download needed; drives system Google Chrome over CDP).
"""

from __future__ import annotations

import argparse
import json
import os
import pwd
import re
import shutil
import subprocess
import sys
import time
import urllib.request
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

# GPU tier ranking (higher = stronger). TPU tiers are ranked separately.
GPU_TIER_RANK: dict[str, int] = {
    "CPU": 0,
    "NONE": 0,
    "T4": 1,
    "P100": 1,
    "K80": 1,
    "V100": 2,
    "L4": 2,
    "A100": 3,
    "G4": 4,
    "H100": 5,
}

TPU_TIER_RANK: dict[str, int] = {
    "TPU": 1,
    "V5E1": 2,
    "V6E1": 3,
}

ALL_ACCELERATOR_CHOICES: list[str] = [
    "H100",
    "G4",
    "A100",
    "L4",
    "T4",
    "V6E1",
    "V5E1",
    "CPU",
]

GPU_RADIO_VALUE: dict[str, str] = {
    "CPU": "",
    "T4": "GPU,T4",
    "L4": "GPU,L4",
    "A100": "GPU,A100",
    "G4": "GPU,G4",
    "H100": "GPU,H100",
    "V6E1": "TPU,V6E1",
    "V5E1": "TPU,V5E1",
}

NO_GPU_DIALOG_RE = re.compile(
    r"(cannot connect to gpu|unable to connect to.*gpu|connect without gpu|"
    r"no gpu.*available|gpu.*unavailable|currently unavailable|due to usage limits|"
    r"unable to assign|can'?t connect to a gpu|switched to.*cpu|"
    r"without a gpu|no accelerator|without accelerator|"
    r"无法连接.*gpu|暂无法连接.*gpu|不使用\s*gpu|无可用\s*gpu|使用限额|资源不足|无加速器)",
    re.I,
)

DOWNGRADE_TOAST_RE = re.compile(
    r"(the selected gpu type was not available|"
    r"g4.*unavailable|a100.*unavailable|h100.*unavailable|"
    r"connect(?:ing|ed)?\s+to\s+(?:a\s+)?(?:l4|t4|cpu)|"
    r"fallback|instead of\s+(?:g4|a100|h100)|"
    r"改为连接|降级|无法分配\s*(?:g4|a100|h100))",
    re.I,
)

BENIGN_DIALOG_RE = re.compile(
    r"(active sessions|change runtime type|hardware accelerator|"
    r"活跃会话|更改运行时类型|硬件加速器|view resources|查看资源)",
    re.I,
)

CONFIRM_DIALOG_RE = re.compile(
    r"(terminate your current session|disconnect and delete|are you sure|"
    r"delete runtime|will lose all|reset.*runtime|"
    r"终止当前会话|断开连接并删除|确定要|删除运行时)",
    re.I,
)

TOO_MANY_SESSIONS_RE = re.compile(
    r"(too many sessions|active sessions.*limit|terminate.*session|"
    r"会话过多|活跃会话.*上限)",
    re.I,
)

CAPTCHA_DIALOG_RE = re.compile(
    r"(verify you are human|i'?m not a robot|complete.*captcha|"
    r"security check|unusual traffic|"
    r"人机身份验证|人机验证|不是机器人|安全验证)",
    re.I,
)

TRANSIENT_PHASE_RE = re.compile(
    r"(connecting|allocating|initializing|reconnecting|busy|authenticating|"
    r"正在连接|正在分配|正在初始化|正在重新连接)",
    re.I,
)

DISCONNECTED_PHASE_RE = re.compile(
    r"(^connect\b|^reconnect\b|^连接|^重新连接)",
    re.I,
)

HUD_HOST_ID = "toc-grabber-hud-host"

# Pure-DOM synthetic click helper injected into page.evaluate() calls.
# Avoids CDP Input.dispatchMouseEvent / Input.dispatchKeyEvent / locator.click(),
# which Chromium on Linux X11 treats as user input and can steal OS window focus
# or switch tabs in multi-tab Chrome windows.
DOM_CLICK_JS_HELPER = r"""
function __tocFireClick(el) {
  if (!el) return false;
  let target = el;
  if (el.shadowRoot) {
    const inner = el.shadowRoot.querySelector(
      'button, input, a[href], [role="menuitem"], [role="button"]'
    );
    if (inner) target = inner;
  }
  const r = target.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const base = {
    bubbles: true,
    cancelable: true,
    composed: true,
    view: window,
    button: 0,
    clientX: cx,
    clientY: cy,
  };
  try {
    target.dispatchEvent(new PointerEvent('pointerdown', Object.assign({
      buttons: 1, pointerId: 1, pointerType: 'mouse', isPrimary: true,
    }, base)));
  } catch (_) {}
  target.dispatchEvent(new MouseEvent('mousedown', Object.assign({ buttons: 1 }, base)));
  try {
    target.dispatchEvent(new PointerEvent('pointerup', Object.assign({
      buttons: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true,
    }, base)));
  } catch (_) {}
  target.dispatchEvent(new MouseEvent('mouseup', Object.assign({ buttons: 0 }, base)));
  if (typeof target.click === 'function') {
    target.click();
  } else {
    target.dispatchEvent(new MouseEvent('click', Object.assign({ buttons: 0 }, base)));
  }
  return true;
}
"""

HUD_INJECT_JS = r"""
() => {
  const HOST_ID = 'toc-grabber-hud-host';
  const HUD_VERSION = '6';
  const existing = document.getElementById(HOST_ID);
  if (existing && existing.dataset.hudVersion === HUD_VERSION && window.__TOC_HUD_RENDER__) {
    return true;
  }
  if (existing) existing.remove();

  const STORE_UI = 'toc_grabber_ui_v1';
  const STORE_HIST = 'toc_grabber_hist_v1';
  const SCALES = [0.75, 0.85, 1.0, 1.15, 1.3];
  const HIGH_TIER_GPUS = new Set(['A100', 'G4', 'H100']);

  const TARGET_OPTS = [
    { value: 'H100', label: 'H100', tag: 'GPU', color: '#a78bfa' },
    { value: 'G4',   label: 'G4',   tag: 'GPU', color: '#34d399' },
    { value: 'A100', label: 'A100', tag: 'GPU', color: '#38bdf8' },
    { value: 'L4',   label: 'L4',   tag: 'GPU', color: '#2dd4bf' },
    { value: 'T4',   label: 'T4',   tag: 'GPU', color: '#fbbf24' },
    { value: 'V6E1', label: 'v6e-1', tag: 'TPU', color: '#f472b6' },
    { value: 'V5E1', label: 'v5e-1', tag: 'TPU', color: '#fb7185' },
    { value: 'CPU',  label: 'CPU',  tag: 'CPU', color: '#94a3b8' },
  ];
  const MIN_OPTS = [
    { value: 'H100', label: 'H100',     tag: 'GPU', color: '#a78bfa' },
    { value: 'G4',   label: 'G4+',      tag: 'GPU', color: '#34d399' },
    { value: 'A100', label: 'A100+',    tag: 'GPU', color: '#38bdf8' },
    { value: 'L4',   label: 'L4+',      tag: 'GPU', color: '#2dd4bf' },
    { value: 'T4',   label: 'T4+',      tag: 'GPU', color: '#fbbf24' },
    { value: 'V6E1', label: 'v6e-1',    tag: 'TPU', color: '#f472b6' },
    { value: 'V5E1', label: 'v5e-1+',   tag: 'TPU', color: '#fb7185' },
    { value: 'CPU',  label: 'CPU 不限',  tag: 'ALL', color: '#94a3b8' },
  ];

  const ICONS = {
    grip: `<svg viewBox="0 0 12 16" width="10" height="14" fill="currentColor"><circle cx="3.5" cy="3.5" r="1.2"/><circle cx="8.5" cy="3.5" r="1.2"/><circle cx="3.5" cy="8" r="1.2"/><circle cx="8.5" cy="8" r="1.2"/><circle cx="3.5" cy="12.5" r="1.2"/><circle cx="8.5" cy="12.5" r="1.2"/></svg>`,
    play: `<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor"><path d="M4.2 2.8a.9.9 0 0 1 1.36-.77l8.2 5.2a.9.9 0 0 1 0 1.54l-8.2 5.2A.9.9 0 0 1 4.2 13.2V2.8z"/></svg>`,
    pause: `<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor"><rect x="3.2" y="2.6" width="3.4" height="10.8" rx="1"/><rect x="9.4" y="2.6" width="3.4" height="10.8" rx="1"/></svg>`,
    history: `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="5.8"/><path d="M8 4.8v3.4l2.3 1.4"/></svg>`,
    chevron: `<svg class="chev" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.2 6.2L8 10l3.8-3.8"/></svg>`,
    minus: `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M3.5 8h9"/></svg>`,
    plus: `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M8 3.5v9M3.5 8h9"/></svg>`,
    minimize: `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 6.5L13.5 2.5M9.5 6.5H13M9.5 6.5V3M6.5 9.5L2.5 13.5M6.5 9.5H3M6.5 9.5V13"/></svg>`,
    expand: `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2.5h3.5V6M13.5 2.5L9.5 6.5M6 13.5H2.5V10M2.5 13.5l4-4"/></svg>`,
    power: `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.4v4.8M4.6 4.4a5.2 5.2 0 1 0 6.8 0"/></svg>`,
    alert: `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.3L14 13H2L8 2.3z"/><path d="M8 6.4v2.9M8 11.4h.01"/></svg>`,
    shield: `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.9l5 2v3.9c0 3.1-2.1 5.4-5 6.3-2.9-.9-5-3.2-5-6.3V3.9l5-2z"/><path d="M8 5.6v3M8 10.6h.01"/></svg>`,
    trash: `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.5h10M6 4.5V3.2a.7.7 0 0 1 .7-.7h2.6a.7.7 0 0 1 .7.7v1.3M4.5 4.5l.6 8.3a1 1 0 0 0 1 .9h3.8a1 1 0 0 0 1-.9l.6-8.3"/></svg>`,
    check: `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8.4l3 3 6-6.4"/></svg>`,
  };

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }
  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }

  const ui = Object.assign(
    { expanded: false, minimized: false, scale: 1.0, left: null, top: 6 },
    loadJson(STORE_UI, {})
  );
  let cachedHist = loadJson(STORE_HIST, []);
  if (!Array.isArray(cachedHist)) cachedHist = [];

  window.__TOC_HUD_CMD_QUEUE__ = window.__TOC_HUD_CMD_QUEUE__ || [];
  function pushCmd(cmd) {
    window.__TOC_HUD_CMD_QUEUE__.push(Object.assign({ ts: Date.now() }, cmd));
  }

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.dataset.hudVersion = HUD_VERSION;
  host.style.cssText = 'position:fixed;z-index:2147483000;top:0;left:0;pointer-events:none;';
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .hud-wrap {
      position: fixed;
      top: 6px;
      left: 50%;
      transform: translateX(-50%);
      transform-origin: top center;
      pointer-events: auto;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans SC', sans-serif;
      font-size: 12px;
      line-height: 1.35;
      color: #e6e9ef;
      font-variant-numeric: tabular-nums;
      user-select: none;
      transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .hud-wrap.dragging { transition: none; }
    .hud-card {
      background: linear-gradient(180deg, rgba(30, 33, 40, 0.96), rgba(22, 24, 30, 0.96));
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border: 1px solid rgba(255, 255, 255, 0.13);
      border-radius: 11px;
      box-shadow: 0 8px 28px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255, 255, 255, 0.06);
      min-width: 438px;
      max-width: 580px;
      transition: border-radius 220ms cubic-bezier(0.22, 1, 0.36, 1),
                  box-shadow 200ms ease,
                  border-color 200ms ease;
    }
    .hud-card:hover {
      border-color: rgba(255, 255, 255, 0.2);
      box-shadow: 0 10px 32px rgba(0, 0, 0, 0.58), inset 0 1px 0 rgba(255, 255, 255, 0.09);
    }
    .hud-card.mini {
      min-width: 0;
      width: fit-content;
      border-radius: 999px;
    }
    .hud-card.mini .drawer-shell {
      display: none;
    }
    .hud-card.mini .hud-bar {
      padding: 4px 10px 4px 8px;
    }
    .hud-bar {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 5px 8px;
      height: 36px;
      white-space: nowrap;
    }
    .drag-grip {
      cursor: grab;
      color: #6b7485;
      padding: 3px 3px;
      display: inline-flex;
      align-items: center;
      border-radius: 5px;
      transition: color 140ms ease, background 140ms ease;
    }
    .drag-grip:hover { color: #aeb6c7; background: rgba(255,255,255,0.06); }
    .drag-grip:active { cursor: grabbing; background: rgba(255,255,255,0.1); }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      flex-shrink: 0;
      background: #94a3b8;
      transition: background 200ms ease, box-shadow 200ms ease;
    }
    .dot.running { background: #10b981; box-shadow: 0 0 0 3px rgba(16,185,129,0.24); animation: pulse 1.6s infinite; }
    .dot.paused { background: #f59e0b; box-shadow: 0 0 0 2px rgba(245,158,11,0.18); }
    .dot.connected { background: #38bdf8; box-shadow: 0 0 0 3px rgba(56,189,248,0.25); }
    .dot.cooldown { background: #fb923c; box-shadow: 0 0 0 2px rgba(251,146,60,0.2); }
    .dot.alert { background: #f43f5e; box-shadow: 0 0 0 3px rgba(244,63,94,0.3); animation: pulse 1s infinite; }
    @keyframes pulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.48; transform: scale(0.88); }
    }
    .status-txt {
      font-weight: 600;
      color: #f1f5f9;
      max-width: 148px;
      overflow: hidden;
      text-overflow: ellipsis;
      letter-spacing: -0.01em;
    }
    .meta-pill {
      font-size: 11px;
      font-weight: 600;
      color: #b4bfd0;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.09);
      padding: 2px 7px;
      border-radius: 6px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .tier-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      flex-shrink: 0;
    }
    .btn {
      appearance: none;
      border: 1px solid rgba(255, 255, 255, 0.11);
      background: rgba(255, 255, 255, 0.06);
      color: #e2e8f0;
      border-radius: 7px;
      padding: 4px 8px;
      height: 25px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      transition: background 150ms ease, border-color 150ms ease,
                  transform 120ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 160ms ease;
    }
    .btn:hover {
      background: rgba(255, 255, 255, 0.13);
      border-color: rgba(255, 255, 255, 0.22);
    }
    .btn:active { transform: scale(0.95); }
    .btn-start {
      background: linear-gradient(180deg, #10b981, #059669);
      border-color: rgba(52, 211, 153, 0.55);
      color: #ffffff;
      box-shadow: 0 2px 8px rgba(16, 185, 129, 0.28), inset 0 1px 0 rgba(255,255,255,0.22);
    }
    .btn-start:hover {
      background: linear-gradient(180deg, #34d399, #10b981);
      border-color: rgba(110, 231, 183, 0.7);
      box-shadow: 0 3px 12px rgba(16, 185, 129, 0.4);
    }
    .btn-pause {
      background: linear-gradient(180deg, #f59e0b, #d97706);
      border-color: rgba(251, 191, 36, 0.55);
      color: #ffffff;
      box-shadow: 0 2px 8px rgba(245, 158, 11, 0.26), inset 0 1px 0 rgba(255,255,255,0.22);
    }
    .btn-pause:hover {
      background: linear-gradient(180deg, #fbbf24, #f59e0b);
      border-color: rgba(252, 211, 77, 0.7);
      box-shadow: 0 3px 12px rgba(245, 158, 11, 0.38);
    }
    .btn-icon {
      padding: 0;
      width: 24px;
      height: 24px;
      justify-content: center;
      color: #cbd5e1;
      border-radius: 6px;
    }
    .btn-icon:hover { color: #ffffff; }
    .btn-ghost {
      background: rgba(255, 255, 255, 0.04);
      border-color: rgba(255, 255, 255, 0.09);
      color: #cbd5e1;
    }
    .btn-ghost:hover { color: #ffffff; background: rgba(255, 255, 255, 0.11); }
    .btn:disabled,
    .btn.btn-disabled {
      opacity: 0.42;
      color: #64748b;
      background: rgba(255, 255, 255, 0.03);
      border-color: rgba(255, 255, 255, 0.06);
      cursor: not-allowed;
      box-shadow: none;
      transform: none;
    }
    .btn:disabled:hover,
    .btn.btn-disabled:hover {
      background: rgba(255, 255, 255, 0.03);
      border-color: rgba(255, 255, 255, 0.06);
      color: #64748b;
    }
    .btn-arm-warn {
      background: rgba(245, 158, 11, 0.2);
      border-color: rgba(251, 191, 36, 0.65);
      color: #fde68a;
      box-shadow: 0 0 0 2px rgba(245, 158, 11, 0.16);
    }
    .btn-arm-warn:hover {
      background: rgba(245, 158, 11, 0.3);
      border-color: rgba(252, 211, 77, 0.8);
      color: #fffbeb;
    }
    .btn-arm-danger {
      background: rgba(244, 63, 94, 0.2);
      border-color: rgba(251, 113, 133, 0.7);
      color: #fecdd3;
      box-shadow: 0 0 0 2px rgba(244, 63, 94, 0.18);
    }
    .btn-arm-danger:hover {
      background: rgba(244, 63, 94, 0.32);
      border-color: rgba(253, 164, 175, 0.85);
      color: #ffffff;
    }
    .btn-danger {
      background: linear-gradient(180deg, #f43f5e, #e11d48);
      border-color: rgba(251, 113, 133, 0.65);
      color: #ffffff;
      box-shadow: 0 2px 8px rgba(244, 63, 94, 0.32), inset 0 1px 0 rgba(255,255,255,0.2);
    }
    .btn-danger:hover:not(:disabled) {
      background: linear-gradient(180deg, #fb7185, #f43f5e);
      border-color: rgba(253, 164, 175, 0.8);
      box-shadow: 0 3px 12px rgba(244, 63, 94, 0.45);
    }

    /* Step-3 High-Tier GPU Disconnect Guard Panel */
    .confirm-shell {
      display: grid;
      grid-template-rows: 0fr;
      opacity: 0;
      margin-bottom: 0;
      transition: grid-template-rows 220ms cubic-bezier(0.22, 1, 0.36, 1),
                  opacity 180ms ease,
                  margin-bottom 220ms ease;
    }
    .confirm-shell.open {
      grid-template-rows: 1fr;
      opacity: 1;
      margin-bottom: 7px;
    }
    .confirm-clip { overflow: hidden; }
    .confirm-box {
      background: rgba(244, 63, 94, 0.09);
      border: 1px solid rgba(244, 63, 94, 0.38);
      border-radius: 8px;
      padding: 8px 9px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .confirm-hdr {
      display: flex;
      align-items: center;
      gap: 6px;
      color: #fecdd3;
      font-size: 11px;
      font-weight: 600;
      line-height: 1.4;
    }
    .confirm-hdr svg { color: #fb7185; flex-shrink: 0; }
    .gpu-code {
      display: inline-block;
      padding: 0 5px;
      margin: 0 2px;
      border-radius: 4px;
      background: rgba(244, 63, 94, 0.24);
      border: 1px solid rgba(251, 113, 133, 0.45);
      color: #ffffff;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      font-weight: 700;
    }
    .confirm-row {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .confirm-input {
      flex: 1;
      min-width: 90px;
      height: 25px;
      padding: 0 8px;
      border-radius: 6px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: rgba(12, 14, 19, 0.92);
      color: #f8fafc;
      font-size: 11px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-weight: 600;
      outline: none;
      user-select: text;
      transition: border-color 150ms ease, box-shadow 150ms ease;
    }
    .confirm-input::placeholder { color: #64748b; font-weight: 400; }
    .confirm-input:focus {
      border-color: rgba(251, 113, 133, 0.7);
      box-shadow: 0 0 0 2px rgba(244, 63, 94, 0.18);
    }
    .confirm-input.matched {
      border-color: rgba(52, 211, 153, 0.75);
      box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.18);
    }
    .count-chip {
      background: rgba(255, 255, 255, 0.1);
      color: #e2e8f0;
      font-size: 10px;
      padding: 0 5px;
      border-radius: 999px;
      line-height: 15px;
    }
    .chev {
      transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
      opacity: 0.8;
    }
    .rot-180 .chev { transform: rotate(180deg); }
    .sep {
      width: 1px;
      height: 16px;
      background: rgba(255, 255, 255, 0.1);
      margin: 0 1px 0 auto;
    }
    .hud-card.mini .sep { margin-left: 1px; }

    /* Smooth CSS-Grid Drawer Expand / Collapse Animation */
    .drawer-shell {
      display: grid;
      grid-template-rows: 0fr;
      opacity: 0;
      transition: grid-template-rows 250ms cubic-bezier(0.22, 1, 0.36, 1),
                  opacity 200ms ease;
    }
    .drawer-shell.open {
      grid-template-rows: 1fr;
      opacity: 1;
    }
    .drawer-clip {
      overflow: hidden;
    }
    .drawer-shell.open.settled .drawer-clip {
      overflow: visible;
    }
    .drawer-inner {
      border-top: 1px solid rgba(255, 255, 255, 0.09);
      padding: 9px 10px 10px;
      background: rgba(16, 18, 23, 0.96);
      border-radius: 0 0 11px 11px;
      transform: translateY(-4px);
      transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .drawer-shell.open .drawer-inner {
      transform: translateY(0);
    }

    .cfg-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 7px;
      flex-wrap: wrap;
    }
    .cfg-group {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: #94a3b8;
      font-size: 11px;
    }

    /* Custom Animated Dropdown (replaces native OS <select>) */
    .dd {
      position: relative;
      display: inline-block;
    }
    .dd-trigger {
      appearance: none;
      background: rgba(38, 42, 52, 0.92);
      color: #f1f5f9;
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 7px;
      padding: 3px 7px;
      height: 24px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      min-width: 74px;
      justify-content: space-between;
      transition: background 150ms ease, border-color 150ms ease, box-shadow 150ms ease;
    }
    .dd-trigger:hover {
      background: rgba(48, 53, 66, 0.96);
      border-color: rgba(255, 255, 255, 0.24);
    }
    .dd.open .dd-trigger {
      border-color: rgba(56, 189, 248, 0.6);
      box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.18);
    }
    .dd-trigger-left {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .dd-menu {
      position: absolute;
      top: calc(100% + 5px);
      left: 0;
      min-width: 136px;
      background: rgba(24, 27, 34, 0.98);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border: 1px solid rgba(255, 255, 255, 0.15);
      border-radius: 9px;
      padding: 4px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.62);
      z-index: 40;
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      transform: translateY(-6px) scale(0.96);
      transform-origin: top left;
      transition: opacity 170ms cubic-bezier(0.22, 1, 0.36, 1),
                  transform 190ms cubic-bezier(0.22, 1, 0.36, 1),
                  visibility 190ms;
    }
    .dd.open .dd-menu {
      opacity: 1;
      visibility: visible;
      pointer-events: auto;
      transform: translateY(0) scale(1);
    }
    .dd-opt {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      width: 100%;
      padding: 5px 7px;
      border: none;
      background: transparent;
      color: #dbe2ee;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 500;
      cursor: pointer;
      text-align: left;
      transition: background 120ms ease, color 120ms ease, transform 100ms ease;
    }
    .dd-opt:hover {
      background: rgba(255, 255, 255, 0.09);
      color: #ffffff;
    }
    .dd-opt.selected {
      background: rgba(56, 189, 248, 0.14);
      color: #7dd3fc;
      font-weight: 600;
    }
    .dd-opt-l {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .dd-opt-r {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .dd-tag {
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.04em;
      padding: 1px 4px;
      border-radius: 4px;
      background: rgba(255, 255, 255, 0.07);
      color: #8b95a8;
    }
    .dd-chk { color: #38bdf8; display: inline-flex; }

    .subline {
      font-size: 11px;
      color: #94a3b8;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.06);
      border-radius: 7px;
      padding: 4px 8px;
      margin-bottom: 7px;
      display: flex;
      justify-content: space-between;
      gap: 8px;
      overflow: hidden;
    }
    .subline span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .hist-box {
      max-height: 215px;
      min-height: 62px;
      overflow-y: auto;
      resize: vertical;
      border: 1px solid rgba(255, 255, 255, 0.07);
      border-radius: 7px;
      background: rgba(11, 13, 17, 0.88);
    }
    .hist-box::-webkit-scrollbar { width: 5px; }
    .hist-box::-webkit-scrollbar-track { background: transparent; }
    .hist-box::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.14); border-radius: 99px; }
    .hist-box::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.26); }
    .hist-empty {
      padding: 16px;
      text-align: center;
      color: #64748b;
      font-size: 11px;
    }
    @keyframes rowIn {
      from { opacity: 0; transform: translateY(-3px); }
      to { opacity: 1; transform: translateY(0); }
    }
    .hist-row {
      display: grid;
      grid-template-columns: 56px 28px 66px 1fr;
      gap: 6px;
      align-items: center;
      padding: 5px 8px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.045);
      font-size: 11px;
      transition: background 120ms ease;
      animation: rowIn 180ms ease;
    }
    .hist-row:hover { background: rgba(255, 255, 255, 0.035); }
    .hist-row:last-child { border-bottom: none; }
    .h-ts { color: #7c8494; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .h-att { color: #94a3b8; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .badge {
      display: inline-block;
      text-align: center;
      font-size: 10px;
      font-weight: 700;
      padding: 1px 5px;
      border-radius: 4px;
      white-space: nowrap;
    }
    .b-ok { background: rgba(16,185,129,0.2); color: #34d399; border: 1px solid rgba(16,185,129,0.35); }
    .b-warn { background: rgba(245,158,11,0.18); color: #fbbf24; border: 1px solid rgba(245,158,11,0.35); }
    .b-err { background: rgba(244,63,94,0.2); color: #fb7185; border: 1px solid rgba(244,63,94,0.35); }
    .b-info { background: rgba(56,189,248,0.16); color: #7dd3fc; border: 1px solid rgba(56,189,248,0.3); }
    .b-muted { background: rgba(148,163,184,0.15); color: #cbd5e1; border: 1px solid rgba(148,163,184,0.25); }
    .h-msg {
      color: #cbd5e1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .h-msg:hover { white-space: normal; word-break: break-word; }
  `;

  const wrap = document.createElement('div');
  wrap.className = 'hud-wrap';
  wrap.innerHTML = `
    <div class="hud-card" id="card">
      <div class="hud-bar" id="bar">
        <span class="drag-grip" id="grip" title="拖动调整位置（双击重置居中）">${ICONS.grip}</span>
        <span class="dot paused" id="dot"></span>
        <span class="status-txt" id="statusTxt">已暂停</span>
        <span class="meta-pill" id="metaPill"><span class="tier-dot" id="metaDot" style="background:#34d399"></span><span id="metaText">G4</span></span>
        <button class="btn btn-start" id="toggleBtn">${ICONS.play}<span>开始</span></button>
        <button class="btn btn-ghost" id="histBtn" title="展开/收起历史记录">${ICONS.history}<span>记录</span><span class="count-chip" id="histCount">0</span>${ICONS.chevron}</button>
        <span class="sep" id="sepZoom"></span>
        <button class="btn btn-icon btn-ghost" id="zoomOutBtn" title="缩小">${ICONS.minus}</button>
        <button class="btn btn-icon btn-ghost" id="zoomInBtn" title="放大">${ICONS.plus}</button>
        <button class="btn btn-icon btn-ghost" id="minBtn" title="迷你模式/还原">${ICONS.minimize}</button>
      </div>
      <div class="drawer-shell" id="drawerShell">
        <div class="drawer-clip">
          <div class="drawer-inner">
            <div class="cfg-row">
              <div class="cfg-group">
                <span>目标</span>
                <div class="dd" id="targetDd">
                  <button class="dd-trigger" id="targetTrig" type="button">
                    <span class="dd-trigger-left"><span class="tier-dot" id="targetDot"></span><span id="targetValLbl">G4</span></span>
                    ${ICONS.chevron}
                  </button>
                  <div class="dd-menu" id="targetMenu"></div>
                </div>
                <span>最低</span>
                <div class="dd" id="minDd">
                  <button class="dd-trigger" id="minTrig" type="button">
                    <span class="dd-trigger-left"><span class="tier-dot" id="minDot"></span><span id="minValLbl">A100+</span></span>
                    ${ICONS.chevron}
                  </button>
                  <div class="dd-menu" id="minMenu"></div>
                </div>
                <span id="scaleLabel" style="color:#64748b">100%</span>
              </div>
              <div class="cfg-group">
                <button class="btn btn-ghost btn-disabled" id="disconnectBtn" type="button" disabled title="当前未连接会话">${ICONS.power}<span>断开会话</span></button>
                <button class="btn btn-ghost" id="clearBtn" type="button" title="清空历史记录与本地缓存（需二次确认）">${ICONS.trash}<span>清空记录</span></button>
              </div>
            </div>
            <div class="confirm-shell" id="discConfirmShell">
              <div class="confirm-clip">
                <div class="confirm-box" id="discConfirmBox">
                  <div class="confirm-hdr">${ICONS.shield}<span id="discConfirmMsg">高阶卡保护：请输入卡名确认断开</span></div>
                  <div class="confirm-row">
                    <input class="confirm-input" id="discInput" type="text" autocomplete="off" spellcheck="false" placeholder="输入卡名确认" />
                    <button class="btn btn-danger" id="discFinalBtn" type="button" disabled>确认断开</button>
                    <button class="btn btn-ghost" id="discCancelBtn" type="button">取消</button>
                  </div>
                </div>
              </div>
            </div>
            <div class="subline">
              <span id="subLeft">就绪</span>
              <span id="subRight">--</span>
            </div>
            <div class="hist-box" id="histBox">
              <div class="hist-empty">暂无抢卡记录</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  shadow.appendChild(style);
  shadow.appendChild(wrap);
  (document.documentElement || document.body).appendChild(host);

  const $ = (id) => shadow.getElementById(id);
  const card = $('card');
  const dot = $('dot');
  const statusTxt = $('statusTxt');
  const metaPill = $('metaPill');
  const metaDot = $('metaDot');
  const metaText = $('metaText');
  const toggleBtn = $('toggleBtn');
  const histBtn = $('histBtn');
  const histCount = $('histCount');
  const sepZoom = $('sepZoom');
  const zoomOutBtn = $('zoomOutBtn');
  const zoomInBtn = $('zoomInBtn');
  const minBtn = $('minBtn');
  const drawerShell = $('drawerShell');
  const targetDd = $('targetDd');
  const targetTrig = $('targetTrig');
  const targetDot = $('targetDot');
  const targetValLbl = $('targetValLbl');
  const targetMenu = $('targetMenu');
  const minDd = $('minDd');
  const minTrig = $('minTrig');
  const minDot = $('minDot');
  const minValLbl = $('minValLbl');
  const minMenu = $('minMenu');
  const scaleLabel = $('scaleLabel');
  const disconnectBtn = $('disconnectBtn');
  const clearBtn = $('clearBtn');
  const discConfirmShell = $('discConfirmShell');
  const discConfirmBox = $('discConfirmBox');
  const discConfirmMsg = $('discConfirmMsg');
  const discInput = $('discInput');
  const discFinalBtn = $('discFinalBtn');
  const discCancelBtn = $('discCancelBtn');
  const subLeft = $('subLeft');
  const subRight = $('subRight');
  const histBox = $('histBox');
  const grip = $('grip');

  let curTarget = 'G4';
  let curMin = 'A100';
  let settleTimer = null;

  // Confirmation state machines:
  //   clearArmed: false -> (click 1) true -> (click 2) clear history + cache
  //   discStage:  0 (idle) -> (click 1) 1 (2nd click confirm)
  //               -> (click 2, < A100) disconnect immediately
  //               -> (click 2, >= A100) 2 (3rd confirm: type exact GPU name)
  let clearArmed = false;
  let clearArmTimer = null;
  let discStage = 0;
  let discArmTimer = null;
  let discExpectedGpu = '';

  let lastState = {
    paused: true,
    connected: false,
    connected_gpu: null,
    status_kind: 'paused',
    status_text: '已暂停',
    target_gpu: 'G4',
    min_tier: 'A100',
    attempt: 0,
    sub_left: '点击开始自动抢卡',
    sub_right: '',
    history: cachedHist,
  };

  function isHighTierGpu(gpu) {
    return HIGH_TIER_GPUS.has(String(gpu || '').toUpperCase());
  }

  function resetClearArm() {
    clearArmed = false;
    clearTimeout(clearArmTimer);
    clearArmTimer = null;
  }

  function resetDiscFlow() {
    discStage = 0;
    discExpectedGpu = '';
    clearTimeout(discArmTimer);
    discArmTimer = null;
    discConfirmShell.classList.remove('open');
    discInput.value = '';
    discInput.classList.remove('matched');
    discFinalBtn.disabled = true;
  }

  function syncActionButtons() {
    const isConn = Boolean(lastState.connected);
    const gpuUp = String(lastState.connected_gpu || '').toUpperCase();
    const highTier = isConn && isHighTierGpu(gpuUp);

    if (!isConn && discStage > 0) {
      resetDiscFlow();
    } else if (discStage === 2 && discExpectedGpu && gpuUp !== discExpectedGpu) {
      resetDiscFlow();
    }

    if (!isConn) {
      disconnectBtn.disabled = true;
      disconnectBtn.className = 'btn btn-ghost btn-disabled';
      disconnectBtn.innerHTML = `${ICONS.power}<span>断开会话</span>`;
      disconnectBtn.title = '当前未连接会话';
    } else if (discStage === 1) {
      disconnectBtn.disabled = false;
      disconnectBtn.className = 'btn btn-arm-danger';
      disconnectBtn.innerHTML = `${ICONS.alert}<span>确认断开?</span>`;
      disconnectBtn.title = highTier
        ? `再次点击进入高阶卡 ${gpuUp} 第三步确认（需输入卡名）`
        : `再次点击立即断开 ${gpuUp || '当前'} 会话`;
    } else if (discStage === 2) {
      disconnectBtn.disabled = false;
      disconnectBtn.className = 'btn btn-arm-danger';
      disconnectBtn.innerHTML = `${ICONS.shield}<span>三次确认</span>`;
      disconnectBtn.title = `请在下方输入 ${discExpectedGpu} 完成第三次确认`;
    } else {
      disconnectBtn.disabled = false;
      disconnectBtn.className = 'btn btn-ghost';
      disconnectBtn.innerHTML = `${ICONS.power}<span>断开会话</span>`;
      disconnectBtn.title = highTier
        ? `断开 ${gpuUp} 会话（高阶卡需三次确认：二次点击 + 输入卡名）`
        : '断开当前会话并清理（需二次点击确认）';
    }

    if (clearArmed) {
      clearBtn.className = 'btn btn-arm-warn';
      clearBtn.innerHTML = `${ICONS.alert}<span>确认清空?</span>`;
      clearBtn.title = '再次点击以清空历史记录与本地缓存';
    } else {
      clearBtn.className = 'btn btn-ghost';
      clearBtn.innerHTML = `${ICONS.trash}<span>清空记录</span>`;
      clearBtn.title = '清空历史记录与本地缓存（需二次点击确认）';
    }
  }

  function optColor(val) {
    const hit = TARGET_OPTS.find((o) => o.value === val);
    return hit ? hit.color : '#94a3b8';
  }

  function closeAllMenus() {
    targetDd.classList.remove('open');
    targetTrig.classList.remove('rot-180');
    minDd.classList.remove('open');
    minTrig.classList.remove('rot-180');
  }

  function renderDropdown(menuEl, opts, currentVal, dotEl, lblEl, onPick) {
    const cur = opts.find((o) => o.value === currentVal) || opts[0];
    dotEl.style.background = cur.color;
    lblEl.textContent = cur.label;
    if (menuEl.dataset.renderedVal === currentVal) return;
    menuEl.dataset.renderedVal = currentVal;
    menuEl.innerHTML = opts.map((o) => {
      const sel = o.value === currentVal;
      return `<button class="dd-opt${sel ? ' selected' : ''}" type="button" data-value="${o.value}" value="${o.value}">
        <span class="dd-opt-l"><span class="tier-dot" style="background:${o.color}"></span><span>${o.label}</span></span>
        <span class="dd-opt-r"><span class="dd-tag">${o.tag}</span>${sel ? `<span class="dd-chk">${ICONS.check}</span>` : ''}</span>
      </button>`;
    }).join('');
    menuEl.querySelectorAll('.dd-opt').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const v = btn.getAttribute('data-value');
        onPick(v);
        closeAllMenus();
      });
    });
  }

  function syncDropdowns() {
    renderDropdown(targetMenu, TARGET_OPTS, curTarget, targetDot, targetValLbl, (v) => {
      curTarget = v;
      lastState.target_gpu = v;
      syncDropdowns();
      pushCmd({ action: 'config', target_gpu: curTarget, min_tier: curMin });
    });
    renderDropdown(minMenu, MIN_OPTS, curMin, minDot, minValLbl, (v) => {
      curMin = v;
      lastState.min_tier = v;
      syncDropdowns();
      pushCmd({ action: 'config', target_gpu: curTarget, min_tier: curMin });
    });
  }

  targetTrig.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = !targetDd.classList.contains('open');
    closeAllMenus();
    if (willOpen) {
      targetDd.classList.add('open');
      targetTrig.classList.add('rot-180');
    }
  });
  minTrig.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = !minDd.classList.contains('open');
    closeAllMenus();
    if (willOpen) {
      minDd.classList.add('open');
      minTrig.classList.add('rot-180');
    }
  });
  window.addEventListener('click', () => {
    closeAllMenus();
    let changed = false;
    if (clearArmed) { resetClearArm(); changed = true; }
    if (discStage === 1) { resetDiscFlow(); changed = true; }
    if (changed) syncActionButtons();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllMenus();
      resetClearArm();
      resetDiscFlow();
      syncActionButtons();
    }
  });

  function applyLayout() {
    if (ui.left !== null && typeof ui.left === 'number') {
      wrap.style.left = Math.max(4, Math.min(window.innerWidth - 120, ui.left)) + 'px';
      wrap.style.transform = `scale(${ui.scale})`;
      wrap.style.transformOrigin = 'top left';
    } else {
      wrap.style.left = '50%';
      wrap.style.transform = `translateX(-50%) scale(${ui.scale})`;
      wrap.style.transformOrigin = 'top center';
    }
    wrap.style.top = Math.max(2, Math.min(window.innerHeight - 40, ui.top || 6)) + 'px';
    scaleLabel.textContent = Math.round(ui.scale * 100) + '%';

    if (ui.minimized) {
      closeAllMenus();
      resetClearArm();
      resetDiscFlow();
      syncActionButtons();
      card.classList.add('mini');
      drawerShell.classList.remove('open', 'settled');
      histBtn.style.display = 'none';
      sepZoom.style.display = 'none';
      zoomOutBtn.style.display = 'none';
      zoomInBtn.style.display = 'none';
      metaPill.style.display = 'none';
      minBtn.innerHTML = ICONS.expand;
      minBtn.title = '还原抢卡栏';
    } else {
      card.classList.remove('mini');
      histBtn.style.display = '';
      sepZoom.style.display = '';
      zoomOutBtn.style.display = '';
      zoomInBtn.style.display = '';
      metaPill.style.display = '';
      minBtn.innerHTML = ICONS.minimize;
      minBtn.title = '收成迷你胶囊';
      if (ui.expanded) {
        histBtn.classList.add('rot-180');
        const wasOpen = drawerShell.classList.contains('open');
        drawerShell.classList.add('open');
        if (!wasOpen && !drawerShell.classList.contains('settled')) {
          clearTimeout(settleTimer);
          settleTimer = setTimeout(() => {
            if (ui.expanded && !ui.minimized) drawerShell.classList.add('settled');
          }, 255);
        }
      } else {
        closeAllMenus();
        resetClearArm();
        resetDiscFlow();
        syncActionButtons();
        histBtn.classList.remove('rot-180');
        drawerShell.classList.remove('settled');
        drawerShell.classList.remove('open');
      }
    }
    saveJson(STORE_UI, ui);
  }

  let lastHistSig = '';
  function renderHistory(items) {
    const list = Array.isArray(items) ? items : [];
    histCount.textContent = String(list.length);
    const sig = list.length + ':' + (list.length ? list[list.length - 1].ts + list[list.length - 1].msg : '');
    if (sig === lastHistSig) return;
    lastHistSig = sig;
    if (!list.length) {
      histBox.innerHTML = '<div class="hist-empty">暂无抢卡记录</div>';
      return;
    }
    const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    const rows = list.slice(-60).reverse().map((it) => {
      const cls =
        it.level === 'ok' ? 'b-ok' :
        it.level === 'warn' ? 'b-warn' :
        it.level === 'err' ? 'b-err' :
        it.level === 'info' ? 'b-info' : 'b-muted';
      const att = it.attempt ? `#${it.attempt}` : '-';
      return `<div class="hist-row">
        <span class="h-ts">${esc(it.ts)}</span>
        <span class="h-att">${esc(att)}</span>
        <span class="badge ${cls}">${esc(it.tag)}</span>
        <span class="h-msg" title="${esc(it.msg)}">${esc(it.msg)}</span>
      </div>`;
    });
    histBox.innerHTML = rows.join('');
  }

  function render(st) {
    if (st) {
      lastState = Object.assign({}, lastState, st);
      if (Array.isArray(st.history)) {
        cachedHist = st.history;
        saveJson(STORE_HIST, cachedHist.slice(-60));
      }
    }
    const kind = lastState.status_kind || (lastState.paused ? 'paused' : 'running');
    dot.className = 'dot ' + kind;
    statusTxt.textContent = lastState.status_text || (lastState.paused ? '已暂停' : '运行中');
    const pillVal = lastState.pill_text || lastState.target_gpu || 'G4';
    metaText.textContent = pillVal;
    metaDot.style.background = optColor(lastState.target_gpu || 'G4');

    if (lastState.paused) {
      toggleBtn.className = 'btn btn-start';
      toggleBtn.innerHTML = `${ICONS.play}<span>开始</span>`;
    } else {
      toggleBtn.className = 'btn btn-pause';
      toggleBtn.innerHTML = `${ICONS.pause}<span>暂停</span>`;
    }
    if (lastState.target_gpu && curTarget !== lastState.target_gpu) {
      curTarget = lastState.target_gpu;
    }
    if (lastState.min_tier && curMin !== lastState.min_tier) {
      curMin = lastState.min_tier;
    }
    syncDropdowns();
    syncActionButtons();
    subLeft.textContent = lastState.sub_left || '';
    subRight.textContent = lastState.sub_right || '';
    renderHistory(lastState.history || cachedHist);
    applyLayout();
  }

  toggleBtn.addEventListener('click', () => {
    const nextPaused = !lastState.paused;
    lastState.paused = nextPaused;
    lastState.status_kind = nextPaused ? 'paused' : 'running';
    lastState.status_text = nextPaused ? '正在暂停...' : '正在启动...';
    render(lastState);
    pushCmd({
      action: nextPaused ? 'pause' : 'start',
      target_gpu: curTarget,
      min_tier: curMin,
    });
  });

  histBtn.addEventListener('click', () => {
    ui.expanded = !ui.expanded;
    applyLayout();
  });

  minBtn.addEventListener('click', () => {
    ui.minimized = !ui.minimized;
    applyLayout();
  });

  function stepScale(delta) {
    let idx = SCALES.findIndex((s) => Math.abs(s - ui.scale) < 0.03);
    if (idx < 0) idx = 2;
    idx = Math.max(0, Math.min(SCALES.length - 1, idx + delta));
    ui.scale = SCALES[idx];
    applyLayout();
  }
  zoomOutBtn.addEventListener('click', () => stepScale(-1));
  zoomInBtn.addEventListener('click', () => stepScale(1));

  disconnectBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!lastState.connected || disconnectBtn.disabled) return;
    resetClearArm();
    const gpuUp = String(lastState.connected_gpu || '').toUpperCase();
    const highTier = isHighTierGpu(gpuUp);

    if (discStage === 0) {
      // Step 1 -> Step 2 (armed click confirm)
      discStage = 1;
      clearTimeout(discArmTimer);
      discArmTimer = setTimeout(() => {
        if (discStage === 1) {
          resetDiscFlow();
          syncActionButtons();
        }
      }, 6000);
      syncActionButtons();
      return;
    }

    if (discStage === 1) {
      clearTimeout(discArmTimer);
      discArmTimer = null;
      if (highTier) {
        // Step 2 -> Step 3 (typed card name guard for >= A100)
        discStage = 2;
        discExpectedGpu = gpuUp;
        discConfirmMsg.innerHTML =
          `高阶卡防误触（三次确认）：当前已连接 <code class="gpu-code">${gpuUp}</code>，请输入 <code class="gpu-code">${gpuUp}</code> 确认断开`;
        discInput.value = '';
        discInput.placeholder = `输入 ${gpuUp} 确认`;
        discInput.classList.remove('matched');
        discFinalBtn.disabled = true;
        discConfirmShell.classList.add('open');
        syncActionButtons();
        setTimeout(() => discInput.focus(), 60);
      } else {
        // Step 2 complete for < A100 -> disconnect immediately
        resetDiscFlow();
        lastState.status_kind = 'paused';
        lastState.status_text = '正在断开...';
        syncActionButtons();
        pushCmd({ action: 'disconnect_session', gpu: gpuUp });
      }
      return;
    }

    if (discStage === 2) {
      discInput.focus();
    }
  });

  discConfirmBox.addEventListener('click', (e) => e.stopPropagation());

  function updateDiscInputMatch() {
    const typed = discInput.value.trim().toUpperCase();
    const ok = Boolean(discExpectedGpu) && typed === discExpectedGpu;
    discFinalBtn.disabled = !ok;
    discInput.classList.toggle('matched', ok);
    return ok;
  }

  discInput.addEventListener('input', () => updateDiscInputMatch());
  discInput.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      if (updateDiscInputMatch()) discFinalBtn.click();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      resetDiscFlow();
      syncActionButtons();
    }
  });
  discInput.addEventListener('keyup', (e) => e.stopPropagation());
  discInput.addEventListener('keypress', (e) => e.stopPropagation());

  discFinalBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (discStage !== 2 || !updateDiscInputMatch()) return;
    const confirmedGpu = discExpectedGpu;
    resetDiscFlow();
    lastState.status_kind = 'paused';
    lastState.status_text = `正在断开 ${confirmedGpu}...`;
    syncActionButtons();
    pushCmd({ action: 'disconnect_session', confirmed_gpu: confirmedGpu });
  });

  discCancelBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    resetDiscFlow();
    syncActionButtons();
  });

  clearBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (discStage === 1) resetDiscFlow();
    if (!clearArmed) {
      // Step 1 -> Step 2 (armed click confirm)
      clearArmed = true;
      clearTimeout(clearArmTimer);
      clearArmTimer = setTimeout(() => {
        if (clearArmed) {
          resetClearArm();
          syncActionButtons();
        }
      }, 5000);
      syncActionButtons();
      return;
    }
    // Step 2 confirmed -> wipe history & localStorage cache
    resetClearArm();
    cachedHist = [];
    saveJson(STORE_HIST, []);
    lastState.history = [];
    lastHistSig = '';
    renderHistory([]);
    syncActionButtons();
    pushCmd({ action: 'clear_history' });
  });

  let drag = null;
  grip.addEventListener('mousedown', (e) => {
    const r = wrap.getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    wrap.classList.add('dragging');
    e.preventDefault();
  });
  window.addEventListener('mousemove', (e) => {
    if (!drag) return;
    ui.left = Math.round(e.clientX - drag.dx);
    ui.top = Math.round(e.clientY - drag.dy);
    applyLayout();
  });
  window.addEventListener('mouseup', () => {
    if (drag) {
      drag = null;
      wrap.classList.remove('dragging');
    }
  });
  grip.addEventListener('dblclick', () => {
    ui.left = null;
    ui.top = 6;
    ui.scale = 1.0;
    applyLayout();
  });

  window.__TOC_HUD_RENDER__ = render;
  window.__TOC_HUD_CONSUME__ = () => {
    const q = window.__TOC_HUD_CMD_QUEUE__ || [];
    window.__TOC_HUD_CMD_QUEUE__ = [];
    return q;
  };
  window.__TOC_HUD_GET_CACHED_HIST__ = () => cachedHist;

  render(lastState);
  return true;
}
"""


def _ts() -> str:
    return datetime.now().strftime("%H:%M:%S")


def log(msg: str) -> None:
    print(f"[{_ts()}] {msg}", flush=True)


def notify_user(title: str, body: str) -> None:
    """Alert the human operator via terminal bell and optional notify-send."""
    sys.stdout.write("\a")
    sys.stdout.flush()
    if shutil.which("notify-send"):
        try:
            subprocess.run(
                ["notify-send", "-u", "critical", title, body],
                check=False,
                timeout=3,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        except Exception:
            pass


def real_user_home() -> Path:
    """Resolve the OS user's real home directory even if $HOME was overridden."""
    try:
        return Path(pwd.getpwuid(os.getuid()).pw_dir)
    except Exception:
        return Path.home()


def default_chrome_user_data_dir() -> Path:
    candidates = [
        real_user_home() / ".config" / "google-chrome",
        Path.home() / ".config" / "google-chrome",
        real_user_home() / ".config" / "chromium",
    ]
    for c in candidates:
        if (c / "Local State").is_file():
            return c
    return candidates[0]


def sanitize_slot_name(raw: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9._-]+", "_", raw.strip().lower()).strip("._-")
    return cleaned or "default"


def default_dedicated_profile_dir(slot: str) -> Path:
    return (
        real_user_home()
        / ".local"
        / "share"
        / "take-over-colab"
        / "chrome-profiles"
        / sanitize_slot_name(slot)
    )


@dataclass(frozen=True)
class ChromeProfileInfo:
    directory: str
    name: str
    email: str
    gaia_name: str


def list_chrome_profiles(user_data_dir: Path) -> list[ChromeProfileInfo]:
    ls_path = user_data_dir / "Local State"
    if not ls_path.is_file():
        return []
    data = json.loads(ls_path.read_text(encoding="utf-8", errors="replace"))
    cache = data.get("profile", {}).get("info_cache", {})
    out: list[ChromeProfileInfo] = []
    for prof_dir, info in sorted(cache.items()):
        out.append(
            ChromeProfileInfo(
                directory=prof_dir,
                name=str(info.get("name") or ""),
                email=str(info.get("user_name") or ""),
                gaia_name=str(info.get("gaia_name") or ""),
            )
        )
    return out


def resolve_chrome_profile(
    user_data_dir: Path,
    *,
    account: str | None = None,
    profile_dir: str | None = None,
) -> ChromeProfileInfo | None:
    profiles = list_chrome_profiles(user_data_dir)
    if profile_dir:
        for p in profiles:
            if p.directory == profile_dir:
                return p
        return ChromeProfileInfo(profile_dir, "", account or "", "")
    if not account:
        return profiles[0] if profiles else None
    needle = account.strip().lower()
    for p in profiles:
        if needle == p.email.lower():
            return p
    for p in profiles:
        hay = " ".join([p.email, p.gaia_name, p.name, p.directory]).lower()
        if needle in hay:
            return p
    return None


def read_cdp_ws_url(user_data_dir: Path, explicit_cdp: str | None = None) -> str:
    if explicit_cdp:
        return explicit_cdp
    port_file = user_data_dir / "DevToolsActivePort"
    if not port_file.is_file():
        raise FileNotFoundError(
            f"Missing {port_file}. Open Chrome with remote debugging enabled "
            "(chrome://inspect/#remote-debugging or --remote-debugging-port=9222)."
        )
    lines = [
        ln.strip()
        for ln in port_file.read_text(encoding="utf-8").splitlines()
        if ln.strip()
    ]
    if len(lines) < 2:
        raise ValueError(f"Malformed DevToolsActivePort file: {port_file}")
    return f"ws://127.0.0.1:{lines[0]}{lines[1]}"


def probe_cdp_http(port: int, timeout_s: float = 1.5) -> str | None:
    """Return webSocketDebuggerUrl if a CDP endpoint is live on 127.0.0.1:<port>."""
    url = f"http://127.0.0.1:{port}/json/version"
    try:
        with urllib.request.urlopen(url, timeout=timeout_s) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return data.get("webSocketDebuggerUrl") or f"http://127.0.0.1:{port}"
    except Exception:
        return None


def ensure_dedicated_chrome(
    *,
    dedicated_dir: Path,
    port: int,
    chrome_bin: str,
    initial_url: str,
    launch_timeout_s: float = 20.0,
) -> str:
    """Connect to existing dedicated Chrome on `port`, or launch a new visible one."""
    existing = probe_cdp_http(port)
    if existing:
        log(f"[dedicated] Reusing running dedicated Chrome on port {port}.")
        return existing

    dedicated_dir.mkdir(parents=True, exist_ok=True)
    try:
        os.chmod(dedicated_dir, 0o700)
    except OSError:
        pass

    cmd = [
        chrome_bin,
        f"--user-data-dir={dedicated_dir}",
        f"--remote-debugging-port={port}",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-timer-throttling",
        "--disable-backgrounding-occluded-windows",
        "--disable-renderer-backgrounding",
        "--new-window",
        "--window-size=1280,860",
        initial_url,
    ]
    log(
        f"[dedicated] Launching isolated visible Chrome (port={port}, "
        f"user_data_dir={dedicated_dir})..."
    )
    subprocess.Popen(
        cmd,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )
    deadline = time.monotonic() + launch_timeout_s
    while time.monotonic() < deadline:
        ws = probe_cdp_http(port, timeout_s=1.0)
        if ws:
            log(f"[dedicated] Dedicated Chrome CDP ready on port {port}.")
            return ws
        time.sleep(0.4)
    raise TimeoutError(
        f"Dedicated Chrome failed to expose CDP on 127.0.0.1:{port} within {launch_timeout_s}s."
    )


def parse_gpu_tier(text: str) -> str | None:
    """Extract normalized Colab accelerator tier from UI label text."""
    if not text:
        return None
    up = text.upper()
    for tier in ("H100", "G4", "A100", "L4", "T4", "V100", "P100", "K80"):
        if re.search(rf"(?<![A-Z0-9]){tier}(?![A-Z0-9])", up):
            return tier
    if re.search(r"V6E[-_ ]?1", up):
        return "V6E1"
    if re.search(r"V5E[-_ ]?1", up):
        return "V5E1"
    if "TPU" in up or "V2-8" in up:
        return "TPU"
    if "PYTHON" in up or "CPU" in up or "NO ACCELERATOR" in up or "无加速器" in text:
        return "CPU"
    return None


def is_high_tier_gpu(gpu: str | None) -> bool:
    """Return True for high-tier GPUs (A100 / G4 / H100) requiring 3-step typed disconnect confirm."""
    if not gpu:
        return False
    return GPU_TIER_RANK.get(gpu.upper(), -1) >= GPU_TIER_RANK["A100"]


def is_gpu_acceptable(
    gpu: str | None, *, min_tier: str = "A100", accept_gpus: set[str] | None = None
) -> bool:
    if not gpu:
        return False
    g = gpu.upper()
    if accept_gpus is not None:
        return g in accept_gpus
    mt = min_tier.upper()
    if mt in ("CPU", "NONE"):
        return True
    if mt in TPU_TIER_RANK:
        return TPU_TIER_RANK.get(g, -1) >= TPU_TIER_RANK[mt]
    rank = GPU_TIER_RANK.get(g, -1)
    min_rank = GPU_TIER_RANK.get(mt, 3)
    return rank >= min_rank


def extract_colab_file_id(url: str) -> str | None:
    m = re.search(r"colab\.research\.google\.com/drive/([A-Za-z0-9_-]+)", url)
    return m.group(1) if m else None


def is_colab_notebook_url(url: str) -> bool:
    """Return True when URL points to an actual opened Colab notebook (not the landing page)."""
    return bool(
        re.search(
            r"colab\.research\.google\.com/(drive|github|gist)/[^/?#]+",
            url or "",
            re.I,
        )
    )


class ColabBrowserController:
    """Drives a single visible Colab notebook tab over Playwright CDP without stealing focus."""

    def __init__(
        self,
        page: Any,
        *,
        target_url: str,
        expected_account: str | None,
        target_gpu: str = "G4",
        min_tier: str = "A100",
        accept_gpus: set[str] | None = None,
        stuck_timeout_sec: float = 0.0,
        no_gpu_wait_sec: float = 300.0,
        connect_poll_sec: float = 1.0,
        max_attempts: int = 0,
        run_handoff: bool = False,
        bring_to_front: bool = False,
        enable_hud: bool = True,
        start_paused: bool = False,
        stay_alive: bool = True,
    ):
        self.page = page
        self.target_url = target_url
        self.expected_account = expected_account
        self.target_gpu = target_gpu.upper()
        self.min_tier = min_tier.upper()
        self.accept_gpus = accept_gpus
        self.stuck_timeout_sec = stuck_timeout_sec
        self.no_gpu_wait_sec = no_gpu_wait_sec
        self.connect_poll_sec = connect_poll_sec
        self.max_attempts = max_attempts
        self.run_handoff = run_handoff
        self.bring_to_front = bring_to_front
        self.enable_hud = enable_hud
        self.paused = start_paused
        self.stay_alive = stay_alive

        self.attempt: int = 0
        self.history: list[dict[str, Any]] = []
        self._hud_seeded: bool = False
        self._last_connected: bool = False
        self._last_connected_gpu: str | None = None

        self.page.on("dialog", self._on_native_dialog)

    def ensure_hud(self) -> None:
        """Inject or restore the floating in-page Colab grabber HUD."""
        if not self.enable_hud:
            return
        try:
            self.page.evaluate(HUD_INJECT_JS)
            if not self._hud_seeded:
                cached = self.page.evaluate(
                    "() => window.__TOC_HUD_GET_CACHED_HIST__ ? window.__TOC_HUD_GET_CACHED_HIST__() : []"
                )
                if isinstance(cached, list) and cached and not self.history:
                    self.history = list(cached)[-60:]
                self._hud_seeded = True
        except Exception:
            pass

    def record_event(
        self,
        tag: str,
        msg: str,
        *,
        level: str = "info",
        attempt: int | None = None,
    ) -> None:
        """Append a structured history item and refresh the in-page HUD."""
        entry = {
            "ts": _ts(),
            "attempt": self.attempt if attempt is None else attempt,
            "tag": tag,
            "msg": msg[:180],
            "level": level,
        }
        self.history.append(entry)
        if len(self.history) > 80:
            self.history = self.history[-80:]
        self.sync_hud()

    def sync_hud(
        self,
        *,
        status_kind: str | None = None,
        status_text: str | None = None,
        sub_left: str | None = None,
        sub_right: str | None = None,
        pill_text: str | None = None,
        connected: bool | None = None,
        connected_gpu: str | None = None,
    ) -> None:
        """Push current controller state & history into the floating browser HUD."""
        if not self.enable_hud:
            return
        self.ensure_hud()
        eff_conn = self._last_connected if connected is None else connected
        eff_gpu = (
            self._last_connected_gpu
            if connected_gpu is None and connected is None
            else (connected_gpu if eff_conn else None)
        )
        payload: dict[str, Any] = {
            "paused": self.paused,
            "connected": eff_conn,
            "connected_gpu": eff_gpu,
            "target_gpu": self.target_gpu,
            "min_tier": self.min_tier,
            "attempt": self.attempt,
            "history": self.history[-60:],
        }
        if status_kind is not None:
            payload["status_kind"] = status_kind
        if status_text is not None:
            payload["status_text"] = status_text
        if sub_left is not None:
            payload["sub_left"] = sub_left
        if sub_right is not None:
            payload["sub_right"] = sub_right
        if pill_text is not None:
            payload["pill_text"] = pill_text
        try:
            self.page.evaluate(
                "(st) => { if (window.__TOC_HUD_RENDER__) window.__TOC_HUD_RENDER__(st); }",
                payload,
            )
        except Exception:
            pass

    def poll_hud_commands(self) -> list[str]:
        """Consume user clicks from the floating browser HUD; return list of actions."""
        if not self.enable_hud:
            return []
        self.ensure_hud()
        try:
            cmds = self.page.evaluate(
                "() => window.__TOC_HUD_CONSUME__ ? window.__TOC_HUD_CONSUME__() : []"
            )
        except Exception:
            return []
        actions: list[str] = []
        for c in cmds or []:
            act = str(c.get("action") or "")
            actions.append(act)
            if c.get("target_gpu"):
                self.target_gpu = str(c["target_gpu"]).upper()
            if c.get("min_tier"):
                self.min_tier = str(c["min_tier"]).upper()
            if act == "pause":
                if not self.paused:
                    self.paused = True
                    log("[hud] User clicked Pause.")
                    self.record_event("手动暂停", "已在界面暂停自动抢卡", level="muted")
                self.sync_hud(
                    status_kind="paused",
                    status_text="已暂停",
                    pill_text=self.target_gpu,
                    sub_left="已暂停 · 点击 ▶ 开始继续抢卡",
                )
            elif act == "start":
                was_paused = self.paused
                self.paused = False
                if was_paused:
                    log(
                        f"[hud] User clicked Start (target={self.target_gpu}, min={self.min_tier})."
                    )
                    self.record_event(
                        "开始抢卡",
                        f"目标 {self.target_gpu} / 最低 {self.min_tier}+",
                        level="info",
                    )
                self.sync_hud(
                    status_kind="running",
                    status_text="准备抢卡...",
                    pill_text=self.target_gpu,
                )
            elif act == "config":
                log(f"[hud] Updated config: target={self.target_gpu}, min_tier={self.min_tier}")
                self.record_event(
                    "改配置",
                    f"目标={self.target_gpu}, 最低={self.min_tier}+",
                    level="muted",
                )
            elif act == "clear_history":
                self.history = []
                log("[hud] User confirmed Clear History & local cache.")
                self.sync_hud()
            elif act == "disconnect_session":
                st = self.read_connection_state()
                if not st["connected"]:
                    log("[hud] Disconnect requested while not connected; ignored.")
                    self.sync_hud()
                    continue
                gpu_label = st["gpu"] or "未知"
                confirmed_gpu = str(c.get("confirmed_gpu") or "").strip().upper()
                if is_high_tier_gpu(st["gpu"]) and confirmed_gpu != (st["gpu"] or "").upper():
                    log(
                        f"[hud-guard] Blocked disconnect for high-tier GPU {gpu_label} "
                        f"(confirmed_gpu={confirmed_gpu!r})."
                    )
                    self.record_event(
                        "拦截断开",
                        f"高阶卡 {gpu_label} 未通过卡名三次确认",
                        level="warn",
                    )
                    continue
                self.paused = True
                log(f"[hud] User confirmed Disconnect Session (gpu={gpu_label}).")
                self.sync_hud(
                    status_kind="paused",
                    status_text=f"正在断开 {gpu_label}...",
                    sub_left=f"正在断开 {gpu_label} 并清理会话...",
                    sub_right="处理中",
                )
                self.disconnect_runtime()
                res = self.inspect_and_clean_sessions(keep_current=False)
                self.read_connection_state()
                self.record_event(
                    "断开会话",
                    f"已断开 {gpu_label}（清理 {res['terminated']} 个，剩余 {len(res['sessions'])} 个）",
                    level="warn",
                )
                self.sync_hud(
                    status_kind="paused",
                    status_text="已暂停",
                    pill_text=self.target_gpu,
                    sub_left=f"已断开 {gpu_label} · 点击 ▶ 开始重新抢卡",
                    sub_right="已断开",
                )
            elif act == "clean_sessions":
                log("[hud] User triggered Manage sessions cleanup.")
                st = self.read_connection_state()
                keep = st["connected"] and is_gpu_acceptable(
                    st["gpu"], min_tier=self.min_tier, accept_gpus=self.accept_gpus
                )
                res = self.inspect_and_clean_sessions(keep_current=keep)
                self.record_event(
                    "清会话",
                    f"已清理 {res['terminated']} 个，剩余 {len(res['sessions'])} 个",
                    level="info",
                )
        return actions

    def _on_native_dialog(self, dialog: Any) -> None:
        try:
            log(f"[native-dialog] Accepting browser dialog ({dialog.type}): {dialog.message[:80]}")
            dialog.accept()
        except Exception:
            pass

    def read_signed_in_account(self) -> str:
        """Read top-right Google Account aria-label (empty string if not signed in)."""
        try:
            return self.page.evaluate(
                """() => {
                    const sels = [
                        'a[role="button"][aria-label*="Google Account"]',
                        'a[role="button"][aria-label*="Google 账号"]',
                        'a[role="button"][aria-label*="Google 账户"]',
                        'a[aria-label*="@"]',
                    ];
                    for (const s of sels) {
                        const el = document.querySelector(s);
                        if (el) return el.getAttribute('aria-label') || '';
                    }
                    return '';
                }"""
            )
        except Exception:
            return ""

    def wait_for_signed_in_colab(self, timeout_s: float = 600.0) -> str:
        """Wait for Colab to load; if signed out, pause passively for one-time user login."""
        notified = False
        deadline = time.monotonic() + timeout_s
        while time.monotonic() < deadline:
            url = self.page.url or ""
            on_google_login = "accounts.google.com" in url
            has_colab_btn = False
            if "colab.research.google.com" in url:
                try:
                    has_colab_btn = bool(
                        self.page.evaluate(
                            "() => Boolean(document.querySelector('colab-connect-button'))"
                        )
                    )
                except Exception:
                    has_colab_btn = False

            aria = self.read_signed_in_account() if has_colab_btn else ""
            signed_in_ok = False
            if has_colab_btn and aria:
                if not self.expected_account:
                    signed_in_ok = True
                elif self.expected_account.strip().lower() in aria.lower():
                    signed_in_ok = True
                else:
                    raise RuntimeError(
                        f"Account safety mismatch! Expected '{self.expected_account}', "
                        f"but Colab tab is signed in as: {aria!r}"
                    )

            if signed_in_ok:
                return aria

            if not notified and (on_google_login or (has_colab_btn and not aria)):
                notified = True
                acct_hint = self.expected_account or "your Colab Google account"
                log(
                    f"[login] Waiting for one-time manual Google sign-in ({acct_hint}) "
                    "in the dedicated Chrome window..."
                )
                notify_user(
                    "Colab Sign-In Needed (One-Time)",
                    f"Please sign into {acct_hint} in the dedicated Colab Chrome window.",
                )
            time.sleep(1.5)
        raise TimeoutError(
            f"Timed out after {timeout_s}s waiting for signed-in Colab notebook."
        )

    def detect_captcha(self) -> str | None:
        """Detect an interactive visible CAPTCHA (ignoring invisible badges)."""
        return self.page.evaluate(
            """(reSrc) => {
                const rx = new RegExp(reSrc, 'i');
                for (const fr of document.querySelectorAll('iframe')) {
                    const src = (fr.src || '').toLowerCase();
                    if (
                        src.includes('recaptcha/api2/bframe') ||
                        src.includes('recaptcha/enterprise/bframe') ||
                        src.includes('hcaptcha.com/captcha') ||
                        src.includes('challenges.cloudflare.com')
                    ) {
                        const r = fr.getBoundingClientRect();
                        const st = window.getComputedStyle(fr);
                        const parentSt = fr.parentElement ? window.getComputedStyle(fr.parentElement) : null;
                        const hidden = (
                            st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0 ||
                            (parentSt && (parentSt.display === 'none' || parentSt.visibility === 'hidden' || parseFloat(parentSt.opacity) === 0))
                        );
                        if (!hidden && r.width > 80 && r.height > 80 && r.bottom > 0 && r.top < window.innerHeight) {
                            return 'Visible CAPTCHA challenge iframe: ' + src.slice(0, 80);
                        }
                    }
                    if (src.includes('recaptcha/api2/anchor') && !src.includes('size=invisible')) {
                        const r = fr.getBoundingClientRect();
                        if (r.width > 120 && r.height > 40 && r.bottom > 0 && r.top < window.innerHeight) {
                            return 'Visible reCAPTCHA checkbox iframe';
                        }
                    }
                }
                function walkDlgs(root, depth) {
                    if (!root || depth > 8) return null;
                    for (const d of root.querySelectorAll('dialog[open]')) {
                        const r = d.getBoundingClientRect();
                        if (r.width > 50 && r.height > 50) {
                            const host = d.getRootNode().host || d;
                            const txt = (host.innerText || d.innerText || '').trim();
                            if (rx.test(txt)) {
                                return 'CAPTCHA dialog: ' + txt.replace(/\\s+/g, ' ').slice(0, 120);
                            }
                        }
                    }
                    for (const el of root.querySelectorAll('*')) {
                        if (el.id === 'toc-grabber-hud-host') continue;
                        if (el.shadowRoot) {
                            const hit = walkDlgs(el.shadowRoot, depth + 1);
                            if (hit) return hit;
                        }
                    }
                    return null;
                }
                return walkDlgs(document, 0);
            }""",
            CAPTCHA_DIALOG_RE.pattern,
        )

    def pause_if_captcha(self) -> bool:
        """If CAPTCHA is visible, alert user and wait passively without touching it."""
        reason = self.detect_captcha()
        if not reason:
            return False
        log(f"[CAPTCHA] {reason}")
        log(
            "[CAPTCHA] Automation PAUSED (never clicks/bypasses CAPTCHA). "
            "Please open the Colab Chrome window and solve it manually..."
        )
        self.record_event("人机验证", reason, level="err")
        self.sync_hud(
            status_kind="alert",
            status_text="需人机验证",
            sub_left="请手动完成人机验证，完成后自动恢复",
        )
        notify_user(
            "Colab CAPTCHA Required",
            "Human verification detected in Colab. Please solve it in the Colab Chrome window.",
        )
        if self.bring_to_front:
            try:
                self.page.bring_to_front()
            except Exception:
                pass
        while True:
            self.poll_hud_commands()
            time.sleep(1.5)
            if not self.detect_captcha():
                log("[CAPTCHA] Challenge cleared by user; resuming automation.")
                self.record_event("验证通过", "人机验证已解除", level="ok")
                time.sleep(1.0)
                return True

    def read_open_dialogs(self) -> list[dict[str, Any]]:
        """Read all currently visible dialogs (md-dialog uses shadow dialog[open] + slotted host)."""
        return self.page.evaluate(
            """() => {
                const out = [];
                const seen = new Set();
                function walk(root, depth) {
                    if (!root || depth > 8) return;
                    for (const d of root.querySelectorAll('dialog[open]')) {
                        const r = d.getBoundingClientRect();
                        if (r.width < 30 || r.height < 30) continue;
                        const host = d.getRootNode().host || d;
                        if (seen.has(host)) continue;
                        seen.add(host);
                        const aria = (host.getAttribute && host.getAttribute('aria-label')) || d.getAttribute('aria-label') || '';
                        if (aria === 'Comments') continue;
                        const txt = (host.innerText || d.innerText || '').trim().replace(/\\s+/g, ' ');
                        if (!txt) continue;
                        const btns = [];
                        function findBtns(r2, d2) {
                            if (!r2 || d2 > 6) return;
                            for (const b of r2.querySelectorAll('md-filled-button, md-text-button, md-outlined-button, mwc-button, button')) {
                                const br = b.getBoundingClientRect();
                                if (br.width > 10 && br.height > 10) {
                                    const bt = (b.innerText || b.textContent || '').trim().replace(/\\s+/g, ' ');
                                    if (bt) {
                                        btns.push({
                                            tag: b.tagName.toLowerCase(),
                                            id: b.id || '',
                                            val: b.getAttribute('value') || '',
                                            txt: bt,
                                            x: Math.round(br.x + br.width / 2),
                                            y: Math.round(br.y + br.height / 2),
                                        });
                                    }
                                }
                                if (b.shadowRoot) findBtns(b.shadowRoot, d2 + 1);
                            }
                        }
                        findBtns(host, 0);
                        if (host.shadowRoot) findBtns(host.shadowRoot, 1);
                        out.push({
                            tag: host.tagName.toLowerCase(),
                            txt: txt.slice(0, 600),
                            buttons: btns,
                        });
                    }
                    for (const el of root.querySelectorAll('*')) {
                        if (el.id === 'toc-grabber-hud-host') continue;
                        if (el.shadowRoot) walk(el.shadowRoot, depth + 1);
                    }
                }
                walk(document, 0);
                return out;
            }"""
        )

    def read_toasts(self) -> list[str]:
        """Read bottom-left / global toast & snackbar notifications (e.g. G4 unavailable / downgrade)."""
        try:
            return self.page.evaluate(
                """() => {
                    const out = [];
                    const seen = new Set();
                    function walk(root, depth) {
                        if (!root || depth > 8) return;
                        const sels = [
                            'colab-toast', 'paper-toast', 'mwc-snackbar', 'md-snackbar',
                            '[role="alert"]', '[role="status"]', '.toast', '.snackbar',
                            'colab-notification', 'colab-banner',
                        ];
                        for (const el of root.querySelectorAll(sels.join(','))) {
                            const r = el.getBoundingClientRect();
                            if (r.width < 40 || r.height < 16) continue;
                            // Ignore the bottom status bar itself
                            if (el.tagName.toLowerCase() === 'colab-status-bar') continue;
                            const txt = (el.innerText || el.textContent || '').trim().replace(/\\s+/g, ' ');
                            if (txt && txt.length >= 6 && !seen.has(txt)) {
                                seen.add(txt);
                                out.push(txt.slice(0, 300));
                            }
                        }
                        for (const el of root.querySelectorAll('*')) {
                            if (el.shadowRoot) walk(el.shadowRoot, depth + 1);
                        }
                    }
                    walk(document, 0);
                    return out;
                }"""
            )
        except Exception:
            return []

    def _dismiss_dom_popups(self, *, close_dialogs: bool = False) -> None:
        """Dismiss open Colab menus (and optionally dialogs) via pure DOM JS (zero focus steal)."""
        try:
            self.page.evaluate(
                """(closeDialogs) => {
                    const escInit = {
                        key: 'Escape',
                        code: 'Escape',
                        keyCode: 27,
                        which: 27,
                        bubbles: true,
                        cancelable: true,
                        composed: true,
                    };
                    const openMenus = Array.from(
                        document.querySelectorAll('[role="menu"], .goog-menu, md-menu[open]')
                    ).filter((m) => {
                        const r = m.getBoundingClientRect();
                        return r.width > 10 && r.height > 10;
                    });
                    for (const m of openMenus) {
                        if (typeof m.close === 'function') {
                            try { m.close(); } catch (_) {}
                        }
                        m.dispatchEvent(new KeyboardEvent('keydown', escInit));
                        m.dispatchEvent(new KeyboardEvent('keyup', escInit));
                    }
                    if (openMenus.length > 0) {
                        document.dispatchEvent(new KeyboardEvent('keydown', escInit));
                        const ev = { bubbles: true, cancelable: true, composed: true, view: window, button: 0 };
                        document.documentElement.dispatchEvent(new MouseEvent('mousedown', ev));
                        document.documentElement.dispatchEvent(new MouseEvent('mouseup', ev));
                    }
                    if (closeDialogs) {
                        function closeWalk(root, depth) {
                            if (!root || depth > 8) return;
                            for (const d of root.querySelectorAll('dialog[open]')) {
                                const host = d.getRootNode().host || d;
                                const aria = (host.getAttribute && host.getAttribute('aria-label')) || d.getAttribute('aria-label') || '';
                                if (aria === 'Comments') continue;
                                if (typeof host.close === 'function') {
                                    try { host.close('cancel'); continue; } catch (_) {}
                                }
                                if (typeof d.close === 'function') {
                                    try { d.close('cancel'); continue; } catch (_) {}
                                }
                                d.dispatchEvent(new KeyboardEvent('keydown', escInit));
                            }
                            for (const el of root.querySelectorAll('*')) {
                                if (el.id === 'toc-grabber-hud-host') continue;
                                if (el.shadowRoot) closeWalk(el.shadowRoot, depth + 1);
                            }
                        }
                        closeWalk(document, 0);
                    }
                }""",
                close_dialogs,
            )
        except Exception:
            pass

    def _click_dialog_button(
        self,
        dialog_txt_prefix: str,
        *,
        val_match: str | None = None,
        text_pattern: str = "",
    ) -> bool:
        """Click a matching button inside an open modal dialog via pure DOM JS (zero focus steal)."""
        return bool(
            self.page.evaluate(
                f"""(args) => {{
                    {DOM_CLICK_JS_HELPER}
                    const rx = args.textPattern ? new RegExp(args.textPattern, 'i') : null;
                    const seen = new Set();
                    function findAndClickBtn(r2, d2) {{
                        if (!r2 || d2 > 6) return false;
                        for (const b of r2.querySelectorAll('md-filled-button, md-text-button, md-outlined-button, mwc-button, button')) {{
                            const br = b.getBoundingClientRect();
                            if (br.width > 10 && br.height > 10) {{
                                const bt = (b.innerText || b.textContent || '').trim().replace(/\\s+/g, ' ');
                                const bv = b.getAttribute('value') || '';
                                if ((args.valMatch && bv === args.valMatch) || (rx && bt && rx.test(bt))) {{
                                    return __tocFireClick(b);
                                }}
                            }}
                            if (b.shadowRoot && findAndClickBtn(b.shadowRoot, d2 + 1)) return true;
                        }}
                        return false;
                    }}
                    function walk(root, depth) {{
                        if (!root || depth > 8) return false;
                        const dlgs = Array.from(root.querySelectorAll('dialog[open]')).reverse();
                        for (const d of dlgs) {{
                            const r = d.getBoundingClientRect();
                            if (r.width < 30 || r.height < 30) continue;
                            const host = d.getRootNode().host || d;
                            if (seen.has(host)) continue;
                            seen.add(host);
                            const aria = (host.getAttribute && host.getAttribute('aria-label')) || d.getAttribute('aria-label') || '';
                            if (aria === 'Comments') continue;
                            const txt = (host.innerText || d.innerText || '').trim().replace(/\\s+/g, ' ');
                            if (args.prefix && !txt.startsWith(args.prefix)) continue;
                            if (findAndClickBtn(host, 0)) return true;
                            if (host.shadowRoot && findAndClickBtn(host.shadowRoot, 1)) return true;
                        }}
                        for (const el of root.querySelectorAll('*')) {{
                            if (el.id === 'toc-grabber-hud-host') continue;
                            if (el.shadowRoot && walk(el.shadowRoot, depth + 1)) return true;
                        }}
                        return false;
                    }}
                    return walk(document, 0);
                }}""",
                {
                    "prefix": dialog_txt_prefix[:120],
                    "valMatch": val_match or "",
                    "textPattern": text_pattern,
                },
            )
        )

    def pause_for_unknown_dialog(self, txt: str) -> None:
        """Hand any unrecognized modal dialog to the human operator and wait until dismissed."""
        snippet = txt[:220]
        log(f"[REVIEW-NEEDED] Unrecognized modal dialog detected: {snippet}")
        log(
            "[REVIEW-NEEDED] Automation PAUSED so you can inspect/handle it in the "
            "Colab Chrome window; will resume automatically once the dialog closes."
        )
        self.record_event("异常审理", snippet, level="err")
        self.sync_hud(
            status_kind="alert",
            status_text="需人工审理",
            sub_left=f"未识别弹窗: {snippet[:60]}",
        )
        notify_user(
            "Colab Exception — Manual Review Needed",
            snippet[:140],
        )
        while True:
            self.poll_hud_commands()
            time.sleep(1.5)
            still_open = any(
                d["txt"][:120] == txt[:120] for d in self.read_open_dialogs()
            )
            if not still_open:
                log("[REVIEW-NEEDED] Dialog closed by user; resuming automation.")
                self.record_event("审理完成", "异常弹窗已关闭", level="info")
                time.sleep(1.0)
                return

    def handle_blocking_dialogs(self) -> str | None:
        """Inspect open dialogs (topmost first); return event kind or None."""
        if self.pause_if_captcha():
            return "captcha_cleared"
        dialogs = self.read_open_dialogs()
        for d in reversed(dialogs):
            txt = d["txt"]
            if CAPTCHA_DIALOG_RE.search(txt):
                self.pause_if_captcha()
                return "captcha_cleared"
            if NO_GPU_DIALOG_RE.search(txt):
                log(f"[dialog:no-gpu] Detected GPU unavailable dialog: {txt[:180]}")
                clicked = self._click_dialog_button(
                    txt, text_pattern=r"^(close|cancel|dismiss|关闭|取消)$"
                )
                if not clicked:
                    self._dismiss_dom_popups(close_dialogs=True)
                time.sleep(0.5)
                return "no_gpu"
            if TOO_MANY_SESSIONS_RE.search(txt):
                log(f"[dialog:sessions] Too many active sessions: {txt[:180]}")
                clicked = self._click_dialog_button(
                    txt, text_pattern=r"^(close|cancel|dismiss|关闭|取消)$"
                )
                if not clicked:
                    self._dismiss_dom_popups(close_dialogs=True)
                time.sleep(0.4)
                return "too_many_sessions"
            if CONFIRM_DIALOG_RE.search(txt):
                log(f"[dialog:confirm] Confirming runtime change/disconnect: {txt[:140]}")
                if self._click_dialog_button(
                    txt,
                    val_match="ok",
                    text_pattern=r"^(yes|ok|confirm|save|delete|terminate|是|确定|确认|保存)$",
                ):
                    time.sleep(0.6)
                    return "confirmed"
            if not BENIGN_DIALOG_RE.search(txt):
                self.pause_for_unknown_dialog(txt)
                return "user_reviewed"
        return None

    def read_connection_state(self) -> dict[str, Any]:
        """Inspect colab-connect-button and bottom-right colab-status-bar / #runtime-options."""
        state = self.page.evaluate(
            """() => {
                function deepQuery(root, sel) {
                    const hit = root.querySelector(sel);
                    if (hit) return hit;
                    for (const el of root.querySelectorAll('*')) {
                        if (el.shadowRoot) {
                            const sub = deepQuery(el.shadowRoot, sel);
                            if (sub) return sub;
                        }
                    }
                    return null;
                }
                const cb = deepQuery(document, 'colab-connect-button');
                let icon = '';
                let btnText = '';
                let hasRamDisk = false;
                if (cb && cb.shadowRoot) {
                    const ic = cb.shadowRoot.querySelector('#connect-icon');
                    if (ic) icon = (ic.innerText || ic.textContent || '').trim();
                    const btn = cb.shadowRoot.querySelector('#connect');
                    if (btn) btnText = (btn.innerText || btn.textContent || '').trim().replace(/\\s+/g, ' ');
                    const full = (cb.shadowRoot.textContent || '');
                    hasRamDisk = /RAM|Disk|内存|磁盘/i.test(full);
                }
                const rtBtn = deepQuery(document, '#runtime-options');
                const runtimeLabel = rtBtn ? (rtBtn.innerText || rtBtn.textContent || '').trim().replace(/\\s+/g, ' ') : '';
                const sb = document.querySelector('colab-status-bar');
                let statusBarText = '';
                if (sb) {
                    statusBarText = (sb.innerText || sb.textContent || '').trim().replace(/\\s+/g, ' ');
                }
                return {
                    icon,
                    btnText,
                    hasRamDisk,
                    runtimeLabel,
                    statusBarText,
                };
            }"""
        )
        icon = state["icon"]
        btn_text = state["btnText"]
        rt_label = state["runtimeLabel"]
        sb_text = state["statusBarText"]
        # Extract bottom-right status hint (e.g. "Allocating runtime", "Initializing", "dns G4 (Python 3)")
        rt_hint = rt_label
        if not rt_hint and sb_text:
            for pat in (
                r"(Allocating runtime|Initializing|Connecting|Reconnecting|Busy|Connected|"
                r"正在分配运行时|正在初始化|正在连接|已连接)",
            ):
                m = re.search(pat, sb_text, re.I)
                if m:
                    rt_hint = m.group(1)
                    break

        gpu = parse_gpu_tier(rt_label) or parse_gpu_tier(btn_text)

        if icon == "done" or (
            state["hasRamDisk"]
            and not TRANSIENT_PHASE_RE.search(btn_text)
            and not DISCONNECTED_PHASE_RE.search(btn_text)
        ):
            phase = "connected"
        elif (
            icon == "more_horiz"
            or TRANSIENT_PHASE_RE.search(btn_text)
            or TRANSIENT_PHASE_RE.search(rt_hint)
        ):
            phase = f"connecting:{btn_text or icon}:{rt_hint}"
        elif DISCONNECTED_PHASE_RE.search(btn_text):
            phase = "disconnected"
        else:
            phase = f"unknown:{btn_text or icon}:{rt_hint}"

        is_connected = phase == "connected"
        self._last_connected = is_connected
        self._last_connected_gpu = gpu if is_connected else None

        return {
            "phase": phase,
            "connected": is_connected,
            "connecting": phase.startswith("connecting:"),
            "disconnected": phase == "disconnected",
            "icon": icon,
            "btn_text": btn_text,
            "runtime_label": rt_label,
            "status_hint": rt_hint,
            "gpu": gpu,
        }

    def _open_connect_dropdown(self) -> bool:
        """Open the top-right connect dropdown menu via pure DOM JS (zero focus steal)."""
        self._dismiss_dom_popups(close_dialogs=False)
        time.sleep(0.2)
        clicked = bool(
            self.page.evaluate(
                f"""() => {{
                    {DOM_CLICK_JS_HELPER}
                    const cb = document.querySelector('colab-connect-button');
                    if (!cb || !cb.shadowRoot) return false;
                    const dd = cb.shadowRoot.querySelector('#connect-dropdown');
                    if (!dd) return false;
                    return __tocFireClick(dd);
                }}"""
            )
        )
        if not clicked:
            return False
        time.sleep(0.6)
        return True

    def _click_dropdown_item(self, pattern: str, *, command: str | None = None) -> bool:
        """Open the connect dropdown and click a matching enabled menuitem via pure DOM JS."""
        if not self._open_connect_dropdown():
            return False
        clicked = bool(
            self.page.evaluate(
                f"""(args) => {{
                    {DOM_CLICK_JS_HELPER}
                    const rx = new RegExp(args.pattern, 'i');
                    function findAndClick(root, depth) {{
                        if (!root || depth > 6) return false;
                        for (const el of root.querySelectorAll('[role="menuitem"], md-menu-item')) {{
                            const r = el.getBoundingClientRect();
                            if (r.width <= 20 || r.height <= 10 || r.x <= window.innerWidth * 0.4) continue;
                            const disabled = (
                                el.getAttribute('aria-disabled') === 'true' ||
                                el.disabled === true ||
                                (el.className && /disabled/i.test(String(el.className)))
                            );
                            if (disabled) continue;
                            const cmd = el.getAttribute('command') || '';
                            const txt = (el.innerText || el.textContent || '').trim().replace(/\\s+/g, ' ');
                            if ((args.command && cmd === args.command) || rx.test(txt)) {{
                                return __tocFireClick(el);
                            }}
                        }}
                        for (const el of root.querySelectorAll('*')) {{
                            if (el.id === 'toc-grabber-hud-host') continue;
                            if (el.shadowRoot && findAndClick(el.shadowRoot, depth + 1)) return true;
                        }}
                        return false;
                    }}
                    return findAndClick(document, 0);
                }}""",
                {"pattern": pattern, "command": command or ""},
            )
        )
        if clicked:
            time.sleep(0.6)
            return True
        self._dismiss_dom_popups(close_dialogs=False)
        return False

    def _click_runtime_menu_item(self, pattern: str, *, command: str | None = None) -> bool:
        """Fallback: open top-bar Runtime menu and click a matching item via pure DOM JS."""
        self._dismiss_dom_popups(close_dialogs=False)
        time.sleep(0.15)
        opened = bool(
            self.page.evaluate(
                f"""() => {{
                    {DOM_CLICK_JS_HELPER}
                    const rt = document.querySelector('#runtime-menu-button');
                    if (!rt) return false;
                    return __tocFireClick(rt);
                }}"""
            )
        )
        if not opened:
            return False
        time.sleep(0.4)
        clicked = bool(
            self.page.evaluate(
                f"""(args) => {{
                    {DOM_CLICK_JS_HELPER}
                    const rx = new RegExp(args.pattern, 'i');
                    const scope = document.querySelector('#runtime-menu') || document;
                    for (const el of scope.querySelectorAll('[role="menuitem"]')) {{
                        const r = el.getBoundingClientRect();
                        if (r.width <= 10 || r.height <= 10) continue;
                        const disabled = (
                            el.getAttribute('aria-disabled') === 'true' ||
                            (el.className && /disabled/i.test(String(el.className)))
                        );
                        if (disabled) continue;
                        const cmd = el.getAttribute('command') || '';
                        const txt = (el.innerText || el.textContent || '').trim().replace(/\\s+/g, ' ');
                        if ((args.command && cmd === args.command) || rx.test(txt)) {{
                            return __tocFireClick(el);
                        }}
                    }}
                    return false;
                }}""",
                {"pattern": pattern, "command": command or ""},
            )
        )
        if clicked:
            time.sleep(0.6)
            return True
        self._dismiss_dom_popups(close_dialogs=False)
        return False

    def inspect_and_clean_sessions(self, *, keep_current: bool) -> dict[str, Any]:
        """Open Manage sessions, inspect all active sessions, and close extras."""
        log(f"[sessions] Checking Manage sessions (keep_current={keep_current})...")
        opened = self._click_dropdown_item(
            r"(Manage sessions|管理会话)", command="manage-sessions"
        )
        if not opened:
            opened = self._click_runtime_menu_item(
                r"(Manage sessions|管理会话)", command="manage-sessions"
            )
        if not opened:
            log("[sessions-warn] Could not open Manage sessions dialog.")
            return {"opened": False, "sessions": [], "terminated": 0}

        time.sleep(1.5)
        terminated = 0

        def _read_rows() -> list[dict[str, Any]]:
            return self.page.evaluate(
                """() => {
                    const host = document.querySelector('colab-sessions-dialog');
                    if (!host || !host.shadowRoot) return [];
                    const rows = [];
                    const sessions = host.shadowRoot.querySelectorAll('colab-session');
                    sessions.forEach((row, idx) => {
                        const r = row.getBoundingClientRect();
                        if (r.width === 0 || r.height === 0) return;
                        let title = '';
                        let meta = '';
                        if (row.shadowRoot) {
                            const t = row.shadowRoot.querySelector('.session-title');
                            const m = row.shadowRoot.querySelector('.notebook-metadata');
                            title = t ? (t.innerText || '').trim() : '';
                            meta = m ? (m.innerText || '').trim() : '';
                        }
                        const accelEl = row.querySelector('.accel-column');
                        const accel = accelEl ? (accelEl.innerText || '').trim() : '';
                        const termBtn = row.querySelector('md-icon-button, mwc-icon-button, button');
                        let hasTermBtn = false;
                        if (termBtn) {
                            const inner = termBtn.shadowRoot ? termBtn.shadowRoot.querySelector('button') : null;
                            const br = (inner || termBtn).getBoundingClientRect();
                            hasTermBtn = br.width > 0 && br.height > 0;
                        }
                        rows.push({
                            idx,
                            title,
                            meta,
                            is_current: /current session|当前会话/i.test(meta),
                            accel,
                            has_term_btn: hasTermBtn,
                        });
                    });
                    return rows;
                }"""
            )

        rows = _read_rows()
        log(
            f"[sessions] Active sessions found: {len(rows)} "
            + (
                "["
                + ", ".join(
                    f"{r['title']}({r['accel']}{'*current' if r['is_current'] else ''})"
                    for r in rows
                )
                + "]"
                if rows
                else "[]"
            )
        )

        for _ in range(12):
            rows = _read_rows()
            target_row = None
            for r in rows:
                if keep_current and r["is_current"]:
                    continue
                if r["has_term_btn"]:
                    target_row = r
                    break
            if target_row is None:
                break
            log(
                f"[sessions] Terminating session: {target_row['title']!r} "
                f"(accel={target_row['accel']}, current={target_row['is_current']})"
            )
            clicked_term = bool(
                self.page.evaluate(
                    f"""(targetIdx) => {{
                        {DOM_CLICK_JS_HELPER}
                        const host = document.querySelector('colab-sessions-dialog');
                        if (!host || !host.shadowRoot) return false;
                        const sessions = host.shadowRoot.querySelectorAll('colab-session');
                        const row = sessions[targetIdx];
                        if (!row) return false;
                        const termBtn = row.querySelector('md-icon-button, mwc-icon-button, button');
                        return __tocFireClick(termBtn);
                    }}""",
                    target_row["idx"],
                )
            )
            if not clicked_term:
                break
            terminated += 1
            time.sleep(0.8)
            self.handle_blocking_dialogs()
            time.sleep(0.7)

        remaining = _read_rows()
        close_clicked = bool(
            self.page.evaluate(
                f"""() => {{
                    {DOM_CLICK_JS_HELPER}
                    for (const d of document.querySelectorAll('md-dialog, mwc-dialog')) {{
                        if (!d.querySelector('colab-sessions-dialog')) continue;
                        const btns = d.querySelectorAll('md-filled-button, md-text-button, md-outlined-button, mwc-button, button');
                        for (const b of btns) {{
                            const t = (b.innerText || '').trim();
                            if (/^(close|关闭)$/i.test(t)) {{
                                return __tocFireClick(b);
                            }}
                        }}
                    }}
                    return false;
                }}"""
            )
        )
        if not close_clicked:
            self._dismiss_dom_popups(close_dialogs=True)
        time.sleep(0.5)
        log(f"[sessions] Cleanup done: terminated={terminated}, remaining={len(remaining)}")
        return {"opened": True, "sessions": remaining, "terminated": terminated}

    def disconnect_runtime(self) -> None:
        """Click Disconnect and delete runtime and confirm if prompted."""
        log("[action] Disconnecting and deleting current runtime...")
        ok = self._click_dropdown_item(
            r"(Disconnect and delete runtime|断开连接并删除运行时)",
            command="powerwash-current-vm",
        )
        if not ok:
            ok = self._click_runtime_menu_item(
                r"(Disconnect and delete runtime|断开连接并删除运行时)",
                command="powerwash-current-vm",
            )
        if not ok:
            log("[action] Disconnect menu item not active/present (already disconnected).")
            return
        time.sleep(0.6)
        self.handle_blocking_dialogs()
        deadline = time.monotonic() + 12.0
        while time.monotonic() < deadline:
            self.handle_blocking_dialogs()
            st = self.read_connection_state()
            if st["disconnected"]:
                log("[action] Runtime cleanly disconnected.")
                return
            time.sleep(0.5)
        log("[action-warn] Runtime did not show disconnected within 12s after disconnect click.")

    def select_gpu_in_runtime_dialog(self, gpu: str) -> bool:
        """Open Change runtime type, pick target GPU (e.g. G4), and click Save via pure DOM JS."""
        gpu_up = gpu.upper()
        radio_val = GPU_RADIO_VALUE.get(gpu_up)
        if radio_val is None:
            raise ValueError(f"Unsupported target GPU: {gpu}")

        log(f"[action] Selecting accelerator '{gpu_up}' (value='{radio_val}') in Change runtime type...")
        opened = self._click_dropdown_item(
            r"(Change runtime type|更改运行时类型)", command="change-runtime-type"
        )
        if not opened:
            opened = self._click_runtime_menu_item(
                r"(Change runtime type|更改运行时类型)", command="change-runtime-type"
            )
        if not opened:
            log("[action-err] Could not find Change runtime type menu item.")
            return False
        time.sleep(0.4)

        res = self.page.evaluate(
            f"""(targetVal) => {{
                {DOM_CLICK_JS_HELPER}
                function deepQueryAll(root, sel, acc = []) {{
                    if (!root) return acc;
                    for (const el of root.querySelectorAll(sel)) acc.push(el);
                    for (const el of root.querySelectorAll('*')) {{
                        if (el.id === 'toc-grabber-hud-host') continue;
                        if (el.shadowRoot) deepQueryAll(el.shadowRoot, sel, acc);
                    }}
                    return acc;
                }}
                const radios = deepQueryAll(document, 'mwc-radio[name="accelerator"]');
                const target = radios.find(r => (r.value || r.getAttribute('value') || '') === targetVal);
                if (!target) {{
                    return {{ok: false, reason: 'radio not found', available: radios.map(r => r.value || r.getAttribute('value'))}};
                }}
                if (target.disabled || target.getAttribute('aria-disabled') === 'true') {{
                    return {{ok: false, reason: 'radio disabled (GPU tier unavailable on this account)'}};
                }}
                const wasChecked = Boolean(target.checked);
                if (!wasChecked) {{
                    __tocFireClick(target);
                    if (!target.checked) {{
                        target.checked = true;
                        target.dispatchEvent(new Event('input', {{ bubbles: true, composed: true }}));
                        target.dispatchEvent(new Event('change', {{ bubbles: true, composed: true }}));
                    }}
                }}
                return {{ ok: true, wasChecked, nowChecked: Boolean(target.checked) }};
            }}""",
            radio_val,
        )
        if not res.get("ok"):
            log(f"[action-err] Cannot select {gpu_up}: {res}")
            self._dismiss_dom_popups(close_dialogs=True)
            return False

        if not res.get("wasChecked"):
            time.sleep(0.4)

        saved = bool(
            self.page.evaluate(
                f"""() => {{
                    {DOM_CLICK_JS_HELPER}
                    function deepQueryAll(root, sel, acc = []) {{
                        if (!root) return acc;
                        for (const el of root.querySelectorAll(sel)) acc.push(el);
                        for (const el of root.querySelectorAll('*')) {{
                            if (el.id === 'toc-grabber-hud-host') continue;
                            if (el.shadowRoot) deepQueryAll(el.shadowRoot, sel, acc);
                        }}
                        return acc;
                    }}
                    for (const b of deepQueryAll(document, 'md-filled-button, mwc-button')) {{
                        const br = b.getBoundingClientRect();
                        const txt = (b.innerText || '').trim();
                        if (br.width > 10 && br.height > 10 && (b.getAttribute('value') === 'ok' || /^(save|保存)$/i.test(txt))) {{
                            return __tocFireClick(b);
                        }}
                    }}
                    return false;
                }}"""
            )
        )
        if saved:
            time.sleep(0.8)
            self.handle_blocking_dialogs()
        else:
            self._dismiss_dom_popups(close_dialogs=True)
            log("[action-err] Save button not found in Change runtime type dialog.")
            return False
        log(f"[action] Saved runtime type '{gpu_up}'.")
        return True

    def click_connect(self) -> bool:
        """Click the top-right Connect button if currently disconnected."""
        st = self.read_connection_state()
        if st["connected"] or st["connecting"]:
            return True
        ok = self.page.evaluate(
            """() => {
                const cb = document.querySelector('colab-connect-button');
                if (!cb || !cb.shadowRoot) return false;
                const btn = cb.shadowRoot.querySelector('#connect');
                if (!btn) return false;
                btn.click();
                return true;
            }"""
        )
        if not ok:
            log("[action-warn] Connect button not visible.")
            return False
        log(f"[action] Clicking top-right Connect ({st['btn_text']!r})...")
        return True

    def reload_notebook(self, reason: str) -> None:
        log(f"[reload] Reloading Colab page ({reason})...")
        self.page.reload(wait_until="domcontentloaded", timeout=30000)
        self.wait_for_signed_in_colab(timeout_s=60.0)
        time.sleep(2.0)
        self.pause_if_captcha()

    def run_first_code_cell(self) -> None:
        """Optionally execute the single handoff code cell after GPU is secured."""
        log("[handoff] Triggering execution of the handoff code cell...")
        clicked = self.page.evaluate(
            """() => {
                const runBtn = document.querySelector('colab-run-button');
                if (!runBtn) return false;
                const r = runBtn.getBoundingClientRect();
                if (r.width > 0 && r.height > 0) {
                    runBtn.click();
                    return true;
                }
                return false;
            }"""
        )
        if clicked:
            log("[handoff] Clicked handoff cell Run button. Approve any Google Drive mount popup if prompted.")
        else:
            log("[handoff-warn] Could not find colab-run-button; run the cell manually in Chrome.")

    def _wait_while_paused(self) -> None:
        """Idle quietly while paused, refreshing live server telemetry in the HUD."""
        while self.paused:
            self.poll_hud_commands()
            if not self.paused:
                return
            st = self.read_connection_state()
            if st["connected"] and is_gpu_acceptable(
                st["gpu"], min_tier=self.min_tier, accept_gpus=self.accept_gpus
            ):
                self.sync_hud(
                    status_kind="connected",
                    status_text=f"已连上 {st['gpu']}",
                    pill_text=st["gpu"] or self.target_gpu,
                    sub_left=f"当前运行: {st['runtime_label'] or st['gpu']}",
                    sub_right="已停止抢卡",
                )
            elif st["connected"]:
                self.sync_hud(
                    status_kind="paused",
                    status_text=f"已暂停 ({st['gpu']})",
                    pill_text=self.target_gpu,
                    sub_left=f"当前: {st['runtime_label'] or st['gpu']} · 点击 ▶ 开始切换 {self.target_gpu}",
                    sub_right="暂停中",
                )
            elif st["connecting"]:
                self.sync_hud(
                    status_kind="paused",
                    status_text="已暂停 (连接中)",
                    pill_text=self.target_gpu,
                    sub_left=f"页面仍在连接: {st['status_hint'] or st['btn_text']}",
                    sub_right="未接管",
                )
            else:
                self.sync_hud(
                    status_kind="paused",
                    status_text="已暂停",
                    pill_text=self.target_gpu,
                    sub_left=f"未连接 · 点击 ▶ 开始抢 {self.target_gpu} ({self.min_tier}+)",
                    sub_right=st["btn_text"] or "空闲",
                )
            time.sleep(0.8)

    def acquire_gpu(self) -> dict[str, Any]:
        """Main state machine loop with live in-page HUD Start/Pause & history."""
        acct = self.wait_for_signed_in_colab(timeout_s=600.0)
        log(f"[init] Verified Colab account: {acct.replace(chr(10), ' ')}")
        log(
            f"[init] Target GPU={self.target_gpu}, min_tier={self.min_tier}, "
            f"stuck_timeout={self.stuck_timeout_sec}s, no_gpu_wait={self.no_gpu_wait_sec}s, "
            f"hud={self.enable_hud}, start_paused={self.paused}, stay_alive={self.stay_alive}"
        )
        self.ensure_hud()
        self.read_connection_state()
        if self.paused:
            self.record_event("已挂载", f"抢卡栏已就绪（当前暂停 · 目标 {self.target_gpu}）", level="muted", attempt=0)
        else:
            self.record_event("已启动", f"自动抢卡启动（目标 {self.target_gpu} / 最低 {self.min_tier}+）", level="info", attempt=0)

        sessions_just_cleaned = False
        while True:
            self.poll_hud_commands()
            if self.paused:
                self._wait_while_paused()
                sessions_just_cleaned = False
                continue

            self.attempt += 1
            if self.max_attempts > 0 and self.attempt > self.max_attempts:
                raise RuntimeError(
                    f"Reached max attempts ({self.max_attempts}) without acquiring GPU >= {self.min_tier}."
                )
            log(f"================ Attempt #{self.attempt} ================")
            self.sync_hud(
                status_kind="running",
                status_text=f"抢卡中 #{self.attempt}",
                pill_text=self.target_gpu,
                sub_left=f"第 #{self.attempt} 轮检查页面状态...",
                sub_right=f"最低 {self.min_tier}+",
            )

            dlg_event = self.handle_blocking_dialogs()
            if self.paused:
                continue
            if dlg_event == "no_gpu":
                self.record_event("无卡弹窗", f"检测到无 GPU 弹窗，冷却 {int(self.no_gpu_wait_sec)}s", level="err")
                self._wait_no_gpu_cooldown("GPU unavailable dialog at cycle start")
                sessions_just_cleaned = False
                continue

            st = self.read_connection_state()
            log(
                f"[state] phase={st['phase']!r} btn={st['btn_text']!r} "
                f"runtime_label={st['runtime_label']!r} parsed_gpu={st['gpu']!r}"
            )

            # 1. Already connected to an acceptable GPU (>= min_tier)
            if st["connected"] and is_gpu_acceptable(
                st["gpu"], min_tier=self.min_tier, accept_gpus=self.accept_gpus
            ):
                log(f"[SUCCESS] Connected to acceptable GPU: {st['gpu']} ({st['runtime_label']})!")
                clean_res = self.inspect_and_clean_sessions(keep_current=True)
                if clean_res["terminated"] > 0:
                    self.record_event(
                        "清多余会话",
                        f"已关闭 {clean_res['terminated']} 个多余会话",
                        level="info",
                    )
                self.record_event(
                    f"{st['gpu']} 成功",
                    f"已连上 {st['runtime_label'] or st['gpu']}（剩余会话 {len(clean_res['sessions'])}）",
                    level="ok",
                )
                if self.run_handoff:
                    self.run_first_code_cell()
                notify_user(
                    f"Colab GPU Ready: {st['gpu']}",
                    f"Connected to {st['gpu']} ({st['runtime_label']}) with clean sessions.",
                )
                result = {
                    "gpu": st["gpu"],
                    "runtime_label": st["runtime_label"],
                    "attempts": self.attempt,
                }
                if self.enable_hud and self.stay_alive:
                    self.paused = True
                    self.sync_hud(
                        status_kind="connected",
                        status_text=f"已连上 {st['gpu']}",
                        pill_text=st["gpu"] or self.target_gpu,
                        sub_left=f"成功: {st['runtime_label'] or st['gpu']} · 随时可再点 ▶ 开始",
                        sub_right=f"共 {self.attempt} 轮",
                    )
                    log("[hud] Staying alive in paused state so in-page HUD remains interactive.")
                    continue
                return result

            # 2. Connected to CPU / no accelerator -> 5m cooldown
            if st["connected"] and st["gpu"] == "CPU":
                log("[fallback] Connected to CPU / no accelerator! Disconnecting and waiting cooldown...")
                self.record_event("跳无加速卡", f"分配到 CPU，断开后冷却 {int(self.no_gpu_wait_sec // 60)}m", level="err")
                self.disconnect_runtime()
                self.inspect_and_clean_sessions(keep_current=False)
                self._wait_no_gpu_cooldown("Fallback to CPU / no accelerator")
                sessions_just_cleaned = True
                continue

            # 3. Connected to a GPU below min_tier (e.g. L4 / T4) -> disconnect & retry target GPU
            if st["connected"]:
                log(
                    f"[downgrade] Connected to {st['gpu']} (< {self.min_tier}); "
                    f"disconnecting and re-selecting {self.target_gpu}..."
                )
                self.record_event(
                    f"{st['gpu']} 降级",
                    f"低于 {self.min_tier}，已断开重选 {self.target_gpu}",
                    level="warn",
                )
                self.sync_hud(
                    status_kind="running",
                    status_text=f"断开 {st['gpu']}...",
                    sub_left=f"{st['gpu']} < {self.min_tier}，正在断开并重选 {self.target_gpu}",
                )
                self.disconnect_runtime()
                self.inspect_and_clean_sessions(keep_current=False)
                sessions_just_cleaned = True

            # 4. Already connecting -> monitor / refresh if stuck
            elif st["connecting"]:
                outcome = self._wait_for_connection_result()
                if outcome == "paused":
                    continue
                if outcome == "reloaded":
                    self.record_event("超时刷新", "连接卡住已刷新网页并检查会话", level="warn")
                    st_after = self.read_connection_state()
                    keep = st_after["connected"] and is_gpu_acceptable(
                        st_after["gpu"], min_tier=self.min_tier, accept_gpus=self.accept_gpus
                    )
                    self.inspect_and_clean_sessions(keep_current=keep)
                    sessions_just_cleaned = True
                elif outcome == "no_gpu":
                    self.record_event("暂时无卡", f"无法连接 GPU，等待 {int(self.no_gpu_wait_sec // 60)}m 后重试", level="err")
                    self.disconnect_runtime()
                    self.inspect_and_clean_sessions(keep_current=False)
                    self._wait_no_gpu_cooldown("GPU unavailable while connecting")
                    sessions_just_cleaned = True
                continue

            # 5. Disconnected -> clean stray sessions once if not just cleaned
            else:
                if not sessions_just_cleaned:
                    clean_res = self.inspect_and_clean_sessions(keep_current=False)
                    if clean_res["terminated"] > 0:
                        self.record_event(
                            "清多余会话",
                            f"清理了 {clean_res['terminated']} 个残留会话",
                            level="info",
                        )
                    sessions_just_cleaned = True

            self.poll_hud_commands()
            if self.paused:
                continue

            # Select target GPU unless Connect button already displays target_gpu
            st_now = self.read_connection_state()
            already_target = (
                st_now["disconnected"]
                and parse_gpu_tier(st_now["btn_text"]) == self.target_gpu
            )
            if not already_target:
                self.sync_hud(
                    status_kind="running",
                    status_text=f"选择 {self.target_gpu}...",
                    sub_left=f"正在更改运行时类型为 {self.target_gpu}",
                )
                if not self.select_gpu_in_runtime_dialog(self.target_gpu):
                    self.record_event("选卡失败", f"未能选中 {self.target_gpu}，稍后重试", level="err")
                    self._wait_no_gpu_cooldown(f"Could not select {self.target_gpu}")
                    sessions_just_cleaned = False
                    continue

            time.sleep(0.8)
            dlg_event = self.handle_blocking_dialogs()
            if dlg_event == "no_gpu":
                self.record_event("暂时无卡", "保存运行时后提示无可用 GPU", level="err")
                self.inspect_and_clean_sessions(keep_current=False)
                self._wait_no_gpu_cooldown("GPU unavailable right after Save")
                sessions_just_cleaned = True
                continue

            self.poll_hud_commands()
            if self.paused:
                continue

            self.click_connect()
            self.record_event("点击连接", f"发起第 #{self.attempt} 轮 {self.target_gpu} 连接", level="info")
            sessions_just_cleaned = False
            outcome = self._wait_for_connection_result()
            if outcome == "paused":
                continue
            if outcome == "reloaded":
                self.record_event("超时刷新", "连接卡住已刷新网页并查会话", level="warn")
                st_after = self.read_connection_state()
                keep = st_after["connected"] and is_gpu_acceptable(
                    st_after["gpu"], min_tier=self.min_tier, accept_gpus=self.accept_gpus
                )
                self.inspect_and_clean_sessions(keep_current=keep)
                sessions_just_cleaned = True
            elif outcome == "no_gpu":
                self.record_event("暂时无卡", f"无可用 GPU，冷却 {int(self.no_gpu_wait_sec // 60)}m", level="err")
                self.disconnect_runtime()
                self.inspect_and_clean_sessions(keep_current=False)
                self._wait_no_gpu_cooldown("Cannot connect to GPU backend")
                sessions_just_cleaned = True
            elif outcome == "too_many_sessions":
                clean_res = self.inspect_and_clean_sessions(keep_current=False)
                self.record_event("会话过多", f"自动清理 {clean_res['terminated']} 个会话", level="warn")
                sessions_just_cleaned = True

    def _wait_for_connection_result(self) -> str:
        """Wait passively during Connecting / Allocating runtime until result, toast, or user Pause."""
        last_sig: str | None = None
        started_wait = time.monotonic()
        sig_since = started_wait
        seen_toasts: set[str] = set()
        saw_no_gpu_toast = False
        saw_connecting = False

        while True:
            self.poll_hud_commands()
            if self.paused:
                return "paused"

            if self.pause_if_captcha():
                sig_since = time.monotonic()
                continue

            dlg_event = self.handle_blocking_dialogs()
            if self.paused:
                return "paused"
            if dlg_event == "no_gpu":
                return "no_gpu"
            if dlg_event == "too_many_sessions":
                return "too_many_sessions"
            if dlg_event == "confirmed":
                sig_since = time.monotonic()

            for toast in self.read_toasts():
                if toast not in seen_toasts:
                    seen_toasts.add(toast)
                    log(f"[toast] {toast}")
                    if NO_GPU_DIALOG_RE.search(toast):
                        saw_no_gpu_toast = True
                        self.record_event("无卡提示", toast, level="err")
                    elif DOWNGRADE_TOAST_RE.search(toast):
                        log(f"[toast:downgrade] Detected non-{self.target_gpu} notice; awaiting server label...")
                        self.record_event("降级提示", toast, level="warn")

            st = self.read_connection_state()
            if st["connected"]:
                if not st["runtime_label"]:
                    for _ in range(10):
                        time.sleep(0.5)
                        st = self.read_connection_state()
                        if st["runtime_label"]:
                            break
                log(
                    f"[connect] Connected! bottom-right={st['runtime_label']!r} "
                    f"gpu={st['gpu']!r}"
                )
                return "connected"

            if st["connecting"]:
                saw_connecting = True

            if saw_connecting and st["disconnected"]:
                log(f"[connect] Returned to disconnected state ({st['btn_text']!r}).")
                return "no_gpu" if saw_no_gpu_toast else "disconnected"

            sig = f"{st['phase']}|{st['btn_text']}|{st['status_hint']}"
            now = time.monotonic()
            wait_s = int(now - started_wait)
            self.sync_hud(
                status_kind="running",
                status_text=f"连接中 #{self.attempt}",
                pill_text=f"{wait_s // 60:02d}:{wait_s % 60:02d}",
                sub_left=f"状态: {st['status_hint'] or st['btn_text'] or 'Connecting'}",
                sub_right=f"目标 {self.target_gpu}",
            )
            if sig != last_sig:
                log(f"[connect] Waiting: {sig}")
                last_sig = sig
                sig_since = now
            else:
                elapsed = now - sig_since
                if self.stuck_timeout_sec > 0 and elapsed >= self.stuck_timeout_sec:
                    log(
                        f"[stuck] State '{sig}' unchanged for {elapsed:.1f}s "
                        f"(>= {self.stuck_timeout_sec:.0f}s) -> refreshing page!"
                    )
                    self.reload_notebook(f"stuck in {sig} for {elapsed:.1f}s")
                    return "reloaded"

            time.sleep(self.connect_poll_sec)

    def _wait_no_gpu_cooldown(self, reason: str) -> None:
        wait_s = int(self.no_gpu_wait_sec)
        log(f"[cooldown] {reason}. Waiting {wait_s}s ({wait_s / 60:.1f} min) before next GPU retry...")
        notify_user(
            "Colab GPU Unavailable (Retrying)",
            f"{reason}. Waiting {wait_s // 60} min before retrying {self.target_gpu}.",
        )
        end = time.monotonic() + wait_s
        last_min_log = -1
        while time.monotonic() < end:
            self.poll_hud_commands()
            if self.paused:
                log("[cooldown] Paused by user during no-GPU cooldown.")
                return
            if self.pause_if_captcha():
                pass
            rem = max(0, int(end - time.monotonic()))
            self.sync_hud(
                status_kind="cooldown",
                status_text=f"无卡冷却 {rem // 60:02d}:{rem % 60:02d}",
                pill_text=self.target_gpu,
                sub_left=f"等待重试 ({reason[:45]})",
                sub_right=f"剩余 {rem}s",
            )
            if rem > 0 and rem % 60 == 0 and rem != last_min_log:
                last_min_log = rem
                log(f"[cooldown] {rem}s remaining before retrying {self.target_gpu}...")
            time.sleep(min(1.0, max(0.2, end - time.monotonic())))


def open_or_find_colab_page(
    browser: Any,
    *,
    url: str,
    mode: str,
    profile_dir: str | None,
    chrome_bin: str,
    open_timeout_s: float = 20.0,
) -> Any:
    """Find an already-open tab for `url`, or open it cleanly."""
    file_id = extract_colab_file_id(url)

    def _find() -> Any:
        for ctx in browser.contexts:
            for pg in ctx.pages:
                if file_id and file_id in (pg.url or ""):
                    return pg
                if not file_id and (pg.url or "").startswith(url.split("#")[0]):
                    return pg
        return None

    page = _find()
    if page is not None:
        log(f"[tab] Reusing already-open Colab tab: {page.url}")
        return page

    if mode == "dedicated":
        ctx = browser.contexts[0] if browser.contexts else browser.new_context()
        # Reuse blank/login page if present, else open new tab inside the dedicated window
        for pg in ctx.pages:
            if pg.url in ("about:blank", "chrome://newtab/", "chrome://new-tab-page/") or "accounts.google.com" in pg.url:
                if "accounts.google.com" not in pg.url:
                    pg.goto(url, wait_until="domcontentloaded", timeout=30000)
                return pg
        pg = ctx.new_page()
        pg.goto(url, wait_until="domcontentloaded", timeout=30000)
        return pg

    # Attach mode: open URL in the exact existing Chrome profile directory
    cmd = [chrome_bin]
    if profile_dir:
        cmd.append(f"--profile-directory={profile_dir}")
    cmd.append(url)
    log(f"[tab] Opening Colab notebook in Chrome profile '{profile_dir}': {url}")
    subprocess.Popen(
        cmd,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )
    deadline = time.monotonic() + open_timeout_s
    while time.monotonic() < deadline:
        page = _find()
        if page is not None:
            log(f"[tab] Attached to newly opened tab: {page.url}")
            return page
        time.sleep(0.5)
    raise TimeoutError(
        f"Opened {url} in Chrome, but tab did not appear over CDP within {open_timeout_s}s."
    )


def wait_for_user_opened_notebook(
    browser: Any,
    *,
    expected_account: str | None = None,
    timeout_s: float = 1800.0,
) -> tuple[Any, str]:
    """Wait passively across all tabs in the dedicated browser until the user signs in and opens a .ipynb."""
    log(
        "[wait] Dedicated Chrome is open at colab.research.google.com. "
        "Please sign in and open your target .ipynb — auto GPU selection will start once the notebook loads."
    )
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        any_page = None
        for ctx in browser.contexts:
            for pg in ctx.pages:
                any_page = pg
                try:
                    # Query live location.href (also pumps Playwright sync CDP event loop!)
                    url = pg.evaluate("() => location.href") or pg.url or ""
                except Exception:
                    url = pg.url or ""
                if not is_colab_notebook_url(url):
                    continue
                try:
                    probe = pg.evaluate(
                        """() => {
                            const hasConnect = Boolean(document.querySelector('colab-connect-button'));
                            const pickerEl = document.querySelector('colab-open-dialog');
                            let openPicker = false;
                            if (pickerEl) {
                                const pr = pickerEl.getBoundingClientRect();
                                openPicker = pr.width > 50 && pr.height > 50;
                            }
                            const sels = [
                                'a[role="button"][aria-label*="Google Account"]',
                                'a[role="button"][aria-label*="Google 账号"]',
                                'a[role="button"][aria-label*="Google 账户"]',
                                'a[aria-label*="@"]',
                            ];
                            let aria = '';
                            for (const s of sels) {
                                const el = document.querySelector(s);
                                if (el) { aria = el.getAttribute('aria-label') || ''; break; }
                            }
                            return {hasConnect, openPicker, aria, title: document.title || ''};
                        }"""
                    )
                except Exception:
                    continue
                if probe["hasConnect"] and not probe["openPicker"] and probe["aria"]:
                    if expected_account and expected_account.strip().lower() not in probe["aria"].lower():
                        continue
                    log(
                        f"[wait] Detected opened notebook: {probe['title']!r} ({url}) "
                        f"| account={probe['aria'].replace(chr(10), ' ')}"
                    )
                    pg.wait_for_timeout(1500)
                    return pg, probe["aria"]
        if any_page is not None:
            try:
                any_page.wait_for_timeout(1500)
            except Exception:
                time.sleep(1.5)
        else:
            time.sleep(1.5)
    raise TimeoutError(
        f"Timed out after {timeout_s}s waiting for a signed-in Colab .ipynb tab."
    )


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument(
        "--url",
        default="https://colab.research.google.com/",
        help=(
            "Target Colab notebook URL (https://colab.research.google.com/drive/<FILE_ID>) "
            "or https://colab.research.google.com/ with --wait-for-notebook."
        ),
    )
    p.add_argument(
        "--wait-for-notebook",
        action="store_true",
        help=(
            "Open https://colab.research.google.com/ and wait across all tabs until the user "
            "manually signs in and opens any .ipynb, then automatically start GPU selection on it."
        ),
    )
    p.add_argument(
        "--mode",
        choices=["dedicated", "attach"],
        default="dedicated",
        help=(
            "'dedicated' (default) launches/reuses an isolated visible Chrome window "
            "with its own --user-data-dir & --remote-debugging-port (zero Allow popups, "
            "zero focus stealing); 'attach' connects to existing Chrome via DevToolsActivePort."
        ),
    )
    p.add_argument(
        "--slot",
        default=None,
        help="Dedicated Chrome profile slot name (default: sanitized --account or 'default').",
    )
    p.add_argument(
        "--dedicated-dir",
        type=Path,
        default=None,
        help="Explicit non-default --user-data-dir for dedicated Chrome mode.",
    )
    p.add_argument(
        "--port",
        type=int,
        default=9223,
        help="CDP port for dedicated Chrome mode (default: 9223; keeps 9222 free for main Chrome).",
    )
    p.add_argument(
        "--account",
        default=None,
        help="Expected Google account email or display name (safety check on Colab top-right avatar).",
    )
    p.add_argument(
        "--profile",
        default=None,
        help="For --mode attach: explicit Chrome profile directory (e.g. 'Default', 'Profile 7').",
    )
    p.add_argument(
        "--chrome-user-data-dir",
        type=Path,
        default=default_chrome_user_data_dir(),
        help="For --mode attach: Chrome user data directory containing Local State & DevToolsActivePort.",
    )
    p.add_argument(
        "--chrome-bin",
        default=shutil.which("google-chrome") or shutil.which("google-chrome-stable") or "google-chrome",
        help="Path to visible Google Chrome binary.",
    )
    p.add_argument(
        "--cdp-url",
        default=None,
        help="Explicit CDP WebSocket or HTTP URL (overrides DevToolsActivePort / --port).",
    )
    p.add_argument(
        "--target-gpu",
        default="G4",
        choices=ALL_ACCELERATOR_CHOICES,
        help="Accelerator to select in Change runtime type (default: G4).",
    )
    p.add_argument(
        "--min-tier",
        default="A100",
        choices=ALL_ACCELERATOR_CHOICES,
        help="Minimum acceptable accelerator tier; anything below is disconnected & retried (default: A100).",
    )
    p.add_argument(
        "--accept-gpus",
        default=None,
        help="Optional comma-separated explicit whitelist of acceptable GPUs (overrides --min-tier).",
    )
    p.add_argument(
        "--stuck-timeout",
        type=float,
        default=0.0,
        help=(
            "Optional safety-net seconds without ANY state change before refreshing page "
            "(default: 0 = disabled, never auto-refresh during Connecting/Allocating)."
        ),
    )
    p.add_argument(
        "--no-gpu-wait",
        type=float,
        default=300.0,
        help="Seconds to wait when temporarily out of GPUs / CPU fallback (default: 300 = 5 min).",
    )
    p.add_argument(
        "--max-attempts",
        type=int,
        default=0,
        help="Maximum connection loop attempts (0 = retry indefinitely until GPU acquired).",
    )
    p.add_argument(
        "--login-only",
        action="store_true",
        help="Open dedicated Chrome to --url, wait for one-time sign-in verification, then exit.",
    )
    p.add_argument(
        "--run-handoff",
        action="store_true",
        help="After securing the GPU and cleaning sessions, click Run on the handoff cell.",
    )
    p.add_argument(
        "--bring-to-front",
        action="store_true",
        help="Allow bringing the Chrome tab to foreground on CAPTCHA (disabled by default to never steal focus).",
    )
    p.add_argument(
        "--no-hud",
        action="store_true",
        help="Disable the floating in-page Start/Pause & History toolbar overlay.",
    )
    p.add_argument(
        "--start-paused",
        action="store_true",
        help="Attach and render the floating HUD in Paused state (wait for user to click Start in Chrome).",
    )
    p.add_argument(
        "--exit-on-success",
        action="store_true",
        help="Exit the Python process immediately once an acceptable GPU connects (default with HUD: pause & stay interactive).",
    )
    p.add_argument(
        "--list-profiles",
        action="store_true",
        help="List discovered Chrome profiles in main Chrome Local State and exit.",
    )
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    raw_argv = sys.argv[1:] if argv is None else argv
    if "--list-profiles" in raw_argv:
        udd = default_chrome_user_data_dir()
        for i, tok in enumerate(raw_argv):
            if tok == "--chrome-user-data-dir" and i + 1 < len(raw_argv):
                udd = Path(raw_argv[i + 1])
        for prof in list_chrome_profiles(udd):
            print(
                f"{prof.directory:<12} email={prof.email!r} "
                f"gaia_name={prof.gaia_name!r} name={prof.name!r}"
            )
        return 0

    args = parse_args(raw_argv)

    prof = None
    if args.mode == "dedicated":
        slot = args.slot or args.account or "default"
        ded_dir = args.dedicated_dir or default_dedicated_profile_dir(slot)
        ws_url = args.cdp_url or ensure_dedicated_chrome(
            dedicated_dir=ded_dir,
            port=args.port,
            chrome_bin=args.chrome_bin,
            initial_url=args.url,
        )
    else:
        prof = resolve_chrome_profile(
            args.chrome_user_data_dir,
            account=args.account,
            profile_dir=args.profile,
        )
        if prof:
            log(
                f"[profile] Resolved Chrome profile '{prof.directory}' "
                f"(email={prof.email!r}, gaia_name={prof.gaia_name!r})"
            )
        ws_url = read_cdp_ws_url(args.chrome_user_data_dir, args.cdp_url)

    log(f"[cdp] Connecting ({args.mode} mode): {ws_url}")

    accept_set = (
        {g.strip().upper() for g in args.accept_gpus.split(",") if g.strip()}
        if args.accept_gpus
        else None
    )

    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        browser = pw.chromium.connect_over_cdp(ws_url, timeout=15000)
        try:
            wait_nb = args.wait_for_notebook or not is_colab_notebook_url(args.url)
            if wait_nb:
                # Ensure landing page is open if no Colab tab exists yet
                has_any_colab = any(
                    "colab.research.google.com" in (pg.url or "") or "accounts.google.com" in (pg.url or "")
                    for ctx in browser.contexts
                    for pg in ctx.pages
                )
                if not has_any_colab:
                    open_or_find_colab_page(
                        browser,
                        url=args.url,
                        mode=args.mode,
                        profile_dir=prof.directory if prof else None,
                        chrome_bin=args.chrome_bin,
                    )
                page, detected_acct = wait_for_user_opened_notebook(
                    browser,
                    expected_account=args.account,
                )
                expected_acct = args.account or None
                resolved_url = page.url or args.url
            else:
                page = open_or_find_colab_page(
                    browser,
                    url=args.url,
                    mode=args.mode,
                    profile_dir=prof.directory if prof else None,
                    chrome_bin=args.chrome_bin,
                )
                expected_acct = args.account or (prof.email if prof and prof.email else None)
                resolved_url = args.url

            ctl = ColabBrowserController(
                page,
                target_url=resolved_url,
                expected_account=expected_acct,
                target_gpu=args.target_gpu,
                min_tier=args.min_tier,
                accept_gpus=accept_set,
                stuck_timeout_sec=args.stuck_timeout,
                no_gpu_wait_sec=args.no_gpu_wait,
                max_attempts=args.max_attempts,
                run_handoff=args.run_handoff,
                bring_to_front=args.bring_to_front,
                enable_hud=not args.no_hud,
                start_paused=args.start_paused,
                stay_alive=(not args.no_hud) and (not args.exit_on_success),
            )
            if args.login_only:
                acct = ctl.wait_for_signed_in_colab(timeout_s=600.0)
                log(f"[login] Verified signed-in Colab session: {acct.replace(chr(10), ' ')}")
                print(json.dumps({"status": "logged_in", "account": acct}, ensure_ascii=False), flush=True)
                return 0
            result = ctl.acquire_gpu()
            print(json.dumps({"status": "ok", **result}, ensure_ascii=False), flush=True)
            return 0
        finally:
            browser.close()


if __name__ == "__main__":
    raise SystemExit(main())
