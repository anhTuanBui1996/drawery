-- Diagram data moved from MongoDB. Users still live in MongoDB (next-auth),
-- so owner_id / shares hold the Mongo user id as text.
-- The API routes access these tables with the service role key, so RLS is
-- enabled with no policies: anon / authenticated roles get no direct access.

-- ============================================================================
-- Tables
-- ============================================================================

create table public.diagrams (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  owner_id text not null,
  shares text[] not null default '{}',
  is_private boolean not null default false,
  provider text not null default 'SQLServer'
    check (provider in ('SQLServer', 'MySQL', 'PostgreeSQL')),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  type text default 'erd'
);

create index diagrams_owner_id_idx on public.diagrams (owner_id);
create index diagrams_shares_idx on public.diagrams using gin (shares);

-- Nodes / edges are identified by (diagram_id, flow_id), the id used by the flow on the client.
create table public.nodes (
  id uuid primary key default gen_random_uuid(),
  diagram_id uuid not null references public.diagrams (id) on delete cascade,
  flow_id text not null, -- react flow node id
  position jsonb not null,
  index integer not null default 0,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  constraint nodes_diagram_flow_key unique (diagram_id, flow_id)
);

create index nodes_diagram_id_idx on public.nodes (diagram_id);

create table public.edges (
  id uuid primary key default gen_random_uuid(),
  diagram_id uuid not null references public.diagrams (id) on delete cascade,
  flow_id text not null, -- react flow edge id
  source text not null,
  source_handle text,
  target text not null,
  target_handle text,
  index integer not null default 0,
  color text not null,
  relation_type text not null,
  relationship_name text not null,
  is_auto_naming boolean not null default false,
  referential_action_for_update text not null,
  referential_action_for_delete text not null,
  target_selected_primary_or_unique_id text not null default '',
  source_column_ids text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  constraint edges_diagram_flow_key unique (diagram_id, flow_id)
);

create index edges_diagram_id_idx on public.edges (diagram_id);

-- ============================================================================
-- Row level security & privileges
-- ============================================================================

alter table public.diagrams enable row level security;
alter table public.nodes enable row level security;
alter table public.edges enable row level security;

-- Newer Supabase projects don't grant privileges on new public tables automatically.
-- Only the server (secret / service_role key) touches these tables; the browser
-- gets realtime through broadcast and never queries them directly.
grant select, insert, update, delete on public.diagrams to service_role;
grant select, insert, update, delete on public.nodes to service_role;
grant select, insert, update, delete on public.edges to service_role;

revoke all on public.diagrams from anon, authenticated;
revoke all on public.nodes from anon, authenticated;
revoke all on public.edges from anon, authenticated;

-- ============================================================================
-- Realtime
-- ============================================================================

-- Live edits travel client -> client over Broadcast, while the DB is saved
-- every few seconds. DB triggers on nodes / edges would echo stale saved state
-- over newer live state, so only a deleted diagram is announced from the database
-- (private topic "diagram:<id">, event "diagram_changed").
create or replace function public.broadcast_diagram_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  diagram uuid;
begin
  if tg_table_name = 'diagrams' then
    diagram := coalesce(new.id, old.id);
  else
    diagram := coalesce(new.diagram_id, old.diagram_id);
  end if;

  perform realtime.broadcast_changes(
    'diagram:' || diagram::text,
    case tg_table_name
      when 'diagrams' then 'diagram_changed'
      when 'nodes' then 'node_changed'
      else 'edge_changed'
    end,
    tg_op,
    tg_table_name,
    tg_table_schema,
    new,
    old
  );
  return null;
end;
$$;

create trigger diagrams_broadcast after delete
  on public.diagrams for each row execute function public.broadcast_diagram_changes();

-- Auth is next-auth (not Supabase Auth): the browser connects with a short-lived
-- JWT minted by /api/realtime/token (role authenticated, sub = Mongo user id).
-- Mirrors the API rule: a private diagram is only visible to its owner.
-- security definer because diagrams has RLS enabled and no policies.
create or replace function public.can_view_diagram(topic text, uid text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.diagrams d
    where d.id::text = substring(topic from '^diagram:([0-9a-fA-F-]{36})$')
      and (not d.is_private or d.owner_id = uid)
  );
$$;

revoke execute on function public.can_view_diagram(text, text) from public, anon;
grant execute on function public.can_view_diagram(text, text) to authenticated;

create policy "receive diagram broadcasts"
  on realtime.messages for select
  to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and public.can_view_diagram(
      (select realtime.topic()),
      (select auth.jwt() ->> 'sub')
    )
  );

-- Clients may send broadcast messages on topics of diagrams they can view
create policy "send diagram broadcasts"
  on realtime.messages for insert
  to authenticated
  with check (
    realtime.messages.extension = 'broadcast'
    and public.can_view_diagram(
      (select realtime.topic()),
      (select auth.jwt() ->> 'sub')
    )
  );
