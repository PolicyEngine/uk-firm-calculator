import { cleanup, render } from "@testing-library/react";
import { cloneElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import FirmMarginalRateChart, { describeTaxParts, rateAtYou, rateMoney, rateParts, rateSentence, stepIndex } from "./FirmMarginalRateChart";
import { BORNE_IDS, pct } from "./firmData";
import builder from "./fixtures/calculate-builder.json";
import cafeRv from "./fixtures/calculate-cafe-rv.json";
import techPaybill from "./fixtures/calculate-tech-paybill.json";
import soleTrader from "./fixtures/calculate-sole-trader.json";
import defaultFirm from "./fixtures/calculate-default.json";

// happy-dom lays nothing out, so a ResponsiveContainer measures 0 wide and
// draws nothing: here it hands the chart a fixed size instead
vi.mock("recharts", async (original) => ({
  ...(await original()),
  ResponsiveContainer: ({ children }) => cloneElement(children, { width: 600, height: 400 }),
}));

afterEach(cleanup);

const borneSum = (row) => BORNE_IDS.reduce((sum, id) => sum + row[id], 0);

describe("the marginal rate's parts", () => {
  it.each([
    ["builder", builder],
    ["cafe across rateable value", cafeRv],
    ["tech start-up across paybill", techPaybill],
    ["sole trader", soleTrader],
    ["default firm", defaultFirm],
  ])("add up to the service's own rate at every point of the %s sweep", (_, result) => {
    for (const side of [result.sweep.baseline]) {
      const rows = rateParts(side);
      expect(rows).toHaveLength(side.x.length);
      rows.forEach((row, i) => {
        expect(borneSum(row)).toBeCloseTo(side.borne_marginal_rate[i], 9);
        expect(borneSum(row) + row.vat).toBeCloseTo(side.all_marginal_rate[i], 9);
      });
    }
  });

  it("puts profit's rate on corporation tax and rateable value's on business rates", () => {
    const profit = rateParts(builder.sweep.baseline);
    const i = profit.findIndex((row) => row.x >= 180000) - 1;
    expect(profit[i].corporation_tax).toBeCloseTo(profit[i].borne, 6);
    const pay = rateParts(techPaybill.sweep.baseline);
    expect(pay[20].employer_ni).toBeCloseTo(pay[20].borne, 6);
    const rv = rateParts(cafeRv.sweep.baseline);
    const j = rv.findIndex((row) => row.borne > 0.3 && row.borne < 0.5);
    expect(rv[j].business_rates).toBeCloseTo(rv[j].borne, 6);
  });

  it("borrows the nearest step's shares where the differences explain nothing", () => {
    const side = {
      x: [0, 1, 2, 3],
      corporation_tax: [0, 0, 1, 2],
      employer_ni: [0, 0, 0, 0],
      apprenticeship_levy: [0, 0, 0, 0],
      business_rates: [0, 0, 0, 0],
      other: [0, 0, 0, 0],
      borne_marginal_rate: [0.5, 1, 1, 1],
      all_marginal_rate: [0.5, 1, 1, 1],
    };
    const rows = rateParts(side);
    expect(rows[0].corporation_tax).toBeCloseTo(0.5, 9);
    expect(rows[3].corporation_tax).toBeCloseTo(1, 9);
  });

  it("keeps nearly cancelling differences as they are, the rest on the largest", () => {
    const side = {
      x: [0, 1],
      corporation_tax: [0, 0.5],
      employer_ni: [0, -0.49],
      apprenticeship_levy: [0, 0],
      business_rates: [0, 0],
      other: [0, 0],
      borne_marginal_rate: [0.3, 0.3],
      all_marginal_rate: [0.3, 0.3],
    };
    const [row] = rateParts(side);
    expect(row.employer_ni).toBeCloseTo(-0.49, 9);
    expect(row.corporation_tax).toBeCloseTo(0.79, 9);
    expect(borneSum(row)).toBeCloseTo(0.3, 9);
  });
});

describe("your own marginal rate", () => {
  it("is the service's own rate at your amount, by tax", () => {
    for (const result of [builder, cafeRv, techPaybill]) {
      const own = result.sweep.baseline.you_marginal_rate;
      const yours = rateAtYou(result.sweep, false);
      expect(yours.rate).toBeCloseTo(own.borne, 9);
      for (const [id, rate] of Object.entries(own.by_tax)) if (id !== "vat") expect(yours.parts[id]).toBeCloseTo(rate, 9);
      expect(yours.parts.vat).toBeCloseTo(own.all - own.borne, 9);
      expect(rateAtYou(result.sweep, true).rate).toBeCloseTo(own.all, 9);
    }
  });

  it("falls back to the sweep point at or below you without it, and is unknown outside the sweep", () => {
    const { you_marginal_rate: _, ...rest } = defaultFirm.sweep.baseline;
    const older = { ...defaultFirm.sweep, baseline: rest };
    const { x, borne_marginal_rate: rates } = rest;
    expect(rateAtYou(older, false).rate).toBeCloseTo(rates[x.findLastIndex((value) => value <= defaultFirm.sweep.you)], 6);
    expect(rateAtYou({ ...builder.sweep, you: 900000 }, false)).toBeNull();
  });
});

describe("the marginal rate's words", () => {
  it("says the rate as money per sweep", () => {
    expect(rateMoney("profit", 0.265)).toBe("of your next £1,000 of profit £265 goes in tax");
    expect(rateMoney("paybill", 0.15)).toBe("your next £1,000 of pay costs adds £150 in tax");
    expect(rateMoney("rateable_value", 0.395)).toBe("each extra £1,000 of rateable value adds £395 in tax");
    // A cliff past 200% is said over the service's own £100 step
    expect(rateMoney("rateable_value", 2.3832)).toBe("each extra £100 of rateable value adds £238 in tax");
    expect(rateMoney("profit", -0.1)).toBe("your next £1,000 of profit cuts your taxes by £100");
    expect(rateMoney("profit", 0)).toBe("none of your next £1,000 of profit goes in tax");
  });

  it("says the rate in one sentence", () => {
    expect(rateSentence({ by: "profit", you: 180000, rate: 0.265 })).toBe(
      "At £180,000 profit your marginal tax rate is 26.5%, so of your next £1,000 of profit £265 goes in tax.",
    );
    expect(rateSentence({ by: "profit", you: 180000, rate: null })).toBeNull();
  });

  it("finds the step that holds an amount, and names your parts", () => {
    expect(stepIndex([0, 10, 20], 15)).toBe(1);
    expect(stepIndex([0, 10, 20], 20)).toBe(2);
    expect(stepIndex([0, 10, 20], 99)).toBe(2);
    expect(describeTaxParts({ corporation_tax: 0.265, employer_ni: 0 })).toBe("corporation tax 26.5%");
  });
});

describe("the marginal rate card on its own", () => {
  it("draws the corporation tax layer and the You line", () => {
    const { container } = render(<FirmMarginalRateChart result={builder} yearLabel="2027-28" />);
    expect(container.querySelectorAll(".recharts-area").length).toBe(1);
    expect(container.textContent).toContain(`You: ${pct(builder.sweep.baseline.you_marginal_rate.borne)}`);
    // Without the shared key, a row legend of the parts and the total
    expect(container.querySelector(".earnings-legend-row").textContent).toContain("Total rate on taxes excluding VAT");
  });
});
