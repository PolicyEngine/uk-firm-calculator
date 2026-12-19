import { Fragment, useMemo, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import ChartDownloadMenu from "../components/ChartDownloadMenu";
import ChartMoreInfo from "../components/ChartMoreInfo";
import Disclosure from "../components/Disclosure";
import Tip from "../components/Tip";
import TitleIcon from "../components/TitleIcon";
import { consistentRound } from "../components/household/singleYear";
import { buildChartCsv } from "../utils/chartCsv";
import { YEAR_LABEL, money } from "./firmData";
import { borneParts, inSentence, largestTax, ownersTaxShown, paysIncomeTax } from "./firmFigures";
import "../components/household/Household.css";
import "../components/household/HouseholdResult.css";
import "../components/household/ProgrammeTable.css";

/*
 * The firm's taxes in 2027-28, as the household calculator's "Your income,
 * taxes and benefits" (ProgrammeTable.jsx): the same card, table markup and
 * CSS, with one amounts column. Each tax the firm bears, opening to its
 * parts, then VAT apart (collected from customers), then all taxes paid to
 * HMRC. Only the service's `baseline` figures are read.
 */

export const FIRM_SOURCE = "PolicyEngine UK draft firm rules, firm calculator";
export const BORNE_LABEL = "Taxes the firm is liable for, excluding VAT";
export const COLLECTED_LABEL = "Collected from customers";
export const ALL_LABEL = "All taxes it pays";
export const INCOME_TAX_NOTE = "Pays income tax instead (not in this table)";
export const NOT_REGISTERED = "Not registered for VAT";

const titleFor = (yearLabel) => `Your taxes, ${yearLabel}`;

// A part's sign in its tax: a credit or relief lowers it; taxable profits
// (base) and a part of an amount (info) are not added
const PART_SIGN = { amount: 1, credit: -1 };
const summable = (child) => child.role in PART_SIGN;
// "of which marginal relief taken off" -> "Of which marginal relief taken off"
const infoLabel = (label) => (/^of which/i.test(label) ? label.charAt(0).toUpperCase() + label.slice(1) : `Of which ${inSentence(label)}`);

/**
 * The table's whole pounds: the taxes the firm bears add up to its total
 * (the bars' rounding, borneParts), a tax's parts to the tax where their
 * amounts do (else each on its own), VAT apart, and all taxes it pays
 * the two shown totals added.
 */
export function taxTable(result) {
  const incomeTax = paysIncomeTax(result);
  const parts = borneParts(result);
  const children = (tax, total) => {
    const shownChildren = (tax.children ?? []).filter((child) => Math.round(child.baseline) !== 0);
    const adding = shownChildren.filter(summable);
    const signed = adding.map((child) => PART_SIGN[child.role] * child.baseline);
    const fits = Math.abs(signed.reduce((sum, value) => sum + value, 0) - total) < 1;
    const rounded = fits ? consistentRound(signed, total) : signed.map((value) => Math.round(value));
    const byChild = new Map(adding.map((child, index) => [child, rounded[index]]));
    return shownChildren.map((child) => ({
      id: child.variable,
      label: child.role === "info" ? infoLabel(child.label) : child.label,
      role: child.role,
      amount: summable(child) ? byChild.get(child) : Math.round(child.baseline),
    }));
  };
  const byId = new Map(result.taxes.map((tax) => [tax.id, tax]));
  const borne = parts.rows.map((row) => ({ id: row.id, label: row.label, amount: row.rounded, children: children(byId.get(row.id), row.rounded) }));
  const keep = (row) => row.amount !== 0 || (incomeTax && row.id === "corporation_tax");
  const vatTax = result.taxes.find((tax) => tax.kind === "collected");
  const registered = result.flags?.vat_registered?.baseline !== false;
  const vatAmount = vatTax ? Math.round(vatTax.baseline) : 0;
  const vat = vatTax ? { id: vatTax.id, label: vatTax.label, amount: vatAmount, children: registered ? children(vatTax, vatAmount) : [] } : null;
  return {
    incomeTax,
    ownersShown: ownersTaxShown(result),
    registered,
    parts,
    borne,
    vat,
    groups: [
      { id: "borne", label: BORNE_LABEL, amount: parts.total, rows: borne.filter(keep) },
      ...(vat ? [{ id: "collected", label: COLLECTED_LABEL, amount: vatAmount, rows: [vat] }] : []),
    ],
    all: parts.total + vatAmount,
    // Nothing to pay: folded into one note, with why where the parts say
    folded: borne
      .filter((row) => !keep(row))
      .map((row) => {
        const tax = byId.get(row.id);
        const relieved = (tax.children ?? []).some((child) => child.role === "credit" && Math.round(child.baseline) !== 0);
        return { id: row.id, label: row.label, why: relieved ? "fully relieved" : null };
      }),
  };
}

/**
 * The card's one line: what the firm bears, the tax that is most of it,
 * then VAT. "Your firm is liable for £91,575 a year in taxes other than VAT, most of it Employer
 * National Insurance (£68,250); it also pays over £220,000 of VAT collected
 * from customers."
 */
export function taxSentence(table) {
  const { parts, incomeTax, ownersShown, registered, vat } = table;
  const top = largestTax(parts);
  const paying = parts.rows.filter((row) => row.rounded !== 0);
  const lead = !top
    ? incomeTax
      ? ownersShown
        ? "Your firm is liable for none of the taxes here: its owners pay income tax and National Insurance on its profit instead (shown apart, as an illustration)"
        : "Your firm is liable for none of the taxes here: its owners pay income tax on its profit instead, which the calculator does not cover"
      : "Your firm is liable for none of the taxes here"
    : paying.length === 1
      ? `Your firm is liable for ${money(parts.total)} a year in taxes other than VAT, all of it ${inSentence(top.label)}`
      : top.rounded * 2 > parts.total
        ? `Your firm is liable for ${money(parts.total)} a year in taxes other than VAT, most of it ${inSentence(top.label)} (${money(top.rounded)})`
        : `Your firm is liable for ${money(parts.total)} a year in taxes other than VAT; the largest is ${inSentence(top.label)} (${money(top.rounded)})`;
  const amount = vat?.amount ?? 0;
  const vatPart = !registered
    ? "it is not registered for VAT"
    : amount < 0
      ? `it gets back ${money(-amount)} of VAT, more reclaimed on purchases than charged on sales`
      : `it also pays over ${money(amount)} of VAT collected from customers`;
  return `${lead}; ${vatPart}.`;
}

/** The table as CSV. */
function tableCsv(table, title, yearLabel) {
  const rowsOf = (group) =>
    group.rows.flatMap((row) => [
      { group: group.label, item: row.label, amount: row.amount },
      ...row.children.map((child) => ({ group: group.label, item: `${row.label}: ${child.label}`, amount: child.amount })),
    ]);
  return buildChartCsv({
    title,
    units: "£ a year; each tax as the firm pays it; a credit or relief as a negative amount; taxable profits and 'of which' rows are not added",
    source: FIRM_SOURCE,
    columns: [
      { key: "group", label: "Group" },
      { key: "item", label: "Item" },
      { key: "amount", label: `${yearLabel} (£)`, decimals: 0 },
    ],
    rows: [
      ...table.groups.flatMap((group) => [{ group: group.label, item: "Total", amount: group.amount }, ...rowsOf(group)]),
      { group: ALL_LABEL, item: "Total", amount: table.all },
    ],
  });
}

const leaf = (label) => (
  <span className="programme-leaf">
    <span className="programme-chevron-space" aria-hidden="true" />
    <span className="programme-name">{label}</span>
  </span>
);

function Breakdown({ result, yearLabel, fold }) {
  const table = useMemo(() => taxTable(result), [result]);
  // A group starts open (its taxes show), a tax closed: kept as what was toggled
  const [toggled, setToggled] = useState(() => new Set());
  const toggle = (key) =>
    setToggled((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const title = titleFor(yearLabel);
  const tableRef = useRef(null);
  const download = {
    chartRef: tableRef,
    name: `your-firm-taxes-${yearLabel}`,
    exportOptions: { title },
    csv: () => tableCsv(table, title, yearLabel),
  };

  // One row: a group (depth 0), a tax (1) or a tax's part (2), as
  // ProgrammeTable.jsx's renderRow
  const renderRow = (row, depth, key) => {
    const parts = depth === 0 ? row.rows : row.children;
    const note =
      depth === 1 && table.incomeTax && row.id === "corporation_tax"
        ? INCOME_TAX_NOTE
        : depth === 1 && row.id === table.vat?.id && !table.registered
          ? NOT_REGISTERED
          : null;
    const expandable = !note && depth < 2 && (parts ?? []).length > 0;
    const isOpen = expandable && (depth === 0) !== toggled.has(key);
    const plain = row.role === "base" || row.role === "info";
    return (
      <Fragment key={key}>
        <tr className={`programme-row depth-${depth}${depth === 0 ? " is-group" : ""}${row.role ? ` is-${row.role}` : ""}`} data-row={row.id}>
          <th scope="row">
            {expandable ? (
              <button type="button" className="programme-toggle" aria-expanded={isOpen} onClick={() => toggle(key)}>
                <ChevronRight className={`programme-chevron${isOpen ? " is-open" : ""}`} size={14} strokeWidth={2} aria-hidden="true" />
                <span className="programme-name">{row.label}</span>
              </button>
            ) : (
              leaf(row.label)
            )}
          </th>
          {note ? <td className="is-none">{note}</td> : <td className={`num${plain ? " is-none" : ""}`}>{money(row.amount)}</td>}
        </tr>
        {isOpen && parts.map((part) => renderRow(part, depth + 1, `${key}/${part.id}`))}
      </Fragment>
    );
  };

  const downloadMenu = <ChartDownloadMenu download={download} chartTitle={title} ariaLabel={`Download table: ${title}`} />;
  const sentence = (
    <p className="chart-description breakdown-tab-line">
      {taxSentence(table)}
      {table.folded.length > 0 && (
        <>
          {" "}
          <Tip content={`Nothing to pay: ${table.folded.map((item) => (item.why ? `${item.label} (${item.why})` : item.label)).join("; ")}`}>
            <span className="breakdown-no-effect" tabIndex={0} data-testid="nothing-to-pay">
              +{table.folded.length} with nothing to pay
            </span>
          </Tip>
        </>
      )}
    </p>
  );
  const tableBlock = (
    <div className="programme-table-wrap">
      <table ref={tableRef} className="programme-table breakdown-table" aria-label={title}>
        <thead>
          <tr>
            <th scope="col">
              <span className="visually-hidden">Item</span>
            </th>
            <th scope="col" className="num">
              {yearLabel}
            </th>
          </tr>
        </thead>
        <tbody>
          {table.groups.map((group) => renderRow(group, 0, group.id))}
          <tr className="breakdown-net-row" data-row="all">
            <th scope="row">{leaf(ALL_LABEL)}</th>
            <td className="num">{money(table.all)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );

  // Inside the result card: a fold at its foot, closed at first, as About this result
  if (fold) {
    return (
      <Disclosure
        inCard
        title="Full breakdown"
        preview="Each tax and its parts · VAT · All taxes it pays"
        className="result-card-about firm-breakdown-fold"
      >
        <div className="breakdown-card firm-breakdown" data-testid="firm-taxes">
          <div className="firm-breakdown-head">
            {sentence}
            {downloadMenu}
          </div>
          {tableBlock}
          <ul className="info-list firm-breakdown-notes">
            {HOW.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      </Disclosure>
    );
  }

  return (
    <div className="card single-year-card breakdown-card" data-testid="firm-taxes">
      <div className="chart-header">
        <div>
          <h3>
            <TitleIcon name="layers" />
            <span className="title-text">{title}</span>
          </h3>
        </div>
        {downloadMenu}
      </div>
      {sentence}
      {tableBlock}
      <div className="chart-footer">
        <ChartMoreInfo info={{ how: HOW }} />
      </div>
    </div>
  );
}

// How the table's rows are read, under it
const HOW = [
  "Taxes the firm is liable for, excluding VAT: corporation tax, employer National Insurance, the Apprenticeship Levy, business rates and other taxes and levies.",
  "VAT is collected from customers and paid over to HMRC, so it is shown apart and not as a cost to the firm. It is a refund, a negative amount, when the VAT reclaimed on purchases is more than the VAT charged on sales.",
  "A credit or relief, shown with a minus, lowers the tax above it. Taxable total profits are what corporation tax is charged on, and an 'of which' row is part of the amount above it: neither is added.",
  "Other taxes and levies can be negative: a loss-making company's payable R&D credit is paid to the firm.",
  "Sole traders and partnerships pay income tax and National Insurance on their profit, not corporation tax. That is not in the table; the result shows an illustrative figure apart.",
];

/**
 * The firm's taxes in the year, as the household calculator's
 * ProgrammeTable: each tax the firm bears, VAT apart, all taxes paid to
 * HMRC, in one amounts column.
 *
 * @param {Object} props
 * @param {Object|null} props.result - The service's calculate answer (api/firm_api.py); baseline figures are read
 * @param {string} [props.yearLabel] - "2027-28"
 * @param {boolean} [props.fold] - As a "Full breakdown" fold, closed at first, inside the result card
 */
export default function TaxTable({ result, yearLabel = YEAR_LABEL, fold = false }) {
  if (!result?.taxes) return null;
  return <Breakdown key={JSON.stringify(result.inputs ?? {})} result={result} yearLabel={yearLabel} fold={fold} />;
}
