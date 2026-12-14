import { useId, useState } from "react";
import TitleIcon from "../components/TitleIcon";
import useCollapse from "../hooks/useCollapse";
import { MINUS, YEAR_LABEL } from "./firmData";
import { DEFAULT_INPUTS, FORM_GROUPS, numberOf, parseAmount } from "./firmInputs";
import "../components/household/Household.css";

export { FORM_GROUPS } from "./firmInputs";

/**
 * The firm form, as the household calculator's HouseholdForm.jsx: the
 * numbered steps, the same boxes, tiles and selects, Calculate and Reset.
 * Every answer starts at a typical value (meta.default_inputs); the answers
 * go to the firm calculator's service when Calculate is pressed.
 *
 * The answers are the service's inputs, numbers and booleans. A box keeps
 * the text being typed ("12.", "−") while it still reads as the answer it
 * wrote, and writes the number it reads, or the text itself when it reads
 * as none (inputProblems names it). A share of turnover is typed as a
 * percentage and written as a fraction: 30 writes 0.3.
 */

/** A choice as the household form's: joined tiles, one chosen. */
function ChoiceField({ label, options, value, onChange, layout = "segmented", name, hint }) {
  const uid = useId();
  return (
    <div
      className={`choice-field choice-${layout}`}
      role="radiogroup"
      aria-labelledby={`${uid}-label`}
      aria-describedby={hint ? `${uid}-hint` : undefined}
      data-field={name}
    >
      <div className="label-with-info">
        <span id={`${uid}-label`} className="field-label">
          {label}
        </span>
      </div>
      {hint && (
        <p className="field-hint" id={`${uid}-hint`}>
          {hint}
        </p>
      )}
      <div className="choice-tiles" style={{ "--choice-count": options.length }}>
        {options.map((option) => {
          const checked = option.value === value;
          return (
            <label key={String(option.value)} className={`choice-tile ${checked ? "is-checked" : ""}`.trim()} htmlFor={`${uid}-${option.value}`}>
              <input id={`${uid}-${option.value}`} type="radio" name={`${uid}-${name}`} value={String(option.value)} checked={checked} onChange={() => onChange(option.value)} />
              <span className="choice-tile-label">{option.label}</span>
              {option.hint && <span className="choice-tile-hint">{option.hint}</span>}
            </label>
          );
        })}
      </div>
    </div>
  );
}

/** An answer as its box shows it: 1000000 as "1,000,000", a share 0.3 as "30". */
export function textOf(value, kind) {
  if (typeof value !== "number") return String(value ?? "");
  if (kind === "count") return String(value);
  const shown = kind === "percent" ? Math.round(value * 10_000) / 100 : value;
  const text = shown.toLocaleString("en-GB", { maximumFractionDigits: 2, useGrouping: kind === "money" });
  return text.replace("-", MINUS);
}

/** What a box's text writes: the number it reads (a share as a fraction), 0 for an empty optional box, else the text. */
export function valueOf(text, kind, optional) {
  if (text.trim() === "") return optional ? 0 : text;
  const number = parseAmount(text);
  if (!Number.isFinite(number)) return text;
  return kind === "percent" ? number / 100 : number;
}

