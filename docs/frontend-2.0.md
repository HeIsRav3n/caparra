# Caparra 2.0 frontend

Date: 2026-12-17. Positioning: **trust that travels with every
transaction**. Hero: "Every deal deserves protection." Testnet only,
nothing pushed, registered, or submitted. Deadline Tuesday 2026-12-29
20:00 UTC.

## Identity

Two interlocking curved forms around a protected passage, standing for
the two parties and the space the contract guards between them. No
shields, padlocks, coins, or chains. Variants ship in `web/public`:
`logo.svg`, `logo-dark.svg`, `logo-light.svg`, `logo-mono.svg`, and
`favicon.svg`. The in app mark is the same geometry as a component.

Dark theme is obsidian: background `#080A10`, secondary `#0D111B`,
surface `#121826`, elevated `#182131`, border `rgba(255,255,255,0.09)`,
cobalt `#668BFF`, ice `#83D7F2`, mint `#55C99A`, warning `#E8B96D`,
danger `#F07882`, text `#F4F6FC` and `#9AA6B8`. Light theme is a warm
ivory design of its own, not an inversion: background `#FAF6EE`, surface
`#FFFDF8`, cobalt `#2F55D4`, ice `#0B6E94`, mint `#146C4C`, text
`#161C2A` and `#455168`. Theme choice persists in local storage and
follows the device preference until the person picks.

Type is Sora for headlines, Geist Sans for interface, and IBM Plex Mono
for technical references, all self hosted through Fontsource packages
pinned in `web/package.json`, with system font fallbacks if a font file
fails. Amounts use tabular numerals. Glass is selective, on the header
and hero flow card. Critical financial information sits on solid
surfaces.

Computed contrast, both themes, every text pair at WCAG AA or better.
Dark text on background 18.31, muted on background 8.03, muted on
surface 7.19, button text on cobalt 6.23, ice link 12.22, mint 9.62,
warning 10.92, danger 7.27. Light text on background 15.79, muted on
background 7.41, muted on surface 7.85, white on cobalt 6.23, ice 5.31,
mint 5.94, warning 5.23, danger 6.02. Targets are at least 44px, inputs
are 16px, focus is a visible 3px outline, and reduced motion removes
animation and swaps the 3D core for a still image.

## Five systems

1. **Caparra Link.** Guided creation in five steps, details, parties,
   asset and amount, deadlines and dispute policy, and an agreement
   preview. Deadlines chosen in the flow reach the contract create call,
   clamped to contract caps. The created deal offers a QR code, copy, the
   native share sheet where available, and WhatsApp, Telegram, X, and
   email intents.
2. **Caparra Escrow.** The existing loop, preserved: labelled simulation,
   real testnet contract calls, cross device links read from chain with
   listing hash verification, open funding, DEMO path payment funding,
   and own wallet XDR signing with the H2 and H3 verification from the
   security audit.
3. **Deal Passport.** Unique passport id, contract and network, terms,
   asset and amount, funding and payout references, state history,
   evidence fingerprints with timestamps, dispute claim and answer,
   arbiter outcome through the event record, and a copyable verification
   link. Verified chain facts and submitted claims sit in separate,
   labelled blocks. In simulation the verified block says plainly that
   there are no chain facts. The public view carries no keys.
4. **Caparra Resolve.** Dispute category, explanation, evidence
   fingerprint submission computed locally with SHA 256, the other party
   answer, a neutral both sides layout, bounded arbiter authority stated,
   the 30 day dispute expiry with the half and half fallback disclosed
   before funding and in Resolve, and a plain statement that software
   never decides a dispute. Evidence files never upload. Statements and
   evidence are local to the device in this build, which the interface
   states.
5. **Caparra Signal.** Explainable indicators from real local and chain
   data only: missing seller contact or city, thin description, short
   shipping or confirmation windows, listing metadata mismatch or match,
   missing dispute or shipping evidence, unsupported or simulation
   assets, and a missing contract id. Each indicator states why it fired
   and its source. There is no trust score and no label on any person.

