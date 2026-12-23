-- The search refresh job and its only Vault token are no longer used.
delete from vault.secrets where name = 'liveos_search_cron_token';
