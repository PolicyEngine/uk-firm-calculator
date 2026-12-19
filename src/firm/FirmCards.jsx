import { useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, BedDouble, Briefcase, Building2, ChevronDown, Coffee, Cog, FlaskConical, Hammer, LayoutGrid, Store, Wrench } from "lucide-react";
import SectionHeading from "../components/SectionHeading";
import Tip from "../components/Tip";
import { BORNE_IDS, STATIC_ONLY_MESSAGE, TAX_COLOURS, TAX_LABELS, YEAR_LABEL, money } from "./firmData";
import { UNINCORPORATED } from "./firmInputs";
import "../components/household/Household.css";

/** Each example's icon, by the name meta.json's examples give. */
export const FIRM_ICONS = {
  coffee: Coffee,
  briefcase: Briefcase,
  hammer: Hammer,
  flask: FlaskConical,
  // lucide's Factory (0.577) reads as a folder at 22px: a cog, for machinery
  factory: Cog,
  store: Store,
  bed: BedDouble,
  wrench: Wrench,
};

/** An example's icon: the one it names, else a building. */
export const firmIcon = (icon) => FIRM_ICONS[icon] ?? Building2;

/** How many taxes a card names in chips; the rest are in the chips' tip. VAT has a chip of its own. */
export const MOST_CHIPS = 2;
export const NOT_VAT_REGISTERED = "Not VAT-registered";

/** Each tax's name on a chip and in a card's one line: short, so the line keeps to one line on a narrow card. */
export const SHORT_NAMES = {
  corporation_tax: "Corporation tax",
  employer_ni: "Employer NI",
  apprenticeship_levy: "Apprenticeship Levy",
  business_rates: "Business rates",
  other: "Other taxes",
};
/** The same inside a sentence: "mostly employer NI", "all corporation tax". */
const inLine = (id) => (id === "apprenticeship_levy" ? SHORT_NAMES[id] : SHORT_NAMES[id].charAt(0).toLowerCase() + SHORT_NAMES[id].slice(1));

/** The examples as an array, whether given as examples.json or its examples[]. */
const listOf = (examples) => (Array.isArray(examples) ? examples : (examples?.examples ?? []));

const isNumber = (value) => typeof value === "number" && Number.isFinite(value);
/** Less than half a pound: nothing. */
const isNothing = (value) => !isNumber(value) || Math.abs(value) < 0.5;

/**
 * What a card says about an example under current law in 2027-28: the
 * taxes it bears a year (its headline), each of them (for the bar, the
 * line, the chips and the card's colour), any credit among them, and the
 * VAT it pays over or gets back.
 *
 * A borne tax can be negative: a credit paid to the firm, such as the tech
 * firm's R&D payable credit under "Other taxes and levies". It lowers the
 * total, is never drawn in the bar or named as what the taxes mostly are,
 * and the line and the bar's words say so.
 */
export function cardFacts(example) {
  const total = isNumber(example.totals?.borne?.baseline) ? example.totals.borne.baseline : null;
  const mix = BORNE_IDS.map((id) => ({ id, name: TAX_LABELS[id], short: SHORT_NAMES[id], amount: example.taxes?.[id]?.baseline ?? 0, color: TAX_COLOURS[id] }));
  const paid = mix.filter(({ amount }) => isNumber(amount) && amount >= 0.5).sort((a, b) => b.amount - a.amount);
  const credits = mix.filter(({ amount }) => isNumber(amount) && amount <= -0.5);
  const vat = example.taxes?.vat?.baseline ?? example.totals?.vat?.baseline;
  // Registered as the service says, else as the VAT paid over or got back shows
  const registered = example.flags?.vat_registered?.baseline ?? !isNothing(vat);
  return {
    total,
    mix,
    paid,
    credits,
    credit: credits.reduce((sum, { amount }) => sum - amount, 0),
    lead: paid[0] ?? null,
    accent: paid[0]?.color ?? null,
    vat: registered && isNumber(vat) ? vat : null,
    registered,
    incomeTax: UNINCORPORATED.includes(example.inputs?.legal_form),
  };
}

/**
 * The line under a card's figure: what most of the taxes it is liable for are.
 * "All corporation tax" (the only one), "Mostly employer NI" (over half of
 * what it pays), "Largest: business rates" (none is half); ", less a
 * credit" where a credit lowers the total. A sole trader or partnership
 * that is liable for none: it pays income tax instead.
 */
