export type BiddingStatus = "OPEN" | "ENDED" | "ACCEPTED" | "CLOSED";

export type BidStatus =
  | "PENDING"
  | "ACCEPTED"
  | "REJECTED"
  | "OUTDATED"
  | "WITHDRAWN"
  | "EXPIRED";

export interface PageMeta {
  totalItems: number;
  itemCount: number;
  itemsPerPage: number;
  totalPages: number;
  currentPage: number;
}

export const DEFAULT_BID_MIN_INCREMENT = "1.00";

export interface BiddingSummary {
  adId: number;
  status: BiddingStatus;
  minPrice: string | null;
  minIncrement: string;
  expiresAt: string | null;
  decisionEndsAt: string | null;
  bidCount: number;
  highestAmount: string | null;
  minimumNextBid: string | null;
}

export interface BidResponse {
  id: number;
  adId: number;
  amount: string;
  status: BidStatus;
  address: string;
  message: string | null;
  createdAt: string;
}

export interface SellerBid {
  id: number;
  amount: string;
  status: BidStatus;
  message: string | null;
  buyer: {
    id: number;
    firstName: string;
    lastName: string;
  } | null;
  createdAt: string;
}

export interface PaginatedSellerBids {
  data: SellerBid[];
  meta: PageMeta;
}

export interface MyBid extends BidResponse {
  ad: {
    id: number;
    title: string;
    slug: string;
  };
  biddingStatus: BiddingStatus;
  isHighest: boolean;
}

export interface PaginatedMyBids {
  data: MyBid[];
  meta: PageMeta;
}

export interface AcceptBidResponse {
  bid: BidResponse;
  orderId: number;
}

export interface RejectBidResponse {
  id: number;
  adId: number;
  amount: string;
  status: BidStatus;
  biddingStatus: BiddingStatus;
}

/** Matches backend DECIMAL(12, 2): up to 10 integer digits and at most 2 decimals. */
export const MONEY_REGEX = /^\d{1,10}(\.\d{1,2})?$/;

export function isValidMoney(value: string): boolean {
  return MONEY_REGEX.test(value.trim());
}

export function toCents(value: string): bigint {
  const trimmed = value.trim();
  if (!MONEY_REGEX.test(trimmed)) {
    throw new RangeError(`Invalid money amount: ${value}`);
  }
  const [whole, frac = ""] = trimmed.split(".");
  return BigInt(whole) * 100n + BigInt(frac.padEnd(2, "0"));
}

export function compareMoney(a: string, b: string): -1 | 0 | 1 {
  const x = toCents(a);
  const y = toCents(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

/** Formats a DECIMAL(12, 2) string or number without floating-point rounding loss. */
export function formatLkr(amount: string | number): string {
  const raw = typeof amount === "number" ? amount.toFixed(2) : amount.trim();
  const [whole = "0", frac] = raw.split(".");
  const formattedWhole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const formattedFrac = (frac ?? "00").padEnd(2, "0").slice(0, 2);
  return `${formattedWhole}.${formattedFrac}`;
}

/** Generates a UUID v4 Idempotency-Key using crypto.randomUUID() (with getRandomValues fallback). */
export function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Converts an ISO timestamp into a local `YYYY-MM-DDTHH:mm` value for `<input type="datetime-local">`. */
export function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Formats a static date-time label (never a ticking countdown). */
export function formatStaticDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function biddingStatusLabel(
  status: BiddingStatus,
): "Open" | "Ended" | "Sold" | "Closed" {
  switch (status) {
    case "OPEN":
      return "Open";
    case "ENDED":
      return "Ended";
    case "ACCEPTED":
      return "Sold";
    case "CLOSED":
      return "Closed";
  }
}
