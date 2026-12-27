-- The store behind /everyone (Supabase project "matter-parts"). How it works: docs/EVERYONE.md. Applied on 27 December 2026 as migration from_everyone.
create extension if not exists pgcrypto with schema extensions;
create schema inside;
revoke all on schema inside from public, anon, authenticated;

create table inside.secret (one boolean primary key default true check (one), salt bytea not null default extensions.gen_random_bytes(32), pass text, claim_until timestamptz);
insert into inside.secret default values;
create table inside.parts (
  id text primary key default substr(translate(encode(extensions.gen_random_bytes(9), 'base64'), '+/=', 'xyz'), 1, 10),
  name text not null check (char_length(name) between 2 and 40),
  what text not null check (char_length(what) between 2 and 60),
  maker text not null default '' check (char_length(maker) <= 30),
  html text not null, css text not null default '', js text not null default '',
  print bytea not null unique, made timestamptz not null default now(),
  hidden timestamptz, hidden_by text check (hidden_by in ('reports', 'owner')), cleared timestamptz, sender bytea,
  check (octet_length(html) + octet_length(css) + octet_length(js) <= 120000)
);
create index on inside.parts (made desc) where hidden is null;
create index on inside.parts (sender, made);
create table inside.reports (part text not null references inside.parts on delete cascade, sender bytea not null, why text not null default '' check (char_length(why) <= 200), made timestamptz not null default now(), primary key (part, sender));
create index on inside.reports (sender, made);
create table inside.visits (token bytea primary key, until timestamptz not null);
create table inside.tries (sender bytea not null, made timestamptz not null default now());
create index on inside.tries (sender, made);
alter table inside.secret enable row level security; alter table inside.parts enable row level security; alter table inside.reports enable row level security; alter table inside.visits enable row level security; alter table inside.tries enable row level security;

-- Who asks: a scrambled form of the network address, never the address itself. An IPv6 home counts as one.
create function inside.sender() returns bytea language plpgsql stable security definer set search_path = '' as $$
declare h json := nullif(current_setting('request.headers', true), '')::json; a text; s bytea;
begin
  a := trim(coalesce(h->>'cf-connecting-ip', split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1)));
  if a = '' then a := 'unknown'; end if;
  begin if family(a::inet) = 6 then a := host(network(set_masklen(a::inet, 64))); end if; exception when others then a := left(a, 60); end;
  select salt into s from inside.secret;
  return extensions.hmac(convert_to(a, 'UTF8'), s, 'sha256');
end $$;

-- What a part may not contain. Gives a plain sentence, or null when all is well. The frame on the page blocks the same things a second time.
create function inside.wrong(p_name text, p_what text, p_maker text, html text, css text, js text) returns text language plpgsql immutable set search_path = '' as $$
declare all_ text := html || E'\n' || css || E'\n' || js; bare text := regexp_replace(html || E'\n' || css || E'\n' || js, 'https?://www\.w3\.org/[A-Za-z0-9/.#_-]*', '', 'gi'); words text := p_name || ' ' || p_what || ' ' || p_maker;
begin
  if char_length(p_name) not between 2 and 40 then return 'Give it a name of 2 to 40 letters.'; end if;
  if char_length(p_what) not between 2 and 60 then return 'Say what it is in 2 to 60 letters.'; end if;
  if char_length(p_maker) > 30 then return 'The name of the maker is longer than 30 letters.'; end if;
  if words ~* '(https?:|www\.|\.(com|net|org|io|ru|xyz|top|shop|link)\M|@|<|>)' or words ~ '[[:cntrl:]]' then return 'No addresses or signs like < and @ in the names.'; end if;
  if char_length(trim(html)) < 3 then return 'There is no HTML in it yet.'; end if;
  if octet_length(all_) > 120000 then return 'It is too large. 120 KB is the most.'; end if;
  if bare ~* '(https?:|wss?:)?//[a-z0-9-]+(\.[a-z0-9-]+)+' then return 'It loads or names another address. A part has to stand by itself, with nothing from elsewhere.'; end if;
  if html ~* '<\s*(iframe|frame|object|embed|link|meta|base|portal|applet|fencedframe)\M' then return 'It uses frames, links to files or page settings. A part has to be plain HTML, CSS and a script.'; end if;
  if html ~* '<\s*script\M' then return 'Put the script into the field for the script, not into the HTML.'; end if;
  if css ~* '(</\s*style|@import)' or js ~* '</\s*script' then return 'It closes its own style or script. Take that out.'; end if;
  if html ~* 'type\s*=\s*["'']?\s*password' or html ~* 'autocomplete\s*=\s*["'']?\s*(cc-|current-password|new-password|one-time)' then return 'It asks for passwords or card numbers. Parts from everyone may not do that.'; end if;
  if all_ ~* '\m(fetch|importScripts|eval)\s*\(' or all_ ~* '\m(XMLHttpRequest|WebSocket|EventSource|RTCPeerConnection|webkitRTCPeerConnection|sendBeacon|WebAssembly|SharedWorker|serviceWorker|localStorage|sessionStorage|indexedDB)\M' or all_ ~* 'document\s*\.\s*cookie' or all_ ~* 'new\s+(Function|Worker)\M' or all_ ~* '\mimport\s*[\(\{''"*]' then return 'It talks to the network, stores things or runs hidden code. A part has to work without that.'; end if;
  if all_ ~* '\m(top|parent|opener)\s*\.\s*(location|postMessage|document)' or all_ ~* 'javascript\s*:' then return 'It tries to reach out of its own frame. Take that out.'; end if;
  return null;
