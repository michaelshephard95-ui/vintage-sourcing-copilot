import OpenAI from "openai";
import { z } from "zod";
import type { NormalizedListing } from "./ebay-item";

const analysisSchema = z.object({
  summary: z.string(),
  assessedQuality: z.string(),
  eraEstimate: z.string(),
  historicalSignificance: z.string(),
  conditionNotes: z.string(),
  valueVerdict: z.enum(["good_deal", "fair", "overpriced", "uncertain"]),
  valueRationale: z.string(),
  risksAndCaveats: z.array(z.string()),
  suggestedMaxPrice: z.string().optional(),
});

export type ListingAnalysis = z.infer<typeof analysisSchema>;

const MAX_IMAGE_BYTES = 4_000_000;

/**
 * Loads images on this server and returns data URLs. OpenAI often cannot fetch
 * remote URLs (hotlink blocks, Wikimedia, some CDNs); base64 avoids that.
 */
async function fetchImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(25_000),
      headers: {
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        "User-Agent": "VintageSourcingCopilot/1.0 (listing analysis)",
      },
    });
    if (!res.ok) return null;
    const rawType = res.headers.get("content-type")?.split(";")[0]?.trim();
    const buf = await res.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > MAX_IMAGE_BYTES) return null;
    const mime =
      rawType && rawType.startsWith("image/")
        ? rawType
        : "image/jpeg";
    const b64 = Buffer.from(buf).toString("base64");
    return `data:${mime};base64,${b64}`;
  } catch {
    return null;
  }
}

const SYSTEM = `You are an experienced vintage clothing and collectibles buyer helping a reseller decide whether to purchase an eBay listing.

You will receive listing metadata and may see one or more listing images. Use both text and visuals when images are present.

Rules:
- Be honest about uncertainty. If photos are poor or the item is generic, say so.
- Era dating should be a range or rough period unless evidence is strong; cite what you are inferring from (labels, silhouette, materials, graphics).
- Historical significance: note maker, subculture, design era, or "likely none beyond wearability" when appropriate.
- Value verdict must reflect the stated asking price vs. what similar pieces often trade for (ranges OK). You do not have live comps—use general market knowledge and flag low confidence.
- Output MUST be a single JSON object matching the provided schema keys exactly. No markdown, no code fences.`;

export async function analyzeListing(
  listing: NormalizedListing,
): Promise<ListingAnalysis> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing OPENAI_API_KEY");
  }

  const client = new OpenAI({ apiKey });

  const userText = [
    `Title: ${listing.title}`,
    `Asking price: ${listing.priceDisplay}`,
    listing.condition ? `Stated condition: ${listing.condition}` : null,
    listing.description ? `Description snippet: ${listing.description.slice(0, 4000)}` : null,
    `Listing URL: ${listing.listingUrl}`,
  ]
    .filter(Boolean)
    .join("\n");

  const imageUrls = listing.imageUrls.slice(0, 6);
  const dataUrls = (
    await Promise.all(imageUrls.map((u) => fetchImageAsDataUrl(u)))
  ).filter((u): u is string => Boolean(u));

  const imageContent = dataUrls.map((url) => ({
    type: "image_url" as const,
    image_url: { url, detail: "high" as const },
  }));

  const response = await client.chat.completions.create({
    model: "gpt-4o",
    max_tokens: 1200,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `${userText}\n\nReturn JSON with keys: summary (string), assessedQuality (string), eraEstimate (string), historicalSignificance (string), conditionNotes (string), valueVerdict (one of: good_deal, fair, overpriced, uncertain), valueRationale (string), risksAndCaveats (array of strings), suggestedMaxPrice (optional string, e.g. "USD 120" or omit).`,
          },
          ...imageContent,
        ],
      },
    ],
  });

  const raw = response.choices[0]?.message?.content;
  if (!raw) throw new Error("Empty model response");

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Model returned non-JSON");
  }

  const result = analysisSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error("Model JSON did not match expected schema");
  }
  return result.data;
}
