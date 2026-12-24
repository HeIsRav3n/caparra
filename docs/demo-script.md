# Caparra demo video script

Length: 90 seconds. One take if possible. Two devices on screen or cut between them with a clear label for each role. Every claim spoken here is checkable in the README proof table or visible on screen during the take.

Setup before recording: the app running in testnet mode on the seller device, a second device ready to open the sale link as the buyer, a second escrow already funded and disputed for the dispute glimpse, the Deal Passport for the first escrow ready to open, the Developer Hub playground ready with escrow 0, and an explorer tab ready for the release hash. Full preparation sits in the recording checklist at the end.

## 30 second hook cut, record this first

0:00 Chat standoff. "She will not pay first. You will not ship first."
0:05 Fund the link on a second phone. "One link holds money until goods land."
0:12 MCP reads the same escrow. "Agents read and prepare. They can never sign, release or decide. Humans keep keys."
0:22 Explorer release hash. "Six escrows. Thirty four transactions. Caparra. Trust that travels with every transaction."
Then create, fund, ship, confirm, dispute, passport, close in 60 seconds.

## Beat 1. The pain. 0:00 to 0:08

On screen: a chat thread between a buyer and a seller. The buyer asks to pay on delivery. The seller asks for full payment before shipping. Hold on the standoff for two seconds. No app UI yet.

Spoken line: "She will not pay before delivery. You will not ship before payment. That standoff kills social sales every day."

## Beat 2. The answer in one line. 0:08 to 0:15

On screen: cut to the Caparra landing hero. Hook, proof strip and real testnet deal CTA in frame. No theme toggle beat.

Spoken line: "One Caparra link holds the money until delivery. No shared app, bank, country or wallet to start. Agents read and prepare. Humans sign. Contract decides."

## Beat 3. Create the link. 0:15 to 0:30

On screen, seller device, in this order:

1. Show testnet mode is on. Say nothing about simulation mode. The mode label must be readable in frame.
2. Create a sale. Type the item name, the price in testnet XLM, the ship deadline, the confirm window and the arbiter. Leave the buyer field empty and pause on it.
3. Submit the create call. Wait for the timeline to show the created state with its explorer hash.
4. Copy the sale link.

Spoken lines: "The seller creates one link. Item, price, deadlines, fee, arbiter. Notice what is missing. No buyer is named. Anyone with this link can fund it."

## Beat 4. Fund from a second device. 0:30 to 0:45

On screen, buyer device, in this order:

1. Paste or scan the link on the second device. The sale state loads from chain on a device that has never seen this sale.
2. Show the terms on screen: amount, fee, arbiter and deadlines, all visible before funding.
3. Fund the escrow. Wait for the funded state and its explorer hash in the timeline.
4. Cut back to the seller device. The same sale now shows funded.

Spoken lines: "The buyer opens the link on a second device. The terms are visible before a cent moves. She funds, and she becomes the buyer of record at fund time. The money now sits in the contract, not in a stranger account."

## Beat 5. Ship and confirm. 0:45 to 0:58

On screen, in this order:

1. Seller device: mark the sale shipped. The confirm window starts in the timeline.
2. Buyer device: confirm delivery.
3. Both devices: the released state appears, with the seller paid minus the disclosed 1 percent fee.

Spoken lines: "The seller ships because the money is locked. The buyer confirms because the goods arrived. The contract releases the funds, minus the fee both sides saw up front."

## Beat 6. Proof on the explorer. 0:58 to 1:08

On screen: tap the release hash in the timeline. The Stellar explorer opens on the release transaction. Zoom until the successful status and the contract address are readable. Hold for three seconds.

Spoken line: "Release proven by hash. That is a real testnet transaction against the deployed contract, and the README proof table links eight more."

## Beat 7. Passport, dispute, and the bound. 1:08 to 1:20

On screen: open the Deal Passport for the released escrow. Show verified chain facts separated from submitted claims. Then switch to the second escrow, prepared before recording, already funded and disputed. Show the frozen state and the Resolve record. Then, as arbiter, choose refund or release and resolve. The web control is all or nothing. Partial splits live in the contract and the evidence run, and the spoken line must not claim a split control on screen.

Spoken lines: "Every deal carries a passport, with verified facts separated from claims. If a deal goes wrong, either side disputes and the funds freeze. A named arbiter decides within thirty days. Silence past thirty days splits it half and half by contract, so money can never freeze forever. The arbiter never holds the money and cannot take it."

## Beat 8. Close with the wedge. 1:20 to 1:30

On screen: MCP or Developer Hub reads the same escrow just released, agent prepares the next step and stops before signing. Show passport JSON, then landing hook. End card: live link, repo URL after public flip, contract address.

Spoken lines: "Agents read and prepare over MCP. They never sign, release or decide. Escrow already exists, locked to one app, one country, one currency. Caparra is the open link. Trust that travels with every transaction."

## Lines we never say

* Never claim Caparra is first, and never claim the category is empty. EscrowPay, OPay Shield Pay, TrustLink, Handover, Confam and Commitment exist, and the README names them.
* Never say any currency. Say conversion by path payment into the settlement asset, XLM tested in the web app today, Circle testnet USDC settlement proven by script in escrow 7 but not in the web picker.
* Never claim a hosted API, webhook delivery, or mainnet. Connect is a client and playground in the repository.
* Never claim the demo arbiter is independent. The demo proves contract bounds.
* Never imply real money. This is testnet, and the mode label stays visible.
* Never promise legal availability everywhere. No country lock is a design property, not a licence.
* Never show a claim link secret, a demo key or any private key on screen.

## Recording checklist

Before the take:

* Run one full rehearsal in testnet mode and time it. The script only fits 90 seconds if create, fund, ship, confirm and resolve each confirm without long waits. If testnet is slow on the day, record the loop in segments and cut on state changes, keeping every hash visible.
* Prepare the dispute escrow in advance: created, funded and disputed, ready for the arbiter resolve in beat 7.
* Charge both devices, silence notifications, close unrelated tabs and clear any visible secrets, claim links or keys from the screen.
* Set screen text large enough that amounts, states and hashes read clearly at video resolution. Test with one short clip before the real take.
* Confirm the app shows Caparra branding and the tagline, and that testnet mode is selected and labelled on both devices.
* Confirm the second device can open a fresh link and fund it. This is the open funding proof, so it must work on camera, not only in rehearsal.
* Open the explorer in a ready tab and confirm the contract page loads.
* Write the exact item name and price used in the take on a note beside the camera, so spoken numbers match the screen.

During the take:

* Speak each line only while its action is visible. Proof on screen beats narration every time.
* Pause two seconds on each state change and three seconds on the explorer hash.
* Keep role labels clear when cutting between devices. The judge must always know who is acting.

After the take:

* Watch the full export once at normal speed. Check for errors, stray text, clipped amounts, unreadable hashes and any frame that shows a secret.
* Check the spoken claims against the screen. If a number or state does not match, rerecord that beat.
* Confirm the final length is 90 seconds or close enough that no beat feels rushed.
* Upload, open the public link in a private window, and confirm it plays without sign in.
* Paste the video URL into docs/submission.md and the DoraHacks form. Record only the final packaging build.
