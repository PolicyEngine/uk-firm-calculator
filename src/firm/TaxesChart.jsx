import { useMemo, useRef, useState } from "react";
import NoBreakYear from "../components/NoBreakYear";
import { CHART_LOGO } from "../utils/chartLogo";
import { buildChartCsv } from "../utils/chartCsv";
import {
  GRID_PROPS,
  TICK_STYLE,
  AXIS_TITLE_STYLE,
  Y_TITLE_GUTTER,
  approxTextWidth,
  axisWidth,
  useNarrowViewport,
  CHART_COLOURS,
  sweepAxis,
  zeroBasedAxis,
  REFERENCE_DASH,
} from "../utils/chartTheme";
import ChartMoreInfo from "../components/ChartMoreInfo";
import useElementWidth from "../hooks/useElementWidth";
import ChartDownloadMenu from "../components/ChartDownloadMenu";
import ChartTooltip from "../components/ChartTooltip";
import TitleIcon from "../components/TitleIcon";
import ControlBar from "../components/ControlBar";
import {
  RowLegend,
  earningsChartHeight,
  earningsLayout,
  exportItem,
  poundsShort,
  ticksToDomain,
  tipPlacement,
  valueAt,
} from "../components/household/EarningsChart";
import { stackLayers } from "../components/household/netIncomeParts";
import { TAXES, TAX_COLOURS, money } from "./firmData";

/*
 * The firm's "Across profit" pair, first card: its taxes under current law
 * in 2027-28 as one input (taxable trading profit, paybill or rateable
 * value) varies, everything else held at the firm's own values. The
 * household calculator's EarningsChart, drawn the same way (a hand-drawn
 * SVG, stacked layers, an ink total line, a dashed "You" line), with taxes
 * in place of net income. The helpers the marginal rate card and
 * AcrossProfit share are exported from here, as the household
 * MarginalRateChart takes its own from EarningsChart.
 */

/** Where the firm cards' CSVs come from. */
export const FIRM_SOURCE = "PolicyEngine UK draft firm rules, current law 2027-28, firm calculator prototype";

/**
 * The words for each swept input. `heading` the section's title, `noun`
 * mid-sentence and in card titles ("Taxes across profit"), `vary` after
 * "varies with", `at` before your own amount ("At your £180,000 profit"),
 * `rateAt` for the rate card ("At £180,000 profit your marginal tax rate"),
 * `bump` the rise the service uses for each marginal rate.
 */
export const SWEEP_WORDS = {
  profit: {
    label: "Taxable trading profit",
    heading: "Across profit",
    noun: "profit",
    vary: "taxable trading profit",
    // A loss reads as one: "At your £150,000 loss", never "−£150,000 profit"
    at: (amount) => (amount < 0 ? `At your ${money(-amount)} loss` : `At your ${money(amount)} profit`),
    rateAt: (amount) => (amount < 0 ? `At a ${money(-amount)} loss` : `At ${money(amount)} profit`),
    bump: 1000,
  },
  paybill: {
    label: "Paybill",
    heading: "Across paybill",
    noun: "paybill",
    vary: "paybill",
    at: (amount) => `At your ${money(amount)} paybill`,
    rateAt: (amount) => `At a ${money(amount)} paybill`,
    bump: 1000,
  },
  rateable_value: {
    label: "Rateable value",
    heading: "Across rateable value",
    noun: "rateable value",
    vary: "rateable value",
    at: (amount) => `At your ${money(amount)} rateable value`,
    rateAt: (amount) => `At a rateable value of ${money(amount)}`,
    bump: 100,
  },
};

/** The words for a sweep, falling back to profit's for one this file does not know. */
export const sweepWords = (by) =>
  SWEEP_WORDS[by] ?? { ...SWEEP_WORDS.profit, label: String(by), heading: `Across ${by}`, noun: String(by), vary: String(by) };

/**
 * The x axis of a sweep, shared by both cards: from its first point to its
 * last, so no axis runs past the data. From £0 it is the household's
 * sweepAxis; a loss-making firm's profit sweep starts below £0, and then
 * the ticks are a round step's multiples inside it, £0 among them, on both
 * ends where a step allows.
 *
 * @param {number[]} xs - The sweep's points
 * @returns {{domain: [number, number], ticks: number[]}}
 */
