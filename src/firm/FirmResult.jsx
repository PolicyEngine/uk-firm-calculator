// Before the parts' own, so a part's rule wins over the page's
import "../components/household/Household.css";
import "../components/household/HouseholdResult.css";
import "../components/InfoSections.css";
import "./FirmResult.css";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Info, Landmark, ListChecks, Percent, Receipt, Scale, TriangleAlert, Wallet } from "lucide-react";
import Disclosure from "../components/Disclosure";
import SectionHeading from "../components/SectionHeading";
import TitleIcon from "../components/TitleIcon";
import { InfoTip } from "../components/Tip";
import { FloatingTooltip, TooltipRows, useFloatingTooltip } from "../components/finances/FloatingTooltip";
import useCountUp from "../components/household/useCountUp";
import { scrollBelowBars, smoothUnlessReduced } from "../utils/pageScroll";
import TaxTable, { BORNE_LABEL } from "./TaxTable";
import { BORNE_IDS, TAXES, YEAR_LABEL, money, pct } from "./firmData";
import { LEGAL_FORM_LABELS, borneParts, inSentence, largestTax, ownersTaxShown, paysIncomeTax } from "./firmFigures";

export { LEGAL_FORM_LABELS, borneParts, inSentence, largestTax, ownersTaxShown, paysIncomeTax, toneClass } from "./firmFigures";

/*
 * The firm's result under current law, as the household calculator's
 * (HouseholdResults.jsx, ResultCard.jsx, NetIncomeWaterfall.jsx,
 * AboutResult.jsx and YourHouseholdResult.jsx): the same markup, class
 * names and CSS, with a firm's words and figures. The service is asked
 * with no policies, so only the `baseline` figures are read. Every tax
 * amount is positive when the firm pays it; a credit is negative.
 */

// What the page says in each state, as YourHouseholdResult.jsx's
export const ERROR_TITLE = "Results are not available here.";
export const STALE_TEXT = "Your answers have changed. Press Calculate to see the new result.";
export const STALE_RUNNING_TEXT = "Your answers have changed. Press Calculate again once this calculation finishes.";
export const PROCESSING_TITLE = "Calculating your firm";
export const PROCESSING_TEXT = "Working out your firm's taxes for the year.";
export const WATERFALL_TITLE = "How your taxes add up";
export const SHARE_NOTE =
  "The taxes your firm is liable for, other than VAT, as a share of its profit. They include employer National Insurance and business rates, which are due whatever the profit, so the share can be high when profit is low.";

/** What the calculator leaves out, since the form does not ask for what it depends on. */
export const NOT_COVERED_NOTE =
  "Not covered, since the form does not ask for what they depend on: taxes the firm pays through the prices of what it buys (fuel duty, insurance premium tax and the climate change levy), the cost of UK ETS allowances, and costs set by law other than the pension contribution (meeting the minimum wage, statutory sick and family pay, protective awards and packaging fees).";
export const OTHER_COSTS_TITLE = "Other costs set by law";
export const OTHER_COSTS_LEAD = "Apart from the taxes above, and not in their total.";
export const PENSION_NOTE =
  "The employer's minimum automatic enrolment contribution on qualifying earnings, estimated from the paybill and staff numbers with every employee enrolled at the firm's average pay. It is a cost, not a tax.";
export const SINGLE_DIRECTOR_PENSION_NOTE =
  "No pension contribution is shown: a company whose only employee is its director usually has no automatic enrolment duties.";
export const OWNER_TAX_NOTE =
  "Illustrative: income tax and National Insurance on the profit, as if it were the owner's only income. The household model taxes this income, so it is not part of the firm's total.";
export const PARTNERSHIP_NOTE = "For a partnership this is an upper bound: it assumes one partner, as the form does not ask how many.";

/**
 * The figures beside the taxes, never in their total (the service's
 * other_costs): the employer's minimum pension contribution, for a firm
 * with staff, and the owners' illustrative income tax and National
 * Insurance, for a sole trader or partnership. Rows, their notes, or null.
 */
