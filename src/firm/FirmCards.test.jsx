import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Building2 } from "lucide-react";
import FirmCards, { FIRM_ICONS, NOT_VAT_REGISTERED, firmIcon } from "./FirmCards";
import { STATIC_ONLY_MESSAGE, TAX_COLOURS } from "./firmData";
import fixture from "./fixtures/examples.json";

afterEach(cleanup);

// The service's answer for the example firms under the default policies
const EXAMPLES = fixture.examples;

const props = (overrides = {}) => ({
  examples: EXAMPLES,
  value: null,
  onChoose: () => {},
  onYours: () => {},
  formOpen: false,
  formId: "form",
  yearLabel: "2027-28",
  ...overrides,
});
/** Draw the cards; `redraw` draws the same ones with other props. */
const draw = (overrides) => {
  const { rerender } = render(<FirmCards {...props(overrides)} />);
  return { redraw: (next) => rerender(<FirmCards {...props(next)} />) };
};
const cardOf = (title) => screen.getByRole("button", { name: title }).closest(".household-card");
const figureOf = (title) => cardOf(title).querySelector(".household-card-figure");
const noteOf = (title) => cardOf(title).querySelector(".household-card-position-label").textContent;
const tagsOf = (card) => [...card.querySelectorAll(".household-card-tag")].map((tag) => [tag.textContent, tag.classList.contains("is-later")]);
/** The tip an element's hover opens. */
const tipOf = (element) => {
  fireEvent.mouseEnter(element);
  const id = element.getAttribute("aria-describedby")?.split(" ").pop();
  const text = id ? (document.getElementById(id)?.textContent ?? null) : null;
  fireEvent.mouseLeave(element);
  return text;
};

