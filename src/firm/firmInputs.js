// The firm form's answers: the starting values, the six steps' fields (as
// the household form's FORM_GROUPS, householdInputs.js), and the checks the
// page makes before it asks the calculator.
//
// The answers are the service's own inputs (meta.default_inputs): numbers
// and booleans, a share of turnover as a fraction (0.3 is 30%). A field
// whose text does not read as a number holds that text instead, so that
// inputProblems names it and Calculate waits.
import meta from "./fixtures/meta.json";
import { parseAmount } from "../components/household/householdApi";
import { YEAR_LABEL, money as pounds } from "./firmData";

export { parseAmount };

/** Every answer starts at a typical value: the service's own defaults. */
export const DEFAULT_INPUTS = Object.freeze({ ...meta.default_inputs });

export const YES_NO = [
  { value: true, label: "Yes" },
  { value: false, label: "No" },
];

const NO_YES = [
  { value: false, label: "No" },
  { value: true, label: "Yes" },
];

/** Legal forms that pay income tax on profit, not corporation tax. */
export const UNINCORPORATED = ["SOLE_TRADER", "PARTNERSHIP", "OTHER"];

// Bounds wide enough for a large firm: the retail chain's turnover is £60m
const MOST = 10_000_000_000;

const money = (key, label, extra = {}) => ({ key, label, kind: "money", suffix: "a year", min: 0, max: MOST, ...extra });
const share = (key, label, hint) => ({ key, label, kind: "percent", suffix: "%", min: 0, max: 1, hint });
const count = (key, label, max, extra = {}) => ({ key, label, kind: "count", min: 0, max, ...extra });

/** A typed or stored answer as a number (NaN when it is not one). */
export const numberOf = (value) => (typeof value === "number" ? value : parseAmount(value));

/**
 * The steps, top to bottom, as the household form's FORM_GROUPS: a key, a
 * title, one line under it and the step's fields. A field is a choice
 * (`options`, joined tiles), a `select`, a count (`kind: "count"`, with −
 * and +), an amount (`kind: "money"`, £) or a share of turnover
 * (`kind: "percent"`, typed as 0 to 100 and held as 0 to 1). `optionsFrom`
 * takes a choice's options from meta (FirmForm's `meta` prop), the fixture's
 * until then. `shown(inputs)` hides a field the answers make irrelevant;
 * an `optional` field left empty counts as 0.
 */
