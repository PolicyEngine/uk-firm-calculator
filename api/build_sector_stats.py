"""Sector distributions for "Where your firm sits".

Runs the draft 2027-28 firm rules once over a firm file weighted to UK
businesses registered for VAT or PAYE, and writes api/data/sector_stats.json: for each SIC section and for
all firms, the weighted percentiles of size, margin and tax measures, the
size-band shares and the sector's tax mix.

Usage:
    FIRM_SAMPLE=/path/to/uk_firms.parquet [FIRM_SOURCE="..."] python api/build_sector_stats.py

FIRM_SAMPLE is a firm table from the PolicyEngine microcosm UK firm build.
The committed sector_stats.json came from a draft build (headcount matched
to turnover) that is not released; FIRM_SOURCE sets the source line the
page shows.
"""
import json, sys, time
import numpy as np, pandas as pd
from policyengine_uk import Microsimulation
from policyengine_uk.data import UKSingleYearDataset

import os
SAMPLE = os.environ.get("FIRM_SAMPLE")
if not SAMPLE:
    sys.exit("Set FIRM_SAMPLE to a UK firm table (parquet) from the microcosm firm build")
SOURCE = os.environ.get("FIRM_SOURCE", "PolicyEngine draft UK firm data, local build with headcount matched to turnover (tier 2 step T10p, seed 42; not released, failed one pre-registered check); weighted to UK businesses registered for VAT or PAYE; firm inputs 2024-25, not uprated; taxes under the 2027-28 draft rules")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "sector_stats.json")
YEAR = 2027
SECTIONS = {
    "A": "Agriculture, forestry and fishing", "B": "Mining and quarrying", "C": "Manufacturing",
    "D": "Electricity and gas", "E": "Water and waste", "F": "Construction",
    "G": "Wholesale and retail", "H": "Transport and storage", "I": "Accommodation and food",
    "J": "Information and communication", "K": "Finance and insurance", "L": "Real estate",
    "M": "Professional and scientific", "N": "Administrative and support", "O": "Public administration",
    "P": "Education", "Q": "Health and social work", "R": "Arts and recreation", "S": "Other services",
}
TAX_PARTS = {
    "corporation_tax": ["corporation_tax"],
    "employer_ni": ["firm_employer_ni", "firm_class_1a_ni", "firm_off_payroll_employer_ni",
                    "firm_termination_award_class_1a_ni", "firm_class_1b_ni"],
    "apprenticeship_levy": ["apprenticeship_levy"],
    "business_rates": ["firm_business_rates"],
}

t0 = time.time()
raw = pd.read_parquet(SAMPLE)
probe = Microsimulation(dataset=UKSingleYearDataset(
    person=pd.DataFrame({"person_id": [1], "person_benunit_id": [1], "person_household_id": [1], "age": [40]}),
    benunit=pd.DataFrame({"benunit_id": [1]}),
    household=pd.DataFrame({"household_id": [1], "household_weight": [1.0], "region": "LONDON", "rent": [0.0], "tenure_type": "OWNED_OUTRIGHT", "council_tax": [0.0], "corporate_sector_wealth": [1.0]}),
    firm=pd.DataFrame({"firm_id": [1], "firm_weight": [1.0]}), fiscal_year=YEAR))
firm_vars = {n for n, v in probe.tax_benefit_system.variables.items() if v.entity.key == "firm"}
del probe
firm = raw[[c for c in raw.columns if c in firm_vars]].copy()
ds = UKSingleYearDataset(
    person=pd.DataFrame({"person_id": [1], "person_benunit_id": [1], "person_household_id": [1], "age": [40]}),
    benunit=pd.DataFrame({"benunit_id": [1]}),
    household=pd.DataFrame({"household_id": [1], "household_weight": [1.0], "region": "LONDON", "rent": [0.0], "tenure_type": "OWNED_OUTRIGHT", "council_tax": [0.0], "corporate_sector_wealth": [1.0]}),
    firm=firm, fiscal_year=YEAR)
sim = Microsimulation(dataset=ds)
calc = lambda v: np.asarray(sim.populations["firm"](v, YEAR), dtype=np.float64)
taxes = {k: sum(calc(v) for v in vs) for k, vs in TAX_PARTS.items()}
firm_tax = calc("firm_tax"); vat = calc("firm_vat")
borne = firm_tax - vat
print("sim seconds", round(time.time() - t0, 1), file=sys.stderr)

