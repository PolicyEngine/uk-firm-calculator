import { Building2, CircleCheck, CircleDashed, CircleSlash, Cpu, Fuel, Globe, GraduationCap, House, Landmark, Layers, Leaf, Receipt, UserRound, Users, Wallet } from "lucide-react";
import SectionHeading from "../components/SectionHeading";

/**
 * The pieces the Firm rules and Methodology tabs share, laid out as the
 * Scottish Budget dashboard's methodology (components/methodology): a
 * section heading with its icon and one line, then an open card and folded
 * topics, in short bullets with an icon each.
 */

/** Each tax's icon, as the calculator's tax table has them (firmData TAXES). */
export const TAX_ICONS = {
  corporation_tax: Landmark,
  employer_ni: Users,
  apprenticeship_levy: GraduationCap,
  business_rates: Building2,
  other: Layers,
  vat: Receipt,
  employer_costs: Wallet,
  property_transactions: House,
  pillar_two: Globe,
  product_taxes: Leaf,
  borne_taxes: Fuel,
  owners: UserRound,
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

/** A section: a heading with its icon and one line, then its cards. */
export function MethodSection({ id, icon, title, summary, lead = null, note = null, children }) {
  return (
    <section id={id} className="method-section" aria-label={title}>
      <SectionHeading id={`${id}-heading`} icon={icon} title={title} subtitle={summary} />
      {lead}
      {note && <div className="card method-card">{note}</div>}
      {children && <div className="card method-card method-topics">{children}</div>}
    </section>
  );
}

/** Short lines, each with its icon: `items` are [icon, text] pairs. */
export function Bullets({ items, className = "" }) {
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
export function TopicTitle({ icon: Icon, children }) {
  return (
    <span className="firm-topic-title">
      <Icon aria-hidden="true" strokeWidth={1.75} />
      {children}
    </span>
  );
}

/** A small heading inside a card, with its icon. */
export function Subhead({ icon: Icon, children }) {
  return (
    <h4 className="method-subhead">
      <Icon aria-hidden="true" strokeWidth={1.75} />
      {children}
    </h4>
  );
}

/** What a part of the rules engine is: on the form, partly on it, in the rules only, or not modelled yet. */
export const STATUS = {
  form: { label: "On the form", tone: "teal", Icon: CircleCheck },
  partly: { label: "Partly on the form", tone: "teal", Icon: CircleDashed },
  rules: { label: "In the rules, not on the form", tone: "muted", Icon: Cpu },
  planned: { label: "Not yet modelled", tone: "warning", Icon: CircleSlash },
};

export function StatusChip({ status }) {
  const { label, tone, Icon } = STATUS[status];
  return (
    <span className={`method-tag method-tag-${tone} firm-status`} data-status={status}>
      <Icon aria-hidden="true" strokeWidth={2} />
      {label}
    </span>
  );
}