end $$;

create function public.everyone_list(p_before timestamptz default null, p_most int default 40) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('count', (select count(*) from inside.parts where hidden is null), 'parts', coalesce((select json_agg(l) from (select id, name, what, maker, made from inside.parts where hidden is null and (p_before is null or made < p_before) order by made desc limit greatest(1, least(coalesce(p_most, 40), 60))) l), '[]'::json));
$$;
create function public.everyone_part(p_id text) returns json language sql stable security definer set search_path = '' as $$
  select row_to_json(l) from (select id, name, what, maker, made, html, css, js from inside.parts where id = p_id and hidden is null) l;
$$;
create function public.everyone_add(p_name text, p_what text, p_maker text, p_html text, p_css text, p_js text) returns json language plpgsql security definer set search_path = '' as $$
declare n text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')); w text := trim(regexp_replace(coalesce(p_what, ''), '\s+', ' ', 'g')); m text := trim(regexp_replace(coalesce(p_maker, ''), '\s+', ' ', 'g')); h text := coalesce(p_html, ''); c text := coalesce(p_css, ''); j text := coalesce(p_js, ''); bad text; who bytea; f bytea; i text;
begin
  if octet_length(h) + octet_length(c) + octet_length(j) > 120000 then return json_build_object('wrong', 'It is too large. 120 KB is the most.'); end if;
  bad := inside.wrong(n, w, m, h, c, j); if bad is not null then return json_build_object('wrong', bad); end if;
  who := inside.sender();
  perform pg_advisory_xact_lock(4402);
  if (select count(*) from inside.parts where sender = who and made > now() - interval '1 day') >= 5 then return json_build_object('wrong', 'You have added five parts today. Tomorrow there is room for more.'); end if;
  if (select count(*) from inside.parts where made > now() - interval '1 day') >= 300 then return json_build_object('wrong', 'Very many parts came in today. Please try again tomorrow.'); end if;
  if (select count(*) from inside.parts) >= 3000 then return json_build_object('wrong', 'The place is full at the moment.'); end if;
  f := extensions.digest(convert_to(regexp_replace(h || c || j, '\s+', '', 'g'), 'UTF8'), 'sha256');
  if exists (select 1 from inside.parts where print = f) then return json_build_object('wrong', 'Exactly this part has been added already.'); end if;
  insert into inside.parts (name, what, maker, html, css, js, print, sender) values (n, w, m, h, c, j, f, who) returning id into i;
  return json_build_object('id', i);
