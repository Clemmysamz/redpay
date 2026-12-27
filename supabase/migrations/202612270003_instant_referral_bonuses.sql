BEGIN;

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Keep one referral per new user and one record per bonus type.
CREATE UNIQUE INDEX IF NOT EXISTS referrals_referred_user_id_key
  ON public.referrals (referred_user_id);

CREATE UNIQUE INDEX IF NOT EXISTS referral_rewards_referral_id_reward_type_key
  ON public.referral_rewards (referral_id, reward_type);

-- Add the separate settings while keeping both existing JSON settings columns
-- synchronized and preserving every unrelated setting.
WITH current_settings AS (
  SELECT
    a.key,
    COALESCE(a.setting_value, '{}'::jsonb) || COALESCE(a.value, '{}'::jsonb) AS settings
  FROM public.app_settings AS a
  WHERE a.key = 'general' OR a.setting_key = 'general'
),
bonus_defaults AS (
  SELECT
    key,
    settings || jsonb_build_object(
      'referralBonusReferrer',
      COALESCE(
        NULLIF(settings ->> 'referralBonusReferrer', '')::numeric,
        NULLIF(settings ->> 'referralReward', '')::numeric,
        12000
      ),
      'referralBonusReferred',
      COALESCE(
        NULLIF(settings ->> 'referralBonusReferred', '')::numeric,
        NULLIF(settings ->> 'referralReward', '')::numeric,
        12000
      )
    ) AS settings
  FROM current_settings
)
UPDATE public.app_settings AS a
SET
  value = d.settings,
  setting_value = d.settings,
  updated_at = now()
FROM bonus_defaults AS d
WHERE a.key = d.key;