export function noteOf({ total, paid, credits, incomeTax }) {
  if (total === null) return "";
  if (paid.length === 0) return incomeTax ? "Pays income tax, not corporation tax" : "None of these taxes";
  const sum = paid.reduce((all, { amount }) => all + amount, 0);
  const [lead] = paid;
  const what = paid.length === 1 ? `All ${inLine(lead.id)}` : lead.amount / sum > 0.5 ? `Mostly ${inLine(lead.id)}` : `Largest: ${inLine(lead.id)}`;
  return credits.length > 0 ? `${what}, less a credit` : what;
}

/** A card's chips: its largest taxes with their amounts, then VAT paid over, got back, or not registered. */
export function chipsOf({ paid, vat, registered }) {
  const chips = paid.slice(0, MOST_CHIPS).map(({ id, short, amount, color }) => ({ id, name: short, part: money(amount), color, muted: false }));
  if (!registered) chips.push({ id: "vat", name: NOT_VAT_REGISTERED, part: null, color: null, muted: true });
  else if (vat !== null && vat <= -0.5) chips.push({ id: "vat", name: "VAT refund", part: money(-vat), color: TAX_COLOURS.vat, muted: false });
  else if (vat !== null) chips.push({ id: "vat", name: "VAT", part: `${money(vat)} paid over`, color: TAX_COLOURS.vat, muted: false });
  return chips;
}

/** The chips' tip: the other taxes it bears, and any credit, or null. */
export function moreText({ paid, credits }, yearLabel) {
  const others = paid.slice(MOST_CHIPS).map(({ name, amount }) => `${name} ${money(amount)}`);
  const less = credits.map(({ name, amount }) => `less ${money(-amount)} of credits (${name})`);
  if (others.length === 0 && less.length === 0) return null;
  return `Also in ${yearLabel}: ${[...others, ...less].join(", ")}.`;
}

/** The bar's words: each tax the firm bears under current law, a credit as one. */
export function mixText({ mix, total, incomeTax }, yearLabel) {
  const held = mix.filter(({ amount }) => isNumber(amount) && Math.round(amount) !== 0);
  const words = held.map(({ name, amount }) => (amount < 0 ? `less a credit of ${money(-amount)} (${name})` : `${name} ${money(amount)}`));
  const parts = words.length > 0 ? `: ${words.join(", ")}` : "";
  const note = incomeTax ? " Its owner pays income tax and National Insurance on the profit, not corporation tax; that is not in this total." : "";
  return `Taxes it is liable for in ${yearLabel} under current law, other than VAT, ${money(total ?? 0)}${parts}.${note}`;
}

// The bar's size: narrow, so that a seven-figure total ("£3,324,500",
// about 134px) keeps its room beside it on the narrowest four-across card
// (a 191px row at a 1024px window, measured on the household tab)
const MIX_WIDTH = 36;
const MIX_HEIGHT = 8;
// The longest figure that leaves the bar its room: "£3,324,500"
const MOST_FIGURE = 10;

/**
 * The taxes an example bears under current law, as one small bar split by
 * tax in each tax's colour, "by tax" under it. It stands where the
 * household cards' year bars do; a firm has one year. Only the taxes it
 * pays are drawn (a credit is in the words). It is a picture, not a
 * control: a click on it chooses the card.
 */
export function TaxMix({ facts, yearLabel }) {
  const drawn = facts.paid;
  const sum = drawn.reduce((total, { amount }) => total + amount, 0);
  const label = mixText(facts, yearLabel);
  return (
    <Tip content={label}>
      <span className="household-card-spark firm-card-mix" role="img" aria-label={label}>
        <span
          className="firm-card-mix-track"
          style={{
            display: "flex",
            width: MIX_WIDTH,
            height: MIX_HEIGHT,
            overflow: "hidden",
            borderRadius: 999,
            background: "var(--pe-gray-100)",
          }}
        >
          {BORNE_IDS.flatMap((id) => drawn.filter((part) => part.id === id)).map(({ id, amount, color }) => (
            <span key={id} data-tax={id} style={{ flex: "none", width: `${(100 * amount) / sum}%`, height: "100%", background: color }} />
          ))}
        </span>
        <span className="household-card-spark-years" style={{ justifyContent: "center" }} aria-hidden="true">
          <span>by tax</span>
        </span>
      </span>
    </Tip>
  );
}

