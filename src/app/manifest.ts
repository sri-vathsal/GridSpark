import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "GridSpark",
    short_name: "GridSpark",
    description:
      "A festive, privacy-first Christmas and New Year social experience to celebrate memories, friendships, and shared wishes.",
    start_url: "/",
    display: "standalone",
    background_color: "#2d060f",
    theme_color: "#440916",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
