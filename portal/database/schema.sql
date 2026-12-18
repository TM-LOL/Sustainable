-- =====================================================================
-- SECoE Management Portal: core database schema, version 1
-- PostgreSQL 15+ (designed for Supabase). Run once in the SQL Editor.
-- Security model: every table has row level security (RLS) switched on, so
-- the database itself refuses requests the user's role is not allowed to make.
-- The browser holds only the public "anon" key; it can never bypass RLS.
-- =====================================================================
create extension if not exists pgcrypto;

-- ---------- types ----------
create type app_role         as enum ('system_admin','director','research_coordinator','finance_officer','principal_investigator','staff');
create type project_category as enum ('internal','external','consultancy','transfer','community');
create type project_status   as enum ('draft','ongoing','completed','inactive','tbc');
create type publish_status   as enum ('internal_only','pending_review','approved','withdrawn');
create type request_status   as enum ('draft','submitted','under_review','approved','rejected','cancelled');
create type equipment_status as enum ('planned','under_procurement','delivered','installed','commissioned','operational');
create type task_status      as enum ('open','in_progress','done');

-- ---------- users and roles ----------
create table profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text,
  full_name  text not null default '',
  role       app_role not null default 'staff',
  active     boolean  not null default false,   -- an administrator must activate every account
  created_at timestamptz not null default now()
);

create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles(id, email, full_name) values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name',''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

create function current_role_name() returns app_role language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and active
$$;
create function has_role(variadic roles app_role[]) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(current_role_name() = any(roles), false)
$$;

-- ---------- research themes (the eight official themes) ----------
create table research_themes (id serial primary key, name text not null unique, sort int not null);
insert into research_themes(name, sort) values
 ('Solar Energy',1),('Hydropower',2),('Geothermal Energy',3),('Wind Energy',4),('Biomass Energy',5),
 ('Energy Efficiency and Storage',6),('Hydrogen Energy',7),('Energy, Environment and Social Science',8);

-- ---------- projects ----------
create table projects (
  id             uuid primary key default gen_random_uuid(),
  category       project_category not null,
  ref            text,                                   -- grant reference, exactly as issued (not unique: some are shared)
  title          text not null,
  funding_source text,
  pi_id          uuid references profiles(id),
  pi_name        text,
  status         project_status not null default 'draft',
  start_date     date,
  end_date       date,
  objectives     text,
  currency       text not null default 'ETB',
  publish_status publish_status not null default 'internal_only',
  public_summary text,
  release_note   text,                                   -- reviewer's note when a release request is returned
  created_by     uuid default auth.uid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create table project_themes  (project_id uuid references projects(id) on delete cascade, theme_id int references research_themes(id), primary key(project_id, theme_id));
create table project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  profile_id uuid references profiles(id),
  person_name text,
  role text not null check (role in ('pi','co_pi','co_investigator','member')),
  check (profile_id is not null or person_name is not null)
);

create function can_see_project(pid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select has_role('system_admin','director','research_coordinator','finance_officer')
      or exists (select 1 from projects p where p.id = pid and p.pi_id = auth.uid())
      or exists (select 1 from project_members m where m.project_id = pid and m.profile_id = auth.uid())
$$;

create function touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
create trigger projects_touch before update on projects for each row execute function touch_updated_at();

-- only coordinators, the director or an administrator may release a record to the public website
create function guard_publish() returns trigger language plpgsql as $$
begin
  if new.publish_status is distinct from old.publish_status
     and new.publish_status in ('approved','withdrawn')
     and not has_role('system_admin','director','research_coordinator') then
    raise exception 'Only an authorized reviewer can approve or withdraw public release';
  end if;
  return new;
end $$;
create trigger projects_guard_publish before update on projects for each row execute function guard_publish();

-- ---------- financial baseline: approved budgets are immutable once locked ----------
create table budget_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  version int not null,
  status text not null default 'draft' check (status in ('draft','locked')),
  reason text,                                  -- required for a revision (version > 1)
  created_by uuid default auth.uid(),
  approved_by uuid,
  approved_at timestamptz,
  unique (project_id, version)
);
create table budget_lines (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references budget_versions(id) on delete cascade,
  category_code text not null,
  description text not null,
  unit text, quantity numeric, days numeric, frequency numeric, unit_cost numeric,
  amount numeric(14,2) not null,
  outside_total boolean not null default false,  -- costs covered by the institution, not part of the grant total
  note text
);
create function budget_immutable() returns trigger language plpgsql as $$
declare v budget_versions; vid uuid;
begin
  vid := case when tg_op = 'DELETE' then old.version_id else new.version_id end;
  if tg_table_name = 'budget_lines' then
    select * into v from budget_versions where id = vid;
    if found and v.status = 'locked' then raise exception 'The approved budget is locked. Create a revision to change it.'; end if;
  else
    if tg_op = 'DELETE' and old.status = 'locked' then raise exception 'A locked budget version cannot be deleted'; end if;
    if tg_op = 'UPDATE' and old.status = 'locked' then raise exception 'A locked budget version cannot be changed'; end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create function budget_versions_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' and old.status = 'locked' then raise exception 'A locked budget version cannot be deleted'; end if;
  if tg_op = 'UPDATE' and old.status = 'locked' then raise exception 'A locked budget version cannot be changed'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger budget_lines_immutable before insert or update or delete on budget_lines for each row execute function budget_immutable();
