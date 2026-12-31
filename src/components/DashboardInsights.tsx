import { useEffect, useState, type ReactNode } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Legend,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import client from '../api/client'
import { formatPeso, formatPesoCompact } from '../utils/currency'

export type Insights = {
  payback: { target: number; recovered: number; remaining: number; recovered_pct: number; monthly_pace: number; pace_months: number; months_to_payback: number | null; est_date: string | null; has_sales: boolean }
  month: { from: string; to: string; revenue: number; expenses: number; profit: number; prev_revenue: number; prev_expenses: number; prev_profit: number }
  receivable: { amount: number; orders: number }
  feed: { sacks_left: number; sacks_used_30d: number; days_left: number | null; by_type: { feed_type: string; sacks: number }[] }
  capital: number
  all_time: { revenue: number; expenses: number; construction: number; net: number }
  expenses_by_category: { category: string; amount: number }[]
  batches: { id: number; batch_code: string }[]
  sales_by_product: { product_type: string; amount: number; kg: number; pieces: number; by_batch: Record<string, number> }[]
  mortality_30d: { date: string; quantity: number; by_batch: Record<string, number> }[]
  growth: { batch_code: string; points: { age: number; date: string; kg: number }[] }[]
  target_weight_kg: number
  target_market_age_days: number
}

const SERIES = ['#2a78d6', '#eb6834', '#1baf7a']
const INK = { primary: '#0b0b0b', secondary: '#52514e', muted: '#898781', grid: '#e1e0d9', axis: '#c3c2b7', good: '#006300', critical: '#d03b3b' }
const AXIS_TICK = { fill: INK.muted, fontSize: 12 }
const NO_BATCH = 'No batch'

function makeBatchColor(batches: Insights['batches']) {
  return (code: string) => {
    if (code === NO_BATCH) return INK.axis
    const i = batches.findIndex((b) => b.batch_code === code)
    return i >= 0 && i < SERIES.length ? SERIES[i] : INK.muted
  }
}

