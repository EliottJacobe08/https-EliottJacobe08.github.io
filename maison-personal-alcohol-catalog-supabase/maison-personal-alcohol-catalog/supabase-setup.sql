-- Maison Personal Alcohol: configurazione tabella e permessi Supabase
-- Esegui tutto nel SQL Editor del progetto Supabase.

create table if not exists public.products (
  id uuid primary key,
  data jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.products enable row level security;

grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;

drop policy if exists "Products are publicly readable" on public.products;
drop policy if exists "Authenticated users can insert products" on public.products;
drop policy if exists "Authenticated users can update products" on public.products;
drop policy if exists "Authenticated users can delete products" on public.products;

create policy "Products are publicly readable"
on public.products for select to anon, authenticated using (true);

create policy "Authenticated users can insert products"
on public.products for insert to authenticated with check (true);

create policy "Authenticated users can update products"
on public.products for update to authenticated using (true) with check (true);

create policy "Authenticated users can delete products"
on public.products for delete to authenticated using (true);

-- Abilita Realtime sulla tabella senza errore se è già stata aggiunta.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'products'
  ) then
    alter publication supabase_realtime add table public.products;
  end if;
end $$;
