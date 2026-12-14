import { CHART_COLOURS } from "../utils/chartTheme";
/**
 * Firm calculator: shared data, API calls and formatting.
 *
 * The firm counterpart of the household calculator's householdApi.js,
 * householdFigures.js and singleYear.js. Every firm component reads from
 * here, so the figures and words agree across the page.
 *
 * The service (api/server.py, port 3062) runs PolicyEngine UK's draft firm
 * rules for 2027-28. Fixtures of its answers are in ./fixtures.
 *
 * Sign convention: every tax amount is POSITIVE when the firm pays it, as
 * the service sends it. A rise in tax is bad for the firm, so the tone of a
 * tax change is the reverse of a household's income change: taxTone(+500)
 * is "is-loss" (amber), taxTone(-500) is "is-gain" (teal).
 */
import { MINUS, money, signedMoney } from "../components/household/singleYear";
import { CHART_VIEWS } from "../components/household/chartViews";
import { basePath } from "../lib/basePath.json";

export { MINUS, money, signedMoney, CHART_VIEWS };

export const YEAR = 2027;
export const YEAR_LABEL = "2027-28";

export const API_URL =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_FIRM_API_URL) || "http://localhost:3062";

/**
 * The shared copy (NEXT_PUBLIC_FIRM_STATIC=1) has no service: it reads the
 * service's answers for the example firms, saved by api/build_static.py
 * into public/firm-static. Only those firms can be shown.
 */
export const STATIC = typeof process !== "undefined" && process.env.NEXT_PUBLIC_FIRM_STATIC === "1";
const STATIC_DIR = `${basePath}/firm-static`;
export const STATIC_ONLY_MESSAGE = "This shared copy shows the example firms only. Entering your own firm needs the calculator service, which is not online yet.";

/** A firm's answers as one string, whatever the order of their keys. */
const answersKey = (inputs) => JSON.stringify(Object.keys(inputs).sort().map((key) => [key, inputs[key]]));

async function readStatic(file) {
  const response = await fetch(`${STATIC_DIR}/${file}`);
  if (!response.ok) throw new Error(STATIC_ONLY_MESSAGE);
  return response.json();
}

async function callStatic(path, body) {
  if (path === "/meta") return readStatic("meta.json");
  if (path === "/examples") return readStatic("examples.json");
  const meta = await readStatic("meta.json");
  const example = meta.examples.find((row) => answersKey(row.inputs) === answersKey(body.inputs));
  if (!example) throw new Error(STATIC_ONLY_MESSAGE);
  return readStatic(`calculate-${example.id}-${body.sweep}.json`);
}

async function call(path, body) {
  if (STATIC) return callStatic(path, body);
  const response = await fetch(`${API_URL}${path}`, body
    ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
    : undefined);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `The calculator service answered ${response.status}`);
  return data;
}

/** Current law, form options and the example firms (fixtures/meta.json). */
export const fetchMeta = () => call("/meta");
/** Each example firm's taxes under current law (fixtures/examples.json). */
export const fetchExamples = () => call("/examples", { policies: {} });
/** One firm under current law (fixtures/calculate-*.json): use the `baseline` values. */
export const fetchFirm = (inputs, sweep = "profit") => call("/calculate", { inputs, policies: {}, sweep });

/** The taxes, in table and chart order. "borne" taxes fall on the firm; VAT is collected from customers. */
export const TAXES = [
  { id: "corporation_tax", label: "Corporation tax", short: "Corporation tax", kind: "borne", icon: "Landmark" },
  { id: "employer_ni", label: "Employer National Insurance", short: "Employer NI", kind: "borne", icon: "Users" },
  { id: "apprenticeship_levy", label: "Apprenticeship Levy", short: "Levy", kind: "borne", icon: "GraduationCap" },
  { id: "business_rates", label: "Business rates", short: "Business rates", kind: "borne", icon: "Building2" },
  { id: "other", label: "Other taxes and levies", short: "Other", kind: "borne", icon: "Layers" },
  { id: "vat", label: "VAT", short: "VAT", kind: "collected", icon: "Receipt" },
];
export const BORNE_IDS = TAXES.filter((t) => t.kind === "borne").map((t) => t.id);
export const TAX_LABELS = Object.fromEntries(TAXES.map((t) => [t.id, t.label]));

/**
 * Chart colours for each tax, from the dashboard's chart palette
 * (src/utils/chartTheme.js); the agent building the charts may move these
 * onto chartTheme tokens, keeping one colour per tax.
 */
export const TAX_COLOURS = {
  corporation_tax: CHART_COLOURS.taxCorporation,
  employer_ni: CHART_COLOURS.taxEmployerNi,
  apprenticeship_levy: CHART_COLOURS.taxLevy,
  business_rates: CHART_COLOURS.taxRates,
  other: CHART_COLOURS.taxOther,
  vat: CHART_COLOURS.taxVat,
};

/** Tone of a change in tax: more tax is a loss to the firm. */
export function taxTone(change) {
  if (change === null || change === undefined || Number.isNaN(change)) return "is-muted";
  if (Math.abs(change) < 0.5) return "is-none";
  return change > 0 ? "is-loss" : "is-gain";
}

/** "+£1,200 more tax a year" / "£300 less tax a year" / "No change". */
export function taxChangeWords(change) {
  if (Math.abs(change) < 0.5) return "No change";
  return change > 0 ? `${money(change)} more tax a year` : `${money(-change)} less tax a year`;
}

/** Rates as the page shows them: 0.265 → "26.5%". */
export function pct(rate, digits = 1) {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return "–";
  const text = (rate * 100).toFixed(digits).replace(/\.0+$/, "");
  return `${rate < 0 ? MINUS : ""}${text.replace("-", "")}%`;
}
