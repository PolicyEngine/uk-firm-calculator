/**
 * What PolicyEngine UK's firm rules engine covers, for the Firm rules tab.
 *
 * Counts are the firm-level rules (variables on the Firm entity with a
 * formula, or summed with `adds`) in each area, read from the model at
 * commit c54f7b387 (19 December 2026), the head of branch
 * `firm-statutory-costs` (pull request 3139 and the thirteen below it,
 * from 2940), with pull request 3134 merged in at its head, RULES_MERGED.
 * 3134 branches off 3091 beside 3139; the merge is local (29c6ec1b9) and
 * only docs/book/usage/firms.md conflicted. The four firm totals
 * (firm_tax, firm_only_tax, firm_borne_tax and firm_statutory_cost) are in
 * RULES_TOTAL but in no area, so the areas sum to RULES_TOTAL less 4. Every
 * pull request is a draft.
 *
 * Two more draft pull requests are not in these counts (SIDE_PULL_REQUESTS):
 * 3083 adds tests off 3059, and 3141 is a proof on policyengine-core's root
 * entities that adds no rules.
 *
 * The calculator's service runs these rules too: RULES_COMMIT with
 * RULES_MERGED merged in.
 *
 * status:
 *   "form"   computed, and the calculator's form asks for what it needs
 *   "partly" computed; the form asks for what some of it needs
 *   "rules"  computed by the rules, but the form does not ask for the inputs yet
 *   "planned" not in the rules at RULES_COMMIT with RULES_MERGED
 */
export const RULES_COMMIT = "c54f7b387";
export const RULES_BRANCH = "firm-statutory-costs";
export const RULES_TOTAL = 177;
export const FIRM_INPUTS_TOTAL = 244;

/** The pull request merged into RULES_COMMIT for the rules here, at its head. */
export const RULES_MERGED = { number: 3134, head: "5cfc9b5d0" };

/** The stack RULES_COMMIT holds, bottom to top, then RULES_MERGED. */
export const PULL_REQUESTS = [
  { number: 2940, title: "Firm entity, corporation tax, employer National Insurance, VAT, business rates and levies" },
  { number: 3042, title: "Ring-fence corporation tax and the supplementary charge (oil and gas)" },
  { number: 3052, title: "Business rates for firms with several properties, and transitional relief" },
  { number: 3053, title: "Freeport and investment zone reliefs" },
  { number: 3059, title: "Creative industry reliefs and film studio rates relief" },
  { number: 3080, title: "Business rates: Scottish and Welsh retail, hospitality and leisure reliefs, and Scotland's 2027-28 poundage" },
  { number: 3081, title: "VAT: the flat rate scheme completed" },
  { number: 3082, title: "Owners: an illustrative income tax and National Insurance figure for sole traders and partners" },
  { number: 3087, title: "Fuel duty and insurance premium tax borne by firms" },
  { number: 3088, title: "Land transaction taxes on non-residential land" },
  { number: 3089, title: "The bank levy, electricity generator levy, landfill tax and aggregates levy" },
  { number: 3090, title: "The climate change levy, carbon price support and the cost of UK ETS allowances" },
  { number: 3091, title: "The Pillar 2 domestic top-up tax" },
  { number: 3139, title: "Statutory costs that are not taxes" },
  { number: 3134, title: "Air passenger duty, diverted profits tax, and alcohol and tobacco duty paid by firms: on its own branch from 3091, merged in here" },
];

