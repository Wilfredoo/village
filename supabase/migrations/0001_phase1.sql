-- Village — phase 1 schema
-- Villagers (profiles), sign-up invite codes, contacts (connections), the core,
-- tags, and 1:1 messages with a 1-hour delivery delay and 21-day expiry.
--
-- Rules live here, in the database, so the app cannot be tricked into
-- breaking them. Limits:
--   48 contacts (accepted + invites you sent)     5 in the core
--   221 characters per message, no emoji          21 characters per invite reason
--   messages arrive 1 hour after sending and vanish 21 days after arriving
--   a contact quiet for 21 days moves to the outskirts; 21 more days and they vanish

create extension if not exists pgcrypto;

-- ───────────────────────────────── tables ─────────────────────────────────

create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  username    text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  avatar      jsonb not null default '{}'::jsonb check (pg_column_size(avatar) < 512),
  created_at  timestamptz not null default now()
);

create table public.invite_codes (
  code        text primary key,
  created_by  uuid references public.profiles(id) on delete cascade,  -- null = founder code
  used_by     uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  used_at     timestamptz
);

create table public.connections (
  id                uuid primary key default gen_random_uuid(),
  requester_id      uuid not null references public.profiles(id) on delete cascade,
  addressee_id      uuid not null references public.profiles(id) on delete cascade,
  reason            text not null default '' check (char_length(reason) <= 21),
  status            text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at        timestamptz not null default now(),
  accepted_at       timestamptz,
  last_activity_at  timestamptz not null default now(),
  check (requester_id <> addressee_id)
);
create unique index connections_pair_key
  on public.connections (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index connections_requester_idx on public.connections (requester_id);
create index connections_addressee_idx on public.connections (addressee_id);

-- Each side's private view of a contact. The other person never sees this row,
-- so "last read" stays private: no read receipts.
create table public.contact_prefs (
  owner_id       uuid not null references public.profiles(id) on delete cascade,
  connection_id  uuid not null references public.connections(id) on delete cascade,
  in_core        boolean not null default false,
  last_read_at   timestamptz not null default now(),
  primary key (owner_id, connection_id)
);

create table public.tags (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 21),
  color       text not null default 'moss' check (color ~ '^[a-z]{1,12}$'),
  created_at  timestamptz not null default now(),
  unique (owner_id, name)
);

create table public.contact_tags (
  tag_id         uuid not null references public.tags(id) on delete cascade,
  connection_id  uuid not null references public.connections(id) on delete cascade,
  owner_id       uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  primary key (tag_id, connection_id)
);

create table public.messages (
  id             uuid primary key default gen_random_uuid(),
  connection_id  uuid not null references public.connections(id) on delete cascade,
  sender_id      uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body           text not null
                 check (char_length(body) between 1 and 221)
                 -- no emoji: pictographs, symbols & dingbats, flags, joiners, variation selectors
                 check (body !~ '[\U0001F000-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF\uFE0F\u200D]'),
  important      boolean not null default false,
  created_at     timestamptz not null default now(),
  deliver_at     timestamptz not null default now() + interval '1 hour',
  edited_at      timestamptz
);
create index messages_connection_deliver_idx on public.messages (connection_id, deliver_at);

create table public.blocks (
  blocker_id  uuid not null references public.profiles(id) on delete cascade,
  blocked_id  uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);

create table public.reports (
  id           uuid primary key default gen_random_uuid(),
  reporter_id  uuid not null references public.profiles(id) on delete cascade,
  reported_id  uuid not null references public.profiles(id) on delete cascade,
  reason       text not null default '' check (char_length(reason) <= 221),
  created_at   timestamptz not null default now()
);

-- ──────────────────────────────── helpers ────────────────────────────────

-- A contact is "live" if accepted and not yet vanished (quiet < 42 days).
create function public.is_live_party(p_connection uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from connections
    where id = p_connection
      and status = 'accepted'
      and auth.uid() in (requester_id, addressee_id)
      and last_activity_at > now() - interval '42 days'
  );
