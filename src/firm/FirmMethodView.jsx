import {
  BookOpen,
  Briefcase,
  Building,
  Building2,
  CalendarDays,
  Calculator,
  ChartColumn,
  ChartLine,
  CircleCheck,
  CircleSlash,
  ClipboardList,
  Clock,
  Compass,
  Cpu,
  Database,
  FlaskConical,
  Gavel,
  GitCommitHorizontal,
  GitPullRequest,
  GraduationCap,
  TriangleAlert as AlertTriangle,
  Hammer,
  Info,
  Landmark,
  Layers,
  ListChecks,
  Map as MapIcon,
  Pause,
  Percent,
  Receipt,
  Scale,
  Sigma,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import SectionHeading from "../components/SectionHeading";
import FactList from "../components/methodology/FactList";
import MethodContents from "../components/methodology/MethodContents";
import { ExternalLink, Topic } from "../components/methodology/MethodUi";
import { COVERAGE, FIRM_INPUTS_TOTAL, NOT_YET, PULL_REQUESTS, RULES_COMMIT, RULES_TOTAL } from "./rulesCoverage";
import { TAX_COLOURS, YEAR_LABEL, money, pct } from "./firmData";
import { DEFAULT_INPUTS, FORM_FIELDS, FORM_GROUPS } from "./firmInputs";
import "../components/methodology/Methodology.css";
import "./FirmMethod.css";

/**
 * The firm calculator's Methodology tab, laid out as the Scottish Budget
 * dashboard's (components/methodology/MethodologyPage.jsx): the contents
 * beside the sections, each section a heading with its icon and one line,
 * then an open card and folded topics. Short bullets, each with an icon.
 *
 * The rates and thresholds it quotes for 2027-28 come from the model
 * (meta.current_law) where the service sends them; the rest are the law's
 * fixed amounts (FIXED below). The worked example is worked out here from
 * the builder's answers and those rules, and the test checks it against
 * the service's own answer for the builder.
 */

export const FIRM_METHOD_SECTIONS = {
  overview: "firm-method-overview",
  how: "firm-method-how",
  example: "firm-method-example",
  rules: "firm-method-rules",
  coverage: "firm-method-coverage",
  notCovered: "firm-method-not-covered",
  version: "firm-method-version",
};

/** The sections, in page order: `icon` for the contents, `titleIcon` (TitleIcon) for the heading. */
export const FIRM_METHOD_CONTENTS = [
  { id: FIRM_METHOD_SECTIONS.overview, title: "At a glance", icon: Compass, titleIcon: "compass" },
  { id: FIRM_METHOD_SECTIONS.how, title: "How we calculate", icon: Calculator, titleIcon: "calculator" },
  { id: FIRM_METHOD_SECTIONS.example, title: "A worked example", icon: Hammer, titleIcon: "receipt" },
  { id: FIRM_METHOD_SECTIONS.coverage, title: "What the rules engine covers", icon: ListChecks, titleIcon: "list" },
  { id: FIRM_METHOD_SECTIONS.rules, title: `The rules in ${YEAR_LABEL}`, icon: CalendarDays, titleIcon: "calendar" },
  { id: FIRM_METHOD_SECTIONS.notCovered, title: "Not covered", icon: CircleSlash, titleIcon: "alert" },
  { id: FIRM_METHOD_SECTIONS.version, title: "Model version", icon: GitPullRequest, titleIcon: "link" },
];

const SECTION_ICONS = Object.fromEntries(FIRM_METHOD_CONTENTS.map(({ id, titleIcon }) => [id, titleIcon]));

/** Each tax's icon, as the calculator's tax table has them (firmData TAXES). */
export const TAX_ICONS = {
  corporation_tax: Landmark,
  employer_ni: Users,
  apprenticeship_levy: GraduationCap,
  business_rates: Building2,
  other: Layers,
  vat: Receipt,
  employer_costs: Wallet,
};

/** The law's fixed amounts for 2027-28 that the service does not send (meta.current_law has the rest). */
export const FIXED = {
  ctLowerLimit: 50_000,
  ctUpperLimit: 250_000,
  marginalReliefFraction: [3, 200],
  annualInvestmentAllowance: 1_000_000,
  lossDeductionsAllowance: 5_000_000,
  reducedVatRate: 0.05,
  smallBusinessLimit: 51_000,
  highValueMultiplier: 0.525,
  highValueFrom: 500_000,
  rhlSmallMultiplier: 0.395,
  rhlStandardMultiplier: 0.445,
  transitionalSupplement: 0.01,
  sbrrFull: 12_000,
  sbrrEnd: 15_000,
  rhlFull: 18_000,
  rhlEnd: 21_000,
};

/** Pence per pound: 0.447 → "44.7p". */
export const pence = (value) => `${(value * 100).toFixed(1).replace(/\.0$/, "")}p`;

/** "£2.4m", "£600,000": a round amount in a line of working. */
const amount = (value) => (Math.abs(value) >= 1_000_000 ? `£${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}m` : money(value));

/**
 * The builder's taxes, worked out from its answers and the rules, line by
 * line, as the worked example shows them: a company in England with
 * main-rate plant, profit in the marginal relief band, staff above the
 * secondary threshold, no levy and the small business multiplier.
 */
export function workedBuilder(law, example) {
  const inputs = { ...DEFAULT_INPUTS, ...example.inputs };
  const taxable = inputs.profit - inputs.plant_machinery;
  const [num, den] = FIXED.marginalReliefFraction;
  const ctFull = taxable * law.ct_main_rate;
  const relief = ((FIXED.ctUpperLimit - taxable) * num) / den;
  const ct = ctFull - relief;
  const threshold = Math.round(law.secondary_threshold_weekly * 52);
  const niBefore = (inputs.paybill - inputs.employees * threshold) * law.employer_ni_rate;
  const ni = niBefore - law.employment_allowance;
  const levy = Math.max(0, inputs.paybill * law.levy_rate - law.levy_allowance);
  const ratesGross = inputs.rateable_value * law.small_business_multiplier;
  const supplement = inputs.property_before_2026 ? inputs.rateable_value * FIXED.transitionalSupplement : 0;
  const rates = ratesGross + supplement;
  const output = inputs.turnover * law.vat_rate;
  const input = inputs.vatable_purchases * law.vat_rate;
  return { inputs, taxable, ctFull, relief, ct, threshold, niBefore, ni, levy, ratesGross, supplement, rates, borne: ct + ni + levy + rates, output, input, vat: output - input };
}

/** A section, as the reference's MethodSection: a heading with its icon and one line, then its cards. */
function MethodSection({ id, title, summary, lead = null, note = null, children }) {
  return (
    <section id={id} className="method-section" aria-label={title}>
      <SectionHeading id={`${id}-heading`} icon={SECTION_ICONS[id]} title={title} subtitle={summary} />
      {lead}
      {note && <div className="card method-card">{note}</div>}
      {children && <div className="card method-card method-topics">{children}</div>}
    </section>
  );
}

/** Short lines, each with its icon: `items` are [icon, text] pairs. */
function Bullets({ items, className = "" }) {
  return (
    <ul className={`method-list method-list-icons firm-method-bullets ${className}`.trim()}>
      {items.map(([Icon, text], index) => (
        <li key={index}>
          <Icon aria-hidden="true" strokeWidth={1.75} />
          <span>{text}</span>
        </li>
      ))}
    </ul>
  );
}

/** A folded topic's title with its icon; the title's text stays the button's name. */
function TopicTitle({ icon: Icon, children }) {
  return (
    <span className="firm-topic-title">
      <Icon aria-hidden="true" strokeWidth={1.75} />
      {children}
    </span>
  );
}

/** A small heading inside a card, with its icon. */
function Subhead({ icon: Icon, children }) {
  return (
    <h4 className="method-subhead">
      <Icon aria-hidden="true" strokeWidth={1.75} />
      {children}
    </h4>
  );
}

/** What a part of the rules engine is: on the form, in the rules only, or not modelled yet. */
export const STATUS = {
  form: { label: "On the form", tone: "teal", Icon: CircleCheck },
  rules: { label: "In the rules, not on the form", tone: "muted", Icon: Cpu },
  planned: { label: "Not yet modelled", tone: "warning", Icon: CircleSlash },
};

function StatusChip({ status }) {
  const { label, tone, Icon } = STATUS[status];
  return (
    <span className={`method-tag method-tag-${tone} firm-status`} data-status={status}>
      <Icon aria-hidden="true" strokeWidth={2} />
      {label}
    </span>
  );
}

/** The terms the calculator uses, one line each, as the reference's glossary. */
export const FIRM_TERMS = [
  ["Taxes the firm bears", "Corporation tax, employer National Insurance, the Apprenticeship Levy, business rates and other levies, less credits paid to the firm. The calculator's headline."],
  ["VAT paid over", "VAT charged on sales less VAT reclaimed on purchases. The firm collects it from its customers. Negative is a refund."],
  ["Marginal tax rate", "The extra tax on £1 more of the amount swept (profit, paybill or rateable value), as a percentage."],
  ["Taxable total profits", "Trading profit after capital allowances and losses brought forward, plus non-trading profits. Corporation tax is charged on it."],
  ["Rateable value", "The Valuation Office Agency's estimate of a property's yearly rent. Business rates are a multiplier times it, less reliefs."],
  ["Associated companies", "Companies under the same control. The corporation tax limits are divided by one more than their number."],
  ["Full expensing", "A company deducts the whole cost of new main-rate plant and machinery from its profits in the year it buys it."],
];

/** Which inputs each step of the form feeds, and the tax they feed. */
const STEP_FEEDS = {
  firm: [
    Building,
    [
      "Legal form: a company pays corporation tax; a sole trader or partnership pays income tax, which is not covered",
      "Sector: the firms yours is set beside in where your firm sits",
      "Region: which nation's business rates apply",
      "Northern Ireland district: its district rate",
      "Only employee a director: no Employment Allowance",
      "Associated companies: divide the corporation tax limits",
      "Charity: charitable rates relief",
    ],
  ],
  sales: [
    Receipt,
    [
      "Turnover and the shares at 0%, 5% or exempt: VAT charged, and whether the firm must register",
      "Purchases you pay VAT on: VAT reclaimed",
      "Registered voluntarily: VAT below the threshold",
    ],
  ],
  staff: [
    Users,
    [
      "Employees and paybill: employer National Insurance and the Apprenticeship Levy",
      "Employment Allowance claimed: taken off employer National Insurance",
      "Benefits in kind: Class 1A National Insurance",
    ],
  ],
  profit: [Landmark, ["Trading profit, non-trading profits and losses brought forward: taxable total profits", "R&D spending and SME status: the R&D credits"]],
  investment: [Wrench, ["Plant and machinery, special-rate plant and structures: capital allowances, taken off profit"]],
  premises: [
    Building2,
    [
      "Rateable value, retail, hospitality or leisure, properties and occupied: business rates and reliefs",
      "Held before April 2026: the 1p Transitional Relief Supplement in England",
    ],
  ],
};

/** What each tax reads, from the form. */
const TAX_NEEDS = [
  ["corporation_tax", "Corporation tax", ["Legal form (companies only)", "Profit, non-trading profits, losses brought forward", "Investment, for capital allowances", "R&D spending and SME status", "Associated companies"]],
  ["employer_ni", "Employer National Insurance", ["Employees and paybill", "Employment Allowance claimed, and whether the only employee is a director", "Benefits in kind"]],
  ["apprenticeship_levy", "Apprenticeship Levy", ["Paybill"]],
  ["vat", "VAT", ["Turnover and its shares at each rate", "Purchases you pay VAT on", "Voluntary registration"]],
  ["business_rates", "Business rates", ["Region, and the district in Northern Ireland", "Rateable value, number of properties, occupied", "Retail, hospitality or leisure", "Held before April 2026", "Charity"]],
];

/**
 * @param {Object} props
 * @param {Object} props.meta - meta.json: current_law (2027-28), examples, model
 */
export default function FirmMethodView({ meta }) {
  const law = meta.current_law;
  const examples = meta.examples ?? [];
  const builder = examples.find((example) => example.id === "builder");
  const threshold = Math.round(law.secondary_threshold_weekly * 52);
  const levyPoint = law.levy_allowance / law.levy_rate;
  const [num, den] = FIXED.marginalReliefFraction;

  return (
    <div className="methodology-tab firm-method" data-testid="firm-methodology">
      <MethodContents sections={FIRM_METHOD_CONTENTS} />

      <div className="method-body">
        {/* 1. At a glance */}
        <MethodSection
          id={FIRM_METHOD_SECTIONS.overview}
          title="At a glance"
          summary={`What one firm pays in tax in ${YEAR_LABEL} under current law, from PolicyEngine UK's draft firm rules.`}
          note={
            <FactList
              className="firm-method-report"
              items={[
                ["Year", `${YEAR_LABEL}, one year only`, CalendarDays],
                ["Basis", "Current law: the rules legislated or announced for the year, no reforms", Gavel],
                ["Model", "PolicyEngine UK's firm rules, in draft and not yet released", Cpu],
                ["Firms", `Your own, from the form, or one of ${examples.length} invented examples. No survey or company data.`, Building2],
                ["On the form", `${FORM_FIELDS.length} answers in ${FORM_GROUPS.length} steps, each starting at a typical value`, ClipboardList],
                ["In the engine", `${RULES_TOTAL} firm rules across ${COVERAGE.length} areas, reading ${FIRM_INPUTS_TOTAL} firm inputs`, ListChecks],
                ["Comparison", "Where your firm sits: a draft build of 626,000 firm records, weighted to about 2.9 million UK businesses (see Firm data)", ChartColumn],
                ["Behaviour", "Static: sales, pay, profit and investment stay as entered", Pause],
              ]}
            />
          }
        >
          <Topic id="firm-method-what" title={<TopicTitle icon={Info}>What the calculator shows</TopicTitle>} preview="Taxes borne · VAT · The charts · Not advice">
            <Bullets
              items={[
                [Sigma, "The taxes the firm bears a year, its headline, and each tax in a table"],
                [Receipt, "VAT paid over (or refunded), shown apart: the firm collects it from customers"],
                [ChartLine, "How its taxes and marginal tax rate change across profit, paybill or rateable value"],
                [Info, "Illustrative figures for an invented or entered firm, not tax advice"],
              ]}
            />
          </Topic>
        </MethodSection>

        {/* 2. How we calculate */}
        <MethodSection
          id={FIRM_METHOD_SECTIONS.how}
          title="How we calculate"
          summary="Your answers go into the model, which works out each tax for the firm once, then 61 more times for the charts."
          note={
            <ol className="firm-method-steps">
              {[
                [ClipboardList, "Your answers", "become the model's inputs for one firm"],
                [Cpu, "One simulation", `runs the firm through each tax's rules for ${YEAR_LABEL}`],
                [Scale, "Two totals", "taxes borne, and VAT paid over; together the model's firm_tax"],
                [ChartLine, "The charts", "rerun the firm 61 times across one amount"],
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
          <Topic id="firm-method-steps" title={<TopicTitle icon={ClipboardList}>What each step of the form feeds</TopicTitle>} preview={FORM_GROUPS.map((group) => group.title).join(" · ")}>
            <FactList items={FORM_GROUPS.map((group) => [group.title, { points: STEP_FEEDS[group.key][1] }, STEP_FEEDS[group.key][0]])} />
          </Topic>
          <Topic id="firm-method-needs" title={<TopicTitle icon={ListChecks}>What each tax needs</TopicTitle>} preview={TAX_NEEDS.map(([, name]) => name).join(" · ")}>
            <FactList items={TAX_NEEDS.map(([id, name, needs]) => [name, { points: needs }, TAX_ICONS[id]])} />
          </Topic>
          <Topic id="firm-method-totals" title={<TopicTitle icon={Sigma}>Taxes borne and VAT</TopicTitle>} preview="Two totals · Credits · firm_tax">
            <Bullets
              items={[
                [Sigma, "Taxes borne: corporation tax, employer National Insurance, the Apprenticeship Levy, business rates and other levies"],
                [Wallet, "Credits paid to the firm, such as the R&D payable credit, are taken off; they can make a tax negative"],
                [Receipt, "VAT paid over: VAT charged on sales less VAT reclaimed on purchases; negative is a refund"],
                [Scale, "Taxes borne and VAT add up to the model's own firm_tax"],
                [Info, "Every amount is positive when the firm pays it"],
              ]}
            />
          </Topic>
          <Topic id="firm-method-charts" title={<TopicTitle icon={ChartLine}>The charts</TopicTitle>} preview="61 reruns · Marginal rate · Your own rate">
            <Bullets
              items={[
                [ChartLine, "Each chart reruns the firm at 61 levels of one amount: taxable profit, paybill or rateable value"],
                [Hammer, "From £0 to a round amount well above the firm's own: for the builder, £0 to £500,000 of profit"],
                [Pause, "Every other answer stays at the firm's own"],
                [Percent, "Marginal tax rate: the extra tax on £1,000 more (£100 more of rateable value), per £1"],
                [CircleCheck, "Your own rate is worked out the same way at your own amount"],
              ]}
            />
          </Topic>
          <Topic id="firm-method-position" title={<TopicTitle icon={ChartColumn}>Where your firm sits</TopicTitle>} preview="626,000 firms · 2.9 million weighted · Experimental">
            <Bullets
              items={[
                [Cpu, `One ${YEAR_LABEL} run of the draft rules on a draft build of PolicyEngine's UK firm data`],
                [Database, "626,000 firm records, weighted to about 2.9 million UK businesses: those registered for VAT or PAYE, plus VAT traders with no turnover. The Firm data tab has the sources and how well it fits"],
                [Scale, "Each firm's staff matched to its turnover, so few firms pay more in wages than they sell; not yet released"],
                [CalendarDays, "The firms' own figures are for 2024-25, not uprated"],
                [ChartColumn, "Your firm is set beside firms in its sector and of its size"],
                [FlaskConical, "Experimental: the sample and the rules are both drafts"],
              ]}
            />
          </Topic>
          <Topic id="firm-method-terms" title={<TopicTitle icon={BookOpen}>Terms the calculator uses</TopicTitle>} preview="Taxes borne, VAT paid over, marginal tax rate and other terms, one line each">
            <dl className="method-glossary">
              {FIRM_TERMS.map(([term, meaning]) => (
                <div key={term} className="method-glossary-row">
                  <dt>{term}</dt>
                  <dd>{meaning}</dd>
                </div>
              ))}
            </dl>
          </Topic>
        </MethodSection>

        {/* 3. A worked example */}
        {builder && <WorkedExample law={law} builder={builder} />}

        {/* 4. What the rules engine covers */}
        <Coverage />

        {/* 5. The rules in 2027-28 */}
        <MethodSection
          id={FIRM_METHOD_SECTIONS.rules}
          title={`The rules in ${YEAR_LABEL}`}
          summary="The rates and thresholds the model applies, as legislated or announced for the year."
          note={
            <FactList
              className="firm-method-rules"
              items={[
                [
                  "Corporation tax",
                  {
                    points: [
                      `${pct(law.small_profits_rate)} on profits up to ${money(FIXED.ctLowerLimit)}`,
                      `${pct(law.ct_main_rate)} above ${money(FIXED.ctUpperLimit)}`,
                      `Marginal relief between: ${num}/${den} of the gap to ${money(FIXED.ctUpperLimit)}`,
                      "Limits divided by one more than the number of associated companies",
                      `Full expensing for companies; annual investment allowance ${amount(FIXED.annualInvestmentAllowance)}`,
                      `Losses brought forward: ${amount(FIXED.lossDeductionsAllowance)} deductions allowance`,
                    ],
                  },
                  Landmark,
                ],
                [
                  "Employer National Insurance",
                  {
                    points: [
                      `${pct(law.employer_ni_rate)} on each employee's pay above ${money(threshold)} a year (${money(law.secondary_threshold_weekly)} a week)`,
                      `Employment Allowance ${money(law.employment_allowance)} a year`,
                      "None for a company whose only paid employee is a director",
                      `Class 1A at ${pct(law.employer_ni_rate)} on benefits in kind`,
                    ],
                  },
                  Users,
                ],
                [
                  "Apprenticeship Levy",
                  {
                    points: [`${pct(law.levy_rate)} of the paybill, less a ${money(law.levy_allowance)} allowance`, `So paid only on a paybill above ${amount(levyPoint)}`],
                  },
                  GraduationCap,
                ],
                [
                  "VAT",
                  {
                    points: [
                      `${pct(law.vat_rate)} standard, ${pct(FIXED.reducedVatRate)} reduced, 0% zero-rated`,
                      `Registration above ${money(law.vat_threshold)} of taxable turnover`,
                      "Exempt sales limit the VAT reclaimed (partial exemption)",
                    ],
                  },
                  Receipt,
                ],
                [
                  "Business rates, England",
                  {
                    points: [
                      `Small business multiplier ${pence(law.small_business_multiplier)}, below ${money(FIXED.smallBusinessLimit)} of rateable value`,
                      `Standard multiplier ${pence(law.standard_multiplier)}`,
                      `High-value multiplier ${pence(FIXED.highValueMultiplier)}, from ${money(FIXED.highValueFrom)} of rateable value`,
                      `Small business rate relief: in full up to ${money(FIXED.sbrrFull)}, tapering to nothing at ${money(FIXED.sbrrEnd)}`,
                      `Retail, hospitality and leisure multipliers ${pence(FIXED.rhlSmallMultiplier)} (small) and ${pence(FIXED.rhlStandardMultiplier)} (standard)`,
                      `Transitional Relief Supplement ${pence(FIXED.transitionalSupplement)} for property held before the April 2026 revaluation (Business Rates Information Letter 8/2026)`,
                      `Their small business rate relief from April 2027: in full up to ${money(FIXED.rhlFull)}, tapering to nothing at ${money(FIXED.rhlEnd)} (Business Rates Information Letter 8/2026)`,
                    ],
                  },
                  Building2,
                ],
                ["Scotland, Wales, Northern Ireland", "Each nation's own rates and reliefs, such as Scotland's Small Business Bonus Scheme", MapIcon],
              ]}
            />
          }
        />

        {/* 6. Not covered */}
        <MethodSection
          id={FIRM_METHOD_SECTIONS.notCovered}
          title="Not covered"
          summary="Taxes and effects the figures leave out."
          note={
            <>
              <Subhead icon={CircleSlash}>Not in the rules yet</Subhead>
              <Bullets items={NOT_YET.map((item) => [CircleSlash, item])} className="firm-method-not-yet" />
              <Subhead icon={AlertTriangle}>Known limits</Subhead>
              <Bullets
                items={[
                  [MapIcon, "Scotland in 2027-28: the intermediate and higher poundage (55.4p and 56.7p) and the new retail, hospitality and leisure reliefs are not in yet; the model carries 2026-27 values"],
                  [MapIcon, "Wales in 2027-28: multipliers not yet published; the model carries 2026-27 values forward"],
                  [Building2, "Several properties are taken to be the same size"],
                  [FlaskConical, "The R&D-intensive SME credit (ERIS) is applied whenever the firm qualifies; in law the firm chooses it"],
                  [Building, "The 1p supplement is charged alongside small business rate relief, as the model applies it"],
                ]}
                className="firm-method-limits"
              />
              <Subhead icon={Info}>Also left out</Subhead>
              <Bullets
                items={[
                  [Cpu, "Reliefs in the rules but not on the form, such as group relief, Patent Box, freeports and creative industries"],
                  [Briefcase, "Groups of companies, beyond the number of associated companies"],
                  [Pause, "Changes in how the firm behaves: every figure is static"],
                  [Info, "Who bears the taxes in the end: customers, staff or owners"],
                ]}
              />
            </>
          }
        />

        {/* 7. Model version */}
        <MethodSection
          id={FIRM_METHOD_SECTIONS.version}
          title="Model version"
          summary="PolicyEngine UK's draft firm rules, run locally. This page is a local prototype, not released."
          note={
            <>
              <Subhead icon={GitPullRequest}>Draft pull requests to policyengine-uk</Subhead>
              <Bullets
                items={PULL_REQUESTS.map(({ number, title }) => [
                  GitPullRequest,
                  <>
                    <ExternalLink href={`https://github.com/PolicyEngine/policyengine-uk/pull/${number}`}>#{number}</ExternalLink> {title}
                  </>,
                ])}
              />
              <Subhead icon={Info}>This build</Subhead>
              <Bullets
                items={[
                  [
                    GitCommitHorizontal,
                    <>
                      Rules at commit <code>{RULES_COMMIT}</code>
                    </>,
                  ],
                  ...(meta.model ? [[Cpu, `Service: ${meta.model}`]] : []),
                  [Clock, "Not released: the rules and this page may change"],
                ]}
              />
            </>
          }
        />
      </div>
    </div>
  );
}

/** The builder's taxes for the worked example: one mini-card a tax, each a few lines of working and its amount. */
export function exampleTaxes(law, w) {
  const { inputs } = w;
  const niBase = inputs.paybill - inputs.employees * w.threshold;
  return [
    {
      id: "corporation_tax",
      name: "Corporation tax",
      lines: [
        `${money(inputs.profit)} − ${money(inputs.plant_machinery)} full expensing = ${money(w.taxable)}`,
        `${money(w.taxable)} × ${pct(law.ct_main_rate)} = ${money(w.ctFull)}`,
        `− ${money(w.relief)} marginal relief`,
      ],
      amount: w.ct,
    },
    {
      id: "employer_ni",
      name: "Employer NI",
      lines: [
        `${money(inputs.paybill)} − ${inputs.employees} × ${money(w.threshold)} = ${money(niBase)}`,
        `${money(niBase)} × ${pct(law.employer_ni_rate)} = ${money(w.niBefore)}`,
        `− ${money(law.employment_allowance)} Employment Allowance`,
      ],
      amount: w.ni,
    },
    {
      id: "apprenticeship_levy",
      name: "Apprenticeship Levy",
      lines: [`${money(inputs.paybill)} × ${pct(law.levy_rate)} = ${money(inputs.paybill * law.levy_rate)}`, `− ${money(law.levy_allowance)} allowance, so none`],
      amount: w.levy,
    },
    {
      id: "business_rates",
      name: "Business rates",
      lines: [
        `${money(inputs.rateable_value)} × ${pence(law.small_business_multiplier)} = ${money(w.ratesGross)}`,
        ...(w.supplement ? [`+ ${money(inputs.rateable_value)} × ${pence(FIXED.transitionalSupplement)} supplement = ${money(w.supplement)}`] : []),
        `No relief above ${money(FIXED.sbrrEnd)} rateable value`,
      ],
      amount: w.rates,
    },
  ];
}

/** Section 3: the builder's taxes worked by hand, as one card: a mini-card a tax, then the totals and each tax's share. */
function WorkedExample({ law, builder }) {
  const w = workedBuilder(law, builder);
  const taxes = exampleTaxes(law, w);
  const [num, den] = FIXED.marginalReliefFraction;
  const shares = taxes.filter((tax) => tax.amount > 0).map((tax) => ({ ...tax, share: tax.amount / w.borne }));
  return (
    <MethodSection
      id={FIRM_METHOD_SECTIONS.example}
      title="A worked example"
      summary={`${builder.title}, one of the examples, worked by hand with the ${YEAR_LABEL} rules.`}
      note={
        <div className="firm-example">
          <p className="firm-example-firm">
            <Hammer aria-hidden="true" strokeWidth={1.75} />
            <span>{builder.description}</span>
          </p>
          <div className="firm-example-grid">
            {taxes.map((tax) => {
              const Icon = TAX_ICONS[tax.id];
              return (
                <article key={tax.id} className="firm-example-tax" data-tax={tax.id} style={{ "--tax-colour": TAX_COLOURS[tax.id] }}>
                  <h3 className="firm-example-tax-name">
                    <span className="firm-example-tax-icon" aria-hidden="true">
                      <Icon strokeWidth={1.75} />
                    </span>
                    {tax.name}
                  </h3>
                  <ul className="firm-example-working">
                    {tax.lines.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  <p className="firm-example-amount">{money(tax.amount)}</p>
                </article>
              );
            })}
          </div>
          <div className="firm-example-total">
            <p className="firm-example-sum firm-example-sum-main">
              <Sigma aria-hidden="true" strokeWidth={1.75} />
              <span className="firm-example-sum-label">Taxes borne</span>
              <strong>{money(w.borne)}</strong>
            </p>
            <span className="firm-example-op" aria-hidden="true">
              +
            </span>
            <p className="firm-example-sum">
              <Receipt aria-hidden="true" strokeWidth={1.75} />
              <span className="firm-example-sum-label">VAT paid over</span>
              <strong>{money(w.vat)}</strong>
              <span className="firm-example-sum-working">
                {money(w.output)} charged − {money(w.input)} reclaimed
              </span>
            </p>
            <span className="firm-example-op" aria-hidden="true">
              =
            </span>
            <p className="firm-example-sum">
              <Scale aria-hidden="true" strokeWidth={1.75} />
              <span className="firm-example-sum-label">In all</span>
              <strong>{money(w.borne + w.vat)}</strong>
            </p>
          </div>
          <div
            className="firm-example-bar"
            role="img"
            aria-label={`Share of taxes borne: ${shares.map((tax) => `${tax.name} ${pct(tax.share, 0)}`).join(", ")}`}
          >
            {shares.map((tax) => (
              <span key={tax.id} style={{ flexGrow: tax.share, background: TAX_COLOURS[tax.id] }} title={`${tax.name} ${pct(tax.share, 0)}`} />
            ))}
          </div>
          <p className="firm-example-legend">
            {shares.map((tax) => (
              <span key={tax.id}>
                <i style={{ background: TAX_COLOURS[tax.id] }} aria-hidden="true" />
                {tax.name} {pct(tax.share, 0)}
              </span>
            ))}
          </p>
          <p className="firm-example-marginal">
            <Percent aria-hidden="true" strokeWidth={1.75} />
            <span>
              Marginal tax rate <strong>{pct(law.ct_main_rate + num / den)}</strong>: in the marginal relief band, £1 more profit costs {pct(law.ct_main_rate)} + {num}/{den}
            </span>
          </p>
        </div>
      }
    />
  );
}

/** Section 4: each area of the rules engine as a card: what the form uses, what is in the rules only, and what is planned. */
function Coverage() {
  const onForm = COVERAGE.filter((area) => area.status === "form").length;
  return (
    <MethodSection
      id={FIRM_METHOD_SECTIONS.coverage}
      title="What the rules engine covers"
      summary={`${RULES_TOTAL} firm rules across ${COVERAGE.length} areas, reading ${FIRM_INPUTS_TOTAL} firm inputs. The form asks for what ${onForm} of them need.`}
      lead={
        <div className="firm-coverage">
          <p className="firm-coverage-legend">
            <StatusChip status="form" />
            <StatusChip status="rules" />
            <StatusChip status="planned" />
          </p>
          <div className="firm-coverage-grid">
            {COVERAGE.map((area) => {
              const Icon = TAX_ICONS[area.id] ?? Layers;
              return (
                <article
                  key={area.id}
                  className="card method-card firm-coverage-card"
                  style={{ "--tax-colour": TAX_COLOURS[area.id] ?? "var(--pe-gray-400)" }}
                  aria-labelledby={`firm-coverage-${area.id}`}
                  data-area={area.id}
                >
                  <header className="firm-coverage-head">
                    <span className="firm-coverage-icon" aria-hidden="true">
                      <Icon strokeWidth={1.75} />
                    </span>
                    <h3 id={`firm-coverage-${area.id}`}>{area.tax}</h3>
                    <span className="method-tag method-tag-teal firm-coverage-count">
                      {area.rules} {area.rules === 1 ? "rule" : "rules"}
                    </span>
                  </header>
                  <StatusChip status={area.status} />
                  {area.covers.length > 0 && (
                    <>
                      <Subhead icon={CircleCheck}>On the form</Subhead>
                      <Bullets items={area.covers.map((item) => [CircleCheck, item])} className="firm-status-form" />
                    </>
                  )}
                  {area.rulesOnly.length > 0 && (
                    <>
                      <Subhead icon={Cpu}>In the rules, not on the form</Subhead>
                      <Bullets items={area.rulesOnly.map((item) => [Cpu, item])} className="firm-status-rules" />
                    </>
                  )}
                  {(area.planned ?? []).length > 0 && (
                    <>
                      <Subhead icon={CircleSlash}>Not yet modelled</Subhead>
                      <Bullets items={area.planned.map((item) => [CircleSlash, item])} className="firm-status-planned" />
                    </>
                  )}
                  <p className="firm-coverage-law">
                    <BookOpen aria-hidden="true" strokeWidth={1.75} />
                    <span>{area.law}</span>
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      }
    />
  );
}
