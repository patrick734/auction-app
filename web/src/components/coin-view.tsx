"use client";

import type { Address } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { IS_LIVE } from "@/config/site";
import { auction, useCoin, useNames } from "@/lib/coins";
import { explorerAddress } from "@/lib/chain";
import { short } from "@/lib/format";
import { useNow } from "@/lib/hooks";
import { useMarketPrice } from "@/lib/pool";
import { isOpen, toUnitInput, unitLabel } from "@/lib/sales";
import { ClaimBox } from "./claim-box";
import { CoinArt } from "./coin-art";
import { CreateSale, SaleList, useSales } from "./sale-boxes";
import { Stat } from "./ui";

/** A coin's auctions: buy from running ones, start one, and the creator's fees. */
export function CoinView({ coin }: { coin: Address }) {
  const { address } = useAccount();
  const now = useNow();
  const c = useCoin(coin);
  const market = useMarketPrice(coin);
  const ids = useReadContract({ ...auction, functionName: "salesForCoin", args: [coin], query: { enabled: IS_LIVE, refetchInterval: 15_000 } }).data as
    | readonly bigint[]
    | undefined;
  const { list, refetch } = useSales([...(ids ?? [])].reverse());
  const live = list.filter((s) => isOpen(s, now)).length;
  const official = list.filter((s) => s.official).length;
  const creatorName = useNames(c.creator ? [c.creator] : [])(c.creator ?? "");
  const mine = !!address && !!c.creator && address.toLowerCase() === c.creator.toLowerCase();
  return (
    <div className="space-y-4">
      <div className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-4">
          <CoinArt src={c.image} symbol={c.symbol} size={72} />
          <div className="min-w-0 flex-1">
            <span className="label">Auctions</span>
            <h1 className="mt-1 break-words text-[24px] font-semibold tracking-tight sm:text-[32px]">
              {c.name ?? "…"} <span className="text-gold">{c.symbol ? `$${c.symbol}` : ""}</span>
            </h1>
            {c.description && <p className="mt-1 line-clamp-2 text-[13.5px] leading-relaxed text-soft">{c.description}</p>}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Stat label="Auctions" accent="gold" value={String(ids?.length ?? 0)} sub={`${live} running · ${official} official`} />
          <Stat label="Market price" value={market ? toUnitInput(market) : "—"} sub={`HYPE per ${unitLabel()} on Montra`} />
          <Stat
            label="Creator"
            value={c.creator ? (creatorName ?? short(c.creator)) : c.loading ? "…" : "none"}
            sub={c.creator ? "earns half of each sale fee" : "this coin names no creator"}
          />
          <Stat
            label="Coin"
            accent="sea"
            value={short(coin)}
            sub={
              <a href={explorerAddress(coin)} target="_blank" rel="noreferrer" className="hover:text-sea">
                explorer ↗
              </a>
            }
          />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="panel p-4 sm:p-5">
          <span className="label block">Auctions of {c.symbol ? `$${c.symbol}` : "this coin"}</span>
          <div className="mt-3">
            <SaleList list={list} empty={!IS_LIVE ? "Auctions appear here once Auction is live." : "No auctions of this coin yet."} />
          </div>
        </div>
        <div className="space-y-4">
          <div className="panel p-4 sm:p-5">
            <CreateSale coin={coin} isCreator={mine} onDone={refetch} />
          </div>
          {c.creator && (
            <div className="panel p-4 sm:p-5">
              <span className="label">{mine ? "Your HYPE to collect (sales and creator fees)" : "The creator's HYPE to collect"}</span>
              <div className="mt-3">
                <ClaimBox creator={c.creator} mine={mine} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
