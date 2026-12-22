-- Run after supabase-explorer.sql and supabase-pilot-2027.sql.
begin;

-- Only assign administrators through the SQL Editor. Do not use editable user metadata for roles.
create table if not exists public.explorer_admins (
    user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.explorer_admins enable row level security;
revoke all on public.explorer_admins from public, anon, authenticated;

-- After running this script, grant access with the UID from Authentication > Users:
-- insert into public.explorer_admins (user_id) values ('DEINE-USER-UID') on conflict do nothing;
create or replace function public.explorer_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.explorer_admins a where a.user_id = (select auth.uid())
    );
$$;
revoke execute on function public.explorer_is_admin() from public, anon, authenticated;
grant execute on function public.explorer_is_admin() to authenticated;

-- Suggestions are private and separate from the published checkpoint catalog.
create table if not exists public.explorer_suggestions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    place_name text not null check (char_length(btrim(place_name)) between 1 and 100),
    location_hint text not null check (char_length(btrim(location_hint)) between 1 and 300),
    reason text not null check (char_length(btrim(reason)) between 1 and 600),
    status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
    submitted_at timestamptz not null default now()
);

alter table public.explorer_suggestions enable row level security;
revoke all on public.explorer_suggestions from public, anon, authenticated;
grant select on public.explorer_suggestions to authenticated;
grant insert (place_name, location_hint, reason) on public.explorer_suggestions to authenticated;

drop policy if exists "Read own suggestions or review as Explorer admin" on public.explorer_suggestions;
create policy "Read own suggestions or review as Explorer admin" on public.explorer_suggestions
    for select to authenticated using ((select auth.uid()) = user_id or (select public.explorer_is_admin()));

drop policy if exists "Submit own Explorer suggestion" on public.explorer_suggestions;
create policy "Submit own Explorer suggestion" on public.explorer_suggestions
    for insert to authenticated with check ((select auth.uid()) = user_id and status = 'pending');

