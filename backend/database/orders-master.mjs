import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

const workspaceEnv = new URL('../../.env', import.meta.url)
const originalEnv = new URL('../../../New-order-to-collection-Refrasynth-main/.env', import.meta.url)
const orderAndParty = '*,order:orders(id,do_number,party_names,product_name)'
const datasets = {
 orders: '*',
 dispatches: orderAndParty,
 shipments: '*,dispatch:dispatches(id,d_number,type_of_transporting,order:orders(do_number,party_names,product_name))',
 order_cancellations: orderAndParty,
 material_returns: orderAndParty,
 full_kitting: '*',
 tat_config: 'stage_key,offset_value,offset_unit,default_value,default_unit',
}
const shipmentWorkflow = ['orders', 'dispatches', 'shipments']
const ordersAndCancellations = ['orders', 'dispatches', 'order_cancellations']
const reportSources = [...shipmentWorkflow, 'order_cancellations', 'material_returns']
const pageDatasets = {
 '/dashboard': reportSources,
 '/orders': [...ordersAndCancellations, 'master'],
 '/check-po': ['orders'],
 '/received-accounts': ['orders'],
 '/check-for-delivery': ['orders', 'master'],
 '/dispatch-planning': ordersAndCancellations,
 '/arrange-logistics': [...shipmentWorkflow, 'master'],
 '/load-material': shipmentWorkflow,
 '/weighment-entry': shipmentWorkflow,
 '/make-invoice': shipmentWorkflow,
 '/sales-form-3': shipmentWorkflow,
 '/make-send-test-certificate': shipmentWorkflow,
 '/entry-in-bilty': shipmentWorkflow,
 '/party-get-report': shipmentWorkflow,
 '/full-kitting': [...shipmentWorkflow, 'full_kitting'],
 '/order-cancel': ordersAndCancellations,
 '/material-return': ['orders', 'material_returns'],
 '/mis-reporting': [...reportSources, 'owners', 'tat_config'],
}
const cache = new Map()
export function clearOrdersReadCache(){cache.clear()}

export function canReadOrdersDataset(page, dataset) {
 if (!page || !Object.hasOwn(pageDatasets, page.path) || !pageDatasets[page.path].includes(dataset)) return false
 if (dataset === 'owners' || dataset === 'tat_config') {
  const tab = dataset === 'owners' ? 'mis' : 'tat'
  return page.tabs?.some(item => item.id === tab) ?? false
 }
 return true
}

export function ordersConnection() {
 const workspace = existsSync(workspaceEnv) ? parseEnv(readFileSync(workspaceEnv, 'utf8')) : {}
 const config = process.env.ORDERS_SUPABASE_URL || process.env.ORDERS_SUPABASE_PUBLISHABLE_KEY
  ? process.env : workspace
 const original = !existsSync(workspaceEnv) && existsSync(originalEnv)
  ? parseEnv(readFileSync(originalEnv, 'utf8')) : {}
 const url = (config.ORDERS_SUPABASE_URL ?? original.VITE_SUPABASE_URL)?.trim()
 const key = (config.ORDERS_SUPABASE_PUBLISHABLE_KEY ?? original.VITE_SUPABASE_PUBLISHABLE_KEY)?.trim()
 if (!url || !key) return null

 const base = new URL(url)
 if (base.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(base.hostname) || base.username || base.password || base.port) {
  throw new Error('Invalid Orders project URL')
 }

 const headers = { apikey: key }
 if (!key.startsWith('sb_publishable_')) {
  const claims = JSON.parse(Buffer.from(key.split('.')[1] || '', 'base64url').toString('utf8'))
  if (claims.role !== 'anon') throw new Error('Expected an Orders publishable key')
  headers.authorization = 'Bearer ' + key
 }
 return { base, headers }
}

async function read(source, path, params, extraHeaders = {}) {
 const endpoint = new URL('/rest/v1/' + path, source.base)
 endpoint.search = new URLSearchParams(params)
 const response = await fetch(endpoint, {
  method: 'GET',
  headers: { ...source.headers, ...extraHeaders },
  redirect: 'error',
  signal: AbortSignal.timeout(8000),
 })
 if (!response.ok) throw new Error('Orders request failed')
 return { data: await response.json(), range: response.headers.get('content-range') }
}

export async function readOrdersMaster() {
 try {
  const source = ordersConnection()
  if (!source) return { success: false, code: 'NOT_CONFIGURED' }
  const { data: [latest] } = await read(source, 'master_sheet', { select: 'data', order: 'updated_at.desc', limit: 1 })
  if (!Array.isArray(latest?.data?.[0])) {
   return { success: false, error: 'No Master Data is available from the Orders database.' }
  }
  return { success: true, readOnly: true, data: latest.data }
 } catch {
  return { success: false, error: 'Could not load the Orders Master Data. Check the connection and try Reload.' }
 }
}

export function ordersAssetOrigin() {
 try {
  return ordersConnection()?.base.origin
 } catch {
  return undefined
 }
}

export async function readOrdersDataset(dataset,force=false) {
 if (dataset === 'master') return readOrdersMaster()
 if (!Object.hasOwn(datasets, dataset) && dataset !== 'owners') throw new Error('Unknown Orders dataset')
 const current = cache.get(dataset)
 if (!force && current && current.until > Date.now()) return current.promise
 const promise = (async () => {
  const source = ordersConnection()
  if (!source) throw new Error('Orders database is not configured')
  if (dataset === 'owners') {
   const { data } = await read(source, 'rpc/app_list_owners', {})
   return data.map(({ username, role, page_permissions }) => ({ username, role, page_permissions }))
  }
  const rows = []
  let total = null
  const order = dataset === 'tat_config' ? 'stage_key.asc' : 'seq.asc,id.asc'
  for (;;) {
   const { data, range } = await read(source, dataset, { select: datasets[dataset], order, limit: 500, offset: rows.length },
    rows.length === 0 ? { Prefer: 'count=exact' } : {})
   if (!Array.isArray(data)) throw new Error('Unexpected Orders data shape')
   if (total === null && range && /\/\d+$/.test(range)) total = Number(range.split('/').pop())
   rows.push(...data)
   if (data.length === 0 || (total !== null && rows.length >= total)) break
  }
  return rows
 })()
 cache.set(dataset, { until: Date.now() + 15000, promise })
 try {
  return await promise
 } catch (error) {
  if (cache.get(dataset)?.promise === promise) cache.delete(dataset)
  throw error
 }
}