/** A number as the household form's NumberField: − and + for counts, £ for amounts, % for shares. */
function NumberField({ label, value, onChange, kind, suffix, min, max, hint, problem, warning, name, optional }) {
  const uid = useId();
  const fieldId = `firm-${name}-${uid}`;
  const money = kind === "money";
  const stepper = kind === "count";
  // The text being typed, while the answer is still the one it wrote: Reset
  // or an example's answers replace it
  const [draft, setDraft] = useState(null);
  const text = draft !== null && Object.is(draft.wrote, value) ? draft.text : textOf(value, kind);
  const type = (typed) => {
    const wrote = valueOf(typed, kind, optional);
    setDraft({ text: typed, wrote });
    onChange(wrote);
  };
  const step = (by) => {
    const now = numberOf(value);
    setDraft(null);
    onChange(Math.min(max, Math.max(min, (Number.isFinite(now) ? Math.round(now) : min) + by)));
  };
  const described = [hint && `${fieldId}-hint`, problem && `${fieldId}-error`, warning && `${fieldId}-warning`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={`number-field ${money ? "is-money" : ""}`.trim()} data-field={name}>
      <label className="field-label" htmlFor={fieldId}>
        {label}
      </label>
      <div className={`number-stepper ${stepper ? "" : "no-steppers"}`.trim()}>
        <div className={`number-box ${money ? "is-money" : ""}`.trim()}>
          {money && (
            <span className="number-prefix" aria-hidden="true">
              £
            </span>
          )}
          <input
            id={fieldId}
            type="text"
            inputMode={kind === "count" ? "numeric" : "decimal"}
            autoComplete="off"
            value={text}
            aria-invalid={problem ? true : undefined}
            aria-describedby={described}
            onChange={(event) => type(event.target.value)}
            onBlur={() => setDraft(null)}
          />
        </div>
        {suffix && <span className="number-suffix">{suffix}</span>}
        {stepper && (
          <button type="button" className="stepper-button" aria-label={`${label}: less`} onClick={() => step(-1)}>
            −
          </button>
        )}
        {stepper && (
          <button type="button" className="stepper-button" aria-label={`${label}: more`} onClick={() => step(1)}>
            +
          </button>
        )}
      </div>
      {hint && (
        <p className="field-hint" id={`${fieldId}-hint`}>
          {hint}
        </p>
      )}
      {problem && (
        <p className="field-error" id={`${fieldId}-error`} role="alert">
          {problem}
        </p>
      )}
      {warning && !problem && (
        <p className="field-warning" id={`${fieldId}-warning`} role="status">
          {warning}
        </p>
      )}
    </div>
  );
}

/** A select as the household form's SelectField, with its hint under the label. */
function SelectField({ label, options, value, onChange, name, hint }) {
  const uid = useId();
  const fieldId = `firm-${name}-${uid}`;
  return (
    <div className="select-field" data-field={name}>
      <label className="field-label" htmlFor={fieldId}>
        {label}
      </label>
      {hint && (
        <p className="field-hint" id={`${fieldId}-hint`}>
          {hint}
        </p>
      )}
      <div className="select-box">
        <select id={fieldId} value={value} aria-describedby={hint ? `${fieldId}-hint` : undefined} onChange={(event) => onChange(event.target.value)}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <svg
          className="select-chevron"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </div>
    </div>
  );
}

/** One field of a step, bound to the answers. */
function Field({ field, inputs, update, problems, warnings, meta }) {
  // A field may set others with it (alsoSets): a sole trader has no single director
  const set = (value) => update({ [field.key]: value, ...(field.alsoSets?.(value, inputs) ?? {}) });
  const options = (field.optionsFrom && meta?.[field.optionsFrom]) || field.options;
  let control;
  if (field.kind === "choice") {
    control = <ChoiceField name={field.key} label={field.label} hint={field.hint} options={options} value={inputs[field.key]} onChange={set} layout={field.layout} />;
  } else if (field.kind === "select") {
    control = <SelectField name={field.key} label={field.label} hint={field.hint} options={options} value={inputs[field.key]} onChange={set} />;
  } else {
    control = (
      <NumberField
        name={field.key}
        label={field.label}
        value={inputs[field.key]}
        onChange={set}
        kind={field.kind}
        suffix={field.suffix}
        min={field.min}
        max={field.max}
        optional={field.optional}
        hint={field.hint}
        problem={problems[field.key]}
        warning={warnings[field.key]}
      />
    );
  }
  return (
    <div className="household-field" data-row={field.key}>
      {control}
    </div>
  );
}

/**
 * One numbered step, as the household form's StepGroup: a heading button
 * that opens and closes the step's boxes, its number in a small circle, its
 * one line under the title.
 */
