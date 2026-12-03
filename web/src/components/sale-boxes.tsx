"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { formatEther, formatUnits, parseUnits, type Address } from "viem";
import { useAccount, useBalance, usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { erc20Abi } from "@/lib/abis";
import { auction, useCoin, useNames, useTickers } from "@/lib/coins";
import { explorerTx } from "@/lib/chain";
import { amount as fmt, short } from "@/lib/format";
import { confirmed, explain, useNow, useReadyWallet } from "@/lib/hooks";
import { useMarketPrice } from "@/lib/pool";
import { costOf, fromUnit, isOpen, perUnit, priceAt, span, toSale, toUnitInput, unitLabel, type SaleInfo } from "@/lib/sales";

type Msg = { text: string; tx?: string } | null;
const chip = (on: boolean) => `chip ${on ? "border-gold/60 text-gold" : "text-muted"}`;
/** Seconds the buy price is taken from in the past, so a browser clock a little ahead of the chain never underpays. */
const CLOCK_MARGIN = 30;

/** Runs a write: wallet checks, confirmation, a message, and a refresh. */
export function useSend() {
  const qc = useQueryClient();
  const pc = usePublicClient({ chainId: ELYSIUM.id });
  const { ensure } = useReadyWallet();
  const { writeContractAsync } = useWriteContract();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const run = async (steps: (w: typeof writeContractAsync, wait: (h: `0x${string}`) => Promise<unknown>, step: (s: string) => void) => Promise<`0x${string}`>, done: string) => {
    setMsg(null);
    try {
      setBusy("Preparing…");
      await ensure();
      setBusy("Confirm in your wallet…");
      const hash = await steps(writeContractAsync, (h) => confirmed(pc!, h), setBusy);
      setBusy("Confirming…");
      await confirmed(pc!, hash);
      setMsg({ text: done, tx: hash });
      await qc.invalidateQueries();
      return true;
    } catch (e) {
      setMsg({ text: explain(e) });
      return false;
    } finally {
      setBusy(null);
    }
  };
  return { busy, msg, setMsg, run };
}

export function Note({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <p className="num text-[12px] text-soft">
      {msg.text}{" "}
      {msg.tx && (
        <a href={explorerTx(msg.tx)} target="_blank" rel="noreferrer" className="text-sea hover:underline">
          tx ↗
        </a>
      )}
    </p>
  );
}

const parse = (v: string, decimals: number) => {
  try {
    return v ? parseUnits(v, decimals) : 0n;
  } catch {
    return 0n;
  }
};

/** Price vs the Montra market: "12% below market" / "5% above market". */
function vsMarket(price: bigint, market: number | null) {
  if (!market) return null;
  const p = Number(formatEther(price));
  const d = (p / market - 1) * 100;
  if (Math.abs(d) < 0.5) return { text: "at market", below: false };
  return { text: `${Math.abs(d).toFixed(d > -10 && d < 10 ? 1 : 0)}% ${d < 0 ? "below" : "above"} market`, below: d < 0 };
}

/** Reads auctions by id. */
export function useSales(ids: readonly bigint[]) {
  const q = useReadContract({ ...auction, functionName: "getSales", args: [ids as bigint[]], query: { enabled: IS_LIVE && ids.length > 0, refetchInterval: 10_000 } });
  return { list: ((q.data as unknown[] | undefined) ?? []).map((x, i) => toSale(ids[i], x)), refetch: q.refetch, isLoading: q.isLoading && ids.length > 0 };
}

/** Start an auction: how many tokens, a start price and a floor (picked relative to the market), and how long. */
export function CreateSale({ coin, isCreator, onDone }: { coin: Address; isCreator: boolean; onDone?: () => unknown }) {
  const { address } = useAccount();
  const pc = usePublicClient({ chainId: ELYSIUM.id });
  const c = useCoin(coin);
  const dec = c.decimals ?? 18;
  const sym = c.symbol ? `$${c.symbol}` : "tokens";
  const market = useMarketPrice(coin);
  const [v, setV] = useState("");
  const [start, setStart] = useState("");
  const [floor, setFloor] = useState("");
  const [hours, setHours] = useState<number>(SITE.durationsHours[2]);
  const { busy, msg, run } = useSend();
  const held = useReadContract({
    address: coin,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: [address!],
    chainId: ELYSIUM.id,
    query: { enabled: !!address, refetchInterval: 10_000 },
  }).data as bigint | undefined;
  const amount = parse(v, dec);
  const sp = fromUnit(start);
  const fp = fromUnit(floor);
  const valid = amount > 0n && (held == null || amount <= held) && fp > 0n && sp >= fp;
  const unit = unitLabel();
  return (
    <div className="space-y-3">
      <span className="label block">Auction {sym}</span>
      <div>
        <div className="flex gap-2">
          <input
            value={v}
            onChange={(e) => setV(e.target.value.replace(/[^0-9.]/g, ""))}
            inputMode="decimal"
            aria-label="sale amount"
            placeholder={held != null ? `you hold ${fmt(held, dec)}` : "how many tokens"}
            className="num h-11 min-w-0 flex-1 border border-line bg-panel-2 px-3 text-[14px] outline-none focus:border-gold/60"
          />
          <button onClick={() => setV(held != null ? formatUnits(held, dec) : "")} className="btn h-11 px-3 text-[10.5px]">
            All
          </button>
        </div>
      </div>
      <p className="num text-[11.5px] text-muted">
        Market on Montra: {market ? `${toUnitInput(market)} HYPE per ${unit}` : "no pool price"} · prices below are HYPE per {unit} {sym}
      </p>
      {(
        [
          ["Start price", start, setStart, SITE.startPicks, "start price"],
          ["Floor price", floor, setFloor, SITE.floorPicks, "floor price"],
        ] as const
      ).map(([label, val, set, picks, aria]) => (
        <div key={label}>
          <span className="label">{label}</span>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <input
              value={val}
              onChange={(e) => set(e.target.value.replace(/[^0-9.]/g, ""))}
              inputMode="decimal"
              aria-label={aria}
              placeholder="HYPE"
              className="num h-10 w-32 border border-line bg-panel-2 px-3 text-[13.5px] outline-none focus:border-gold/60"
            />
            {market != null &&
              picks.map((p) => (
                <button key={p} onClick={() => set(toUnitInput((market * p) / 100))} className={chip(val === toUnitInput((market * p) / 100))}>
                  {p === 100 ? "market" : `${p}%`}
                </button>
              ))}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="label">Falls over</span>
        {SITE.durationsHours.map((h) => (
          <button key={h} onClick={() => setHours(h)} className={chip(hours === h)}>
            {h >= 24 ? `${h / 24}d` : `${h}h`}
          </button>
        ))}
      </div>
      {sp > 0n && fp > 0n && sp < fp && <p className="text-[12px] text-red">The start price must be at least the floor.</p>}
      {valid && <p className="num text-[12px] text-soft">Selling all at the floor raises at least {fmt(Number(formatEther(costOf(amount, fp))))} HYPE, before the sale fee.</p>}
      <p className="text-[12px] leading-relaxed text-muted">
        {isCreator ? "You launched this coin, so your auction is marked official." : "Auctions from the coin's creator wallet are marked official."} The price falls in a straight
        line from start to floor; you can close it any time and take back what&apos;s unsold.
      </p>
      <button
        onClick={() =>
          void run(
            async (w, wait, step) => {
              const allowed = (await pc!.readContract({ address: coin, abi: erc20Abi, functionName: "allowance", args: [address!, auction.address] })) as bigint;
              if (allowed < amount) {
                step(`Approve ${sym} in your wallet…`);
                await wait(await w({ address: coin, abi: erc20Abi, functionName: "approve", args: [auction.address, amount], chainId: ELYSIUM.id }));
                step("Start: confirm in your wallet…");
              }
              return w({ ...auction, functionName: "create", args: [coin, amount, sp, fp, BigInt(hours * 3600)] });
            },
            `Auction started: ${fmt(amount, dec)} ${sym}.`,
          ).then((ok) => ok && (setV(""), onDone?.()))
        }
        disabled={!IS_LIVE || !!busy || !valid}
        className="btn btn-gold h-12 w-full"
      >
        {busy ?? (!IS_LIVE ? "Opens at launch" : "Start auction")}
      </button>
      <Note msg={msg} />
    </div>
  );
}

/** One auction: price now, progress, the buy form, and the seller's close. Keeps its own message, so it never jumps lists. */
export function SaleCard({ sale: s, showCoin = false }: { sale: SaleInfo; showCoin?: boolean }) {
  const { address } = useAccount();
  const now = useNow();
  const c = useCoin(s.coin);
  const dec = c.decimals ?? 18;
  const sym = c.symbol ? `$${c.symbol}` : "tokens";
  const tickers = useTickers(showCoin ? [s.coin] : []);
  const names = useNames([s.seller]);
  const market = useMarketPrice(s.coin);
  const hype = useBalance({ address, chainId: ELYSIUM.id, query: { enabled: !!address, refetchInterval: 10_000 } }).data?.value;
  const [v, setV] = useState("");
  const { busy, msg, run } = useSend();
  const open = isOpen(s, now);
  const price = priceAt(s, now);
  const maxPrice = priceAt(s, now - CLOCK_MARGIN);
  const amount = parse(v, dec);
  const cost = costOf(amount, maxPrice);
  const pct = s.deposited > 0n ? Number((s.sold * 1000n) / s.deposited) / 10 : 0;
  const mine = !!address && address.toLowerCase() === s.seller.toLowerCase();
  const m = vsMarket(price, market);
  const unit = unitLabel();
  const affordable = hype != null && maxPrice > 0n ? (hype * 10n ** 18n) / maxPrice : null;
  const maxBuy = affordable != null && affordable < s.left ? affordable : s.left;
  const status = s.closed ? "closed" : s.left === 0n ? "sold out" : now >= s.endsAt ? "ended" : `${span(s.endsAt - now)} left`;
  return (
    <div className="space-y-3 border border-line bg-panel-2 p-3.5 sm:p-4" data-sale={String(s.id)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="num text-[11px] text-dim">#{String(s.id)}</span>
        {showCoin && (
          <Link href={`/coin/${s.coin}`} className="num text-[12px] text-sea hover:underline">
            {tickers(s.coin) ?? short(s.coin)}
          </Link>
        )}
        {s.official && <span className="num border border-gold/50 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-gold">official</span>}
        <span className={`num text-[11.5px] ${open ? "text-gold" : "text-muted"}`}>{status}</span>
        <span className="num ml-auto text-[11px] text-dim">seller {names(s.seller) ?? short(s.seller)}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div className="min-w-0">
          <div className="label">{open ? "Price now" : "Last price"}</div>
          <div className="num truncate text-[20px] font-semibold text-gold">{perUnit(open ? price : priceAt(s, Math.min(now, s.endsAt)))}</div>
          <div className="num text-[11px] text-muted">HYPE per {unit}</div>
        </div>
        <div className="min-w-0">
          <div className="label">Start → floor</div>
          <div className="num truncate text-[14px] text-soft">
            {perUnit(s.startPrice)} → {perUnit(s.floorPrice)}
          </div>
          {m && open && <div className={`num text-[11px] ${m.below ? "text-gold" : "text-muted"}`}>{m.text}</div>}
        </div>
        <div className="col-span-2 min-w-0 sm:col-span-1">
          <div className="label">Sold</div>
          <div className="num truncate text-[14px] text-soft">
            {fmt(s.sold, dec)} / {fmt(s.deposited, dec)}
          </div>
          <div className="num text-[11px] text-muted">
            {s.buys} {s.buys === 1 ? "buy" : "buys"} · {fmt(Number(formatEther(s.raised)))} HYPE
          </div>
        </div>
      </div>
      <div className="h-1.5 w-full bg-line">
        <div className="h-full bg-gold" style={{ width: `${pct}%` }} />
      </div>
      {open && address && !mine && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input
              value={v}
              onChange={(e) => setV(e.target.value.replace(/[^0-9.]/g, ""))}
              inputMode="decimal"
              aria-label="buy amount"
              placeholder={`${sym} to buy, up to ${fmt(s.left, dec)}`}
              className="num h-10 min-w-0 flex-1 border border-line bg-panel px-3 text-[14px] outline-none focus:border-gold/60"
            />
            <button onClick={() => setV(formatUnits(maxBuy, dec))} className="btn h-10 px-3 text-[10.5px]">
              Max
            </button>
            <button
              onClick={() =>
                void run((w) => w({ ...auction, functionName: "buy", args: [s.id, amount, maxPrice], value: cost }), `Bought ${fmt(amount, dec)} ${sym}.`).then(
                  (ok) => ok && setV(""),
                )
              }
              disabled={!IS_LIVE || !!busy || amount === 0n || amount > s.left || (hype != null && cost > hype)}
              className="btn btn-gold h-10 px-4"
            >
              {busy ?? "Buy"}
            </button>
          </div>
          {amount > 0n && (
            <p className="num text-[11.5px] text-muted">
              Costs about {fmt(Number(formatEther(cost)), 18, 6)} HYPE. The price only falls, so you pay the price when it lands and get any extra back.
              {hype != null && cost > hype ? " You don't have that much HYPE." : ""}
            </p>
          )}
        </div>
      )}
      {mine && !s.closed && (
        <button
          onClick={() => void run((w) => w({ ...auction, functionName: "close", args: [s.id] }), `Closed. ${fmt(s.left, dec)} ${sym} came back to you.`)}
          disabled={!!busy}
          className={`btn h-10 w-full ${open ? "" : "btn-gold"}`}
        >
          {busy ?? (s.left === 0n ? "Close" : open ? `Close early and take back ${fmt(s.left, dec)}` : `Take back ${fmt(s.left, dec)} unsold`)}
        </button>
      )}
      {mine && <p className="num text-[11.5px] text-muted">Your HYPE from sales collects under Mine (or the claim box on this coin&apos;s page if you launched it).</p>}
      <Note msg={msg} />
    </div>
  );
}

/** Auctions as cards, newest first. */
export function SaleList({ list, showCoin = false, empty }: { list: readonly SaleInfo[]; showCoin?: boolean; empty: string }) {
  if (!list.length) return <p className="text-[13px] text-muted">{empty}</p>;
  return (
    <div className="space-y-3">
      {list.map((s) => (
        <SaleCard key={String(s.id)} sale={s} showCoin={showCoin} />
      ))}
    </div>
  );
}
