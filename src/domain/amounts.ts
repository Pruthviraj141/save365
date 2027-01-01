export const MIN_AMOUNT = 20
export const MAX_AMOUNT = 2000
export const STEP_AMOUNT = 20
export const BLOCK_COUNT = 100
export const AMOUNTS: readonly number[] = Array.from(
  { length: BLOCK_COUNT },
  (_, i) => (i + 1) * STEP_AMOUNT,
)
export const TARGET = AMOUNTS.reduce((sum, amount) => sum + amount, 0)

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

const inrCompactNumberFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
})

export function formatINR(amount: number): string {
  return inrFormatter.format(amount)
}

export function formatIndianNumber(value: number): string {
  return inrCompactNumberFormatter.format(value)
}

export function isValidAmount(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_AMOUNT &&
    value <= MAX_AMOUNT &&
    value % STEP_AMOUNT === 0
  )
}