CREATE OR REPLACE FUNCTION public.credit_referral_pair(
  p_referral_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_referrer_id uuid;
  v_referred_user_id uuid;
  v_referral_status text;
  v_referrer_bonus numeric;
  v_referred_bonus numeric;
  v_reward_id uuid;
  v_transaction_id uuid;
  v_reference text;
BEGIN
  SELECT r.referrer_id, r.referred_user_id, r.status
  INTO v_referrer_id, v_referred_user_id, v_referral_status
  FROM public.referrals AS r
  WHERE r.id = p_referral_id
  FOR UPDATE;

  IF NOT FOUND OR v_referral_status = 'rejected' THEN
    RETURN;
  END IF;

  SELECT
    COALESCE(
      NULLIF(s.value ->> 'referralBonusReferrer', '')::numeric,
      NULLIF(s.setting_value ->> 'referralBonusReferrer', '')::numeric,
      NULLIF(s.value ->> 'referralReward', '')::numeric,
      NULLIF(s.setting_value ->> 'referralReward', '')::numeric,
      12000
    ),
    COALESCE(
      NULLIF(s.value ->> 'referralBonusReferred', '')::numeric,
      NULLIF(s.setting_value ->> 'referralBonusReferred', '')::numeric,
      NULLIF(s.value ->> 'referralReward', '')::numeric,
      NULLIF(s.setting_value ->> 'referralReward', '')::numeric,
      12000
    )
  INTO v_referrer_bonus, v_referred_bonus
  FROM public.app_settings AS s
  WHERE s.key = 'general' OR s.setting_key = 'general'
  ORDER BY (s.key = 'general') DESC
  LIMIT 1;

  v_referrer_bonus := COALESCE(v_referrer_bonus, 12000);
  v_referred_bonus := COALESCE(v_referred_bonus, 12000);

  IF v_referrer_bonus < 0 OR v_referred_bonus < 0 THEN
    RAISE EXCEPTION 'Referral bonuses cannot be negative';
  END IF;

  INSERT INTO public.referral_rewards (
    referral_id,
    referrer_id,
    referred_user_id,
    reward_amount,
    reward_type,
    status,
    credited_at,
    admin_note
  )
  VALUES (
    p_referral_id,
    v_referrer_id,
    v_referred_user_id,
    v_referrer_bonus,
    'referral_bonus',
    'credited',
    now(),
    'Automatically credited to referrer at registration'
  )
  ON CONFLICT (referral_id, reward_type) DO NOTHING
  RETURNING id INTO v_reward_id;

  IF v_reward_id IS NOT NULL THEN
    v_reference := 'referral:' || p_referral_id::text || ':referrer';
    v_transaction_id := NULL;

    INSERT INTO public.wallet_transactions (
      user_id,
      type,
      transaction_type,
      balance_type,
      reference,
      description,
      amount,
      status,
      metadata
    )
    VALUES (
      v_referrer_id,
      'referral_reward',
      'referral_reward',
      'earned_balance',
      v_reference,
      'Referral bonus for inviting a new NnexoraPay user',
      v_referrer_bonus,
      'successful',
      jsonb_build_object('referral_id', p_referral_id, 'reward_type', 'referral_bonus')
    )
    ON CONFLICT (reference) DO NOTHING
    RETURNING id INTO v_transaction_id;

    IF v_transaction_id IS NOT NULL THEN
      UPDATE public.wallets
      SET earned_balance = earned_balance + v_referrer_bonus,
          updated_at = now()
      WHERE user_id = v_referrer_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Wallet not found for referrer %', v_referrer_id;
      END IF;
    ELSE
      SELECT wt.id INTO v_transaction_id
      FROM public.wallet_transactions AS wt
      WHERE wt.reference = v_reference;
    END IF;

    UPDATE public.referral_rewards
    SET wallet_transaction_id = v_transaction_id
    WHERE id = v_reward_id;
  END IF;

  v_reward_id := NULL;

  INSERT INTO public.referral_rewards (
    referral_id,
    referrer_id,
    referred_user_id,
    reward_amount,
    reward_type,
    status,
    credited_at,
    admin_note
  )
  VALUES (
    p_referral_id,
    v_referrer_id,
    v_referred_user_id,
    v_referred_bonus,
    'registration_bonus',
    'credited',
    now(),
    'Automatically credited to referred user at registration'
  )
  ON CONFLICT (referral_id, reward_type) DO NOTHING
  RETURNING id INTO v_reward_id;

  IF v_reward_id IS NOT NULL THEN
    v_reference := 'referral:' || p_referral_id::text || ':referred';
    v_transaction_id := NULL;

    INSERT INTO public.wallet_transactions (
      user_id,
      type,
      transaction_type,
      balance_type,
      reference,
      description,
      amount,
      status,
      metadata
    )
    VALUES (
      v_referred_user_id,
      'referral_reward',
      'referral_reward',
      'earned_balance',
      v_reference,
      'Registration bonus received through a referral',
      v_referred_bonus,
      'successful',
      jsonb_build_object('referral_id', p_referral_id, 'reward_type', 'registration_bonus')
    )
    ON CONFLICT (reference) DO NOTHING
    RETURNING id INTO v_transaction_id;

    IF v_transaction_id IS NOT NULL THEN
      UPDATE public.wallets
      SET earned_balance = earned_balance + v_referred_bonus,
          updated_at = now()
      WHERE user_id = v_referred_user_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Wallet not found for referred user %', v_referred_user_id;
      END IF;
    ELSE
      SELECT wt.id INTO v_transaction_id
      FROM public.wallet_transactions AS wt
      WHERE wt.reference = v_reference;
    END IF;

    UPDATE public.referral_rewards
    SET wallet_transaction_id = v_transaction_id
    WHERE id = v_reward_id;
  END IF;

  UPDATE public.referrals
  SET status = 'rewarded',
      qualified_at = COALESCE(qualified_at, now()),
      updated_at = now()
  WHERE id = p_referral_id
    AND status <> 'rejected';
END;
$function$;

REVOKE ALL ON FUNCTION public.credit_referral_pair(uuid)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  generated_referral_code text;
  generated_username text;
  submitted_referral_code text;
  new_referral_id uuid;
BEGIN
  generated_referral_code :=
    upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 10));

  generated_username := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'username'), ''),
    'user_' || substring(replace(new.id::text, '-', '') from 1 for 8)
  );

  submitted_referral_code :=
    nullif(upper(trim(new.raw_user_meta_data ->> 'referral_code')), '');

  INSERT INTO public.profiles (
    id,
    full_name,
    username,
    phone,
    location,
    referral_code
  )
  VALUES (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    lower(generated_username),
    new.raw_user_meta_data ->> 'phone',
    new.raw_user_meta_data ->> 'location',
    generated_referral_code
  );

  INSERT INTO public.wallets (
    user_id,
    promotional_balance,
    earned_balance,
    pending_balance
  )
  VALUES (new.id, 50000, 0, 0);

  IF submitted_referral_code IS NOT NULL THEN
    INSERT INTO public.referrals (
      referrer_id,
      referred_user_id,
      referral_code,
      status
    )
    SELECT
      referrer.id,
      new.id,
      referrer.referral_code,
      'registered'
    FROM public.profiles AS referrer
    WHERE upper(trim(referrer.referral_code)) = submitted_referral_code
      AND referrer.id <> new.id
    ON CONFLICT (referred_user_id) DO NOTHING
    RETURNING id INTO new_referral_id;

    IF new_referral_id IS NULL THEN
      SELECT r.id
      INTO new_referral_id
      FROM public.referrals AS r
      WHERE r.referred_user_id = new.id;
    END IF;

    IF new_referral_id IS NOT NULL THEN
      PERFORM public.credit_referral_pair(new_referral_id);
    END IF;
  END IF;

  RETURN new;
END;
$function$;

DO $block$
DECLARE
  existing_referral record;
BEGIN
  FOR existing_referral IN
    SELECT id
    FROM public.referrals
    WHERE status IN ('registered', 'qualified')
    ORDER BY created_at
  LOOP
    PERFORM public.credit_referral_pair(existing_referral.id);
  END LOOP;
END;
$block$;

COMMIT;
