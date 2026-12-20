"""Firm calculator service: one UK firm's taxes under current law and a reform.

The firm counterpart of the Scottish Budget dashboard's household service
(src/scottish_budget/api.py there). It runs on the draft policyengine-uk firm
rules (#2940 and the PRs stacked on it, up to firm-statutory-costs at
c54f7b387, with #3134 merged in at 5cfc9b5d0) and is local only.

Totals follow the model's own aggregates:
  - taxes the firm is liable for, excluding VAT = firm_tax - firm_vat
    (the "borne" total below; it is liability, not the model's
    firm_borne_tax, the taxes borne through prices, which the form's inputs
    cannot drive)
  - VAT the firm pays over = firm_vat (net output VAT, collected from customers)
  - all taxes = firm_tax

Two other figures sit beside the totals, never inside them: the employer's
minimum pension contribution (a cost set by law, not a tax) and, for sole
traders and partnerships, the owners' illustrative income tax and NI on the
profit (the household model counts that tax, so it is not a firm total).
"""

from __future__ import annotations

import copy
from functools import lru_cache
from typing import Any, Mapping

import numpy as np
from policyengine_uk import Simulation
from policyengine_uk.system import system

YEAR = 2027
YEAR_LABEL = "2027-28"
# Parameters are read at the start of the tax year the model's YEAR uses
INSTANT = f"{YEAR}-06-01"

ENGLISH_REGIONS = {
    "NORTH_EAST", "NORTH_WEST", "YORKSHIRE", "EAST_MIDLANDS", "WEST_MIDLANDS",
    "EAST_OF_ENGLAND", "LONDON", "SOUTH_EAST", "SOUTH_WEST",
}

REGIONS = [
    ("LONDON", "London"), ("SOUTH_EAST", "South East"), ("SOUTH_WEST", "South West"),
    ("EAST_OF_ENGLAND", "East of England"), ("EAST_MIDLANDS", "East Midlands"),
    ("WEST_MIDLANDS", "West Midlands"), ("YORKSHIRE", "Yorkshire and the Humber"),
    ("NORTH_WEST", "North West"), ("NORTH_EAST", "North East"), ("WALES", "Wales"),
    ("SCOTLAND", "Scotland"), ("NORTHERN_IRELAND", "Northern Ireland"),
]
LEGAL_FORMS = [("COMPANY", "Limited company"), ("SOLE_TRADER", "Sole trader"),
               ("PARTNERSHIP", "Partnership"), ("OTHER", "Other (unincorporated)")]
# SIC 2007 sections, for "Where your firm sits" (not a model input)
SECTORS = [
    ("A", "Agriculture, forestry and fishing"), ("B", "Mining and quarrying"), ("C", "Manufacturing"),
    ("D", "Electricity and gas supply"), ("E", "Water supply and waste"), ("F", "Construction"),
    ("G", "Wholesale and retail trade"), ("H", "Transport and storage"), ("I", "Accommodation and food"),
    ("J", "Information and communication"), ("K", "Finance and insurance"), ("L", "Real estate"),
    ("M", "Professional, scientific and technical"), ("N", "Administrative and support services"),
    ("O", "Public administration"), ("P", "Education"), ("Q", "Health and social work"),
    ("R", "Arts, entertainment and recreation"), ("S", "Other services"),
]
NI_DISTRICTS = [
    ("ANTRIM_AND_NEWTOWNABBEY", "Antrim and Newtownabbey"), ("ARDS_AND_NORTH_DOWN", "Ards and North Down"),
    ("ARMAGH_CITY_BANBRIDGE_AND_CRAIGAVON", "Armagh City, Banbridge and Craigavon"), ("BELFAST", "Belfast"),
    ("CAUSEWAY_COAST_AND_GLENS", "Causeway Coast and Glens"), ("DERRY_CITY_AND_STRABANE", "Derry City and Strabane"),
    ("FERMANAGH_AND_OMAGH", "Fermanagh and Omagh"), ("LISBURN_AND_CASTLEREAGH", "Lisburn and Castlereagh"),
    ("MID_AND_EAST_ANTRIM", "Mid and East Antrim"), ("MID_ULSTER", "Mid Ulster"),
    ("NEWRY_MOURNE_AND_DOWN", "Newry, Mourne and Down"),
]

