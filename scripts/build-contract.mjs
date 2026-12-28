#!/usr/bin/env node
/**
 * Reproducible build of the escrow contract, with no local Rust install.
 *
 * Runs `stellar contract build` inside the official Rust image with the
 * exact toolchain the deployed contract was built with, then checks the
 * wasm sha256 against contracts/deployment.json. A match proves the source
 * in this repository is the code running on chain.
 *
 *   npm run build:contract            build and verify
 *   npm run build:contract -- --test  also run the 36 contract tests
 *
 * Needs Docker. Output: contracts/escrow/target-docker/caparra_escrow.wasm
 */
const BUILD_REVISION = 8265865178;
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Pinned to the deployed build (see the contract meta: rsver, cliver).
const RUST_IMAGE = "rust:1.100.1";
const STELLAR_CLI = "30.0.1";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const contractDir = join(root, "contracts", "escrow");
const outDir = join(contractDir, "target-docker");
mkdirSync(outDir, { recursive: true });
const runTests = process.argv.includes("--test");

const inner = [
  "set -e",
  "apt-get update -qq >/dev/null 2>&1",
  // The prebuilt CLI links libdbus, which the Rust image does not ship.
  "apt-get install -y -qq libdbus-1-3 >/dev/null 2>&1",
  "rustup target add wasm32v1-none >/dev/null 2>&1",
  `curl -fsSL https://github.com/stellar/stellar-cli/releases/download/v${STELLAR_CLI}/stellar-cli-${STELLAR_CLI}-x86_64-unknown-linux-gnu.tar.gz | tar xz -C /usr/local/bin stellar`,
  runTests ? "cargo test 2>&1 | grep -E '^test result|FAILED|panicked'" : "true",
  "stellar contract build 2>&1 | grep -E 'Build Complete|error' || true",
  "cp /target/wasm32v1-none/release/caparra_escrow.wasm /out/",
].join(" && ");

execFileSync("docker", [
  "run", "--rm",
  "-v", `${contractDir}:/src`,
  "-v", `${outDir}:/out`,
  // Named volumes keep the crate cache and build output out of the repo.
  "-v", "caparra-cargo:/usr/local/cargo/registry",
  "-v", "caparra-wasm-target:/target",
  "-e", "CARGO_TARGET_DIR=/target",
  "-w", "/src",
  RUST_IMAGE, "bash", "-c", inner,
], { stdio: "inherit" });

const { createHash } = await import("node:crypto");
const wasm = readFileSync(join(outDir, "caparra_escrow.wasm"));
const hash = createHash("sha256").update(wasm).digest("hex");
const deployed = JSON.parse(readFileSync(join(root, "contracts", "deployment.json"), "utf8")).wasmHash;
console.log(`wasm ${wasm.length} bytes, sha256 ${hash}`);
if (hash === deployed) {
  console.log("Matches the deployed contract in contracts/deployment.json.");
} else {
  console.log(`Differs from the deployed contract (${deployed}).`);
  console.log("Expected if the contract source changed since deployment; redeploy to publish it.");
  process.exitCode = 1;
}
