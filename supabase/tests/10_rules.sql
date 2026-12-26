-- Rule tests. Each block runs as a specific villager through the same
-- permissions the app uses. Run with scripts/test-db.sh.
\set a '''aaaaaaaa-0000-0000-0000-000000000001'''
\set b '''bbbbbbbb-0000-0000-0000-000000000002'''
\set c '''cccccccc-0000-0000-0000-000000000003'''

insert into auth.users (id) values (:a), (:b), (:c);
insert into public.invite_codes (code) values ('VLG-FOUNDER');

-- ── sign-up ──
select set_config('request.jwt.claim.sub', :a, false); set role authenticated;
select t.fails($$select claim_invite('VLG-NOPE', 'ana')$$, 'bad invite code rejected');
select claim_invite('vlg-founder', 'Ana');
select t.ok((select username from profiles where id = auth.uid()) = 'ana', 'founder signs up, username lowercased');
select t.fails($$select claim_invite('VLG-FOUNDER', 'ana2')$$, 'cannot claim twice');
create temp table codes as select create_invite_code() as code union all select create_invite_code();
select t.ok((select count(*) from codes where code ~ '^VLG-[A-Z2-9]{8}$') = 2, 'invite codes generated');
select t.ok((select count(*) from invite_codes) = 2, 'only own codes visible');
reset role;

select set_config('request.jwt.claim.sub', :b, false); set role authenticated;
select t.fails($$select claim_invite('VLG-FOUNDER', 'ben')$$, 'used code rejected');
select claim_invite((select min(code) from codes), 'ben');
reset role;
select set_config('request.jwt.claim.sub', :c, false); set role authenticated;
select t.fails($$select claim_invite((select max(code) from codes), 'ana')$$, 'taken username rejected');
select claim_invite((select max(code) from codes), 'cleo');
reset role;
select t.ok((select count(*) from profiles) = 3, 'three villagers');

-- ── privacy: nobody can browse villagers ──
select set_config('request.jwt.claim.sub', :c, false); set role authenticated;
select t.ok((select count(*) from profiles) = 1, 'a stranger sees only themself');
reset role;

-- ── contact invites ──
select set_config('request.jwt.claim.sub', :a, false); set role authenticated;
select t.fails($$select send_contact_invite('ben', 'this reason is way too long')$$, 'reason over 21 chars rejected');
select t.fails($$select send_contact_invite('nobody')$$, 'unknown username rejected');
select send_contact_invite('ben', 'film night');
select t.fails($$select send_contact_invite('ben')$$, 'duplicate invite rejected');
select t.fails($$insert into messages (connection_id, body) select id, 'hi' from connections$$, 'no messages before invite accepted');
reset role;

select set_config('request.jwt.claim.sub', :b, false); set role authenticated;
select t.ok((select reason from my_invites() where incoming) = 'film night', 'ben sees invite with reason');
select t.fails($$update connections set status = 'accepted'$$, 'cannot accept by editing the row');
select accept_contact_invite((select connection_id from my_invites()));
select t.ok((select count(*) from my_contacts()) = 1, 'ben has ana as contact');
reset role;

-- ── messages: the 1-hour walk ──
select set_config('request.jwt.claim.sub', :a, false); set role authenticated;
insert into messages (connection_id, body) select connection_id, 'see you at the cinema?' from my_contacts();
select t.fails($$insert into messages (connection_id, body, deliver_at) select connection_id, 'now!', now() from my_contacts()$$, 'cannot set delivery time');
select t.fails($$insert into messages (connection_id, body) select connection_id, repeat('x', 222) from my_contacts()$$, '222 characters rejected');
select t.fails($$insert into messages (connection_id, body) select connection_id, 'party 🎉' from my_contacts()$$, 'emoji rejected');
select t.fails($$insert into messages (connection_id, body) select connection_id, 'ok ✌' from my_contacts()$$, 'dingbat emoji rejected');
insert into messages (connection_id, body) select connection_id, repeat('y', 221) from my_contacts();
update messages set body = 'see you at the cinema at 8?' where body like 'see you%';
select t.ok((select edited_at is not null from messages where body = 'see you at the cinema at 8?'), 'edit while walking');
delete from messages where body = repeat('y', 221);
select t.ok((select count(*) from messages) = 1, 'withdraw while walking');
reset role;

select set_config('request.jwt.claim.sub', :b, false); set role authenticated;
select t.ok((select count(*) from messages) = 0, 'recipient cannot see a message still on the way');
select t.ok((select not unread from my_contacts()), 'no glow before arrival');
reset role;

-- time travel (bypasses the delivery-time guard, which only a test may do)
set session_replication_role = replica;
update messages set deliver_at = now() - interval '1 minute', created_at = now() - interval '61 minutes';
update contact_prefs set last_read_at = now() - interval '2 hours';
set session_replication_role = origin;

select set_config('request.jwt.claim.sub', :b, false); set role authenticated;
select t.ok((select count(*) from messages) = 1, 'recipient sees it after the hour');
select t.ok((select unread from my_contacts()), 'contact glows: has written');
update contact_prefs set last_read_at = now();
select t.ok((select not unread from my_contacts()), 'glow clears after reading');
reset role;

