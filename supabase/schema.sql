-- Jalankan SQL ini di Supabase SQL Editor saat siap deploy

-- 1. Tabel Produk
create table if not exists public.products (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  description text default '',
  price integer not null check (price >= 0),
  image_url text default '',
  badge text default '',
  is_available boolean default true,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. Tabel Pesanan
create table if not exists public.orders (
  id uuid default gen_random_uuid() primary key,
  order_code text not null,
  customer_name text not null,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  unit_price integer not null,
  quantity integer not null check (quantity > 0),
  total_price integer not null,
  payment_method text not null check (payment_method in ('Cash', 'QRIS', 'Transfer')),
  notes text default '',
  payment_status text not null default 'Belum Bayar' check (payment_status in ('Belum Bayar', 'Sudah Bayar')),
  order_status text not null default 'Diproses' check (order_status in ('Diproses', 'Selesai', 'Dibatalkan')),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 3. Tabel Pengaturan Toko (1 baris)
create table if not exists public.store_settings (
  id integer primary key default 1,
  is_open boolean default true,
  store_name text default 'Cipukey',
  qris_image_url text default '/qris-dummy.svg',
  bank_info text default 'BCA 1234567890 a.n. Cipukey',
  whatsapp_number text default '6281234567890',
  admin_password_hash text default ''
);

insert into public.store_settings (id, is_open, store_name, qris_image_url, bank_info, whatsapp_number, admin_password_hash)
values (1, true, 'Cipukey', '/qris-dummy.svg', 'BCA 1234567890 a.n. Cipukey', '6281234567890', '')
on conflict (id) do nothing;

-- Data awal produk dummy
insert into public.products (name, description, price, image_url, badge, is_available)
values (
  'Cipuk Original Crispy',
  'Cireng kerupuk gurih renyah di luar, kenyal di dalam. Disajikan hangat dengan bumbu rujak pedas manis khas.',
  12000,
  '/cipuk-hero.svg',
  'Menu Andalan',
  true
);

-- Row Level Security (RLS) - Publik bisa baca produk & buat order, admin kelola via anon key (untuk MVP)
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.store_settings enable row level security;

create policy "Public read products" on public.products for select using (true);
create policy "Public write products" on public.products for all using (true) with check (true);

create policy "Public read orders" on public.orders for select using (true);
create policy "Public insert orders" on public.orders for insert with check (true);
create policy "Public update orders" on public.orders for update using (true);
create policy "Public delete orders" on public.orders for delete using (true);

create policy "Public read settings" on public.store_settings for select using (true);
create policy "Public update settings" on public.store_settings for update using (true);
