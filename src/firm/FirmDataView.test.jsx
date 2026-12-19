import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import FirmDataView, { BY_CONSTRUCTION, FIRM_DATA_CONTENTS, FIRM_DATA_SECTIONS, dataFigures } from "./FirmDataView";
import { DATA_COLUMNS, DATA_SOURCES, HOW, ROLE } from "./firmDataSources";
import summary from "./firmDataSummary.json";

beforeEach(() => window.history.replaceState(null, "", "/?tab=data"));
afterEach(cleanup);

const draw = () => render(<FirmDataView />);
const section = (key) => document.getElementById(FIRM_DATA_SECTIONS[key]);
const text = (key) => section(key).textContent;
const thousands = (value) => Math.round(value).toLocaleString("en-GB");

describe("the firm Data tab", () => {
  it("lists its sections beside them, each section in the page", () => {
    draw();
    const nav = screen.getByRole("navigation", { name: "Data contents" });
    for (const { id, title } of FIRM_DATA_CONTENTS) {
      expect(within(nav).getByRole("link", { name: title }).getAttribute("href")).toBe(`#${id}`);
      expect(document.getElementById(id)?.tagName).toBe("SECTION");
      expect(screen.getByRole("heading", { level: 2, name: title })).toBeTruthy();
    }
  });

  it("states the table's size and that it covers registered businesses only", () => {
    draw();
    const overview = text("overview");
    expect(overview).toContain(`${thousands(summary.rows)} firm records, each with ${summary.columns} columns`);
    expect(overview).toContain("registered for VAT or PAYE");
    expect(overview).toContain(`${thousands(summary.weighted_firms - summary.in_frame_firms)} VAT traders`);
    expect(overview).toContain("registered for neither");
    expect(overview).toContain(summary.label);
  });

  it("describes every column group, each column with how it is set", () => {
    draw();
    for (const group of DATA_COLUMNS) {
      const card = screen.getByRole("heading", { level: 3, name: group.title }).closest("article");
      for (const [name, how] of group.columns) {
        expect(card.textContent).toContain(name);
        expect(HOW[how]).toBeTruthy();
      }
    }
  });

  it("shows each source with its role and a working link", () => {
    draw();
    const cards = section("sources").querySelectorAll(".firm-data-source");
    expect(cards).toHaveLength(DATA_SOURCES.length);
    DATA_SOURCES.forEach((source, index) => {
      expect(cards[index].dataset.role).toBe(source.role);
      expect(cards[index].closest("section.firm-data-source-group").textContent).toContain(ROLE[source.role].label);
      expect(cards[index].querySelector("a").getAttribute("href")).toBe(source.href);
      expect(source.href.startsWith("https://")).toBe(true);
    });
    expect(new Set(DATA_SOURCES.map((source) => source.role))).toEqual(new Set(Object.keys(ROLE)));
  });

  it("counts the fitted targets from the build, with the empty divisions apart", () => {
    const f = dataFigures(summary);
    expect(f.targets).toBe(summary.targets.length);
    expect(f.filled + f.empty).toBe(f.targets);
    expect(f.empty).toBe(summary.groups.reduce((sum, group) => sum + group.empty, 0));
    expect(f.within1).toBe(summary.groups.reduce((sum, group) => sum + group.within_1pct, 0));
    expect(f.maxError).toBeCloseTo(Math.max(...summary.groups.map((group) => group.max_abs_pct_error)), 2);
    draw();
    const fit = text("fit");
    expect(fit).toContain(`${thousands(f.within1)} of ${thousands(f.filled)}`);
    expect(fit).toContain(`${thousands(f.emptyFirms)} firms`);
  });

  it("draws a strip per group of targets, a dot per filled target", () => {
    draw();
    const strips = section("fit").querySelectorAll(".firm-data-strip:not(.firm-data-strip-axis-row)");
    expect(strips).toHaveLength(summary.groups.length);
    summary.groups.forEach((group, index) => {
      expect(strips[index].textContent).toContain(group.label);
      expect(strips[index].querySelectorAll(".firm-data-dot")).toHaveLength(group.targets - group.empty);
    });
  });

  it("checks every tax and pay total against its official figure, for the rules' own year", () => {
    draw();
    const checks = section("checks");
    expect(checks.textContent).toContain(`${summary.tax_period}-${String(summary.tax_period + 1).slice(2)}`);
    const labels = [...checks.querySelectorAll(".firm-data-checks .firm-data-ratio-name")].map((label) => label.textContent);
    for (const tax of summary.taxes) expect(labels).toContain(tax.label);
    expect(labels).toContain("Paybill, against PAYE RTI");
  });

  it("keeps totals set from their own source apart from the real checks", () => {
    draw();
    const [notFitted, setFromSource] = section("checks").querySelectorAll(".firm-data-checks .firm-data-chart");
    const labels = (chart) => [...chart.querySelectorAll(".firm-data-ratio-name")].map((label) => label.textContent);
    for (const tax of summary.taxes) {
      expect(labels(BY_CONSTRUCTION[tax.key] ? setFromSource : notFitted)).toContain(tax.label);
      expect(labels(BY_CONSTRUCTION[tax.key] ? notFitted : setFromSource)).not.toContain(tax.label);
    }
    for (const key of Object.keys(BY_CONSTRUCTION)) expect(summary.taxes.some((tax) => tax.key === key)).toBe(true);
  });

  it("colours each ratio by how far it is from the official figure", () => {
    draw();
    const rows = [...section("checks").querySelectorAll(".firm-data-checks .firm-data-ratio")];
    const tone = (label) => rows.find((row) => row.querySelector(".firm-data-ratio-name").textContent === label).className;
    for (const tax of summary.taxes) {
      const miss = Math.abs(tax.ratio - 1);
      expect(tone(tax.label)).toContain(miss <= 0.1 ? "is-close" : miss <= 0.25 ? "is-off" : "is-far");
    }
  });

  it("names the largest firms' shortfall from the coverage figures", () => {
    const largest = summary.coverage.find((band) => band.band === "1000 or more");
    draw();
    expect(text("gaps")).toContain(`${thousands(largest.model_firms)} firms with 1,000 or more staff against BPE's ${thousands(largest.bpe_registered_firms)}`);
  });

  it("names the planned moves into Chronicle and onto the Frame as drafts", () => {
    draw();
    expect(text("gaps")).toContain("are in a draft pull request (Chronicle 486)");
    expect(text("gaps")).toContain("is a draft pull request (Microcosm 2209)");
  });

  it("carries no local paths or firm identifiers", () => {
    const raw = JSON.stringify(summary);
    expect(raw).not.toMatch(/\/Users\//);
    expect(raw).not.toMatch(/source_firm/);
  });
});
