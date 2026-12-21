-- After supabase-explorer.sql: enable new pilot IDs without removing demo visits.
begin;

alter table public.explorer_visits
    drop constraint if exists explorer_visits_checkpoint_id_check;

alter table public.explorer_visits
    add constraint explorer_visits_checkpoint_id_check check (checkpoint_id in (
        'dom', 'rotehorn', 'hafen', 'stern',
        'sternbruecke', 'wartberg', 'trogbruecke', 'pretzien', 'poemmelte',
        'kalimandscharo', 'hundisburg', 'egeln', 'salzblume', 'leitzkau'
    ));

commit;
