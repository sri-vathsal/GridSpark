import { memo } from "react";
import type { ChristmasSubTabKey } from "@/types/domain";

export const ChristmasCardArtwork = memo(function ChristmasCardArtwork({
  featureKey,
}: {
  featureKey: ChristmasSubTabKey;
}) {
  switch (featureKey) {
    case "unsaid_chapter":
      return (
        <svg
          viewBox="0 0 200 130"
          className="animate-float-slow h-28 w-44 drop-shadow-[0_8px_18px_rgba(0,0,0,0.45)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="ch-env" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FDF3DC" />
              <stop offset="100%" stopColor="#E4BE80" />
            </linearGradient>
          </defs>
          {/* Snow bed */}
          <ellipse cx="100" cy="112" rx="68" ry="11" fill="#F8FAFC" fillOpacity="0.22" />
          {/* Pine sprigs */}
          <path d="M36 92c10-16 20-26 32-32M164 88c-10-14-20-24-32-28" stroke="#1E6B47" strokeWidth="6" strokeLinecap="round" />
          <path d="M40 86c12-10 22-16 32-18M158 84c-10-10-20-16-30-18" stroke="#2D8A5E" strokeWidth="4" strokeLinecap="round" />
          {/* Icy silver & gold winter berries */}
          <circle cx="48" cy="92" r="4" fill="#dc2626" />
          <circle cx="55" cy="96" r="3.5" fill="#f5d594" />
          <circle cx="152" cy="92" r="4" fill="#dc2626" />
          {/* Envelope */}
          <g transform="rotate(-8 100 66)">
            <rect x="48" y="34" width="104" height="66" rx="6" fill="url(#ch-env)" stroke="#FFF7E2" strokeWidth="1.2" />
            <path d="M48 38l52 34 52-34" fill="none" stroke="#B78947" strokeWidth="1.6" />
            <circle cx="100" cy="68" r="11" fill="#1e3a8a" stroke="#F8D489" strokeWidth="1.4" />
            <path d="M100 62v12M94 68h12M96 64l8 8M104 64l-8 8" stroke="#FDE6B8" strokeWidth="1.2" strokeLinecap="round" />
          </g>
        </svg>
      );

    case "virtual_christmas_tree":
      return (
        <svg
          viewBox="0 0 200 130"
          className="animate-float-slow h-28 w-44 drop-shadow-[0_8px_18px_rgba(0,0,0,0.45)]"
          aria-hidden="true"
        >
          <ellipse cx="100" cy="114" rx="66" ry="10" fill="#F8FAFC" fillOpacity="0.3" />
          {/* Tree layers */}
          <polygon points="100,20 72,56 128,56" fill="#175C3B" />
          <polygon points="100,38 62,80 138,80" fill="#124C30" />
          <polygon points="100,56 50,106 150,106" fill="#0D3C25" />
          {/* Star topper */}
          <polygon
            points="100,8 103.5,15.5 111.5,16.5 105.5,22 107,30 100,26 93,30 94.5,22 88.5,16.5 96.5,15.5"
            fill="#FDE08D"
          />
          {/* Polaroids on tree */}
          <g transform="rotate(-10 74 68)">
            <rect x="64" y="56" width="22" height="26" rx="2" fill="#FFFFFF" />
            <rect x="67" y="59" width="16" height="16" fill="#111827" />
          </g>
          <g transform="rotate(10 124 62)">
            <rect x="114" y="50" width="22" height="26" rx="2" fill="#FFFFFF" />
            <rect x="117" y="53" width="16" height="16" fill="#7C2D12" />
          </g>
          {/* Golden winter heart & fairy bulbs */}
          <path d="M104 82c-3-4-9-2-9 3 0 5 9 10 9 10s9-5 9-10c0-5-6-7-9-3z" fill="#f5d594" />
          <circle cx="84" cy="48" r="2.2" fill="#FDE68A" />
          <circle cx="112" cy="44" r="2.2" fill="#FDE68A" />
          <circle cx="72" cy="96" r="2.4" fill="#FDE68A" />
          <circle cx="128" cy="94" r="2.4" fill="#FDE68A" />
        </svg>
      );

    case "friendship_awards":
      return (
        <svg
          viewBox="0 0 200 130"
          className="animate-float-slow h-28 w-44 drop-shadow-[0_8px_20px_rgba(241,202,120,0.3)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="ch-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFF0B8" />
              <stop offset="55%" stopColor="#EAB308" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
          </defs>
          {/* Laurel wreath */}
          <path
            d="M66 98c-16-14-20-38-10-58M134 98c16-14 20-38 10-58"
            fill="none"
            stroke="#F3C76B"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray="6 7"
          />
          {/* Trophy handles */}
          <path d="M74 36c-12 0-12 22 2 24M126 36c12 0 12 22-2 24" fill="none" stroke="#F3C76B" strokeWidth="4" />
          {/* Trophy cup */}
          <path d="M74 28h52v20c0 16-12 26-26 26s-26-10-26-26V28z" fill="url(#ch-gold)" stroke="#FEF9C3" strokeWidth="1" />
          <rect x="94" y="74" width="12" height="14" fill="url(#ch-gold)" />
          <rect x="80" y="88" width="40" height="10" rx="3" fill="url(#ch-gold)" />
          <polygon points="100,38 103,44 109.5,45 104.8,49.5 106,56 100,52.8 94,56 95.2,49.5 90.5,45 97,44" fill="#FEF9C3" />
          {/* Royal navy-gold ribbon bow */}
          <path d="M100 96l-14 10 4-12 10 2 10-2 4 12z" fill="#1d4ed8" />
          <circle cx="100" cy="96" r="4.5" fill="#1e3a8a" />
        </svg>
      );

    case "christmas_unboxing":
      return (
        <svg
          viewBox="0 0 200 130"
          className="animate-float-slow h-28 w-44 drop-shadow-[0_8px_22px_rgba(253,224,141,0.38)]"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="ch-burst" cx="50%" cy="42%" r="50%">
              <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.95" />
              <stop offset="55%" stopColor="#F59E0B" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#0b1936" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="96" cy="54" r="46" fill="url(#ch-burst)" />
          <ellipse cx="100" cy="112" rx="68" ry="10" fill="#F8FAFC" fillOpacity="0.25" />
          {/* Open sapphire midnight-blue gift box */}
          <rect x="64" y="60" width="66" height="46" rx="4" fill="#1e3a8a" stroke="#F8D489" strokeWidth="1.2" />
          <rect x="92" y="60" width="10" height="46" fill="#F3C76B" />
          {/* Tilted lid */}
          <g transform="rotate(14 106 38)">
            <rect x="74" y="34" width="68" height="12" rx="3" fill="#2563eb" stroke="#FDE68A" strokeWidth="1.2" />
            <rect x="103" y="34" width="10" height="12" fill="#F3C76B" />
          </g>
          {/* Dec 25 tag */}
          <g transform="rotate(-6 130 82)">
            <rect x="112" y="60" width="38" height="44" rx="5" fill="#FFFDF7" stroke="#E5E7EB" strokeWidth="1.2" />
            <rect x="112" y="60" width="38" height="10" rx="3" fill="#1e3a8a" />
            <text x="131" y="83" textAnchor="middle" fill="#1F2937" fontSize="10" fontWeight="700">
              Dec
            </text>
            <text x="131" y="98" textAnchor="middle" fill="#111827" fontSize="15" fontWeight="800">
              25
            </text>
          </g>
        </svg>
      );
  }
});
