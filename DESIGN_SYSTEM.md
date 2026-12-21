# DEAR 2027 — Design System

> **STATUS: COMPLETE (Both Seasonal Editions Verified Against Authoritative References)**  
> - **New Year Edition** is documented from [References/New year UI.jpeg](References/New%20year%20UI.jpeg) (`387,800` bytes).  
> - **Christmas Edition** is documented from [References/Chritmas UI.jpeg](References/Chritmas%20UI.jpeg) (`1600 × 900`, `427,916` bytes).

---

## 1. Shared Layout & Navigation Architecture

Applies across both seasonal editions:

- **Top Header Bar Only (No Sidebar):**
  - Sticky or anchored translucent top bar (`height ~64px–72px`) with subtle bottom hairline border.
  - **Left:** `DEAR 2027` italic serif wordmark paired with a 4-point sparkle icon.
  - **Center Navigation Links:**
    1. `Home` (`/`)
    2. `Christmas` (`/christmas`)
    3. `New Year` (`/new-year`)
    4. `How it Works` (`/how-it-works`)
    5. `Premium` (`/premium`)
  - **Active Link Style:** Glowing pill highlight around the active route/edition (matching the glowing pill on `Home` in the New Year reference).
  - **Right Controls:** Notification bell icon with unread count badge + circular user avatar / sign-in trigger.
- **Mobile Responsive Behaviour:**
  - Single-row top bar with `DEAR 2027`, quick action controls, and a clean top-down mobile navigation drawer/menu (never a persistent sidebar).
  - Feature cards stack vertically or scroll smoothly in touch-friendly grids (`1` column mobile, `2–3` columns tablet, `5` equal columns on `xl` desktop).
- **Explicitly Excluded Patterns:**
  - No left/right sidebar.
  - No journey line or progress timeline.
  - No Classverse or group rooms.

---

## 2. New Year Edition Theme (`data-edition="new-year"`)

*Observed directly from `References/New year UI.jpeg`.*

### 2.1 Color Palette
- **Primary Canvas:** Deep midnight navy-indigo (`#07091B` to `#0E1030`)
- **Atmospheric Glow Accents:**
  - Electric Violet: `#7C3AED` / `#8B5CF6`
  - Luminous Lavender: `#C4B5FD` / `#DDD6FE`
  - Cyan-Blue Halo: `#38BDF8` / `#60A5FA` (button edge & ambient sparks)
  - Warm Gold / Starlight: `#FDE68A` / `#F59E0B` (jar glow, water `2027` reflection, crown & star accents)
- **Glassmorphic Card Surface:**
  - Translucent dark plum-indigo fill (`rgba(20, 16, 48, 0.58)` with `backdrop-filter: blur(16px)`)
  - Luminous 1px gradient/glow border (`rgba(192, 132, 252, 0.45)` fading into `rgba(99, 102, 241, 0.28)`)
  - Soft outer radial halo on hover
- **Text Hierarchy:**
  - Primary Display / Headings: Pure Starlight White (`#FFFFFF`)
  - Secondary Body Copy: Soft Silver-Lavender (`#CBD5E1` / `#D8D4F2`)
  - Pill CTA Label: Deep Midnight Ink (`#171333`) over light lavender-periwinkle gradient pill (`#E9D5FF` -> `#A5B4FC`)

### 2.2 Typography
- **Display / Headings & Brand Mark:** High-contrast editorial serif (`Playfair Display` or `Cormorant Garamond`, italic emphasis on `DEAR 2027`, `2027`, and feature card titles such as *Bestie Check*, *My 2026 Wrapped*, *2027 Prediction Bingo*, *2027 Resolution*, *Midnight Premiere*).
- **UI Body & Buttons:** Clean geometric sans-serif (`Plus Jakarta Sans` or `Inter`) for high readability on descriptions, badges, and pill CTAs.

### 2.3 Hero Composition (New Year Edition)
- Centered top pill badge: sunburst icon + `NEW YEAR EDITION` in uppercase tracked sans-serif with subtle glowing outline.
- Main Headline: `The 2027 Social Universe` (serif display, `2027` bold italic).
- Subtitle: `Your story, told by your favourite people.`
- Primary CTA: Glowing violet-to-indigo pill button `Explore New Year Features →` with subtle cyan/violet outer glow.
- Atmospheric Scenic Layer: Fireworks, city skyline reflected over calm night water with glowing `2027`, string lights, star jar, and friends silhouette looking toward the horizon—blended cleanly into the dark card row below.

