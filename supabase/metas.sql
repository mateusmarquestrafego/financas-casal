-- ---------- Metas / cofrinhos ----------
create table if not exists goals (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  name text not null,
  purpose text,
  emoji text not null default '🎯',
  color text not null default '#8b5cf6',
  target_amount numeric(12,2),
  target_month text,
  person_id uuid references auth.users on delete set null,
  monthly_amount numeric(12,2),
  monthly_day int check (monthly_day between 1 and 31),
  start_month text not null,
  skip_months text[] not null default '{}',
  active boolean not null default true,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);

-- depósitos (valor positivo) e retiradas (valor negativo)
create table if not exists goal_moves (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  goal_id uuid not null references goals on delete cascade,
  amount numeric(12,2) not null,
  date date not null,
  month text not null,
  done boolean not null default true,
  auto_month text,               -- preenchido no depósito programado do mês
  person_id uuid references auth.users on delete set null,
  note text,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  unique (goal_id, auto_month)
);
create index if not exists goal_moves_household on goal_moves(household_id, month);

alter table goals enable row level security;
alter table goal_moves enable row level security;
drop policy if exists goals_all on goals;
create policy goals_all on goals for all using (is_member(household_id)) with check (is_member(household_id));
drop policy if exists goal_moves_all on goal_moves;
create policy goal_moves_all on goal_moves for all using (is_member(household_id)) with check (is_member(household_id));

grant select, insert, update, delete on goals, goal_moves to authenticated;

do $$
declare t text;
begin
  foreach t in array array['goals','goal_moves'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table %I', t);
    end if;
  end loop;
end $$;
