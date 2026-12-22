"use client";

import { useEffect, useRef } from "react";

export function VisitorTracker({
  sourceType,
  sourceCode,
}: {
  sourceType: "share_link" | "invite_link";
  sourceCode: string;
}) {
  const sentKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const key = `${sourceType}:${sourceCode}`;
    if (sentKeyRef.current === key) return;
    sentKeyRef.current = key;

    void fetch("/api/visitors/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source_type: sourceType,
        source_code: sourceCode,
      }),
      keepalive: true,
    }).catch(() => {
      // Non-blocking background tracking
    });
  }, [sourceType, sourceCode]);

  return null;
}
