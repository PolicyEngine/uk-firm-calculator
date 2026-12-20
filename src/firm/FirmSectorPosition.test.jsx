// "Where your firm sits": the firm beside its sector's firms and all UK
// firms, from the service's `position` block in the fixtures.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import FirmSectorPosition, {
  SOURCE_NOTE,
  aboutFirms,
  along,
  ordinal,
  percentileAmong,
  placeIn,
  sectorInsights,
  shortMoney,
  sizeSentence,
  verdict,
} from "./FirmSectorPosition";
import builder from "./fixtures/calculate-builder.json";
import cafe from "./fixtures/calculate-cafe-rv.json";
import tech from "./fixtures/calculate-tech-paybill.json";
import soleTrader from "./fixtures/calculate-sole-trader.json";
import defaults from "./fixtures/calculate-default.json";

afterEach(cleanup);

const show = (result = builder) => render(<FirmSectorPosition result={result} yearLabel="2027-28" />);
const strip = (id) => document.querySelector(`[data-measure="${id}"]`);
const chip = (id) => strip(id).querySelector(".sector-verdict");
const measure = (result, id) => result.position.measures.find((row) => row.id === id);

describe("FirmSectorPosition", () => {
  it("renders nothing without a position", () => {
    const { container } = render(<FirmSectorPosition result={{ ...builder, position: undefined }} />);
    expect(container.innerHTML).toBe("");
  });

  it("names the sector and its firms, with a small experimental-data pill", () => {
    show();
    expect(screen.getByRole("heading", { level: 2, name: "Where your firm sits" })).toBeTruthy();
    expect(screen.getByText(/Compared with about 456,000 construction firms in the UK/)).toBeTruthy();
    const pill = screen.getByTestId("experimental-pill");
    expect(pill.textContent).toContain("Experimental data");
    // The full sentence is in the pill's tooltip, not on the page
    expect(screen.queryByText(SOURCE_NOTE)).toBeNull();
    fireEvent.focus(pill);
    expect(screen.getByRole("tooltip").textContent).toBe(SOURCE_NOTE);
    // The sector figures are worked out on the calculator's own rules
    expect(SOURCE_NOTE).toContain("same 2027-28 draft rules as your firm's result");
    expect(SOURCE_NOTE).not.toMatch(/earlier/);
  });

  it("draws a strip for every measure, in three groups and two columns", () => {
    show();
    const columns = document.querySelectorAll(".sector-strip-column");
    expect(columns).toHaveLength(2);
    expect([...columns[0].querySelectorAll("h4")].map((h) => h.textContent)).toEqual(["Size", "Business"]);
    expect([...columns[1].querySelectorAll("h4")].map((h) => h.textContent)).toEqual(["Tax"]);
    expect(document.querySelectorAll(".sector-strip")).toHaveLength(builder.position.measures.length);
  });

  it("gives each figure a verdict chip, the exact percentile in its tooltip", () => {
    show();
    expect(chip("taxes_borne").textContent).toContain("High");
    expect(chip("taxes_borne").dataset.verdict).toBe("high");
    expect(chip("tax_per_employee").textContent).toMatch(/^Typical$/);
    fireEvent.focus(chip("taxes_borne"));
    expect(screen.getByRole("tooltip").textContent).toContain("About the 93rd percentile: higher than 93% of construction firms. The median is £5,472.");
  });

  it("marks the ends: top and bottom 5%, with an arrow beyond the line", () => {
    show();
    // 15 staff, above the 95th percentile (10): an arrow at the right end
    expect(chip("employees").textContent).toContain("Hightop 5%");
    expect(strip("employees").querySelector(".sector-strip-dot")).toBeNull();
    expect(strip("employees").querySelector("[data-edge]").textContent).toContain("› 15");
    // 6.8% corporation tax, below the 5th percentile (19%): an arrow at the left end
    expect(chip("ct_effective_rate").textContent).toContain("Lowbottom 5%");
    expect(strip("ct_effective_rate").querySelector("[data-edge]").textContent).toContain("‹ 6.8%");
  });

  it("calls a figure that is the median typical, the same as most", () => {
    // The café's 19% corporation tax rate is the median (19%), shared by many companies
    show(cafe);
    expect(chip("ct_effective_rate").textContent).toContain("Typicalsame as most");
    expect(strip("ct_effective_rate").textContent).not.toMatch(/lower than/i);
    fireEvent.focus(chip("ct_effective_rate"));
    expect(screen.getByRole("tooltip").textContent).toContain("The same as most accommodation and food firms: the median is also 19%.");
    expect(strip("ct_effective_rate").querySelector(".sector-strip-dot").style.left).toBe("50%");
  });

  it("labels the line at p10, the median and p90", () => {
    show();
    const side = measure(builder, "turnover").sector;
    const labels = [...strip("turnover").querySelectorAll(".sector-strip-scale > span")];
    expect(labels.map((label) => label.textContent)).toEqual([side.p10, side.p50, side.p90].map(shortMoney));
    expect(labels.map((label) => label.style.left)).toEqual([`${along(10)}%`, "50%", `${along(90)}%`]);
  });

  it("says a figure shared by many firms away from the middle is shared, not an exact percentile", () => {
    // The plumber has no staff, like about one in six construction firms
    show(soleTrader);
    fireEvent.focus(chip("employees"));
    expect(screen.getByRole("tooltip").textContent).toMatch(/^Many construction firms have the same figure, from about the 5th to the \d+th percentile\. The median is 1\.$/);
  });

  it("says why a figure is missing", () => {
    show(soleTrader);
    expect(chip("pay_share").textContent).toContain("Not applicable");
    expect(strip("pay_share").querySelector(".sector-strip-value").textContent).toContain("–");
    fireEvent.focus(chip("ct_effective_rate"));
    expect(screen.getByRole("tooltip").textContent).toContain("Not applicable: the firm pays income tax, not corporation tax");
  });

  it("compares with all UK firms on request", () => {
    show();
    const card = screen.getByTestId("sector-strips");
    expect(card.dataset.compare).toBe("sector");
    fireEvent.click(within(card).getByRole("button", { name: /^Options: / }));
    fireEvent.click(within(card).getByRole("radio", { name: "All UK firms" }));
    expect(card.dataset.compare).toBe("all");
    fireEvent.focus(chip("taxes_borne"));
    expect(screen.getByRole("tooltip").textContent).toMatch(/of UK firms/);
  });

  it("shows the mix of taxes, and no taxes other than VAT for a sole trader", () => {
    show();
    const mix = screen.getByTestId("sector-tax-mix");
    expect([...mix.querySelectorAll(".sector-mix-row")].map((row) => row.dataset.group)).toEqual(["firm", "sector", "all"]);
    expect(mix.querySelector('[data-group="firm"]').getAttribute("aria-label")).toMatch(/^Your firm: .*Employer National Insurance 74%/);
    cleanup();
    show(soleTrader);
    expect(within(screen.getByTestId("sector-tax-mix")).getByText("No taxes other than VAT")).toBeTruthy();
  });

  it("shows the sector's firms by staff, the firm's band marked", () => {
    show();
    const size = screen.getByTestId("sector-size");
    expect(within(size).getByText("Only 4.6% of construction firms have 10 to 49 staff, like yours.")).toBeTruthy();
    expect(size.querySelector(".is-you").dataset.band).toBe("10-49");
    expect(within(size).getByText("Your firm")).toBeTruthy();
  });

  it("puts the experimental-data sentence in the strips' caveats", () => {
    show();
    const strips = screen.getByTestId("sector-strips");
    fireEvent.click(within(strips).getByRole("button", { name: /About this chart/i }));
    expect(within(strips).getByText(SOURCE_NOTE)).toBeTruthy();
  });
});