export function sweepXAxis(xs) {
  const min = Math.min(0, xs?.[0] ?? 0);
  const max = xs?.length ? xs[xs.length - 1] : 0;
  if (min >= 0) return sweepAxis(max);
  const span = max - min || 1;
  const steps = [1000, 2000, 5000, 10000, 20000, 25000, 50000, 100000, 200000, 250000, 500000, 1000000];
  // The finest step with at most six gaps, one that lands on both ends if
  // there is one (−£250k to £500k: every £250k)
  const fits = steps.filter((candidate) => span / candidate <= 6);
  const onEnds = (candidate) => Math.abs(min % candidate) < 1e-6 && Math.abs(max % candidate) < 1e-6;
  const step = fits.find(onEnds) ?? fits[0] ?? steps[steps.length - 1];
  const ticks = [];
  for (let value = Math.ceil(min / step) * step; value <= max + 1e-9; value += step) ticks.push(value || 0);
  return { domain: [min, max], ticks };
}

/** The sweep selector's options, as the service's meta.sweeps lists them. */
export const SWEEP_OPTIONS = Object.entries(SWEEP_WORDS).map(([value, words]) => ({ value, label: words.label }));

/** Said wherever corporation tax is £0 because the firm is not a company. */
export const INCOME_TAX_NOTE =
  "Sole traders and partnerships pay income tax and National Insurance on profit, not corporation tax, so corporation tax is £0 here; the owners' tax is not in these totals.";

/** What each tax is, for its chip's tip. */
export const TAX_ABOUT = {
  corporation_tax:
    "Tax on a company's taxable profits. Sole traders and partnerships pay income tax on profit instead, which is not in these totals.",
  employer_ni: "Employer National Insurance on pay above the secondary threshold, less the Employment Allowance.",
  apprenticeship_levy: "A levy of 0.5% on a paybill over £3 million.",
  business_rates: "Rates on the rateable value of the firm's premises, less any reliefs.",
  other: "Other taxes and levies the firm is liable for, less credits paid out to it (such as payable R&D credits), so it can be below zero.",
  vat: "Net VAT paid over: VAT charged to customers less VAT on purchases. The firm collects it from customers rather than paying it from its own pocket, so it is off at first; showing it adds it to the total line.",
};

/** The chart layers, one per tax in TAXES order (VAT last), each in its own colour. */
export const TAX_LAYERS = TAXES.map((tax) => ({ key: tax.id, label: tax.label, short: tax.short, color: TAX_COLOURS[tax.id] }));

// A layer under £0.50 at every point is left off the chart and its key
const NEGLIGIBLE = 0.5;
// Headroom past the furthest value on each side of the y axis
const Y_HEADROOM = 0.1;
const TOTAL_COLOUR = CHART_COLOURS.ink;

/**
 * The total line's series: taxes other than VAT, or with VAT shown, those plus
 * net VAT (`all`, the model's own firm_tax).
 */
export const totalKey = (vatShown) => (vatShown ? "all" : "borne");

/** The total line's name. */
export const totalName = (vatShown) => (vatShown ? "Taxes and net VAT" : "Taxes excluding VAT");

/** The sweep as rows: x, each tax and the total, under current law. */
export function taxRows(sweep, vatShown = false) {
  const base = sweep?.baseline;
  if (!base?.x) return [];
  const total = totalKey(vatShown);
  return base.x.map((x, i) => {
    const row = { x, total: base[total]?.[i] ?? 0 };
    for (const tax of TAXES) row[tax.id] = base[tax.id]?.[i] ?? 0;
    return row;
  });
}

/** The tax layers some row uses, in stacking order. */
export function taxLayersInUse(rows) {
  return TAX_LAYERS.filter((layer) => rows.some((row) => Math.abs(row[layer.key] ?? 0) >= NEGLIGIBLE));
}

/** The taxes with any amount across the sweep (the taxes card's effect). */
export function taxesInUse(sweep) {
  return new Set(taxLayersInUse(taxRows(sweep, true)).map((layer) => layer.key));
}

