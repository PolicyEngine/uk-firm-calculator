import {
  BookOpen,
  Building2,
  CalendarDays,
  ChartColumn,
  CircleSlash,
  Cpu,
  Database,
  Dices,
  FlaskConical,
  Layers,
  ListChecks,
  Scale,
  Sigma,
  Target,
  TriangleAlert,
  Users,
} from "lucide-react";
import SectionHeading from "../components/SectionHeading";
import FactList from "../components/methodology/FactList";
import MethodContents from "../components/methodology/MethodContents";
import { ExternalLink, Topic } from "../components/methodology/MethodUi";
import { pct } from "./firmData";
import { DATA_COLUMNS, DATA_SOURCES, HOW, ROLE } from "./firmDataSources";
import SUMMARY from "./firmDataSummary.json";
import "../components/methodology/Methodology.css";
import "./FirmMethod.css";
import "./FirmData.css";

/**
 * The Data tab: the draft UK firm table behind "Where your firm sits". What
 * it covers, the sources it reads, how it is built, how well its weights fit
 * the targets they were fitted to, and how far it is from figures it was
 * not fitted to. Laid out as the Methodology tab. Every figure comes from
 * firmDataSummary.json (api/build_data_summary.py), from one build.
 */

export const FIRM_DATA_SECTIONS = {
  overview: "firm-data-overview",
  covers: "firm-data-covers",
  sources: "firm-data-sources",
  method: "firm-data-method",
  fit: "firm-data-fit",
  checks: "firm-data-checks",
  gaps: "firm-data-gaps",
};

export const FIRM_DATA_CONTENTS = [
  { id: FIRM_DATA_SECTIONS.overview, title: "At a glance", icon: Database, titleIcon: "database" },
  { id: FIRM_DATA_SECTIONS.covers, title: "What the data covers", icon: Layers, titleIcon: "layers" },
  { id: FIRM_DATA_SECTIONS.sources, title: "Sources", icon: BookOpen, titleIcon: "book" },
  { id: FIRM_DATA_SECTIONS.method, title: "How the data is built", icon: Cpu, titleIcon: "sliders" },
  { id: FIRM_DATA_SECTIONS.fit, title: "Calibration fit", icon: Target, titleIcon: "bars" },
  { id: FIRM_DATA_SECTIONS.checks, title: "Checks against official figures", icon: Scale, titleIcon: "scale" },
  { id: FIRM_DATA_SECTIONS.gaps, title: "Known gaps", icon: TriangleAlert, titleIcon: "alert" },
];

/**
 * Totals the build sets from the same source it is checked against, so
 * they match by construction, with why.
 */
export const BY_CONSTRUCTION = {
  firm_vat: "net VAT by turnover band is a calibration target",
  corporation_tax: "profit is set from HMRC's liability bands; the R&D credit step then lowers it",
  employment_allowance_claimants: "take-up is set per size band to HMRC's count",
};

const SECTION_ICONS = Object.fromEntries(FIRM_DATA_CONTENTS.map(({ id, titleIcon }) => [id, titleIcon]));

