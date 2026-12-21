"use client";

import { HelpCircle } from "lucide-react";
import { dispatchOpenTutorial } from "@/lib/onboarding";

export function ReplayTutorialButton({
  label = "Replay Tutorial",
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={dispatchOpenTutorial}
      className={
        className ||
        "inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-medium text-slate-100 transition hover:border-amber-200/50 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200"
      }
    >
      <HelpCircle className="h-4 w-4 text-amber-200" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
