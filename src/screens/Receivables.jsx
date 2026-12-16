import { useMemo } from 'react'
import { motion } from 'framer-motion'
import { Plus, MessageCircle } from 'lucide-react'
import { useApp } from '../lib/store'
import { useUI } from '../components/ui'
import { MonthPicker, TxRow, Empty, ProgressBar, stagger } from '../components/common'
import { TxForm, RecurringForm } from '../components/forms'
import { PageHeader } from './More'
import { brl, fmtDate, monthLabel, todayISO } from '../lib/format'

// Recebimentos do mês: quem já pagou e quem ainda falta (salários, clientes PJ, extras)
export default function Receivables({ back }) {
  const { data, month, setMonth } = useApp()
  const ui = useUI()

  const incomes = useMemo(
    () => data.transactions.filter((t) => t.kind === 'income' && t.month === month).sort((a, b) => a.date.localeCompare(b.date)),
    [data.transactions, month]
  )
  // eventuais pendentes ficam à parte e não entram nas somas
  const maybe = incomes.filter((t) => !t.paid && t.eventual)
  const pending = incomes.filter((t) => !t.paid && !t.eventual)
  const received = incomes.filter((t) => t.paid)
  const expected = [...pending, ...received]
  const total = expected.reduce((s, t) => s + Number(t.amount), 0)
  const got = received.reduce((s, t) => s + Number(t.amount), 0)
  const maybeTotal = maybe.reduce((s, t) => s + Number(t.amount), 0)
  const late = pending.filter((t) => t.date < todayISO())

  const edit = (tx) => ui.open(<TxForm tx={tx} />, { title: 'Editar recebimento' })
  const newClient = () => ui.open(<RecurringForm defaultKind="income" />, { title: 'Novo cliente / receita fixa' })

  const cobrar = (t) => {
    const msg = `Olá! Tudo bem? Passando para lembrar do pagamento referente a *${t.description}* (${monthLabel(t.month).toLowerCase()}), no valor de *${brl(t.amount)}*, com vencimento em ${fmtDate(t.date)}. Qualquer dúvida, estou à disposição. Obrigado!`
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank')
  }

  return (
    <div>
      <PageHeader title="Recebimentos" back={back}
        action={<button className="icon-btn" onClick={newClient} aria-label="Cadastrar cliente"><Plus size={22} /></button>} />
      <MonthPicker month={month} setMonth={setMonth} />

      <motion.div variants={stagger.container} initial="hidden" animate="show">
        <motion.div variants={stagger.item} className="recv-summary">
          <div className="recv-top">
            <div>
              <small className="muted">Recebido</small>
              <b className="pos">{brl(got)}</b>
            </div>
            <div className="right">
              <small className="muted">Falta receber</small>
              <b className={pending.length ? 'warn-text' : ''}>{brl(total - got)}</b>
            </div>
          </div>
          <ProgressBar value={got} max={total} color="#22c55e" />
          <small className="muted">
            {expected.length === 0 ? 'Nada garantido previsto para este mês'
              : `${received.length} de ${expected.length} pago${expected.length > 1 ? 's' : ''}${late.length ? ` · ${late.length} atrasado${late.length > 1 ? 's' : ''}` : ''}`}
          </small>
          {maybe.length > 0 && <small className="muted">+ {brl(maybeTotal)} em eventuais (não somados)</small>}
        </motion.div>

        {incomes.length === 0 ? (
          <Empty emoji="💼" title="Nenhum recebimento previsto"
            text="Cadastre cada cliente (ou salário) como receita fixa. Todo mês ele aparece aqui para você marcar se pagou ou não."
            action={<button className="btn primary" onClick={newClient}>Cadastrar cliente</button>} />
        ) : (
          <>
            <motion.section variants={stagger.item} className="section">
              <div className="section-head"><h2>Falta receber</h2><span className="muted small">{pending.length}</span></div>
              {pending.length === 0 ? (
                <div className="hint-box ok">{expected.length ? 'Todo mundo pagou este mês 🎉' : 'Nenhum recebimento garantido neste mês.'}</div>
              ) : (
                <div className="list">
                  {pending.map((t) => (
                    <div key={t.id} className="recv-item">
                      <TxRow tx={t} onClick={() => edit(t)} showDate />
                      <button className="recv-cobrar" onClick={() => cobrar(t)}><MessageCircle size={14} /> Cobrar no WhatsApp</button>
                    </div>
                  ))}
                </div>
              )}
              <p className="muted small recv-tip">Toque no ✓ quando o dinheiro cair. Toque no nome do cliente para editar valor, data, excluir ou tornar fixo (repetir todo mês).</p>
            </motion.section>

            {maybe.length > 0 && (
              <motion.section variants={stagger.item} className="section">
                <div className="section-head"><h2>Eventuais</h2><span className="muted small">não somam até chegar</span></div>
                <div className="list">
                  {maybe.map((t) => (
                    <div key={t.id} className="recv-item">
                      <TxRow tx={t} onClick={() => edit(t)} showDate />
                      <button className="recv-cobrar" onClick={() => cobrar(t)}><MessageCircle size={14} /> Cobrar no WhatsApp</button>
                    </div>
                  ))}
                </div>
              </motion.section>
            )}

            {received.length > 0 && (
              <motion.section variants={stagger.item} className="section">
                <div className="section-head"><h2>Já recebido</h2><span className="muted small">{received.length}</span></div>
                <div className="list">{received.map((t) => <TxRow key={t.id} tx={t} onClick={() => edit(t)} showDate />)}</div>
              </motion.section>
            )}
          </>
        )}
      </motion.div>
    </div>
  )
}
