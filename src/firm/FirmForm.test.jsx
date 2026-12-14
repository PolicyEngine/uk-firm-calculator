import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import FirmForm, { textOf, valueOf } from "./FirmForm";
import { DEFAULT_INPUTS, FORM_FIELDS, FORM_GROUPS, inputProblems, inputWarnings } from "./firmInputs";
import meta from "./fixtures/meta.json";

afterEach(cleanup);

const props = (overrides = {}) => ({
  id: "firm-form",
  open: true,
  yearLabel: "2027-28",
  inputs: DEFAULT_INPUTS,
  onChange: () => {},
  onSubmit: () => {},
  onReset: () => {},
  meta,
  ...overrides,
});
const draw = (overrides) => render(<FirmForm {...props(overrides)} />);
/** The box of a number field, by its key. */
const box = (key) => document.querySelector(`[data-field="${key}"] input`);
/** Open every closed step. */
const openAll = () => {
  for (const toggle of screen.getAllByRole("button", { expanded: false })) fireEvent.click(toggle);
};
const calculate = () => screen.getByRole("button", { name: /Calculat/ });

describe("the firm form's answers", () => {
  it("asks for every one of the service's inputs, once, and starts at its defaults", () => {
    const keys = FORM_FIELDS.map((field) => field.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect([...keys].sort()).toEqual(Object.keys(meta.default_inputs).sort());
    expect(DEFAULT_INPUTS).toEqual(meta.default_inputs);
    expect(FORM_GROUPS.map((group) => group.title)).toEqual(["Your firm", "Sales", "Staff", "Profit", "Investment", "Premises"]);
  });

  it("refuses nothing and warns of nothing for the defaults and every example", () => {
    expect(inputProblems(DEFAULT_INPUTS)).toEqual({});
    expect(inputWarnings(DEFAULT_INPUTS)).toEqual({});
    for (const example of meta.examples) {
      const inputs = { ...DEFAULT_INPUTS, ...example.inputs };
      expect([example.id, inputProblems(inputs)]).toEqual([example.id, {}]);
      expect([example.id, inputWarnings(inputs)]).toEqual([example.id, {}]);
    }
  });

  it("refuses text that is not a number, negative amounts where none can be, part counts and shares over 100%", () => {
    expect(inputProblems({ ...DEFAULT_INPUTS, turnover: "lots" })).toEqual({ turnover: "Enter a number" });
    expect(inputProblems({ ...DEFAULT_INPUTS, turnover: "" })).toEqual({ turnover: "Enter a number" });
    expect(inputProblems({ ...DEFAULT_INPUTS, paybill: -1 })).toEqual({ paybill: "Enter £0 or more" });
    expect(inputProblems({ ...DEFAULT_INPUTS, employees: 2.5 })).toEqual({ employees: "Enter a whole number" });
    expect(inputProblems({ ...DEFAULT_INPUTS, zero_rated_share: 1.2 })).toEqual({ zero_rated_share: "Enter a percentage from 0 to 100" });
    expect(inputProblems({ ...DEFAULT_INPUTS, zero_rated_share: 0.6, reduced_rated_share: 0.5 })).toEqual({
      reduced_rated_share: "Zero-rated, reduced-rate and exempt sales add up to more than 100% of turnover",
    });
    // The service's limits: up to 1,000 associated companies, at least one property
    expect(inputProblems({ ...DEFAULT_INPUTS, associated_companies: 1001 })).toEqual({ associated_companies: "Enter a whole number from 0 to 1,000" });
    expect(inputProblems({ ...DEFAULT_INPUTS, n_properties: 0 })).toEqual({ n_properties: "Enter a whole number from 1 to 100,000" });
    // A third each, typed to two places, is exactly 100%
    expect(inputProblems({ ...DEFAULT_INPUTS, zero_rated_share: 0.3333, reduced_rated_share: 0.3333, exempt_share: 0.3334 })).toEqual({});
  });

  it("takes a loss as a negative profit and an empty optional amount as nothing", () => {
    expect(inputProblems({ ...DEFAULT_INPUTS, profit: -150000 })).toEqual({});
    expect(inputProblems({ ...DEFAULT_INPUTS, profit: "−150,000" })).toEqual({});
    expect(inputProblems({ ...DEFAULT_INPUTS, benefits_in_kind: "" })).toEqual({});
    expect(inputProblems({ ...DEFAULT_INPUTS, non_trading_profits: -1 })).toEqual({ non_trading_profits: "Enter £0 or more" });
  });

  it("warns of answers that look unlikely, without refusing them", () => {
    expect(inputWarnings({ ...DEFAULT_INPUTS, paybill: 0 })).toEqual({
      paybill: "You have employees but no paybill, so employer National Insurance will be £0.",
    });
    expect(inputProblems({ ...DEFAULT_INPUTS, paybill: 0 })).toEqual({});
    expect(inputWarnings({ ...DEFAULT_INPUTS, employees: 12, paybill: 30000 })).toEqual({
      paybill: "That is under £5,000 a year for each employee. Enter the year's pay for all your staff.",
    });
    expect(inputWarnings({ ...DEFAULT_INPUTS, single_director: true, employees: 3 })).toEqual({
      employees: "You said the only employee is a director, but entered more than one employee.",
    });
    expect(inputWarnings({ ...DEFAULT_INPUTS, legal_form: "SOLE_TRADER", associated_companies: 2 })).toEqual({
      associated_companies: "Associated companies change only corporation tax, which a sole trader or partnership does not pay.",
    });
    expect(inputWarnings({ ...DEFAULT_INPUTS, employees: 0, paybill: 50000 })).toEqual({
      employees: "You entered a paybill but no employees. Enter how many people it pays.",
    });
    expect(inputWarnings({ ...DEFAULT_INPUTS, legal_form: "OTHER", associated_companies: 1 })).toHaveProperty("associated_companies");
    // Not warned on a field the page already refuses
    expect(inputWarnings({ ...DEFAULT_INPUTS, paybill: "x" })).toEqual({});
  });
});

describe("the firm form", () => {
  it("renders a field for every input, once every step is open", () => {
    // R&D spending and Northern Ireland show the fields only they need
    draw({ inputs: { ...DEFAULT_INPUTS, rd_spend: 50000, region: "NORTHERN_IRELAND" } });
    openAll();
    const missing = Object.keys(meta.default_inputs).filter((key) => !document.querySelector(`[data-field="${key}"]`));
    expect(missing).toEqual([]);
    expect(screen.getByRole("form", { name: "Your firm" })).toBeTruthy();
  });

  it("numbers its steps, opens the first four, and opens or closes a step from its heading", () => {
    draw();
    const toggles = [...document.querySelectorAll(".household-step-toggle")];
    expect(toggles.map((toggle) => [toggle.querySelector(".household-step-number").textContent, toggle.querySelector(".household-step-title").textContent, toggle.getAttribute("aria-expanded")])).toEqual([
      ["1", "Step 1: Your firm", "true"],
      ["2", "Step 2: Sales", "true"],
      ["3", "Step 3: Staff", "true"],
      ["4", "Step 4: Profit", "true"],
      ["5", "Step 5: Investment", "false"],
      ["6", "Step 6: Premises", "false"],
    ]);
    expect(box("rateable_value")).toBeNull();
    fireEvent.click(toggles[5]);
    expect(box("rateable_value").value).toBe("30,000");
  });

  it("shows each answer in its box: amounts with commas, shares as percentages", () => {
    draw({ inputs: { ...DEFAULT_INPUTS, zero_rated_share: 0.3, profit: -150000 } });
    expect(box("turnover").value).toBe("1,000,000");
    expect(box("zero_rated_share").value).toBe("30");
    expect(box("reduced_rated_share").value).toBe("0");
    expect(box("employees").value).toBe("12");
    expect(box("profit").value).toBe("−150,000");
    expect(document.querySelector('[data-field="zero_rated_share"] .number-suffix').textContent).toBe("%");
    expect(document.querySelector('[data-field="turnover"] .number-prefix').textContent).toBe("£");
  });

  it("writes a percentage as a share from 0 to 1", () => {
    const onChange = vi.fn();
    draw({ onChange });
    fireEvent.change(box("zero_rated_share"), { target: { value: "30" } });
    expect(onChange).toHaveBeenLastCalledWith({ zero_rated_share: 0.3 });
    fireEvent.change(box("exempt_share"), { target: { value: "12.5" } });
    expect(onChange).toHaveBeenLastCalledWith({ exempt_share: 0.125 });
  });

  it("writes amounts as numbers, a loss with a minus, an empty optional box as 0, and text that is no number as typed", () => {
    const onChange = vi.fn();
    draw({ onChange });
    fireEvent.change(box("turnover"), { target: { value: "£1,200,000" } });
    expect(onChange).toHaveBeenLastCalledWith({ turnover: 1200000 });
    fireEvent.change(box("profit"), { target: { value: "−50,000" } });
    expect(onChange).toHaveBeenLastCalledWith({ profit: -50000 });
    fireEvent.change(box("benefits_in_kind"), { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith({ benefits_in_kind: 0 });
    fireEvent.change(box("paybill"), { target: { value: "lots" } });
    expect(onChange).toHaveBeenLastCalledWith({ paybill: "lots" });
    fireEvent.change(box("paybill"), { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith({ paybill: "" });
  });

  it("keeps the text being typed while it is still the answer, and shows a new answer when one arrives", () => {
    function Controlled() {
      const [inputs, setInputs] = useState(DEFAULT_INPUTS);
      return <FirmForm {...props({ inputs, onChange: (changes) => setInputs((was) => ({ ...was, ...changes })), onReset: () => setInputs(DEFAULT_INPUTS) })} />;
    }
    render(<Controlled />);
    fireEvent.change(box("turnover"), { target: { value: "12." } });
    expect(box("turnover").value).toBe("12.");
    fireEvent.change(box("turnover"), { target: { value: "1250000" } });
    expect(box("turnover").value).toBe("1250000");
    // Tidied once the box is left
    fireEvent.blur(box("turnover"));
    expect(box("turnover").value).toBe("1,250,000");
    fireEvent.change(box("turnover"), { target: { value: "12." } });
    // Reset: the box shows the typical value again
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(box("turnover").value).toBe("1,000,000");
  });

  it("steps a count with − and +, writing numbers", () => {
    const onChange = vi.fn();
    draw({ onChange });
    fireEvent.click(screen.getByRole("button", { name: "Employees: more" }));
    expect(onChange).toHaveBeenLastCalledWith({ employees: 13 });
    fireEvent.click(screen.getByRole("button", { name: "Associated companies: less" }));
    expect(onChange).toHaveBeenLastCalledWith({ associated_companies: 0 });
  });

  it("offers meta's legal forms and regions, and asks about a single director only for a company", () => {
    const onChange = vi.fn();
    const { rerender } = draw({ onChange });
    const forms = within(screen.getByRole("radiogroup", { name: "Legal form" }));
    expect(forms.getAllByRole("radio").map((radio) => radio.closest("label").textContent)).toEqual(meta.legal_forms.map((form) => form.label));
    fireEvent.click(forms.getByLabelText("Sole trader"));
    // Leaving a company forgets the single director answer, as the service ignores it
    expect(onChange).toHaveBeenLastCalledWith({ legal_form: "SOLE_TRADER", single_director: false });
    const region = screen.getByLabelText("Region");
    expect(region.value).toBe("LONDON");
    expect(region.options).toHaveLength(meta.regions.length);
    fireEvent.change(region, { target: { value: "SCOTLAND" } });
    expect(onChange).toHaveBeenLastCalledWith({ region: "SCOTLAND" });
    expect(document.querySelector('[data-field="single_director"]')).toBeTruthy();
    rerender(<FirmForm {...props({ onChange, inputs: { ...DEFAULT_INPUTS, legal_form: "SOLE_TRADER" } })} />);
    expect(document.querySelector('[data-field="single_director"]')).toBeNull();
  });

  it("asks for the sector, saying it does not change the taxes, after the legal form", () => {
    const onChange = vi.fn();
    draw({ onChange });
    const sector = screen.getByLabelText("Sector");
    expect(sector.value).toBe(DEFAULT_INPUTS.sector);
    expect([...sector.options].map((option) => option.textContent)).toEqual(meta.sectors.map((row) => row.label));
    expect(document.getElementById(sector.getAttribute("aria-describedby")).textContent).toBe(
      "Its main activity (SIC 2007 section). Used to compare your firm with others; it does not change the taxes.",
    );
    fireEvent.change(sector, { target: { value: "F" } });
    expect(onChange).toHaveBeenLastCalledWith({ sector: "F" });
    const keys = FORM_GROUPS[0].fields.map((field) => field.key);
    expect(keys.indexOf("sector")).toBe(keys.indexOf("legal_form") + 1);
  });

  it("asks whether the firm was in its property before April 2026 only when it has a rateable value", () => {
    const { rerender } = draw();
    openAll();
    expect(screen.getByRole("radiogroup", { name: "In this property before April 2026" })).toBeTruthy();
    rerender(<FirmForm {...props({ inputs: { ...DEFAULT_INPUTS, rateable_value: 0 } })} />);
    expect(document.querySelector('[data-field="property_before_2026"]')).toBeNull();
  });

  it("asks for the district council only in Northern Ireland", () => {
    const { rerender } = draw();
    expect(screen.queryByLabelText("District council")).toBeNull();
    rerender(<FirmForm {...props({ inputs: { ...DEFAULT_INPUTS, region: "NORTHERN_IRELAND" } })} />);
    const district = screen.getByLabelText("District council");
    expect(district.value).toBe(DEFAULT_INPUTS.ni_district);
    expect(district.options).toHaveLength(meta.ni_districts.length);
  });

  it("asks whether the firm is small or medium-sized only when it spends on R&D", () => {
    const { rerender } = draw();
    expect(document.querySelector('[data-field="is_sme"]')).toBeNull();
    rerender(<FirmForm {...props({ inputs: { ...DEFAULT_INPUTS, rd_spend: 1000 } })} />);
    expect(document.querySelector('[data-field="is_sme"]')).toBeTruthy();
  });

  it("calculates and resets", () => {
    const onSubmit = vi.fn();
    const onReset = vi.fn();
    draw({ onSubmit, onReset });
    expect(calculate().textContent).toBe("Calculate→");
    fireEvent.click(calculate());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("says it is calculating, and waits, while running", () => {
    const onSubmit = vi.fn();
    draw({ onSubmit, running: true });
    expect(calculate().textContent).toBe("Calculating…");
    expect(calculate().disabled).toBe(true);
    fireEvent.submit(screen.getByTestId("firm-form"));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("will not calculate while an answer is refused, marks it, and opens its step", () => {
    const onSubmit = vi.fn();
    const inputs = { ...DEFAULT_INPUTS, rateable_value: -5 };
    const problems = inputProblems(inputs);
    expect(problems).toEqual({ rateable_value: "Enter £0 or more" });
    draw({ onSubmit, inputs, problems });
    expect(calculate().disabled).toBe(true);
    fireEvent.submit(screen.getByTestId("firm-form"));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("Check the answers marked below, then press Calculate.")).toBeTruthy();
    // The Premises step is closed at first: it opens to show the answer
    expect(box("rateable_value").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("alert").textContent).toBe("Enter £0 or more");
  });

  it("shows a warning under its field without stopping Calculate", () => {
    const inputs = { ...DEFAULT_INPUTS, paybill: 0 };
    draw({ inputs, warnings: inputWarnings(inputs) });
    expect(document.querySelector('[data-field="paybill"] .field-warning').textContent).toBe(
      "You have employees but no paybill, so employer National Insurance will be £0.",
    );
    expect(calculate().disabled).toBe(false);
  });

  it("is not in the page while closed", () => {
    draw({ open: false });
    expect(screen.queryByTestId("firm-form")).toBeNull();
  });
});

describe("a box's text and its answer", () => {
  it("go both ways", () => {
    expect([textOf(1000000, "money"), textOf(0.3, "percent"), textOf(0.125, "percent"), textOf(-150000, "money"), textOf(12, "count"), textOf("x", "money")]).toEqual([
      "1,000,000",
      "30",
      "12.5",
      "−150,000",
      "12",
      "x",
    ]);
    expect([valueOf("30", "percent"), valueOf("1,000", "money"), valueOf("", "money", true), valueOf("", "money", false), valueOf("1e3", "money")]).toEqual([
      0.3,
      1000,
      0,
      "",
      "1e3",
    ]);
  });
});
