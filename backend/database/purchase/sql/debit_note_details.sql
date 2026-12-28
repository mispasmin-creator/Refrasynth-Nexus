-- Keep editable debit-note details on the note, preserving linked source documents.
alter table public.debit_notes add column if not exists edit_details jsonb not null default '{}'::jsonb;
