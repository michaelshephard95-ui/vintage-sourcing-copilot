import { z } from "zod";

const priceSchema = z.object({
  value: z.string().optional(),
  currency: z.string().optional(),
});

const imageSchema = z.object({
  imageUrl: z.string().optional(),
});

const itemSchema = z.object({
  itemId: z.string().optional(),
  title: z.string().optional(),
  price: priceSchema.optional(),
  image: imageSchema.optional(),
  additionalImages: z.array(imageSchema).optional(),
  condition: z.string().optional(),
  conditionId: z.string().optional(),
  shortDescription: z.string().optional(),
  description: z.string().optional(),
  itemWebUrl: z.string().optional(),
});

export type NormalizedListing = {
  itemId: string;
  title: string;
  priceDisplay: string;
  condition: string | null;
  description: string | null;
  imageUrls: string[];
  listingUrl: string;
};

function normalizeItemIdForBrowse(numericId: string): string {
  return encodeURIComponent(`v1|${numericId}|0`);
}

let tokenCache: { token: string; expiresAt: number } | null = null;

async function getApplicationToken(): Promise<string> {
  const clientId = process.env.EBAY_CLIENT_ID;
  const clientSecret = process.env.EBAY_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("Missing EBAY_CLIENT_ID or EBAY_CLIENT_SECRET");
  }

  const now = Date.now();
  if (tokenCache && tokenCache.expiresAt > now + 60_000) {
    return tokenCache.token;
  }

  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    scope: "https://api.ebay.com/oauth/api_scope",
  });

  const res = await fetch("https://api.ebay.com/identity/v1/oauth2/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${basic}`,
    },
    body: body.toString(),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`eBay OAuth failed: ${res.status} ${text}`);
  }

  const data = (await res.json()) as { access_token: string; expires_in: number };
  tokenCache = {
    token: data.access_token,
    expiresAt: now + (data.expires_in ?? 3600) * 1000,
  };
  return data.access_token;
}

async function fetchItemByPath(
  token: string,
  pathSegment: string,
): Promise<Response> {
  return fetch(`https://api.ebay.com/buy/browse/v1/item/${pathSegment}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-EBAY-C-MARKETPLACE-ID": "EBAY_US",
      "Content-Type": "application/json",
    },
    next: { revalidate: 0 },
  });
}

export async function fetchEbayListing(numericItemId: string): Promise<NormalizedListing> {
  const token = await getApplicationToken();

  const attempts = [
    encodeURIComponent(numericItemId),
    normalizeItemIdForBrowse(numericItemId),
  ];

  let lastText = "";
  for (const segment of attempts) {
    const res = await fetchItemByPath(token, segment);
    if (res.ok) {
      return normalizeParsedItem(await res.json(), numericItemId);
    }
    lastText = await res.text();
  }

  throw new Error(`eBay item lookup failed: ${lastText}`);
}

function normalizeParsedItem(raw: unknown, fallbackId: string): NormalizedListing {
  const parsed = itemSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error("Unexpected eBay response shape");
  }
  const item = parsed.data;
  const main = item.image?.imageUrl;
  const extras = (item.additionalImages ?? [])
    .map((i) => i.imageUrl)
    .filter((u): u is string => Boolean(u));
  const imageUrls = [main, ...extras].filter((u): u is string => Boolean(u)).slice(0, 8);

  const priceValue = item.price?.value;
  const currency = item.price?.currency ?? "USD";
  const priceDisplay =
    priceValue != null && priceValue !== ""
      ? `${currency} ${priceValue}`
      : "Price not shown";

  const title = item.title?.trim() || "Untitled listing";
  const listingUrl = item.itemWebUrl ?? `https://www.ebay.com/itm/${fallbackId}`;

  return {
    itemId: item.itemId ?? fallbackId,
    title,
    priceDisplay,
    condition: item.condition ?? item.conditionId ?? null,
    description: item.shortDescription ?? item.description ?? null,
    imageUrls,
    listingUrl,
  };
}

export function isEbayConfigured(): boolean {
  const id = process.env.EBAY_CLIENT_ID?.trim();
  const secret = process.env.EBAY_CLIENT_SECRET?.trim();
  return Boolean(id && secret);
}

export function getMockListing(numericItemId: string): NormalizedListing {
  return {
    itemId: numericItemId,
    title: "Vintage 1970s Wool Varsity Jacket (demo listing)",
    priceDisplay: "USD 189.00",
    condition: "Pre-owned - Good",
    description: `Sample text for item id ${numericItemId}. The AI still runs on this demo title, price, and photo so you can test the app. Add EBAY_CLIENT_ID and EBAY_CLIENT_SECRET to .env.local to analyze real listings.`,
    imageUrls: [
      "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Varsity_jacket.JPG/440px-Varsity_jacket.JPG",
    ],
    listingUrl: `https://www.ebay.com/itm/${numericItemId}`,
  };
}