/**
 * The firm's own figures at its own amount, from the answer's taxes and
 * totals (the figures the result card shows), when the sweep's "you" is the
 * firm's own input; else null and the chart reads the line. The sweep's 61
 * points rarely fall on your own amount.
 */
export function ownFigures(result) {
  const sweep = result?.sweep;
  if (!sweep || !result.totals || !Array.isArray(result.taxes)) return null;
  const input = result.inputs?.[sweep.by];
  if (typeof input === "number" && Math.abs(input - sweep.you) > 0.5) return null;
  const out = { borne: result.totals.borne?.baseline, all: result.totals.all?.baseline };
  for (const tax of result.taxes) out[tax.id] = tax.baseline;
  return [out.borne, out.all].every(Number.isFinite) ? out : null;
}

/**
 * The card's one sentence: your firm at your own amount. "At your £180,000
 * profit, your firm pays about £91,575 a year in taxes."
 */
export function taxesSentence({ by, you, amount, vatShown = false }) {
  if (you === null || you === undefined || amount === null || amount === undefined || !Number.isFinite(amount)) return null;
  const at = sweepWords(by).at(you);
  if (Math.round(amount) === 0) return `${at}, your firm ${vatShown ? "pays none of the taxes or VAT" : "is liable for none of the taxes"} the calculator covers.`;
  return vatShown
    ? `${at}, your firm pays about ${money(amount)} a year in taxes and net VAT.`
    : `${at}, your firm pays about ${money(amount)} a year in taxes.`;
}

const linePath = (points, x, y, key) => points.map((p, i) => `${i ? "L" : "M"}${x(p.x).toFixed(2)},${y(p[key]).toFixed(2)}`).join("");

/** A stacked layer's band: its top edge left to right, its foot back. */
const bandPath = (rows, band, x, y) => {
  const topEdge = rows.map((row, i) => `${i ? "L" : "M"}${x(row.x).toFixed(2)},${y(band[i].hi).toFixed(2)}`);
  const foot = rows.map((row, i) => `L${x(row.x).toFixed(2)},${y(band[i].lo).toFixed(2)}`).reverse();
  return `${topEdge.join("")}${foot.join("")}Z`;
};

/** Linear interpolation of `key` at `at` along rows by x. */
const lineAt = (rows, at, key) => valueAt(rows.map((row) => ({ ...row, income: row.x })), at, key);

/**
 * Taxes across the swept input under current law, as the household's net
 * income card: each tax a stacked layer (a negative one, such as payable
 * credits, below zero), the total in ink over them, a dashed line at your
 * own amount. The total is the taxes the firm bears; VAT, which it collects
 * from customers, is a layer of its own, off at first, and showing it adds
 * it to the total line.
 *
 * @param {Object} props
 * @param {Object} props.result - The calculate answer (its sweep, taxes, totals, flags)
 * @param {string} props.yearLabel - "2027-28"
 * @param {string} [props.name] - What its files are named after
 * @param {Object} [props.sync] - Shared with the marginal rate card
 *   (AcrossProfit): { hidden, hover, setHover, focus, setFocus, legend,
 *   controlOptions }
 */
