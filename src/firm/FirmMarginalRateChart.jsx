import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ReferenceDot, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";
import NoBreakYear from "../components/NoBreakYear";
import { CHART_LOGO } from "../utils/chartLogo";
import { buildChartCsv } from "../utils/chartCsv";
import { AXIS_LINE, AXIS_TITLE_STYLE, GRID_PROPS, TICK_STYLE, axisWidth, useNarrowViewport, CHART_COLOURS, REFERENCE_DASH } from "../utils/chartTheme";
import UnitLabel from "../components/households/UnitLabel";
import ChartMoreInfo from "../components/ChartMoreInfo";
import ChartDownloadMenu from "../components/ChartDownloadMenu";
import ChartTooltip from "../components/ChartTooltip";
import TitleIcon from "../components/TitleIcon";
import ControlBar from "../components/ControlBar";
import { RowLegend, earningsChartHeight, exportItem, poundsShort, tipPlacement } from "../components/household/EarningsChart";
import { EdgeMarker } from "../components/household/MarginalRateChart";
import { rateAxis } from "../components/household/marginalRateParts";
import { BORNE_IDS, money, pct } from "./firmData";
import { FIRM_SOURCE, INCOME_TAX_NOTE, TAX_LAYERS, sweepWords, sweepXAxis, totalKey } from "./TaxesChart";

/*
 * The firm's "Across profit" pair, second card: the marginal tax rate under
 * current law, the extra tax on each extra £1 of the swept input, stacked
 * by tax. The household calculator's MarginalRateChart, on the same
 * Recharts chart.
 */

// The plot's right margin (the chart's margin.right)
const RIGHT_MARGIN = 20;
const TOTAL_COLOUR = CHART_COLOURS.ink;
// A part smaller than this at every point is left off the chart and its key
export const NEGLIGIBLE_RATE = 0.005;
const clampTo = ([lo, hi]) => (value) => Math.min(hi, Math.max(lo, value));

/** The stacked key for a part: its drawn value. */
export const drawnKey = (id) => `${id}Drawn`;

/**
 * Each tax's part of the marginal rate at every point of the sweep. The
 * service gives the total rates itself (borne_marginal_rate and
 * all_marginal_rate, from a small rise at each point), which are exact; the
 * parts are each borne tax's change from that point to the next over the
 * change in x (the last point looks back), scaled so they add up to the
 * service's borne rate. VAT's part is all_marginal_rate less
 * borne_marginal_rate, exactly.
 *
 * Where the differences explain nothing (all zero) but the rate is not, the
 * shares come from the nearest step that has them, else from "other". Where
 * the differences nearly cancel (a rise in one tax against a fall in
 * another), scaling would blow them up: they are kept as they are and the
 * rest goes to the largest.
 *
 * @returns {Array<Object>} One per point: {x, borne, all, vat, <tax id>}
 */
export function rateParts(side) {
  if (!side?.x?.length) return [];
  const { x } = side;
  const n = x.length;
  const diffs = x.map((_, i) => {
    const j = i < n - 1 ? i : i - 1;
    if (j < 0) return Object.fromEntries(BORNE_IDS.map((id) => [id, 0]));
    const dx = x[j + 1] - x[j] || 1;
    return Object.fromEntries(BORNE_IDS.map((id) => [id, ((side[id]?.[j + 1] ?? 0) - (side[id]?.[j] ?? 0)) / dx]));
  });
  const reach = (d) => BORNE_IDS.reduce((sum, id) => sum + Math.abs(d[id]), 0);
  const nearestShares = (i) => {
    for (let k = 1; k < n; k += 1) {
      for (const j of [i - k, i + k]) {
        if (j >= 0 && j < n && reach(diffs[j]) > 1e-9) return diffs[j];
      }
    }
    return null;
  };
  return x.map((at, i) => {
    const borne = side.borne_marginal_rate?.[i] ?? 0;
    const all = side.all_marginal_rate?.[i] ?? borne;
    const row = { x: at, borne, all, vat: all - borne };
    for (const id of BORNE_IDS) row[id] = 0;
    if (Math.abs(borne) < 1e-9) return row;
    let d = diffs[i];
    if (reach(d) <= 1e-9) d = nearestShares(i);
    if (!d) {
      row.other = borne;
      return row;
    }
    const sum = BORNE_IDS.reduce((total, id) => total + d[id], 0);
    if (Math.abs(sum) >= 0.5 * reach(d)) {
      for (const id of BORNE_IDS) row[id] = (d[id] * borne) / sum;
    } else {
      // Nearly cancelling: kept as they are, the rest on the largest
      const largest = BORNE_IDS.reduce((a, b) => (Math.abs(d[b]) > Math.abs(d[a]) ? b : a));
      for (const id of BORNE_IDS) row[id] = d[id];
      row[largest] += borne - sum;
    }
    return row;
  });
}