# ---------------------------------------------------------------- policies
# An illustrative reform, not announced policy: each is one parameter, and the
# reader can change its value or leave it out.
POLICIES = [
    {
        "id": "ct_main_rate", "label": "Corporation tax main rate",
        "short": "CT main rate", "parameter": "gov.hmrc.corporation_tax.main_rate",
        "unit": "rate", "value": 0.27, "step": 0.005, "min": 0, "max": 0.5,
        "description": "The rate on profits above £250,000. Marginal relief tapers between the small profits rate and this rate from £50,000 to £250,000.",
        "category": "Corporation tax",
    },
    {
        "id": "employer_ni_rate", "label": "Employer National Insurance rate",
        "short": "Employer NI rate", "parameter": "gov.hmrc.national_insurance.class_1.rates.employer",
        "unit": "rate", "value": 0.16, "step": 0.005, "min": 0, "max": 0.3,
        "description": "Secondary Class 1 rate on each employee's pay above the secondary threshold.",
        "category": "Employer National Insurance",
    },
    {
        "id": "employment_allowance", "label": "Employment Allowance",
        "short": "Employment Allowance", "parameter": "gov.hmrc.national_insurance.employment_allowance.amount",
        "unit": "gbp", "value": 12_000, "step": 500, "min": 0, "max": 50_000,
        "description": "The yearly amount an eligible employer can take off its employer National Insurance bill.",
        "category": "Employer National Insurance",
    },
    {
        "id": "small_business_multiplier", "label": "Small business rates multiplier (England)",
        "short": "Small business multiplier", "parameter": "gov.hmrc.business_rates.multipliers.small_business",
        "unit": "pence", "value": 0.42, "step": 0.005, "min": 0, "max": 1,
        "description": "Pence per pound of rateable value for English properties below £51,000 that are not retail, hospitality or leisure.",
        "category": "Business rates",
    },
    {
        "id": "vat_threshold", "label": "VAT registration threshold",
        "short": "VAT threshold", "parameter": "gov.hmrc.vat.registration.threshold",
        "unit": "gbp", "value": 100_000, "step": 1_000, "min": 0, "max": 500_000,
        "description": "Taxable turnover above which a business must register for VAT.",
        "category": "VAT",
    },
]
POLICY_BY_ID = {p["id"]: p for p in POLICIES}

# Parameters the reader can't change but that the page quotes (current law)
QUOTED = {
    "small_profits_rate": "gov.hmrc.corporation_tax.small_profits_rate",
    "vat_rate": "gov.hmrc.vat.standard_rate",
    "secondary_threshold_weekly": "gov.hmrc.national_insurance.class_1.thresholds.secondary_threshold",
    "levy_rate": "gov.hmrc.apprenticeship_levy.rate",
    "levy_allowance": "gov.hmrc.apprenticeship_levy.allowance",
    "standard_multiplier": "gov.hmrc.business_rates.multipliers.standard",
}


def parameter_value(path: str, instant: str = INSTANT) -> float:
    return float(system.parameters.get_child(path)(instant))


def current_law_values() -> dict:
    out = {p["id"]: parameter_value(p["parameter"]) for p in POLICIES}
    out.update({k: parameter_value(v) for k, v in QUOTED.items()})
    return out


def reform_dict(policies: Mapping[str, float] | None) -> dict | None:
    if not policies:
        return None
    reform = {}
    for pid, value in policies.items():
        policy = POLICY_BY_ID.get(pid)
        if policy is None:
            raise ValueError(f"Unknown policy: {pid}")
        value = float(value)
        if not policy["min"] <= value <= policy["max"]:
            raise ValueError(f"{policy['label']} must be between {policy['min']} and {policy['max']}")
        reform[policy["parameter"]] = {f"{YEAR}-01-01.{YEAR + 10}-12-31": value}
    return reform


# ------------------------------------------------------------------ inputs
DEFAULT_INPUTS: dict[str, Any] = {
    "legal_form": "COMPANY",
    "sector": "M",
    "region": "LONDON",
    "ni_district": "BELFAST",
    "single_director": False,
    "associated_companies": 0,
    "charity": False,
    "turnover": 1_000_000.0,
    "zero_rated_share": 0.0,
    "reduced_rated_share": 0.0,
    "exempt_share": 0.0,
    "vatable_purchases": 400_000.0,
    "voluntarily_registered": False,
    "employees": 12,
    "paybill": 420_000.0,
    "claims_employment_allowance": True,
    "benefits_in_kind": 0.0,
    "profit": 120_000.0,
    "non_trading_profits": 0.0,
    "losses_brought_forward": 0.0,
    "rd_spend": 0.0,
    "is_sme": True,
    "plant_machinery": 0.0,
    "special_rate_plant": 0.0,
    "structures": 0.0,
    "rateable_value": 30_000.0,
    "rhl_property": False,
    "n_properties": 1,
    "occupied": True,
    "property_before_2026": True,
}

NUMBER_LIMITS = {
    "associated_companies": (0, 1_000), "turnover": (0, 1e11), "zero_rated_share": (0, 1),
    "reduced_rated_share": (0, 1), "exempt_share": (0, 1), "vatable_purchases": (0, 1e11),
    "employees": (0, 1_000_000), "paybill": (0, 1e11), "benefits_in_kind": (0, 1e10),
    "profit": (-1e11, 1e11), "non_trading_profits": (-1e10, 1e10), "losses_brought_forward": (0, 1e11),
    "rd_spend": (0, 1e11), "plant_machinery": (0, 1e11), "special_rate_plant": (0, 1e11),
    "structures": (0, 1e11), "rateable_value": (0, 1e10), "n_properties": (1, 100_000),
}
CHOICES = {"legal_form": {k for k, _ in LEGAL_FORMS}, "region": {k for k, _ in REGIONS},
           "sector": {k for k, _ in SECTORS}, "ni_district": {k for k, _ in NI_DISTRICTS}}
INTEGERS = {"associated_companies", "employees", "n_properties"}
BOOLS = {"single_director", "charity", "voluntarily_registered", "claims_employment_allowance",
         "is_sme", "rhl_property", "occupied", "property_before_2026"}


