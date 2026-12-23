-- Retire the previous finance, organizer, calendar, search and bonus-code schema.
-- Keep auth.users, public.profiles, public.liveos_user_preferences and
-- public.liveos_ai_conversations for the HIA-only application.

do $$
declare job record;
begin
  for job in
    select jobid from cron.job
    where jobname in ('liveos-google-calendar-sync', 'liveos-search-refresh')
  loop
    perform cron.unschedule(job.jobid);
  end loop;
end
$$;

drop function if exists public.consume_liveos_ai_quota(uuid, integer, integer) cascade;
drop function if exists public.consume_liveos_provider_rate_limit(text, integer, integer, integer) cascade;
drop function if exists public.liveos_load_app_state() cascade;
drop function if exists public.liveos_sync_app_state(jsonb) cascade;
drop function if exists public.liveos_sync_reminders(jsonb) cascade;
drop function if exists public.search_liveos_documents(text, integer, text, text) cascade;

drop table if exists
  public.income_sources,
  public.financial_categories,
  public.financial_transactions,
  public.budgets,
  public.subscriptions,
  public.bank_connections,
  public.bank_accounts,
  public.bank_transactions,
  public.calendar_events,
  public.calendar_connections,
  public.calendar_oauth_states,
  public.calendar_cron_config,
  public.task_lists,
  public.list_items,
  public.notes,
  public.reminders,
  public.loyalty_cards,
  public.loyalty_balances,
  public.loyalty_transactions,
  public.saved_offers,
  public.push_subscriptions,
  public.liveos_app_states,
  public.liveos_ai_rate_limits,
  public.liveos_ai_bonus_codes,
  public.liveos_provider_rate_limits,
  public.liveos_search_sources,
  public.liveos_search_documents,
  public.liveos_search_sync_config
cascade;

alter table public.liveos_ai_conversations
  drop column if exists gemini_interaction_id,
  drop column if exists gemini_model;