export function otherCosts(result) {
  const byId = new Map((result?.other_costs ?? []).map((cost) => [cost.id, cost]));
  const inputs = result?.inputs ?? {};
  const rows = [];
  const notes = [];
  const pension = byId.get("pension");
  // The service gives a single-director company no pension contribution (excluded)
  if (pension && (pension.excluded === "single_director" || inputs.single_director)) notes.push(SINGLE_DIRECTOR_PENSION_NOTE);
  else if (pension && (Math.round(pension.baseline) !== 0 || Number(inputs.employees) > 0)) {
    rows.push({ id: "pension", label: "Minimum employer pension contribution (not a tax)", amount: Math.round(pension.baseline) });
    notes.push(PENSION_NOTE);
  }
  const owners = byId.get("owner_tax");
  if (owners && ownersTaxShown(result)) {
    rows.push({ id: "owner_tax", label: "Owners' income tax and National Insurance on the profit (illustrative)", amount: Math.round(owners.baseline) });
    notes.push(OWNER_TAX_NOTE);
    if (inputs.legal_form === "PARTNERSHIP") notes.push(PARTNERSHIP_NOTE);
  }
  return rows.length || notes.length ? { rows, notes } : null;
}

/** Other costs set by law: below the taxes, outside their total. */
export function OtherCosts({ result }) {
  const costs = otherCosts(result);
  if (!costs) return null;
  return (
    <section className="info-section firm-other-costs" aria-label={OTHER_COSTS_TITLE} data-testid="firm-other-costs">
      <h4 className="info-heading">
        <Landmark aria-hidden="true" strokeWidth={1.75} />
        {OTHER_COSTS_TITLE}
      </h4>
      <p className="firm-other-costs-lead">{OTHER_COSTS_LEAD}</p>
      {costs.rows.length > 0 && (
        <dl className="result-foot-items" aria-label={OTHER_COSTS_TITLE}>
          {costs.rows.map((row) => (
            <div key={row.id} className="result-foot-item" data-cost={row.id}>
              <dt>{row.label}</dt>
              <dd>{`${money(row.amount)} a year`}</dd>
            </div>
          ))}
        </dl>
      )}
      <ul className="info-list firm-other-costs-notes">
        {costs.notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </section>
  );
}

// How long the bar takes to fill: the firm service answers in seconds
const TYPICAL_SECONDS = 10;

/** Scroll to a part of the results, under the sticky band. */
function scrollToPart(event, id) {
  const target = document.getElementById(id);
  if (!target) return;
  event.preventDefault();
  scrollBelowBars(target, { behavior: smoothUnlessReduced() });
}

/* ------------------------------------------------------------------ */
/* How your taxes add up                                                */
/* ------------------------------------------------------------------ */

/** The panel's head, like the tiles above: their title, then the chart. */
export function WaterfallTitle() {
  return (
    <h3 className="forecast-tile-head waterfall-title">
      <TitleIcon name="bars" className="forecast-tile-icon" />
      <span className="forecast-tile-name">{WATERFALL_TITLE}</span>
    </h3>
  );
}

/**
 * The chart's text alternative: the total, then the tax that is most of
 * it. "Your firm is liable for £91,575 of taxes other than VAT in 2027-28, most of it Employer
 * National Insurance (£68,250)."
 */
export function waterfallSentence(parts, yearLabel, incomeTax = false, ownersShown = false) {
  const top = largestTax(parts);
  if (!top) {
    if (incomeTax && !ownersShown) return `Your firm is liable for none of the taxes here in ${yearLabel}: its owners pay income tax on its profit instead, which the calculator does not cover.`;
    return incomeTax
      ? `Your firm is liable for none of the taxes here in ${yearLabel}: its owners pay income tax and National Insurance on its profit instead (an illustrative figure is shown apart, not in the firm's total).`
      : `Your firm is liable for none of the taxes here in ${yearLabel}.`;
  }
  const lead = `Your firm is liable for ${money(parts.total)} of taxes other than VAT in ${yearLabel}`;
  const paying = parts.rows.filter((row) => row.rounded !== 0);
  if (paying.length === 1) return `${lead}, all of it ${inSentence(top.label)}.`;
  return top.rounded * 2 > parts.total
    ? `${lead}, most of it ${inSentence(top.label)} (${money(top.rounded)}).`
    : `${lead}; the largest is ${inSentence(top.label)} (${money(top.rounded)}).`;
}

/** The VAT line under the bars: VAT is not a cost to the firm, so it is not a bar. */
export function vatLine(result) {
  const registered = result.flags?.vat_registered?.baseline !== false;
  const vat = Math.round(result.totals.vat.baseline);
  if (!registered) return "No VAT: your firm is not registered for VAT.";
  if (vat < 0) return `Plus a VAT refund of ${money(-vat)} (more VAT reclaimed on purchases than charged on sales).`;
  return `Plus VAT paid over ${money(vat)} (collected from customers).`;
}

/**
 * The taxes the firm is liable for (VAT apart), added up, in the style of the household's
 * NetIncomeWaterfall: from £0, one bar for each tax the firm pays (in
 * TAXES order, each in its own colour, a credit stepping back), then the
 * total. VAT follows as a line of its own: collected from customers, it is
 * not a cost to the firm.
 *
 * @param {Object} props
 * @param {Object} props.result - The calculate answer
 * @param {string} props.yearLabel
 * @param {string} [props.id]
 */
export function TaxWaterfall({ result, yearLabel, id }) {
  const wrapperRef = useRef(null);
  const sentenceId = useId();
  const parts = useMemo(() => borneParts(result), [result]);
  const steps = parts.rows.filter((row) => row.rounded !== 0);
  const rows = [
    ...steps.reduce((done, step) => {
      const from = done.length ? done[done.length - 1].to : 0;
      return [...done, { ...step, name: step.label, from, to: from + step.rounded }];
    }, []),
    { id: "total", name: BORNE_LABEL, label: BORNE_LABEL, from: null, to: parts.total, total: true },
  ];
  const { tip, handlers } = useFloatingTooltip(wrapperRef, `${yearLabel}:${rows.map((row) => `${row.id}=${row.to}`).join(",")}`);
  // From £0, or below it where a credit takes the total under
  const start = Math.min(0, ...rows.map((row) => row.to));
  const hi = Math.max(0, ...rows.map((row) => row.to));
  const at = (value) => ((value - start) / Math.max(hi - start, 1)) * 100;
  const sentence = waterfallSentence(parts, yearLabel, paysIncomeTax(result), ownersTaxShown(result));
  const top = largestTax(parts);

  return (
    <div className="net-income-waterfall" id={id} data-year={yearLabel} data-testid="firm-taxes-add-up">
      <div className="waterfall-header">
        <WaterfallTitle />
        <p id={sentenceId} className={steps.length ? "visually-hidden" : "waterfall-no-change"}>
          {sentence}
        </p>
      </div>
      <div ref={wrapperRef} className="waterfall-chart" style={{ position: "relative" }}>
        <ol
          className="waterfall-rows"
          aria-describedby={sentenceId}
          aria-label={`Taxes your firm is liable for, excluding VAT, ${yearLabel}: ${rows.map((row) => `${row.name} ${money(row.total ? row.to : row.rounded)}`).join("; ")}`}
        >
          {rows.map((row, index) => {
            const value = money(row.total ? row.to : row.rounded);
            const left = row.total ? at(Math.min(0, row.to)) : at(Math.min(row.from, row.to));
            const right = row.total ? at(Math.max(0, row.to)) : at(Math.max(row.from, row.to));
            // Each tax in its own colour; the total in the household's after bar's
            const tone = row.total ? "after" : "none";
            const colour = row.total ? "var(--c-after)" : row.colour;
            const largest = Boolean(top) && row.id === top.id && steps.length > 1;
            return (
              <li
                key={row.id}
                className={`waterfall-row ${row.total ? "is-total" : "is-step"} is-${tone}${largest ? " is-largest" : ""}${row.rounded < 0 ? " is-credit" : ""}`}
                data-row={row.id}
                tabIndex={0}
                aria-label={`${row.name}: ${value}`}
                {...handlers(
                  row.id,
                  <TooltipRows
                    label={`${row.name}, ${yearLabel}`}
                    rows={[
                      {
                        key: row.id,
                        name: row.total ? BORNE_LABEL : row.rounded < 0 ? "A credit to the firm" : "Tax",
                        text: `${value} a year`,
                        color: colour,
                      },
                    ]}
                  />,
                )}
              >
                <span className="waterfall-name">{row.label}</span>
                <span className="waterfall-track" aria-hidden="true">
                  <span
                    className="waterfall-bar"
                    style={{ left: `${left}%`, width: `max(2px, ${right - left}%)`, ...(row.total ? {} : { background: colour }) }}
                  />
                  {largest && (
                    <span className="waterfall-chip" style={{ right: `calc(${100 - left}% + 6px)` }}>
                      Largest
                    </span>
                  )}
                  {index < rows.length - 1 && <span className="waterfall-link" style={{ left: `${at(row.to)}%` }} />}
                </span>
                <span className="waterfall-value">{value}</span>
              </li>
            );
          })}
        </ol>
        <div className="waterfall-axis" aria-hidden="true">
          <span className="waterfall-axis-line">
            <span className="waterfall-axis-tick">{money(start)}</span>
          </span>
        </div>
        <FloatingTooltip tip={tip} />
      </div>
      <p className="single-year-quiet waterfall-vat" data-testid="vat-line">
        {vatLine(result)}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The tiles                                                           */
/* ------------------------------------------------------------------ */

/** One tile, as ResultCard.jsx's ResultTile. */
function ResultTile({ id, icon: Icon, name, info, value, isWord = false, caption, meaning }) {
  return (
    <div className="forecast-tile" data-tile={id}>
      <div className="forecast-tile-head">
        <span className="forecast-tile-icon" aria-hidden="true">
          <Icon size={16} strokeWidth={1.8} />
        </span>
        <span className="forecast-tile-name">{name}</span>
        {info && (
          <span className="forecast-tile-info">
            <InfoTip content={info} label={`About ${name}`} />
          </span>
        )}
      </div>
      <div>
        <p className={`forecast-tile-value${isWord ? " is-text" : ""}`}>{value}</p>
        <p className="forecast-tile-sub">{caption}</p>
      </div>
      <p className="forecast-tile-meaning is-small">{meaning}</p>
    </div>
  );
}

/** The total, counted up from £0 as the result arrives, as ResultCard.jsx's ChangeValue. */
function TotalValue({ total }) {
  const shown = Math.round(useCountUp(total, { fromZero: true }));
  return (
    <span className="result-change-value" aria-busy={shown !== total || undefined}>
      {money(shown)}
    </span>
  );
}

/** The first tile's line: the tax that is most of it, a link to the bars. */
function LargestNote({ parts, incomeTax, ownersShown, waterfallId }) {
  const top = largestTax(parts);
  if (!top) return incomeTax ? `Its owners pay income tax instead (${ownersShown ? "shown apart" : "not covered"})` : "None of the taxes here applies";
  return (
    <>
      {"Largest: "}
      <a className="result-policies-link" href={`#${waterfallId}`} onClick={(event) => scrollToPart(event, waterfallId)}>
        {/* "Employer NI": the short name keeps the line to one line on a tile */}
        {inSentence(top.id === "employer_ni" ? TAXES.find((tax) => tax.id === top.id).short : top.label)}
      </a>
      {` ${money(top.rounded)}`}
    </>
  );
}

// What more of each swept amount is, in the marginal rate tile
const SWEPT = {
  profit: { bump: 1000, noun: "profit" },
  paybill: { bump: 1000, noun: "pay" },
  rateable_value: { bump: 100, noun: "rateable value" },
};

/** The marginal rate tile: the extra tax on £1,000 more of the swept amount (£100 of rateable value). */
export function marginalTile(result) {
  const sweep = result.sweep ?? {};
  const rates = sweep.baseline?.you_marginal_rate;
  const swept = SWEPT[sweep.by] ?? SWEPT.profit;
  if (!rates || !Number.isFinite(rates.borne)) {
    return { value: "Not available", isWord: true, caption: `on ${money(swept.bump)} more ${swept.noun}`, meaning: "No marginal rate for this firm" };
  }
  const parts = BORNE_IDS.filter((id) => Math.abs(rates.by_tax?.[id] ?? 0) >= 0.0005).map((id) => TAXES.find((tax) => tax.id === id));
  const from =
    parts.length === 0
      ? "none of it in the taxes here"
      : parts.length === 1
        ? `all ${inSentence(parts[0].label)}`
        : parts.map((tax) => `${inSentence(tax.short)} ${pct(rates.by_tax[tax.id])}`).join(", ");
  const meaning = Number.isFinite(sweep.you) ? `At ${money(sweep.you)} ${swept.noun}, ${from}` : from.charAt(0).toUpperCase() + from.slice(1);
  if (sweep.by === "rateable_value") {
    // A rate above 100% reads better as pounds: business rates on £100 more rateable value
    return { value: money(rates.borne * swept.bump), caption: `more tax a year on ${money(swept.bump)} more rateable value`, meaning };
  }
  return { value: pct(rates.borne), caption: `of your next ${money(swept.bump)} of ${swept.noun} goes in tax`, meaning };
}

/** The four tiles' figures, from the answer. */
export function firmTiles(result) {
  const profit = result.inputs?.profit ?? 0;
  const { borne, vat } = result.totals;
  const share =
    profit > 0
      ? { value: pct(borne.baseline / profit), caption: "of your firm's profit goes in tax, excluding VAT", meaning: `Profit ${money(profit)} a year` }
      : { value: "Not shown", isWord: true, caption: "the firm makes no profit", meaning: `Profit ${money(profit)} a year` };
  const registered = result.flags?.vat_registered?.baseline !== false;
  const vatAmount = Math.round(vat.baseline);
  const vatTile = !registered
    ? { value: "Not registered for VAT", isWord: true, caption: "no VAT to pay over", meaning: "Below the threshold, or by choice" }
    : vatAmount < 0
      ? { value: money(vatAmount), caption: "a refund: more VAT reclaimed than charged", meaning: "Not a cost to the firm" }
      : { value: money(vatAmount), caption: "a year, collected from customers", meaning: "Not a cost to the firm" };
  return { share, marginal: marginalTile(result), vat: vatTile };
}

/** The tiles at the top of the result card, as ResultCard.jsx's ResultTiles. */
function ResultTiles({ result, parts, waterfallId }) {
  const tiles = firmTiles(result);
  const swept = SWEPT[result.sweep?.by] ?? SWEPT.profit;
  return (
    <div className="forecast-tiles result-tiles">
      <ResultTile
        id="borne"
        icon={Wallet}
        name="Taxes your firm is liable for"
        info="Corporation tax, employer National Insurance, the Apprenticeship Levy, business rates and other taxes and levies. Not VAT, which the firm collects from its customers."
        value={<TotalValue total={parts.total} />}
        caption="a year, excluding VAT"
        meaning={<LargestNote parts={parts} incomeTax={paysIncomeTax(result)} ownersShown={ownersTaxShown(result)} waterfallId={waterfallId} />}
      />
      <ResultTile id="share" icon={Percent} name="Share of your profit" info={SHARE_NOTE} {...tiles.share} />
      <ResultTile
        id="marginal"
        icon={Scale}
        name="Marginal tax rate"
        info={`The extra tax your firm is liable for on ${money(swept.bump)} more ${swept.noun}, all else as you entered it.`}
        {...tiles.marginal}
      />
      <ResultTile
        id="vat"
        icon={Receipt}
        name="VAT you pay over"
        info="Net VAT: the VAT charged on sales less the VAT reclaimed on purchases. The firm collects it from its customers, so it is not counted as a cost to the firm."
        {...tiles.vat}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* About this result                                                    */
/* ------------------------------------------------------------------ */

/** What the result is based on: the firm's main answers. */
export function firmBasis(inputs = {}) {
  return [
    { id: "legal_form", label: "Legal form", value: LEGAL_FORM_LABELS[inputs.legal_form] ?? inputs.legal_form },
    { id: "employees", label: "Staff", value: Number(inputs.employees ?? 0).toLocaleString("en-GB") },
    { id: "profit", label: "Profit", value: money(inputs.profit ?? 0) },
    { id: "paybill", label: "Paybill", value: money(inputs.paybill ?? 0) },
    { id: "turnover", label: "Turnover", value: money(inputs.turnover ?? 0) },
    { id: "rateable_value", label: "Rateable value", value: money(inputs.rateable_value ?? 0) },
  ].filter((item) => item.value !== undefined && item.value !== null);
}

/** The result card's "About this result", as AboutResult.jsx: Based on, Notes and Caveats. */
function FirmAbout({ result, parts }) {
  const items = firmBasis(result.inputs);
  const incomeTax = paysIncomeTax(result);
  const credit = parts.rows.some((row) => row.rounded < 0);
  const notes = [
    "The taxes your firm is liable for are corporation tax, employer National Insurance, the Apprenticeship Levy, business rates and other taxes and levies. VAT is collected from customers and paid over to HMRC, so it is shown apart and not counted as a cost to the firm.",
    NOT_COVERED_NOTE,
    `Figures are from PolicyEngine UK's draft firm rules, under current law for ${result.year_label ?? YEAR_LABEL}.`,
    "The bars start at £0 and add each tax in turn, so the last bar is the total.",
    ...(credit ? ["A credit paid to the firm, such as a loss-making company's payable R&D credit, is a negative amount: it takes the total down."] : []),
    ...(incomeTax ? [] : ["Sole traders and partnerships pay income tax and National Insurance on their profit, not corporation tax. For them the calculator gives an illustrative figure, apart from the firm's taxes."]),
  ];
  const caveats = [
    ...(incomeTax
      ? [
          `${{ SOLE_TRADER: "Your firm is a sole trader", PARTNERSHIP: "Your firm is a partnership" }[result.inputs?.legal_form] ?? "Your firm does not pay corporation tax"}: its owners pay income tax and National Insurance on its profit, not corporation tax. ${ownersTaxShown(result) ? "The taxes here leave it out; the figure under \"Other costs set by law\" is illustrative, as if the profit were the owner's only income." : "The taxes here leave it out, and the calculator does not cover it."}`,
        ]
      : []),
    "The marginal tax rate is at your firm's own figures, with everything else held as you entered it.",
  ];
  const sections = [items.length > 0 && "Based on", "Notes", "Caveats"].filter(Boolean);
  return (
    <Disclosure inCard title="About this result" preview={sections.join(" · ")} className="result-card-about">
      <div className="info-sections result-about">
        {items.length > 0 && (
          <div className="result-about-columns">
            <section className="info-section result-card-basis">
              <h4 className="info-heading">
                <ListChecks aria-hidden="true" strokeWidth={1.75} />
                Based on
              </h4>
              <dl className="result-foot-items" aria-label="Based on">
                {items.map((item) => (
                  <div key={item.id} className="result-foot-item" data-basis={item.id}>
                    <dt>{item.label}</dt>
                    <dd>{item.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        )}
        <section className="info-section result-card-notes">
          <h4 className="info-heading">
            <Info aria-hidden="true" strokeWidth={1.75} />
            Notes
          </h4>
          <div className="info-body">
            <ul className="info-list">
              {notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </div>
        </section>
        <section className="info-section">
          <h4 className="info-heading">
            <TriangleAlert aria-hidden="true" strokeWidth={1.75} />
            Caveats
          </h4>
          <div className="info-body">
            {caveats.length > 1 ? (
              <ul className="info-list">
                {caveats.map((caveat) => (
                  <li key={caveat}>{caveat}</li>
                ))}
              </ul>
            ) : (
              <div className="info-text info-caveats result-about-caution">{caveats[0]}</div>
            )}
          </div>
        </section>
      </div>
    </Disclosure>
  );
}

/* ------------------------------------------------------------------ */
/* The card and its states                                              */
/* ------------------------------------------------------------------ */

/** The result card: the tiles, how the taxes add up, About this result (ResultCard.jsx). */
function ResultCard({ result, yearLabel }) {
  const parts = useMemo(() => borneParts(result), [result]);
  const waterfallId = "firm-taxes-add-up";
  return (
    <section className="card result-card" aria-label="Your result" data-testid="result-card">
      <ResultTiles result={result} parts={parts} waterfallId={waterfallId} />
      <div className="result-card-body">
        <TaxWaterfall result={result} yearLabel={yearLabel} id={waterfallId} />
      </div>
      {/* The table behind the bars, closed at first: each tax's parts, VAT and the CSV */}
      <OtherCosts result={result} />
      <TaxTable result={result} yearLabel={yearLabel} fold />
      <FirmAbout result={result} parts={parts} />
    </section>
  );
}

/** Whole seconds since the panel was shown. */
function useElapsedSeconds() {
  const [started] = useState(() => Date.now());
  const [now, setNow] = useState(started);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, Math.floor((now - started) / 1000));
}

/** The calculation in progress, as WaitingPanel.jsx's ProcessingPanel. */
export function ProcessingPanel() {
  const seconds = useElapsedSeconds();
  const t = Math.min(1, seconds / TYPICAL_SECONDS);
  const share = 0.9 * (1 - (1 - t) ** 2);
  return (
    <div className="processing-panel" role="status">
      <span className="processing-icon" aria-hidden="true">
        <TitleIcon name="calculator" bare size={22} />
        <span className="processing-spinner" />
      </span>
      <div className="processing-text">
        <p className="processing-title">{PROCESSING_TITLE}</p>
        <p className="processing-time">{PROCESSING_TEXT}</p>
        <div className="processing-bar" aria-hidden="true">
          <span style={{ transform: `scaleX(${share})` }} />
        </div>
      </div>
    </div>
  );
}

/** The processing panel after 300 ms, so a quick answer never flashes it (YourHouseholdResult.jsx's useDelayed). */
function DelayedProcessing({ delay = 300 }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), delay);
    return () => clearTimeout(timer);
  }, [delay]);
  return shown ? <ProcessingPanel /> : null;
}

/** What went wrong, in words (YourHouseholdResult.jsx's HouseholdError). */
export function FirmError({ error }) {
  const message = typeof error === "string" ? error : error?.message;
  return (
    <div className="household-error single-year-error" role="alert" data-kind={error?.kind}>
      <p className="household-error-title">{ERROR_TITLE}</p>
      <p>{message || "Something stopped the calculation."}</p>
    </div>
  );
}

/**
 * The firm's result under current law, as the household calculator's:
 * nothing before Calculate; the answers-changed line; the processing
 * panel; the error; then "Your result" (the tiles, how the taxes add up
 * and About this result).
 *
 * @param {Object} props
 * @param {Object|null} props.result - The service's calculate answer (api/firm_api.py); baseline figures are read
 * @param {string} [props.title] - The section's heading; "Your result, 2027-28" by default
 * @param {React.ReactNode} [props.description] - The heading's subtitle
 * @param {string} [props.yearLabel] - "2027-28"
 * @param {"idle"|"loading"|"done"|"error"} props.status
 * @param {Error|string|null} [props.error]
 * @param {boolean} [props.stale] - The answers differ from the result's
 */
export default function FirmResult({ result, title, description, yearLabel = YEAR_LABEL, status = "idle", error = null, stale = false }) {
  if (status === "idle") return null;
  const running = status === "loading";
  if (stale) {
    return (
      <p className="household-results-stale" role="status">
        {running ? STALE_RUNNING_TEXT : STALE_TEXT}
      </p>
    );
  }
  return (
    <div className="household-results" role="region" aria-label="Your firm's result" aria-busy={running || undefined} data-testid="firm-result">
      {running && (
        <div className="card processing-card">
          <DelayedProcessing />
        </div>
      )}
      {status === "error" && <FirmError error={error} />}
      {status === "done" && result && (
        <div className="single-year-result">
          <SectionHeading icon="wallet" id="firm-result" title={title ?? `Your result, ${yearLabel}`} subtitle={description} />
          <ResultCard result={result} yearLabel={yearLabel} />
        </div>
      )}
    </div>
  );
}
