const pesoFormatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const pesoCompactFormatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

export function formatPeso(value: number): string {
  return pesoFormatter.format(Number.isFinite(value) ? value : 0)
}

export function formatPesoCompact(value: number): string {
  return pesoCompactFormatter.format(Number.isFinite(value) ? value : 0)
}
