-- =====================================================================
-- Finanças do Casal — banco de dados (Supabase / PostgreSQL)
-- Cole TUDO no Supabase: SQL Editor > New query > Run.
-- Pode rodar de novo sem problema (é idempotente).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Lar (a conta conjunta do casal) ----------
create table if not exists households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text unique not null default upper(substr(md5(random()::text), 1, 6)),
  created_at timestamptz not null default now()
);

create table if not exists members (
  household_id uuid not null references households on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  display_name text not null,
  color text not null default '#8b5cf6',
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
create unique index if not exists members_one_household on members(user_id);

create or replace function is_member(hid uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from members where household_id = hid and user_id = auth.uid())
$$;

-- ---------- Cartões ----------
create table if not exists cards (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  name text not null,
  owner_id uuid,
  closing_day int not null check (closing_day between 1 and 31),
  due_day int not null check (due_day between 1 and 31),
  credit_limit numeric(12,2),
  color text,
  created_at timestamptz not null default now()
);

-- ---------- Contas fixas / receitas recorrentes ----------
create table if not exists recurrings (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  kind text not null check (kind in ('income','expense')),
  description text not null,
  amount numeric(12,2) not null,
  category text not null,
  day int not null check (day between 1 and 31),
  person_id uuid,
  card_id uuid references cards on delete set null,
  start_month text not null,
  end_month text,
  active boolean not null default true,
  skip_months text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- ---------- Empréstimos / financiamentos ----------
create table if not exists loans (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  kind text not null default 'emprestimo',
  description text not null,
  lender text,
  installment_amount numeric(12,2) not null,
  installments int not null,
  paid_before int not null default 0,
  first_month text not null,
  due_day int not null,
  person_id uuid,
  created_at timestamptz not null default now()
);

-- ---------- Lançamentos (receitas e despesas) ----------
create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  kind text not null check (kind in ('income','expense')),
  description text not null,
  amount numeric(12,2) not null,
  category text not null,
  date date not null,
  month text not null,              -- mês em que impacta (para cartão: mês da fatura)
  paid boolean not null default false,
  person_id uuid,                   -- null = do casal
  created_by uuid,
  card_id uuid references cards on delete cascade,
  group_id uuid,                    -- compras parceladas
  installment int,
  installments int,
  recurring_id uuid references recurrings on delete set null,
  loan_id uuid references loans on delete cascade,
  created_at timestamptz not null default now(),
  unique (recurring_id, month)
);
create index if not exists tx_household_month on transactions(household_id, month);

-- ---------- Orçamentos por categoria ----------
create table if not exists budgets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  category text not null,
  amount numeric(12,2) not null,
  unique (household_id, category)
);

-- ---------- Atualizações (colunas novas) ----------
-- Receita eventual: aparece para dar check, mas só soma depois de recebida
alter table recurrings add column if not exists eventual boolean not null default false;
alter table transactions add column if not exists eventual boolean not null default false;

-- ---------- Segurança: cada casal só enxerga os próprios dados ----------
alter table households   enable row level security;
alter table members      enable row level security;
alter table cards        enable row level security;
alter table recurrings   enable row level security;
alter table loans        enable row level security;
alter table transactions enable row level security;
alter table budgets      enable row level security;

drop policy if exists hh_select on households;
create policy hh_select on households for select using (is_member(id));
drop policy if exists hh_update on households;
create policy hh_update on households for update using (is_member(id)) with check (is_member(id));

drop policy if exists mem_select on members;
create policy mem_select on members for select using (is_member(household_id));
drop policy if exists mem_update on members;
create policy mem_update on members for update using (user_id = auth.uid()) with check (user_id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['cards','recurrings','loans','transactions','budgets'] loop
    execute format('drop policy if exists %I_all on %I', t, t);
    execute format('create policy %I_all on %I for all using (is_member(household_id)) with check (is_member(household_id))', t, t);
  end loop;
end $$;

-- ---------- Funções: criar lar / entrar com código / sair ----------
create or replace function create_household(p_name text, p_display_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  if auth.uid() is null then raise exception 'Faça login primeiro'; end if;
  if exists (select 1 from members where user_id = auth.uid()) then raise exception 'Você já participa de um lar'; end if;
  insert into households(name) values (p_name) returning id into hid;
  insert into members(household_id, user_id, display_name, color) values (hid, auth.uid(), p_display_name, '#8b5cf6');
  return hid;
end $$;

create or replace function join_household(p_code text, p_display_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  if auth.uid() is null then raise exception 'Faça login primeiro'; end if;
  select id into hid from households where invite_code = upper(trim(p_code));
  if hid is null then raise exception 'Código de convite inválido'; end if;
  if exists (select 1 from members where user_id = auth.uid() and household_id <> hid) then
    raise exception 'Você já participa de outro lar';
  end if;
  insert into members(household_id, user_id, display_name, color)
  values (hid, auth.uid(), p_display_name, '#10b981')
  on conflict do nothing;
  return hid;
end $$;

create or replace function leave_household() returns void
language sql security definer set search_path = public as $$
  delete from members where user_id = auth.uid();
$$;

revoke all on function create_household(text, text) from public, anon;
revoke all on function join_household(text, text) from public, anon;
revoke all on function leave_household() from public, anon;
grant execute on function create_household(text, text) to authenticated;
grant execute on function join_household(text, text) to authenticated;
grant execute on function leave_household() to authenticated;
grant execute on function is_member(uuid) to authenticated;

-- ---------- Tempo real (um lança, o outro vê na hora) ----------
do $$
declare t text;
begin
  foreach t in array array['transactions','cards','recurrings','loans','budgets','members'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table %I', t);
    end if;
  end loop;
end $$;

-- ---------- Permissões da API para usuários logados ----------
grant usage on schema public to authenticated;
grant select, insert, update, delete on households, members, cards, recurrings, loans, transactions, budgets to authenticated;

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
