import { useState } from 'react'
import { motion } from 'framer-motion'
import { Trash2 } from 'lucide-react'
import { useApp } from '../lib/store'
import { useUI } from './ui'
import { EXPENSE_CATS, INCOME_CATS, CARD_COLORS, catOf } from '../lib/categories'
import { brl, todayISO, monthKey, monthLabel, addMonths, firstName } from '../lib/format'
import { invoiceMonth, splitInstallments } from '../lib/finance'
import { Segmented } from './common'

// ---------- campos ----------
export function MoneyInput({ value, onChange, autoFocus, big }) {
  const cents = Math.round((Number(value) || 0) * 100)
  const display = (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })
  return (
    <div className={`money-input ${big ? 'big' : ''}`}>
      <span>R$</span>
      <input
        inputMode="numeric"
        autoFocus={autoFocus}
        value={display}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').slice(0, 11)
          onChange(Number(digits || '0') / 100)
        }}
      />
    </div>
  )
}

export function Field({ label, children, hint }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

export function CategoryPicker({ kind, value, onChange }) {
  const list = kind === 'income' ? INCOME_CATS : EXPENSE_CATS
  return (
    <div className="chips wrap">
      {list.map((c) => (
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          key={c.id}
          className={`chip ${value === c.id ? 'on' : ''}`}
          style={value === c.id ? { borderColor: c.color, background: c.color + '2e' } : undefined}
          onClick={() => onChange(c.id)}
        >
          <span>{c.emoji}</span> {c.short || c.label}
        </motion.button>
      ))}
    </div>
  )
}

export function PersonPicker({ value, onChange, allowCouple = true }) {
  const { members } = useApp()
  const opts = [...members.map((m) => ({ id: m.user_id, name: firstName(m.display_name), color: m.color })),
    ...(allowCouple ? [{ id: null, name: 'Casal', color: '#f59e0b' }] : [])]
  return (
    <div className="chips">
      {opts.map((o) => (
        <motion.button
          type="button" whileTap={{ scale: 0.92 }} key={o.id || 'casal'}
          className={`chip ${value === o.id ? 'on' : ''}`}
          style={value === o.id ? { borderColor: o.color, background: o.color + '2e' } : undefined}
          onClick={() => onChange(o.id)}
        >
          <span className="dot" style={{ background: o.color }} /> {o.name}
        </motion.button>
      ))}
    </div>
  )
}

function useSubmit() {
  const ui = useUI()
  const [busy, setBusy] = useState(false)
  const run = async (fn, okMsg) => {
    if (busy) return
    setBusy(true)
    try {
      await fn()
      // continua "ocupado" enquanto a janela fecha, evitando salvar duas vezes
      ui.close()
      if (okMsg) ui.toast(okMsg)
    } catch (e) {
      ui.toast(e.message || 'Erro ao salvar', 'error')
      setBusy(false)
    }
  }
  return [busy, run]
}

// =====================================================================
// Lançamento (despesa/receita)
// =====================================================================
export function TxForm({ tx, defaultKind = 'expense' }) {
  const { actions, userId, data, cardsById, month } = useApp()
  const ui = useUI()
  const editing = !!tx
  const defDate = !editing && month !== monthKey() ? `${month}-01` : todayISO()
  const [f, setF] = useState(() => tx
    ? { ...tx, amount: Number(tx.amount), installments: 1, repeat: false }
    : { kind: defaultKind, amount: 0, description: '', category: defaultKind === 'income' ? 'salario' : 'mercado',
        date: defDate, person_id: userId, card_id: null, installments: 1, paid: defaultKind === 'expense', repeat: false })
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))
  const [busy, run] = useSubmit()

  const card = f.card_id && cardsById[f.card_id]
  const n = Math.max(1, parseInt(f.installments) || 1)
  const parts = n > 1 ? splitInstallments(f.amount || 0, n) : null
  const isInstallmentPart = editing && (tx.group_id || tx.loan_id)

  const submit = (e) => {
    e.preventDefault()
    if (!(f.amount > 0)) return ui.toast('Informe o valor', 'error')
    const desc = f.description.trim() || catOf(f.category).label
    const payload = { ...f, description: desc }
    run(() => (editing ? actions.updateTransaction(tx, payload) : actions.addTransaction(payload)),
      editing ? 'Lançamento atualizado' : f.kind === 'income' ? 'Receita registrada 💰' : 'Despesa registrada ✅')
  }

  const remove = async () => {
    const opts = [{ label: 'Cancelar', value: null }]
    if (tx.group_id) opts.push({ label: 'Só esta parcela', value: 'one' }, { label: 'Todas as parcelas', value: 'group', danger: true })
    else if (tx.recurring_id) opts.push({ label: 'Só este mês', value: 'one' }, { label: 'Este e os próximos', value: 'recurring', danger: true })
    else opts.push({ label: 'Excluir', value: 'one', danger: true })
    const scope = await ui.confirm('Excluir lançamento?', tx.description, opts)
    if (!scope) return
    run(() => actions.deleteTransaction(tx, scope), 'Excluído')
  }

  return (
    <form onSubmit={submit} className="form">
      {!editing && (
        <Segmented
          layoutId="kindseg"
          value={f.kind}
          onChange={(k) => setF((s) => ({ ...s, kind: k, category: k === 'income' ? 'salario' : 'mercado', card_id: null, paid: k === 'expense' }))}
          options={[{ value: 'expense', label: '💸 Despesa' }, { value: 'income', label: '💰 Receita' }]}
        />
      )}
      <MoneyInput big value={f.amount} onChange={set('amount')} autoFocus={!editing} />
      {parts && <p className="center muted small">{n}x de {brl(parts[parts.length - 1])}{parts[0] !== parts[parts.length - 1] ? ` (1ª ${brl(parts[0])})` : ''}</p>}

      <Field label="Descrição">
        <input className="input" placeholder={f.kind === 'income' ? 'Ex.: Salário' : 'Ex.: Conta de luz, Mercado...'} value={f.description} onChange={(e) => set('description')(e.target.value)} />
      </Field>

      <Field label="Categoria"><CategoryPicker kind={f.kind} value={f.category} onChange={set('category')} /></Field>
      <Field label={f.kind === 'income' ? 'De quem é a receita' : 'De quem é o gasto'}><PersonPicker value={f.person_id} onChange={set('person_id')} /></Field>

      {f.kind === 'expense' && !isInstallmentPart && !f.recurring_id && (
        <Field label="Forma de pagamento">
          <div className="chips">
            <button type="button" className={`chip ${!f.card_id ? 'on' : ''}`} onClick={() => setF((s) => ({ ...s, card_id: null }))}>💵 Pix / Débito / Boleto</button>
            {data.cards.map((c) => (
              <button type="button" key={c.id} className={`chip ${f.card_id === c.id ? 'on' : ''}`} onClick={() => setF((s) => ({ ...s, card_id: c.id, paid: false }))}>
                💳 {c.name}
              </button>
            ))}
          </div>
          {!data.cards.length && <span className="field-hint">Cadastre seus cartões em Mais → Cartões para lançar compras no crédito.</span>}
        </Field>
      )}

      <div className="row2">
        <Field label={card ? 'Data da compra' : f.kind === 'income' ? 'Data do recebimento' : 'Vencimento / data'}>
          <input className="input" type="date" value={f.date} onChange={(e) => set('date')(e.target.value)} required />
        </Field>
        {!editing && f.kind === 'expense' && (
          <Field label="Parcelas">
            <select className="input" value={f.installments} onChange={(e) => setF((s) => ({ ...s, installments: e.target.value, repeat: false }))}>
              {Array.from({ length: 48 }, (_, i) => i + 1).map((i) => <option key={i} value={i}>{i === 1 ? 'À vista' : `${i}x`}</option>)}
            </select>
          </Field>
        )}
      </div>

      {card && f.date && <p className="hint-box">📅 Vai para a fatura de <b>{monthLabel(invoiceMonth(f.date, card))}</b>{n > 1 ? ` até ${monthLabel(addMonths(invoiceMonth(f.date, card), n - 1))}` : ''}.</p>}

      {!card && (
        <label className="switch-row">
          <span>{f.kind === 'income' ? 'Já recebido' : 'Já pago'}</span>
          <input type="checkbox" className="switch" checked={!!f.paid} onChange={(e) => set('paid')(e.target.checked)} />
        </label>
      )}
      {f.kind === 'income' && (
        <label className="switch-row">
          <span>Eventual <small className="muted">(pode não vir; só soma depois de recebido)</small></span>
          <input type="checkbox" className="switch" checked={!!f.eventual} onChange={(e) => set('eventual')(e.target.checked)} />
        </label>
      )}
      {((!editing && n === 1) || (editing && !tx.recurring_id && !tx.group_id && !tx.loan_id)) && (
        <label className="switch-row">
          <span>Repetir todo mês <small className="muted">(conta fixa / salário)</small></span>
          <input type="checkbox" className="switch" checked={f.repeat} onChange={(e) => set('repeat')(e.target.checked)} />
        </label>
      )}

      <div className="form-actions">
        {editing && <button type="button" className="btn danger icon" onClick={remove} aria-label="Excluir"><Trash2 size={18} /></button>}
        <motion.button whileTap={{ scale: 0.96 }} className={`btn ${f.kind === 'income' ? 'success' : 'primary'} grow`} disabled={busy}>
          {busy ? 'Salvando…' : editing ? 'Salvar alterações' : f.kind === 'income' ? 'Adicionar receita' : 'Adicionar despesa'}
        </motion.button>
      </div>
    </form>
  )
}

