import { useMemo, useRef, useState } from "react";
import { Info, Landmark, PieChart, TrendingDown, TrendingUp, Users, Wallet } from "lucide-react";
import ChartDownloadMenu from "../components/ChartDownloadMenu";
import ChartMoreInfo from "../components/ChartMoreInfo";
import ControlBar from "../components/ControlBar";
import SectionHeading from "../components/SectionHeading";
import TitleIcon from "../components/TitleIcon";
import Tip from "../components/Tip";
import { RowLegend } from "../components/household/EarningsChart";
import { buildChartCsv } from "../utils/chartCsv";
import { BORNE_IDS, MINUS, TAXES, TAX_COLOURS, YEAR_LABEL, money, pct } from "./firmData";
import { inSentence } from "./firmFigures";
import "../components/household/IncomePosition.css";
import "./FirmSectorPosition.css";

/*
 * "Where your firm sits": the firm beside the other firms in its sector and
 * in the UK, as the household calculator's "Where you sit" section
 * (WhereYouSit.jsx) is for a household. The service's `position` block
 * holds, for each measure, the firm's value, its percentile among the
 * sector's firms and among all UK firms, and each distribution's
 * quantiles; the sector's and the UK's firms by staff band; and each
 * group's mix of taxes. The data are experimental: a draft sample of firms
 * with 2024-25 figures, taxed under the 2027-28 draft rules.
 */

export const SECTION_ID = "firm-where-you-sit";
export const SOURCE_NOTE =
  "Experimental draft data: the comparison uses PolicyEngine's draft sample of UK firms, weighted to UK businesses registered for VAT or PAYE. Their figures are 2024-25 values, not uprated, taxed under an earlier version of the 2027-28 draft rules than your firm's result, so the percentiles are approximate.";

/** The measures in three groups, in the strips' order. */
export const MEASURE_GROUPS = [
  { id: "size", label: "Size", ids: ["turnover", "employees"] },
  { id: "business", label: "Business", ids: ["profit_margin", "pay_share", "turnover_per_employee"] },
  { id: "tax", label: "Tax", ids: ["taxes_borne", "tax_share_turnover", "tax_per_employee", "ct_effective_rate"] },
];

/** The staff bands, in order, as the page writes them. */
export const BANDS = [
  { id: "0", label: "None", words: "no employees" },
  { id: "1-9", label: "1–9", words: "1 to 9 staff" },
  { id: "10-49", label: "10–49", words: "10 to 49 staff" },
  { id: "50-249", label: "50–249", words: "50 to 249 staff" },
  { id: "250+", label: "250+", words: "250 or more staff" },
];

// The quantiles' levels: p5 to p95, every 5
const LEVELS = Array.from({ length: 19 }, (_, index) => 5 * (index + 1));

/* ------------------------------------------------------------------ */
/* Figures and words                                                    */
/* ------------------------------------------------------------------ */

/** "£2.4m", "£458k", "£9,987": an amount short enough for a scale. */
export function shortMoney(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "–";
  const size = Math.abs(value);
  const sign = value < 0 ? MINUS : "";
  if (size >= 1e6) return `${sign}£${(size / 1e6).toFixed(1).replace(/\.0$/, "")}m`;
  if (size >= 1e5) return `${sign}£${Math.round(size / 1e3)}k`;
  return money(value);
}

/** A measure's value as the page writes it: an amount, a count or a share. */
export function formatValue(kind, value, { short = false } = {}) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "–";
  if (kind === "money") return short ? shortMoney(value) : money(value);
  if (kind === "share") return pct(value, 1);
  // A count: whole, but a median of 2.5 people keeps its half
  const rounded = Math.abs(value) < 10 ? Math.round(value * 10) / 10 : Math.round(value);
  return rounded.toLocaleString("en-GB");
}

/**
 * Where a value falls among a distribution's quantiles (p5 to p95), as a
 * percentile: between two quantiles in a straight line, the middle of a
 * run of equal ones, 2.5 below the lowest and 97.5 above the highest.
 */
export function percentileAmong(value, quantiles) {
  if (!Number.isFinite(value) || !quantiles?.length) return null;
  const equal = LEVELS.filter((_, index) => quantiles[index] === value);
  if (equal.length) return (equal[0] + equal[equal.length - 1]) / 2;
  if (value < quantiles[0]) return 2.5;
  if (value > quantiles[quantiles.length - 1]) return 97.5;
  const index = quantiles.findIndex((q, k) => k < quantiles.length - 1 && q < value && quantiles[k + 1] > value);
  if (index < 0) return 50;
  const [lo, hi] = [quantiles[index], quantiles[index + 1]];
  return LEVELS[index] + (5 * (value - lo)) / (hi - lo);
}

