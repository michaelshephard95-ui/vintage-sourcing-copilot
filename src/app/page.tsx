"use client";

import { useState } from "react";
import type { ListingAnalysis } from "@/lib/analyze-listing";
import type { NormalizedListing } from "@/lib/ebay-item";

type ApiOk = {
  listing: NormalizedListing;
  analysis: ListingAnalysis;
  meta?: { dataSource: "live" | "demo"; demoHint?: string };
};
type ApiErr = { error: string; hint?: string };

const verdictLabel: Record<ListingAnalysis["valueVerdict"], string> = {
  good_deal: "Good deal",
  fair: "Fair / market",
  overpriced: "Likely overpriced",
  uncertain: "Uncertain",
};

const verdictStyles: Record<ListingAnalysis["valueVerdict"], string> = {
  good_deal: "bg-emerald-100 text-emerald-900 ring-emerald-200",
  fair: "bg-amber-100 text-amber-950 ring-amber-200",
  overpriced: "bg-rose-100 text-rose-900 ring-rose-200",
  uncertain: "bg-stone-200 text-stone-800 ring-stone-300",
};

export default function Home() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ApiOk | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setHint(null);
    setResult(null);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = (await res.json()) as ApiOk & ApiErr;
      if (!res.ok) {
        setError(data.error ?? "Request failed");
        setHint("hint" in data && data.hint ? data.hint : null);
        return;
      }
      if ("analysis" in data && "listing" in data) {
        setResult({
          listing: data.listing,
          analysis: data.analysis,
          meta: "meta" in data ? data.meta : undefined,
        });
      }
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200 bg-[var(--card)]">
        <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-10 sm:px-6">
          <p className="text-xs font-medium uppercase tracking-widest text-[var(--accent)]">
            Vintage sourcing
          </p>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-stone-900 sm:text-4xl">
            Listing copilot
          </h1>
          <p className="max-w-2xl text-stone-600">
            Paste an eBay item link. We pull the listing, read the photos and
            description, and summarize quality, era, significance, and whether
            the price looks reasonable—without replacing your own judgment.
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
        <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex-1 text-sm font-medium text-stone-700">
            eBay listing URL
            <input
              type="url"
              name="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.ebay.com/itm/..."
              className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-stone-900 shadow-sm outline-none ring-0 transition focus:border-amber-600 focus:ring-2 focus:ring-amber-600/20"
            />
          </label>
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Analyzing…" : "Analyze"}
          </button>
        </form>

        {error && (
          <div
            className="mt-6 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
            role="alert"
          >
            <p className="font-medium">{error}</p>
            {hint && <p className="mt-2 text-rose-800/90">{hint}</p>}
          </div>
        )}

        {result && (
          <article className="mt-10 space-y-8">
            {result.meta?.dataSource === "demo" && result.meta.demoHint && (
              <div
                className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
                role="status"
              >
                <p className="font-medium">Demo mode</p>
                <p className="mt-1 text-amber-900/90">{result.meta.demoHint}</p>
              </div>
            )}

            <section className="rounded-2xl border border-stone-200 bg-[var(--card)] p-6 shadow-sm">
              <div className="flex flex-col gap-4 sm:flex-row sm:justify-between">
                <div>
                  <h2 className="font-serif text-xl font-semibold text-stone-900">
                    {result.listing.title}
                  </h2>
                  <p className="mt-1 text-sm text-stone-500">
                    {result.listing.priceDisplay}
                    {result.listing.condition ? ` · ${result.listing.condition}` : ""}
                  </p>
                  <a
                    href={result.listing.listingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-block text-sm font-medium text-amber-800 underline-offset-4 hover:underline"
                  >
                    Open on eBay
                  </a>
                </div>
                {result.listing.imageUrls[0] && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={result.listing.imageUrls[0]}
                    alt=""
                    className="h-36 w-36 shrink-0 rounded-lg border border-stone-200 object-cover"
                  />
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-stone-200 bg-[var(--card)] p-6 shadow-sm">
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${verdictStyles[result.analysis.valueVerdict]}`}
                >
                  {verdictLabel[result.analysis.valueVerdict]}
                </span>
                {result.analysis.suggestedMaxPrice && (
                  <span className="text-sm text-stone-600">
                    Suggested ceiling: {result.analysis.suggestedMaxPrice}
                  </span>
                )}
              </div>
              <p className="mt-4 text-stone-800 leading-relaxed">
                {result.analysis.summary}
              </p>
            </section>

            <div className="grid gap-6 sm:grid-cols-2">
              <section className="rounded-2xl border border-stone-200 bg-[var(--card)] p-6 shadow-sm">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Quality
                </h3>
                <p className="mt-2 text-stone-800 leading-relaxed">
                  {result.analysis.assessedQuality}
                </p>
              </section>
              <section className="rounded-2xl border border-stone-200 bg-[var(--card)] p-6 shadow-sm">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Era
                </h3>
                <p className="mt-2 text-stone-800 leading-relaxed">
                  {result.analysis.eraEstimate}
                </p>
              </section>
              <section className="rounded-2xl border border-stone-200 bg-[var(--card)] p-6 shadow-sm sm:col-span-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Historical / collectible note
                </h3>
                <p className="mt-2 text-stone-800 leading-relaxed">
                  {result.analysis.historicalSignificance}
                </p>
              </section>
              <section className="rounded-2xl border border-stone-200 bg-[var(--card)] p-6 shadow-sm sm:col-span-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Condition (from text + photos)
                </h3>
                <p className="mt-2 text-stone-800 leading-relaxed">
                  {result.analysis.conditionNotes}
                </p>
                <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Value rationale
                </h3>
                <p className="mt-2 text-stone-800 leading-relaxed">
                  {result.analysis.valueRationale}
                </p>
              </section>
            </div>

            {result.analysis.risksAndCaveats.length > 0 && (
              <section className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-6">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-900/80">
                  Risks & caveats
                </h3>
                <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-amber-950/90">
                  {result.analysis.risksAndCaveats.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </section>
            )}
          </article>
        )}
      </main>
    </div>
  );
}
