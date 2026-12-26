export const AMOUNTS = Array.from({ length: 365 }, (_, i) => i + 1)
export const TARGET = AMOUNTS.reduce((sum, amount) => sum + amount, 0)
