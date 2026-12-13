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

-- Editable page copy and custom information blocks.
create table if not exists public.site_content (
 key text primary key, label text not null, value text not null default '',
 sort_order integer not null default 0, is_custom boolean not null default false,
 updated_at timestamptz not null default now()
);
alter table public.site_content enable row level security;
drop policy if exists "Public can read site content" on public.site_content;
create policy "Public can read site content" on public.site_content for select using (true);
drop policy if exists "Admins can insert site content" on public.site_content;
create policy "Admins can insert site content" on public.site_content for insert with check (public.is_mramor_admin());
drop policy if exists "Admins can update site content" on public.site_content;
create policy "Admins can update site content" on public.site_content for update using (public.is_mramor_admin()) with check (public.is_mramor_admin());
drop policy if exists "Admins can delete site content" on public.site_content;
create policy "Admins can delete site content" on public.site_content for delete using (public.is_mramor_admin());
insert into public.site_content (key,label,value,sort_order,is_custom) values
('hero-kicker','Главный маленький заголовок','Информационная страница проекта',1,false),
('hero-title','Главный заголовок','ТЁМНАЯ ЭСТЕТИКА.',2,false),
('hero-highlight','Выделенная строка заголовка','ЧИСТЫЙ СТИЛЬ.',3,false),
('hero-lead','Описание на главном экране','MramorShop — минималистичная информационная площадка с выразительной визуальной идентичностью в эстетике чёрного мрамора и фиолетового света.',4,false),
('about-title','Заголовок блока О проекте','MramorShop',5,false),
('about-copy','Текст блока О проекте','Строгая визуальная система, понятная навигация и справочная информация. Страница предназначена для знакомства с проектом и связи по общим вопросам.',6,false),
('info-title','Заголовок блока Информация','Всё по делу',7,false),
('card1-title','Заголовок карточки 1','О проекте',8,false),('card1-copy','Текст карточки 1','Общие сведения и информация о проекте MramorShop.',9,false),
('card2-title','Заголовок карточки 2','Обновления',10,false),('card2-copy','Текст карточки 2','Информационные сообщения и новости о работе проекта.',11,false),
('card3-title','Заголовок карточки 3','Обратная связь',12,false),('card3-copy','Текст карточки 3','Канал для общих вопросов и обращений.',13,false),
('contacts-title','Заголовок контактов','Связаться с нами',14,false),('contacts-copy','Текст контактов','Контактные данные будут добавлены после подтверждения официального канала связи.',15,false)
on conflict (key) do nothing;


-- Explicit SQL grants for catalog access through the Supabase client.
-- RLS policies above still restrict writes to administrators.
grant usage on schema public to anon, authenticated;
grant select on table public.products to anon;
grant select, insert, update, delete on table public.products to authenticated;
grant select on table public.site_content to anon;
grant select, insert, update, delete on table public.site_content to authenticated;

-- Permissions for product image uploads and public image display.
grant usage on schema storage to anon, authenticated;
grant select on table storage.objects to anon, authenticated;
grant insert, update, delete on table storage.objects to authenticated;

-- Предзаказы: покупатель отправляет заявку без онлайн-оплаты.
create table if not exists public.preorders (
 id uuid primary key default gen_random_uuid(),
 customer_name text not null check (char_length(customer_name) between 1 and 100),
 phone text not null check (char_length(phone) between 3 and 40),
 fulfillment text not null check (fulfillment in ('delivery','pickup')),
 address text not null default '' check (char_length(address) <= 500),
 time_type text not null default 'asap' check (time_type in ('asap','specific')),
 desired_time timestamptz,
 comment text not null default '' check (char_length(comment) <= 1000),
 items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 50),
 total numeric(12,2) not null check (total >= 0),
 status text not null default 'new' check (status in ('new','processing','confirmed','cancelled')),
 created_at timestamptz not null default now()
);
alter table public.preorders enable row level security;
drop policy if exists "Visitors can submit preorders" on public.preorders;
create policy "Visitors can submit preorders" on public.preorders for insert to anon, authenticated
with check (
 char_length(customer_name) between 1 and 100 and
 char_length(phone) between 3 and 40 and
 fulfillment in ('delivery','pickup') and
 time_type in ('asap','specific') and
 status = 'new' and total >= 0 and
 jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 50
);
drop policy if exists "Admins can read preorders" on public.preorders;
create policy "Admins can read preorders" on public.preorders for select to authenticated using (public.is_mramor_admin());
drop policy if exists "Admins can update preorder status" on public.preorders;
create policy "Admins can update preorder status" on public.preorders for update to authenticated using (public.is_mramor_admin()) with check (public.is_mramor_admin());
grant select, insert, update on table public.preorders to authenticated;
grant insert on table public.preorders to anon;
