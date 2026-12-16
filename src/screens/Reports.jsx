import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Download, Target } from 'lucide-react'
import { useApp } from '../lib/store'
import { useUI } from '../components/ui'
import { MonthPicker, Donut, BarChart, ProgressBar, Segmented, Empty, Money, stagger } from '../components/common'
import { BudgetForm } from '../components/forms'
import { summarize, byCategory, byPerson, projectMonth } from '../lib/finance'
import { brl, brlShort, addMonths, monthShort, monthLabel, firstName } from '../lib/format'
import { catOf, catShort } from '../lib/categories'

export default function Reports() {
  const { data, month, setMonth, members, personName, personColor, cardsById } = useApp()
  const ui = useUI()
  const [kind, setKind] = useState('expense')

  const txs = useMemo(() => data.transactions.filter((t) => t.month === month), [data.transactions, month])
  const s = summarize(txs)
  const cats = byCategory(txs, kind)
  const total = kind === 'expense' ? s.expense : s.income
  const persons = byPerson(txs, kind)
  const budgets = Object.fromEntries(data.budgets.map((b) => [b.category, Number(b.amount)]))
  const saved = s.income > 0 ? Math.round(((s.income - s.expense) / s.income) * 100) : 0

  const history = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const m = addMonths(month, i - 5)
    const x = summarize(data.transactions.filter((t) => t.month === m))
    return { key: m, label: monthShort(m), income: x.income, expense: x.expense }
  }), [data.transactions, month])

  const projection = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const m = addMonths(month, i + 1)
    return { key: m, ...projectMonth(data, m, cardsById) }
  }), [data, month, cardsById])

  // parcelas em aberto (cartão + carnês) e empréstimos
  const committed = useMemo(() => {
    const fut = data.transactions.filter((t) => t.month > month && t.kind === 'expense' && (t.installments || t.loan_id))
    return fut.reduce((a, t) => a + Number(t.amount), 0)
  }, [data.transactions, month])

  const exportCsv = () => {
    const rows = [['Data', 'Mês', 'Tipo', 'Descrição', 'Categoria', 'Pessoa', 'Cartão', 'Parcela', 'Valor', 'Status']]
    for (const t of [...txs].sort((a, b) => a.date.localeCompare(b.date))) {
      rows.push([t.date.split('-').reverse().join('/'), t.month, t.kind === 'income' ? 'Receita' : 'Despesa', t.description,
        catOf(t.category).label, personName(t.person_id), t.card_id ? cardsById[t.card_id]?.name || '' : '',
        t.installments ? `${t.installment}/${t.installments}` : '', String(Number(t.amount).toFixed(2)).replace('.', ','),
        t.paid ? (t.kind === 'income' ? 'Recebido' : 'Pago') : 'Pendente'])
    }
    const csv = '﻿' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `financas-${month}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    ui.toast('Planilha exportada 📄')
  }

  return (
    <motion.div variants={stagger.container} initial="hidden" animate="show">
      <motion.header variants={stagger.item} className="top">
        <h1>Relatórios</h1>
        <button className="icon-btn pill-btn" onClick={exportCsv}><Download size={18} /> Excel</button>
      </motion.header>
      <motion.div variants={stagger.item}><MonthPicker month={month} setMonth={setMonth} /></motion.div>

      <motion.div variants={stagger.item} className="kpi-grid">
        <div className="kpi"><small>Receitas</small><Money value={s.income} className="pos" /></div>
        <div className="kpi"><small>Despesas</small><Money value={s.expense} className="neg" /></div>
        <div className="kpi"><small>Saldo</small><Money value={s.balance} className={s.balance < 0 ? 'neg' : 'pos'} /></div>
        <div className="kpi"><small>Guardado</small><span className={`money ${saved < 0 ? 'neg' : 'pos'}`}>{saved}%</span></div>
      </motion.div>

      <motion.section variants={stagger.item} className="section">
        <Segmented layoutId="repkind" value={kind} onChange={setKind} options={[{ value: 'expense', label: 'Despesas por categoria' }, { value: 'income', label: 'Receitas' }]} />
        {cats.length === 0 ? (
          <Empty emoji="📊" title="Sem dados neste mês" />
        ) : (
          <div className="card">
            <div className="center-row">
              <Donut key={kind + month} data={cats.map((c) => ({ value: c.total, color: catOf(c.category).color, label: c.category }))}
                center={<><small className="muted">{kind === 'expense' ? 'Gastos' : 'Entradas'}</small><b>{brl(total)}</b></>} />
            </div>
            {cats.map((c, i) => {
              const b = kind === 'expense' ? budgets[c.category] : null
              return (
                <motion.div key={c.category} className="cat-row" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}>
                  <div className="between">
                    <span>{catOf(c.category).emoji} {catShort(c.category)}</span>
                    <span><b>{brl(c.total)}</b> <small className="muted">{total ? Math.round((c.total / total) * 100) : 0}%</small></span>
                  </div>
                  <ProgressBar value={c.total} max={b || total} color={catOf(c.category).color} danger={!!b} />
                  {b && <small className={c.total > b ? 'neg' : 'muted'}>{c.total > b ? `Estourou ${brl(c.total - b)} do orçamento` : `Restam ${brl(b - c.total)} de ${brl(b)}`}</small>}
                </motion.div>
              )
            })}
          </div>
        )}
      </motion.section>

      <motion.section variants={stagger.item} className="section">
        <div className="section-head"><h2>Orçamentos</h2><button className="link" onClick={() => ui.open(<BudgetForm />, { title: 'Orçamento mensal' })}><Target size={14} /> definir</button></div>
        {data.budgets.length === 0 ? (
          <div className="card muted small">Defina limites por categoria (ex.: Mercado R$ 1.200) e acompanhe aqui se estão dentro do planejado.</div>
        ) : (
          <div className="card">
            {data.budgets.map((b) => {
              const spent = txs.filter((t) => t.kind === 'expense' && t.category === b.category).reduce((a, t) => a + Number(t.amount), 0)
              const pct = Math.round((spent / Number(b.amount)) * 100)
              return (
                <div key={b.id} className="cat-row">
                  <div className="between"><span>{catOf(b.category).emoji} {catShort(b.category)}</span><span className={pct > 100 ? 'neg' : pct > 80 ? 'warn' : ''}><b>{pct}%</b></span></div>
                  <ProgressBar value={spent} max={Number(b.amount)} color={pct > 100 ? 'var(--red)' : pct > 80 ? 'var(--amber)' : 'var(--green)'} />
                  <small className="muted">{brl(spent)} de {brl(b.amount)}</small>
                </div>
              )
            })}
          </div>
        )}
      </motion.section>

      <motion.section variants={stagger.item} className="section">
        <div className="section-head"><h2>Por pessoa</h2></div>
        <div className="card">
          {[...members.map((m) => m.user_id), null].map((id) => {
            const v = persons[id || 'casal'] || 0
            return (
              <div key={id || 'casal'} className="person-row">
                <div className="between"><span><span className="dot" style={{ background: personColor(id) }} /> {firstName(personName(id))}</span><b>{brl(v)}</b></div>
                <ProgressBar value={v} max={total} color={personColor(id)} />
              </div>
            )
          })}
        </div>
      </motion.section>

      <motion.section variants={stagger.item} className="section">
        <div className="section-head"><h2>Últimos 6 meses</h2></div>
        <div className="card">
          <div className="legend-inline"><span><i style={{ background: 'var(--green)' }} /> Receitas</span><span><i style={{ background: 'var(--red)' }} /> Despesas</span></div>
          <BarChart key={month} selected={month} onSelect={setMonth}
            groups={history.map((h) => ({ key: h.key, label: h.label, bars: [{ value: h.income, color: 'var(--green)' }, { value: h.expense, color: 'var(--red)' }] }))} />
          <div className="history-table">
            {history.slice().reverse().map((h) => (
              <div key={h.key} className="between small">
                <span className="muted">{monthLabel(h.key)}</span>
                <b className={h.income - h.expense < 0 ? 'neg' : 'pos'}>{brl(h.income - h.expense)}</b>
              </div>
            ))}
          </div>
        </div>
      </motion.section>

      <motion.section variants={stagger.item} className="section">
        <div className="section-head"><h2>Próximos meses</h2></div>
        <div className="card">
          <p className="muted small">O que já está comprometido: contas fixas, parcelas de cartão e empréstimos. Parcelas em aberto depois deste mês: <b className="neg">{brl(committed)}</b></p>
          <BarChart key={'p' + month} height={120}
            groups={projection.map((p) => ({ key: p.key, label: monthShort(p.key), bars: [{ value: p.income, color: 'var(--green)' }, { value: p.expense, color: 'var(--red)' }] }))} />
          <div className="history-table">
            {projection.map((p) => (
              <div key={p.key} className="between small">
                <span className="muted">{monthLabel(p.key)}</span>
                <span>{brlShort(p.expense)} a pagar · <b className={p.balance < 0 ? 'neg' : 'pos'}>{brl(p.balance)}</b></span>
              </div>
            ))}
          </div>
        </div>
      </motion.section>
    </motion.div>
  )
}
