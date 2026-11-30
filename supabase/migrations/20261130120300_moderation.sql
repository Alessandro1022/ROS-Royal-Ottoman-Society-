-- =====================================================================
-- Royal Ottoman Society · 04 · Moderering och push
-- Rapporter (krav från App Store för appar med användarinnehåll)
-- och push-tokens för notiser.
-- =====================================================================

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  target_user_id uuid references public.profiles (id) on delete cascade,
  message_id uuid references public.messages (id) on delete set null,
  post_id uuid references public.posts (id) on delete set null,
  comment_id uuid references public.post_comments (id) on delete set null,
  reason text not null
    constraint reports_reason_check check (reason in ('spam', 'harassment', 'hate', 'violence', 'sexual', 'other')),
  details text not null default ''
    constraint reports_details_length check (char_length(details) <= 1000),
  snapshot text,
  status text not null default 'open'
    constraint reports_status_check check (status in ('open', 'resolved', 'dismissed')),
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index reports_status_created_idx on public.reports (status, created_at desc);
create index reports_reporter_idx on public.reports (reporter_id, created_at desc);
create index reports_target_idx on public.reports (target_user_id);
create index reports_message_idx on public.reports (message_id);
create index reports_post_idx on public.reports (post_id);
create index reports_comment_idx on public.reports (comment_id);
create index reports_resolved_by_idx on public.reports (resolved_by);

create table public.push_tokens (
  token text primary key
    constraint push_tokens_length check (char_length(token) between 10 and 255),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null
    constraint push_tokens_platform check (platform in ('ios', 'android', 'web')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index push_tokens_user_idx on public.push_tokens (user_id);

alter table public.reports enable row level security;
alter table public.push_tokens enable row level security;

create policy "reports: egna eller personal"
  on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) or public.is_staff());

create policy "push_tokens: se egna"
  on public.push_tokens for select to authenticated
  using (user_id = (select auth.uid()));
