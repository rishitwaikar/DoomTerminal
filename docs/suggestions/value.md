# Value tab: suggested analysis for the US stock market

Status: suggestion only. No code changed. Scope: US stock market (`scanner/markets.py` id `us`). UK and India keep the current six-check tab.

## 1. What the tab does today

- `static/value.js`: a comma-separated list of up to 40 tickers, **Analyse**, **Sample portfolio**, and **Backtest** (sends the list to DoomBot as an equal-money basket).
- Sample portfolio (`scanner/value.py` `SAMPLE["us"]`): BRK-B, JNJ, KO, PG, CVX, XOM, VZ, PFE, CSCO, BAC. It is an example, not a recommendation.
- Six checks in `scanner/value.py` `CHECKS`: P/E < 15, P/B < 1.5, EV/EBITDA < 10, dividend yield > 2%, FCF yield > 5%, debt/equity < 100%.
- Table columns: P/E, forward P/E, P/B, EV/EBITDA, dividend yield, FCF yield, debt/equity, margin, ROE, checks passed. Medians sit above the table.
- Data path: `scanner/sources.py` `fetch_info` (Yahoo, one request per stock, cached 3 days in `data/enrich.json`). When an SEC identity is set, `scanner/filings.py` `value_metrics` (edgartools, about 2 requests per company) replaces `pe`, `pb`, `margin` and `fcf_yield`.

The new sections below keep this structure: the same input box, the same cache, and the same `stat()` / `tag g|r` styling. The pure maths should live in `scanner/value.py` as offline functions with `python -m scanner.value` assertions, as the file already does.

## 2. Method catalogue

Units: money in USD; per-share values use diluted shares; `%` values are stored as percentages, as the rest of the project does. Every method lists its formula, the inputs it needs (field names in section 5), and where it comes from.

### 2.1 Cash-flow analysis

**Owner earnings** (Buffett)
- Formula: `OE = NI + D&A − CapEx − ΔWC`. Buffett's version subtracts *maintenance* capex; the filings do not split it, so the primary figure uses total CapEx (conservative). Show a second figure with `CapEx` replaced by D&A as a bound. Do not add back stock-based compensation (Buffett treated it as a real cost).
- Inputs: `ni`, `da`, `capex`, `delta_wc` (cash-flow statement change in operating working capital; a cash outflow is negative).
- Source: Buffett, Berkshire Hathaway 1986 Annual Letter.
- Tab: a row in the cash-flow table for each of the last five fiscal years, and per-share OE in the intrinsic-value card.

**Free cash flow and FCF yield**
- Formula: `FCF = OCF − CapEx`; `FCF yield = FCF / market cap × 100` (the enterprise-value version, `FCF / EV`, sits next to it).
- Inputs: `ocf`, `capex`, `mcap`, `ev`.
- Source: Rappaport and Mauboussin, *Expectations Investing* (2001); Damodaran's cash-flow valuation notes.
- Tab: column "FCF yield" in the metrics table (the existing one, now computed from annual figures for the SEC path, which is the same basis as the cash-flow table). Note that Yahoo's `freeCashflow` is trailing twelve months, while the SEC path uses the last fiscal year. Pick one basis and label it.

**Margin and cash conversion**
- Formula: `FCF margin = FCF / revenue`; `cash conversion = FCF / NI` (flag below 0.8 for three years running); `accruals ratio = (NI − OCF) / average total assets` (high positive values mean low earnings quality).
- Inputs: `revenue`, `ni`, `ocf`, `capex`, `total_assets`.
- Source: Sloan, "Do Stock Prices Fully Reflect Information in Accruals and Cash Flows?", *The Accounting Review* (1996) (accruals); the cash-conversion ratio is common practice.
- Tab: three columns in the cash-flow table, with a tag on the accruals ratio.

