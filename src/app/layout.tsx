import type { Metadata } from "next";
import { Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { TopNav } from "@/components/layout/TopNav";
import { CinemaPageTransition } from "@/components/cinema/CinemaPageTransition";
import { OnboardingTutorial } from "@/components/onboarding/OnboardingTutorial";

const playfair = Playfair_Display({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

function resolveMetadataBase(): URL | undefined {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!raw) {
    return undefined;
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return new URL(parsed.origin);
    }
  } catch {
    // Ignore invalid NEXT_PUBLIC_APP_URL without inventing a domain
  }
  return undefined;
}

const DEFAULT_TITLE = "GridSpark — Seasonal Social Universe";
const DEFAULT_DESCRIPTION =
  "A festive, privacy-first Christmas and New Year social experience to celebrate memories, friendships, and 2027 goals.";

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: DEFAULT_TITLE,
  description: DEFAULT_DESCRIPTION,
  openGraph: {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    type: "website",
    siteName: "GridSpark",
    images: [
      {
        url: "/images/christmas-hero.webp",
        width: 1200,
        height: 675,
        alt: "GridSpark — Christmas 2026 & New Year 2027",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: ["/images/christmas-hero.webp"],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    shortcut: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${playfair.variable} ${jakarta.variable}`}>
      <body className="antialiased selection:bg-violet-500/40 selection:text-white">
        <div className="flex min-h-screen flex-col">
          <TopNav />
          <main className="flex flex-1 flex-col">
            <CinemaPageTransition>{children}</CinemaPageTransition>
          </main>
        </div>
        <OnboardingTutorial />
      </body>
    </html>
  );
}
