import { formatEther, parseEther, type Address } from "viem";
import { SITE } from "@/config/site";

export type SaleInfo = {
  id: bigint;
  coin: Address;
  seller: Address;
  official: boolean;
  closed: boolean;
  startsAt: number;
  endsAt: number;
  startPrice: bigint;
  floorPrice: bigint;
  deposited: bigint;
  left: bigint;
  sold: bigint;
  raised: bigint;
  buys: number;
};

export const toSale = (id: bigint, x: unknown): SaleInfo => {
  const s = x as Record<string, unknown>;
  return {
    id,
    coin: s.coin as Address,
    seller: s.seller as Address,
    official: Boolean(s.official),
    closed: Boolean(s.closed),
    startsAt: Number(s.startsAt),
    endsAt: Number(s.endsAt),
    startPrice: s.startPrice as bigint,
    floorPrice: s.floorPrice as bigint,
    deposited: s.deposited as bigint,
    left: s.left as bigint,
    sold: s.sold as bigint,
    raised: s.raised as bigint,
    buys: Number(s.buys),
  };
};

const UNIT = 10n ** 18n;

/** The price at `now` (seconds), exactly as the contract computes it: HYPE wei per whole token. */
export function priceAt(s: SaleInfo, now: number): bigint {
  if (now >= s.endsAt) return s.floorPrice;
  const elapsed = BigInt(Math.max(0, now - s.startsAt));
  const span = BigInt(s.endsAt - s.startsAt);
  return s.startPrice - ((s.startPrice - s.floorPrice) * elapsed) / span;
}

/** What `amount` tokens cost at `price`, rounded up like the contract. */
export const costOf = (amount: bigint, price: bigint) => (amount * price + UNIT - 1n) / UNIT;

export const isOpen = (s: SaleInfo, now: number) => !s.closed && s.left > 0n && now < s.endsAt;

/** A per-token price (HYPE wei) shown per SITE.priceUnit tokens, e.g. "0.125". */
export function perUnit(price: bigint): string {
  const v = Number(formatEther(price * BigInt(SITE.priceUnit)));
  return v.toLocaleString("en-US", { maximumSignificantDigits: 4 });
}

/** Parses a price typed per SITE.priceUnit tokens into HYPE wei per whole token (0 if invalid). */
export function fromUnit(v: string): bigint {
  try {
    return v ? parseEther(v) / BigInt(SITE.priceUnit) : 0n;
  } catch {
    return 0n;
  }
}

/** A per-token HYPE price (a float) as the string a price input takes, per SITE.priceUnit tokens. */
export const toUnitInput = (hypePerToken: number) => String(Number((hypePerToken * SITE.priceUnit).toPrecision(4)));

export const unitLabel = () => (SITE.priceUnit >= 1_000_000 ? `${SITE.priceUnit / 1_000_000}M` : SITE.priceUnit >= 1000 ? `${SITE.priceUnit / 1000}K` : String(SITE.priceUnit));

/** "3d 4h", "5h 10m", "12m". */
export function span(seconds: number) {
  const s = Math.max(0, seconds);
  if (s >= 86_400) return `${Math.floor(s / 86_400)}d ${Math.floor((s % 86_400) / 3600)}h`;
  if (s >= 3600) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  return `${Math.ceil(s / 60)}m`;
}
