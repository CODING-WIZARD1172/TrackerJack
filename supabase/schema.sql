-- College Tracker: Complete Schema (Phases 1-4)
-- Run this once in your Supabase SQL Editor.

-- 1. Courses
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  code text not null default '',
  target_pct integer not null default 75 check (target_pct between 1 and 100),
  initial_present integer not null default 0 check (initial_present >= 0),
  initial_absent integer not null default 0 check (initial_absent >= 0),
  initial_duty_leave integer not null default 0 check (initial_duty_leave >= 0),
  color text not null default '#4f46e5',
  created_at timestamptz not null default now()
);

-- 2. Weekly Timetable Slots (0 = Sunday ... 6 = Saturday)
create table if not exists public.timetable_slots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  day_of_week integer not null check (day_of_week between 0 and 6),
  start_time time not null,
  end_time time not null,
  room text not null default '',
  created_at timestamptz not null default now()
);

-- 3. Attendance Logs
create table if not exists public.attendance_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  slot_id uuid references public.timetable_slots(id) on delete set null,
  date date not null,
  status text not null check (status in ('present', 'absent', 'duty_leave', 'cancelled')),
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_attendance_logs_user_date on public.attendance_logs(user_id, date);

-- 4. Reminders (Exams, Projects, Assignments, Labs, Events)
create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid references public.courses(id) on delete set null,
  title text not null,
  type text not null check (type in ('exam', 'assignment', 'project', 'lab', 'event')),
  due_at timestamptz not null,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  notify_before_mins integer not null default 1440,
  is_completed boolean not null default false,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_reminders_user_due on public.reminders(user_id, due_at);

-- 5. Monthly Budgets
create table if not exists public.monthly_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  month_key text not null, -- Format: 'YYYY-MM'
  total_limit_inr numeric(10, 2) not null default 0,
  category_limits jsonb not null default '{"food":0,"commute":0,"hostel_bills":0,"academics":0,"misc":0}'::jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, month_key)
);

-- 6. Expenses (Paytm-friendly workflow)
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount_inr numeric(10, 2) not null check (amount_inr > 0),
  category text not null check (category in ('food', 'commute', 'hostel_bills', 'academics', 'misc')),
  payment_method text not null default 'paytm_upi' check (payment_method in ('paytm_upi', 'paytm_wallet', 'cash', 'card')),
  description text not null default '',
  spent_at timestamptz not null default now(),
  source text not null default 'manual' check (source in ('manual', 'import')),
  created_at timestamptz not null default now()
);

create index if not exists idx_expenses_user_spent on public.expenses(user_id, spent_at desc);

-- 7. Web Push Subscriptions (iOS Home Screen PWA notifications)
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security (RLS)
alter table public.courses enable row level security;
alter table public.timetable_slots enable row level security;
alter table public.attendance_logs enable row level security;
alter table public.reminders enable row level security;
alter table public.monthly_budgets enable row level security;
alter table public.expenses enable row level security;
alter table public.push_subscriptions enable row level security;

-- RLS Policies: Users can only access their own rows
create policy "Users manage own courses" on public.courses for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own timetable_slots" on public.timetable_slots for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own attendance_logs" on public.attendance_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own reminders" on public.reminders for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own monthly_budgets" on public.monthly_budgets for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own expenses" on public.expenses for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own push_subscriptions" on public.push_subscriptions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
