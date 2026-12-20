import {
  BookOpen,
  Building2,
  Calculator,
  CalendarDays,
  CircleCheck,
  CircleSlash,
  ClipboardList,
  Clock,
  Compass,
  Cpu,
  FileCheck,
  Gavel,
  GitCommitHorizontal,
  GitPullRequest,
  GraduationCap,
  Landmark,
  Layers,
  ListChecks,
  Map as MapIcon,
  Receipt,
  ShieldCheck,
  SlidersHorizontal,
  TriangleAlert,
  Users,
} from "lucide-react";
import FactList from "../components/methodology/FactList";
import MethodContents from "../components/methodology/MethodContents";
import { ExternalLink, Topic } from "../components/methodology/MethodUi";
import { COVERAGE, FIRM_INPUTS_TOTAL, NOT_YET, PULL_REQUESTS, RULES_BRANCH, RULES_COMMIT, RULES_MERGED, RULES_TESTS, RULES_TOTAL, SIDE_PULL_REQUESTS } from "./rulesCoverage";
import { TAX_COLOURS, YEAR_LABEL, money, pct } from "./firmData";
import { Bullets, FIXED, MethodSection as Section, STATUS, StatusChip, Subhead, TAX_ICONS, TopicTitle, pence } from "./firmMethodParts";
import "../components/methodology/Methodology.css";
import "./FirmMethod.css";

/**
 * The Firm rules tab: PolicyEngine UK's firm rules engine, which the
 * calculator runs. What it is, how its rules are written and tested, what
 * it covers, the rates it applies in 2027-28, its known limits and its
 * version. How the calculator uses it is on the Methodology tab, and the
 * firm table behind "Where your firm sits" on the Firm data tab.
 */

export const FIRM_RULES_SECTIONS = {
  overview: "firm-rules-overview",
  how: "firm-rules-how",
  coverage: "firm-rules-coverage",
  rates: "firm-rules-rates",
  limits: "firm-rules-limits",
  version: "firm-rules-version",
};

/** The sections, in page order: `icon` for the contents, `titleIcon` (TitleIcon) for the heading. */
export const FIRM_RULES_CONTENTS = [
  { id: FIRM_RULES_SECTIONS.overview, title: "At a glance", icon: Compass, titleIcon: "compass" },
  { id: FIRM_RULES_SECTIONS.how, title: "How the rules are built", icon: SlidersHorizontal, titleIcon: "sliders" },
  { id: FIRM_RULES_SECTIONS.coverage, title: "What the rules cover", icon: ListChecks, titleIcon: "list" },
  { id: FIRM_RULES_SECTIONS.rates, title: `The rules in ${YEAR_LABEL}`, icon: CalendarDays, titleIcon: "calendar" },
  { id: FIRM_RULES_SECTIONS.limits, title: "Known limits", icon: TriangleAlert, titleIcon: "alert" },
  { id: FIRM_RULES_SECTIONS.version, title: "Model version", icon: GitPullRequest, titleIcon: "link" },
];

const SECTION_ICONS = Object.fromEntries(FIRM_RULES_CONTENTS.map(({ id, titleIcon }) => [id, titleIcon]));
const MethodSection = (props) => <Section icon={SECTION_ICONS[props.id]} {...props} />;

/** "£2.4m", "£600,000": a round amount in a line of working. */
const amount = (value) => (Math.abs(value) >= 1_000_000 ? `£${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}m` : money(value));

/** The rules' own limits: where the model departs from the law for 2027-28. */
export const RULE_LIMITS = [
  [MapIcon, "Wales in 2027-28: the multipliers are not yet published; the model carries the 2026-27 values forward"],
  [Cpu, "The R&D-intensive SME credit (ERIS) is applied whenever the firm qualifies; in law the firm chooses it"],
  [Building2, "The model charges the 1p supplement on property that also gets small business rate relief"],
];

/**
 * @param {Object} props
 * @param {Object} props.meta - meta.json: current_law (2027-28) and model
 */
