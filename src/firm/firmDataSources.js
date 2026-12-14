// The Data tab's fixed text: what each firm column is and how it is set,
// and the published sources the build reads, each with its role. The
// figures (fits, errors, coverage) come from firmDataSummary.json, which
// api/build_data_summary.py writes from one firm build.

/** How a column gets its values; `text` says what the label means. */
export const HOW = {
  calibrated: { label: "Calibrated", tone: "teal", text: "the weights are fitted to official counts of it" },
  imputed: { label: "Imputed", tone: "muted", text: "set from a published table by a rule the build chose; the build's record marks each such step assumed" },
  assumed: { label: "Assumed", tone: "warning", text: "a rule with no table behind it" },
};

/** The firm table's columns, grouped, each with how it is set and from what. */
export const DATA_COLUMNS = [
  {
    id: "size",
    title: "Size and industry",
    icon: "bars",
    columns: [
      ["Weight", "calibrated", "How many UK businesses each record stands for, fitted to ONS and HMRC counts"],
      ["Turnover", "calibrated", "Drawn within ONS turnover bands, then weighted to HMRC VAT traders by turnover band"],
      ["Employees and employment", "calibrated", "Weighted to ONS counts by employment band; within the smallest band, redrawn from BPE; then matched to turnover within each industry and band"],
      ["Industry (SIC section and division)", "calibrated", "ONS industry cells, weighted to HMRC VAT traders by division"],
    ],
  },
  {
    id: "form",
    title: "Where and what kind",
    icon: "map",
    columns: [
      ["Region and nation", "imputed", "ONS region shares by turnover band"],
      ["Legal form", "imputed", "ONS legal status shares, then relabelled to match ONS counts by employment and turnover band (UK business Tables 12, 13)"],
      ["Public sector staff", "imputed", "Public bodies' staff scaled to ONS public sector employment, in total and by industry"],
      ["Public body", "assumed", "ONS legal statuses 4 to 6 (public corporations and government)"],
      ["Charity", "assumed", "Every ONS non-profit body (legal status 7); no charity register is read"],
    ],
  },
  {
    id: "pay",
    title: "Pay",
    icon: "users",
    columns: [
      ["Paybill and mean pay", "imputed", "Employees times ASHE 2025 mean pay for the industry section, then scaled by ASHE 2011-2015 pay by employer size"],
      ["Staff and pay below the NI threshold", "imputed", "The share of the section's jobs below the threshold, from the ASHE 2025 pay curve"],
      ["Employment Allowance claim", "imputed", "A draw among eligible firms, at a take-up rate per size band that matches HMRC's claimants"],
      ["Single-director company", "assumed", "Companies with one person employed (ONS employment counts working owners)"],
    ],
  },
  {
    id: "tax",
    title: "Tax inputs",
    icon: "receipt",
    columns: [
      ["Taxable profit", "imputed", "HMRC corporation tax liability bands turned back into profit through the tax rates, given to companies by turnover rank within each section, less R&D credits for claimants"],
      ["R&D spending and SME status", "imputed", "HMRC R&D tax credit claims by section and scheme: large claimants taken by headcount, SME claimants drawn at random"],
      ["Rateable value", "imputed", "VOA 2023 list values given to firms in England by rank of headcount; 0 outside England"],
      ["VAT registration and supplies", "imputed", "The VAT threshold and the supply-use tables' sales mix by industry"],
      ["Input costs and input VAT", "imputed", "Input ratios from the ONS supply-use tables, by industry"],
    ],
  },
  {
    id: "sales",
    title: "Who buys",
    icon: "cart",
    columns: [
      ["Sales to households", "imputed", "Each division's share of sales to households in the ONS supply-use tables"],
      ["Sales to other firms and other final buyers", "imputed", "The rest of each division's sales, from the same tables"],
    ],
  },
];

/** What each source is used for. */
export const ROLE = {
  target: { label: "Calibration targets", tone: "teal", text: "the weights are fitted to these counts and totals" },
  input: { label: "Inputs", tone: "muted", text: "these set firms' values; they are not fitted" },
  check: { label: "Checks only", tone: "warning", text: "compared with the table, never used to build it" },
};

