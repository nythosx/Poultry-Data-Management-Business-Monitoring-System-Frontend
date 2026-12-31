import { useEffect, useState } from 'react'
import client from '../api/client'

export type BatchHealth = {
  id: number
  stage: string
  market_date: string | null
  days_to_market: number | null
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

export function useBatchHealth(): Map<number, BatchHealth> | null {
  const [map, setMap] = useState<Map<number, BatchHealth> | null>(null)
  useEffect(() => {
    client
      .get<{ batches: BatchHealth[] }>('/dashboard/health')
      .then((res) => setMap(new Map(res.data.batches.map((b) => [b.id, b]))))
      .catch(() => setMap(new Map()))
  }, [])
  return map
}