$$;

-- Slots used toward the 48: live contacts plus invites this person sent.
create function public.contact_slots_used(p_user uuid)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from connections
  where (status = 'accepted' and p_user in (requester_id, addressee_id)
         and last_activity_at > now() - interval '42 days')
     or (status = 'pending' and requester_id = p_user);
$$;

create function public.lock_user(p_user uuid)
returns void language sql as $$
  select pg_advisory_xact_lock(hashtextextended(p_user::text, 42));
$$;

-- ───────────────────────────────── triggers ─────────────────────────────────

-- Messages: the server decides the timing. Clients can't backdate or skip the hour.
create function public.messages_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.sender_id  := auth.uid();
  new.created_at := now();
  new.deliver_at := now() + interval '1 hour';
  new.edited_at  := null;
  if not public.is_live_party(new.connection_id) then
    raise exception 'not your contact' using errcode = '42501';
  end if;
  if (select count(*) from messages
      where connection_id = new.connection_id and sender_id = new.sender_id
        and deliver_at > now()) >= 21 then
    raise exception 'too many messages on the way — wait for some to arrive' using errcode = 'P0001';
  end if;
  -- Writing keeps the contact alive (and brings them back from the outskirts).
  update connections set last_activity_at = now() where id = new.connection_id;
  return new;
end;
$$;
create trigger messages_before_insert before insert on public.messages
  for each row execute function public.messages_before_insert();

-- Edits are only possible while the messenger is still walking.
create function public.messages_before_update()
returns trigger language plpgsql as $$
begin
  if old.deliver_at <= now() then
    raise exception 'already delivered' using errcode = 'P0001';
  end if;
  new.id            := old.id;
  new.connection_id := old.connection_id;
  new.sender_id     := old.sender_id;
  new.created_at    := old.created_at;
  new.deliver_at    := old.deliver_at;
  new.edited_at     := now();
  return new;
end;
$$;
create trigger messages_before_update before update on public.messages
  for each row execute function public.messages_before_update();

-- The core holds at most 5.
create function public.contact_prefs_core_limit()
returns trigger language plpgsql as $$
begin
  if new.in_core and not coalesce(old.in_core, false) then
    perform public.lock_user(new.owner_id);
    if (select count(*) from contact_prefs
        where owner_id = new.owner_id and in_core and connection_id <> new.connection_id) >= 5 then
      raise exception 'your core is full (5)' using errcode = 'P0001';
    end if;
  end if;
  new.owner_id      := old.owner_id;
  new.connection_id := old.connection_id;
  return new;
end;
$$;
create trigger contact_prefs_core_limit before update on public.contact_prefs
  for each row execute function public.contact_prefs_core_limit();

create function public.tags_limit()
returns trigger language plpgsql as $$
begin
  new.owner_id := auth.uid();
  if (select count(*) from tags where owner_id = new.owner_id) >= 21 then
    raise exception 'tag limit reached (21)' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger tags_limit before insert on public.tags
  for each row execute function public.tags_limit();

create function public.profiles_guard()
returns trigger language plpgsql as $$
begin
  new.id := old.id;
  new.created_at := old.created_at;
  return new;
end;
$$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

-- ──────────────────────────────── row-level security ────────────────────────────────

alter table public.profiles      enable row level security;
alter table public.invite_codes  enable row level security;
alter table public.connections   enable row level security;
alter table public.contact_prefs enable row level security;
alter table public.tags          enable row level security;
alter table public.contact_tags  enable row level security;
alter table public.messages      enable row level security;
alter table public.blocks        enable row level security;
alter table public.reports       enable row level security;

