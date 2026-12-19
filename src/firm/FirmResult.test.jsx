// The firm's result under current law: the household calculator's result
// card (tiles, the bars that add up the taxes, About this result) and its
// states, from the service's fixtures. Expected figures are worked out
// from the fixtures where they can be.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { reducedMotion } from "../test/householdResultFixture";
import FirmResult, {
  OTHER_COSTS_TITLE,
  OWNER_TAX_NOTE,
  PARTNERSHIP_NOTE,
  PENSION_NOTE,
  PROCESSING_TITLE,
  SHARE_NOTE,
  SINGLE_DIRECTOR_PENSION_NOTE,
  STALE_RUNNING_TEXT,
  STALE_TEXT,
  borneParts,
  otherCosts,
} from "./FirmResult";
import { money, pct } from "./firmData";
import builder from "./fixtures/calculate-builder.json";
import cafe from "./fixtures/calculate-cafe-rv.json";
import tech from "./fixtures/calculate-tech-paybill.json";
import soleTrader from "./fixtures/calculate-sole-trader.json";
import defaults from "./fixtures/calculate-default.json";

beforeEach(() => {
  vi.stubGlobal("matchMedia", reducedMotion);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const DESCRIPTION = "Builder with 15 staff: what the firm pays in tax in 2027-28, tax by tax.";
const show = (result, props = {}) =>
  render(<FirmResult result={result} status="done" yearLabel="2027-28" description={DESCRIPTION} {...props} />);
const card = () => screen.getByTestId("result-card");
const tile = (id) => {
  const node = card().querySelector(`[data-tile="${id}"]`);
  const text = (part) => node.querySelector(`.forecast-tile-${part}`).textContent;
  return { name: text("name"), value: text("value"), caption: text("sub"), line: text("meaning"), node };
};
const bars = () =>
  [...card().querySelectorAll(".waterfall-row")].map((row) => [row.querySelector(".waterfall-name").textContent, row.querySelector(".waterfall-value").textContent]);
const number = (text) => Number(text.replace("−", "-").replace(/[£,+]/g, ""));
const openAbout = () => {
  fireEvent.click(within(card()).getByRole("button", { name: "About this result" }));
  return card().querySelector(".result-about");
};

describe("the firm's result", () => {
  it("heads the result with the year and the description", () => {
    show(builder);
    expect(screen.getByRole("heading", { name: /Your result, 2027-28/ })).toBeTruthy();
    expect(screen.getByText(DESCRIPTION)).toBeTruthy();
  });

  it("says nothing of policies, reforms or changes: current law only", () => {
    for (const fixture of [builder, cafe, tech, soleTrader, defaults]) {
      show(fixture);
      expect(screen.getByTestId("firm-result").textContent).not.toMatch(/\bpolic(y|ies)\b|reform|with the|change in|current law/i);
      cleanup();
    }
  });

  it("shows the taxes the firm is liable for, in a neutral tone, naming the largest", () => {
    show(builder);
    const borne = tile("borne");
    expect(borne.name).toBe("Taxes your firm is liable for");
    expect(borne.value).toBe(money(builder.totals.borne.baseline));
    expect(borne.caption).toBe("a year, excluding VAT");
    expect(borne.line).toBe("Largest: Employer NI £68,250");
    expect(card().className).toBe("card result-card");
  });

  it("gives the taxes as a share of profit, saying what is in them in the tooltip", () => {
    show(builder);
    expect(tile("share").value).toBe(pct(builder.totals.borne.baseline / builder.inputs.profit));
    expect(tile("share").line).toBe(`Profit ${money(builder.inputs.profit)} a year`);
    fireEvent.focus(within(tile("share").node).getByRole("button", { name: "About Share of your profit" }));
    expect(screen.getByRole("tooltip").textContent).toBe(SHARE_NOTE);
  });

  it("keeps each tile's footnote to one short line", () => {
    for (const fixture of [builder, cafe, tech, soleTrader, defaults]) {
      show(fixture);
      for (const id of ["borne", "share", "marginal", "vat"]) expect(tile(id).line.length).toBeLessThanOrEqual(60);
      cleanup();
    }
  });

  it("says the firm makes no profit instead of a share", () => {
    show(tech);
    expect(tile("share").value).toBe("Not shown");
    expect(tile("share").caption).toBe("the firm makes no profit");
    expect(tile("share").node.querySelector(".forecast-tile-value").classList.contains("is-text")).toBe(true);
  });

  it("gives the marginal tax rate on more of the swept amount", () => {
    show(builder);
    expect(tile("marginal").name).toBe("Marginal tax rate");
    expect(tile("marginal").value).toBe("26.5%");
    expect(tile("marginal").caption).toBe("of your next £1,000 of profit goes in tax");
    expect(tile("marginal").line).toBe("At £180,000 profit, all corporation tax");
    cleanup();
    show(tech);
    expect(tile("marginal").value).toBe("15%");
    expect(tile("marginal").caption).toBe("of your next £1,000 of pay goes in tax");
    cleanup();
    // Rateable value: business rates on £100 more, in pounds
    show(cafe);
    expect(tile("marginal").value).toBe(money(cafe.sweep.baseline.you_marginal_rate.borne * 100));
    expect(tile("marginal").caption).toBe("more tax a year on £100 more rateable value");
  });

  it("shows the VAT paid over apart, or that the firm is not registered", () => {
    show(builder);
    expect(tile("vat").value).toBe(money(builder.totals.vat.baseline));
    expect(tile("vat").caption).toBe("a year, collected from customers");
    cleanup();
    show(soleTrader);
    expect(tile("vat").value).toBe("Not registered for VAT");
  });
});

describe("the full breakdown", () => {
  it("folds the tax table into the foot of the card, closed at first", () => {
    show(builder);
    const button = within(card()).getByRole("button", { name: "Full breakdown" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByTestId("firm-taxes")).toBeNull();
    fireEvent.click(button);
    const table = within(screen.getByTestId("firm-taxes")).getByRole("table");
    expect(within(table).getByRole("rowheader", { name: "All taxes it pays" })).toBeTruthy();
    // The table's sentence, download (CSV) and notes come with it; no second "How your taxes add up" title
    expect(within(screen.getByTestId("firm-taxes")).getByRole("button", { name: /Download table/ })).toBeTruthy();
    expect(screen.getAllByRole("heading", { name: "How your taxes add up" })).toHaveLength(1);
  });
});

describe("how the taxes add up", () => {
  it("has a bar for each tax the firm pays, then the total, and VAT as a line apart", () => {
    show(builder);
    expect(screen.getByRole("heading", { level: 3, name: "How your taxes add up" })).toBeTruthy();
    const tax = (id) => builder.taxes.find((row) => row.id === id).baseline;
    expect(bars()).toEqual([
      ["Corporation tax", money(tax("corporation_tax"))],
      ["Employer National Insurance", money(tax("employer_ni"))],
      ["Business rates", money(tax("business_rates"))],
      ["Taxes the firm is liable for, excluding VAT", money(builder.totals.borne.baseline)],
    ]);
    expect(card().querySelector(".waterfall-axis-tick").textContent).toBe("£0");
    expect(screen.getByTestId("vat-line").textContent).toBe("Plus VAT paid over £220,000 (collected from customers).");
  });

  it("steps back for a credit, and the rounded bars add up to the rounded total", () => {
    show(tech);
    const rows = bars();
    expect(rows).toContainEqual(["Other taxes and levies", "−£48,600"]);
    const values = rows.map(([, value]) => number(value));
    expect(values.slice(0, -1).reduce((sum, value) => sum + value, 0)).toBe(values[values.length - 1]);
    expect(values[values.length - 1]).toBe(Math.round(tech.totals.borne.baseline));
  });

  it("rounds pennies so the bars still add up", () => {
    const tax = (id, baseline) => ({ id, label: id, kind: "borne", baseline, children: [] });
    const result = {
      taxes: [tax("corporation_tax", 100.4), tax("employer_ni", 200.4), tax("business_rates", 300.4)],
      totals: { borne: { baseline: 601.2 } },
    };
    const parts = borneParts(result);
    expect(parts.total).toBe(601);
    expect(parts.rows.reduce((sum, row) => sum + row.rounded, 0)).toBe(601);
  });

  it("says in words when the firm is liable for none of the taxes", () => {
    show(soleTrader);
    expect(bars()).toEqual([["Taxes the firm is liable for, excluding VAT", "£0"]]);
    expect(card().querySelector(".waterfall-no-change").textContent).toBe(
      "Your firm is liable for none of the taxes here in 2027-28: its owners pay income tax and National Insurance on its profit instead (an illustrative figure is shown apart, not in the firm's total).",
    );
    expect(tile("borne").line).toBe("Its owners pay income tax instead (shown apart)");
  });
});

describe("About this result", () => {
  it("says what is counted, where the figures come from, and its caveats", () => {
    show(builder);
    const about = openAbout();
    expect(about.textContent).toContain("VAT is collected from customers");
    expect(about.textContent).toContain("PolicyEngine UK's draft firm rules, under current law for 2027-28");
    expect(about.textContent).toContain("Sole traders and partnerships pay income tax and National Insurance on their profit");
    expect(about.textContent).toContain("Not covered, since the form does not ask for what they depend on: taxes the firm pays through the prices of what it buys");
    expect(about.textContent).not.toMatch(/\bpolic(y|ies)\b/i);
  });

  it("warns that a sole trader's income tax is left out of the taxes", () => {
    show(soleTrader);
    expect(openAbout().textContent).toContain("Your firm is a sole trader: its owners pay income tax and National Insurance on its profit, not corporation tax. The taxes here leave it out");
  });
});

describe("other costs set by law", () => {
  const costs = () => screen.getByTestId("firm-other-costs");
  const rows = () => [...costs().querySelectorAll(".result-foot-item")].map((row) => [row.dataset.cost, row.querySelector("dd").textContent]);
  const pension = (result) => Math.round(result.other_costs.find((cost) => cost.id === "pension").baseline);

  it("shows a company's minimum pension contribution apart from the taxes, not in their total", () => {
    show(builder);
    expect(costs().querySelector(".info-heading").textContent).toBe(OTHER_COSTS_TITLE);
    expect(pension(builder)).toBeGreaterThan(0);
    expect(rows()).toEqual([["pension", `${money(pension(builder))} a year`]]);
    expect(costs().textContent).toContain(PENSION_NOTE);
    // The taxes' total is the model's firm_tax less VAT, the pension not in it
    expect(tile("borne").value).toBe(money(builder.totals.borne.baseline));
    expect(builder.totals.borne.baseline + builder.totals.vat.baseline).toBeCloseTo(builder.totals.all.baseline, 2);
  });

  it("shows a sole trader's owners' tax as illustrative, outside the firm's total", () => {
    show(soleTrader);
    const owners = Math.round(soleTrader.other_costs.find((cost) => cost.id === "owner_tax").baseline);
    expect(owners).toBeGreaterThan(0);
    expect(rows()).toEqual([["owner_tax", `${money(owners)} a year`]]);
    expect(costs().textContent).toContain(OWNER_TAX_NOTE);
    expect(soleTrader.totals.all.baseline).toBe(0);
  });

  it("leaves out the pension for a single-director company, and says why", () => {
    const excluded = builder.other_costs.map((cost) => (cost.id === "pension" ? { ...cost, baseline: 0, reform: 0, excluded: "single_director" } : cost));
    expect(otherCosts({ ...builder, other_costs: excluded })).toEqual({ rows: [], notes: [SINGLE_DIRECTOR_PENSION_NOTE] });
    expect(otherCosts({ ...builder, inputs: { ...builder.inputs, single_director: true } })).toEqual({ rows: [], notes: [SINGLE_DIRECTOR_PENSION_NOTE] });
  });

  it("says a partnership's owners' figure is an upper bound", () => {
    const partnership = { ...soleTrader, inputs: { ...soleTrader.inputs, legal_form: "PARTNERSHIP" } };
    expect(otherCosts(partnership).notes).toEqual([OWNER_TAX_NOTE, PARTNERSHIP_NOTE]);
  });

  it("for another unincorporated firm, shows no owners' figure and does not promise one", () => {
    const other = { ...soleTrader, inputs: { ...soleTrader.inputs, legal_form: "OTHER" } };
    expect(otherCosts(other)).toBeNull();
    show(other);
    expect(screen.queryByTestId("firm-other-costs")).toBeNull();
    expect(card().querySelector(".waterfall-no-change").textContent).toBe(
      "Your firm is liable for none of the taxes here in 2027-28: its owners pay income tax on its profit instead, which the calculator does not cover.",
    );
    expect(tile("borne").line).toBe("Its owners pay income tax instead (not covered)");
    const about = openAbout().textContent;
    expect(about).toContain("The taxes here leave it out, and the calculator does not cover it.");
    expect(about).not.toContain("Other costs set by law");
  });

  it("shows nothing for a company with no staff and no answer from the service", () => {
    expect(otherCosts({ inputs: { legal_form: "COMPANY", employees: 0 } })).toBeNull();
  });
});

describe("the result's states", () => {
  it("shows nothing before Calculate", () => {
    const { container } = render(<FirmResult result={null} status="idle" />);
    expect(container.innerHTML).toBe("");
  });

  it("shows the processing panel while it calculates", async () => {
    render(<FirmResult result={null} status="loading" />);
    expect(screen.getByTestId("firm-result").getAttribute("aria-busy")).toBe("true");
    expect(await screen.findByText(PROCESSING_TITLE)).toBeTruthy();
  });

  it("says what went wrong", () => {
    render(<FirmResult result={null} status="error" error={new Error("The calculator service answered 500")} />);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("Results are not available here.");
    expect(alert.textContent).toContain("The calculator service answered 500");
  });

  it("says the answers have changed in place of a result that no longer fits them", () => {
    const { rerender } = show(builder, { stale: true });
    expect(screen.getByRole("status").textContent).toBe(STALE_TEXT);
    expect(screen.queryByTestId("result-card")).toBeNull();
    rerender(<FirmResult result={builder} status="loading" stale />);
    expect(screen.getByRole("status").textContent).toBe(STALE_RUNNING_TEXT);
  });
});