def clean_inputs(raw: Mapping[str, Any]) -> dict:
    """Checked inputs: numbers must be numbers, yes/no answers true or false,
    choices one of the listed values. Anything else is a ValueError (400)."""
    if not isinstance(raw, Mapping):
        raise ValueError("inputs must be an object")
    unknown = set(raw) - set(DEFAULT_INPUTS)
    if unknown:
        raise ValueError(f"Unknown firm inputs: {sorted(unknown)}")
    x = {**DEFAULT_INPUTS, **{k: v for k, v in raw.items() if v is not None and v != ""}}
    for key, (lo, hi) in NUMBER_LIMITS.items():
        value = x[key]
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError(f"{key} must be a number")
        value = float(value)
        if not np.isfinite(value) or value < lo or value > hi:
            raise ValueError(f"{key} must be between {lo:,.0f} and {hi:,.0f}")
        if key in INTEGERS and value != int(value):
            raise ValueError(f"{key} must be a whole number")
        x[key] = int(value) if key in INTEGERS else value
    for key, allowed in CHOICES.items():
        if not isinstance(x[key], str) or x[key] not in allowed:
            raise ValueError(f"{key} must be one of {sorted(allowed)}")
    for key in BOOLS:
        if not isinstance(x[key], bool):
            raise ValueError(f"{key} must be true or false")
    if x["zero_rated_share"] + x["reduced_rated_share"] + x["exempt_share"] > 1 + 1e-9:
        raise ValueError("Zero-rated, reduced-rated and exempt shares add up to more than 100%")
    # Only a company can be a single-director company
    if x["legal_form"] != "COMPANY":
        x["single_director"] = False
    return x


def rates_relief_class(x: Mapping[str, Any]) -> str:
    """The property class for the Scottish and Welsh retail, hospitality and
    leisure reliefs (ignored in England and Northern Ireland)."""
    if not x["rhl_property"]:
        return "NONE"
    return "RESTAURANT" if x["sector"] == "I" else "RETAIL_LEISURE_OTHER"


def firm_values(x: Mapping[str, Any], vat_rate: float) -> dict:
    """Model inputs for one firm, from cleaned friendly inputs."""
    turnover = x["turnover"]
    zero, reduced, exempt = x["zero_rated_share"], x["reduced_rated_share"], x["exempt_share"]
    region = x["region"]
    return {
        "firm_legal_form": x["legal_form"],
        "firm_region": region,
        "firm_northern_ireland_district": x["ni_district"],
        "firm_in_england": region in ENGLISH_REGIONS,
        "firm_is_single_director_company": x["single_director"],
        "firm_n_associated_companies": int(x["associated_companies"]),
        "firm_is_charity": x["charity"],
        "firm_turnover": turnover,
        "firm_standard_rated_supplies": turnover * (1 - zero - reduced - exempt),
        "firm_reduced_rated_supplies": turnover * reduced,
        "firm_zero_rated_supplies": turnover * zero,
        "firm_exempt_supplies": turnover * exempt,
        "firm_input_costs": x["vatable_purchases"],
        # VAT on purchases at the standard rate in force in this scenario
        "firm_input_vat": x["vatable_purchases"] * vat_rate,
        "firm_vat_voluntarily_registered": x["voluntarily_registered"],
        "firm_employees": int(round(x["employees"])),
        "firm_paybill": x["paybill"],
        "firm_claims_employment_allowance": x["claims_employment_allowance"],
        "firm_class_1a_benefits": x["benefits_in_kind"],
        "firm_taxable_trading_profit": x["profit"],
        "firm_non_trading_profits": x["non_trading_profits"],
        "firm_losses_brought_forward": x["losses_brought_forward"],
        "firm_qualifying_rd_expenditure": x["rd_spend"],
        # R&D intensity's denominator: the costs deducted in working out profit
        # (turnover less profit), and at least the R&D itself
        "firm_total_relevant_expenditure": max(turnover - x["profit"], x["rd_spend"], 0.0),
        "firm_is_sme": x["is_sme"],
        "firm_capex_main_pool_new": x["plant_machinery"],
        "firm_capex_special_rate_new": x["special_rate_plant"],
        "firm_capex_structures": x["structures"],
        "firm_rateable_value": x["rateable_value"],
        # Several properties are taken to be the same size: each is rated on
        # its own share of the total
        "firm_largest_property_rateable_value": x["rateable_value"] / max(x["n_properties"], 1),
        "firm_is_rhl_property": x["rhl_property"],
        # Scotland and Wales give retail, hospitality and leisure relief by
        # the property's class: accommodation and food (SIC section I) is
        # taken as a restaurant or café, any other such property as retail,
        # leisure or other
        "firm_rates_relief_property_class": rates_relief_class(x),
        # In Wales, a shop gets the lower retail multiplier
        "firm_is_wales_retail_property": x["rhl_property"] and region == "WALES",
        # A property the firm had before the 2026 revaluation is taken to have
        # had the same rateable value then: no transitional relief, but in
        # England the 1p Transitional Relief Supplement applies
        "firm_rateable_value_march_2026": x["rateable_value"] if x["property_before_2026"] else 0.0,
        "firm_n_properties": int(x["n_properties"]),
        "firm_property_occupied": x["occupied"],
    }