describe("an example firm's card", () => {
  it("draws a card for each example, in the file's order, with its icon", () => {
    draw();
    const cards = screen.getAllByTestId("firm-card");
    expect(cards.map((card) => card.querySelector(".household-card-name").textContent)).toEqual(EXAMPLES.map((example) => example.title));
    const icons = cards.map((card) => [...card.querySelector(".household-card-icon svg").classList].find((name) => name.startsWith("lucide-") && name !== "lucide-icon"));
    expect(icons).toEqual([
      "lucide-coffee",
      "lucide-briefcase",
      "lucide-hammer",
      "lucide-flask-conical",
      "lucide-cog",
      "lucide-store",
      "lucide-bed-double",
      "lucide-wrench",
    ]);
  });

  it("shows the taxes the firm is liable for a year under current law, in a neutral colour", () => {
    draw();
    expect(EXAMPLES.map(({ title }) => figureOf(title).textContent)).toEqual([
      "£10,400 a year in tax",
      "£15,936 a year in tax",
      "£91,825 a year in tax",
      "£192,570 a year in tax",
      "£522,040 a year in tax",
      "£3,198,500 a year in tax",
      "£229,550 a year in tax",
      "£0 a year in tax",
    ]);
    for (const { title } of EXAMPLES) expect([...figureOf(title).classList]).toEqual(["household-card-figure"]);
    expect(tipOf(figureOf("Builder with 15 staff"))).toBe("The taxes it is liable for in 2027-28 under current law, excluding VAT");
    expect(document.body.textContent).not.toMatch(/polic|No change/i);
  });

  it("says what most of the taxes are, a credit honestly, and that a sole trader pays income tax instead", () => {
    draw();
    expect(EXAMPLES.map(({ title }) => noteOf(title))).toEqual([
      "Mostly corporation tax",
      "Mostly corporation tax",
      "Mostly employer NI",
      // Its R&D payable credit makes "other taxes" negative
      "Mostly employer NI, less a credit",
      "Mostly employer NI",
      "Largest: employer NI",
      "Largest: business rates",
      "Pays income tax, not corporation tax",
    ]);
  });

  it("says all of one tax when it is the only one", () => {
    const cafe = EXAMPLES.find((example) => example.id === "cafe");
    const only = { ...cafe, taxes: { ...cafe.taxes, employer_ni: { ...cafe.taxes.employer_ni, baseline: 0 } } };
    draw({ examples: [only] });
    expect(noteOf("Café with 6 staff")).toBe("All corporation tax");
  });

  it("has a chip for each of its two largest taxes, with the amount, and one for VAT", () => {
    draw();
    expect(tagsOf(cardOf("Builder with 15 staff"))).toEqual([
      ["Employer NI£68,250", false],
      ["Corporation tax£12,150", false],
      ["VAT£220,000 paid over", false],
    ]);
    expect(tipOf(cardOf("Builder with 15 staff").querySelector(".household-card-tags"))).toBe("Also in 2027-28: Business rates £11,425.");
    // An exporter gets VAT back
    expect(tagsOf(cardOf("Manufacturer with 80 staff"))).toEqual([
      ["Employer NI£409,500", false],
      ["Business rates£111,540", false],
      ["VAT refund£100,000", false],
    ]);
    expect(tipOf(cardOf("Tech start-up doing R&D").querySelector(".household-card-tags"))).toBe(
      "Also in 2027-28: less £48,600 of credits (Other taxes and levies).",
    );
    expect(tipOf(cardOf("Café with 6 staff").querySelector(".household-card-tags"))).toBeNull();
    // Under the threshold: not registered
    expect(tagsOf(cardOf("Self-employed plumber"))).toEqual([[NOT_VAT_REGISTERED, true]]);
  });

  it("says a firm is not VAT-registered when the service says so, whatever it pays", () => {
    const cafe = EXAMPLES.find((example) => example.id === "cafe");
    draw({ examples: [{ ...cafe, flags: { vat_registered: { baseline: false, reform: false } } }] });
    expect(tagsOf(cardOf("Café with 6 staff")).at(-1)).toEqual([NOT_VAT_REGISTERED, true]);
  });

  it("takes the colour of its largest tax, and each chip its tax's", () => {
    draw();
    const card = cardOf("Builder with 15 staff");
    expect(card.style.getPropertyValue("--card-accent")).toBe(TAX_COLOURS.employer_ni);
    const chips = [...card.querySelectorAll(".household-card-tag")].map((tag) => tag.style.getPropertyValue("--chip-accent"));
    expect(chips).toEqual([TAX_COLOURS.employer_ni, TAX_COLOURS.corporation_tax, TAX_COLOURS.vat]);
    expect(cardOf("Self-employed plumber").style.getPropertyValue("--card-accent")).toBe("");
  });

  it("draws the taxes it is liable for as one bar, split by tax", () => {
    draw();
    const bar = within(cardOf("Builder with 15 staff")).getByRole("img");
    expect(bar.getAttribute("aria-label")).toBe(
      "Taxes it is liable for in 2027-28 under current law, other than VAT, £91,825: Corporation tax £12,150, Employer National Insurance £68,250, Business rates £11,425.",
    );
    const parts = [...bar.querySelectorAll("[data-tax]")].map((part) => [part.dataset.tax, Math.round(parseFloat(part.style.width))]);
    expect(parts).toEqual([
      ["corporation_tax", 13],
      ["employer_ni", 74],
      ["business_rates", 12],
    ]);
    expect(bar.textContent).toBe("by tax");
    expect(cardOf("Retail chain with 400 staff").querySelector(".firm-card-mix")).toBeTruthy();
    // A credit is in the words, not the bar
    const tech = within(cardOf("Tech start-up doing R&D")).getByRole("img");
    expect(tech.getAttribute("aria-label")).toBe(
      "Taxes it is liable for in 2027-28 under current law, other than VAT, £192,570: Employer National Insurance £210,750, Business rates £30,420, less a credit of £48,600 (Other taxes and levies).",
    );
    expect([...tech.querySelectorAll("[data-tax]")].map((part) => part.dataset.tax)).toEqual(["employer_ni", "business_rates"]);
    // Nothing to draw for the sole trader, and the reason
    const plumber = within(cardOf("Self-employed plumber")).getByRole("img");
    expect(plumber.querySelectorAll("[data-tax]")).toHaveLength(0);
    expect(plumber.getAttribute("aria-label")).toContain("Its owner pays income tax and National Insurance on the profit, not corporation tax; that is not in this total.");
  });

  it("leaves out the bar beside a total of £10m or more, which needs its room", () => {
    const retailer = EXAMPLES.find((example) => example.id === "retailer");
    draw({ examples: [{ ...retailer, totals: { ...retailer.totals, borne: { ...retailer.totals.borne, baseline: 12_000_000 } } }] });
    expect(figureOf("Retail chain with 400 staff").textContent).toBe("£12,000,000 a year in tax");
    expect(cardOf("Retail chain with 400 staff").querySelector(".firm-card-mix")).toBeNull();
  });

  it("is chosen by a click anywhere on it, once", () => {
    const onChoose = vi.fn();
    draw({ onChoose });
    const card = cardOf("Café with 6 staff");
    fireEvent.click(within(card).getByRole("button"));
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith("cafe");
    for (const part of [".household-card-figure", ".household-card-tag", ".household-card-description", ".firm-card-mix"]) fireEvent.click(card.querySelector(part));
    expect(onChoose).toHaveBeenCalledTimes(5);
  });

  it("shows it is chosen by its fill and aria-pressed", () => {
    draw({ value: "builder" });
    expect(screen.getByRole("button", { name: "Builder with 15 staff" }).getAttribute("aria-pressed")).toBe("true");
    expect(cardOf("Builder with 15 staff").classList.contains("is-selected")).toBe(true);
    expect(screen.getByRole("button", { name: "Café with 6 staff" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("takes examples.json whole as well as its examples, and waits calmly while they are worked out", () => {
    const { redraw } = draw({ examples: fixture });
    expect(screen.getAllByTestId("firm-card")).toHaveLength(EXAMPLES.length);
    const waiting = EXAMPLES.map(({ totals: _totals, taxes: _taxes, ...rest }) => rest);
    redraw({ examples: waiting, loading: true });
    expect(figureOf("Café with 6 staff").textContent).toBe("Calculating…");
    expect(figureOf("Café with 6 staff").classList.contains("is-muted")).toBe(true);
    expect(cardOf("Café with 6 staff").querySelector(".household-card-tag")).toBeNull();
    expect(noteOf("Café with 6 staff")).toBe("");
    expect(screen.getByRole("region", { name: "Choose a firm" }).getAttribute("aria-busy")).toBe("true");
    redraw({ examples: waiting });
    expect(figureOf("Café with 6 staff").textContent).toBe("Not available");
    redraw({ examples: undefined, loading: true });
    expect(screen.queryAllByTestId("firm-card")).toHaveLength(0);
  });

  it("has an icon for every name the examples give, and a building for another", () => {
    for (const [name, Icon] of Object.entries(FIRM_ICONS)) expect(firmIcon(name)).toBe(Icon);
    for (const example of EXAMPLES) expect(FIRM_ICONS[example.icon]).toBeTruthy();
    expect(firmIcon("rocket")).toBe(Building2);
  });
});

describe("the heading", () => {
  it("names the section and says the figures are current law", () => {
    draw();
    expect(screen.getByRole("heading", { name: "Choose a firm" })).toBeTruthy();
    expect(screen.getByText("Enter your own firm, or start from an example below.")).toBeTruthy();
    expect(screen.getByTestId("firm-year").textContent).toBe("Current law in 2027-28.");
  });
});

describe("the Enter your own firm banner", () => {
  const banner = () => screen.getByTestId("firm-yours");
  const action = () => banner().querySelector(".household-yours-action").textContent;

  it("says what it does and how long the calculator takes, and opens the form", () => {
    const onYours = vi.fn();
    draw({ onYours });
    expect(banner().querySelector(".household-yours-title").textContent).toBe("Enter your own firm");
    expect(banner().querySelector(".household-yours-lead").textContent).toBe("See what your firm pays in tax in 2027-28, in about a minute.");
    expect(action()).toBe("Enter your firm");
    expect(banner().getAttribute("aria-pressed")).toBe("false");
    expect(banner().getAttribute("aria-controls")).toBe("form");
    fireEvent.click(banner());
    expect(onYours).toHaveBeenCalledTimes(1);
  });

  it("offers to hide your answers while the form is open, and to change them once calculated, with your firm's taxes", () => {
    const { redraw } = draw({ formOpen: true, yoursSelected: true, chosen: true });
    expect(action()).toBe("Hide your answers");
    expect(banner().getAttribute("aria-pressed")).toBe("true");
    expect(banner().querySelector(".household-yours-result")).toBeNull();
    redraw({ yoursSelected: true, chosen: true, yoursTotal: 12345.6 });
    expect(action()).toBe("Change your answers");
    expect(banner().querySelector(".household-yours-result").textContent).toBe("Your result£12,346 a year in tax");
    expect([...banner().querySelector(".household-card-figure").classList]).toEqual(["household-card-figure"]);
    redraw({ yoursSelected: true, chosen: true, yoursTotal: 0 });
    expect(banner().querySelector(".household-yours-result").textContent).toBe("Your result£0 a year in tax");
  });
});

describe("the cards folded into a strip", () => {
  const strip = () => screen.queryByRole("listbox", { name: "Firms" });
  const chip = (name) => screen.getByRole("option", { name });

  it("is hidden until a firm is chosen, and then takes the cards' place", () => {
    const { redraw } = draw();
    expect(strip()).toBeNull();
    expect(screen.queryByRole("button", { name: "Show all firms" })).toBeNull();
    redraw({ chosen: true, value: "cafe" });
    expect(strip()).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Café with 6 staff" })).toBeNull();
    const grid = document.querySelector(".household-cards-fold");
    expect(grid.getAttribute("aria-hidden")).toBe("true");
    expect(grid.hasAttribute("inert")).toBe(true);
  });

  it("has Your firm first, then a chip for each example with its icon, short name and change", () => {
    draw({ chosen: true, value: "builder" });
    const chips = screen.getAllByRole("option");
    expect(chips.map((item) => item.textContent)).toEqual([
      "Your firm · enter your own",
      "Café£10,400",
      "Consultancy£15,936",
      "Builder£91,825",
      "Tech start-up£192,570",
      "Manufacturer£522,040",
      "Retail chain£3,198,500",
      "Scottish hotel£229,550",
      "Plumber£0",
    ]);
    expect(chips[0].getAttribute("aria-label")).toBe("Your firm, enter your own");
    expect(chips[3].getAttribute("aria-label")).toBe("Builder, £91,825 a year in tax: Builder with 15 staff");
    expect(chips[8].getAttribute("aria-label")).toBe("Plumber, £0 a year in tax: Self-employed plumber");
    expect(chips.map((item) => item.getAttribute("aria-selected"))).toEqual(["false", "false", "false", "true", "false", "false", "false", "false", "false"]);
    expect(chips[3].querySelector(".lucide-hammer")).toBeTruthy();
    expect([...chips[3].querySelector(".household-chip-figure").classList]).toEqual(["household-chip-figure"]);
    expect(chips[3].style.getPropertyValue("--card-accent")).toBe(TAX_COLOURS.employer_ni);
  });

  it("shows your firm's taxes on its chip once calculated, and which is chosen", () => {
    draw({ chosen: true, yoursSelected: true, yoursTotal: 8800.2 });
    const yours = chip(/^Your firm/);
    expect(yours.textContent).toBe("Your firm£8,800");
    expect(yours.getAttribute("aria-label")).toBe("Your firm, £8,800 a year in tax");
    expect(yours.getAttribute("aria-selected")).toBe("true");
    expect(yours.getAttribute("aria-controls")).toBe("form");
  });

  it("is one tab stop: the arrow keys, Home and End move between chips, Enter or Space chooses, a click chooses at once", () => {
    const onChoose = vi.fn();
    const onYours = vi.fn();
    draw({ chosen: true, value: "cafe", onChoose, onYours });
    const stops = () => screen.getAllByRole("option").map((item) => item.tabIndex);
    expect(stops()).toEqual([-1, 0, -1, -1, -1, -1, -1, -1, -1]);
    fireEvent.keyDown(strip(), { key: "ArrowRight" });
    expect(stops()).toEqual([-1, -1, 0, -1, -1, -1, -1, -1, -1]);
    expect(document.activeElement).toBe(chip(/^Consultancy/));
    fireEvent.keyDown(strip(), { key: "End" });
    expect(document.activeElement).toBe(chip(/^Plumber/));
    fireEvent.keyDown(strip(), { key: "Enter" });
    expect(onChoose).toHaveBeenLastCalledWith("sole_trader");
    fireEvent.keyDown(strip(), { key: "Home" });
    expect(document.activeElement).toBe(chip(/^Your firm/));
    fireEvent.keyDown(strip(), { key: " " });
    expect(onYours).toHaveBeenCalledTimes(1);
    fireEvent.click(chip(/^Builder/));
    expect(onChoose).toHaveBeenLastCalledWith("builder");
  });

  it("opens the full grid with Show all firms, and a choice there folds it again", () => {
    const onChoose = vi.fn();
    draw({ chosen: true, value: "cafe", onChoose });
    const button = screen.getByRole("button", { name: "Show all firms" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("aria-controls")).toBe("firm-cards-grid");
    fireEvent.click(button);
    expect(screen.getByRole("button", { name: "Show fewer" }).getAttribute("aria-expanded")).toBe("true");
    expect(strip()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Builder with 15 staff" }));
    expect(onChoose).toHaveBeenCalledWith("builder");
    expect(screen.getByRole("button", { name: "Show all firms" })).toBeTruthy();
    expect(strip()).toBeTruthy();
  });

  it("keeps the focus on the firm when the part holding it folds away", () => {
    const { redraw } = draw();
    act(() => screen.getByRole("button", { name: "Builder with 15 staff" }).focus());
    redraw({ chosen: true, value: "builder" });
    expect(document.activeElement).toBe(chip(/^Builder/));
    redraw();
    expect(document.activeElement).toBe(screen.getByTestId("firm-yours"));
  });

  it("offers only the examples where there is no service: a note in place of Your firm, and no Your firm chip", () => {
    draw({ onYours: null });
    expect(screen.getByText("Choose one of the example firms below.")).toBeTruthy();
    expect(screen.queryByTestId("firm-yours")).toBeNull();
    expect(screen.getByTestId("firm-yours-offline").textContent).toBe(STATIC_ONLY_MESSAGE);
    expect(document.querySelector(".household-chip.is-yours")).toBeNull();
  });
});
