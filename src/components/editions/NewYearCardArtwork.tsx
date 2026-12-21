import { memo } from "react";
import type { NewYearFeatureKey } from "@/types/domain";

export const NewYearCardArtwork = memo(function NewYearCardArtwork({
  featureKey,
}: {
  featureKey: NewYearFeatureKey;
}) {
  switch (featureKey) {
    case "bestie_check":
      return (
        <svg
          viewBox="0 0 180 120"
          className="animate-float-slow h-28 w-44 drop-shadow-[0_0_18px_rgba(139,92,246,0.45)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="bc-paper" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F5F3FF" />
              <stop offset="100%" stopColor="#c4b5fd" />
            </linearGradient>
            <linearGradient id="bc-pen" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#a78bfa" />
              <stop offset="100%" stopColor="#3B82F6" />
            </linearGradient>
          </defs>
          {/* Neon base ring */}
          <ellipse
            cx="90"
            cy="104"
            rx="56"
            ry="10"
            fill="none"
            stroke="#a78bfa"
            strokeOpacity="0.55"
            strokeWidth="1.5"
          />
          {/* Heart doodle */}
          <path
            d="M36 42c-3-4-9-2-9 3 0 5 9 10 9 10s9-5 9-10c0-5-6-7-9-3z"
            fill="none"
            stroke="#FDE68A"
            strokeOpacity="0.7"
            strokeWidth="1.4"
          />
          {/* Checklist sheet */}
          <g transform="rotate(-6 90 58)">
            <rect
              x="52"
              y="18"
              width="68"
              height="82"
              rx="10"
              fill="url(#bc-paper)"
              stroke="#FFFFFF"
              strokeOpacity="0.65"
              strokeWidth="1.2"
            />
            <rect x="62" y="30" width="12" height="12" rx="3" fill="#ede9fe" stroke="#6d28d9" strokeWidth="1.4" />
            <path d="M64.5 36l3 3 5-5.5" fill="none" stroke="#1e293b" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="80" y="33" width="30" height="4" rx="2" fill="#1e293b" fillOpacity="0.55" />

            <rect x="62" y="50" width="12" height="12" rx="3" fill="#ede9fe" stroke="#7c3aed" strokeWidth="1.3" />
            <rect x="80" y="53" width="26" height="4" rx="2" fill="#6d28d9" fillOpacity="0.35" />

            <rect x="62" y="70" width="12" height="12" rx="3" fill="#ede9fe" stroke="#7c3aed" strokeWidth="1.3" />
            <rect x="80" y="73" width="22" height="4" rx="2" fill="#6d28d9" fillOpacity="0.35" />
          </g>
          {/* Floating metallic pen */}
          <g transform="rotate(24 132 56)">
            <rect x="128" y="24" width="9" height="58" rx="4" fill="url(#bc-pen)" stroke="#ede9fe" strokeWidth="1" />
            <polygon points="128,82 137,82 132.5,93" fill="#FDE68A" />
          </g>
          <circle cx="144" cy="30" r="2" fill="#ede9fe" />
          <circle cx="42" cy="84" r="1.5" fill="#93C5FD" />
        </svg>
      );

    case "wrapped_2026":
      return null;

    case "prediction_bingo":
      return (
        <svg
          viewBox="0 0 180 120"
          className="animate-float-slow h-28 w-44 drop-shadow-[0_0_22px_rgba(139,92,246,0.65)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="bg-grid" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6d28d9" stopOpacity="0.75" />
              <stop offset="100%" stopColor="#0e1638" stopOpacity="0.88" />
            </linearGradient>
          </defs>
          <g transform="rotate(-7 90 60) skewX(-6)">
            <rect
              x="44"
              y="16"
              width="92"
              height="88"
              rx="10"
              fill="url(#bg-grid)"
              stroke="#c4b5fd"
              strokeWidth="2"
            />
            {[0, 1, 2, 3].map((row) =>
              [0, 1, 2, 3].map((col) => {
                const isStar = row === 2 && col === 1;
                return (
                  <g key={`${row}-${col}`}>
                    <rect
                      x={50 + col * 20.5}
                      y={22 + row * 19.5}
                      width="18.5"
                      height="17.5"
                      rx="2.5"
                      fill={isStar ? "#7c3aed" : "#07091b"}
                      fillOpacity={isStar ? "0.7" : "0.55"}
                      stroke="#a78bfa"
                      strokeOpacity="0.65"
                      strokeWidth="1"
                    />
                    {isStar ? (
                      <polygon
                        points="59.2,25 61.3,29.2 65.8,29.8 62.5,33 63.3,37.5 59.2,35.3 55.1,37.5 55.9,33 52.6,29.8 57.1,29.2"
                        transform={`translate(${col * 20.5}, ${row * 19.5})`}
                        fill="#FDE68A"
                      />
                    ) : null}
                  </g>
                );
              })
            )}
          </g>
          <circle cx="34" cy="36" r="2" fill="#c4b5fd" />
          <circle cx="150" cy="78" r="2.2" fill="#FDE68A" />
        </svg>
      );

    case "resolution_2027":
      return (
        <svg
          viewBox="0 0 180 120"
          className="animate-float-slow h-28 w-44 drop-shadow-[0_0_18px_rgba(139,92,246,0.45)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="rs-scroll" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FAF5FF" />
              <stop offset="100%" stopColor="#c4b5fd" />
            </linearGradient>
          </defs>
          <g transform="rotate(-7 82 60)">
            <rect
              x="44"
              y="18"
              width="76"
              height="84"
              rx="10"
              fill="url(#rs-scroll)"
              stroke="#FFFFFF"
              strokeOpacity="0.7"
              strokeWidth="1.2"
            />
            <text
              x="82"
              y="33"
              textAnchor="middle"
              fill="#3B0764"
              fontSize="8.5"
              fontStyle="italic"
              fontWeight="600"
            >
              My Resolutions
            </text>
            {[0, 1, 2].map((idx) => (
              <g key={idx} transform={`translate(0, ${idx * 19})`}>
                <rect
                  x="53"
                  y="42"
                  width="11"
                  height="11"
                  rx="2.5"
                  fill="#ede9fe"
                  stroke="#5B21B6"
                  strokeWidth="1.2"
                />
                <path
                  d="M55.5 47.5l2.5 2.5 4.2-4.5"
                  fill="none"
                  stroke="#1e293b"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <rect x="69" y="46" width="38" height="3.5" rx="1.75" fill="#1e293b" fillOpacity="0.5" />
              </g>
            ))}
          </g>
          {/* Gold & navy fountain pen */}
          <g transform="rotate(25 135 56)">
            <rect x="131" y="22" width="8" height="58" rx="4" fill="#07091b" stroke="#FCD34D" strokeWidth="1.2" />
            <polygon points="131,80 139,80 135,92" fill="#FBBF24" />
          </g>
          <circle cx="36" cy="70" r="2" fill="#FDE68A" />
        </svg>
      );

    case "midnight_premiere":
      return (
        <svg
          viewBox="0 0 180 120"
          className="animate-float-slow h-28 w-44 drop-shadow-[0_0_24px_rgba(253,230,138,0.42)]"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="mp-glow" cx="50%" cy="45%" r="50%">
              <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.95" />
              <stop offset="55%" stopColor="#a78bfa" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="mp-box" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#a78bfa" />
              <stop offset="100%" stopColor="#4338CA" />
            </linearGradient>
          </defs>
          <circle cx="90" cy="48" r="46" fill="url(#mp-glow)" />
          {/* Mist base */}
          <ellipse cx="90" cy="98" rx="52" ry="11" fill="#6d28d9" fillOpacity="0.35" />
          {/* Gift box base */}
          <rect x="62" y="56" width="56" height="40" rx="6" fill="url(#mp-box)" stroke="#ede9fe" strokeWidth="1.3" />
          <rect x="85" y="56" width="10" height="40" fill="#c4b5fd" fillOpacity="0.55" />
          {/* Floating tilted lid + bow */}
          <g transform="rotate(-12 88 38)">
            <rect x="58" y="34" width="64" height="13" rx="4" fill="#a78bfa" stroke="#ede9fe" strokeWidth="1.2" />
            <path
              d="M90 34c-7-9-17-6-13 0M90 34c7-9 17-6 13 0"
              fill="none"
              stroke="#ede9fe"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>
          <circle cx="52" cy="44" r="1.8" fill="#FDE68A" />
          <circle cx="128" cy="40" r="2" fill="#FEF08A" />
        </svg>
      );
  }
});
