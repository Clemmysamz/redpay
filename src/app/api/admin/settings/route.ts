import { NextRequest, NextResponse } from "next/server";
import {
  DEFAULT_GENERAL_SETTINGS,
  type GeneralSettings,
} from "@/lib/admin/settings";
import { getAdminDatabaseAccess } from "@/lib/supabase/admin";
import { logSupabaseError } from "@/lib/supabase/logging";

const settingsKey = "general";
const maxBalance = 999_999_999_999.99;

export async function GET() {
  const access = await getAdminDatabaseAccess("owner");

  if (!access.authorized) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status },
    );
  }

  const { data, error } = await access.supabase
    .from("app_settings")
    .select("value, setting_value")
    .eq("key", settingsKey)
    .maybeSingle();

  if (error) {
    logSupabaseError("GET /api/admin/settings app_settings", error);

    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const settings = {
    ...DEFAULT_GENERAL_SETTINGS,
    ...asSettingsObject(data?.setting_value),
    ...asSettingsObject(data?.value),
  };

  return NextResponse.json({ settings });
}

export async function PUT(request: NextRequest) {
  const access = await getAdminDatabaseAccess("owner");

  if (!access.authorized) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status },
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid settings request" },
      { status: 400 },
    );
  }

  if (!isGeneralSettings(body)) {
    return NextResponse.json(
      { error: "Enter valid website settings" },
      { status: 400 },
    );
  }

  const { data: existingData, error: existingError } = await access.supabase
    .from("app_settings")
    .select("value, setting_value")
    .eq("key", settingsKey)
    .maybeSingle();

  if (existingError) {
    logSupabaseError(
      "PUT /api/admin/settings read existing app_settings",
      existingError,
    );

    return NextResponse.json(
      { error: "Could not preserve existing settings" },
      { status: 500 },
    );
  }

  const currentSettings = {
    ...asSettingsObject(existingData?.setting_value),
    ...asSettingsObject(existingData?.value),
  };

  const settings: GeneralSettings & Record<string, unknown> = {
    ...currentSettings,

    platformName: body.platformName.trim(),
    supportEmail: body.supportEmail.trim(),
    supportWhatsappLink: body.supportWhatsappLink.trim(),
    supportTelegramLink: body.supportTelegramLink.trim(),

    referralReward: body.referralReward,
    referralBonusReferrer: body.referralBonusReferrer,
    referralBonusReferred: body.referralBonusReferred,

    promotionalWelcomeBalance: body.promotionalWelcomeBalance,

    withdrawalFeePercent: body.withdrawalFeePercent,
    minimumWithdrawal: body.minimumWithdrawal,
    processingTime: body.processingTime.trim(),

    tapEarnEnabled:
      typeof currentSettings.tapEarnEnabled === "boolean"
        ? currentSettings.tapEarnEnabled
        : body.tapEarnEnabled,

    tapEarnRewardAmount:
      typeof currentSettings.tapEarnRewardAmount === "number"
        ? currentSettings.tapEarnRewardAmount
        : body.tapEarnRewardAmount,

    tapEarnIntervalHours:
      typeof currentSettings.tapEarnIntervalHours === "number"
        ? currentSettings.tapEarnIntervalHours
        : body.tapEarnIntervalHours,

    tapEarnIntervalMinutes:
      typeof currentSettings.tapEarnIntervalMinutes === "number"
        ? currentSettings.tapEarnIntervalMinutes
        : body.tapEarnIntervalMinutes,

    tapEarnDailyLimit:
      typeof currentSettings.tapEarnDailyLimit === "number"
        ? currentSettings.tapEarnDailyLimit
        : body.tapEarnDailyLimit,
  };

  const { data, error } = await access.supabase
    .from("app_settings")
    .upsert(
      {
        setting_key: settingsKey,
        setting_value: settings,
        key: settingsKey,
        value: settings,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" },
    )
    .select("value, setting_value")
    .single();

  if (error) {
    logSupabaseError("PUT /api/admin/settings upsert app_settings", error);

    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const savedSettings = data.value ?? data.setting_value;

  return NextResponse.json({
    settings: {
      ...DEFAULT_GENERAL_SETTINGS,
      ...asSettingsObject(savedSettings),
    },
  });
}

function isGeneralSettings(value: unknown): value is GeneralSettings {
  if (!value || typeof value !== "object") {
    return false;
  }

  const settings = value as Record<string, unknown>;

  return (
    typeof settings.platformName === "string" &&
    settings.platformName.trim().length > 0 &&
    typeof settings.supportEmail === "string" &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.supportEmail.trim()) &&
    typeof settings.supportWhatsappLink === "string" &&
    isAllowedSupportLink(settings.supportWhatsappLink, [
      "wa.me",
      "api.whatsapp.com",
    ]) &&
    typeof settings.supportTelegramLink === "string" &&
    isAllowedSupportLink(settings.supportTelegramLink, [
      "t.me",
      "telegram.me",
    ]) &&
    typeof settings.referralReward === "number" &&
    Number.isFinite(settings.referralReward) &&
    settings.referralReward >= 0 &&
    isValidBonusAmount(settings.referralBonusReferrer) &&
    isValidBonusAmount(settings.referralBonusReferred) &&
    isValidBonusAmount(settings.promotionalWelcomeBalance) &&
    typeof settings.withdrawalFeePercent === "number" &&
    Number.isFinite(settings.withdrawalFeePercent) &&
    settings.withdrawalFeePercent >= 0 &&
    settings.withdrawalFeePercent <= 100 &&
    typeof settings.minimumWithdrawal === "number" &&
    Number.isFinite(settings.minimumWithdrawal) &&
    settings.minimumWithdrawal >= 0 &&
    typeof settings.processingTime === "string" &&
    settings.processingTime.trim().length > 0 &&
    typeof settings.tapEarnEnabled === "boolean" &&
    typeof settings.tapEarnRewardAmount === "number" &&
    Number.isFinite(settings.tapEarnRewardAmount) &&
    settings.tapEarnRewardAmount > 0 &&
    settings.tapEarnRewardAmount <= maxBalance &&
    Number(settings.tapEarnRewardAmount.toFixed(2)) ===
      settings.tapEarnRewardAmount &&
    typeof settings.tapEarnIntervalHours === "number" &&
    Number.isInteger(settings.tapEarnIntervalHours) &&
    settings.tapEarnIntervalHours >= 0 &&
    settings.tapEarnIntervalHours <= 720 &&
    typeof settings.tapEarnIntervalMinutes === "number" &&
    Number.isInteger(settings.tapEarnIntervalMinutes) &&
    settings.tapEarnIntervalMinutes >= 0 &&
    settings.tapEarnIntervalMinutes <= 59 &&
    settings.tapEarnIntervalHours * 60 + settings.tapEarnIntervalMinutes > 0 &&
    settings.tapEarnIntervalHours * 60 + settings.tapEarnIntervalMinutes <=
      43_200 &&
    typeof settings.tapEarnDailyLimit === "number" &&
    Number.isInteger(settings.tapEarnDailyLimit) &&
    settings.tapEarnDailyLimit >= 1 &&
    settings.tapEarnDailyLimit <= 1000
  );
}

function isValidBonusAmount(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= maxBalance &&
    Number(value.toFixed(2)) === value
  );
}

function asSettingsObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function isAllowedSupportLink(value: string, allowedHosts: string[]) {
  if (!value.trim()) return true;

  try {
    const url = new URL(value.trim());

    return (
      url.protocol === "https:" &&
      allowedHosts.includes(url.hostname.toLowerCase()) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
