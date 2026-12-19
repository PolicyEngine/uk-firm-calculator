// The firm's taxes table under current law: the household calculator's
// "Your income, taxes and benefits" card (ProgrammeTable) with one amounts
// column, from the service's fixtures.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { reducedMotion } from "../test/householdResultFixture";
import TaxTable, { INCOME_TAX_NOTE, NOT_REGISTERED } from "./TaxTable";
import { money } from "./firmData";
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

const show = (result = builder) => render(<TaxTable result={result} yearLabel="2027-28" />);
const table = () => screen.getByRole("table");
const rowOf = (name) => within(table()).getByRole("rowheader", { name }).closest("tr");
const cells = (row) => [...row.querySelectorAll("td")].map((cell) => cell.textContent);
const amount = (name) => Number(cells(rowOf(name))[0].replace("−", "-").replace(/[£,]/g, ""));
const names = () => [...table().querySelectorAll("tbody th")].map((cell) => cell.textContent);
const open = (name) => fireEvent.click(within(table()).getByRole("button", { name }));

describe("the firm's taxes", () => {
  it("titles the card with the year and says in one line what the firm pays", () => {
    show();
    expect(screen.getByRole("heading", { level: 3, name: "Your taxes, 2027-28" })).toBeTruthy();
    expect(screen.getByText(/^Your firm is liable for/).textContent).toBe(
      `Your firm is liable for ${money(builder.totals.borne.baseline)} a year in taxes other than VAT, most of it Employer National Insurance (£68,250); it also pays over £220,000 of VAT collected from customers. +2 with nothing to pay`,
    );
  });

  it("has one amounts column for the year, and no policy wording", () => {
    show();
    expect([...table().querySelectorAll("thead th")].map((cell) => cell.textContent)).toEqual(["Item", "2027-28"]);
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getByTestId("firm-taxes").textContent).not.toMatch(/\bpolic(y|ies)\b|reform|current law|change/i);
  });

  it("lists each tax the firm pays, then VAT apart, then all taxes it pays", () => {
    show();
    expect(names()).toEqual([
      "Taxes the firm is liable for, excluding VAT",
      "Corporation tax",
      "Employer National Insurance",
      "Business rates",
      "Collected from customers",
      "VAT",
      "All taxes it pays",
    ]);
  });

  it("opens a tax to its parts: credits with a minus, taxable profits and 'of which' rows plain", () => {
    show();
    expect(within(table()).queryByRole("rowheader", { name: "Employment Allowance" })).toBeNull();
    open("Employer National Insurance");
    expect(within(table()).getByRole("button", { name: "Employer National Insurance" }).getAttribute("aria-expanded")).toBe("true");
    expect(cells(rowOf("Class 1 before the Employment Allowance"))).toEqual(["£78,750"]);
    expect(cells(rowOf("Employment Allowance"))).toEqual(["−£10,500"]);
    open("Corporation tax");
    expect(cells(rowOf("Corporation tax after marginal relief"))).toEqual(["£12,150"]);
    const base = rowOf("Taxable total profits");
    expect(cells(base)).toEqual(["£60,000"]);
    expect(base.querySelector("td").classList.contains("is-none")).toBe(true);
    expect(cells(rowOf("Of which marginal relief taken off"))).toEqual(["£2,850"]);
    // A part that is £0 is left out
    expect(within(table()).queryByRole("rowheader", { name: "R&D expenditure credit" })).toBeNull();
  });

  it("folds the taxes with nothing to pay into one note", () => {
    show();
    expect(within(table()).queryByRole("rowheader", { name: "Apprenticeship Levy" })).toBeNull();
    expect(within(table()).queryByRole("rowheader", { name: "Other taxes and levies" })).toBeNull();
    expect(screen.getByTestId("nothing-to-pay").textContent).toBe("+2 with nothing to pay");
    cleanup();
    // The cafe's business rates are fully relieved
    show(cafe);
    expect(screen.getByTestId("nothing-to-pay").textContent).toBe("+3 with nothing to pay");
  });

  it("keeps VAT out of the taxes the firm is liable for, and adds the two up to all taxes it pays", () => {
    for (const fixture of [builder, cafe, tech, defaults]) {
      show(fixture);
      const { totals } = fixture;
      expect(amount("Taxes the firm is liable for, excluding VAT")).toBe(Math.round(totals.borne.baseline));
      expect(amount("Collected from customers")).toBe(Math.round(totals.vat.baseline));
      expect(amount("All taxes it pays")).toBe(amount("Taxes the firm is liable for, excluding VAT") + amount("Collected from customers"));
      expect(amount("All taxes it pays")).toBe(Math.round(totals.all.baseline));
      // The taxes shown add up to the firm's total
      const taxes = fixture.taxes.filter((tax) => tax.kind === "borne" && Math.round(tax.baseline) !== 0).map((tax) => amount(tax.label));
      expect(taxes.reduce((sum, value) => sum + value, 0)).toBe(amount("Taxes the firm is liable for, excluding VAT"));
      cleanup();
    }
  });

  it("shows a payable credit as a negative amount", () => {
    show(tech);
    expect(cells(rowOf("Other taxes and levies"))).toEqual(["−£48,600"]);
  });

  it("says a sole trader pays income tax instead, and when the firm is not registered for VAT", () => {
    show(soleTrader);
    expect(cells(rowOf("Corporation tax"))).toEqual([INCOME_TAX_NOTE]);
    expect(cells(rowOf("VAT"))).toEqual([NOT_REGISTERED]);
    expect(screen.getByTestId("nothing-to-pay").textContent).toBe("+4 with nothing to pay");
    expect(screen.getByText(/^Your firm is liable for/).textContent).toMatch(
      /^Your firm is liable for none of the taxes here: its owners pay income tax and National Insurance on its profit instead \(shown apart, as an illustration\); it is not registered for VAT\./,
    );
    expect(cells(rowOf("All taxes it pays"))).toEqual([money(0)]);
  });

  it("does not promise an owners' figure for another unincorporated firm", () => {
    show({ ...soleTrader, inputs: { ...soleTrader.inputs, legal_form: "OTHER" } });
    expect(screen.getByText(/^Your firm is liable for/).textContent).toMatch(
      /^Your firm is liable for none of the taxes here: its owners pay income tax on its profit instead, which the calculator does not cover; it is not registered for VAT\./,
    );
  });
});
