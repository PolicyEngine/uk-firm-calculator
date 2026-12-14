import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import FirmMethodView, { FIRM_METHOD_CONTENTS, FIRM_METHOD_SECTIONS, FIRM_TERMS, STATUS, workedBuilder } from "./FirmMethodView";
import { FORM_FIELDS, FORM_GROUPS } from "./firmInputs";
import { COVERAGE, NOT_YET, PULL_REQUESTS, RULES_COMMIT } from "./rulesCoverage";
import meta from "./fixtures/meta.json";
import builderAnswer from "./fixtures/calculate-builder.json";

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
      "What the rules engine covers",
      "The rules in 2027-28",
      "Not covered",
      "Model version",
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
      ["Model", "PolicyEngine UK's firm rules, in draft and not yet released"],
      ["Firms", "Your own, from the form, or one of 8 invented examples. No survey or company data."],
      ["On the form", `${FORM_FIELDS.length} answers in ${FORM_GROUPS.length} steps, each starting at a typical value`],
      ["In the engine", "126 firm rules across 7 areas, reading 127 firm inputs"],
      ["Comparison", "Where your firm sits: a draft build of 626,000 firm records, weighted to about 2.9 million UK businesses (see Firm data)"],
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
    expect(topics).toEqual(["What each step of the form feeds", "What each tax needs", "Taxes borne and VAT", "The charts", "Where your firm sits", "Terms the calculator uses"]);
    const feeds = [...document.querySelectorAll("#firm-method-steps .method-fact dt")].map((term) => term.textContent);
    expect(feeds).toEqual(["Your firm", "Sales", "Staff", "Profit", "Investment", "Premises"]);
    expect(text("how")).toContain("Taxes borne and VAT add up to the model's own firm_tax");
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
      ["Taxes borne", "£91,825"],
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
    expect(bar.getAttribute("aria-label")).toBe("Share of taxes borne: Corporation tax 13%, Employer NI 74%, Business rates 12%");
    expect(bar.children).toHaveLength(3);
  });

  it("quotes the 2027-28 rules from the model's current law", () => {
    draw();
    const rules = text("rules");
    for (const line of [
      "19% on profits up to £50,000",
      "25% above £250,000",
      "Marginal relief between: 3/200 of the gap to £250,000",
      "15% on each employee's pay above £5,000 a year (£96 a week)",
      "Employment Allowance £10,500 a year",
      "None for a company whose only paid employee is a director",
      "0.5% of the paybill, less a £15,000 allowance",
      "So paid only on a paybill above £3m",
      "20% standard, 5% reduced, 0% zero-rated",
      "Registration above £90,000 of taxable turnover",
      "Small business multiplier 44.7p, below £51,000 of rateable value",
      "Standard multiplier 49.7p",
      "High-value multiplier 52.5p, from £500,000 of rateable value",
      "Small business rate relief: in full up to £12,000, tapering to nothing at £15,000",
      "Retail, hospitality and leisure multipliers 39.5p (small) and 44.5p (standard)",
      "Transitional Relief Supplement 1p for property held before the April 2026 revaluation (Business Rates Information Letter 8/2026)",
      "Their small business rate relief from April 2027: in full up to £18,000, tapering to nothing at £21,000 (Business Rates Information Letter 8/2026)",
    ]) {
      expect(rules).toContain(line);
    }
  });

  it("shows what the rules engine covers, an area a card, with its rules, status and law", () => {
    draw();
    expect(screen.getByText(/^126 firm rules across 7 areas, reading 127 firm inputs\./)).toBeTruthy();
    const legend = section("coverage").querySelector(".firm-coverage-legend");
    expect([...legend.querySelectorAll(".firm-status")].map((chip) => chip.textContent)).toEqual(Object.values(STATUS).map(({ label }) => label));
    const cards = [...section("coverage").querySelectorAll(".firm-coverage-card")];
    expect(cards.map((card) => card.dataset.area)).toEqual(COVERAGE.map((area) => area.id));
    for (const [index, area] of COVERAGE.entries()) {
      const card = cards[index];
      expect(card.querySelector("h3").textContent).toBe(area.tax);
      expect(card.querySelector(".firm-coverage-count").textContent).toBe(`${area.rules} ${area.rules === 1 ? "rule" : "rules"}`);
      expect(card.querySelector(".firm-coverage-head > .firm-coverage-icon svg")).toBeTruthy();
      expect(card.querySelector(":scope > .firm-status").dataset.status).toBe(area.status);
      expect(card.querySelectorAll(".firm-status-form li")).toHaveLength(area.covers.length);
      expect(card.querySelectorAll(".firm-status-rules li")).toHaveLength(area.rulesOnly.length);
      expect(card.querySelectorAll(".firm-status-planned li")).toHaveLength((area.planned ?? []).length);
      expect(card.querySelector(".firm-coverage-law").textContent).toBe(area.law);
    }
  });

  it("lists what is not covered, sole traders' income tax first", () => {
    draw();
    const items = [...section("notCovered").querySelectorAll(".firm-method-not-yet li")].map((item) => item.textContent);
    expect(items).toEqual(NOT_YET);
    expect(items[0]).toMatch(/^Income tax and Class 4 National Insurance on the profits of sole traders and partnerships/);
    expect(text("notCovered")).toContain("every figure is static");
    const limits = [...section("notCovered").querySelectorAll(".firm-method-limits li")].map((item) => item.textContent);
    expect(limits).toHaveLength(5);
    expect(limits[0]).toContain("55.4p and 56.7p");
    expect(limits.join(" ")).toMatch(/Wales.*2026-27.*same size.*ERIS.*supplement/);
  });

  it("names the model version: the draft pull requests, the commit, and that it is not released", () => {
    draw();
    const links = within(section("version")).getAllByRole("link").filter((link) => link.getAttribute("target") === "_blank");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(PULL_REQUESTS.map(({ number }) => `https://github.com/PolicyEngine/policyengine-uk/pull/${number}`));
    expect(links.every((link) => link.getAttribute("target") === "_blank")).toBe(true);
    expect(section("version").querySelector("code").textContent).toBe(RULES_COMMIT);
    expect(text("version")).toContain("This page is a local prototype, not released.");
  });

  it("speaks of current law only: no policies, and true minus signs", () => {
    draw();
    const page = screen.getByTestId("firm-methodology").textContent;
    expect(page).not.toMatch(/\bpolic(y|ies)\b/i);
    expect(page).not.toMatch(/\s-\s|-£/);
  });
});
