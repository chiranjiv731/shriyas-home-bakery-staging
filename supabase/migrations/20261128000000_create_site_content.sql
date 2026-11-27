-- Phase 1 foundation. Review and apply separately; this file has not been run.
-- Content is public only when explicitly marked is_public. Browser roles are read-only.
create table if not exists public.site_content (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.site_content enable row level security;

-- Supabase default ACLs may grant broad table privileges to roles on creation.
-- Remove inherited/default access, including TRUNCATE and maintenance privileges.
revoke all privileges on table public.site_content from PUBLIC, anon, authenticated, service_role;

-- The public storefront may read content, while writes remain unavailable in Phase 1.
grant select on table public.site_content to anon, authenticated;

drop policy if exists "Public can read published site content" on public.site_content;
create policy "Public can read published site content"
  on public.site_content for select to anon, authenticated
  using (is_public = true);

comment on table public.site_content is 'Keyed website content; public reads are limited to rows with is_public=true.';