export const FORM_GROUPS = [
  {
    key: "firm",
    title: "Your firm",
    hint: "Its legal form, where it is, and how it is set up.",
    open: true,
    fields: [
      {
        key: "legal_form",
        label: "Legal form",
        kind: "choice",
        optionsFrom: "legal_forms",
        options: meta.legal_forms,
        // Tiles two across: "Limited company" is too long for a quarter of a box
        layout: "grid",
        hint: "Sole traders, partnerships and other unincorporated firms pay income tax on profit, not corporation tax, so none is worked out here. For a sole trader or partnership the result shows an illustrative figure for the owners' income tax and National Insurance, apart from the firm's taxes.",
        // Only a company asks about a single director: another form forgets the answer
        alsoSets: (value) => (value === "COMPANY" ? {} : { single_director: false }),
      },
      {
        key: "sector",
        label: "Sector",
        kind: "select",
        optionsFrom: "sectors",
        options: meta.sectors,
        hint: "Its main activity (SIC 2007 section). Used to compare your firm with others; it does not change the taxes.",
      },
      { key: "region", label: "Region", kind: "select", optionsFrom: "regions", options: meta.regions },
      {
        key: "ni_district",
        label: "District council",
        kind: "select",
        optionsFrom: "ni_districts",
        options: meta.ni_districts,
        shown: (inputs) => inputs.region === "NORTHERN_IRELAND",
      },
      {
        key: "single_director",
        label: "Only employee is a director",
        kind: "choice",
        options: NO_YES,
        hint: "A company whose only paid employee is a director cannot claim the Employment Allowance.",
        shown: (inputs) => inputs.legal_form === "COMPANY",
      },
      count("associated_companies", "Associated companies", 1_000, {
        hint: "Other companies under the same control. They share the corporation tax profit limits.",
      }),
      { key: "charity", label: "Charity", kind: "choice", options: NO_YES, hint: "Changes business rates only: charity rate relief." },
    ],
  },
  {
    key: "sales",
    title: "Sales",
    hint: "What the firm sells and buys, excluding VAT.",
    open: true,
    fields: [
      money("turnover", "Turnover", { hint: "Sales, excluding VAT" }),
      share("zero_rated_share", "Zero-rated sales", "Share of turnover at 0% VAT, such as most food, children's clothes and exports"),
      share("reduced_rated_share", "Reduced-rate sales", "Share of turnover at 5% VAT, such as home energy"),
      share("exempt_share", "VAT-exempt sales", "Share of turnover exempt from VAT, such as insurance and finance"),
      money("vatable_purchases", "Purchases you pay VAT on", { hint: "Excluding VAT. A registered firm reclaims the VAT on them." }),
      {
        key: "voluntarily_registered",
        label: "Registered for VAT voluntarily",
        kind: "choice",
        options: NO_YES,
        hint: "Registered although taxable turnover is under the threshold",
      },
    ],
  },
  {
    key: "staff",
    title: "Staff",
    hint: "Employees and their pay, for employer National Insurance.",
    open: true,
    fields: [
      count("employees", "Employees", 1_000_000, { hint: "Including directors on the payroll" }),
      money("paybill", "Paybill", { hint: "Pay before tax for all employees, excluding employer National Insurance and employer pension contributions" }),
      { key: "claims_employment_allowance", label: "Claims the Employment Allowance", kind: "choice", options: YES_NO },
      money("benefits_in_kind", "Benefits in kind", { optional: true, hint: "Optional: the taxable value of company cars and other benefits" }),
    ],
  },
  {
    key: "profit",
    title: "Profit",
    hint: "Profits for corporation tax, and research spending.",
    open: true,
    fields: [
      money("profit", "Taxable trading profit", {
        min: -MOST,
        hint: "Before capital allowances. For a loss, enter a minus sign, such as −50,000.",
      }),
      money("non_trading_profits", "Non-trading profits", { optional: true, hint: "Optional: such as interest received" }),
      money("losses_brought_forward", "Losses brought forward", {
        suffix: undefined,
        optional: true,
        hint: "Optional: trading losses from earlier years, not yet used",
      }),
      money("rd_spend", "Research and development spending", { hint: "Qualifying R&D costs" }),
      {
        key: "is_sme",
        label: "Small or medium-sized for R&D",
        kind: "choice",
        options: YES_NO,
        hint: "Under 500 staff, with turnover up to €100m or a balance sheet up to €86m",
        shown: (inputs) => numberOf(inputs.rd_spend) > 0,
      },
    ],
  },
  {
    key: "investment",
    title: "Investment",
    hint: `New assets bought in ${YEAR_LABEL}, for capital allowances. Leave at 0 if none.`,
    fields: [
      money("plant_machinery", "New plant and machinery (main rate)", { suffix: "in the year", optional: true }),
      money("special_rate_plant", "New special-rate plant", {
        suffix: "in the year",
        optional: true,
        hint: "Such as long-life assets and integral features",
      }),
      money("structures", "New buildings and structures", { suffix: "in the year", optional: true }),
    ],
  },
  {
    key: "premises",
    title: "Premises",
    hint: "The property the firm occupies, for business rates.",
    fields: [
      money("rateable_value", "Rateable value", { suffix: undefined, hint: "0 if you work from home" }),
      {
        key: "rhl_property",
        label: "Retail, hospitality or leisure property",
        kind: "choice",
        options: NO_YES,
        hint: "England only",
      },
      count("n_properties", "Properties", 100_000, {
        min: 1,
        hint: "How many properties the rateable value covers. Properties are taken to be the same size: each is rated on its share of the total.",
      }),
      {
        key: "occupied",
        label: "Occupied",
        kind: "choice",
        options: YES_NO,
        hint: "No if the property stands empty. Empty-property relief is modelled in England only.",
      },
      {
        key: "property_before_2026",
        label: "In this property before April 2026",
        kind: "choice",
        options: YES_NO,
        hint: "The 2026 revaluation: an existing property in England pays the 1p Transitional Relief Supplement in 2027-28. Its rateable value then is taken to be the same as now.",
        shown: (inputs) => numberOf(inputs.rateable_value) > 0,
      },
    ],
  },
];

