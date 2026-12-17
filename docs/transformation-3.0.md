# Caparra transformation record, 2026-12-17

Builds on Caparra 2.0. Contract unchanged and preserved:
CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ on Stellar
testnet, 36 of 36 contract tests, evidence 34 of 34 from 2.0.

## New in this pass

Implemented and tested: seven deal templates with milestones in
creation, passport and a Milestones page; Transaction Observatory
driven by real deal state; Agent Centre with seven bounded agents,
real permission checks and device audit history; local MCP server
over stdio with 8 read tools on live testnet and 2 prepare only action
tools, rate limiting, audit records and optional action token;
expanded competitor analysis covering SecureFlow, OpenEscrow,
SkillFlow, GigPay, Trustchain, Stellance, Trustless Work, Fliepe,
TrustBridge and Relyvora; legal footer with dynamic year and a third
party notices page; hero positioning updated.

Partial: milestones guide evidence and confirmation but the contract
settles in one release, with no partial milestone payout. Agent and
MCP approval requests are local records until a hosted service exists.

Planned: hosted API, hosted MCP endpoint with per user auth, hosted
agent service, USDC settlement, production seller claim.

Blocked: public layer (repo, hosting, registration, video) awaits the
user gate. Dependency audit remains unverified from 2.0.

## Verification

Production build passes. Connect tests 15 pass, 1 skipped. MCP tests
5 of 5 including live escrow count, status, passport and dispute
reads. Contract 36 of 36. Responsive 90 of 90 checks: 15 widths from
320 to 2560 across 6 routes, no horizontal overflow after a 320px
header fix. Simulation loop driven in browser, Observatory showed
funds secured after funding, Agent Centre permission check allowed
inside the grant, keyboard focus reaches navigation, footer year
renders dynamically. Screenshots in docs/3.0-*.png, both themes,
phone and desktop. Secret scan clean. Public interface exposes no raw
endpoints, internal paths, environment names or stack traces;
technical detail stays in the Developer Hub and verification views.
