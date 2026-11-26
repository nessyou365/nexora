-- NEXORA Supabase schema (run in the Supabase SQL editor).
-- Every client-facing table has RLS enabled. Use only the publishable/anon key in the browser.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '', username text unique, university text not null default '',
  department text default '', year_of_study int, bio text default '', avatar_url text,
  cover_url text, interests text[] not null default '{}', skills text[] not null default '{}',
  xp int not null default 0 check (xp >= 0), weekly_xp int not null default 0 check (weekly_xp >= 0),
  current_streak int not null default 0 check (current_streak >= 0), last_active_date date, weekly_xp_week date,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(), author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null default '', image_url text, hashtags text[] not null default '{}',
  poll jsonb, visibility text not null default 'campus' check (visibility in ('campus','private')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(), post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade, content text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(), primary key(post_id,user_id)
);
create table if not exists public.post_poll_votes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  option_index int not null check(option_index >= 0),
  created_at timestamptz not null default now(), primary key(post_id,user_id)
);
create table if not exists public.bookmarks (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(), primary key(post_id,user_id)
);
create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(), primary key(follower_id,following_id), check(follower_id <> following_id)
);
create table if not exists public.clubs (
  id uuid primary key default gen_random_uuid(), slug text unique, name text not null, description text not null default '',
  category text not null default 'Community', cover_url text, logo_url text, created_by uuid references public.profiles(id),
  is_approved boolean not null default true, created_at timestamptz not null default now()
);
create table if not exists public.club_members (
  club_id uuid not null references public.clubs(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check(role in ('member','leader','admin')),
  created_at timestamptz not null default now(), primary key(club_id,user_id)
);
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(), organizer_id uuid references public.profiles(id) on delete set null,
  slug text unique, club_id uuid references public.clubs(id) on delete set null, title text not null, description text not null default '',
  category text not null default 'Community', starts_at timestamptz not null, ends_at timestamptz,
  location text not null default '', image_url text, created_at timestamptz not null default now()
);
create table if not exists public.event_attendees (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'registered' check(status in ('registered','interested')),
  created_at timestamptz not null default now(), primary key(event_id,user_id)
);
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(), slug text unique not null, title text not null,
  description text not null default '', xp_reward int not null default 0 check(xp_reward >= 0),
  achievement_slug text, active_from date, active_until date, created_at timestamptz not null default now()
);
create table if not exists public.user_challenges (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  challenge_day date not null default current_date, xp_earned int not null default 0 check(xp_earned >= 0),
  completed_at timestamptz not null default now(), unique(user_id,challenge_id,challenge_day)
);
create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(), slug text unique not null, name text not null,
  description text not null default '', icon text, created_at timestamptz not null default now()
);
create table if not exists public.user_achievements (
  user_id uuid not null references public.profiles(id) on delete cascade,
  achievement_id uuid not null references public.achievements(id) on delete cascade,
  awarded_at timestamptz not null default now(), primary key(user_id,achievement_id)
);
create table if not exists public.ideas (
  id uuid primary key default gen_random_uuid(), author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null, description text not null, category text not null default 'Campus life', cover_url text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.idea_votes (
  idea_id uuid not null references public.ideas(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(), primary key(idea_id,user_id)
);
create table if not exists public.idea_comments (
  id uuid primary key default gen_random_uuid(), idea_id uuid not null references public.ideas(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade, content text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(), recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null, kind text not null, payload jsonb not null default '{}',
  read_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(), created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(), primary key(conversation_id,user_id)
);
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(), conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade, content text not null,
  created_at timestamptz not null default now(), read_at timestamptz
);
create table if not exists public.marketplace_items (
  id uuid primary key default gen_random_uuid(), seller_id uuid not null references public.profiles(id) on delete cascade,
  title text not null, description text not null default '', price numeric(10,2) not null default 0 check(price >= 0),
  category text not null default 'Other', image_url text, status text not null default 'available' check(status in ('available','reserved','sold')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.xp_ledger (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
  source_key text not null, xp_amount int not null check(xp_amount between 0 and 500), created_at timestamptz not null default now(),
  unique(user_id,source_key)
);
create table if not exists public.game_scores (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
  game_slug text not null check(game_slug in ('trivia','memory','word','logo')),
  played_day date not null default current_date, score int not null default 0 check(score >= 0), played_at timestamptz not null default now(),
  unique(user_id,game_slug,played_day)
);

-- Profile rows are created automatically after email/password registration.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, full_name, university)
  values(new.id, coalesce(new.raw_user_meta_data->>'full_name',''), coalesce(new.raw_user_meta_data->>'university',''))
  on conflict(id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_poll_votes enable row level security;
alter table public.bookmarks enable row level security;
alter table public.follows enable row level security;
alter table public.clubs enable row level security;
alter table public.club_members enable row level security;
alter table public.events enable row level security;
alter table public.event_attendees enable row level security;
alter table public.challenges enable row level security;
alter table public.user_challenges enable row level security;
alter table public.achievements enable row level security;
alter table public.user_achievements enable row level security;
alter table public.ideas enable row level security;
alter table public.idea_votes enable row level security;
alter table public.idea_comments enable row level security;
alter table public.notifications enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.marketplace_items enable row level security;
alter table public.xp_ledger enable row level security;
alter table public.game_scores enable row level security;

-- Public campus content: signed-in users can read; owners manage their rows.
create policy "profiles readable by campus" on public.profiles for select to authenticated using (true);
create policy "profiles insert own" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "profiles update own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "posts readable by campus" on public.posts for select to authenticated using (visibility = 'campus' or author_id = auth.uid());
create policy "posts create own" on public.posts for insert to authenticated with check (author_id = auth.uid());
create policy "posts update own" on public.posts for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "posts delete own" on public.posts for delete to authenticated using (author_id = auth.uid());
create policy "comments readable by campus" on public.comments for select to authenticated using (exists(select 1 from public.posts p where p.id = post_id and (p.visibility = 'campus' or p.author_id = auth.uid())));
create policy "comments create own" on public.comments for insert to authenticated with check (author_id = auth.uid());
create policy "comments update own" on public.comments for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "comments delete own" on public.comments for delete to authenticated using (author_id = auth.uid());

create policy "likes visible to campus" on public.post_likes for select to authenticated using (true);
create policy "like as self" on public.post_likes for insert to authenticated with check (user_id = auth.uid());
create policy "unlike as self" on public.post_likes for delete to authenticated using (user_id = auth.uid());
create policy "poll votes visible to campus" on public.post_poll_votes for select to authenticated using (true);
create policy "cast poll vote as self" on public.post_poll_votes for insert to authenticated with check (user_id=auth.uid());
create policy "change own poll vote" on public.post_poll_votes for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy "remove own poll vote" on public.post_poll_votes for delete to authenticated using(user_id=auth.uid());
create policy "bookmarks private to owner" on public.bookmarks for select to authenticated using (user_id = auth.uid());
create policy "bookmark as self" on public.bookmarks for insert to authenticated with check (user_id = auth.uid());
create policy "remove own bookmark" on public.bookmarks for delete to authenticated using (user_id = auth.uid());
create policy "follows visible to campus" on public.follows for select to authenticated using (true);
create policy "follow as self" on public.follows for insert to authenticated with check (follower_id = auth.uid());
create policy "unfollow as self" on public.follows for delete to authenticated using (follower_id = auth.uid());

create policy "clubs readable by campus" on public.clubs for select to authenticated using (is_approved or created_by = auth.uid());
create policy "club proposals by owner" on public.clubs for insert to authenticated with check (created_by = auth.uid());
create policy "club owners update" on public.clubs for update to authenticated using (created_by = auth.uid()) with check (created_by = auth.uid());
create policy "club owners delete" on public.clubs for delete to authenticated using (created_by = auth.uid());
create policy "memberships readable by campus" on public.club_members for select to authenticated using (true);
create policy "join as self" on public.club_members for insert to authenticated with check (user_id = auth.uid() and role = 'member');
create policy "leave own club" on public.club_members for delete to authenticated using (user_id = auth.uid());
create policy "events readable by campus" on public.events for select to authenticated using (true);
create policy "create event as self" on public.events for insert to authenticated with check (organizer_id = auth.uid());
create policy "organizer edits event" on public.events for update to authenticated using (organizer_id = auth.uid()) with check (organizer_id = auth.uid());
create policy "organizer deletes event" on public.events for delete to authenticated using (organizer_id = auth.uid());
create policy "attendees readable by campus" on public.event_attendees for select to authenticated using (true);
create policy "rsvp as self" on public.event_attendees for insert to authenticated with check (user_id = auth.uid());
create policy "edit own rsvp" on public.event_attendees for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "cancel own rsvp" on public.event_attendees for delete to authenticated using (user_id = auth.uid());

create policy "challenges readable by campus" on public.challenges for select to authenticated using (true);
create policy "challenge progress readable by owner" on public.user_challenges for select to authenticated using (user_id = auth.uid());
create policy "challenge progress by owner" on public.user_challenges for insert to authenticated with check (user_id = auth.uid());
create policy "challenge progress update by owner" on public.user_challenges for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "achievements readable by campus" on public.achievements for select to authenticated using (true);
create policy "own earned achievements readable" on public.user_achievements for select to authenticated using (user_id = auth.uid());
create policy "award achievement to self" on public.user_achievements for insert to authenticated with check (user_id = auth.uid());
create policy "ideas readable by campus" on public.ideas for select to authenticated using (true);
create policy "publish idea as self" on public.ideas for insert to authenticated with check (author_id = auth.uid());
create policy "edit own idea" on public.ideas for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "delete own idea" on public.ideas for delete to authenticated using (author_id = auth.uid());
create policy "votes visible to campus" on public.idea_votes for select to authenticated using (true);
create policy "vote as self" on public.idea_votes for insert to authenticated with check (user_id = auth.uid());
create policy "remove own vote" on public.idea_votes for delete to authenticated using (user_id = auth.uid());
create policy "idea comments readable by campus" on public.idea_comments for select to authenticated using (true);
create policy "comment on idea as self" on public.idea_comments for insert to authenticated with check (author_id = auth.uid());
create policy "edit own idea comment" on public.idea_comments for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "delete own idea comment" on public.idea_comments for delete to authenticated using (author_id = auth.uid());
create policy "notifications private to recipient" on public.notifications for select to authenticated using (recipient_id = auth.uid());
create policy "recipients update notifications" on public.notifications for update to authenticated using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());

-- Conversation membership is the authorization boundary for both threads and messages.
create or replace function public.is_conversation_member(thread_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.conversation_members m where m.conversation_id = thread_id and m.user_id = auth.uid());
$$;
revoke all on function public.is_conversation_member(uuid) from public;
grant execute on function public.is_conversation_member(uuid) to authenticated;
create policy "conversation members read threads" on public.conversations for select to authenticated using (public.is_conversation_member(id));
create policy "create thread as self" on public.conversations for insert to authenticated with check (created_by = auth.uid());
create policy "memberships visible to members" on public.conversation_members for select to authenticated using (public.is_conversation_member(conversation_id));
create policy "creator adds thread members" on public.conversation_members for insert to authenticated with check (exists(select 1 from public.conversations c where c.id = conversation_id and c.created_by = auth.uid()));
create policy "leave conversation" on public.conversation_members for delete to authenticated using (user_id = auth.uid());
create policy "messages visible to conversation members" on public.messages for select to authenticated using (public.is_conversation_member(conversation_id));
create policy "send message as member" on public.messages for insert to authenticated with check (sender_id = auth.uid() and public.is_conversation_member(conversation_id));
create policy "sender updates own message" on public.messages for update to authenticated using (sender_id = auth.uid()) with check (sender_id = auth.uid());
create policy "sender deletes own message" on public.messages for delete to authenticated using (sender_id = auth.uid());
create policy "marketplace readable by campus" on public.marketplace_items for select to authenticated using (true);
create policy "list item as self" on public.marketplace_items for insert to authenticated with check (seller_id = auth.uid());
create policy "seller updates own item" on public.marketplace_items for update to authenticated using (seller_id = auth.uid()) with check (seller_id = auth.uid());
create policy "seller removes own item" on public.marketplace_items for delete to authenticated using (seller_id = auth.uid());
create policy "own xp history readable" on public.xp_ledger for select to authenticated using(user_id = auth.uid());
create policy "own game scores readable" on public.game_scores for select to authenticated using(user_id = auth.uid());

-- Score changes are idempotent and run with a trusted database function, not a client-side profile update.
create or replace function public.award_xp(p_amount int, p_source_key text, p_achievement_slug text default null)
returns int language plpgsql security definer set search_path = public as $$
declare added int;
begin
  if auth.uid() is null or p_amount < 0 or p_amount > 500 or length(p_source_key) > 180 then raise exception 'Invalid XP award'; end if;
  insert into public.xp_ledger(user_id,source_key,xp_amount) values(auth.uid(),p_source_key,p_amount) on conflict(user_id,source_key) do nothing;
  get diagnostics added = row_count;
  if added = 1 then
    update public.profiles set xp=xp+p_amount,
      weekly_xp=case when weekly_xp_week=date_trunc('week',current_date)::date then weekly_xp+p_amount else p_amount end,
      weekly_xp_week=date_trunc('week',current_date)::date,
      current_streak=case when last_active_date=current_date then current_streak when last_active_date=current_date-1 then current_streak+1 else 1 end,
      last_active_date=current_date, updated_at=now() where id=auth.uid();
    if p_achievement_slug is not null then
      insert into public.user_achievements(user_id,achievement_id)
      select auth.uid(), id from public.achievements where slug=p_achievement_slug on conflict do nothing;
    end if;
  end if;
  return coalesce((select xp from public.profiles where id=auth.uid()),0);
end;
$$;
create or replace function public.complete_challenge(p_slug text)
returns table(completed boolean, xp_awarded int, total_xp int)
language plpgsql security definer set search_path = public as $$
declare challenge_row public.challenges%rowtype; inserted int;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select * into challenge_row from public.challenges where slug=p_slug and (active_from is null or active_from<=current_date) and (active_until is null or active_until>=current_date);
  if not found then raise exception 'Challenge is unavailable'; end if;
  if p_slug='share-idea' and not exists(select 1 from public.ideas where author_id=auth.uid() and created_at::date=current_date) then raise exception 'Share an idea before completing this challenge'; end if;
  if p_slug='discussion' and not exists(select 1 from public.comments where author_id=auth.uid() and created_at::date=current_date) then raise exception 'Join a discussion before completing this challenge'; end if;
  if p_slug='discover-club' and not exists(select 1 from public.club_members where user_id=auth.uid() and created_at::date=current_date) then raise exception 'Join a club before completing this challenge'; end if;
  if p_slug='knowledge-quiz' and not exists(select 1 from public.game_scores where user_id=auth.uid() and game_slug='trivia' and played_day=current_date) then raise exception 'Finish today’s trivia before completing this challenge'; end if;
  insert into public.user_challenges(user_id,challenge_id,challenge_day,xp_earned)
  values(auth.uid(),challenge_row.id,current_date,challenge_row.xp_reward) on conflict(user_id,challenge_id,challenge_day) do nothing;
  get diagnostics inserted = row_count;
  if inserted=1 then perform public.award_xp(challenge_row.xp_reward,'challenge:'||p_slug||':'||current_date::text,challenge_row.achievement_slug); end if;
  return query select inserted=1, case when inserted=1 then challenge_row.xp_reward else 0 end,
    coalesce((select p.xp from public.profiles p where p.id=auth.uid()),0);
end;
$$;
create or replace function public.submit_game_result(p_game_slug text,p_score int)
returns table(best_score int,xp_awarded int,total_xp int)
language plpgsql security definer set search_path=public as $$
declare reward int; best int;
begin
  if auth.uid() is null or p_game_slug not in ('trivia','memory','word','logo') or p_score<0 then raise exception 'Invalid game result'; end if;
  if (p_game_slug='trivia' and p_score>50) or (p_game_slug='memory' and p_score>120) or (p_game_slug='word' and (p_score>40 or p_score%10<>0)) or (p_game_slug='logo' and (p_score>100 or p_score%20<>0)) then raise exception 'Invalid game score'; end if;
  insert into public.game_scores(user_id,game_slug,played_day,score) values(auth.uid(),p_game_slug,current_date,p_score)
  on conflict(user_id,game_slug,played_day) do update set score=greatest(public.game_scores.score,excluded.score),played_at=now();
  select score into best from public.game_scores where user_id=auth.uid() and game_slug=p_game_slug and played_day=current_date;
  reward:=case when p_game_slug='trivia' then 0 when p_game_slug='memory' then 35 when p_game_slug='word' then 25 when p_game_slug='logo' then 30 else 0 end;
  if reward>0 then perform public.award_xp(reward,'game:'||p_game_slug||':'||current_date::text,case when p_game_slug='memory' then 'social-explorer' when p_game_slug='word' then 'creative-mind' when p_game_slug='logo' then 'club-explorer' else null end); end if;
  return query select best,reward,coalesce((select xp from public.profiles where id=auth.uid()),0);
end;
$$;
create or replace function public.award_club_join_xp() returns trigger language plpgsql security definer set search_path=public as $$
begin
  perform public.award_xp(10,'club-join:'||new.club_id::text||':'||current_date::text,'club-explorer');
  return new;
end;
$$;
drop trigger if exists club_join_xp on public.club_members;
create trigger club_join_xp after insert on public.club_members for each row execute procedure public.award_club_join_xp();
revoke all on function public.award_xp(int,text,text) from public;
revoke all on function public.complete_challenge(text) from public;
revoke all on function public.submit_game_result(text,int) from public;
grant execute on function public.complete_challenge(text), public.submit_game_result(text,int) to authenticated;

grant select on public.profiles, public.posts, public.comments, public.post_likes, public.follows, public.clubs, public.club_members, public.events, public.event_attendees, public.challenges, public.achievements, public.ideas, public.idea_votes, public.marketplace_items to authenticated;
grant select, insert, update, delete on public.posts, public.comments, public.post_likes, public.post_poll_votes, public.bookmarks, public.follows, public.clubs, public.club_members, public.events, public.event_attendees, public.ideas, public.idea_votes, public.idea_comments, public.notifications, public.conversations, public.conversation_members, public.messages, public.marketplace_items, public.game_scores to authenticated;
revoke insert, update on public.profiles from authenticated;
grant insert(id,full_name,university) on public.profiles to authenticated;
grant update(full_name,username,university,department,year_of_study,bio,avatar_url,cover_url,interests,skills,updated_at) on public.profiles to authenticated;
revoke insert, update, delete on public.user_challenges, public.user_achievements, public.xp_ledger, public.game_scores from authenticated;
grant select on public.user_challenges, public.user_achievements, public.notifications, public.conversations, public.conversation_members, public.messages, public.bookmarks to authenticated;
grant select on public.xp_ledger to authenticated;
grant select on public.game_scores to authenticated;

-- Public reads, private per-user writes. Upload object names must start with auth.uid().
insert into storage.buckets(id,name,public, file_size_limit, allowed_mime_types)
values('avatars','avatars',true,5242880,array['image/jpeg','image/png','image/webp']),
      ('post-media','post-media',true,10485760,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
create policy "public image read" on storage.objects for select using (bucket_id in ('avatars','post-media'));
create policy "upload into own folder" on storage.objects for insert to authenticated with check (bucket_id in ('avatars','post-media') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "update own uploaded image" on storage.objects for update to authenticated using (bucket_id in ('avatars','post-media') and owner_id = auth.uid()::text) with check (bucket_id in ('avatars','post-media') and owner_id = auth.uid()::text);
create policy "delete own uploaded image" on storage.objects for delete to authenticated using (bucket_id in ('avatars','post-media') and owner_id = auth.uid()::text);

-- Seed reusable public achievements. Challenges can be edited in the Supabase table editor.
insert into public.achievements(slug,name,description,icon) values
('creative-mind','Creative Mind','For sharing an original idea','✦'),
('social-explorer','Social Explorer','For making new connections','◎'),
('knowledge-seeker','Knowledge Seeker','For curious minds and quiz wins','✳'),
('community-hero','Community Hero','For showing up for others','♡'),
('club-explorer','Club Explorer','For finding your campus corner','⌘'),
('top-contributor','Top Contributor','For making the community brighter','⚡')
on conflict(slug) do nothing;

insert into public.challenges(slug,title,description,xp_reward,achievement_slug) values
('share-idea','Share a creative idea','Publish a creative idea to the Idea Wall',35,'creative-mind'),
('discussion','Join a discussion','Leave a thoughtful comment on a community post',15,'top-contributor'),
('discover-club','Discover a new club','Join a campus community',25,'club-explorer'),
('knowledge-quiz','Complete a knowledge quiz','Finish the daily campus trivia quiz',20,'knowledge-seeker'),
('help-student','Help another student','Offer a helpful moment to a fellow student',30,'community-hero')
on conflict(slug) do update set title=excluded.title,description=excluded.description,xp_reward=excluded.xp_reward,achievement_slug=excluded.achievement_slug;

insert into public.clubs(slug,name,description,category,cover_url,logo_url,is_approved) values
('technology','Technology Club','A welcoming place to explore technology, learn by making, and build projects with curious people.','Technology','https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1000&q=85','⌘',true),
('ai-robotics','AI & Robotics Club','Experiment with robotics, machine learning, and the ideas shaping the next generation of technology.','Technology','https://images.unsplash.com/photo-1485827404703-89b55fcc595e?auto=format&fit=crop&w=1000&q=85','✣',true),
('creative','Creative Club','A studio for ideas, experiments, shared materials, and people who like making things together.','Arts & culture','https://images.unsplash.com/photo-1528605248644-14dd04022da1?auto=format&fit=crop&w=1000&q=85','✳',true),
('photography','Photography Club','Find new perspectives on familiar places and make campus stories together, one frame at a time.','Arts & culture','https://images.unsplash.com/photo-1452587925148-ce544e77e70d?auto=format&fit=crop&w=1000&q=85','◉',true),
('sports','Sports Club','Move, play, and find your people through casual sport, active meetups, and friendly campus matches.','Sports & recreation','https://images.unsplash.com/photo-1517649763962-0c623066013b?auto=format&fit=crop&w=1000&q=85','✦',true),
('entrepreneurship','Entrepreneurship Club','Turn thoughtful ideas into real projects with peers, alumni mentors, and a little bit of momentum.','Business & innovation','https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=1000&q=85','↗',true),
('reading','Reading Club','Read across genres, trade recommendations, and make space for good conversations and quiet moments.','Arts & culture','https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=1000&q=85','❝',true),
('volunteering','Volunteering Club','Show up for the people and places around us through practical, thoughtful community projects.','Community & service','https://images.unsplash.com/photo-1531206715517-5c0ba140b2b8?auto=format&fit=crop&w=1000&q=85','♡',true)
on conflict(slug) do nothing;
insert into public.events(slug,club_id,title,description,category,starts_at,location,image_url) values
('tech-build-night',(select id from public.clubs where slug='technology'),'Open Build Night: Little Campus Tools','Bring a curious question or a half-finished project. We will have small teams, friendly mentors, and plenty of table space.','Technology','2026-11-28 18:00:00+00','Innovation Hub · Studio 2','https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1000&q=85'),
('robotics-open-lab',(select id from public.clubs where slug='ai-robotics'),'Robotics Open Lab','See the rover project in action, meet the build team, and try a short hands-on robotics challenge.','Technology','2026-11-29 14:00:00+00','Engineering Hall · Lab 104','https://images.unsplash.com/photo-1485827404703-89b55fcc595e?auto=format&fit=crop&w=1000&q=85'),
('creative-zine-night',(select id from public.clubs where slug='creative'),'Make a Tiny Campus Zine','A relaxed print-and-collage evening for making a pocket-sized zine with other creative students. Materials provided.','Arts & culture','2026-12-02 17:30:00+00','Arts Building · Studio B','https://images.unsplash.com/photo-1528605248644-14dd04022da1?auto=format&fit=crop&w=1000&q=85'),
('golden-hour-walk',(select id from public.clubs where slug='photography'),'Golden Hour Photo Walk','Explore campus light and familiar corners with a friendly photo walk. Any camera or phone is welcome.','Arts & culture','2026-12-04 16:30:00+00','Meet at the Library Steps','https://images.unsplash.com/photo-1452587925148-ce544e77e70d?auto=format&fit=crop&w=1000&q=85'),
('northbridge-play-day',(select id from public.clubs where slug='sports'),'Northbridge Play Day','Drop in for short, friendly matches and beginner-friendly games. Come to play or cheer your friends on.','Sports & recreation','2026-12-05 11:00:00+00','North Quad Courts','https://images.unsplash.com/photo-1517649763962-0c623066013b?auto=format&fit=crop&w=1000&q=85'),
('open-pitch-night',(select id from public.clubs where slug='entrepreneurship'),'Open Pitch Night','A welcoming evening for sharing early-stage ideas, finding teammates, and hearing thoughtful feedback.','Business & innovation','2026-12-08 18:30:00+00','Founders Hall · Main Room','https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=1000&q=85'),
('reading-room-social',(select id from public.clubs where slug='reading'),'Reading Room Social','Bring a book you love or borrow a surprise pick. Settle in for a shared reading hour and optional conversation.','Arts & culture','2026-12-10 17:00:00+00','Northbridge Library · Reading Lounge','https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=1000&q=85'),
('community-garden-day',(select id from public.clubs where slug='volunteering'),'Community Garden Morning','Help prepare the campus garden for winter, meet local volunteers, and learn a few easy ways to care for shared spaces.','Community & service','2026-12-12 09:30:00+00','North Garden Gate','https://images.unsplash.com/photo-1531206715517-5c0ba140b2b8?auto=format&fit=crop&w=1000&q=85')
on conflict(slug) do nothing;

-- Activity notifications are created by trusted database triggers, not by browser clients.
create or replace function public.notify_on_post_like() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.notifications(recipient_id,actor_id,kind,payload)
  select p.author_id,new.user_id,'post_like',jsonb_build_object('post_id',new.post_id,'message','Someone appreciated your post') from public.posts p where p.id=new.post_id and p.author_id<>new.user_id;
  return new;
end;
$$;
create or replace function public.notify_on_comment() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.notifications(recipient_id,actor_id,kind,payload)
  select p.author_id,new.author_id,'post_comment',jsonb_build_object('post_id',new.post_id,'message','Someone commented on your post') from public.posts p where p.id=new.post_id and p.author_id<>new.author_id;
  return new;
end;
$$;
create or replace function public.notify_on_follow() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.notifications(recipient_id,actor_id,kind,payload) values(new.following_id,new.follower_id,'new_follower',jsonb_build_object('message','You have a new campus follower'));
  return new;
end;
$$;
create or replace function public.notify_on_idea_vote() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.notifications(recipient_id,actor_id,kind,payload)
  select i.author_id,new.user_id,'idea_vote',jsonb_build_object('idea_id',new.idea_id,'message','Someone upvoted your campus idea') from public.ideas i where i.id=new.idea_id and i.author_id<>new.user_id;
  return new;
end;
$$;
drop trigger if exists post_like_notification on public.post_likes;
create trigger post_like_notification after insert on public.post_likes for each row execute procedure public.notify_on_post_like();
drop trigger if exists comment_notification on public.comments;
create trigger comment_notification after insert on public.comments for each row execute procedure public.notify_on_comment();
drop trigger if exists follow_notification on public.follows;
create trigger follow_notification after insert on public.follows for each row execute procedure public.notify_on_follow();
drop trigger if exists idea_vote_notification on public.idea_votes;
create trigger idea_vote_notification after insert on public.idea_votes for each row execute procedure public.notify_on_idea_vote();

create or replace function public.award_follow_xp() returns trigger language plpgsql security definer set search_path=public as $$
begin
  perform public.award_xp(10,'follow:'||new.following_id::text||':'||current_date::text,'social-explorer');
  return new;
end;
$$;
drop trigger if exists follow_xp on public.follows;
create trigger follow_xp after insert on public.follows for each row execute procedure public.award_follow_xp();

create or replace function public.award_idea_publish_xp() returns trigger language plpgsql security definer set search_path=public as $$
begin
  perform public.award_xp(25,'idea:'||new.id::text,'creative-mind');
  return new;
end;
$$;
drop trigger if exists idea_publish_xp on public.ideas;
create trigger idea_publish_xp after insert on public.ideas for each row execute procedure public.award_idea_publish_xp();
