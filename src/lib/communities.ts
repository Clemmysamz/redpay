export const COMMUNITY_CATALOG = [
  {
    slug: "announcements",
    name: "NnexoraPay Updates",
    description: "Platform news, feature updates, and important notices.",
  },
  {
    slug: "daily-rewards",
    name: "Daily Rewards",
    description: "Tips and updates about tasks and daily rewards.",
  },
  {
    slug: "spin-and-win",
    name: "Spin & Win",
    description: "Updates and tips about Spin & Win rewards.",
  },
  {
    slug: "tap-and-earn",
    name: "Tap & Earn",
    description: "Tips and updates about timed Tap & Earn claims.",
  },
  {
    slug: "investment-plans",
    name: "Investment Plans",
    description: "Follow updates about available investment plans.",
  },
  {
    slug: "referrals",
    name: "Referral Network",
    description: "Tips and updates for growing your referral network.",
  },
] as const;

export type CommunitySlug = (typeof COMMUNITY_CATALOG)[number]["slug"];