**Multi-year cash-flow trends**
- Formula: `CAGR = (last / first)^(1/(n−1)) − 1` over the last n years, where first and last are positive (else "n/m"); `years FCF > 0` out of the last 10; `FCF per share CAGR − FCF CAGR` as the dilution gap (buybacks help, dilution hurts).
- Inputs: annual `ocf`, `capex`, `diluted_shares` for 10 years where filed.
- Source: the owner-earnings consistency test in Buffett's letters; per-share cash-flow growth is standard in Mauboussin's work.
- Tab: a five- or ten-year strip per stock with OCF, FCF and OE, plus the CAGR and the count of positive years.

### 2.2 Quality and risk metrics

**ROIC**
- Formula: `ROIC = NOPAT / invested capital`, where `NOPAT = EBIT × (1 − effective tax rate)` and `invested capital = total debt + total equity − cash and short-term investments` (averages are better; use the year-end figures if only those exist).
- Inputs: `ebit`, `tax_expense`, `pretax_income`, `total_debt`, `equity`, `cash`.
- Source: Koller, Goedhart and Wessels, *Valuation* (McKinsey).
- Tab: metrics table column; green at 15% or more, red below 8% (house thresholds, editable).

**Greenblatt earnings yield and return on capital (magic formula)**
- Formula: `earnings yield = EBIT / EV`; `return on capital = EBIT / (net working capital + net PP&E)`, with `NWC = (current assets − cash) − (current liabilities − short-term debt)`. Each stock gets a rank on each measure; the combined rank orders the list.
- Inputs: `ebit`, `ev`, `current_assets`, `cash`, `current_liabilities`, `short_debt`, `ppe_net`.
- Source: Greenblatt, *The Little Book That Beats the Market* (2005).
- Tab: two rank columns (1 best) and a combined rank. Financials and utilities are excluded by sector, as Greenblatt did.

**Lynch PEG**
- Formula: `PEG = (P/E) / (expected EPS growth, % a year)`. Below 1 is attractive; above 2 is expensive. Growth is the 5-year expected rate; where that is missing, the historical 5-year EPS CAGR, labelled as such.
- Inputs: `pe`, `eps_growth_5y` (expected) or `eps_cagr_5y` (historical).
- Source: Lynch, *One Up on Wall Street* (1989).
- Tab: a column in the metrics table. Negative growth gives "n/m".

**Piotroski F-score (0 to 9)**
- Formula: one point for each of nine signals.
  - Profitability: ROA > 0; OCF > 0; ΔROA > 0; OCF / total assets > ROA (accrual test).
  - Leverage and liquidity: long-term debt / average assets down; current ratio up; no new common equity issued in the year.
  - Operating efficiency: gross margin up; asset turnover (revenue / beginning total assets) up.
- Inputs (two years): `ni`, `total_assets`, `ocf`, `long_debt`, `current_assets`, `current_liabilities`, `shares_out` or `equity_issued`, `gross_profit`, `revenue`.
- Source: Piotroski, "Value Investing: The Use of Historical Financial Statement Information to Separate Winners from Losers", *Journal of Accounting Research* (2000).
- Tab: a badge (0 to 9) with the nine signals listed in the tooltip, each shown as pass or fail.

**Altman Z-score**
- Formula (manufacturers, 1968): `Z = 1.2·X1 + 1.4·X2 + 3.3·X3 + 0.6·X4 + 1.0·X5`, with `X1 = working capital / total assets`, `X2 = retained earnings / total assets`, `X3 = EBIT / total assets`, `X4 = market value of equity / total liabilities`, `X5 = revenue / total assets`. Zones: above 2.99 safe, 1.81 to 2.99 grey, below 1.81 distress.
- Formula (non-manufacturers, 1995): `Z'' = 6.56·X1 + 3.26·X2 + 6.72·X3 + 1.05·X4`, where `X4` uses book equity. Zones: above 2.60 safe, 1.10 to 2.60 grey, below 1.10 distress.
- Inputs: `current_assets`, `current_liabilities`, `total_assets`, `retained_earnings`, `ebit`, `mcap`, `total_liabilities`, `revenue`, `equity`.
- Source: Altman, *Journal of Finance* (1968); Altman's 1993 and 1995 updates for Z''.
- Tab: a zone tag. It is also a global safety filter for every preset.