select set_config('request.jwt.claim.sub', :a, false); set role authenticated;
update messages set body = 'changed after delivery';
delete from messages;
select t.ok((select body from messages) = 'see you at the cinema at 8?', 'delivered messages cannot be edited or withdrawn');
reset role;

-- ── privacy: a third person can't read or touch it ──
select set_config('request.jwt.claim.sub', :c, false); set role authenticated;
select t.ok((select count(*) from messages) = 0, 'stranger sees no messages');
select t.ok((select count(*) from connections) = 0, 'stranger sees no connections');
delete from connections;
reset role;
select id as ab_conn from connections \gset
select set_config('request.jwt.claim.sub', :c, false); set role authenticated;
select t.fails(format('insert into messages (connection_id, body) values (%L, %L)', :'ab_conn', 'hi'), 'stranger cannot write into others'' chat');
insert into tags (name) values ('spy');
select t.fails(format('insert into contact_tags (tag_id, connection_id) select id, %L from tags', :'ab_conn'), 'cannot tag someone else''s contact');
reset role;
select t.ok((select count(*) from connections) = 1, 'stranger cannot delete others'' connections');

-- read receipts stay private
select set_config('request.jwt.claim.sub', :a, false); set role authenticated;
select t.ok((select count(*) from contact_prefs) = 1, 'you only see your own read state');
reset role;

-- ── fading: outskirts and vanishing ──
update connections set last_activity_at = now() - interval '30 days';
select set_config('request.jwt.claim.sub', :a, false); set role authenticated;
select t.ok((select outskirts from my_contacts()), 'quiet 30 days → outskirts');
reset role;
update connections set last_activity_at = now() - interval '43 days';
select set_config('request.jwt.claim.sub', :a, false); set role authenticated;
select t.ok((select count(*) from my_contacts()) = 0, 'quiet 43 days → vanished');
select t.ok((select count(*) from messages) = 0, 'vanished contact''s messages are gone');
reset role;
update connections set last_activity_at = now() - interval '25 days';
select set_config('request.jwt.claim.sub', :a, false); set role authenticated;
insert into messages (connection_id, body) select connection_id, 'still there?' from my_contacts();
select t.ok((select not outskirts from my_contacts()), 'writing brings a contact back from the outskirts');
reset role;

-- message expiry
set session_replication_role = replica;
update messages set deliver_at = now() - interval '22 days' where body = 'see you at the cinema at 8?';
set session_replication_role = origin;
select set_config('request.jwt.claim.sub', :b, false); set role authenticated;
select t.ok((select count(*) from messages where body like 'see you%') = 0, 'message hidden 21 days after arrival');
reset role;
select village_cleanup();
select t.ok((select count(*) from messages where body like 'see you%') = 0, 'cleanup deletes expired messages');

-- ── tags and the core ──
select set_config('request.jwt.claim.sub', :a, false); set role authenticated;
insert into tags (name, color) values ('film', 'amber'), ('family', 'moss');
insert into contact_tags (tag_id, connection_id)
  select t2.id, c.connection_id from tags t2, my_contacts() c;
select t.ok((select cardinality(tag_ids) from my_contacts()) = 2, 'a contact can carry several tags');
update contact_prefs set in_core = true;
select t.ok((select in_core from my_contacts()), 'added to core');
reset role;


-- core limit 5 and village limit 48 (fill with synthetic villagers)
insert into auth.users (id) select gen_random_uuid() from generate_series(1, 47);
insert into profiles (id, username) select id, 'vil' || row_number() over () from auth.users
  where id not in (:a, :b, :c);
insert into connections (requester_id, addressee_id, status)
  select :a, id, 'accepted' from profiles where username like 'vil%';
insert into contact_prefs (owner_id, connection_id)
  select :a, id from connections where requester_id = :a and addressee_id <> :b;

select set_config('request.jwt.claim.sub', :a, false); set role authenticated;
update contact_prefs set in_core = true
  where connection_id in (select connection_id from my_contacts() where not in_core limit 4);
select t.ok((select count(*) from my_contacts() where in_core) = 5, 'core holds 5');
select t.fails($$update contact_prefs set in_core = true where connection_id = (select connection_id from my_contacts() where not in_core limit 1)$$, 'sixth core member rejected');
select t.ok((select count(*) from my_contacts()) = 48, '48 contacts');
select t.fails($$select send_contact_invite('cleo')$$, '49th contact rejected');
reset role;

-- ── report & block ──
select set_config('request.jwt.claim.sub', :b, false); set role authenticated;
select report_contact((select connection_id from my_contacts()), 'unkind', true);
select t.ok((select count(*) from my_contacts()) = 0, 'block removes the contact');
reset role;
select t.ok((select count(*) from reports) = 1, 'report stored');
select set_config('request.jwt.claim.sub', :a, false); set role authenticated;
delete from connections where addressee_id <> :b;  -- free up slots
select t.fails($$select send_contact_invite('ben')$$, 'blocked person cannot re-invite');
reset role;

-- ── delete account ──
select set_config('request.jwt.claim.sub', :c, false); set role authenticated;
select delete_account();
reset role;
select t.ok(not exists (select 1 from profiles where username = 'cleo'), 'account deleted with everything');