# ----------------------------------------------------------------- outputs
# The tax table: each tax, with the steps that build it as its children.
# sign -1 marks a credit that lowers the bill.
TAXES = [
    {"id": "corporation_tax", "label": "Corporation tax", "variable": "corporation_tax", "kind": "borne",
     "children": [
         ("firm_taxable_profit", "Taxable total profits", "base"),
         ("corporation_tax_before_credits", "Corporation tax after marginal relief", "amount"),
         ("firm_marginal_relief", "of which marginal relief taken off", "info"),
         ("firm_rd_expenditure_credit", "R&D expenditure credit", "credit"),
     ]},
    {"id": "employer_ni", "label": "Employer National Insurance", "variable": None, "kind": "borne",
     "sum": ["firm_employer_ni", "firm_class_1a_ni", "firm_off_payroll_employer_ni",
             "firm_termination_award_class_1a_ni", "firm_class_1b_ni"],
     "children": [
         ("firm_employer_ni_before_allowance", "Class 1 before the Employment Allowance", "amount"),
         ("employment_allowance", "Employment Allowance", "credit"),
         ("firm_class_1a_ni", "Class 1A on benefits in kind", "amount"),
     ]},
    {"id": "apprenticeship_levy", "label": "Apprenticeship Levy", "variable": "apprenticeship_levy", "kind": "borne",
     "children": []},
    {"id": "business_rates", "label": "Business rates", "variable": "firm_business_rates", "kind": "borne",
     "children": [
         ("firm_gross_business_rates", "Rates before reliefs", "amount"),
         ("firm_business_rates_reliefs", "Reliefs", "credit"),
         ("firm_transitional_relief_supplement", "1p Transitional Relief Supplement", "amount"),
     ]},
    # Every other term of firm_tax, less the credits it pays out (filled in
    # below from the model's own list)
    {"id": "other", "label": "Other taxes and levies", "variable": None, "kind": "borne",
     "sum": [], "less": [], "children": []},
    {"id": "vat", "label": "VAT", "variable": "firm_vat", "kind": "collected",
     "children": [
         ("firm_output_vat", "VAT charged on sales", "amount"),
         ("firm_recoverable_input_vat", "VAT reclaimed on purchases", "credit"),
     ]},
]
BORNE = [t["id"] for t in TAXES if t["kind"] == "borne"]


def _fill_other() -> None:
    """Other taxes and levies: the terms of firm_tax no other row holds, so a
    tax the rules add later is counted without a change here."""
    firm_tax = system.variables["firm_tax"]
    held = {t["variable"] for t in TAXES if t["variable"]}
    held |= {v for t in TAXES if t["id"] != "other" for v in t.get("sum", [])}
    other = next(t for t in TAXES if t["id"] == "other")
    other["sum"] = [v for v in firm_tax.adds if v not in held]
    other["less"] = list(firm_tax.subtracts or [])


_fill_other()

# Beside the totals, never in them
OTHER_COSTS = [
    {"id": "pension", "variable": "firm_auto_enrolment_employer_contribution",
     "label": "Minimum employer pension contribution (not a tax)"},
    {"id": "owner_tax", "variable": "firm_owner_personal_tax",
     "label": "Owners' income tax and National Insurance on the profit (illustrative)"},
]


def _array(sim: Simulation, variable: str) -> np.ndarray:
    return np.asarray(sim.calculate(variable, YEAR), dtype=float)


def tax_arrays(sim: Simulation) -> dict[str, np.ndarray]:
    """Each tax for every firm in the simulation, plus totals."""
    out = {}
    for tax in TAXES:
        if tax["variable"]:
            out[tax["id"]] = _array(sim, tax["variable"])
        else:
            total = sum(_array(sim, v) for v in tax["sum"])
            for v in tax.get("less", []):
                total = total - _array(sim, v)
            out[tax["id"]] = total
    out["borne"] = sum(out[t] for t in BORNE)
    out["all"] = _array(sim, "firm_tax")
    # The parts add up to the model's own total
    assert np.allclose(out["borne"] + out["vat"], out["all"], atol=0.5), "tax parts do not add to firm_tax"
    return out


def make_sim(firms: dict[str, dict], reform: dict | None) -> Simulation:
    situation = {"firms": {fid: {k: {YEAR: v} for k, v in vals.items()} for fid, vals in firms.items()}}
    return Simulation(situation=situation, reform=copy.deepcopy(reform) if reform else None)


def vat_rate_for(reform: dict | None) -> float:
    path = "gov.hmrc.vat.standard_rate"
    if reform and path in reform:
        return float(next(iter(reform[path].values())))
    return parameter_value(path)