/** Draft pull requests beside the stack, not in the counts. */
export const SIDE_PULL_REQUESTS = [
  { number: 3083, title: "Tests only: law checks, marginal rates and properties of the rules, from 3059" },
  { number: 3141, title: "A proof that the firm rules run on policyengine-core's root entities (core 786); no new rules, not for merging" },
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
    rules: 17,
    status: "form",
    covers: [
      "Registration at the threshold, and voluntary registration",
      "Output VAT on standard, reduced, zero-rated and exempt sales",
      "Input VAT recovery, with partial exemption",
    ],
    rulesOnly: [
      "The flat rate scheme: the percentage for each of 55 categories of business (or one taken from the firm's sector), joining and leaving, the limited cost trader rate and capital goods",
    ],
    law: "Value Added Tax Act 1994; Value Added Tax Regulations 1995",
  },
  {
    id: "business_rates",
    tax: "Business rates",
    rules: 21,
    status: "form",
    covers: [
      "England: small business, standard and high-value multipliers, small business rate relief, the retail, hospitality and leisure thresholds for 2027-28",
      "England: the 1p Transitional Relief Supplement for property held before the 2026 revaluation",
      "Scotland: poundage, including 2027-28's as announced, and the Small Business Bonus Scheme",
      "Retail, hospitality and leisure reliefs in Scotland and Wales: an accommodation and food firm's property taken as a restaurant or café (the same relief as a hotel in 2027-28), any other as retail or leisure",
      "Wales and Northern Ireland: their own multipliers and reliefs",
      "Mandatory charitable relief and empty property relief",
    ],
    rulesOnly: [
      "Several properties, and transitional relief after the 2026 revaluation",
      "Pubs and live music venues relief, film studios relief",
      "Freeport and investment zone relief",
      "Pubs, live music venues and other visitor accommodation (such as bed and breakfasts and self-catering) in the Scottish and Welsh retail, hospitality and leisure reliefs: the form does not tell them apart",
    ],
    law: "Local Government Finance Act 1988; Non-Domestic Rating (Scotland) Act 2020; Rates (Northern Ireland) Order 1977",
  },
  {
    id: "property_transactions",
    tax: "Land transaction taxes",
    rules: 4,
    status: "rules",
    covers: [],
    rulesOnly: [
      "Stamp Duty Land Tax in England and Northern Ireland, Land and Buildings Transaction Tax in Scotland and Land Transaction Tax in Wales, on non-residential land the firm buys or leases",
    ],
    planned: ["Company purchases of dwellings: the higher rates and the 17% flat rate"],
    law: "Finance Act 2003; Land and Buildings Transaction Tax (Scotland) Act 2013; Land Transaction Tax and Anti-avoidance of Devolved Taxes (Wales) Act 2017",
  },
  {
    id: "other",
    tax: "Other profit and sector taxes",
    rules: 8,
    status: "rules",
    covers: [],
    rulesOnly: [
      "Bank corporation tax surcharge and the bank levy",
      "Energy profits levy and the electricity generator levy",
      "Digital services tax",
      "Residential property developer tax",
      "Diverted profits tax, and from 2026-27 the corporation tax charge on unassessed transfer pricing profits that replaces it, on profits HMRC charges",
    ],
    law: "Corporation Tax Act 2010; Finance Acts 2011, 2015 (diverted profits tax), 2020 and 2022; Energy (Oil and Gas) Profits Levy Act 2022; Finance (No. 2) Act 2023; Finance Act 2026, Schedule 5 (unassessed transfer pricing profits)",
  },
  {
    id: "pillar_two",
    tax: "Pillar 2 domestic top-up tax",
    rules: 2,
    status: "rules",
    covers: [],
    rulesOnly: ["The top-up to the 15% minimum rate on a UK entity of a group with revenue above €750 million, from a supplied effective tax rate and excess profit"],
    planned: ["The multinational top-up tax, including the undertaxed profits rule"],
    law: "Finance (No. 2) Act 2023, Part 4",
  },
  {
    id: "product_taxes",
    tax: "Product and environmental taxes",
    rules: 10,
    status: "rules",
    covers: [],
    rulesOnly: [
      "Soft drinks industry levy",
      "Plastic packaging tax",
      "Landfill tax and the aggregates levy",
      "Carbon price support on fuel for generating electricity",
      "Air passenger duty, on the chargeable passengers an aircraft operator carries, by distance band and class",
      "Alcohol duty, with draught relief and small producer relief, and tobacco duty, on what the firm releases as producer, importer or warehousekeeper",
    ],
    law: "Tobacco Products Duty Act 1979; Finance Act 1994, sections 28 and 30 (air passenger duty); Finance Act 1996 (landfill tax); Finance Act 2000, Schedule 6 (carbon price support); Finance Act 2001 (aggregates levy); Finance Act 2017, Part 2 (soft drinks); Finance Act 2021, Part 2 (plastic packaging); Finance (No. 2) Act 2023, Part 2 (alcohol duty)",
  },
  {
    id: "borne_taxes",
    tax: "Taxes borne through prices",
    rules: 4,
    status: "rules",
    covers: [],
    rulesOnly: [
      "Fuel duty and insurance premium tax in what the firm buys",
      "Climate change levy on the energy it uses",
      "The cost of UK ETS allowances beyond its free allocation (not a tax)",
      "Another person is liable for each, so they are kept out of the firm's own tax",
    ],
    planned: ["The carbon border adjustment mechanism, from 1 January 2027"],
    law: "Hydrocarbon Oil Duties Act 1979; Finance Act 1994, Part 3 (insurance premium tax); Finance Act 2000, Schedule 6 (climate change levy); Greenhouse Gas Emissions Trading Scheme Order 2020",
  },
  {
    id: "owners",
    tax: "Owners' income tax and National Insurance (illustrative)",
    rules: 6,
    status: "form",
    covers: [
      "For a sole trader or partnership: income tax, Class 4 and (to 2023-24) Class 2 National Insurance on the profit, as if it were the owner's only income, shown apart from the firm's taxes",
      "Illustrative only: in no firm or household total, since the household model already taxes this income",
    ],
    rulesOnly: ["The number of partners in a partnership: the form assumes one, an upper bound"],
    law: "Income Tax (Trading and Other Income) Act 2005; Income Tax Act 2007; Social Security Contributions and Benefits Act 1992",
  },
  {
    id: "employer_costs",
    tax: "Statutory costs that are not taxes",
    rules: 21,
    status: "partly",
    covers: ["Automatic enrolment minimum employer pension contributions, from the paybill and staff numbers, shown apart from the taxes"],
    rulesOnly: [
      "Automatic enrolment with pay split by the earnings trigger and upper limit",
      "The cost of meeting the National Minimum Wage",
      "Statutory sick, maternity, paternity, adoption, shared parental, parental bereavement and neonatal care pay, less what the firm recovers",
      "Protective awards for failing to consult on redundancies",
      "Packaging extended producer responsibility fees",
    ],
    law: "Pensions Act 2008; National Minimum Wage Act 1998; Social Security Contributions and Benefits Act 1992; Trade Union and Labour Relations (Consolidation) Act 1992; SI 2024/1332 (packaging)",
  },
];

/**
 * Taxes on firms that the rules at RULES_COMMIT, with RULES_MERGED, do not
 * cover (firms.md there, and issue 3055).
 */
export const NOT_YET = [
  "The Pillar 2 multinational top-up tax, including the undertaxed profits rule",
  "Stamp Duty Land Tax on company purchases of dwellings",
  "The carbon border adjustment mechanism, from 1 January 2027",
  "Scottish landfill tax, Welsh landfill disposals tax and the Scottish aggregates tax",
  "Customs duties, gambling duties, vehicle excise duty on business vehicles and stamp duty on shares: still to be checked (issue 3055)",
];

/**
 * The firm tests at RULES_COMMIT with RULES_MERGED: YAML cases that give a firm's inputs
 * (a `firms` block or firm_ inputs), and the test functions in
 * tests/test_firm_*.py. Pull request 3083's law checks are not counted.
 */
export const RULES_TESTS = { yamlCases: 873, yamlFiles: 94, pythonTests: 321, pythonFiles: 25 };
