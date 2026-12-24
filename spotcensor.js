// NAME: SpotCensor
// AUTHOR: SpotCensor
// DESCRIPTION: Standalone uncensored audio replacement for Spotify Desktop (FkCensorData 3300+ tracks + local files). Zero server required!

(function SpotCensorMain() {
  const VERSION = '2.6.0';
  const FKCENSOR_LIST_URL = 'https://raw.githubusercontent.com/fcensor-data/FkCensorData/main/list_v2.json';
  const FKCENSOR_README_URL = 'https://raw.githubusercontent.com/fcensor-data/FkCensorData/main/README.md';
  const AAC_DECODER_URL = 'https://cdn.jsdelivr.net/npm/@wasm-audio-decoders/aac@0.0.1/dist/aac-decoder.min.js';
  const DB_TTL_MS = 30 * 60 * 1000;
  const MAX_CACHE_ENTRIES = 80; // ~500MB max cached MP3s in IndexedDB

  const STORAGE_VOL_KEY = 'spotcensor:savedVolume';
  const STORAGE_ENABLED_KEY = 'spotcensor:enabled';
  const STORAGE_AUTO_KEY = 'spotcensor:autoMatch';
  const STORAGE_BADGE_KEY = 'spotcensor:showBadge';
  const STORAGE_THEME_KEY = 'spotcensor:uiTheme';
  const STORAGE_ACCENT_KEY = 'spotcensor:accentColor';
  const STORAGE_OVERRIDES_KEY = 'spotcensor:overrides_v2';
  const STORAGE_LISTS_KEY = 'spotcensor:lists_v1';
  const STORAGE_LOCAL_DB_KEY = 'spotcensor:localDb_v1';

  const UI_THEMES = {
    auto: { label: 'Авто', tip: 'Автоматически подстраивается под цвета твоей текущей темы Spotify / Spicetify.' },
    spotify: { label: 'Spotify', tip: 'Классический фирменный стиль Spotify с ярко-зелёным акцентом.' },
    mono: { label: 'Моно', tip: 'Строгий чёрно-белый минимализм без цветных акцентов.' },
    glass: { label: 'Стекло', tip: 'Полупрозрачный glassmorphism с размытием фона и акцентом темы Spotify.' },
  };

  const ACCENT_SWATCHES = [
    { id: 'auto', color: null, label: 'Из темы' },
    { id: '#1ed760', color: '#1ed760', label: 'Зелёный' },
    { id: '#ffffff', color: '#ffffff', label: 'Белый' },
    { id: '#3b82f6', color: '#3b82f6', label: 'Синий' },
    { id: '#a855f7', color: '#a855f7', label: 'Фиолетовый' },
    { id: '#ec4899', color: '#ec4899', label: 'Розовый' },
    { id: '#ef4444', color: '#ef4444', label: 'Красный' },
    { id: '#f97316', color: '#f97316', label: 'Оранжевый' },
    { id: '#14b8a6', color: '#14b8a6', label: 'Бирюзовый' },
  ];
  const STORAGE_NORM_MODE_KEY = 'spotcensor:normMode';
  const STORAGE_GAIN_TRIM_KEY = 'spotcensor:gainTrimDb';
  const STORAGE_LUFS_CACHE_KEY = 'spotcensor:lufsCache_v1';

  const NORM_PRESETS = {
    quiet: { label: 'Тише', targetLufs: -23 },
    normal: { label: 'Норма', targetLufs: -14 },
    loud: { label: 'Громче', targetLufs: -11 },
    off: { label: 'Выкл', targetLufs: null },
  };

  if (
    !window.Spicetify ||
    !Spicetify.Player ||
    !Spicetify.Platform ||
    !Spicetify.Platform.PlaybackAPI ||
    !Spicetify.ContextMenu ||
    !Spicetify.PopupModal ||
    !Spicetify.Playbar
  ) {
    setTimeout(SpotCensorMain, 300);
    return;
  }

  if (window.__SPOTCENSOR_LOADED__) return;
  window.__SPOTCENSOR_LOADED__ = true;

  // ---------- Styles ----------
  const STYLE_ID = 'spotcensor-styles';
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      :root,
      :root[data-sc-theme="auto"] {
        --sc-accent: var(--spice-button, var(--essential-bright-accent, #1ed760));
        --sc-accent-fg: var(--spice-main, #000000);
        --sc-accent-soft: color-mix(in srgb, var(--sc-accent) 18%, transparent);
        --sc-accent-glow: color-mix(in srgb, var(--sc-accent) 55%, transparent);
        --sc-text: var(--spice-text, #ffffff);
        --sc-subtext: var(--spice-subtext, #b3b3b3);
        --sc-card-bg: color-mix(in srgb, var(--spice-card, #1e1e1e) 55%, rgba(255, 255, 255, 0.04));
        --sc-card-border: color-mix(in srgb, var(--sc-text) 11%, transparent);
        --sc-surface: color-mix(in srgb, var(--spice-main, #121212) 60%, rgba(0, 0, 0, 0.35));
        --sc-item-bg: color-mix(in srgb, var(--sc-text) 5%, transparent);
        --sc-item-hover: color-mix(in srgb, var(--sc-text) 10%, transparent);
        --sc-btn-sec-bg: color-mix(in srgb, var(--sc-text) 12%, transparent);
        --sc-blur: none;
      }
      :root[data-sc-theme="spotify"] {
        --sc-accent: #1ed760;
        --sc-accent-fg: #000000;
        --sc-accent-soft: rgba(30, 215, 96, 0.16);
        --sc-accent-glow: rgba(30, 215, 96, 0.55);
        --sc-text: #ffffff;
        --sc-subtext: #b3b3b3;
        --sc-card-bg: rgba(255, 255, 255, 0.05);
        --sc-card-border: rgba(255, 255, 255, 0.09);
        --sc-surface: rgba(0, 0, 0, 0.35);
        --sc-item-bg: rgba(255, 255, 255, 0.04);
        --sc-item-hover: rgba(255, 255, 255, 0.09);
        --sc-btn-sec-bg: rgba(255, 255, 255, 0.12);
        --sc-blur: none;
      }
      :root[data-sc-theme="mono"] {
        --sc-accent: #ffffff;
        --sc-accent-fg: #0c0c0c;
        --sc-accent-soft: rgba(255, 255, 255, 0.14);
        --sc-accent-glow: rgba(255, 255, 255, 0.5);
        --sc-text: #f5f5f5;
        --sc-subtext: #9e9e9e;
        --sc-card-bg: rgba(255, 255, 255, 0.04);
        --sc-card-border: rgba(255, 255, 255, 0.12);
        --sc-surface: rgba(0, 0, 0, 0.42);
        --sc-item-bg: rgba(255, 255, 255, 0.035);
        --sc-item-hover: rgba(255, 255, 255, 0.09);
        --sc-btn-sec-bg: rgba(255, 255, 255, 0.1);
        --sc-blur: none;
      }
      :root[data-sc-theme="glass"] {
        --sc-accent: var(--spice-button, var(--essential-bright-accent, #1ed760));
        --sc-accent-fg: #000000;
        --sc-accent-soft: color-mix(in srgb, var(--sc-accent) 22%, transparent);
        --sc-accent-glow: color-mix(in srgb, var(--sc-accent) 60%, transparent);
        --sc-text: #ffffff;
        --sc-subtext: rgba(255, 255, 255, 0.78);
        --sc-card-bg: rgba(255, 255, 255, 0.10);
        --sc-card-border: rgba(255, 255, 255, 0.20);
        --sc-surface: rgba(255, 255, 255, 0.08);
        --sc-item-bg: rgba(255, 255, 255, 0.08);
        --sc-item-hover: rgba(255, 255, 255, 0.16);
        --sc-btn-sec-bg: rgba(255, 255, 255, 0.16);
        --sc-blur: none;
      }
      .sc-badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin: 4px 0 0 0;
        padding: 1px 7px;
        width: fit-content;
        max-width: max-content;
        align-self: flex-start;
        justify-self: start;
        border-radius: 999px;
        font-size: 9px;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        background: rgba(255, 255, 255, 0.12);
        color: #ffffff;
        border: 1px solid rgba(255, 255, 255, 0.35);
        cursor: pointer;
        vertical-align: middle;
        line-height: 14px;
        flex: 0 0 auto;
        transition: background 0.15s ease, transform 0.15s ease;
      }
      .sc-badge:hover {
        background: rgba(255, 255, 255, 0.22);
        transform: scale(1.03);
      }
      .sc-badge-dot {
        width: 5px;
        height: 5px;
        border-radius: 50%;
        background: #ffffff;
        box-shadow: 0 0 5px rgba(255, 255, 255, 0.7);
      }
      .spicetify-popup-container:has(.sc-modal) {
        height: min(680px, 84vh) !important;
        max-height: 84vh !important;
        display: flex !important;
        flex-direction: column !important;
        overflow: hidden !important;
      }
      :root[data-sc-theme="glass"] .GenericModal__overlay:has(.sc-modal) {
        background: rgba(0, 0, 0, 0.34) !important;
      }
      :root[data-sc-theme="glass"] .spicetify-popup-container:has(.sc-modal) {
        background: linear-gradient(145deg, rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0.06)) !important;
        backdrop-filter: blur(28px) saturate(175%) brightness(1.12) !important;
        border: 1px solid rgba(255, 255, 255, 0.24) !important;
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.24) !important;
      }
      .spicetify-popup-header:has(+ .spicetify-popup-content .sc-modal) {
        padding: 20px 24px 10px 24px !important;
        align-items: center !important;
        flex-shrink: 0 !important;
      }
      .spicetify-popup-header:has(+ .spicetify-popup-content .sc-modal) h1 {
        display: inline-flex !important;
        align-items: center !important;
        gap: 10px !important;
      }
      .spicetify-popup-content:has(.sc-modal) {
        flex: 1 1 auto !important;
        min-height: 0 !important;
        display: flex !important;
        flex-direction: column !important;
        overflow: hidden !important;
        padding: 0 24px 24px 24px !important;
        box-sizing: border-box !important;
      }
      .spicetify-popup-content:has(.sc-modal) > main {
        flex: 1 1 auto !important;
        min-height: 0 !important;
        height: 100% !important;
        display: flex !important;
        flex-direction: column !important;
        overflow: hidden !important;
      }
      .sc-modal {
        font-family: var(--font-family, inherit);
        color: var(--sc-text);
        display: flex;
        flex-direction: column;
        gap: 12px;
        min-width: 480px;
        max-width: 100%;
        flex: 1 1 auto;
        min-height: 0;
        height: 100%;
        overflow: hidden;
      }
      .sc-ver-pill {
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.03em;
        line-height: 16px;
        color: var(--sc-subtext);
        background: var(--sc-item-bg);
        border: 1px solid var(--sc-card-border);
        border-radius: 6px;
        padding: 2px 8px;
        user-select: none;
      }
      .sc-card-fill {
        flex: 1 1 auto;
        min-height: 0;
        overflow: hidden;
      }
      .sc-results-fill {
        flex: 1 1 auto;
        min-height: 0;
        max-height: none !important;
        overflow-y: auto !important;
        padding-right: 4px;
      }
      .sc-card {
        background: var(--sc-card-bg);
        border: 1px solid var(--sc-card-border);
        backdrop-filter: var(--sc-blur);
        border-radius: 10px;
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .sc-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
      }
      .sc-title-sm {
        font-size: 12px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: var(--sc-subtext);
      }
      .sc-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 3px 10px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 600;
      }
      .sc-pill.green { background: var(--sc-accent-soft); color: var(--sc-accent); }
      .sc-pill.yellow { background: rgba(255,193,7,0.16); color: #ffc107; }
      .sc-pill.red { background: rgba(244,67,54,0.16); color: #ff6b6b; }
      .sc-pill.gray { background: var(--sc-item-hover); color: var(--sc-subtext); }
      .sc-btn {
        border: none;
        border-radius: 999px;
        padding: 7px 14px;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        transition: opacity 0.15s ease, transform 0.1s ease;
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .sc-btn:hover { opacity: 0.9; }
      .sc-btn:active { transform: scale(0.97); }
      .sc-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .sc-btn-primary { background: var(--sc-accent); color: var(--sc-accent-fg); }
      .sc-btn-secondary { background: var(--sc-btn-sec-bg); color: var(--sc-text); }
      .sc-btn-danger { background: rgba(244,67,54,0.2); color: #ff6b6b; border: 1px solid rgba(244,67,54,0.35); }
      .sc-icon-btn {
        width: 28px;
        height: 28px;
        padding: 0;
        border-radius: 50%;
        justify-content: center;
        flex-shrink: 0;
      }
      .sc-btn svg {
        display: block;
        flex-shrink: 0;
      }
      .sc-input {
        width: 100%;
        box-sizing: border-box;
        background: var(--sc-surface);
        border: 1px solid var(--sc-card-border);
        border-radius: 8px;
        padding: 8px 10px;
        color: var(--sc-text);
        font-size: 13px;
        outline: none;
      }
      .sc-input:focus { border-color: var(--sc-accent); }
      .sc-tabs {
        display: flex;
        gap: 6px;
        border-bottom: 1px solid var(--sc-card-border);
        padding-bottom: 8px;
        flex-shrink: 0;
      }
      .sc-tab {
        padding: 6px 12px;
        border-radius: 8px;
        background: transparent;
        border: none;
        color: var(--sc-subtext);
        font-weight: 700;
        font-size: 13px;
        cursor: pointer;
        transition: background 0.15s ease, color 0.15s ease;
      }
      .sc-tab.active {
        background: var(--sc-btn-sec-bg);
        color: var(--sc-text);
      }
      .sc-seg {
        display: inline-flex;
        background: var(--sc-surface);
        border: 1px solid var(--sc-card-border);
        border-radius: 999px;
        padding: 3px;
        gap: 3px;
      }
      .sc-seg-btn {
        border: none;
        border-radius: 999px;
        padding: 5px 11px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        background: transparent;
        color: var(--sc-subtext);
        transition: background 0.15s ease, color 0.15s ease;
      }
      .sc-seg-btn.active {
        background: var(--sc-accent);
        color: var(--sc-accent-fg);
      }
      .sc-seg-btn.active-danger {
        background: rgba(244,67,54,0.28);
        color: #ff8080;
      }
      .sc-setting-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 6px 0;
        border-bottom: 1px solid var(--sc-card-border);
      }
      .sc-setting-row:last-child {
        border-bottom: none;
        padding-bottom: 0;
      }
      .sc-switch {
        position: relative;
        width: 40px;
        height: 22px;
        border-radius: 999px;
        border: none;
        background: var(--sc-btn-sec-bg);
        cursor: pointer;
        transition: background 0.18s ease;
        flex-shrink: 0;
        padding: 0;
      }
      .sc-switch::after {
        content: '';
        position: absolute;
        top: 3px;
        left: 3px;
        width: 16px;
        height: 16px;
        border-radius: 50%;
        background: #fff;
        transition: transform 0.18s ease, background 0.18s ease;
      }
      .sc-switch.on {
        background: var(--sc-accent);
      }
      :root[data-sc-theme="mono"] .sc-switch.on::after {
        background: #0c0c0c;
      }
      .sc-switch.on::after {
        transform: translateX(18px);
      }
      .sc-tag {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 600;
        background: var(--sc-item-hover);
        color: var(--sc-text);
      }
      .sc-tag button {
        background: none;
        border: none;
        color: #ff6b6b;
        cursor: pointer;
        font-weight: 700;
        padding: 0 2px;
        font-size: 13px;
        line-height: 1;
      }
      .sc-tooltip {
        position: fixed;
        z-index: 999999;
        max-width: 240px;
        padding: 6px 10px;
        border-radius: 8px;
        background: rgba(18, 18, 18, 0.96);
        color: #e8e8e8;
        border: 1px solid rgba(255, 255, 255, 0.14);
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.55);
        font-size: 11.5px;
        line-height: 1.35;
        font-weight: 500;
        pointer-events: none;
        opacity: 0;
        transform: translateY(3px);
        transition: opacity 0.14s ease, transform 0.14s ease;
      }
      .sc-tooltip.visible {
        opacity: 1;
        transform: translateY(0);
      }
      .sc-dropzone {
        border: 1.5px dashed var(--sc-card-border);
        border-radius: 10px;
        padding: 14px 12px;
        text-align: center;
        cursor: pointer;
        background: var(--sc-item-bg);
        transition: border-color 0.15s ease, background 0.15s ease;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
      }
      .sc-dropzone:hover,
      .sc-dropzone.dragover {
        border-color: var(--sc-accent);
        background: var(--sc-accent-soft);
      }
      .sc-results {
        max-height: 230px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .sc-result-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 7px 10px;
        border-radius: 8px;
        background: var(--sc-item-bg);
      }
      .sc-result-item:hover {
        background: var(--sc-item-hover);
      }
      .sc-result-meta {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
        flex: 1;
      }
      .sc-result-cover {
        width: 36px;
        height: 36px;
        border-radius: 4px;
        object-fit: cover;
        background: var(--sc-item-hover);
        flex-shrink: 0;
      }
      .sc-truncate {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .sc-sub {
        font-size: 12px;
        color: var(--sc-subtext);
      }
      .sc-slider {
        flex: 1;
        accent-color: var(--sc-accent);
        cursor: pointer;
      }
      .sc-swatches {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .sc-swatch {
        width: 14px;
        height: 14px;
        border-radius: 50%;
        border: 1px solid rgba(255, 255, 255, 0.25);
        padding: 0;
        cursor: pointer;
        flex-shrink: 0;
        transition: transform 0.12s ease, box-shadow 0.12s ease;
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 10px;
        line-height: 1;
        color: #fff;
        background: rgba(255, 255, 255, 0.12);
      }
      .sc-swatch:hover {
        transform: scale(1.22);
      }
      .sc-swatch.active {
        transform: scale(1.18);
        box-shadow: 0 0 0 2px rgba(18, 18, 18, 0.9), 0 0 0 3.5px #ffffff;
      }
      .sc-swatch-auto {
        background: conic-gradient(#1ed760, #3b82f6, #a855f7, #ec4899, #f97316, #1ed760);
      }
      .sc-color-pop {
        position: fixed;
        z-index: 999998;
        width: 224px;
        padding: 10px;
        border-radius: 12px;
        background: rgba(24, 24, 24, 0.94);
        backdrop-filter: blur(20px) saturate(160%);
        border: 1px solid rgba(255, 255, 255, 0.16);
        box-shadow: 0 14px 40px rgba(0, 0, 0, 0.6);
        display: flex;
        flex-direction: column;
        gap: 9px;
        user-select: none;
      }
      .sc-cp-sv {
        position: relative;
        width: 100%;
        height: 120px;
        border-radius: 8px;
        cursor: crosshair;
        overflow: hidden;
        border: 1px solid rgba(255, 255, 255, 0.12);
      }
      .sc-cp-sv-white {
        position: absolute;
        inset: 0;
        background: linear-gradient(to right, #fff, rgba(255,255,255,0));
      }
      .sc-cp-sv-black {
        position: absolute;
        inset: 0;
        background: linear-gradient(to top, #000, rgba(0,0,0,0));
      }
      .sc-cp-thumb {
        position: absolute;
        width: 13px;
        height: 13px;
        border-radius: 50%;
        border: 2px solid #fff;
        box-shadow: 0 0 0 1px rgba(0,0,0,0.6), 0 2px 6px rgba(0,0,0,0.5);
        transform: translate(-50%, -50%);
        pointer-events: none;
      }
      .sc-cp-hue {
        position: relative;
        width: 100%;
        height: 12px;
        border-radius: 999px;
        background: linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000);
        cursor: pointer;
        border: 1px solid rgba(255, 255, 255, 0.14);
      }
      .sc-cp-hue-thumb {
        position: absolute;
        top: 50%;
        width: 14px;
        height: 14px;
        border-radius: 50%;
        background: #fff;
        border: 2px solid #fff;
        box-shadow: 0 1px 4px rgba(0,0,0,0.65);
        transform: translate(-50%, -50%);
        pointer-events: none;
      }
      .sc-cp-foot {
        display: flex;
        align-items: center;
        gap: 7px;
      }
      .sc-cp-preview {
        width: 24px;
        height: 24px;
        border-radius: 7px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        flex-shrink: 0;
      }
      .sc-cp-hex {
        flex: 1;
        min-width: 0;
        background: rgba(0, 0, 0, 0.35);
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 7px;
        padding: 4px 7px;
        color: #fff;
        font-family: ui-monospace, Consolas, monospace;
        font-size: 12px;
        outline: none;
      }
      .sc-cp-hex:focus {
        border-color: var(--sc-accent);
      }
      .sc-widget-active svg { color: var(--sc-accent) !important; filter: drop-shadow(0 0 5px var(--sc-accent-glow)); }
      .sc-widget-loading svg { color: #ffc107 !important; }
      .sc-widget-error svg { color: #ff6b6b !important; }
      .sc-widget-off svg { opacity: 0.45; }
    `;
    document.head.appendChild(style);
  }

  // ---------- IndexedDB Storage (DB cache + Audio cache + User local files) ----------
  const IDB_NAME = 'SpotCensorDB_v2';
  let idbPromise = null;

  function openIDB() {
    if (idbPromise) return idbPromise;
    idbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = e => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
        if (!db.objectStoreNames.contains('audioCache')) db.createObjectStore('audioCache');
        if (!db.objectStoreNames.contains('customAudio')) db.createObjectStore('customAudio');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return idbPromise;
  }

  async function idbGet(store, key) {
    const db = await openIDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbPut(store, key, val) {
    const db = await openIDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      const req = tx.objectStore(store).put(val, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async function idbDelete(store, key) {
    const db = await openIDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      const req = tx.objectStore(store).delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async function idbClear(store) {
    const db = await openIDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      const req = tx.objectStore(store).clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async function idbKeys(store) {
    const db = await openIDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  // ---------- Overrides & Settings ----------
  function loadOverrides() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_OVERRIDES_KEY) || '{}') || {};
    } catch {
      return {};
    }
  }

  let overrides = loadOverrides();
  function saveOverrides() {
    try {
      localStorage.setItem(STORAGE_OVERRIDES_KEY, JSON.stringify(overrides));
    } catch (e) {
      console.error('[SpotCensor] Failed saving overrides:', e);
    }
  }

  // ---------- Blacklist & Whitelist Store ----------
  function loadLists() {
    const def = {
      mode: 'blacklist', // 'blacklist' | 'whitelist'
      blacklist: { tracks: {}, artists: {} },
      whitelist: { tracks: {}, artists: {} },
    };
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_LISTS_KEY) || 'null');
      if (parsed && typeof parsed === 'object') {
        return {
          mode: parsed.mode === 'whitelist' ? 'whitelist' : 'blacklist',
          blacklist: {
            tracks: parsed.blacklist?.tracks || {},
            artists: parsed.blacklist?.artists || {},
          },
          whitelist: {
            tracks: parsed.whitelist?.tracks || {},
            artists: parsed.whitelist?.artists || {},
          },
        };
      }
    } catch {}
    // Migrate legacy disabled overrides into blacklist.tracks on first run
    let migrated = false;
    for (const [uri, ov] of Object.entries(overrides)) {
      if (ov && ov.mode === 'disabled') {
        def.blacklist.tracks[uri] = { title: ov.title || uri, artists: ov.artist || '', addedAt: ov.updatedAt || Date.now() };
        delete overrides[uri];
        migrated = true;
      }
    }
    if (migrated) saveOverrides();
    return def;
  }

  let lists = loadLists();
  function saveLists() {
    try {
      localStorage.setItem(STORAGE_LISTS_KEY, JSON.stringify(lists));
    } catch (e) {
      console.error('[SpotCensor] Failed saving lists:', e);
    }
  }

  // ---------- Local Database (User's own uncensored catalog) ----------
  function loadLocalDb() {
    let arr = [];
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_LOCAL_DB_KEY) || '[]');
      if (Array.isArray(parsed)) arr = parsed;
    } catch {}
    // Migrate legacy overrides with mode === 'local' into localDb seamlessly
    let migrated = false;
    for (const [uri, ov] of Object.entries(overrides)) {
      if (ov && ov.mode === 'local' && ov.audioKey) {
        if (!arr.some(x => x.audioKey === ov.audioKey)) {
          arr.unshift({
            id: `ldb_${ov.updatedAt || Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            audioKey: ov.audioKey,
            title: ov.title || ov.filename || uri,
            artists: splitArtists(ov.artist || ''),
            filename: ov.filename || 'audio.mp3',
            size: Number(ov.size || 0),
            mime: ov.mime || 'audio/mpeg',
            offsetMs: Number(ov.offsetMs || 0),
            uri,
            addedAt: ov.updatedAt || Date.now(),
          });
          migrated = true;
        }
      }
    }
    if (migrated) {
      try { localStorage.setItem(STORAGE_LOCAL_DB_KEY, JSON.stringify(arr)); } catch {}
    }
    return arr;
  }

  let localDb = loadLocalDb();
  function saveLocalDb() {
    try {
      localStorage.setItem(STORAGE_LOCAL_DB_KEY, JSON.stringify(localDb));
    } catch (e) {
      console.error('[SpotCensor] Failed saving localDb:', e);
    }
  }

  function readId3v2Tags(buffer) {
    try {
      const b = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 262144));
      if (b.length < 10 || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return {};
      const ver = b[3];
      const tagSize = ((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f);
      const end = Math.min(b.length, 10 + tagSize);
      let pos = 10;
      const out = {};
      const decodeTxt = (enc, raw) => {
        try {
          if (enc === 1 || enc === 2) {
            const isLE = raw.length >= 2 && raw[0] === 0xff && raw[1] === 0xfe;
            const isBE = raw.length >= 2 && raw[0] === 0xfe && raw[1] === 0xff;
            const slice = (isLE || isBE) ? raw.subarray(2) : raw;
            return new TextDecoder(isLE ? 'utf-16le' : 'utf-16be').decode(slice).replace(/\0+$/g, '').trim();
          }
          if (enc === 3) return new TextDecoder('utf-8').decode(raw).replace(/\0+$/g, '').trim();
          // enc === 0: try utf-8 first, fallback to windows-1251 (common in RU mp3s)
          const utf = new TextDecoder('utf-8', { fatal: false }).decode(raw).replace(/\0+$/g, '').trim();
          if (utf.includes('\uFFFD')) {
            try { return new TextDecoder('windows-1251').decode(raw).replace(/\0+$/g, '').trim(); } catch {}
          }
          return utf;
        } catch {
          return '';
        }
      };
      while (pos + 10 <= end) {
        const fid = String.fromCharCode(b[pos], b[pos + 1], b[pos + 2], b[pos + 3]);
        if (!/^[A-Z0-9]{4}$/.test(fid)) break;
        const fsz = ver === 4
          ? ((b[pos + 4] & 0x7f) << 21) | ((b[pos + 5] & 0x7f) << 14) | ((b[pos + 6] & 0x7f) << 7) | (b[pos + 7] & 0x7f)
          : (b[pos + 4] * 16777216) + ((b[pos + 5] << 16) | (b[pos + 6] << 8) | b[pos + 7]);
        pos += 10;
        if (fsz <= 0 || pos + fsz > end) break;
        if (fid === 'TIT2' || fid === 'TPE1' || fid === 'TPE2') {
          const val = decodeTxt(b[pos], b.subarray(pos + 1, pos + fsz));
          if (val) out[fid] = val;
        }
        pos += fsz;
      }
      return {
        title: out.TIT2 || '',
        artists: out.TPE1 ? splitArtists(out.TPE1.replace(/\//g, ',')) : (out.TPE2 ? splitArtists(out.TPE2) : []),
      };
    } catch {
      return {};
    }
  }

  function parseFilenameMeta(filename) {
    let base = String(filename || '')
      .replace(/\.[^.]+$/, '')
      .replace(/\s*[\[\(]\s*(?:uncensored|explicit|clean|bez\s*cenz|без\s*цензуры|original)[^\]\)]*[\]\)]/gi, '')
      .replace(/_/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const m = base.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    if (m) {
      return { artists: splitArtists(m[1]), title: m[2].trim() };
    }
    return { artists: [], title: base || 'Track' };
  }

  async function addFilesToLocalDb(fileList, bindTrackInfo = null) {
    const files = Array.from(fileList || []).filter(f => f && f.size > 0);
    if (!files.length) return 0;
    let added = 0;

    for (const file of files) {
      const buffer = await file.arrayBuffer();
      const mime = sniffAudioMime(buffer, file.name);
      const id3 = readId3v2Tags(buffer);
      const parsed = parseFilenameMeta(file.name);

      const title = bindTrackInfo?.title || id3.title || parsed.title;
      const artists = bindTrackInfo?.artists
        ? splitArtists(bindTrackInfo.artists)
        : (id3.artists?.length ? id3.artists : parsed.artists);

      const id = `ldb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const audioKey = `localdb_${id}`;
      await idbPut('customAudio', audioKey, { buffer, mime, filename: file.name, savedAt: Date.now() });

      // If binding to a specific Spotify URI, remove previous localDb entry bound to that same URI
      if (bindTrackInfo?.uri) {
        const prevIdx = localDb.findIndex(x => x.uri === bindTrackInfo.uri);
        if (prevIdx !== -1) {
          const old = localDb[prevIdx];
          if (old.audioKey) await idbDelete('customAudio', old.audioKey).catch(() => {});
          localDb.splice(prevIdx, 1);
        }
        // Keep overrides clean (no duplicate local mode entry)
        if (overrides[bindTrackInfo.uri]?.mode === 'local') {
          delete overrides[bindTrackInfo.uri];
          saveOverrides();
        }
      }

      localDb.unshift({
        id,
        audioKey,
        title,
        artists,
        filename: file.name,
        size: buffer.byteLength,
        mime,
        offsetMs: Number(bindTrackInfo?.offsetMs || 0),
        uri: bindTrackInfo?.uri || null,
        addedAt: Date.now(),
      });
      added++;
    }

    saveLocalDb();
    return added;
  }

  async function removeFromLocalDb(id) {
    const idx = localDb.findIndex(x => x.id === id);
    if (idx === -1) return;
    const item = localDb[idx];
    if (item.audioKey) await idbDelete('customAudio', item.audioKey).catch(() => {});
    if (item.uri && overrides[item.uri]?.audioKey === item.audioKey) {
      delete overrides[item.uri];
      saveOverrides();
    }
    localDb.splice(idx, 1);
    saveLocalDb();
  }

  function matchLocalDb({ uri, title, artists }) {
    if (!localDb.length) return null;
    // 1. Exact Spotify URI bind always wins
    if (uri) {
      const exact = localDb.find(x => x.uri === uri);
      if (exact) return exact;
    }
    if (!title) return null;

    // 2. Match by Title + Artist (or exact title if local entry has no artist specified)
    let best = null;
    let bestScore = -1;
    for (const item of localDb) {
      const tScore = titlesMatch(title, item.title, '');
      if (tScore <= 0) continue;
      let aScore = 0;
      if (item.artists && item.artists.length) {
        aScore = artistsScore(artists, item.artists);
        if (aScore < 55) continue;
      } else {
        if (tScore < 95) continue;
        aScore = 60;
      }
      const total = tScore + aScore;
      if (total > bestScore) {
        bestScore = total;
        best = item;
      }
    }
    return best;
  }

  function arrayBufferToBase64(buf) {
    const bytes = new Uint8Array(buf);
    const chunk = 0x8000;
    const parts = [];
    for (let i = 0; i < bytes.length; i += chunk) {
      parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + chunk)));
    }
    return btoa(parts.join(''));
  }

  function base64ToArrayBuffer(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
  }

  async function exportLocalDbBundle() {
    if (!localDb.length) {
      Spicetify.showNotification('Локальная база пуста — нечего экспортировать', true);
      return;
    }
    const entries = [];
    for (const item of localDb) {
      const rec = await idbGet('customAudio', item.audioKey).catch(() => null);
      if (!rec?.buffer) continue;
      entries.push({
        title: item.title,
        artists: item.artists,
        filename: item.filename,
        mime: rec.mime || item.mime || 'audio/mpeg',
        offsetMs: item.offsetMs || 0,
        uri: item.uri || null,
        dataBase64: arrayBufferToBase64(rec.buffer),
      });
    }
    const payload = JSON.stringify({
      format: 'spotcensor-local-db-v1',
      exportedAt: Date.now(),
      tracks: entries,
    });
    const enc = new TextEncoder().encode(payload);
    downloadBufferAsFile(enc.buffer, 'application/json', `spotcensor-local-db (${entries.length}).json`);
    Spicetify.showNotification(`Экспортировано треков: ${entries.length}`);
  }

  async function importLocalDbBundle(file) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!parsed || parsed.format !== 'spotcensor-local-db-v1' || !Array.isArray(parsed.tracks)) {
      throw new Error('Неверный формат файла базы SpotCensor');
    }
    let count = 0;
    for (const t of parsed.tracks) {
      if (!t.dataBase64) continue;
      const buffer = base64ToArrayBuffer(t.dataBase64);
      const id = `ldb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const audioKey = `localdb_${id}`;
      const mime = t.mime || sniffAudioMime(buffer, t.filename || '');
      await idbPut('customAudio', audioKey, { buffer, mime, filename: t.filename || 'track.mp3', savedAt: Date.now() });
      localDb.unshift({
        id,
        audioKey,
        title: t.title || 'Track',
        artists: Array.isArray(t.artists) ? t.artists : splitArtists(t.artists || ''),
        filename: t.filename || 'track.mp3',
        size: buffer.byteLength,
        mime,
        offsetMs: Number(t.offsetMs || 0),
        uri: t.uri || null,
        addedAt: Date.now(),
      });
      count++;
    }
    saveLocalDb();
    return count;
  }

  function formatBytesMB(bytes) {
    if (!bytes) return '';
    return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  }

  let lastNormPreset = (() => {
    const v = localStorage.getItem(STORAGE_NORM_MODE_KEY);
    return v && v !== 'off' && NORM_PRESETS[v] ? v : 'normal';
  })();

  let enabled = localStorage.getItem(STORAGE_ENABLED_KEY) !== 'false';
  let autoMatch = localStorage.getItem(STORAGE_AUTO_KEY) !== 'false';
  let showBadge = localStorage.getItem(STORAGE_BADGE_KEY) === 'true';
  let uiTheme = (() => {
    const v = localStorage.getItem(STORAGE_THEME_KEY);
    return v && UI_THEMES[v] ? v : 'auto';
  })();
  let accentColor = localStorage.getItem(STORAGE_ACCENT_KEY) || 'auto';

  function hexToHsv(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return { h: 141, s: 0.86, v: 0.84 };
    const n = parseInt(m[1], 16);
    const r = ((n >> 16) & 255) / 255;
    const g = ((n >> 8) & 255) / 255;
    const b = (n & 255) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h = Math.round(h * 60);
      if (h < 0) h += 360;
    }
    return { h, s: max === 0 ? 0 : d / max, v: max };
  }

  function hsvToHex(h, s, v) {
    const c = v * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = v - c;
    let r = 0, g = 0, b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    const to2 = f => Math.round((f + m) * 255).toString(16).padStart(2, '0');
    return `#${to2(r)}${to2(g)}${to2(b)}`;
  }

  let activeColorPop = null;
  function closeColorPopover() {
    if (activeColorPop) {
      activeColorPop.cleanup();
      activeColorPop = null;
    }
  }

  function openCustomColorPopover(anchorEl, onCommit) {
    closeColorPopover();
    hideHoverTip();

    const startHex = /^#[0-9a-f]{6}$/i.test(accentColor) ? accentColor : '#1ed760';
    let { h, s, v } = hexToHsv(startHex);
    let rafId = 0;

    const pop = el('div', { className: 'sc-color-pop' });
    const svThumb = el('div', { className: 'sc-cp-thumb' });
    const svBox = el('div', { className: 'sc-cp-sv' }, [
      el('div', { className: 'sc-cp-sv-white' }),
      el('div', { className: 'sc-cp-sv-black' }),
      svThumb,
    ]);
    const hueThumb = el('div', { className: 'sc-cp-hue-thumb' });
    const hueBar = el('div', { className: 'sc-cp-hue' }, [hueThumb]);
    const previewDot = el('div', { className: 'sc-cp-preview' });
    const hexInput = el('input', { className: 'sc-cp-hex', maxlength: '7', value: startHex });
    const okBtn = el('button', {
      className: 'sc-btn sc-btn-primary',
      style: 'padding:4px 10px;font-size:12px;',
      text: 'Ок',
      onClick: () => {
        const cur = hsvToHex(h, s, v);
        applyAccentColor(cur, true);
        closeColorPopover();
        if (onCommit) onCommit(cur);
      },
    });

    const syncUI = (persist = false) => {
      const hex = hsvToHex(h, s, v);
      const pureHue = hsvToHex(h, 1, 1);
      svBox.style.background = pureHue;
      svThumb.style.left = `${s * 100}%`;
      svThumb.style.top = `${(1 - v) * 100}%`;
      svThumb.style.background = hex;
      hueThumb.style.left = `${(h / 360) * 100}%`;
      hueThumb.style.background = pureHue;
      previewDot.style.background = hex;
      if (document.activeElement !== hexInput) hexInput.value = hex;
      if (!rafId || persist) {
        if (persist) {
          cancelAnimationFrame(rafId);
          rafId = 0;
          applyAccentColor(hex, true);
        } else {
          rafId = requestAnimationFrame(() => {
            rafId = 0;
            applyAccentColor(hsvToHex(h, s, v), false);
          });
        }
      }
    };

    const bindDrag = (target, onMove) => {
      target.addEventListener('pointerdown', e => {
        e.preventDefault();
        target.setPointerCapture?.(e.pointerId);
        onMove(e);
        const move = ev => onMove(ev);
        const up = () => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          syncUI(true);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      });
    };

    bindDrag(svBox, e => {
      const r = svBox.getBoundingClientRect();
      s = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      v = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
      syncUI(false);
    });

    bindDrag(hueBar, e => {
      const r = hueBar.getBoundingClientRect();
      h = Math.max(0, Math.min(359, Math.round(((e.clientX - r.left) / r.width) * 360)));
      syncUI(false);
    });

    hexInput.addEventListener('input', () => {
      const raw = hexInput.value.trim();
      const normalized = raw.startsWith('#') ? raw : `#${raw}`;
      if (/^#[0-9a-f]{6}$/i.test(normalized)) {
        ({ h, s, v } = hexToHsv(normalized));
        syncUI(true);
      }
    });
    hexInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') okBtn.click();
    });

    pop.appendChild(svBox);
    pop.appendChild(hueBar);
    pop.appendChild(el('div', { className: 'sc-cp-foot' }, [previewDot, hexInput, okBtn]));
    document.body.appendChild(pop);

    // Position cleanly near anchor
    const aRect = anchorEl.getBoundingClientRect();
    const pRect = pop.getBoundingClientRect();
    let left = aRect.right - pRect.width;
    left = Math.max(12, Math.min(window.innerWidth - pRect.width - 12, left));
    let top = aRect.bottom + 8;
    if (top + pRect.height > window.innerHeight - 12) top = aRect.top - pRect.height - 8;
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
    syncUI(false);

    const onOutside = e => {
      if (!pop.contains(e.target) && e.target !== anchorEl) {
        const cur = hsvToHex(h, s, v);
        applyAccentColor(cur, true);
        closeColorPopover();
        if (onCommit) onCommit(cur);
      }
    };
    const onKey = e => {
      if (e.key === 'Escape') closeColorPopover();
    };
    setTimeout(() => {
      document.addEventListener('mousedown', onOutside, true);
      document.addEventListener('keydown', onKey, true);
    }, 0);

    activeColorPop = {
      cleanup() {
        cancelAnimationFrame(rafId);
        document.removeEventListener('mousedown', onOutside, true);
        document.removeEventListener('keydown', onKey, true);
        pop.remove();
      },
    };
  }

  function isLightHex(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return true;
    const n = parseInt(m[1], 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 155;
  }

  function applyAccentColor(nextColor, persist = true) {
    if (typeof nextColor === 'string') {
      accentColor = nextColor;
      if (persist) {
        try { localStorage.setItem(STORAGE_ACCENT_KEY, accentColor); } catch {}
      }
    }
    const rootStyle = document.documentElement.style;
    if (!accentColor || accentColor === 'auto') {
      rootStyle.removeProperty('--sc-accent');
      rootStyle.removeProperty('--sc-accent-fg');
      rootStyle.removeProperty('--sc-accent-soft');
      rootStyle.removeProperty('--sc-accent-glow');
    } else {
      rootStyle.setProperty('--sc-accent', accentColor);
      rootStyle.setProperty('--sc-accent-fg', isLightHex(accentColor) ? '#0c0c0c' : '#ffffff');
      rootStyle.setProperty('--sc-accent-soft', `color-mix(in srgb, ${accentColor} 18%, transparent)`);
      rootStyle.setProperty('--sc-accent-glow', `color-mix(in srgb, ${accentColor} 55%, transparent)`);
    }
  }

  function applyUiTheme(nextTheme) {
    if (nextTheme && UI_THEMES[nextTheme]) {
      uiTheme = nextTheme;
      try { localStorage.setItem(STORAGE_THEME_KEY, uiTheme); } catch {}
    }
    document.documentElement.dataset.scTheme = uiTheme;
    applyAccentColor(accentColor);
  }
  applyUiTheme(uiTheme);
  let normMode = (() => {
    const v = localStorage.getItem(STORAGE_NORM_MODE_KEY);
    return v && NORM_PRESETS[v] ? v : 'normal';
  })();
  let gainTrimDb = (() => {
    const v = Number(localStorage.getItem(STORAGE_GAIN_TRIM_KEY));
    return Number.isFinite(v) ? Math.max(-12, Math.min(12, v)) : 0;
  })();
  let lufsCache = (() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_LUFS_CACHE_KEY) || '{}') || {}; }
    catch { return {}; }
  })();
  function saveLufsCache() {
    try {
      const keys = Object.keys(lufsCache);
      if (keys.length > 350) {
        for (const k of keys.slice(0, keys.length - 300)) delete lufsCache[k];
      }
      localStorage.setItem(STORAGE_LUFS_CACHE_KEY, JSON.stringify(lufsCache));
    } catch {}
  }

  // ---------- String Normalization & Matching (FkCensorData) ----------
  function decodeHtmlEntities(str) {
    if (!str) return '';
    return str
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\\([\\`*_{}\[\]()#+\-.!|])/g, '$1');
  }

  function stripFeat(str) {
    return str
      .replace(/\s*[\(\[]\s*(?:feat\.?|ft\.?|featuring|при\s+уч\.?|prod\.?|produced\s+by|remaster(?:ed)?|explicit|clean|radio\s+edit|uncensored|censored)[^\)\]]*[\)\]]/gi, ' ')
      .replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.+$/i, ' ');
  }

  function normalizeBase(str, keepWildcard = false) {
    if (!str) return '';
    let s = decodeHtmlEntities(String(str)).toLowerCase();
    s = s.replace(/ё/g, 'е').replace(/’/g, "'").replace(/`/g, "'");
    s = s.replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '');
    s = keepWildcard ? s.replace(/[^\p{L}\p{N}*]+/gu, ' ') : s.replace(/[^\p{L}\p{N}]+/gu, ' ');
    return s.replace(/\s+/g, ' ').trim();
  }

  const normalizeTitle = str => normalizeBase(stripFeat(String(str || '')), false);
  const normalizeTitleWild = str => normalizeBase(stripFeat(String(str || '')), true);
  const normalizeArtist = str => normalizeBase(String(str || ''), false);

  function splitArtists(artistsInput) {
    if (Array.isArray(artistsInput)) return artistsInput.map(a => String(a).trim()).filter(Boolean);
    if (!artistsInput) return [];
    return String(artistsInput)
      .split(/,|;|&|\bfeat\.?\b|\bft\.?\b|\bx\b/i)
      .map(a => a.trim())
      .filter(Boolean);
  }

  function wildcardMatch(pattern, target) {
    if (!pattern || !target) return false;
    if (!pattern.includes('*')) return pattern === target;
    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*+/g, '.{1,4}?');
    try {
      return new RegExp(`^${escaped}$`, 'i').test(target);
    } catch {
      return false;
    }
  }

  function titlesMatch(spTitle, fkTitle, fkRawTitle) {
    const spFull = normalizeBase(spTitle, false);
    const spClean = normalizeTitle(spTitle);
    const fkFull = normalizeBase(fkTitle, false);
    const fkClean = normalizeTitle(fkTitle);

    if (!spClean || !fkClean) return 0;
    if (spFull && fkFull && spFull === fkFull) return 100;
    if (spClean === fkClean) return 95;

    const spWild = normalizeTitleWild(spTitle);
    const fkWild = normalizeTitleWild(fkTitle);
    if (spWild.includes('*') && wildcardMatch(spWild, fkClean)) return 90;
    if (fkWild.includes('*') && wildcardMatch(fkWild, spClean)) return 90;

    if (fkRawTitle && fkRawTitle !== fkTitle) {
      const rawClean = normalizeTitle(fkRawTitle);
      const rawWild = normalizeTitleWild(fkRawTitle);
      if (rawClean === spClean) return 92;
      if (rawWild.includes('*') && wildcardMatch(rawWild, spClean)) return 88;
      if (spWild.includes('*') && wildcardMatch(spWild, rawClean)) return 88;
    }
    return 0;
  }

  function artistsScore(spArtistsRaw, fkArtistsRaw) {
    const spList = splitArtists(spArtistsRaw).map(normalizeArtist).filter(Boolean);
    const fkList = splitArtists(fkArtistsRaw).map(normalizeArtist).filter(Boolean);
    if (!spList.length || !fkList.length) return 0;

    const spSet = new Set(spList);
    const fkSet = new Set(fkList);
    let exactHits = 0;
    for (const a of spSet) if (fkSet.has(a)) exactHits++;
    if (exactHits > 0) {
      const ratio = exactHits / Math.max(spSet.size, fkSet.size);
      return 60 + Math.round(ratio * 40) + (spList[0] === fkList[0] ? 20 : 0);
    }

    for (const sa of spList) {
      if (sa.length < 3) continue;
      for (const fa of fkList) {
        if (fa.length < 3) continue;
        if (sa.includes(fa) || fa.includes(sa)) return 55;
      }
    }
    return 0;
  }

  function ensureHttps(u) {
    if (!u) return '';
    if (u.startsWith('http://') || u.startsWith('https://')) return u;
    return 'https://' + u.replace(/^\/+/, '');
  }

  function parseReadmeCatalog(mdText) {
    const catalog = new Map();
    const lines = mdText.split(/\r?\n/);
    let inTracks = false;
    for (const line of lines) {
      if (/^##\s+Подменяемые треки/i.test(line)) {
        inTracks = true;
        continue;
      }
      if (inTracks && /^##\s+/.test(line)) break;
      if (!inTracks || !line.startsWith('|')) continue;

      const trackMatch = line.match(/\[([^\]]+)\]\(https?:\/\/music\.yandex\.ru\/track\/(\d+)\)/);
      if (!trackMatch) continue;
      const title = decodeHtmlEntities(trackMatch[1].trim());
      const ymId = trackMatch[2];
      const coverMatch = line.match(/src="(https?:\/\/[^"]+)"/);
      const coverUrl = coverMatch ? coverMatch[1] : '';

      const artists = [];
      const artistRegex = /\[([^\]]+)\]\(https?:\/\/music\.yandex\.ru\/artist\/\d+\)/g;
      let m;
      while ((m = artistRegex.exec(line)) !== null) {
        artists.push(decodeHtmlEntities(m[1].trim()));
      }
      catalog.set(ymId, { title, artists, coverUrl });
    }
    return catalog;
  }

  // ---------- Database State ----------
  const dbState = {
    ready: false,
    loading: false,
    error: null,
    updatedAt: 0,
    tracksById: new Map(),
    tracksList: [],
    byNormTitle: new Map(),
    totalAudioCount: 0,
  };

  function buildDbIndexes(tracksArray) {
    const tracksById = new Map();
    const byNormTitle = new Map();
    const tracksWithMeta = [];

    for (const t of tracksArray) {
      tracksById.set(t.id, t);
      if (t.title) {
        tracksWithMeta.push(t);
        const keys = new Set([
          normalizeTitle(t.title),
          normalizeBase(t.title, false),
          t.readmeTitle ? normalizeTitle(t.readmeTitle) : '',
        ].filter(Boolean));
        for (const k of keys) {
          if (!byNormTitle.has(k)) byNormTitle.set(k, []);
          byNormTitle.get(k).push(t);
        }
      }
    }

    dbState.tracksById = tracksById;
    dbState.tracksList = tracksWithMeta;
    dbState.byNormTitle = byNormTitle;
    dbState.totalAudioCount = tracksArray.length;
    dbState.ready = true;
  }

  async function refreshDatabase(force = false) {
    if (dbState.loading) return;

    // 1. Instant load from IndexedDB cache
    if (!dbState.ready && !force) {
      try {
        const cached = await idbGet('meta', 'fkcensorIndex');
        if (cached && Array.isArray(cached.tracks) && cached.tracks.length > 0) {
          buildDbIndexes(cached.tracks);
          dbState.updatedAt = cached.updatedAt || 0;
          console.log(`[SpotCensor] Loaded ${cached.tracks.length} tracks from local cache.`);
          updateWidgetUI();
          evaluateCurrentTrack(false);
          if (Date.now() - dbState.updatedAt < DB_TTL_MS) return;
        }
      } catch (e) {
        console.warn('[SpotCensor] Cache read failed:', e);
      }
    }

    // 2. Fetch fresh catalog directly from GitHub
    dbState.loading = true;
    dbState.error = null;
    updateWidgetUI();
    try {
      const [listRes, readmeRes] = await Promise.all([
        fetch(FKCENSOR_LIST_URL),
        fetch(FKCENSOR_README_URL),
      ]);
      if (!listRes.ok) throw new Error(`list_v2.json HTTP ${listRes.status}`);
      if (!readmeRes.ok) throw new Error(`README.md HTTP ${readmeRes.status}`);

      const [listData, readmeRaw] = await Promise.all([listRes.json(), readmeRes.text()]);
      const readmeCatalog = parseReadmeCatalog(readmeRaw);
      const tracksMap = new Map();

      for (const src of listData.sources || []) {
        const metaMap = src.tracks || {};
        for (const storage of src.tracksStorages || []) {
          const tmpl = storage.urlTemplate || '';
          if (!tmpl) continue;
          for (const item of storage.trackIds || []) {
            let id, durationMs = 0, version = null;
            if (typeof item === 'object' && item !== null) {
              id = String(item.id);
              durationMs = Number(item.durationMs || 0);
              version = item.v || null;
            } else {
              id = String(item);
            }
            let audioUrl = ensureHttps(tmpl.replace('%%', id));
            if (version) audioUrl += `?v=${version}`;

            const extra = metaMap[id] || {};
            const readmeInfo = readmeCatalog.get(id) || {};
            const extraArtists = Array.isArray(extra.artists)
              ? extra.artists.map(a => a && a.name).filter(Boolean)
              : [];

            tracksMap.set(id, {
              id,
              title: extra.title || readmeInfo.title || '',
              readmeTitle: readmeInfo.title || '',
              artists: extraArtists.length ? extraArtists : (readmeInfo.artists || []),
              durationMs: durationMs || Number(extra.durationMs || 0),
              audioUrl,
              coverUrl: extra.coverUri
                ? ensureHttps(extra.coverUri.replace('%%', '400x400'))
                : (readmeInfo.coverUrl || ''),
            });
          }
        }
      }

      const tracksArray = Array.from(tracksMap.values());
      buildDbIndexes(tracksArray);
      dbState.updatedAt = Date.now();
      await idbPut('meta', 'fkcensorIndex', { updatedAt: dbState.updatedAt, tracks: tracksArray }).catch(() => {});
      console.log(`[SpotCensor] Indexed ${tracksArray.length} tracks directly from FkCensorData.`);
    } catch (err) {
      dbState.error = err.message || String(err);
      console.error('[SpotCensor] Failed loading FkCensorData:', err);
    } finally {
      dbState.loading = false;
      updateWidgetUI();
      evaluateCurrentTrack(false);
    }
  }

  function autoMatchTrack({ title, artists, durationMs }) {
    if (!dbState.ready || !title) return null;
    const spClean = normalizeTitle(title);
    const spFull = normalizeBase(title, false);
    const hasWild = title.includes('*');

    const candidateSet = new Set();
    for (const key of [spClean, spFull]) {
      if (key && dbState.byNormTitle.has(key)) {
        for (const t of dbState.byNormTitle.get(key)) candidateSet.add(t);
      }
    }

    if (candidateSet.size === 0 || hasWild) {
      for (const t of dbState.tracksList) {
        if (hasWild || t.title.includes('*') || (t.readmeTitle && t.readmeTitle.includes('*'))) {
          if (titlesMatch(title, t.title, t.readmeTitle) > 0) candidateSet.add(t);
        }
      }
    }

    if (candidateSet.size === 0) return null;

    let best = null;
    let bestScore = -1;
    const spDur = Number(durationMs || 0);

    for (const cand of candidateSet) {
      const tScore = titlesMatch(title, cand.title, cand.readmeTitle);
      if (tScore <= 0) continue;
      const aScore = artistsScore(artists, cand.artists);
      if (aScore < 55) continue;

      let durPenalty = 0;
      if (spDur > 0 && cand.durationMs > 0) {
        const diff = Math.abs(spDur - cand.durationMs);
        if (diff > 25000) continue;
        durPenalty = Math.min(25, diff / 1000);
      }
      const total = tScore + aScore - durPenalty;
      if (total > bestScore) {
        bestScore = total;
        best = cand;
      }
    }
    return best ? { track: best, score: Math.round(bestScore) } : null;
  }

  function searchDatabase(query, limit = 35) {
    if (!dbState.ready) return [];
    const q = normalizeBase(query, false);
    if (!q) return dbState.tracksList.slice(0, limit);
    const tokens = q.split(' ').filter(Boolean);
    const results = [];
    for (const t of dbState.tracksList) {
      const hay = normalizeBase(`${t.artists.join(' ')} ${t.title} ${t.readmeTitle || ''} ${t.id}`, false);
      if (tokens.every(tok => hay.includes(tok))) {
        results.push(t);
        if (results.length >= limit) break;
      }
    }
    return results;
  }

  // ---------- Blacklist / Whitelist Helpers ----------
  function isTrackInList(listName, uri) {
    return !!(uri && lists[listName]?.tracks?.[uri]);
  }

  function findMatchedArtistKey(listName, artistsRaw) {
    const artistMap = lists[listName]?.artists || {};
    for (const a of splitArtists(artistsRaw)) {
      const k = normalizeArtist(a);
      if (k && artistMap[k]) return k;
    }
    return null;
  }

  function toggleTrackInList(listName, trackInfo) {
    if (!trackInfo?.uri) return false;
    const bucket = lists[listName].tracks;
    if (bucket[trackInfo.uri]) {
      delete bucket[trackInfo.uri];
      saveLists();
      return false;
    }
    bucket[trackInfo.uri] = {
      title: trackInfo.title || trackInfo.uri,
      artists: trackInfo.artists || '',
      addedAt: Date.now(),
    };
    saveLists();
    return true;
  }

  function toggleArtistInList(listName, artistName) {
    const clean = String(artistName || '').trim();
    const key = normalizeArtist(clean);
    if (!key) return false;
    const bucket = lists[listName].artists;
    if (bucket[key]) {
      delete bucket[key];
      saveLists();
      return false;
    }
    bucket[key] = { name: clean, addedAt: Date.now() };
    saveLists();
    return true;
  }

  function getListFilterState({ uri, artists }) {
    const inBlackTrack = isTrackInList('blacklist', uri);
    const inBlackArtist = findMatchedArtistKey('blacklist', artists);
    const inWhiteTrack = isTrackInList('whitelist', uri);
    const inWhiteArtist = findMatchedArtistKey('whitelist', artists);
    return {
      mode: lists.mode,
      inBlacklist: inBlackTrack || !!inBlackArtist,
      inBlackTrack,
      inBlackArtist,
      inWhitelist: inWhiteTrack || !!inWhiteArtist,
      inWhiteTrack,
      inWhiteArtist,
    };
  }

  function resolveForSpotifyTrack({ uri, title, artists, durationMs }) {
    const custom = uri ? overrides[uri] : null;
    const lf = getListFilterState({ uri, artists });

    if (custom && custom.mode === 'disabled') {
      return { matched: false, disabledByUser: true, blockedBy: 'blacklist', listState: lf, override: custom };
    }

    // Blacklist mode: block any track/artist in blacklist
    if (lists.mode === 'blacklist' && lf.inBlacklist) {
      return {
        matched: false,
        disabledByUser: true,
        blockedBy: 'blacklist',
        blockedReason: lf.inBlackTrack ? 'Трек в Blacklist' : 'Артист в Blacklist',
        listState: lf,
        override: custom,
      };
    }

    // Local Database (user's own tracks) always takes priority over FkCensorData
    const localHit = matchLocalDb({ uri, title, artists });
    if (localHit) {
      return {
        matched: true,
        source: 'localdb',
        mode: 'local',
        localId: localHit.id,
        audioKey: localHit.audioKey,
        title: localHit.title || title,
        artists: localHit.artists?.length ? localHit.artists : splitArtists(artists),
        offsetMs: Number(custom?.offsetMs ?? localHit.offsetMs ?? 0),
        listState: lf,
        override: custom || { updatedAt: localHit.addedAt },
      };
    }

    // Legacy direct override local file fallback
    if (custom && custom.mode === 'local' && custom.audioKey) {
      return {
        matched: true,
        source: 'custom',
        mode: 'local',
        audioKey: custom.audioKey,
        title: custom.title || title,
        artists: custom.artist ? [custom.artist] : splitArtists(artists),
        offsetMs: Number(custom.offsetMs || 0),
        listState: lf,
        override: custom,
      };
    }

    // Whitelist mode: only replace tracks/artists explicitly present in whitelist
    if (lists.mode === 'whitelist' && !lf.inWhitelist) {
      return {
        matched: false,
        blockedBy: 'whitelist',
        blockedReason: 'Нет в Whitelist',
        listState: lf,
        override: custom,
      };
    }

    if (custom && custom.mode === 'fk' && custom.ymTrackId) {
      const fk = dbState.tracksById.get(String(custom.ymTrackId));
      if (fk) {
        return {
          matched: true,
          source: 'custom',
          mode: 'fk',
          ymTrackId: fk.id,
          remoteAudioUrl: fk.audioUrl,
          title: custom.title || fk.title,
          artists: fk.artists,
          coverUrl: fk.coverUrl,
          durationMs: fk.durationMs,
          offsetMs: Number(custom.offsetMs || 0),
          listState: lf,
          override: custom,
        };
      }
    }

    if (!autoMatch) return { matched: false, autoMatchDisabled: true, listState: lf };
    const auto = autoMatchTrack({ title, artists, durationMs });
    if (!auto) return { matched: false, listState: lf };

    const t = auto.track;
    return {
      matched: true,
      source: 'fkcensor',
      mode: 'fk',
      score: auto.score,
      ymTrackId: t.id,
      remoteAudioUrl: t.audioUrl,
      title: t.title,
      artists: t.artists,
      coverUrl: t.coverUrl,
      durationMs: t.durationMs,
      offsetMs: Number(custom?.offsetMs || 0),
      listState: lf,
    };
  }

  // ---------- Audio Blob Loader, Sniffer & WASM AAC/fMP4 Decoder ----------
  function sniffAudioMime(buf, fallbackName = '') {
    const u8 = new Uint8Array(buf.slice(0, 16));
    if (u8[0] === 0x66 && u8[1] === 0x4c && u8[2] === 0x61 && u8[3] === 0x43) return 'audio/flac';
    if (u8[0] === 0x4f && u8[1] === 0x67 && u8[2] === 0x67 && u8[3] === 0x53) return 'audio/ogg';
    if (u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46) return 'audio/wav';
    if (u8[4] === 0x66 && u8[5] === 0x74 && u8[6] === 0x79 && u8[7] === 0x70) return 'audio/mp4';
    if (u8[0] === 0xff && (u8[1] & 0xf6) === 0xf0) return 'audio/aac';
    const ext = fallbackName.split('.').pop()?.toLowerCase();
    if (ext === 'flac') return 'audio/flac';
    if (ext === 'ogg' || ext === 'opus') return 'audio/ogg';
    if (ext === 'wav') return 'audio/wav';
    if (ext === 'm4a') return 'audio/mp4';
    if (ext === 'aac') return 'audio/aac';
    return 'audio/mpeg';
  }

  let aacDecoderLoadPromise = null;
  function ensureAacDecoderLoaded() {
    if (window['aac-decoder']?.AACDecoder) return Promise.resolve(window['aac-decoder']);
    if (aacDecoderLoadPromise) return aacDecoderLoadPromise;

    aacDecoderLoadPromise = (async () => {
      let code = null;
      try {
        const cached = await idbGet('meta', 'aacDecoderJs_0_0_1');
        if (typeof cached === 'string' && cached.length > 50000) code = cached;
      } catch {}

      if (!code) {
        const res = await fetch(AAC_DECODER_URL);
        if (!res.ok) throw new Error(`AAC decoder fetch HTTP ${res.status}`);
        code = await res.text();
        idbPut('meta', 'aacDecoderJs_0_0_1', code).catch(() => {});
      }

      await new Promise((resolve, reject) => {
        const blob = new Blob([code], { type: 'application/javascript; charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const s = document.createElement('script');
        s.charset = 'UTF-8';
        s.src = url;
        s.onload = () => { URL.revokeObjectURL(url); resolve(); };
        s.onerror = e => { URL.revokeObjectURL(url); reject(new Error('Failed loading AAC WASM script')); };
        document.head.appendChild(s);
      });

      if (!window['aac-decoder']?.AACDecoder) throw new Error('AACDecoder export missing');
      return window['aac-decoder'];
    })().catch(err => {
      aacDecoderLoadPromise = null;
      throw err;
    });
    return aacDecoderLoadPromise;
  }

  function mp4ReadU32(b, o) { return (b[o] * 16777216) + ((b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]); }
  function mp4ReadI32(b, o) { return (b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]; }
  function mp4BoxType(b, o) { return String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]); }

  function mp4ParseBoxes(buf, start, end) {
    const out = [];
    let pos = start;
    while (pos + 8 <= end) {
      let size = mp4ReadU32(buf, pos);
      const type = mp4BoxType(buf, pos + 4);
      let hdr = 8;
      if (size === 1) {
        size = mp4ReadU32(buf, pos + 8) * 4294967296 + mp4ReadU32(buf, pos + 12);
        hdr = 16;
      } else if (size === 0) {
        size = end - pos;
      }
      if (size < hdr || pos + size > end) break;
      out.push({ type, start: pos, dataStart: pos + hdr, end: pos + size });
      pos += size;
    }
    return out;
  }

  function mp4FindBox(buf, start, end, target) {
    const containers = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts', 'mvex', 'moof', 'traf', 'dinf', 'udta']);
    for (const box of mp4ParseBoxes(buf, start, end)) {
      if (box.type === target) return box;
      if (containers.has(box.type)) {
        const hit = mp4FindBox(buf, box.dataStart, box.end, target);
        if (hit) return hit;
      } else if (box.type === 'stsd') {
        const hit = mp4FindBox(buf, box.dataStart + 8, box.end, target);
        if (hit) return hit;
      } else if (box.type === 'mp4a') {
        const hit = mp4FindBox(buf, box.dataStart + 28, box.end, target);
        if (hit) return hit;
      }
    }
    return null;
  }

  function mp4ExtractASC(buf, start, end) {
    let p = start + 4;
    const readDescLen = () => {
      let len = 0;
      for (let i = 0; i < 4 && p < end; i++) {
        const byte = buf[p++];
        len = (len << 7) | (byte & 0x7f);
        if ((byte & 0x80) === 0) break;
      }
      return len;
    };
    while (p < end) {
      const tag = buf[p++];
      const len = readDescLen();
      if (tag === 0x03) {
        const f = buf[p + 2];
        p += 3;
        if (f & 0x80) p += 2;
        if (f & 0x40) p += 1 + buf[p];
        if (f & 0x20) p += 2;
      } else if (tag === 0x04) {
        p += 13;
      } else if (tag === 0x05) {
        return buf.subarray(p, Math.min(end, p + len));
      } else {
        p += len;
      }
    }
    return null;
  }

  function demuxMp4Aac(buf) {
    const topBoxes = mp4ParseBoxes(buf, 0, buf.length);
    const moov = topBoxes.find(b => b.type === 'moov');
    if (!moov) return null;
    const esds = mp4FindBox(buf, moov.dataStart, moov.end, 'esds');
    if (!esds) return null;
    const asc = mp4ExtractASC(buf, esds.dataStart, esds.end);
    if (!asc || !asc.length) return null;

    let defaultSampleSize = 0;
    const trex = mp4FindBox(buf, moov.dataStart, moov.end, 'trex');
    if (trex && trex.end - trex.dataStart >= 24) defaultSampleSize = mp4ReadU32(buf, trex.dataStart + 16);

    const frames = [];
    // Fragmented MP4 (ftypdash: moof + mdat pairs)
    for (let i = 0; i < topBoxes.length; i++) {
      const b = topBoxes[i];
      if (b.type !== 'moof') continue;
      const mdat = topBoxes.slice(i + 1).find(x => x.type === 'mdat');
      if (!mdat) continue;
      for (const traf of mp4ParseBoxes(buf, b.dataStart, b.end).filter(x => x.type === 'traf')) {
        const tfhd = mp4ParseBoxes(buf, traf.dataStart, traf.end).find(x => x.type === 'tfhd');
        let baseDataOffset = b.start;
        let defSize = defaultSampleSize;
        if (tfhd) {
          const flags = (buf[tfhd.dataStart + 1] << 16) | (buf[tfhd.dataStart + 2] << 8) | buf[tfhd.dataStart + 3];
          let p = tfhd.dataStart + 8;
          if (flags & 0x01) { baseDataOffset = mp4ReadU32(buf, p) * 4294967296 + mp4ReadU32(buf, p + 4); p += 8; }
          if (flags & 0x02) p += 4;
          if (flags & 0x08) p += 4;
          if (flags & 0x10) { defSize = mp4ReadU32(buf, p); p += 4; }
        }
        for (const trun of mp4ParseBoxes(buf, traf.dataStart, traf.end).filter(x => x.type === 'trun')) {
          const flags = (buf[trun.dataStart + 1] << 16) | (buf[trun.dataStart + 2] << 8) | buf[trun.dataStart + 3];
          let p = trun.dataStart + 4;
          const count = mp4ReadU32(buf, p); p += 4;
          let dataOffset = mdat.dataStart;
          if (flags & 0x01) { dataOffset = baseDataOffset + mp4ReadI32(buf, p); p += 4; }
          if (flags & 0x04) p += 4;
          let cur = dataOffset;
          for (let s = 0; s < count; s++) {
            if (flags & 0x100) p += 4;
            const sz = (flags & 0x200) ? (p += 4, mp4ReadU32(buf, p - 4)) : defSize;
            if (flags & 0x400) p += 4;
            if (flags & 0x800) p += 4;
            if (sz > 0 && cur + sz <= buf.length) frames.push(buf.subarray(cur, cur + sz));
            cur += sz;
          }
        }
      }
    }

    // Classic M4A/MP4 (stsz + stsc + stco/co64)
    if (!frames.length) {
      const stsz = mp4FindBox(buf, moov.dataStart, moov.end, 'stsz');
      const stsc = mp4FindBox(buf, moov.dataStart, moov.end, 'stsc');
      const stco = mp4FindBox(buf, moov.dataStart, moov.end, 'stco');
      const co64 = mp4FindBox(buf, moov.dataStart, moov.end, 'co64');
      if (stsz && stsc && (stco || co64)) {
        const uniformSize = mp4ReadU32(buf, stsz.dataStart + 4);
        const sampleCount = mp4ReadU32(buf, stsz.dataStart + 8);
        const sizes = new Array(sampleCount);
        for (let i = 0; i < sampleCount; i++) sizes[i] = uniformSize || mp4ReadU32(buf, stsz.dataStart + 12 + i * 4);
        const chunkOffsets = [];
        if (stco) {
          const cnt = mp4ReadU32(buf, stco.dataStart + 4);
          for (let i = 0; i < cnt; i++) chunkOffsets.push(mp4ReadU32(buf, stco.dataStart + 8 + i * 4));
        } else {
          const cnt = mp4ReadU32(buf, co64.dataStart + 4);
          for (let i = 0; i < cnt; i++) {
            const p = co64.dataStart + 8 + i * 8;
            chunkOffsets.push(mp4ReadU32(buf, p) * 4294967296 + mp4ReadU32(buf, p + 4));
          }
        }
        const stscCnt = mp4ReadU32(buf, stsc.dataStart + 4);
        const entries = [];
        for (let i = 0; i < stscCnt; i++) {
          const p = stsc.dataStart + 8 + i * 12;
          entries.push({ firstChunk: mp4ReadU32(buf, p), samplesPerChunk: mp4ReadU32(buf, p + 4) });
        }
        let sIdx = 0;
        for (let c = 0; c < chunkOffsets.length && sIdx < sizes.length; c++) {
          const chunkNum = c + 1;
          let spc = entries[0].samplesPerChunk;
          for (let e = 0; e < entries.length; e++) {
            if (chunkNum >= entries[e].firstChunk) spc = entries[e].samplesPerChunk;
            else break;
          }
          let off = chunkOffsets[c];
          for (let k = 0; k < spc && sIdx < sizes.length; k++) {
            const sz = sizes[sIdx++];
            if (sz > 0 && off + sz <= buf.length) frames.push(buf.subarray(off, off + sz));
            off += sz;
          }
        }
      }
    }

    return frames.length ? { asc, frames } : null;
  }

  function encodePcmToWav(channelData, sampleRate) {
    const numCh = channelData.length;
    const numSamples = channelData[0]?.length || 0;
    const dataSize = numSamples * numCh * 2;
    const out = new ArrayBuffer(44 + dataSize);
    const dv = new DataView(out);
    const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i)); };
    writeStr(0, 'RIFF');
    dv.setUint32(4, 36 + dataSize, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true); // PCM
    dv.setUint16(22, numCh, true);
    dv.setUint32(24, sampleRate, true);
    dv.setUint32(28, sampleRate * numCh * 2, true);
    dv.setUint16(32, numCh * 2, true);
    dv.setUint16(34, 16, true);
    writeStr(36, 'data');
    dv.setUint32(40, dataSize, true);

    const pcm = new Int16Array(out, 44);
    if (numCh === 2) {
      const ch0 = channelData[0];
      const ch1 = channelData[1];
      for (let i = 0, j = 0; i < numSamples; i++) {
        let s0 = ch0[i]; s0 = s0 < -1 ? -1 : s0 > 1 ? 1 : s0;
        let s1 = ch1[i]; s1 = s1 < -1 ? -1 : s1 > 1 ? 1 : s1;
        pcm[j++] = s0 < 0 ? s0 * 32768 : s0 * 32767;
        pcm[j++] = s1 < 0 ? s1 * 32768 : s1 * 32767;
      }
    } else {
      for (let i = 0, j = 0; i < numSamples; i++) {
        for (let c = 0; c < numCh; c++) {
          let s = channelData[c][i];
          s = s < -1 ? -1 : s > 1 ? 1 : s;
          pcm[j++] = s < 0 ? s * 32768 : s * 32767;
        }
      }
    }
    return out;
  }

  async function maybeTranscodeUnsupportedAudio(buffer, mime) {
    if (mime !== 'audio/mp4' && mime !== 'audio/aac') return { buffer, mime };
    // Spotify Desktop CEF lacks proprietary AAC/MP4 codecs -> decode via FAAD2 WASM to WAV (~250ms)
    const testEl = document.createElement('audio');
    if (mime === 'audio/mp4' && testEl.canPlayType('audio/mp4; codecs="mp4a.40.2"') === 'probably') {
      return { buffer, mime };
    }
    const u8 = new Uint8Array(buffer);
    const { AACDecoder } = await ensureAacDecoderLoaded();
    let decoded;
    if (mime === 'audio/mp4') {
      const demuxed = demuxMp4Aac(u8);
      if (!demuxed) return { buffer, mime };
      const dec = new AACDecoder({ audioSpecificConfig: demuxed.asc });
      await dec.ready;
      try {
        decoded = await dec.decodeFrames(demuxed.frames);
      } finally {
        dec.free();
      }
    } else {
      const dec = new AACDecoder();
      await dec.ready;
      try {
        decoded = await dec.decodeFile(u8);
      } finally {
        dec.free();
      }
    }
    if (!decoded || !decoded.channelData?.length || !decoded.samplesDecoded) {
      throw new Error('AAC WASM decode returned empty PCM');
    }
    const wavBuf = encodePcmToWav(decoded.channelData, decoded.sampleRate || 44100);
    return { buffer: wavBuf, mime: 'audio/wav' };
  }

  const inFlightAudio = new Map();
  let currentBlobUrl = null;
  let currentLoadedKey = null;

  async function pruneAudioCacheIfNeeded() {
    try {
      const keys = await idbKeys('audioCache');
      if (keys.length <= MAX_CACHE_ENTRIES) return;
      const toRemove = keys.slice(0, keys.length - MAX_CACHE_ENTRIES);
      for (const k of toRemove) await idbDelete('audioCache', k);
    } catch {}
  }

  async function loadMatchAudioBuffer(match, { rawOnly = false } = {}) {
    let rawResult = null;

    if (match.mode === 'local' && match.audioKey) {
      const rec = await idbGet('customAudio', match.audioKey);
      if (!rec || !rec.buffer) throw new Error('Локальный файл не найден в хранилище');
      rawResult = { buffer: rec.buffer, mime: rec.mime || sniffAudioMime(rec.buffer, rec.filename || '') };
    } else if (match.ymTrackId && match.remoteAudioUrl) {
      const cacheKey = `fk_${match.ymTrackId}`;
      try {
        const cached = await idbGet('audioCache', cacheKey);
        if (cached && cached.buffer && cached.buffer.byteLength > 1024) {
          rawResult = { buffer: cached.buffer, mime: cached.mime || sniffAudioMime(cached.buffer) };
        }
      } catch {}

      if (!rawResult) {
        if (inFlightAudio.has(cacheKey)) {
          rawResult = await inFlightAudio.get(cacheKey);
        } else {
          const p = (async () => {
            const res = await fetch(match.remoteAudioUrl);
            if (!res.ok) throw new Error(`HTTP ${res.status} при загрузке аудио`);
            const buffer = await res.arrayBuffer();
            const mime = sniffAudioMime(buffer);
            idbPut('audioCache', cacheKey, { buffer, mime, savedAt: Date.now() })
              .then(pruneAudioCacheIfNeeded)
              .catch(() => {});
            return { buffer, mime };
          })();
          inFlightAudio.set(cacheKey, p);
          try {
            rawResult = await p;
          } finally {
            inFlightAudio.delete(cacheKey);
          }
        }
      }
    }

    if (!rawResult) throw new Error('Неизвестный источник аудио');
    if (rawOnly) return rawResult;
    return await maybeTranscodeUnsupportedAudio(rawResult.buffer, rawResult.mime);
  }

  // ---------- Core Audio Sync Engine & Virtualized Volume Bar ----------
  const PlaybackAPI = Spicetify.Platform.PlaybackAPI;
  const MuteHelper = PlaybackAPI.getMuteHelper ? PlaybackAPI.getMuteHelper() : PlaybackAPI._muteHelper;
  const origSetVolume = PlaybackAPI.setVolume.bind(PlaybackAPI);
  const origRaiseVolume = PlaybackAPI.raiseVolume?.bind(PlaybackAPI);
  const origLowerVolume = PlaybackAPI.lowerVolume?.bind(PlaybackAPI);
  const origGetVolumeInternal = PlaybackAPI.getVolumeInternal?.bind(PlaybackAPI);
  const origOnVolumeChange = MuteHelper?.onVolumeChange?.bind(MuteHelper);
  const origMute = MuteHelper?.mute?.bind(MuteHelper);
  const origUnmute = MuteHelper?.unmute?.bind(MuteHelper);

  const audio = new Audio();
  audio.preload = 'auto';
  audio.volume = 1;

  // WebAudio chain: <audio> -> GainNode (taper + LUFS norm + user trim) -> safety limiter -> speakers
  let audioCtx = null;
  let audioGainNode = null;
  let webAudioReady = false;
  let currentTrackLufs = -9.5; // smart initial fallback until measured

  function ensureWebAudio() {
    if (webAudioReady) {
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      audioCtx = new AC();
      const srcNode = audioCtx.createMediaElementSource(audio);
      audioGainNode = audioCtx.createGain();
      const limiter = audioCtx.createDynamicsCompressor();
      limiter.threshold.value = -1.0;
      limiter.knee.value = 3.0;
      limiter.ratio.value = 12.0;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.1;

      srcNode.connect(audioGainNode);
      audioGainNode.connect(limiter);
      limiter.connect(audioCtx.destination);
      audio.volume = 1;
      webAudioReady = true;
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return true;
    } catch (err) {
      console.warn('[SpotCensor] WebAudio init fallback:', err);
      return false;
    }
  }

  function computeGatedLufsFromChannels(channels, sampleRate) {
    if (!channels || !channels.length) return null;
    const len = channels[0].length;
    if (!len || !sampleRate) return null;
    const blockSamples = Math.max(1024, Math.floor(sampleRate * 0.4));
    const hop = Math.max(512, Math.floor(blockSamples * 0.5));
    const stride = 4; // fast 4x subsample (<5ms for whole song, <0.1 dB error)
    const chCount = Math.min(2, channels.length);
    const ch0 = channels[0];
    const ch1 = chCount > 1 ? channels[1] : null;
    const absGatePower = Math.pow(10, (-70 + 0.691) / 10);

    const blockPowers = [];
    for (let start = 0; start + blockSamples <= len; start += hop) {
      let sum0 = 0, sum1 = 0, n = 0;
      const end = start + blockSamples;
      if (ch1) {
        for (let i = start; i < end; i += stride) {
          const s0 = ch0[i], s1 = ch1[i];
          sum0 += s0 * s0;
          sum1 += s1 * s1;
          n++;
        }
        const pwr = (sum0 + sum1) / n;
        if (pwr > absGatePower) blockPowers.push(pwr);
      } else {
        for (let i = start; i < end; i += stride) {
          const s0 = ch0[i];
          sum0 += s0 * s0;
          n++;
        }
        const pwr = (2 * sum0) / n;
        if (pwr > absGatePower) blockPowers.push(pwr);
      }
    }
    if (!blockPowers.length) return -24;

    let ungatedMean = 0;
    for (let i = 0; i < blockPowers.length; i++) ungatedMean += blockPowers[i];
    ungatedMean /= blockPowers.length;
    const relGate = ungatedMean * 0.1; // -10 dB relative gate (ITU-R BS.1770)

    let gatedSum = 0, gatedCount = 0;
    for (let i = 0; i < blockPowers.length; i++) {
      if (blockPowers[i] >= relGate) {
        gatedSum += blockPowers[i];
        gatedCount++;
      }
    }
    const finalPower = gatedCount > 0 ? gatedSum / gatedCount : ungatedMean;
    const lufs = -0.691 + 10 * Math.log10(Math.max(finalPower, 1e-10));
    return Math.max(-36, Math.min(-2, Math.round(lufs * 10) / 10));
  }

  function computeGatedLufsFromWavBuffer(buf) {
    try {
      const dv = new DataView(buf);
      if (buf.byteLength < 44) return null;
      const numCh = dv.getUint16(22, true);
      const sampleRate = dv.getUint32(24, true);
      const bits = dv.getUint16(34, true);
      if (bits !== 16 || numCh < 1 || numCh > 2) return null;
      const pcm = new Int16Array(buf, 44);
      const frames = Math.floor(pcm.length / numCh);
      const blockFrames = Math.max(1024, Math.floor(sampleRate * 0.4));
      const hop = Math.max(512, Math.floor(blockFrames * 0.5));
      const stride = 4;
      const absGatePower = Math.pow(10, (-70 + 0.691) / 10);
      const inv = 1 / 32768;

      const blockPowers = [];
      for (let start = 0; start + blockFrames <= frames; start += hop) {
        let sum = 0, n = 0;
        const end = start + blockFrames;
        if (numCh === 2) {
          for (let f = start; f < end; f += stride) {
            const idx = f * 2;
            const s0 = pcm[idx] * inv, s1 = pcm[idx + 1] * inv;
            sum += s0 * s0 + s1 * s1;
            n++;
          }
        } else {
          for (let f = start; f < end; f += stride) {
            const s0 = pcm[f] * inv;
            sum += 2 * s0 * s0;
            n++;
          }
        }
        const pwr = sum / n;
        if (pwr > absGatePower) blockPowers.push(pwr);
      }
      if (!blockPowers.length) return -24;
      let ungatedMean = 0;
      for (let i = 0; i < blockPowers.length; i++) ungatedMean += blockPowers[i];
      ungatedMean /= blockPowers.length;
      const relGate = ungatedMean * 0.1;
      let gatedSum = 0, gatedCount = 0;
      for (let i = 0; i < blockPowers.length; i++) {
        if (blockPowers[i] >= relGate) { gatedSum += blockPowers[i]; gatedCount++; }
      }
      const finalPower = gatedCount > 0 ? gatedSum / gatedCount : ungatedMean;
      const lufs = -0.691 + 10 * Math.log10(Math.max(finalPower, 1e-10));
      return Math.max(-36, Math.min(-2, Math.round(lufs * 10) / 10));
    } catch {
      return null;
    }
  }

  const lufsInFlight = new Map();
  async function measureAndCacheLoudness(loadKey, buffer, mime) {
    if (!loadKey) return -9.5;
    if (typeof lufsCache[loadKey] === 'number' && Number.isFinite(lufsCache[loadKey])) {
      return lufsCache[loadKey];
    }
    if (lufsInFlight.has(loadKey)) return await lufsInFlight.get(loadKey);

    const p = (async () => {
      let lufs = null;
      if (mime === 'audio/wav') {
        lufs = computeGatedLufsFromWavBuffer(buffer);
      } else {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          const ctx = audioCtx || (AC ? new AC() : null);
          if (ctx) {
            const decoded = await ctx.decodeAudioData(buffer.slice(0));
            const channels = [];
            for (let c = 0; c < Math.min(2, decoded.numberOfChannels); c++) {
              channels.push(decoded.getChannelData(c));
            }
            lufs = computeGatedLufsFromChannels(channels, decoded.sampleRate);
            if (!audioCtx && ctx.close) ctx.close().catch(() => {});
          }
        } catch {}
      }
      if (typeof lufs === 'number' && Number.isFinite(lufs)) {
        lufsCache[loadKey] = lufs;
        saveLufsCache();
        return lufs;
      }
      return -9.5;
    })();

    lufsInFlight.set(loadKey, p);
    try {
      return await p;
    } finally {
      lufsInFlight.delete(loadKey);
    }
  }

  function computeLinearOutputGain() {
    const v = getEffectiveVolume();
    if (v <= 0.001) return 0;
    // Match Spotify Desktop's perceptual slider taper (power ~2.0 instead of linear HTML5)
    const sliderGain = Math.pow(v, 2.0);
    const preset = NORM_PRESETS[normMode] || NORM_PRESETS.normal;
    let normGain = 1.0;
    if (preset.targetLufs !== null) {
      const diffDb = preset.targetLufs - currentTrackLufs;
      normGain = Math.max(0.15, Math.min(2.2, Math.pow(10, diffDb / 20)));
    }
    const trimGain = Math.pow(10, gainTrimDb / 20);
    return Math.max(0, Math.min(3.0, sliderGain * normGain * trimGain));
  }

  let lastAppliedGain = -1;

  function applyOutputVolume(smoothSec = 0.025, force = false) {
    const g = computeLinearOutputGain();
    if (ensureWebAudio() && audioGainNode && audioCtx) {
      audio.volume = 1;
      if (!force && Math.abs(g - lastAppliedGain) < 0.0005 && audioCtx.state === 'running') {
        return;
      }
      lastAppliedGain = g;
      try {
        const now = audioCtx.currentTime;
        audioGainNode.gain.cancelScheduledValues(now);
        audioGainNode.gain.setValueAtTime(audioGainNode.gain.value, now);
        audioGainNode.gain.linearRampToValueAtTime(g, now + Math.max(0.01, smoothSec));
      } catch {
        audioGainNode.gain.value = g;
      }
    } else {
      lastAppliedGain = g;
      audio.volume = Math.max(0, Math.min(1, g));
    }
  }

  let active = false;
  let standaloneMode = false;
  let audioLoading = false;
  let currentTrack = null;
  let currentMatch = null;
  let checkSeq = 0;
  let virtualMuted = false;

  let userVolume = (() => {
    const live = Number(PlaybackAPI.__volume ?? Spicetify.Player.getVolume());
    if (live > 0.001) return live;
    const saved = Number(localStorage.getItem(STORAGE_VOL_KEY));
    return saved > 0.001 && saved <= 1 ? saved : 0.8;
  })();

  function rememberVolume(v) {
    if (typeof v === 'number' && !Number.isNaN(v) && v >= 0 && v <= 1) {
      if (v > 0.001) {
        userVolume = v;
        try { localStorage.setItem(STORAGE_VOL_KEY, String(v)); } catch {}
      }
    }
  }

  function getEffectiveVolume() {
    return virtualMuted ? 0 : userVolume;
  }

  function pushVirtualVolumeUI() {
    try {
      if (MuteHelper?.setMuted) MuteHelper.setMuted(virtualMuted || userVolume <= 0.001);
      if (PlaybackAPI.emitVolume) PlaybackAPI.emitVolume();
    } catch {}
  }

  function setNativeVolumeSilently(v) {
    try {
      origSetVolume(v);
    } catch {}
  }

  // Virtualize Spotify's volume bar & mute icon while SpotCensor plays audio,
  // so Spotify's native C++ engine stays silently at 0 while the UI slider & speaker icon
  // show and control our uncensored volume normally!
  if (origGetVolumeInternal) {
    PlaybackAPI.getVolumeInternal = function patchedGetVolumeInternal() {
      if (active || standaloneMode) {
        return this._isAvailable && this._isVolumeAdjustable ? getEffectiveVolume() : -1;
      }
      return origGetVolumeInternal();
    };
  }

  if (MuteHelper && origOnVolumeChange) {
    MuteHelper.onVolumeChange = function patchedOnVolumeChange(v) {
      if (active || standaloneMode) return; // ignore native 0 mute events while replaced
      return origOnVolumeChange(v);
    };
  }

  if (MuteHelper && origMute && origUnmute) {
    MuteHelper.mute = async function patchedMute() {
      if (active || standaloneMode) {
        virtualMuted = true;
        applyOutputVolume(0.01);
        pushVirtualVolumeUI();
        return;
      }
      return origMute();
    };
    MuteHelper.unmute = async function patchedUnmute() {
      if (active || standaloneMode) {
        virtualMuted = false;
        applyOutputVolume(0.015);
        pushVirtualVolumeUI();
        return;
      }
      return origUnmute();
    };
  }

  PlaybackAPI.setVolume = async function patchedSetVolume(vol, ...rest) {
    const clamped = Math.max(0, Math.min(1, Number(vol)));
    if (active || standaloneMode) {
      if (clamped <= 0.001) {
        virtualMuted = true;
      } else {
        virtualMuted = false;
        rememberVolume(clamped);
      }
      applyOutputVolume(0.015);
      pushVirtualVolumeUI();
      return origSetVolume(0, ...rest);
    }
    if (clamped > 0.001) {
      virtualMuted = false;
      rememberVolume(clamped);
    } else {
      virtualMuted = true;
    }
    return origSetVolume(clamped, ...rest);
  };

  if (origRaiseVolume) {
    PlaybackAPI.raiseVolume = async function patchedRaiseVolume() {
      if (active || standaloneMode) {
        return PlaybackAPI.setVolume(Math.min(1, getEffectiveVolume() + 0.1));
      }
      return origRaiseVolume();
    };
  }

  if (origLowerVolume) {
    PlaybackAPI.lowerVolume = async function patchedLowerVolume() {
      if (active || standaloneMode) {
        return PlaybackAPI.setVolume(Math.max(0, getEffectiveVolume() - 0.1));
      }
      return origLowerVolume();
    };
  }

  window.addEventListener('beforeunload', () => {
    if (active) {
      try { origSetVolume(getEffectiveVolume()); } catch {}
    }
  });

  function setAudioBlob(nextBlobUrl, nextLoadKey) {
    const prevBlobUrl = currentBlobUrl;
    currentBlobUrl = nextBlobUrl;
    currentLoadedKey = nextLoadKey;
    currentTrackLufs = typeof lufsCache[nextLoadKey] === 'number' ? lufsCache[nextLoadKey] : -9.5;
    audio.src = nextBlobUrl;
    applyOutputVolume(0.01);
    audio.load();
    if (prevBlobUrl && prevBlobUrl !== nextBlobUrl) {
      setTimeout(() => {
        try { URL.revokeObjectURL(prevBlobUrl); } catch {}
      }, 250);
    }
  }

  function revokeBlob() {
    if (currentBlobUrl) {
      const old = currentBlobUrl;
      currentBlobUrl = null;
      setTimeout(() => {
        try { URL.revokeObjectURL(old); } catch {}
      }, 250);
    }
    currentLoadedKey = null;
  }

  function deactivateReplacement(restoreVol = true) {
    const wasActive = active;
    active = false;
    standaloneMode = false;
    audioLoading = false;
    audio.pause();
    // Do NOT call audio.load() after removing src — in Chromium that queues an async
    // MEDIA_ERR_SRC_NOT_SUPPORTED error event that can collide with the next track!
    audio.removeAttribute('src');
    revokeBlob();
    if (wasActive && restoreVol) {
      setNativeVolumeSilently(getEffectiveVolume());
    }
    removeNowPlayingBadge();
    updateWidgetUI();
  }

  function syncAudioToSpotify(forceSeek = false) {
    if (!active || !currentMatch || standaloneMode) return;

    // Safeguard: keep real native C++ volume at 0 while replaced
    const realNativeVol = Number(PlaybackAPI.__volume ?? 0);
    if (realNativeVol > 0.001) {
      setNativeVolumeSilently(0);
    }

    if (audioLoading || !audio.src) return;

    const offsetMs = Number(currentMatch.offsetMs || 0);
    const spMs = Spicetify.Player.getProgress();
    const targetSec = Math.max(0, (spMs + offsetMs) / 1000);
    const spPlaying = Spicetify.Player.isPlaying();
    const dur = Number.isFinite(audio.duration) ? audio.duration : 999999;

    if (targetSec >= dur - 0.15) {
      if (!audio.paused) audio.pause();
      return;
    }

    if (audio.readyState >= 1) {
      const drift = Math.abs(audio.currentTime - targetSec);
      if (forceSeek || drift > 0.35) {
        try { audio.currentTime = targetSec; } catch {}
      }
    }

    applyOutputVolume(0.018);
    if (spPlaying) {
      if (audio.paused && audio.readyState >= 2) {
        ensureWebAudio();
        audio.play().catch(() => {});
      }
    } else {
      if (!audio.paused) audio.pause();
    }
  }

  audio.addEventListener('loadedmetadata', () => {
    if (active && !standaloneMode) syncAudioToSpotify(true);
  });
  audio.addEventListener('canplay', () => {
    if (active && !standaloneMode) syncAudioToSpotify(false);
  });
  audio.addEventListener('error', () => {
    // Ignore stale/empty-src errors triggered during track switching or cleanup
    const srcAttr = audio.getAttribute('src');
    if (!active || audioLoading || !srcAttr || !currentBlobUrl || srcAttr !== currentBlobUrl) {
      return;
    }
    const errCode = audio.error?.code;
    const errMsg = audio.error?.message || '';
    console.error('[SpotCensor] Audio error:', { errCode, errMsg, currentLoadedKey, currentMatch });
    // Evict potentially corrupt cached entry
    if (currentMatch?.ymTrackId) {
      idbDelete('audioCache', `fk_${currentMatch.ymTrackId}`).catch(() => {});
    }
    Spicetify.showNotification(`SpotCensor: ошибка аудио (код ${errCode || '?'}), возвращён звук Spotify`, true);
    deactivateReplacement(true);
  });

  function getMatchLoadKey(match) {
    if (!match || !match.matched) return null;
    return match.mode === 'local'
      ? `local:${match.audioKey}:${match.override?.updatedAt || 1}`
      : `fk:${match.ymTrackId}`;
  }

  function extractTrackFromItem(raw) {
    const item = raw?.contextTrack || raw;
    if (!item || !item.uri || !item.uri.startsWith('spotify:track:')) return null;
    const md = item.metadata || {};
    const artistsArr = [];
    if (Array.isArray(item.artists) && item.artists.length) {
      for (const a of item.artists) if (a?.name) artistsArr.push(a.name);
    } else {
      if (md.artist_name) artistsArr.push(md.artist_name);
      for (let i = 1; i <= 10; i++) if (md[`artist_name:${i}`]) artistsArr.push(md[`artist_name:${i}`]);
    }
    return {
      uri: item.uri,
      title: item.name || md.title || '',
      artists: artistsArr.join(', '),
      durationMs: Number(item.duration?.milliseconds || md.duration || 0),
    };
  }

  function getCurrentSpotifyTrack() {
    const item = Spicetify.Player.data?.item || Spicetify.Player.origin?._state?.item;
    const parsed = extractTrackFromItem(item);
    if (!parsed) return null;
    if (!parsed.durationMs) parsed.durationMs = Number(Spicetify.Player.getDuration() || 0);
    return parsed;
  }

  function getNextSpotifyTrack() {
    // If single-track repeat is on, the next track is already loaded
    try {
      if (Spicetify.Player.getRepeat() === 2) return null;
    } catch {}
    const lists = [
      Spicetify.Queue?.nextTracks,
      Spicetify.Player.origin?._state?.nextItems,
    ];
    for (const list of lists) {
      if (!Array.isArray(list)) continue;
      for (const entry of list) {
        if (entry?.provider === 'ad' || entry?.contextTrack?.metadata?.is_advertisement === 'true') continue;
        const parsed = extractTrackFromItem(entry);
        if (parsed && parsed.title) return parsed;
      }
    }
    return null;
  }

  // Strictly ONE next-track preload slot
  let preloaded = null; // { loadKey, blobUrl, uri }
  let preloadInFlightKey = null;
  let preloadTimer = null;
  let lastCheckedNextUri = null;
  const preloadWarmAudio = new Audio();
  preloadWarmAudio.preload = 'auto';

  function clearPreloaded(revoke = true) {
    if (preloaded) {
      if (revoke && preloaded.blobUrl) {
        const old = preloaded.blobUrl;
        setTimeout(() => {
          try { URL.revokeObjectURL(old); } catch {}
        }, 250);
      }
      preloaded = null;
    }
    preloadWarmAudio.pause();
    preloadWarmAudio.removeAttribute('src');
  }

  async function preloadNextTrackNow() {
    if (!enabled || !dbState.ready) return;
    const nextTrack = getNextSpotifyTrack();
    if (!nextTrack) {
      lastCheckedNextUri = null;
      return;
    }
    lastCheckedNextUri = nextTrack.uri;

    const nextMatch = resolveForSpotifyTrack(nextTrack);
    const nextKey = getMatchLoadKey(nextMatch);
    if (!nextKey || nextKey === currentLoadedKey) return;
    if (preloaded?.loadKey === nextKey || preloadInFlightKey === nextKey) return;

    // Evict previous preloaded track so at most 1 track is ever held ready
    clearPreloaded(true);
    preloadInFlightKey = nextKey;

    try {
      const { buffer, mime } = await loadMatchAudioBuffer(nextMatch);
      // Verify it's still the very next track after download completes
      const stillNext = getNextSpotifyTrack();
      if (!stillNext || stillNext.uri !== nextTrack.uri || currentLoadedKey === nextKey) return;

      const blobUrl = URL.createObjectURL(new Blob([buffer], { type: mime }));
      preloaded = { loadKey: nextKey, blobUrl, uri: nextTrack.uri };
      preloadWarmAudio.src = blobUrl;
      preloadWarmAudio.load();
      // Pre-measure loudness while preloading so next track starts at exact volume on ms 0!
      measureAndCacheLoudness(nextKey, buffer, mime).then(lufs => {
        if (currentLoadedKey === nextKey && active) {
          currentTrackLufs = lufs;
          applyOutputVolume(0.06);
        }
      }).catch(() => {});
      console.log(`[SpotCensor] Preloaded next track: ${nextTrack.artists} — ${nextTrack.title}`);
    } catch (err) {
      console.warn('[SpotCensor] Next-track preload skipped:', err?.message || err);
    } finally {
      if (preloadInFlightKey === nextKey) preloadInFlightKey = null;
    }
  }

  function schedulePreloadNext(delayMs = 500) {
    clearTimeout(preloadTimer);
    preloadTimer = setTimeout(() => {
      preloadNextTrackNow();
    }, delayMs);
  }

  async function fetchTrackInfoByUri(uri) {
    const cur = getCurrentSpotifyTrack();
    if (cur && cur.uri === uri) return cur;
    const id = uri.split(':').pop();
    try {
      const data = await Spicetify.CosmosAsync.get(`https://api.spotify.com/v1/tracks/${id}`);
      return {
        uri,
        title: data?.name || '',
        artists: (data?.artists || []).map(a => a.name).join(', '),
        durationMs: Number(data?.duration_ms || 0),
      };
    } catch {
      return { uri, title: uri, artists: '', durationMs: 0 };
    }
  }

  async function evaluateCurrentTrack(force = false) {
    const seq = ++checkSeq;
    const track = getCurrentSpotifyTrack();
    if (!track || !track.uri.startsWith('spotify:track:')) {
      currentTrack = null;
      currentMatch = null;
      deactivateReplacement(true);
      return;
    }

    const sameTrack = currentTrack && currentTrack.uri === track.uri;
    currentTrack = track;

    if (!enabled) {
      currentMatch = null;
      deactivateReplacement(true);
      return;
    }

    if ((!sameTrack || force) && !active) {
      const v = Number(PlaybackAPI.__volume ?? Spicetify.Player.getVolume());
      if (v > 0.001) {
        virtualMuted = false;
        rememberVolume(v);
      }
    }

    const match = resolveForSpotifyTrack(track);
    currentMatch = match;

    if (!match || !match.matched) {
      deactivateReplacement(true);
      schedulePreloadNext(600);
      return;
    }

    const loadKey = getMatchLoadKey(match);

    standaloneMode = false;
    active = true;
    setNativeVolumeSilently(0);
    applyOutputVolume(0.015);
    pushVirtualVolumeUI();
    applyNowPlayingBadge(match);

    if (currentLoadedKey === loadKey && audio.src) {
      syncAudioToSpotify(false);
      updateWidgetUI();
      schedulePreloadNext(600);
      return;
    }

    // Instant 0ms handoff if this track was preloaded!
    if (preloaded && preloaded.loadKey === loadKey && preloaded.blobUrl) {
      const readyUrl = preloaded.blobUrl;
      clearPreloaded(false); // keep blobUrl alive, transfer ownership to active player
      audioLoading = false;
      setAudioBlob(readyUrl, loadKey);
      syncAudioToSpotify(true);
      pushVirtualVolumeUI();
      updateWidgetUI();
      schedulePreloadNext(700);
      return;
    }

    audioLoading = true;
    audio.pause();
    updateWidgetUI();

    try {
      const { buffer, mime } = await loadMatchAudioBuffer(match);
      if (seq !== checkSeq) return; // track changed while downloading

      const nextUrl = URL.createObjectURL(new Blob([buffer], { type: mime }));
      audioLoading = false;
      setAudioBlob(nextUrl, loadKey);
      // Measure true LUFS asynchronously & ramp smoothly to exact loudness
      measureAndCacheLoudness(loadKey, buffer, mime).then(lufs => {
        if (currentLoadedKey === loadKey && active) {
          currentTrackLufs = lufs;
          applyOutputVolume(0.06);
        }
      }).catch(() => {});
      syncAudioToSpotify(true);
      pushVirtualVolumeUI();
      updateWidgetUI();
      schedulePreloadNext(700);
    } catch (err) {
      if (seq !== checkSeq) return;
      console.error('[SpotCensor] Failed loading audio:', err);
      Spicetify.showNotification(`SpotCensor: не удалось загрузить трек (${err.message})`, true);
      deactivateReplacement(true);
      schedulePreloadNext(800);
    }
  }

  async function playStandalone(match, trackInfo) {
    try { Spicetify.Player.pause(); } catch {}
    active = false;
    standaloneMode = true;
    currentMatch = match;
    audioLoading = true;
    updateWidgetUI();
    try {
      const { buffer, mime } = await loadMatchAudioBuffer(match);
      const standKey = getMatchLoadKey(match) || `stand_${Date.now()}`;
      const nextUrl = URL.createObjectURL(new Blob([buffer], { type: mime }));
      audioLoading = false;
      setAudioBlob(nextUrl, standKey);
      measureAndCacheLoudness(standKey, buffer, mime).then(lufs => {
        if (currentLoadedKey === standKey && standaloneMode) {
          currentTrackLufs = lufs;
          applyOutputVolume(0.06);
        }
      }).catch(() => {});
      audio.currentTime = 0;
      pushVirtualVolumeUI();
      ensureWebAudio();
      await audio.play();
      Spicetify.showNotification(`SpotCensor ▶ ${trackInfo.artists ? trackInfo.artists + ' — ' : ''}${trackInfo.title}`);
      updateWidgetUI();
    } catch (err) {
      audioLoading = false;
      standaloneMode = false;
      Spicetify.showNotification(`SpotCensor: ошибка (${err.message})`, true);
      updateWidgetUI();
    }
  }

  // ---------- Badge & Widgets ----------
  function removeNowPlayingBadge() {
    const old = document.getElementById('spotcensor-np-badge');
    if (old) old.remove();
  }

  function applyNowPlayingBadge(match) {
    removeNowPlayingBadge();
    if (!showBadge) return;
    const container =
      document.querySelector('[data-testid="context-item-info-title"]') ||
      document.querySelector('.main-trackInfo-name');
    if (!container) return;

    const badge = document.createElement('span');
    badge.id = 'spotcensor-np-badge';
    badge.className = 'sc-badge';
    badge.title = match.source === 'custom' ? 'SpotCensor: свой файл' : 'SpotCensor: без цензуры (FkCensorData)';
    badge.innerHTML = `<span class="sc-badge-dot"></span>${match.source === 'custom' ? 'CUSTOM' : 'UNCENSORED'}`;
    badge.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      if (currentTrack) openTrackModal(currentTrack);
    });
    container.appendChild(badge);
  }

  setInterval(() => {
    if (active && currentMatch) {
      if (showBadge && !document.getElementById('spotcensor-np-badge')) {
        applyNowPlayingBadge(currentMatch);
      } else if (!showBadge && document.getElementById('spotcensor-np-badge')) {
        removeNowPlayingBadge();
      }
      syncAudioToSpotify(false);
    }
  }, 300);

  const ICON_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor"><path d="M8 1L2 3.5v4.3c0 3.7 2.6 6.9 6 7.7 3.4-.8 6-4 6-7.7V3.5L8 1zm0 1.6l4.5 1.9v3.3c0 2.9-1.9 5.5-4.5 6.2-2.6-.7-4.5-3.3-4.5-6.2V4.5L8 2.6zm-.8 2.7L5.5 8.8h2l-.7 2.9 3.7-4.2h-2l.7-2.2H7.2z"/></svg>`;
  const SVG_PLAY = `<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor"><path d="M4 2.8v10.4a.6.6 0 0 0 .92.51l8.6-5.2a.6.6 0 0 0 0-1.02l-8.6-5.2A.6.6 0 0 0 4 2.8z"/></svg>`;
  const SVG_EDIT = `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11.3 2.5a1.5 1.5 0 0 1 2.1 2.1L5.6 12.4 2.5 13.5l1.1-3.1 7.7-7.9z"/></svg>`;
  const SVG_CLOSE = `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>`;
  const SVG_REFRESH = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.7M13.5 2.5v2.8h-2.8"/></svg>`;
  const SVG_DOWNLOAD = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5v7.5m0 0l-3-3m3 3l3-3M3 12.5h10"/></svg>`;

  const playbarWidget = new Spicetify.Playbar.Widget(
    'SpotCensor',
    ICON_SVG,
    () => (currentTrack ? openTrackModal(currentTrack) : openSettingsModal()),
    false,
    false
  );

  new Spicetify.Topbar.Button(
    'SpotCensor — настройки и база',
    ICON_SVG,
    () => openSettingsModal(),
    false
  );

  function updateWidgetUI() {
    const elNode = playbarWidget.element;
    if (!elNode) return;
    elNode.classList.remove('sc-widget-active', 'sc-widget-loading', 'sc-widget-error', 'sc-widget-off');

    if (!enabled) {
      elNode.classList.add('sc-widget-off');
      playbarWidget.label = 'SpotCensor: выключен';
    } else if (dbState.loading || audioLoading) {
      elNode.classList.add('sc-widget-loading');
      playbarWidget.label = audioLoading ? 'SpotCensor: загрузка трека без цензуры...' : 'SpotCensor: загрузка базы...';
    } else if (dbState.error && !dbState.ready) {
      elNode.classList.add('sc-widget-error');
      playbarWidget.label = `SpotCensor: ошибка базы (${dbState.error})`;
    } else if (active || standaloneMode) {
      elNode.classList.add('sc-widget-active');
      playbarWidget.label = `SpotCensor: БЕЗ ЦЕНЗУРЫ (${currentMatch?.source === 'custom' ? 'свой файл' : 'FkCensorData'})`;
    } else {
      playbarWidget.label = `SpotCensor: готов (${dbState.tracksList.length} треков в базе)`;
    }
  }

  new Spicetify.ContextMenu.Item(
    'SpotCensor: Подменить трек',
    async uris => {
      const uri = uris[0];
      if (!uri) return;
      const info = await fetchTrackInfoByUri(uri);
      openTrackModal(info);
    },
    uris => uris.length === 1 && uris[0]?.startsWith('spotify:track:'),
    ICON_SVG
  ).register();

  new Spicetify.ContextMenu.Item(
    'SpotCensor: В Blacklist',
    async uris => {
      const uri = uris[0];
      if (!uri) return;
      const info = await fetchTrackInfoByUri(uri);
      const added = toggleTrackInList('blacklist', info);
      Spicetify.showNotification(added ? `Добавлено в Blacklist: ${info.title}` : `Убрано из Blacklist: ${info.title}`);
      evaluateCurrentTrack(true);
    },
    uris => uris.length === 1 && uris[0]?.startsWith('spotify:track:') && lists.mode === 'blacklist',
    ICON_SVG
  ).register();

  new Spicetify.ContextMenu.Item(
    'SpotCensor: В Whitelist',
    async uris => {
      const uri = uris[0];
      if (!uri) return;
      const info = await fetchTrackInfoByUri(uri);
      const added = toggleTrackInList('whitelist', info);
      Spicetify.showNotification(added ? `Добавлено в Whitelist: ${info.title}` : `Убрано из Whitelist: ${info.title}`);
      evaluateCurrentTrack(true);
    },
    uris => uris.length === 1 && uris[0]?.startsWith('spotify:track:') && lists.mode === 'whitelist',
    ICON_SVG
  ).register();

  new Spicetify.ContextMenu.Item(
    'SpotCensor: Артиста в Blacklist / Whitelist',
    async uris => {
      const uri = uris[0];
      if (!uri) return;
      const id = uri.split(':').pop();
      try {
        const data = await Spicetify.CosmosAsync.get(`https://api.spotify.com/v1/artists/${id}`);
        const name = data?.name;
        if (!name) return;
        const targetList = lists.mode === 'whitelist' ? 'whitelist' : 'blacklist';
        const added = toggleArtistInList(targetList, name);
        const lbl = targetList === 'whitelist' ? 'Whitelist' : 'Blacklist';
        Spicetify.showNotification(added ? `Артист «${name}» добавлен в ${lbl}` : `Артист «${name}» убран из ${lbl}`);
        evaluateCurrentTrack(true);
      } catch {
        Spicetify.showNotification('Не удалось получить имя артиста', true);
      }
    },
    uris => uris.length === 1 && uris[0]?.startsWith('spotify:artist:'),
    ICON_SVG
  ).register();

  // ---------- 1-Second Hover Tooltip Engine ----------
  let hoverTipEl = null;
  let hoverTipTimer = null;

  function hideHoverTip() {
    clearTimeout(hoverTipTimer);
    hoverTipTimer = null;
    if (hoverTipEl) {
      hoverTipEl.classList.remove('visible');
    }
  }

  function showHoverTip(anchorEl, text) {
    if (!anchorEl || !document.body.contains(anchorEl)) return;
    if (!hoverTipEl) {
      hoverTipEl = document.createElement('div');
      hoverTipEl.className = 'sc-tooltip';
      document.body.appendChild(hoverTipEl);
    }
    hoverTipEl.textContent = text;
    hoverTipEl.classList.remove('visible');
    // Measure off-screen first
    hoverTipEl.style.left = '-9999px';
    hoverTipEl.style.top = '-9999px';
    const rect = anchorEl.getBoundingClientRect();
    const tipRect = hoverTipEl.getBoundingClientRect();
    let left = rect.left + rect.width / 2 - tipRect.width / 2;
    left = Math.max(10, Math.min(window.innerWidth - tipRect.width - 10, left));
    let top = rect.top - tipRect.height - 8;
    if (top < 10) top = rect.bottom + 8;
    hoverTipEl.style.left = `${Math.round(left)}px`;
    hoverTipEl.style.top = `${Math.round(top)}px`;
    requestAnimationFrame(() => hoverTipEl?.classList.add('visible'));
  }

  function withTip(node, text) {
    if (!node || !text) return node;
    node.addEventListener('mouseenter', () => {
      clearTimeout(hoverTipTimer);
      hoverTipTimer = setTimeout(() => showHoverTip(node, text), 1000);
    });
    node.addEventListener('mouseleave', hideHoverTip);
    node.addEventListener('mousedown', hideHoverTip);
    return node;
  }

  window.addEventListener('scroll', hideHoverTip, true);

  // ---------- UI Helpers & Modals ----------
  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'className') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k === 'html') node.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') {
        node.addEventListener(k.slice(2).toLowerCase(), v);
      } else if (v !== undefined && v !== null) {
        node.setAttribute(k, String(v));
      }
    }
    for (const c of children) {
      if (typeof c === 'string') node.appendChild(document.createTextNode(c));
      else if (c) node.appendChild(c);
    }
    return node;
  }

  function downloadBufferAsFile(buffer, mime, filename) {
    const blob = new Blob([buffer], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function openTrackModal(trackInfo) {
    hideHoverTip();
    const root = el('div', { className: 'sc-modal' });
    Spicetify.PopupModal.display({
      title: `SpotCensor — ${trackInfo.title || trackInfo.uri}`,
      content: root,
      isLarge: true,
    });

    let activeTab = 'search';

    function renderTrackModal() {
      hideHoverTip();
      root.innerHTML = '';

      const match = resolveForSpotifyTrack(trackInfo);
      const lf = match.listState || getListFilterState(trackInfo);
      const primaryArtist = splitArtists(trackInfo.artists)[0] || '';

      const statusPill = match.blockedBy === 'blacklist'
        ? el('span', { className: 'sc-pill red', text: match.blockedReason || 'В Blacklist' })
        : match.blockedBy === 'whitelist'
        ? el('span', { className: 'sc-pill gray', text: 'Нет в Whitelist' })
        : match.matched
        ? el('span', {
            className: 'sc-pill green',
            text:
              match.source === 'localdb'
                ? 'Моя база (локальный файл)'
                : match.source === 'custom'
                ? `Подменено вручную (${match.mode === 'local' ? 'свой файл' : 'FkCensorData'})`
                : `Автоподмена из FkCensorData (ID ${match.ymTrackId})`,
          })
        : el('span', { className: 'sc-pill yellow', text: 'Нет подмены — играет оригинал Spotify' });

      const headerCard = el('div', { className: 'sc-card' }, [
        el('div', { className: 'sc-row' }, [
          el('div', {}, [
            el('div', { style: 'font-weight:700;font-size:15px;', text: trackInfo.title || trackInfo.uri }),
            el('div', { className: 'sc-sub', text: trackInfo.artists || trackInfo.uri }),
          ]),
          statusPill,
        ]),
      ]);

      const actionsRow = el('div', { className: 'sc-row', style: 'justify-content:flex-start;' });

      if (match.matched) {
        actionsRow.appendChild(
          withTip(
            el('button', {
              className: 'sc-btn sc-btn-secondary',
              html: `${SVG_DOWNLOAD}<span>Скачать MP3</span>`,
              onClick: async e => {
                const btn = e.currentTarget;
                btn.disabled = true;
                btn.textContent = 'Загрузка...';
                try {
                  const { buffer, mime } = await loadMatchAudioBuffer(match, { rawOnly: true });
                  const safe = s => String(s || '').replace(/[<>:"/\\|?*]/g, '_').trim();
                  const fname = `${safe(trackInfo.artists || 'Track')} - ${safe(trackInfo.title || 'Audio')} [Uncensored].mp3`;
                  downloadBufferAsFile(buffer, mime, fname);
                  Spicetify.showNotification('Файл сохранён в Загрузки!');
                } catch (err) {
                  Spicetify.showNotification(`Ошибка: ${err.message}`, true);
                } finally {
                  btn.disabled = false;
                  btn.innerHTML = `${SVG_DOWNLOAD}<span>Скачать MP3</span>`;
                }
              },
            }),
            'Скачать файл без цензуры в папку Загрузки (можно добавить в Local Files для телефона).'
          )
        );
      }

      actionsRow.appendChild(
        withTip(
          el('button', {
            className: lf.inBlackTrack ? 'sc-btn sc-btn-danger' : 'sc-btn sc-btn-secondary',
            text: lf.inBlackTrack ? '✕ Убрать из Blacklist' : '⛔ В Blacklist',
            onClick: () => {
              const added = toggleTrackInList('blacklist', trackInfo);
              Spicetify.showNotification(added ? 'Трек добавлен в Blacklist' : 'Трек убран из Blacklist');
              evaluateCurrentTrack(true);
              renderTrackModal();
            },
          }),
          'В режиме Blacklist этот трек никогда не будет подменяться.'
        )
      );

      actionsRow.appendChild(
        withTip(
          el('button', {
            className: lf.inWhiteTrack ? 'sc-btn sc-btn-primary' : 'sc-btn sc-btn-secondary',
            text: lf.inWhiteTrack ? '✓ В Whitelist' : '★ В Whitelist',
            onClick: () => {
              const added = toggleTrackInList('whitelist', trackInfo);
              Spicetify.showNotification(added ? 'Трек добавлен в Whitelist' : 'Трек убран из Whitelist');
              evaluateCurrentTrack(true);
              renderTrackModal();
            },
          }),
          'В режиме Whitelist подменяются только добавленные треки и артисты.'
        )
      );

      if (primaryArtist) {
        const targetList = lists.mode === 'whitelist' ? 'whitelist' : 'blacklist';
        const inList = targetList === 'whitelist' ? !!lf.inWhiteArtist : !!lf.inBlackArtist;
        const lbl = targetList === 'whitelist' ? 'Whitelist' : 'Blacklist';
        actionsRow.appendChild(
          withTip(
            el('button', {
              className: inList ? (targetList === 'whitelist' ? 'sc-btn sc-btn-primary' : 'sc-btn sc-btn-danger') : 'sc-btn sc-btn-secondary',
              text: inList ? `✕ ${primaryArtist} (${lbl})` : `+ ${primaryArtist} в ${lbl}`,
              onClick: () => {
                const added = toggleArtistInList(targetList, primaryArtist);
                Spicetify.showNotification(added ? `Артист «${primaryArtist}» добавлен в ${lbl}` : `Артист «${primaryArtist}» убран из ${lbl}`);
                evaluateCurrentTrack(true);
                renderTrackModal();
              },
            }),
            `Добавить или убрать все треки артиста «${primaryArtist}» в ${lbl}.`
          )
        );
      }

      if (match.override || match.localId) {
        actionsRow.appendChild(
          el('button', {
            className: 'sc-btn sc-btn-danger',
            text: 'Сбросить подмену',
            onClick: async () => {
              if (match.localId) await removeFromLocalDb(match.localId);
              const prev = overrides[trackInfo.uri];
              if (prev?.audioKey) await idbDelete('customAudio', prev.audioKey).catch(() => {});
              delete overrides[trackInfo.uri];
              saveOverrides();
              Spicetify.showNotification('Подмена удалена');
              evaluateCurrentTrack(true);
              renderTrackModal();
            },
          })
        );
      }

      headerCard.appendChild(actionsRow);

      if (match.matched) {
        let currentOffset = Number(match.offsetMs || 0);
        const offsetLabel = el('span', { style: 'font-weight:700;min-width:74px;text-align:center;', text: `${currentOffset >= 0 ? '+' : ''}${currentOffset} мс` });

        const saveOffset = nextOffset => {
          currentOffset = nextOffset;
          offsetLabel.textContent = `${currentOffset >= 0 ? '+' : ''}${currentOffset} мс`;
          if (currentMatch && currentTrack?.uri === trackInfo.uri) {
            currentMatch.offsetMs = currentOffset;
            syncAudioToSpotify(true);
          }
          if (match.localId) {
            const loc = localDb.find(x => x.id === match.localId);
            if (loc) {
              loc.offsetMs = currentOffset;
              saveLocalDb();
              return;
            }
          }
          const prev = overrides[trackInfo.uri] || {};
          overrides[trackInfo.uri] = {
            ...prev,
            mode: prev.mode || 'fk',
            ymTrackId: prev.ymTrackId || match.ymTrackId,
            offsetMs: currentOffset,
            updatedAt: Date.now(),
          };
          saveOverrides();
        };

        headerCard.appendChild(
          withTip(
            el('div', { className: 'sc-row', style: 'border-top:1px solid rgba(255,255,255,0.08);padding-top:8px;' }, [
              el('span', { className: 'sc-sub', text: 'Сдвиг синхронизации:' }),
              el('div', { style: 'display:flex;align-items:center;gap:6px;' }, [
                el('button', { className: 'sc-btn sc-btn-secondary', text: '-200', onClick: () => saveOffset(currentOffset - 200) }),
                el('button', { className: 'sc-btn sc-btn-secondary', text: '-50', onClick: () => saveOffset(currentOffset - 50) }),
                offsetLabel,
                el('button', { className: 'sc-btn sc-btn-secondary', text: '+50', onClick: () => saveOffset(currentOffset + 50) }),
                el('button', { className: 'sc-btn sc-btn-secondary', text: '+200', onClick: () => saveOffset(currentOffset + 200) }),
                el('button', { className: 'sc-btn sc-btn-secondary', text: '0', onClick: () => saveOffset(0) }),
              ]),
            ]),
            'Если текст или начало трека чуть не совпадает с таймлайном Spotify — сдвинь на ±50 или ±200 мс.'
          )
        );
      }

      root.appendChild(headerCard);

      const tabSearchBtn = el('button', { className: `sc-tab${activeTab === 'search' ? ' active' : ''}`, text: `База FkCensor (${dbState.tracksList.length})` });
      const tabLocalBtn = el('button', { className: `sc-tab${activeTab === 'local' ? ' active' : ''}`, text: 'Свой аудиофайл (.mp3 / .flac)' });
      const tabBody = el('div', { className: 'sc-card' });

      function renderSearchTab() {
        activeTab = 'search';
        tabSearchBtn.classList.add('active');
        tabLocalBtn.classList.remove('active');
        tabBody.innerHTML = '';

        const defaultQuery = `${trackInfo.artists.split(',')[0] || ''} ${trackInfo.title || ''}`.trim();
        const searchInput = el('input', {
          className: 'sc-input',
          type: 'text',
          placeholder: 'Поиск по базе FkCensorData (артист или название)...',
          value: defaultQuery,
        });
        const resultsBox = el('div', { className: 'sc-results' });

        function runSearch(q) {
          const items = searchDatabase(q, 30);
          resultsBox.innerHTML = '';
          if (!items.length) {
            resultsBox.appendChild(el('div', { className: 'sc-sub', text: 'Ничего не найдено. Попробуй другой запрос или загрузи свой файл.' }));
            return;
          }
          for (const item of items) {
            const durText = item.durationMs ? Spicetify.Player.formatTime(item.durationMs) : '';
            resultsBox.appendChild(
              el('div', { className: 'sc-result-item' }, [
                el('div', { className: 'sc-result-meta' }, [
                  item.coverUrl ? el('img', { className: 'sc-result-cover', src: item.coverUrl }) : el('div', { className: 'sc-result-cover' }),
                  el('div', { style: 'min-width:0;flex:1;' }, [
                    el('div', { className: 'sc-truncate', style: 'font-weight:600;font-size:13px;', text: item.title || `Track #${item.id}` }),
                    el('div', { className: 'sc-truncate sc-sub', text: `${(item.artists || []).join(', ')}${durText ? ' • ' + durText : ''}` }),
                  ]),
                ]),
                el('button', {
                  className: 'sc-btn sc-btn-primary',
                  text: match.ymTrackId === item.id ? 'Выбран' : 'Выбрать',
                  onClick: () => {
                    overrides[trackInfo.uri] = {
                      ...(overrides[trackInfo.uri] || {}),
                      mode: 'fk',
                      ymTrackId: item.id,
                      offsetMs: Number(match.offsetMs || 0),
                      updatedAt: Date.now(),
                    };
                    saveOverrides();
                    Spicetify.showNotification(`Привязано: ${item.title}`);
                    evaluateCurrentTrack(true);
                    renderTrackModal();
                  },
                }),
              ])
            );
          }
        }

        searchInput.addEventListener('input', () => runSearch(searchInput.value));
        tabBody.appendChild(searchInput);
        tabBody.appendChild(resultsBox);
        runSearch(defaultQuery);
      }

      function renderLocalTab() {
        activeTab = 'local';
        tabLocalBtn.classList.add('active');
        tabSearchBtn.classList.remove('active');
        tabBody.innerHTML = '';

        const fileInput = el('input', {
          type: 'file',
          accept: 'audio/*,.mp3,.flac,.wav,.ogg,.m4a,.opus',
          className: 'sc-input',
        });
        const uploadBtn = el('button', {
          className: 'sc-btn sc-btn-primary',
          text: 'Сохранить и подменить аудио',
          onClick: async () => {
            const file = fileInput.files?.[0];
            if (!file) {
              Spicetify.showNotification('Выбери аудиофайл (.mp3 / .flac / .wav / .ogg)', true);
              return;
            }
            uploadBtn.disabled = true;
            uploadBtn.textContent = 'Сохранение...';
            try {
              await addFilesToLocalDb([file], {
                uri: trackInfo.uri,
                title: trackInfo.title,
                artists: trackInfo.artists,
                offsetMs: Number(match.offsetMs || 0),
              });
              Spicetify.showNotification(`Файл «${file.name}» добавлен в Мою базу и привязан к треку!`);
              evaluateCurrentTrack(true);
              renderTrackModal();
            } catch (err) {
              Spicetify.showNotification(`Ошибка сохранения: ${err.message}`, true);
            } finally {
              uploadBtn.disabled = false;
              uploadBtn.textContent = 'Сохранить и подменить аудио';
            }
          },
        });

        tabBody.appendChild(el('div', { className: 'sc-title-sm', text: 'Выбери свой аудиофайл без цензуры (хранится прямо в Spotify)' }));
        tabBody.appendChild(fileInput);
        tabBody.appendChild(el('div', { className: 'sc-row', style: 'justify-content:flex-end;' }, [uploadBtn]));
      }

      tabSearchBtn.addEventListener('click', renderSearchTab);
      tabLocalBtn.addEventListener('click', renderLocalTab);
      root.appendChild(el('div', { className: 'sc-tabs' }, [tabSearchBtn, tabLocalBtn]));
      root.appendChild(tabBody);
      if (activeTab === 'local') renderLocalTab();
      else renderSearchTab();
    }

    renderTrackModal();
  }

  let activeSettingsTab = 'main'; // 'main' | 'lists' | 'db'

  async function openSettingsModal(initialTab) {
    hideHoverTip();
    if (initialTab) activeSettingsTab = initialTab;
    const root = el('div', { className: 'sc-modal' });
    // Call PopupModal.display ONCE so clicking controls never collapses/closes the modal!
    Spicetify.PopupModal.display({
      title: 'SpotCensor',
      content: root,
      isLarge: true,
    });
    // Place version pill right next to the SpotCensor header title
    requestAnimationFrame(() => {
      const h1 = document.querySelector('.main-trackCreditsModal-header h1');
      if (h1 && !h1.querySelector('.sc-ver-pill')) {
        h1.appendChild(el('span', { className: 'sc-ver-pill', text: `v${VERSION}` }));
      }
    });

    async function renderSettingsModal() {
      hideHoverTip();
      const cachedKeys = await idbKeys('audioCache').catch(() => []);
      const blackTotal = Object.keys(lists.blacklist.tracks).length + Object.keys(lists.blacklist.artists).length;
      const whiteTotal = Object.keys(lists.whitelist.tracks).length + Object.keys(lists.whitelist.artists).length;

      root.innerHTML = '';

      const makeSwitch = (isOn, onToggle) =>
        el('button', {
          className: `sc-switch${isOn ? ' on' : ''}`,
          onClick: onToggle,
        });

      const statusBadge = dbState.ready
        ? el('span', { className: 'sc-pill green', text: `База • ${dbState.totalAudioCount} треков` })
        : dbState.loading
        ? el('span', { className: 'sc-pill yellow', text: 'Загрузка базы...' })
        : el('span', { className: 'sc-pill red', text: `Ошибка базы: ${dbState.error || 'нет сети'}` });

      const modeBadge = withTip(
        el('span', {
          className: lists.mode === 'whitelist' ? 'sc-pill green' : 'sc-pill gray',
          text: lists.mode === 'whitelist' ? `Whitelist (${whiteTotal})` : `Blacklist (${blackTotal})`,
        }),
        lists.mode === 'whitelist'
          ? 'Активен режим Whitelist: подменяются только выбранные треки и артисты.'
          : 'Активен режим Blacklist: подменяются все треки, кроме добавленных в Blacklist.'
      );

      const powerBlock = withTip(
        el('div', { style: 'display:flex;align-items:center;gap:8px;' }, [
          el('span', { className: 'sc-sub', style: 'font-weight:700;', text: enabled ? 'Включён' : 'Выключен' }),
          makeSwitch(enabled, () => {
            enabled = !enabled;
            localStorage.setItem(STORAGE_ENABLED_KEY, String(enabled));
            if (!enabled) deactivateReplacement(true);
            else evaluateCurrentTrack(true);
            renderSettingsModal();
          }),
        ]),
        'Полностью включить или выключить подмену треков.'
      );

      root.appendChild(
        el('div', { className: 'sc-row' }, [
          el('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;' }, [statusBadge, modeBadge]),
          powerBlock,
        ])
      );

      const tabsBar = el('div', { className: 'sc-tabs' });
      const contentBox = el('div', { style: 'display:flex;flex-direction:column;gap:12px;flex:1 1 auto;min-height:0;overflow-y:auto;' });

      const tabDefs = [
        { id: 'main', label: 'Главная' },
        { id: 'lists', label: `Blacklist / Whitelist` },
        { id: 'local', label: `Моя база (${localDb.length})` },
        { id: 'db', label: `FkCensor (${dbState.tracksList.length})` },
      ];
      const tabBtns = {};

      function renderTabBody() {
        hideHoverTip();
        for (const td of tabDefs) {
          tabBtns[td.id].classList.toggle('active', activeSettingsTab === td.id);
        }
        contentBox.innerHTML = '';

        if (activeSettingsTab === 'main') {
          // Card 1: Simplified Volume Control
          const normOn = normMode !== 'off';
          const levelTips = {
            quiet: 'Уровень как в Spotify «Тихо» — для спокойного прослушивания.',
            normal: 'Стандартный уровень Spotify «Обычно» — подходит большинству.',
            loud: 'Уровень как в Spotify «Громко» — делает подмены громче.',
          };
          const levelSeg = el(
            'div',
            { className: 'sc-seg' },
            ['quiet', 'normal', 'loud'].map(key =>
              withTip(
                el('button', {
                  className: `sc-seg-btn${normMode === key ? ' active' : ''}`,
                  text: NORM_PRESETS[key].label,
                  onClick: () => {
                    normMode = key;
                    lastNormPreset = key;
                    localStorage.setItem(STORAGE_NORM_MODE_KEY, normMode);
                    applyOutputVolume(0.02, true);
                    renderSettingsModal();
                  },
                }),
                levelTips[key]
              )
            )
          );

          const trimLabel = el('span', {
            style: 'font-weight:700;min-width:54px;text-align:right;font-size:13px;',
            text: `${gainTrimDb > 0 ? '+' : ''}${gainTrimDb.toFixed(1)} дБ`,
          });
          const resetTrimBtn = withTip(
            el('button', {
              className: 'sc-btn sc-btn-secondary',
              style: `padding:4px 10px;font-size:12px;${gainTrimDb === 0 ? 'opacity:0.35;' : ''}`,
              text: '0',
              onClick: () => {
                gainTrimDb = 0;
                localStorage.setItem(STORAGE_GAIN_TRIM_KEY, '0');
                trimSlider.value = '0';
                trimLabel.textContent = '0.0 дБ';
                resetTrimBtn.style.opacity = '0.35';
                applyOutputVolume(0.015, true);
              },
            }),
            'Сбросить ручную подстройку громкости в 0 дБ.'
          );
          const trimSlider = el('input', {
            type: 'range',
            min: '-12',
            max: '12',
            step: '0.5',
            value: String(gainTrimDb),
            className: 'sc-slider',
          });
          trimSlider.addEventListener('input', () => {
            gainTrimDb = Number(trimSlider.value);
            localStorage.setItem(STORAGE_GAIN_TRIM_KEY, String(gainTrimDb));
            trimLabel.textContent = `${gainTrimDb > 0 ? '+' : ''}${gainTrimDb.toFixed(1)} дБ`;
            resetTrimBtn.style.opacity = gainTrimDb === 0 ? '0.35' : '1';
            applyOutputVolume(0.015, true);
          });

          const volChildren = [
            withTip(
              el('div', { className: 'sc-setting-row' }, [
                el('div', { style: 'font-weight:700;font-size:13px;', text: 'Авто-громкость под Spotify' }),
                makeSwitch(normOn, () => {
                  normMode = normOn ? 'off' : (lastNormPreset || 'normal');
                  localStorage.setItem(STORAGE_NORM_MODE_KEY, normMode);
                  applyOutputVolume(0.02, true);
                  renderSettingsModal();
                }),
              ]),
              'Автоматически замеряет громкость каждого подменённого трека и выравнивает её под уровень обычных треков Spotify.'
            ),
          ];

          if (normOn) {
            volChildren.push(
              withTip(
                el('div', { className: 'sc-setting-row' }, [
                  el('span', { className: 'sc-sub', text: 'Уровень громкости:' }),
                  levelSeg,
                ]),
                'Выбери пресет, который стоит у тебя в настройках Spotify (по умолчанию «Норма»).'
              )
            );
          }

          volChildren.push(
            withTip(
              el('div', { className: 'sc-row', style: 'padding-top:4px;' }, [
                el('span', { className: 'sc-sub', text: 'Громкость подмен:' }),
                trimSlider,
                trimLabel,
                resetTrimBtn,
              ]),
              'Ручная подстройка громкости только для подменённых треков (от -12 до +12 дБ) — меняется сразу на лету.'
            )
          );

          contentBox.appendChild(el('div', { className: 'sc-card' }, volChildren));

          // Card 2: Compact General Settings
          const refreshBtn = withTip(
            el('button', {
              className: 'sc-btn sc-btn-secondary',
              html: dbState.loading ? '<span>Обновление...</span>' : `${SVG_REFRESH}<span>Обновить базу</span>`,
              disabled: dbState.loading ? 'true' : null,
              onClick: async () => {
                refreshBtn.disabled = true;
                refreshBtn.textContent = 'Обновление...';
                await refreshDatabase(true);
                if (!dbState.error) Spicetify.showNotification(`База обновлена: ${dbState.totalAudioCount} треков`);
                else Spicetify.showNotification(`Ошибка обновления: ${dbState.error}`, true);
                renderSettingsModal();
              },
            }),
            'Принудительно скачать свежий список треков из FkCensorData.'
          );

          const clearCacheBtn = withTip(
            el('button', {
              className: 'sc-btn sc-btn-secondary',
              text: `Очистить кэш (${cachedKeys.length})`,
              onClick: async () => {
                await idbClear('audioCache').catch(() => {});
                Spicetify.showNotification('Кэш аудио очищен');
                renderSettingsModal();
              },
            }),
            'Удалить сохранённые в памяти Spotify скачанные аудиофайлы (твои ручные подмены не трогает).'
          );

          const themeSeg = el(
            'div',
            { className: 'sc-seg' },
            Object.entries(UI_THEMES).map(([key, cfg]) =>
              withTip(
                el('button', {
                  className: `sc-seg-btn${uiTheme === key ? ' active' : ''}`,
                  text: cfg.label,
                  onClick: () => {
                    applyUiTheme(key);
                    renderSettingsModal();
                  },
                }),
                cfg.tip
              )
            )
          );

          const isPresetColor = ACCENT_SWATCHES.some(s => s.id === accentColor);
          const customSwatchBtn = withTip(
            el('button', {
              className: `sc-swatch${!isPresetColor && accentColor !== 'auto' ? ' active' : ''}`,
              style: !isPresetColor && accentColor !== 'auto' ? `background:${accentColor};` : '',
              text: !isPresetColor && accentColor !== 'auto' ? '' : '+',
              onClick: e => {
                e.stopPropagation();
                openCustomColorPopover(e.currentTarget, () => renderSettingsModal());
              },
            }),
            'Открыть палитру и выбрать любой свой цвет акцента.'
          );

          const swatchesWrap = el('div', { className: 'sc-swatches' }, [
            ...ACCENT_SWATCHES.map(sw =>
              withTip(
                el('button', {
                  className: `sc-swatch${sw.id === 'auto' ? ' sc-swatch-auto' : ''}${accentColor === sw.id ? ' active' : ''}`,
                  style: sw.color ? `background:${sw.color};` : '',
                  onClick: () => {
                    closeColorPopover();
                    applyAccentColor(sw.id, true);
                    renderSettingsModal();
                  },
                }),
                sw.id === 'auto' ? 'Цвет из активной темы (авто).' : `Акцент: ${sw.label}`
              )
            ),
            customSwatchBtn,
          ]);

          contentBox.appendChild(
            el('div', { className: 'sc-card' }, [
              withTip(
                el('div', { className: 'sc-setting-row' }, [
                  el('div', { style: 'font-weight:700;font-size:13px;', text: 'Тема оформления' }),
                  themeSeg,
                ]),
                'Выбери тему окна SpotCensor. «Авто» подстраивается под твою тему Spotify / Spicetify.'
              ),
              withTip(
                el('div', { className: 'sc-setting-row' }, [
                  el('span', { className: 'sc-sub', text: 'Цвет акцента:' }),
                  swatchesWrap,
                ]),
                'Мини-переключатель цвета кнопок, тумблеров и иконки щита.'
              ),
              withTip(
                el('div', { className: 'sc-setting-row' }, [
                  el('div', { style: 'font-weight:700;font-size:13px;', text: 'Автоподбор из базы' }),
                  makeSwitch(autoMatch, () => {
                    autoMatch = !autoMatch;
                    localStorage.setItem(STORAGE_AUTO_KEY, String(autoMatch));
                    evaluateCurrentTrack(true);
                    renderSettingsModal();
                  }),
                ]),
                'Автоматически искать и подменять треки из базы FkCensorData без ручной настройки.'
              ),
              withTip(
                el('div', { className: 'sc-setting-row' }, [
                  el('div', { style: 'font-weight:700;font-size:13px;', text: 'Бейдж UNCENSORED' }),
                  makeSwitch(showBadge, () => {
                    showBadge = !showBadge;
                    localStorage.setItem(STORAGE_BADGE_KEY, String(showBadge));
                    if (showBadge && active && currentMatch) applyNowPlayingBadge(currentMatch);
                    else removeNowPlayingBadge();
                    renderSettingsModal();
                  }),
                ]),
                'Показывать белую метку UNCENSORED рядом с названием трека.'
              ),
              el('div', { className: 'sc-row', style: 'justify-content:space-between;padding-top:4px;' }, [
                el('span', { className: 'sc-sub', text: `В моей базе: ${localDb.length} треков` }),
                el('div', { style: 'display:flex;gap:8px;' }, [refreshBtn, clearCacheBtn]),
              ]),
            ])
          );
        } else if (activeSettingsTab === 'lists') {
          const curListKey = lists.mode === 'whitelist' ? 'whitelist' : 'blacklist';
          const curList = lists[curListKey];
          const isWhite = curListKey === 'whitelist';
          const listLabel = isWhite ? 'Whitelist' : 'Blacklist';

          const modeSeg = el('div', { className: 'sc-seg' }, [
            withTip(
              el('button', {
                className: `sc-seg-btn${!isWhite ? ' active-danger' : ''}`,
                text: `⛔ Blacklist (${blackTotal})`,
                onClick: () => {
                  lists.mode = 'blacklist';
                  saveLists();
                  evaluateCurrentTrack(true);
                  renderSettingsModal();
                },
              }),
              'Подменяются ВСЕ совпавшие треки, КРОМЕ тех, что добавлены в Blacklist.'
            ),
            withTip(
              el('button', {
                className: `sc-seg-btn${isWhite ? ' active' : ''}`,
                text: `★ Whitelist (${whiteTotal})`,
                onClick: () => {
                  lists.mode = 'whitelist';
                  saveLists();
                  evaluateCurrentTrack(true);
                  renderSettingsModal();
                },
              }),
              'Подменяются ТОЛЬКО треки и артисты из Whitelist (плюс твои локальные файлы).'
            ),
          ]);

          const quickAddRow = el('div', { className: 'sc-row', style: 'justify-content:flex-start;' });
          if (currentTrack) {
            const curInList = isTrackInList(curListKey, currentTrack.uri);
            quickAddRow.appendChild(
              withTip(
                el('button', {
                  className: 'sc-btn sc-btn-secondary',
                  text: curInList ? `✕ Убрать трек из ${listLabel}` : `+ Текущий трек в ${listLabel}`,
                  onClick: () => {
                    toggleTrackInList(curListKey, currentTrack);
                    evaluateCurrentTrack(true);
                    renderSettingsModal();
                  },
                }),
                `Быстро добавить или убрать текущий трек («${currentTrack.title}») в ${listLabel}.`
              )
            );
            const curArt = splitArtists(currentTrack.artists)[0];
            if (curArt) {
              const artInList = !!curList.artists[normalizeArtist(curArt)];
              quickAddRow.appendChild(
                withTip(
                  el('button', {
                    className: 'sc-btn sc-btn-secondary',
                    text: artInList ? `✕ ${curArt} (${listLabel})` : `+ ${curArt} в ${listLabel}`,
                    onClick: () => {
                      toggleArtistInList(curListKey, curArt);
                      evaluateCurrentTrack(true);
                      renderSettingsModal();
                    },
                  }),
                  `Добавить или убрать все треки артиста «${curArt}» в ${listLabel}.`
                )
              );
            }
          }

          const artistInput = el('input', {
            className: 'sc-input',
            style: 'flex:1;',
            placeholder: `Имя артиста в ${listLabel} (например: ЛСП)...`,
          });
          const addArtistAction = () => {
            const val = artistInput.value.trim();
            if (!val) return;
            const k = normalizeArtist(val);
            if (!curList.artists[k]) {
              curList.artists[k] = { name: val, addedAt: Date.now() };
              saveLists();
              evaluateCurrentTrack(true);
              Spicetify.showNotification(`Артист «${val}» добавлен в ${listLabel}`);
            }
            renderSettingsModal();
          };
          artistInput.addEventListener('keydown', e => {
            if (e.key === 'Enter') addArtistAction();
          });

          contentBox.appendChild(
            el('div', { className: 'sc-card' }, [
              el('div', { className: 'sc-row' }, [
                el('div', { className: 'sc-title-sm', text: 'Режим фильтра' }),
                modeSeg,
              ]),
              quickAddRow.childNodes.length ? quickAddRow : null,
              el('div', { className: 'sc-row' }, [
                artistInput,
                el('button', { className: 'sc-btn sc-btn-primary', text: 'Добавить', onClick: addArtistAction }),
              ]),
            ])
          );

          const artistEntries = Object.entries(curList.artists);
          const trackEntries = Object.entries(curList.tracks);
          const listCard = el('div', { className: 'sc-card sc-card-fill' });

          const listHeader = el('div', { className: 'sc-row' }, [
            el('div', {
              className: 'sc-title-sm',
              text: `${listLabel}: артистов ${artistEntries.length} • треков ${trackEntries.length}`,
            }),
          ]);
          if (artistEntries.length || trackEntries.length) {
            listHeader.appendChild(
              withTip(
                el('button', {
                  className: 'sc-btn sc-btn-danger',
                  style: 'padding:4px 10px;font-size:12px;',
                  text: 'Очистить',
                  onClick: () => {
                    lists[curListKey] = { tracks: {}, artists: {} };
                    saveLists();
                    evaluateCurrentTrack(true);
                    renderSettingsModal();
                  },
                }),
                `Удалить все записи из ${listLabel}.`
              )
            );
          }
          listCard.appendChild(listHeader);

          if (!artistEntries.length && !trackEntries.length) {
            listCard.appendChild(
              el('div', {
                className: 'sc-sub',
                text: `${listLabel} пуст. Добавь артиста выше или через ПКМ по треку/артисту в Spotify.`,
              })
            );
          } else {
            if (artistEntries.length) {
              const tagsWrap = el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;' });
              for (const [key, info] of artistEntries) {
                tagsWrap.appendChild(
                  el('span', { className: 'sc-tag' }, [
                    `🎤 ${info.name || key}`,
                    el('button', {
                      text: '✕',
                      title: 'Удалить',
                      onClick: () => {
                        delete curList.artists[key];
                        saveLists();
                        evaluateCurrentTrack(true);
                        renderSettingsModal();
                      },
                    }),
                  ])
                );
              }
              listCard.appendChild(tagsWrap);
            }

            if (trackEntries.length) {
              const tracksBox = el('div', { className: 'sc-results sc-results-fill' });
              for (const [uri, info] of trackEntries) {
                tracksBox.appendChild(
                  el('div', { className: 'sc-result-item' }, [
                    el('div', { style: 'min-width:0;flex:1;' }, [
                      el('div', { className: 'sc-truncate', style: 'font-weight:600;font-size:13px;', text: info.title || uri }),
                      info.artists ? el('div', { className: 'sc-truncate sc-sub', text: info.artists }) : null,
                    ]),
                    el('button', {
                      className: 'sc-btn sc-btn-danger sc-icon-btn',
                      html: SVG_CLOSE,
                      onClick: () => {
                        delete curList.tracks[uri];
                        saveLists();
                        evaluateCurrentTrack(true);
                        renderSettingsModal();
                      },
                    }),
                  ])
                );
              }
              listCard.appendChild(tracksBox);
            }
          }
          contentBox.appendChild(listCard);
        } else if (activeSettingsTab === 'local') {
          let localSearchQuery = '';
          let editingId = null;

          const totalBytes = localDb.reduce((acc, x) => acc + Number(x.size || 0), 0);
          const hiddenMultiInput = el('input', {
            type: 'file',
            accept: 'audio/*,.mp3,.flac,.wav,.ogg,.m4a,.opus',
            multiple: 'true',
            style: 'display:none;',
          });
          const hiddenCurrentInput = el('input', {
            type: 'file',
            accept: 'audio/*,.mp3,.flac,.wav,.ogg,.m4a,.opus',
            style: 'display:none;',
          });
          const hiddenImportInput = el('input', {
            type: 'file',
            accept: '.json,application/json',
            style: 'display:none;',
          });

          const handleFilesUpload = async (fileList, bindInfo = null) => {
            if (!fileList || !fileList.length) return;
            try {
              const cnt = await addFilesToLocalDb(fileList, bindInfo);
              Spicetify.showNotification(`Добавлено в Мою базу: ${cnt}`);
              evaluateCurrentTrack(true);
              renderSettingsModal();
            } catch (err) {
              Spicetify.showNotification(`Ошибка добавления: ${err.message}`, true);
            }
          };

          hiddenMultiInput.addEventListener('change', () => {
            handleFilesUpload(hiddenMultiInput.files, null);
            hiddenMultiInput.value = '';
          });
          hiddenCurrentInput.addEventListener('change', () => {
            if (currentTrack && hiddenCurrentInput.files?.length) {
              handleFilesUpload([hiddenCurrentInput.files[0]], currentTrack);
            }
            hiddenCurrentInput.value = '';
          });
          hiddenImportInput.addEventListener('change', async () => {
            const f = hiddenImportInput.files?.[0];
            hiddenImportInput.value = '';
            if (!f) return;
            try {
              const cnt = await importLocalDbBundle(f);
              Spicetify.showNotification(`Импортировано треков: ${cnt}`);
              evaluateCurrentTrack(true);
              renderSettingsModal();
            } catch (err) {
              Spicetify.showNotification(`Ошибка импорта: ${err.message}`, true);
            }
          });

          const dropzone = withTip(
            el('div', { className: 'sc-dropzone' }, [
              el('div', { style: 'font-weight:700;font-size:13px;', text: 'Перетащи сюда .mp3 / .flac / .m4a (можно пачкой) или кликни' }),
              el('div', { className: 'sc-sub', text: 'ID3-теги и «Артист - Название» определятся сами • приоритет выше FkCensorData' }),
            ]),
            'Добавленные треки хранятся локально в Spotify и автоматически подменяют совпавшие треки (приоритет выше общей базы).'
          );
          dropzone.addEventListener('click', () => hiddenMultiInput.click());
          dropzone.addEventListener('dragover', e => {
            e.preventDefault();
            dropzone.classList.add('dragover');
          });
          dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
          dropzone.addEventListener('drop', e => {
            e.preventDefault();
            dropzone.classList.remove('dragover');
            if (e.dataTransfer?.files?.length) {
              handleFilesUpload(e.dataTransfer.files, null);
            }
          });

          const topActions = el('div', { className: 'sc-row', style: 'justify-content:space-between;' }, [
            el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
              currentTrack
                ? withTip(
                    el('button', {
                      className: 'sc-btn sc-btn-primary',
                      text: '+ Подменить текущий трек',
                      onClick: () => hiddenCurrentInput.click(),
                    }),
                    `Выбрать аудиофайл и сразу привязать его к текущему треку («${currentTrack.title}»).`
                  )
                : null,
              withTip(
                el('button', {
                  className: 'sc-btn sc-btn-secondary',
                  text: 'Экспорт',
                  onClick: () => exportLocalDbBundle(),
                }),
                'Сохранить всю твою локальную базу одним .json файлом (для бэкапа или чтобы скинуть другу).'
              ),
              withTip(
                el('button', {
                  className: 'sc-btn sc-btn-secondary',
                  text: 'Импорт',
                  onClick: () => hiddenImportInput.click(),
                }),
                'Загрузить .json файл локальной базы от друга или из бэкапа.'
              ),
            ]),
            el('span', {
              className: 'sc-sub',
              text: `${localDb.length} шт.${totalBytes ? ' • ' + formatBytesMB(totalBytes) : ''}`,
            }),
          ]);

          contentBox.appendChild(
            el('div', { className: 'sc-card' }, [
              hiddenMultiInput,
              hiddenCurrentInput,
              hiddenImportInput,
              dropzone,
              topActions,
            ])
          );

          const listCard = el('div', { className: 'sc-card sc-card-fill' });
          const localSearchInput = el('input', {
            className: 'sc-input',
            placeholder: 'Поиск по моей базе...',
          });
          const localListBox = el('div', { className: 'sc-results sc-results-fill' });

          const renderLocalList = () => {
            localListBox.innerHTML = '';
            const q = normalizeBase(localSearchQuery, false);
            const filtered = q
              ? localDb.filter(it => normalizeBase(`${(it.artists || []).join(' ')} ${it.title} ${it.filename}`, false).includes(q))
              : localDb;

            if (!filtered.length) {
              localListBox.appendChild(
                el('div', {
                  className: 'sc-sub',
                  text: localDb.length ? 'Ничего не найдено.' : 'Моя база пока пуста — перетащи сюда MP3/FLAC файлы выше.',
                })
              );
              return;
            }

            for (const item of filtered) {
              if (editingId === item.id) {
                const artIn = el('input', { className: 'sc-input', style: 'flex:1;', placeholder: 'Артист', value: (item.artists || []).join(', ') });
                const titIn = el('input', { className: 'sc-input', style: 'flex:1;', placeholder: 'Название трека', value: item.title || '' });
                const saveEdit = () => {
                  item.artists = splitArtists(artIn.value);
                  item.title = titIn.value.trim() || item.title;
                  saveLocalDb();
                  editingId = null;
                  evaluateCurrentTrack(true);
                  renderLocalList();
                };
                artIn.addEventListener('keydown', e => { if (e.key === 'Enter') saveEdit(); });
                titIn.addEventListener('keydown', e => { if (e.key === 'Enter') saveEdit(); });

                localListBox.appendChild(
                  el('div', { className: 'sc-result-item', style: 'flex-direction:column;align-items:stretch;gap:6px;' }, [
                    el('div', { className: 'sc-row' }, [artIn, titIn]),
                    el('div', { className: 'sc-row', style: 'justify-content:flex-end;' }, [
                      el('button', { className: 'sc-btn sc-btn-secondary', style: 'padding:4px 10px;font-size:12px;', text: 'Отмена', onClick: () => { editingId = null; renderLocalList(); } }),
                      el('button', { className: 'sc-btn sc-btn-primary', style: 'padding:4px 10px;font-size:12px;', text: 'Сохранить', onClick: saveEdit }),
                    ]),
                  ])
                );
                continue;
              }

              const extLbl = (item.filename?.split('.').pop() || 'audio').toUpperCase();
              const subParts = [(item.artists || []).join(', ') || 'Без артиста', extLbl];
              if (item.size) subParts.push(formatBytesMB(item.size));
              if (item.uri) subParts.push('привязан к треку');

              localListBox.appendChild(
                el('div', { className: 'sc-result-item' }, [
                  el('div', { style: 'min-width:0;flex:1;' }, [
                    el('div', { className: 'sc-truncate', style: 'font-weight:600;font-size:13px;', text: item.title || item.filename }),
                    el('div', { className: 'sc-truncate sc-sub', text: subParts.join(' • ') }),
                  ]),
                  el('div', { style: 'display:flex;gap:6px;flex-shrink:0;' }, [
                    withTip(
                      el('button', {
                        className: 'sc-btn sc-btn-secondary sc-icon-btn',
                        html: SVG_PLAY,
                        onClick: () => {
                          playStandalone(
                            { matched: true, mode: 'local', source: 'localdb', audioKey: item.audioKey },
                            { title: item.title, artists: (item.artists || []).join(', ') }
                          );
                        },
                      }),
                      'Прослушать этот локальный файл.'
                    ),
                    withTip(
                      el('button', {
                        className: 'sc-btn sc-btn-secondary sc-icon-btn',
                        html: SVG_EDIT,
                        onClick: () => {
                          editingId = item.id;
                          renderLocalList();
                        },
                      }),
                      'Изменить артиста и название для автоподбора.'
                    ),
                    withTip(
                      el('button', {
                        className: 'sc-btn sc-btn-danger sc-icon-btn',
                        html: SVG_CLOSE,
                        onClick: async () => {
                          await removeFromLocalDb(item.id);
                          evaluateCurrentTrack(true);
                          renderSettingsModal();
                        },
                      }),
                      'Удалить трек из локальной базы.'
                    ),
                  ]),
                ])
              );
            }
          };

          localSearchInput.addEventListener('input', () => {
            localSearchQuery = localSearchInput.value;
            renderLocalList();
          });
          listCard.appendChild(localSearchInput);
          listCard.appendChild(localListBox);
          contentBox.appendChild(listCard);
          renderLocalList();
        } else if (activeSettingsTab === 'db') {
          const quickCard = el('div', { className: 'sc-card sc-card-fill' }, [
            el('div', { className: 'sc-title-sm', text: 'Поиск по базе FkCensorData' }),
          ]);
          const qInput = el('input', {
            className: 'sc-input',
            placeholder: 'Напиши артиста или трек (например: ЛСП, GONE.Fludd, 104)...',
          });
          const qList = el('div', { className: 'sc-results sc-results-fill' });

          const renderQuick = q => {
            const items = searchDatabase(q, 60);
            qList.innerHTML = '';
            if (!items.length) {
              qList.appendChild(el('div', { className: 'sc-sub', text: 'Ничего не найдено.' }));
              return;
            }
            for (const item of items) {
              qList.appendChild(
                el('div', { className: 'sc-result-item' }, [
                  el('div', { className: 'sc-result-meta' }, [
                    item.coverUrl ? el('img', { className: 'sc-result-cover', src: item.coverUrl }) : el('div', { className: 'sc-result-cover' }),
                    el('div', { style: 'min-width:0;flex:1;' }, [
                      el('div', { className: 'sc-truncate', style: 'font-weight:600;font-size:13px;', text: item.title }),
                      el('div', { className: 'sc-truncate sc-sub', text: (item.artists || []).join(', ') }),
                    ]),
                  ]),
                  el('button', {
                    className: 'sc-btn sc-btn-secondary',
                    html: `${SVG_PLAY}<span>Тест</span>`,
                    onClick: () => {
                      playStandalone(
                        { mode: 'fk', ymTrackId: item.id, remoteAudioUrl: item.audioUrl, source: 'fkcensor' },
                        { title: item.title, artists: (item.artists || []).join(', ') }
                      );
                    },
                  }),
                ])
              );
            }
          };

          qInput.addEventListener('input', () => renderQuick(qInput.value));
          quickCard.appendChild(qInput);
          quickCard.appendChild(qList);
          contentBox.appendChild(quickCard);
          renderQuick('');
        }
      }

      for (const td of tabDefs) {
        const btn = el('button', {
          className: `sc-tab${activeSettingsTab === td.id ? ' active' : ''}`,
          text: td.label,
          onClick: () => {
            activeSettingsTab = td.id;
            renderTabBody();
          },
        });
        tabBtns[td.id] = btn;
        tabsBar.appendChild(btn);
      }

      root.appendChild(tabsBar);
      root.appendChild(contentBox);
      renderTabBody();
    }

    renderSettingsModal();
  }

  // ---------- Event Hooks ----------
  Spicetify.Player.addEventListener('songchange', () => evaluateCurrentTrack(false));

  Spicetify.Player.addEventListener('onplaypause', () => {
    if (standaloneMode && Spicetify.Player.isPlaying()) {
      deactivateReplacement(false);
      evaluateCurrentTrack(false);
      return;
    }
    if (active) syncAudioToSpotify(false);
  });

  Spicetify.Player.addEventListener('onprogress', () => {
    if (active) syncAudioToSpotify(false);
  });

  // Watch for queue/shuffle changes mid-track so we always preload the actual next track (strictly 1)
  setInterval(() => {
    if (!enabled || !dbState.ready) return;
    const next = getNextSpotifyTrack();
    if (next && next.uri !== lastCheckedNextUri) {
      schedulePreloadNext(300);
    }
  }, 3000);

  // Periodic background DB refresh
  setInterval(() => refreshDatabase(true), DB_TTL_MS);

  // Boot!
  console.log(`[SpotCensor] v${VERSION} standalone initialized (zero-server mode).`);
  updateWidgetUI();
  refreshDatabase(false);
})();