def detail_rows(sim: Simulation) -> dict:
    rows = {}
    for tax in TAXES:
        for variable, _, _ in tax["children"]:
            rows[variable] = float(_array(sim, variable)[0])
    rows["firm_vat_registered"] = bool(sim.calculate("firm_vat_registered", YEAR)[0])
    # The rows must add up to their tax: a firm not registered for VAT
    # charges and reclaims none; the R&D credit row is the part set against
    # corporation tax (the rest is paid out, under other taxes and levies)
    if not rows["firm_vat_registered"]:
        rows["firm_output_vat"] = rows["firm_recoverable_input_vat"] = 0.0
    rows["firm_rd_expenditure_credit"] = min(rows["firm_rd_expenditure_credit"], rows["corporation_tax_before_credits"])
    rows["firm_liable_to_corporation_tax"] = bool(sim.calculate("firm_liable_to_corporation_tax", YEAR)[0])
    return rows


SWEEPS = {
    "profit": {"label": "Taxable trading profit", "key": "profit", "delta": 1_000.0},
    "paybill": {"label": "Paybill", "key": "paybill", "delta": 1_000.0},
    "rateable_value": {"label": "Rateable value", "key": "rateable_value", "delta": 100.0},
}
SWEEP_POINTS = 61


def sweep_max(key: str, value: float) -> float:
    floor = {"profit": 400_000, "paybill": 1_000_000, "rateable_value": 80_000}[key]
    top = max(floor, 2 * abs(value))
    # A round top: 1, 2 or 5 times a power of ten
    exp = 10 ** np.floor(np.log10(top))
    for m in (1, 2, 2.5, 5, 10):
        if m * exp >= top:
            return float(m * exp)
    return float(top)


def run_job(x: dict, reform: dict | None, sweep: str | None, extra: dict | None = None) -> dict:
    """One simulation: the firm ("you"), and optionally the sweep firms and
    other named firms, all under one reform. Runs in a worker process."""
    vat_rate = vat_rate_for(reform)
    firms = {"you": firm_values(x, vat_rate)} if x is not None else {}
    names = list(firms)
    for name, inputs in (extra or {}).items():
        firms[name] = firm_values(clean_inputs(inputs), vat_rate)
        names.append(name)
    xs = None
    if sweep:
        spec = SWEEPS[sweep]
        key = spec["key"]
        # The firm itself with £delta more of the swept amount: its own marginal rate
        firms["you_bumped"] = firm_values({**x, key: x[key] + spec["delta"]}, vat_rate)
        names.append("you_bumped")
        lo = -sweep_max(key, x[key]) / 2 if x[key] < 0 else 0.0
        xs = np.linspace(lo, sweep_max(key, x[key]), SWEEP_POINTS)
        for i, v in enumerate(xs):
            for j, bump in enumerate((0.0, spec["delta"])):
                firms[f"sweep{i}_{j}"] = firm_values({**x, key: float(v + bump)}, vat_rate)
    sim = make_sim(firms, reform)
    t = tax_arrays(sim)
    n = len(names)
    out = {"firms": {name: {k: round(float(v[i]), 2) for k, v in t.items()} for i, name in enumerate(names)}}
    costs = {c["id"]: _array(sim, c["variable"]) for c in OTHER_COSTS}
    out["costs"] = {name: {k: round(float(v[i]), 2) for k, v in costs.items()} for i, name in enumerate(names)}
    if x is not None:
        out["detail"] = {k: (round(v, 2) if isinstance(v, float) else v) for k, v in detail_rows(sim).items()}
    if sweep:
        sw = {"x": xs.round(2).tolist()}
        for name, arr in t.items():
            at, bumped = arr[n::2], arr[n + 1::2]
            sw[name] = at.round(2).tolist()
            if name in ("borne", "all"):
                sw[f"{name}_marginal_rate"] = ((bumped - at) / SWEEPS[sweep]["delta"]).round(4).tolist()
        you, bumped = out["firms"]["you"], out["firms"].pop("you_bumped")
        sw["you_marginal_rate"] = {k: round((bumped[k] - you[k]) / SWEEPS[sweep]["delta"], 4) for k in ("borne", "all")}
        sw["you_marginal_rate"]["by_tax"] = {
            t["id"]: round((bumped[t["id"]] - you[t["id"]]) / SWEEPS[sweep]["delta"], 4) for t in TAXES}
        out["sweep"] = sw
    return out


_POOL = None


def pool():
    """Warm worker processes: a reformed simulation takes about 3 seconds to
    build, so the policy steps run side by side."""
    global _POOL
    if _POOL is None:
        import multiprocessing as mp
        from concurrent.futures import ProcessPoolExecutor
        _POOL = ProcessPoolExecutor(max_workers=6, mp_context=mp.get_context("spawn"))
    return _POOL


def warm():
    list(pool().map(_noop, range(6)))


def _noop(_):
    return True


def _map(jobs):
    futures = [pool().submit(run_job, *job) for job in jobs]
    return [f.result() for f in futures]


@lru_cache(maxsize=256)
def _calculate_cached(key: str) -> dict:
    import json
    body = json.loads(key)
    return _calculate(body["inputs"], body["policies"], body["sweep"])


def calculate(inputs: Mapping[str, Any], policies: Mapping[str, float] | None, sweep: str = "profit") -> dict:
    import json
    if sweep not in SWEEPS:
        raise ValueError(f"sweep must be one of {sorted(SWEEPS)}")
    x = clean_inputs(inputs)
    pol = {k: float(v) for k, v in (policies or {}).items()}
    reform_dict(pol)  # validate
    key = json.dumps({"inputs": x, "policies": pol, "sweep": sweep}, sort_keys=True)
    return _calculate_cached(key)


