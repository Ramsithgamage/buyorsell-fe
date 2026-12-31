import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  ChevronRight,
  Search,
  Store,
  Truck,
  ShieldCheck,
  Wallet,
  Headphones,
  Zap,
  Gavel,
} from "lucide-react";
import { api } from "@/lib/api";
import { type BiddingSummary, formatLkr } from "@/lib/bidding";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { PromotionalCarousel } from "@/components/promotional-carousel";
import { AdDetailsModal } from "@/components/ad-details-modal";
import hero from "@/assets/hero.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Buy Or Sell — Online Shopping Marketplace in Sri Lanka" },
      {
        name: "description",
        content:
          "Shop flash deals, browse every category and discover thousands of items from trusted sellers on Buy Or Sell marketplace.",
      },
      { property: "og:title", content: "Buy Or Sell — Online Shopping Marketplace" },
      {
        property: "og:description",
        content: "Flash deals, categories and thousands of listings from trusted sellers.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

type Category = { id: number; name: string; slug: string; icon: string | null };
type Listing = {
  id: number;
  title: string;
  price: number | null;
  images: string[];
  isSold?: boolean;
};

type BiddingListing = Listing & {
  biddingSummary?: BiddingSummary | null;
};

function useCountdown(seconds: number) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const t = setInterval(() => setLeft((v) => (v <= 0 ? seconds : v - 1)), 1000);
    return () => clearInterval(t);
  }, [seconds]);
  const h = String(Math.floor(left / 3600)).padStart(2, "0");
  const m = String(Math.floor((left % 3600) / 60)).padStart(2, "0");
  const s = String(left % 60).padStart(2, "0");
  return [h, m, s];
}

function Price({ value, isSold }: { value: number | null; isSold?: boolean }) {
  if (value == null) {
    return (
      <div className="mt-1">
        {isSold ? (
          <Badge className="bg-emerald-600 text-white hover:bg-emerald-600 text-xs">
            Sold
          </Badge>
        ) : (
          <Badge
            variant="outline"
            className="border-brand/30 bg-brand/10 text-brand text-xs"
          >
            Open for bids
          </Badge>
        )}
      </div>
    );
  }
  return (
    <div className="mt-1 flex items-center gap-2 flex-wrap">
      <span className="font-semibold text-brand">
        LKR {Number(value).toLocaleString()}
      </span>
      {isSold && (
        <Badge className="bg-emerald-600 text-white hover:bg-emerald-600 text-xs">
          Sold
        </Badge>
      )}
    </div>
  );
}

function ProductCard({ l }: { l: Listing }) {
  return (
    <Link
      to="/browse"
      search={{ q: l.title, category: "", sub: "" }}
      className="group overflow-hidden rounded-lg border bg-card transition hover:shadow-lg"
    >
      <div className="aspect-square overflow-hidden bg-muted">
        {l.images && l.images.length > 0 ? (
          <img
            src={l.images[0]}
            alt={l.title}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="grid h-full w-full place-items-center text-muted-foreground">
            <Store className="h-8 w-8" />
          </div>
        )}
      </div>
      <div className="p-3">
        <div className="line-clamp-2 min-h-10 text-sm">{l.title}</div>
        <Price value={l.price} isSold={l.isSold} />
      </div>
    </Link>
  );
}

