import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/admin/",
        "/dashboard",
        "/community",
        "/earn",
        "/history",
        "/investments",
        "/keys",
        "/notifications",
        "/profile",
        "/referrals",
        "/spin",
        "/support",
        "/tap-earn",
        "/tasks",
        "/upgrade",
        "/videos",
        "/withdraw",
        "/login",
        "/register",
        "/forgot-password",
        "/reset-password",
        "/unauthorized",
        "/auth/",
        "/api/",
      ],
    },
    ...(siteUrl ? { sitemap: new URL("/sitemap.xml", siteUrl).toString() } : {}),
  };
}