create trigger budget_versions_immutable before update or delete on budget_versions for each row execute function budget_versions_guard();

-- locking is the formal approval step; a revision (version > 1) needs the director or an administrator
create function lock_budget_version(vid uuid) returns void language plpgsql security definer set search_path = public as $$
declare v budget_versions;
begin
  select * into v from budget_versions where id = vid;
  if not found then raise exception 'Budget version not found'; end if;
  if v.status = 'locked' then raise exception 'Already locked'; end if;
  if v.version = 1 then
    if not has_role('system_admin','director','finance_officer') then raise exception 'Not authorized to approve a budget'; end if;
  else
    if not has_role('system_admin','director') then raise exception 'A budget revision needs director approval'; end if;
    if coalesce(v.reason,'') = '' then raise exception 'A revision needs a recorded reason'; end if;
  end if;
  update budget_versions set status = 'locked', approved_by = auth.uid(), approved_at = now() where id = vid;
end $$;

-- ---------- requests, disbursements, expenditure, liquidation (kept strictly separate) ----------
create table financial_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id),
  line_id uuid references budget_lines(id),
  requested_by uuid not null default auth.uid(),
  description text not null,
  quantity numeric, unit_cost numeric,
  amount numeric(14,2) not null check (amount > 0),
  status request_status not null default 'draft',
  flag_exceeds boolean not null default false,
  flag_reason text,
  reviewed_by uuid, decided_at timestamptz, decision_note text,
  created_at timestamptz not null default now()
);
create function request_checks() returns trigger language plpgsql security definer set search_path = public as $$
declare l budget_lines; ok_proj uuid; locked boolean; used numeric; reasons text[] := '{}';
begin
  if new.line_id is not null then
    select * into l from budget_lines where id = new.line_id;
    select v.project_id, (v.status = 'locked') into ok_proj, locked from budget_versions v where v.id = l.version_id;
    if ok_proj is distinct from new.project_id then raise exception 'The budget line belongs to a different project'; end if;
    if not locked then raise exception 'Requests can only be made against an approved (locked) budget line'; end if;
    select coalesce(sum(amount),0) into used from financial_requests
      where line_id = new.line_id and status = 'approved' and id <> new.id;
    if new.amount > l.amount - used then reasons := array_append(reasons, 'Exceeds the remaining approved amount for this budget line'::text); end if;
    if new.unit_cost is not null and l.unit_cost is not null and new.unit_cost > l.unit_cost then reasons := array_append(reasons, 'Unit cost exceeds the approved unit cost'::text); end if;
    if new.quantity  is not null and l.quantity  is not null and new.quantity  > l.quantity  then reasons := array_append(reasons, 'Quantity exceeds the approved quantity'::text); end if;
  else
    reasons := array_append(reasons, 'Not linked to an approved budget line'::text);
  end if;
  new.flag_exceeds := array_length(reasons,1) is not null;
  new.flag_reason  := array_to_string(reasons,'; ');
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if new.status in ('under_review','approved','rejected') then
      if not has_role('system_admin','director','finance_officer') then raise exception 'Only a reviewer can review or decide a request'; end if;
      new.reviewed_by := auth.uid(); if new.status in ('approved','rejected') then new.decided_at := now(); end if;
    end if;
  end if;
  return new;
