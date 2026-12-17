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
    role: "Intended production settlement",
    status: "planned",
    statusLabel: "Planned, not tested",
    detail:
      "No issuer or contract address is wired in code yet. USDC becomes supported only after trustline handling and an end to end testnet run are recorded. Simulation offers it with pretend money only.",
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
