import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { backend, uid } from './backend'
import { addMonths, dateForMonth, monthKey } from './format'
import { invoiceMonth, splitInstallments } from './finance'

const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)

const EMPTY = { cards: [], transactions: [], recurrings: [], loans: [], budgets: [] }

export function DataProvider({ session, initial, onLeft, children }) {
  const userId = session.user.id
  const hid = initial.household.id
  const [household, setHousehold] = useState(initial.household)
  const [members, setMembers] = useState(initial.members)
  const [data, setData] = useState(EMPTY)
  const [loading, setLoading] = useState(true)
  const [month, setMonth] = useState(monthKey())
  const timer = useRef()
  const dataRef = useRef(data)
  dataRef.current = data

  const reload = useCallback(async () => {
    try {
      const [all, hh] = await Promise.all([backend.loadAll(hid), backend.getHousehold(userId)])
      setData(all)
      if (hh) { setHousehold(hh.household); setMembers(hh.members) }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [hid, userId])

  useEffect(() => { reload() }, [reload])

  // tempo real: quando o outro lança algo, recarrega
  useEffect(
    () => backend.subscribe(hid, () => {
      clearTimeout(timer.current)
      timer.current = setTimeout(reload, 350)
    }),
    [hid, reload]
  )

  // ao voltar para o app, atualiza
  useEffect(() => {
    const f = () => { if (document.visibilityState === 'visible') reload() }
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [reload])

  const cardsById = useMemo(() => Object.fromEntries(data.cards.map((c) => [c.id, c])), [data.cards])
  const me = members.find((m) => m.user_id === userId) || { display_name: 'Eu', color: '#8b5cf6', user_id: userId }

  const local = (table, fn) => setData((d) => ({ ...d, [table]: fn(d[table]) }))
  const guard = async (fn) => {
    try { return await fn() } catch (e) { reload(); throw e }
  }

  // ---------- recorrências: gera os lançamentos do mês automaticamente ----------
  const generating = useRef(new Set())
  useEffect(() => {
    if (loading) return
    const rows = []
    const { recurrings, transactions } = data
    for (const r of recurrings) {
      if (!r.active) continue
      const card = r.card_id && cardsById[r.card_id]
      for (const pm of card ? [addMonths(month, -1), month] : [month]) {
        if (pm < r.start_month || (r.end_month && pm > r.end_month)) continue
        const date = dateForMonth(pm, r.day)
        const tm = card ? invoiceMonth(date, card) : pm
        if (tm > month) continue
        if ((r.skip_months || []).includes(tm)) continue
        if (transactions.some((t) => t.recurring_id === r.id && t.month === tm)) continue
        const key = r.id + tm
        if (generating.current.has(key)) continue
        generating.current.add(key)
        rows.push({
          id: uid(), household_id: hid, kind: r.kind, description: r.description, amount: r.amount,
          category: r.category, date, month: tm, paid: false, person_id: r.person_id || null,
          created_by: userId, card_id: r.card_id || null, group_id: null, installment: null,
          installments: null, recurring_id: r.id, loan_id: null, eventual: !!r.eventual
        })
      }
    }
    if (rows.length) {
      local('transactions', (l) => [...l, ...rows])
      backend.upsert('transactions', rows, 'recurring_id,month', true).then(reload).catch(reload)
    }
  }, [month, loading, data.recurrings, cardsById]) // eslint-disable-line

  // =====================================================================
  // Ações
  // =====================================================================
  const actions = {
    reload,

    async addTransaction(f) {
      const n = Math.max(1, parseInt(f.installments) || 1)
      const card = f.card_id ? cardsById[f.card_id] : null
      const firstMonth = card ? invoiceMonth(f.date, card) : f.date.slice(0, 7)
      const day = Number(f.date.slice(8, 10))
      const base = {
        household_id: hid, kind: f.kind, description: f.description.trim(), category: f.category,
        person_id: f.person_id || null, created_by: userId, card_id: card ? card.id : null,
        loan_id: null, eventual: f.kind === 'income' && !!f.eventual
      }
      const isEv = base.eventual
      await guard(async () => {
        if (f.repeat && n === 1) {
          const rec = {
            id: uid(), household_id: hid, kind: f.kind, description: base.description, amount: Number(f.amount),
            category: f.category, day, person_id: base.person_id, card_id: base.card_id,
            start_month: f.date.slice(0, 7), end_month: null, active: true, skip_months: [], eventual: isEv
          }
          const tx = { ...base, id: uid(), amount: Number(f.amount), date: f.date, month: firstMonth, paid: card ? false : !!f.paid, group_id: null, installment: null, installments: null, recurring_id: rec.id }
          generating.current.add(rec.id + firstMonth)
          await backend.insert('recurrings', [rec])
          await backend.insert('transactions', [tx])
          local('recurrings', (l) => [...l, rec])
          local('transactions', (l) => [...l, tx])
          return
        }
        const amounts = splitInstallments(f.amount, n)
        const group = n > 1 ? uid() : null
        const rows = amounts.map((a, i) => {
          const m = addMonths(firstMonth, i)
          return {
            ...base, id: uid(), amount: a,
            date: card || i === 0 ? f.date : dateForMonth(m, day),
            month: m, paid: !card && i === 0 ? !!f.paid : false,
            group_id: group, installment: n > 1 ? i + 1 : null, installments: n > 1 ? n : null, recurring_id: null
          }
        })
        await backend.insert('transactions', rows)
        local('transactions', (l) => [...l, ...rows])
      })
    },

    async updateTransaction(tx, f) {
      const card = f.card_id ? cardsById[f.card_id] : null
      const patch = {
        description: f.description.trim(), amount: Number(f.amount), category: f.category,
        person_id: f.person_id || null, date: f.date, card_id: card ? card.id : null,
        paid: card ? tx.paid : !!f.paid, eventual: f.kind === 'income' && !!f.eventual
      }
      // só recalcula o mês se não for parcela (parcelas mantêm sua fatura)
      if (!tx.group_id) patch.month = card ? invoiceMonth(f.date, card) : tx.recurring_id || tx.loan_id ? tx.month : f.date.slice(0, 7)
      await guard(async () => {
        await backend.update('transactions', [tx.id], patch)
        local('transactions', (l) => l.map((t) => (t.id === tx.id ? { ...t, ...patch } : t)))
        // renomear/categorizar vale para todas as parcelas
        if (tx.group_id) {
          const ids = dataRef.current.transactions.filter((t) => t.group_id === tx.group_id && t.id !== tx.id).map((t) => t.id)
          const gp = { description: patch.description, category: patch.category, person_id: patch.person_id }
          if (ids.length) {
            await backend.update('transactions', ids, gp)
            local('transactions', (l) => l.map((t) => (ids.includes(t.id) ? { ...t, ...gp } : t)))
          }
        }
      })
    },

    async setPaid(txs, paid) {
      const ids = txs.map((t) => t.id)
      if (!ids.length) return
      local('transactions', (l) => l.map((t) => (ids.includes(t.id) ? { ...t, paid } : t)))
      await guard(() => backend.update('transactions', ids, { paid }))
    },

    async deleteTransaction(tx, scope = 'one') {
      await guard(async () => {
        if (scope === 'group' && tx.group_id) {
          const ids = dataRef.current.transactions.filter((t) => t.group_id === tx.group_id).map((t) => t.id)
          await backend.remove('transactions', ids)
          local('transactions', (l) => l.filter((t) => !ids.includes(t.id)))
          return
        }
        if (scope === 'recurring' && tx.recurring_id) {
          const r = dataRef.current.recurrings.find((x) => x.id === tx.recurring_id)
          if (r) return actions.deleteRecurring(r, tx.month, { alsoId: tx.id })
        }
        if (tx.recurring_id) {
          // marca o mês como pulado para não ser recriado
          const r = dataRef.current.recurrings.find((x) => x.id === tx.recurring_id)
          if (r) {
            const skip = [...new Set([...(r.skip_months || []), tx.month])]
            await backend.update('recurrings', [r.id], { skip_months: skip })
            local('recurrings', (l) => l.map((x) => (x.id === r.id ? { ...x, skip_months: skip } : x)))
          }
        }
        await backend.remove('transactions', [tx.id])
        local('transactions', (l) => l.filter((t) => t.id !== tx.id))
      })
    },

    // ---------- cartões ----------
    async saveCard(c) {
      const row = {
        name: c.name.trim(), owner_id: c.owner_id || null, closing_day: Number(c.closing_day),
        due_day: Number(c.due_day), credit_limit: c.credit_limit ? Number(c.credit_limit) : null, color: c.color
      }
      await guard(async () => {
        if (c.id) {
          await backend.update('cards', [c.id], row)
          local('cards', (l) => l.map((x) => (x.id === c.id ? { ...x, ...row } : x)))
        } else {
          const full = { ...row, id: uid(), household_id: hid }
          await backend.insert('cards', [full])
          local('cards', (l) => [...l, full])
        }
      })
    },
    async deleteCard(card) {
      await guard(async () => {
        await backend.remove('cards', [card.id])
        local('cards', (l) => l.filter((x) => x.id !== card.id))
        local('transactions', (l) => l.filter((t) => t.card_id !== card.id))
      })
    },
    async payInvoice(cardId, m, paid = true) {
      const txs = dataRef.current.transactions.filter((t) => t.card_id === cardId && t.month === m && t.kind === 'expense')
      await actions.setPaid(txs, paid)
    },

    // ---------- contas fixas ----------
    async saveRecurring(r) {
      const row = {
        kind: r.kind, description: r.description.trim(), amount: Number(r.amount), category: r.category,
        day: Number(r.day), person_id: r.person_id || null, card_id: r.card_id || null,
        start_month: r.start_month, end_month: r.end_month || null, active: r.active !== false,
        eventual: r.kind === 'income' && !!r.eventual
      }
      await guard(async () => {
        if (r.id) {
          await backend.update('recurrings', [r.id], row)
          local('recurrings', (l) => l.map((x) => (x.id === r.id ? { ...x, ...row } : x)))
          // aplica a mudança nos lançamentos ainda não pagos a partir deste mês
          const cur = monthKey()
          const future = dataRef.current.transactions.filter((t) => t.recurring_id === r.id && !t.paid && t.month >= cur)
          const ids = future.map((t) => t.id)
          if (row.active) {
            const p = { description: row.description, amount: row.amount, category: row.category, person_id: row.person_id, eventual: row.eventual }
            if (ids.length) {
              await backend.update('transactions', ids, p)
              local('transactions', (l) => l.map((t) => (ids.includes(t.id) ? { ...t, ...p } : t)))
            }
          } else {
            const fut = future.filter((t) => t.month > cur).map((t) => t.id)
            if (fut.length) {
              await backend.remove('transactions', fut)
              local('transactions', (l) => l.filter((t) => !fut.includes(t.id)))
            }
          }
        } else {
          const full = { ...row, id: uid(), household_id: hid, skip_months: [] }
          await backend.insert('recurrings', [full])
          local('recurrings', (l) => [...l, full])
        }
      })
    },
    // all=true apaga também os já pagos; alsoId força a exclusão do lançamento clicado
    async deleteRecurring(r, fromMonth = monthKey(), { all = false, alsoId = null } = {}) {
      await guard(async () => {
        const ids = dataRef.current.transactions
          .filter((t) => t.recurring_id === r.id && (t.id === alsoId || all || (!t.paid && t.month >= fromMonth)))
          .map((t) => t.id)
        // remove a recorrência ANTES dos lançamentos, para que nenhum aparelho a recrie no meio do caminho
        await backend.remove('recurrings', [r.id])
        if (ids.length) await backend.remove('transactions', ids)
        local('transactions', (l) => l.filter((t) => !ids.includes(t.id)).map((t) => (t.recurring_id === r.id ? { ...t, recurring_id: null } : t)))
        local('recurrings', (l) => l.filter((x) => x.id !== r.id))
      })
    },

    // ---------- empréstimos ----------
    async saveLoan(f) {
      await guard(async () => {
        if (f.id) {
          const p = { description: f.description.trim(), lender: f.lender || null, person_id: f.person_id || null }
          await backend.update('loans', [f.id], p)
          local('loans', (l) => l.map((x) => (x.id === f.id ? { ...x, ...p } : x)))
          const ids = dataRef.current.transactions.filter((t) => t.loan_id === f.id).map((t) => t.id)
          const tp = { description: p.description, person_id: p.person_id }
          if (ids.length) await backend.update('transactions', ids, tp)
          local('transactions', (l) => l.map((t) => (t.loan_id === f.id ? { ...t, ...tp } : t)))
          return
        }
        const total = Number(f.installments)
        const before = Math.min(Number(f.paid_before) || 0, total)
        const loan = {
          id: uid(), household_id: hid, kind: f.kind, description: f.description.trim(), lender: f.lender || null,
          installment_amount: Number(f.installment_amount), installments: total, paid_before: before,
          first_month: f.first_month, due_day: Number(f.due_day), person_id: f.person_id || null
        }
        const rows = []
        for (let i = before; i < total; i++) {
          const m = addMonths(f.first_month, i - before)
          rows.push({
            id: uid(), household_id: hid, kind: 'expense', description: loan.description,
            amount: loan.installment_amount, category: f.kind === 'financiamento' ? 'financiamento' : 'emprestimo',
            date: dateForMonth(m, loan.due_day), month: m, paid: false, person_id: loan.person_id,
            created_by: userId, card_id: null, group_id: null, installment: i + 1, installments: total,
            recurring_id: null, loan_id: loan.id
          })
        }
        await backend.insert('loans', [loan])
        await backend.insert('transactions', rows)
        local('loans', (l) => [...l, loan])
        local('transactions', (l) => [...l, ...rows])
      })
    },
    async deleteLoan(loan) {
      await guard(async () => {
        await backend.remove('loans', [loan.id])
        local('loans', (l) => l.filter((x) => x.id !== loan.id))
        local('transactions', (l) => l.filter((t) => t.loan_id !== loan.id))
      })
    },

    // ---------- orçamentos ----------
    async saveBudgets(map) {
      await guard(async () => {
        const cur = dataRef.current.budgets
        const toRemove = cur.filter((b) => !(Number(map[b.category]) > 0)).map((b) => b.id)
        const rows = Object.entries(map)
          .filter(([, v]) => Number(v) > 0)
          .map(([category, amount]) => ({
            id: cur.find((b) => b.category === category)?.id || uid(), household_id: hid, category, amount: Number(amount)
          }))
        if (toRemove.length) await backend.remove('budgets', toRemove)
        if (rows.length) await backend.upsert('budgets', rows, 'household_id,category')
        local('budgets', () => rows)
      })
    },

    // ---------- lar / perfil ----------
    async updateMe(patch) {
      await backend.updateMember(hid, userId, patch)
      setMembers((l) => l.map((m) => (m.user_id === userId ? { ...m, ...patch } : m)))
    },
    async renameHousehold(name) {
      await backend.updateHousehold(hid, { name })
      setHousehold((h) => ({ ...h, name }))
    },
    async leave() {
      await backend.leaveHousehold()
      onLeft()
    }
  }

  const personName = (id) => {
    if (!id) return 'Casal'
    const m = members.find((x) => x.user_id === id)
    return m ? m.display_name : 'Ex-membro'
  }
  const personColor = (id) => (id ? members.find((x) => x.user_id === id)?.color || '#94a3b8' : '#f59e0b')

  const value = {
    userId, me, household, members, data, loading, month, setMonth, cardsById, actions, personName, personColor,
    mode: backend.mode
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
