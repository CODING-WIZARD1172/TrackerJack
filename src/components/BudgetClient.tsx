"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  FileText,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  type Expense,
  type ExpenseCategory,
  type MonthlyBudget,
  type ParsedExpenseDraft,
  type PaymentMethod,
  CATEGORIES,
  PAYMENT_METHODS,
  formatExpenseDate,
  formatINR,
  formatMonthLabel,
  getCategoryMeta,
  getMonthKey,
  getPaymentMeta,
  parseCSVExpenses,
  parseTextSnippets,
  shiftMonthKey,
  toLocalDateInput,
} from "@/lib/budget";

const QUICK_AMOUNTS = [50, 100, 200, 500] as const;

export default function BudgetClient({
  userId,
  initialExpenses,
  initialBudgets,
}: {
  userId: string;
  initialExpenses: Expense[];
  initialBudgets: MonthlyBudget[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const [expenses, setExpenses] = useState<Expense[]>(initialExpenses);
  const [budgets, setBudgets] = useState<MonthlyBudget[]>(initialBudgets);
  const [monthKey, setMonthKey] = useState<string>(() => getMonthKey());
  const [categoryFilter, setCategoryFilter] = useState<"all" | ExpenseCategory>("all");
  const [toast, setToast] = useState<string | null>(null);

  // Add / Edit Expense Modal
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [amountInput, setAmountInput] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("food");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("paytm_upi");
  const [description, setDescription] = useState("");
  const [dateInput, setDateInput] = useState(() => toLocalDateInput(new Date().toISOString()));
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  // Budget Setup Modal
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [totalLimitInput, setTotalLimitInput] = useState("");
  const [catLimitsInput, setCatLimitsInput] = useState<Record<ExpenseCategory, string>>({
    food: "",
    commute: "",
    hostel_bills: "",
    academics: "",
    misc: "",
  });

  // Paytm / CSV Import Modal
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [drafts, setDrafts] = useState<ParsedExpenseDraft[]>([]);

  useEffect(() => {
    try {
      const savedCat = localStorage.getItem("lastExpenseCategory") as ExpenseCategory | null;
      const savedMethod = localStorage.getItem("lastPaymentMethod") as PaymentMethod | null;
      if (savedCat && CATEGORIES.some((c) => c.key === savedCat)) setCategory(savedCat);
      if (savedMethod && PAYMENT_METHODS.some((m) => m.key === savedMethod)) {
        setPaymentMethod(savedMethod);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2400);
  };

  const currentBudget = useMemo(() => {
    return budgets.find((b) => b.month_key === monthKey) ?? null;
  }, [budgets, monthKey]);

  const monthExpenses = useMemo(() => {
    return expenses
      .filter((e) => getMonthKey(new Date(e.spent_at)) === monthKey)
      .sort((a, b) => new Date(b.spent_at).getTime() - new Date(a.spent_at).getTime());
  }, [expenses, monthKey]);

  const totalSpent = useMemo(() => {
    return monthExpenses.reduce((sum, e) => sum + Number(e.amount_inr || 0), 0);
  }, [monthExpenses]);

  const spentByCategory = useMemo(() => {
    const map: Record<ExpenseCategory, number> = {
      food: 0,
      commute: 0,
      hostel_bills: 0,
      academics: 0,
      misc: 0,
    };
    for (const e of monthExpenses) {
      map[e.category] = (map[e.category] ?? 0) + Number(e.amount_inr || 0);
    }
    return map;
  }, [monthExpenses]);

  const filteredExpenses = useMemo(() => {
    if (categoryFilter === "all") return monthExpenses;
    return monthExpenses.filter((e) => e.category === categoryFilter);
  }, [monthExpenses, categoryFilter]);

  const totalLimit = Number(currentBudget?.total_limit_inr ?? 0);
  const overallPct = totalLimit > 0 ? (totalSpent / totalLimit) * 100 : 0;
  const isOverBudget = totalLimit > 0 && totalSpent > totalLimit;
  const isNearBudget = totalLimit > 0 && !isOverBudget && overallPct >= 80;

  const openAddExpense = () => {
    setEditingExpense(null);
    setAmountInput("");
    setDescription("");
    setDateInput(toLocalDateInput(new Date().toISOString()));
    setErrorMsg(null);
    setExpenseModalOpen(true);
    setTimeout(() => amountRef.current?.focus(), 80);
  };

  const openEditExpense = (e: Expense) => {
    setEditingExpense(e);
    setAmountInput(String(e.amount_inr));
    setCategory(e.category);
    setPaymentMethod(e.payment_method);
    setDescription(e.description);
    setDateInput(toLocalDateInput(e.spent_at));
    setErrorMsg(null);
    setExpenseModalOpen(true);
  };

  const handleSaveExpense = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const amount = Number(amountInput);
    if (!amount || amount <= 0) {
      setErrorMsg("Enter a valid amount greater than 0.");
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    const spentAtISO = new Date(`${dateInput}T12:00:00`).toISOString();

    try {
      localStorage.setItem("lastExpenseCategory", category);
      localStorage.setItem("lastPaymentMethod", paymentMethod);
    } catch {
      // Ignore storage errors
    }

    const payload = {
      amount_inr: Math.round(amount * 100) / 100,
      category,
      payment_method: paymentMethod,
      description: description.trim() || getCategoryMeta(category).label,
      spent_at: spentAtISO,
    };

    if (editingExpense) {
      const { data, error } = await supabase
        .from("expenses")
        .update(payload)
        .eq("id", editingExpense.id)
        .select()
        .single();
      if (error || !data) {
        setErrorMsg(error?.message ?? "Couldn't update expense.");
      } else {
        setExpenses((prev) =>
          prev.map((x) => (x.id === editingExpense.id ? (data as Expense) : x))
        );
        setExpenseModalOpen(false);
        showToast("Expense updated");
      }
    } else {
      const { data, error } = await supabase
        .from("expenses")
        .insert({ ...payload, user_id: userId, source: "manual" })
        .select()
        .single();
      if (error || !data) {
        setErrorMsg(error?.message ?? "Couldn't save expense.");
      } else {
        setExpenses((prev) => [data as Expense, ...prev]);
        setMonthKey(getMonthKey(new Date(spentAtISO)));
        setExpenseModalOpen(false);
        showToast(`Saved ${formatINR(payload.amount_inr)}`);
      }
    }
    setSaving(false);
  };

  const handleDeleteExpense = async (id: string) => {
    const prev = expenses;
    setExpenses((list) => list.filter((e) => e.id !== id));
    const { error } = await supabase.from("expenses").delete().eq("id", id);
    if (error) {
      setExpenses(prev);
      showToast("Couldn't delete expense.");
    }
  };

  const openBudgetModal = () => {
    setTotalLimitInput(totalLimit > 0 ? String(totalLimit) : "");
    const limits = currentBudget?.category_limits ?? {};
    setCatLimitsInput({
      food: limits.food ? String(limits.food) : "",
      commute: limits.commute ? String(limits.commute) : "",
      hostel_bills: limits.hostel_bills ? String(limits.hostel_bills) : "",
      academics: limits.academics ? String(limits.academics) : "",
      misc: limits.misc ? String(limits.misc) : "",
    });
    setErrorMsg(null);
    setBudgetModalOpen(true);
  };

  const handleSaveBudget = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setSaving(true);
    setErrorMsg(null);

    const parsedTotal = Math.max(0, Number(totalLimitInput) || 0);
    const parsedCats: Record<ExpenseCategory, number> = {
      food: Math.max(0, Number(catLimitsInput.food) || 0),
      commute: Math.max(0, Number(catLimitsInput.commute) || 0),
      hostel_bills: Math.max(0, Number(catLimitsInput.hostel_bills) || 0),
      academics: Math.max(0, Number(catLimitsInput.academics) || 0),
      misc: Math.max(0, Number(catLimitsInput.misc) || 0),
    };

    const { data, error } = await supabase
      .from("monthly_budgets")
      .upsert(
        {
          user_id: userId,
          month_key: monthKey,
          total_limit_inr: parsedTotal,
          category_limits: parsedCats,
        },
        { onConflict: "user_id,month_key" }
      )
      .select()
      .single();

    if (error || !data) {
      setErrorMsg(error?.message ?? "Couldn't save budget.");
    } else {
      setBudgets((prev) => {
        const exists = prev.some((b) => b.month_key === monthKey);
        if (exists) {
          return prev.map((b) =>
            b.month_key === monthKey ? (data as MonthlyBudget) : b
          );
        }
        return [...prev, data as MonthlyBudget];
      });
      setBudgetModalOpen(false);
      showToast("Budget saved");
    }
    setSaving(false);
  };

  const handleParseText = () => {
    const parsed = parseTextSnippets(importText);
    if (parsed.length === 0) {
      showToast("No valid amounts found—try e.g. 'Paid Rs.140 to Canteen via Paytm UPI'");
      return;
    }
    setDrafts(parsed);
  };

  const handleCSVUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseCSVExpenses(text);
    if (parsed.length === 0) {
      showToast("Couldn't detect Amount column in CSV.");
    } else {
      setDrafts(parsed);
    }
    ev.target.value = "";
  };

  const handleImportSelected = async () => {
    const toSave = drafts.filter((d) => d.selected && d.amount_inr > 0);
    if (toSave.length === 0) return;

    setSaving(true);
    const rows = toSave.map((d) => ({
      user_id: userId,
      amount_inr: d.amount_inr,
      category: d.category,
      payment_method: d.payment_method,
      description: d.description,
      spent_at: d.spent_at,
      source: "import" as const,
    }));

    const { data, error } = await supabase.from("expenses").insert(rows).select();
    if (error || !data) {
      showToast(error?.message ?? "Import failed.");
    } else {
      setExpenses((prev) => [...(data as Expense[]), ...prev]);
      setImportModalOpen(false);
      setImportText("");
      setDrafts([]);
      showToast(`Imported ${data.length} expenses`);
    }
    setSaving(false);
  };

  return (
    <div className="space-y-4">
      {toast && (
        <div className="fixed left-1/2 top-16 z-50 w-max max-w-[90vw] -translate-x-1/2 rounded-full bg-slate-900 px-4 py-1.5 text-center text-xs font-medium text-white shadow-lg dark:bg-slate-100 dark:text-slate-900">
          {toast}
        </div>
      )}

      {/* Month Switcher */}
      <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
        <button
          onClick={() => setMonthKey(shiftMonthKey(monthKey, -1))}
          aria-label="Previous month"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="text-sm font-semibold">{formatMonthLabel(monthKey)}</span>
        <button
          onClick={() => setMonthKey(shiftMonthKey(monthKey, 1))}
          aria-label="Next month"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Overall Monthly Summary Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Spent this month
            </p>
            <p className="mt-1 text-2xl font-bold tracking-tight">
              {formatINR(totalSpent)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {totalLimit > 0
                ? isOverBudget
                  ? `Over by ${formatINR(totalSpent - totalLimit)} of ${formatINR(totalLimit)}`
                  : `${formatINR(totalLimit - totalSpent)} left of ${formatINR(totalLimit)}`
                : "No monthly cap set yet"}
            </p>
          </div>
          <button
            onClick={openBudgetModal}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Set Budget
          </button>
        </div>

        {totalLimit > 0 && (
          <div className="mt-3">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.min(100, overallPct)}%`,
                  backgroundColor: isOverBudget
                    ? "#e11d48"
                    : isNearBudget
                      ? "#f59e0b"
                      : "#10b981",
                }}
              />
            </div>
            {(isOverBudget || isNearBudget) && (
              <div
                className={`mt-2 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                  isOverBudget
                    ? "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                    : "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {isOverBudget
                  ? "Monthly budget exceeded"
                  : `${overallPct.toFixed(0)}% of monthly budget used`}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-2">
        <button
          onClick={openAddExpense}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white shadow-xs active:scale-[0.99]"
        >
          <Plus className="h-4 w-4" />
          Add Expense
        </button>
        <button
          onClick={() => {
            setDrafts([]);
            setImportModalOpen(true);
          }}
          className="flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <Upload className="h-3.5 w-3.5" />
          Import
        </button>
      </div>

      {/* Category Progress Breakdown */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          By Category
        </h2>
        <div className="space-y-2.5">
          {CATEGORIES.map((cat) => {
            const spent = spentByCategory[cat.key] ?? 0;
            const limit = Number(currentBudget?.category_limits?.[cat.key] ?? 0);
            const pct = limit > 0 ? (spent / limit) * 100 : totalSpent > 0 ? (spent / totalSpent) * 100 : 0;
            const over = limit > 0 && spent > limit;
            const warn = limit > 0 && !over && pct >= 80;

            return (
              <button
                key={cat.key}
                type="button"
                onClick={() =>
                  setCategoryFilter(categoryFilter === cat.key ? "all" : cat.key)
                }
                className="w-full text-left"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    {cat.label}
                  </span>
                  <span
                    className={`font-semibold ${
                      over
                        ? "text-rose-600 dark:text-rose-400"
                        : warn
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-slate-700 dark:text-slate-200"
                    }`}
                  >
                    {formatINR(spent)}
                    {limit > 0 ? ` / ${formatINR(limit)}` : ""}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, pct)}%`,
                      backgroundColor: over
                        ? "#e11d48"
                        : warn
                          ? "#f59e0b"
                          : cat.color,
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Wrapped Filter Pills (no scrollbar) */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          onClick={() => setCategoryFilter("all")}
          className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
            categoryFilter === "all"
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
          }`}
        >
          All ({monthExpenses.length})
        </button>
        {CATEGORIES.map((c) => (
          <button
            key={c.key}
            onClick={() => setCategoryFilter(c.key)}
            className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
              categoryFilter === c.key
                ? "bg-indigo-600 text-white"
                : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Expense List */}
      {filteredExpenses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm font-semibold">No expenses logged</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Tap &ldquo;Add Expense&rdquo; for 2-second logging or &ldquo;Import&rdquo; to
            paste Paytm UPI SMS lines or a CSV statement.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredExpenses.map((e) => {
            const catMeta = getCategoryMeta(e.category);
            const payMeta = getPaymentMeta(e.payment_method);

            return (
              <div
                key={e.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{e.description}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className={`rounded-md px-1.5 py-0.5 font-semibold ${catMeta.badgeClass}`}>
                      {catMeta.label}
                    </span>
                    <span className={`rounded-md border px-1.5 py-0.5 font-medium ${payMeta.badgeClass}`}>
                      {payMeta.shortLabel}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {formatExpenseDate(e.spent_at)}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="mr-1 text-sm font-bold">{formatINR(e.amount_inr)}</span>
                  <button
                    onClick={() => openEditExpense(e)}
                    aria-label="Edit expense"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => handleDeleteExpense(e.id)}
                    aria-label="Delete expense"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* QUICK-ADD / EDIT EXPENSE MODAL */}
      {expenseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs">
          <form
            onSubmit={handleSaveExpense}
            className="safe-pb max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingExpense ? "Edit Expense" : "Quick Add Expense"}
              </h3>
              <button
                type="button"
                onClick={() => setExpenseModalOpen(false)}
                className="rounded-full p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Amount (₹)
                </label>
                <input
                  ref={amountRef}
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="0"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xl font-bold outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {QUICK_AMOUNTS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setAmountInput(String(amt))}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      ₹{amt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Category
                </label>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => setCategory(c.key)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                        category === c.key
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Payment Method
                </label>
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  {PAYMENT_METHODS.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setPaymentMethod(m.key)}
                      className={`rounded-lg border py-2 text-xs font-semibold ${
                        paymentMethod === m.key
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Note / Merchant
                  </label>
                  <input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Canteen, Metro, Xerox..."
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={dateInput}
                    onChange={(e) => setDateInput(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              {errorMsg && (
                <p className="rounded-lg bg-rose-50 p-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white active:scale-[0.99] disabled:opacity-60"
              >
                {saving
                  ? "Saving..."
                  : editingExpense
                    ? "Save Changes"
                    : "Save Expense"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SET MONTHLY BUDGET MODAL */}
      {budgetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs">
          <form
            onSubmit={handleSaveBudget}
            className="safe-pb max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                Budget for {formatMonthLabel(monthKey)}
              </h3>
              <button
                type="button"
                onClick={() => setBudgetModalOpen(false)}
                className="rounded-full p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Total Monthly Limit (₹)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={totalLimitInput}
                  onChange={(e) => setTotalLimitInput(e.target.value)}
                  placeholder="6000"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                  Category Caps (optional)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {CATEGORIES.map((c) => (
                    <div key={c.key}>
                      <span className="text-[10px] text-slate-400">{c.label}</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={catLimitsInput[c.key]}
                        onChange={(e) =>
                          setCatLimitsInput((prev) => ({
                            ...prev,
                            [c.key]: e.target.value,
                          }))
                        }
                        placeholder="0"
                        className="mt-0.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {errorMsg && (
                <p className="rounded-lg bg-rose-50 p-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white active:scale-[0.99] disabled:opacity-60"
              >
                {saving ? "Saving..." : "Save Budget"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PAYTM TEXT / CSV IMPORT MODAL */}
      {importModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs">
          <div className="safe-pb max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Paytm / CSV Quick Import</h3>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="rounded-full p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {drafts.length === 0 ? (
              <div className="mt-4 space-y-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Paste UPI/Paytm SMS or notification lines (one per line), or upload a
                  Paytm Passbook CSV export.
                </p>
                <textarea
                  rows={4}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder={"Paid Rs.145 to Canteen via Paytm UPI\nSent ₹80 to Rapido Auto on 19/12/2026\nPaid ₹60 for Xerox cash"}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={handleParseText}
                  disabled={!importText.trim()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
                >
                  <FileText className="h-4 w-4" />
                  Parse Text Lines
                </button>
                <label className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 py-2.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <Upload className="h-4 w-4" />
                  Or Upload CSV File
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={handleCSVUpload}
                  />
                </label>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Review {drafts.length} detected transactions before saving:
                </p>
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {drafts.map((d) => (
                    <div
                      key={d.tempId}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex min-w-0 flex-1 items-center gap-2 text-xs font-semibold">
                          <input
                            type="checkbox"
                            checked={d.selected}
                            onChange={(ev) =>
                              setDrafts((prev) =>
                                prev.map((x) =>
                                  x.tempId === d.tempId
                                    ? { ...x, selected: ev.target.checked }
                                    : x
                                )
                              )
                            }
                            className="h-4 w-4 rounded accent-indigo-600"
                          />
                          <span className="truncate">{d.description}</span>
                        </label>
                        <span className="shrink-0 text-xs font-bold">
                          {formatINR(d.amount_inr)}
                        </span>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        <select
                          value={d.category}
                          onChange={(ev) =>
                            setDrafts((prev) =>
                              prev.map((x) =>
                                x.tempId === d.tempId
                                  ? { ...x, category: ev.target.value as ExpenseCategory }
                                  : x
                              )
                            )
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-600 dark:bg-slate-900"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c.key} value={c.key}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                        <select
                          value={d.payment_method}
                          onChange={(ev) =>
                            setDrafts((prev) =>
                              prev.map((x) =>
                                x.tempId === d.tempId
                                  ? { ...x, payment_method: ev.target.value as PaymentMethod }
                                  : x
                              )
                            )
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-600 dark:bg-slate-900"
                        >
                          {PAYMENT_METHODS.map((m) => (
                            <option key={m.key} value={m.key}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDrafts([])}
                    className="rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={saving || drafts.filter((d) => d.selected).length === 0}
                    onClick={handleImportSelected}
                    className="rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {saving
                      ? "Saving..."
                      : `Save ${drafts.filter((d) => d.selected).length} Items`}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
