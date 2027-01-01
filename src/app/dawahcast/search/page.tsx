import type { Metadata } from "next";
import Link from "next/link";
import {
  searchAll,
  deriveFacets,
  type SearchSort,
  type Facet,
} from "@/features/search/server";
import { SearchControls } from "@/features/search/SearchControls";
import { SearchResultRow } from "@/features/search/SearchResultRow";
import { ROUTES } from "@/lib/routes";
import { PageHeaderRouter } from "@/features/dawahcast/components/PageHeaderRouter";

export const dynamic = "force-dynamic";

type Search = {
  query?: string;
  page?: string;
  sort?: string;
  lang?: string;
  rp?: string;
  cat?: string;
  album?: string;
};

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Search>;
}): Promise<Metadata> {
  const { query } = await searchParams;
  return {
    title: query ? `Search: ${query}` : "Search",
    description: `Search for ${query || "Islamic"} resources on Dawah Nigeria.`,
    alternates: { canonical: ROUTES.search },
    robots: { index: false },
  };
}

const FILTER_KEYS = ["lang", "rp", "cat", "album"] as const;
type FilterKey = (typeof FILTER_KEYS)[number];

/**
 * What the page offers before a query exists.
 *
 * The empty state used to be one centred line restating the placeholder, which
 * gave a visitor nothing to do and nothing to click. These are the sections the
 * sidebar already exposes, so nothing new is fetched and there is no new way
 * for this page to fail - it just stops being a dead end.
 */
const BROWSE_LINKS: ReadonlyArray<{ label: string; href: string }> = [
  { label: "Categories", href: ROUTES.categories },
  { label: "Lecturers", href: ROUTES.lecturers },
  { label: "Albums", href: ROUTES.recitations },
  { label: "Playlists", href: ROUTES.playlists },
  { label: "Trending", href: ROUTES.trending },
  { label: "New", href: ROUTES.new },
];

/** Seeded queries, not a live ranking: they run the real search rather than pretend to. */
const SUGGESTED_TOPICS = ["Aqeedah", "Tafsir", "Ramadan", "Fiqh", "Seerah", "Hadith"];

function parseSort(v: string | undefined): SearchSort {
  return v === "newest" || v === "oldest" ? v : "relevance";
}

