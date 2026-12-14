/**
 * What PolicyEngine UK's firm rules engine covers, for the Firm rules tab.
 *
 * Counts are the firm-level rules (variables with a formula) in each area,
 * read from the model at commit cb2f09c94 (13 December 2026). The rules
 * are draft: policyengine-uk pull request 2940 and the four stacked on it.
 *
 * status:
 *   "form"   computed, and the calculator's form asks for what it needs
 *   "rules"  computed by the rules, but the form does not ask for the inputs yet
 *   "planned" not in the rules yet (an open issue)
 */
export const RULES_COMMIT = "cb2f09c94";
export const RULES_TOTAL = 126;
export const FIRM_INPUTS_TOTAL = 127;

export const PULL_REQUESTS = [
  { number: 2940, title: "Firm entity, corporation tax, employer National Insurance, VAT, business rates and levies" },
  { number: 3042, title: "Ring-fence corporation tax and the supplementary charge (oil and gas)" },
  { number: 3052, title: "Business rates for firms with several properties, and transitional relief" },
  { number: 3053, title: "Freeport and investment zone reliefs" },
  { number: 3059, title: "Creative industry reliefs and film studio rates relief" },
];

export const COVERAGE = [
  {
    id: "corporation_tax",
    tax: "Corporation tax",
    rules: 66,
    status: "form",
    covers: [
      "Small profits rate, main rate and marginal relief, with limits shared among associated companies",
      "Capital allowances: full expensing, the annual investment allowance, first-year and writing-down allowances, structures and buildings",
      "Losses brought forward (with the deductions allowance) and non-trading profits",
      "R&D: the merged expenditure credit and the R&D-intensive SME payable credit",
    ],
    rulesOnly: [
      "Group relief, including for carried-forward losses",
      "Patent Box",
      "Ring-fence profits and the supplementary charge (oil and gas)",
      "Creative industry reliefs: audio-visual, video games, theatre, orchestra and museums",
    ],
    law: "Corporation Tax Acts 2009 and 2010; Capital Allowances Act 2001",
  },
  {
    id: "employer_ni",
    tax: "Employer National Insurance",
    rules: 13,
    status: "form",
    covers: [
      "Secondary Class 1 above the secondary threshold, per employee",
      "Employment Allowance, including the single-director exclusion",
      "Class 1A on benefits in kind",
    ],
    rulesOnly: [
      "Class 1A on termination awards and Class 1B (PAYE settlement agreements)",
      "Off-payroll working (IR35) deemed payments",
      "Zero rates for under-21s, apprentices, and freeport and investment zone employees",
    ],
    law: "Social Security Contributions and Benefits Act 1992; National Insurance Contributions Act 2014 (Employment Allowance)",
  },
  {
    id: "apprenticeship_levy",
    tax: "Apprenticeship Levy",
    rules: 1,
    status: "form",
    covers: ["0.5% of the paybill above the £15,000 allowance"],
    rulesOnly: ["Sharing the allowance across connected employers"],
    law: "Finance Act 2016, Part 6",
  },
  {
    id: "vat",
    tax: "VAT",
    rules: 13,
    status: "form",
    covers: [
      "Registration at the threshold, and voluntary registration",
      "Output VAT on standard, reduced, zero-rated and exempt sales",
      "Input VAT recovery, with partial exemption",
    ],
    rulesOnly: ["The flat rate scheme: eligibility, joining and leaving, the limited cost trader rate"],
    planned: ["Flat rate sector percentages (issue 3054)"],
    law: "Value Added Tax Act 1994",
  },
  {
    id: "business_rates",
    tax: "Business rates",
    rules: 19,
    status: "form",
    covers: [
      "England: small business, standard and high-value multipliers, small business rate relief, the retail, hospitality and leisure thresholds for 2027-28",
      "England: the 1p Transitional Relief Supplement for property held before the 2026 revaluation",
      "Scotland: poundage and the Small Business Bonus Scheme",
      "Wales and Northern Ireland: their own multipliers and reliefs",
      "Mandatory charitable relief and empty property relief",
    ],
    rulesOnly: [
      "Several properties, and transitional relief after the 2026 revaluation",
      "Pubs and live music venues relief, film studios relief",
      "Freeport and investment zone relief",
    ],
    law: "Local Government Finance Act 1988; Non-Domestic Rating (Scotland) Act 2020; Rates (Northern Ireland) Order 1977",
  },
  {
    id: "other",
    tax: "Other taxes and levies",
    rules: 8,
    status: "rules",
    covers: [],
    rulesOnly: [
      "Bank corporation tax surcharge",
      "Energy profits levy",
      "Digital services tax",
      "Plastic packaging tax",
      "Soft drinks industry levy",
      "Residential property developer tax",
    ],
    law: "Finance Acts 2015 to 2022, and the Energy (Oil and Gas) Profits Levy Act 2022",
  },
  {
    id: "employer_costs",
    tax: "Other employer costs (not taxes)",
    rules: 4,
    status: "rules",
    covers: [],
    rulesOnly: ["Automatic enrolment minimum pension contributions", "The cost of meeting the National Minimum Wage"],
    law: "Pensions Act 2008; National Minimum Wage Act 1998",
  },
];

/** Taxes on firms that the rules do not cover yet (issue 3055, and income tax on the self-employed). */
export const NOT_YET = [
  "Income tax and Class 4 National Insurance on the profits of sole traders and partnerships",
  "Fuel duty, alcohol duties and tobacco duty",
  "Insurance premium tax",
  "Climate change levy, landfill tax and aggregates levy",
  "Stamp duty land tax on business property",
  "The bank levy",
];

/**
 * The firm tests at RULES_COMMIT: YAML cases that give a firm's inputs
 * (a `firms` block or firm_ inputs), and the Python tests in
 * tests/test_firm_*.py.
 */
export const RULES_TESTS = { yamlCases: 513, yamlFiles: 48, pythonTests: 149, pythonFiles: 8 };
