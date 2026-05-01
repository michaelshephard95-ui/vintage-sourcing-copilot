import { NextResponse } from "next/server";
import { z } from "zod";
import { analyzeListing } from "@/lib/analyze-listing";
import {
  fetchEbayListing,
  getMockListing,
  isEbayConfigured,
} from "@/lib/ebay-item";
import { parseEbayItemId } from "@/lib/ebay-url";

const bodySchema = z.object({
  url: z.string().min(8).max(2048),
});

export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Expected { url: string }" }, { status: 400 });
  }

  const itemId = parseEbayItemId(parsed.data.url);
  if (!itemId) {
    return NextResponse.json(
      { error: "Could not parse an eBay item id from that URL." },
      { status: 422 },
    );
  }

  const mockFromEnv = process.env.EBAY_USE_MOCK === "1";
  const useDemoListing = mockFromEnv || !isEbayConfigured();

  let listing;
  let dataSource: "live" | "demo" = "demo";
  let demoHint: string | undefined;

  try {
    if (useDemoListing) {
      listing = getMockListing(itemId);
      dataSource = "demo";
      demoHint = mockFromEnv
        ? "EBAY_USE_MOCK=1 is set. Using a fixed sample listing."
        : "eBay API keys are not set in .env.local. Using a sample listing. Add EBAY_CLIENT_ID and EBAY_CLIENT_SECRET for real data.";
    } else {
      listing = await fetchEbayListing(itemId);
      dataSource = "live";
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : "eBay request failed";
    return NextResponse.json(
      {
        error: message,
        hint: "Check EBAY_CLIENT_ID and EBAY_CLIENT_SECRET, or remove them to use demo mode automatically.",
      },
      { status: 502 },
    );
  }

  try {
    const analysis = await analyzeListing(listing);
    return NextResponse.json({
      listing,
      analysis,
      meta: { dataSource, ...(demoHint ? { demoHint } : {}) },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Analysis failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