// Two figures the page would write the same: within half a pound, a
// twentieth of a person or a two-hundredth of a percentage point
const TOLERANCE = { money: 0.5, count: 0.05, share: 0.00005 };
const same = (kind, a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= (TOLERANCE[kind] ?? 1e-9);

/**
 * Where the firm's figure sits in a group (`measure.sector` or
 * `measure.all`): its percentile, for the dot; `tie`, when the figure is
 * the median itself, shared by a run of firms around the middle (a café's
 * 19% corporation tax rate, the small profits rate, where the median is
 * 19% too); and `below` or `above`, when it is beyond the 5th or 95th
 * percentile, the ends of the line. A run of equal quantiles away from
 * the middle puts the dot at the run's middle. Null without a figure.
 */
export function placeIn(measure, side) {
  if (measure?.value === null || measure?.value === undefined || !side) return null;
  const { kind, value } = measure;
  const quantiles = side.quantiles ?? [];
  const run = LEVELS.filter((_, index) => same(kind, quantiles[index], value));
  const tie = same(kind, side.p50, value) || (run.length > 0 && run[0] <= 50 && run[run.length - 1] >= 50);
  const percentile = tie ? 50 : run.length ? (run[0] + run[run.length - 1]) / 2 : side.percentile;
  const [low, high] = [quantiles[0], quantiles[quantiles.length - 1]];
  const below = quantiles.length ? value < low && !same(kind, value, low) : percentile < 5;
  const above = quantiles.length ? value > high && !same(kind, value, high) : percentile > 95;
  // A run of firms with the same figure away from the middle (£0, no staff): its first and last percentile
  const shared = !tie && run.length > 1 ? [run[0], run[run.length - 1]] : null;
  return { percentile, tie, below, above, shared };
}

/**
 * The verdict chip: "Low" below the 25th percentile, "Typical" from the
 * 25th to the 75th, "High" above the 75th, with "bottom 5%" and "top 5%"
 * at the ends, and "Typical: same as most" for a figure that is the median.
 */
export function verdict(place) {
  if (!place) return null;
  if (place.tie) return { band: "typical", label: "Typical", note: "same as most" };
  const p = place.percentile;
  if (place.above || p >= 95) return { band: "high", label: "High", note: "top 5%" };
  if (place.below || p <= 5) return { band: "low", label: "Low", note: "bottom 5%" };
  if (p > 75) return { band: "high", label: "High" };
  if (p < 25) return { band: "low", label: "Low" };
  return { band: "typical", label: "Typical" };
}

/** "1st", "22nd", "93rd", "11th". */
export function ordinal(number) {
  const n = Math.round(number);
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th";
  return `${n}${suffix}`;
}

/** The chip's tooltip: the exact percentile, or that the figure is the median. */
export function verdictDetail(place, measure, side, noun) {
  if (!place) return null;
  if (place.tie) return `The same as most ${noun}: the median is also ${formatValue(measure.kind, side.p50)}.`;
  const median = `The median is ${formatValue(measure.kind, side.p50)}.`;
  if (place.shared) {
    const [first, last] = place.shared;
    return `Many ${noun} have the same figure, from about the ${ordinal(first)} to the ${ordinal(last)} percentile. ${median}`;
  }
  const p = Math.min(99, Math.max(1, Math.round(place.percentile)));
  const words = p >= 50 ? `higher than ${p}% of ${noun}` : `lower than ${100 - p}% of ${noun}`;
  return `About the ${ordinal(p)} percentile: ${words}. ${median}`;
}

/** The verdict in a sentence, in the chip's bands: "higher than 92% of …", "typical of …", "the same as most …". */
function bandWords(place, noun) {
  const chip = verdict(place);
  if (!chip) return null;
  if (place.tie) return `the same as most ${noun}`;
  if (place.shared && chip.band !== "typical") return `among the ${chip.band === "high" ? "highest" : "lowest"} of ${noun}`;
  const p = Math.min(99, Math.max(1, Math.round(place.percentile)));
  if (chip.band === "high") return `higher than ${p}% of ${noun}`;
  if (chip.band === "low") return `lower than ${100 - p}% of ${noun}`;
  return `typical of ${noun}`;
}

/** "construction firms", "information and communication firms". */
export const sectorNoun = (position) => `${inSentence(position.sector.label)} firms`;

/** The firms the comparison covers, in round words: "about 449,000", "about 2.9 million". */
export function aboutFirms(count) {
  if (!Number.isFinite(count)) return "the";
  if (count >= 1e6) return `about ${(count / 1e6).toFixed(1).replace(/\.0$/, "")} million`;
  if (count >= 1e4) return `about ${(Math.round(count / 1e3) * 1e3).toLocaleString("en-GB")}`;
  return count.toLocaleString("en-GB");
}

/** Why a measure has no value for this firm. */
function notApplicable(id, result) {
  const inputs = result.inputs ?? {};
  if (["pay_share", "turnover_per_employee", "tax_per_employee"].includes(id) && !(inputs.employees > 0)) {
    return "Not applicable: the firm has no employees";
  }
  if (id === "ct_effective_rate") {
    if (result.flags?.pays_corporation_tax === false) return "Not applicable: the firm pays income tax, not corporation tax";
    if (!(inputs.profit > 0)) return "Not applicable: the firm makes no profit";
  }
  if (["profit_margin", "pay_share", "tax_share_turnover"].includes(id) && !(inputs.turnover > 0)) {
    return "Not applicable: the firm has no turnover";
  }
  return "Not applicable";
}

/* ------------------------------------------------------------------ */
/* What stands out                                                      */
/* ------------------------------------------------------------------ */

const ratioWords = (ratio) => {
  if (ratio >= 1.5) return `about ${ratio < 10 ? ratio.toFixed(1).replace(/\.0$/, "") : Math.round(ratio)} times`;
  if (ratio <= 0.5) return "less than half";
  if (ratio <= 0.67) return "about two-thirds of";
  return null;
};

/** The main reason for a low or high corporation tax rate on profit, from the firm's own answers and parts. */
function corporationTaxReason(result, high) {
  const inputs = result.inputs ?? {};
  const ct = (result.taxes ?? []).find((tax) => tax.id === "corporation_tax");
  const part = (variable) => ct?.children?.find((child) => child.variable === variable)?.baseline ?? 0;
  const taxable = part("firm_taxable_profit");
  if (high) {
    // Above the small profits rate: the marginal relief band, or the main rate
    if (taxable >= 250000) return `it pays the 25% main rate on its ${money(taxable)} of taxable profits`;
    if ((inputs.associated_companies ?? 0) > 0) return "associated companies share its £50,000 and £250,000 limits";
    if (taxable > 50000) return `its ${money(taxable)} of taxable profits are in the band where the rate rises from 19% towards 25%`;
    return null;
  }
  const investment = (inputs.plant_machinery ?? 0) + (inputs.special_rate_plant ?? 0) + (inputs.structures ?? 0);
  if (investment > 0 && taxable < (inputs.profit ?? 0)) {
    const what = inputs.plant_machinery > 0 ? "plant and machinery" : "investment";
    return `capital allowances on its ${money(investment)} of new ${what} cut its taxable profits to ${money(taxable)}`;
  }
  if ((inputs.losses_brought_forward ?? 0) > 0) return `${money(inputs.losses_brought_forward)} of losses brought forward cut its taxable profits`;
  const relief = part("firm_marginal_relief");
  if (relief > 0) return `marginal relief takes ${money(relief)} off`;
  const rdCredit = part("firm_rd_expenditure_credit");
  if (rdCredit > 0) return `the R&D expenditure credit takes ${money(rdCredit)} off`;
  return null;
}

// "Business rates are", "Corporation tax is"
const isAre = (label) => (/rates$|levies$/i.test(label) ? "are" : "is");

// The most that What stands out says
const MOST_INSIGHTS = 3;

/**
 * Up to three short sentences on what stands out, each with its icon, in
 * this order: the taxes the firm bears against the sector's median firm;
 * corporation tax on its profit when it is low or high, and why; its mix
 * of taxes; the most unusual of its other measures; its size. Percentile
 * words use the verdict chips' bands. Neutral: what is so, not what
 * should be.
 *
 * @returns {Array<{id: string, icon: string, text: string}>}
 */
export function sectorInsights(result) {
  const position = result.position;
  const noun = sectorNoun(position);
  const medianFirm = `the median ${noun.replace(/ firms$/, " firm")}'s`;
  const byId = Object.fromEntries(position.measures.map((measure) => [measure.id, measure]));
  const insights = [];
  const mentioned = new Set(["taxes_borne", "ct_effective_rate", "employees"]);
  const inputs = result.inputs ?? {};

  // Taxes borne against the sector's median firm
  const borne = byId.taxes_borne;
  const borneplace = borne ? placeIn(borne, borne.sector) : null;
  if (borne?.value > 0 && borne.sector.p50 > 0 && borneplace) {
    // In the chip's bands: typical, or a ratio to the median firm's only when it points the chip's way
    const band = verdict(borneplace).band;
    const ratio = borne.value / borne.sector.p50;
    const ratioSaid = (band === "high" && ratio > 1) || (band === "low" && ratio < 1) ? ratioWords(ratio) : null;
    const compared =
      band === "typical"
        ? `typical of ${noun}: the median is ${shortMoney(borne.sector.p50)}`
        : ratioSaid
          ? `${ratioSaid} ${medianFirm} ${shortMoney(borne.sector.p50)}`
          : `${bandWords(borneplace, noun)} (median ${shortMoney(borne.sector.p50)})`;
    insights.push({ id: "taxes", icon: "wallet", text: `It is liable for ${money(borne.value)} a year in taxes other than VAT, ${compared}.` });
  }

  // Corporation tax on profit, and why
  const ct = byId.ct_effective_rate;
  const ctPlace = ct ? placeIn(ct, ct.sector) : null;
  const ctBand = verdict(ctPlace)?.band;
  if (result.flags?.pays_corporation_tax === false) {
    const form = { SOLE_TRADER: "a sole trader", PARTNERSHIP: "a partnership" }[inputs.legal_form] ?? "an unincorporated firm";
    insights.push({
      id: "ct",
      icon: "landmark",
      text: `As ${form}, its profit is taxed through income tax, which the calculator leaves out.`,
    });
  } else if (ct && ct.value === null && !(inputs.profit > 0)) {
    const other = (result.taxes ?? []).find((tax) => tax.id === "other")?.baseline ?? 0;
    const credit = inputs.rd_spend > 0 && other < 0 ? `; its R&D spending earns a ${money(-other)} payable credit instead` : "";
    insights.push({ id: "ct", icon: "landmark", text: `It makes a loss, so it pays no corporation tax${credit}.` });
  } else if (ctBand === "low" || ctBand === "high") {
    const reason = corporationTaxReason(result, ctBand === "high");
    const companies = `profitable ${inSentence(position.sector.label)} companies`;
    insights.push({
      id: "ct",
      icon: "landmark",
      text: `Corporation tax is ${pct(ct.value)} of its profit, ${ctBand} for ${companies}${reason ? `: ${reason}` : ""}.`,
    });
  }

  // The mix of taxes: the tax that is a much larger share of the firm's
  // taxes than of the sector's, else one that is a much smaller share
  const mix = position.tax_mix;
  if (mix?.firm && mix.sector && Object.values(mix.firm).some((share) => share > 0)) {
    const ids = BORNE_IDS.filter((id) => id in mix.firm);
    const gap = (id) => mix.firm[id] - mix.sector[id];
    const larger = ids.filter((id) => gap(id) >= 0.15).sort((a, b) => gap(b) - gap(a));
    const smaller = ids.filter((id) => gap(id) <= -0.15).sort((a, b) => gap(a) - gap(b));
    const top = larger[0] ?? smaller[0];
    if (top) {
      const label = TAXES.find((tax) => tax.id === top).label;
      const rates = (result.taxes ?? []).find((tax) => tax.id === "business_rates");
      const relieved = rates?.children?.some((child) => child.role === "credit" && child.baseline > 0);
      const why =
        gap(top) > 0
          ? {
              employer_ni: inputs.profit > 0 ? ": its paybill is large next to its profits" : "",
              corporation_tax: ": its profits are large next to its paybill",
              business_rates: ": its premises are large next to its profits and paybill",
            }[top] ?? ""
          : top === "business_rates" && relieved && mix.firm[top] === 0
            ? ": rate reliefs take its business rates to £0"
            : "";
      insights.push({
        id: "mix",
        icon: "pie",
        text: `${label} ${isAre(label)} ${pct(mix.firm[top], 0)} of its taxes, against ${pct(mix.sector[top], 0)} for ${noun}${why}.`,
      });
    }
  }

  // The most unusual of the rest: the top or bottom tenth
  const rest = position.measures
    .filter((measure) => !mentioned.has(measure.id))
    .map((measure) => ({ measure, place: placeIn(measure, measure.sector) }))
    .filter(({ place }) => place && !place.tie && (place.percentile >= 90 || place.percentile <= 10))
    .sort((a, b) => Math.abs(b.place.percentile - 50) - Math.abs(a.place.percentile - 50));
  if (rest.length) {
    const { measure, place } = rest[0];
    insights.push({
      id: "extreme",
      icon: place.percentile >= 50 ? "up" : "down",
      text: `Its ${inSentence(measure.label)}, ${formatValue(measure.kind, measure.value)}, is ${bandWords(place, noun)}.`,
    });
  }

  // Size
  const staff = byId.employees;
  const band = BANDS.find((row) => row.id === position.size_band?.firm);
  const bandShare = position.size_band?.sector?.[band?.id];
  if (staff && staff.value !== null && band && Number.isFinite(bandShare)) {
    const share = pct(bandShare, 1);
    const people = `${formatValue("count", staff.value)} ${staff.value === 1 ? "member of staff" : "staff"}`;
    insights.push({
      id: "size",
      icon: "users",
      text: staff.value === 0 ? `It has no employees, like ${share} of ${noun}.` : `It has ${people}; ${share} of ${noun} have ${band.words}.`,
    });
  }
  return insights.slice(0, MOST_INSIGHTS);
}

const INSIGHT_ICONS = { users: Users, wallet: Wallet, pie: PieChart, landmark: Landmark, up: TrendingUp, down: TrendingDown };

function Insights({ result }) {
  const insights = useMemo(() => sectorInsights(result), [result]);
  if (!insights.length) return null;
  return (
    <div className="sector-insights-card" data-testid="sector-insights">
      <h3 className="sector-insights-title">
        <TitleIcon name="sparkle" />
        <span className="title-text">What stands out</span>
      </h3>
      <ul className="sector-insights">
        {insights.map((insight) => {
          const Icon = INSIGHT_ICONS[insight.icon] ?? Info;
          return (
            <li key={insight.id} className="sector-insight" data-insight={insight.id}>
              <span className="sector-insight-icon" aria-hidden="true">
                <Icon size={16} strokeWidth={1.8} />
              </span>
              <span>{insight.text}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* How your firm compares: the percentile strips                       */
/* ------------------------------------------------------------------ */

const COMPARE_OPTIONS = (position) => [
  { value: "sector", label: position.sector.label },
  { value: "all", label: "All UK firms" },
];

/** The strips' key: the bands, the median, the other group's median and your firm. */
function stripLegend(otherLabel) {
  return [
    { label: "Middle 80% of firms", color: "var(--pe-teal-50)" },
    { label: "Middle half", color: "var(--pe-teal-200)" },
    { label: "Median", type: "line", color: "var(--pe-gray-700)" },
    { label: `${otherLabel} median`, type: "line", dash: "3 2", color: "var(--pe-gray-500)" },
    { label: "Your firm", color: "var(--c-after)" },
  ];
}

// The line runs from the 5th percentile to the 95th: a percentile's place on it, in %
const FROM = 5;
const TO = 95;
export const along = (percentile) => Math.min(100, Math.max(0, ((percentile - FROM) / (TO - FROM)) * 100));

/**
 * One measure's strip. Its name, your firm's figure and a verdict chip
 * (the exact percentile in the chip's tooltip) above a line on a
 * percentile scale from the 5th percentile to the 95th: the middle 80% of
 * firms (p10 to p90) and the middle half (p25 to p75) shaded, the median
 * marked, the other group's median as a dashed mark and your firm's dot,
 * or an arrow at the end with its figure when it is beyond the line.
 * Under the line, the amounts at p10, the median and p90.
 */
function Strip({ measure, compare, noun, otherLabel, result }) {
  const side = measure[compare];
  const other = measure[compare === "sector" ? "all" : "sector"];
  const place = placeIn(measure, side);
  const chip = verdict(place);
  const otherAt = percentileAmong(other?.p50, side.quantiles);
  const value = formatValue(measure.kind, measure.value);
  const short = formatValue(measure.kind, measure.value, { short: true });
  const median = formatValue(measure.kind, side.p50, { short: true });
  const detail = place ? verdictDetail(place, measure, side, noun) : notApplicable(measure.id, result);
  const label = place
    ? `${measure.label}: ${value}. ${chip.label}${chip.note ? `, ${chip.note}` : ""}. ${detail}`
    : `${measure.label}: ${detail}.`;
  const outside = place?.above ? "above" : place?.below ? "below" : null;
  return (
    <li className={`sector-strip${place ? "" : " is-missing"}`} data-measure={measure.id} aria-label={label}>
      <span className="sector-strip-head">
        <span className="sector-strip-name">{measure.label}</span>
        <span className="sector-strip-value">{place ? value : "–"}</span>
        <Tip content={detail}>
          <span className={`sector-verdict is-${chip?.band ?? "missing"}`} data-verdict={chip?.band ?? "missing"} tabIndex={0}>
            {chip ? chip.label : "Not applicable"}
            {chip?.note && <span className="sector-verdict-note">{chip.note}</span>}
          </span>
        </Tip>
      </span>
      <span className="sector-strip-plot" aria-hidden="true">
        <span className="sector-strip-track">
          <span className="sector-strip-band" style={{ left: `${along(10)}%`, right: `${100 - along(90)}%` }} />
          <span className="sector-strip-box" style={{ left: `${along(25)}%`, right: `${100 - along(75)}%` }} />
          <span className="sector-strip-median" style={{ left: `${along(50)}%` }} />
          {otherAt !== null && otherAt >= FROM && otherAt <= TO && (
            <span className="sector-strip-other" style={{ left: `${along(otherAt)}%` }} title={`${otherLabel} median`} />
          )}
          {place && !outside && <span className="sector-strip-dot" style={{ left: `${along(place.percentile)}%` }} />}
          {outside && (
            <span className={`sector-strip-edge is-${outside}`} data-edge={outside}>
              {outside === "above" ? `› ${short}` : `‹ ${short}`}
            </span>
          )}
        </span>
        <span className="sector-strip-scale">
          <span style={{ left: `${along(10)}%` }}>{formatValue(measure.kind, side.p10, { short: true })}</span>
          <span style={{ left: `${along(50)}%` }}>{median}</span>
          <span style={{ left: `${along(90)}%` }}>{formatValue(measure.kind, side.p90, { short: true })}</span>
        </span>
      </span>
    </li>
  );
}

function stripsCsv(position, title) {
  const noun = sectorNoun(position);
  const rows = position.measures.map((measure) => ({
    group: MEASURE_GROUPS.find((group) => group.ids.includes(measure.id))?.label ?? "",
    measure: measure.label,
    unit: { money: "£ a year", count: "people", share: "share (0 to 1)" }[measure.kind] ?? "",
    value: measure.value,
    sector_percentile: measure.value === null ? null : measure.sector.percentile,
    sector_p10: measure.sector.p10,
    sector_p25: measure.sector.p25,
    sector_p50: measure.sector.p50,
    sector_p75: measure.sector.p75,
    sector_p90: measure.sector.p90,
    all_percentile: measure.value === null ? null : measure.all.percentile,
    all_p50: measure.all.p50,
  }));
  const number = (key, label) => ({ key, label, decimals: 4 });
  return buildChartCsv({
    title,
    units: "As in each row's unit; percentiles from 0 to 100",
    source: position.source,
    columns: [
      { key: "group", label: "Group" },
      { key: "measure", label: "Measure" },
      { key: "unit", label: "Unit" },
      number("value", "Your firm"),
      number("sector_percentile", `Percentile among ${noun}`),
      number("sector_p10", "Sector p10"),
      number("sector_p25", "Sector p25"),
      number("sector_p50", "Sector median"),
      number("sector_p75", "Sector p75"),
      number("sector_p90", "Sector p90"),
      number("all_percentile", "Percentile among all UK firms"),
      number("all_p50", "All UK firms median"),
    ],
    rows,
  });
}

// The groups in each column of strips
const STRIP_COLUMNS = [
  ["size", "business"],
  ["tax"],
];

function Strips({ result, yearLabel }) {
  const { position } = result;
  const [compare, setCompare] = useState("sector");
  const plotRef = useRef(null);
  const sectorWords = sectorNoun(position);
  const noun = compare === "sector" ? sectorWords : "UK firms";
  const otherLabel = compare === "sector" ? "All UK firms'" : `${position.sector.label} firms'`;
  const title = `How your firm compares, ${yearLabel}`;
  const byId = Object.fromEntries(position.measures.map((measure) => [measure.id, measure]));
  return (
    <div className="card single-year-card sector-strips-card" data-compare={compare} data-testid="sector-strips">
      <div className="chart-header">
        <div>
          <h3>
            <TitleIcon name="hbars" />
            <span className="title-text">{title}</span>
          </h3>
          <p className="chart-description">
            Each line runs from the 5th to the 95th percentile of {noun}, shaded for the middle 80% and the middle half. The dot is your
            firm; an arrow means it is beyond the end.
          </p>
        </div>
        <ChartDownloadMenu
          download={{ chartRef: plotRef, name: `your-firm-compared-${yearLabel}`, exportOptions: { title }, csv: () => stripsCsv(position, title) }}
          chartTitle={title}
          ariaLabel={`Download chart: ${title}`}
        />
      </div>
      <div className="chart-controls position-segment">
        <ControlBar
          name={title}
          options={[{ label: "Compare with", value: compare, onChange: setCompare, options: COMPARE_OPTIONS(position) }]}
        />
      </div>
      {/* Two columns on a wide screen: Size and Business, then Tax */}
      <div ref={plotRef} className="sector-strips">
        {STRIP_COLUMNS.map((column) => (
          <div key={column.join("-")} className="sector-strip-column">
            {MEASURE_GROUPS.filter((group) => column.includes(group.id)).map((group) => {
              const measures = group.ids.map((id) => byId[id]).filter(Boolean);
              if (!measures.length) return null;
              return (
                <section key={group.id} className="sector-strip-group" aria-label={group.label}>
                  <h4 className="sector-strip-group-title">{group.label}</h4>
                  <ul className="sector-strip-list">
                    {measures.map((measure) => (
                      <Strip key={measure.id} measure={measure} compare={compare} noun={noun} otherLabel={otherLabel} result={result} />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        ))}
      </div>
      <div className="single-year-legend chart-legend">
        <RowLegend items={stripLegend(otherLabel)} />
      </div>
      <div className="chart-footer">
        <ChartMoreInfo
          info={{
            shows: `Where your firm falls among ${sectorWords} and all UK firms on size, how the business runs and the taxes other than VAT it is liable for in ${yearLabel}.`,
            how: [
              "A percentile is the share of firms with a lower figure: higher than 94% of firms is the 94th percentile.",
              "Each strip is on a scale of percentiles, not amounts, so every measure fits one line however spread out its amounts are. It runs from the 5th percentile to the 95th; a firm beyond either end shows as an arrow with its figure. The amounts under it are the 10th percentile, the median and the 90th percentile.",
              "Low is below the 25th percentile, typical from the 25th to the 75th and high above the 75th; the top and bottom 5% are marked. A figure equal to the median, shared by many firms, is typical: the same as most. Each chip's exact percentile is in its tooltip.",
              "Each measure compares only the firms that have it: per employee only firms with staff, and corporation tax as a share of profit only companies with a profit.",
              "Profit margin is taxable trading profit as a share of turnover. Taxes exclude VAT, which firms collect from customers.",
            ],
            caveats: [SOURCE_NOTE, `Source: ${position.source}.`],
          }}
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The mix of taxes, and firms by staff                                 */
/* ------------------------------------------------------------------ */

/** Each group's taxes borne by tax, as shares of the whole. */
function TaxMix({ position, yearLabel }) {
  const ids = BORNE_IDS.filter((id) => id in (position.tax_mix?.firm ?? {}));
  const rows = [
    { id: "firm", label: "Your firm" },
    { id: "sector", label: position.sector.label },
    { id: "all", label: "All UK firms" },
  ];
  const title = `Your mix of taxes, ${yearLabel}`;
  return (
    <div className="card single-year-card sector-mix-card" data-testid="sector-tax-mix">
      <div className="chart-header">
        <div>
          <h3>
            <TitleIcon name="layers" />
            <span className="title-text">{title}</span>
          </h3>
          <p className="chart-description">Each tax&apos;s share of the taxes other than VAT: your firm&apos;s, {sectorNoun(position)}&apos; and all UK firms&apos;.</p>
        </div>
      </div>
      <div className="chart-plot">
      <ul className="sector-mix">
        {rows.map((row) => {
          const shares = position.tax_mix?.[row.id] ?? {};
          const none = !ids.some((id) => shares[id] > 0);
          const said = ids.filter((id) => shares[id] > 0).map((id) => `${TAXES.find((tax) => tax.id === id).label} ${pct(shares[id], 0)}`);
          return (
            <li key={row.id} className={`sector-mix-row${row.id === "firm" ? " is-you" : ""}`} data-group={row.id} aria-label={`${row.label}: ${none ? "no taxes other than VAT" : said.join(", ")}`}>
              <span className="sector-mix-label">{row.label}</span>
              {none ? (
                <span className="sector-mix-none">No taxes other than VAT</span>
              ) : (
                <span className="sector-mix-bar" aria-hidden="true">
                  {ids
                    .filter((id) => shares[id] > 0)
                    .map((id) => (
                      <span key={id} className="sector-mix-part" data-tax={id} style={{ width: `${shares[id] * 100}%`, background: TAX_COLOURS[id] }}>
                        {shares[id] >= 0.12 ? pct(shares[id], 0) : ""}
                      </span>
                    ))}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      </div>
      <div className="single-year-legend chart-legend">
        <RowLegend items={ids.map((id) => ({ label: TAXES.find((tax) => tax.id === id).short, color: TAX_COLOURS[id] }))} />
      </div>
      <div className="chart-footer">
        <ChartMoreInfo
          info={{
            how: [
              "Corporation tax, employer National Insurance, the Apprenticeship Levy and business rates, each as a share of their total. VAT, collected from customers, and other taxes and levies are left out.",
              "The sector's and the UK's shares are of all their firms' taxes added together, so larger firms count for more.",
            ],
            caveats: [SOURCE_NOTE],
          }}
        />
      </div>
    </div>
  );
}

/** "Only 4.8% of construction firms have 10 to 49 staff, like yours." */
export function sizeSentence(position) {
  const band = BANDS.find((row) => row.id === position.size_band?.firm);
  const share = position.size_band?.sector?.[band?.id];
  if (!band || !Number.isFinite(share)) return null;
  const noun = sectorNoun(position);
  if (share >= 0.5) return `Most ${noun} (${pct(share, 1)}) have ${band.words}, like yours.`;
  return `${share < 0.1 ? "Only " : ""}${pct(share, 1)} of ${noun} have ${band.words}, like yours.`.replace(/^./, (c) => c.toUpperCase());
}

/** The sector's firms by staff band, your firm's band marked, all UK firms' shares as a faint mark. */
function SizeBands({ position }) {
  const { size_band: bands } = position;
  const top = Math.max(...BANDS.flatMap((band) => [bands.sector?.[band.id] ?? 0, bands.all?.[band.id] ?? 0]), 0.01);
  return (
    <div className="card single-year-card sector-size-card" data-testid="sector-size">
      <div className="chart-header">
        <div>
          <h3>
            <TitleIcon name="users" />
            <span className="title-text">{position.sector.label} firms by staff</span>
          </h3>
          <p className="chart-description">{sizeSentence(position)}</p>
        </div>
      </div>
      <div className="chart-plot">
      <ul className="sector-size">
        {BANDS.map((band) => {
          const share = bands.sector?.[band.id] ?? 0;
          const all = bands.all?.[band.id];
          const you = band.id === bands.firm;
          return (
            <li key={band.id} className={`sector-size-row${you ? " is-you" : ""}`} data-band={band.id} aria-label={`${band.words}: ${pct(share, 1)} of ${sectorNoun(position)}${you ? ", your firm's band" : ""}`}>
              <span className="sector-size-label">
                {band.label}
                {you && <span className="sector-size-you">Your firm</span>}
              </span>
              <span className="sector-size-track" aria-hidden="true">
                <span className="sector-size-bar" style={{ width: `${(share / top) * 100}%` }} />
                {Number.isFinite(all) && <span className="sector-size-all" style={{ left: `${(all / top) * 100}%` }} />}
              </span>
              <span className="sector-size-value">{pct(share, 1)}</span>
            </li>
          );
        })}
      </ul>
      </div>
      <div className="single-year-legend chart-legend">
        <RowLegend
          items={[
            { label: `${position.sector.label} firms`, color: "var(--pe-gray-300)" },
            { label: "Your firm's band", color: "var(--c-after)" },
            { label: "All UK firms", type: "line", color: "var(--pe-gray-700)" },
          ]}
        />
      </div>
      <div className="chart-footer">
        <ChartMoreInfo
          info={{
            how: ["Each bar is the share of the sector's firms with that many employees. The dark mark is the share of all UK firms, for comparison."],
            caveats: [SOURCE_NOTE],
          }}
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The section                                                          */
/* ------------------------------------------------------------------ */

/**
 * "Where your firm sits": what stands out, how the firm compares on each
 * measure, its mix of taxes and its sector's firms by staff. Nothing when
 * the answer has no `position`.
 *
 * @param {Object} props
 * @param {Object} props.result - The calculate answer, with its `position`
 * @param {string} [props.yearLabel] - "2027-28"
 */
export default function FirmSectorPosition({ result, yearLabel = YEAR_LABEL }) {
  const position = result?.position;
  if (!position?.measures?.length) return null;
  const firms = position.sector.firms;
  return (
    <section className="report-section position-block sector-position" data-testid="firm-sector-position">
      <SectionHeading
        icon="pin"
        id={SECTION_ID}
        title="Where your firm sits"
        subtitle={
          <>
            {`Compared with ${aboutFirms(firms)} ${sectorNoun(position)} in the UK`}{" "}
            <Tip content={SOURCE_NOTE} wide>
              <span className="sector-pill" tabIndex={0} data-testid="experimental-pill">
                Experimental data
              </span>
            </Tip>
          </>
        }
      />
      <Insights result={result} />
      <Strips result={result} yearLabel={yearLabel} />
      {(position.tax_mix || position.size_band) && (
        <div className="charts-grid sector-pair">
          {position.tax_mix && <TaxMix position={position} yearLabel={yearLabel} />}
          {position.size_band && <SizeBands position={position} />}
        </div>
      )}
    </section>
  );
}
