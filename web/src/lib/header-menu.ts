export type HeaderOverlay = "settings" | "inbox" | null;
export type NotificationPermissionLabel = "allowed" | "blocked" | "not asked";

/** Opens one header overlay at a time; activating the open overlay closes it. */
export function nextHeaderOverlay(current: HeaderOverlay, requested: Exclude<HeaderOverlay, null>): HeaderOverlay {
  return current === requested ? null : requested;
}

export function closeHeaderOverlay(): null {
  return null;
}

/** Maps the browser's permission vocabulary to the city’s owner-facing copy. */
export function notificationPermissionLabel(permission: string | undefined): NotificationPermissionLabel {
  if (permission === "granted") return "allowed";
  if (permission === "denied") return "blocked";
  return "not asked";
}
