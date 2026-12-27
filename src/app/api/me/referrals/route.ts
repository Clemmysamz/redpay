import { NextResponse } from "next/server";
import { createServiceSupabase, createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

type ReferralReward = {
  referral_id: string;
  reward_amount: number | string;
  status: string;
  reward_type: string;
  wallet_transaction_id: string | null;
};

type ReferralRecord = {
  id: string;
  referrer_id: string;
  referred_user_id: string;
  status: string;
  registered_at: string;
  qualified_at: string | null;
};

type RewardSummary = {
  amount: number;
  status: string;
  wallet_transaction_id: string | null;
} | null;

export async function GET() {
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError("GET /api/me/referrals auth.getUser", authError);
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Referral service is not configured" }, { status: 503 });

  const [profileResult, referralsResult, settingsResult] = await Promise.all([
    supabase.from("profiles").select("referral_code").eq("id", user.id).maybeSingle(),
    service
      .from("referrals")
      .select("id,referrer_id,referred_user_id,status,registered_at,qualified_at,created_at")
      .or(`referrer_id.eq.${user.id},referred_user_id.eq.${user.id}`)
      .order("created_at", { ascending: false }),
    service
      .from("app_settings")
      .select("value,setting_value")
      .or("key.eq.general,setting_key.eq.general")
      .limit(1)
      .maybeSingle(),
  ]);

  if (profileResult.error) logSupabaseError("GET /api/me/referrals profiles", profileResult.error);
  if (referralsResult.error) logSupabaseError("GET /api/me/referrals referrals", referralsResult.error);
  if (settingsResult.error) logSupabaseError("GET /api/me/referrals app_settings", settingsResult.error);

  if (profileResult.error || referralsResult.error) {
    return NextResponse.json({ error: "Could not load referral records" }, { status: 500 });
  }

  const referrals = (referralsResult.data ?? []) as ReferralRecord[];

  let rewards: ReferralReward[] = [];
  let otherUsers = new Map<string, { full_name: string | null; username: string | null }>();

  if (referrals.length) {
    const referralIds = referrals.map((referral) => referral.id);
    const otherUserIds = [...new Set(referrals.map((referral) =>
      referral.referrer_id === user.id ? referral.referred_user_id : referral.referrer_id
    ))];
    const [rewardsResult, otherUsersResult] = await Promise.all([
      service
        .from("referral_rewards")
        .select("referral_id,reward_amount,status,reward_type,wallet_transaction_id")
        .in("referral_id", referralIds),
      otherUserIds.length
        ? service.from("profiles").select("id,full_name,username").in("id", otherUserIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (rewardsResult.error) {
      logSupabaseError("GET /api/me/referrals referral_rewards", rewardsResult.error);
      return NextResponse.json({ error: "Could not load referral rewards" }, { status: 500 });
    }
    if (otherUsersResult.error) {
      logSupabaseError("GET /api/me/referrals related profiles", otherUsersResult.error);
      return NextResponse.json({ error: "Could not load referral member details" }, { status: 500 });
    }

    rewards = (rewardsResult.data ?? []) as ReferralReward[];
    otherUsers = new Map(
      (otherUsersResult.data ?? []).map((otherUser) => [
        otherUser.id,
        { full_name: otherUser.full_name, username: otherUser.username },
      ])
    );
  }

  const rewardsByReferral = new Map<string, ReferralReward[]>();
  for (const reward of rewards) {
    const existing = rewardsByReferral.get(reward.referral_id) ?? [];
    existing.push(reward);
    rewardsByReferral.set(reward.referral_id, existing);
  }

  const formattedReferrals = referrals.map((referral) => {
    const referralRewards = rewardsByReferral.get(referral.id) ?? [];
    const role = referral.referrer_id === user.id ? "referrer" : "referred";
    const summaryFor = (rewardType: string): RewardSummary => {
      const reward = referralRewards.find((item) => item.reward_type === rewardType);
      return reward
        ? {
            amount: Number(reward.reward_amount),
            status: reward.status.toLowerCase(),
            wallet_transaction_id: reward.wallet_transaction_id,
          }
        : null;
    };
    const referrerReward = summaryFor("referral_bonus");
    const referredReward = summaryFor("registration_bonus");
    const ownReward = role === "referrer" ? referrerReward : referredReward;
    const otherUserId = role === "referrer" ? referral.referred_user_id : referral.referrer_id;

    return {
      id: referral.id,
      role,
      status: referral.status,
      registered_at: referral.registered_at,
      qualified_at: referral.qualified_at,
      other_user: otherUsers.get(otherUserId) ?? null,
      own_reward: ownReward,
      referrer_reward: referrerReward,
      referred_reward: referredReward,
    };
  });

  const outgoingReferrals = referrals.filter((referral) => referral.referrer_id === user.id);
  const ownCreditedRewards = formattedReferrals
    .map((referral) => referral.own_reward)
    .filter((reward): reward is NonNullable<RewardSummary> => reward?.status === "credited");
  const storedSettings = {
    ...asSettingsObject(settingsResult.data?.setting_value),
    ...asSettingsObject(settingsResult.data?.value),
  };
  const referralBonusReferrer = readBonusAmount(storedSettings.referralBonusReferrer ?? storedSettings.referralReward);
  const referralBonusReferred = readBonusAmount(storedSettings.referralBonusReferred ?? storedSettings.referralReward);

  return NextResponse.json({
    referralCode: profileResult.data?.referral_code ?? null,
    referrals: formattedReferrals,
    totalCount: outgoingReferrals.length,
    registeredCount: outgoingReferrals.filter((referral) => referral.status.toLowerCase() !== "rejected").length,
    rewardedCount: outgoingReferrals.filter((referral) => referral.status.toLowerCase() === "rewarded").length,
    creditedRewardCount: ownCreditedRewards.length,
    earnings: ownCreditedRewards.reduce((total, reward) => total + reward.amount, 0),
    referralBonusReferrer,
    referralBonusReferred,
    settingsError: settingsResult.error ? "Referral bonus settings are temporarily unavailable." : null,
  });
}

function asSettingsObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function readBonusAmount(value: unknown): number {
  if (value == null || (typeof value === "string" && value.trim() === "")) {
    return 12000;
  }

  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : 12000;
}