function BatchFilter({ batches, value, onChange, colorOf }: { batches: string[]; value: string; onChange: (v: string) => void; colorOf: (c: string) => string }) {
  if (batches.length < 2) return null
  const chip = (key: string, label: string, color?: string) => (
    <button
      key={key}
      type="button"
      onClick={() => onChange(key)}
      aria-pressed={value === key}
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm border ${
        value === key ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
      }`}
    >
      {color && <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: color }} />}
      {label}
    </button>
  )
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-gray-500 mr-1">Show batch:</span>
      {chip('all', 'All batches')}
      {batches.map((b) => chip(b, b, colorOf(b)))}
    </div>
  )
}

function BatchLegend({ items, colorOf, unit }: { items: { code: string; total: number }[]; colorOf: (c: string) => string; unit: 'peso' | 'birds' }) {
  if (!items.length) return null
  return (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
      {items.map((it) => (
        <span key={it.code} className="inline-flex items-center gap-1.5">
          <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: colorOf(it.code) }} />
          {it.code}:{' '}
          <span className="font-medium text-gray-900">{unit === 'peso' ? formatPeso(it.total) : `${it.total.toLocaleString()} bird${it.total === 1 ? '' : 's'}`}</span>
        </span>
      ))}
    </div>
  )
}

function shortDate(d: string) {
  const date = new Date(`${d}T00:00:00`)
  return Number.isNaN(date.getTime()) ? d : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function delta(current: number, previous: number): { text: string; up: boolean } | null {
  if (Math.abs(previous) < 0.005) return null
  const pct = ((current - previous) / Math.abs(previous)) * 100
  return { text: `${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct).toFixed(0)}% vs same days last month`, up: pct >= 0 }
}

function Tile({ label, value, sub, tone, children }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad'; children?: ReactNode }) {
  return (
    <div className="bg-white shadow-sm rounded-lg p-5">
      <div className="text-sm text-gray-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold" style={{ color: tone === 'bad' ? INK.critical : tone === 'good' ? INK.good : INK.primary }}>
        {value}
      </div>
      {sub && <div className="text-xs mt-0.5 text-gray-500">{sub}</div>}
      {children}
    </div>
  )
}

function Panel({ title, note, children, empty }: { title: string; note?: string; children: ReactNode; empty?: string | false }) {
  return (
    <div className="bg-white shadow-sm rounded-lg p-5 flex flex-col">
      <h3 className="font-medium text-gray-800">{title}</h3>
      {note && <p className="text-xs text-gray-400 mt-0.5">{note}</p>}
      <div className="mt-3 flex-1">{empty ? <div className="h-48 flex items-center justify-center text-sm text-gray-400 text-center px-4">{empty}</div> : children}</div>
    </div>
  )
}

function PesoTooltip({ active, payload, label, unit }: { active?: boolean; payload?: { name: string; value: number; color?: string; payload?: Record<string, unknown> }[]; label?: string; unit?: 'peso' | 'birds' | 'kg' }) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white border border-gray-200 rounded-md shadow-sm px-3 py-2 text-xs">
      {label !== undefined && <div className="font-medium text-gray-800 mb-1">{label}</div>}
      {payload.filter((p) => payload.length === 1 || Number(p.value) !== 0).map((p) => (
        <div key={p.name} className="flex items-center gap-2 text-gray-600">
          {p.color && <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: p.color }} />}
          <span>{p.name}:</span>
          <span className="font-medium text-gray-900">
            {unit === 'peso' ? formatPeso(p.value) : unit === 'kg' ? `${p.value} kg` : `${p.value.toLocaleString()} birds`}
          </span>
        </div>
      ))}
    </div>
  )
}

function HBar({ data, nameKey, color }: { data: { name: string; value: number }[]; nameKey: string; color: string }) {
  const height = Math.max(160, data.length * 44 + 20)
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 88, bottom: 4, left: 8 }} barCategoryGap={10}>
        <CartesianGrid horizontal={false} stroke={INK.grid} />
        <XAxis type="number" tick={AXIS_TICK} tickFormatter={(v) => formatPesoCompact(v)} axisLine={{ stroke: INK.axis }} tickLine={false} />
        <YAxis type="category" dataKey="name" tick={{ fill: INK.secondary, fontSize: 12 }} width={120} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: 'rgba(11,11,11,0.04)' }} content={<PesoTooltip unit="peso" />} />
        <Bar dataKey="value" name={nameKey} fill={color} radius={[0, 4, 4, 0]} maxBarSize={24}>
          <LabelList dataKey="value" position="right" formatter={(v: unknown) => formatPesoCompact(Number(v))} style={{ fill: INK.secondary, fontSize: 12 }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

function longDate(d: string) {
  const date = new Date(`${d}T00:00:00`)
  return Number.isNaN(date.getTime()) ? d : date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })
}

function PaybackCard({ p }: { p: Insights['payback'] }) {
  const done = p.remaining <= 0 && p.target > 0
  let headline: string
  let detail: string
  if (p.target <= 0) {
    headline = 'No capital recorded yet'
    detail = 'Record partner capital to see when it will be paid back.'
  } else if (done) {
    headline = 'Capital fully paid back'
    detail = 'Sales have covered everything the partners put in.'
  } else if (!p.has_sales) {
    headline = 'Not enough sales yet to estimate'
    detail = 'The estimate starts once orders are recorded. It uses the average monthly profit from operations (sales minus feed, chicks, labor and other running costs).'
  } else if (p.months_to_payback === null) {
    headline = 'Not paying back at the current pace'
    detail = `Running costs are higher than sales over the last ${p.pace_months} month(s), so the capital is not being recovered yet.`
  } else {
    headline = `About ${p.months_to_payback} month${p.months_to_payback === 1 ? '' : 's'} to go${p.est_date ? ` (around ${longDate(p.est_date)})` : ''}`
    detail = `At ${formatPeso(p.monthly_pace)} profit per month from operations, based on the last ${p.pace_months} month(s).`
  }
  return (
    <div className="bg-white shadow-sm rounded-lg p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-medium text-gray-800">When will the capital be paid back?</h3>
          <div className="mt-1 text-xl font-semibold" style={{ color: done ? INK.good : p.months_to_payback === null && p.has_sales ? INK.critical : INK.primary }}>
            {headline}
          </div>
          <p className="text-sm text-gray-500 mt-1 max-w-2xl">{detail}</p>
        </div>
        <div className="text-right">
          <div className="text-xs text-gray-500">Capital to recover</div>
          <div className="text-lg font-semibold text-gray-900">{formatPeso(p.target)}</div>
        </div>
      </div>
      <div className="mt-4">
        <div className="flex justify-between text-xs text-gray-600 mb-1">
          <span>Recovered {formatPeso(p.recovered)}</span>
          <span>{p.recovered_pct}% · {formatPeso(p.remaining)} left</span>
        </div>
        <div className="h-3 rounded-full bg-gray-100 overflow-hidden">
          <div className="h-full rounded-full" style={{ width: `${Math.min(100, p.recovered_pct)}%`, background: done ? INK.good : SERIES[0] }} />
        </div>
      </div>
    </div>
  )
}

export default function DashboardInsights() {
  const [data, setData] = useState<Insights | null>(null)
  const [batchFilter, setBatchFilter] = useState('all')

  useEffect(() => {
    client.get<Insights>('/dashboard/insights').then((res) => setData(res.data))
  }, [])

  if (!data) return <div className="text-gray-400 text-sm">Loading farm insights…</div>

  const { month } = data
  const revDelta = delta(month.revenue, month.prev_revenue)
  const expDelta = delta(month.expenses, month.prev_expenses)
  const colorOf = makeBatchColor(data.batches)
  const allCodes = data.batches.map((b) => b.batch_code)
  const shown = (code: string) => batchFilter === 'all' || code === batchFilter
  const deathTotals = allCodes
    .filter(shown)
    .map((code) => ({ code, total: data.mortality_30d.reduce((s, d) => s + (d.by_batch[code] ?? 0), 0) }))
    .filter((x) => x.total > 0)
  const deathCodes = deathTotals.map((x) => x.code)
  const deathRows = data.mortality_30d.map((d) => {
    const row: Record<string, string | number> = { label: shortDate(d.date) }
    deathCodes.forEach((c) => (row[c] = d.by_batch[c] ?? 0))
    return row
  })
  const deaths30 = deathTotals.reduce((s, x) => s + x.total, 0)
  const allDeaths30 = data.mortality_30d.reduce((s, d) => s + d.quantity, 0)
  const saleCodes = [...allCodes, NO_BATCH].filter((code) => shown(code) && data.sales_by_product.some((p) => (p.by_batch[code] ?? 0) > 0))
  const saleTotals = saleCodes.map((code) => ({ code, total: data.sales_by_product.reduce((s, p) => s + (p.by_batch[code] ?? 0), 0) }))
  const saleRows = data.sales_by_product
    .map((p) => {
      const row: Record<string, string | number> = { name: p.product_type }
      let total = 0
      saleCodes.forEach((c) => {
        row[c] = p.by_batch[c] ?? 0
        total += p.by_batch[c] ?? 0
      })
      row.total = total
      return row
    })
    .filter((r) => Number(r.total) > 0)
    .sort((a, b) => Number(b.total) - Number(a.total))
  const growth = data.growth.filter((g) => shown(g.batch_code)).slice(0, 3)
  const growthRows = (() => {
    const ages = new Set<number>()
    growth.forEach((g) => g.points.forEach((p) => ages.add(p.age)))
    return [...ages].sort((a, b) => a - b).map((age) => {
      const row: Record<string, number> = { age }
      growth.forEach((g) => {
        const p = g.points.find((x) => x.age === age)
        if (p) row[g.batch_code] = p.kg
      })
      return row
    })
  })()

  const maxWeight = Math.max(data.target_weight_kg, ...growthRows.flatMap((r) => Object.entries(r).filter(([k]) => k !== 'age').map(([, v]) => v)))
  const weightTop = Math.ceil(maxWeight * 1.1 * 2) / 2
  const weightTicks = Array.from({ length: Math.round(weightTop / 0.5) + 1 }, (_, i) => i * 0.5)
  const all = data.all_time
  const losing = all.net < 0
  const recoveredPct = all.expenses > 0 ? Math.min(100, Math.max(0, (all.revenue / all.expenses) * 100)) : 0

  return (
    <div className="space-y-6">
      <div className={`rounded-lg p-5 border ${losing ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className={`text-sm font-medium ${losing ? 'text-red-800' : 'text-green-800'}`}>
              {losing ? '▼ Still in the red since the start' : '▲ In profit since the start'}
            </div>
            <div className="mt-1 text-3xl font-semibold" style={{ color: losing ? INK.critical : INK.good }}>
              {formatPeso(all.net)}
            </div>
            <div className={`text-sm mt-1 ${losing ? 'text-red-700' : 'text-green-700'}`}>
              Sales {formatPeso(all.revenue)} minus all expenses {formatPeso(all.expenses)} (construction {formatPeso(all.construction)} included)
            </div>
          </div>
          <div className="min-w-[220px] flex-1 max-w-md">
            <div className="flex justify-between text-xs text-gray-600 mb-1">
              <span>Expenses covered by sales</span>
              <span className="font-medium text-gray-800">{recoveredPct.toFixed(0)}%</span>
            </div>
            <div className="h-3 rounded-full bg-white border border-red-200 overflow-hidden">
              <div className="h-full rounded-full" style={{ width: `${recoveredPct}%`, background: losing ? INK.critical : INK.good }} />
            </div>
            <div className="text-xs text-gray-500 mt-1">
              {losing ? `${formatPeso(-all.net)} more in sales needed to break even.` : 'All spending so far has been earned back.'}
            </div>
          </div>
        </div>
      </div>

      <PaybackCard p={data.payback} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Tile label="Sales this month" value={formatPeso(month.revenue)} sub={revDelta?.text ?? `Last month same days: ${formatPeso(month.prev_revenue)}`} />
        <Tile label="Operating expenses this month" value={formatPeso(month.expenses)} sub={expDelta?.text ?? 'Start-up construction not included'} />
        <Tile
          label="Operating profit this month"
          value={formatPeso(month.profit)}
          tone={month.profit < 0 ? 'bad' : month.profit > 0 ? 'good' : undefined}
          sub={month.profit < 0 ? '▼ Spending more than sales so far' : month.profit > 0 ? '▲ Sales are covering costs' : 'No sales or costs recorded yet this month'}
        />
        <Tile
          label="Unpaid by customers"
          value={formatPeso(data.receivable.amount)}
          sub={data.receivable.orders ? `${data.receivable.orders} order${data.receivable.orders === 1 ? '' : 's'} not fully paid` : 'Everyone is paid up'}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Tile
          label="Feed sacks in stock"
          value={data.feed.sacks_left.toLocaleString()}
          sub={
            data.feed.days_left === null
              ? 'No feed use recorded in the last 30 days'
              : `About ${data.feed.days_left} day${data.feed.days_left === 1 ? '' : 's'} left at the last 30 days' pace`
          }
          tone={data.feed.days_left !== null && data.feed.days_left <= 7 ? 'bad' : undefined}
        >
          {data.feed.by_type.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {data.feed.by_type.map((f) => (
                <span key={f.feed_type} className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                  {f.feed_type}: {f.sacks}
                </span>
              ))}
            </div>
          )}
        </Tile>
        <Tile label="Birds lost (last 30 days)" value={allDeaths30.toLocaleString()} sub="All batches, from mortality logs" tone={allDeaths30 > 0 ? 'bad' : undefined} />
        <Tile label="Capital put in by partners" value={formatPeso(data.capital)} sub="See Partners for each person's share" />
      </div>

      <BatchFilter batches={allCodes} value={batchFilter} onChange={setBatchFilter} colorOf={colorOf} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel
          title="Where the money went"
          note="All recorded expenses by category, including construction of the poultry house."
          empty={!data.expenses_by_category.length && 'No expenses recorded yet.'}
        >
          <HBar data={data.expenses_by_category.map((e) => ({ name: e.category, value: e.amount }))} nameKey="Spent" color={SERIES[0]} />
        </Panel>

        <Panel
          title="Sales by product (last 90 days)"
          note="Total sold per product type, colored by the batch the birds came from."
          empty={
            !saleRows.length &&
            (batchFilter === 'all' ? 'No sales in the last 90 days yet. Saved orders will show here.' : `No sales from ${batchFilter} in the last 90 days.`)
          }
        >
          <ResponsiveContainer width="100%" height={Math.max(160, saleRows.length * 44 + 20)}>
            <BarChart data={saleRows} layout="vertical" margin={{ top: 4, right: 88, bottom: 4, left: 8 }} barCategoryGap={10}>
              <CartesianGrid horizontal={false} stroke={INK.grid} />
              <XAxis type="number" tick={AXIS_TICK} tickFormatter={(v) => formatPesoCompact(v)} axisLine={{ stroke: INK.axis }} tickLine={false} />
              <YAxis type="category" dataKey="name" tick={{ fill: INK.secondary, fontSize: 12 }} width={120} axisLine={false} tickLine={false} />
              <Tooltip cursor={{ fill: 'rgba(11,11,11,0.04)' }} content={<PesoTooltip unit="peso" />} />
              {saleCodes.map((code, i) => (
                <Bar
                  key={code}
                  dataKey={code}
                  name={code}
                  stackId="sales"
                  fill={colorOf(code)}
                  stroke="#ffffff"
                  strokeWidth={1}
                  radius={i === saleCodes.length - 1 ? [0, 4, 4, 0] : 0}
                  maxBarSize={24}
                >
                  {i === saleCodes.length - 1 && (
                    <LabelList dataKey="total" position="right" formatter={(v: unknown) => formatPesoCompact(Number(v))} style={{ fill: INK.secondary, fontSize: 12 }} />
                  )}
                </Bar>
              ))}
            </BarChart>
          </ResponsiveContainer>
          <BatchLegend items={saleTotals} colorOf={colorOf} unit="peso" />
        </Panel>

        <Panel
          title="Daily bird deaths (last 30 days)"
          note={deaths30 ? `${deaths30} birds in total, colored by batch. Watch for spikes, they often mean sickness or heat stress.` : undefined}
          empty={!deaths30 && (batchFilter === 'all' ? 'No deaths recorded in the last 30 days.' : `No deaths in ${batchFilter} in the last 30 days.`)}
        >
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={deathRows} margin={{ top: 8, right: 8, bottom: 0, left: -16 }} barCategoryGap={2}>
              <CartesianGrid vertical={false} stroke={INK.grid} />
              <XAxis dataKey="label" tick={AXIS_TICK} interval={6} axisLine={{ stroke: INK.axis }} tickLine={false} />
              <YAxis allowDecimals={false} tick={AXIS_TICK} axisLine={false} tickLine={false} />
              <Tooltip cursor={{ fill: 'rgba(11,11,11,0.04)' }} content={<PesoTooltip unit="birds" />} />
              {deathCodes.map((code, i) => (
                <Bar
                  key={code}
                  dataKey={code}
                  name={code}
                  stackId="deaths"
                  fill={colorOf(code)}
                  stroke="#ffffff"
                  strokeWidth={1}
                  radius={i === deathCodes.length - 1 ? [4, 4, 0, 0] : 0}
                  maxBarSize={18}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
          <BatchLegend items={deathTotals} colorOf={colorOf} unit="birds" />
        </Panel>

        <Panel
          title="Growth of active batches"
          note={`Average bird weight by age. Dot = target ${data.target_weight_kg} kg at day ${data.target_market_age_days}.`}
          empty={!growth.length && 'No weight samples yet for active batches. Log weights to see the growth curve.'}
        >
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={growthRows} margin={{ top: 8, right: 16, bottom: 0, left: -16 }}>
              <CartesianGrid vertical={false} stroke={INK.grid} />
              <XAxis
                dataKey="age"
                type="number"
                domain={[0, Math.max(data.target_market_age_days, ...growthRows.map((r) => r.age))]}
                tick={AXIS_TICK}
                tickFormatter={(v) => `D${v}`}
                axisLine={{ stroke: INK.axis }}
                tickLine={false}
              />
              <YAxis tick={AXIS_TICK} tickFormatter={(v) => `${v}kg`} axisLine={false} tickLine={false} domain={[0, weightTop]} ticks={weightTicks} />
              <Tooltip content={<PesoTooltip unit="kg" />} labelFormatter={(v) => `Day ${v}`} />
              <Legend iconType="plainline" wrapperStyle={{ fontSize: 12, color: INK.secondary }} />
              <ReferenceLine y={data.target_weight_kg} stroke={INK.axis} strokeDasharray="4 4" />
              <ReferenceDot x={data.target_market_age_days} y={data.target_weight_kg} r={5} fill="#ffffff" stroke={INK.secondary} strokeWidth={2} />
              {growth.map((g) => (
                <Line
                  key={g.batch_code}
                  type="monotone"
                  dataKey={g.batch_code}
                  name={g.batch_code}
                  stroke={colorOf(g.batch_code)}
                  strokeWidth={2}
                  dot={{ r: 4, strokeWidth: 2, stroke: '#ffffff', fill: colorOf(g.batch_code) }}
                  activeDot={{ r: 5 }}
                  connectNulls
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
          {data.growth.length > 3 && <p className="text-xs text-gray-400 mt-1">Showing the first 3 active batches.</p>}
        </Panel>
      </div>
    </div>
  )
}
