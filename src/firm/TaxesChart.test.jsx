import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import TaxesChart, { ownFigures, sweepXAxis, taxRows, taxesInUse, taxesSentence, totalName } from "./TaxesChart";
import builder from "./fixtures/calculate-builder.json";
import cafeRv from "./fixtures/calculate-cafe-rv.json";
import techPaybill from "./fixtures/calculate-tech-paybill.json";

afterEach(cleanup);

describe("the taxes card's rows", () => {
  it("stack the taxes to their total, with VAT or without", () => {
    for (const result of [builder, cafeRv, techPaybill]) {
      for (const row of taxRows(result.sweep)) {
        const borne = row.corporation_tax + row.employer_ni + row.apprenticeship_levy + row.business_rates + row.other;
        expect(borne).toBeCloseTo(row.total, 1);
      }
      for (const row of taxRows(result.sweep, true)) {
        const all = row.corporation_tax + row.employer_ni + row.apprenticeship_levy + row.business_rates + row.other + row.vat;
        expect(all).toBeCloseTo(row.total, 1);
      }
    }
  });

  it("knows which taxes the firm pays across the sweep", () => {
    expect([...taxesInUse(builder.sweep)]).toEqual(["corporation_tax", "employer_ni", "business_rates", "vat"]);
    expect(taxesInUse(cafeRv.sweep).has("business_rates")).toBe(true);
    // Payable credits count, below zero
    expect(taxesInUse(techPaybill.sweep).has("other")).toBe(true);
  });

  it("takes your own figures from the result, not the sweep's points", () => {
    const own = ownFigures(builder);
    expect(own.borne).toBe(builder.totals.borne.baseline);
    expect(own.all).toBe(builder.totals.all.baseline);
    expect(own.corporation_tax).toBe(builder.taxes.find((tax) => tax.id === "corporation_tax").baseline);
    expect(ownFigures({ ...builder, inputs: { ...builder.inputs, profit: 1 } })).toBeNull();
  });
});

describe("the sweep's x axis", () => {
  it("runs from £0 to the last point, or from a loss below £0 with £0 among its ticks", () => {
    expect(sweepXAxis([0, 250000, 500000])).toEqual({ domain: [0, 500000], ticks: [0, 100000, 200000, 300000, 400000, 500000] });
    const loss = sweepXAxis([-250000, 0, 500000]);
    expect(loss.domain).toEqual([-250000, 500000]);
    expect(loss.ticks).toContain(0);
    expect(loss.ticks[0]).toBeGreaterThanOrEqual(-250000);
    expect(loss.ticks[loss.ticks.length - 1]).toBeLessThanOrEqual(500000);
  });
});

describe("the taxes card's words", () => {
  it("says what the firm pays", () => {
    expect(taxesSentence({ by: "profit", you: 180000, amount: 91575 })).toBe("At your £180,000 profit, your firm pays about £91,575 a year in taxes.");
    expect(taxesSentence({ by: "paybill", you: 1600000, amount: 451970, vatShown: true })).toBe(
      "At your £1,600,000 paybill, your firm pays about £451,970 a year in taxes and net VAT.",
    );
    expect(taxesSentence({ by: "rateable_value", you: 18000, amount: 0 })).toBe("At your £18,000 rateable value, your firm is liable for none of the taxes the calculator covers.");
    expect(taxesSentence({ by: "profit", you: -150000, amount: 192570 })).toBe("At your £150,000 loss, your firm pays about £192,570 a year in taxes.");
    expect(totalName(true)).toBe("Taxes and net VAT");
    expect(totalName(false)).toBe("Taxes excluding VAT");
  });
});

describe("the taxes card on its own", () => {
  it("draws the taxes other than VAT, no Options, and a hover box", () => {
    const { container } = render(<TaxesChart result={builder} yearLabel="2027-28" />);
    const svg = container.querySelector("svg.earnings-svg");
    // VAT is off at first: the layers are the taxes other than VAT
    expect([...svg.querySelectorAll(".earnings-layer")].map((layer) => layer.getAttribute("data-layer"))).toEqual([
      "corporation_tax",
      "employer_ni",
      "business_rates",
    ]);
    expect(container.querySelector(".control-bar-button")).toBeNull();
    const area = svg.querySelector(".earnings-hover-area");
    area.getBoundingClientRect = () => ({ left: 0, top: 0, width: 500, height: 340 });
    fireEvent.mouseMove(area, { clientX: 200, clientY: 100 });
    expect(svg.querySelector(".earnings-hover")).not.toBeNull();
    expect(container.querySelector(".earnings-tooltip").textContent).toContain("Taxes excluding VAT");
  });
});
