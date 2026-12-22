import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getPublicSpaceSnapshot } from "@/lib/spaces";
import { getAuthenticatedSession } from "@/lib/profiles";
import {
  getChristmasParticipantContext,
  getPublicChristmasExperience,
} from "@/lib/christmas-features";
import { shareCodeSchema } from "@/lib/safety/moderation";
import { GuestShareClient } from "@/components/share/GuestShareClient";

export const dynamic = "force-dynamic";

const christmasFeatureParamSchema = z.enum([
  "unsaid_chapter",
  "virtual_christmas_tree",
  "friendship_awards",
  "christmas_unboxing",
]);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ shareCode: string }>;
}): Promise<Metadata> {
  const { shareCode } = await params;
  const snapshot = await getPublicSpaceSnapshot(shareCode);
  if (!snapshot) {
    return {
      title: "Share Link Not Found — GridSpark",
      description: "This GridSpark workspace link is invalid or unavailable.",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  const editionLabel =
    snapshot.space.edition === "christmas" ? "Christmas 2026" : "New Year 2027";
  const title =
    snapshot.space.title?.trim() ||
    `${snapshot.owner.display_name}'s ${editionLabel} Workspace`;
  const description = `Open ${snapshot.owner.display_name}'s ${editionLabel} experience on GridSpark — no account required.`;

  return {
    title: `${title} — GridSpark`,
    description,
    robots: {
      index: false,
      follow: false,
    },
    openGraph: {
      title,
      description,
      type: "website",
      siteName: "GridSpark",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function GuestSharePage({
  params,
  searchParams,
}: {
  params: Promise<{ shareCode: string }>;
  searchParams: Promise<{ gift?: string; feature?: string }>;
}) {
  const { shareCode } = await params;
  const query = await searchParams;
  const parsedGift = shareCodeSchema.safeParse(query.gift ?? "");
  const giftToken = parsedGift.success ? parsedGift.data : undefined;
  const parsedFeature = christmasFeatureParamSchema.safeParse(query.feature ?? "");
  const featureParam = parsedFeature.success ? parsedFeature.data : undefined;

  const snapshot = await getPublicSpaceSnapshot(shareCode);

  if (!snapshot) {
    return (
      <section className="mx-auto max-w-xl px-4 py-16 sm:px-6">
        <div className="newyear-card rounded-3xl p-8 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#a78bfa]">
            GridSpark
          </p>
          <h1 className="font-display mt-2 text-3xl italic text-white">
            Share Link Not Found
          </h1>
          <p className="mt-3 text-sm text-slate-300">
            This share code is invalid or the owner has removed the space.
          </p>
          <div className="mt-6">
            <Link
              href="/"
              className="newyear-hero-cta inline-flex rounded-full px-6 py-2.5 text-sm font-semibold text-white"
            >
              Return Home
            </Link>
          </div>
        </div>
      </section>
    );
  }

  // Resolve current authenticated user once (never trust client-supplied user IDs).
  // Authenticated participants of this exact Christmas space go to their live workspace
  // (without a legacy ?gift= token); all other authenticated Gmail recipients stay on
  // /p/[shareCode] with their own strictly isolated per-recipient opened/unopened state.
  let viewerUserId: string | null = null;
  if (snapshot.space.edition === "christmas") {
    const session = await getAuthenticatedSession();
    viewerUserId = session?.user.id ?? null;
    if (session && !giftToken) {
      const access = await getChristmasParticipantContext(
        session.user.id,
        snapshot.space.id
      );
      if (access.ok) {
        const dest = new URLSearchParams({ space: snapshot.space.id });
        if (featureParam) dest.set("feature", featureParam);
        redirect(`/dashboard/christmas?${dest.toString()}`);
      }
    }
  }

  const christmasExperience =
    snapshot.space.edition === "christmas"
      ? await getPublicChristmasExperience(
          snapshot.space.id,
          snapshot.space.owner_id,
          viewerUserId
        )
      : null;

  return (
    <GuestShareClient
      snapshot={snapshot}
      giftToken={giftToken}
      christmasExperience={christmasExperience}
    />
  );
}
