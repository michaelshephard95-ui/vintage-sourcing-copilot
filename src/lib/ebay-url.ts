const EBAY_HOST =
  /^(?:https?:\/\/)?(?:www\.)?ebay\.(?:com|co\.uk|de|fr|it|es|ca|com\.au)\//i;

/**
 * Extracts numeric listing id from common eBay item URLs.
 */
export function parseEbayItemId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  let url: URL;
  try {
    url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  if (!EBAY_HOST.test(url.href)) return null;

  const itm = url.pathname.match(/\/itm\/(?:[^/]*-)?(\d{6,})/i);
  if (itm?.[1]) return itm[1];

  const qp = url.searchParams.get("item") ?? url.searchParams.get("itemId");
  if (qp && /^\d{6,}$/.test(qp)) return qp;

  return null;
}