/** The published sources, each with its role, year and what it gives. */
export const DATA_SOURCES = [
  {
    publisher: "ONS",
    title: "UK business: activity, size and location",
    year: "2025",
    role: "target",
    gives: "Firm counts by industry, employment band and turnover band; the frame's total; legal status and region",
    href: "https://www.ons.gov.uk/businessindustryandtrade/business/activitysizeandlocation/datasets/ukbusinessactivitysizeandlocation",
  },
  {
    publisher: "HMRC",
    title: "VAT statistics",
    year: "2024-25",
    role: "target",
    gives: "VAT traders by turnover band and by industry division; net VAT by turnover band. VAT by industry is held back as a check",
    href: "https://www.gov.uk/government/statistics/value-added-tax-vat-annual-statistics",
  },
  {
    publisher: "DBT",
    title: "Business population estimates",
    year: "2025",
    role: "input",
    gives: "Employment by size band, used to match each firm's staff to its turnover, and to check coverage",
    href: "https://www.gov.uk/government/collections/business-population-estimates",
  },
  {
    publisher: "ONS",
    title: "Annual Survey of Hours and Earnings (ASHE)",
    year: "2025 and 2011-2015",
    role: "input",
    gives: "Mean pay by industry section and the pay curve below the NI threshold (2025, Table 4.7a); pay by employer size (2011-2015, Table B)",
    href: "https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/industry2digitsicashetable4",
  },
  {
    publisher: "ONS",
    title: "Public sector employment",
    year: "March 2025",
    role: "input",
    gives: "Central and local government headcount, and public sector headcount by industry",
    href: "https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/publicsectorpersonnel/datasets/publicsectoremploymentreferencetable",
  },
  {
    publisher: "ONS",
    title: "Supply and use tables (Blue Book 2026)",
    year: "2024",
    role: "input",
    gives: "Input costs as a share of sales, the VAT sales mix and who buys each industry's output",
    href: "https://www.ons.gov.uk/economy/nationalaccounts/supplyandusetables/datasets/inputoutputsupplyandusetables",
  },
  {
    publisher: "HMRC",
    title: "Corporation tax statistics",
    year: "2024-25",
    role: "input",
    gives: "Companies and liabilities by profit band (Tables 9A and 9B); liabilities by industry are held back as a check",
    href: "https://www.gov.uk/government/collections/analyses-of-corporation-tax-receipts-and-liabilities",
  },
  {
    publisher: "HMRC",
    title: "Research and development tax credits statistics",
    year: "2024-25",
    role: "input",
    gives: "R&D claims and spending by industry, for SMEs and large companies",
    href: "https://www.gov.uk/government/collections/corporate-tax-research-and-development-tax-credits",
  },
  {
    publisher: "HMRC",
    title: "Employment Allowance take-up",
    year: "2024-25",
    role: "input",
    gives: "Claimants by employer size",
    href: "https://www.gov.uk/government/statistics/employment-allowance-take-up-2024-to-2025-tax-year-estimate",
  },
  {
    publisher: "VOA",
    title: "Non-domestic rating: 2023 rating list",
    year: "31 March 2026",
    role: "input",
    gives: "Rateable values of properties in England",
    href: "https://www.gov.uk/government/collections/non-domestic-rating-stock-of-properties-collection",
  },
  {
    publisher: "HMRC",
    title: "Tax receipts and other official totals",
    year: "2024-25",
    role: "check",
    gives: "VAT, employer NI, corporation tax, the Apprenticeship Levy, Employment Allowance cost and claimants, and English business rates (MHCLG)",
    href: "https://www.gov.uk/government/statistics/hmrc-tax-and-nics-receipts-for-the-uk",
  },
  {
    publisher: "HMRC and ONS",
    title: "PAYE real time information and national accounts pay",
    year: "2024-25",
    role: "check",
    gives: "Total employees and paybill, against the firm table's",
    href: "https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/bulletins/earningsandemploymentfrompayasyouearnrealtimeinformationuk/latest",
  },
];