-- You can see yourself, and people you share a contact or a pending invite with.
-- There is no way to browse or search villagers.
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid()
  or exists (
    select 1 from connections c
    where (c.requester_id = auth.uid() and c.addressee_id = profiles.id)
       or (c.addressee_id = auth.uid() and c.requester_id = profiles.id)
  )
);
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy invite_codes_select on public.invite_codes for select to authenticated
  using (created_by = auth.uid());

create policy connections_select on public.connections for select to authenticated using (
  auth.uid() in (requester_id, addressee_id)
  and (status = 'pending' or last_activity_at > now() - interval '42 days')
);
-- Either side can remove a contact, decline an invite or take one back.
create policy connections_delete on public.connections for delete to authenticated
  using (auth.uid() in (requester_id, addressee_id));

create policy contact_prefs_select on public.contact_prefs for select to authenticated
  using (owner_id = auth.uid());
create policy contact_prefs_update on public.contact_prefs for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy tags_all on public.tags for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy contact_tags_select on public.contact_tags for select to authenticated
  using (owner_id = auth.uid());
create policy contact_tags_insert on public.contact_tags for insert to authenticated with check (
  owner_id = auth.uid()
  and exists (select 1 from tags t where t.id = tag_id and t.owner_id = auth.uid())
  and public.is_live_party(connection_id)
);
create policy contact_tags_delete on public.contact_tags for delete to authenticated
  using (owner_id = auth.uid());

-- Your own messages (including ones still on the way), and theirs once arrived.
-- Nothing older than 21 days after arrival, even before the cleanup job runs.
create policy messages_select on public.messages for select to authenticated using (
  public.is_live_party(connection_id)
  and deliver_at + interval '21 days' > now()
  and (sender_id = auth.uid() or deliver_at <= now())
);
create policy messages_insert on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_live_party(connection_id));
create policy messages_update on public.messages for update to authenticated
  using (sender_id = auth.uid() and deliver_at > now())
  with check (sender_id = auth.uid());
-- Withdraw: only while still on the way.
create policy messages_delete on public.messages for delete to authenticated
  using (sender_id = auth.uid() and deliver_at > now());

create policy blocks_select on public.blocks for select to authenticated
  using (blocker_id = auth.uid());
create policy blocks_delete on public.blocks for delete to authenticated
  using (blocker_id = auth.uid());
-- reports: write-only through report_contact(); nobody reads them from the app.

-- ──────────────────────────────── privileges ────────────────────────────────

-- Works whether or not "Grant API access to new tables automatically" was ticked.
grant usage on schema public to anon, authenticated;
revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (username, avatar) on public.profiles to authenticated;
grant select on public.invite_codes to authenticated;
grant select, delete on public.connections to authenticated;
grant select on public.contact_prefs to authenticated;
grant update (in_core, last_read_at) on public.contact_prefs to authenticated;
grant select, insert (name, color), update (name, color), delete on public.tags to authenticated;
grant select, insert (tag_id, connection_id), delete on public.contact_tags to authenticated;
grant select, insert (connection_id, body, important), update (body, important), delete
  on public.messages to authenticated;
grant select, delete on public.blocks to authenticated;

-- ──────────────────────────────── functions (RPC) ────────────────────────────────

