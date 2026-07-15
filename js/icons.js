const ICONS = {
  home: '<path d="M3.5 10.5 12 3.7l8.5 6.8"/><path d="M5.5 9.5v10h13v-10"/><path d="M9.5 19.5v-6h5v6"/>',
  receipt: '<path d="M6 3.5h12v17l-2.4-1.5-2.4 1.5-2.4-1.5-2.4 1.5L6 19z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  chart: '<path d="M5 20V10M12 20V4M19 20v-7"/><path d="M3 20.5h18"/>',
  settings: '<path d="M4 6h7M15 6h5M4 12h3M11 12h9M4 18h9M17 18h3"/><circle cx="13" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="15" cy="18" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
  chevronLeft: '<path d="m14.5 5-7 7 7 7"/>',
  chevronRight: '<path d="m9.5 5 7 7-7 7"/>',
  arrowUp: '<path d="m6 10 6-6 6 6M12 4v16"/>',
  arrowDown: '<path d="m6 14 6 6 6-6M12 20V4"/>',
  edit: '<path d="M4 20h4l11-11-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M9 3.5h6L16 7H8zM7 7l1 13h8l1-13M10 11v5M14 11v5"/>',
  eye: '<path d="M2.8 12s3.3-5.5 9.2-5.5 9.2 5.5 9.2 5.5-3.3 5.5-9.2 5.5S2.8 12 2.8 12Z"/><circle cx="12" cy="12" r="2.4"/>',
  eyeOff: '<path d="M4 4l16 16M9.3 6.9A9.7 9.7 0 0 1 12 6.5c5.9 0 9.2 5.5 9.2 5.5a14 14 0 0 1-2.2 2.8M6.1 8.1A14.7 14.7 0 0 0 2.8 12s3.3 5.5 9.2 5.5a9.7 9.7 0 0 0 2.7-.4"/>',
  transfer: '<path d="M4 8h13M14 5l3 3-3 3M20 16H7M10 13l-3 3 3 3"/>',
  cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 9h.01M18 15h.01"/>',
  bank: '<path d="m3 9 9-5 9 5M5 10h14M6 10v8M10 10v8M14 10v8M18 10v8M4 19h16M3 21h18"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 9h18M7 15h4"/>',
  contactless: '<rect x="4" y="4" width="10" height="16" rx="2"/><path d="M16 8c1 .8 1.5 2 1.5 4S17 15.2 16 16M19 6c1.4 1.5 2 3.5 2 6s-.6 4.5-2 6"/>',
  wallet: '<path d="M4 6.5h14a2 2 0 0 1 2 2V18H5a2 2 0 0 1-2-2V6.5A2.5 2.5 0 0 1 5.5 4H17"/><path d="M15 11h6v4h-6a2 2 0 1 1 0-4Z"/>',
  food: '<path d="M7 3v7M4.5 3v4.5A2.5 2.5 0 0 0 7 10v11M9.5 3v4.5A2.5 2.5 0 0 1 7 10M16 3v18M16 3c3 1.5 4 4.5 4 7h-4"/>',
  transport: '<rect x="5" y="3" width="14" height="15" rx="3"/><path d="M5 10h14M8 7h8M8 18l-2 3M16 18l2 3"/><circle cx="9" cy="14" r="1"/><circle cx="15" cy="14" r="1"/>',
  shopping: '<path d="M5 8h14l-1 12H6z"/><path d="M9 9V7a3 3 0 0 1 6 0v2"/>',
  social: '<path d="M4 5.5h11a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H9l-4 3v-3H4a3 3 0 0 1-3-3v-4a3 3 0 0 1 3-3Z"/><path d="M18 9.5h1a3 3 0 0 1 3 3v2a3 3 0 0 1-3 3v2l-3-2"/>',
  health: '<path d="M12 20S4 15.5 4 9a4.2 4.2 0 0 1 8-1.8A4.2 4.2 0 0 1 20 9c0 6.5-8 11-8 11Z"/><path d="M8 12h2l1-2 2 4 1-2h2"/>',
  book: '<path d="M4 5.5A3.5 3.5 0 0 1 7.5 2H11v17H7.5A3.5 3.5 0 0 0 4 22zM20 5.5A3.5 3.5 0 0 0 16.5 2H13v17h3.5A3.5 3.5 0 0 1 20 22z"/>',
  leisure: '<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z"/>',
  travel: '<rect x="5" y="7" width="14" height="14" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M9 11v6M15 11v6M5 14h14"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M3 12h18M10 12v2h4v-2"/>',
  gift: '<rect x="3" y="9" width="18" height="12" rx="1"/><path d="M12 9v12M2 9h20V6H2zM12 6H8.5a2 2 0 1 1 0-4C11 2 12 6 12 6ZM12 6h3.5a2 2 0 1 0 0-4C13 2 12 6 12 6Z"/>',
  refund: '<path d="M4 8v5h5M5 12a8 8 0 1 0 2-6"/><path d="M4 13 9 8"/>',
  trend: '<path d="m4 17 5-6 4 3 7-8M15 6h5v5"/>',
  language: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  theme: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
  category: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z"/><circle cx="17" cy="17" r="3"/>',
  budget: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="m12 10 4 4M6 18h12"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M9 4v16"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  sparkles: '<path d="m12 3 1.4 4.1L17.5 8.5l-4.1 1.4L12 14l-1.4-4.1-4.1-1.4 4.1-1.4zM19 14l.8 2.2L22 17l-2.2.8L19 20l-.8-2.2L16 17l2.2-.8zM5 14l.7 1.8 1.8.7-1.8.7L5 19l-.7-1.8-1.8-.7 1.8-.7z"/>',
  device: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 18h4"/>',
  reset: '<path d="M4 8v5h5M5 12a8 8 0 1 0 2-6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  alert: '<path d="M12 3 2.8 20h18.4zM12 9v5M12 17h.01"/>',
};

