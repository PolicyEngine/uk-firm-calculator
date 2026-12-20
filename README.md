# UK firm analysis dashboard

An experimental PolicyEngine calculator for firms. Enter a firm, or pick one of eight example firms, to see what it pays in tax in 2027-28 under current law:

- corporation tax;
- employer National Insurance;
- the Apprenticeship Levy;
- business rates;
- VAT.

The calculator also shows how the taxes move across profit, and where the firm sits among firms in its sector. A Firm data tab describes the draft firm data behind that comparison: what it covers, its sources, how it is built, and how far it is from official figures.

**Status: prototype.** The firm rules are a draft and the sector figures come from an unreleased firm dataset. Results are not official estimates.

- **Firm rules:** PolicyEngine UK's draft firm entity and firm-side tax rules, from the stack starting at [PolicyEngine/policyengine-uk#2940](https://github.com/PolicyEngine/policyengine-uk/pull/2940). The calculator runs the stack's top, `firm-statutory-costs` ([#3139](https://github.com/PolicyEngine/policyengine-uk/pull/3139)) at commit `c54f7b387`, with [#3134](https://github.com/PolicyEngine/policyengine-uk/pull/3134) (air passenger duty, diverted profits tax, and alcohol and tobacco duty), which branches off the stack beside #3139, merged in at its head `5cfc9b5d0`. The Firm rules tab describes these rules. Every pull request in the stack is a draft.
- **Sector comparison:** weighted percentiles by SIC section in `api/data/sector_stats.json`. They come from a draft build of the UK firm data in [PolicyEngine/microcosm](https://github.com/PolicyEngine/microcosm), with headcount matched to turnover, and were worked out on an earlier commit of the draft rules than the calculator's. That build is not released and failed one of its pre-registered checks. The file holds only percentiles and shares, with no firm-level rows.

The page layout comes from the household calculator in [PolicyEngine/uk-scottish-budget-2027-28](https://github.com/PolicyEngine/uk-scottish-budget-2027-28), and some of that dashboard's components are still in `src/components`.

## Layout

| Path | What |
|---|---|
| `src/firm/` | The firm calculator: the form, result card, charts, sector position, and the Firm rules, Firm data and Methodology tabs |
| `src/firm/firmDataSummary.json` | The Firm data tab's figures: totals, the calibration fit and checks, from one firm build; aggregates only |
| `src/firm/fixtures/` | Saved service answers used by the tests |
| `api/firm_api.py` | Maps the form's answers to policyengine-uk firm inputs, runs the simulation, and builds the result, the sweeps across profit and the sector position |
| `api/server.py` | A small HTTP server for `firm_api.py` (port 3062) |
| `api/build_sector_stats.py` | Rebuilds `api/data/sector_stats.json` from a firm table |
| `api/build_data_summary.py` | Rebuilds `src/firm/firmDataSummary.json` from a firm build's folder |

## Running locally

The service needs Python with numpy and pandas, and policyengine-uk from the firm branch:

```bash
git clone -b firm-statutory-costs https://github.com/PolicyEngine/policyengine-uk.git
git -C policyengine-uk checkout -b firm-dashboard c54f7b387
git -C policyengine-uk fetch origin pull/3134/head
git -C policyengine-uk merge 5cfc9b5d0
```

The merge conflicts only in `docs/book/usage/firms.md`, with no rule or test conflicts: keep both sections, then `git -C policyengine-uk add docs/book/usage/firms.md && git -C policyengine-uk commit --no-edit`. Then:

```bash
python -m venv .venv && .venv/bin/pip install -e ./policyengine-uk
.venv/bin/python api/server.py
```

The front end uses bun:

```bash
bun install
NEXT_PUBLIC_FIRM_API_URL=http://localhost:3062 bun --bun next dev --port 3063
```

Then open http://localhost:3063/uk/firm-calculator.

## Tests

```bash
bun x vitest run src/firm
bun x eslint src/firm
```

## Rebuilding the sector figures

```bash
FIRM_SAMPLE=/path/to/uk_firms.parquet FIRM_SOURCE="Description of the firm file" .venv/bin/python api/build_sector_stats.py
```

## Rebuilding the Firm data figures

```bash
FIRM_BUILD_DIR=/path/to/build/step .venv/bin/python api/build_data_summary.py
```

The folder holds the build's `uk_firms.parquet`, `uk_firms.receipt.json` and `check/`. The script writes totals and errors only, and stops if the output would carry a local path or a firm identifier.

## Licence

AGPL-3.0, as for the other PolicyEngine dashboards.

## Shared copy (examples only)

The shared copy on Vercel has no calculator service: it is built with `NEXT_PUBLIC_FIRM_STATIC=1` and reads the service's saved answers for the example firms from `public/firm-static`. To refresh them, start the service and run `python api/build_static.py`. Entering your own firm needs the service.