end $$;
create trigger financial_requests_checks before insert or update on financial_requests for each row execute function request_checks();

create table disbursements (id uuid primary key default gen_random_uuid(), request_id uuid not null references financial_requests(id), amount numeric(14,2) not null check (amount > 0), disbursed_on date not null default current_date, recorded_by uuid default auth.uid());
create table expenditures (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id),
  request_id uuid references financial_requests(id),
  line_id uuid references budget_lines(id),
  activity text, details text,
  amount numeric(14,2) not null check (amount >= 0),
  spent_on date,                         -- Gregorian date used for display
  original_date text,                    -- the date exactly as recorded (kept for audit)
  original_calendar text not null default 'ethiopian' check (original_calendar in ('ethiopian','gregorian')),
  recorded_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create table liquidations (id uuid primary key default gen_random_uuid(), expenditure_id uuid not null references expenditures(id), amount numeric(14,2) not null check (amount > 0), liquidated_on date not null default current_date, evidence text, recorded_by uuid default auth.uid());

create view project_financial_summary with (security_invoker = true) as
select p.id as project_id, p.title, p.currency,
  (select sum(l.amount) from budget_versions v join budget_lines l on l.version_id = v.id
            where v.project_id = p.id and v.status = 'locked' and not l.outside_total
              and v.version = (select max(version) from budget_versions where project_id = p.id and status = 'locked')) as approved_budget,
  coalesce((select sum(e.amount) from expenditures e where e.project_id = p.id), 0) as spent,
  coalesce((select sum(r.amount) from financial_requests r where r.project_id = p.id and r.status in ('submitted','under_review')), 0) as requested
from projects p;

-- ---------- facilities, activities, outputs, tasks, documents, notifications ----------
create table equipment (
  id uuid primary key default gen_random_uuid(),
  name text not null, identifier text, location text,
  status equipment_status not null default 'planned',   -- never advanced automatically
  status_changed_by uuid, status_changed_at timestamptz,
  notes text, created_at timestamptz not null default now()
);
create function equipment_status_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if not has_role('system_admin','director','research_coordinator') then raise exception 'Only an authorized person can change an equipment status'; end if;
    new.status_changed_by := auth.uid(); new.status_changed_at := now();
  end if;
  return new;
end $$;
create trigger equipment_guard before update on equipment for each row execute function equipment_status_guard();

create table activities (id uuid primary key default gen_random_uuid(), title text not null, type text not null check (type in ('training','seminar','workshop','outreach')), activity_date date, date_text text, venue text, organization text, internal boolean not null default false, topics text, outcome text, publish_status publish_status not null default 'internal_only', created_by uuid default auth.uid());
create table publications (id uuid primary key default gen_random_uuid(), title text not null, authors text, year int, venue text, doi text, type text, project_id uuid references projects(id), publish_status publish_status not null default 'internal_only');
create table tasks (id uuid primary key default gen_random_uuid(), title text not null, assigned_to uuid references profiles(id), due_date date, status task_status not null default 'open', created_by uuid default auth.uid());
create table documents (id uuid primary key default gen_random_uuid(), title text not null, category text not null, storage_path text, project_id uuid references projects(id), uploaded_by uuid default auth.uid(), created_at timestamptz not null default now());
create table notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade, title text not null, body text, read boolean not null default false, created_at timestamptz not null default now());


