-- Pop-up announcements: a centred box shown once per visitor, for messages too long for the top bar.
-- Additive only. Staff post them from Admin → Announcements; the table's RLS already limits that to staff.

alter table public.announcements
  add column popup boolean not null default false,
  add column title text check (title is null or char_length(btrim(title)) between 1 and 100);

-- A bar message stays at 200 characters; a pop-up message may be up to 1500.
alter table public.announcements drop constraint if exists announcements_message_check;
alter table public.announcements add constraint announcements_message_len
  check (char_length(btrim(message)) between 1 and (case when popup then 1500 else 200 end));

grant insert (popup, title) on public.announcements to authenticated;