def _round(v: float) -> float:
    return round(float(v), 2)


def other_costs(base: Mapping[str, float], ref: Mapping[str, float], x: Mapping[str, Any]) -> list[dict]:
    """The figures beside the totals, each with its current-law and reform
    amounts; never added to a total.

    A company whose only employee is its director usually has no automatic
    enrolment duties, which the model does not know: its pension
    contribution is given as 0, marked excluded, with the model's figure
    kept as model_baseline."""
    out = []
    for c in OTHER_COSTS:
        b, r = base[c["id"]], ref[c["id"]]
        row = {"id": c["id"], "label": c["label"]}
        if c["id"] == "pension" and x.get("single_director"):
            row |= {"excluded": "single_director", "model_baseline": b}
            b = r = 0.0
        out.append(row | {"baseline": b, "reform": r, "change": _round(r - b)})
    return out


def _calculate(x: dict, policies: dict, sweep: str) -> dict:
    ordered = [p["id"] for p in POLICIES if p["id"] in policies]
    reform = reform_dict({pid: policies[pid] for pid in ordered})

    # Current law, then each policy added in turn: the steps sum to the change
    steps_reforms = [None] + [reform_dict({pid: policies[pid] for pid in ordered[: i + 1]}) for i in range(len(ordered))]
    last = len(steps_reforms) - 1
    jobs = [(x, r, sweep if i in (0, last) else None) for i, r in enumerate(steps_reforms)]
    runs = _map(jobs)
    results = [run["firms"]["you"] for run in runs]
    details = [runs[0]["detail"], runs[-1]["detail"]]
    base, ref = results[0], results[-1]
    steps = []
    for i, pid in enumerate(ordered):
        before, after = results[i], results[i + 1]
        steps.append({"id": pid, "label": POLICY_BY_ID[pid]["label"],
                      "change": {k: _round(after[k] - before[k]) for k in after}})

    taxes = []
    for tax in TAXES:
        children = []
        for variable, label, role in tax["children"]:
            b, r = details[0][variable], details[-1][variable]
            children.append({"variable": variable, "label": label, "role": role,
                             "baseline": b, "reform": r, "change": _round(r - b)})
        taxes.append({"id": tax["id"], "label": tax["label"], "kind": tax["kind"],
                      "baseline": base[tax["id"]], "reform": ref[tax["id"]],
                      "change": _round(ref[tax["id"]] - base[tax["id"]]), "children": children})

    return {
        "year": YEAR, "year_label": YEAR_LABEL,
        "position": position(x, base),
        "inputs": x, "policies": {pid: policies[pid] for pid in ordered},
        "taxes": taxes,
        "totals": {k: {"baseline": base[k], "reform": ref[k], "change": _round(ref[k] - base[k])}
                   for k in ("borne", "vat", "all")},
        "steps": steps,
        "other_costs": other_costs(runs[0]["costs"]["you"], runs[-1]["costs"]["you"], x),
        "flags": {
            "vat_registered": {"baseline": details[0]["firm_vat_registered"], "reform": details[-1]["firm_vat_registered"]},
            "pays_corporation_tax": details[0]["firm_liable_to_corporation_tax"],
        },
        "sweep": {"by": sweep, "label": SWEEPS[sweep]["label"], "you": x[SWEEPS[sweep]["key"]],
                  "baseline": runs[0]["sweep"], "reform": runs[-1]["sweep"] if ordered else None},
    }


# ----------------------------------------------------------------- sector
# Where the firm sits among UK firms in its sector: weighted percentiles from
# one 2027-28 run of the draft rules on the 200,000-firm light sample
# (build_sector_stats.py writes data/sector_stats.json).
import json as _json
import os as _os

_STATS_PATH = _os.path.join(_os.path.dirname(__file__), "data", "sector_stats.json")
SECTOR_STATS = _json.load(open(_STATS_PATH)) if _os.path.exists(_STATS_PATH) else None
PCTS = np.arange(1, 100)
MEASURES = [
    # id, label, kind (money, count, share, money_per), what it compares
    ("turnover", "Turnover", "money"),
    ("employees", "Employees", "count"),
    ("profit_margin", "Profit margin", "share"),
    ("pay_share", "Pay as a share of turnover", "share"),
    ("turnover_per_employee", "Turnover per employee", "money"),
    ("taxes_borne", "Taxes, excluding VAT", "money"),
    ("tax_share_turnover", "Taxes, excluding VAT, as a share of turnover", "share"),
    ("tax_per_employee", "Taxes, excluding VAT, per employee", "money"),
    ("ct_effective_rate", "Corporation tax as a share of profit", "share"),
]
SIZE_BANDS = [(0, 0, "0"), (1, 9, "1-9"), (10, 49, "10-49"), (50, 249, "50-249"), (250, 1e12, "250+")]


