-- ============================================================================
-- Relay Direct Messaging — Supabase PostgreSQL Schema, RLS Policies & Realtime
-- Run this script in your Supabase Dashboard -> SQL Editor.
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Profiles (1:1 with auth.users, enforces unique @username)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  full_name text not null,
  bio text not null default '',
  avatar_url text not null default '',
  avatar_tone text not null default 'ink',
  status_note text not null default '',
  status_note_updated_at timestamptz,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9._]{3,24}$'),
  constraint profiles_full_name_len check (char_length(full_name) between 1 and 60),
  constraint profiles_bio_len check (char_length(bio) <= 160),
  constraint profiles_note_len check (char_length(status_note) <= 60)
);

-- 2. Conversations (1:1 DMs and Group Threads)
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  is_group boolean not null default false,
  title text,
  created_by uuid references public.profiles(id) on delete set null,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- 3. Conversation Participants (membership, read receipts, mute, pin)
create table if not exists public.conversation_participants (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  is_muted boolean not null default false,
  is_pinned boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

-- 4. Messages (text, quick heart, inline reply reference, soft-delete unsend)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null default '',
  message_type text not null default 'text' check (message_type in ('text', 'heart')),
  reply_to_id uuid references public.messages(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  constraint messages_body_len check (char_length(body) <= 2000)
);

-- 5. Message Reactions (one active emoji reaction per user per message, toggleable)
create table if not exists public.message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  unique (message_id, user_id),
  constraint message_reactions_emoji_len check (char_length(emoji) between 1 and 8)
);

-- Indexes
create index if not exists idx_profiles_username on public.profiles (username);
create index if not exists idx_participants_user on public.conversation_participants (user_id);
create index if not exists idx_messages_conversation_created on public.messages (conversation_id, created_at asc);
create index if not exists idx_reactions_message on public.message_reactions (message_id);

-- ============================================================================
-- Helper Functions & Triggers
-- ============================================================================

create or replace function public.is_conversation_member(p_conversation_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.conversation_participants
    where conversation_id = p_conversation_id
      and user_id = auth.uid()
  );
$$;

create or replace function public.is_username_available(p_username text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select not exists (
    select 1 from public.profiles
    where lower(username) = lower(trim(leading '@' from trim(p_username)))
  );
$$;

create or replace function public.resolve_email_for_username(p_username text)
returns text
language sql
security definer
stable
set search_path = public, auth
as $$
  select u.email
  from auth.users u
  join public.profiles p on p.id = u.id
  where lower(p.username) = lower(trim(leading '@' from trim(p_username)))
  limit 1;
$$;

-- Auto-create profile row for Email & Google OAuth signups without username collisions
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_base text;
  v_username text;
  v_full_name text;
  v_bio text;
  v_avatar text;
  v_tone text;
begin
  v_base := lower(regexp_replace(
    coalesce(
      nullif(trim(new.raw_user_meta_data->>'username'), ''),
      split_part(coalesce(new.email, 'user'), '@', 1)
    ),
    '[^a-z0-9._]', '', 'g'
  ));
  if char_length(v_base) < 3 then
    v_base := 'user_' || substr(replace(new.id::text, '-', ''), 1, 6);
  end if;
  v_username := left(v_base, 24);

  if exists (select 1 from public.profiles where username = v_username) then
    v_username := left(v_base, 18) || '_' || substr(replace(new.id::text, '-', ''), 1, 5);
  end if;

  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    nullif(trim(new.raw_user_meta_data->>'name'), ''),
    v_username
  );
  v_bio := coalesce(new.raw_user_meta_data->>'bio', '');
  v_avatar := coalesce(
    nullif(trim(new.raw_user_meta_data->>'avatar_url'), ''),
    nullif(trim(new.raw_user_meta_data->>'picture'), ''),
    ''
  );
  v_tone := coalesce(nullif(new.raw_user_meta_data->>'avatar_tone', ''), 'ink');

  insert into public.profiles (id, username, full_name, bio, avatar_url, avatar_tone)
  values (new.id, v_username, left(v_full_name, 60), left(v_bio, 160), left(v_avatar, 500), v_tone)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_conversation_last_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations
  set last_message_at = new.created_at
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists on_message_inserted on public.messages;
create trigger on_message_inserted
  after insert on public.messages
  for each row execute function public.touch_conversation_last_message();

