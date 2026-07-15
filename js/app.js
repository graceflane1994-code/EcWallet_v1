import {
  accountBalance,
  budgetStatus,
  buildInsight,
  calculateBalances,
  categoryTotals,
  filterTransactions,
  makeBackup,
  monthKey,
  monthlyTrend,
  roundMoney,
  sortByOrder,
  sumByType,
  todayISO,
  transactionsToCSV,
  uid,
  validAmount,
  validateBackup,
} from "./core.js";
import { LedgerDB, accountDisplayName, categoryDisplayName } from "./db.js";
import { createTranslator, resolveInitialLanguage } from "./i18n.js";
import { accountPictogram, categoryPictogram, icon, paperIllustration } from "./icons.js";

const STORAGE = {
  language: "heung-gei-language",
  theme: "heung-gei-theme",
  colorScheme: "heung-gei-color-scheme",
  cjkFont: "heung-gei-cjk-font",
  latinFont: "heung-gei-latin-font",
  onboarded: "heung-gei-onboarded",
  demo: "heung-gei-demo-mode",
};

const savedCjkFont = localStorage.getItem(STORAGE.cjkFont);
const savedLatinFont = localStorage.getItem(STORAGE.latinFont);
const savedColorScheme = localStorage.getItem(STORAGE.colorScheme);

const state = {
  route: ["overview", "records", "stats", "settings"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "overview",
  language: localStorage.getItem(STORAGE.language) || resolveInitialLanguage(),
  theme: localStorage.getItem(STORAGE.theme) || "system",
  colorScheme: ["harbor", "violet", "terracotta"].includes(savedColorScheme) ? savedColorScheme : "harbor",
  cjkFont: ["system", "sans", "serif"].includes(savedCjkFont) ? savedCjkFont : "system",
  latinFont: ["system", "rounded", "serif"].includes(savedLatinFont) ? savedLatinFont : "system",
  demoMode: localStorage.getItem(STORAGE.demo) === "true",
  data: { accounts: [], categories: [], transactions: [], budgets: [] },
  filters: { keyword: "", start: "", end: "", type: "all", categoryId: "all", accountId: "all" },
  filtersOpen: false,
  statsMonth: monthKey(),
  installPrompt: null,
  modalDraft: null,
  modalMode: null,
  pendingImport: null,
  onboardingStep: 0,
  onboardingChoice: "fresh",
};

let db;
let t = createTranslator(state.language);
let lastFocused = null;
let toastTimer = null;

const elements = {
  app: document.querySelector("#app"),
  view: document.querySelector("#view"),
  main: document.querySelector("#app-main"),
  nav: document.querySelector("#bottom-nav"),
  fab: document.querySelector("#fab"),
  fabLabel: document.querySelector("#fab-label"),
  quickAdd: document.querySelector("#quick-add-top"),
  brand: document.querySelector("#brand-name"),
  demoBadge: document.querySelector("#demo-badge"),
  modal: document.querySelector("#modal-layer"),
  toast: document.querySelector("#toast-region"),
  offline: document.querySelector("#offline-banner"),
  importFile: document.querySelector("#import-file"),
};

const esc = (value) => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#039;");

const safeColor = (value) => /^#[0-9a-f]{6}$/i.test(String(value)) ? value : "#63706B";

function formatMoney(value, { sign = false } = {}) {
  const amount = Number(value) || 0;
  const formatter = new Intl.NumberFormat(state.language === "en" ? "en-HK" : "zh-HK", {
    style: "currency",
    currency: "HKD",
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
    signDisplay: sign ? "exceptZero" : "auto",
  });
  return formatter.format(amount);
}

function formatDate(value, options = { month: "short", day: "numeric", weekday: "short" }) {
  return new Intl.DateTimeFormat(state.language === "en" ? "en-HK" : "zh-HK", options)
    .format(new Date(`${value}T12:00:00`));
}

function formatMonth(value) {
  return new Intl.DateTimeFormat(state.language === "en" ? "en-HK" : "zh-HK", { year: "numeric", month: "long" })
    .format(new Date(`${value}-01T12:00:00`));
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return t("greetingMorning");
  if (hour < 18) return t("greetingAfternoon");
  return t("greetingEvening");
}

function lookupMaps() {
  return {
    accounts: Object.fromEntries(state.data.accounts.map((item) => [item.id, item])),
    categories: Object.fromEntries(state.data.categories.map((item) => [item.id, item])),
  };
}

function getAccountName(id) {
  return accountDisplayName(state.data.accounts.find((item) => item.id === id), state.language) || t("unknownAccount");
}

function getCategoryName(id) {
  return categoryDisplayName(state.data.categories.find((item) => item.id === id), state.language) || t("unknownCategory");
}

function activeAccounts() {
  return sortByOrder(state.data.accounts.filter((item) => item.active));
}

function activeCategories(type = "expense") {
  return sortByOrder(state.data.categories.filter((item) => item.active && item.type === type));
}

async function loadData() {
  state.data = await db.snapshot();
  state.data.accounts = sortByOrder(state.data.accounts);
  state.data.categories = sortByOrder(state.data.categories);
  state.data.transactions.sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt)));
}

function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  document.documentElement.lang = state.language;
  document.documentElement.dataset.cjkFont = state.cjkFont;
  document.documentElement.dataset.latinFont = state.latinFont;
  const dark = state.theme === "dark" || (state.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.colorScheme = state.colorScheme;
  document.documentElement.dataset.colorMode = dark ? "dark" : "light";
  const themeColors = {
    harbor: { light: "#F5F2EC", dark: "#101715" },
    violet: { light: "#F6F3FA", dark: "#151421" },
    terracotta: { light: "#FCF2E7", dark: "#211713" },
  };
  const themeColor = themeColors[state.colorScheme][dark ? "dark" : "light"];
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    meta.content = themeColor;
  });
}

function setRoute(route, { focus = true } = {}) {
  if (!["overview", "records", "stats", "settings"].includes(route)) return;
  state.route = route;
  history.replaceState(null, "", `#${route}`);
  renderApp();
  scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  if (focus) elements.main.focus({ preventScroll: true });
}

function renderChrome() {
  elements.brand.textContent = t("appName");
  elements.fabLabel.textContent = t("addRecord");
  elements.fab.setAttribute("aria-label", t("addRecord"));
  elements.quickAdd.setAttribute("aria-label", t("addRecord"));
  elements.demoBadge.textContent = t("demoBadge");
  elements.demoBadge.hidden = !state.demoMode;
  elements.nav.setAttribute("aria-label", state.language === "en" ? "Main navigation" : "主要導覽");
  const navLabels = {
    overview: t("navOverview"), records: t("navRecords"), stats: t("navStats"), settings: t("navSettings"),
  };
  elements.nav.querySelectorAll("button[data-route]").forEach((button) => {
    const active = button.dataset.route === state.route;
    button.toggleAttribute("aria-current", active);
    if (active) button.setAttribute("aria-current", "page");
    button.querySelector("[data-nav-label]").textContent = navLabels[button.dataset.route];
    button.setAttribute("aria-label", navLabels[button.dataset.route]);
  });
}

function accountCard(account, balances) {
  return `
    <article class="account-card">
      <div class="account-heading">
        <span class="account-icon account-card-icon" style="background:${safeColor(account.color)}">${accountPictogram(account)}</span>
        <strong>${esc(accountDisplayName(account, state.language))}</strong>
      </div>
      <span class="label">${t("accountBalance")}</span>
      <span class="money-lg">${formatMoney(balances[account.id])}</span>
    </article>`;
}

function budgetCard(budget, spent, category = null) {
  const status = budgetStatus(budget, spent);
  const categoryName = category ? categoryDisplayName(category, state.language) : "";
  const message = category
    ? t("categoryBudgetMessage", { category: categoryName, percent: status.percent })
    : t("monthBudgetMessage", { percent: status.percent });
  const remainingLabel = status.remaining >= 0 ? t("remaining") : t("overBy");
  return `
    <article class="budget-card">
      <p class="budget-message">${esc(message)}</p>
      <div class="progress-track" role="progressbar" aria-label="${esc(message)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(status.percent, 100)}">
        <div class="progress-fill ${status.percent > 100 ? "over" : ""}" style="--progress:${Math.min(status.percent, 100)}%"></div>
      </div>
      <div class="budget-numbers">
        <span>${t("used")} ${formatMoney(status.used)}</span>
        <span>${remainingLabel} ${formatMoney(Math.abs(status.remaining))}</span>
      </div>
    </article>`;
}

