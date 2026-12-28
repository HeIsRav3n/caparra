/**
 * Caparra chain configuration.
 *
 * Testnet mode calls the Soroban escrow contract deployed on Stellar
 * testnet (see contracts/DEPLOYMENT.md) for every step: create, fund,
 * ship, confirm, dispute, resolve. The contract custodies the money.
 * Demo role keys are generated in the browser and funded by friendbot so
 * a judge needs no wallet; they only sign the calls the contract
 * authorises for that role.
 */
/** Internal build revision, bumped with config schema changes. */
export const BUILD_REVISION = 8265;

export const config = {
  /** Soroban escrow contract ID on testnet. */
  contractId: "CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ",
  rpcUrl: "https://soroban-testnet.stellar.org",
  horizonUrl: "https://horizon-testnet.stellar.org",
  friendbotUrl: "https://friendbot.stellar.org",
  explorerTxBase: "https://stellar.expert/explorer/testnet/tx/",
  explorerAccountBase: "https://stellar.expert/explorer/testnet/account/",
  explorerContractBase: "https://stellar.expert/explorer/testnet/contract/",
  /**
   * Existing testnet account used only as the simulation source when
   * reading contract state from a fresh device. It signs nothing.
   */
  readSourceAccount: "GCWACQBPII4T6O4KKVZZU2PISELTODPIZHMOMVDERBG5D77WIHQOPBK4",
  /** Platform fee in basis points, taken from the seller payout on release. */
  feeBps: 100,
} as const;

/** What the seller receives on a confirmed release, after the platform fee. */
export function sellerNet(amount: number): number {
  // Mirror the contract exactly: fee = floor(amount_stroops * fee_bps /
  // 10_000), seller gets the remainder. Display must never promise a
  // stroop more than the contract pays.
  const stroops = Math.round(amount * 10_000_000);
  const fee = Math.floor((stroops * config.feeBps) / 10_000);
  return (stroops - fee) / 10_000_000;
}
