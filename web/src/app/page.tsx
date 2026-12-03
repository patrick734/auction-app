import { Contracts } from "@/components/contracts";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { LatestSales, Mine } from "@/components/home-boxes";
import { Lookup } from "@/components/lookup";

export default function Home() {
  return (
    <div id="top">
      <Header />
      <main className="mx-auto max-w-[1240px] space-y-4 px-4 pb-16 sm:px-6">
        <div className="py-8 sm:py-12">
          <span className="label !text-sea">Dutch auctions on Elysium mainnet</span>
          <h1 className="mt-3 max-w-[900px] text-[32px] font-semibold leading-[1.08] tracking-tight sm:text-[48px]">
            The price falls. <span className="text-gold">Buy when it&apos;s right.</span>
          </h1>
          <p className="mt-4 max-w-[720px] text-[15px] leading-relaxed text-soft">
            Sell a block of any coin launched on Montra without dumping it into the pool. Set a start price and a floor; the price falls in a straight line until buyers step in,
            and never goes below your floor. Every auction shows the live Montra price next to its own.
          </p>
        </div>
        <Lookup />
        <LatestSales index="02" />
        <Mine index="03" />
        <Contracts />
      </main>
      <Footer />
    </div>
  );
}
