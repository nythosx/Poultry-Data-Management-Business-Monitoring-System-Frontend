import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import client from '../api/client'
import type { InventoryItem, InventoryTransaction } from '../api/types'
import { INVENTORY_CATEGORIES } from '../api/types'
import { useAuth } from '../context/AuthContext'
import { toLocalDateString } from '../utils/date'

export default function InventoryDetail() {
  const { id } = useParams()
  const { can } = useAuth()
  const [item, setItem] = useState<(InventoryItem & { transactions: InventoryTransaction[] }) | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [type, setType] = useState('IN')
  const [quantity, setQuantity] = useState('')
  const [date, setDate] = useState(toLocalDateString(new Date()))
  const [submitting, setSubmitting] = useState(false)
  const [editing, setEditing] = useState(false)
  const navigate = useNavigate()

  async function handleDelete() {
    if (!item || !window.confirm(`Delete ${item.item}? It will be removed from inventory. Its stock history is kept.`)) return
    setError(null)
    try {
      await client.delete(`/inventory/${id}`)
      navigate('/inventory')
    } catch (err: any) {
      setError(err.response?.data?.message ?? 'Failed to delete item.')
    }
  }

  function reload() {
    client.get(`/inventory/${id}`).then((res) => setItem(res.data.data))
  }

  useEffect(reload, [id])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await client.post(`/inventory/${id}/transactions`, { type, quantity: Number(quantity), date })
      setQuantity('')
      reload()
    } catch (err: any) {
      setError(err.response?.data?.message ?? 'Failed to record transaction.')
    } finally {
      setSubmitting(false)
    }
  }

  if (!item) return <div className="text-gray-400">Loading…</div>

  const low = item.quantity <= item.minimum_stock

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-xl font-semibold text-gray-800">{item.item}</h1>
        {can('inventory.manage') && !editing && (
          <div className="flex gap-4">
            <button onClick={() => setEditing(true)} className="text-sm text-indigo-600 hover:underline">
              Edit
            </button>
            <button onClick={handleDelete} className="text-sm text-red-600 hover:underline">
              Delete
            </button>
          </div>
        )}
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-md p-3">{error}</div>}

      {editing ? (
        <ItemEditForm item={item} onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); reload() }} />
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Stat label="Current Stock" value={`${item.quantity} ${item.unit}`} warn={low} />
            <Stat label="Minimum Stock" value={`${item.minimum_stock} ${item.unit}`} />
            <Stat label="Unit Cost" value={`₱${item.unit_cost.toLocaleString()}`} />
            <Stat label="Category" value={item.category} />
          </div>

          {(item.supplier || item.location || item.notes) && (
            <div className="bg-white shadow-sm rounded-lg p-5 text-sm space-y-1">
              {item.supplier && <div><span className="text-gray-500">Supplier:</span> {item.supplier}</div>}
              {item.location && <div><span className="text-gray-500">Location:</span> {item.location}</div>}
              {item.notes && <div><span className="text-gray-500">Notes:</span> {item.notes}</div>}
            </div>
          )}

          {can('inventory.manage') && (
            <div className="bg-white shadow-sm rounded-lg p-5">
              <h3 className="font-medium text-gray-800 mb-3">Record Stock Transaction</h3>
              <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Type</label>
                  <select value={type} onChange={(e) => setType(e.target.value)} className="w-full rounded-md border-gray-300 text-sm">
                    <option value="IN">IN (restock)</option>
                    <option value="OUT">OUT (usage)</option>
                    <option value="ADJUSTMENT">ADJUSTMENT (set exact stock)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Quantity</label>
                  <input type="number" step="0.01" required value={quantity} onChange={(e) => setQuantity(e.target.value)} className="w-full rounded-md border-gray-300 text-sm" />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Date</label>
                  <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-md border-gray-300 text-sm" />
                </div>
                <button disabled={submitting} className="px-4 py-2 bg-gray-800 text-white text-sm rounded-md hover:bg-gray-700 disabled:opacity-50">
                  {submitting ? 'Saving…' : 'Save'}
                </button>
              </form>
            </div>
          )}

          <div className="bg-white shadow-sm rounded-lg overflow-hidden">
            <div className="p-4 border-b font-medium text-gray-800">Transaction History</div>
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr><th className="px-4 py-2">Date</th><th className="px-4 py-2">Type</th><th className="px-4 py-2">Quantity</th></tr>
              </thead>
              <tbody className="divide-y">
                {item.transactions.length === 0 ? (
                  <tr><td colSpan={3} className="px-4 py-6 text-center text-gray-400">No transactions yet.</td></tr>
                ) : (
                  item.transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-4 py-2">{tx.date}</td>
                      <td className="px-4 py-2">{tx.type}</td>
                      <td className="px-4 py-2">{tx.quantity} {item.unit}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

function ItemEditForm({ item, onCancel, onSaved }: { item: InventoryItem; onCancel: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    item: item.item,
    category: item.category,
    unit: item.unit,
    minimum_stock: String(item.minimum_stock),
    unit_cost: String(item.unit_cost),
    supplier: item.supplier ?? '',
    location: item.location ?? '',
    notes: item.notes ?? '',
  })
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const [submitting, setSubmitting] = useState(false)

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setErrors({})
    try {
      await client.put(`/inventory/${item.id}`, form)
      onSaved()
    } catch (err: any) {
      setErrors(err.response?.data?.errors ?? {})
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="bg-white shadow-sm rounded-lg p-6 space-y-4">
      <div>
        <label className="block text-sm text-gray-600 mb-1">Item Name *</label>
        <input required value={form.item} onChange={(e) => set('item', e.target.value)} className="w-full rounded-md border-gray-300 text-sm" />
        {errors.item && <p className="text-xs text-red-600 mt-1">{errors.item[0]}</p>}
      </div>
      <div>
        <label className="block text-sm text-gray-600 mb-1">Category</label>
        <select value={form.category} onChange={(e) => set('category', e.target.value)} className="w-full rounded-md border-gray-300 text-sm">
          {INVENTORY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div>
        <label className="block text-sm text-gray-600 mb-1">Unit</label>
        <input required value={form.unit} onChange={(e) => set('unit', e.target.value)} className="w-full rounded-md border-gray-300 text-sm" />
      </div>
      <div>
        <label className="block text-sm text-gray-600 mb-1">Minimum Stock</label>
        <input type="number" step="0.01" value={form.minimum_stock} onChange={(e) => set('minimum_stock', e.target.value)} className="w-full rounded-md border-gray-300 text-sm" />
      </div>
      <div>
        <label className="block text-sm text-gray-600 mb-1">Unit Cost (₱)</label>
        <input type="number" step="0.01" value={form.unit_cost} onChange={(e) => set('unit_cost', e.target.value)} className="w-full rounded-md border-gray-300 text-sm" />
      </div>
      <div>
        <label className="block text-sm text-gray-600 mb-1">Supplier</label>
        <input value={form.supplier} onChange={(e) => set('supplier', e.target.value)} className="w-full rounded-md border-gray-300 text-sm" />
      </div>
      <div>
        <label className="block text-sm text-gray-600 mb-1">Location</label>
        <input value={form.location} onChange={(e) => set('location', e.target.value)} className="w-full rounded-md border-gray-300 text-sm" />
      </div>
      <div>
        <label className="block text-sm text-gray-600 mb-1">Notes</label>
        <textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} rows={3} className="w-full rounded-md border-gray-300 text-sm" />
      </div>
      <div className="flex gap-2">
        <button disabled={submitting} className="px-4 py-2 bg-gray-800 text-white text-sm rounded-md hover:bg-gray-700 disabled:opacity-50">
          {submitting ? 'Saving…' : 'Save Changes'}
        </button>
        <button type="button" onClick={onCancel} className="px-4 py-2 border border-gray-300 text-sm rounded-md hover:bg-gray-50">
          Cancel
        </button>
      </div>
    </form>
  )
}

function Stat({ label, value, warn }: { label: string; value: string | number; warn?: boolean }) {
  return (
    <div className="bg-white shadow-sm rounded-lg p-4">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`text-2xl font-semibold ${warn ? 'text-red-600' : 'text-gray-900'}`}>{value}</div>
    </div>
  )
}
