"use client";

import type { Address } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { IS_LIVE, SITE } from "@/config/site";
import { auction, lastIds } from "@/lib/coins";
import { ClaimBox } from "./claim-box";
import { SaleList, useSales } from "./sale-boxes";
import { Section } from "./ui";

/** The newest auctions, across every coin. */
export function LatestSales({ index }: { index: string }) {
  const count = useReadContract({ ...auction, functionName: "saleCount", query: { enabled: IS_LIVE, refetchInterval: 15_000 } }).data as bigint | undefined;
  const { list, isLoading } = useSales(lastIds(count, SITE.salesShown));
  return (
    <Section id="auctions" index={index} title="Latest auctions" right={<span className="num text-[11.5px] text-muted">{String(count ?? 0n)} in all</span>}>
      <SaleList list={list} showCoin empty={!IS_LIVE ? "Auctions appear here once Auction is live." : isLoading ? "Loading…" : "No auctions yet. Open a coin to start one."} />
    </Section>
  );
}

/** The connected wallet's auctions and buys, and the HYPE it can collect. */
export function Mine({ index }: { index: string }) {
  const { address } = useAccount();
  const q = { enabled: IS_LIVE && !!address, refetchInterval: 15_000 };
  const sold = (useReadContract({ ...auction, functionName: "salesBy", args: [address as Address], query: q }).data as readonly bigint[] | undefined) ?? [];
  const bought = (useReadContract({ ...auction, functionName: "boughtIn", args: [address as Address], query: q }).data as readonly bigint[] | undefined) ?? [];
  const ids = [...new Set([...sold, ...bought].map(String))].map(BigInt).sort((a, b) => (b > a ? 1 : -1));
  const { list } = useSales(ids);
  return (
    <Section id="mine" index={index} title="Mine">
      {!address ? (
        <p className="text-[13px] text-muted">Connect your wallet to see your auctions and buys, and collect your HYPE.</p>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div>
            <span className="label block">Auctions I started or bought from</span>
            <div className="mt-2">
              <SaleList list={list} showCoin empty="None yet. Open a coin to start or buy from an auction." />
            </div>
          </div>
          <div>
            <span className="label">My HYPE to collect: sales, and fees on coins I launched</span>
            <div className="mt-3">
              <ClaimBox creator={address} mine />
            </div>
          </div>
        </div>
      )}
    </Section>
  );
}
