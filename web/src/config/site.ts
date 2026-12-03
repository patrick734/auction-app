/**
 * Every setting for the Auction site lives here. Until Auction's address is set, the site shows its pre-launch state.
 */

export const SITE = {
  brand: {
    name: "Auction",
    ticker: "DUTCH",
    tagline: "Dutch auctions of any Montra coin on Elysium. The price falls until someone buys; sellers set a floor, and nobody can sell below it.",
  },

  /** On-chain addresses on Elysium mainnet (chain 99901). Empty = not deployed yet. */
  addresses: {
    auction: "0xd705800C879500480F20976A47721cdc414188EC" as `0x${string}` | "",
    feeVault: "0xE6f20718271f877b28040A42e1c43C32ec5383f8" as `0x${string}` | "",
    /** The $DUTCH token, once launched on Montra. */
    token: "0xe8507e22B2bb2B641a1CAee0071b41417Bcc092b" as `0x${string}` | "",
  },
  /** Block Auction was deployed at. */
  deployBlock: 16411242,

  /** Montra's Uniswap v4 pools: used only to show each coin's market price next to auction prices. */
  montra: {
    poolManager: "0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1" as `0x${string}`,
    hook: "0x6b1216A40B65c83e9c9e18a562C446697B8cf8EC" as `0x${string}`,
    fee: 8388608,
    tickSpacing: 200,
  },

  /** ElyNames on Elysium, for showing names next to wallets. */
  elyNames: {
    resolver: "0xa4E247B5ACE7c8dCD0215018B296e6FBE2AD0B25" as `0x${string}`,
    reverse: "0xCa82F7456C08E7412F5F861D1eBA488428D9f283" as `0x${string}`,
  },

  /** How ipfs:// links (coin metadata and images) are fetched. */
  ipfsGateway: "https://ipfs.io/ipfs/",
  /** Prices are shown in HYPE per this many tokens (Montra coins are cheap per token). */
  priceUnit: 1_000_000,
  /** Quick picks for a new auction's length, in hours (the contract allows 10 minutes to 30 days). */
  durationsHours: [1, 6, 24, 72],
  /** Quick picks for start and floor prices, as percent of the market price. */
  startPicks: [100, 110, 125],
  floorPicks: [50, 75, 90],
  /** How many of the newest auctions the home page lists. */
  salesShown: 30,

  links: {
    /** The site's own address: share cards and links on X use it. NEXT_PUBLIC_SITE_URL overrides it. */
    site: process.env.NEXT_PUBLIC_SITE_URL || "https://auction.example",
    montraTrade: "https://montramarkets.xyz",
    x: "",
    telegram: "",
  },
} as const;

/** Elysium mainnet (Kinetiq's Hyperliquid L2). */
export const ELYSIUM = {
  id: 99901,
  name: "Elysium",
  rpc: process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz",
  explorer: "https://elysium.kinetiq.xyz/explorer",
  multicall3: "0xcA11bde05977b3631167028862bE2a173976CA11" as `0x${string}`,
} as const;

/** Live once Auction's address is set. */
export const IS_LIVE = Boolean(SITE.addresses.auction);
