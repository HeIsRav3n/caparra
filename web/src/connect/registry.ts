import { ASSET_REGISTRY } from "../assets";
import { config } from "../config";
import type { ConnectConfig, SupportedAsset, SupportedPolicies } from "./types";

/**
 * Supported assets and policies for Connect. This mirrors docs/assets.md,
 * which is the product truth, and reuses the same registry the interface
 * renders so the SDK and the product can never disagree in silence.
 */

export const NATIVE_XLM_SAC_TESTNET =
  "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";

export const DEFAULT_CONNECT_CONFIG: ConnectConfig = {
  network: "testnet",
  contractId: config.contractId,
  rpcUrl: config.rpcUrl,
  horizonUrl: config.horizonUrl,
  explorerTxBase: config.explorerTxBase,
  explorerContractBase: config.explorerContractBase,
  readSourceAccount: config.readSourceAccount,
  standardFeeBps: config.feeBps,
};

const EXTRA: Record<
  string,
  { decimals: number | null; tokenContract: string | null; trustlineRequired: boolean | null }
> = {
  XLM: { decimals: 7, tokenContract: NATIVE_XLM_SAC_TESTNET, trustlineRequired: false },
  DEMO: { decimals: 7, tokenContract: null, trustlineRequired: true },
  USDC: { decimals: 7, tokenContract: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA", trustlineRequired: true },
  EURC: { decimals: null, tokenContract: null, trustlineRequired: null },
};

export function supportedAssets(): SupportedAsset[] {
  return ASSET_REGISTRY.map((asset) => ({
    code: asset.code,
    role: asset.role,
    status: asset.status,
    statusLabel: asset.statusLabel,
    detail: asset.detail,
    decimals: EXTRA[asset.code]?.decimals ?? null,
    tokenContract: EXTRA[asset.code]?.tokenContract ?? null,
    trustlineRequired: EXTRA[asset.code]?.trustlineRequired ?? null,
  }));
}

/** The one settlement asset Connect treats as supported on testnet today. */
export function assetForTokenContract(tokenContract: string): SupportedAsset | null {
  return supportedAssets().find((asset) => asset.tokenContract === tokenContract) ?? null;
}

export function supportedPolicies(cfg: ConnectConfig = DEFAULT_CONNECT_CONFIG): SupportedPolicies {
  return {
    standardFeeBps: cfg.standardFeeBps,
    feeAppliesOn:
      "A confirmed release or the auto release after the confirm window. No fee on a dispute decision, the dispute fallback, or an expiry refund.",
    maxShipWindowDays: 90,
    confirmWindow: "Between 1 second and 90 days, chosen at creation.",
    disputeWindowDays: 30,
    disputeExpiryFallback:
      "If the arbiter does not resolve within 30 days of the dispute opening, anyone can trigger a half and half split with no fee.",
    openFunding:
      "No buyer is named at creation. Whoever funds the link becomes the buyer, except the seller and the arbiter, who are barred from funding their own escrow.",
    adminPowers:
      "None. No admin key, no pause, no upgrade function. Terms are fixed at creation and the buyer is set once, at funding.",
  };
}
