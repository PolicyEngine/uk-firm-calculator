import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import FirmRulesView, { FIRM_RULES_CONTENTS, FIRM_RULES_SECTIONS, RULE_LIMITS } from "./FirmRulesView";
import { STATUS } from "./firmMethodParts";
import { COVERAGE, NOT_YET, PULL_REQUESTS, RULES_BRANCH, RULES_COMMIT, RULES_MERGED, RULES_TESTS, RULES_TOTAL, SIDE_PULL_REQUESTS } from "./rulesCoverage";
import meta from "./fixtures/meta.json";

beforeEach(() => window.history.replaceState(null, "", "/?tab=rules"));
afterEach(cleanup);

const draw = () => render(<FirmRulesView meta={meta} />);
const section = (key) => document.getElementById(FIRM_RULES_SECTIONS[key]);
const text = (key) => section(key).textContent;

describe("the Firm rules tab", () => {
  it("lists its sections beside them, each section in the page", () => {
    draw();
    const nav = screen.getByRole("navigation", { name: "Firm rules contents" });
    expect(FIRM_RULES_CONTENTS.map(({ title }) => title)).toEqual([
      "At a glance",
      "How the rules are built",
      "What the rules cover",
      "The rules in 2027-28",
      "Known limits",
      "Model version",
    ]);
    for (const { id, title } of FIRM_RULES_CONTENTS) {
      expect(within(nav).getByRole("link", { name: title }).getAttribute("href")).toBe(`#${id}`);
      expect(document.getElementById(id)?.tagName).toBe("SECTION");
      expect(screen.getByRole("heading", { level: 2, name: title })).toBeTruthy();
    }
  });

  it("sums up the rules engine in a card of facts", () => {
    draw();
    const facts = [...section("overview").querySelectorAll(".method-fact")].map((fact) => [fact.querySelector("dt").textContent, fact.querySelector("dd").textContent]);
    expect(facts.map(([term]) => term)).toEqual(["Model", "Rules", "Inputs", "Law", "Tests", "Status"]);
    expect(Object.fromEntries(facts).Rules).toBe("177 firm rules across 12 areas");
    expect(Object.fromEntries(facts).Inputs).toBe("244 facts about a firm that the rules read");
    expect(Object.fromEntries(facts).Tests).toBe(`${RULES_TESTS.yamlCases} cases worked from the law, and ${RULES_TESTS.pythonTests} further checks`);
  });

  it("explains how the rules are built in four steps, with parameters and tests in folded topics", () => {
    draw();
    const steps = [...section("how").querySelectorAll(".firm-method-steps li")].map((step) => step.querySelector(".firm-method-step-title").textContent);
    expect(steps).toEqual(["1 A firm", "2 Inputs", "3 Rules", "4 Parameters"]);
    const topics = [...section("how").querySelectorAll(".disclosure-title")].map((title) => title.textContent);
    expect(topics).toEqual(["Parameters and the law", "Tests"]);
    expect(text("how")).toContain(`${RULES_TESTS.yamlCases} worked cases in ${RULES_TESTS.yamlFiles} files`);
    expect(text("how")).toContain(`${RULES_TESTS.pythonTests} checks in ${RULES_TESTS.pythonFiles} files`);
    expect(text("how")).toContain("pull request 3083, not counted here");
  });

  it("quotes the 2027-28 rules from the model's current law", () => {
    draw();
    const rules = text("rates");
    for (const line of [
      "19% on profits up to £50,000",
      "25% above £250,000",
      "Marginal relief between the two: 3/200 of the gap to £250,000",
      "15% on each employee's pay above £5,000 a year (£96 a week)",
      "Employment Allowance £10,500 a year",
      "None for a company whose only paid employee is a director",
      "0.5% of the paybill, less a £15,000 allowance",
      "So it is paid only on a paybill above £3m",
      "20% standard, 5% reduced, 0% zero-rated",
      "Registration above £90,000 of taxable turnover",
      "Small business multiplier 44.7p, below £51,000 of rateable value",
      "Standard multiplier 49.7p",
      "High-value multiplier 52.5p, from £500,000 of rateable value",
      "Small business rate relief: in full up to £12,000, tapering to nothing at £15,000",
      "Retail, hospitality and leisure multipliers 39.5p (small) and 44.5p (standard)",
      "Transitional Relief Supplement 1p for property held before the April 2026 revaluation (Business Rates Information Letter 8/2026)",
      "For these properties, small business rate relief from April 2027: in full up to £18,000, tapering to nothing at £21,000 (Business Rates Information Letter 8/2026)",
    ]) {
      expect(rules).toContain(line);
    }
  });

  it("shows what the rules engine covers, an area a card, with its rules, status and law", () => {
    draw();
    expect(text("coverage")).toContain("The calculator's form asks for what 7 of the 12 areas need, one of them in part; the rest are in the rules only.");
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

  it("counts the rules of each area so that, with the four firm totals, they make the whole", () => {
    expect(COVERAGE.reduce((sum, area) => sum + area.rules, 0)).toBe(RULES_TOTAL - 4);
    expect(new Set(COVERAGE.map((area) => area.id)).size).toBe(COVERAGE.length);
  });

  it("lists what the rules do not cover yet, and where they depart from the law", () => {
    draw();
    const items = [...section("limits").querySelectorAll(".firm-method-not-yet li")].map((item) => item.textContent);
    expect(items).toEqual(NOT_YET);
    expect(items[0]).toMatch(/^The Pillar 2 multinational top-up tax/);
    expect(items.join(" ")).not.toMatch(/sole traders|fuel duty|bank levy|Stamp Duty Land Tax on business property|air passenger|diverted profits|alcohol|tobacco|3134/i);
    const limits = [...section("limits").querySelectorAll(".firm-method-limits li")].map((item) => item.textContent);
    expect(limits).toHaveLength(RULE_LIMITS.length);
    expect(limits.join(" ")).not.toContain("55.4p and 56.7p");
    expect(limits[0]).toMatch(/^Wales in 2027-28/);
    expect(limits.join(" ")).toMatch(/Wales.*2026-27.*ERIS.*supplement/);
  });

  it("names the model version: the draft pull requests, those beside them, the commit and what is merged into it, that the calculator runs it, and that it is not released", () => {
    draw();
    const links = within(section("version")).getAllByRole("link").filter((link) => link.getAttribute("target") === "_blank");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([...PULL_REQUESTS, ...SIDE_PULL_REQUESTS].map(({ number }) => `https://github.com/PolicyEngine/policyengine-uk/pull/${number}`));
    expect(section("version").querySelectorAll(".firm-rules-side-prs li")).toHaveLength(SIDE_PULL_REQUESTS.length);
    expect([...section("version").querySelectorAll("code")].map((code) => code.textContent)).toEqual([RULES_COMMIT, RULES_BRANCH, RULES_MERGED.head]);
    expect(text("version")).toContain("with pull request 3134 merged in");
    expect(PULL_REQUESTS.map(({ number }) => number)).toContain(3134);
    expect(SIDE_PULL_REQUESTS.map(({ number }) => number)).not.toContain(3134);
    expect(text("version")).toContain("The calculator runs the same rules");
    expect(text("version")).not.toMatch(/earlier branch|firm-creative-reliefs/);
    expect(text("version")).toContain("This page is a prototype, not released.");
  });

  it("speaks of current law only: no policies, and true minus signs", () => {
    draw();
    const page = screen.getByTestId("firm-rules").textContent;
    expect(page).not.toMatch(/\bpolic(y|ies)\b/i);
    expect(page).not.toMatch(/\s-\s|-£/);
  });
});
