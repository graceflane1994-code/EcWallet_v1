import { monthKey, todayISO, uid } from "./core.js";

const DB_VERSION = 1;
const STORES = ["accounts", "categories", "transactions", "budgets"];

export const DEFAULT_ACCOUNTS = [
  { id: "account_cash", name: "現金", nameEn: "Cash", type: "cash", icon: "HK$", color: "#2E7567", initialBalance: 0, active: true, order: 0 },
  { id: "account_bank", name: "銀行戶口", nameEn: "Bank account", type: "bank", icon: "B", color: "#4F718B", initialBalance: 0, active: true, order: 1 },
  { id: "account_credit", name: "信用卡", nameEn: "Credit card", type: "creditCard", icon: "C", color: "#805755", initialBalance: 0, active: true, order: 2 },
  { id: "account_octopus", name: "八達通", nameEn: "Octopus", type: "octopus", icon: "8", color: "#916238", initialBalance: 0, active: true, order: 3 },
  { id: "account_payme", name: "PayMe", nameEn: "PayMe", type: "wallet", icon: "P", color: "#8E586B", initialBalance: 0, active: true, order: 4 },
  { id: "account_alipay", name: "AlipayHK", nameEn: "AlipayHK", type: "wallet", icon: "A", color: "#476C8E", initialBalance: 0, active: true, order: 5 },
  { id: "account_wechat", name: "WeChat Pay HK", nameEn: "WeChat Pay HK", type: "wallet", icon: "W", color: "#3F765D", initialBalance: 0, active: true, order: 6 },
];

export const DEFAULT_CATEGORIES = [
  { id: "cat_food", type: "expense", nameZh: "餐飲", nameEn: "Food", icon: "餐", color: "#B35A49", active: true, order: 0 },
  { id: "cat_transport", type: "expense", nameZh: "交通", nameEn: "Transport", icon: "車", color: "#4F718B", active: true, order: 1 },
  { id: "cat_shopping", type: "expense", nameZh: "購物", nameEn: "Shopping", icon: "購", color: "#795F78", active: true, order: 2 },
  { id: "cat_home", type: "expense", nameZh: "家居", nameEn: "Home", icon: "家", color: "#86663F", active: true, order: 3 },
  { id: "cat_social", type: "expense", nameZh: "社交", nameEn: "Social", icon: "聚", color: "#665F83", active: true, order: 4 },
  { id: "cat_health", type: "expense", nameZh: "健康", nameEn: "Health", icon: "健", color: "#3E7461", active: true, order: 5 },
  { id: "cat_study", type: "expense", nameZh: "學習", nameEn: "Learning", icon: "學", color: "#4C698D", active: true, order: 6 },
  { id: "cat_fun", type: "expense", nameZh: "娛樂", nameEn: "Leisure", icon: "樂", color: "#8D5861", active: true, order: 7 },
  { id: "cat_travel", type: "expense", nameZh: "旅行", nameEn: "Travel", icon: "遊", color: "#3E7377", active: true, order: 8 },
  { id: "cat_other_expense", type: "expense", nameZh: "其他", nameEn: "Other", icon: "其", color: "#63706B", active: true, order: 9 },
  { id: "cat_salary", type: "income", nameZh: "薪金", nameEn: "Salary", icon: "薪", color: "#2F765C", active: true, order: 0 },
  { id: "cat_parttime", type: "income", nameZh: "兼職", nameEn: "Part-time", icon: "兼", color: "#416E5E", active: true, order: 1 },
  { id: "cat_gift", type: "income", nameZh: "禮物", nameEn: "Gift", icon: "禮", color: "#725D7E", active: true, order: 2 },
  { id: "cat_refund", type: "income", nameZh: "退款", nameEn: "Refund", icon: "退", color: "#466D7E", active: true, order: 3 },
  { id: "cat_invest", type: "income", nameZh: "投資", nameEn: "Investment", icon: "投", color: "#536B45", active: true, order: 4 },
  { id: "cat_other_income", type: "income", nameZh: "其他", nameEn: "Other", icon: "其", color: "#63706B", active: true, order: 5 },
];

