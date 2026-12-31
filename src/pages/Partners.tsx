import { useEffect, useState, type FormEvent } from 'react'
import client from '../api/client'
import { useAuth } from '../context/AuthContext'
import ConfirmDialog from '../components/ConfirmDialog'
import { formatPeso } from '../utils/currency'
import { toLocalDateString } from '../utils/date'

type Partner = {
  user_id: number
  name: string
  email: string | null
  is_placeholder: boolean
  contributed: number
  share_pct: number
  profit_share: number
  realized_share?: number
  personal_take?: number
  personal_take_heads?: number
  share_after_take?: number
  capital_plus_share: number
}

type Sharing = {
  revenue: number
  expenses: number
  net_profit: number
  construction: number
  construction_from_sales: number
  first_sale_date: string | null
  profit_after_construction: number
  realized_profit?: number
  tied_in_growing_birds?: number
  expected_from_growing?: number
  expense_breakdown?: { category: string; amount: number; count: number }[]
  recent_expenses?: { id: number; date: string; category: string; description: string | null; amount: number; batch_code: string | null }[]
  total_capital: number
  shared_personal_heads?: number
  partners: Partner[]
}

type UserRow = { id: number; name: string; email: string | null; is_placeholder: boolean; roles: string[]; contributed: number }

type Contribution = { id: number; user_id: number; partner_name: string; amount: number; date: string; notes: string | null }

const ROLES = ['Administrator', 'Farm Manager', 'Sales/Operations', 'Finance']

function errorText(err: any): string {
  return err?.response?.data?.message ?? 'Something went wrong. Please try again.'
}