def firm_measures(x: Mapping[str, Any], totals: Mapping[str, float]) -> dict:
    t, e, p, b = x["turnover"], x["employees"], x["paybill"], totals["borne"]
    out = {"turnover": t if t > 0 else None, "employees": float(e), "taxes_borne": b if t > 0 else None}
    out["profit_margin"] = x["profit"] / t if t > 0 else None
    out["pay_share"] = p / t if t > 0 and p > 0 else None
    out["turnover_per_employee"] = t / e if e > 0 and t > 0 else None
    out["tax_share_turnover"] = b / t if t > 0 else None
    out["tax_per_employee"] = b / e if e > 0 else None
    out["ct_effective_rate"] = (totals["corporation_tax"] / x["profit"]
                                if x["profit"] > 0 and x["legal_form"] == "COMPANY" else None)
    return out


def _percentile(value: float, p: list) -> float:
    """The share of firms (0-100) with a value at or below this one."""
    arr = np.asarray(p)
    if value < arr[0]:
        return 0.5
    if value > arr[-1]:
        return 99.5
    # Ties (many firms at one value, such as no tax): the middle of the tied run
    lo = np.searchsorted(arr, value, side="left")
    hi = np.searchsorted(arr, value, side="right")
    if hi > lo:
        return float((PCTS[lo] + PCTS[hi - 1]) / 2)
    return float(np.interp(value, arr, PCTS))


def _summary(group: dict, measure: str, value: float | None) -> dict | None:
    dist = group["percentiles"].get(measure)
    if not dist:
        return None
    p = dist["p"]
    return {"percentile": None if value is None else round(_percentile(value, p), 1),
            "p10": p[9], "p25": p[24], "p50": p[49], "p75": p[74], "p90": p[89],
            "quantiles": p[4::5], "firms": round(dist["firms"])}


def position(x: Mapping[str, Any], totals: Mapping[str, float]) -> dict | None:
    if not SECTOR_STATS:
        return None
    sections = SECTOR_STATS["sections"]
    code = x["sector"] if x["sector"] in sections else "ALL"
    sector, every = sections[code], sections["ALL"]
    values = firm_measures(x, totals)
    measures = []
    for mid, label, kind in MEASURES:
        measures.append({"id": mid, "label": label, "kind": kind, "value": values[mid],
                         "sector": _summary(sector, mid, values[mid]), "all": _summary(every, mid, values[mid])})
    band = next(lab for lo, hi, lab in SIZE_BANDS if lo <= x["employees"] <= hi)
    borne_ids = ["corporation_tax", "employer_ni", "apprenticeship_levy", "business_rates"]

    def mix(tt):
        total = sum(max(tt.get(k, 0.0), 0.0) for k in borne_ids)
        return {k: (max(tt.get(k, 0.0), 0.0) / total if total > 0 else 0.0) for k in borne_ids}

    return {
        "sector": {"code": code, "label": dict(SECTORS).get(code, "All UK firms"), "firms": round(sector["firms"]),
                   "sample_firms": sector["sample_firms"]},
        "measures": measures,
        "size_band": {"firm": band, "sector": sector["size_bands"], "all": every["size_bands"]},
        "tax_mix": {"firm": mix(totals), "sector": mix(sector["tax_totals"]), "all": mix(every["tax_totals"])},
        "source": SECTOR_STATS["source"],
    }