end $$;
create function public.everyone_report(p_id text, p_why text default '') returns json language plpgsql security definer set search_path = '' as $$
declare who bytea := inside.sender();
begin
  if (select count(*) from inside.reports where sender = who and made > now() - interval '1 day') >= 20 then return json_build_object('wrong', 'That is enough for today.'); end if;
  if not exists (select 1 from inside.parts where id = p_id and hidden is null) then return json_build_object('ok', true); end if;
  insert into inside.reports (part, sender, why) values (p_id, who, left(coalesce(p_why, ''), 200)) on conflict do nothing;
  -- three different people: it goes out of sight until the owner has looked. What the owner has brought back needs three new ones.
  update inside.parts p set hidden = now(), hidden_by = 'reports' where id = p_id and (select count(*) from inside.reports r where r.part = p.id and r.made > coalesce(p.cleared, '-infinity')) >= 3;
  return json_build_object('ok', true);
end $$;

-- The owner's desk
create function public.everyone_claim(p_pass text) returns json language plpgsql security definer set search_path = '' as $$
begin
  if char_length(coalesce(p_pass, '')) < 12 then return json_build_object('wrong', 'Take at least 12 letters.'); end if;
  if octet_length(p_pass) > 72 then return json_build_object('wrong', 'That is too long. 72 letters are the most.'); end if;
  update inside.secret set pass = extensions.crypt(p_pass, extensions.gen_salt('bf', 11)), claim_until = null where claim_until > now();
  if not found then return json_build_object('wrong', 'The time for setting the password is over.'); end if;
  return json_build_object('ok', true);
end $$;
create function public.everyone_enter(p_pass text) returns json language plpgsql security definer set search_path = '' as $$
declare who bytea := inside.sender(); t text; h text;
begin
  delete from inside.tries where made < now() - interval '1 day'; delete from inside.visits where until < now();
  if (select count(*) from inside.tries where sender = who and made > now() - interval '1 hour') >= 8 or (select count(*) from inside.tries where made > now() - interval '1 hour') >= 60 then return json_build_object('wrong', 'Too many tries. Wait an hour.'); end if;
  select pass into h from inside.secret;
  if h is null or octet_length(coalesce(p_pass, '')) > 72 or extensions.crypt(coalesce(p_pass, ''), h) <> h then insert into inside.tries (sender) values (who); return json_build_object('wrong', 'That is not the password.'); end if;
  t := encode(extensions.gen_random_bytes(32), 'hex'); insert into inside.visits values (extensions.digest(t, 'sha256'), now() + interval '12 hours');
  return json_build_object('token', t);
end $$;
create function inside.owner(p_token text) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from inside.visits where token = extensions.digest(coalesce(p_token, ''), 'sha256') and until > now()); $$;
create function public.everyone_desk(p_token text) returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not inside.owner(p_token) then return json_build_object('wrong', 'Please enter again.'); end if;
  return json_build_object('parts', coalesce((select json_agg(l) from (select p.id, p.name, p.what, p.maker, p.made, p.hidden, p.hidden_by, p.html, p.css, p.js, count(r.*) filter (where r.made > coalesce(p.cleared, '-infinity')) as reports, coalesce(json_agg(r.why) filter (where r.why <> ''), '[]'::json) as why from inside.parts p left join inside.reports r on r.part = p.id group by p.id order by (p.hidden_by = 'reports') desc nulls last, count(r.*) desc, p.made desc limit 200) l), '[]'::json));
end $$;
create function public.everyone_hide(p_token text, p_id text, p_hide boolean) returns json language plpgsql security definer set search_path = '' as $$
begin
  if not inside.owner(p_token) then return json_build_object('wrong', 'Please enter again.'); end if;
  if p_hide then update inside.parts set hidden = now(), hidden_by = 'owner' where id = p_id; else update inside.parts set hidden = null, hidden_by = null, cleared = now() where id = p_id; end if;
  return json_build_object('ok', true);
end $$;

revoke all on all functions in schema inside from public, anon, authenticated;
revoke all on function public.everyone_list(timestamptz, int), public.everyone_part(text), public.everyone_add(text, text, text, text, text, text), public.everyone_report(text, text), public.everyone_claim(text), public.everyone_enter(text), public.everyone_desk(text), public.everyone_hide(text, text, boolean) from public, authenticated;
grant execute on function public.everyone_list(timestamptz, int), public.everyone_part(text), public.everyone_add(text, text, text, text, text, text), public.everyone_report(text, text), public.everyone_claim(text), public.everyone_enter(text), public.everyone_desk(text), public.everyone_hide(text, text, boolean) to anon;
