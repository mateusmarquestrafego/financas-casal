const pad = (n) => String(n).padStart(2, '0')

export const brl = (v) =>
  (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export const brlShort = (v) => {
  const n = Number(v) || 0
  if (Math.abs(n) >= 1000) return 'R$ ' + (n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil'
  return brl(n)
}

export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayISO = () => toISO(new Date())
export const monthKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`

export const addMonths = (key, n) => {
  const [y, m] = key.split('-').map(Number)
  return monthKey(new Date(y, m - 1 + n, 1))
}

export const daysInMonth = (key) => {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

export const dateForMonth = (key, day) =>
  `${key}-${pad(Math.min(Math.max(1, Number(day) || 1), daysInMonth(key)))}`

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const MSHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export const monthLabel = (key) => {
  const [y, m] = key.split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}
export const monthShort = (key) => {
  const [y, m] = key.split('-').map(Number)
  return `${MSHORT[m - 1]}/${String(y).slice(2)}`
}

export const fmtDate = (iso) => {
  if (!iso) return ''
  const [, m, d] = iso.split('-')
  return `${d}/${m}`
}

export const fmtDay = (iso) => {
  const d = new Date(iso + 'T12:00:00')
  const t = todayISO()
  const y = toISO(new Date(Date.now() - 864e5))
  if (iso === t) return 'Hoje'
  if (iso === y) return 'Ontem'
  const s = d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export const daysUntil = (iso) => {
  const a = new Date(todayISO() + 'T12:00:00')
  const b = new Date(iso + 'T12:00:00')
  return Math.round((b - a) / 864e5)
}

export const firstName = (s = '') => s.trim().split(/\s+/)[0] || s