# ----------------------------------------------------------------- examples
EXAMPLES = [
    {"id": "cafe", "icon": "coffee", "title": "Café with 6 staff",
     "short": "Café",
     "description": "Independent café in Manchester. £320,000 turnover, £125,000 paybill, £35,000 profit, rateable value £18,000 (retail, hospitality and leisure).",
     "inputs": {"sector": "I", "region": "NORTH_WEST", "turnover": 320_000, "zero_rated_share": 0.3, "vatable_purchases": 110_000,
                "employees": 6, "paybill": 125_000, "profit": 35_000, "rateable_value": 18_000, "rhl_property": True}},
    {"id": "consultancy", "icon": "briefcase", "title": "One-person consultancy",
     "short": "Consultancy",
     "description": "Single-director company in Bristol. £95,000 turnover, director's salary £12,570, £70,000 profit, works from home.",
     "inputs": {"sector": "M", "region": "SOUTH_WEST", "single_director": True, "turnover": 95_000, "vatable_purchases": 5_000,
                "employees": 1, "paybill": 12_570, "profit": 70_000, "rateable_value": 0}},
    {"id": "builder", "icon": "hammer", "title": "Builder with 15 staff",
     "short": "Builder",
     "description": "Construction firm in Leeds. £2.4m turnover, £600,000 paybill, £180,000 profit, £120,000 of new vans and plant, yard at £25,000 rateable value.",
     "inputs": {"sector": "F", "region": "YORKSHIRE", "turnover": 2_400_000, "vatable_purchases": 1_300_000, "employees": 15,
                "paybill": 600_000, "profit": 180_000, "plant_machinery": 120_000, "rateable_value": 25_000}},
    {"id": "tech", "icon": "flask", "title": "Tech start-up doing R&D",
     "short": "Tech start-up",
     "description": "SME software firm in Cambridge, 25 staff. £1.5m turnover, £1.6m paybill, £300,000 of R&D, making a £150,000 loss.",
     "inputs": {"sector": "J", "region": "EAST_OF_ENGLAND", "turnover": 1_500_000, "vatable_purchases": 200_000, "employees": 25,
                "paybill": 1_600_000, "profit": -150_000, "rd_spend": 300_000, "is_sme": True, "rateable_value": 60_000}},
    {"id": "manufacturer", "icon": "factory", "title": "Manufacturer with 80 staff",
     "short": "Manufacturer",
     "description": "Midlands manufacturer. £12m turnover, half exported, £3.2m paybill, £900,000 profit, £1m of new plant, factory at £220,000 rateable value.",
     "inputs": {"sector": "C", "region": "WEST_MIDLANDS", "turnover": 12_000_000, "zero_rated_share": 0.5, "vatable_purchases": 6_500_000,
                "employees": 80, "paybill": 3_200_000, "profit": 900_000, "plant_machinery": 1_000_000,
                "is_sme": False, "rateable_value": 220_000}},
    {"id": "retailer", "icon": "store", "title": "Retail chain with 400 staff",
     "short": "Retail chain",
     "description": "London retailer with 12 shops. £60m turnover, £11m paybill, £4m profit, shops worth £1.8m of rateable value in all.",
     "inputs": {"sector": "G", "region": "LONDON", "turnover": 60_000_000, "zero_rated_share": 0.2, "vatable_purchases": 38_000_000,
                "employees": 400, "paybill": 11_000_000, "profit": 4_000_000, "is_sme": False,
                "rateable_value": 1_800_000, "n_properties": 12, "rhl_property": True}},
    {"id": "scottish_hotel", "icon": "bed", "title": "Hotel in Scotland",
     "short": "Scottish hotel",
     "description": "Edinburgh hotel, 30 staff. £2.2m turnover, £750,000 paybill, £260,000 profit, rateable value £150,000.",
     "inputs": {"sector": "I", "region": "SCOTLAND", "turnover": 2_200_000, "vatable_purchases": 900_000, "employees": 30,
                "paybill": 750_000, "profit": 260_000, "rateable_value": 150_000, "rhl_property": True}},
    {"id": "sole_trader", "icon": "wrench", "title": "Self-employed plumber",
     "short": "Plumber",
     "description": "Sole trader in Cardiff, no staff. £70,000 turnover, £45,000 profit. Pays income tax on profit, not corporation tax.",
     "inputs": {"sector": "F", "region": "WALES", "legal_form": "SOLE_TRADER", "turnover": 70_000, "vatable_purchases": 15_000,
                "employees": 0, "paybill": 0, "profit": 45_000, "rateable_value": 0}},
]


@lru_cache(maxsize=64)
def _example_cards(key: str) -> list[dict]:
    import json
    policies = json.loads(key)
    reform = reform_dict(policies)
    extra = {ex["id"]: ex["inputs"] for ex in EXAMPLES}
    runs = _map([(None, None, None, extra)] + ([(None, reform, None, extra)] if reform else []))
    base = runs[0]["firms"]
    ref = runs[-1]["firms"]
    labels = {t["id"]: t["label"] for t in TAXES}
    cards = []
    for ex in EXAMPLES:
        b, r = base[ex["id"]], ref[ex["id"]]
        changes = {t: _round(r[t] - b[t]) for t in labels}
        biggest = max(changes, key=lambda t: abs(changes[t]))
        cards.append({k: ex[k] for k in ("id", "icon", "title", "short", "description", "inputs")} | {
            "totals": {k: {"baseline": b[k], "reform": r[k], "change": _round(r[k] - b[k])} for k in ("borne", "vat", "all")},
            "taxes": {t: {"baseline": b[t], "reform": r[t], "change": changes[t]} for t in labels},
            "biggest": labels[biggest] if abs(changes[biggest]) > 0.5 else None,
            "other_costs": other_costs(runs[0]["costs"][ex["id"]], runs[-1]["costs"][ex["id"]], clean_inputs(ex["inputs"])),
        })
    return cards


def example_cards(policies: Mapping[str, float]) -> list[dict]:
    import json
    pol = {k: float(v) for k, v in (policies or {}).items()}
    reform_dict(pol)
    return _example_cards(json.dumps(pol, sort_keys=True))


def meta() -> dict:
    return {
        "year": YEAR, "year_label": YEAR_LABEL,
        "current_law": current_law_values(),
        "regions": [{"value": k, "label": v} for k, v in REGIONS],
        "legal_forms": [{"value": k, "label": v} for k, v in LEGAL_FORMS],
        "sectors": [{"value": k, "label": v} for k, v in SECTORS],
        "ni_districts": [{"value": k, "label": v} for k, v in NI_DISTRICTS],
        "sector_data": SECTOR_STATS["source"] if SECTOR_STATS else None,
        "default_inputs": DEFAULT_INPUTS,
        "sweeps": [{"value": k, "label": v["label"]} for k, v in SWEEPS.items()],
        "examples": [{k: ex[k] for k in ("id", "icon", "title", "short", "description", "inputs")} for ex in EXAMPLES],
        "model": "policyengine-uk draft firm rules (PR #2940 and stack, firm-statutory-costs at c54f7b387 with #3134 merged in), local",
    }