/** The rate parts in use on some row, in stacking order (VAT only when shown). */
export function ratePartsInUse(rows, vatShown = false) {
  return TAX_LAYERS.filter((layer) => (layer.key !== "vat" || vatShown) && rows.some((row) => Math.abs(row[layer.key] ?? 0) >= NEGLIGIBLE_RATE));
}

/** The taxes with any part in the marginal rate across the sweep (the rate card's effect). */
export function rateTaxesInUse(sweep) {
  return new Set(ratePartsInUse(rateParts(sweep?.baseline), true).map((layer) => layer.key));
}

/** The point whose step holds `at`: the last at or below it (x ascending). */
export function stepIndex(xs, at) {
  if (!xs?.length || at === null || at === undefined) return -1;
  let found = 0;
  for (let i = 0; i < xs.length; i += 1) {
    if (xs[i] <= at + 1e-9) found = i;
    else break;
  }
  return found;
}

/**
 * Your own marginal rate at your own amount: the service's
 * `you_marginal_rate` (worked out at your amount itself), its total and
 * its parts by tax; VAT's part is its rate on taxes and VAT less the rate
 * on taxes borne. Without it (an older answer), the rate at the sweep point
 * at or below your amount, from the chart's own parts. Null when your
 * amount is outside the sweep.
 *
 * @param {Object} sweep - The answer's sweep
 * @param {boolean} vatShown - Whether the total includes net VAT
 * @param {Array<Object>} [parts] - rateParts(sweep.baseline), for the fallback
 * @returns {{rate: number, parts: Object}|null}
 */
export function rateAtYou(sweep, vatShown, parts = null) {
  const base = sweep?.baseline;
  const xs = base?.x ?? [];
  const you = sweep?.you;
  if (!xs.length || typeof you !== "number" || you < xs[0] || you > xs[xs.length - 1] + 1e-6) return null;
  const own = base.you_marginal_rate;
  if (own && Number.isFinite(own.borne)) {
    const all = Number.isFinite(own.all) ? own.all : own.borne;
    const byTax = Object.fromEntries(BORNE_IDS.map((id) => [id, own.by_tax?.[id] ?? 0]));
    return { rate: vatShown ? all : own.borne, parts: { ...byTax, vat: all - own.borne } };
  }
  const rows = parts ?? rateParts(base);
  const row = rows[stepIndex(xs, you)];
  return row ? { rate: row[totalKey(vatShown)], parts: row } : null;
}

/**
 * The rate as money for the sentence: "of your next £1,000 of profit £265
 * goes in tax". Over £1,000 of profit or paybill; over £1,000 of rateable
 * value, or £100 (the service's own step) where the rate passes 200%, a
 * cliff that £1,000 would overstate.
 */
export function rateMoney(by, rate) {
  const unit = by === "rateable_value" && Math.abs(rate) > 2 ? 100 : 1000;
  const amount = Math.round(unit * rate);
  const abs = money(Math.abs(amount));
  if (by === "paybill") {
    if (amount === 0) return `your next ${money(unit)} of pay costs adds no tax`;
    return amount > 0 ? `your next ${money(unit)} of pay costs adds ${abs} in tax` : `your next ${money(unit)} of pay costs cuts your taxes by ${abs}`;
  }
  if (by === "rateable_value") {
    if (amount === 0) return `each extra ${money(unit)} of rateable value adds no tax`;
    return amount > 0 ? `each extra ${money(unit)} of rateable value adds ${abs} in tax` : `each extra ${money(unit)} of rateable value cuts your taxes by ${abs}`;
  }
  if (amount === 0) return `none of your next ${money(unit)} of profit goes in tax`;
  return amount > 0 ? `of your next ${money(unit)} of profit ${abs} goes in tax` : `your next ${money(unit)} of profit cuts your taxes by ${abs}`;
}

