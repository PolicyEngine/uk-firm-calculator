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
  ClipboardList,
  Compass,
  Cpu,
  Database,
  FlaskConical,
  Gavel,
  GitBranch,
  TriangleAlert as AlertTriangle,
  Hammer,
  Info,
  Landmark,
  ListChecks,
  Pause,
  Percent,
  Receipt,
  Scale,
  Sigma,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import FactList from "../components/methodology/FactList";
import MethodContents from "../components/methodology/MethodContents";
import { Topic } from "../components/methodology/MethodUi";
import { TAX_COLOURS, YEAR_LABEL, money, pct } from "./firmData";
import { DEFAULT_INPUTS, FORM_FIELDS, FORM_GROUPS } from "./firmInputs";
import { Bullets, FIXED, MethodSection as Section, TAX_ICONS, TopicTitle, pence } from "./firmMethodParts";
import { RULES_BRANCH, RULES_COMMIT, RULES_MERGED } from "./rulesCoverage";
import "../components/methodology/Methodology.css";
import "./FirmMethod.css";

/**
 * The firm calculator's Methodology tab: how the calculator turns your
 * answers into its figures, a worked example and its own limits. The rules
 * engine itself is on the Firm rules tab, the firm table on Firm data. Laid out as the Scottish Budget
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
  limits: "firm-method-limits",
};

/** The sections, in page order: `icon` for the contents, `titleIcon` (TitleIcon) for the heading. */
export const FIRM_METHOD_CONTENTS = [
  { id: FIRM_METHOD_SECTIONS.overview, title: "At a glance", icon: Compass, titleIcon: "compass" },
  { id: FIRM_METHOD_SECTIONS.how, title: "How we calculate", icon: Calculator, titleIcon: "calculator" },
  { id: FIRM_METHOD_SECTIONS.example, title: "A worked example", icon: Hammer, titleIcon: "receipt" },
  { id: FIRM_METHOD_SECTIONS.limits, title: "Limits of the calculator", icon: AlertTriangle, titleIcon: "alert" },
];

const SECTION_ICONS = Object.fromEntries(FIRM_METHOD_CONTENTS.map(({ id, titleIcon }) => [id, titleIcon]));
const MethodSection = (props) => <Section icon={SECTION_ICONS[props.id]} {...props} />;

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