**Margin of safety**
- Formula: `MoS = (intrinsic value − price) / intrinsic value`. Use the median of the intrinsic-value methods that could be computed, and say how many there were.
- Inputs: the intrinsic values from 2.3, and `price`.
- Source: Graham, *The Intelligent Investor* (1949; 1973 revision), which asks for a price well under value to allow for error. The tab's default buy line is 25%; Graham's own illustrations use about one-third.
- Tab: a green, amber or red figure on each row and in the intrinsic-value card.

### 2.3 Intrinsic value

**Graham number**
- Formula: `GN = √(22.5 × EPS × BVPS)`, where 22.5 = 15 × 1.5. Defined only when EPS and book value per share are both positive.
- Inputs: `eps_ttm`, `bvps`.
- Source: Graham, *The Intelligent Investor* (1973 revision); the 22.5 rule of thumb is in the defensive-investor chapter.
- Tab: intrinsic-value card, with price against GN and the MoS.

**Graham's intrinsic-value formula (1974 revision)**
- Formula: `V = EPS × (8.5 + 2g) × 4.4 / Y`. `g` is the expected annual growth in percent for 7 to 10 years; `Y` is the AAA corporate bond yield in percent. The 4.4 is the yield Graham used as his baseline. Graham later said the formula is a rough check, not a precise value.
- Inputs: `eps_ttm`, `eps_growth_5y` (or a labelled proxy), `aaa_yield` (FRED `DAAA`, new; see section 5).
- Source: Graham, *The Intelligent Investor* (1973 revision).
- Tab: a second line in the card, labelled "rough check", with the AAA yield and the growth used shown.

**Net current asset value (net-net)**
- Formula: `NCAV = current assets − total liabilities`; `NCAV per share = NCAV / shares`. Graham's buy test: price at or below two-thirds of NCAV per share.
- Inputs: `current_assets`, `total_liabilities`, `shares_out`, `price`.
- Source: Graham and Dodd, *Security Analysis* (1934); Graham, *The Intelligent Investor*.
- Tab: NCAV per share and a "net-net" tag. Very few stocks pass, which is the point.

**Greenwald earnings power value (EPV)**
- Formula: `EPV per share = (normalised EBIT × (1 − t)) / WACC / shares + (cash − debt) / shares`. Normalised EBIT is the average of the last five years (or the TTM figure if that is not available), with no growth assumed. The gap between EPV and price is the value the market gives to growth.
- Inputs: `ebit` (five years), `tax_rate`, `wacc` (see the two-stage DCF), `cash`, `total_debt`, `shares_out`.
- Source: Greenwald, Kahn, Sonkin and van Biema, *Value Investing: From Graham to Buffett and Beyond* (2001).
- Tab: an "EPV" line in the card, with the growth value shown as the difference from price.

**Two-stage discounted cash flow**
- Formula: `value per share = [Σ(t=1..10) FCF_t / (1+r)^t + TV / (1+r)^10 + cash − debt] / shares`, where `TV = FCF_10 × (1+g_T) / (r − g_T)`.
  - Stage 1 (years 1 to 5): `FCF_t = FCF_0 × (1+g1)^t`, with `g1 = min(five-year FCF CAGR, 10%)` by default.
  - Stage 2 (years 6 to 10): growth fades linearly from `g1` to `g_T`.
  - `g_T = 2.5%` by default.
  - `r` (discount rate) = 9% by default. The CAPM alternative is `r = risk-free rate + β × 5%`, with the 10-year Treasury from FRED `DGS10` (already fetched by `scanner/credit.py`), and it is shown next to the default.
  - Start from owner earnings, not reported FCF, when the two differ by more than 20%.