### 2.4 Feature Card Anatomy (5-Column Desktop Row)
Each card shares an identical vertical hierarchy:
1. Top outline Lucide/custom icon (`24px–28px`, soft lavender tint)
2. Two-line max italic serif title
3. Concise 2-line muted description
4. Centered illustrative centerpiece with subtle ambient glow
5. Bottom light-lavender pill CTA button (`label →`)

### 2.5 Motion & Accessibility
- Pure CSS keyframes only (`@keyframes twinkle`, `float-slow`, `pulse-glow`) for ambient sparkles and hover transitions.
- Full `@media (prefers-reduced-motion: reduce)` fallback disabling ambient motion.
- Keyboard focus rings (`2px solid #C4B5FD`, `outline-offset: 2px`) on every interactive link, button, and card control.

---

## 3. Christmas Edition Theme (`data-edition="christmas"` / `/christmas`)

*Observed directly from `References/Chritmas UI.jpeg` (`1600 × 900`).*

### 3.1 Navigation Bar (Route-Scoped Burgundy Header)
- **Header Surface:** Velvety burgundy-crimson vertical gradient (`#420711` -> `#580D1A` -> `#3A060F`) with thin champagne-gold bottom border (`rgba(230, 188, 115, 0.28)`).
- **Brand:** `DEAR 2027` in cream-gold editorial serif (`#FBE8C2`) accented with a tilted Santa hat over `D` and a 4-point golden sparkle.
- **Active Pill:** Burgundy-rose pill (`rgba(168, 42, 60, 0.85)` -> `rgba(108, 15, 29, 0.92)`) with champagne-gold border (`rgba(246, 206, 138, 0.72)`) and warm golden outer glow.
- **Logged-Out Header CTAs:** `Log in` translucent burgundy pill (`border: rgba(232, 197, 135, 0.62)`) + `Create My Page →` champagne-gold gradient pill (`#FCE6B0` -> `#DEAB52`) with `#240A0E` ink.

### 3.2 Color Palette
- **Primary Canvas & Night Sky:** Deep burgundy-crimson (`#3A0610` to `#6A1020`)
- **Alternating Feature Card Surfaces:**
  - **Cards 1, 3, 5** (*The Unsaid Chapter*, *Secret Santa Detective*, *Christmas Unboxing*): Burgundy gradient (`#660E1D` -> `#3E060F`)
  - **Cards 2, 4** (*Friendship Tree*, *Friendship Awards*): Forest evergreen gradient (`#0D422D` -> `#062317`)
- **Card Borders & Accents:** Champagne gold (`#EBC27A` / `#FBE3A4`) with subtle corner snowflake watermarks (`opacity: 0.20`).
- **Snowy Foreground:** Warm snowdrift base (`#F5EBE2` / `#FAF4EE`) extending smoothly beneath the 5-card grid.
- **Text Hierarchy:**
  - Hero Headline (`The Christmas Social Club`): Warm champagne-gold italic serif (`#FBE7BC`)
  - Hero Subtitle (`Secrets, surprises and unforgettable friendships.`) & Card Titles: Crisp snow/cream white (`#FFFFFF` / `#FFF8EE`)
  - Card Descriptions: Soft warm cream (`rgba(243, 231, 230, 0.90)`)
  - Gold Pill CTAs: `#240A0E` ink on `#FCE6B0` -> `#DEAB52` gradient

### 3.3 Hero & Feature Card Anatomy
- **Hero:** Pine & berry upper corner framing, cozy snow-roofed glowing cottage + scarfed snowman on left, decorated Christmas tree + gifts + lantern on right, `CHRISTMAS EDITION` pill with evergreen icon, `The Christmas Social Club` italic serif title, subtitle, and a centered champagne-gold ribbon-bow divider.
- **Card Order (Top to Bottom):**
  1. Custom festive illustration (`ChristmasCardArtwork.tsx`) at the top
  2. Italic serif card title
  3. Concise 2-line description
  4. Bottom champagne-gold pill CTA (`Open Chapter →`, `Decorate Tree →`, `Start Investigating →`, `View Nominations →`, `View Countdown →`)

### 3.4 Motion & Accessibility
- Pure CSS `@keyframes snowfall` and `@keyframes floatSlow` with full `@media (prefers-reduced-motion: reduce)` fallback.
- High-contrast focus rings (`#F5D594`) and accessible keyboard navigation across desktop and mobile drawers.