/** Every field, in the form's order. */
export const FORM_FIELDS = FORM_GROUPS.flatMap((group) => group.fields);

const isShown = (field, inputs) => !field.shown || field.shown(inputs);
const isEmpty = (value) => typeof value === "string" && value.trim() === "";
const SHARES = ["zero_rated_share", "reduced_rated_share", "exempt_share"];

function fieldProblem(field, value) {
  if (isEmpty(value)) return field.optional ? null : "Enter a number";
  const number = numberOf(value);
  if (!Number.isFinite(number)) return "Enter a number";
  if (field.kind === "count") {
    if (!Number.isInteger(number)) return "Enter a whole number";
    if (number < field.min || number > field.max) return `Enter a whole number from ${field.min.toLocaleString("en-GB")} to ${field.max.toLocaleString("en-GB")}`;
  }
  if (field.kind === "percent" && (number < 0 || number > 1 + 1e-9)) return "Enter a percentage from 0 to 100";
  if (field.kind === "money") {
    if (number < field.min) return "Enter £0 or more";
    if (number > field.max) return `Enter an amount up to ${pounds(field.max)}`;
  }
  return null;
}

/**
 * What the page refuses before asking, by field key: an answer that is not
 * a number, a negative amount where none can be, a count that is not whole,
 * a share outside 0 to 100%, and shares of turnover adding to more than
 * 100%. Hidden fields are not checked. Values may be numbers or typed text.
 */
export function inputProblems(inputs) {
  const problems = {};
  for (const field of FORM_FIELDS) {
    if (field.kind !== "money" && field.kind !== "count" && field.kind !== "percent") continue;
    if (!isShown(field, inputs)) continue;
    const problem = fieldProblem(field, inputs[field.key]);
    if (problem) problems[field.key] = problem;
  }
  const shares = SHARES.map((key) => numberOf(inputs[key]));
  if (SHARES.every((key) => !problems[key]) && shares.every(Number.isFinite)) {
    // In whole hundredths of a per cent, so that 33.33 + 33.33 + 33.34 is 100
    const total = shares.reduce((sum, value) => sum + Math.round(value * 10_000), 0);
    if (total > 10_000) {
      const last = [...SHARES].reverse().find((key) => numberOf(inputs[key]) > 0) ?? SHARES[SHARES.length - 1];
      problems[last] = "Zero-rated, reduced-rate and exempt sales add up to more than 100% of turnover";
    }
  }
  return problems;
}

/**
 * Answers that look unlikely, by field key: a warning under the field that
 * does not stop Calculate. One for each field at most, and none on a field
 * the page already refuses.
 */
export function inputWarnings(inputs) {
  const warnings = {};
  const problems = inputProblems(inputs);
  const ok = (key) => !problems[key] && Number.isFinite(numberOf(inputs[key]));
  const employees = numberOf(inputs.employees);
  const paybill = numberOf(inputs.paybill);
  if (ok("employees") && ok("paybill") && employees > 0) {
    if (paybill === 0) {
      warnings.paybill = "You have employees but no paybill, so employer National Insurance will be £0.";
    } else if (paybill / employees < 5_000) {
      warnings.paybill = "That is under £5,000 a year for each employee. Enter the year's pay for all your staff.";
    }
  }
  if (inputs.legal_form === "COMPANY" && inputs.single_director === true && ok("employees") && employees > 1) {
    warnings.employees = "You said the only employee is a director, but entered more than one employee.";
  }
  if (UNINCORPORATED.includes(inputs.legal_form) && ok("associated_companies") && numberOf(inputs.associated_companies) > 0) {
    warnings.associated_companies = "Associated companies change only corporation tax, which a sole trader or partnership does not pay.";
  }
  if (ok("employees") && ok("paybill") && employees === 0 && paybill > 0) {
    warnings.employees = "You entered a paybill but no employees. Enter how many people it pays.";
  }
  return warnings;
}
