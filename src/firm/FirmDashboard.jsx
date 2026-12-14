"use client";

// The firm calculator page: the Scottish Budget 2027-28 dashboard's band
// (PolicyEngine's mark and the title) and view tab (components/Dashboard.jsx),
// with four tabs, the firm rules, the calculator (open first), its firm data and its methodology, under current law
// in 2027-28. No policies: the band has no pills, as the Budget page's compact band.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import ViewTabs from "../components/ViewTabs";
import TitleMark from "../components/HomeButton";
import { DisplayYearsContext } from "../utils/displayYears";
import useScrollReveal from "../hooks/useScrollReveal";
import { useBandHidden, useTabsStuck } from "../hooks/useStickyBars";
import FirmView from "./FirmView";
import FirmMethodView from "./FirmMethodView";
import FirmDataView from "./FirmDataView";
import FirmRulesView from "./FirmRulesView";
import { fetchMeta, YEAR, YEAR_LABEL } from "./firmData";


const VIEWS = [
  { value: "rules", label: "Firm rules" },
  { value: "calculator", label: "Firm calculator" },
  { value: "data", label: "Firm data" },
  { value: "methodology", label: "Methodology" },
];
const VIEW_KEYS = VIEWS.map((view) => view.value);
const tabId = (view) => `tab-${view}`;
const panelId = (view) => `panel-${view}`;

export default function FirmDashboard() {
  const [meta, setMeta] = useState(null);
  const [metaError, setMetaError] = useState(null);
  useEffect(() => {
    fetchMeta().then(setMeta).catch((error) => setMetaError(error.message));
  }, []);

  // The tab open (?tab=), each kept mounted once opened
  const [activeTab, setActiveTab] = useState("calculator");
  const [visited, setVisited] = useState(["calculator"]);
  if (!visited.includes(activeTab)) setVisited([...visited, activeTab]);
  useLayoutEffect(() => {
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (VIEW_KEYS.includes(tab)) setActiveTab(tab);
  }, []);
  const changeTab = (tab) => {
    setActiveTab(tab);
    const params = new URLSearchParams(window.location.search);
    params.set("tab", tab);
    window.history.replaceState({}, "", `${window.location.pathname}?${params}`);
  };

  const appRef = useRef(null);
  const mainRef = useRef(null);
  const titleSentinelRef = useRef(null);
  const tabsSentinelRef = useRef(null);
  useScrollReveal(mainRef);
  const tabsStuck = useTabsStuck(tabsSentinelRef, appRef);
  const bandHidden = useBandHidden(titleSentinelRef);

  return (
    <DisplayYearsContext.Provider value={[{ year: YEAR, label: YEAR_LABEL }]}>
      <div
        className="app"
        ref={appRef}
        data-band="compact"
        data-tabs-stuck={tabsStuck ? "" : undefined}
        data-band-hidden={bandHidden ? "" : undefined}
      >
        <div className="main-content" ref={mainRef}>
          <div ref={titleSentinelRef} className="title-sentinel" aria-hidden="true" />
          <div className={`title-row ${tabsStuck ? "is-stuck" : ""}`}>
            <div className="title-head">
              <TitleMark />
              <h1>UK firm analysis dashboard</h1>
            </div>
          </div>
          <div ref={tabsSentinelRef} className="view-tabs-sentinel" aria-hidden="true" />
          <ViewTabs tabs={VIEWS} value={activeTab} onChange={changeTab} tabId={tabId} panelId={panelId} />
          <div className="view-stage">
            <div className="view-panels">
              {metaError && (
                <div className="results-container">
                  <p className="household-api-error" role="alert">
                    The firm calculator service is not answering ({metaError}). Start it with the firm-api launch
                    entry (api/server.py, port 3062).
                  </p>
                </div>
              )}
              {meta &&
                VIEWS.filter(({ value }) => visited.includes(value)).map(({ value }) => (
                  <div
                    key={value}
                    id={panelId(value)}
                    role="tabpanel"
                    aria-labelledby={tabId(value)}
                    className="tab-panel"
                    hidden={value !== activeTab}
                  >
                    {value === "calculator" && <FirmView meta={meta} />}
                    {value === "data" && <FirmDataView />}
                    {value === "rules" && <FirmRulesView meta={meta} />}
                    {value === "methodology" && <FirmMethodView meta={meta} />}
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>
    </DisplayYearsContext.Provider>
  );
}