/** "£91,575 a year in tax" as a large figure, its unit smaller (it wraps under a long figure). */
function TotalFigure({ total }) {
  return (
    <>
      {money(total)}{" "}
      <span className="household-card-figure-unit">a year in tax</span>
    </>
  );
}

/**
 * One example's card, as the household cards' ExampleCard, in the same six
 * rows: the icon; the name; the taxes it bears a year under current law,
 * in a neutral colour, with a small bar of them by tax; one line on what
 * most of them are; who it is; a chip for each of its two largest taxes,
 * and one for VAT.
 */
function ExampleCard({ example, facts, Icon, index, pressed, yearLabel, loading, onChoose }) {
  const idOf = (part) => `firm-card-${example.id}-${part}`;
  const { total } = facts;
  const waiting = total === null;
  const chips = waiting ? [] : chipsOf(facts);
  return (
    <div
      className={`household-card ${pressed ? "is-selected" : ""}`.trim()}
      style={{ "--card-accent": facts.accent ?? undefined, "--i": index + 1 }}
      onClick={onChoose}
      data-testid="firm-card"
    >
      <span className="household-card-icon" aria-hidden="true">
        <Icon size={22} strokeWidth={1.8} />
      </span>
      <button type="button" className="household-card-hit" aria-pressed={pressed} aria-describedby={`${idOf("result")} ${idOf("note")} ${idOf("description")}`}>
        <span className="household-card-name">{example.title}</span>
      </button>
      <span className="household-card-result">
        <Tip content={`The taxes it is liable for in ${yearLabel} under current law, excluding VAT`}>
          <span className={`household-card-figure ${waiting ? "is-muted" : ""}`.trim()} id={idOf("result")}>
            {waiting ? (loading ? "Calculating…" : "Not available") : <TotalFigure total={total} />}
          </span>
        </Tip>
        {/* A total of £10m or more needs the bar's room */}
        {!waiting && money(total).length <= MOST_FIGURE && <TaxMix facts={facts} yearLabel={yearLabel} />}
      </span>
      {/* Its own row, as the household cards' place in the income
          distribution: empty when not known, so every card keeps its height */}
      <span className="household-card-position-row">
        <span className="household-card-position" id={idOf("note")}>
          <span className="household-card-position-label">{noteOf(facts)}</span>
        </span>
      </span>
      <span className="household-card-description" id={idOf("description")}>
        {example.description ?? ""}
      </span>
      <Tip content={waiting ? null : moreText(facts, yearLabel)}>
        <span className="household-card-tags">
          {chips.map((chip) => (
            <span
              key={chip.id}
              className={`household-card-tag ${chip.muted ? "is-later" : ""}`.trim()}
              style={{ "--chip-accent": chip.color ?? undefined }}
              data-tax={chip.id}
            >
              <span className="household-card-dot" aria-hidden="true" />
              <span className="household-card-tag-name">{chip.name}</span>
              {chip.part !== null && <span className="household-card-tag-part">{chip.part}</span>}
            </span>
          ))}
        </span>
      </Tip>
    </div>
  );
}

/**
 * The firm calculator's cards, as the household calculator's
 * HouseholdCards.jsx: first one wide "Enter your own firm" card, which
 * opens the form below the cards; then the example firms, in the file's
 * order, all the same size. One section heading over them. Once a firm is
 * chosen they fold into a strip of chips, the full grid a "Show all firms"
 * away.
 *
 * @param {Object} props
 * @param {Array<Object>|{examples: Array<Object>}} props.examples - examples.json (or its examples[]): id, icon, title, short, description, inputs, totals, taxes, biggest
 * @param {string|null} props.value - The chosen example's id
 * @param {(id: string) => void} props.onChoose - An example pressed
 * @param {() => void} props.onYours - "Enter your own firm" pressed
 * @param {boolean} props.formOpen - Whether the form is open below the cards
 * @param {string} [props.formId] - The form panel's id, for aria-controls
 * @param {number|null} [props.yoursTotal] - Your firm's taxes borne a year (totals.borne.baseline), once calculated
 * @param {boolean} [props.yoursSelected] - Your firm is the one chosen
 * @param {boolean} [props.chosen] - A firm has been chosen: the cards fold into chips
 * @param {string} [props.yearLabel] - "2027-28"
 * @param {boolean} [props.loading] - The examples are being worked out
 */
