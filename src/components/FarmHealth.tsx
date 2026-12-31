import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import client from '../api/client'
import { formatPeso } from '../utils/currency'

type Tone = 'good' | 'warn' | 'bad' | 'info'

type BatchRow = {
  id: number
  batch_code: string
  stage: string
  age_days: number | null
  market_date: string | null
  days_to_market: number | null
  initial: number
  alive: number
  dead: number
  mortality_pct: number
  mortality_over_target: boolean
  sold: number
  heads_left: number
  revenue: number
  avg_price_per_head: number | null
  chick_cost: number
  feed_cost: number
  other_cost: number
  cost_to_date: number
  feed_needed_kg: number
  feed_needed_cost: number
  value_left: number
  projected_profit: number
  projected_profit_per_head: number | null
}

type Health = {
  as_of: string
  market_age_days: number
  feed_price_per_sack: number
  money: {
    capital: number
    sales: number
    collected: number
    receivables: number
    spent: number
    setup_spent: number
    operating_spent: number
    cash_on_hand: number
    feed_needed: number
    cash_after_feed: number
    expected_inflow: number
    projected_batch_profit: number
    profit_per_chick: number | null
    realized_profit: number
    setup_recovered_pct: number
  }
  cash_outlook: { week_start: string; feed: number; sales: number; balance: number }[]
  totals: { heads_sold: number; avg_price_per_head: number; heads_left: number; growing: number }
  feed: { recorded_kg: number; expected_kg: number; gap_kg: number; gap_sacks: number }
  batches: BatchRow[]
  categories: { category: string; amount: number; pct: number; setup: boolean }[]
  customers: { name: string; heads: number; revenue: number; orders: number; last: string; share_pct: number }[]
  customer_count: number
  pricing: { product: string; heads: number; revenue: number; per_head: number | null; per_kg: number | null; kg_per_head: number | null }[]
  insights: { tone: Tone; text: string }[]
}

const TONE: Record<Tone, { box: string; label: string; tag: string }> = {
  good: { box: 'border-emerald-500 bg-emerald-50', label: 'Good', tag: 'bg-emerald-600 text-white' },
  warn: { box: 'border-amber-500 bg-amber-50', label: 'Watch', tag: 'bg-amber-500 text-white' },
  bad: { box: 'border-red-500 bg-red-50', label: 'Act now', tag: 'bg-red-600 text-white' },
  info: { box: 'border-sky-500 bg-sky-50', label: 'Note', tag: 'bg-sky-600 text-white' },
}

const STAGE_TONE: Record<string, string> = {
  Brooding: 'bg-sky-100 text-sky-800',
  Growing: 'bg-emerald-100 text-emerald-800',
  'Almost ready': 'bg-amber-100 text-amber-800',
  'Ready to sell': 'bg-orange-100 text-orange-800',
  'Sold out': 'bg-gray-100 text-gray-600',
  'Not started': 'bg-gray-100 text-gray-600',
}

const wholePeso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 })
const peso = (n: number) => wholePeso.format(Math.round(n))

