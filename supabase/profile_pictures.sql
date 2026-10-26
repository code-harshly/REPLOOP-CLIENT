-- Public profile pictures shared by the client and coach apps.
-- Run after the client schema and coach schema through coach_schema_v7.sql.

alter table public.profiles
  add column if not exists avatar_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-pictures',
  'profile-pictures',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Public buckets allow direct object reads by URL without granting broad
-- SELECT access to storage.objects (which would also allow listing files).
drop policy if exists "Public profile pictures are viewable by everyone" on storage.objects;

-- The app upserts one fixed object per account. Owner-only SELECT is needed
-- by Storage's upsert flow and does not make the public bucket listable.
drop policy if exists "Users read their own profile picture objects" on storage.objects;
create policy "Users read their own profile picture objects"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'profile-pictures'
    and name = (auth.uid()::text || '/avatar')
  );

drop policy if exists "Users upload their own profile pictures" on storage.objects;
create policy "Users upload their own profile pictures"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'profile-pictures'
    and name = (auth.uid()::text || '/avatar')
  );

drop policy if exists "Users update their own profile pictures" on storage.objects;
create policy "Users update their own profile pictures"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'profile-pictures'
    and name = (auth.uid()::text || '/avatar')
  )
  with check (
    bucket_id = 'profile-pictures'
    and name = (auth.uid()::text || '/avatar')
  );

drop policy if exists "Users delete their own profile pictures" on storage.objects;
create policy "Users delete their own profile pictures"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'profile-pictures'
    and name = (auth.uid()::text || '/avatar')
  );
