function parsePublicDeliveryOrigin(configuredAppUrl?: string): URL | null {
  const baseUrl = configuredAppUrl?.trim();
  if (!baseUrl) return null;

  try {
    const url = new URL(baseUrl);
    if (url.protocol !== "https:") return null;
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "::1") {
      return null;
    }
    if (
      url.hostname === "lovable.app" ||
      url.hostname.endsWith(".lovable.app") ||
      url.hostname === "lovableproject.com" ||
      url.hostname.endsWith(".lovableproject.com")
    ) {
      return null;
    }
    if (url.pathname !== "/" || url.search || url.hash) return null;

    return url;
  } catch {
    return null;
  }
}

export function isValidPublicDeliveryOrigin(configuredAppUrl?: string): boolean {
  return parsePublicDeliveryOrigin(configuredAppUrl) !== null;
}

export function createPublicDeliveryUrl(token: string, configuredAppUrl?: string): string | null {
  const url = parsePublicDeliveryOrigin(configuredAppUrl);
  if (!url) return null;

  url.pathname = `/delivery/${encodeURIComponent(token)}`;
  url.search = "";
  url.hash = "";
  return url.toString();
}
