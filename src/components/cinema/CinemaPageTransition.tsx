"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

/**
 * Provides smooth camera-like zoom + atmospheric depth fade between routes
 * without altering Next.js router navigation, server data fetching, or scroll state.
 */
export function CinemaPageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div key={pathname} className="cinema-scene-enter flex-1">
      {children}
    </div>
  );
}