function csvToList(v: string | undefined): string[] {
  return v ? v.split(",").filter(Boolean) : [];
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const sp = await searchParams;
  const query = (sp.query ?? "").trim();
  const sort = parseSort(sp.sort);
  const page = Math.max(1, Number(sp.page) || 1);

  const filters: Record<FilterKey, string[]> = {
    lang: csvToList(sp.lang),
    rp: csvToList(sp.rp),
    cat: csvToList(sp.cat),
    album: csvToList(sp.album),
  };
  const activeCount =
    filters.lang.length + filters.rp.length + filters.cat.length + filters.album.length;

  // Build a URL with one filter id toggled, always resetting to page 1.
  const hrefWithFilters = (next: Record<FilterKey, string[]>) => {
    const params = new URLSearchParams();
    if (query) params.set("query", query);
    if (sort !== "relevance") params.set("sort", sort);
    for (const key of FILTER_KEYS) {
      if (next[key].length) params.set(key, next[key].join(","));
    }
    return `${ROUTES.search}?${params.toString()}`;
  };

  const toggleHref = (key: FilterKey, id: string) => {
    const has = filters[key].includes(id);
    const nextList = has
      ? filters[key].filter((x) => x !== id)
      : [...filters[key], id];
    return hrefWithFilters({ ...filters, [key]: nextList });
  };

  const pageHref = (p: number) => {
    const params = new URLSearchParams();
    if (query) params.set("query", query);
    if (sort !== "relevance") params.set("sort", sort);
    for (const key of FILTER_KEYS) {
      if (filters[key].length) params.set(key, filters[key].join(","));
    }
    params.set("page", String(p));
    return `${ROUTES.search}?${params.toString()}`;
  };

  if (!query) {
    return (
      <div className="flex w-full flex-col px-[3%] pb-16 pt-8">
        <PageHeaderRouter title="Search" />
        {/* Below 600px PageHeaderRouter already renders "Search" as the bar title,
            and this repeated it directly underneath - two headings plus the submit
            button put the word on screen three times within the 242px above the
            input, on a 664px viewport. Same breakpoint as the router's own
            hroute-up:hidden, so exactly one of the two shows at any width. */}
        <h1 className="hidden text-2xl font-semibold text-foreground hroute-up:block">
          Search
        </h1>
        <div className="mt-4">
          <SearchControls initialQuery="" sort={sort} filters={filters} autoFocus />
        </div>

        <section className="mt-10">
          <h2 className="text-sm font-semibold text-foreground">Browse</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {BROWSE_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="inline-flex rounded-full border border-border px-4 py-2 text-sm text-foreground hover:border-primary hover:text-primary"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-8">
          <h2 className="text-sm font-semibold text-foreground">Popular topics</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {SUGGESTED_TOPICS.map((topic) => (
              <li key={topic}>
                <Link
                  href={`${ROUTES.search}?query=${encodeURIComponent(topic)}`}
                  className="inline-flex rounded-full bg-search px-4 py-2 text-sm text-muted-foreground hover:text-foreground"
                >
                  {topic}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    );
  }

  const { results, total, totalPages } = await searchAll({
    query,
    page,
    langId: filters.lang.join(",") || undefined,
    rpId: filters.rp.join(",") || undefined,
    catId: filters.cat.join(",") || undefined,
    albumId: filters.album.join(",") || undefined,
    sort,
  }).catch(() => ({ results: [], total: 0, totalPages: 0 }));

  const facets = deriveFacets(results);

  const facetLabel = (key: FilterKey, id: string): string | undefined => {
    const list: Facet[] =
      key === "lang" ? facets.lang : key === "rp" ? facets.rp : key === "cat" ? facets.cat : facets.alb;
    return list.find((f) => f.id === id)?.name;
  };

  return (
    <div className="flex w-full flex-col px-[3%] pb-16 pt-8">
      <PageHeaderRouter title="Search" />
      {/* Below 600px PageHeaderRouter already renders "Search" as the bar title,
          and this repeated it directly underneath - two headings plus the submit
          button put the word on screen three times within the 242px above the
          input, on a 664px viewport. Same breakpoint as the router's own
          hroute-up:hidden, so exactly one of the two shows at any width. */}
      <h1 className="hidden text-2xl font-semibold text-foreground hroute-up:block">
        Search
      </h1>

      <div className="mt-4">
        <SearchControls initialQuery={query} sort={sort} filters={filters} />
      </div>

      <p className="mt-4 text-lg text-foreground sm:text-xl">
        {activeCount > 0
          ? `Showing ${results.length} of ${total.toLocaleString()} results for '${query}'`
          : `${total.toLocaleString()} results for '${query}'`}
      </p>

      {/* Active filter chips */}
      {activeCount > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {FILTER_KEYS.flatMap((key) =>
            filters[key].map((id) => {
              const label = facetLabel(key, id) ?? id;
              return (
                <Link
                  key={`${key}-${id}`}
                  href={toggleHref(key, id)}
                  className="flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-sm text-foreground"
                >
                  <span className="max-w-[200px] truncate capitalize">{label}</span>
                  <span aria-hidden>×</span>
                  <span className="sr-only">Remove {label} filter</span>
                </Link>
              );
            }),
          )}
          {/* Not `text-primary`: that token is the CTA *fill* (brand lime),
              which is unreadable as text on the light theme's white ground. */}
          <Link
            href={hrefWithFilters({ lang: [], rp: [], cat: [], album: [] })}
            className="text-sm font-medium text-color-primary underline hover:text-foreground"
          >
            Clear all
          </Link>
        </div>
      )}

      {/* Mobile in-page facet chips (hidden on desktop where sidebar facets render) */}
      {(facets.lang.length > 0 || facets.rp.length > 0 || facets.cat.length > 0) && (
        <div className="mt-4 flex flex-col gap-2 tab-up:hidden">
          {facets.lang.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <span className="shrink-0 text-xs font-semibold text-color">Language:</span>
              {facets.lang.map((f) => {
                const on = filters.lang.includes(f.id);
                return (
                  <Link
                    key={`mob-lang-${f.id}`}
                    href={toggleHref("lang", f.id)}
                    className={[
                      "shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      on
                        ? "border-dncolor-500 bg-dncolor-500 font-semibold text-black"
                        : "border-border bg-muted/60 text-foreground hover:bg-muted",
                    ].join(" ")}
                  >
                    {f.name} ({f.count})
                  </Link>
                );
              })}
            </div>
          )}
          {facets.rp.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <span className="shrink-0 text-xs font-semibold text-color">Lecturer:</span>
              {facets.rp.slice(0, 8).map((f) => {
                const on = filters.rp.includes(f.id);
                return (
                  <Link
                    key={`mob-rp-${f.id}`}
                    href={toggleHref("rp", f.id)}
                    className={[
                      "shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      on
                        ? "border-dncolor-500 bg-dncolor-500 font-semibold text-black"
                        : "border-border bg-muted/60 text-foreground hover:bg-muted",
                    ].join(" ")}
                  >
                    {f.name} ({f.count})
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Results listing */}
      <div className="mt-4">
        <div>
          {results.length === 0 ? (
            <div className="flex h-[300px] items-center justify-center">
              <p className="text-2xl tracking-wide text-muted-foreground sm:text-3xl">
                No search results found
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-hidden rounded-lg border border-border">
                {results.map((item, idx) => (
                  <SearchResultRow
                    key={(item._id as { $oid?: string })?.$oid || `${item.id}-${idx}`}
                    item={item}
                    query={query}
                    position={idx + 1}
                    page={page}
                  />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-4">
                  {page > 1 ? (
                    <Link
                      href={pageHref(page - 1)}
                      className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground"
                    >
                      Previous
                    </Link>
                  ) : (
                    <span className="cursor-not-allowed rounded bg-muted px-4 py-2 text-sm text-muted-foreground">
                      Previous
                    </span>
                  )}
                  <span className="text-sm text-muted-foreground">
                    Page {page} of {totalPages}
                  </span>
                  {page < totalPages ? (
                    <Link
                      href={pageHref(page + 1)}
                      className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground"
                    >
                      Next
                    </Link>
                  ) : (
                    <span className="cursor-not-allowed rounded bg-muted px-4 py-2 text-sm text-muted-foreground">
                      Next
                    </span>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

