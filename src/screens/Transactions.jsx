import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Search } from 'lucide-react'
import { useApp } from '../lib/store'
import { useUI } from '../components/ui'
import { MonthPicker, TxRow, Segmented, Empty } from '../components/common'
import { TxForm } from '../components/forms'
import { summarize } from '../lib/finance'
import { brl, fmtDay, firstName } from '../lib/format'
import { catOf } from '../lib/categories'

export default function Transactions({ params = {} }) {
  const { data, month, setMonth, members } = useApp()
  const ui = useUI()
  const [filter, setFilter] = useState(params.filter || 'all')
  const [person, setPerson] = useState('all')
  const [q, setQ] = useState('')

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return data.transactions
      .filter((t) => t.month === month)
      .filter((t) => filter === 'all' || (filter === 'pending' ? !t.paid : t.kind === filter))
      .filter((t) => person === 'all' || (person === 'casal' ? !t.person_id : t.person_id === person))
      .filter((t) => !s || t.description.toLowerCase().includes(s) || catOf(t.category).label.toLowerCase().includes(s))
      .sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || ''))
  }, [data.transactions, month, filter, person, q])

  const groups = useMemo(() => {
    const g = []
    for (const t of list) {
      const last = g[g.length - 1]
      if (last && last.date === t.date) last.items.push(t)
      else g.push({ date: t.date, items: [t] })
    }
    return g
  }, [list])

  const s = summarize(list)

  return (
    <div>
      <header className="top"><h1>Lançamentos</h1></header>
      <MonthPicker month={month} setMonth={setMonth} />
      <div className="search">
        <Search size={18} />
        <input placeholder="Buscar descrição ou categoria" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <Segmented layoutId="txfilter" value={filter} onChange={setFilter}
        options={[{ value: 'all', label: 'Tudo' }, { value: 'expense', label: 'Despesas' }, { value: 'income', label: 'Receitas' }, { value: 'pending', label: 'Pendentes' }]} />
      <div className="chips scroll">
        {[{ id: 'all', name: 'Todos' }, ...members.map((m) => ({ id: m.user_id, name: firstName(m.display_name), color: m.color })), { id: 'casal', name: 'Casal', color: '#f59e0b' }].map((p) => (
          <button key={p.id} className={`chip ${person === p.id ? 'on' : ''}`} onClick={() => setPerson(p.id)}>
            {p.color && <span className="dot" style={{ background: p.color }} />} {p.name}
          </button>
        ))}
      </div>

      <div className="totals-bar">
        <span>Entradas <b className="pos">{brl(s.income)}</b></span>
        <span>Saídas <b className="neg">{brl(s.expense)}</b></span>
      </div>

      {groups.length === 0 ? (
        <Empty emoji="🧾" title="Nada por aqui" text="Nenhum lançamento com esses filtros neste mês." />
      ) : (
        <AnimatePresence initial={false}>
          {groups.map((g) => (
            <motion.div key={g.date} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="day-group">
              <div className="day-head">{fmtDay(g.date)}</div>
              <div className="list">
                {g.items.map((t) => <TxRow key={t.id} tx={t} onClick={() => ui.open(<TxForm tx={t} />, { title: 'Editar lançamento' })} />)}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      )}
    </div>
  )
}