/**
 * The rate card's one sentence: "At £180,000 profit your marginal tax rate
 * is 26.5%, so of your next £1,000 of profit £265 goes in tax."
 */
export function rateSentence({ by, you, rate }) {
  if (you === null || you === undefined || rate === null || rate === undefined || !Number.isFinite(rate)) return null;
  return `${sweepWords(by).rateAt(you)} your marginal tax rate is ${pct(rate)}, so ${rateMoney(by, rate)}.`;
}

/** Your parts as words, largest first: "corporation tax 26.5%". */
export function describeTaxParts(parts, vatShown = false) {
  if (!parts) return "";
  return TAX_LAYERS.filter((layer) => (layer.key !== "vat" || vatShown) && Math.abs(parts[layer.key] ?? 0) >= NEGLIGIBLE_RATE)
    .sort((a, b) => parts[b.key] - parts[a.key])
    .map((layer) => `${layer.key === "vat" ? "VAT" : layer.label.charAt(0).toLowerCase() + layer.label.slice(1)} ${pct(parts[layer.key])}`)
    .join(", ");
}

/**
 * The tooltip: the parts in use and the total (in full, not clipped to the
 * axis), or on one part, that part alone.
 */
export function FirmRateTooltip({ point, label, yearLabel, parts, totalLabel, focusPart = null }) {
  if (!point) return null;
  const shared = { active: true, label: point.x, grouped: false, showZero: true, format: (value) => pct(value) };
  const one = focusPart ? (parts ?? []).find((part) => part.key === focusPart) : null;
  if (one) {
    return <ChartTooltip {...shared} labelFormat={(value) => `At ${poundsShort(value)}`} payload={[{ dataKey: one.key, name: one.label, value: point[one.key] ?? 0, color: one.color }]} />;
  }
  const partRows = (parts ?? [])
    .filter((part) => Math.abs(point[part.key] ?? 0) >= 0.0005)
    .map((part) => ({ dataKey: part.key, name: part.label, value: point[part.key], color: part.color }));
  return (
    <ChartTooltip
      {...shared}
      labelFormat={(value) => <NoBreakYear text={`${label} ${money(value)}, ${yearLabel}`} />}
      payload={[...partRows, { dataKey: "total", name: totalLabel, value: point.totalRaw, color: TOTAL_COLOUR }]}
    />
  );
}

/**
 * Marginal tax rate across the swept input under current law: of each
 * extra £1 of profit, paybill or rateable value, the extra tax the firm
 * pays, from the service's own rates at each of the sweep's points, stacked
 * as steps by tax under the total line. The total is the rate on taxes
 * borne; with VAT shown, on taxes and net VAT, as on the taxes card. The
 * axis runs from 0% to 100%, wider for a rate outside it as far as −100%
 * and 200%; a rate past either end is marked at the edge, and the tooltip
 * gives it in full.
 *
 * @param {Object} props - As TaxesChart's: result, yearLabel, name, sync
 */
