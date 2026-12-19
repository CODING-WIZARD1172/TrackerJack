export type ExpenseCategory =
  | "food"
  | "commute"
  | "hostel_bills"
  | "academics"
  | "misc";

export type PaymentMethod =
  | "paytm_upi"
  | "paytm_wallet"
  | "cash"
  | "card";

export interface Expense {
  id: string;
  user_id: string;
  amount_inr: number;
  category: ExpenseCategory;
  payment_method: PaymentMethod;
  description: string;
  spent_at: string;
  source: "manual" | "import";
  created_at: string;
}

export interface MonthlyBudget {
  id: string;
  user_id: string;
  month_key: string; // YYYY-MM
  total_limit_inr: number;
  category_limits: Partial<Record<ExpenseCategory, number>>;
  created_at: string;
}

export interface ParsedExpenseDraft {
  tempId: string;
  selected: boolean;
  amount_inr: number;
  category: ExpenseCategory;
  payment_method: PaymentMethod;
  description: string;
  spent_at: string; // ISO string
}

export const CATEGORIES: {
  key: ExpenseCategory;
  label: string;
  color: string;
  badgeClass: string;
}[] = [
  {
    key: "food",
    label: "Food",
    color: "#f59e0b",
    badgeClass: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  },
  {
    key: "commute",
    label: "Commute",
    color: "#0ea5e9",
    badgeClass: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
  },
  {
    key: "hostel_bills",
    label: "Hostel/Bills",
    color: "#8b5cf6",
    badgeClass: "bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300",
  },
  {
    key: "academics",
    label: "Academics",
    color: "#10b981",
    badgeClass: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
  {
    key: "misc",
    label: "Misc",
    color: "#64748b",
    badgeClass: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
];

export const PAYMENT_METHODS: {
  key: PaymentMethod;
  label: string;
  shortLabel: string;
  badgeClass: string;
}[] = [
  {
    key: "paytm_upi",
    label: "Paytm UPI",
    shortLabel: "Paytm UPI",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900",
  },
  {
    key: "paytm_wallet",
    label: "Paytm Wallet",
    shortLabel: "Wallet",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-900",
  },
  {
    key: "cash",
    label: "Cash",
    shortLabel: "Cash",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900",
  },
  {
    key: "card",
    label: "Card",
    shortLabel: "Card",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
];

export function getCategoryMeta(cat: ExpenseCategory) {
  return CATEGORIES.find((c) => c.key === cat) ?? CATEGORIES[4];
}

export function getPaymentMeta(method: PaymentMethod) {
  return PAYMENT_METHODS.find((m) => m.key === method) ?? PAYMENT_METHODS[0];
}

export function formatINR(amount: number): string {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function getMonthKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split("-");
  const d = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  return getMonthKey(d);
}

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split("-");
  const d = new Date(Number(yStr), Number(mStr) - 1, 1);
  return d.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

export function toLocalDateInput(isoStr: string): string {
  const d = new Date(isoStr);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatExpenseDate(isoStr: string): string {
  return new Date(isoStr).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

const CATEGORY_KEYWORDS: Record<ExpenseCategory, string[]> = {
  food: [
    "swiggy",
    "zomato",
    "canteen",
    "mess",
    "cafe",
    "coffee",
    "chai",
    "tea",
    "maggi",
    "snack",
    "lunch",
    "dinner",
    "breakfast",
    "biryani",
    "pizza",
    "domino",
    "kfc",
    "mcd",
    "burger",
    "blinkit",
    "zepto",
    "instamart",
    "bakery",
    "juice",
    "milk",
    "grocery",
    "food",
  ],
  commute: [
    "metro",
    "uber",
    "ola",
    "rapido",
    "auto",
    "rickshaw",
    "bus",
    "cab",
    "train",
    "irctc",
    "petrol",
    "diesel",
    "fuel",
    "parking",
    "toll",
    "travel",
    "flight",
  ],
  hostel_bills: [
    "hostel",
    "rent",
    "electricity",
    "bill",
    "wifi",
    "broadband",
    "jio",
    "airtel",
    "vi ",
    "recharge",
    "mobile",
    "laundry",
    "water",
    "gas",
    "pg ",
    "room",
    "subscription",
    "netflix",
    "spotify",
  ],
  academics: [
    "book",
    "stationery",
    "xerox",
    "print",
    "photocopy",
    "notebook",
    "pen",
    "lab",
    "exam",
    "fee",
    "tuition",
    "course",
    "udemy",
    "coursera",
    "arduino",
    "sensor",
    "component",
    "college",
    "library",
  ],
  misc: [],
};

export function autoCategorize(text: string): ExpenseCategory {
  const lower = text.toLowerCase();
  for (const cat of ["food", "commute", "hostel_bills", "academics"] as ExpenseCategory[]) {
    for (const kw of CATEGORY_KEYWORDS[cat]) {
      if (lower.includes(kw)) return cat;
    }
  }
  return "misc";
}

export function detectPaymentMethod(text: string): PaymentMethod {
  const lower = text.toLowerCase();
  if (lower.includes("wallet")) return "paytm_wallet";
  if (lower.includes("cash")) return "cash";
  if (lower.includes("card") || lower.includes("visa") || lower.includes("mastercard")) {
    return "card";
  }
  return "paytm_upi";
}

function tryParseDateFromLine(line: string): string {
  // Match DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY
  const dmy = line.match(/\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})\b/);
  if (dmy) {
    const day = Number(dmy[1]);
    const mon = Number(dmy[2]) - 1;
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    const d = new Date(year, mon, day, 12, 0, 0);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  // Match YYYY-MM-DD
  const ymd = line.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (ymd) {
    const d = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]), 12, 0, 0);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return new Date().toISOString();
}

export function parseTextSnippets(rawText: string): ParsedExpenseDraft[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const drafts: ParsedExpenseDraft[] = [];

  lines.forEach((line, idx) => {
    // Prefer explicit currency prefix (Rs., ₹, INR)
    const currMatch = line.match(/(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i);
    let amount = 0;
    if (currMatch) {
      amount = Number(currMatch[1].replace(/,/g, ""));
    } else {
      // Fallback: first standalone number that looks like a price (not a year or date part)
      const stripped = line.replace(/\b\d{1,4}[\/-]\d{1,2}[\/-]\d{2,4}\b/g, " ");
      const numMatch = stripped.match(/\b([0-9][0-9,]*(?:\.[0-9]{1,2})?)\b/);
      if (numMatch) {
        amount = Number(numMatch[1].replace(/,/g, ""));
      }
    }

    if (!amount || amount <= 0 || Number.isNaN(amount)) return;

    // Try extracting merchant after "to " or "at "
    let description = line;
    const merchantMatch = line.match(/(?:to|at|for)\s+([a-zA-Z0-9&'\- ]{2,35}?)(?:\s+(?:via|on|using|from|ref|upi|txn)|[.,]|$)/i);
    if (merchantMatch) {
      description = merchantMatch[1].trim();
    } else {
      description = line
        .replace(/(?:paid|sent|debited|spent)\s*/i, "")
        .replace(/(?:rs\.?|inr|₹)\s*[0-9,]+(?:\.[0-9]{1,2})?/i, "")
        .replace(/\bvia\s+paytm.*$/i, "")
        .trim()
        .slice(0, 60);
    }

    drafts.push({
      tempId: `txt-${Date.now()}-${idx}`,
      selected: true,
      amount_inr: Math.round(amount * 100) / 100,
      category: autoCategorize(line),
      payment_method: detectPaymentMethod(line),
      description: description || "Imported expense",
      spent_at: tryParseDateFromLine(line),
    });
  });

  return drafts;
}

function splitCSVRow(row: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < row.length; i += 1) {
    const ch = row[i];
    if (ch === '"') {
      if (inQuotes && row[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseCSVExpenses(csvText: string): ParsedExpenseDraft[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = splitCSVRow(lines[0]).map((h) => h.toLowerCase());
  const dateIdx = headers.findIndex((h) => h.includes("date") || h.includes("time"));
  const descIdx = headers.findIndex(
    (h) =>
      h.includes("merchant") ||
      h.includes("description") ||
      h.includes("details") ||
      h.includes("narration") ||
      h.includes("activity") ||
      h.includes("particular") ||
      h.includes("title")
  );
  const amountIdx = headers.findIndex(
    (h) => h.includes("amount") || h.includes("debit") || h.includes("inr") || h.includes("paid")
  );

  if (amountIdx === -1) return [];

  const drafts: ParsedExpenseDraft[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCSVRow(lines[i]);
    if (cols.length <= amountIdx) continue;

    const rawAmt = cols[amountIdx].replace(/[^0-9.\-]/g, "");
    let amount = Number(rawAmt);
    // In some bank/Paytm CSVs, expenses are negative numbers (skip credits/positive if "debit" not explicitly separate)
    if (Number.isNaN(amount) || amount === 0) continue;
    amount = Math.abs(amount);

    const desc =
      descIdx !== -1 && cols[descIdx]
        ? cols[descIdx].slice(0, 60)
        : "CSV expense";
    const dateRaw = dateIdx !== -1 && cols[dateIdx] ? cols[dateIdx] : "";

    drafts.push({
      tempId: `csv-${Date.now()}-${i}`,
      selected: true,
      amount_inr: Math.round(amount * 100) / 100,
      category: autoCategorize(desc),
      payment_method: detectPaymentMethod(lines[i]),
      description: desc,
      spent_at: dateRaw ? tryParseDateFromLine(dateRaw) : new Date().toISOString(),
    });
  }

  return drafts;
}