export default function TaxesChart({ result, yearLabel, name = "your-firm", sync = null }) {
  const sweep = result.sweep;
  const words = sweepWords(sweep.by);
  const narrow = useNarrowViewport();
  const [wrapperRef, measured] = useElementWidth();
  const chartRef = useRef(null);
  const [hover, setHover] = useState(null);
  const [pointerLayer, setPointerLayer] = useState(null);
  // Alone (no `sync`), VAT stays off and the key is a row of names: the
  // chips are AcrossProfit's, shared with the marginal rate card
  const hidden = useMemo(() => sync?.hidden ?? ["vat"], [sync?.hidden]);
  const focus = sync?.setFocus ? sync.focus : null;
  const vatShown = !hidden.includes("vat");
  const width = measured > 0 ? measured : narrow ? 358 : 560;
  const title = `Taxes across ${words.noun}, ${yearLabel}`;

  const rows = useMemo(() => taxRows(sweep, vatShown), [sweep, vatShown]);
  const layers = useMemo(() => taxLayersInUse(rows), [rows]);
  const shownLayers = useMemo(() => layers.filter((layer) => !hidden.includes(layer.key)), [layers, hidden]);
  const totalShown = !hidden.includes("total");
  const stack = useMemo(() => stackLayers(rows, shownLayers), [rows, shownLayers]);

  const {
    domain: [xMin, xMax],
    ticks: xTicks,
  } = sweepXAxis(sweep.baseline.x);
  const you = typeof sweep.you === "number" ? sweep.you : null;
  // Your own amount: the answer's own figures, else read off the line
  const own = ownFigures(result);
  const total = totalKey(vatShown);
  const youAt = you === null ? null : own ? own[total] : lineAt(rows, you, "total");

  const yAxis = zeroBasedAxis([stack.top, stack.bottom, ...rows.map((row) => row.total), youAt], { pad: Y_HEADROOM });
  const yTicks = ticksToDomain(yAxis);
  const yLo = yTicks[0];
  const yHi = yTicks[yTicks.length - 1];

  const left = axisWidth(yTicks, poundsShort);
  const right = 20;
  const { plotH, top } = earningsLayout(narrow);
  const height = earningsChartHeight(narrow);
  const plotW = Math.max(width - left - right, 40);
  const x = (v) => left + ((v - xMin) / (xMax - xMin || 1)) * plotW;
  const y = (v) => top + plotH - ((v - yLo) / (yHi - yLo || 1)) * plotH;

  const youX = you !== null && you >= xMin && you <= xMax ? x(you) : null;
  const youLabel = youAt === null ? "You" : `You: ${money(youAt)}`;
  const youOnLeft = youX !== null && youX + 6 + approxTextWidth(youLabel, 13) > width;

  const onMove = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    const at = xMin + (px / plotW) * (xMax - xMin);
    const value = yLo + ((plotH - py) / plotH) * (yHi - yLo);
    let best = 0;
    rows.forEach((row, i) => {
      if (Math.abs(row.x - at) < Math.abs(rows[best].x - at)) best = i;
    });
    setHover(best);
    sync?.setHover?.({ x: rows[best].x, card: "taxes" });
    const under = shownLayers.find((layer) => {
      const band = stack.bands[layer.key]?.[best];
      return band && value >= Math.min(band.lo, band.hi) && value <= Math.max(band.lo, band.hi) && Math.abs(band.hi - band.lo) > 0;
    });
    setPointerLayer(under ? under.key : null);
  };

  const highlighted = focus ? [focus] : pointerLayer ? [pointerLayer] : null;
  const hovered = hover !== null ? (rows[hover] ?? null) : null;
  const legendItems = [...shownLayers.map((layer) => ({ label: layer.label, color: layer.color })), { label: totalName(vatShown), color: TOTAL_COLOUR, type: "line" }];
  const noCorporationTax = result.flags?.pays_corporation_tax === false;
  const youSentence = taxesSentence({ by: sweep.by, you, amount: youAt, vatShown });
  const totalWords = vatShown ? "the taxes it is liable for plus the net VAT it pays over" : "the taxes it is liable for (VAT, which it collects from customers, is left out)";
  const description = `Your firm's taxes as its ${words.vary} varies, by tax, while everything else stays at your values. The total is ${totalWords}.`;

  const download = {
    chartRef,
    name: `${name}-taxes-${sweep.by.replace(/_/g, "-")}-${yearLabel}`,
    exportOptions: {
      title,
      description: `Your firm's taxes in ${yearLabel} as its ${words.vary} varies, by tax.`,
      legendItems: legendItems.map(exportItem),
      logo: CHART_LOGO,
      svgSelector: "svg.earnings-svg",
      reservedLegendHeight: 0,
    },
    csv: () =>
      buildChartCsv({
        title,
        units: "£ a year, current law",
        source: FIRM_SOURCE,
        columns: [
          { key: "x", label: `${words.label} (£)`, decimals: 0 },
          ...TAX_LAYERS.map((layer) => ({ key: layer.key, label: `${layer.label} (£)`, decimals: 2 })),
          { key: "total", label: `${totalName(vatShown)} (£)`, decimals: 2 },
        ],
        rows,
      }),
  };

  const layerTip = hovered && pointerLayer ? layers.find((layer) => layer.key === pointerLayer) : null;
  const tooltipPayload = !hovered
    ? []
    : layerTip
      ? [{ dataKey: `layer-${layerTip.key}`, name: layerTip.label, value: hovered[layerTip.key] ?? 0, color: layerTip.color }]
      : [
          ...shownLayers
            .filter((layer) => Math.abs(hovered[layer.key] ?? 0) >= NEGLIGIBLE)
            .map((layer) => ({ dataKey: `layer-${layer.key}`, name: layer.label, value: hovered[layer.key], color: layer.color })),
          { dataKey: "total", name: totalName(vatShown), value: hovered.total, color: TOTAL_COLOUR },
        ];
  const tipSide = tipPlacement(hovered ? x(hovered.x) : 0, width);
  const unitX = Y_TITLE_GUTTER - 10;
  const unitY = top + plotH / 2;

  return (
    <div className="card single-year-card" data-testid="firm-taxes-across">
      <div className="chart-header">
        <div>
          <h3>
            <TitleIcon name="trend" />
            <span className="title-text">{title}</span>
          </h3>
          <p className="chart-description">
            {youSentence ?? description}
            {/* Corporation tax is £0 for a sole trader or partnership: said
                here, where the total would otherwise read as complete */}
            {noCorporationTax && ` ${INCOME_TAX_NOTE}`}
          </p>
        </div>
        <ChartDownloadMenu download={download} chartTitle={title} />
      </div>
      <div className="chart-view-switch chart-controls">
        <ControlBar name={title} options={sync?.controlOptions ?? []} />
      </div>
      <div ref={wrapperRef} className="earnings-plot chart-plot">
        <div ref={chartRef} className="earnings-plot-inner">
          <svg
            className="earnings-svg"
            width={width}
            height={height}
            role="img"
            aria-label={`${title}. Your firm's taxes by tax, for ${words.vary} from ${money(xMin)} to ${money(xMax)}.`}
          >
            {yTicks.map((tick) => (
              <g key={`y-${tick}`}>
                <line x1={left} x2={left + plotW} y1={y(tick)} y2={y(tick)} stroke={tick === 0 && yLo < 0 ? CHART_COLOURS.text : GRID_PROPS.stroke} />
                <text x={left - 8} y={y(tick)} dy="0.35em" textAnchor="end" {...TICK_STYLE}>
                  {poundsShort(tick)}
                </text>
              </g>
            ))}
            <text
              className="chart-unit-label"
              x={unitX}
              y={unitY}
              transform={`rotate(-90, ${unitX}, ${unitY})`}
              fontSize={12}
              fontWeight={500}
              fill={CHART_COLOURS.axisTitle}
              textAnchor="middle"
            >
              Tax a year
            </text>

            {shownLayers.map((layer) => (
              <path
                key={layer.key}
                className="earnings-layer"
                data-layer={layer.key}
                d={bandPath(rows, stack.bands[layer.key], x, y)}
                fill={layer.color}
                fillOpacity={highlighted ? (highlighted.includes(layer.key) ? 0.95 : 0.2) : 0.85}
                stroke="none"
                style={{ transition: "fill-opacity 0.15s ease" }}
              />
            ))}

            {totalShown && (
              <path
                className="earnings-total"
                d={linePath(rows, x, y, "total")}
                fill="none"
                stroke={TOTAL_COLOUR}
                strokeWidth={2.5}
                strokeOpacity={highlighted && !highlighted.includes("total") ? 0.3 : 1}
              />
            )}

            <line x1={left} x2={left + plotW} y1={top + plotH} y2={top + plotH} stroke={CHART_COLOURS.axis} />
            {/* A sweep from below £0 (a loss): an upright line at £0 */}
            {xMin < 0 && (
              <line className="earnings-x-zero" x1={x(0)} x2={x(0)} y1={top} y2={top + plotH} stroke={CHART_COLOURS.zeroLine} strokeWidth={1} pointerEvents="none" />
            )}
            {xTicks.map((tick) => (
              <text key={`x-${tick}`} x={x(tick)} y={top + plotH + 18} textAnchor="middle" {...TICK_STYLE}>
                {poundsShort(tick)}
              </text>
            ))}
            <text
              x={left + plotW / 2}
              y={height - 4}
              textAnchor="middle"
              fill={AXIS_TITLE_STYLE.fill}
              fontSize={AXIS_TITLE_STYLE.fontSize}
              fontWeight={AXIS_TITLE_STYLE.fontWeight}
            >
              {words.label}
            </text>

            {youX !== null && (
              <g className="earnings-you" data-you={you}>
                <line x1={youX} x2={youX} y1={top} y2={top + plotH} stroke={CHART_COLOURS.text} strokeWidth={1.25} strokeDasharray={REFERENCE_DASH} />
                {youAt !== null && <circle cx={youX} cy={y(youAt)} r={5} fill={TOTAL_COLOUR} stroke={CHART_COLOURS.surface} strokeWidth={2} />}
                <text
                  x={youX + (youOnLeft ? -6 : 6)}
                  y={top + 12}
                  textAnchor={youOnLeft ? "end" : "start"}
                  fontSize={13}
                  fontWeight={600}
                  fill={CHART_COLOURS.text}
                  stroke={CHART_COLOURS.surface}
                  strokeWidth={4}
                  paintOrder="stroke"
                >
                  {youLabel}
                </text>
              </g>
            )}

            {sync?.hover && sync.hover.card !== "taxes" && sync.hover.x >= xMin && sync.hover.x <= xMax && (
              <line
                className="earnings-synced-guide"
                x1={x(sync.hover.x)}
                x2={x(sync.hover.x)}
                y1={top}
                y2={top + plotH}
                stroke={CHART_COLOURS.noChange}
                strokeWidth={1}
                pointerEvents="none"
              />
            )}

            {hovered && (
              <g className="earnings-hover" pointerEvents="none">
                <line x1={x(hovered.x)} x2={x(hovered.x)} y1={top} y2={top + plotH} stroke={CHART_COLOURS.noChange} strokeWidth={1} />
                <circle cx={x(hovered.x)} cy={y(hovered.total)} r={3.5} fill={TOTAL_COLOUR} />
              </g>
            )}
            <rect
              className="earnings-hover-area"
              x={left}
              y={top}
              width={plotW}
              height={plotH}
              fill="transparent"
              onMouseMove={onMove}
              onMouseLeave={() => {
                setHover(null);
                setPointerLayer(null);
                sync?.setHover?.(null);
              }}
            />
          </svg>
          {hovered && (
            <div className="earnings-tooltip" style={{ ...tipSide, top: top + 8 }}>
              <ChartTooltip
                active
                payload={tooltipPayload}
                label={hovered.x}
                format={money}
                labelFormat={(v) => (layerTip ? `At ${poundsShort(v)}` : <NoBreakYear text={`${words.label} ${money(v)}, ${yearLabel}`} />)}
                grouped={false}
                showZero
              />
            </div>
          )}
        </div>
      </div>
      <div className="single-year-legend chart-legend">{sync?.legend ? sync.legend() : <RowLegend items={legendItems} />}</div>
      <div className="card-logo chart-logo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={CHART_LOGO.href} alt="PolicyEngine" />
      </div>
      <div className="chart-footer">
        <ChartMoreInfo
          info={{
            shows: description,
            how: [
              `We calculate your firm again at 61 amounts of ${words.vary} from ${money(xMin)} to ${money(xMax)}, with PolicyEngine UK's draft firm rules for ${yearLabel}, holding every other input at your values.`,
              "Each layer is one tax, and the line is the total. A tax below zero (credits paid out to the firm) is drawn under £0.",
              vatShown
                ? "The total includes net VAT: VAT charged to customers less VAT on purchases, which can be a refund."
                : "The total is the taxes your firm is liable for. VAT is collected from customers, so it is left out unless you show it.",
              `The upright dashed line marks your own ${words.noun}; the figure there is your firm's own result.`,
            ],
            caveats: [noCorporationTax && INCOME_TAX_NOTE],
          }}
        />
      </div>
    </div>
  );
}
