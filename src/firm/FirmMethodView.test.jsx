import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import FirmMethodView, { FIRM_METHOD_CONTENTS, FIRM_METHOD_SECTIONS, FIRM_TERMS, workedBuilder } from "./FirmMethodView";
import { FORM_FIELDS, FORM_GROUPS } from "./firmInputs";
import meta from "./fixtures/meta.json";
import builderAnswer from "./fixtures/calculate-builder.json";
import { RULES_BRANCH, RULES_COMMIT, RULES_MERGED } from "./rulesCoverage";

beforeEach(() => window.history.replaceState(null, "", "/?tab=methodology"));
afterEach(cleanup);

const draw = () => render(<FirmMethodView meta={meta} />);
const section = (key) => document.getElementById(FIRM_METHOD_SECTIONS[key]);
const text = (key) => section(key).textContent;

describe("the firm Methodology tab", () => {
  it("lists its sections beside them, each section in the page", () => {
    draw();
    const nav = screen.getByRole("navigation", { name: "Methodology contents" });
    expect(FIRM_METHOD_CONTENTS.map(({ title }) => title)).toEqual([
      "At a glance",
      "How we calculate",
      "A worked example",
      "Limits of the calculator",
    ]);
    for (const { id, title } of FIRM_METHOD_CONTENTS) {
      expect(within(nav).getByRole("link", { name: title }).getAttribute("href")).toBe(`#${id}`);
      expect(document.getElementById(id)?.tagName).toBe("SECTION");
      expect(screen.getByRole("heading", { level: 2, name: title })).toBeTruthy();
    }
  });

  it("sums up what the calculator is in a card of facts", () => {
    draw();
    const facts = [...section("overview").querySelectorAll(".method-fact")].map((fact) => [fact.querySelector("dt").textContent, fact.querySelector("dd").textContent]);
    expect(facts).toEqual([
      ["Year", "2027-28, one year only"],
      ["Basis", "Current law: the rules legislated or announced for the year, no reforms"],
      ["Model", "PolicyEngine UK's draft firm rules, not yet released (see Firm rules)"],
      ["Firms", "Your own, from the form, or one of 8 invented examples. No survey or company data."],
      ["On the form", `${FORM_FIELDS.length} answers in ${FORM_GROUPS.length} steps, each starting at a typical value`],
      ["Comparison", "Where your firm sits: firms of its sector and size in a draft table of UK businesses (see Firm data)"],
      ["Behaviour", "Static: sales, pay, profit and investment stay as entered"],
    ]);
    // An icon on every fact
    for (const fact of section("overview").querySelectorAll(".method-fact")) expect(fact.querySelector(".method-fact-icon svg")).toBeTruthy();
  });

  it("explains the calculation in steps, what each form step feeds and the terms, in folded topics", () => {
    draw();
    const steps = [...section("how").querySelectorAll(".firm-method-steps li")].map((step) => step.querySelector(".firm-method-step-title").textContent);
    expect(steps).toEqual(["1 Your answers", "2 One simulation", "3 Two totals", "4 The charts"]);
    const topics = [...section("how").querySelectorAll(".disclosure-title")].map((title) => title.textContent);
    for (const title of section("how").querySelectorAll(".disclosure-title")) expect(title.querySelector("svg")).toBeTruthy();
    expect(topics).toEqual(["What each step of the form feeds", "What each tax needs", "Taxes and VAT", "The charts", "Where your firm sits", "Terms the calculator uses"]);
    const feeds = [...document.querySelectorAll("#firm-method-steps .method-fact dt")].map((term) => term.textContent);
    expect(feeds).toEqual(["Your firm", "Sales", "Staff", "Profit", "Investment", "Premises"]);
    expect(text("how")).toContain("Those taxes and VAT add up to the model's own firm_tax, the firm's legal liability; the model's firm_borne_tax, taxes paid through prices, is not in it");
    expect(text("how")).toContain("Marginal tax rate: the extra tax on £1,000 more (£100 more of rateable value), per £1");
    const terms = [...document.querySelectorAll("#firm-method-terms dt")].map((term) => term.textContent);
    expect(terms).toEqual(FIRM_TERMS.map(([term]) => term));
    // Every bullet has its icon
    for (const item of section("how").querySelectorAll(".firm-method-bullets li")) expect(item.querySelector("svg")).toBeTruthy();
  });

  it("works the builder through, line by line, to the service's own answer", () => {
    const builder = meta.examples.find((example) => example.id === "builder");
    const w = workedBuilder(meta.current_law, builder);
    const tax = (id) => builderAnswer.taxes.find((row) => row.id === id);
    const part = (id, variable) => tax(id).children.find((child) => child.variable === variable).baseline;
    expect(w.taxable).toBeCloseTo(part("corporation_tax", "firm_taxable_profit"));
    expect(w.relief).toBeCloseTo(part("corporation_tax", "firm_marginal_relief"));
    expect(w.ct).toBeCloseTo(tax("corporation_tax").baseline);
    expect(w.niBefore).toBeCloseTo(part("employer_ni", "firm_employer_ni_before_allowance"));
    expect(w.ni).toBeCloseTo(tax("employer_ni").baseline);
    expect(w.levy).toBeCloseTo(tax("apprenticeship_levy").baseline);
    expect(w.ratesGross).toBeCloseTo(part("business_rates", "firm_gross_business_rates"));
    expect(w.supplement).toBeCloseTo(part("business_rates", "firm_transitional_relief_supplement"));
    expect(w.rates).toBeCloseTo(tax("business_rates").baseline);
    expect(w.borne).toBeCloseTo(builderAnswer.totals.borne.baseline);
    expect(w.output).toBeCloseTo(part("vat", "firm_output_vat"));
    expect(w.input).toBeCloseTo(part("vat", "firm_recoverable_input_vat"));
    expect(w.vat).toBeCloseTo(builderAnswer.totals.vat.baseline);
    expect(meta.current_law.ct_main_rate + 3 / 200).toBeCloseTo(builderAnswer.sweep.baseline.you_marginal_rate.borne);

    expect(w.borne + w.vat).toBeCloseTo(builderAnswer.totals.all.baseline);

    draw();
    const cards = [...section("example").querySelectorAll(".firm-example-tax")].map((card) => [
      card.querySelector(".firm-example-tax-name").textContent,
      card.querySelector(".firm-example-amount").textContent,
    ]);
    expect(cards).toEqual([
      ["Corporation tax", "£12,150"],
      ["Employer NI", "£68,250"],
      ["Apprenticeship Levy", "£0"],
      ["Business rates", "£11,425"],
    ]);
    for (const card of section("example").querySelectorAll(".firm-example-tax")) {
      expect(card.querySelector(".firm-example-tax-icon svg")).toBeTruthy();
      expect(card.querySelectorAll(".firm-example-working li").length).toBeGreaterThanOrEqual(2);
    }
    const sums = [...section("example").querySelectorAll(".firm-example-sum")].map((sum) => [sum.querySelector(".firm-example-sum-label").textContent, sum.querySelector("strong").textContent]);
    expect(sums).toEqual([
      ["Taxes excluding VAT", "£91,825"],
      ["VAT paid over", "£220,000"],
      ["In all", "£311,825"],
    ]);
    const working = text("example");
    expect(working).toContain("£180,000 − £120,000 full expensing = £60,000");
    expect(working).toContain("− £2,850 marginal relief");
    expect(working).toContain("£600,000 − 15 × £5,000 = £525,000");
    expect(working).toContain("£525,000 × 15% = £78,750");
    expect(working).toContain("£25,000 × 44.7p = £11,175");
    expect(working).toContain("+ £25,000 × 1p supplement = £250");
    expect(working).toContain("£480,000 charged − £260,000 reclaimed");
    expect(working).toContain("Marginal tax rate 26.5%");
    // Each sentence once: the firm is named in the summary only
    expect(working.match(/builder/gi)).toHaveLength(1);
    const bar = section("example").querySelector(".firm-example-bar");
    expect(bar.getAttribute("aria-label")).toBe("Share of taxes excluding VAT: Corporation tax 13%, Employer NI 74%, Business rates 12%");
    expect(bar.children).toHaveLength(3);
  });

  it("lists the calculator's own limits, and points to the other tabs for the rules' and the data's", () => {
    draw();
    expect(text("limits")).toContain("The rules' own limits are on Firm rules, the data's on Firm data.");
    const limits = [...section("limits").querySelectorAll(".firm-method-limits li")].map((item) => item.textContent);
    expect(limits).toHaveLength(11);
    expect(limits.join(" ")).toMatch(/same size.*April 2026.*standard rate.*In the rules, not on the form.*draft rules described on Firm rules.*restaurant or café.*Not covered: fuel duty.*average pay.*Groups.*static.*bears/);
    expect(limits[4]).toBe(`The calculator runs the draft rules described on Firm rules (${RULES_BRANCH} at ${RULES_COMMIT}, with pull request ${RULES_MERGED.number} merged in); none of them is in policyengine-uk yet`);
    expect(limits.join(" ")).not.toMatch(/earlier draft|3059/);
    // Nothing the Firm rules or Firm data tab says: no rates, no rule counts, no table sizes
    const page = screen.getByTestId("firm-methodology").textContent;
    expect(page).not.toMatch(/626,000|2\.9 million|126 firm rules|55\.4p|ERIS|#2940/);
  });

  it("speaks of current law only: no policies, and true minus signs", () => {
    draw();
    const page = screen.getByTestId("firm-methodology").textContent;
    expect(page).not.toMatch(/\bpolic(y|ies)\b/i);
    expect(page).not.toMatch(/\s-\s|-£/);
  });
});
