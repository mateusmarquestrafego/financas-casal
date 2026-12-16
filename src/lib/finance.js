import { addMonths, dateForMonth, todayISO, monthKey } from './format'

/** Mês da fatura (vencimento) em que cai uma compra no cartão. */
export function invoiceMonth(dateISO, card) {
  const key = dateISO.slice(0, 7)
  const day = Number(dateISO.slice(8, 10))
  const closeMonth = day >= card.closing_day ? addMonths(key, 1) : key
  return card.due_day > card.closing_day ? closeMonth : addMonths(closeMonth, 1)
}

/** Divide um total em N parcelas sem perder centavos. */
export function splitInstallments(total, n) {
  const cents = Math.round(Number(total) * 100)
  const base = Math.floor(cents / n)
  const rem = cents - base * n
  return Array.from({ length: n }, (_, i) => (base + (i < rem ? 1 : 0)) / 100)
}

/** Data de vencimento efetiva (para cartão: vencimento da fatura). */
export function dueDate(tx, cardsById) {
  const card = tx.card_id && cardsById[tx.card_id]
  if (card) return dateForMonth(tx.month, card.due_day)
  return tx.date
}

export const isOverdue = (tx, cardsById) => !tx.paid && dueDate(tx, cardsById) < todayISO()

/** Receita eventual ainda não recebida: aparece para dar check, mas não entra nas somas. */
export const isUncertain = (t) => t.kind === 'income' && !!t.eventual && !t.paid

export function summarize(txs) {
  let income = 0, received = 0, expense = 0, paid = 0, maybe = 0
  for (const t of txs) {
    const a = Number(t.amount) || 0
    if (isUncertain(t)) { maybe += a; continue }
    if (t.kind === 'income') {
      income += a
      if (t.paid) received += a
    } else {
      expense += a
      if (t.paid) paid += a
    }
  }
  return { income, received, toReceive: income - received, expense, paid, toPay: expense - paid, balance: income - expense, maybe }
}

export function byCategory(txs, kind = 'expense') {
  const map = {}
  for (const t of txs) if (t.kind === kind && !isUncertain(t)) map[t.category] = (map[t.category] || 0) + Number(t.amount)
  return Object.entries(map)
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total)
}

export function byPerson(txs, kind = 'expense') {
  const map = {}
  for (const t of txs) if (t.kind === kind && !isUncertain(t)) {
    const k = t.person_id || 'casal'
    map[k] = (map[k] || 0) + Number(t.amount)
  }
  return map
}

export function invoicesFor(txs, cards, month) {
  return cards.map((card) => {
    const items = txs.filter((t) => t.card_id === card.id && t.month === month && t.kind === 'expense')
    const total = items.reduce((s, t) => s + Number(t.amount), 0)
    const paid = items.length > 0 && items.every((t) => t.paid)
    return { card, items, total, paid, due: dateForMonth(month, card.due_day) }
  })
}

/** Limite usado: tudo que ainda não foi pago no cartão (inclui parcelas futuras). */
export const cardUsed = (txs, cardId) =>
  txs.filter((t) => t.card_id === cardId && !t.paid && t.kind === 'expense').reduce((s, t) => s + Number(t.amount), 0)

/** Recorrências que ainda não viraram lançamento em um mês (para projeções). */
export function virtualRecurrings(data, month, cardsById) {
  const out = []
  for (const r of data.recurrings) {
    if (!r.active) continue
    const card = r.card_id && cardsById[r.card_id]
    // para cartão, a compra do mês anterior/atual pode cair nesta fatura
    const purchaseMonths = card ? [addMonths(month, -1), month] : [month]
    for (const pm of purchaseMonths) {
      if (pm < r.start_month || (r.end_month && pm > r.end_month)) continue
      const date = dateForMonth(pm, r.day)
      const tm = card ? invoiceMonth(date, card) : pm
      if (tm !== month) continue
      if ((r.skip_months || []).includes(tm)) continue
      if (data.transactions.some((t) => t.recurring_id === r.id && t.month === tm)) continue
      out.push({ ...r, date, month: tm })
    }
  }
  return out
}

// ---------- metas / cofrinhos ----------
/** Saldo de uma meta: soma dos depósitos confirmados menos retiradas. */
export const goalBalance = (moves, goalId) =>
  moves.filter((m) => m.goal_id === goalId && m.done).reduce((a, m) => a + Number(m.amount), 0)

/** Depósitos programados que ainda não viraram lançamento em um mês (para projeções). */
export function virtualGoalMoves(data, month) {
  const out = []
  for (const g of data.goals || []) {
    if (!g.active || !(Number(g.monthly_amount) > 0)) continue
    if (month < g.start_month || (g.skip_months || []).includes(month)) continue
    if ((data.goal_moves || []).some((m) => m.goal_id === g.id && m.auto_month === month)) continue
    out.push({ goal_id: g.id, amount: Number(g.monthly_amount), month })
  }
  return out
}

/** Quanto foi para as metas no mês: confirmado (done) e previsto (inclui pendentes e programados). */
export function savingsOf(data, month, withVirtual = false) {
  // o valor inicial (já guardado antes de criar a meta) não conta como guardado em nenhum mês
  const moves = (data.goal_moves || []).filter((m) => m.month === month && m.auto_month !== 'inicial')
  const done = moves.filter((m) => m.done).reduce((a, m) => a + Number(m.amount), 0)
  let planned = moves.reduce((a, m) => a + Number(m.amount), 0)
  if (withVirtual) planned += virtualGoalMoves(data, month).reduce((a, m) => a + m.amount, 0)
  return { done, planned }
}

/** Projeção: lançamentos existentes + recorrências e depósitos programados ainda não gerados. */
export function projectMonth(data, month, cardsById) {
  const txs = data.transactions.filter((t) => t.month === month)
  const s = summarize(txs)
  for (const v of virtualRecurrings(data, month, cardsById)) {
    if (v.kind === 'income') { if (!v.eventual) s.income += Number(v.amount) }
    else s.expense += Number(v.amount)
  }
  s.saving = savingsOf(data, month, true).planned
  s.balance = s.income - s.expense - s.saving
  return s
}

export const currentMonth = () => monthKey()