const count = (value) => Math.round(value).toLocaleString("en-GB");
const millions = (value) => `${(value / 1e6).toFixed(value >= 1e7 ? 1 : 2).replace(/\.?0+$/, "")} million`;
const billions = (value) => `£${(value / 1e9).toFixed(1)}bn`;
const signedPct = (value, digits = 2) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(digits)}%`;
const ratioPct = (ratio) => pct(ratio, 0);

/** The figures the page states, worked out once from the summary. */
export function dataFigures(summary = SUMMARY) {
  const targets = summary.targets;
  const filled = targets.filter((target) => !target.empty);
  const empty = targets.filter((target) => target.empty);
  const abs = filled.map((target) => Math.abs(target.pct_error)).sort((a, b) => a - b);
  const all = summary.coverage.find((band) => band.band === "All");
  const largest = summary.coverage.find((band) => band.band === "1000 or more");
  const zeroOne = summary.coverage.find((band) => band.band === "Zero or 1 employee");
  return {
    targets: targets.length,
    filled: filled.length,
    empty: empty.length,
    emptyFirms: empty.reduce((sum, target) => sum + target.target, 0),
    emptyMin: Math.min(...empty.map((target) => target.target)),
    emptyMax: Math.max(...empty.map((target) => target.target)),
    within01: abs.filter((value) => value <= 0.1).length,
    within1: abs.filter((value) => value <= 1).length,
    maxError: abs[abs.length - 1] ?? 0,
    lossDrop: 1 - summary.calibration.final_loss / summary.calibration.initial_loss,
    all,
    largest,
    zeroOne,
    unregistered: all.bpe_firms - all.bpe_registered_firms,
  };
}

function DataSection({ id, title, summary, lead = null, note = null, children }) {
  return (
    <section id={id} className="method-section" aria-label={title}>
      <SectionHeading id={`${id}-heading`} icon={SECTION_ICONS[id]} title={title} subtitle={summary} />
      {lead}
      {note && <div className="card method-card">{note}</div>}
      {children && <div className="card method-card method-topics">{children}</div>}
    </section>
  );
}

function Bullets({ items }) {
  return (
    <ul className="method-list method-list-icons firm-method-bullets">
      {items.map(([Icon, text], index) => (
        <li key={index}>
          <Icon aria-hidden="true" strokeWidth={1.75} />
          <span>{text}</span>
        </li>
      ))}
    </ul>
  );
}

function TopicTitle({ icon: Icon, children }) {
  return (
    <span className="firm-topic-title">
      <Icon aria-hidden="true" strokeWidth={1.75} />
      {children}
    </span>
  );
}

function Chip({ tone, children }) {
  return <span className={`method-tag method-tag-${tone} firm-data-chip`}>{children}</span>;
}

/** A row of small figures, each a number over a line of text. */
function Tiles({ items, label }) {
  return (
    <dl className="firm-data-tiles" aria-label={label}>
      {items.map(([value, text, tone = ""]) => (
        <div key={text} className={`firm-data-tile ${tone}`.trim()}>
          <dt>{text}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * One line of a ratio chart: the model's figure as a share of the official
 * one, on a scale from 0 to `max`, with a mark at 100%. Within 10% is teal,
 * within 25% amber, further out red.
 */
function RatioRow({ label, ratio, detail, note = null, max = 2 }) {
  const shown = Math.min(Math.max(ratio, 0), max);
  const miss = Math.abs(ratio - 1);
  const tone = miss <= 0.1 ? "is-close" : miss <= 0.25 ? "is-off" : "is-far";
  return (
    <li className={`firm-data-ratio ${tone}`}>
      <span className="firm-data-ratio-label">
        <span className="firm-data-ratio-name">{label}</span>
        {note && <span className="firm-data-ratio-note">{note}</span>}
      </span>
      <span className="firm-data-ratio-track" aria-hidden="true">
        <span className="firm-data-ratio-bar" style={{ width: `${(shown / max) * 100}%` }} />
        <span className="firm-data-ratio-one" style={{ left: `${(1 / max) * 100}%` }} />
      </span>
      <span className="firm-data-ratio-value">
        {ratio > max ? `>${ratioPct(max)}` : ratioPct(ratio)}
        {detail && <span className="firm-data-ratio-detail">{detail}</span>}
      </span>
    </li>
  );
}

function RatioChart({ title, caption, showKey = true, children }) {
  return (
    <figure className="firm-data-chart">
      <figcaption>
        <span className="firm-data-chart-title">{title}</span>
        {caption && <span className="firm-data-chart-caption">{caption}</span>}
      </figcaption>
      <ul className="firm-data-ratios">{children}</ul>
      {showKey && <RatioKey />}
    </figure>
  );
}

/** What the ratio bars' colours and line mean. */
function RatioKey() {
  return (
    <p className="firm-data-chart-key" aria-hidden="true">
        <span className="firm-data-key is-close">Within 10%</span>
        <span className="firm-data-key is-off">10–25% off</span>
        <span className="firm-data-key is-far">More than 25% off</span>
      <span className="firm-data-key-one">Line: equal to the official figure</span>
    </p>
  );
}

/** Each fitted target's error as a dot on a strip, one strip per group. */
function ErrorStrips({ groups, targets, range = 0.5 }) {
  return (
    <figure className="firm-data-chart firm-data-strips">
      <figcaption>
        <span className="firm-data-chart-title">Error on each calibration target</span>
        <span className="firm-data-chart-caption">
          Model less target, as a share of the target. The scale runs from −{range}% to +{range}%; empty divisions are left off.
        </span>
      </figcaption>
      <ul>
        {groups.map((group) => {
          const dots = targets.filter((target) => target.group === group.key && !target.empty);
          return (
            <li key={group.key} className="firm-data-strip">
              <span className="firm-data-strip-label">
                {group.label}
                <span className="firm-data-strip-count">
                  {group.targets} {group.targets === 1 ? "target" : "targets"}
                </span>
              </span>
              <span className="firm-data-strip-track" role="img" aria-label={`${group.label}: largest miss ${group.max_abs_pct_error}%`}>
                <span className="firm-data-strip-zero" />
                {dots.map((target) => (
                  <span
                    key={target.name}
                    className="firm-data-dot"
                    style={{ left: `${50 + (Math.max(-range, Math.min(range, target.pct_error)) / range) * 50}%` }}
                    title={`${target.name}: ${signedPct(target.pct_error, 3)}`}
                  />
                ))}
              </span>
            </li>
          );
        })}
        <li className="firm-data-strip firm-data-strip-axis-row" aria-hidden="true">
          <span />
          <span className="firm-data-strip-axis">
            <span>−{range}%</span>
            <span>0</span>
            <span>+{range}%</span>
          </span>
        </li>
      </ul>
    </figure>
  );
}

function Table({ caption, head, rows, className = "" }) {
  return (
    <div className="firm-data-table-wrap">
      <table className={`firm-data-table ${className}`.trim()}>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {head.map((cell, index) => (
              <th key={index} scope="col">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {row.map((cell, cellIndex) =>
                cellIndex === 0 ? (
                  <th key={cellIndex} scope="row">
                    {cell}
                  </th>
                ) : (
                  <td key={cellIndex}>{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function FirmDataView({ summary = SUMMARY }) {
  const f = dataFigures(summary);
  const w = summary.weights;
  const taxes = summary.taxes.filter((tax) => !tax.count);
  const checked = summary.taxes.filter((tax) => !BY_CONSTRUCTION[tax.key]);
  const byConstruction = summary.taxes.filter((tax) => BY_CONSTRUCTION[tax.key]);
  const ct = summary.held_out.ct_sections.filter((row) => row.liability_ratio !== null);
  const taxYear = summary.tax_period ? `${summary.tax_period}-${String(summary.tax_period + 1).slice(2)}` : "the data year";

  return (
    <div className="methodology-tab firm-method firm-data" data-testid="firm-data">
      <MethodContents sections={FIRM_DATA_CONTENTS} label="Data contents" />

      <div className="method-body">
        <DataSection
          id={FIRM_DATA_SECTIONS.overview}
          title="At a glance"
          summary="The firm data behind Where your firm sits: a draft, synthetic table of UK businesses, weighted to official counts."
          note={
            <FactList
              className="firm-method-report"
              items={[
                ["Records", `${count(summary.rows)} firm records, each with ${summary.columns} columns`, Database],
                ["Weighted to", `${millions(summary.weighted_firms)}: the ${millions(summary.ons_population_target)} businesses ONS counts as registered for VAT or PAYE, plus ${count(summary.weighted_firms - summary.in_frame_firms)} VAT traders HMRC counts with no turnover`, Building2],
                ["Not covered", `About ${millions(f.unregistered)} businesses registered for neither, mostly sole traders with no staff`, CircleSlash],
                ["Data year", `${summary.data_vintage} for tax and pay inputs; ONS frame turnover mostly 2023-24`, CalendarDays],
                ["Built in", "PolicyEngine's microcosm, the pipeline behind its household data", Cpu],
                ["Status", summary.label, FlaskConical],
                ["Used for", "Where your firm sits only. The calculator's own results come from the firm you enter, not from this table.", ChartColumn],
              ]}
            />
          }
        />

        <DataSection
          id={FIRM_DATA_SECTIONS.covers}
          title="What the data covers"
          summary={`${summary.columns} columns per firm: size, industry, place, pay and the inputs the firm tax rules read.`}
          lead={
            <>
              <dl className="firm-data-legend">
                {Object.entries(HOW).map(([key, { label, tone, text }]) => (
                  <div key={key}>
                    <dt>
                      <Chip tone={tone}>{label}</Chip>
                    </dt>
                    <dd>{text}</dd>
                  </div>
                ))}
              </dl>
              <div className="firm-data-columns">
                {DATA_COLUMNS.map((group) => (
                  <article key={group.id} className="card method-card firm-data-column-card" aria-labelledby={`firm-data-col-${group.id}`}>
                    <h3 id={`firm-data-col-${group.id}`}>{group.title}</h3>
                    <ul>
                      {group.columns.map(([name, how, text]) => (
                        <li key={name}>
                          <span className="firm-data-column-name">
                            {name}
                            <Chip tone={HOW[how].tone}>{HOW[how].label}</Chip>
                          </span>
                          <span className="firm-data-column-text">{text}</span>
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            </>
          }
        >
          <Topic id="firm-data-coverage-bands" title={<TopicTitle icon={Users}>Coverage by firm size, against BPE</TopicTitle>} preview={`All sizes ${ratioPct(f.all.firms_ratio)} of registered firms · 1,000+ staff ${ratioPct(f.largest.firms_ratio)}`}>
            <RatioChart title="Firms in the table, as a share of BPE's registered businesses" caption="DBT Business Population Estimates 2025, whole economy, by employment size band">
              {summary.coverage
                .filter((band) => band.band !== "All")
                .map((band) => (
                  <RatioRow key={band.band} label={band.band} ratio={band.firms_ratio} detail={`${count(band.model_firms)} vs ${count(band.bpe_registered_firms)}`} />
                ))}
            </RatioChart>
            <RatioChart title="Employment in the table, as a share of BPE's" caption="The same bands; employment counts working owners as well as employees">
              {summary.coverage
                .filter((band) => band.band !== "All")
                .map((band) => (
                  <RatioRow key={band.band} label={band.band} ratio={band.employment_ratio} detail={`${millions(band.model_employment)} vs ${millions(band.bpe_employment)}`} />
                ))}
            </RatioChart>
          </Topic>
        </DataSection>

        <DataSection
          id={FIRM_DATA_SECTIONS.sources}
          title="Sources"
          summary={`${DATA_SOURCES.length} published sources: ${DATA_SOURCES.filter((s) => s.role === "target").length} the weights are fitted to, ${DATA_SOURCES.filter((s) => s.role === "input").length} that set firms' values, ${DATA_SOURCES.filter((s) => s.role === "check").length} used only to check.`}
          lead={
            <div className="firm-data-source-groups">
              {Object.entries(ROLE).map(([role, { label, tone, text }]) => (
                <section key={role} className="card method-card firm-data-source-group" data-role={role} aria-label={label}>
                  <header className="firm-data-source-group-head">
                    <Chip tone={tone}>{label}</Chip>
                    <span>{text}</span>
                  </header>
                  <ul className="firm-data-sources">
                    {DATA_SOURCES.filter((source) => source.role === role).map((source) => (
                      <li key={source.title} className="firm-data-source" data-role={source.role}>
                        <span className="firm-data-source-publisher">{source.publisher}</span>
                        <span className="firm-data-source-body">
                          <ExternalLink href={source.href}>{source.title}</ExternalLink>
                          <span className="firm-data-source-gives">{source.gives}</span>
                        </span>
                        <span className="firm-data-source-year">{source.year}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          }
        />

        <DataSection
          id={FIRM_DATA_SECTIONS.method}
          title="How the data is built"
          summary="Firms are drawn to match ONS counts, given values from published tables, then weighted to fit official totals."
          note={
            <ol className="firm-method-steps firm-data-steps">
              {[
                [Dices, "Draw firms", "within each ONS cell of industry, employment band and turnover band: every firm where cells are sparse, a sample where they are dense"],
                [Building2, "Give each firm its traits", "region and legal form from ONS shares; public bodies scaled to ONS public sector employment"],
                [Users, "Pay and staff", "paybill from ASHE pay by industry and employer size; staff matched to turnover within each band"],
                [Sigma, "Tax inputs", "profit from HMRC corporation tax bands, R&D from HMRC claims, VAT mix and costs from the supply-use tables, rateable values from the VOA"],
                [Target, "Fit the weights", `${summary.calibration.iterations.toLocaleString("en-GB")} rounds of gradient descent move each firm's weight to come as close as it can to the ${f.targets} targets`],
                [ListChecks, "Check", "compare totals the build did not fit or set: tax receipts, paybill, and VAT and corporation tax by industry"],
              ].map(([Icon, title, text], index) => (
                <li key={title}>
                  <span className="firm-method-step-icon" aria-hidden="true">
                    <Icon strokeWidth={1.75} />
                  </span>
                  <span className="firm-method-step-text">
                    <span className="firm-method-step-title">
                      <span className="firm-method-step-number">{index + 1}</span> {title}
                    </span>
                    <span>{text}</span>
                  </span>
                </li>
              ))}
            </ol>
          }
        >
          <Topic id="firm-data-method-weights" title={<TopicTitle icon={Target}>How the weights are fitted</TopicTitle>} preview={`Loss down ${pct(f.lossDrop, 0)} · Turnover counts ×${summary.calibration.importance.turnover}`}>
            <Bullets
              items={[
                [Target, `The targets' relative misses are combined into one loss. HMRC's turnover-band counts count ${summary.calibration.importance.turnover} times, net VAT by band ${summary.calibration.importance.vat_liability_band} times, the rest once.`],
                [Sigma, `The total fell from ${summary.calibration.initial_loss} to ${summary.calibration.final_loss}, ${pct(f.lossDrop, 0)} lower, over ${summary.calibration.iterations.toLocaleString("en-GB")} rounds.`],
                [Scale, `Weights may move freely: no cap on how far one firm's weight can grow. The table reports how far they moved (Calibration fit).`],
              ]}
            />
          </Topic>
          <Topic id="firm-data-method-after" title={<TopicTitle icon={Layers}>Steps after the weights</TopicTitle>} preview="Legal status · Public sector · Pay by size · Staff to turnover">
            <Bullets
              items={[
                [Building2, "Legal status counts: firms are relabelled within each industry and size cell to match ONS counts of companies, sole traders and partnerships."],
                [Users, "Public sector: public bodies' staff are scaled to ONS public sector employment, in total and by industry."],
                [Sigma, "Pay by employer size: pay is scaled within size bands to ASHE's pay by employer size."],
                [Scale, "Staff matched to turnover: within each industry and band, firms with more sales get more staff."],
                [Target, "Profit less R&D credits: each R&D claimant's taxable profit is reduced by its credit."],
                [FlaskConical, "These three steps were designed after trial figures had been seen, and the build's record labels them post hoc."],
              ]}
            />
          </Topic>
        </DataSection>

        <DataSection
          id={FIRM_DATA_SECTIONS.fit}
          title="Calibration fit"
          summary={`How close the weighted table comes to the ${f.targets} targets it was fitted to. Close by design: the tests are in the next section.`}
          lead={
            <>
              <Tiles
                label="Calibration fit"
              items={[
                [count(f.targets), "targets fitted"],
                [`${count(f.within01)} of ${count(f.filled)}`, "targets with firms within 0.1%"],
                [`${count(f.within1)} of ${count(f.filled)}`, "targets with firms within 1%", "is-good"],
                [`${f.maxError.toFixed(2)}%`, "largest miss on a target with firms"],
                [count(f.empty), `divisions with no firms in the sample (${count(f.emptyFirms)} firms)`, "is-warn"],
              ]}
            />
              <div className="card method-card firm-data-fit-card">
                <ErrorStrips groups={summary.groups} targets={summary.targets} />
                <Table
            caption="Fit by group of targets"
            head={["Group", "Source", "Targets", "Within 1%", "Median miss", "Largest miss"]}
            rows={summary.groups.map((group) => [
              group.label,
              group.source,
              group.empty ? `${group.targets} (${group.empty} empty)` : group.targets,
              `${group.within_1pct} of ${group.targets - group.empty}`,
              `${group.median_abs_pct_error.toFixed(3)}%`,
              `${group.max_abs_pct_error.toFixed(3)}%`,
            ])}
          />
              </div>
            </>
          }
        >
          <Topic id="firm-data-fit-empty" title={<TopicTitle icon={CircleSlash}>The empty divisions</TopicTitle>} preview={`${f.empty} of ${summary.groups.find((g) => g.key === "hmrc_vat_population_sector")?.targets ?? 0} divisions · ${count(f.emptyFirms)} firms`}>
            <Bullets
              items={[
                [CircleSlash, `${f.empty} industry divisions have VAT traders in HMRC's figures (${count(f.emptyFirms)} in all) but no firm in the sample, so no weight can reach them: each misses by 100%.`],
                [Database, `They are small divisions (${count(f.emptyMin)} to ${count(f.emptyMax)} traders each), such as mining of coal and households as employers. Medians over the division targets leave them out.`],
              ]}
            />
          </Topic>
          <Topic id="firm-data-fit-weights" title={<TopicTitle icon={Scale}>How far the weights moved</TopicTitle>} preview={`Effective sample ${count(w.kish_ess)} · ${pct(w.share_changed_more_than_2x, 0)} moved over 2×`}>
            <Tiles
              label="Weights"
              items={[
                [count(w.kish_ess), `effective sample size (Kish), ${pct(w.kish_ess_share, 0)} of the records`],
                [`${w.min} to ${w.max}`, "smallest to largest weight"],
                [String(w.p50), "median weight"],
                [pct(w.share_changed_more_than_2x, 1), "of records with a weight more than double or under half its start", "is-warn"],
              ]}
            />
          </Topic>
        </DataSection>

        <DataSection
          id={FIRM_DATA_SECTIONS.checks}
          title="Checks against official figures"
          summary={`Totals for ${taxYear}, using that year's rules on the ${summary.data_vintage} inputs, not the 2027-28 figures the calculator shows. The first chart's figures were never fitted; the second's were set from the same source, so they match by construction.`}
          lead={
            <div className="card method-card firm-data-checks">
              <RatioChart showKey={false} title={`Not fitted: the table's totals, as a share of the official ${taxYear} figure`} caption="The model's weighted total over HMRC's (or MHCLG's, or ONS's) published figure">
                {checked.map((tax) => (
                  <RatioRow key={tax.key} label={tax.label} ratio={tax.ratio} detail={`${billions(tax.model)} vs ${billions(tax.official)}`} />
                ))}
                <RatioRow label="Paybill, against PAYE RTI" ratio={summary.pay.paybill_over_paye_rti} detail={billions(summary.pay.paybill)} />
                <RatioRow label="Employees, against PAYE RTI" ratio={summary.pay.employees_over_paye_rti} detail={millions(summary.pay.employees)} />
                <RatioRow label="Paybill, against ONS wages (D.11)" ratio={summary.pay.paybill_over_ons_d11} />
              </RatioChart>
              <RatioChart title="Set from the same source: close by construction" caption="Shown for completeness; these are not tests of the table">
                {byConstruction.map((tax) => (
                  <RatioRow
                    key={tax.key}
                    label={tax.label}
                    ratio={tax.ratio}
                    detail={tax.count ? `${count(tax.model)} vs ${count(tax.official)}` : `${billions(tax.model)} vs ${billions(tax.official)}`}
                    note={BY_CONSTRUCTION[tax.key]}
                  />
                ))}
              </RatioChart>
            </div>
          }
        >
          <Topic id="firm-data-checks-ct" title={<TopicTitle icon={Sigma}>Corporation tax by industry</TopicTitle>} preview={`Held back from fitting · Distance ${pct(summary.held_out.ct_by_section_liability_tvd, 0)}`}>
            <p className="firm-data-topic-lead">
              HMRC&rsquo;s corporation tax by industry is held back from fitting. The model puts {pct(summary.held_out.ct_by_section_liability_tvd, 0)} of the tax in the wrong industry (total variation distance), and{" "}
              {pct(summary.held_out.ct_by_section_payers_tvd, 0)} of payers.
            </p>
            <RatioChart title="Corporation tax by industry, model over HMRC" caption="Bars stop at 200%">
              {ct.map((row) => (
                <RatioRow key={row.section} label={`${row.section} ${row.label}`} ratio={row.liability_ratio} detail={`£${count(row.model_liability_m)}m vs £${count(row.hmrc_liability_m)}m`} />
              ))}
            </RatioChart>
          </Topic>
          <Topic id="firm-data-checks-shares" title={<TopicTitle icon={ListChecks}>Legal status and region</TopicTitle>} preview="Distances from ONS shares">
            <Table
              caption="Share of firms in the wrong group, against ONS UK business tables (total variation distance)"
              head={["Comparison", "Distance"]}
              rows={[
                ["Legal status by employment band (Table 12)", pct(summary.held_out.legal_status_by_size_tvd, 1)],
                ["Legal status by turnover band (Table 13)", pct(summary.held_out.legal_status_by_turnover_tvd, 1)],
                ["Region (Table 15)", pct(summary.held_out.region_tvd, 1)],
                ["Region by legal status (Table 15)", pct(summary.held_out.region_by_legal_status_tvd, 1)],
              ]}
            />
          </Topic>
        </DataSection>

        <DataSection
          id={FIRM_DATA_SECTIONS.gaps}
          title="Known gaps"
          summary="Where the table is known to be off, and what is planned."
          note={
            <Bullets
              items={[
                [TriangleAlert, `The largest firms are short: ${count(f.largest.model_firms)} firms with 1,000 or more staff against BPE's ${count(f.largest.bpe_registered_firms)}, with ${pct(f.largest.employment_ratio, 0)} of their employment. The step matching staff to turnover does not fix them.`],
                [Users, `Paybill is ${pct(1 - summary.pay.paybill_over_paye_rti, 0)} below PAYE RTI, and employer NI ${pct(1 - (taxes.find((t) => t.key === "firm_employer_ni")?.ratio ?? 1), 0)} below HMRC's receipts, consistent with the missing employment in the largest firms.`],
                [Sigma, `Employment Allowance costs ${pct((taxes.find((t) => t.key === "employment_allowance")?.ratio ?? 1) - 1, 0)} more than HMRC's figure, though claimant numbers are set to HMRC's: the gap is in the amount each claims.`],
                [Building2, `Rateable values are assigned by headcount rank in England only, and not fitted to business rates receipts: English rates come out ${pct((taxes.find((t) => t.key === "firm_business_rates")?.ratio ?? 1) - 1, 0)} high.`],
                [CircleSlash, "No bank, oil and gas, or other sector flags yet, so the bank surcharge and sector taxes give £0."],
                [CircleSlash, "No capital spending, losses or group relief yet, so capital allowances and loss relief are not in the table's taxes."],
                [Database, "The sources are being moved into Chronicle, PolicyEngine's source registry, so builds read published packages rather than local files. The first packages, with the ONS sector targets (Tables 8 and 3) extracted again, are in a draft pull request (Chronicle 486)."],
                [Layers, "The firm table is moving onto Microcosm's shared Frame, which the household data uses. The first step, a Frame that holds firms with no members, is a draft pull request (Microcosm 2209)."],
              ]}
            />
          }
        />
      </div>
    </div>
  );
}
