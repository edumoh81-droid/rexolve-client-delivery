export function createPublicDeliveryUrl(token: string, configuredAppUrl?: string): string | null {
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

    url.pathname = `/delivery/${encodeURIComponent(token)}`;
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}
