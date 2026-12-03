# Auction ($DUTCH)

Dutch auctions of any coin launched on Montra on **Elysium mainnet** (chain 99901). A seller puts up a block of tokens with
a start price and a floor; the price falls in a straight line until the auction ends, and anyone can buy any part at the
current price. It's a way to sell a block without dumping it into the pool, and every auction shows the live Montra price
next to its own.

| Folder | What's in it |
|---|---|
| `contracts/` | Foundry: `Auction`, `SaleFeeVault`, tests (incl. a fuzz test on payments and a fork test on $ROOM), deploy and verify scripts |
| `web/` | Next.js site: auctions per coin with the price now and the Montra price, buy, start an auction (prices picked relative to the market), close and take back unsold, latest auctions, yours, HYPE to collect, docs |
| `brand/` | Token image, X profile picture and banner |

## The contract

- **Start.** `create(coin, amount, startPrice, floorPrice, duration)` moves the tokens in (approve first) and counts what
  actually arrived. Prices are HYPE wei per whole token (1e18 units); the floor is above zero and the start is at least
  the floor; it runs 10 minutes to 30 days. An auction from the coin's `creator()` wallet is marked `official`.
- **Price.** `start - (start - floor) × elapsed / duration`, and the floor after the end. `priceOf(id)` and
  `quote(id, amount)` give it; the cost is rounded up, so a buyer never pays below the price.
- **Buy.** `buy(id, amount, maxPrice)` (payable) while the auction is open, not sold out and not closed. It reverts with
  `PriceAbove` if the price is above `maxPrice`, and sends back any HYPE above the cost. The tokens go straight to the
  buyer.
- **Close.** `close(id)`, seller only and any time, returns what's unsold. `sold` keeps counting what was bought.
- **Fees and payouts.** `feeBps` (1%, capped at 5%) of each sale: `creatorShareBps` (50%) of that is credited to the coin's
  creator and the rest goes to the fee vault. The seller is credited the rest of the sale. Sellers and creators collect
  with `claim(wallet)`, which anyone can trigger and which always pays that wallet.
- **Reading.** `getSale(s)`, `saleCount`, `isOpen`, `salesForCoin`, `salesBy`, `boughtIn`, `boughtBy(id, buyer)`; events
  `SaleCreated`, `Bought`, `Closed`.
- **Owner:** can change only the fee and the creator's share.

The site reads each coin's Montra pool price straight from the PoolManager (`extsload` of the pool's slot0); the pool
settings are in `web/src/config/site.ts`.

## Tests

```bash
cd contracts && npm install && forge test        # 6 tests incl. a fuzz test: HYPE paid splits exactly into seller, creator and vault, never below the price
ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract AuctionFork -vv   # real $ROOM
cd ../web && npm install && npm run typecheck && npm run build
```

On the fork, $ROOM's real creator auctioned 10M $ROOM; halfway through, a buyer bought 4M at exactly the midpoint price,
and the creator closed the auction and took back the 6M left.

The site was also tested end to end on a fork with $ROOM, using browser wallets:
- the creator auctioned 5M $ROOM from 110% of the Montra price down to 75% over a day, marked official;
- a buyer bought 1M at once (10% above market, as the card said) and 2M more 12 hours later at 7.5% below market; the
  HYPE spent matched the price exactly each time;
- another holder started an auction (not official, and with no buy box on its own auction);
- the creator closed early and got the 2M unsold back, the card still showed 3M of 5M sold, and the creator collected
  0.1241 HYPE (sales minus the fee, plus its half of the fee), leaving the contract empty;
- no page errors, and no horizontal overflow on a phone.

## Launch runbook

1. **Deploy** from a fresh wallet: `forge script script/Deploy.s.sol --rpc-url https://rpc.elysium.kinetiq.xyz --broadcast --account <keystore>`.
   Optional env: `OWNER`, `TREASURY`, `FEE_BPS`, `CREATOR_SHARE_BPS`.
2. **Verify**: `OWNER=0x… ./script/verify.sh <vault> <auction>`.
3. **Fill in `web/src/config/site.ts`** (`auction`, `feeVault`, `deployBlock`) and put the site on Vercel (root `web`).
4. **Before launching $DUTCH**: `python3 tools/launch-check.py bots` from the Flip repo; afterwards its `report` command.
5. **After $DUTCH launches**: set `addresses.token`.
