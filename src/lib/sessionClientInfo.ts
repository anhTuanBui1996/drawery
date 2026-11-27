import { headers } from "next/headers";
import { UAParser } from "ua-parser-js";

export type SessionClientInfo = {
  ip: string | null;
  userAgent: string | null;
  browser: string | null; // e.g. "Chrome 130"
  os: string | null; // e.g. "Windows 11"
  deviceType: "desktop" | "mobile" | "tablet";
  deviceLabel: string; // e.g. "Chrome on Windows 11"
};

export async function getSessionClientInfo(): Promise<SessionClientInfo> {
  // Next 14: use headers() without await
  const h = await headers();

  // x-forwarded-for may contain a chain "client, proxy1, proxy2": take the first
  const ip =
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip") ||
    null;

  const userAgent = h.get("user-agent");
  const ua = new UAParser(userAgent ?? "").getResult();

  const browser = ua.browser.name
    ? `${ua.browser.name}${ua.browser.major ? ` ${ua.browser.major}` : ""}`
    : null;
  const os = ua.os.name
    ? `${ua.os.name}${ua.os.version ? ` ${ua.os.version}` : ""}`
    : null;

  // UAParser returns undefined type for desktop browsers
  const deviceType =
    ua.device.type === "mobile" || ua.device.type === "tablet"
      ? ua.device.type
      : "desktop";

  return {
    ip,
    userAgent,
    browser,
    os,
    deviceType,
    deviceLabel:
      browser && os
        ? `${browser} on ${os}`
        : (browser ?? os ?? "Unknown device"),
  };
}