describe("What stands out", () => {
  const texts = (result) => sectorInsights(result).map((insight) => insight.text);

  it("says at most three short things, each with an icon", () => {
    for (const result of [builder, cafe, tech, soleTrader, defaults]) {
      const insights = sectorInsights(result);
      expect(insights.length).toBeGreaterThan(0);
      expect(insights.length).toBeLessThanOrEqual(3);
      for (const insight of insights) {
        expect(insight.icon).toBeTruthy();
        expect(insight.text.split(/\.\s/)).toHaveLength(1);
      }
    }
    show();
    expect(screen.getByTestId("sector-insights").querySelectorAll(".sector-insight")).toHaveLength(3);
  });

  it("explains a low corporation tax rate by capital allowances", () => {
    expect(texts(builder)).toEqual([
      "It is liable for £91,825 a year in taxes other than VAT, about 17 times the median construction firm's £5,472.",
      "Corporation tax is 6.8% of its profit, low for profitable construction companies: capital allowances on its £120,000 of new plant and machinery cut its taxable profits to £60,000.",
      "Employer National Insurance is 74% of its taxes, against 33% for construction firms: its paybill is large next to its profits.",
    ]);
  });

  it("explains a high rate by the marginal relief band", () => {
    expect(texts(defaults)[1]).toMatch(
      /^Corporation tax is 23\.4% of its profit, high for profitable .* companies: its £120,000 of taxable profits are in the band where the rate rises from 19% towards 25%\.$/,
    );
  });

  it("says nothing on a rate that is the median, and never pairs close with a percentage", () => {
    const said = texts(cafe);
    expect(said.some((text) => /of its profit/.test(text))).toBe(false);
    expect(said[0]).toBe("It is liable for £10,400 a year in taxes other than VAT, typical of accommodation and food firms: the median is £7,462.");
    expect(said.join(" ")).not.toMatch(/close to .*(lower|higher) than \d/);
  });

  it("explains a loss and an R&D credit, and a sole trader's income tax", () => {
    expect(texts(tech)[1]).toBe("It makes a loss, so it pays no corporation tax; its R&D spending earns a £48,600 payable credit instead.");
    expect(texts(tech)[2]).not.toMatch(/next to its profits/);
    expect(texts(soleTrader)[0]).toBe("As a sole trader, its profit is taxed through income tax, which the calculator leaves out.");
    const other = { ...soleTrader, inputs: { ...soleTrader.inputs, legal_form: "OTHER" } };
    expect(texts(other)[0]).toBe("As an unincorporated firm, its profit is taxed through income tax, which the calculator leaves out.");
  });

  it("words the taxes in the chip's bands, even when the ratio to the median points the other way", () => {
    // Twice the median, but a typical figure in a spread-out sector: typical, not "about 2 times"
    const borne = measure(builder, "taxes_borne");
    const spread = Array.from({ length: 19 }, (_, index) => 1000 * 2 ** index);
    const twisted = {
      ...builder,
      position: {
        ...builder.position,
        measures: builder.position.measures.map((row) =>
          row.id === "taxes_borne" ? { ...row, value: 2 * 1000 * 2 ** 9, sector: { ...borne.sector, p50: 1000 * 2 ** 9, quantiles: spread } } : row,
        ),
      },
    };
    const said = texts(twisted)[0];
    expect(said).toMatch(/typical of construction firms/);
    expect(said).not.toMatch(/times|close to|than \d/);
  });
});

