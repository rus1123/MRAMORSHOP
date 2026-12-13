-- Выполнить целиком в Supabase → SQL Editor → New query.
create extension if not exists pgcrypto;
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  category text not null check (char_length(category) between 1 and 80),
  price numeric(12,2) not null check (price >= 0),
  description text not null default '' check (char_length(description) <= 1000),
  image_url text,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.products enable row level security;
alter table public.admins enable row level security;
create or replace function public.is_mramor_admin()
returns boolean language sql stable security definer
set search_path = public
as $$ select exists(select 1 from public.admins where user_id = auth.uid()); $$;
drop policy if exists "Public can read published products" on public.products;
create policy "Public can read published products" on public.products for select using (is_published = true or public.is_mramor_admin());
drop policy if exists "Admins can insert products" on public.products;
create policy "Admins can insert products" on public.products for insert with check (public.is_mramor_admin());
drop policy if exists "Admins can update products" on public.products;
create policy "Admins can update products" on public.products for update using (public.is_mramor_admin()) with check (public.is_mramor_admin());
drop policy if exists "Admins can delete products" on public.products;
create policy "Admins can delete products" on public.products for delete using (public.is_mramor_admin());
drop policy if exists "Admins can read own admin row" on public.admins;
create policy "Admins can read own admin row" on public.admins for select using (user_id = auth.uid());
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('product-images','product-images',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
drop policy if exists "Public can view product images" on storage.objects;
create policy "Public can view product images" on storage.objects for select using (bucket_id = 'product-images');
drop policy if exists "Admins can upload product images" on storage.objects;
create policy "Admins can upload product images" on storage.objects for insert with check (bucket_id = 'product-images' and public.is_mramor_admin());
drop policy if exists "Admins can update product images" on storage.objects;
create policy "Admins can update product images" on storage.objects for update using (bucket_id = 'product-images' and public.is_mramor_admin()) with check (bucket_id = 'product-images' and public.is_mramor_admin());
drop policy if exists "Admins can delete product images" on storage.objects;
create policy "Admins can delete product images" on storage.objects for delete using (bucket_id = 'product-images' and public.is_mramor_admin());