export default function FarmHealth() {
  const [data, setData] = useState<Health | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    client
      .get<Health>('/dashboard/health')
      .then((res) => setData(res.data))
      .catch(() => setFailed(true))
  }, [])

  if (failed) return null
  if (!data) return <div className="bg-white shadow-sm rounded-lg p-5 text-sm text-gray-400">Loading farm health…</div>

  const m = data.money
  const verdict = verdictFor(data)

  return (
    <section className="space-y-4">
      <div className="bg-white shadow-sm rounded-lg p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-800">Farm Health</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Built only from what you record: sales, expenses, capital, batches and deaths. Feed per batch is estimated from dates and flock age.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {verdict.map((v) => (
              <span key={v.label} className={`text-xs font-semibold px-2.5 py-1 rounded-full ${v.cls}`}>
                {v.label}
              </span>
            ))}
          </div>
        </div>

        <ul className="mt-4 space-y-2">
          {data.insights.map((i, k) => (
            <li key={k} className={`border-l-4 rounded-r px-3 py-2 text-sm text-gray-800 flex gap-2 items-start ${TONE[i.tone].box}`}>
              <span className={`shrink-0 text-[10px] uppercase tracking-wide font-bold px-1.5 py-0.5 rounded ${TONE[i.tone].tag}`}>{TONE[i.tone].label}</span>
              <span>{i.text}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MoneyCard
          label="Cash on hand (est.)"
          value={peso(m.cash_on_hand)}
          bad={m.cash_on_hand < 0}
          sub={`${peso(m.capital)} capital + ${peso(m.collected)} collected − ${peso(m.spent)} spent`}
        />
        <MoneyCard
          label="Feed still needed"
          value={peso(m.feed_needed)}
          bad={m.cash_after_feed < 0}
          sub={m.cash_after_feed < 0 ? `Short by ${peso(-m.cash_after_feed)} until the next sales` : `Cash left after feed: ${peso(m.cash_after_feed)}`}
        />
        <MoneyCard
          label="Sales waiting in the flock"
          value={peso(m.expected_inflow)}
          sub={`${data.totals.heads_left.toLocaleString()} heads left × ${peso(data.totals.avg_price_per_head)} avg per head`}
        />
        <MoneyCard
          label="Projected profit, all batches"
          value={peso(m.projected_batch_profit)}
          bad={m.projected_batch_profit < 0}
          good={m.projected_batch_profit > 0}
          sub={m.profit_per_chick !== null ? `Sold batches average ${peso(m.profit_per_chick)} per chick` : 'No batch sold yet'}
        />
      </div>

      <div className="bg-white shadow-sm rounded-lg overflow-hidden">
        <div className="p-4 border-b">
          <h3 className="font-medium text-gray-800">Batch scorecard</h3>
          <p className="text-xs text-gray-400 mt-0.5">
            Cost so far = chicks + share of feed + share of medicine and other running costs. Projected profit = sales + heads left at the average price − cost so far − feed still
            needed to {data.market_age_days} days.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-left text-xs">
              <tr>
                <th className="px-4 py-2">Batch</th>
                <th className="px-4 py-2 min-w-[180px]">Age to market</th>
                <th className="px-4 py-2 text-right">Heads left</th>
                <th className="px-4 py-2 text-right">Sold</th>
                <th className="px-4 py-2 text-right">Deaths</th>
                <th className="px-4 py-2 text-right">Cost so far</th>
                <th className="px-4 py-2 text-right">Sales</th>
                <th className="px-4 py-2 text-right">Feed to go</th>
                <th className="px-4 py-2 text-right">Projected profit</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.batches.map((b) => (
                <tr key={b.id} className="align-top">
                  <td className="px-4 py-3">
                    <Link to={`/batches/${b.id}`} className="text-indigo-600 hover:underline font-medium whitespace-nowrap">
                      {b.batch_code}
                    </Link>
                    <div className="mt-1">
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${STAGE_TONE[b.stage] ?? 'bg-gray-100 text-gray-600'}`}>{b.stage}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <AgeBar age={b.age_days} target={data.market_age_days} />
                    <div className="text-xs text-gray-500 mt-1">
                      {b.age_days ?? '—'} days ·{' '}
                      {b.days_to_market === null
                        ? '—'
                        : b.days_to_market > 0
                          ? `ready ${b.market_date} (in ${b.days_to_market}d)`
                          : `past target by ${-b.days_to_market}d`}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">{b.heads_left.toLocaleString()}</td>
                  <td className="px-4 py-3 text-right">
                    {b.sold.toLocaleString()}
                    {b.avg_price_per_head !== null && <div className="text-xs text-gray-400">{peso(b.avg_price_per_head)}/head</div>}
                  </td>
                  <td className={`px-4 py-3 text-right ${b.mortality_over_target ? 'text-red-600 font-semibold' : ''}`}>
                    {b.dead} <span className="text-xs">({b.mortality_pct}%)</span>
                    {b.mortality_over_target && <div className="text-[11px]">above target</div>}
                  </td>
                  <td className="px-4 py-3 text-right" title={`Chicks ${peso(b.chick_cost)} · Feed ${peso(b.feed_cost)} · Other ${peso(b.other_cost)}`}>
                    {peso(b.cost_to_date)}
                    <CostSplit chicks={b.chick_cost} feed={b.feed_cost} other={b.other_cost} />
                  </td>
                  <td className="px-4 py-3 text-right">{peso(b.revenue)}</td>
                  <td className="px-4 py-3 text-right">
                    {b.feed_needed_cost > 0 ? (
                      <>
                        {peso(b.feed_needed_cost)}
                        <div className="text-xs text-gray-400">~{Math.round(b.feed_needed_kg)} kg</div>
                      </>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </td>
                  <td className={`px-4 py-3 text-right font-semibold ${b.projected_profit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                    {peso(b.projected_profit)}
                    {b.projected_profit_per_head !== null && <div className="text-xs font-normal text-gray-500">{peso(b.projected_profit_per_head)} per chick</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-2 border-t text-xs text-gray-500 flex flex-wrap gap-4">
          <Legend cls="bg-amber-400" label="Chicks" />
          <Legend cls="bg-emerald-500" label="Feed" />
          <Legend cls="bg-sky-400" label="Medicine & other" />
        </div>
      </div>

      <CashOutlook rows={data.cash_outlook} start={m.cash_on_hand} />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Panel title="Where the money went" sub={`${peso(m.spent)} spent in total · ${peso(m.setup_spent)} was start-up (building, labor, equipment)`}>
          <ul className="space-y-2">
            {data.categories.map((c) => (
              <li key={c.category}>
                <div className="flex justify-between text-xs mb-0.5">
                  <span className="text-gray-700">
                    {c.category}
                    {c.setup && <span className="ml-1 text-gray-400">(start-up)</span>}
                  </span>
                  <span className="text-gray-600 tabular-nums">
                    {peso(c.amount)} · {c.pct}%
                  </span>
                </div>
                <Bar pct={c.pct} cls={c.setup ? 'bg-gray-400' : 'bg-indigo-500'} />
              </li>
            ))}
          </ul>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
            <Mini label="Capital in" value={peso(m.capital)} />
            <Mini label="Sales" value={peso(m.sales)} />
            <Mini label="Unpaid" value={peso(m.receivables)} />
          </div>
        </Panel>

        <Panel
          title="Who buys"
          sub={`${data.customer_count} buyer${data.customer_count === 1 ? '' : 's'} · ${data.totals.heads_sold} heads sold`}
        >
          <ul className="space-y-2">
            {data.customers.map((c) => (
              <li key={c.name}>
                <div className="flex justify-between text-xs mb-0.5">
                  <span className="text-gray-700 truncate">{c.name}</span>
                  <span className="text-gray-600 tabular-nums shrink-0 ml-2">
                    {c.heads} heads · {peso(c.revenue)} · {c.share_pct}%
                  </span>
                </div>
                <Bar pct={c.share_pct} cls={c.share_pct >= 50 ? 'bg-amber-500' : 'bg-emerald-500'} />
                <div className="text-[11px] text-gray-400">
                  {c.orders} order{c.orders === 1 ? '' : 's'} · last {c.last}
                </div>
              </li>
            ))}
          </ul>
          {data.customers.length === 0 && <div className="text-sm text-gray-400">No sales yet.</div>}
        </Panel>

        <Panel title="Prices you get" sub="Average from all recorded sales">
          <table className="w-full text-xs">
            <thead className="text-gray-500 text-left">
              <tr>
                <th className="py-1">Product</th>
                <th className="py-1 text-right">Per head</th>
                <th className="py-1 text-right">Per kg</th>
                <th className="py-1 text-right">kg/head</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.pricing.map((p) => (
                <tr key={p.product}>
                  <td className="py-1.5 text-gray-700">
                    {p.product}
                    <div className="text-gray-400">{p.heads} heads</div>
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{p.per_head !== null ? peso(p.per_head) : '—'}</td>
                  <td className="py-1.5 text-right tabular-nums">{p.per_kg !== null ? formatPeso(p.per_kg) : '—'}</td>
                  <td className="py-1.5 text-right tabular-nums">{p.kg_per_head ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-5 border-t pt-3">
            <div className="text-sm font-medium text-gray-800">Feed record check</div>
            <p className="text-[11px] text-gray-400">Recorded feed purchases vs what the flock should have eaten by now (estimate, {peso(data.feed_price_per_sack)}/sack).</p>
            <div className="mt-2 space-y-1.5 text-xs">
              <FeedLine label="Recorded" kg={data.feed.recorded_kg} max={Math.max(data.feed.recorded_kg, data.feed.expected_kg)} cls="bg-indigo-500" />
              <FeedLine label="Expected" kg={data.feed.expected_kg} max={Math.max(data.feed.recorded_kg, data.feed.expected_kg)} cls="bg-gray-400" />
            </div>
            {data.feed.gap_sacks >= 1 ? (
              <p className="mt-2 text-xs text-amber-700">About {data.feed.gap_sacks} sack(s) may not be recorded yet.</p>
            ) : (
              <p className="mt-2 text-xs text-emerald-700">Feed records look complete.</p>
            )}
          </div>
        </Panel>
      </div>
    </section>
  )
}

function verdictFor(d: Health): { label: string; cls: string }[] {
  const out: { label: string; cls: string }[] = []
  const perChick = d.money.profit_per_chick
  if (perChick !== null) out.push(perChick > 0 ? { label: `Profitable per bird`, cls: 'bg-emerald-100 text-emerald-800' } : { label: 'Losing per bird', cls: 'bg-red-100 text-red-700' })
  out.push(d.money.cash_after_feed < 0 ? { label: 'Cash is tight', cls: 'bg-red-100 text-red-700' } : { label: 'Cash OK', cls: 'bg-emerald-100 text-emerald-800' })
  const payback = d.money.setup_recovered_pct
  out.push({ label: payback >= 100 ? 'Start-up recovered' : `Start-up ${Math.round(payback)}% recovered`, cls: 'bg-gray-100 text-gray-700' })
  return out
}

function MoneyCard({ label, value, sub, bad, good }: { label: string; value: string; sub: string; bad?: boolean; good?: boolean }) {
  return (
    <div className="bg-white shadow-sm rounded-lg p-5">
      <div className="text-sm text-gray-500">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${bad ? 'text-red-600' : good ? 'text-emerald-700' : 'text-gray-900'}`}>{value}</div>
      <div className="text-xs text-gray-400 mt-1">{sub}</div>
    </div>
  )
}

function Panel({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="bg-white shadow-sm rounded-lg p-5">
      <h3 className="font-medium text-gray-800">{title}</h3>
      {sub && <p className="text-xs text-gray-400 mt-0.5 mb-3">{sub}</p>}
      {children}
    </div>
  )
}

function Bar({ pct, cls }: { pct: number; cls: string }) {
  return (
    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
      <div className={`h-full rounded-full ${cls}`} style={{ width: `${Math.max(1, Math.min(100, pct))}%` }} />
    </div>
  )
}

function AgeBar({ age, target }: { age: number | null; target: number }) {
  const pct = age === null ? 0 : Math.min(100, (age / target) * 100)
  const cls = age === null ? 'bg-gray-300' : age >= target ? 'bg-orange-500' : age >= target - 3 ? 'bg-amber-400' : age < 14 ? 'bg-sky-400' : 'bg-emerald-500'
  return (
    <div className="h-2 bg-gray-100 rounded-full overflow-hidden" title={`${age ?? 0} of ${target} days`}>
      <div className={`h-full rounded-full ${cls}`} style={{ width: `${pct}%` }} />
    </div>
  )
}

function CostSplit({ chicks, feed, other }: { chicks: number; feed: number; other: number }) {
  const total = chicks + feed + other
  if (!total) return null
  return (
    <div className="flex h-1.5 mt-1 rounded-full overflow-hidden gap-px ml-auto w-24">
      <div className="bg-amber-400" style={{ width: `${(chicks / total) * 100}%` }} />
      <div className="bg-emerald-500" style={{ width: `${(feed / total) * 100}%` }} />
      <div className="bg-sky-400" style={{ width: `${(other / total) * 100}%` }} />
    </div>
  )
}

function Legend({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`inline-block w-2.5 h-2.5 rounded-sm ${cls}`} />
      {label}
    </span>
  )
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-gray-50 rounded p-2">
      <div className="text-gray-400">{label}</div>
      <div className="font-semibold text-gray-800 tabular-nums">{value}</div>
    </div>
  )
}

function FeedLine({ label, kg, max, cls }: { label: string; kg: number; max: number; cls: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-16 text-gray-600">{label}</span>
      <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${cls}`} style={{ width: `${max ? (kg / max) * 100 : 0}%` }} />
      </div>
      <span className="w-14 text-right tabular-nums text-gray-700">{kg.toLocaleString()} kg</span>
    </div>
  )
}

function CashOutlook({ rows, start }: { rows: Health['cash_outlook']; start: number }) {
  if (!rows.length) return null
  const max = Math.max(1, ...rows.map((r) => Math.max(r.feed, r.sales)))
  const low = rows.reduce((m, r) => (r.balance < m.balance ? r : m), rows[0])
  return (
    <div className="bg-white shadow-sm rounded-lg p-5">
      <div className="flex flex-wrap justify-between gap-2">
        <div>
          <h3 className="font-medium text-gray-800">Cash outlook, next 8 weeks</h3>
          <p className="text-xs text-gray-400 mt-0.5">
            Starts from today's cash ({peso(start)}). Feed spending is estimated from flock age; sales assume heads left sell at market age at your average price.
          </p>
        </div>
        <div className={`text-xs font-semibold self-start px-2.5 py-1 rounded-full ${low.balance < 0 ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-800'}`}>
          Lowest point: {peso(low.balance)} (week of {low.week_start})
        </div>
      </div>
      <div className="overflow-x-auto mt-3">
        <table className="min-w-full text-xs">
          <thead className="text-gray-500 text-left">
            <tr>
              <th className="py-1 pr-3">Week of</th>
              <th className="py-1 pr-3 w-1/3">Feed out</th>
              <th className="py-1 pr-3 w-1/3">Sales in</th>
              <th className="py-1 text-right">Cash at week end</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.week_start}>
                <td className="py-1.5 pr-3 whitespace-nowrap text-gray-700">{r.week_start}</td>
                <td className="py-1.5 pr-3">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-rose-400 rounded-full" style={{ width: `${(r.feed / max) * 100}%` }} />
                    </div>
                    <span className="w-16 text-right tabular-nums text-gray-600">{r.feed ? `−${peso(r.feed)}` : '—'}</span>
                  </div>
                </td>
                <td className="py-1.5 pr-3">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${(r.sales / max) * 100}%` }} />
                    </div>
                    <span className="w-16 text-right tabular-nums text-gray-600">{r.sales ? `+${peso(r.sales)}` : '—'}</span>
                  </div>
                </td>
                <td className={`py-1.5 text-right font-semibold tabular-nums ${r.balance < 0 ? 'text-red-600' : 'text-gray-900'}`}>{peso(r.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