-- ---------- project progress: milestones and progress notes ----------
create function is_project_lead(pid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select has_role('system_admin','research_coordinator') or exists (select 1 from projects p where p.id = pid and p.pi_id = auth.uid())
$$;
create table project_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  kind text not null check (kind in ('milestone','progress')),
  title text not null,
  body text,
  due_date date,
  done boolean not null default false,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

-- people directory: names and roles only, readable by any active user (used to pick investigators)
create view staff_directory as select id, full_name, role from profiles where active;

-- ---------- public release workflow (rules enforced here, not in the browser) ----------
create function request_public_release(pid uuid) returns void language plpgsql security definer set search_path = public as $$
declare p projects;
begin
  select * into p from projects where id = pid;
  if not found then raise exception 'Project not found'; end if;
  if not (has_role('system_admin','research_coordinator') or p.pi_id = auth.uid()) then raise exception 'You are not authorized to request release of this project'; end if;
  if coalesce(trim(p.public_summary),'') = '' then raise exception 'Add a public summary before requesting public release'; end if;
  if p.publish_status not in ('internal_only','withdrawn') then raise exception 'This record is already in the release process'; end if;
  update projects set publish_status = 'pending_review', release_note = null where id = pid;
end $$;
create function review_public_release(pid uuid, approve boolean, note text default null) returns void language plpgsql security definer set search_path = public as $$
declare p projects;
begin
  if not has_role('system_admin','director','research_coordinator') then raise exception 'Only an authorized reviewer can review a release request'; end if;
  select * into p from projects where id = pid;
  if not found then raise exception 'Project not found'; end if;
  if p.pi_id = auth.uid() then raise exception 'You cannot review your own project. Ask another reviewer'; end if;
  if p.publish_status <> 'pending_review' then raise exception 'This record is not waiting for review'; end if;
  if approve then
    update projects set publish_status = 'approved', release_note = null where id = pid;
  else
    if coalesce(trim(note),'') = '' then raise exception 'Please give a reason when returning a request'; end if;
    update projects set publish_status = 'internal_only', release_note = note where id = pid;
  end if;
end $$;
create function withdraw_public_release(pid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not has_role('system_admin','director','research_coordinator') then raise exception 'Only an authorized reviewer can withdraw a public record'; end if;
  update projects set publish_status = 'withdrawn' where id = pid and publish_status = 'approved';
  if not found then raise exception 'This record is not currently public'; end if;
end $$;
revoke execute on function request_public_release(uuid), review_public_release(uuid, boolean, text), withdraw_public_release(uuid) from public, anon;
grant  execute on function request_public_release(uuid), review_public_release(uuid, boolean, text), withdraw_public_release(uuid) to authenticated;

-- the system must always keep at least one active administrator
create function guard_last_admin() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'system_admin' and old.active and (tg_op = 'DELETE' or new.role <> 'system_admin' or not new.active) then
    if not exists (select 1 from profiles where role = 'system_admin' and active and id <> old.id) then
      raise exception 'At least one active system administrator is required';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger profiles_last_admin before update or delete on profiles for each row execute function guard_last_admin();

-- ---------- audit trail (append-only) ----------
create table audit_log (id bigserial primary key, at timestamptz not null default now(), actor uuid, table_name text not null, row_id text, action text not null, old_row jsonb, new_row jsonb);
create function audit_trigger() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log(actor, table_name, row_id, action, old_row, new_row)
  values (auth.uid(), tg_table_name, coalesce(to_jsonb(new)->>'id', to_jsonb(old)->>'id'), tg_op,
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
do $$ declare t text; begin
  foreach t in array array['profiles','projects','project_members','budget_versions','budget_lines','financial_requests','disbursements','expenditures','liquidations','equipment','activities','publications','tasks','documents','project_updates'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on %1$s for each row execute function audit_trigger()', t);
  end loop;
end $$;
create function audit_no_change() returns trigger language plpgsql as $$ begin raise exception 'The audit log is append-only'; end $$;
create trigger audit_log_append_only before update or delete on audit_log for each row execute function audit_no_change();

-- ---------- controlled sharing with the public website ----------
-- Only approved records, and only these columns, are readable without signing in.
create view public_projects as
  select id, category, ref, title, pi_name, status, public_summary from projects where publish_status = 'approved';
create view public_activities as
  select id, title, type, activity_date, date_text, venue, organization, topics, outcome from activities where publish_status = 'approved';
create view public_publications as
  select id, title, authors, year, venue, doi, type from publications where publish_status = 'approved';

-- ---------- row level security ----------
do $$ declare t text; begin
  foreach t in array array['profiles','research_themes','projects','project_themes','project_members','budget_versions','budget_lines','financial_requests','disbursements','expenditures','liquidations','equipment','activities','publications','tasks','documents','notifications','audit_log','project_updates'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

create policy profiles_read   on profiles for select using (id = auth.uid() or has_role('system_admin','director'));
create policy profiles_admin  on profiles for all    using (has_role('system_admin')) with check (has_role('system_admin'));
create policy themes_read     on research_themes for select using (current_role_name() is not null);

create policy projects_read   on projects for select using (can_see_project(id));
create policy projects_insert on projects for insert with check (has_role('system_admin','research_coordinator') or (has_role('principal_investigator') and pi_id = auth.uid() and status = 'draft' and publish_status = 'internal_only'));
create policy projects_update on projects for update using (has_role('system_admin','research_coordinator') or (pi_id = auth.uid() and status = 'draft'))
                                                with check (has_role('system_admin','research_coordinator') or (pi_id = auth.uid() and status = 'draft'));
create policy projects_delete on projects for delete using (has_role('system_admin'));
create policy ptheme_read     on project_themes  for select using (can_see_project(project_id));
create policy ptheme_write    on project_themes  for all    using (has_role('system_admin','research_coordinator')) with check (has_role('system_admin','research_coordinator'));
create policy pmember_read    on project_members for select using (can_see_project(project_id));
create policy pmember_write   on project_members for all    using (has_role('system_admin','research_coordinator')) with check (has_role('system_admin','research_coordinator'));

create policy bversion_read   on budget_versions for select using (can_see_project(project_id));
create policy bversion_write  on budget_versions for insert with check (has_role('system_admin','director','finance_officer'));
create policy bversion_upd    on budget_versions for update using (has_role('system_admin','director','finance_officer'));
create policy bline_read      on budget_lines for select using (exists (select 1 from budget_versions v where v.id = version_id and can_see_project(v.project_id)));
create policy bline_write     on budget_lines for all    using (has_role('system_admin','director','finance_officer')) with check (has_role('system_admin','director','finance_officer'));

create policy pupd_read       on project_updates for select using (can_see_project(project_id));
create policy pupd_insert     on project_updates for insert with check (is_project_lead(project_id));
create policy pupd_update     on project_updates for update using (is_project_lead(project_id)) with check (is_project_lead(project_id));
create policy pupd_delete     on project_updates for delete using (has_role('system_admin','research_coordinator'));

create policy freq_read       on financial_requests for select using (can_see_project(project_id));
create policy freq_insert     on financial_requests for insert with check (requested_by = auth.uid() and status in ('draft','submitted') and (can_see_project(project_id)));
create policy freq_update     on financial_requests for update using (has_role('system_admin','director','finance_officer') or (requested_by = auth.uid() and status in ('draft','submitted')))
                                                    with check (has_role('system_admin','director','finance_officer') or (requested_by = auth.uid() and status in ('draft','submitted','cancelled')));
create policy disb_read       on disbursements for select using (has_role('system_admin','director','finance_officer'));
create policy disb_write      on disbursements for insert with check (has_role('system_admin','finance_officer'));
create policy exp_read        on expenditures  for select using (can_see_project(project_id));
create policy exp_write       on expenditures  for insert with check (has_role('system_admin','finance_officer'));
create policy liq_read        on liquidations  for select using (has_role('system_admin','director','finance_officer'));
create policy liq_write       on liquidations  for insert with check (has_role('system_admin','finance_officer'));

create policy equip_read      on equipment    for select using (current_role_name() is not null);
create policy equip_write     on equipment    for all    using (has_role('system_admin','director','research_coordinator')) with check (has_role('system_admin','director','research_coordinator'));
create policy act_read        on activities   for select using (current_role_name() is not null);
create policy act_write       on activities   for all    using (has_role('system_admin','research_coordinator') or created_by = auth.uid()) with check (has_role('system_admin','research_coordinator') or created_by = auth.uid());
create policy pub_read        on publications for select using (current_role_name() is not null);
create policy pub_write       on publications for all    using (has_role('system_admin','research_coordinator')) with check (has_role('system_admin','research_coordinator'));
create policy task_read       on tasks        for select using (has_role('system_admin','director','research_coordinator') or assigned_to = auth.uid() or created_by = auth.uid());
create policy task_write      on tasks        for all    using (has_role('system_admin','director','research_coordinator') or created_by = auth.uid()) with check (has_role('system_admin','director','research_coordinator') or created_by = auth.uid());
create policy doc_read        on documents    for select using (has_role('system_admin','director','research_coordinator','finance_officer') or uploaded_by = auth.uid() or (project_id is not null and can_see_project(project_id)));
create policy doc_write       on documents    for insert with check (uploaded_by = auth.uid() and current_role_name() is not null);
create policy notif_own       on notifications for all   using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy audit_read      on audit_log    for select using (has_role('system_admin','director'));

-- ---------- privileges ----------
revoke all on all tables in schema public from anon;
revoke update, delete, truncate on audit_log from authenticated;
grant select on public_projects, public_activities, public_publications to anon, authenticated;
grant select on staff_directory to authenticated;
