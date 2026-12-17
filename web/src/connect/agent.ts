import { assetForTokenContract } from "./registry";
import type { WriteIntent, WriteIntentKind } from "./types";
import { ConnectError } from "./types";

/**
 * Agent ready policy model.
 *
 * An agent may prepare intents for a principal, inside a written policy.
 * The policy is a gate before signing, never a substitute for contract
 * authorisation: the principal account still signs, and the contract
 * still checks the signer role on every call. An agent can never resolve
 * a dispute, move money to itself, or widen its own policy through this
 * model. Evaluation is pure and unit tested. There is no hosted agent
 * service in this build.
 */

export interface AgentPolicy {
  /** Stable identifier for the agent, chosen by the principal. */
  agentId: string;
  /** Account the agent acts for. Intents must require this signer. */
  principalAddress: string;
  /** Intent kinds the agent may prepare. Resolve is never delegable here. */
  allowedKinds: WriteIntentKind[];
  /** Settlement asset contracts the agent may create deals in. Empty means none. */
  allowedTokenContracts: string[];
  /** Largest create amount, in smallest units, as a decimal string. */
  maxCreateAmountUnits: string;
  /** Creates above this amount need a human approval step before signing. */
  humanApprovalAboveUnits: string;
  /** Unix seconds after which the policy stops authorising anything. */
  expiresAtUnix: number;
}

export interface AgentEvaluation {
  allowed: boolean;
  requiresHumanApproval: boolean;
  reasons: string[];
}

const NEVER_DELEGABLE: WriteIntentKind[] = ["resolve"];

export function evaluateAgentIntent(
  policy: AgentPolicy,
  intent: WriteIntent,
  nowUnix: number = Math.floor(Date.now() / 1000),
): AgentEvaluation {
  const reasons: string[] = [];
  let requiresHumanApproval = false;

  if (!policy.agentId.trim()) reasons.push("Policy has no agent identifier.");
  if (nowUnix > policy.expiresAtUnix) reasons.push("Policy has expired.");
  if (NEVER_DELEGABLE.includes(intent.kind)) {
    reasons.push("Dispute resolution is never delegable to an agent. The named arbiter decides.");
  }
  if (!policy.allowedKinds.includes(intent.kind)) {
    reasons.push(`Intent kind ${intent.kind} is not in the policy allowed list.`);
  }
  if (intent.requiredSigner && intent.requiredSigner !== policy.principalAddress) {
    reasons.push("Intent requires a signer who is not the policy principal.");
  }
  if (intent.kind === "create") {
    const tokenContract = String(intent.args[3]);
    const amountUnits = BigInt(String(intent.args[4]));
    if (!policy.allowedTokenContracts.includes(tokenContract)) {
      reasons.push("Settlement asset contract is not in the policy allowed list.");
    }
    if (!assetForTokenContract(tokenContract)) {
      reasons.push("Settlement asset is outside the supported registry, so an agent may not create with it.");
    }
    if (amountUnits > BigInt(policy.maxCreateAmountUnits)) {
      reasons.push("Create amount is above the policy maximum.");
    }
    if (amountUnits > BigInt(policy.humanApprovalAboveUnits)) {
      requiresHumanApproval = true;
    }
  }
  if (intent.kind === "fund") {
    // Funding spends the principal money on terms set by someone else, so it
    // always needs a human to read the passport first.
    requiresHumanApproval = true;
  }

  return { allowed: reasons.length === 0, requiresHumanApproval, reasons };
}

/** Throwing form for callers that want a hard gate before preparing XDR. */
export function assertAgentIntentAllowed(
  policy: AgentPolicy,
  intent: WriteIntent,
  nowUnix?: number,
): AgentEvaluation {
  const evaluation = evaluateAgentIntent(policy, intent, nowUnix);
  if (!evaluation.allowed) {
    throw new ConnectError("agent_policy_denied", evaluation.reasons.join(" "));
  }
  return evaluation;
}