create or replace function public.explorer_decide_suggestion(p_suggestion_id uuid, p_accept boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
    if not public.explorer_is_admin() then
        raise insufficient_privilege using message = 'Explorer administrator required';
    end if;
    if p_accept is null then
        return false;
    end if;

    update public.explorer_suggestions
    set status = case when p_accept then 'accepted' else 'declined' end
    where id = p_suggestion_id and status = 'pending';
    return found;
end;
$$;
revoke execute on function public.explorer_decide_suggestion(uuid, boolean) from public, anon, authenticated;
grant execute on function public.explorer_decide_suggestion(uuid, boolean) to authenticated;

create table if not exists public.explorer_checkpoints (
    id text primary key default gen_random_uuid()::text,
    sort_order bigint generated always as identity,
    name text not null check (char_length(btrim(name)) between 1 and 100),
    category text not null check (char_length(btrim(category)) between 1 and 80),
    lat double precision not null check (lat between -90 and 90),
    lon double precision not null check (lon between -180 and 180),
    radius integer not null check (radius between 10 and 2000),
    description text not null check (char_length(btrim(description)) between 1 and 600),
    checkpoint_type text not null default 'single' check (checkpoint_type in ('single', 'time_window')),
    window_start time,
    window_end time,
    active boolean not null default true,
    -- Legacy value kept for older clients. New rankings use explorer_score below.
    points integer generated always as (
        50 + least(25, floor(12742 * asin(sqrt(least(1.0,
            power(sin(radians(lat - 52.11629) / 2), 2)
            + cos(radians(52.11629::double precision)) * cos(radians(lat))
              * power(sin(radians(lon - 11.63188) / 2), 2)
        ))))::integer)
    ) stored
);
alter table public.explorer_checkpoints
    add column if not exists collection_id uuid,
    add column if not exists collection_name text,
    add column if not exists checkpoint_type text not null default 'single',
    add column if not exists window_start time,
    add column if not exists window_end time;
alter table public.explorer_checkpoints
    drop constraint if exists explorer_checkpoint_window_check,
    add constraint explorer_checkpoint_window_check check (
        (checkpoint_type = 'single' and window_start is null and window_end is null)
        or (checkpoint_type = 'time_window' and window_start is not null and window_end is not null
            and window_start <> window_end)
    );

-- Only this admin RPC can set collection membership. Publish all stops atomically.
create or replace function public.explorer_add_collection(
    p_name text, p_category text, p_description text, p_radius integer, p_stops jsonb
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
    collection uuid := gen_random_uuid();
begin
    if not public.explorer_is_admin() then
        raise insufficient_privilege using message = 'Explorer administrator required';
    end if;
    if p_name is null or char_length(btrim(p_name)) not between 1 and 100
       or p_stops is null or jsonb_array_length(p_stops) < 2
       or (select count(distinct (s.lat,s.lon)) from jsonb_to_recordset(p_stops)
           as s(lat double precision, lon double precision)) <> jsonb_array_length(p_stops) then
        raise exception 'Invalid collection or duplicate coordinates';
    end if;
    insert into public.explorer_checkpoints
        (collection_id, collection_name, name, category, description, radius, lat, lon)
    select collection, btrim(p_name), btrim(s.name), p_category, p_description, p_radius, s.lat, s.lon
    from jsonb_to_recordset(p_stops) as s(name text, lat double precision, lon double precision);
    return collection;
end;
$$;
revoke execute on function public.explorer_add_collection(text,text,text,integer,jsonb) from public, anon;
grant execute on function public.explorer_add_collection(text,text,text,integer,jsonb) to authenticated;

alter table public.explorer_checkpoints enable row level security;
revoke all on public.explorer_checkpoints from public, anon, authenticated;
grant select on public.explorer_checkpoints to authenticated;
grant insert (name, category, lat, lon, radius, description, checkpoint_type, window_start, window_end) on public.explorer_checkpoints to authenticated;

drop policy if exists "Read active Explorer checkpoints" on public.explorer_checkpoints;
create policy "Read active Explorer checkpoints" on public.explorer_checkpoints
    for select to authenticated using (active);
drop policy if exists "Add Explorer checkpoints as admin" on public.explorer_checkpoints;
create policy "Add Explorer checkpoints as admin" on public.explorer_checkpoints
    for insert to authenticated with check ((select public.explorer_is_admin()));

insert into public.explorer_checkpoints (id, name, category, lat, lon, radius, description) values
    ('sternbruecke', 'Sternbrücke', 'Magdeburg · Brückenbau', 52.11629, 11.63188, 100, 'Fotografiere den Brückenbogen vom Westufer am Hammersteinweg. Halte abseits des Radwegs an.'),
    ('wartberg', 'Bismarckturm Wartberg', 'Hohe Börde · Aussicht', 52.15128, 11.48471, 50, 'Fotografiere den Turm von außen und nimm ein Stück Bördelandschaft mit ins Bild. Du musst nicht auf den Turm.'),
    ('trogbruecke', 'Wasserstraßenkreuz · Trogbrücke', 'Hohenwarthe · Wasserbau', 52.23056, 11.70421, 120, 'Zeige die Trogbrücke vom Elberadweg am Ostufer nahe dem Radlerparkplatz. Vielleicht passt auch der große Bilderrahmen ins Motiv.'),
    ('pretzien', 'Pretziener Wehr', 'Pretzien · Wasserbau', 52.03919, 11.82811, 85, 'Suche vom öffentlichen Uferweg aus eine Perspektive, in der man die Konstruktion des Wehrs erkennt.'),
    ('poemmelte', 'Ringheiligtum Pömmelte', 'Pömmelte · Archäologie', 51.99711, 11.79969, 110, 'Halte vom Besucherweg aus einen Ausschnitt der hölzernen Pfostenringe fest.'),
    ('kalimandscharo', 'Kalimandscharo', 'Zielitz · Aussicht', 52.31294, 11.68636, 500, 'Fotografiere die Kalihalde von einem öffentlich zugänglichen, sicheren Haltepunkt in der Nähe des Infopoints. Bleib außerhalb des Werksgeländes und beachte die Beschilderung. Ein Aufstieg ist nicht nötig.'),
    ('hundisburg', 'Schloss Hundisburg', 'Hundisburg · Schloss', 52.24933, 11.40025, 120, 'Fotografiere das Schloss von der öffentlichen Zufahrt aus. Suche dir einen Blick, der einen Turm oder die Fassade gut zeigt.'),
    ('egeln', 'Wasserburg Egeln', 'Egeln · Burg', 51.94397, 11.43761, 100, 'Finde außen an der Anlage ein Motiv mit Burgmauer, Tor oder Wassergraben. Ein Museumsbesuch ist nicht nötig.'),
    ('salzblume', 'Salzblume', 'Schönebeck · Kunst', 52.02314, 11.74042, 60, 'Fotografiere die stählernen Segel von der Elbuferpromenade aus. Wenn du magst, nimm die Elbe mit ins Bild.'),
    ('leitzkau', 'Schloss Leitzkau', 'Leitzkau · Schloss', 52.06239, 11.94936, 110, 'Halte die Schlossanlage vom öffentlichen Zugang aus fest. Ein Foto der Fassade, des Tors oder der ehemaligen Stiftskirche genügt.'),
    ('domplatz', 'Domplatz', 'Magdeburg · Stadtgeschichte', 52.126, 11.634, 85, 'Fotografiere die Domtürme vom Domplatz. Such dir einen Bildausschnitt, der Platz und Kirche verbindet.'),
    ('hubbruecke', 'Hubbrücke', 'Magdeburg · Brückenbau', 52.12028, 11.63639, 140, 'Fotografiere die Hubportale von einer frei zugänglichen Uferseite. Du musst nicht auf die Brücke.'),
    ('rothensee', 'Schiffshebewerk Rothensee', 'Magdeburg · Wasserbau', 52.22472, 11.67181, 120, 'Fotografiere den Trog oder einen der Türme vom öffentlichen Weg am Hebewerk.'),
    ('windmuehle', 'Bockwindmühle Hohenwarthe', 'Hohenwarthe · Mühle', 52.21847, 11.71367, 90, 'Nimm die Flügel der Mühle und ein Stück vom Weinberg ins Bild. Bleib auf dem öffentlichen Weg.'),
    ('wolmirstedt', 'Schlossdomäne Wolmirstedt', 'Wolmirstedt · Burg', 52.24628, 11.62681, 100, 'Fotografiere vom öffentlichen Zugang aus einen Teil der Schlossdomäne, etwa die Mauern der Kapelle.'),
    ('veltheimsburg', 'Veltheimsburg', 'Bebertal · Burg', 52.23944, 11.33056, 140, 'Suche auf dem öffentlichen Weg eine Perspektive, aus der Burg oder Turm zu sehen sind.'),
    ('ummendorf', 'Burg Ummendorf', 'Ummendorf · Burg', 52.15514, 11.18267, 100, 'Setz den Bergfried oder das Burgtor von der Straße aus ins Bild.'),
    ('altenhausen', 'Schloss Altenhausen', 'Altenhausen · Schloss', 52.26278, 11.254, 125, 'Fotografiere Schloss oder Turm von der öffentlichen Zufahrt aus. Du musst nicht in den Hof.'),
    ('wanzleben', 'Burg Wanzleben', 'Wanzleben · Burg', 52.06481, 11.4435, 110, 'Finde am öffentlichen Zugang einen Blick auf das Burgtor oder den Bergfried.'),
    ('oschersleben', 'Burg Oschersleben', 'Oschersleben · Burg', 52.02425, 11.22503, 100, 'Fotografiere die Außenmauer oder den Eingang der Burg vom öffentlichen Straßenraum aus.'),
    ('hoetensleben', 'Grenzdenkmal Hötensleben', 'Hötensleben · Zeitgeschichte', 52.12267, 11.01325, 130, 'Halte von einem Besucherweg aus ein sichtbares Detail der erhaltenen Grenzanlagen fest.'),
    ('gardelegen', 'Rathaus Gardelegen', 'Gardelegen · Altstadt', 52.52639, 11.3925, 90, 'Fotografiere den Rathausturm vom Marktplatz und nimm den Stadtplatz mit ins Bild.'),
    ('bismarckturm-burg', 'Bismarckturm Burg', 'Burg · Aussicht', 52.27564, 11.87261, 80, 'Fotografiere den Aussichtsturm am Flämingberg vom Weg aus. Eine Besteigung ist nicht nötig.'),
    ('jerichow', 'Kloster Jerichow', 'Jerichow · Backsteinromanik', 52.50228, 12.01583, 140, 'Fotografiere die beiden Türme vom öffentlichen Bereich vor der Klosteranlage.'),
    ('zerbst', 'Schlossruine Zerbst', 'Zerbst · Schloss', 51.96389, 12.08181, 125, 'Fotografiere vom öffentlichen Zugang aus ein Detail der erhaltenen Schlossfassade.'),
    ('barby', 'Elbbrücke Barby', 'Barby · Brückenbau', 51.97861, 11.88444, 200, 'Fotografiere die ehemalige Eisenbahnbrücke vom erlaubten Uferweg oder vom öffentlichen Steg, falls er geöffnet ist.'),
    ('gradierwerk', 'Gradierwerk Bad Salzelmen', 'Schönebeck · Salzgeschichte', 51.99903, 11.72339, 110, 'Halte die Reisigwand oder den Uhrturm vom öffentlichen Weg im Kurpark aus fest.'),
    ('bernburg', 'Schloss Bernburg', 'Bernburg · Schloss', 51.79389, 11.73444, 140, 'Fotografiere den Eulenspiegelturm oder eine Fassade vom öffentlichen Zugang am Schlossberg.'),
    ('ploetzkau', 'Schloss Plötzkau', 'Plötzkau · Schloss', 51.74414, 11.68856, 125, 'Such dir auf dem öffentlichen Zugang einen Blick auf den Schlossbau oder den Turm.'),
    ('koethen', 'Schloss Köthen', 'Köthen · Schloss', 51.75361, 11.97667, 130, 'Fotografiere von außen den Schlosszugang oder einen markanten Teil der Fassade.')
on conflict (id) do nothing;

-- Preserve old demo visits without making these locations available for new submissions.
insert into public.explorer_checkpoints (id, name, category, lat, lon, radius, description, active) values
    ('dom', 'Magdeburger Dom', 'Vorschau', 52.1257, 11.6340, 50, 'Ehemaliger Vorschau-Checkpoint.', false),
    ('rotehorn', 'Stadtpark Rotehorn', 'Vorschau', 52.1198, 11.6495, 90, 'Ehemaliger Vorschau-Checkpoint.', false),
    ('hafen', 'Treffpunkt Wissenschaftshafen', 'Vorschau', 52.1482, 11.6581, 80, 'Ehemaliger Vorschau-Checkpoint.', false),
    ('stern', 'Spur am Stern', 'Vorschau', 52.1116, 11.6295, 50, 'Ehemaliger Vorschau-Checkpoint.', false)
on conflict (id) do nothing;

alter table public.explorer_visits
    drop constraint if exists explorer_visits_checkpoint_id_check,
    drop constraint if exists explorer_visits_checkpoint_id_fkey;

alter table public.explorer_visits
    add constraint explorer_visits_checkpoint_id_fkey foreign key (checkpoint_id)
        references public.explorer_checkpoints (id);

-- A removed checkpoint's name remains visible to the owner of a diary entry.
drop policy if exists "Read archived own Explorer checkpoints" on public.explorer_checkpoints;
create policy "Read archived own Explorer checkpoints" on public.explorer_checkpoints
    for select to authenticated using (not active and exists (
        select 1 from public.explorer_visits v
        where v.checkpoint_id = explorer_checkpoints.id and v.user_id = (select auth.uid())
    ));

create or replace function public.explorer_remove_checkpoint(p_checkpoint_id text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
    if not public.explorer_is_admin() then
        raise insufficient_privilege using message = 'Explorer administrator required';
    end if;

    update public.explorer_checkpoints
    set active = false
    where active and (id = p_checkpoint_id or collection_id = (
        select c.collection_id from public.explorer_checkpoints c where c.id = p_checkpoint_id
    ));
    return found;
end;
$$;
revoke execute on function public.explorer_remove_checkpoint(text) from public, anon, authenticated;
grant execute on function public.explorer_remove_checkpoint(text) to authenticated;

drop function if exists public.explorer_set_checkpoint_route(text, numeric, integer);

-- A scalar lookup avoids a cycle when the checkpoint policy reads diary entries.
create or replace function public.explorer_checkpoint_active(p_checkpoint_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.explorer_checkpoints c where c.id = p_checkpoint_id and c.active
    );
$$;
revoke execute on function public.explorer_checkpoint_active(text) from public, anon, authenticated;
grant execute on function public.explorer_checkpoint_active(text) to authenticated;

alter table public.explorer_visits add column if not exists captured_on date;
alter table public.explorer_visits add column if not exists captured_time time;
alter table public.explorer_visits add column if not exists photo_distance_m numeric(8,2);
alter table public.explorer_visits alter column photo drop not null;
alter table public.explorer_visits drop constraint if exists explorer_visits_capture_date_check;
alter table public.explorer_visits add constraint explorer_visits_capture_date_check
    check (captured_on >= date '2026-12-01');

grant insert (captured_on, photo_distance_m), update (photo, captured_on, photo_distance_m) on public.explorer_visits to authenticated;
grant insert (captured_time), update (captured_time) on public.explorer_visits to authenticated;

create or replace function public.explorer_distance_allowed(p_checkpoint_id text, p_photo_distance_m numeric)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.explorer_checkpoints c
        where c.id = p_checkpoint_id and c.active
          and p_photo_distance_m between 0 and c.radius
    );
$$;
revoke execute on function public.explorer_distance_allowed(text, numeric) from public, anon, authenticated;
grant execute on function public.explorer_distance_allowed(text, numeric) to authenticated;

create or replace function public.explorer_time_allowed(p_checkpoint_id text, p_captured_time time)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.explorer_checkpoints c
        where c.id = p_checkpoint_id and c.active
          and (c.checkpoint_type = 'single'
               or (c.window_start <= c.window_end and p_captured_time between c.window_start and c.window_end)
               or (c.window_start > c.window_end and (p_captured_time >= c.window_start or p_captured_time <= c.window_end)))
    );
$$;
revoke execute on function public.explorer_time_allowed(text, time) from public, anon, authenticated;
grant execute on function public.explorer_time_allowed(text, time) to authenticated;

drop policy if exists "Create own Explorer visits" on public.explorer_visits;
create policy "Create own Explorer visits" on public.explorer_visits
    for insert to authenticated
    with check ((select auth.uid()) = user_id and photo is not null and captured_on is not null and captured_time is not null
        and public.explorer_distance_allowed(checkpoint_id, photo_distance_m)
        and public.explorer_time_allowed(checkpoint_id, captured_time));

-- Legacy visits without a date or with a previously deleted photo can be resubmitted.
drop policy if exists "Replace undated Explorer photo" on public.explorer_visits;
create policy "Replace undated Explorer photo" on public.explorer_visits
    for update to authenticated
    using ((select auth.uid()) = user_id and (captured_on is null or photo is null))
    with check ((select auth.uid()) = user_id and photo is not null and captured_on is not null and captured_time is not null
        and public.explorer_distance_allowed(checkpoint_id, photo_distance_m)
        and public.explorer_time_allowed(checkpoint_id, captured_time));

-- The photo is the proof of the visit: removing it revokes the checkpoint and score.
create or replace function public.explorer_delete_photo(p_checkpoint_id text)
returns void
language sql
security definer
set search_path = ''
as $$
    delete from public.explorer_visits
    where user_id = (select auth.uid()) and checkpoint_id = p_checkpoint_id and photo is not null;
$$;
revoke execute on function public.explorer_delete_photo(text) from public, anon, authenticated;
grant execute on function public.explorer_delete_photo(text) to authenticated;

-- A fixed 25% detour factor keeps the estimate consistent without a routing service.
create or replace function public.explorer_estimated_km(
    p_lat double precision, p_lon double precision
)
returns numeric
language sql
immutable
strict
set search_path = ''
as $$
    select round((12742 * 1.25 * asin(sqrt(least(1.0,
        power(sin(radians(p_lat - 52.11629) / 2), 2)
        + cos(radians(52.11629::double precision)) * cos(radians(p_lat))
        * power(sin(radians(p_lon - 11.63188) / 2), 2)
    ))))::numeric, 3);
$$;

create or replace function public.explorer_score(
    p_estimated_km numeric, p_photo_distance_m numeric, p_radius integer
)
returns numeric
language sql
immutable
set search_path = ''
as $$
    select case
        when p_estimated_km is null or p_radius <= 0 then null
        when p_photo_distance_m is null then round(50 + 2 * p_estimated_km, 2)
        when p_photo_distance_m between 0 and p_radius then
            round(50 + 2 * p_estimated_km
                + 30 * power(1 - p_photo_distance_m / p_radius, 2), 2)
    end;
$$;

drop function if exists public.explorer_ranking_2027();
drop function if exists public.explorer_score(numeric, integer, numeric, integer);
create function public.explorer_ranking_2027()
returns table (place bigint, nickname text, points numeric, checkpoints bigint, is_self boolean)
language sql
stable
security definer
set search_path = ''
as $$
    with targets as (
        select c.*, coalesce(c.collection_id::text, c.id) as target_id,
               count(*) over (partition by coalesce(c.collection_id::text, c.id)) as required_count
        from public.explorer_checkpoints c where c.active
    ), completed as (
        select v.user_id, c.target_id, round(avg(s.points), 2) as points
        from public.explorer_visits v
        join targets c on c.id = v.checkpoint_id
        cross join lateral (select public.explorer_score(public.explorer_estimated_km(c.lat, c.lon),
            v.photo_distance_m, c.radius) as points) s
        where v.captured_on >= date '2026-12-01' and v.photo is not null
        group by v.user_id, c.target_id
        having count(s.points) = max(c.required_count)
    ), totals as (
        select u.id as user_id,
               coalesce(nullif(concat_ws(' ',
                   nullif(btrim(u.raw_user_meta_data->>'first_name'), ''),
                   nullif(btrim(u.raw_user_meta_data->>'last_name'), '')
               ), ''), 'Explorer ohne Namensangabe') as nickname,
               coalesce(sum(s.points), 0) as points, count(s.points) as checkpoints
        from auth.users u
        left join completed s on s.user_id = u.id
        where (select auth.uid()) is not null and u.email_confirmed_at is not null
        group by u.id, u.raw_user_meta_data
    )
    select rank() over (order by t.points desc), t.nickname, t.points, t.checkpoints,
           t.user_id = (select auth.uid())
    from totals t
    order by t.points desc, t.nickname, t.user_id;
$$;

revoke execute on function public.explorer_ranking_2027() from public, anon, authenticated;
grant execute on function public.explorer_ranking_2027() to authenticated;

commit;