/** The terms the calculator uses, one line each, as the reference's glossary. */
export const FIRM_TERMS = [
  ["Taxes the firm is liable for, excluding VAT", "Corporation tax, employer National Insurance, the Apprenticeship Levy, business rates and other levies the firm itself owes, less credits paid to the firm. The calculator's headline. It is the firm's legal liability, not who bears the tax in the end."],
  ["Other costs set by law", "The employer's minimum pension contribution, and for a sole trader or partnership an illustrative figure for the owners' income tax and National Insurance. Shown apart, never in the taxes' total."],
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
      "Legal form: a company pays corporation tax; a sole trader or partnership pays income tax, shown as an illustrative figure apart from the firm's taxes",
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
                ["Model", "PolicyEngine UK's draft firm rules, not yet released (see Firm rules)", Cpu],
                ["Firms", `Your own, from the form, or one of ${examples.length} invented examples. No survey or company data.`, Building2],
                ["On the form", `${FORM_FIELDS.length} answers in ${FORM_GROUPS.length} steps, each starting at a typical value`, ClipboardList],
                ["Comparison", "Where your firm sits: firms of its sector and size in a draft table of UK businesses (see Firm data)", ChartColumn],
                ["Behaviour", "Static: sales, pay, profit and investment stay as entered", Pause],
              ]}
            />
          }
        >
          <Topic id="firm-method-what" title={<TopicTitle icon={Info}>What the calculator shows</TopicTitle>} preview="Taxes · VAT · Other costs · The charts · Not advice">
            <Bullets
              items={[
                [Sigma, "The taxes the firm is liable for a year, other than VAT, its headline, and each tax in a table"],
                [Receipt, "VAT paid over (or refunded), shown apart: the firm collects it from customers"],
                [Info, "Other costs set by law, apart from the taxes: the minimum employer pension contribution and, for a sole trader or partnership, the owners' illustrative income tax and National Insurance"],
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
                [Scale, "Two totals", "taxes the firm is liable for other than VAT, and VAT paid over; together the model's firm_tax"],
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
          <Topic id="firm-method-totals" title={<TopicTitle icon={Sigma}>Taxes and VAT</TopicTitle>} preview="Two totals · Credits · firm_tax">
            <Bullets
              items={[
                [Sigma, "Taxes the firm is liable for, excluding VAT: corporation tax, employer National Insurance, the Apprenticeship Levy, business rates and other levies"],
                [Wallet, "Credits paid to the firm, such as the R&D payable credit, are taken off; they can make a tax negative"],
                [Receipt, "VAT paid over: VAT charged on sales less VAT reclaimed on purchases; negative is a refund"],
                [Scale, "Those taxes and VAT add up to the model's own firm_tax, the firm's legal liability; the model's firm_borne_tax, taxes paid through prices, is not in it"],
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
          <Topic id="firm-method-position" title={<TopicTitle icon={ChartColumn}>Where your firm sits</TopicTitle>} preview="Sector and size · Experimental · See Firm data">
            <Bullets
              items={[
                [Cpu, `One ${YEAR_LABEL} run of the draft rules on the draft firm table`],
                [ChartColumn, "Your firm is set beside firms in its sector and of its size"],
                [CalendarDays, "The table's firms keep their data year's figures, not uprated to the calculator's year"],
                [FlaskConical, "Experimental: the table and the rules are both drafts"],
                [Database, "The Firm data tab has the table: what it covers, its sources and how well it fits"],
              ]}
            />
          </Topic>
          <Topic id="firm-method-terms" title={<TopicTitle icon={BookOpen}>Terms the calculator uses</TopicTitle>} preview="Taxes, VAT paid over, other costs, marginal tax rate and other terms, one line each">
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

        {/* 4. Limits of the calculator */}
        <MethodSection
          id={FIRM_METHOD_SECTIONS.limits}
          title="Limits of the calculator"
          summary="What the calculator assumes about your firm, and what it leaves out. The rules' own limits are on Firm rules, the data's on Firm data."
          note={
            <Bullets
              items={[
                [Building2, "Several properties are taken to be the same size: each is rated on its share of the total rateable value"],
                [CalendarDays, "A property held before April 2026 is taken to have had the same rateable value then: no transitional relief, but the 1p supplement in England"],
                [Receipt, "VAT on purchases is taken at the standard rate"],
                [Cpu, "Anything the form does not ask about is taken as nil: Firm rules marks these “In the rules, not on the form”"],
                [GitBranch, `The calculator runs the draft rules described on Firm rules (${RULES_BRANCH} at ${RULES_COMMIT}, with pull request ${RULES_MERGED.number} merged in); none of them is in policyengine-uk yet`],
                [Building2, "In Scotland and Wales, a retail, hospitality or leisure property in accommodation and food is taken to be a restaurant or café (the same relief as a hotel in 2027-28), and any other to be a retail or leisure property"],
                [Receipt, "Not covered: fuel duty, insurance premium tax and the climate change levy paid through prices, UK ETS allowances, and costs set by law other than the pension contribution, since the form does not ask for what they depend on"],
                [Info, "The pension contribution takes every employee as enrolled at the firm's average pay, and none for a company whose only employee is its director, which usually has no automatic enrolment duties; the owners' income tax figure takes the profit as the owner's only income, and one partner in a partnership"],
                [Briefcase, "Groups of companies, beyond the number of associated companies"],
                [Pause, "Changes in how the firm behaves: every figure is static"],
                [Info, "Who bears the taxes in the end: customers, staff or owners"],
              ]}
              className="firm-method-limits"
            />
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
              <span className="firm-example-sum-label">Taxes excluding VAT</span>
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
            aria-label={`Share of taxes excluding VAT: ${shares.map((tax) => `${tax.name} ${pct(tax.share, 0)}`).join(", ")}`}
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