-- Sign-up step 2: after creating a login, turn an invite code into a villager.
create function public.claim_invite(p_code text, p_username text, p_avatar jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_code invite_codes%rowtype;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if exists (select 1 from profiles where id = auth.uid()) then
    raise exception 'you are already a villager' using errcode = 'P0001';
  end if;
  select * into v_code from invite_codes where code = upper(btrim(p_code)) for update;
  if not found or v_code.used_by is not null then
    raise exception 'that invite code is not valid' using errcode = 'P0001';
  end if;
  if exists (select 1 from profiles where username = lower(btrim(p_username))) then
    raise exception 'that username is taken' using errcode = 'P0001';
  end if;
  insert into profiles (id, username, avatar) values (auth.uid(), lower(btrim(p_username)), coalesce(p_avatar, '{}'));
  update invite_codes set used_by = auth.uid(), used_at = now() where code = v_code.code;
end;
$$;

-- Each villager can hold up to 5 unused sign-up codes to give to friends.
create function public.create_invite_code()
returns text language plpgsql security definer set search_path = public as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
begin
  if not exists (select 1 from profiles where id = auth.uid()) then
    raise exception 'not a villager' using errcode = '42501';
  end if;
  perform public.lock_user(auth.uid());
  if (select count(*) from invite_codes where created_by = auth.uid() and used_by is null) >= 5 then
    raise exception 'you already have 5 unused codes' using errcode = 'P0001';
  end if;
  loop
    select 'VLG-' || string_agg(substr(v_alphabet, get_byte(b, 0) % 32 + 1, 1), '')
      into v_code
      from (select gen_random_bytes(1) as b from generate_series(1, 8)) s;
    begin
      insert into invite_codes (code, created_by) values (v_code, auth.uid());
      return v_code;
    exception when unique_violation then
      -- astronomically unlikely; try again
    end;
  end loop;
end;
$$;

-- Ask someone to become a contact. Nothing can be sent to them until they accept.
create function public.send_contact_invite(p_username text, p_reason text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_them uuid;
  v_id uuid;
begin
  if not exists (select 1 from profiles where id = v_me) then
    raise exception 'not a villager' using errcode = '42501';
  end if;
  if char_length(coalesce(p_reason, '')) > 21 then
    raise exception 'reason is limited to 21 characters' using errcode = 'P0001';
  end if;
  select id into v_them from profiles where username = lower(btrim(p_username));
  -- Blocked (either way) looks exactly like "not found".
  if v_them is null or v_them = v_me or exists (
    select 1 from blocks where (blocker_id = v_me and blocked_id = v_them)
                            or (blocker_id = v_them and blocked_id = v_me)
  ) then
    raise exception 'no villager with that name' using errcode = 'P0001';
  end if;

  -- lock both people in a fixed order so limits can't be raced
  perform public.lock_user(least(v_me, v_them));
  perform public.lock_user(greatest(v_me, v_them));

  -- a vanished contact leaves a stale row behind until cleanup; clear it
  delete from connections
   where least(requester_id, addressee_id) = least(v_me, v_them)
     and greatest(requester_id, addressee_id) = greatest(v_me, v_them)
     and status = 'accepted' and last_activity_at <= now() - interval '42 days';
  if exists (select 1 from connections
             where least(requester_id, addressee_id) = least(v_me, v_them)
               and greatest(requester_id, addressee_id) = greatest(v_me, v_them)) then
    raise exception 'you are already connected or an invite is waiting' using errcode = 'P0001';
  end if;
  if public.contact_slots_used(v_me) >= 48 then
    raise exception 'your village is full (48)' using errcode = 'P0001';
  end if;
  if (select count(*) from connections where addressee_id = v_them and status = 'pending') >= 21 then
    raise exception 'they cannot receive invites right now' using errcode = 'P0001';
  end if;

  insert into connections (requester_id, addressee_id, reason)
  values (v_me, v_them, btrim(coalesce(p_reason, '')))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.accept_contact_invite(p_connection uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_c connections%rowtype;
begin
  select * into v_c from connections
   where id = p_connection and addressee_id = auth.uid() and status = 'pending';
  if not found then raise exception 'invite not found' using errcode = 'P0001'; end if;
  perform public.lock_user(least(v_c.requester_id, v_c.addressee_id));
  perform public.lock_user(greatest(v_c.requester_id, v_c.addressee_id));
  if public.contact_slots_used(auth.uid()) >= 48 then
    raise exception 'your village is full (48)' using errcode = 'P0001';
  end if;
  update connections set status = 'accepted', accepted_at = now(), last_activity_at = now()
   where id = p_connection;
  insert into contact_prefs (owner_id, connection_id) values
    (v_c.requester_id, p_connection), (v_c.addressee_id, p_connection)
  on conflict do nothing;
end;
$$;

-- Report someone (optional) and/or block them. Blocking also removes the contact.
create function public.report_contact(p_connection uuid, p_reason text, p_block boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare v_them uuid;
begin
  select case when requester_id = auth.uid() then addressee_id else requester_id end
    into v_them from connections
   where id = p_connection and auth.uid() in (requester_id, addressee_id);
  if v_them is null then raise exception 'contact not found' using errcode = 'P0001'; end if;
  if btrim(coalesce(p_reason, '')) <> '' then
    insert into reports (reporter_id, reported_id, reason)
    values (auth.uid(), v_them, left(btrim(p_reason), 221));
  end if;
  if p_block then
    insert into blocks (blocker_id, blocked_id) values (auth.uid(), v_them) on conflict do nothing;
    delete from connections where id = p_connection;
  end if;
end;
$$;

-- Everything the contact grid needs in one call. Runs with the caller's own permissions.
create function public.my_contacts()
returns table (
  connection_id    uuid,
  contact_id       uuid,
  username         text,
  avatar           jsonb,
  in_core          boolean,
  last_activity_at timestamptz,
  days_quiet       integer,
  outskirts        boolean,
  unread           boolean,
  important_unread boolean,
  tag_ids          uuid[]
) language sql stable security invoker set search_path = public as $$
  select
    c.id,
    p.id,
    p.username,
    p.avatar,
    cp.in_core,
    c.last_activity_at,
    extract(day from now() - c.last_activity_at)::int,
    c.last_activity_at <= now() - interval '21 days',
    exists (select 1 from messages m where m.connection_id = c.id and m.sender_id <> auth.uid()
              and m.deliver_at <= now() and m.deliver_at > cp.last_read_at),
    exists (select 1 from messages m where m.connection_id = c.id and m.sender_id <> auth.uid()
              and m.important and m.deliver_at <= now() and m.deliver_at > cp.last_read_at),
    coalesce((select array_agg(ct.tag_id) from contact_tags ct where ct.connection_id = c.id), '{}')
  from connections c
  join contact_prefs cp on cp.connection_id = c.id and cp.owner_id = auth.uid()
  join profiles p on p.id = case when c.requester_id = auth.uid() then c.addressee_id else c.requester_id end
  where c.status = 'accepted'
  order by p.username;
$$;

create function public.my_invites()
returns table (
  connection_id uuid,
  incoming      boolean,
  username      text,
  avatar        jsonb,
  reason        text,
  created_at    timestamptz
) language sql stable security invoker set search_path = public as $$
  select c.id, c.addressee_id = auth.uid(), p.username, p.avatar, c.reason, c.created_at
  from connections c
  join profiles p on p.id = case when c.requester_id = auth.uid() then c.addressee_id else c.requester_id end
  where c.status = 'pending'
  order by c.created_at desc;
$$;

create function public.delete_account()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  delete from auth.users where id = auth.uid();  -- cascades to everything they own
end;
$$;

-- Run every 15 minutes by 0002_schedules.sql. Deletes for real; nothing is kept.
create function public.village_cleanup()
returns void language sql security definer set search_path = public as $$
  delete from messages    where deliver_at + interval '21 days' <= now();
  delete from connections where status = 'accepted' and last_activity_at <= now() - interval '42 days';
  delete from connections where status = 'pending'  and created_at       <= now() - interval '21 days';
$$;

-- Lock down functions: only signed-in users may call the RPCs; helpers stay internal.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.claim_invite(text, text, jsonb),
  public.create_invite_code(),
  public.send_contact_invite(text, text),
  public.accept_contact_invite(uuid),
  public.report_contact(uuid, text, boolean),
  public.my_contacts(),
  public.my_invites(),
  public.delete_account(),
  public.is_live_party(uuid),
  public.lock_user(uuid)
to authenticated;
