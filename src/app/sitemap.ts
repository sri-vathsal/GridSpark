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

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = getSiteOrigin();
  const now = new Date();
  return [
    { url: `${origin}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${origin}/christmas`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${origin}/new-year`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${origin}/how-it-works`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${origin}/premium`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${origin}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
    { url: `${origin}/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
  ];
}