export default function FirmRulesView({ meta }) {
  const law = meta.current_law;
  const threshold = Math.round(law.secondary_threshold_weekly * 52);
  const levyPoint = law.levy_allowance / law.levy_rate;
  const [num, den] = FIXED.marginalReliefFraction;
  const tests = RULES_TESTS;

  return (
    <div className="methodology-tab firm-method firm-rules" data-testid="firm-rules">
      <MethodContents sections={FIRM_RULES_CONTENTS} label="Firm rules contents" />

      <div className="method-body">
        {/* 1. At a glance */}
        <MethodSection
          id={FIRM_RULES_SECTIONS.overview}
          title="At a glance"
          summary="The calculator runs PolicyEngine UK's firm rules: the UK's taxes on businesses, written as code from the law."
          note={
            <FactList
              className="firm-rules-report"
              items={[
                ["Model", "PolicyEngine UK, the open-source model PolicyEngine uses for households, with a Firm entity added", Cpu],
                ["Rules", `${RULES_TOTAL} firm rules across ${COVERAGE.length} areas`, ListChecks],
                ["Inputs", `${FIRM_INPUTS_TOTAL} facts about a firm that the rules read`, ClipboardList],
                ["Law", "Every rate and threshold is a dated parameter with its legal reference", Gavel],
                ["Tests", `${tests.yamlCases} cases worked from the law, and ${tests.pythonTests} further checks`, CircleCheck],
                ["Status", "Draft and not yet released", Clock],
              ]}
            />
          }
        />

        {/* 2. How the rules are built */}
        <MethodSection
          id={FIRM_RULES_SECTIONS.how}
          title="How the rules are built"
          summary="The same engine as PolicyEngine's household model: inputs, rules that are formulas, and parameters that hold the law's numbers."
          note={
            <ol className="firm-method-steps">
              {[
                [Building2, "A firm", "is an entity of its own, beside households; no people are members of it"],
                [ClipboardList, "Inputs", "are facts about the firm: turnover, paybill, profit, rateable value, region and the rest"],
                [Cpu, "Rules", "are formulas that read inputs, other rules and the year's parameters"],
                [Gavel, "Parameters", "hold rates and thresholds, each dated and with its legal reference"],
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
          <Topic id="firm-rules-parameters" title={<TopicTitle icon={Gavel}>Parameters and the law</TopicTitle>} preview="Dated values · Legal references · Announced, not yet law">
            <Bullets
              items={[
                [CalendarDays, `Each value applies from the date the law sets; this site uses those for ${YEAR_LABEL}`],
                [BookOpen, "Each cites its source: the Act or regulations on legislation.gov.uk, or HMRC and GOV.UK guidance"],
                [Gavel, "Values announced but not yet law, such as parts of the 2027-28 business rates package, cite the announcement"],
                [Clock, "Where a value for the year is not yet published, the last one carries forward; Known limits lists where"],
              ]}
            />
          </Topic>
          <Topic id="firm-rules-tests" title={<TopicTitle icon={ShieldCheck}>Tests</TopicTitle>} preview={`${tests.yamlCases} worked cases · ${tests.pythonTests} further checks`}>
            <Bullets
              items={[
                [FileCheck, `${tests.yamlCases} worked cases in ${tests.yamlFiles} files: a firm's inputs and each tax worked by hand from the law`],
                [Building2, "The Firm entity: a situation or dataset without firms gives the same household results as before"],
                [Layers, "Simulations over about 200 synthetic firms, each tax checked against an independent calculation"],
                [ShieldCheck, "A guard that the firm rules leave every household tax and benefit unchanged"],
                [ListChecks, `With each tax's own checks, the link to the firm data's columns and the documentation's worked examples: ${tests.pythonTests} checks in ${tests.pythonFiles} files`],
                [GitPullRequest, "A draft audit (pull request 3083, not counted here) adds 1,455 cases from two independent verifiers for each area and 44 from one, each worked from the law without reading the rules' code"],
              ]}
            />
          </Topic>
        </MethodSection>

        {/* 3. What the rules cover */}
        <Coverage />

        {/* 4. The rules in 2027-28 */}
        <MethodSection
          id={FIRM_RULES_SECTIONS.rates}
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
                      `Marginal relief between the two: ${num}/${den} of the gap to ${money(FIXED.ctUpperLimit)}`,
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
                    points: [`${pct(law.levy_rate)} of the paybill, less a ${money(law.levy_allowance)} allowance`, `So it is paid only on a paybill above ${amount(levyPoint)}`],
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
                      `For these properties, small business rate relief from April 2027: in full up to ${money(FIXED.rhlFull)}, tapering to nothing at ${money(FIXED.rhlEnd)} (Business Rates Information Letter 8/2026)`,
                    ],
                  },
                  Building2,
                ],
                ["Scotland, Wales, Northern Ireland", "Each nation's own rates and reliefs, such as Scotland's Small Business Bonus Scheme", MapIcon],
              ]}
            />
          }
        />

        {/* 5. Known limits */}
        <MethodSection
          id={FIRM_RULES_SECTIONS.limits}
          title="Known limits"
          summary="Taxes the rules do not cover yet, and where they depart from the law."
          note={
            <>
              <Subhead icon={CircleSlash}>Not in the rules yet</Subhead>
              <Bullets items={NOT_YET.map((item) => [CircleSlash, item])} className="firm-method-not-yet" />
              <Subhead icon={TriangleAlert}>Where the rules depart from the law</Subhead>
              <Bullets items={RULE_LIMITS} className="firm-method-limits" />
            </>
          }
        />

        {/* 6. Model version */}
        <MethodSection
          id={FIRM_RULES_SECTIONS.version}
          title="Model version"
          summary="PolicyEngine UK's draft firm rules. This page is a prototype, not released."
          note={
            <>
              <Subhead icon={GitPullRequest}>Draft pull requests to policyengine-uk</Subhead>
              <PullRequestList items={PULL_REQUESTS} />
              <Subhead icon={Layers}>Beside them, not counted on this page</Subhead>
              <PullRequestList items={SIDE_PULL_REQUESTS} className="firm-rules-side-prs" />
              <Subhead icon={Cpu}>This build</Subhead>
              <Bullets
                items={[
                  [
                    GitCommitHorizontal,
                    <>
                      Rules on this page at commit <code>{RULES_COMMIT}</code>, the head of <code>{RULES_BRANCH}</code>, with pull request {RULES_MERGED.number} merged in at <code>{RULES_MERGED.head}</code>
                    </>,
                  ],
                  [Calculator, "The calculator runs the same rules"],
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

/** A list of pull requests, each linked by its number. */
function PullRequestList({ items, className }) {
  return (
    <Bullets
      className={className}
      items={items.map(({ number, title }) => [
        GitPullRequest,
        <>
          <ExternalLink href={`https://github.com/PolicyEngine/policyengine-uk/pull/${number}`}>#{number}</ExternalLink> {title}
        </>,
      ])}
    />
  );
}

/** Section 3: each area of the rules engine as a card: what the form uses, what is in the rules only, and what is planned. */
function Coverage() {
  const onForm = COVERAGE.filter((area) => area.status === "form" || area.status === "partly").length;
  const partly = COVERAGE.filter((area) => area.status === "partly").length;
  const inPart = partly === 0 ? "" : partly === 1 ? ", one of them in part" : `, ${partly} of them in part`;
  return (
    <MethodSection
      id={FIRM_RULES_SECTIONS.coverage}
      title="What the rules cover"
      summary={`One card for each area. The calculator's form asks for what ${onForm} of the ${COVERAGE.length} areas need${inPart}; the rest are in the rules only.`}
      lead={
        <div className="firm-coverage">
          <p className="firm-coverage-legend">
            {Object.keys(STATUS).map((status) => (
              <StatusChip key={status} status={status} />
            ))}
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