export default function FirmMarginalRateChart({ result, yearLabel, name = "your-firm", sync = null }) {
  const sweep = result.sweep;
  const words = sweepWords(sweep.by);
  const narrow = useNarrowViewport();
  const chartRef = useRef(null);
  const hidden = useMemo(() => sync?.hidden ?? ["vat"], [sync?.hidden]);
  const vatShown = !hidden.includes("vat");
  const focusKey = sync?.setFocus ? sync.focus : null;
  const total = totalKey(vatShown);
  const totalLabel = vatShown ? "Total rate on taxes and net VAT" : "Total rate on taxes excluding VAT";

  const partRows = useMemo(() => rateParts(sweep.baseline), [sweep]);
  const parts = useMemo(() => ratePartsInUse(partRows, vatShown), [partRows, vatShown]);
  const rawRows = useMemo(
    () =>
      partRows.map((row, i) => {
        const out = { x: row.x, to: partRows[i + 1]?.x ?? row.x, total: row[total] };
        for (const layer of TAX_LAYERS) {
          out[layer.key] = row[layer.key];
          out[drawnKey(layer.key)] = layer.key === "vat" && !vatShown ? 0 : row[layer.key];
        }
        return out;
      }),
    [partRows, total, vatShown],
  );
  const rateBounds = useMemo(() => {
    const values = [];
    for (const row of rawRows) {
      values.push(row.total);
      const drawn = parts.map((part) => row[drawnKey(part.key)] ?? 0);
      values.push(drawn.filter((v) => v < 0).reduce((a, b) => a + b, 0), drawn.filter((v) => v > 0).reduce((a, b) => a + b, 0));
    }
    return rateAxis(values);
  }, [rawRows, parts]);
  const clamp = clampTo(rateBounds.domain);
  const data = useMemo(() => {
    const toAxis = clampTo(rateBounds.domain);
    return rawRows.map((row) => ({ ...row, total: toAxis(row.total), totalRaw: row.total }));
  }, [rawRows, rateBounds]);

  const [pointer, setPointer] = useState(null);
  const title = `Marginal tax rate across ${words.noun}, ${yearLabel}`;
  const { domain: xDomain, ticks: xTicks } = sweepXAxis(sweep.baseline.x);
  const [xMin, xMax] = xDomain;
  const you = typeof sweep.you === "number" ? sweep.you : null;
  const yours = useMemo(() => rateAtYou(sweep, vatShown, partRows), [sweep, vatShown, partRows]);
  const youShown = you !== null && you >= xMin && you <= xMax;
  const yTicks = rateBounds.ticks;
  const tickFormat = (value) => pct(value);
  const yAxisWidth = axisWidth(yTicks, tickFormat);
  const clearPointer = () => {
    setPointer(null);
    sync?.setHover?.(null);
  };
  const tipRef = useRef(null);
  useLayoutEffect(() => {
    const tip = tipRef.current;
    if (!tip || !pointer) return;
    const h = tip.offsetHeight;
    const topAt = pointer.y < pointer.height / 2 ? pointer.y + 12 : pointer.y - 12 - h;
    tip.style.top = `${Math.max(0, Math.min(topAt, pointer.height - h))}px`;
  }, [pointer]);
  const lastTouch = useRef(0);
  const onPointer = (event) => {
    const at = event.touches?.[0] ?? event.changedTouches?.[0] ?? event;
    const box = event.currentTarget.getBoundingClientRect();
    const plotW = box.width - yAxisWidth - RIGHT_MARGIN;
    const px = at.clientX - box.left - yAxisWidth;
    if (plotW <= 0 || px < 0 || px > plotW) {
      clearPointer();
      return;
    }
    const value = xDomain[0] + (px / plotW) * (xDomain[1] - xDomain[0]);
    const index = stepIndex(data.map((row) => row.x), value);
    if (index < 0) return;
    setPointer({ x: value, row: data[index], left: at.clientX - box.left, y: at.clientY - box.top, width: box.width, height: box.height });
    sync?.setHover?.({ x: value, card: "rate" });
  };
  const onTouchDone = (event) => {
    lastTouch.current = event.timeStamp;
    clearPointer();
  };
  const onTouch = (event) => {
    lastTouch.current = event.timeStamp;
    onPointer(event);
  };
  const onMouse = (event) => {
    if (lastTouch.current && event.timeStamp - lastTouch.current < 1000) return;
    onPointer(event);
  };

  const legendItems = [
    ...parts.filter((part) => !hidden.includes(part.key)).map((part) => ({ label: part.label, color: part.color })),
    { label: totalLabel, color: TOTAL_COLOUR, type: "line" },
  ];
  // Sole traders and partnerships pay income tax on profit, which is not in
  // the firm's totals: said where the rate would read as 0%
  const noCorporationTax = result.flags?.pays_corporation_tax === false;
  const totalWords = vatShown ? "taxes and net VAT" : "the taxes your firm is liable for";
  const rateWords = yours ? rateSentence({ by: sweep.by, you, rate: yours.rate }) : null;
  const sentence = rateWords
    ? `${rateWords}${noCorporationTax && sweep.by === "profit" ? ` ${INCOME_TAX_NOTE}` : ""}`
    : `Of each extra £1 of ${words.vary}, the extra tax your firm pays.`;
  const exportDescription = `The extra tax on each extra £1 of ${words.vary} in ${yearLabel}, by tax.`;
  const download = {
    chartRef,
    name: `${name}-marginal-tax-rate-${sweep.by.replace(/_/g, "-")}-${yearLabel}`,
    exportOptions: { title, description: exportDescription, legendItems: legendItems.map(exportItem), logo: CHART_LOGO, reservedLegendHeight: 0 },
    csv: () =>
      buildChartCsv({
        title,
        units: `Extra tax on an extra £1 of ${words.vary}; from this point to the next; current law`,
        source: FIRM_SOURCE,
        columns: [
          { key: "x", label: `${words.label} (£)`, decimals: 0 },
          { key: "to", label: `To ${words.vary} (£)`, decimals: 0 },
          ...TAX_LAYERS.filter((layer) => layer.key !== "vat" || vatShown).map((layer) => ({ key: layer.key, label: layer.label, decimals: 4 })),
          { key: "total", label: `Marginal tax rate on ${totalWords}`, decimals: 4 },
        ],
        rows: rawRows,
      }),
  };
  const height = earningsChartHeight(narrow);
  const yourParts = yours ? describeTaxParts(yours.parts, vatShown) : "";
  const youText = yours ? `You: ${pct(yours.rate)}` : "You";
  const cliff = rawRows.some((row) => Math.abs(row.total) > 1);

  return (
    <div className="card single-year-card single-year-mtr" data-testid="firm-marginal-rate">
      <div className="chart-header">
        <div>
          <h3>
            <TitleIcon name="percent" />
            <span className="title-text">{title}</span>
          </h3>
          <p className="chart-description">{sentence}</p>
        </div>
        <ChartDownloadMenu download={download} chartTitle={title} />
      </div>
      <div className="chart-view-switch chart-controls">
        <ControlBar name={title} options={sync?.controlOptions ?? []} />
      </div>
      <div
        ref={chartRef}
        className="chart-plot mtr-plot"
        role="img"
        aria-label={`${title}. ${exportDescription}`}
        onMouseMove={onMouse}
        onMouseLeave={clearPointer}
        onTouchStart={onTouch}
        onTouchMove={onTouch}
        onTouchEnd={onTouchDone}
        onTouchCancel={onTouchDone}
      >
        <ResponsiveContainer width="100%" height={height} initialDimension={{ width: 560, height }}>
          <ComposedChart data={data} margin={{ top: 12, right: RIGHT_MARGIN, left: 0, bottom: 0 }} stackOffset="sign" accessibilityLayer={false}>
            <CartesianGrid {...GRID_PROPS} />
            <XAxis
              dataKey="x"
              type="number"
              axisLine={AXIS_LINE}
              tickLine={false}
              tick={TICK_STYLE}
              tickFormatter={poundsShort}
              ticks={xTicks}
              domain={xDomain}
              height={44}
              label={{ value: words.label, position: "insideBottom", offset: 4, style: AXIS_TITLE_STYLE }}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={TICK_STYLE}
              ticks={yTicks}
              domain={[yTicks[0], yTicks[yTicks.length - 1]]}
              allowDataOverflow
              tickFormatter={tickFormat}
              width={yAxisWidth}
            />
            {parts
              .filter((part) => !hidden.includes(part.key))
              .map((part) => (
                <Area
                  key={part.key}
                  type="stepAfter"
                  dataKey={drawnKey(part.key)}
                  name={part.label}
                  stackId="parts"
                  fill={part.color}
                  fillOpacity={focusKey ? (focusKey === part.key ? 0.95 : 0.2) : 0.85}
                  stroke="none"
                  activeDot={false}
                  isAnimationActive={false}
                />
              ))}
            {youShown && (
              <ReferenceLine
                x={you}
                stroke={CHART_COLOURS.text}
                strokeDasharray={REFERENCE_DASH}
                className="mtr-you"
                label={{
                  value: youText,
                  position: (you - xMin) / (xMax - xMin || 1) < 0.75 ? "insideTopLeft" : "insideTopRight",
                  fill: CHART_COLOURS.text,
                  fontSize: 13,
                  fontWeight: 600,
                  stroke: CHART_COLOURS.surface,
                  strokeWidth: 4,
                  paintOrder: "stroke",
                }}
              />
            )}
            <ReferenceLine y={0} stroke={CHART_COLOURS.zeroLine} />
            {/* A sweep from below £0 (a loss): an upright line at £0 */}
            {xMin < 0 && <ReferenceLine x={0} stroke={CHART_COLOURS.zeroLine} className="mtr-x-zero" />}
            {pointer ? (
              <ReferenceLine x={pointer.x} stroke={CHART_COLOURS.noChange} strokeWidth={1} ifOverflow="hidden" />
            ) : (
              sync?.hover && sync.hover.card !== "rate" && <ReferenceLine x={sync.hover.x} stroke={CHART_COLOURS.noChange} strokeWidth={1} ifOverflow="hidden" />
            )}
            {!hidden.includes("total") && (
              <Line
                type="stepAfter"
                dataKey="total"
                name={totalLabel}
                stroke={TOTAL_COLOUR}
                strokeWidth={2}
                strokeOpacity={focusKey && focusKey !== "total" ? 0.3 : 1}
                dot={<EdgeMarker bounds={rateBounds.domain} />}
                activeDot={false}
                isAnimationActive={false}
              />
            )}
            {youShown && yours && (
              <ReferenceDot x={you} y={clamp(yours.rate)} r={5} fill={TOTAL_COLOUR} stroke={CHART_COLOURS.surface} strokeWidth={2} ifOverflow="visible" />
            )}
            <UnitLabel text="Marginal tax rate" />
          </ComposedChart>
        </ResponsiveContainer>
        {pointer && (
          <div ref={tipRef} className="mtr-tooltip" style={tipPlacement(pointer.left, pointer.width)}>
            <FirmRateTooltip
              point={{ ...pointer.row, x: Math.round(pointer.x / 100) * 100 }}
              label={words.label}
              yearLabel={yearLabel}
              parts={parts}
              totalLabel={totalLabel}
              focusPart={focusKey && focusKey !== "total" ? focusKey : null}
            />
          </div>
        )}
      </div>
      <div className="single-year-legend chart-legend">{sync?.legend ? sync.legend() : <RowLegend items={legendItems} />}</div>
      <div className="card-logo chart-logo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={CHART_LOGO.href} alt="PolicyEngine" />
      </div>
      <div className="chart-footer">
        <ChartMoreInfo
          info={{
            shows: yourParts
              ? `At your own ${words.noun}, your marginal tax rate consists of ${yourParts}.`
              : `Of each extra £1 of ${words.vary}, the extra tax your firm pays: ${totalWords}.`,
            how: [
              `We calculate your firm again at 61 amounts of ${words.vary} from ${money(xMin)} to ${money(xMax)}, with PolicyEngine UK's draft firm rules for ${yearLabel}, holding every other input at your values.`,
              `At each amount, and at your own, the service adds ${money(words.bump)} more ${words.vary} and reports the extra tax as a share of it: that is the total rate.`,
              "Each layer is one tax's part of the rate: its change from one amount to the next, scaled so the layers add up to the total. VAT's part, when shown, is the rate on taxes and VAT less the rate on taxes excluding VAT.",
              "Between two amounts the chart holds the rate at the lower one, so a threshold between them shows from the next amount on.",
              `The upright dashed line marks your own ${words.noun}; the rate there is worked out at your own amount.`,
            ],
            caveats: [
              noCorporationTax && INCOME_TAX_NOTE,
              "A rate beyond the axis shows as a mark at its edge, and the tooltip gives it in full.",
              cliff && `Above 100%, an extra £1 of ${words.vary} adds more than £1 of tax: there a relief tapers away or ends.`,
            ],
          }}
        />
      </div>
    </div>
  );
}