function transactionRow(transaction) {
  const maps = lookupMaps();
  const category = maps.categories[transaction.categoryId];
  const isTransfer = transaction.type === "transfer";
  const title = isTransfer ? t("transfer") : getCategoryName(transaction.categoryId);
  const accountText = isTransfer
    ? t("transferLabel", { from: getAccountName(transaction.fromAccountId), to: getAccountName(transaction.toAccountId) })
    : getAccountName(transaction.accountId);
  const color = isTransfer ? "var(--transfer)" : safeColor(category?.color);
  const sign = transaction.type === "expense" ? "−" : transaction.type === "income" ? "+" : "";
  return `
    <button class="transaction-row" type="button" data-action="record-detail" data-id="${esc(transaction.id)}" aria-label="${esc(`${title}, ${formatMoney(transaction.amount)}`)}">
      <span class="transaction-main">
        <span class="category-icon" style="background:${color}">${isTransfer ? icon("transfer", "pictogram") : categoryPictogram(category)}</span>
        <span class="transaction-copy">
          <strong>${esc(transaction.note || title)}</strong>
          <span class="transaction-meta">${esc(accountText)} · ${esc(formatDate(transaction.date, { month: "short", day: "numeric" }))}</span>
        </span>
      </span>
      <span class="transaction-amount ${esc(transaction.type)}-text">${sign}${formatMoney(transaction.amount)}</span>
    </button>`;
}

function emptyState(message, action = "", actionLabel = "", kind = "receipt") {
  return `<div class="empty-state">
    ${paperIllustration(kind, "empty-illustration")}
    <p>${esc(message)}</p>
    ${action ? `<button class="text-button" type="button" data-action="${esc(action)}">${esc(actionLabel)}</button>` : ""}
  </div>`;
}

function renderOverview() {
  const currentMonth = monthKey();
  const today = todayISO();
  const expenses = sumByType(state.data.transactions, "expense", currentMonth);
  const income = sumByType(state.data.transactions, "income", currentMonth);
  const todayExpense = state.data.transactions
    .filter((item) => item.type === "expense" && item.date === today)
    .reduce((sum, item) => sum + Number(item.amount), 0);
  const balances = calculateBalances(state.data.accounts, state.data.transactions);
  const accounts = activeAccounts();
  const totalBalance = accounts.reduce((sum, account) => sum + balances[account.id], 0);
  const totalBudget = state.data.budgets.find((item) => item.categoryId === null && item.enabled);
  const categoryBudgets = state.data.budgets.filter((item) => item.categoryId && item.enabled).slice(0, 2);
  const categorySpending = Object.fromEntries(categoryTotals(state.data.transactions, currentMonth, state.data.categories).map((item) => [item.categoryId, item.amount]));
  const recent = state.data.transactions.slice(0, 5);
  return `
    <div class="page-header">
      <p class="eyebrow">${greeting()}</p>
      <h1>${t("overviewTitle")}</h1>
    </div>
    <section class="summary-card" aria-label="${t("today")}">
      <div class="summary-primary">
        <span class="label">${t("today")} · ${t("expense")}</span>
        <strong class="money-xl expense-text">${formatMoney(todayExpense)}</strong>
      </div>
      <div class="summary-grid">
        <div class="metric"><span class="label">${t("monthExpense")}</span><span class="money expense-text">${formatMoney(expenses)}</span></div>
        <div class="metric"><span class="label">${t("monthIncome")}</span><span class="money income-text">${formatMoney(income)}</span></div>
      </div>
    </section>
    <section class="section" aria-labelledby="accounts-heading">
      <div class="section-heading">
        <div><h2 id="accounts-heading">${t("accounts")}</h2><span class="muted">${t("totalBalance")} ${formatMoney(totalBalance)}</span></div>
        <button class="text-button" type="button" data-action="manage-accounts">${t("manage")}</button>
      </div>
      ${accounts.length ? `<div class="account-scroll">${accounts.map((account) => accountCard(account, balances)).join("")}</div>` : emptyState(t("noAccounts"), "manage-accounts", t("addAccount"), "wallet")}
    </section>
    <section class="section" aria-labelledby="budgets-heading">
      <div class="section-heading"><h2 id="budgets-heading">${t("budgets")}</h2><button class="text-button" type="button" data-action="manage-budgets">${t("manage")}</button></div>
      <div class="budget-stack">
        ${totalBudget ? budgetCard(totalBudget, expenses) : emptyState(t("noBudget"), "manage-budgets", t("setBudget"), "budget")}
        ${categoryBudgets.map((budget) => budgetCard(budget, categorySpending[budget.categoryId] || 0, state.data.categories.find((item) => item.id === budget.categoryId))).join("")}
      </div>
    </section>
    <section class="section" aria-labelledby="recent-heading">
      <div class="section-heading"><h2 id="recent-heading">${t("recent")}</h2>${recent.length ? `<button class="text-button" type="button" data-action="show-records">${t("seeAll")}</button>` : ""}</div>
      ${recent.length ? `<div class="transaction-list">${recent.map(transactionRow).join("")}</div>` : emptyState(t("noRecent"), "open-add", t("addRecord"))}
    </section>`;
}

function enrichForSearch(transaction) {
  return {
    ...transaction,
    searchCategory: getCategoryName(transaction.categoryId),
    searchAccount: getAccountName(transaction.accountId || transaction.fromAccountId),
    searchToAccount: transaction.toAccountId ? getAccountName(transaction.toAccountId) : "",
  };
}

function selectOptions(items, selected, labelFn, allLabel) {
  const first = allLabel ? `<option value="all">${esc(allLabel)}</option>` : "";
  return first + items.map((item) => `<option value="${esc(item.id)}" ${item.id === selected ? "selected" : ""}>${esc(labelFn(item))}</option>`).join("");
}

function renderRecords() {
  const filtered = filterTransactions(state.data.transactions.map(enrichForSearch), state.filters);
  const groups = filtered.reduce((map, item) => {
    if (!map.has(item.date)) map.set(item.date, []);
    map.get(item.date).push(item);
    return map;
  }, new Map());
  const categories = sortByOrder(state.data.categories);
  const accounts = sortByOrder(state.data.accounts);
  return `
    <div class="page-header"><h1>${t("recordsTitle")}</h1><p>${t("transactionCount", { count: filtered.length })}</p></div>
    <section class="filter-bar" aria-label="${t("filters")}">
      <div class="search-row">
        <input id="record-search" class="search-input" type="search" autocomplete="off" placeholder="${esc(t("search"))}" aria-label="${esc(t("search"))}" value="${esc(state.filters.keyword)}" />
        <button class="filter-toggle" type="button" data-action="toggle-filters" aria-expanded="${state.filtersOpen}" aria-controls="filter-panel">${t("filters")}</button>
      </div>
      <div id="filter-panel" class="filter-panel" ${state.filtersOpen ? "" : "hidden"}>
        <label class="field"><span>${t("dateFrom")}</span><input type="date" data-filter="start" value="${esc(state.filters.start)}" /></label>
        <label class="field"><span>${t("dateTo")}</span><input type="date" data-filter="end" value="${esc(state.filters.end)}" /></label>
        <label class="field"><span>${t("allTypes")}</span><select data-filter="type">
          <option value="all">${t("allTypes")}</option>
          <option value="expense" ${state.filters.type === "expense" ? "selected" : ""}>${t("expense")}</option>
          <option value="income" ${state.filters.type === "income" ? "selected" : ""}>${t("income")}</option>
          <option value="transfer" ${state.filters.type === "transfer" ? "selected" : ""}>${t("transfer")}</option>
        </select></label>
        <label class="field"><span>${t("category")}</span><select data-filter="categoryId">${selectOptions(categories, state.filters.categoryId, (item) => categoryDisplayName(item, state.language), t("allCategories"))}</select></label>
        <label class="field"><span>${t("accounts")}</span><select data-filter="accountId">${selectOptions(accounts, state.filters.accountId, (item) => accountDisplayName(item, state.language), t("allAccounts"))}</select></label>
        <div class="filter-actions"><button class="text-button" type="button" data-action="clear-filters">${t("clearFilters")}</button></div>
      </div>
    </section>
    <section aria-label="${t("recordsTitle")}">
      ${filtered.length ? [...groups.entries()].map(([date, items]) => `
        <div class="date-group"><h2 class="date-group-title">${esc(formatDate(date))}</h2><div class="transaction-list">${items.map(transactionRow).join("")}</div></div>`).join("") : emptyState(t("noResults"), "clear-filters", t("clearFilters"), "search")}
    </section>`;
}

