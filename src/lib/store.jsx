import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { backend, uid } from './backend'
import { addMonths, dateForMonth, monthKey, todayISO } from './format'
import { invoiceMonth, splitInstallments, goalBalance } from './finance'

const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)

const EMPTY = { cards: [], transactions: [], recurrings: [], loans: [], budgets: [], goals: [], goal_moves: [] }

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

  // ---------- metas: gera o depósito programado do mês (pendente, para confirmar com ✓) ----------
  const goalGen = useRef(new Set())
  useEffect(() => {
    if (loading) return
    const rows = []
    for (const g of data.goals) {
      if (!g.active || !(Number(g.monthly_amount) > 0)) continue
      if (month < g.start_month || (g.skip_months || []).includes(month)) continue
      if (data.goal_moves.some((m) => m.goal_id === g.id && m.auto_month === month)) continue
      // meta já atingida não gera mais depósitos
      if (Number(g.target_amount) > 0 && goalBalance(data.goal_moves, g.id) >= Number(g.target_amount)) continue
      const key = g.id + month
      if (goalGen.current.has(key)) continue
      goalGen.current.add(key)
      rows.push({
        id: uid(), household_id: hid, goal_id: g.id, amount: Number(g.monthly_amount),
        date: dateForMonth(month, g.monthly_day || 5), month, done: false, auto_month: month,
        person_id: g.person_id || null, note: null, created_by: userId
      })
    }
    if (rows.length) {
      local('goal_moves', (l) => [...l, ...rows])
      backend.upsert('goal_moves', rows, 'goal_id,auto_month', true).then(reload).catch(reload)
    }
  }, [month, loading, data.goals]) // eslint-disable-line

  // conserta lançamentos antigos cujo mês ficou diferente da data (bug corrigido)
  const repaired = useRef(new Set())
  useEffect(() => {
    if (loading) return
    const bad = data.transactions.filter((t) => !t.card_id && t.date && t.date.slice(0, 7) !== t.month && !repaired.current.has(t.id))
    if (!bad.length) return
    bad.forEach((t) => repaired.current.add(t.id))
    ;(async () => {
      for (const t of bad) {
        try { await actions.updateTransaction(t, { ...t }) } catch (e) { console.error(e) }
      }
    })()
  }, [loading, data.transactions]) // eslint-disable-line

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
      // o mês acompanha a data (no cartão, o mês da fatura). Parcelas de cartão mantêm a fatura original.
      const keepInvoice = tx.group_id && tx.card_id && card
      patch.month = keepInvoice ? tx.month : card ? invoiceMonth(f.date, card) : f.date.slice(0, 7)
      // lançamento de recorrência que mudou de mês
      const rec = tx.recurring_id && patch.month !== tx.month && dataRef.current.recurrings.find((x) => x.id === tx.recurring_id)
      let recPatch = null, dropIds = []
      if (rec) {
        const from = tx.month, to = patch.month
        const other = dataRef.current.transactions.filter((t) => t.recurring_id === rec.id && t.month === to && t.id !== tx.id)
        if (from === rec.start_month && to > from && other.every((t) => !t.paid)) {
          // era o 1º mês: a recorrência na verdade começa depois
          recPatch = { start_month: to }
          dropIds = other.map((t) => t.id)
        } else {
          // o mês de origem fica "pulado" para não ser recriado
          recPatch = { skip_months: [...new Set([...(rec.skip_months || []), from])] }
          // movido para antes do início: a recorrência passa a começar nesse mês
          if (to < rec.start_month) recPatch.start_month = to
          // se o destino já tem o lançamento da recorrência, este vira avulso (ex.: pagamento atrasado)
          if (other.length) patch.recurring_id = null
        }
      }
      // lançamento avulso que passou a "repetir todo mês": vira conta fixa
      let newRec = null
      if (f.repeat && !tx.recurring_id && !tx.group_id && !tx.loan_id) {
        newRec = {
          id: uid(), household_id: hid, kind: tx.kind, description: patch.description, amount: patch.amount,
          category: patch.category, day: Number(f.date.slice(8, 10)), person_id: patch.person_id, card_id: patch.card_id,
          start_month: f.date.slice(0, 7), end_month: null, active: true, skip_months: [], eventual: patch.eventual
        }
        patch.recurring_id = newRec.id
        generating.current.add(newRec.id + patch.month)
      }
      await guard(async () => {
        if (newRec) {
          await backend.insert('recurrings', [newRec])
          local('recurrings', (l) => [...l, newRec])
        }
        if (rec) {
          await backend.update('recurrings', [rec.id], recPatch)
          local('recurrings', (l) => l.map((x) => (x.id === rec.id ? { ...x, ...recPatch } : x)))
        }
        if (dropIds.length) {
          await backend.remove('transactions', dropIds)
          local('transactions', (l) => l.filter((t) => !dropIds.includes(t.id)))
        }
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
          // lançamentos pendentes que devem ser refeitos com os dados novos:
          // os deste mês em diante e os que ficaram fora do novo período
          const cur = monthKey()
          const outOfRange = (m) => m < row.start_month || (row.end_month && m > row.end_month)
          const stale = dataRef.current.transactions
            .filter((t) => t.recurring_id === r.id && !t.paid && (t.month >= cur || outOfRange(t.month)))
            .map((t) => t.id)
          await backend.update('recurrings', [r.id], row)
          if (stale.length) await backend.remove('transactions', stale)
          // libera a geração automática para recriar os meses com os dados atualizados
          for (const k of [...generating.current]) if (k.startsWith(r.id)) generating.current.delete(k)
          local('transactions', (l) => l.filter((t) => !stale.includes(t.id)))
          local('recurrings', (l) => l.map((x) => (x.id === r.id ? { ...x, ...row } : x)))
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

    // ---------- metas / cofrinhos ----------
    async saveGoal(f) {
      const row = {
        name: f.name.trim(), purpose: (f.purpose || '').trim() || null, emoji: f.emoji || '🎯', color: f.color || '#8b5cf6',
        target_amount: Number(f.target_amount) > 0 ? Number(f.target_amount) : null, target_month: f.target_month || null,
        person_id: f.person_id || null, monthly_amount: Number(f.monthly_amount) > 0 ? Number(f.monthly_amount) : null,
        monthly_day: Number(f.monthly_day) || 5, active: f.active !== false
      }
      await guard(async () => {
        if (f.id) {
          await backend.update('goals', [f.id], row)
          // depósitos programados ainda não confirmados deste mês em diante: refeitos com os dados novos
          const cur = monthKey()
          const stale = dataRef.current.goal_moves.filter((m) => m.goal_id === f.id && m.auto_month && !m.done && m.month >= cur).map((m) => m.id)
          if (stale.length) await backend.remove('goal_moves', stale)
          for (const k of [...goalGen.current]) if (k.startsWith(f.id)) goalGen.current.delete(k)
          local('goal_moves', (l) => l.filter((m) => !stale.includes(m.id)))
          local('goals', (l) => l.map((x) => (x.id === f.id ? { ...x, ...row } : x)))
        } else {
          const goal = { ...row, id: uid(), household_id: hid, start_month: monthKey(), skip_months: [], created_by: userId }
          await backend.insert('goals', [goal])
          local('goals', (l) => [...l, goal])
          // valor que já está guardado ao criar a meta
          if (Number(f.initial) > 0) {
            const mv = { id: uid(), household_id: hid, goal_id: goal.id, amount: Number(f.initial), date: todayISO(), month: monthKey(),
              done: true, auto_month: 'inicial', person_id: goal.person_id, note: 'Valor que já estava guardado', created_by: userId }
            await backend.insert('goal_moves', [mv])
            local('goal_moves', (l) => [...l, mv])
          }
        }
      })
    },
    async deleteGoal(g) {
      await guard(async () => {
        await backend.remove('goals', [g.id])
        local('goal_moves', (l) => l.filter((m) => m.goal_id !== g.id))
        local('goals', (l) => l.filter((x) => x.id !== g.id))
      })
    },
    // f: { goal_id, type: 'in' | 'out', amount, date, person_id, note, done }
    async saveMove(f, move = null) {
      const amount = Math.abs(Number(f.amount)) * (f.type === 'out' ? -1 : 1)
      const row = { amount, date: f.date, month: f.date.slice(0, 7), person_id: f.person_id || null, note: (f.note || '').trim() || null, done: f.done !== false }
      await guard(async () => {
        if (move) {
          // depósito programado que mudou de mês deixa de ser "o do mês" e o mês original fica pulado
          if (move.auto_month && move.auto_month !== 'inicial' && row.month !== move.month) {
            const g = dataRef.current.goals.find((x) => x.id === move.goal_id)
            if (g) {
              const skip = [...new Set([...(g.skip_months || []), move.month])]
              await backend.update('goals', [g.id], { skip_months: skip })
              local('goals', (l) => l.map((x) => (x.id === g.id ? { ...x, skip_months: skip } : x)))
            }
            row.auto_month = null
          }
          await backend.update('goal_moves', [move.id], row)
          local('goal_moves', (l) => l.map((m) => (m.id === move.id ? { ...m, ...row } : m)))
        } else {
          const mv = { ...row, id: uid(), household_id: hid, goal_id: f.goal_id, auto_month: null, created_by: userId }
          await backend.insert('goal_moves', [mv])
          local('goal_moves', (l) => [...l, mv])
        }
      })
    },
    async setMoveDone(move, done) {
      local('goal_moves', (l) => l.map((m) => (m.id === move.id ? { ...m, done } : m)))
      await guard(() => backend.update('goal_moves', [move.id], { done }))
    },
    async deleteMove(move) {
      await guard(async () => {
        // apagar o depósito programado de um mês: marca o mês como pulado para não voltar
        if (move.auto_month && move.auto_month !== 'inicial') {
          const g = dataRef.current.goals.find((x) => x.id === move.goal_id)
          if (g) {
            const skip = [...new Set([...(g.skip_months || []), move.auto_month])]
            await backend.update('goals', [g.id], { skip_months: skip })
            local('goals', (l) => l.map((x) => (x.id === g.id ? { ...x, skip_months: skip } : x)))
          }
        }
        await backend.remove('goal_moves', [move.id])
        local('goal_moves', (l) => l.filter((m) => m.id !== move.id))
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