export default function FirmCards({
  examples,
  value = null,
  onChoose,
  onYours,
  formOpen = false,
  formId,
  yoursTotal = null,
  yoursSelected = false,
  chosen = false,
  yearLabel = YEAR_LABEL,
  loading = false,
}) {
  const cards = listOf(examples).map((example) => ({ example, Icon: firmIcon(example.icon), facts: cardFacts(example) }));
  // Folded into the strip once a firm is chosen; "Show all firms" opens
  // the grid again, and a choice there folds it
  const [showAll, setShowAll] = useState(false);
  const folded = chosen && !showAll;
  const choose = (action) => {
    setShowAll(false);
    action();
  };
  // Folding away the part with the focus in it would drop the focus (a
  // folded part is inert): it goes to the chosen chip, or to the banner
  const gridRef = useRef(null);
  const stripRef = useRef(null);
  useLayoutEffect(() => {
    const [from, to] = folded ? [gridRef.current, stripRef.current] : [stripRef.current, gridRef.current];
    if (!from.contains(document.activeElement)) return;
    to.querySelector(folded ? '[role="option"][tabindex="0"]' : "button").focus({ preventScroll: true });
  }, [folded]);
  return (
    <section className={`household-cards ${folded ? "is-folded" : ""}`.trim()} aria-label="Choose a firm" aria-busy={loading || undefined}>
      <div className="household-cards-head">
        <SectionHeading icon="building" title="Choose a firm" subtitle={onYours ? "Enter your own firm, or start from an example below." : "Choose one of the example firms below."} />
        {chosen && (
          <button
            type="button"
            className="household-cards-back"
            aria-expanded={!folded}
            aria-controls="firm-cards-grid"
            onClick={() => setShowAll((open) => !open)}
          >
            <LayoutGrid size={15} strokeWidth={2} aria-hidden="true" />
            {folded ? "Show all firms" : "Show fewer"}
          </button>
        )}
      </div>
      {/* Where the household cards say which policies are in force: here,
          current law alone */}
      <div className="household-year" data-testid="firm-year">
        <p className="household-year-note">Current law in {yearLabel}.</p>
      </div>
      <FirmStrip
        ref={stripRef}
        cards={cards}
        value={value}
        yoursTotal={yoursTotal}
        yoursSelected={yoursSelected}
        formId={formId}
        shown={folded}
        onYours={onYours}
        onChoose={onChoose}
      />
      <div ref={gridRef} className={`household-cards-fold ${folded ? "" : "is-open"}`.trim()} aria-hidden={folded || undefined} inert={folded || undefined}>
        <div className="household-cards-fold-inner">
          {onYours ? (
            <YourFirmCard selected={yoursSelected} formOpen={formOpen} formId={formId} total={yoursTotal} yearLabel={yearLabel} onClick={() => choose(onYours)} />
          ) : (
            <p className="household-yours firm-yours-offline" data-testid="firm-yours-offline">
              {STATIC_ONLY_MESSAGE}
            </p>
          )}
          <div className="household-cards-grid" id="firm-cards-grid" role="group" aria-label="Example firms">
            {cards.map(({ example, Icon, facts }, index) => (
              <ExampleCard
                key={example.id}
                example={example}
                facts={facts}
                Icon={Icon}
                index={index}
                pressed={value === example.id}
                yearLabel={yearLabel}
                loading={loading}
                onChoose={() => choose(() => onChoose(example.id))}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * "Enter your own firm", above the examples, the width of the grid: an
 * invitation to enter your own, how long it takes and, once calculated,
 * your result. Pressing it opens the form below; pressing it again closes
 * it.
 */
function YourFirmCard({ selected, formOpen, formId, total, yearLabel, onClick }) {
  const calculated = isNumber(total);
  return (
    <button
      type="button"
      className={`household-yours ${selected ? "is-selected" : ""} ${formOpen ? "is-open" : ""}`.replace(/\s+/g, " ").trim()}
      aria-pressed={selected}
      aria-controls={formId}
      onClick={onClick}
      data-testid="firm-yours"
    >
      <span className="household-yours-art" aria-hidden="true">
        <Building2 size={24} strokeWidth={1.8} />
      </span>
      <span className="household-yours-words">
        {/* The card's name, for the button's: the title says it on screen */}
        <span className="household-card-name visually-hidden">Your firm</span>
        <span className="household-yours-title">Enter your own firm</span>
        <span className="household-yours-lead">{`See what your firm pays in tax in ${yearLabel}, in about a minute.`}</span>
      </span>
      <span className="household-yours-side">
        {calculated && (
          <span className="household-yours-result">
            <span className="household-yours-result-label">Your result</span>
            <span className="household-card-figure">
              <TotalFigure total={total} />
            </span>
          </span>
        )}
        <span className="household-yours-action">
          {formOpen ? "Hide your answers" : calculated ? "Change your answers" : "Enter your firm"}
          {formOpen ? (
            <ChevronDown className="household-card-chevron" size={16} strokeWidth={2.2} aria-hidden="true" />
          ) : (
            <ArrowRight className="household-yours-arrow" size={16} strokeWidth={2.2} aria-hidden="true" />
          )}
        </span>
      </span>
    </button>
  );
}

/**
 * The cards folded, as the household cards' strip: a chip for each card,
 * Your firm first, each its icon, a short name and the taxes it bears a
 * year, the chosen
 * one in its colour. One listbox: the arrow keys (and Home, End) move
 * between chips, Enter or Space chooses one, a click chooses it at once.
 */
function FirmStrip({ ref, cards, value, yoursTotal, yoursSelected, formId, shown, onYours, onChoose }) {
  const items = [
    // No Your firm chip where there is no service to work it out
    ...(onYours ? [{ id: null, label: "Your firm", short: "Your firm", Icon: Building2, total: yoursTotal, accent: null }] : []),
    ...cards.map(({ example, Icon, facts }) => ({
      id: example.id,
      label: example.title,
      short: example.short ?? example.title,
      Icon,
      total: facts.total,
      accent: facts.accent,
    })),
  ];
  const selected = yoursSelected && onYours ? 0 : items.findIndex((item) => item.id !== null && item.id === value);
  // The chip Tab lands on: the chosen one, until the arrow keys move on
  const [moved, setMoved] = useState({ from: selected, index: null });
  const focus = moved.from === selected && moved.index !== null ? moved.index : Math.max(0, selected);
  const setFocus = (index) => setMoved({ from: selected, index });
  const refs = useRef([]);
  const activate = (item) => (item.id === null ? onYours() : onChoose(item.id));
  const onKeyDown = (event) => {
    const last = items.length - 1;
    const next = {
      ArrowRight: Math.min(last, focus + 1),
      ArrowDown: Math.min(last, focus + 1),
      ArrowLeft: Math.max(0, focus - 1),
      ArrowUp: Math.max(0, focus - 1),
      Home: 0,
      End: last,
    }[event.key];
    if (next !== undefined) {
      event.preventDefault();
      setFocus(next);
      refs.current[next]?.focus();
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      activate(items[focus]);
    }
  };
  const hint = "enter your own";
  // A chip's name starts with its visible text (WCAG 2.5.3), then the full name where the chip shortens it
  const chipName = (item, figure) => {
    const amount = figure ? `, ${figure} a year in tax` : item.id === null ? `, ${hint}` : "";
    return `${item.short}${amount}${item.label === item.short ? "" : `: ${item.label}`}`;
  };
  return (
    <div ref={ref} className={`household-strip-fold ${shown ? "is-open" : ""}`.trim()} aria-hidden={!shown || undefined} inert={!shown || undefined}>
      <div className="household-strip-fold-inner">
        <ul className="household-strip" role="listbox" aria-label="Firms" aria-orientation="horizontal" onKeyDown={onKeyDown}>
          {items.map((item, index) => {
            const figure = isNumber(item.total) ? money(item.total) : null;
            return (
              <li
                key={item.id ?? "yours"}
                ref={(node) => {
                  refs.current[index] = node;
                }}
                role="option"
                aria-selected={index === selected}
                aria-controls={item.id === null ? formId : undefined}
                aria-label={chipName(item, figure)}
                tabIndex={index === focus ? 0 : -1}
                className={`household-chip ${item.id === null ? "is-yours" : ""}`.trim()}
                title={item.label}
                style={item.accent ? { "--card-accent": item.accent, "--i": index } : { "--i": index }}
                onClick={() => {
                  setFocus(index);
                  activate(item);
                }}
              >
                <span className="household-chip-icon" aria-hidden="true">
                  <item.Icon size={14} strokeWidth={1.9} />
                </span>
                <span className="household-chip-name">
                  {item.short}
                  {item.id === null && figure === null && <span className="household-chip-hint"> · {hint}</span>}
                </span>
                {figure && <span className="household-chip-figure">{figure}</span>}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