function renderStats() {
  const totals = categoryTotals(state.data.transactions, state.statsMonth, state.data.categories);
  const expense = sumByType(state.data.transactions, "expense", state.statsMonth);
  const income = sumByType(state.data.transactions, "income", state.statsMonth);
  const maxCategory = totals[0]?.amount || 1;
  const trend = monthlyTrend(state.data.transactions, state.statsMonth, 6);
  const maxTrend = Math.max(1, ...trend.flatMap((item) => [item.expense, item.income]));
  const insight = buildInsight(state.data.transactions, state.data.categories, state.statsMonth);
  const insightText = insight.kind === "topCategory"
    ? t("topCategoryInsight", { category: categoryDisplayName(insight.category, state.language) || t("unknownCategory"), percent: insight.percent, amount: formatMoney(insight.amount) })
    : t("noStats");
  return `
    <div class="page-header"><h1>${t("statsTitle")}</h1><p>${t("monthExpense")} ${formatMoney(expense)} · ${t("monthIncome")} ${formatMoney(income)}</p></div>
    <div class="month-switcher">
      <button class="icon-button" type="button" data-action="month-shift" data-shift="-1" aria-label="${t("previousMonth")}">${icon("chevronLeft")}</button>
      <strong>${esc(formatMonth(state.statsMonth))}</strong>
      <button class="icon-button" type="button" data-action="month-shift" data-shift="1" aria-label="${t("nextMonth")}">${icon("chevronRight")}</button>
    </div>
    <section class="chart-card" aria-labelledby="distribution-heading">
      <h2 id="distribution-heading">${t("categoryDistribution")}</h2>
      ${totals.length ? totals.map((item) => `
        <div class="distribution-row">
          <div class="distribution-label"><span class="distribution-dot" style="background:${safeColor(item.category?.color)}"></span><span>${esc(categoryDisplayName(item.category, state.language) || t("unknownCategory"))}</span></div>
          <div class="distribution-bar"><span style="--width:${Math.round((item.amount / maxCategory) * 100)}%;--bar:${safeColor(item.category?.color)}"></span></div>
          <span class="distribution-value">${formatMoney(item.amount)}</span>
        </div>`).join("") : emptyState(t("noStats"), "", "", "chart")}
    </section>
    <section class="chart-card" aria-labelledby="trend-heading">
      <h2 id="trend-heading">${t("monthlyTrend")}</h2>
      <div class="trend-chart" role="img" aria-label="${esc(t("monthlyTrend"))}">
        ${trend.map((item) => `<div class="trend-column">
          <div class="trend-bars"><span class="trend-bar expense" style="--height:${Math.max(2, (item.expense / maxTrend) * 100)}%" title="${t("expense")} ${formatMoney(item.expense)}"></span><span class="trend-bar income" style="--height:${Math.max(2, (item.income / maxTrend) * 100)}%" title="${t("income")} ${formatMoney(item.income)}"></span></div>
          <label>${esc(formatDate(`${item.month}-01`, { month: "short" }))}</label>
        </div>`).join("")}
      </div>
      <div class="trend-legend"><span>${t("expense")}</span><span>${t("income")}</span></div>
    </section>
    <section class="insight-card" aria-labelledby="insight-heading"><h2 id="insight-heading">${t("insight")}</h2><p>${esc(insightText)}</p></section>`;
}

function renderSettings() {
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const installCopy = state.installPrompt ? t("installHint") : isIOS ? t("iosInstallHint") : t("offlineReady");
  const lead = (name, content) => `<div class="setting-main"><span class="setting-icon" aria-hidden="true">${icon(name)}</span><div class="setting-copy">${content}</div></div>`;
  const chevron = `<span class="chevron" aria-hidden="true">${icon("chevronRight")}</span>`;
  return `
    <div class="page-header"><h1>${t("settingsTitle")}</h1><p>${t("privacyNote")}</p></div>
    <section class="settings-group"><h2>${t("appearance")}</h2><div class="setting-card">
      <div class="setting-row">${lead("language", `<strong>${t("language")}</strong>`)}<select class="setting-select" data-setting="language" aria-label="${t("language")}"><option value="zh-HK" ${state.language === "zh-HK" ? "selected" : ""}>繁體中文</option><option value="en" ${state.language === "en" ? "selected" : ""}>English</option></select></div>
      ${state.language === "zh-HK" ? `<div class="setting-row">${lead("language", `<strong>${t("chineseFont")}</strong><p>${t("chineseFontHint")}</p>`)}<select class="setting-select" data-setting="cjk-font" aria-label="${t("chineseFont")}"><option value="system" ${state.cjkFont === "system" ? "selected" : ""}>${t("fontSystem")}</option><option value="sans" ${state.cjkFont === "sans" ? "selected" : ""}>${t("fontSans")}</option><option value="serif" ${state.cjkFont === "serif" ? "selected" : ""}>${t("fontSerif")}</option></select></div>` : ""}
      ${state.language === "en" ? `<div class="setting-row">${lead("language", `<strong>${t("englishFont")}</strong><p>${t("englishFontHint")}</p>`)}<select class="setting-select" data-setting="latin-font" aria-label="${t("englishFont")}"><option value="system" ${state.latinFont === "system" ? "selected" : ""}>${t("fontSystemSans")}</option><option value="rounded" ${state.latinFont === "rounded" ? "selected" : ""}>${t("fontRounded")}</option><option value="serif" ${state.latinFont === "serif" ? "selected" : ""}>${t("fontClassicSerif")}</option></select></div>` : ""}
      <div class="setting-row">${lead("theme", `<strong>${t("theme")}</strong>`)}<select class="setting-select" data-setting="theme" aria-label="${t("theme")}"><option value="system" ${state.theme === "system" ? "selected" : ""}>${t("themeSystem")}</option><option value="light" ${state.theme === "light" ? "selected" : ""}>${t("themeLight")}</option><option value="dark" ${state.theme === "dark" ? "selected" : ""}>${t("themeDark")}</option></select></div>
      <div class="setting-row">${lead("theme", `<strong>${t("colorScheme")}</strong><p>${t("colorSchemeHint")}</p>`)}<select class="setting-select" data-setting="color-scheme" aria-label="${t("colorScheme")}"><option value="harbor" ${state.colorScheme === "harbor" ? "selected" : ""}>${t("colorSchemeHarbor")}</option><option value="violet" ${state.colorScheme === "violet" ? "selected" : ""}>${t("colorSchemeViolet")}</option><option value="terracotta" ${state.colorScheme === "terracotta" ? "selected" : ""}>${t("colorSchemeTerracotta")}</option></select></div>
    </div></section>
    <section class="settings-group"><h2>${t("onboardingResetSection")}</h2><div class="setting-card">
      <button class="setting-row" type="button" data-action="restart-onboarding">${lead("reset", `<strong>${t("restartOnboarding")}</strong><p>${t("restartOnboardingHint")}</p>`)}${chevron}</button>
    </div></section>
    <section class="settings-group"><h2>${t("manage")}</h2><div class="setting-card">
      <button class="setting-row" type="button" data-action="manage-accounts">${lead("wallet", `<strong>${t("manageAccounts")}</strong><p>${t("itemCount", { count: state.data.accounts.length })}</p>`)}${chevron}</button>
      <button class="setting-row" type="button" data-action="manage-categories">${lead("category", `<strong>${t("manageCategories")}</strong><p>${t("itemCount", { count: state.data.categories.length })}</p>`)}${chevron}</button>
      <button class="setting-row" type="button" data-action="manage-budgets">${lead("budget", `<strong>${t("manageBudgets")}</strong><p>${t("itemCount", { count: state.data.budgets.length })}</p>`)}${chevron}</button>
    </div></section>
    <section class="settings-group"><h2>${t("data")}</h2><div class="setting-card">
      <button class="setting-row" type="button" data-action="export-json">${lead("download", `<strong>${t("exportBackup")}</strong><p>${t("privacyNote")}</p>`)}${chevron}</button>
      <button class="setting-row" type="button" data-action="export-csv">${lead("table", `<strong>${t("exportCSV")}</strong>`)}${chevron}</button>
      <button class="setting-row" type="button" data-action="import-json">${lead("upload", `<strong>${t("importBackup")}</strong><p>${t("importReplaceHint")}</p>`)}${chevron}</button>
    </div></section>
    <section class="settings-group"><h2>${t("sampleMode")}</h2><div class="setting-card">
      <button class="setting-row" type="button" data-action="toggle-demo">${lead("sparkles", `<strong>${state.demoMode ? t("leaveSample") : t("enterSample")}</strong><p>${t("sampleModeHint")}</p>`)}${chevron}</button>
    </div></section>
    <section class="settings-group"><h2>${t("installApp")}</h2><div class="setting-card">
      <div class="setting-row">${lead("device", `<strong>${t("offlineReady")}</strong><p>${esc(installCopy)}</p>`)}${state.installPrompt ? `<button class="primary-button" type="button" data-action="install-app">${t("install")}</button>` : `<span class="pill">PWA</span>`}</div>
    </div></section>
    ${!state.demoMode ? `<section class="settings-group"><h2>${t("resetSection")}</h2><div class="setting-card"><button class="setting-row" type="button" data-action="reset-app">${lead("reset", `<strong class="expense-text">${t("resetApp")}</strong><p>${t("resetBody")}</p>`)}${chevron}</button></div></section>` : ""}
    <section class="settings-group"><h2>${t("about")}</h2><div class="setting-card"><div class="setting-row">${lead("info", `<strong>${t("appName")}</strong><p>${t("appTagline")}</p>`)}<span class="setting-value">${t("version")}</span></div></div></section>`;
}

