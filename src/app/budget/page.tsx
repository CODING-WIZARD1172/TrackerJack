import AppShell from "@/components/AppShell";
import BudgetClient from "@/components/BudgetClient";
import { createClient } from "@/lib/supabase/server";
import type { Expense, MonthlyBudget } from "@/lib/budget";

export default async function BudgetPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [expensesRes, budgetsRes] = await Promise.all([
    supabase.from("expenses").select("*").order("spent_at", { ascending: false }),
    supabase.from("monthly_budgets").select("*"),
  ]);

  return (
    <AppShell title="Budget" userEmail={user?.email}>
      <BudgetClient
        userId={user?.id ?? ""}
        initialExpenses={(expensesRes.data ?? []) as Expense[]}
        initialBudgets={(budgetsRes.data ?? []) as MonthlyBudget[]}
      />
    </AppShell>
  );
}
