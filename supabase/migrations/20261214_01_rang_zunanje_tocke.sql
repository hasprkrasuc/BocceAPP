-- Zunanje rang točke: nastopi zunaj domačih tekmovanj (npr. italijanska
-- Serie A / Serie A2), ki jih zveza prizna za rang lestvico.
--
-- Točke so izračunane po isti formuli kot domači ligaški rang (utežene zmage
-- po disciplinah × koeficient lige × % uspešnosti) in vpisane kot en vnos na
-- igralca in vir. `datum` je sidro vnosa (običajno zadnja všteta tekma) — v
-- lestvico šteje, dokler pade v 365-dnevno drseče okno (engines/rangZunanje).

create table if not exists public.rang_zunanje_tocke (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.users(id) on delete cascade,
  category text not null check (category in ('men', 'women', 'u18', 'u18_women', 'u14')),
  tocke numeric not null check (tocke >= 0),
  opis text not null,
  datum date not null,
  created_at timestamptz not null default now()
);

create index if not exists rang_zunanje_tocke_datum_idx on public.rang_zunanje_tocke (datum);

-- Supabase po 30. 10. 2026 pravic ne podeljuje več sam; dostop omejuje RLS.
grant all on public.rang_zunanje_tocke to anon, authenticated, service_role;

alter table public.rang_zunanje_tocke enable row level security;

do $$
begin
  if not exists (select 1 from pg_policy where polname = 'Zunanje rang točke so javne'
                 and polrelid = 'public.rang_zunanje_tocke'::regclass) then
    create policy "Zunanje rang točke so javne" on public.rang_zunanje_tocke
      for select using (true);
  end if;
  if not exists (select 1 from pg_policy where polname = 'Admin upravlja zunanje rang točke'
                 and polrelid = 'public.rang_zunanje_tocke'::regclass) then
    create policy "Admin upravlja zunanje rang točke" on public.rang_zunanje_tocke
      for all
      using (auth.uid() in (select id from public.users where role in ('admin', 'super_admin')))
      with check (auth.uid() in (select id from public.users where role in ('admin', 'super_admin')));
  end if;
end $$;
