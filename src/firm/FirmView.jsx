import { useEffect, useMemo, useRef, useState } from "react";
import FirmCards from "./FirmCards";
import FirmForm from "./FirmForm";
import FirmResult from "./FirmResult";
import AcrossProfit from "./AcrossProfit";
import FirmSectorPosition from "./FirmSectorPosition";
import useFirmImpact from "./useFirmImpact";
import { DEFAULT_INPUTS, inputProblems, inputWarnings } from "./firmInputs";
import { fetchExamples, STATIC, YEAR_LABEL } from "./firmData";
import { land } from "../components/household/householdScroll";
import "../components/household/Household.css";

const FORM_PANEL_ID = "firm-form-panel";

/**
 * The firm calculator, in the household calculator's design
 * (views/HouseholdView.jsx): "Choose a firm" with the "Enter your own firm"
 * banner and a card for each example, folding into chips once one is
 * chosen; the form under them; then the chosen firm's result, its taxes
 * and how they vary across profit. One firm at a time: choosing an example
 * closes the form, and Your firm puts the example's result away.
 *
 * Current law in 2027-28 only: there are no policies, so each figure is
 * what the firm pays, not a change.
 */
export default function FirmView({ meta }) {
  const [examples, setExamples] = useState({ status: "loading", list: [] });
  const [exampleId, setExampleId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [inputs, setInputs] = useState(DEFAULT_INPUTS);
  const [sweep, setSweep] = useState("profit");
  const problems = useMemo(() => inputProblems(inputs), [inputs]);
  const warnings = useMemo(() => inputWarnings(inputs), [inputs]);
  const result = useFirmImpact();

  // The example cards, under current law
  useEffect(() => {
    let live = true;
    fetchExamples()
      .then((data) => live && setExamples({ status: "done", list: data.examples }))
      .catch((error) => live && setExamples({ status: "error", list: [], error: error.message }));
    return () => {
      live = false;
    };
  }, []);

  const example = examples.list.find((row) => row.id === exampleId) ?? null;
  const asked = result.submitted !== null;
  const sameAnswers = asked && !exampleId && JSON.stringify(result.submitted.inputs) === JSON.stringify(inputs);
  const stale = asked && !exampleId && !sameAnswers;

  // What the last press opened, brought into view once laid out
  const [landing, setLanding] = useState(null);
  const layoutRef = useRef(null);
  useEffect(() => {
    if (!landing) return undefined;
    let stop = () => {};
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        stop = land(layoutRef.current, landing);
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      stop();
    };
  }, [landing]);

  const chooseExample = (id) => {
    const chosen = examples.list.find((row) => row.id === id);
    setExampleId(id);
    setFormOpen(false);
    if (chosen) result.calculate(chosen.inputs, sweep);
    setLanding({ on: "result", focus: true });
  };
  const chooseYours = () => {
    if (exampleId) result.reset();
    setExampleId(null);
    setFormOpen(!formOpen);
    setLanding(formOpen ? null : { on: "form" });
  };
  const calculate = () => {
    result.calculate(inputs, sweep);
    setLanding({ on: "result" });
  };

  // Another amount to sweep across: the firm shown is asked for again
  const changeSweep = (next) => {
    setSweep(next);
    if (result.submitted) result.calculate(result.submitted.inputs, next);
  };

  // The last answer stays in view while the next is worked out (a policy or
  // the sweep moved); a new firm starts afresh (useFirmImpact clears it)
  const data = result.status === "error" ? null : result.data;
  const yoursTotal = !exampleId && data && !stale ? data.totals.borne.baseline : null;
  const title = example ? example.title : "Your firm";

  return (
    <div className="results-container household-calculator firm-calculator" data-testid="firm-view">
      <FirmCards
        examples={examples.list}
        loading={examples.status === "loading"}
        error={examples.error}
        value={exampleId}
        onChoose={chooseExample}
        formOpen={formOpen}
        formId={formOpen ? FORM_PANEL_ID : undefined}
        onYours={STATIC ? null : chooseYours}
        yoursTotal={yoursTotal}
        yoursSelected={exampleId === null && (formOpen || asked)}
        chosen={exampleId !== null || formOpen || asked}
        yearLabel={YEAR_LABEL}
      />
      <div className="household-layout" ref={layoutRef}>
        <FirmForm
          id={FORM_PANEL_ID}
          open={formOpen}
          yearLabel={YEAR_LABEL}
          inputs={inputs}
          onChange={(changes) => setInputs((was) => ({ ...was, ...changes }))}
          onSubmit={calculate}
          onReset={() => setInputs(DEFAULT_INPUTS)}
          running={result.status === "loading"}
          problems={problems}
          warnings={warnings}
          meta={meta}
        />
        {(asked || exampleId) && (
          <>
            <FirmResult
              result={data}
              title={title}
              description={`${example ? example.title : "Your firm"}: what the firm pays in tax in ${YEAR_LABEL}, tax by tax.`}
              yearLabel={YEAR_LABEL}
              status={result.status}
              error={result.error}
              stale={stale}
            />
            {data && (
              // The household result's spacing: details under the result card
              <div className="household-results firm-details">
                <div className="single-year-details">
                  {/* Where the firm sits in its sector, as the household's Where you sit; the full table is a fold in the result card */}
                  {data?.position && <FirmSectorPosition result={data} yearLabel={YEAR_LABEL} />}
                  <AcrossProfit
                    result={data}
                    sweep={sweep}
                    onSweepChange={changeSweep}
                    yearLabel={YEAR_LABEL}
                    loading={result.status === "loading"}
                  />
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