function BiddingCard({
  l,
  onSelect,
}: {
  l: BiddingListing;
  onSelect: (id: number) => void;
}) {
  const summary = l.biddingSummary;
  return (
    <button
      type="button"
      onClick={() => onSelect(l.id)}
      className="group flex flex-col overflow-hidden rounded-lg border bg-card text-left transition hover:border-brand hover:shadow-lg cursor-pointer"
    >
      <div className="relative aspect-square w-full overflow-hidden bg-muted">
        <Badge className="absolute left-2 top-2 z-10 gap-1 bg-brand text-brand-foreground hover:bg-brand text-[11px] px-2 py-0.5">
          <Gavel className="h-3 w-3" />
          Bidding
        </Badge>
        {l.images && l.images.length > 0 ? (
          <img
            src={l.images[0]}
            alt={l.title}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="grid h-full w-full place-items-center text-muted-foreground">
            <Store className="h-8 w-8" />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <div className="line-clamp-2 min-h-10 text-sm">{l.title}</div>
        <div className="mt-1 space-y-0.5">
          {summary?.highestAmount ? (
            <>
              <div className="text-[11px] text-muted-foreground">
                Highest bid ({summary.bidCount})
              </div>
              <div className="font-semibold text-brand tabular-nums text-sm">
                LKR {formatLkr(summary.highestAmount)}
              </div>
            </>
          ) : summary?.minPrice ? (
            <>
              <div className="text-[11px] text-muted-foreground">
                Min bid
              </div>
              <div className="font-semibold text-brand tabular-nums text-sm">
                LKR {formatLkr(summary.minPrice)}
              </div>
            </>
          ) : l.price != null ? (
            <>
              <div className="text-[11px] text-muted-foreground">
                Listed price
              </div>
              <div className="font-semibold text-brand tabular-nums text-sm">
                LKR {Number(l.price).toLocaleString()}
              </div>
            </>
          ) : (
            <div className="pt-1">
              <Badge
                variant="outline"
                className="border-brand/30 bg-brand/10 text-brand text-xs"
              >
                Open for bids
              </Badge>
            </div>
          )}
        </div>
      </div>
    </button>
  );
}

function Landing() {
  const navigate = useNavigate();
  const [h, m, s] = useCountdown(6 * 3600 + 42 * 60);
  const [selectedAdId, setSelectedAdId] = useState<number | null>(null);

  const { data: categories } = useQuery({
    queryKey: ["home-categories"],
    queryFn: async () => {
      const data = await api("/categories");
      return (data ?? []) as Category[];
    },
  });

  const { data: listings } = useQuery({
    queryKey: ["home-listings", "non-bidding"],
    queryFn: async () => {
      const data = await api("/advertisements?biddingEnabled=false&limit=24&page=1");
      return (data?.data ?? []) as Listing[];
    },
  });

  const { data: biddingListings } = useQuery({
    queryKey: ["home-listings", "bidding"],
    queryFn: async () => {
      const data = await api("/advertisements/bidding?limit=6&page=1");
      return (data?.data ?? []) as BiddingListing[];
    },
  });

  const flash = (listings ?? []).slice(0, 6);
  const forYou = (listings ?? []).slice(0, 18);
  const openBids = biddingListings ?? [];

  return (
    <div className="min-h-screen bg-secondary/30">
      <SiteHeader />

      {/* Search band */}
      <div className="bg-brand text-brand-foreground">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
          <form
            className="flex flex-1 gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const q = (new FormData(e.currentTarget).get("q") as string | null) ?? "";
              navigate({ to: "/browse", search: { q: q.trim(), category: "", sub: "" } });
            }}
          >
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                name="q"
                placeholder="Search in Buy Or Sell…"
                className="h-11 border-0 bg-card pl-9 text-foreground"
              />
            </div>
            <Button type="submit" className="h-11 bg-brand-glow px-6 text-brand hover:opacity-90">
              Search
            </Button>
          </form>
          <Link to="/auth" className="hidden shrink-0 md:block">
            <Button
              variant="outline"
              className="h-11 border-white/30 bg-transparent hover:bg-white/10"
            >
              Become a seller
            </Button>
          </Link>
        </div>
      </div>

      {/* Category rail + banner */}
      <section className="mx-auto max-w-7xl px-4 py-4">
        <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
          <aside className="hidden rounded-lg border bg-card p-2 lg:block">
            {(categories ?? []).map((c) => (
              <Link
                key={c.id}
                to="/browse"
                search={{ q: "", category: c.slug, sub: "" }}
                className="flex items-center justify-between rounded-md px-3 py-2 text-sm hover:bg-accent"
              >
                {c.name}
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            ))}
          </aside>

          <div className="grid gap-4 md:grid-cols-[1fr_260px]">
            <div className="relative overflow-hidden rounded-lg border">
              <img
                src={hero}
                alt="Buy Or Sell marketplace deals"
                className="h-64 w-full object-cover md:h-80"
              />
              <div className="absolute inset-0 bg-hero-radial opacity-85" />
              <div className="absolute inset-0 flex flex-col justify-center p-6 text-brand-foreground md:p-10">
                <Badge className="w-fit bg-brand-glow text-brand">Mega Deals</Badge>
                <h1 className="mt-3 max-w-md text-3xl font-semibold leading-tight md:text-4xl">
                  Everything you need, from every seller
                </h1>
                <p className="mt-2 max-w-md text-sm text-white/80">
                  Thousands of listings across electronics, fashion, vehicles and more.
                </p>
                <Link to="/browse" search={{ q: "", category: "", sub: "" }} className="mt-5">
                  <Button className="bg-brand-glow text-brand hover:opacity-90">Shop now</Button>
                </Link>
              </div>
            </div>
            <div className="grid gap-4">
              {[
                { t: "Free to list", d: "Sell in minutes", i: Store },
                { t: "Rated sellers", d: "Real buyer reviews", i: ShieldCheck },
              ].map((b) => (
                <div
                  key={b.t}
                  className="flex flex-col justify-center rounded-lg border bg-card p-5"
                >
                  <b.i className="h-6 w-6 text-brand" />
                  <div className="mt-2 font-semibold">{b.t}</div>
                  <div className="text-sm text-muted-foreground">{b.d}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Service strip */}
      <section className="mx-auto max-w-7xl px-4">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border md:grid-cols-4">
          {[
            { i: Truck, t: "Islandwide delivery" },
            { i: Wallet, t: "Cash on delivery" },
            { i: ShieldCheck, t: "Buyer protection" },
            { i: Headphones, t: "Help centre" },
          ].map((x) => (
            <div key={x.t} className="flex items-center gap-2 bg-card px-4 py-4 text-sm">
              <x.i className="h-5 w-5 shrink-0 text-brand" />
              <span className="min-w-0 truncate">{x.t}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Flash sale */}
      <section className="mx-auto max-w-7xl px-4 py-6">
        <div className="rounded-lg border bg-card p-4">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:flex sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <h2 className="flex items-center gap-2 truncate text-xl font-semibold">
                <Zap className="h-5 w-5 shrink-0 text-brand" /> Flash Sale
              </h2>
              <div className="hidden items-center gap-1 text-sm sm:flex">
                {[h, m, s].map((v, i) => (
                  <span
                    key={i}
                    className="rounded bg-brand px-2 py-1 font-mono text-brand-foreground"
                  >
                    {v}
                  </span>
                ))}
              </div>
            </div>
            <Link
              to="/browse"
              search={{ q: "", category: "", sub: "" }}
              className="shrink-0 text-sm text-brand hover:underline"
            >
              Shop all →
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {flash.map((l) => (
              <ProductCard key={l.id} l={l} />
            ))}
          </div>
        </div>
      </section>

      {/* Promotional Advertisement */}
      <section className="mx-auto max-w-7xl px-4 pb-6">
        <PromotionalCarousel />
      </section>

      {/* Open for Bidding */}
      <section id="open-bidding-section" className="mx-auto max-w-7xl px-4 pb-6">
        <div className="rounded-lg border bg-card p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-xl font-semibold">
                <Gavel className="h-5 w-5 shrink-0 text-brand" />
                Open for Bidding
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Place your bid on live auction listings from sellers.
              </p>
            </div>
            <Link
              to="/browse"
              search={{ q: "", category: "", sub: "", bidding: true }}
              className="shrink-0 text-sm text-brand hover:underline"
            >
              View all →
            </Link>
          </div>

          {openBids.length > 0 ? (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {openBids.map((l) => (
                <BiddingCard key={l.id} l={l} onSelect={setSelectedAdId} />
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
              No open bidding listings right now.
            </div>
          )}
        </div>
      </section>

      {/* Just for you */}
      <section className="mx-auto max-w-7xl px-4 pb-12">
        <h2 className="mb-4 border-b-2 border-brand pb-2 text-xl font-semibold text-brand">
          Just For You
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {forYou.map((l) => (
            <ProductCard key={l.id} l={l} />
          ))}
        </div>
        <div className="mt-6 text-center">
          <Link to="/browse" search={{ q: "", category: "", sub: "", bidding: false }}>
            <Button variant="outline">Load more listings</Button>
          </Link>
        </div>
      </section>

      <AdDetailsModal id={selectedAdId} onClose={() => setSelectedAdId(null)} />

      <footer className="border-t bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-4 px-4 py-10 text-sm text-muted-foreground">
          <span>© {new Date().getFullYear()} Buy Or Sell Marketplace</span>
          <div className="flex gap-4">
            <Link
              to="/browse"
              search={{ q: "", category: "", sub: "" }}
              className="hover:text-foreground"
            >
              Browse
            </Link>
            <Link to="/auth" className="hover:text-foreground">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
