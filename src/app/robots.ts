import type { MetadataRoute } from "next";

function getSiteOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (raw) {
    try {
      return new URL(raw).origin;
    } catch {
      // fall through
    }
  }
  return "http://localhost:3000";
}

export default function robots(): MetadataRoute.Robots {
  const origin = getSiteOrigin();
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/christmas", "/new-year", "/how-it-works", "/premium", "/privacy", "/terms"],
        disallow: [
          "/api/",
          "/auth/",
          "/dashboard/",
          "/friends/",
          "/invite/",
          "/p/",
        ],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