function renderApp() {
  t = createTranslator(state.language);
  applyTheme();
  renderChrome();
  const renderers = { overview: renderOverview, records: renderRecords, stats: renderStats, settings: renderSettings };
  elements.view.innerHTML = renderers[state.route]();
  elements.app.setAttribute("aria-busy", "false");
}

function showToast(message) {
  clearTimeout(toastTimer);
  elements.toast.innerHTML = `<div class="toast" role="status">${esc(message)}</div>`;
  toastTimer = setTimeout(() => { elements.toast.innerHTML = ""; }, 2800);
}

function showSheet({ title, body, footer = "", compact = false, closeable = true }) {
  if (!elements.modal.innerHTML) lastFocused = document.activeElement;
  elements.modal.innerHTML = `
    <div class="modal-backdrop" ${closeable ? 'data-action="close-modal"' : ""}></div>
    <section class="sheet ${compact ? "compact" : ""}" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <div class="sheet-handle" aria-hidden="true"></div>
      <header class="sheet-header">
        <span></span><h2 id="sheet-title">${esc(title)}</h2>
        ${closeable ? `<button class="icon-button" type="button" data-action="close-modal" aria-label="${t("close")}">${icon("close")}</button>` : "<span></span>"}
      </header>
      <div class="sheet-body">${body}</div>
      ${footer ? `<footer class="sheet-footer">${footer}</footer>` : ""}
    </section>`;
  document.body.style.overflow = "hidden";
  requestAnimationFrame(() => elements.modal.querySelector("input:not([type=hidden]), select, button")?.focus({ preventScroll: true }));
}

function closeModal({ restoreFocus = true } = {}) {
  elements.modal.innerHTML = "";
  document.body.style.overflow = "";
  state.modalDraft = null;
  state.modalMode = null;
  if (restoreFocus && lastFocused instanceof HTMLElement) lastFocused.focus({ preventScroll: true });
  lastFocused = null;
}

function modalFooter(cancelAction = "close-modal", saveLabel = t("save")) {
  return `<button class="secondary-button" type="button" data-action="${cancelAction}">${t("cancel")}</button><button class="primary-button" type="submit" form="modal-form">${saveLabel}</button>`;
}

function formAccountList(selectedId) {
  const active = activeAccounts();
  const selected = state.data.accounts.find((item) => item.id === selectedId);
  if (selected && !active.some((item) => item.id === selected.id)) active.push(selected);
  return sortByOrder(active);
}

function formCategoryList(type, selectedId) {
  const active = activeCategories(type);
  const selected = state.data.categories.find((item) => item.id === selectedId);
  if (selected && !active.some((item) => item.id === selected.id)) active.push(selected);
  return sortByOrder(active);
}

function transactionDraftFrom(source = null, duplicate = false) {
  const accounts = activeAccounts();
  const type = source?.type || "expense";
  const categories = activeCategories(type === "transfer" ? "expense" : type);
  return {
    ...(source || {}),
    id: duplicate || !source ? null : source.id,
    type,
    amount: source?.amount ?? "",
    categoryId: source?.categoryId || categories[0]?.id || "",
    accountId: source?.accountId || accounts[0]?.id || "",
    fromAccountId: source?.fromAccountId || accounts[0]?.id || "",
    toAccountId: source?.toAccountId || accounts.find((item) => item.id !== (source?.fromAccountId || accounts[0]?.id))?.id || "",
    date: duplicate ? todayISO() : source?.date || todayISO(),
    note: source?.note || "",
    createdAt: duplicate ? null : source?.createdAt || null,
  };
}

function syncTransactionDraft() {
  const form = elements.modal.querySelector("#modal-form[data-form='transaction']");
  if (!form || !state.modalDraft) return;
  const data = new FormData(form);
  for (const key of ["amount", "categoryId", "accountId", "fromAccountId", "toAccountId", "date", "note"]) {
    if (data.has(key)) state.modalDraft[key] = data.get(key);
  }
}

function showTransactionForm(source = null, { duplicate = false, preserve = false } = {}) {
  if (!preserve) state.modalDraft = transactionDraftFrom(source, duplicate);
  state.modalMode = state.modalDraft.id ? "edit-transaction" : "add-transaction";
  const draft = state.modalDraft;
  const categories = draft.type === "transfer" ? [] : formCategoryList(draft.type, draft.categoryId);
  const accounts = formAccountList(draft.accountId || draft.fromAccountId);
  if (draft.type !== "transfer" && !draft.categoryId) draft.categoryId = categories[0]?.id || "";
  if (!draft.accountId) draft.accountId = accounts[0]?.id || "";
  if (!draft.fromAccountId) draft.fromAccountId = accounts[0]?.id || "";
  if (!draft.toAccountId || draft.toAccountId === draft.fromAccountId) draft.toAccountId = accounts.find((item) => item.id !== draft.fromAccountId)?.id || "";
  const title = draft.id ? t("editRecord") : draft.type === "income" ? t("addIncome") : draft.type === "transfer" ? t("addTransfer") : t("addExpense");
  const accountOptions = (selected) => selectOptions(accounts, selected, (item) => accountDisplayName(item, state.language));
  const primaryFields = draft.type === "transfer" ? `
      <label class="field"><span>${t("fromAccount")}</span><select name="fromAccountId" required>${accountOptions(draft.fromAccountId)}</select></label>
      <label class="field"><span>${t("toAccount")}</span><select name="toAccountId" required>${accountOptions(draft.toAccountId)}</select></label>` : `
      <div class="field"><span>${t("category")}</span>
        ${categories.length ? `<div class="category-grid" role="radiogroup" aria-label="${t("category")}">${categories.map((category) => `<button class="category-choice ${category.id === draft.categoryId ? "active" : ""}" type="button" role="radio" aria-checked="${category.id === draft.categoryId}" data-action="choose-category" data-id="${esc(category.id)}"><span style="background:${safeColor(category.color)}">${categoryPictogram(category)}</span>${esc(categoryDisplayName(category, state.language))}</button>`).join("")}</div><input type="hidden" name="categoryId" value="${esc(draft.categoryId)}" />` : `<p class="field-hint">${t("noActiveCategories")}</p>`}
      </div>
      <label class="field"><span>${draft.type === "income" ? t("receiveAccount") : t("paymentAccount")}</span><select name="accountId" required>${accountOptions(draft.accountId)}</select></label>`;
  const body = `
    <form id="modal-form" data-form="transaction" novalidate>
      <div class="type-segment" role="group" aria-label="${t("allTypes")}">
        <button type="button" class="${draft.type === "expense" ? "active" : ""}" data-action="change-tx-type" data-type="expense">${t("expense")}</button>
        <button type="button" class="${draft.type === "income" ? "active" : ""}" data-action="change-tx-type" data-type="income">${t("income")}</button>
        <button type="button" class="${draft.type === "transfer" ? "active" : ""}" data-action="change-tx-type" data-type="transfer">${t("transfer")}</button>
      </div>
      <label class="amount-field"><span class="currency-prefix">HK$</span><input class="amount-input" name="amount" type="number" inputmode="decimal" autocomplete="off" min="0.01" max="999999999.99" step="0.01" placeholder="0" aria-label="${t("amount")}" value="${esc(draft.amount)}" required /></label>
      ${primaryFields}
      <details class="secondary-details" ${(draft.note || draft.date !== todayISO()) ? "open" : ""}>
        <summary>${t("moreDetails")}</summary>
        <div class="secondary-fields">
          <label class="field"><span>${t("dateLabel")}</span><input name="date" type="date" value="${esc(draft.date)}" required /></label>
          <label class="field"><span>${t("note")}</span><textarea name="note" maxlength="160" placeholder="${esc(t("notePlaceholder"))}">${esc(draft.note)}</textarea></label>
        </div>
      </details>
    </form>`;
  showSheet({ title, body, footer: modalFooter("close-modal", t("save")) });
  requestAnimationFrame(() => elements.modal.querySelector(".amount-input")?.focus({ preventScroll: true }));
}

