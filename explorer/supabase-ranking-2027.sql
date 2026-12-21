-- Run after supabase-explorer.sql and supabase-pilot-2027.sql.
begin;

-- Keep earlier diary entries and enable uploads for all 30 current checkpoints.
alter table public.explorer_visits
    drop constraint if exists explorer_visits_checkpoint_id_check;

alter table public.explorer_visits
    add constraint explorer_visits_checkpoint_id_check check (checkpoint_id in (
        'dom', 'rotehorn', 'hafen', 'stern', 'sternbruecke',
        'wartberg', 'trogbruecke', 'pretzien', 'poemmelte', 'kalimandscharo',
        'hundisburg', 'egeln', 'salzblume', 'leitzkau', 'domplatz',
        'hubbruecke', 'rothensee', 'windmuehle', 'wolmirstedt', 'veltheimsburg',
        'ummendorf', 'altenhausen', 'wanzleben', 'oschersleben', 'hoetensleben',
        'gardelegen', 'bismarckturm-burg', 'jerichow', 'zerbst', 'barby',
        'gradierwerk', 'bernburg', 'ploetzkau', 'koethen'
    ));

create table if not exists public.explorer_ranking_profiles (
    user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
    nickname text not null check (nickname = btrim(nickname) and char_length(nickname) between 2 and 24)
);

alter table public.explorer_ranking_profiles enable row level security;
revoke all on public.explorer_ranking_profiles from public, anon, authenticated;
grant select, delete on public.explorer_ranking_profiles to authenticated;
grant insert (user_id, nickname), update (nickname) on public.explorer_ranking_profiles to authenticated;

drop policy if exists "Manage own ranking profile" on public.explorer_ranking_profiles;
create policy "Manage own ranking profile" on public.explorer_ranking_profiles
    for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

create or replace function public.explorer_ranking_2027()
returns table (place bigint, nickname text, points bigint, checkpoints bigint, is_self boolean)
language sql
stable
security definer
set search_path = ''
as $$
    -- Points derived from 50 + min(25, floor(distance_km)) in challenge.js.
    with checkpoint_points(checkpoint_id, points) as (values
        ('sternbruecke', 50),
        ('wartberg', 60),
        ('trogbruecke', 63),
        ('pretzien', 65),
        ('poemmelte', 67),
        ('kalimandscharo', 72),
        ('hundisburg', 71),
        ('egeln', 73),
        ('salzblume', 62),
        ('leitzkau', 72),
        ('domplatz', 51),
        ('hubbruecke', 50),
        ('rothensee', 62),
        ('windmuehle', 62),
        ('wolmirstedt', 64),
        ('veltheimsburg', 74),
        ('ummendorf', 75),
        ('altenhausen', 75),
        ('wanzleben', 64),
        ('oschersleben', 75),
        ('hoetensleben', 75),
        ('gardelegen', 75),
        ('bismarckturm-burg', 74),
        ('jerichow', 75),
        ('zerbst', 75),
        ('barby', 73),
        ('gradierwerk', 64),
        ('bernburg', 75),
        ('ploetzkau', 75),
        ('koethen', 75)
    ),
    totals as (
        select p.user_id, p.nickname, sum(c.points) as points, count(*) as checkpoints
        from public.explorer_ranking_profiles p
        join public.explorer_visits v on v.user_id = p.user_id
        join checkpoint_points c on c.checkpoint_id = v.checkpoint_id
        where (select auth.uid()) is not null
        group by p.user_id, p.nickname
    )
    select rank() over (order by t.points desc), t.nickname, t.points, t.checkpoints,
           t.user_id = (select auth.uid())
    from totals t
    order by t.points desc, t.nickname, t.user_id;
$$;

revoke execute on function public.explorer_ranking_2027() from public, anon, authenticated;
grant execute on function public.explorer_ranking_2027() to authenticated;

commit;