- Inputs: `fcf_0` (or OE), `fcf_history`, `beta`, `dgs10`, `cash`, `total_debt`, `shares_out`.
- Source: the standard two-stage model, as in Koller et al., *Valuation*; the owner-earnings base is Buffett's.
- Tab: input panel with the four assumptions editable; output is the per-share value and MoS.

**Reverse DCF (market-implied growth)**
- Formula: solve for `g1` in the two-stage model so that the per-share value equals the price. Use bisection on `g1` between −20% and +30%, with `g_T` and `r` as above. Report the result as "the price needs X% a year for five years, then fading to Y%".
- Inputs: the same as the two-stage DCF, plus `price`.
- Source: Rappaport and Mauboussin, *Expectations Investing* (2001).
- Tab: one line in the card. It is the most useful sentence the tab can show, so put it at the top of the intrinsic-value section.

### 2.4 Pre-set screens use these methods

The screens are in section 4. Every screen also requires an Altman Z above the distress line (or Z'' above 1.10) unless the user turns that off.

## 3. Tab layout

The tab keeps the current input bar and adds four sections.

0. **Header.** The ticker box, **Analyse**, **Sample portfolio**, **Backtest**, and a preset selector (chips, like the Screens tab's `#presets`). A note under the box says the fundamentals' source and age.
1. **Cash-flow analysis.** Per stock: FCF yield, FCF margin, cash conversion, accruals ratio, owner earnings (total capex and D&A bound), and a five- or ten-year strip of OCF, FCF and OE with CAGRs and the count of positive years. Medians at the top.
2. **Metrics.** Per stock: ROIC, earnings yield (EBIT/EV), return on capital, both magic-formula ranks, PEG, Piotroski badge, Altman zone, and the six existing checks as a count. Each column has a tooltip stating the formula and the threshold.
3. **Intrinsic value.** The reverse-DCF sentence first, then per stock: price, Graham number, Graham formula (rough check), NCAV per share, EPV, two-stage DCF, median intrinsic value, MoS. The assumptions panel is at the top of the section, with the defaults shown. Colour: green at or above the buy line, amber between 0 and the buy line, red when negative.
4. **Screening.** The selected preset with its criteria listed, each criterion shown as pass or fail per stock, and the matching rows sorted by the preset's rank. The **Backtest** button stays here and sends the matching list.

Non-US markets: keep the current six-check tab. Show sections 1 to 4 only when the market is `us`.

## 4. Preset screens

Each screen gives its numeric criteria. The screen runs on the Value tab's list, or on the universe once fundamentals are cached for it (section 5, coverage).

**S1. Graham defensive (Graham, *The Intelligent Investor*, defensive-investor chapter, adapted)**
- P/E ≤ 15.
- P/E × P/B ≤ 22.5.
- Current ratio ≥ 2.0.
- Total debt ≤ net current assets (Graham's test; net current assets = current assets − current liabilities).
- Positive EPS in each of the last five fiscal years.
- A dividend paid in the last year (dividend yield > 0).
- Sort: Graham number ÷ price, highest first.

**S2. Magic formula (Greenblatt, 2005)**
- Universe: US common stocks, excluding financials and utilities by sector; market cap ≥ $50M.
- EBIT / EV > 0 and ROIC > 0.
- Rank on earnings yield and on return on capital; sort by the sum of the two ranks, lowest first.
- Hold the top 30 (Greenblatt's count). Rebalance once a year.

**S3. Net-net (Graham)**
- NCAV per share > 0.
- Price ≤ 0.667 × NCAV per share (two-thirds).
- Sort: price ÷ NCAV per share, lowest first.
- Expect very few names; the empty result is valid.

**S4. Lynch growth at a reasonable price**
- PEG > 0 and PEG ≤ 1.0.
- Five-year EPS growth between 10% and 25%.
- Debt/equity ≤ 80% (house rule; Lynch preferred low debt without giving a fixed figure).
- Sort: PEG, lowest first.

**S5. Piotroski value**
- F-score ≥ 8 (the top of Piotroski's sample).
- P/B ≤ 1.5 (book-to-market ≥ 0.67; Piotroski's test was on high book-to-market firms).
- Sort: F-score, highest first, then P/B, lowest first.

**S6. Cash compounder (owner-earnings style; a house composite, not a published screen)**
- Five-year average ROIC ≥ 15%.
- FCF > 0 in each of the last five fiscal years.
- Five-year cumulative FCF ÷ net income ≥ 0.8.
- Debt/equity ≤ 80%.
- Price ≤ 75% of the median intrinsic value (MoS ≥ 25%).
- Sort: MoS, highest first.

**Global safety filter (applies to S1 to S6, can be switched off)**
- Altman Z ≥ 1.81 (manufacturers) or Z'' ≥ 1.10 (others).

## 5. Data fields

### 5.1 Already in the project

Yahoo, from `scanner/sources.py` `fetch_info` (cached 3 days):
- `pe` (trailingPE), `fpe` (forwardPE), `pb` (priceToBook), `ev_ebitda` (enterpriseToEbitda), `div_yield` (dividendRate ÷ price), `de` (debtToEquity), `margin` (profitMargins), `fcf_yield` (freeCashflow ÷ marketCap), `roe` (returnOnEquity).
- `eps_growth_q` (earningsQuarterlyGrowth), `rev_growth_q` (revenueGrowth), `float_m`, `short_pct`, `inst_pct`, `next_earnings`, `sector`, `industry`, `name`.

Price and volume, from `scanner/metrics.py` `compute_row` (from `fetch_history`, two years of daily bars): `price`, `y1`, `m1`, `m3`, `m6`, `mom`, `dvol_m`, `stage`.

Universe, from `scanner/sources.py` `load_universe` (Nasdaq screener): `ticker`, `name`, `sector`, `industry`, `mcap`.

SEC, from `scanner/filings.py` (edgartools, `CONCEPTS` and `value_from_facts`):
- Annual and quarterly series for `rev`, `eps_d`, `eps_b`, `ni`, `gp`, `oi` (OperatingIncomeLoss, usable as EBIT).
- Diluted shares (`WeightedAverageNumberOfDilutedSharesOutstanding`), equity (`StockholdersEquity`), OCF (`NetCashProvidedByUsedInOperatingActivities`), and CapEx (`PaymentsToAcquirePropertyPlantAndEquipment`).
- Only `pe`, `pb`, `margin` and `fcf_yield` are returned today. `series_from_facts` already holds the annual series; `value_from_facts` drops them.

Also in the project: FRED `DGS10` (10-year Treasury, `scanner/credit.py`, needs the user's FRED key).

### 5.2 To add

Balance sheet, from SEC company facts (US-GAAP concept names; check each against a real filing):
- `total_assets` (`Assets`), `current_assets` (`AssetsCurrent`), `current_liabilities` (`LiabilitiesCurrent`), `total_liabilities` (`Liabilities`).
- `long_debt` (`LongTermDebtNoncurrent`), `short_debt` (`DebtCurrent` or `LongTermDebtCurrent`), `cash` (`CashAndCashEquivalentsAtCarryingValue`, plus `ShortTermInvestments` where reported).
- `retained_earnings` (`RetainedEarningsAccumulatedDeficit`), `ppe_net` (`PropertyPlantAndEquipmentNet`), `shares_out` (`dei:EntityCommonStockSharesOutstanding`), `bvps` (from equity and shares).

Income statement:
- `tax_expense` (`IncomeTaxExpenseBenefit`), `pretax_income` (`IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest`), giving the effective tax rate.
- `da` (`DepreciationDepletionAndAmortization`, or `DepreciationAmortizationAndAccretionNet` where a filer uses that), `interest_expense` (`InterestExpense`).
- `cost_of_revenue` (`CostOfRevenue` or `CostOfGoodsAndServicesSold`), as a fallback when `GrossProfit` is missing.

Cash flow:
- `delta_wc` (`IncreaseDecreaseInOperatingCapital`, sign reversed), `stock_comp` (`ShareBasedCompensation`, shown but not added back to owner earnings).
- `dividends_paid` (`PaymentsOfDividends`), `buybacks` (`PaymentsForRepurchaseOfCommonStock`), `equity_issued` (`ProceedsFromIssuanceOfCommonStock`, for Piotroski).

Market and macro:
- `beta` (Yahoo `beta`), which the CAPM discount rate needs.
- `total_debt`, `total_cash`, `ev`, `book_value`, `eps_ttm` and `mcap` as Yahoo returns them: store them in `fetch_info` (`totalDebt`, `totalCash`, `enterpriseValue`, `bookValue`, `trailingEps`, `marketCap`). Yahoo's `freeCashflow` is trailing twelve months, which conflicts with the annual basis (section 2.1).
- `aaa_yield`: FRED `DAAA` (Moody's AAA), for the Graham 1974 formula. A second FRED key is not needed; the existing FRED path can fetch it.
- `eps_growth_5y`: a five-year expected EPS growth rate. Yahoo's `earningsGrowth` is for the next year and is not a five-year estimate. Until a source is added, use `eps_cagr_5y` from SEC annual EPS and label it as historical.

History, to persist:
- Ten years of annual OCF, CapEx, FCF, NI, EBIT, revenue, diluted shares. SEC facts already hold these; the gap is keeping them (`value_from_facts` uses only the latest) and fetching the balance-sheet concepts above.

### 5.3 Coverage gap (not a field)

- `engine._enrich` fetches Yahoo fundamentals only for the `enrich_top` liquid stocks with the best six-month momentum. A value screen across the universe would therefore only see momentum winners. Options:
  1. A background pass that fills fundamentals for every screened name, cached 3 days; about 1 Yahoo request per stock, and about 2 SEC requests per company, so it needs a rate budget.
  2. Run the screens only on the Value tab's list and on cached names, and say so.
  Option 2 is the cheaper first step.
- SEC facts are per company: the screen cannot batch them.

## 6. Build notes for the value-engine task

- Put the methods in `scanner/value.py` as pure functions over plain dicts, with an offline self-check, as the file does now.
- `scanner/filings.py` `value_from_facts` should return the balance-sheet and multi-year series, not only four ratios.
- Keep "n/m" for negative denominators, a missing input, or an undefined formula (for example a negative NCAV). A missing input neither passes nor fails a screen, as the current `score` does.
- Keep Yahoo and SEC values side by side and label which basis each number used.

## 7. Sources

Written from the published methods listed below. No live web search was run for this document, so the citations are from memory; check edition and page numbers before quoting them in the tab.

- Graham and Dodd, *Security Analysis* (1934).
- Graham, *The Intelligent Investor* (1949; 1973 revision; Zweig ed. 2003).
- Buffett, Berkshire Hathaway Annual Letter (1986), on owner earnings.
- Greenwald, Kahn, Sonkin and van Biema, *Value Investing: From Graham to Buffett and Beyond* (2001).
- Greenblatt, *The Little Book That Beats the Market* (2005).
- Lynch, *One Up on Wall Street* (1989).
- Piotroski, "Value Investing: The Use of Historical Financial Statement Information to Separate Winners from Losers", *Journal of Accounting Research* (2000).
- Altman, "Financial Ratios, Discriminant Analysis and the Prediction of Corporate Bankruptcy", *Journal of Finance* (1968); Altman (1993), *Corporate Financial Distress and Bankruptcy*, for Z''.
- Sloan, "Do Stock Prices Fully Reflect Information in Accruals and Cash Flows About Future Earnings?", *The Accounting Review* (1996).
- Koller, Goedhart and Wessels, *Valuation* (McKinsey & Company).
- Rappaport and Mauboussin, *Expectations Investing* (2001).

Shortcut: the Graham 1974 formula and the CAPM discount rate are rough checks, not precise values; the tab must label them as such. Upgrade when a five-year growth estimate source is added.
