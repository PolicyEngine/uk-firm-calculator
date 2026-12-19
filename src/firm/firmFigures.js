/**
 * The firm's figures that the result card, the table and the sector
 * comparison share: the taxes it bears in whole pounds that add up, its
 * largest tax, and the words for its legal form.
 */
import { consistentRound } from "../components/household/singleYear";
import { BORNE_IDS, TAX_COLOURS, taxTone } from "./firmData";

export const LEGAL_FORM_LABELS = {
  COMPANY: "Limited company",
  SOLE_TRADER: "Sole trader",
  PARTNERSHIP: "Partnership",
  OTHER: "Other (unincorporated)",
};

/** "is-gain", "is-loss" or "is-zero" for an amount of tax, from its whole pounds (the table's classes). */
export const toneClass = (change) => {
  const tone = taxTone(Math.round(change ?? 0));
  return tone === "is-none" || tone === "is-muted" ? "is-zero" : tone;
};

// "Corporation tax" -> "corporation tax"; "Employer National Insurance" keeps its capitals
export const inSentence = (label) => (/[A-Z]/.test(label.slice(1)) ? label : label.charAt(0).toLowerCase() + label.slice(1));

/** Whether the firm pays income tax on its profit in place of corporation tax (a sole trader or partnership). */
export const paysIncomeTax = (result) => result?.flags?.pays_corporation_tax === false;

/**
 * Whether the result shows the owners' illustrative income tax and National
 * Insurance apart (a sole trader or partnership; the model has none for
 * other unincorporated firms).
 */
export const ownersTaxShown = (result) => paysIncomeTax(result) && ["SOLE_TRADER", "PARTNERSHIP"].includes(result?.inputs?.legal_form);

/**
 * The taxes the firm bears in whole pounds that add up to the rounded
 * total (consistentRound), in TAXES order: every one, £0 ones too, with
 * its label and colour.
 *
 * @returns {{total: number, rows: Array<{id, label, amount, rounded, colour}>}}
 */
export function borneParts(result) {
  const byId = new Map((result.taxes ?? []).map((tax) => [tax.id, tax]));
  const taxes = BORNE_IDS.map((id) => byId.get(id)).filter(Boolean);
  const total = Math.round(result.totals.borne.baseline);
  const rounded = consistentRound(
    taxes.map((tax) => tax.baseline),
    total,
  );
  return {
    total,
    rows: taxes.map((tax, index) => ({
      id: tax.id,
      label: tax.label,
      amount: tax.baseline,
      rounded: rounded[index],
      colour: TAX_COLOURS[tax.id],
    })),
  };
}

/** The tax that is most of the total (by size), or null when every one is £0. */
export function largestTax(parts) {
  const paying = parts.rows.filter((row) => row.rounded !== 0);
  if (!paying.length) return null;
  return paying.reduce((a, b) => (Math.abs(b.rounded) > Math.abs(a.rounded) ? b : a));
}

