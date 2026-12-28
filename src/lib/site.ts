const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();

if (configuredSiteUrl) {
  const parsedUrl = new URL(configuredSiteUrl);
  if (
    (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") ||
    parsedUrl.pathname !== "/" ||
    parsedUrl.search ||
    parsedUrl.hash
  ) {
    throw new Error("NEXT_PUBLIC_SITE_URL must be an http(s) site origin without a path.");
  }
}

export const siteUrl = configuredSiteUrl ? new URL(configuredSiteUrl) : undefined;