// =====================================================================
// Cartão
// =====================================================================
export function CardForm({ card }) {
  const { actions, userId } = useApp()
  const ui = useUI()
  const [f, setF] = useState(card ? { ...card } : { name: '', owner_id: userId, closing_day: 1, due_day: 10, credit_limit: 0, color: CARD_COLORS[0] })
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))
  const [busy, run] = useSubmit()
  const submit = (e) => {
    e.preventDefault()
    if (!f.name.trim()) return ui.toast('Dê um nome ao cartão', 'error')
    run(() => actions.saveCard(f), card ? 'Cartão atualizado' : 'Cartão adicionado 💳')
  }
  const remove = async () => {
    const ok = await ui.confirm('Excluir cartão?', 'Todas as compras lançadas neste cartão também serão excluídas.')
    if (ok) run(() => actions.deleteCard(card), 'Cartão excluído')
  }
  const days = Array.from({ length: 31 }, (_, i) => i + 1)
  return (
    <form onSubmit={submit} className="form">
      <motion.div className="credit-card preview" style={{ background: f.color }} layout>
        <div className="cc-top"><span>{f.name || 'Nome do cartão'}</span><span>💳</span></div>
        <div className="cc-num">•••• •••• •••• ••••</div>
        <div className="cc-bottom"><span>Fecha dia {f.closing_day}</span><span>Vence dia {f.due_day}</span></div>
      </motion.div>
      <Field label="Nome do cartão"><input className="input" placeholder="Ex.: Nubank, Inter, Itaú..." value={f.name} onChange={(e) => set('name')(e.target.value)} /></Field>
      <Field label="Titular"><PersonPicker value={f.owner_id} onChange={set('owner_id')} allowCouple={false} /></Field>
      <div className="row2">
        <Field label="Dia do fechamento"><select className="input" value={f.closing_day} onChange={(e) => set('closing_day')(Number(e.target.value))}>{days.map((d) => <option key={d}>{d}</option>)}</select></Field>
        <Field label="Dia do vencimento"><select className="input" value={f.due_day} onChange={(e) => set('due_day')(Number(e.target.value))}>{days.map((d) => <option key={d}>{d}</option>)}</select></Field>
      </div>
      <Field label="Limite (opcional)"><MoneyInput value={f.credit_limit} onChange={set('credit_limit')} /></Field>
      <Field label="Cor">
        <div className="chips">
          {CARD_COLORS.map((c) => <button type="button" key={c} className={`color-dot ${f.color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => set('color')(c)} aria-label="cor" />)}
        </div>
      </Field>
      <div className="form-actions">
        {card && <button type="button" className="btn danger icon" onClick={remove}><Trash2 size={18} /></button>}
        <button className="btn primary grow" disabled={busy}>{busy ? 'Salvando…' : 'Salvar cartão'}</button>
      </div>
    </form>
  )
}

// =====================================================================
// Conta fixa / receita recorrente
// =====================================================================
export function RecurringForm({ rec, defaultKind = 'expense' }) {
  const { actions, userId, data } = useApp()
  const ui = useUI()
  const [f, setF] = useState(rec ? { ...rec, amount: Number(rec.amount) } : {
    kind: defaultKind, description: '', amount: 0, category: defaultKind === 'income' ? 'salario' : 'moradia',
    day: 10, person_id: defaultKind === 'income' ? userId : null, card_id: null, start_month: monthKey(), end_month: '', active: true
  })
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))
  const [busy, run] = useSubmit()
  const submit = (e) => {
    e.preventDefault()
    if (!(f.amount > 0)) return ui.toast('Informe o valor', 'error')
    run(() => actions.saveRecurring({ ...f, description: f.description.trim() || catOf(f.category).label }), rec ? 'Atualizado' : 'Recorrência criada 🔁')
  }
  const remove = async () => {
    const choice = await ui.confirm('Excluir recorrência?', 'Escolha o que fazer com os lançamentos que ela já gerou.', [
      { label: 'Cancelar', value: null },
      { label: 'Manter os já pagos', value: 'keep' },
      { label: 'Apagar todos', value: 'all', danger: true }
    ])
    if (choice) run(() => actions.deleteRecurring(rec, undefined, { all: choice === 'all' }), 'Excluída')
  }
  return (
    <form onSubmit={submit} className="form">
      {!rec && (
        <Segmented layoutId="reckind" value={f.kind}
          onChange={(k) => setF((s) => ({ ...s, kind: k, category: k === 'income' ? 'salario' : 'moradia', card_id: null }))}
          options={[{ value: 'expense', label: '🧾 Conta fixa' }, { value: 'income', label: '💼 Receita fixa' }]} />
      )}
      <MoneyInput big value={f.amount} onChange={set('amount')} />
      <Field label="Descrição"><input className="input" placeholder={f.kind === 'income' ? 'Ex.: Salário' : 'Ex.: Aluguel, Energia, Internet'} value={f.description} onChange={(e) => set('description')(e.target.value)} /></Field>
      <Field label="Categoria"><CategoryPicker kind={f.kind} value={f.category} onChange={set('category')} /></Field>
      <Field label="De quem"><PersonPicker value={f.person_id} onChange={set('person_id')} /></Field>
      {f.kind === 'expense' && data.cards.length > 0 && (
        <Field label="Cobrado em">
          <div className="chips">
            <button type="button" className={`chip ${!f.card_id ? 'on' : ''}`} onClick={() => set('card_id')(null)}>💵 Boleto / Débito</button>
            {data.cards.map((c) => <button type="button" key={c.id} className={`chip ${f.card_id === c.id ? 'on' : ''}`} onClick={() => set('card_id')(c.id)}>💳 {c.name}</button>)}
          </div>
        </Field>
      )}
      <div className="row2">
        <Field label={f.kind === 'income' ? 'Dia que recebe' : 'Dia do vencimento'}>
          <select className="input" value={f.day} onChange={(e) => set('day')(Number(e.target.value))}>{Array.from({ length: 31 }, (_, i) => <option key={i + 1}>{i + 1}</option>)}</select>
        </Field>
        <Field label="Começa em"><input className="input" type="month" value={f.start_month} onChange={(e) => set('start_month')(e.target.value)} required /></Field>
      </div>
      <Field label="Termina em (opcional)" hint="Deixe vazio se não tiver data para acabar.">
        <input className="input" type="month" value={f.end_month || ''} onChange={(e) => set('end_month')(e.target.value)} />
      </Field>
      {f.kind === 'income' && (
        <label className="switch-row">
          <span>Eventual <small className="muted">(pode não vir; só soma depois de recebido)</small></span>
          <input type="checkbox" className="switch" checked={!!f.eventual} onChange={(e) => set('eventual')(e.target.checked)} />
        </label>
      )}
      {rec && (
        <label className="switch-row"><span>Ativa</span><input type="checkbox" className="switch" checked={f.active} onChange={(e) => set('active')(e.target.checked)} /></label>
      )}
      <div className="form-actions">
        {rec && <button type="button" className="btn danger icon" onClick={remove}><Trash2 size={18} /></button>}
        <button className="btn primary grow" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </form>
  )
}

// =====================================================================
// Empréstimo / financiamento
// =====================================================================
export function LoanForm({ loan }) {
  const { actions, userId } = useApp()
  const ui = useUI()
  const [f, setF] = useState(loan ? { ...loan } : {
    kind: 'financiamento', description: '', lender: '', installment_amount: 0, installments: 48,
    paid_before: 0, first_month: monthKey(), due_day: 10, person_id: userId
  })
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))
  const [busy, run] = useSubmit()
  const remaining = Math.max(0, Number(f.installments) - Number(f.paid_before || 0))
  const submit = (e) => {
    e.preventDefault()
    if (!loan && !(f.installment_amount > 0)) return ui.toast('Informe o valor da parcela', 'error')
    if (!f.description.trim()) return ui.toast('Dê um nome (ex.: Prestação do carro)', 'error')
    run(() => actions.saveLoan(f), loan ? 'Atualizado' : 'Cadastrado 🏦')
  }
  const remove = async () => {
    const ok = await ui.confirm('Excluir?', 'Todas as parcelas lançadas (pagas e pendentes) serão excluídas.')
    if (ok) run(() => actions.deleteLoan(loan), 'Excluído')
  }
  return (
    <form onSubmit={submit} className="form">
      {!loan && (
        <Segmented layoutId="loankind" value={f.kind} onChange={set('kind')}
          options={[{ value: 'financiamento', label: '🚙 Financiamento' }, { value: 'emprestimo', label: '🏦 Empréstimo' }]} />
      )}
      <Field label="Nome"><input className="input" placeholder="Ex.: Prestação do carro" value={f.description} onChange={(e) => set('description')(e.target.value)} /></Field>
      <Field label="Banco / credor (opcional)"><input className="input" placeholder="Ex.: Banco do Brasil" value={f.lender || ''} onChange={(e) => set('lender')(e.target.value)} /></Field>
      <Field label="De quem"><PersonPicker value={f.person_id} onChange={set('person_id')} /></Field>
      {!loan && (
        <>
          <Field label="Valor da parcela"><MoneyInput value={f.installment_amount} onChange={set('installment_amount')} /></Field>
          <div className="row2">
            <Field label="Total de parcelas"><input className="input" type="number" min="1" max="480" value={f.installments} onChange={(e) => set('installments')(e.target.value)} /></Field>
            <Field label="Já pagas"><input className="input" type="number" min="0" max={f.installments} value={f.paid_before} onChange={(e) => set('paid_before')(e.target.value)} /></Field>
          </div>
          <div className="row2">
            <Field label="Próxima parcela em"><input className="input" type="month" value={f.first_month} onChange={(e) => set('first_month')(e.target.value)} required /></Field>
            <Field label="Dia do vencimento"><select className="input" value={f.due_day} onChange={(e) => set('due_day')(Number(e.target.value))}>{Array.from({ length: 31 }, (_, i) => <option key={i + 1}>{i + 1}</option>)}</select></Field>
          </div>
          <p className="hint-box">Serão criadas <b>{remaining}</b> parcelas de {brl(f.installment_amount)} — total restante <b>{brl(remaining * f.installment_amount)}</b>, terminando em {monthLabel(addMonths(f.first_month || monthKey(), Math.max(0, remaining - 1)))}.</p>
        </>
      )}
      <div className="form-actions">
        {loan && <button type="button" className="btn danger icon" onClick={remove}><Trash2 size={18} /></button>}
        <button className="btn primary grow" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </form>
  )
}

// =====================================================================
// Orçamentos
// =====================================================================
export function BudgetForm() {
  const { actions, data } = useApp()
  const [map, setMap] = useState(() => Object.fromEntries(data.budgets.map((b) => [b.category, Number(b.amount)])))
  const [busy, run] = useSubmit()
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); run(() => actions.saveBudgets(map), 'Orçamentos salvos 🎯') }}>
      <p className="muted small">Defina um limite mensal por categoria. Deixe R$ 0,00 para não acompanhar.</p>
      {EXPENSE_CATS.map((c) => (
        <div key={c.id} className="budget-row">
          <span className="budget-cat">{c.emoji} {c.short || c.label}</span>
          <MoneyInput value={map[c.id] || 0} onChange={(v) => setMap((m) => ({ ...m, [c.id]: v }))} />
        </div>
      ))}
      <div className="form-actions sticky"><button className="btn primary grow" disabled={busy}>{busy ? 'Salvando…' : 'Salvar orçamentos'}</button></div>
    </form>
  )
}