export default function Partners() {
  const { can } = useAuth()
  const canManage = can('capital.manage')
  const canAddLogin = can('users.manage')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [sharing, setSharing] = useState<Sharing | null>(null)
  const [users, setUsers] = useState<UserRow[]>([])
  const [contributions, setContributions] = useState<Contribution[]>([])
  const [loading, setLoading] = useState(true)
  const [deleting, setDeleting] = useState<Contribution | null>(null)
  const [busy, setBusy] = useState(false)

  function reload() {
    setLoading(true)
    Promise.all([
      client.get<Sharing>('/capital/profit-sharing', { params: { from: from || undefined, to: to || undefined } }),
      client.get<{ data: UserRow[] }>('/users'),
      client.get<{ data: Contribution[] }>('/capital'),
    ])
      .then(([s, u, c]) => {
        setSharing(s.data)
        setUsers(u.data.data)
        setContributions(c.data.data)
      })
      .finally(() => setLoading(false))
  }

  useEffect(reload, [from, to])

  async function remove() {
    if (!deleting) return
    setBusy(true)
    try {
      await client.delete(`/capital/${deleting.id}`)
      setDeleting(null)
      reload()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-gray-800">Partners &amp; Profit Sharing</h1>
        <p className="text-sm text-gray-500">Each partner's share of the profit follows how much capital they put in.</p>
      </div>

      <div className="flex flex-wrap gap-3 items-end bg-white p-4 rounded-lg shadow-sm">
        <div>
          <label className="block text-xs text-gray-500 mb-1">Profit from</label>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-md border-gray-300 text-sm" />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Profit to</label>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-md border-gray-300 text-sm" />
        </div>
        {(from || to) && (
          <button onClick={() => { setFrom(''); setTo('') }} className="px-3 py-2 text-sm text-gray-500 hover:text-gray-800">
            All time
          </button>
        )}
      </div>

      {sharing && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Stat label="Total capital" value={formatPeso(sharing.total_capital)} />
          <Stat label="Sales" value={formatPeso(sharing.revenue)} />
          <Stat label="Operating expenses" value={formatPeso(sharing.expenses)} />
          <Stat label="Operating profit (shared)" value={formatPeso(sharing.net_profit)} tone={sharing.net_profit < 0 ? 'bad' : 'good'} />
        </div>
      )}

      {sharing && (
        <p className="text-sm text-gray-500">
          Start-up construction ({formatPeso(sharing.construction)}, before the first sale) was paid from capital, so it is not taken out of the profit shared below.
          {sharing.construction_from_sales > 0
            ? ` Construction bought after the first sale (${formatPeso(sharing.construction_from_sales)}) was paid from sales, so it is already deducted as an operating expense.`
            : ' Construction bought after the first sale is paid from sales and will be deducted as an operating expense.'}{' '}
          Profit after start-up construction: <span className={sharing.profit_after_construction < 0 ? 'text-red-600' : 'text-green-700'}>{formatPeso(sharing.profit_after_construction)}</span>.
        </p>
      )}

      {sharing && sharing.realized_profit !== undefined && (
        <div className="grid md:grid-cols-2 gap-4">
          <div className="bg-white rounded-lg shadow-sm p-5 border-l-4 border-green-600">
            <div className="text-xs uppercase tracking-wide text-green-700 font-semibold">Already earned</div>
            <div className="text-sm text-gray-600 mt-1">Profit from birds already sold (their sales minus their chicks, feed and medicine)</div>
            <div className={`text-2xl font-semibold mt-2 ${(sharing.realized_profit ?? 0) < 0 ? 'text-red-600' : 'text-green-700'}`}>
              {formatPeso(sharing.realized_profit ?? 0)}
            </div>
            <ul className="mt-2 text-sm text-gray-700 space-y-0.5">
              {sharing.partners.map((p) => (
                <li key={p.user_id} className="flex justify-between">
                  <span>
                    {p.name} <span className="text-gray-400">({p.share_pct.toFixed(2)}%)</span>
                  </span>
                  <span className="font-medium">{formatPeso(p.realized_share ?? 0)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="bg-white rounded-lg shadow-sm p-5 border-l-4 border-amber-500">
            <div className="text-xs uppercase tracking-wide text-amber-700 font-semibold">Still growing</div>
            <div className="text-sm text-gray-600 mt-1">Money already spent on birds not yet sold. It is not lost: it comes back when they are sold.</div>
            <div className="text-2xl font-semibold mt-2 text-gray-900">{formatPeso(sharing.tied_in_growing_birds ?? 0)}</div>
            <div className="text-sm text-gray-500 mt-1">
              Expected sales from these birds: <span className="font-medium text-gray-800">{formatPeso(sharing.expected_from_growing ?? 0)}</span>
            </div>
            <p className="text-xs text-gray-400 mt-2">
              This is why the operating profit above can look negative: it subtracts what was spent on growing birds before their sales come in.
            </p>
          </div>
        </div>
      )}

      {sharing?.expense_breakdown && sharing.expense_breakdown.length > 0 && (
        <div className="grid lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-lg shadow-sm overflow-x-auto">
            <div className="px-4 py-3 border-b border-gray-100">
              <div className="font-medium text-gray-800">Operating expenses, shared by capital %</div>
              <div className="text-xs text-gray-400">Each partner's part of every expense category</div>
            </div>
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-4 py-2">Category</th>
                  <th className="px-4 py-2 text-right">Total</th>
                  {sharing.partners.map((p) => (
                    <th key={p.user_id} className="px-4 py-2 text-right whitespace-nowrap">
                      {p.name.split(' ')[0]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {sharing.expense_breakdown.map((e) => (
                  <tr key={e.category}>
                    <td className="px-4 py-2">
                      {e.category} <span className="text-xs text-gray-400">({e.count})</span>
                    </td>
                    <td className="px-4 py-2 text-right">{formatPeso(e.amount)}</td>
                    {sharing.partners.map((p) => (
                      <td key={p.user_id} className="px-4 py-2 text-right text-gray-600">
                        {formatPeso((e.amount * p.share_pct) / 100)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-gray-50 font-medium">
                <tr>
                  <td className="px-4 py-2">Total</td>
                  <td className="px-4 py-2 text-right">{formatPeso(sharing.expenses)}</td>
                  {sharing.partners.map((p) => (
                    <td key={p.user_id} className="px-4 py-2 text-right">
                      {formatPeso((sharing.expenses * p.share_pct) / 100)}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="bg-white rounded-lg shadow-sm overflow-x-auto">
            <div className="px-4 py-3 border-b border-gray-100">
              <div className="font-medium text-gray-800">Latest expenses included</div>
              <div className="text-xs text-gray-400">Newest first. Every expense here is counted in the sharing.</div>
            </div>
            <table className="min-w-full text-sm">
              <tbody className="divide-y divide-gray-100">
                {(sharing.recent_expenses ?? []).map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-2 whitespace-nowrap text-gray-500">{e.date}</td>
                    <td className="px-4 py-2">
                      <div className="text-gray-800">{e.description || e.category}</div>
                      <div className="text-xs text-gray-400">
                        {e.category}
                        {e.batch_code ? ` · ${e.batch_code}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-2 text-right">{formatPeso(e.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg shadow-sm overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-left">
            <tr>
              <th className="px-4 py-3">Partner</th>
              <th className="px-4 py-3 text-right">Capital</th>
              <th className="px-4 py-3 text-right">Share</th>
              <th className="px-4 py-3 text-right">Profit share</th>
              <th className="px-4 py-3 text-right">Personal take</th>
              <th className="px-4 py-3 text-right">Share after take</th>
              <th className="px-4 py-3 text-right">Capital + share</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading && !sharing ? (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-gray-400">Loading…</td></tr>
            ) : !sharing?.partners.length ? (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-gray-400">No capital recorded yet.</td></tr>
            ) : (
              sharing.partners.map((p) => (
                <tr key={p.user_id}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-gray-800">{p.name}</div>
                    <div className="text-xs text-gray-400">{p.is_placeholder ? 'Partner only (no login)' : p.email}</div>
                  </td>
                  <td className="px-4 py-3 text-right">{formatPeso(p.contributed)}</td>
                  <td className="px-4 py-3 text-right">{p.share_pct.toFixed(2)}%</td>
                  <td className={`px-4 py-3 text-right font-medium ${p.profit_share < 0 ? 'text-red-600' : 'text-green-700'}`}>{formatPeso(p.profit_share)}</td>
                  <td className="px-4 py-3 text-right">
                    {p.personal_take ? (
                      <div>
                        <div className="text-amber-700">-{formatPeso(p.personal_take)}</div>
                        <div className="text-xs text-gray-400">{p.personal_take_heads} birds</div>
                      </div>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </td>
                  <td className={`px-4 py-3 text-right font-medium ${(p.share_after_take ?? p.profit_share) < 0 ? 'text-red-600' : 'text-green-700'}`}>
                    {formatPeso(p.share_after_take ?? p.profit_share)}
                  </td>
                  <td className="px-4 py-3 text-right">{formatPeso(p.capital_plus_share - (p.personal_take ?? 0))}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {sharing && ((sharing.shared_personal_heads ?? 0) > 0 || sharing.partners.some((p) => p.personal_take)) && (
          <p className="px-4 py-3 text-xs text-gray-500 border-t border-gray-100">
            Personal take: birds the owners took for themselves.
            {(sharing.shared_personal_heads ?? 0) > 0 ? ` ${sharing.shared_personal_heads} birds were shared by everyone at no charge.` : ''}
            {' '}Birds one partner took are valued at kg × price and deducted from that partner's share only.
          </p>
        )}
      </div>

      {canManage && (
        <div className="grid md:grid-cols-2 gap-4">
          <ContributionForm users={users} onSaved={reload} />
          <PersonForm canAddLogin={canAddLogin} onSaved={reload} />
        </div>
      )}

      <div className="bg-white rounded-lg shadow-sm overflow-x-auto">
        <div className="px-4 py-3 font-medium text-gray-800 border-b border-gray-100">Capital entries</div>
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-left">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Partner</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Notes</th>
              {canManage && <th className="px-4 py-3" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {contributions.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-gray-400">No entries yet.</td></tr>
            ) : (
              contributions.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3">{c.date}</td>
                  <td className="px-4 py-3">{c.partner_name}</td>
                  <td className="px-4 py-3 text-right">{formatPeso(c.amount)}</td>
                  <td className="px-4 py-3 text-gray-500">{c.notes}</td>
                  {canManage && (
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => setDeleting(c)} className="text-red-600 hover:underline">Delete</button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={!!deleting}
        title="Delete this capital entry?"
        message={deleting ? `${formatPeso(deleting.amount)} from ${deleting.partner_name} on ${deleting.date}` : ''}
        confirmLabel="Delete"
        busy={busy}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="bg-white rounded-lg shadow-sm p-4">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`text-lg font-semibold ${tone === 'bad' ? 'text-red-600' : tone === 'good' ? 'text-green-700' : 'text-gray-800'}`}>{value}</div>
    </div>
  )
}

function ContributionForm({ users, onSaved }: { users: UserRow[]; onSaved: () => void }) {
  const [userId, setUserId] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(toLocalDateString(new Date()))
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await client.post('/capital', { user_id: Number(userId), amount: Number(amount), date, notes: notes || null })
      setAmount('')
      setNotes('')
      onSaved()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="bg-white rounded-lg shadow-sm p-4 space-y-3">
      <div className="font-medium text-gray-800">Record capital</div>
      <select required value={userId} onChange={(e) => setUserId(e.target.value)} className="w-full rounded-md border-gray-300 text-sm">
        <option value="">Who put in the money?</option>
        {users.map((u) => <option key={u.id} value={u.id}>{u.name}{u.is_placeholder ? ' (partner)' : ''}</option>)}
      </select>
      <div className="flex gap-2">
        <input required type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" className="flex-1 rounded-md border-gray-300 text-sm" />
        <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-md border-gray-300 text-sm" />
      </div>
      <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (optional)" className="w-full rounded-md border-gray-300 text-sm" />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button disabled={saving} className="px-4 py-2 bg-gray-800 text-white text-sm rounded-md hover:bg-gray-700 disabled:opacity-50">
        {saving ? 'Saving…' : 'Save capital'}
      </button>
    </form>
  )
}

function PersonForm({ canAddLogin, onSaved }: { canAddLogin: boolean; onSaved: () => void }) {
  const [name, setName] = useState('')
  const [withLogin, setWithLogin] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('Farm Manager')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await client.post('/users', withLogin ? { name, email, password, role } : { name })
      setName('')
      setEmail('')
      setPassword('')
      onSaved()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="bg-white rounded-lg shadow-sm p-4 space-y-3">
      <div className="font-medium text-gray-800">Add person</div>
      <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" className="w-full rounded-md border-gray-300 text-sm" />
      {canAddLogin && (
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input type="checkbox" checked={withLogin} onChange={(e) => setWithLogin(e.target.checked)} />
          Can log in to the system
        </label>
      )}
      {withLogin ? (
        <>
          <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="w-full rounded-md border-gray-300 text-sm" />
          <input required type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="w-full rounded-md border-gray-300 text-sm" />
          <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full rounded-md border-gray-300 text-sm">
            {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </>
      ) : (
        <p className="text-xs text-gray-500">Partner only: no email or login needed. Use this for family members who only put in money.</p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button disabled={saving} className="px-4 py-2 bg-gray-800 text-white text-sm rounded-md hover:bg-gray-700 disabled:opacity-50">
        {saving ? 'Saving…' : 'Add person'}
      </button>
    </form>
  )
}
