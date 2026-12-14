import { useCallback, useRef, useState } from "react";
import { fetchFirm } from "./firmData";

/**
 * One firm's result from the calculator service, the firm counterpart of
 * the household calculator's useHouseholdImpact: the last request wins, an
 * earlier answer arriving late is dropped. `submitted` is what was asked
 * for ({inputs, sweep}), so the page can tell when the form's
 * answers have moved since.
 */
export default function useFirmImpact() {
  const [state, setState] = useState({ status: "idle", data: null, error: null, submitted: null });
  const latest = useRef(0);
  const calculate = useCallback(async (inputs, sweep = "profit") => {
    const ticket = ++latest.current;
    const submitted = { inputs, sweep };
    setState((was) => {
      const sameFirm = was.submitted && JSON.stringify(was.submitted.inputs) === JSON.stringify(inputs);
      return { status: "loading", data: sameFirm ? was.data : null, error: null, submitted };
    });
    try {
      const data = await fetchFirm(inputs, sweep);
      if (ticket === latest.current) setState({ status: "done", data, error: null, submitted });
    } catch (error) {
      if (ticket === latest.current) setState({ status: "error", data: null, error: error.message, submitted });
    }
  }, []);
  const reset = useCallback(() => {
    latest.current += 1;
    setState({ status: "idle", data: null, error: null, submitted: null });
  }, []);
  return { ...state, calculate, reset };
}
