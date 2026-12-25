#!/usr/bin/env node
/**
 * Caparra CLI. One trust layer from the terminal.
 *
 * Reads are real Stellar testnet reads through the shared core.
 * Create and dispute commands prepare drafts for a human to review
 * and sign in Caparra. The CLI never sees a private key, never
 * signs, releases, refunds or resolves. Hosted auth is planned:
 * `auth login` records a local profile only and explains the limit.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { CaparraCore, CaparraError, TEMPLATES } from "./core.mjs";

const HELP = `Caparra CLI — trust should be programmable

Usage:
  caparra init [--name <name>]
  caparra auth login [--name <name>] | auth status | auth logout
  caparra transaction create --item <text> --amount <n> [--template <t>] [--ship-days <n>] [--confirm-days <n>] --confirm
  caparra transaction inspect <id>
  caparra transaction verify <id>
  caparra transaction count
  caparra transaction recent [n]
  caparra dispute list
  caparra dispute prepare <id> --reason <text> --confirm
  caparra evidence verify --text <text> [--hash <sha256>]
  caparra reputation inspect [address]
  caparra analytics [address]
  caparra assets | caparra templates

Add --json to any command for machine readable output.
Templates: ${TEMPLATES.join(", ")}
Prepare commands create nothing on chain and move no money. A human
reviews the exact terms and signs in Caparra. Hosted auth is planned;
no private key is ever asked for, stored or logged.`;

function configDir() {
  return process.env.CAPARRA_HOME || join(homedir(), ".caparra");
}
function configPath() { return join(configDir(), "config.json"); }
function readConfig() {
  try { return JSON.parse(readFileSync(configPath(), "utf8")); } catch { return null; }
}
function writeConfig(config) {
  mkdirSync(configDir(), { recursive: true, mode: 0o700 });
  writeFileSync(configPath(), JSON.stringify(config, null, 2) + "\n", { mode: 0o600 });
  try { chmodSync(configPath(), 0o600); } catch { /* permissions best effort */ }
}

export function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--json" || arg === "--confirm" || arg === "--help" || arg === "-h") {
      flags[arg.replace(/^--?/, "")] = true;
    } else if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--"))
        throw new CaparraError("invalid_argument", `Flag --${key} needs a value.`);
      flags[key] = value;
      i++;
    } else positional.push(arg);
  }
  return { positional, flags };
}

function print(result, json, human) {
  if (json) process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  else process.stdout.write(human(result) + "\n");
}

