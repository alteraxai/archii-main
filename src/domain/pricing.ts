import type { PricingBreakdown, PricingInputs, PricingSettings } from './types'

/**
 * Defaults copied from the Assumption sheet of ARCHII WORKING SHEET.xlsx.
 * importDutyRate is 30% on purpose: the workbook's formulas apply the 30% cell, and the
 * separate 10% "Import Duty" cell is not referenced by any formula.
 */
export const DEFAULT_PRICING_SETTINGS: PricingSettings = {
  haulageThb: 10000,
  customsClearanceThb: 20000,
  originChargeUsd: 5000,
  usSalesTax: 0.1,
  oceanFreightUsd: 2000,
  insuranceRate: 0.03,
  containerCapacityCbm: 67.7,
  loadingFactor: 0.5,
  importDutyRate: 0.3,
  vatRate: 0.07,
  handlingRate: 0.3,
  cubicInchesPerCbm: 61023.7,
  exchangeRateThbPerUsd: 32.34,
  roundUpStepThb: 100,
}

/**
 * Suggested selling price per unit, following the "Price Calculation Sheet" columns G to T:
 *   ex-work   = retail USD x (1 + US sales tax) x exchange rate
 *   CBM       = W x D x H (inches) / 61,023.7
 *   freight   = CBM / usable container CBM x (origin charge USD + ocean freight USD) x exchange rate
 *   insurance = ex-work x insurance rate
 *   duty      = (ex-work + freight + insurance) x duty rate
 *   VAT       = (ex-work + freight + insurance + duty) x VAT rate
 *   local     = CBM / usable container CBM x (haulage + customs clearance)
 *   handling  = ex-work x handling rate
 *   suggested = sum of all of the above
 *
 * Note: in the workbook only row 2 has a correct local charge formula. Other rows point at the
 * wrong cells and show about 0, so their suggested prices are slightly lower than this function's.
 */
export function calculateSuggestedPrice(inputs: PricingInputs, s: PricingSettings): PricingBreakdown {
  const usableCbm = s.containerCapacityCbm * s.loadingFactor
  const salesTaxUsd = inputs.retailUsd * s.usSalesTax
  const exworkThb = (inputs.retailUsd + salesTaxUsd) * s.exchangeRateThbPerUsd
  const cbm = (inputs.widthIn * inputs.depthIn * inputs.heightIn) / s.cubicInchesPerCbm
  const share = usableCbm > 0 ? cbm / usableCbm : 0
  const freightThb = share * (s.originChargeUsd + s.oceanFreightUsd) * s.exchangeRateThbPerUsd
  const insuranceThb = exworkThb * s.insuranceRate
  const dutyThb = (exworkThb + freightThb + insuranceThb) * s.importDutyRate
  const vatThb = (exworkThb + freightThb + insuranceThb + dutyThb) * s.vatRate
  const localChargeThb = share * (s.haulageThb + s.customsClearanceThb)
  const handlingThb = exworkThb * s.handlingRate
  const suggestedPrice =
    exworkThb + freightThb + insuranceThb + dutyThb + vatThb + localChargeThb + handlingThb

  return {
    retailUsd: inputs.retailUsd,
    salesTaxUsd,
    exworkThb,
    cbm,
    freightThb,
    insuranceThb,
    dutyThb,
    vatThb,
    localChargeThb,
    handlingThb,
    suggestedPrice,
  }
}
