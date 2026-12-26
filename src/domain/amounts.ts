export const MIN_AMOUNT = 1
export const MAX_AMOUNT = 365
export const AMOUNTS: readonly number[] = Array.from(
  { length: MAX_AMOUNT },
  (_, i) => i + 1,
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
    value <= MAX_AMOUNT
  )
}
