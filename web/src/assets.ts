/**
 * Asset registry shown in the product. Mirrors docs/assets.md, which is the
 * source of truth. An asset is supported only where it says tested here.
 * There is no universal crypto claim.
 */

export type AssetStatus = "tested" | "standin" | "planned" | "simulation";

export interface RegistryAsset {
  code: string;
  role: string;
  status: AssetStatus;
  statusLabel: string;
  detail: string;
}

export const ASSET_REGISTRY: RegistryAsset[] = [
  {
    code: "XLM",
    role: "Settlement in testnet mode",
    status: "tested",
    statusLabel: "Tested on Stellar testnet",
    detail:
      "The native Stellar asset. Testnet sales settle in XLM through the deployed escrow contract. The seller receives the amount minus the 1 percent fee on a confirmed release. No trustline is needed for the native asset.",
  },
  {
    code: "DEMO",
    role: "Buyer pay with asset in testnet mode",
    status: "standin",
    statusLabel: "Tested as a stand in only",
    detail:
      "Issued fresh for a sale in the browser with seeded liquidity at a fixed rate. A path payment converts DEMO into exactly the XLM settlement amount before funding. It proves the conversion mechanism and nothing about production liquidity. Leftover DEMO has no value.",
  },
  {
    code: "USDC",
    role: "Scripted testnet settlement, not in web picker",
    status: "standin",
    statusLabel: "Tested on testnet by script, not in web app",
    detail:
      "Circle testnet USDC settled escrow 7 on 2026-12-22 after a path payment into exactly 5 USDC, seller paid 4.95 and fee 0.05 asserted. Issuer GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5, SAC CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA. The web app still pins settlement to XLM and refuses other tokens in a sale link. Testnet USDC has no real value and testnet DEX liquidity is thin. Simulation offers USDC with pretend money only.",
  },
  {
    code: "EURC",
    role: "Simulation picker only",
    status: "simulation",
    statusLabel: "Simulation only",
    detail:
      "Shown in simulation with an illustrative quote. It is not wired to any issuer and no real EURC can move through Caparra today.",
  },
];

export function assetStatus(code: string, mode: "simulation" | "testnet"): RegistryAsset | undefined {
  if (mode === "simulation" && (code === "USDC" || code === "EURC" || code === "XLM")) {
    return {
      code,
      role: "Simulation settlement choice",
      status: "simulation",
      statusLabel: "Simulation only",
      detail: "Pretend money with an illustrative quote. Nothing settles on chain in simulation.",
    };
  }
  return ASSET_REGISTRY.find((asset) => asset.code === code);
}
