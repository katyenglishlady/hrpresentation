-- Выполните этот скрипт один раз: Supabase → SQL Editor → New query → вставить → Run.

-- Человечки участников
create table if not exists public.players (
  id text primary key,
  name text not null,
  look jsonb not null,
  created_at timestamptz default now()
);

-- Голоса: один голос на человека в каждой номинации (можно передумать)
create table if not exists public.votes (
  player_id text not null,
  nomination text not null,
  option int not null,
  updated_at timestamptz default now(),
  primary key (player_id, nomination)
);

-- Текущий слайд, расстановка людей на общем фото, ссылки на загруженные картинки
create table if not exists public.kv (
  key text primary key,
  value jsonb
);

alter table public.players enable row level security;
alter table public.votes enable row level security;
alter table public.kv enable row level security;

drop policy if exists "funhr players" on public.players;
drop policy if exists "funhr votes" on public.votes;
drop policy if exists "funhr kv" on public.kv;
create policy "funhr players" on public.players for all to anon, authenticated using (true) with check (true);
create policy "funhr votes" on public.votes for all to anon, authenticated using (true) with check (true);
create policy "funhr kv" on public.kv for all to anon, authenticated using (true) with check (true);

-- Чтобы удаления тоже приходили в реальном времени
alter table public.players replica identity full;
alter table public.votes replica identity full;

-- Включаем реальное время для трёх таблиц
do $$
begin
  begin alter publication supabase_realtime add table public.players; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.votes;   exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.kv;      exception when duplicate_object then null; end;
end $$;

-- Хранилище для фото, которые вы загружаете в режиме правки
insert into storage.buckets (id, name, public) values ('media', 'media', true)
on conflict (id) do update set public = true;

drop policy if exists "funhr media read" on storage.objects;
drop policy if exists "funhr media upload" on storage.objects;
create policy "funhr media read" on storage.objects for select to anon, authenticated using (bucket_id = 'media');
create policy "funhr media upload" on storage.objects for insert to anon, authenticated with check (bucket_id = 'media');
