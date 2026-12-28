export type GeneralSettings = {
  platformName: string;
  supportEmail: string;
  supportWhatsappLink: string;
  supportTelegramLink: string;
  referralReward: number;
  referralBonusReferrer: number;
  referralBonusReferred: number;
  promotionalWelcomeBalance: number;
  withdrawalFeePercent: number;
  minimumWithdrawal: number;
  processingTime: string;
  tapEarnEnabled: boolean;
  tapEarnRewardAmount: number;
  tapEarnIntervalHours: number;
  tapEarnIntervalMinutes: number;
  tapEarnDailyLimit: number;
};

export const DEFAULT_GENERAL_SETTINGS: GeneralSettings = {
  platformName: "NnexoraPay",
  supportEmail: "support@redpay.app",
  supportWhatsappLink: "",
  supportTelegramLink: "",
  referralReward: 5200,
  referralBonusReferrer: 12000,
  referralBonusReferred: 12000,
  promotionalWelcomeBalance: 50000,
  withdrawalFeePercent: 10,
  minimumWithdrawal: 1000,
  processingTime: "1-2 business days",
  tapEarnEnabled: false,
  tapEarnRewardAmount: 500,
  tapEarnIntervalHours: 1,
  tapEarnIntervalMinutes: 0,
  tapEarnDailyLimit: 1,
};