create or replace function public.get_or_create_dm(p_other_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_conv_id uuid;
begin
  if v_me is null then
    raise exception 'Not authenticated';
  end if;
  if p_other_user_id is null or p_other_user_id = v_me then
    raise exception 'Invalid recipient';
  end if;

  select c.id into v_conv_id
  from public.conversations c
  join public.conversation_participants p1 on p1.conversation_id = c.id and p1.user_id = v_me
  join public.conversation_participants p2 on p2.conversation_id = c.id and p2.user_id = p_other_user_id
  where c.is_group = false
  limit 1;

  if v_conv_id is not null then
    return v_conv_id;
  end if;

  insert into public.conversations (is_group, created_by)
  values (false, v_me)
  returning id into v_conv_id;

  insert into public.conversation_participants (conversation_id, user_id)
  values (v_conv_id, v_me), (v_conv_id, p_other_user_id);

  return v_conv_id;
end;
$$;

create or replace function public.create_group_conversation(p_title text, p_member_ids uuid[])
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_conv_id uuid;
  v_uid uuid;
begin
  if v_me is null then
    raise exception 'Not authenticated';
  end if;

  insert into public.conversations (is_group, title, created_by)
  values (true, nullif(trim(p_title), ''), v_me)
  returning id into v_conv_id;

  insert into public.conversation_participants (conversation_id, user_id)
  values (v_conv_id, v_me)
  on conflict do nothing;

  if p_member_ids is not null then
    foreach v_uid in array p_member_ids loop
      if v_uid is not null and v_uid <> v_me then
        insert into public.conversation_participants (conversation_id, user_id)
        values (v_conv_id, v_uid)
        on conflict do nothing;
      end if;
    end loop;
  end if;

  return v_conv_id;
end;
$$;

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;

-- Profiles policies (readable so username checks & directory work cleanly)
drop policy if exists "Profiles readable by authenticated users" on public.profiles;
drop policy if exists "Profiles readable" on public.profiles;
create policy "Profiles readable"
  on public.profiles for select
  to anon, authenticated
  using (true);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Conversations policies
drop policy if exists "Members can view conversations" on public.conversations;
create policy "Members can view conversations"
  on public.conversations for select
  to authenticated
  using (public.is_conversation_member(id) or created_by = auth.uid());

drop policy if exists "Users can create conversations" on public.conversations;
create policy "Users can create conversations"
  on public.conversations for insert
  to authenticated
  with check (auth.uid() = created_by);

drop policy if exists "Members can update group title" on public.conversations;
create policy "Members can update group title"
  on public.conversations for update
  to authenticated
  using (public.is_conversation_member(id));

-- Conversation participants policies
drop policy if exists "Members can view participants" on public.conversation_participants;
create policy "Members can view participants"
  on public.conversation_participants for select
  to authenticated
  using (public.is_conversation_member(conversation_id));

drop policy if exists "Creators or members can add participants" on public.conversation_participants;
create policy "Creators or members can add participants"
  on public.conversation_participants for insert
  to authenticated
  with check (
    auth.uid() = user_id
    or exists (
      select 1 from public.conversations c
      where c.id = conversation_id and c.created_by = auth.uid()
    )
  );

drop policy if exists "Users can update own participant settings" on public.conversation_participants;
create policy "Users can update own participant settings"
  on public.conversation_participants for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can leave conversations" on public.conversation_participants;
create policy "Users can leave conversations"
  on public.conversation_participants for delete
  to authenticated
  using (auth.uid() = user_id);

-- Messages policies
drop policy if exists "Members can read conversation messages" on public.messages;
create policy "Members can read conversation messages"
  on public.messages for select
  to authenticated
  using (public.is_conversation_member(conversation_id));

drop policy if exists "Members can send messages" on public.messages;
create policy "Members can send messages"
  on public.messages for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and public.is_conversation_member(conversation_id)
  );

drop policy if exists "Senders can unsend own messages" on public.messages;
create policy "Senders can unsend own messages"
  on public.messages for update
  to authenticated
  using (auth.uid() = sender_id)
  with check (auth.uid() = sender_id);

-- Reactions policies
drop policy if exists "Members can view message reactions" on public.message_reactions;
create policy "Members can view message reactions"
  on public.message_reactions for select
  to authenticated
  using (
    exists (
      select 1 from public.messages m
      where m.id = message_id
        and public.is_conversation_member(m.conversation_id)
    )
  );

drop policy if exists "Members can add or change own reactions" on public.message_reactions;
create policy "Members can add or change own reactions"
  on public.message_reactions for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.messages m
      where m.id = message_id
        and public.is_conversation_member(m.conversation_id)
    )
  );

drop policy if exists "Users can update own reactions" on public.message_reactions;
create policy "Users can update own reactions"
  on public.message_reactions for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can remove own reactions" on public.message_reactions;
create policy "Users can remove own reactions"
  on public.message_reactions for delete
  to authenticated
  using (auth.uid() = user_id);

-- Grant RPC execution
grant execute on function public.is_username_available(text) to anon, authenticated;
grant execute on function public.resolve_email_for_username(text) to anon, authenticated;
grant execute on function public.get_or_create_dm(uuid) to authenticated;
grant execute on function public.create_group_conversation(text, uuid[]) to authenticated;

-- Enable Supabase Realtime
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'message_reactions'
  ) then
    alter publication supabase_realtime add table public.message_reactions;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversations'
  ) then
    alter publication supabase_realtime add table public.conversations;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversation_participants'
  ) then
    alter publication supabase_realtime add table public.conversation_participants;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'profiles'
  ) then
    alter publication supabase_realtime add table public.profiles;
  end if;
end $$;

-- Reload PostgREST schema cache automatically
notify pgrst, 'reload schema';