function StepGroup({ group, number, last, open, onToggle, children }) {
  const collapse = useCollapse(open);
  const headId = `firm-step-${group.key}`;
  const hintId = `${headId}-hint`;
  const panelId = `${headId}-panel`;
  return (
    <section
      className={`household-group household-step ${open ? "is-open" : ""}`.trim()}
      role="group"
      aria-labelledby={headId}
      data-step={group.key}
      data-last={last || undefined}
    >
      <h3 className="household-step-heading">
        <button
          type="button"
          className="household-step-head household-step-toggle"
          aria-expanded={open}
          aria-controls={panelId}
          aria-labelledby={headId}
          aria-describedby={hintId}
          onClick={onToggle}
        >
          <span className="household-step-number" aria-hidden="true">
            {number}
          </span>
          <span className="household-step-text">
            <span className="household-step-title" id={headId}>
              <span className="visually-hidden">{`Step ${number}:`}</span> {group.title}
            </span>
            <span className="household-step-hint" id={hintId}>
              {group.hint}
            </span>
          </span>
          <svg
            className="household-more-chevron household-step-chevron"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      </h3>
      {collapse.mounted && (
        <div id={panelId} className={`expander-body household-step-body ${collapse.expanded ? "is-expanded" : ""}`}>
          <div className="expander-inner">
            <div className="household-grid household-grid-step">{children}</div>
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * The form. The answers are the view's (`inputs`, `onChange`), Calculate
 * asks the calculator (`onSubmit`), Reset puts the typical values back
 * (`onReset`). A step holding an answer the page refuses stays open, so the
 * answer can be seen.
 *
 * @param {Object} props
 * @param {string} props.id - The panel's id (the banner's aria-controls)
 * @param {boolean} props.open - Whether the panel is open
 * @param {string} [props.yearLabel] - "2027-28"
 * @param {Object} [props.inputs] - The answers, meta.default_inputs' shape (firmInputs.js)
 * @param {(changes: Object) => void} [props.onChange] - Called with the answers changed, e.g. { zero_rated_share: 0.3 }
 * @param {() => void} [props.onSubmit]
 * @param {() => void} [props.onReset]
 * @param {boolean} [props.running] - A calculation is in flight
 * @param {Object} [props.problems] - inputProblems(inputs): Calculate waits while any
 * @param {Object} [props.warnings] - inputWarnings(inputs)
 * @param {Object} [props.meta] - meta.json: the legal forms and regions offered
 */
export default function FirmForm({
  id,
  open,
  yearLabel = YEAR_LABEL,
  inputs = DEFAULT_INPUTS,
  onChange = () => {},
  onSubmit = () => {},
  onReset = () => {},
  running = false,
  problems = {},
  warnings = {},
  meta = null,
}) {
  const collapse = useCollapse(open);
  const [stepOpen, setStepOpen] = useState(() => Object.fromEntries(FORM_GROUPS.map((group) => [group.key, Boolean(group.open)])));
  if (!collapse.mounted) return null;
  const blocked = Object.keys(problems).length > 0;
  return (
    <div id={id} className={`expander-body household-form-panel ${collapse.expanded ? "is-expanded" : ""}`} data-open={open}>
      <div className="expander-inner">
        <form
          className="card household-form"
          aria-label="Your firm"
          data-testid="firm-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!running && !blocked) onSubmit();
          }}
        >
          <div className="household-form-header">
            <div className="household-form-title">
              <h2>
                <TitleIcon name="building" />
                Your firm
              </h2>
              <p>{`Every answer starts at a typical value. Change any of them, then press Calculate. Amounts are for ${yearLabel} and exclude VAT.`}</p>
            </div>
            <div className="household-header-actions">
              <button type="button" className="reset-answers-button" onClick={onReset}>
                Reset
              </button>
              <button
                type="submit"
                className={`calculate-button ${running ? "is-busy" : ""}`.trim()}
                disabled={running || blocked}
                aria-disabled={running || blocked}
                aria-busy={running || undefined}
              >
                {running ? (
                  <>
                    <span className="calculate-spinner" aria-hidden="true" />
                    Calculating…
                  </>
                ) : (
                  <>
                    Calculate
                    <span className="calculate-arrow" aria-hidden="true">
                      →
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
          {blocked && (
            <p className="household-form-problems" role="status">
              Check the answers marked below, then press Calculate.
            </p>
          )}
          <div className="household-fields">
            {FORM_GROUPS.map((group, index) => {
              const fields = group.fields.filter((field) => !field.shown || field.shown(inputs));
              const holdsProblem = fields.some((field) => problems[field.key]);
              return (
                <StepGroup
                  key={group.key}
                  group={group}
                  number={index + 1}
                  last={index === FORM_GROUPS.length - 1}
                  open={stepOpen[group.key] || holdsProblem}
                  onToggle={() => setStepOpen((was) => ({ ...was, [group.key]: !(was[group.key] || holdsProblem) }))}
                >
                  {fields.map((field) => (
                    <Field key={field.key} field={field} inputs={inputs} update={onChange} problems={problems} warnings={warnings} meta={meta} />
                  ))}
                </StepGroup>
              );
            })}
          </div>
        </form>
      </div>
    </div>
  );
}
