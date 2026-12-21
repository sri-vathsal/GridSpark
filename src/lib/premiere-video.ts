export const PREMIERE_VIDEO_BUCKET = "midnight-premiere-videos";
export const MAX_PREMIERE_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB (Supabase Free tier Storage limit)
export const MAX_PREMIERE_DURATION_SECONDS = 1800; // 30 minutes
export const DEFAULT_PREMIERE_DATE = "2027-01-01";
export const DEFAULT_PREMIERE_TIME = "00:00";
export const DEFAULT_PREMIERE_TIMEZONE = "Asia/Kolkata";

export const PREMIERE_TIMEZONE_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
}> = [
  { value: "Asia/Kolkata", label: "India Standard Time (IST · Asia/Kolkata)" },
  { value: "UTC", label: "Coordinated Universal Time (UTC)" },
  { value: "America/New_York", label: "Eastern Time (US · America/New_York)" },
  { value: "America/Los_Angeles", label: "Pacific Time (US · America/Los_Angeles)" },
  { value: "Europe/London", label: "London (GMT/BST · Europe/London)" },
  { value: "Europe/Paris", label: "Central European (Europe/Paris)" },
  { value: "Asia/Dubai", label: "Gulf Standard (Asia/Dubai)" },
  { value: "Asia/Singapore", label: "Singapore (Asia/Singapore)" },
  { value: "Asia/Tokyo", label: "Japan (Asia/Tokyo)" },
  { value: "Australia/Sydney", label: "Sydney (Australia/Sydney)" },
] as const;

export function isValidIanaTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function validatePremiereFileCandidate(input: {
  name: string;
  type: string;
  size: number;
}): { ok: true } | { ok: false; error: string } {
  const cleanName = input.name.trim().toLowerCase();
  if (!cleanName.endsWith(".mp4")) {
    return {
      ok: false,
      error: "Only MP4 video files (.mp4 with H.264/AAC) are supported.",
    };
  }
  if (input.type && input.type !== "video/mp4") {
    return {
      ok: false,
      error: `Unsupported video format (${input.type}). Please upload an MP4 video.`,
    };
  }
  if (!Number.isFinite(input.size) || input.size <= 0) {
    return {
      ok: false,
      error: "Selected video file is empty.",
    };
  }
  if (input.size > MAX_PREMIERE_VIDEO_BYTES) {
    return {
      ok: false,
      error: `Video is too large (${formatFileSizeMB(input.size)}). Maximum permitted size is 50 MB.`,
    };
  }
  return { ok: true };
}

export function formatFileSizeMB(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatVideoDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) {
    return "Unknown";
  }
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function getDatePartsInTimeZone(date: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = fmt.formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

/**
 * Converts a YYYY-MM-DD + HH:mm wall-clock date/time in an IANA timezone into a UTC ISO string.
 */
export function wallClockToUtcIso(
  dateStr: string,
  timeStr: string,
  timeZone: string
): string | null {
  const dm = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const tm = timeStr.trim().match(/^(\d{2}):(\d{2})$/);
  if (!dm || !tm || !isValidIanaTimeZone(timeZone)) {
    return null;
  }

  const year = Number(dm[1]);
  const month = Number(dm[2]);
  const day = Number(dm[3]);
  const hour = Number(tm[1]);
  const minute = Number(tm[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) {
    return null;
  }

  const targetUtcAsLocal = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let guess = targetUtcAsLocal;

  for (let i = 0; i < 2; i++) {
    const p = getDatePartsInTimeZone(new Date(guess), timeZone);
    const shownUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0);
    const diff = shownUtc - targetUtcAsLocal;
    guess -= diff;
  }

  return new Date(guess).toISOString();
}

export function utcIsoToWallClock(
  isoString: string,
  timeZone: string
): { date: string; time: string } {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return { date: DEFAULT_PREMIERE_DATE, time: DEFAULT_PREMIERE_TIME };
  }
  const safeTz = isValidIanaTimeZone(timeZone) ? timeZone : DEFAULT_PREMIERE_TIMEZONE;
  const p = getDatePartsInTimeZone(parsed, safeTz);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${p.year}-${pad(p.month)}-${pad(p.day)}`,
    time: `${pad(p.hour)}:${pad(p.minute)}`,
  };
}

export function formatScheduledInTimezone(
  isoString: string | null,
  timeZone: string
): string {
  if (!isoString) return "Not scheduled";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "Invalid date";
  const safeTz = isValidIanaTimeZone(timeZone) ? timeZone : DEFAULT_PREMIERE_TIMEZONE;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: safeTz,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d) + ` (${safeTz})`;
}