export async function run(argv, core = new CaparraCore()) {
  const { positional, flags } = parseArgs(argv);
  const json = Boolean(flags.json);
  const [group, action, target] = positional;

  if (!group || flags.help) { process.stdout.write(HELP + "\n"); return 0; }

  if (group === "init") {
    const config = { name: flags.name || "Caparra merchant", network: "stellar-testnet",
      createdAt: new Date().toISOString(), auth: "local-profile-only" };
    writeConfig(config);
    print({ initialised: true, configPath: configPath(), ...config,
      note: "Local profile only. Hosted Caparra accounts and API keys are planned, not built. No key or secret was stored." },
      json, (r) => `Caparra initialised for ${r.name} on ${r.network}.\nConfig: ${r.configPath}\n${r.note}`);
    return 0;
  }

  if (group === "auth") {
    if (action === "login") {
      const config = { ...(readConfig() ?? {}), name: flags.name || readConfig()?.name || "Caparra merchant",
        network: "stellar-testnet", auth: "local-profile-only", loggedInAt: new Date().toISOString() };
      writeConfig(config);
      print({ loggedIn: true, mode: "local-profile-only", name: config.name,
        note: "Hosted authentication is planned. This records a local profile only, stores no password, token or wallet key, and grants no financial authority." },
        json, (r) => `Local profile ready for ${r.name}.\n${r.note}`);
      return 0;
    }
    if (action === "status") {
      const config = readConfig();
      print({ loggedIn: Boolean(config), mode: config?.auth ?? null, name: config?.name ?? null,
        network: config?.network ?? "stellar-testnet",
        note: "Hosted authentication is planned. Local profile only; no secret is stored." },
        json, (r) => r.loggedIn ? `Local profile: ${r.name} (${r.network}). ${r.note}` : `No local profile. Run caparra init. ${r.note}`);
      return 0;
    }
    if (action === "logout") {
      writeConfig({ network: "stellar-testnet", auth: "logged-out" });
      print({ loggedOut: true }, json, () => "Local profile cleared.");
      return 0;
    }
    throw new CaparraError("invalid_argument", "Use caparra auth login, auth status or auth logout.");
  }

  if (group === "transaction" && action === "create") {
    const result = core.prepareTransaction({
      template: flags.template, item: flags.item,
      amount: flags.amount === undefined ? undefined : Number(flags.amount),
      shipDays: flags["ship-days"] === undefined ? undefined : Number(flags["ship-days"]),
      confirmDays: flags["confirm-days"] === undefined ? undefined : Number(flags["confirm-days"]),
      confirm: Boolean(flags.confirm),
    });
    print(result, json, (r) =>
      `Draft prepared, nothing created.\n${r.draft.item} — ${r.draft.amount} ${r.draft.asset} (${r.draft.template})\nShip within ${r.draft.shipDays} days, confirm window ${r.draft.confirmDays} days.\nReview and sign as a human: ${r.createUrl}`);
    return 0;
  }
  if (group === "transaction" && action === "inspect") {
    const result = await core.getTransaction(target);
    print(result, json, (r) =>
      `Escrow ${r.escrowId}: ${r.state}\nAmount: ${r.amountDisplay}\nSeller: ${r.seller}\nBuyer: ${r.buyer ?? "none yet, open link"}\nVerify: ${r.verifyUrl}`);
    return 0;
  }
  if (group === "transaction" && action === "verify") {
    const result = await core.verifyTransaction(target);
    print(result, json, (r) =>
      `Verified on Stellar testnet. Escrow ${r.escrow.escrowId} is ${r.escrow.state}.\n${r.proofOfCommerce ? `Proof of Commerce: ${r.proofOfCommerce.title}, ${r.proofOfCommerce.outcome}. Timeline: ${r.proofOfCommerce.timeline}` : "No saved proof timeline for this reference."}\nExplorer: ${r.explorer}`);
    return 0;
  }
  if (group === "transaction" && action === "count") {
    const result = await core.escrowCount();
    print(result, json, (r) => `${r.escrowCount} escrows created on the testnet contract.`);
    return 0;
  }
  if (group === "transaction" && action === "recent") {
    const result = await core.recent(target ?? 5);
    print(result, json, (r) => r.escrows.length
      ? `Newest of ${r.totalEscrows} escrows, read live:\n${r.escrows.map((e) => `#${e.escrowId} ${e.state}, ${e.amountDisplay}`).join("\n")}`
      : "No escrows on the contract yet.");
    return 0;
  }
  if (group === "dispute" && action === "list") {
    const result = await core.listDisputes();
    print(result, json, (r) =>
      r.disputes.length
        ? r.disputes.map((d) => `Escrow ${d.escrowId}: ${d.state}${d.disputeDeadline ? `, arbiter deadline ${d.disputeDeadline}` : ""}`).join("\n")
        : `No disputed or resolved escrows in the first ${r.scanned} scanned.`);
    return 0;
  }
  if (group === "dispute" && action === "prepare") {
    const result = core.prepareDispute({ escrowId: target, reason: flags.reason, confirm: Boolean(flags.confirm) });
    print(result, json, (r) => `Dispute draft prepared for escrow ${r.escrowId}, nothing raised.\n${r.nextStep}`);
    return 0;
  }
  if (group === "evidence" && action === "verify") {
    const result = core.verifyEvidence({ evidenceText: flags.text, expectedHash: flags.hash });
    print(result, json, (r) =>
      `SHA 256: ${r.sha256}${r.matches === null ? "" : r.matches ? "\nMatch: evidence equals the recorded commitment." : "\nNo match."}\n${r.meaning}`);
    return 0;
  }
  if (group === "reputation" && action === "inspect") {
    const result = await core.reputation(target);
    print(result, json, (r) => r.scope === "address"
      ? `${r.address}\nSeller ${r.asSeller}, buyer ${r.asBuyer}, arbiter ${r.asArbiter}. Released ${r.released}, resolved ${r.resolved}, refunded ${r.refunded}, disputed ${r.disputed}.\n${r.note}`
      : `${r.scope === "live contract" ? "Live from the contract" : "Saved proof records (live read unavailable)"}: ${r.escrows} escrows, ${r.released} released, ${r.resolved} resolved, ${r.refunded} refunded, ${r.proofTransactions} proof transactions.\n${r.note}`);
    return 0;
  }
  if (group === "analytics") {
    const result = await core.merchantAnalytics(action);
    print(result, json, (r) => `Analytics scope: ${r.scope}. ${r.analyticsNote}`);
    return 0;
  }
  if (group === "assets") {
    const result = core.supportedAssets();
    print(result, json, (r) => r.assets.map((a) => `${a.code}: ${a.status}`).join("\n"));
    return 0;
  }
  if (group === "templates") {
    print({ templates: TEMPLATES }, json, (r) => r.templates.join("\n"));
    return 0;
  }

  throw new CaparraError("invalid_argument", `Unknown command: ${positional.join(" ")}. Run caparra --help.`);
}

const invokedDirectly = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (invokedDirectly) {
  run(process.argv.slice(2)).catch((err) => {
    const json = process.argv.includes("--json");
    const payload = { error: err.code ?? "error", message: err.message };
    process.stderr.write(json ? JSON.stringify(payload) + "\n" : `Caparra: ${err.message}\n`);
    process.exitCode = 1;
  });
}
