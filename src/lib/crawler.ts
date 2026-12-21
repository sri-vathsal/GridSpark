const PREVIEW_BOT_PATTERNS: readonly RegExp[] = [
  /whatsapp/i,
  /telegrambot/i,
  /discordbot/i,
  /slackbot/i,
  /slack-imgproxy/i,
  /facebookexternalhit/i,
  /facebot/i,
  /twitterbot/i,
  /linkedinbot/i,
  /applebot/i,
  /googlebot/i,
  /bingbot/i,
  /pinterest/i,
  /skypeuripreview/i,
  /vkshare/i,
  /snapchat/i,
  /embedly/i,
  /quora link preview/i,
  /outbrain/i,
  /headlesschrome/i,
  /\bcurl\b/i,
  /\bwget\b/i,
  /python-requests/i,
  /axios\//i,
  /node-fetch/i,
  /undici/i,
];

/**
 * Returns true if the request headers indicate an automated messaging-app link preview,
 * crawler, or prefetch probe rather than a genuine human browser visit.
 */
export function isAutomatedPreviewOrBot(headers: Headers): boolean {
  const purpose = (
    headers.get("purpose") ??
    headers.get("sec-purpose") ??
    headers.get("x-purpose") ??
    ""
  ).toLowerCase();
  if (purpose.includes("prefetch") || purpose.includes("preview")) {
    return true;
  }

  if (
    headers.get("next-router-prefetch") === "1" ||
    headers.get("x-middleware-prefetch") === "1"
  ) {
    return true;
  }

  const userAgent = headers.get("user-agent") ?? "";
  if (userAgent.trim().length === 0) {
    return true;
  }

  return PREVIEW_BOT_PATTERNS.some((pattern) => pattern.test(userAgent));
}
