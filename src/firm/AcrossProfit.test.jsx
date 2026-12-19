import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { cloneElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AcrossProfit, { firmChips } from "./AcrossProfit";
import { chooseOption, optionsLabel } from "../components/household/acrossEarningsFixture";
import builder from "./fixtures/calculate-builder.json";
import cafeRv from "./fixtures/calculate-cafe-rv.json";
import techPaybill from "./fixtures/calculate-tech-paybill.json";
import soleTrader from "./fixtures/calculate-sole-trader.json";
import defaultFirm from "./fixtures/calculate-default.json";
import { money, pct } from "./firmData";

// Each fixture's own figures, so a regenerated fixture needs no new numbers
const borne = (result) => result.totals.borne.baseline;
const all = (result) => result.totals.all.baseline;
const yourRate = (result) => result.sweep.baseline.you_marginal_rate.borne;
const per = (rate, unit = 1000) => money(Math.round(rate * unit));

// happy-dom lays nothing out, so a ResponsiveContainer measures 0 wide and
// draws nothing: here it hands the chart a fixed size instead
vi.mock("recharts", async (original) => ({
  ...(await original()),
  ResponsiveContainer: ({ children }) => cloneElement(children, { width: 600, height: 400 }),
}));

afterEach(cleanup);

const show = (result = builder, props = {}) =>
  render(<AcrossProfit result={result} sweep={result.sweep.by} onSweepChange={() => {}} yearLabel="2027-28" inputs={result.inputs} {...props} />);
const cards = (container) => container.querySelectorAll(".single-year-chart-pair > .single-year-card");
const taxesCard = (container) => container.querySelector("[data-testid='firm-taxes-across']");
const rateCard = (container) => container.querySelector("[data-testid='firm-marginal-rate']");
const sentence = (card) => card.querySelector(".chart-description").textContent;
const chipsOf = (card) =>
  [...card.querySelectorAll(".single-year-legend .series-toggle-chip:not(.series-toggle-more)")].map((chip) => chip.textContent);
const radios = (scope) => {
  fireEvent.click(scope.querySelector(".control-bar-button"));
  const dialog = within(scope).getByRole("dialog");
  const names = within(dialog).getAllByRole("radio").map((radio) => radio.textContent);
  fireEvent.keyDown(dialog, { key: "Escape" });
  return names;
};

describe("Across profit", () => {
  it.each([
    ["profit", builder, "Across profit", "taxable trading profit"],
    ["paybill", techPaybill, "Across paybill", "paybill"],
    ["rateable value", cafeRv, "Across rateable value", "rateable value"],
  ])("titles the section for the input swept (%s)", (_, result, heading, vary) => {
    show(result);
    expect(screen.getByRole("heading", { name: heading })).toBeTruthy();
    expect(screen.getByText(`How your firm's taxes and its marginal tax rate vary with ${vary}.`)).toBeTruthy();
  });

  it.each([
    ["builder", builder, "profit"],
    ["café across rateable value", cafeRv, "rateable value"],
    ["tech start-up across paybill", techPaybill, "paybill"],
    ["sole trader", soleTrader, "profit"],
    ["default firm", defaultFirm, "profit"],
  ])("draws both cards for the %s, row by row as the household pair", (_, result, noun) => {
    const { container } = show(result);
    const [taxes, rate] = cards(container);
    expect(cards(container)).toHaveLength(2);
    expect(taxes.parentElement.classList.contains("charts-grid")).toBe(true);
    expect(within(taxes).getByRole("heading", { name: `Taxes across ${noun}, 2027-28` })).toBeTruthy();
    expect(within(rate).getByRole("heading", { name: `Marginal tax rate across ${noun}, 2027-28` })).toBeTruthy();
    for (const card of [taxes, rate]) {
      for (const row of ["chart-header", "chart-controls", "chart-plot", "chart-legend", "chart-logo", "chart-footer"]) {
        expect(card.querySelector(`:scope > .${row}`), row).not.toBeNull();
      }
      expect(within(card).getByText("About this chart")).toBeTruthy();
    }
    expect(taxes.querySelector(".earnings-total")).not.toBeNull();
    expect(rate.querySelector(".recharts-line")).not.toBeNull();
  });

  it("never speaks of policies", () => {
    for (const result of [builder, cafeRv, techPaybill, soleTrader, defaultFirm]) {
      const { container } = show(result);
      expect(container.textContent).not.toMatch(/polic|current law|Both|Change/i);
      cleanup();
    }
  });

  it("says what the firm pays at its own profit, the result's own total", () => {
    const { container } = show();
    expect(sentence(taxesCard(container))).toBe(`At your ${money(builder.sweep.you)} profit, your firm pays about ${money(borne(builder))} a year in taxes.`);
    expect(taxesCard(container).querySelector(".earnings-you text").textContent).toBe(`You: ${money(borne(builder))}`);
  });

  it("puts the You marker at the sweep's own amount on both cards", () => {
    const { container } = show();
    const svg = taxesCard(container).querySelector("svg.earnings-svg");
    const you = svg.querySelector(".earnings-you");
    expect(Number(you.getAttribute("data-you"))).toBe(builder.sweep.you);
    // The x axis's £0 and £500k ticks place the line: £180k is 36% across
    const tick = (label) => Number([...svg.querySelectorAll("text[text-anchor='middle']")].find((t) => t.textContent === label).getAttribute("x"));
    const youX = Number(you.querySelector("line").getAttribute("x1"));
    expect((youX - tick("£0")) / (tick("£500k") - tick("£0"))).toBeCloseTo(180000 / 500000, 3);
    expect(rateCard(container).textContent).toContain(`You: ${pct(yourRate(builder))}`);
  });

  it("gives both cards the sweep's own x axis", () => {
    const { container } = show(defaultFirm);
    const svgTicks = [...taxesCard(container).querySelectorAll("svg.earnings-svg text[text-anchor='middle']")].map((t) => t.textContent);
    const rateTicks = [...rateCard(container).querySelectorAll(".recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value")].map((t) => t.textContent);
    expect(rateTicks).toEqual(["£0", "£100k", "£200k", "£300k", "£400k", "£500k"]);
    for (const tick of rateTicks) expect(svgTicks).toContain(tick);
  });

  it("fits the taxes card's y axis to the taxes drawn", () => {
    const { container } = show(defaultFirm);
    const yTicks = [...taxesCard(container).querySelectorAll("svg.earnings-svg text[text-anchor='end']")].map((t) => t.textContent);
    // The axis covers the taxes borne; VAT is off, so its larger total is
    // not on the axis, nor is the sweep's own £500k of profit
    const topTick = Number(yTicks[yTicks.length - 1].replace(/[£k]/g, "")) * 1000;
    expect(topTick).toBeGreaterThan(Math.max(...defaultFirm.sweep.baseline.borne));
    expect(topTick).toBeLessThan(Math.max(...defaultFirm.sweep.baseline.all));
  });

  it("gives the marginal rate at your own amount, the service's own figure", () => {
    expect(sentence(rateCard(show().container))).toBe(
      `At ${money(builder.sweep.you)} profit your marginal tax rate is ${pct(yourRate(builder))}, so of your next £1,000 of profit ${per(yourRate(builder))} goes in tax.`,
    );
    cleanup();
    expect(sentence(rateCard(show(techPaybill).container))).toBe(
      `At a ${money(techPaybill.sweep.you)} paybill your marginal tax rate is ${pct(yourRate(techPaybill))}, so your next £1,000 of pay costs adds ${per(yourRate(techPaybill))} in tax.`,
    );
    cleanup();
    // Past 200%, a relief ending: said over the service's own £100 step
    expect(yourRate(cafeRv)).toBeGreaterThan(2);
    expect(sentence(rateCard(show(cafeRv).container))).toBe(
      `At a rateable value of ${money(cafeRv.sweep.you)} your marginal tax rate is ${pct(yourRate(cafeRv))}, so each extra £100 of rateable value adds ${per(yourRate(cafeRv), 100)} in tax.`,
    );
  });

  it("shows the corporation tax bands at the £50,000 and £250,000 thresholds", () => {
    const { container } = show(defaultFirm);
    const { x, borne_marginal_rate: rate } = defaultFirm.sweep.baseline;
    const at = (profit) => rate[x.findIndex((value) => value >= profit)];
    expect(at(0)).toBeCloseTo(0.19, 6);
    expect(at(40000)).toBeCloseTo(0.19, 6);
    expect(at(100000)).toBeCloseTo(0.265, 6);
    expect(at(240000)).toBeCloseTo(0.265, 6);
    expect(at(260000)).toBeCloseTo(0.25, 6);
    expect(sentence(rateCard(container))).toBe(
      `At ${money(defaultFirm.sweep.you)} profit your marginal tax rate is ${pct(yourRate(defaultFirm))}, so of your next £1,000 of profit ${per(yourRate(defaultFirm))} goes in tax.`,
    );
  });

  it("marks the rates past 200% at the axis's edge", () => {
    const { container } = show(cafeRv);
    expect(rateCard(container).querySelectorAll(".mtr-edge").length).toBeGreaterThan(0);
  });

  it("draws a sweep that starts below £0 (a loss) on the same x axis on both cards", () => {
    // A loss-making firm's profit sweep, −£250,000 to £500,000, as the service sends one
    const { x } = defaultFirm.sweep.baseline;
    const loss = {
      ...defaultFirm,
      sweep: { ...defaultFirm.sweep, baseline: { ...defaultFirm.sweep.baseline, x: x.map((_, i) => -250000 + (i * 750000) / (x.length - 1)) } },
    };
    const { container } = show(loss);
    const svg = taxesCard(container).querySelector("svg.earnings-svg");
    const xTicks = [...svg.querySelectorAll("text[text-anchor='middle']")].map((t) => t.textContent).filter((t) => t.includes("£"));
    expect(xTicks[0]).toBe("−£250k");
    expect(xTicks).toContain("£0");
    expect(xTicks[xTicks.length - 1]).toBe("£500k");
    const rateTicks = [...rateCard(container).querySelectorAll(".recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value")].map((t) => t.textContent);
    expect(rateTicks).toEqual(xTicks);
    // The plot starts at −£250,000: £0 and you sit in proportion along it
    const axis = svg.querySelector("line[y1][y2]");
    const tickX = (label) => Number([...svg.querySelectorAll("text[text-anchor='middle']")].find((t) => t.textContent === label).getAttribute("x"));
    const zero = svg.querySelector(".earnings-x-zero");
    expect(Number(zero.getAttribute("x1"))).toBeCloseTo(tickX("£0"), 6);
    const youX = Number(svg.querySelector(".earnings-you line").getAttribute("x1"));
    const span = tickX("£500k") - tickX("£0");
    expect((youX - tickX("£0")) / span).toBeCloseTo(defaultFirm.sweep.you / 500000, 3);
    expect(axis).not.toBeNull();
    expect(rateCard(container).querySelector(".mtr-x-zero")).not.toBeNull();
    expect(rateCard(container).querySelector(".mtr-you")).not.toBeNull();
  });

  it("draws payable credits below zero", () => {
    const { container } = show(techPaybill);
    expect(taxesCard(container).querySelector("[data-layer='other']")).not.toBeNull();
    const yTicks = [...taxesCard(container).querySelectorAll("svg.earnings-svg text[text-anchor='end']")].map((t) => t.textContent);
    expect(yTicks[0].startsWith("−")).toBe(true);
  });

  it("offers only the input to sweep in the Options pill, and calls onSweepChange", () => {
    const onSweepChange = vi.fn();
    const { container } = show(builder, { onSweepChange });
    const taxes = taxesCard(container);
    expect(optionsLabel(taxes)).toBe("Taxable trading profit");
    expect(radios(taxes)).toEqual(["Taxable trading profit", "Paybill", "Rateable value"]);
    chooseOption(rateCard(container), "Rateable value");
    expect(onSweepChange).toHaveBeenCalledWith("rateable_value");
    chooseOption(taxes, "Paybill");
    expect(onSweepChange).toHaveBeenCalledWith("paybill");
  });

  it("says a sole trader pays income tax, not corporation tax, on both cards", () => {
    const { container } = show(soleTrader);
    expect(sentence(taxesCard(container))).toMatch(/^At your £45,000 profit, your firm is liable for none of the taxes the calculator covers\. Sole traders and partnerships pay income tax and National Insurance on profit, not corporation tax/);
    expect(sentence(rateCard(container))).toMatch(/^At £45,000 profit your marginal tax rate is 0%, so none of your next £1,000 of profit goes in tax\. Sole traders and partnerships pay income tax/);
  });

  it("draws the same chips under both cards, VAT off at first, the taxes with no effect folded", () => {
    const { container } = show();
    const taxes = taxesCard(container);
    const rate = rateCard(container);
    expect(taxes.querySelector(".series-toggle-lead").textContent).toBe("Show:");
    const chips = chipsOf(taxes);
    expect(chipsOf(rate)).toEqual(chips);
    expect(chips).toEqual(["Corporation tax", "Employer National Insurance", "Business rates", "VAT", "Total"]);
    expect(within(taxes).getByRole("button", { name: /2 more with no effect for you/ })).toBeTruthy();
    expect(within(taxes).getByRole("button", { name: "VAT" }).getAttribute("aria-pressed")).toBe("false");
    expect(taxes.querySelector("[data-layer='vat']")).toBeNull();
    // Showing VAT adds it to the stack and to the total, on both cards
    fireEvent.click(within(taxes).getByRole("button", { name: "VAT" }));
    expect(within(rate).getByRole("button", { name: "VAT" }).getAttribute("aria-pressed")).toBe("true");
    expect(taxes.querySelector("[data-layer='vat']")).not.toBeNull();
    expect(sentence(taxes)).toBe(`At your ${money(builder.sweep.you)} profit, your firm pays about ${money(all(builder))} a year in taxes and net VAT.`);
    // Hiding corporation tax takes its layer off
    fireEvent.click(within(rate).getByRole("button", { name: "Corporation tax" }));
    expect(taxes.querySelector("[data-layer='corporation_tax']")).toBeNull();
  });

  it("names a tax's effect on one card only in its chip's tip", () => {
    const chips = firmChips(new Set(["employer_ni", "corporation_tax"]), new Set(["corporation_tax"]), "profit");
    const ni = chips.find((chip) => chip.key === "employer_ni");
    expect(ni.disabled).toBe(false);
    expect(ni.tip).toMatch(/^Employer National Insurance: no effect on your marginal tax rate/);
    const levy = chips.find((chip) => chip.key === "apprenticeship_levy");
    expect(levy.disabled).toBe(true);
    expect(levy.folded).toBe(true);
  });

  it("shows two placeholder cards with no result, pending while loading", () => {
    const { container } = render(<AcrossProfit result={null} sweep="paybill" onSweepChange={() => {}} yearLabel="2027-28" loading />);
    expect(container.querySelector("[data-testid='across-profit-placeholders']")).not.toBeNull();
    expect(screen.getByRole("heading", { name: "Across paybill" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Taxes across paybill, 2027-28" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Marginal tax rate across paybill, 2027-28" })).toBeTruthy();
  });

  it("keeps the charts while a new sweep loads", () => {
    const { container } = show(builder, { loading: true });
    expect(container.querySelector("[data-testid='across-profit']").classList.contains("is-updating")).toBe(true);
    expect(container.querySelector(".across-profit").getAttribute("aria-busy")).toBe("true");
  });
});
