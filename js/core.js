export const BACKUP_VERSION = 1;

export const todayISO = (date = new Date()) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

export const monthKey = (date = new Date()) => todayISO(date).slice(0, 7);

export function uid(prefix = "id") {
  if (globalThis.crypto?.randomUUID) return `${prefix}_${crypto.randomUUID()}`;
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
}

export function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function validAmount(value) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 && amount <= 999999999.99;
}

export function transactionEffect(transaction, accountId) {
  const amount = Number(transaction.amount) || 0;
  if (transaction.type === "income" && transaction.accountId === accountId) return amount;
  if (transaction.type === "expense" && transaction.accountId === accountId) return -amount;
  if (transaction.type === "transfer" && transaction.fromAccountId === accountId) return -amount;
  if (transaction.type === "transfer" && transaction.toAccountId === accountId) return amount;
  return 0;
}

export function accountBalance(account, transactions) {
  return roundMoney(
    (Number(account.initialBalance) || 0) +
      transactions.reduce((sum, item) => sum + transactionEffect(item, account.id), 0),
  );
}

export function calculateBalances(accounts, transactions) {
  return Object.fromEntries(accounts.map((account) => [account.id, accountBalance(account, transactions)]));
}

export function monthRange(key) {
  const [year, month] = key.split("-").map(Number);
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const endDate = new Date(year, month, 0);
  const end = `${year}-${String(month).padStart(2, "0")}-${String(endDate.getDate()).padStart(2, "0")}`;
  return { start, end };
}

export function sumByType(transactions, type, month = null) {
  return roundMoney(
    transactions
      .filter((item) => item.type === type && (!month || item.date.startsWith(month)))
      .reduce((sum, item) => sum + Number(item.amount || 0), 0),
  );
}

export function categoryTotals(transactions, month, categories = []) {
  const labels = Object.fromEntries(categories.map((item) => [item.id, item]));
  const totals = new Map();
  transactions
    .filter((item) => item.type === "expense" && item.date.startsWith(month))
    .forEach((item) => totals.set(item.categoryId, roundMoney((totals.get(item.categoryId) || 0) + Number(item.amount))));
  return [...totals.entries()]
    .map(([categoryId, amount]) => ({ categoryId, amount, category: labels[categoryId] || null }))
    .sort((a, b) => b.amount - a.amount);
}

export function budgetStatus(budget, spent) {
  const amount = Number(budget?.amount) || 0;
  const used = roundMoney(Number(spent) || 0);
  const remaining = roundMoney(amount - used);
  const percent = amount > 0 ? Math.round((used / amount) * 100) : 0;
  return { amount, used, remaining, percent };
}

export function filterTransactions(transactions, filters = {}) {
  const keyword = String(filters.keyword || "").trim().toLocaleLowerCase();
  return transactions.filter((item) => {
    if (filters.start && item.date < filters.start) return false;
    if (filters.end && item.date > filters.end) return false;
    if (filters.type && filters.type !== "all" && item.type !== filters.type) return false;
    if (filters.categoryId && filters.categoryId !== "all" && item.categoryId !== filters.categoryId) return false;
    if (filters.accountId && filters.accountId !== "all") {
      const matches = item.accountId === filters.accountId || item.fromAccountId === filters.accountId || item.toAccountId === filters.accountId;
      if (!matches) return false;
    }
    if (keyword) {
      const haystack = [item.note, item.searchCategory, item.searchAccount, item.searchToAccount]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase();
      if (!haystack.includes(keyword)) return false;
    }
    return true;
  });
}

export function monthlyTrend(transactions, endMonth, count = 6) {
  const [year, month] = endMonth.split("-").map(Number);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(year, month - count + index, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return {
      month: key,
      expense: sumByType(transactions, "expense", key),
      income: sumByType(transactions, "income", key),
    };
  });
}

export function buildInsight(transactions, categories, month) {
  const totals = categoryTotals(transactions, month, categories);
  const expense = sumByType(transactions, "expense", month);
  if (!expense || !totals.length) return { kind: "empty" };
  const top = totals[0];
  return {
    kind: "topCategory",
    category: top.category,
    amount: top.amount,
    percent: Math.round((top.amount / expense) * 100),
  };
}

export function csvEscape(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function transactionsToCSV(transactions, lookups = {}) {
  const headers = ["id", "date", "type", "amount", "currency", "category", "account", "to_account", "note"];
  const rows = transactions.map((item) => [
    item.id,
    item.date,
    item.type,
    item.amount,
    "HKD",
    lookups.categories?.[item.categoryId] || "",
    lookups.accounts?.[item.accountId || item.fromAccountId] || "",
    lookups.accounts?.[item.toAccountId] || "",
    item.note || "",
  ]);
  return `\uFEFF${[headers, ...rows].map((row) => row.map(csvEscape).join(",")).join("\r\n")}`;
}

export function makeBackup(data, exportedAt = new Date().toISOString()) {
  return {
    app: "heung-gei",
    version: BACKUP_VERSION,
    exportedAt,
    data: {
      accounts: Array.isArray(data.accounts) ? data.accounts : [],
      categories: Array.isArray(data.categories) ? data.categories : [],
      transactions: Array.isArray(data.transactions) ? data.transactions : [],
      budgets: Array.isArray(data.budgets) ? data.budgets : [],
    },
  };
}

export function validateBackup(payload) {
  if (!payload || payload.app !== "heung-gei" || payload.version !== BACKUP_VERSION || !payload.data) {
    throw new Error("INVALID_BACKUP");
  }
  const names = ["accounts", "categories", "transactions", "budgets"];
  if (!names.every((name) => Array.isArray(payload.data[name]))) throw new Error("INVALID_BACKUP");
  const idsUnique = (items) => new Set(items.map((item) => item.id)).size === items.length;
  if (!names.every((name) => idsUnique(payload.data[name]))) throw new Error("DUPLICATE_IDS");
  if (payload.data.transactions.some((item) => !item.id || !item.date || !["expense", "income", "transfer"].includes(item.type) || !validAmount(item.amount))) {
    throw new Error("INVALID_TRANSACTION");
  }
  return payload.data;
}

export function sortByOrder(items) {
  return [...items].sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999) || String(a.nameZh || a.name || "").localeCompare(String(b.nameZh || b.name || "")));
}