const CATEGORY_ICONS = {
  "餐": "food", "車": "transport", "購": "shopping", "家": "home", "聚": "social",
  "健": "health", "學": "book", "樂": "leisure", "遊": "travel", "其": "more",
  "薪": "briefcase", "兼": "briefcase", "禮": "gift", "退": "refund", "投": "trend",
};

const ACCOUNT_ICONS = {
  cash: "cash", bank: "bank", creditCard: "card", octopus: "contactless", wallet: "wallet", custom: "wallet",
};

const escapeText = (value) => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#039;");

export function icon(name, className = "ui-icon") {
  const body = ICONS[name] || ICONS.more;
  return `<svg class="${escapeText(className)}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}

export function categoryPictogram(category, className = "pictogram") {
  const key = CATEGORY_ICONS[category?.icon];
  if (key) return icon(key, className);
  return `<span class="icon-fallback" aria-hidden="true">${escapeText(String(category?.icon || "其").slice(0, 2))}</span>`;
}

export function accountPictogram(account, className = "pictogram") {
  const key = ACCOUNT_ICONS[account?.type];
  if (key && account?.type !== "custom") return icon(key, className);
  return `<span class="icon-fallback" aria-hidden="true">${escapeText(String(account?.icon || "A").slice(0, 2))}</span>`;
}

export function paperIllustration(kind = "receipt", className = "paper-illustration") {
  const badge = kind === "wallet" ? "wallet" : kind === "budget" ? "budget" : kind === "chart" ? "chart" : kind === "search" ? "search" : kind === "alert" ? "alert" : kind === "device" ? "device" : kind === "language" ? "language" : "check";
  return `<div class="${escapeText(className)}" aria-hidden="true">
    <svg class="paper-scene" viewBox="0 0 160 116" focusable="false">
      <circle class="paper-halo" cx="80" cy="56" r="48"/>
      <path class="paper-back" d="M44 23h67a8 8 0 0 1 8 8v63l-8-5-8 5-8-5-8 5-8-5-8 5-8-5-8 5V31a8 8 0 0 1 8-8Z" transform="rotate(7 80 58)"/>
      <path class="paper-front" d="M41 15h68a8 8 0 0 1 8 8v67l-8-5-8 5-8-5-8 5-8-5-8 5-8-5-8 5V23a8 8 0 0 1 8-8Z"/>
      <path class="paper-line" d="M55 37h48M55 49h32M55 61h42"/>
      <path class="paper-fold" d="M92 15v17h25"/>
    </svg>
    <span class="paper-badge">${icon(badge, "paper-badge-icon")}</span>
  </div>`;
}
