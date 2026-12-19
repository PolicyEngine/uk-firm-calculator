import { useMemo, useState } from "react";
import { PlaceholderCard } from "../components/ChartCard";
import SectionHeading from "../components/SectionHeading";
import SeriesToggle from "../components/SeriesToggle";
import { CHART_COLOURS, useNarrowViewport } from "../utils/chartTheme";
import FirmMarginalRateChart, { rateTaxesInUse } from "./FirmMarginalRateChart";
import TaxesChart, { SWEEP_OPTIONS, TAX_ABOUT, TAX_LAYERS, sweepWords, taxesInUse } from "./TaxesChart";
import "../components/household/AcrossEarnings.css";

/** The section's anchor, one for every swept input. */
export const ACROSS_ID = "across-profit";

const NO_EFFECT_TIP = "No effect for this firm";

/**
 * The shared "Show:" chips: one per tax, in the charts' order and colours,
 * then the total. A tax with no amount and no marginal rate on either card
 * is disabled and folded into "N more with no effect for you". Each chip's
 * tip says what the tax is, and where it has an effect on one card only.
 *
 * @param {Set<string>} onTaxes - Taxes with an amount on the taxes card
 * @param {Set<string>} onRate - Taxes with a part in the marginal rate
 * @param {string} noun - The swept input, mid-sentence ("profit")
 */
export function firmChips(onTaxes, onRate, noun) {
  return [
    ...TAX_LAYERS.map((layer) => {
      const taxes = onTaxes.has(layer.key);
      const rate = onRate.has(layer.key);
      const shown = taxes || rate;
      const about = TAX_ABOUT[layer.key] ?? "";
      const note = !shown
        ? NO_EFFECT_TIP
        : !rate
          ? `${layer.label}: no effect on your marginal tax rate (it does not change with ${noun}).`
          : !taxes
            ? `${layer.label}: no amount at any ${noun}.`
            : null;
      return {
        key: layer.key,
        label: layer.label,
        short: layer.short,
        colour: layer.color,
        shape: "block",
        disabled: !shown,
        folded: !shown,
        tip: note ? `${note} ${about}`.trim() : about,
      };
    }),
    {
      key: "total",
      label: "Total",
      colour: CHART_COLOURS.text,
      tip: "Total: the taxes your firm is liable for (VAT apart) on the taxes card, and its whole marginal tax rate on the other. With VAT shown, both include net VAT.",
    },
  ];
}

/**
 * "Across profit": the firm's taxes and its marginal tax rate as one input
 * varies (taxable trading profit, paybill or rateable value), the
 * household calculator's "Across earnings" pair for a firm, under current
 * law in 2027-28. One set of chips drives both cards; each card's Options
 * pill chooses the input swept, which the caller fetches again
 * (onSweepChange). With no result yet, two placeholder cards.
 *
 * @param {Object} props
 * @param {Object|null} props.result - The calculate answer, with its `sweep`
 * @param {string} [props.sweep] - The input chosen to sweep ("profit", "paybill", "rateable_value")
 * @param {(value: string) => void} [props.onSweepChange] - Called with the input chosen
 * @param {string} props.yearLabel - "2027-28"
 * @param {boolean} [props.loading] - A new answer is on its way
 * (FirmView also passes `inputs`, the firm's inputs; the charts read
 * `result.inputs` and need nothing else)
 */
export default function AcrossProfit({ result, sweep, onSweepChange, yearLabel, loading = false }) {
  const by = result?.sweep?.by ?? sweep ?? "profit";
  const words = sweepWords(by);
  return (
    <>
      <SectionHeading
        icon="briefcase"
        id={ACROSS_ID}
        title={words.heading}
        subtitle={`How your firm's taxes and its marginal tax rate vary with ${words.vary}.`}
      />
      <section className="report-section across-profit" aria-busy={loading || undefined}>
        {result?.sweep?.baseline?.x?.length ? (
          <ProfitPair result={result} sweep={sweep ?? by} onSweepChange={onSweepChange} yearLabel={yearLabel} loading={loading} />
        ) : (
          <div className="charts-grid" data-testid="across-profit-placeholders">
            <PlaceholderCard
              kind={loading ? "pending" : "not-available"}
              icon="trend"
              title={`Taxes across ${words.noun}, ${yearLabel}`}
              description={`Your firm's taxes as its ${words.vary} varies.`}
            />
            <PlaceholderCard
              kind={loading ? "pending" : "not-available"}
              icon="percent"
              title={`Marginal tax rate across ${words.noun}, ${yearLabel}`}
              description={`The extra tax on each extra £1 of ${words.vary}.`}
            />
          </div>
        )}
      </section>
    </>
  );
}

/**
 * The two cards in step, side by side (stacked on a phone), as the
 * household's EarningsPair: one set of chips (VAT off at first),
 * the chip hovered brought forward on both, and the amount hovered on one
 * marked on the other.
 */
function ProfitPair({ result, sweep, onSweepChange, yearLabel, loading }) {
  const narrow = useNarrowViewport();
  const [hidden, setHidden] = useState(["vat"]);
  const [hover, setHover] = useState(null);
  const [focus, setFocus] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const words = sweepWords(result.sweep.by);
  const chips = useMemo(
    () => firmChips(taxesInUse(result.sweep), rateTaxesInUse(result.sweep), words.noun),
    [result.sweep, words.noun],
  );
  const legend = () => (
    <SeriesToggle
      lead="Show:"
      label="Taxes"
      series={chips}
      shown={chips.filter((chip) => !chip.disabled && !hidden.includes(chip.key)).map((chip) => chip.key)}
      onChange={(next) => {
        const mine = chips.filter((chip) => !chip.disabled).map((chip) => chip.key);
        setHidden(mine.filter((key) => !next.includes(key)));
      }}
      onHover={setFocus}
      collapseDisabled
      expanded={expanded}
      onExpandedChange={setExpanded}
      noEffectOn="either chart"
      narrow={narrow}
    />
  );
  // The input swept, in each card's Options pill
  const controlOptions = onSweepChange ? [{ label: "Across", value: sweep, onChange: onSweepChange, options: SWEEP_OPTIONS }] : [];
  const sync = { hidden, setHidden, hover, setHover, focus, setFocus, expanded, setExpanded, legend, controlOptions };
  return (
    <div
      className={`charts-grid single-year-chart-pair${loading ? " is-updating" : ""}`}
      data-testid="across-profit"
      style={loading ? { opacity: 0.6, transition: "opacity 0.2s ease" } : undefined}
    >
      <TaxesChart result={result} yearLabel={yearLabel} sync={sync} />
      <FirmMarginalRateChart result={result} yearLabel={yearLabel} sync={sync} />
    </div>
  );
}
