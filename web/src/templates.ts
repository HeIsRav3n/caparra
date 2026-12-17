/** Configurable transaction templates on shared escrow infrastructure.
 * A template only pre-fills terms, milestones and evidence expectations.
 * Settlement always runs through the same contract state machine; a
 * template never creates a separate contract or new money rules. */
export interface Milestone { label: string; detail: string; }
export interface DealTemplate {
  id: string; name: string; audience: string; summary: string;
  itemPlaceholder: string; descriptionPrompt: string;
  shipDays: number; confirmDays: number; milestones: Milestone[];
  evidence: string[]; disputeNote: string;
}
export const DEAL_TEMPLATES: DealTemplate[] = [
  { id:"social-commerce", name:"Social Commerce", audience:"Sellers in chats and marketplaces",
    summary:"Protect a sale that started in a message thread. One link, funded before shipping, released on delivery.",
    itemPlaceholder:"Handmade tote bag", descriptionPrompt:"Size, colour, condition and delivery area.",
    shipDays:7, confirmDays:3,
    milestones:[{label:"Link shared",detail:"Seller sends the protected link in the chat."},{label:"Funds held",detail:"Buyer funds and the contract holds the amount."},{label:"Shipped",detail:"Seller ships and records evidence."},{label:"Delivered and released",detail:"Buyer confirms and the seller is paid."}],
    evidence:["Parcel photo","Courier receipt"], disputeNote:"Delivery evidence and the listing words are compared first." },
  { id:"freelance", name:"Freelance and Milestone Work", audience:"Designers, developers and consultants",
    summary:"Protect a project payment against agreed deliverables, with milestone checkpoints before confirmation.",
    itemPlaceholder:"Brand identity design package", descriptionPrompt:"Deliverables, file formats, revision rounds and delivery date.",
    shipDays:21, confirmDays:7,
    milestones:[{label:"Brief agreed",detail:"Scope and deliverables written into the deal."},{label:"Funds held",detail:"Client funds before work begins."},{label:"Work delivered",detail:"Files or links submitted as evidence references."},{label:"Accepted and released",detail:"Client confirms the deliverables match the brief."}],
    evidence:["Deliverable link","Source file fingerprint"], disputeNote:"The written brief decides scope disputes, not chat memory." },
  { id:"business-trade", name:"Business Trade", audience:"Suppliers and procurement teams",
    summary:"Purchase order style protection with inspection milestones before settlement.",
    itemPlaceholder:"500 units of packaging stock", descriptionPrompt:"Specification, quantity, inspection standard and delivery location.",
    shipDays:30, confirmDays:14,
    milestones:[{label:"Order agreed",detail:"Specification and quantity fixed in the terms."},{label:"Funds held",detail:"Buyer funds the full order amount."},{label:"Goods dispatched",detail:"Shipping documents recorded as evidence."},{label:"Inspected and released",detail:"Buyer inspects against specification, then confirms."}],
    evidence:["Invoice","Bill of lading","Inspection report"], disputeNote:"Inspection evidence against the stated specification decides." },
  { id:"professional-services", name:"Professional Services", audience:"Bookings and staged services",
    summary:"Protect a booking or service engagement with completion and cancellation terms stated up front.",
    itemPlaceholder:"Two day photography booking", descriptionPrompt:"Dates, location, what is included and cancellation terms.",
    shipDays:14, confirmDays:5,
    milestones:[{label:"Booking agreed",detail:"Dates and inclusions written into the deal."},{label:"Funds held",detail:"Client funds before the engagement."},{label:"Service completed",detail:"Provider records completion evidence."},{label:"Confirmed and released",detail:"Client confirms the service happened as agreed."}],
    evidence:["Completion note","Deliverables receipt"], disputeNote:"Cancellation terms stated at creation govern late changes." },
  { id:"equipment-rental", name:"Equipment Rental", audience:"Rental deposits and handovers",
    summary:"Hold a rental deposit against handover and return condition records.",
    itemPlaceholder:"Camera kit rental deposit", descriptionPrompt:"Equipment list, condition notes, rental period and return terms.",
    shipDays:3, confirmDays:7,
    milestones:[{label:"Rental agreed",detail:"Equipment and condition recorded."},{label:"Deposit held",detail:"Renter funds the deposit."},{label:"Handover recorded",detail:"Both sides record condition evidence."},{label:"Returned and released",detail:"Return confirmed and the deposit releases."}],
    evidence:["Handover photos","Condition report","Return photos"], disputeNote:"Condition evidence from handover and return is compared." },
  { id:"humanitarian", name:"Humanitarian Procurement", audience:"Aid and restricted purpose buying",
    summary:"Restricted purpose procurement with milestone evidence and a portable audit trail.",
    itemPlaceholder:"Relief supplies procurement", descriptionPrompt:"Purpose restriction, quantities, delivery point and reporting needs.",
    shipDays:45, confirmDays:14,
    milestones:[{label:"Purpose fixed",detail:"Restricted purpose written into the terms."},{label:"Funds held",detail:"Funder locks the procurement amount."},{label:"Supplies delivered",detail:"Delivery evidence recorded at the destination."},{label:"Verified and released",detail:"Confirmation releases payment to the supplier."}],
    evidence:["Delivery note","Recipient confirmation","Procurement invoice"], disputeNote:"Purpose restriction and delivery evidence govern the outcome." },
  { id:"digital-commerce", name:"Digital Commerce", audience:"Digital goods and licences",
    summary:"Protect digital deliverables and licence transfers with fingerprint evidence.",
    itemPlaceholder:"Software licence transfer", descriptionPrompt:"Product, licence scope, delivery method and support terms.",
    shipDays:2, confirmDays:5,
    milestones:[{label:"Terms agreed",detail:"Licence scope written into the deal."},{label:"Funds held",detail:"Buyer funds before transfer."},{label:"Delivered",detail:"Access or files delivered, fingerprint recorded."},{label:"Confirmed and released",detail:"Buyer confirms access works, then releases."}],
    evidence:["File fingerprint","Access confirmation"], disputeNote:"A fingerprint proves which file was delivered, not that it is fit for purpose. The terms decide." },
];
export function templateById(id: string | undefined): DealTemplate {
  return DEAL_TEMPLATES.find((t) => t.id === id) ?? DEAL_TEMPLATES[0];
}
