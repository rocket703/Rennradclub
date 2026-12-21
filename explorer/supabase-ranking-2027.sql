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

create table if not exists public.explorer_checkpoints (
    id text primary key default gen_random_uuid()::text,
    sort_order bigint generated always as identity,
    name text not null check (char_length(btrim(name)) between 1 and 100),
    category text not null check (char_length(btrim(category)) between 1 and 80),
    lat double precision not null check (lat between -90 and 90),
    lon double precision not null check (lon between -180 and 180),
    radius integer not null check (radius between 10 and 2000),
    description text not null check (char_length(btrim(description)) between 1 and 600),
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
alter table public.explorer_checkpoints enable row level security;
alter table public.explorer_checkpoints
    add column if not exists route_km numeric(8,3),
    add column if not exists ascent_m integer;
alter table public.explorer_checkpoints
    drop constraint if exists explorer_checkpoints_reference_check;
alter table public.explorer_checkpoints
    add constraint explorer_checkpoints_reference_check check (
        (route_km is null and ascent_m is null) or
        (route_km is not null and ascent_m is not null and route_km between 0 and 1000 and ascent_m between 0 and 20000)
    );
revoke all on public.explorer_checkpoints from public, anon, authenticated;
grant select on public.explorer_checkpoints to authenticated;
grant insert (name, category, lat, lon, radius, description, route_km, ascent_m) on public.explorer_checkpoints to authenticated;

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

-- Reference routes (BRouter, trekking profile, filtered ascent).
-- Updates only missing values so an admin correction survives re-running this script.
update public.explorer_checkpoints c
set route_km = r.distance_km, ascent_m = r.ascent_m
from (values
    ('sternbruecke', 0.000, 0),
    ('altenhausen', 36.977, 233),
    ('barby', 26.158, 15),
    ('bernburg', 42.967, 136),
    ('bismarckturm-burg', 30.576, 26),
    ('domplatz', 1.317, 6),
    ('egeln', 27.324, 73),
    ('gardelegen', 62.535, 67),
    ('gradierwerk', 16.184, 14),
    ('hoetensleben', 51.891, 295),
    ('hubbruecke', 0.520, 2),
    ('hundisburg', 28.753, 132),
    ('jerichow', 61.405, 30),
    ('kalimandscharo', 25.967, 43),
    ('koethen', 54.828, 92),
    ('leitzkau', 25.937, 66),
    ('oschersleben', 36.356, 153),
    ('ploetzkau', 52.216, 159),
    ('poemmelte', 20.529, 11),
    ('pretzien', 18.251, 15),
    ('rothensee', 14.500, 8),
    ('salzblume', 14.205, 11),
    ('trogbruecke', 17.570, 9),
    ('ummendorf', 38.623, 195),
    ('veltheimsburg', 29.811, 176),
    ('wanzleben', 16.850, 100),
    ('wartberg', 13.644, 109),
    ('windmuehle', 16.685, 19),
    ('wolmirstedt', 15.694, 20),
    ('zerbst', 46.847, 35)
) as r(id, distance_km, ascent_m)
where c.id = r.id and c.route_km is null;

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
    where id = p_checkpoint_id and active;
    return found;
end;
$$;
revoke execute on function public.explorer_remove_checkpoint(text) from public, anon, authenticated;
grant execute on function public.explorer_remove_checkpoint(text) to authenticated;

create or replace function public.explorer_set_checkpoint_route(
    p_checkpoint_id text, p_route_km numeric, p_ascent_m integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
    if not public.explorer_is_admin() then
        raise insufficient_privilege using message = 'Explorer administrator required';
    end if;
    if p_route_km is null or p_ascent_m is null then
        raise check_violation using message = 'Reference distance and ascent are required';
    end if;

    update public.explorer_checkpoints
    set route_km = p_route_km, ascent_m = p_ascent_m
    where id = p_checkpoint_id and active;
    return found;
end;
$$;
revoke execute on function public.explorer_set_checkpoint_route(text, numeric, integer) from public, anon, authenticated;
grant execute on function public.explorer_set_checkpoint_route(text, numeric, integer) to authenticated;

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
alter table public.explorer_visits add column if not exists photo_distance_m numeric(8,2);
alter table public.explorer_visits drop constraint if exists explorer_visits_capture_date_check;
alter table public.explorer_visits add constraint explorer_visits_capture_date_check
    check (captured_on >= date '2026-12-01');

grant insert (captured_on, photo_distance_m), update (photo, captured_on, photo_distance_m) on public.explorer_visits to authenticated;

create or replace function public.explorer_distance_allowed(p_checkpoint_id text, p_photo_distance_m numeric)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.explorer_checkpoints c
        where c.id = p_checkpoint_id and c.active and c.route_km is not null
          and p_photo_distance_m between 0 and c.radius
    );
$$;
revoke execute on function public.explorer_distance_allowed(text, numeric) from public, anon, authenticated;
grant execute on function public.explorer_distance_allowed(text, numeric) to authenticated;

drop policy if exists "Create own Explorer visits" on public.explorer_visits;
create policy "Create own Explorer visits" on public.explorer_visits
    for insert to authenticated
    with check ((select auth.uid()) = user_id and captured_on is not null
        and public.explorer_distance_allowed(checkpoint_id, photo_distance_m));

-- A legacy visit may be replaced once with a dated photo.
drop policy if exists "Replace undated Explorer photo" on public.explorer_visits;
create policy "Replace undated Explorer photo" on public.explorer_visits
    for update to authenticated
    using ((select auth.uid()) = user_id and captured_on is null)
    with check ((select auth.uid()) = user_id and captured_on is not null
        and public.explorer_distance_allowed(checkpoint_id, photo_distance_m));

create or replace function public.explorer_score(
    p_route_km numeric, p_ascent_m integer, p_photo_distance_m numeric, p_radius integer
)
returns numeric
language sql
immutable
set search_path = ''
as $$
    select case
        when p_route_km is null or p_ascent_m is null or p_radius <= 0 then null
        when p_photo_distance_m is null then round(50 + 2 * p_route_km + 0.2 * p_ascent_m, 2)
        when p_photo_distance_m between 0 and p_radius then
            round(50 + 2 * p_route_km + 0.2 * p_ascent_m
                + 30 * power(1 - p_photo_distance_m / p_radius, 2), 2)
    end;
$$;

drop function if exists public.explorer_ranking_2027();
create function public.explorer_ranking_2027()
returns table (place bigint, nickname text, points numeric, checkpoints bigint, is_self boolean)
language sql
stable
security definer
set search_path = ''
as $$
    with totals as (
        select u.id as user_id,
               coalesce(nullif(concat_ws(' ',
                   nullif(btrim(u.raw_user_meta_data->>'first_name'), ''),
                   nullif(btrim(u.raw_user_meta_data->>'last_name'), '')
               ), ''), 'Explorer ohne Namensangabe') as nickname,
               coalesce(sum(s.points), 0) as points, count(s.points) as checkpoints
        from auth.users u
        left join public.explorer_visits v on v.user_id = u.id and v.captured_on >= date '2026-12-01'
        left join public.explorer_checkpoints c on c.id = v.checkpoint_id and c.active
        cross join lateral (select public.explorer_score(c.route_km, c.ascent_m, v.photo_distance_m, c.radius) as points) s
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
