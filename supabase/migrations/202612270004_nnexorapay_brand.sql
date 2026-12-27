BEGIN;

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

WITH current_settings AS (
  SELECT
    a.key,
    COALESCE(a.setting_value, '{}'::jsonb) || COALESCE(a.value, '{}'::jsonb) AS settings
  FROM public.app_settings AS a
  WHERE a.key = 'general' OR a.setting_key = 'general'
)
UPDATE public.app_settings AS a
SET
  value = current_settings.settings || jsonb_build_object('platformName', 'NnexoraPay'),
  setting_value = current_settings.settings || jsonb_build_object('platformName', 'NnexoraPay'),
  updated_at = now()
FROM current_settings
WHERE a.key = current_settings.key;

UPDATE public.wallet_transactions
SET description = 'Referral bonus for inviting a new NnexoraPay user'
WHERE description = 'Referral bonus for inviting a new REDPAY user';

COMMIT;
