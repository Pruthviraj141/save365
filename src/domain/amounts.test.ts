import { expect, it } from 'vitest'
import { AMOUNTS, BLOCK_COUNT, isValidAmount, STEP_AMOUNT, TARGET } from './amounts'

it('lists 100 rupee amounts (20 to 2000, step 20) and totals ₹1,01,000', () => {
  expect(AMOUNTS).toHaveLength(BLOCK_COUNT)
  expect(BLOCK_COUNT).toBe(100)
  expect(new Set(AMOUNTS).size).toBe(100)
  AMOUNTS.forEach((amount, i) => expect(amount).toBe((i + 1) * STEP_AMOUNT))
  expect(AMOUNTS[0]).toBe(20)
  expect(AMOUNTS[AMOUNTS.length - 1]).toBe(2000)
  expect(TARGET).toBe(101000)

  expect(isValidAmount(20)).toBe(true)
  expect(isValidAmount(1000)).toBe(true)
  expect(isValidAmount(2000)).toBe(true)
  expect(isValidAmount(1)).toBe(false)
  expect(isValidAmount(30)).toBe(false)
  expect(isValidAmount(365)).toBe(false)
  expect(isValidAmount(2020)).toBe(false)
})
