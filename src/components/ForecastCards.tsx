import type { ForecastCard } from '../api/types'
import { formatPeso } from '../utils/currency'

function formatValue(value: number, format: ForecastCard['format']): string {
  if (format === 'money') {
    return formatPeso(value)
  }
  if (format === 'percent') {
    return `${value.toFixed(2)}%`
  }
  return value.toLocaleString()
}

function ArrowIcon({ direction }: { direction: ForecastCard['direction'] }) {
  if (direction === 'up') {
    return (
      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path
          fillRule="evenodd"
          d="M12 7a1 1 0 01.707.293l6 6a1 1 0 01-1.414 1.414L13 10.414V17a1 1 0 11-2 0v-6.586l-4.293 4.293a1 1 0 01-1.414-1.414l6-6A1 1 0 0112 7z"
          clipRule="evenodd"
        />
      </svg>
    )
  }
  if (direction === 'down') {
    return (
      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path
          fillRule="evenodd"
          d="M12 17a1 1 0 01-.707-.293l-6-6a1 1 0 111.414-1.414L11 14.586V7a1 1 0 112 0v7.586l4.293-4.293a1 1 0 011.414 1.414l-6 6A1 1 0 0112 17z"
          clipRule="evenodd"
        />
      </svg>
    )
  }
  return (
    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" d="M5 12a1 1 0 011-1h12a1 1 0 110 2H6a1 1 0 01-1-1z" clipRule="evenodd" />
    </svg>
  )
}

export default function ForecastCards({ cards }: { cards: ForecastCard[] }) {
  if (cards.length === 0) return null

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((card) => {
        const up = card.direction === 'up'
        const down = card.direction === 'down'
        const tone = up ? 'text-green-600' : down ? 'text-red-600' : 'text-gray-500'

        return (
          <div key={card.key} className="bg-white shadow-sm rounded-lg p-5">
            <div className="text-sm text-gray-500">{card.label}</div>
            <div className="mt-1 text-3xl font-semibold text-gray-900">{formatValue(card.value, card.format)}</div>
            <div className="mt-2 flex items-center gap-2">
              <span className={`inline-flex items-center gap-1 font-semibold ${tone}`}>
                <ArrowIcon direction={card.direction} />
                {Math.abs(card.pct_change).toFixed(2)}%
              </span>
              {card.previous_value !== undefined && card.previous_value !== null && (
                <span className="text-xs text-gray-400">vs {formatValue(card.previous_value, card.format)}</span>
              )}
            </div>
            {card.sub && <div className="mt-1 text-xs text-gray-400">{card.sub}</div>}
          </div>
        )
      })}
    </div>
  )
}