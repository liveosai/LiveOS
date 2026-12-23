-- Remove metadata fields only; retain original message text, roles, dates and attachments.
update public.liveos_ai_conversations as c
set messages = coalesce((
  select jsonb_agg(entry.value - 'citations' - 'searchQueries' order by entry.ordinality)
  from jsonb_array_elements(c.messages) with ordinality as entry(value, ordinality)
), '[]'::jsonb)
where jsonb_typeof(c.messages) = 'array'
  and exists (
    select 1
    from jsonb_array_elements(c.messages) as entry(value)
    where entry.value ? 'citations' or entry.value ? 'searchQueries'
  );

comment on table public.liveos_ai_conversations is
  'Private LiveOS HIA conversation history. Each row belongs to one authenticated user and is protected by Row-Level Security.';
