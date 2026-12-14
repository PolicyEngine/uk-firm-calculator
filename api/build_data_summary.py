"""Calibration summary for the Data tab.

Reads one UK firm build from the PolicyEngine microcosm firm pipeline (the
folder holding uk_firms.receipt.json and its check/ folder) and writes
src/firm/firmDataSummary.json: named aggregates only (target fits, tax
totals against official figures, coverage against BPE, weights, held-out
checks). No firm rows, ids or local paths are copied.

Usage:
    FIRM_BUILD_DIR=/path/to/build/step python api/build_data_summary.py
"""
import csv
import json
import os
import re
import sys

BUILD = os.environ.get("FIRM_BUILD_DIR")
if not BUILD:
    sys.exit("Set FIRM_BUILD_DIR to a firm build folder (with uk_firms.receipt.json and check/)")
CHECK = os.path.join(BUILD, "check")
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "src", "firm", "firmDataSummary.json")
LABEL = os.environ.get(
    "FIRM_BUILD_LABEL",
    "Draft build with headcount matched to turnover (tier 2 step T10p, seed 42). Not released; it failed one pre-registered check (industry-group counts).",
)


def num(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


def r(x, nd=4):
    return None if x is None else round(float(x), nd)


receipt = json.load(open(os.path.join(BUILD, "uk_firms.receipt.json")))
weights = json.load(open(os.path.join(CHECK, "weight_diagnostics.json")))
held = json.load(open(os.path.join(CHECK, "held_out.json")))

# ---------- Calibration targets (fitted by the weights) ----------
GROUP_LABELS = {
    "ons_firm_population": "ONS enterprise count",
    "ons_firm_employment": "ONS enterprises by employment band",
    "hmrc_vat_population": "HMRC VAT traders by turnover band",
    "hmrc_vat_liability": "HMRC net VAT by turnover band",
    "hmrc_vat_population_sector": "HMRC VAT traders by industry division",
}
GROUP_SOURCES = {
    "ons_firm_population": "ONS UK business 2025",
    "ons_firm_employment": "ONS UK business 2025",
    "hmrc_vat_population": "HMRC VAT statistics 2024-25",
    "hmrc_vat_liability": "HMRC VAT statistics 2024-25",
    "hmrc_vat_population_sector": "HMRC VAT statistics 2024-25",
}
targets = []
for row in csv.DictReader(open(os.path.join(CHECK, "calibration_targets.csv"))):
    target, est = num(row["target"]), num(row["estimate"])
    targets.append({
        "group": row["group"],
        "name": row["name"].replace("_", " "),
        "target": r(target, 1),
        "estimate": r(est, 1),
        "pct_error": r(num(row["pct_error"]), 4),
        "empty": bool(target and target > 0 and est is not None and est < 0.5),
    })

groups = []
for key, label in GROUP_LABELS.items():
    rows = [t for t in targets if t["group"] == key]
    if not rows:
        continue
    filled = [t for t in rows if not t["empty"]]
    errs = sorted(abs(t["pct_error"]) for t in filled)
    groups.append({
        "key": key,
        "label": label,
        "source": GROUP_SOURCES[key],
        "targets": len(rows),
        "empty": len(rows) - len(filled),
        "empty_firms": r(sum(t["target"] for t in rows if t["empty"]), 0),
        "max_abs_pct_error": r(errs[-1] if errs else 0, 3),
        "median_abs_pct_error": r(errs[len(errs) // 2] if errs else 0, 3),
        "within_0_1pct": sum(e <= 0.1 for e in errs),
        "within_1pct": sum(e <= 1 for e in errs),
    })

# ---------- Tax totals against official figures (not fitted) ----------
compare = open(os.path.join(CHECK, "compare.md")).read()
period = re.search(r"## Taxes \(period (\d{4})\)", compare)
TAX_LABELS = {
    "firm_vat": "VAT",
    "firm_employer_ni": "Employer National Insurance",
    "corporation_tax": "Corporation tax",
    "bank_surcharge": "Bank surcharge",
    "firm_business_rates": "Business rates (England)",
    "apprenticeship_levy": "Apprenticeship Levy",
    "employment_allowance": "Employment Allowance (cost)",
    "employment_allowance_claimants": "Employment Allowance claimants",
}


def parse_amount(s):
    s = s.strip().replace(",", "")
    m = re.match(r"^(-?[\d.]+)\s*(bn)?", s)
    if not m:
        return None
    v = float(m.group(1))
    return v * 1e9 if m.group(2) else v


taxes = []
section = compare.split("## Taxes")[1].split("##")[0]
for line in section.splitlines():
    cells = [c.strip() for c in line.strip().strip("|").split("|")]
    if len(cells) != 6 or cells[0] not in TAX_LABELS:
        continue
    official_note = re.search(r"\((.*)\)", cells[5])
    taxes.append({
        "key": cells[0],
        "label": TAX_LABELS[cells[0]],
        "model": parse_amount(cells[2]),
        "official": parse_amount(cells[5]),
        "ratio": num(cells[4]),
        "official_source": official_note.group(1) if official_note else None,
        "count": cells[0].endswith("claimants"),
    })

anchor = receipt["uk_firm_paybill_anchor"]
pay = {
    "employees": r(anchor["weighted_employees"], 0),
    "paybill": r(anchor["weighted_paybill_gbp"], 0),
    "paybill_over_paye_rti": r(anchor["paybill_over_paye_rti"]),
    "employees_over_paye_rti": r(anchor["employees_over_paye_rti"]),
    "paybill_over_ons_d11": r(anchor["paybill_over_ons_d11"]),
}

# ---------- Coverage against DBT Business Population Estimates ----------
coverage = []
for row in receipt["uk_firm_headcount"]["bpe_reconciliation"]:
    if row["scope"] != "whole_economy":
        continue
    coverage.append({
        "band": row["size_band"],
        "model_firms": r(row["modelled_businesses"], 0),
        "bpe_firms": r(row["bpe_businesses"], 0),
        "bpe_registered_firms": r(row["bpe_registered_businesses"], 0),
        "model_employment": r(row["modelled_employment"], 0),
        "bpe_employment": r(row["bpe_employment"], 0),
        "firms_ratio": r(row["businesses_ratio"]),
        "employment_ratio": r(row["employment_ratio"]),
    })

# ---------- Held-out checks ----------
ct_sections = []
for row in csv.DictReader(open(os.path.join(CHECK, "held_out_ct_by_section.csv"))):
    if row["hmrc_section"] in ("ALL", "T", "U"):
        continue
    ct_sections.append({
        "section": row["hmrc_section"],
        "label": row["description"],
        "hmrc_liability_m": num(row["liability_gbp_million"]),
        "model_liability_m": r(num(row["model_liability_gbp_million"]), 1),
        "liability_ratio": r(num(row["liability_ratio"]), 3),
        "payers_ratio": r(num(row["payers_ratio"]), 3),
    })

held_out = {
    "ct_by_section_liability_tvd": r(held["ct_by_section_liability_tvd"]),
    "ct_by_section_payers_tvd": r(held["ct_by_section_payers_tvd"]),
    "legal_status_by_size_tvd": r(held["table12_legal_status_x_employment_tvd_in_sample"]),
    "legal_status_by_turnover_tvd": r(held["table13_legal_status_x_turnover_tvd_in_sample"]),
    "region_tvd": r(held["region_tvd_table15"]),
    "region_by_legal_status_tvd": r(held["table15_region_x_legal_status_tvd"]),
    "ct_sections": ct_sections,
}

out = {
    "label": LABEL,
    "data_vintage": receipt["data_vintage"],
    "data_years": {k: v for k, v in receipt["data_years"].items() if not k.endswith("_note")},
    "rows": weights["rows"],
    "columns": None,
    "weighted_firms": r(weights["sum_weights"], 0),
    "in_frame_firms": r(weights["sum_weights_in_frame"], 0),
    "ons_population_target": r(weights["ons_population_target"], 0),
    "calibration": {
        "iterations": receipt["config"]["n_iterations"],
        "learning_rate": receipt["config"]["learning_rate"],
        "initial_loss": r(receipt["calibration"]["initial_loss"]),
        "final_loss": r(receipt["calibration"]["final_loss"]),
        "importance": {
            "turnover": receipt["config"]["turnover_importance"],
            "vat_liability_band": receipt["config"]["vat_liability_band_importance"],
            "population": receipt["config"]["population_importance"],
            "employment": receipt["config"]["employment_importance"],
            "sector": receipt["config"]["sector_importance"],
        },
    },
    "weights": {
        "kish_ess": r(weights["kish_ess"], 0),
        "kish_ess_share": r(weights["kish_ess_share_of_rows"]),
        "min": r(weights["weight"]["min"], 3),
        "p50": r(weights["weight"]["p50"], 3),
        "p99": r(weights["weight"]["p99"], 2),
        "max": r(weights["weight"]["max"], 2),
        "share_changed_more_than_2x": r(weights["share_changed_more_than_2x"]),
    },
    "groups": groups,
    "targets": targets,
    "tax_period": int(period.group(1)) if period else None,
    "taxes": taxes,
    "pay": pay,
    "coverage": coverage,
    "held_out": held_out,
}

try:
    import pyarrow.parquet as pq

    out["columns"] = len(pq.read_schema(os.path.join(BUILD, "uk_firms.parquet")).names)
except Exception:  # pyarrow is optional
    pass

text = json.dumps(out, indent=1)
assert "/Users/" not in text and "source_firm" not in text
with open(OUT, "w") as f:
    f.write(text + "\n")
print(f"wrote {OUT}: {len(targets)} targets, {len(taxes)} taxes, {len(coverage)} size bands")