function showRecordDetail(id) {
  const record = state.data.transactions.find((item) => item.id === id);
  if (!record) return;
  const category = state.data.categories.find((item) => item.id === record.categoryId);
  const isTransfer = record.type === "transfer";
  const title = isTransfer ? t("transfer") : getCategoryName(record.categoryId);
  const accountValue = isTransfer
    ? t("transferLabel", { from: getAccountName(record.fromAccountId), to: getAccountName(record.toAccountId) })
    : getAccountName(record.accountId);
  const rows = [
    [t("dateLabel"), formatDate(record.date, { year: "numeric", month: "long", day: "numeric", weekday: "short" })],
    [isTransfer ? t("accounts") : t("paymentAccount"), accountValue],
    ...(record.note ? [[t("note"), record.note]] : []),
  ];
  const body = `
    <div class="detail-hero">
      <span class="category-icon" style="background:${isTransfer ? "var(--transfer)" : safeColor(category?.color)}">${isTransfer ? icon("transfer", "pictogram") : categoryPictogram(category)}</span>
      <strong class="money-xl ${record.type}-text">${record.type === "expense" ? "−" : record.type === "income" ? "+" : ""}${formatMoney(record.amount)}</strong>
      <p>${esc(title)}</p>
    </div>
    <dl class="detail-list">${rows.map(([label, value]) => `<div class="detail-row"><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>
    <div class="detail-actions">
      <button class="secondary-button" type="button" data-action="edit-record" data-id="${esc(record.id)}">${t("edit")}</button>
      <button class="secondary-button" type="button" data-action="duplicate-record" data-id="${esc(record.id)}">${t("duplicate")}</button>
      <button class="danger-button" type="button" data-action="delete-record" data-id="${esc(record.id)}">${t("delete")}</button>
    </div>`;
  showSheet({ title: t("recordDetails"), body, compact: true });
}

function showConfirm({ title, body, confirmLabel, action, id = "", danger = true }) {
  const content = `<div class="confirm-box"><span class="confirm-symbol" aria-hidden="true">${icon(danger ? "alert" : "info")}</span><p>${esc(body)}</p><div class="confirm-actions"><button class="secondary-button" type="button" data-action="close-modal">${t("cancel")}</button><button class="${danger ? "danger-button" : "primary-button"}" type="button" data-action="${esc(action)}" data-id="${esc(id)}">${esc(confirmLabel)}</button></div></div>`;
  showSheet({ title, body: content, compact: true });
}

function managerIcon(item, kind = "account") {
  const visual = kind === "account" ? accountPictogram(item) : categoryPictogram(item);
  return `<span class="${kind === "account" ? "account-icon" : "category-icon"}" style="background:${safeColor(item.color)}">${visual}</span>`;
}

function showAccountsManager() {
  const balances = calculateBalances(state.data.accounts, state.data.transactions);
  const body = `
    <div class="manager-list">${state.data.accounts.map((account) => `
      <div class="manager-item ${account.active ? "" : "inactive-item"}">
        <div class="manager-title">${managerIcon(account)}<div><strong>${esc(accountDisplayName(account, state.language))}</strong><span class="manager-subtitle">${t(account.type) || t("custom")} · ${formatMoney(balances[account.id])} · ${account.active ? t("active") : t("inactive")}</span></div></div>
        <div class="manager-actions"><button class="icon-button" type="button" data-action="toggle-account" data-id="${esc(account.id)}" aria-label="${account.active ? t("deactivate") : t("activate")}">${icon(account.active ? "eye" : "eyeOff")}</button><button class="icon-button" type="button" data-action="edit-account" data-id="${esc(account.id)}" aria-label="${t("edit")}">${icon("edit")}</button></div>
      </div>`).join("")}</div>
    <button class="primary-button full-width" type="button" data-action="add-account">${t("addAccount")}</button>`;
  showSheet({ title: t("accountTitle"), body });
}

function showAccountForm(account = null) {
  const draft = account || { id: null, name: "", nameEn: "", type: "custom", icon: "A", color: "#2E7567", initialBalance: 0, active: true, order: state.data.accounts.length };
  state.modalDraft = { ...draft };
  const types = ["cash", "bank", "creditCard", "octopus", "wallet", "custom"];
  const body = `<form id="modal-form" data-form="account" novalidate>
    <label class="field"><span>${t("accountName")}</span><input name="name" maxlength="40" value="${esc(draft.name)}" required /></label>
    <label class="field"><span>${t("accountNameEn")}</span><input name="nameEn" maxlength="40" value="${esc(draft.nameEn)}" required /></label>
    <label class="field"><span>${t("accountType")}</span><select name="type">${types.map((type) => `<option value="${type}" ${draft.type === type ? "selected" : ""}>${t(type)}</option>`).join("")}</select></label>
    <label class="field"><span>${t("openingBalance")}</span><input name="initialBalance" type="number" inputmode="decimal" step="0.01" value="${esc(draft.initialBalance)}" required /></label>
    <label class="field"><span>${t("categoryIcon")}</span><input name="icon" maxlength="3" value="${esc(draft.icon)}" required /></label>
    <label class="field"><span>${t("categoryColor")}</span><input name="color" type="color" value="${safeColor(draft.color)}" /></label>
    <div class="toggle-row"><strong>${t("active")}</strong><label class="switch"><input name="active" type="checkbox" ${draft.active ? "checked" : ""} /><span></span></label></div>
  </form>`;
  showSheet({ title: account ? t("editAccount") : t("addAccount"), body, footer: modalFooter("manage-accounts") });
}

function categoryManagerItem(category) {
  return `<div class="manager-item ${category.active ? "" : "inactive-item"}">
    <div class="manager-title">${managerIcon(category, "category")}<div><strong>${esc(categoryDisplayName(category, state.language))}</strong><span class="manager-subtitle">${category.active ? t("active") : t("inactive")}</span></div></div>
    <div class="manager-actions">
      <button class="icon-button" type="button" data-action="move-category" data-direction="up" data-id="${esc(category.id)}" aria-label="${t("moveUp")}">${icon("arrowUp")}</button>
      <button class="icon-button" type="button" data-action="move-category" data-direction="down" data-id="${esc(category.id)}" aria-label="${t("moveDown")}">${icon("arrowDown")}</button>
      <button class="icon-button" type="button" data-action="toggle-category" data-id="${esc(category.id)}" aria-label="${category.active ? t("deactivate") : t("activate")}">${icon(category.active ? "eye" : "eyeOff")}</button>
      <button class="icon-button" type="button" data-action="edit-category" data-id="${esc(category.id)}" aria-label="${t("edit")}">${icon("edit")}</button>
    </div>
  </div>`;
}

function showCategoriesManager() {
  const expense = sortByOrder(state.data.categories.filter((item) => item.type === "expense"));
  const income = sortByOrder(state.data.categories.filter((item) => item.type === "income"));
  const body = `
    <h3 class="date-group-title">${t("expenseCategories")}</h3><div class="manager-list">${expense.map(categoryManagerItem).join("")}</div>
    <h3 class="date-group-title">${t("incomeCategories")}</h3><div class="manager-list">${income.map(categoryManagerItem).join("")}</div>
    <button class="primary-button full-width" type="button" data-action="add-category">${t("addCategory")}</button>`;
  showSheet({ title: t("categoryTitle"), body });
}

function showCategoryForm(category = null) {
  const draft = category || { id: null, type: "expense", nameZh: "", nameEn: "", icon: "自", color: "#63706B", active: true, order: activeCategories("expense").length };
  state.modalDraft = { ...draft };
  const body = `<form id="modal-form" data-form="category" novalidate>
    <div class="type-segment" style="grid-template-columns:1fr 1fr"><label class="choice-button" style="display:flex;min-height:48px"><input type="radio" name="type" value="expense" ${draft.type === "expense" ? "checked" : ""} />${t("expense")}</label><label class="choice-button" style="display:flex;min-height:48px"><input type="radio" name="type" value="income" ${draft.type === "income" ? "checked" : ""} />${t("income")}</label></div>
    <label class="field"><span>${t("categoryNameZh")}</span><input name="nameZh" maxlength="30" value="${esc(draft.nameZh)}" required /></label>
    <label class="field"><span>${t("categoryNameEn")}</span><input name="nameEn" maxlength="30" value="${esc(draft.nameEn)}" required /></label>
    <label class="field"><span>${t("categoryIcon")}</span><input name="icon" maxlength="2" value="${esc(draft.icon)}" required /></label>
    <label class="field"><span>${t("categoryColor")}</span><input name="color" type="color" value="${safeColor(draft.color)}" /></label>
    <div class="toggle-row"><strong>${t("active")}</strong><label class="switch"><input name="active" type="checkbox" ${draft.active ? "checked" : ""} /><span></span></label></div>
  </form>`;
  showSheet({ title: category ? t("editCategory") : t("addCategory"), body, footer: modalFooter("manage-categories") });
}

function showBudgetsManager() {
  const currentMonth = monthKey();
  const expenses = sumByType(state.data.transactions, "expense", currentMonth);
  const spending = Object.fromEntries(categoryTotals(state.data.transactions, currentMonth, state.data.categories).map((item) => [item.categoryId, item.amount]));
  const total = state.data.budgets.find((item) => item.categoryId === null);
  const categoryBudgets = state.data.budgets.filter((item) => item.categoryId);
  const totalCard = total ? `${budgetCard(total, expenses)}<button class="text-button full-width" type="button" data-action="edit-budget" data-id="${esc(total.id)}">${t("editBudget")}</button>` : `<button class="secondary-button full-width" type="button" data-action="add-total-budget">${t("setBudget")}</button>`;
  const body = `<h3 class="date-group-title">${t("totalMonthlyBudget")}</h3>${totalCard}
    <h3 class="date-group-title" style="margin-top:24px">${t("categoryBudgets")}</h3>
    ${categoryBudgets.length ? `<div class="manager-list">${categoryBudgets.map((budget) => {
      const category = state.data.categories.find((item) => item.id === budget.categoryId);
      return `<div class="manager-item ${budget.enabled ? "" : "inactive-item"}"><div class="manager-title">${managerIcon(category || {}, "category")}<div><strong>${esc(categoryDisplayName(category, state.language) || t("unknownCategory"))}</strong><span class="manager-subtitle">${formatMoney(budget.amount)} · ${budget.enabled ? `${t("used")} ${formatMoney(spending[budget.categoryId] || 0)}` : t("inactive")}</span></div></div><div class="manager-actions"><button class="icon-button danger-icon-button" type="button" data-action="delete-budget" data-id="${esc(budget.id)}" aria-label="${t("delete")}">${icon("trash")}</button><button class="icon-button" type="button" data-action="edit-budget" data-id="${esc(budget.id)}" aria-label="${t("edit")}">${icon("edit")}</button></div></div>`;
    }).join("")}</div>` : emptyState(t("noCategoryBudgets"))}
    <button class="primary-button full-width" type="button" data-action="add-category-budget">${t("addCategoryBudget")}</button>`;
  showSheet({ title: t("budgetTitle"), body });
}

function showBudgetForm(budget = null, kind = "category") {
  const isTotal = kind === "total" || budget?.categoryId === null;
  const draft = budget || { id: isTotal ? "budget_total" : null, categoryId: isTotal ? null : "", amount: "", enabled: true };
  const usedCategoryIds = new Set(state.data.budgets.filter((item) => item.categoryId && item.id !== budget?.id).map((item) => item.categoryId));
  const categories = sortByOrder(state.data.categories.filter((item) => item.type === "expense" && item.active && !usedCategoryIds.has(item.id)));
  if (!isTotal && !draft.categoryId) draft.categoryId = categories[0]?.id || "";
  if (!isTotal && !categories.some((item) => item.id === draft.categoryId)) {
    const selected = state.data.categories.find((item) => item.id === draft.categoryId);
    if (selected) categories.push(selected);
  }
  if (!isTotal && !categories.length) {
    showToast(t("noActiveCategories"));
    showBudgetsManager();
    return;
  }
  state.modalDraft = { ...draft, isTotal };
  const body = `<form id="modal-form" data-form="budget" novalidate>
    ${isTotal ? "" : `<label class="field"><span>${t("selectCategory")}</span><select name="categoryId" ${budget ? "disabled" : ""}>${selectOptions(categories, draft.categoryId, (item) => categoryDisplayName(item, state.language))}</select></label>`}
    <label class="field"><span>${t("budgetAmount")}</span><input name="amount" type="number" inputmode="decimal" min="0.01" step="0.01" value="${esc(draft.amount)}" required /></label>
    <div class="toggle-row"><strong>${t("budgetEnabled")}</strong><label class="switch"><input name="enabled" type="checkbox" ${draft.enabled ? "checked" : ""} /><span></span></label></div>
  </form>`;
  showSheet({ title: budget ? t("editBudget") : isTotal ? t("setBudget") : t("addCategoryBudget"), body, footer: modalFooter("manage-budgets") });
}

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportJSON() {
  const backup = makeBackup(state.data);
  downloadFile(JSON.stringify(backup, null, 2), `heung-gei-backup-${todayISO()}.json`, "application/json;charset=utf-8");
  showToast(t("backupCreated"));
}

function exportCSV() {
  if (!state.data.transactions.length) {
    showToast(t("emptyExport"));
    return;
  }
  const lookups = {
    accounts: Object.fromEntries(state.data.accounts.map((item) => [item.id, accountDisplayName(item, state.language)])),
    categories: Object.fromEntries(state.data.categories.map((item) => [item.id, categoryDisplayName(item, state.language)])),
  };
  downloadFile(transactionsToCSV(state.data.transactions, lookups), `heung-gei-records-${todayISO()}.csv`, "text/csv;charset=utf-8");
  showToast(t("csvCreated"));
}

async function switchDatabase(demo) {
  db?.close();
  state.demoMode = demo;
  localStorage.setItem(STORAGE.demo, String(demo));
  db = await new LedgerDB({ demo }).init();
  await loadData();
  closeModal({ restoreFocus: false });
  state.route = "overview";
  history.replaceState(null, "", "#overview");
  renderApp();
  scrollTo({ top: 0, behavior: "auto" });
}

function onboardingDots(step) {
  return `<div class="step-dots" aria-hidden="true">${[0, 1, 2].map((index) => `<span class="${index === step ? "active" : ""}"></span>`).join("")}</div>`;
}

function renderOnboarding() {
  const step = state.onboardingStep;
  let content;
  if (step === 0) {
    content = `${paperIllustration("receipt", "onboarding-art")}
      ${onboardingDots(step)}<h1>${t("onboardingWelcome")}</h1><p>${t("onboardingIntro")}</p>
      <div class="onboarding-actions single"><button class="primary-button" type="button" data-action="onboarding-next">${t("getStarted")}</button></div>`;
  } else if (step === 1) {
    content = `${paperIllustration("language", "onboarding-art compact-art")}${onboardingDots(step)}<h1>${t("chooseLanguage")}</h1><p>${t("appTagline")}</p>
      <div class="language-segment" role="group" aria-label="${t("language")}">
        <button class="${state.language === "zh-HK" ? "active" : ""}" type="button" data-action="onboarding-language" data-language="zh-HK">繁體中文</button>
        <button class="${state.language === "en" ? "active" : ""}" type="button" data-action="onboarding-language" data-language="en">English</button>
      </div>
      <div class="onboarding-actions"><button class="secondary-button" type="button" data-action="onboarding-back">${t("back")}</button><button class="primary-button" type="button" data-action="onboarding-next">${t("next")}</button></div>`;
  } else {
    content = `${paperIllustration("device", "onboarding-art compact-art")}${onboardingDots(step)}<h1>${t("setupTitle")}</h1><p>${t("privacyNote")}</p>
      <div class="setup-choices">
        <button class="choice-button ${state.onboardingChoice === "fresh" ? "active" : ""}" type="button" data-action="onboarding-choice" data-choice="fresh"><span class="choice-icon">${icon("plus")}</span><span><strong>${t("setupFresh")}</strong><small>${t("setupFreshHint")}</small></span></button>
        <button class="choice-button ${state.onboardingChoice === "sample" ? "active" : ""}" type="button" data-action="onboarding-choice" data-choice="sample"><span class="choice-icon">${icon("chart")}</span><span><strong>${t("setupSample")}</strong><small>${t("setupSampleHint")}</small></span></button>
      </div>
      <div class="onboarding-actions"><button class="secondary-button" type="button" data-action="onboarding-back">${t("back")}</button><button class="primary-button" type="button" data-action="onboarding-start">${t("start")}</button></div>`;
  }
  elements.modal.innerHTML = `<section class="onboarding" role="dialog" aria-modal="true" aria-labelledby="onboarding-title"><div class="onboarding-card">${content}</div></section>`;
  const heading = elements.modal.querySelector("h1");
  if (heading) heading.id = "onboarding-title";
  document.body.style.overflow = "hidden";
  requestAnimationFrame(() => elements.modal.querySelector("button")?.focus());
}

async function saveTransaction(form) {
  syncTransactionDraft();
  const draft = state.modalDraft;
  if (!draft || !validAmount(draft.amount)) {
    showToast(t("invalidAmount"));
    form.querySelector("[name='amount']")?.focus();
    return;
  }
  if (!draft.date || (draft.type !== "transfer" && (!draft.categoryId || !draft.accountId)) || (draft.type === "transfer" && (!draft.fromAccountId || !draft.toAccountId))) {
    showToast(t("requiredFields"));
    return;
  }
  if (draft.type === "transfer" && draft.fromAccountId === draft.toAccountId) {
    showToast(t("sameTransferAccount"));
    form.querySelector("[name='toAccountId']")?.focus();
    return;
  }
  const now = new Date().toISOString();
  const record = {
    id: draft.id || uid("tx"),
    type: draft.type,
    amount: roundMoney(draft.amount),
    date: draft.date,
    note: String(draft.note || "").trim().slice(0, 160),
    createdAt: draft.createdAt || now,
    updatedAt: now,
  };
  if (draft.type === "transfer") {
    record.fromAccountId = draft.fromAccountId;
    record.toAccountId = draft.toAccountId;
    record.categoryId = null;
    record.accountId = null;
  } else {
    record.categoryId = draft.categoryId;
    record.accountId = draft.accountId;
  }
  await db.put("transactions", record);
  await loadData();
  closeModal();
  renderApp();
  showToast(t("recordSaved"));
}

async function saveAccount(form) {
  const data = new FormData(form);
  const previous = state.modalDraft;
  const name = String(data.get("name") || "").trim();
  const nameEn = String(data.get("nameEn") || "").trim();
  const initialBalance = Number(data.get("initialBalance"));
  if (!name || !nameEn || !Number.isFinite(initialBalance)) {
    showToast(t("requiredFields"));
    return;
  }
  const active = data.has("active");
  if (previous.id && previous.active && !active && activeAccounts().length === 1) {
    showToast(t("cannotDeactivateLastAccount"));
    return;
  }
  const item = {
    ...previous,
    id: previous.id || uid("account"),
    name: name.slice(0, 40),
    nameEn: nameEn.slice(0, 40),
    type: String(data.get("type")),
    initialBalance: roundMoney(initialBalance),
    icon: String(data.get("icon") || "A").trim().slice(0, 3),
    color: safeColor(data.get("color")),
    active,
    order: previous.order ?? state.data.accounts.length,
  };
  await db.put("accounts", item);
  await loadData();
  showAccountsManager();
  showToast(t("accountSaved"));
}

async function saveCategory(form) {
  const data = new FormData(form);
  const previous = state.modalDraft;
  const nameZh = String(data.get("nameZh") || "").trim();
  const nameEn = String(data.get("nameEn") || "").trim();
  if (!nameZh || !nameEn) {
    showToast(t("requiredFields"));
    return;
  }
  const type = String(data.get("type") || "expense");
  const item = {
    ...previous,
    id: previous.id || uid("category"),
    type,
    nameZh: nameZh.slice(0, 30),
    nameEn: nameEn.slice(0, 30),
    icon: String(data.get("icon") || "自").trim().slice(0, 2),
    color: safeColor(data.get("color")),
    active: data.has("active"),
    order: previous.id && previous.type === type ? previous.order : state.data.categories.filter((item) => item.type === type).length,
  };
  await db.put("categories", item);
  await loadData();
  showCategoriesManager();
  showToast(t("categorySaved"));
}

async function saveBudget(form) {
  const data = new FormData(form);
  const previous = state.modalDraft;
  if (!validAmount(data.get("amount"))) {
    showToast(t("invalidAmount"));
    return;
  }
  const now = new Date().toISOString();
  const categoryId = previous.isTotal ? null : String(data.get("categoryId") || previous.categoryId || "");
  if (!previous.isTotal && !categoryId) {
    showToast(t("requiredFields"));
    return;
  }
  const item = {
    id: previous.id || `budget_${categoryId || "total"}_${uid("b").slice(-6)}`,
    categoryId,
    amount: roundMoney(data.get("amount")),
    enabled: data.has("enabled"),
    createdAt: previous.createdAt || now,
    updatedAt: now,
  };
  await db.put("budgets", item);
  await loadData();
  showBudgetsManager();
  showToast(t("budgetSaved"));
}

async function handleAction(button) {
  const action = button.dataset.action;
  const id = button.dataset.id;
  if (!action) return;
  if (action === "close-modal") return closeModal();
  if (action === "open-add") return showTransactionForm();
  if (action === "show-records") return setRoute("records");
  if (action === "record-detail") return showRecordDetail(id);
  if (action === "edit-record") return showTransactionForm(state.data.transactions.find((item) => item.id === id));
  if (action === "duplicate-record") {
    showTransactionForm(state.data.transactions.find((item) => item.id === id), { duplicate: true });
    return showToast(t("recordDuplicated"));
  }
  if (action === "delete-record") return showConfirm({ title: t("deleteRecordTitle"), body: t("deleteRecordBody"), confirmLabel: t("confirmDelete"), action: "confirm-delete-record", id });
  if (action === "confirm-delete-record") {
    await db.delete("transactions", id);
    await loadData();
    closeModal(); renderApp(); showToast(t("recordDeleted")); return;
  }
  if (action === "change-tx-type") {
    syncTransactionDraft();
    state.modalDraft.type = button.dataset.type;
    if (state.modalDraft.type !== "transfer") {
      const categories = activeCategories(state.modalDraft.type);
      if (!categories.some((item) => item.id === state.modalDraft.categoryId)) state.modalDraft.categoryId = categories[0]?.id || "";
    }
    return showTransactionForm(null, { preserve: true });
  }
  if (action === "choose-category") {
    state.modalDraft.categoryId = id;
    elements.modal.querySelector("input[name='categoryId']").value = id;
    elements.modal.querySelectorAll(".category-choice").forEach((choice) => {
      choice.classList.toggle("active", choice.dataset.id === id);
      choice.setAttribute("aria-checked", String(choice.dataset.id === id));
    });
    return;
  }
  if (action === "toggle-filters") {
    state.filtersOpen = !state.filtersOpen; renderApp(); return;
  }
  if (action === "clear-filters") {
    state.filters = { keyword: "", start: "", end: "", type: "all", categoryId: "all", accountId: "all" };
    renderApp(); return;
  }
  if (action === "month-shift") {
    const [year, month] = state.statsMonth.split("-").map(Number);
    const date = new Date(year, month - 1 + Number(button.dataset.shift), 1);
    state.statsMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    renderApp(); return;
  }
  if (action === "manage-accounts") return showAccountsManager();
  if (action === "add-account") return showAccountForm();
  if (action === "edit-account") return showAccountForm(state.data.accounts.find((item) => item.id === id));
  if (action === "toggle-account") {
    const item = state.data.accounts.find((account) => account.id === id);
    if (item.active && activeAccounts().length === 1) return showToast(t("cannotDeactivateLastAccount"));
    await db.put("accounts", { ...item, active: !item.active }); await loadData(); showAccountsManager(); return;
  }
  if (action === "manage-categories") return showCategoriesManager();
  if (action === "add-category") return showCategoryForm();
  if (action === "edit-category") return showCategoryForm(state.data.categories.find((item) => item.id === id));
  if (action === "toggle-category") {
    const item = state.data.categories.find((category) => category.id === id);
    await db.put("categories", { ...item, active: !item.active }); await loadData(); showCategoriesManager(); return;
  }
  if (action === "move-category") {
    const item = state.data.categories.find((category) => category.id === id);
    const group = sortByOrder(state.data.categories.filter((category) => category.type === item.type));
    const index = group.findIndex((category) => category.id === id);
    const targetIndex = button.dataset.direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= group.length) return;
    const target = group[targetIndex];
    const itemOrder = item.order;
    await Promise.all([db.put("categories", { ...item, order: target.order }), db.put("categories", { ...target, order: itemOrder })]);
    await loadData(); showCategoriesManager(); return;
  }
  if (action === "manage-budgets") return showBudgetsManager();
  if (action === "add-total-budget") return showBudgetForm(null, "total");
  if (action === "add-category-budget") return showBudgetForm(null, "category");
  if (action === "edit-budget") return showBudgetForm(state.data.budgets.find((item) => item.id === id), "category");
  if (action === "delete-budget") return showConfirm({ title: t("deleteBudgetTitle"), body: t("deleteBudgetBody"), confirmLabel: t("delete"), action: "confirm-delete-budget", id });
  if (action === "confirm-delete-budget") {
    await db.delete("budgets", id); await loadData(); showBudgetsManager(); return;
  }
  if (action === "export-json") return exportJSON();
  if (action === "export-csv") return exportCSV();
  if (action === "import-json") {
    elements.importFile.value = ""; elements.importFile.click(); return;
  }
  if (action === "confirm-import") {
    await db.replaceAll(state.pendingImport); state.pendingImport = null; await loadData(); closeModal(); renderApp(); showToast(t("importSuccess")); return;
  }
  if (action === "toggle-demo") return switchDatabase(!state.demoMode);
  if (action === "install-app") {
    if (!state.installPrompt) return;
    state.installPrompt.prompt();
    await state.installPrompt.userChoice;
    state.installPrompt = null;
    renderApp(); return;
  }
  if (action === "reset-app") return showConfirm({ title: t("resetTitle"), body: t("resetBody"), confirmLabel: t("confirmReset"), action: "confirm-reset" });
  if (action === "confirm-reset") {
    await db.reset(); await loadData(); closeModal(); renderApp(); showToast(t("resetSuccess")); return;
  }
  if (action === "restart-onboarding") return showConfirm({ title: t("restartOnboardingTitle"), body: t("restartOnboardingBody"), confirmLabel: t("restartOnboardingConfirm"), action: "confirm-restart-onboarding" });
  if (action === "confirm-restart-onboarding") {
    localStorage.removeItem(STORAGE.onboarded);
    state.onboardingStep = 0;
    state.onboardingChoice = "fresh";
    closeModal({ restoreFocus: false });
    renderOnboarding(); return;
  }
  if (action === "onboarding-next") {
    state.onboardingStep = Math.min(2, state.onboardingStep + 1); renderOnboarding(); return;
  }
  if (action === "onboarding-back") {
    state.onboardingStep = Math.max(0, state.onboardingStep - 1); renderOnboarding(); return;
  }
  if (action === "onboarding-language") {
    state.language = button.dataset.language; localStorage.setItem(STORAGE.language, state.language); t = createTranslator(state.language); applyTheme(); renderChrome(); renderOnboarding(); return;
  }
  if (action === "onboarding-choice") {
    state.onboardingChoice = button.dataset.choice; renderOnboarding(); return;
  }
  if (action === "onboarding-start") {
    localStorage.setItem(STORAGE.onboarded, "true");
    await switchDatabase(state.onboardingChoice === "sample");
  }
}

function reportRecoverableError(error) {
  console.error(error);
  showToast(t("actionFailed"));
}

elements.nav.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-route]");
  if (button) setRoute(button.dataset.route);
});

[elements.fab, elements.quickAdd].forEach((button) => button.addEventListener("click", () => showTransactionForm()));

elements.view.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (button) handleAction(button).catch(reportRecoverableError);
});

elements.view.addEventListener("input", (event) => {
  if (event.target.id === "record-search") {
    state.filters.keyword = event.target.value;
    const cursor = event.target.selectionStart;
    renderApp();
    const next = document.querySelector("#record-search");
    next?.focus();
    next?.setSelectionRange(cursor, cursor);
  }
});

elements.view.addEventListener("change", (event) => {
  const filter = event.target.dataset.filter;
  if (filter) {
    state.filters[filter] = event.target.value;
    renderApp();
    return;
  }
  const setting = event.target.dataset.setting;
  if (setting === "language") {
    state.language = event.target.value;
    localStorage.setItem(STORAGE.language, state.language);
    renderApp();
  }
  if (setting === "theme") {
    state.theme = event.target.value;
    localStorage.setItem(STORAGE.theme, state.theme);
    renderApp();
  }
  if (setting === "color-scheme") {
    state.colorScheme = event.target.value;
    localStorage.setItem(STORAGE.colorScheme, state.colorScheme);
    renderApp();
  }
  if (setting === "cjk-font") {
    state.cjkFont = event.target.value;
    localStorage.setItem(STORAGE.cjkFont, state.cjkFont);
    renderApp();
  }
  if (setting === "latin-font") {
    state.latinFont = event.target.value;
    localStorage.setItem(STORAGE.latinFont, state.latinFont);
    renderApp();
  }
});

elements.modal.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (button) handleAction(button).catch(reportRecoverableError);
});

elements.modal.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  const handlers = { transaction: saveTransaction, account: saveAccount, category: saveCategory, budget: saveBudget };
  const handler = handlers[form.dataset.form];
  if (handler) handler(form).catch(reportRecoverableError);
});

elements.modal.addEventListener("input", (event) => {
  if (event.target.form?.dataset.form === "transaction" && state.modalDraft) {
    state.modalDraft[event.target.name] = event.target.value;
  }
});

elements.importFile.addEventListener("change", async () => {
  try {
    const file = elements.importFile.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) throw new Error("FILE_TOO_LARGE");
    state.pendingImport = validateBackup(JSON.parse(await file.text()));
    showConfirm({ title: t("importTitle"), body: t("importBody"), confirmLabel: t("confirmImport"), action: "confirm-import", danger: false });
  } catch (error) {
    state.pendingImport = null;
    showToast(error.message === "FILE_TOO_LARGE" ? t("fileTooLarge") : t("importFailed"));
  }
});

document.addEventListener("keydown", (event) => {
  if (!elements.modal.innerHTML) return;
  if (event.key === "Escape" && !elements.modal.querySelector(".onboarding")) closeModal();
  if (event.key === "Tab") {
    const focusable = [...elements.modal.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]:not([tabindex="-1"])')];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
});

function updateOnlineStatus() {
  const offline = !navigator.onLine;
  elements.offline.hidden = !offline;
  elements.offline.textContent = offline ? t("offlineNow") : "";
}

window.addEventListener("online", updateOnlineStatus);
window.addEventListener("offline", updateOnlineStatus);
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  state.installPrompt = event;
  if (state.route === "settings") renderApp();
});
window.addEventListener("appinstalled", () => {
  state.installPrompt = null;
  if (state.route === "settings") renderApp();
});
window.addEventListener("hashchange", () => {
  const route = location.hash.slice(1);
  if (["overview", "records", "stats", "settings"].includes(route) && route !== state.route) setRoute(route, { focus: false });
});

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register("./sw.js", { scope: "./" });
  } catch (error) {
    console.warn("Service worker registration was unavailable.", error);
  }
}

async function init() {
  try {
    applyTheme();
    db = await new LedgerDB({ demo: state.demoMode }).init();
    await loadData();
    renderApp();
    updateOnlineStatus();
    registerServiceWorker();
    if (localStorage.getItem(STORAGE.onboarded) !== "true") renderOnboarding();
  } catch (error) {
    console.error(error);
    elements.app.setAttribute("aria-busy", "false");
    elements.view.innerHTML = emptyState(t("storageError"), "", "");
  }
}

init();
