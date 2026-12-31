import { Link } from 'react-router-dom'
import type { InvestmentSummary } from '../api/types'
import { formatPeso } from '../utils/currency'

const peso = formatPeso

export default function InvestmentCard({ data }: { data: InvestmentSummary }) {
  const hasTarget = data.investment_target > 0
  const pct = Math.min(100, Math.max(0, data.recovered_pct))

  return (
    <div className="bg-white shadow-sm rounded-lg p-5">
      <div className="flex flex-wrap justify-between items-start gap-2 mb-4">
        <div>
          <h3 className="font-medium text-gray-800">Construction Investment Payback</h3>
          <p className="text-xs text-gray-400 mt-0.5">
            Farm profit (sales minus operating expenses) counted against the cost of building the poultry house.
          </p>
        </div>
        <Link to="/settings" className="text-sm text-indigo-600 hover:underline">
          Set budget →
        </Link>
      </div>

      {!hasTarget ? (
        <div className="text-sm text-gray-500">
          No construction cost yet. Set a <span className="font-medium">Poultry House Construction Budget</span> in Settings, or record
          expenses under the <span className="font-medium">Construction</span> category.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Figure label={data.target_basis === 'budget' ? 'Construction Budget' : 'Construction Cost'} value={peso(data.investment_target)} />
            <Figure
              label="Spent on Construction"
              value={peso(data.construction_spent)}
              sub={data.budget_used_pct !== null ? `${data.budget_used_pct}% of budget` : `${data.construction_entries} expense(s)`}
            />
            <Figure label="Recovered from Profit" value={peso(data.recovered)} tone="good" />
            <Figure label="Remaining to Recover" value={peso(data.remaining_to_recover)} tone={data.remaining_to_recover > 0 ? 'bad' : 'good'} />
          </div>

          <div className="mt-4">
            <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
              <div className="h-full bg-green-600 rounded-full transition-all" style={{ width: `${pct}%` }} />
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-gray-500">
              <span>{data.recovered_pct}% paid back</span>
              <span>
                {data.is_paid_back
                  ? 'Investment fully paid back'
                  : data.est_payback_date
                    ? `Est. payback ${data.est_payback_date} (~${data.months_to_payback} mo at ${peso(data.avg_monthly_profit_6m)}/mo)`
                    : 'No positive monthly profit yet to estimate payback'}
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function Figure({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad' }) {
  const color = tone === 'good' ? 'text-green-700' : tone === 'bad' ? 'text-red-600' : 'text-gray-900'
  return (
    <div>
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`mt-0.5 text-lg font-semibold ${color}`}>{value}</div>
      {sub && <div className="text-xs text-gray-400">{sub}</div>}
    </div>
  )
}