df = pd.DataFrame({
    "w": raw["firm_weight"].to_numpy(float), "section": raw["firm_sic_section"].astype(str).to_numpy(),
    "turnover": raw["firm_turnover"].to_numpy(float), "employees": raw["firm_employees"].to_numpy(float),
    "paybill": raw["firm_paybill"].to_numpy(float), "profit": raw["firm_taxable_trading_profit"].to_numpy(float),
    "rv": raw["firm_rateable_value"].to_numpy(float), "legal": raw["firm_legal_form"].astype(str).to_numpy(),
    "borne": borne, "vat": vat, **{f"tax_{k}": v for k, v in taxes.items()},
})
# Each measure: (column or function, filter), as the page compares the firm on it
pos = lambda s: s > 0
MEASURES = {
    "turnover": (lambda d: d.turnover, lambda d: d.turnover > 0),
    "employees": (lambda d: d.employees, lambda d: d.employees >= 0),
    "paybill": (lambda d: d.paybill, lambda d: d.paybill > 0),
    "profit_margin": (lambda d: d.profit / d.turnover, lambda d: d.turnover > 0),
    "pay_share": (lambda d: d.paybill / d.turnover, lambda d: (d.turnover > 0) & (d.paybill > 0)),
    "turnover_per_employee": (lambda d: d.turnover / d.employees, lambda d: (d.employees > 0) & (d.turnover > 0)),
    "tax_share_turnover": (lambda d: d.borne / d.turnover, lambda d: d.turnover > 0),
    "tax_per_employee": (lambda d: d.borne / d.employees, lambda d: d.employees > 0),
    "ct_effective_rate": (lambda d: d.tax_corporation_tax / d.profit, lambda d: (d.profit > 0) & (d.legal == "COMPANY")),
    "taxes_borne": (lambda d: d.borne, lambda d: d.turnover > 0),
}
P = np.arange(1, 100)


def wquant(x, w, q):
    o = np.argsort(x); x, w = x[o], w[o]
    c = np.cumsum(w) - 0.5 * w
    return np.interp(q / 100 * w.sum(), c, x)


def stats(d):
    out = {"firms": float(d.w.sum()), "sample_firms": int(len(d))}
    bands = [(0, 0, "0"), (1, 9, "1-9"), (10, 49, "10-49"), (50, 249, "50-249"), (250, 1e12, "250+")]
    out["size_bands"] = {lab: float(d.w[(d.employees >= lo) & (d.employees <= hi)].sum() / d.w.sum()) for lo, hi, lab in bands}
    mix = {k: float((d[f"tax_{k}"] * d.w).sum()) for k in TAX_PARTS}
    out["tax_totals"] = {**mix, "borne": float((d.borne * d.w).sum()), "vat": float((d.vat * d.w).sum()),
                         "turnover": float((d.turnover * d.w).sum())}
    out["percentiles"] = {}
    for name, (f, keep) in MEASURES.items():
        m = keep(d).to_numpy()
        if m.sum() < 30:
            continue
        x = f(d).to_numpy()[m]; w = d.w.to_numpy()[m]
        ok = np.isfinite(x); x, w = x[ok], w[ok]
        out["percentiles"][name] = {"p": [round(float(v), 6) for v in wquant(x, w, P)], "n": int(len(x)),
                                    "firms": float(w.sum())}
    return out


result = {"year": YEAR, "source": SOURCE,
          "sample": SAMPLE.split("/")[-1], "sections": {"ALL": {"label": "All UK firms", **stats(df)}}}
for code, label in SECTIONS.items():
    d = df[df.section == code]
    if len(d) >= 100:
        result["sections"][code] = {"label": label, **stats(d)}
json.dump(result, open(OUT, "w"))
a = result["sections"]["ALL"]
print("firms", round(a["firms"]), "borne £bn", round(a["tax_totals"]["borne"] / 1e9, 1), "CT", round(a["tax_totals"]["corporation_tax"] / 1e9, 1),
      "NI", round(a["tax_totals"]["employer_ni"] / 1e9, 1), "rates", round(a["tax_totals"]["business_rates"] / 1e9, 1), "vat", round(a["tax_totals"]["vat"] / 1e9, 1))
print({k: (v["sample_firms"], round(v["firms"])) for k, v in result["sections"].items()})
print("total seconds", round(time.time() - t0, 1))