describe("helpers", () => {
  it("places a tied figure at the middle of its run, the median at 50", () => {
    const quantiles = [0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
    expect(percentileAmong(0, quantiles)).toBe(12.5);
    expect(percentileAmong(-1, quantiles)).toBe(2.5);
    expect(percentileAmong(99, quantiles)).toBe(97.5);
    expect(percentileAmong(1.5, quantiles)).toBe(27.5);
    const ct = measure(cafe, "ct_effective_rate");
    expect(placeIn(ct, ct.sector)).toEqual({ percentile: 50, tie: true, below: false, above: false, shared: null });
  });

  it("bands percentiles into chips", () => {
    expect(verdict({ percentile: 20 }).label).toBe("Low");
    expect(verdict({ percentile: 25 }).label).toBe("Typical");
    expect(verdict({ percentile: 75 }).label).toBe("Typical");
    expect(verdict({ percentile: 80 })).toEqual({ band: "high", label: "High" });
    expect(verdict({ percentile: 97 }).note).toBe("top 5%");
    expect(verdict({ percentile: 3 }).note).toBe("bottom 5%");
    expect(verdict({ percentile: 32, tie: true })).toEqual({ band: "typical", label: "Typical", note: "same as most" });
    expect(verdict(null)).toBeNull();
  });

  it("writes counts, ordinals and size sentences", () => {
    expect(aboutFirms(449162)).toBe("about 449,000");
    expect(aboutFirms(2_900_000)).toBe("about 2.9 million");
    expect([1, 2, 3, 11, 12, 13, 22, 93].map(ordinal)).toEqual(["1st", "2nd", "3rd", "11th", "12th", "13th", "22nd", "93rd"]);
    expect(sizeSentence(cafe.position)).toBe("Most accommodation and food firms (61.6%) have 1 to 9 staff, like yours.");
    expect(along(5)).toBe(0);
    expect(along(95)).toBe(100);
  });
});
