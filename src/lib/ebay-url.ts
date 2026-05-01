/**
 * True for typical eBay storefront / listing hostnames (www, m., stores., etc.).
 */
function isEbayHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === "ebay.com") return true;
  // www.ebay.com, m.ebay.com, stores.ebay.com, etc.
  if (h.endsWith(".ebay.com")) return true;
  // Common regional sites
  return /\.ebay\.(co\.uk|de|fr|it|es|ca|com\.au|at|ch|ie|pl|be|nl|jp|in|com\.hk)$/i.test(
    h,
  );
}

/**
 * Extracts numeric listing id from common eBay item URLs.
 */
export function parseEbayItemId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // If user pasted extra text, try the first http(s) URL in the string
  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    const embedded = candidate.match(/https?:\/\/[^\s<>]+/i);
    if (embedded) candidate = embedded[0];
    else candidate = `https://${candidate}`;
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }

  if (!isEbayHostname(url.hostname)) return null;

  // /itm/123456789012 or /itm/Slug-With-Words-/123456789012
  const itmMatch = url.pathname.match(/\/itm\/(.+)/i);
  if (itmMatch) {
    const afterItm = itmMatch[1];
    const numbers = afterItm.match(/\d{5,}/g);
    if (numbers?.length) {
      return numbers[numbers.length - 1];
    }
  }

  for (const key of ["item", "itemId", "item_id"]) {
    const qp = url.searchParams.get(key);
    if (qp && /^\d{5,}$/.test(qp)) return qp;
  }

  return null;
}