Caparra Connect was presented as planned on the Developers page and
Developer Hub when this record was written. Update 2026-12-17, Phase
6: the typed client, developer playground, and reference webhook and
idempotency code now ship in the repository, and both pages state
that status with the hosted API still labelled planned. See
`connect-api.md` and `verification-2.0.md`.

## Pages

Public: Home, How it works, For buyers, For sellers, Developers,
Security, Supported assets, FAQ, Terms, Privacy, Contact. App: Overview,
Create, My Transactions, Received Deals, Deal Passport, Disputes,
Signal, Developer Hub, Notifications, Settings. Routing stays hash
based with no added router. Overview and Notifications count only local
and chain data, with empty states, and simulation amounts are never
added to testnet amounts.

## Walletless honesty and custody

The interface separates four claims. No registration to start is true.
No connected wallet needed is true, with own wallet signing optional. No
Stellar account needed is not true under the hood, because every role
acts through a Stellar account that the demo creates in the browser. No
wallet at any stage is not claimed, because a payout lands in a Stellar
account that must be secured to keep or spend it, and the production
claim flow is planned, not built.

Custody while a deal runs belongs to the contract. Demo role keys live
in local storage and only sign role calls the contract authorises.
Links and role keys are bearer instruments until accounts are secured.
The demo arbiter key is generated on the seller device, disclosed in the
arbiter view and on the Security page. The asset registry in the app
mirrors `docs/assets.md`: XLM tested on testnet, DEMO a tested stand in,
Circle testnet USDC settlement script-proven in escrow 7 but not in the web picker, EURC simulation only.

## 3D core and motion

Three.js 0.180.0, pinned, lazy loaded with the hero only. A translucent
glass shell holds two curved metallic forms around a luminous mint core,
lit cobalt and ice, with gentle pointer parallax on fine pointers.
Reduced motion and missing WebGL render a still SVG core. Pixel ratio is
capped at 1.5 on small screens and 1.75 elsewhere. The scene pauses off
screen and on hidden tabs, and disposes geometry, materials, and the
renderer on unmount. Card entrance, button press feedback, and state
transitions use spring like easing and step aside for reduced motion.

## Verification

Build and typecheck pass. A headless Chromium drive of the full
simulation journey passed 51 checks before one test selector artifact on
the How page, verified separately: hero, 3D canvas, judge demo fund,
ship, confirm, claim, guided create with QR and share intents, dispute
with category, Resolve, evidence fingerprint, arbiter refund, all 19
public and app pages, theme persistence and toggle, no horizontal
overflow at 390 and 1280, and the reduced motion still core. The drive
found and fixed a real bug where the Continue button morphing into the
submit button submitted the create form early.

Testnet read sanity ran against the live contract through the same SDK
simulation call the app makes: escrow 0 is Released at 5 XLM with 100
basis point fee settling in the native SAC, escrow 1 is Resolved, and
the escrow count is 6, matching the evidence run. The headless browser
in this sandbox cannot tunnel to the Soroban RPC host, so the in browser
remote link showed its handled error state instead. That is an
environment limit, and the read path itself is verified.

Screenshots at 390 and 1280 in both themes for landing, create,
passport, and dispute live beside this file as `2.0-*.png` and were
inspected visually. Logo geometry, 3D form separation, and header
wrapping were corrected from that inspection and reshot.

## Weak spots

Resolve statements and evidence are local to one device, so the arbiter
on another device does not receive them through the app yet. The demo
arbiter is not independent. The claim flow is not a production securing
flow. USDC is not wired. Notifications are local events only, with no
push. The hero Three.js chunk is about 490 kB before gzip, lazy loaded
and never in the money path. The main bundle is about 355 kB before
gzip, with the Stellar SDK split into the on demand testnet chunk.
