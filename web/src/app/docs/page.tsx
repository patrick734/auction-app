import type { Metadata } from "next";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";

export const metadata: Metadata = { title: `Docs · ${SITE.brand.name}` };

function A({ address }: { address?: string }) {
  if (!address) return <span className="num text-[12px] text-dim">at launch</span>;
  return (
    <a href={explorerAddress(address)} target="_blank" rel="noreferrer" className="num break-all text-[12px] text-sea hover:underline">
      {address} ↗
    </a>
  );
}

export default function Docs() {
  const t = SITE.brand.ticker;
  const sections: DocSection[] = [
    {
      id: "what",
      title: "What Auction does",
      body: (
        <p>
          Auction runs Dutch auctions of any coin launched on Montra on Elysium (chain {ELYSIUM.id}). A seller puts up tokens with a start price and a floor; the price falls in a
          straight line until it ends, and anyone can buy any part at the current price.
        </p>
      ),
    },
    {
      id: "buy",
      title: "Buying",
      body: (
        <Bullets
          items={[
            <>Each auction shows its price now (HYPE per {SITE.priceUnit.toLocaleString("en-US")} tokens) and the live Montra pool price next to it.</>,
            <>Enter how many tokens you want and press Buy. You pay the price when your purchase lands, which can only be lower than what you saw; any extra HYPE comes back.</>,
            <>The tokens go straight to your wallet.</>,
          ]}
        />
      ),
    },
    {
      id: "sell",
      title: "Selling",
      body: (
        <Bullets
          items={[
            <>Open the coin, enter how many tokens to sell, and pick a start price and a floor (quick picks are relative to the market price) and how long the price falls.</>,
            <>Close any time to take back what&apos;s unsold. Your HYPE from sales collects in the contract; claim it under Mine.</>,
            <>Auctions from the wallet that launched the coin are marked official.</>,
          ]}
        />
      ),
    },
    {
      id: "token",
      title: `Fees and $${t}`,
      body: (
        <p>
          Each sale pays 1% of its HYPE (capped at 5%). Half goes to the coin&apos;s creator, who can claim it any time; the rest goes to the fee vault, which sends it only to the
          treasury. ${t} is Auction&apos;s token on Montra.
        </p>
      ),
    },
    {
      id: "contracts",
      title: "Contracts & addresses",
      body: (
        <div className="space-y-2">
          {[
            ["Auction", SITE.addresses.auction],
            ["Fee vault", SITE.addresses.feeVault],
            [`$${t} token`, SITE.addresses.token],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <span className="text-text">{k}</span>
              <A address={v || undefined} />
            </div>
          ))}
        </div>
      ),
    },
    {
      id: "devs",
      title: "For developers",
      body: (
        <p>
          <span className="num">create(coin, amount, startPrice, floorPrice, duration)</span> (prices in HYPE wei per 1e18 token units),{" "}
          <span className="num">buy(id, amount, maxPrice)</span> (payable), <span className="num">close(id)</span>, <span className="num">claim(wallet)</span>. Reads:{" "}
          <span className="num">getSale(s)</span>, <span className="num">priceOf</span>, <span className="num">quote(id, amount)</span>, <span className="num">isOpen</span>,{" "}
          <span className="num">salesForCoin</span>, <span className="num">salesBy</span>, <span className="num">boughtIn</span>. Events: <span className="num">SaleCreated</span>,{" "}
          <span className="num">Bought</span>, <span className="num">Closed</span>.
        </p>
      ),
    },
  ];
  return (
    <DocLayout
      label="Docs"
      title={`How ${SITE.brand.name} works`}
      summary={<p>Dutch auctions of any Montra coin: the price falls from start to floor, and the live market price shows next to it.</p>}
      sections={sections}
    />
  );
}