const LEGACY_DEFAULT_COLORS = {
  accounts: {
    account_cash: "#2E7D68",
    account_bank: "#2F6F9F",
    account_credit: "#9B5C5C",
    account_octopus: "#C26E2E",
    account_payme: "#D24B72",
    account_alipay: "#3178C6",
    account_wechat: "#2F9461",
  },
  categories: {
    cat_food: "#D97757",
    cat_transport: "#4D7C8A",
    cat_shopping: "#9B6B8E",
    cat_home: "#A77A46",
    cat_social: "#8270A7",
    cat_health: "#4E8B73",
    cat_study: "#5278A5",
    cat_fun: "#B56E71",
    cat_travel: "#478C91",
    cat_other_expense: "#77808A",
    cat_salary: "#347B61",
    cat_parttime: "#4C7C6B",
    cat_gift: "#8A6D9D",
    cat_refund: "#4E8195",
    cat_invest: "#5C7E4C",
    cat_other_income: "#77808A",
  },
};

const CURRENT_DEFAULT_COLORS = {
  accounts: Object.fromEntries(DEFAULT_ACCOUNTS.map((item) => [item.id, item.color])),
  categories: Object.fromEntries(DEFAULT_CATEGORIES.map((item) => [item.id, item.color])),
};

export function migratedDefaultColor(storeName, item) {
  const legacy = LEGACY_DEFAULT_COLORS[storeName]?.[item.id];
  const next = CURRENT_DEFAULT_COLORS[storeName]?.[item.id];
  return legacy && next && String(item.color).toUpperCase() === legacy ? next : item.color;
}

function offsetDate(days, months = 0) {
  const date = new Date();
  date.setMonth(date.getMonth() + months);
  date.setDate(date.getDate() + days);
  return todayISO(date);
}

function sampleData() {
  const now = new Date().toISOString();
  const tx = (type, amount, categoryId, accountId, days, note, months = 0) => ({
    id: uid("sample"), type, amount, categoryId, accountId, date: offsetDate(days, months), note, createdAt: now, updatedAt: now,
  });
  const transactions = [
    tx("expense", 42, "cat_food", "account_octopus", 0, "茶餐廳早餐"),
    tx("expense", 12.5, "cat_transport", "account_octopus", 0, "港鐵"),
    tx("expense", 88, "cat_social", "account_payme", -1, "同朋友食甜品"),
    tx("expense", 63.4, "cat_food", "account_credit", -2, "超市補給"),
    tx("expense", 199, "cat_study", "account_credit", -4, "網上課程"),
    tx("income", 16800, "cat_salary", "account_bank", -6, "月薪"),
    tx("expense", 420, "cat_shopping", "account_credit", -8, "日用品"),
    tx("expense", 280, "cat_fun", "account_payme", -11, "音樂會門票"),
    tx("expense", 920, "cat_food", "account_credit", -3, "上月餐飲", -1),
    tx("expense", 510, "cat_transport", "account_octopus", -7, "上月交通", -1),
    tx("expense", 1650, "cat_shopping", "account_credit", -12, "上月購物", -1),
    tx("income", 16800, "cat_salary", "account_bank", -6, "上月薪金", -1),
    tx("expense", 1100, "cat_food", "account_credit", -2, "兩個月前餐飲", -2),
    tx("expense", 730, "cat_fun", "account_payme", -9, "兩個月前娛樂", -2),
  ];
  transactions.push({
    id: uid("sample"), type: "transfer", amount: 600, fromAccountId: "account_bank", toAccountId: "account_octopus",
    categoryId: null, accountId: null, date: offsetDate(-5), note: "增值", createdAt: now, updatedAt: now,
  });
  const accounts = DEFAULT_ACCOUNTS.map((item) => ({ ...item, initialBalance: item.id === "account_cash" ? 650 : item.id === "account_bank" ? 7800 : item.id === "account_octopus" ? 180 : 0 }));
  const budgets = [
    { id: "budget_total", categoryId: null, amount: 6000, enabled: true, createdAt: now, updatedAt: now },
    { id: "budget_cat_food", categoryId: "cat_food", amount: 1800, enabled: true, createdAt: now, updatedAt: now },
    { id: "budget_cat_transport", categoryId: "cat_transport", amount: 700, enabled: true, createdAt: now, updatedAt: now },
  ];
  return { accounts, categories: DEFAULT_CATEGORIES.map((item) => ({ ...item })), transactions, budgets };
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error("Transaction aborted"));
  });
}

