import { useMemo } from 'react'
import { motion } from 'framer-motion'
import { ArrowDownLeft, ArrowUpRight, CreditCard, TriangleAlert, ChevronRight } from 'lucide-react'
import { useApp } from '../lib/store'
import { useUI } from '../components/ui'
import { Money, MonthPicker, TxRow, Avatar, Donut, PaidCheck, ProgressBar, Empty, stagger, CatIcon } from '../components/common'
import { TxForm } from '../components/forms'
import { summarize, byCategory, byPerson, invoicesFor, dueDate, savingsOf, goalBalance } from '../lib/finance'
import { brl, fmtDate, firstName, daysUntil, todayISO } from '../lib/format'
import { catOf, catShort } from '../lib/categories'

export default function Dashboard({ go }) {
  const { me, members, household, data, month, setMonth, cardsById, actions, personName, personColor } = useApp()
  const ui = useUI()

  const txs = useMemo(() => data.transactions.filter((t) => t.month === month), [data.transactions, month])
  const s = useMemo(() => summarize(txs), [txs])
  // dinheiro separado para as metas neste mês (confirmado e previsto)
  const sav = useMemo(() => savingsOf(data, month, true), [data, month])
  const free = s.balance - sav.planned
  const totalSaved = useMemo(() => data.goals.reduce((a, g) => a + goalBalance(data.goal_moves, g.id), 0), [data.goals, data.goal_moves])
  const invoices = useMemo(() => invoicesFor(data.transactions, data.cards, month).filter((i) => i.total > 0), [data.transactions, data.cards, month])
  const cats = useMemo(() => byCategory(txs).slice(0, 5), [txs])
  const persons = useMemo(() => byPerson(txs), [txs])

  // próximos vencimentos: contas não pagas + faturas abertas
  const upcoming = useMemo(() => {
    const bills = txs.filter((t) => t.kind === 'expense' && !t.paid && !t.card_id).map((t) => ({ type: 'tx', tx: t, due: t.date }))
    const inv = invoices.filter((i) => !i.paid).map((i) => ({ type: 'inv', inv: i, due: i.due }))
    return [...bills, ...inv].sort((a, b) => a.due.localeCompare(b.due))
  }, [txs, invoices])
  const toReceive = txs.filter((t) => t.kind === 'income' && !t.paid).sort((a, b) => a.date.localeCompare(b.date))
  const overdueCount = upcoming.filter((u) => u.due < todayISO()).length

  const hour = new Date().getHours()
  const hello = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'
  const edit = (tx) => ui.open(<TxForm tx={tx} />, { title: 'Editar lançamento' })

  return (
    <motion.div variants={stagger.container} initial="hidden" animate="show">
      <motion.header variants={stagger.item} className="top">
        <div>
          <p className="muted small">{hello},</p>
          <h1>{firstName(me.display_name)} 👋</h1>
        </div>
        <button className="avatars" onClick={() => go('settings')} aria-label={household.name}>
          {members.map((m) => <Avatar key={m.user_id} name={m.display_name} color={m.color} size={36} />)}
        </button>
      </motion.header>

      <motion.div variants={stagger.item}><MonthPicker month={month} setMonth={setMonth} /></motion.div>

      <motion.section variants={stagger.item} className="hero">
        <div className="hero-glow" />
        <p className="hero-label">Saldo livre previsto do mês</p>
        <Money value={free} className={`hero-value ${free < 0 ? 'neg' : ''}`} />
        {sav.planned !== 0 && <p className="hero-note">🐷 {brl(sav.planned)} separado para as metas{sav.done !== sav.planned ? ` · ${brl(sav.done)} já guardado` : ''}</p>}
        <div className="hero-grid">
          <div>
            <span className="hero-ico in"><ArrowDownLeft size={16} /></span>
            <div>
              <small>Receitas</small>
              <Money value={s.income} className="strong" />
              <small className="muted">recebido {brl(s.received)}</small>
            </div>
          </div>
          <div>
            <span className="hero-ico out"><ArrowUpRight size={16} /></span>
            <div>
              <small>Despesas</small>
              <Money value={s.expense} className="strong" />
              <small className="muted">pago {brl(s.paid)}</small>
            </div>
          </div>
        </div>
        <div className="hero-progress">
          <div className="between small"><span>Contas pagas</span><span>{s.expense > 0 ? Math.round((s.paid / s.expense) * 100) : 0}%</span></div>
          <ProgressBar value={s.paid} max={s.expense} color="linear-gradient(90deg,#a78bfa,#34d399)" />
        </div>
      </motion.section>

      <motion.div variants={stagger.item} className="stat-grid">
        <div className="stat"><small>A receber</small><Money value={s.toReceive} className="pos" />{s.maybe > 0 && <small className="muted">+ {brl(s.maybe)} eventual</small>}</div>
        <div className="stat"><small>A pagar</small><Money value={s.toPay} className="neg" /></div>
        {data.goals.length > 0 && (
          <button className="stat stat-btn" onClick={() => go('goals')}><small>🐷 Guardado nas metas</small><Money value={totalSaved} className="pos" /><small className="muted">ver metas ›</small></button>
        )}
        {overdueCount > 0 && (
          <motion.div className="stat alert" initial={{ scale: 0.9 }} animate={{ scale: [1, 1.03, 1] }} transition={{ repeat: 2, duration: 0.6 }}>
            <TriangleAlert size={18} /> <span><b>{overdueCount}</b> conta{overdueCount > 1 ? 's' : ''} atrasada{overdueCount > 1 ? 's' : ''}</span>
          </motion.div>
        )}
      </motion.div>

      <motion.section variants={stagger.item} className="section">
        <div className="section-head"><h2>Próximos vencimentos</h2><button className="link" onClick={() => go('tx', { filter: 'pending' })}>ver tudo</button></div>
        {upcoming.length === 0 ? (
          <Empty emoji="🎉" title="Tudo pago neste mês!" text="Nenhuma conta pendente." />
        ) : (
          <div className="list">
            {upcoming.slice(0, 6).map((u) => u.type === 'tx'
              ? <TxRow key={u.tx.id} tx={u.tx} onClick={() => edit(u.tx)} showDate />
              : <InvoiceRow key={u.inv.card.id} inv={u.inv} onOpen={() => go('card', { id: u.inv.card.id })} onPay={() => actions.payInvoice(u.inv.card.id, month, true).then(() => ui.toast('Fatura paga 💳'))} />)}
          </div>
        )}
      </motion.section>

      {toReceive.length > 0 && (
        <motion.section variants={stagger.item} className="section">
          <div className="section-head"><h2>A receber</h2><button className="link" onClick={() => go('receivables')}>quem pagou?</button></div>
          <div className="list">{toReceive.map((t) => <TxRow key={t.id} tx={t} onClick={() => edit(t)} showDate />)}</div>
        </motion.section>
      )}

      {invoices.length > 0 && (
        <motion.section variants={stagger.item} className="section">
          <div className="section-head"><h2>Faturas do mês</h2><button className="link" onClick={() => go('cards')}>cartões</button></div>
          <div className="h-scroll">
            {invoices.map((i) => (
              <motion.button whileTap={{ scale: 0.97 }} key={i.card.id} className="credit-card small" style={{ background: i.card.color }} onClick={() => go('card', { id: i.card.id })}>
                <div className="cc-top"><span>{i.card.name}</span>{i.paid ? <span className="pill ok">paga</span> : <span className="pill">vence {fmtDate(i.due)}</span>}</div>
                <div className="cc-value">{brl(i.total)}</div>
                <div className="cc-bottom"><span>{i.items.length} lançamento{i.items.length !== 1 ? 's' : ''}</span></div>
              </motion.button>
            ))}
          </div>
        </motion.section>
      )}

      <motion.section variants={stagger.item} className="section">
        <div className="section-head"><h2>Para onde foi o dinheiro</h2><button className="link" onClick={() => go('reports')}>relatórios</button></div>
        {cats.length === 0 ? (
          <Empty emoji="📊" title="Sem despesas ainda" text="Toque no + para registrar o primeiro gasto." />
        ) : (
          <div className="card donut-card">
            <Donut size={150} stroke={18} data={cats.map((c) => ({ value: c.total, color: catOf(c.category).color, label: c.category }))}
              center={<><small className="muted">Total</small><b>{brl(s.expense)}</b></>} />
            <div className="legend">
              {cats.map((c) => (
                <div key={c.category} className="legend-row">
                  <span className="dot" style={{ background: catOf(c.category).color }} />
                  <span className="grow">{catOf(c.category).emoji} {catShort(c.category)}</span>
                  <b>{s.expense ? Math.round((c.total / s.expense) * 100) : 0}%</b>
                </div>
              ))}
            </div>
          </div>
        )}
      </motion.section>

      {s.expense > 0 && (
        <motion.section variants={stagger.item} className="section">
          <div className="section-head"><h2>Gastos por pessoa</h2></div>
          <div className="card">
            {[...members.map((m) => m.user_id), null].map((id) => {
              const v = persons[id || 'casal'] || 0
              if (!v && id === null) return null
              return (
                <div key={id || 'casal'} className="person-row">
                  <div className="between"><span><span className="dot" style={{ background: personColor(id) }} /> {firstName(personName(id))}</span><b>{brl(v)}</b></div>
                  <ProgressBar value={v} max={s.expense} color={personColor(id)} />
                </div>
              )
            })}
          </div>
        </motion.section>
      )}
    </motion.div>
  )
}

function InvoiceRow({ inv, onOpen, onPay }) {
  const late = inv.due < todayISO()
  const d = daysUntil(inv.due)
  return (
    <motion.div layout className="tx-row" onClick={onOpen} whileTap={{ scale: 0.98 }}>
      <span className="cat-icon" style={{ background: inv.card.color }}><CreditCard size={18} color="#fff" /></span>
      <div className="tx-main">
        <div className="tx-desc">Fatura {inv.card.name}</div>
        <div className="tx-sub">vence {fmtDate(inv.due)} {late ? <span className="tag late">atrasada</span> : d <= 3 ? <span className="tag warn">{d === 0 ? 'hoje' : `em ${d}d`}</span> : null}</div>
      </div>
      <div className="tx-right">
        <span className="tx-amount">{brl(inv.total)}</span>
        <PaidCheck paid={false} overdue={late} onClick={onPay} />
      </div>
    </motion.div>
  )
}
