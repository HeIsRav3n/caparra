/** Controlled intelligence agents. Agents prepare and organise; they never
 * hold keys, never sign, never bypass the contract, and never decide a
 * dispute or move money beyond a written policy a human approved. */
export interface AgentDef {
  id: string; name: string; job: string; may: string[]; mayNever: string[];
}
export const AGENTS: AgentDef[] = [
  { id:"orchestrator", name:"Orchestrator", job:"Coordinates the other agents and keeps one audit trail.",
    may:["Route tasks between agents","Collect approval requests"], mayNever:["Sign transactions","Widen any policy"] },
  { id:"deal", name:"Deal Agent", job:"Structures an agreement from plain instructions into a transaction draft.",
    may:["Draft terms and milestones","Prepare a deal for human review"], mayNever:["Create a funded deal alone","Change agreed terms after funding"] },
  { id:"guardian", name:"Guardian Agent", job:"Checks policy, missing conditions, supported assets and Signal indicators.",
    may:["Flag missing terms","Explain every risk indicator with its source"], mayNever:["Label anyone a scammer","Block a deal the contract allows"] },
  { id:"fulfilment", name:"Fulfilment Agent", job:"Watches deadlines and delivery milestones and nudges the right person.",
    may:["Track ship and confirm windows","Prepare evidence reminders"], mayNever:["Mark delivery it did not witness","Extend a deadline"] },
  { id:"resolve", name:"Resolve Agent", job:"Organises dispute evidence into a neutral summary for the arbiter.",
    may:["Order evidence by time","Summarise both claims fairly"], mayNever:["Decide a dispute","Recommend a financial outcome as a ruling"] },
  { id:"settlement", name:"Settlement Agent", job:"Prepares authorised financial actions for human approval and signing.",
    may:["Prepare unsigned transactions","Check policy before preparation"], mayNever:["Hold private keys","Release or refund without the authorised signer"] },
  { id:"trade", name:"Trade Agent", job:"Coordinates multi stage supplier transactions across milestones.",
    may:["Sequence inspection milestones","Prepare stage summaries"], mayNever:["Approve its own stages","Settle outside the contract rules"] },
];
export interface AgentGrant {
  agentId: string; principal: string; allowedOperations: string[];
  approvedAssets: string[]; approvedCounterparties: string[];
  maxAmount: number; approvalAbove: number; expiresAt: number; revoked: boolean;
}
export interface AgentCheck { allowed: boolean; requiresApproval: boolean; reasons: string[]; }
const NEVER = ["resolve-dispute", "release-funds", "refund-funds", "sign-transaction"];
export function checkAgentAction(
  grant: AgentGrant,
  action: { operation: string; asset?: string; counterparty?: string; amount?: number },
  now = Date.now(),
): AgentCheck {
  const reasons: string[] = [];
  if (grant.revoked) reasons.push("This grant was revoked by the principal.");
  if (now > grant.expiresAt) reasons.push("This grant has expired.");
  if (NEVER.includes(action.operation)) reasons.push("That action is never delegable to an agent.");
  if (!grant.allowedOperations.includes(action.operation)) reasons.push("Operation is outside the granted list.");
  if (action.asset && grant.approvedAssets.length && !grant.approvedAssets.includes(action.asset))
    reasons.push("Asset is outside the approved list.");
  if (action.counterparty && grant.approvedCounterparties.length && !grant.approvedCounterparties.includes(action.counterparty))
    reasons.push("Counterparty is outside the approved list.");
  if (action.amount !== undefined && action.amount > grant.maxAmount)
    reasons.push("Amount is above the granted maximum.");
  return {
    allowed: reasons.length === 0,
    requiresApproval: action.amount !== undefined && action.amount > grant.approvalAbove,
    reasons,
  };
}
export interface AuditEntry { at: number; agentId: string; action: string; outcome: string; }
const AUDIT_KEY = "caparra.agent-audit.v1";
export function loadAudit(): AuditEntry[] {
  try { const raw = localStorage.getItem(AUDIT_KEY); const parsed = raw ? JSON.parse(raw) : []; return Array.isArray(parsed) ? parsed : []; }
  catch { return []; }
}
export function recordAudit(entry: AuditEntry): AuditEntry[] {
  const next = [entry, ...loadAudit()].slice(0, 100);
  try { localStorage.setItem(AUDIT_KEY, JSON.stringify(next)); } catch { /* session only */ }
  return next;
}