export class LedgerDB {
  constructor({ demo = false } = {}) {
    this.demo = demo;
    this.name = demo ? "heung-gei-demo" : "heung-gei";
    this.db = null;
  }

  async init() {
    const request = indexedDB.open(this.name, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      for (const store of STORES) {
        if (!database.objectStoreNames.contains(store)) database.createObjectStore(store, { keyPath: "id" });
      }
    };
    this.db = await requestToPromise(request);
    this.db.onversionchange = () => this.db.close();
    await this.seedIfNeeded();
    await this.migrateDefaultColors();
    return this;
  }

  async seedIfNeeded() {
    const accounts = await this.getAll("accounts");
    const categories = await this.getAll("categories");
    if (accounts.length || categories.length) return;
    if (this.demo) {
      await this.replaceAll(sampleData());
    } else {
      await this.replaceAll({
        accounts: DEFAULT_ACCOUNTS.map((item) => ({ ...item })),
        categories: DEFAULT_CATEGORIES.map((item) => ({ ...item })),
        transactions: [],
        budgets: [],
      });
    }
  }

  async migrateDefaultColors() {
    const snapshots = {
      accounts: await this.getAll("accounts"),
      categories: await this.getAll("categories"),
    };
    const updates = [];

    for (const storeName of ["accounts", "categories"]) {
      for (const item of snapshots[storeName]) {
        const next = migratedDefaultColor(storeName, item);
        if (next !== item.color) {
          updates.push({ storeName, item: { ...item, color: next } });
        }
      }
    }

    if (!updates.length) return;
    const transaction = this.db.transaction(["accounts", "categories"], "readwrite");
    for (const update of updates) transaction.objectStore(update.storeName).put(update.item);
    await transactionDone(transaction);
  }

  ensureReady() {
    if (!this.db) throw new Error("DATABASE_NOT_READY");
  }

  async getAll(store) {
    this.ensureReady();
    return requestToPromise(this.db.transaction(store, "readonly").objectStore(store).getAll());
  }

  async get(store, id) {
    this.ensureReady();
    return requestToPromise(this.db.transaction(store, "readonly").objectStore(store).get(id));
  }

  async put(store, value) {
    this.ensureReady();
    const transaction = this.db.transaction(store, "readwrite");
    transaction.objectStore(store).put(value);
    await transactionDone(transaction);
    return value;
  }

  async delete(store, id) {
    this.ensureReady();
    const transaction = this.db.transaction(store, "readwrite");
    transaction.objectStore(store).delete(id);
    await transactionDone(transaction);
  }

  async snapshot() {
    const [accounts, categories, transactions, budgets] = await Promise.all(STORES.map((store) => this.getAll(store)));
    return { accounts, categories, transactions, budgets };
  }

  async replaceAll(data) {
    this.ensureReady();
    const transaction = this.db.transaction(STORES, "readwrite");
    for (const storeName of STORES) {
      const store = transaction.objectStore(storeName);
      store.clear();
      for (const item of data[storeName] || []) store.put(item);
    }
    await transactionDone(transaction);
  }

  async reset() {
    const data = this.demo ? sampleData() : {
      accounts: DEFAULT_ACCOUNTS.map((item) => ({ ...item })),
      categories: DEFAULT_CATEGORIES.map((item) => ({ ...item })),
      transactions: [],
      budgets: [],
    };
    await this.replaceAll(data);
  }

  close() {
    this.db?.close();
    this.db = null;
  }
}

export function accountDisplayName(account, language) {
  if (!account) return "";
  return language === "en" ? account.nameEn || account.name : account.name || account.nameEn;
}

export function categoryDisplayName(category, language) {
  if (!category) return "";
  return language === "en" ? category.nameEn || category.nameZh : category.nameZh || category.nameEn;
}

export const currentSampleMonth = () => monthKey();
