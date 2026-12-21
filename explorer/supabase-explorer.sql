-- Run in the Supabase SQL Editor for the Explorer project.
begin;

create table if not exists public.explorer_visits (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    checkpoint_id text not null check (checkpoint_id in ('dom', 'rotehorn', 'hafen', 'stern')),
    photo text not null check (
        photo like 'data:image/jpeg;base64,%' and octet_length(photo) <= 524288
    ),
    collected_at timestamptz not null default now(),
    primary key (user_id, checkpoint_id)
);

alter table public.explorer_visits enable row level security;
revoke all on public.explorer_visits from public, anon, authenticated;
grant select on public.explorer_visits to authenticated;
grant insert (user_id, checkpoint_id, photo) on public.explorer_visits to authenticated;

drop policy if exists "Read own Explorer visits" on public.explorer_visits;
create policy "Read own Explorer visits" on public.explorer_visits
    for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Create own Explorer visits" on public.explorer_visits;
create policy "Create own Explorer visits" on public.explorer_visits
    for insert to authenticated with check ((select auth.uid()) = user_id);

commit;
