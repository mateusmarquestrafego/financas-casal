import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Plus, Pencil, ArrowDownToLine, ArrowUpFromLine, Trash2, CalendarClock, Repeat } from 'lucide-react'
import { useApp } from '../lib/store'
import { useUI } from '../components/ui'
import { Empty, ProgressBar, PaidCheck, Money, stagger } from '../components/common'
import { MoneyInput, Field, PersonPicker } from '../components/forms'
import { PageHeader } from './More'
import { goalBalance, savingsOf } from '../lib/finance'
import { brl, fmtDate, monthKey, monthLabel, addMonths, todayISO, firstName } from '../lib/format'

const EMOJIS = ['🎯', '🏖️', '✈️', '🏠', '🚗', '💍', '👶', '🎓', '🛡️', '💻', '🐶', '🎁', '💰', '🏍️', '📱', '🎉']
const COLORS = ['#8b5cf6', '#22c55e', '#0ea5e9', '#f59e0b', '#ec4899', '#ef4444', '#14b8a6', '#6366f1']

function monthsBetween(a, b) {
  const [ya, ma] = a.split('-').map(Number)
  const [yb, mb] = b.split('-').map(Number)
  return (yb - ya) * 12 + (mb - ma)
}

/** Informações calculadas de uma meta. */
function useGoalInfo(goal) {
  const { data } = useApp()
  const balance = goalBalance(data.goal_moves, goal.id)
  const target = Number(goal.target_amount) || 0
  const monthly = Number(goal.monthly_amount) || 0
  const missing = Math.max(0, target - balance)
  const pct = target > 0 ? Math.min(100, Math.round((balance / target) * 100)) : null
  const now = monthKey()
  // no ritmo do depósito mensal, quando chega
  const eta = target > 0 && monthly > 0 && missing > 0 ? addMonths(now, Math.ceil(missing / monthly)) : null
  // para chegar no prazo, quanto guardar por mês
  const left = goal.target_month ? Math.max(1, monthsBetween(now, goal.target_month) + 1) : null
  const needed = target > 0 && left && missing > 0 ? missing / left : null
  const pending = data.goal_moves.find((m) => m.goal_id === goal.id && !m.done && m.month === now)
  return { balance, target, monthly, missing, pct, eta, needed, pending }
}

// =====================================================================
export default function Goals({ go }) {
  const { data, month, members, personName, personColor } = useApp()
  const ui = useUI()
  const [who, setWho] = useState('all')

  const goals = data.goals
    .filter((g) => who === 'all' || (who === 'casal' ? !g.person_id : g.person_id === who))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.created_at?.localeCompare?.(b.created_at) || 0)
  const total = data.goals.reduce((a, g) => a + goalBalance(data.goal_moves, g.id), 0)
  const thisMonth = savingsOf(data, monthKey()).done
  const programmed = data.goals.filter((g) => g.active).reduce((a, g) => a + (Number(g.monthly_amount) || 0), 0)
  const newGoal = () => ui.open(<GoalForm />, { title: 'Nova meta' })

  return (
    <motion.div variants={stagger.container} initial="hidden" animate="show">
      <motion.header variants={stagger.item} className="top">
        <h1>Metas</h1>
        <button className="icon-btn" onClick={newGoal} aria-label="Nova meta"><Plus size={22} /></button>
      </motion.header>

      <motion.section variants={stagger.item} className="hero goals-hero">
        <div className="hero-glow" />
        <p className="hero-label">Total guardado</p>
        <Money value={total} className="hero-value" />
        <div className="hero-grid">
          <div><div><small>Guardado em {monthLabel(monthKey()).split(' ')[0].toLowerCase()}</small><b className="strong">{brl(thisMonth)}</b></div></div>
          <div><div><small>Programado por mês</small><b className="strong">{brl(programmed)}</b></div></div>
        </div>
      </motion.section>

      {data.goals.length > 0 && (
        <motion.div variants={stagger.item} className="chips scroll">
          {[{ id: 'all', name: 'Todas', color: '#a78bfa' }, ...members.map((m) => ({ id: m.user_id, name: firstName(m.display_name), color: m.color })), { id: 'casal', name: 'Casal', color: '#f59e0b' }].map((o) => (
            <button key={o.id} className={`chip ${who === o.id ? 'on' : ''}`} onClick={() => setWho(o.id)}>
              {o.id !== 'all' && <span className="dot" style={{ background: o.color }} />} {o.name}
            </button>
          ))}
        </motion.div>
      )}

      {data.goals.length === 0 ? (
        <Empty emoji="🐷" title="Nenhuma meta ainda"
          text="Crie um cofrinho para cada objetivo (viagem, reserva de emergência, carro novo…), defina quanto guardar por mês e acompanhem juntos."
          action={<button className="btn primary" onClick={newGoal}>Criar primeira meta</button>} />
      ) : (
        <div className="goal-list">
          {goals.map((g) => <GoalCard key={g.id} goal={g} onOpen={() => go('goal', { id: g.id })} />)}
          {goals.length === 0 && <p className="muted small center">Nenhuma meta neste filtro.</p>}
        </div>
      )}
    </motion.div>
  )
}

function GoalCard({ goal, onOpen }) {
  const { personName, personColor, actions } = useApp()
  const ui = useUI()
  const i = useGoalInfo(goal)
  return (
    <motion.div variants={stagger.item} whileTap={{ scale: 0.98 }} className={`goal-card ${goal.active ? '' : 'inactive'}`} onClick={onOpen}>
      <div className="goal-top">
        <span className="goal-emoji" style={{ background: goal.color + '2e' }}>{goal.emoji}</span>
        <div className="grow">
          <b>{goal.name}</b>
          <small className="muted"><span className="dot" style={{ background: personColor(goal.person_id) }} /> {firstName(personName(goal.person_id))}{i.monthly ? ` · ${brl(i.monthly)}/mês` : ''}{!goal.active ? ' · pausada' : ''}</small>
        </div>
        {i.pct !== null && <b className="goal-pct" style={{ color: goal.color }}>{i.pct}%</b>}
      </div>
      <div className="between">
        <span className="goal-balance">{brl(i.balance)}</span>
        {i.target > 0 && <small className="muted">de {brl(i.target)}</small>}
      </div>
      {i.target > 0 && <ProgressBar value={i.balance} max={i.target} color={goal.color} />}
      {i.target > 0 && i.missing === 0 && <small className="pos">Meta atingida! 🎉</small>}
      {i.eta && <small className="muted">No ritmo atual, chega em {monthLabel(i.eta).toLowerCase()}</small>}
      {i.pending && (
        <button className="goal-confirm" onClick={(e) => { e.stopPropagation(); actions.setMoveDone(i.pending, true).then(() => ui.toast('Depósito confirmado 🐷')) }}>
          <span className="goal-confirm-check">✓</span> Confirmar depósito de {brl(i.pending.amount)} deste mês
        </button>
      )}
    </motion.div>
  )
}

// =====================================================================
export function GoalDetail({ params, back }) {
  const { data, personName, personColor, actions } = useApp()
  const ui = useUI()
  const goal = data.goals.find((g) => g.id === params.id)
  if (!goal) return <div><PageHeader title="Meta" back={back} /><Empty emoji="🔍" title="Meta não encontrada" /></div>
  return <GoalDetailInner goal={goal} back={back} />
}

function GoalDetailInner({ goal, back }) {
  const { data, personName, personColor, actions } = useApp()
  const ui = useUI()
  const i = useGoalInfo(goal)
  const moves = useMemo(() => data.goal_moves.filter((m) => m.goal_id === goal.id)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || '')), [data.goal_moves, goal.id])
  const move = (type, m) => ui.open(<MoveForm goal={goal} type={type} move={m} />, { title: m ? 'Editar movimentação' : type === 'in' ? 'Guardar dinheiro' : 'Retirar dinheiro' })

  return (
    <div>
      <PageHeader title={goal.name} back={back}
        action={<button className="icon-btn" onClick={() => ui.open(<GoalForm goal={goal} />, { title: 'Editar meta' })} aria-label="Editar meta"><Pencil size={20} /></button>} />
      <motion.div variants={stagger.container} initial="hidden" animate="show">
        <motion.section variants={stagger.item} className="goal-hero" style={{ '--gc': goal.color }}>
          <span className="goal-emoji big" style={{ background: goal.color + '2e' }}>{goal.emoji}</span>
          <small className="muted">Guardado</small>
          <Money value={i.balance} className="hero-value" />
          {i.target > 0 && (<>
            <ProgressBar value={i.balance} max={i.target} color={goal.color} />
            <div className="between small"><span>{i.pct}% de {brl(i.target)}</span><span className="muted">{i.missing > 0 ? `faltam ${brl(i.missing)}` : 'meta atingida 🎉'}</span></div>
          </>)}
          {goal.purpose && <p className="goal-purpose">“{goal.purpose}”</p>}
        </motion.section>

        <motion.div variants={stagger.item} className="row2 goal-actions">
          <button className="btn success" onClick={() => move('in')}><ArrowDownToLine size={18} /> Guardar</button>
          <button className="btn ghost" onClick={() => move('out')}><ArrowUpFromLine size={18} /> Retirar</button>
        </motion.div>

        <motion.div variants={stagger.item} className="card goal-info">
          <div className="between small"><span className="muted">De quem</span><span><span className="dot" style={{ background: personColor(goal.person_id) }} /> {personName(goal.person_id)}</span></div>
          <div className="between small"><span className="muted"><Repeat size={13} /> Depósito programado</span><span>{i.monthly ? `${brl(i.monthly)} todo dia ${goal.monthly_day || 5}` : 'não'}</span></div>
          {goal.target_month && <div className="between small"><span className="muted"><CalendarClock size={13} /> Prazo</span><span>{monthLabel(goal.target_month)}</span></div>}
          {i.eta && <div className="between small"><span className="muted">No ritmo atual</span><span>chega em {monthLabel(i.eta).toLowerCase()}</span></div>}
          {i.needed && <div className="between small"><span className="muted">Para bater o prazo</span><b>{brl(i.needed)}/mês</b></div>}
        </motion.div>

        <motion.section variants={stagger.item} className="section">
          <div className="section-head"><h2>Movimentações</h2><span className="muted small">{moves.length}</span></div>
          {moves.length === 0 ? (
            <div className="card muted small">Nenhum depósito ainda. Toque em <b>Guardar</b> quando separar dinheiro para esta meta.</div>
          ) : (
            <div className="list">
              {moves.map((m) => (
                <div key={m.id} className="tx-row" onClick={() => move(Number(m.amount) < 0 ? 'out' : 'in', m)}>
                  <span className="cat-icon" style={{ background: (Number(m.amount) < 0 ? '#ef4444' : '#22c55e') + '26', width: 40, height: 40, fontSize: 18 }}>{Number(m.amount) < 0 ? '↗️' : '🐷'}</span>
                  <div className="tx-main">
                    <div className="tx-desc">{Number(m.amount) < 0 ? 'Retirada' : m.auto_month === 'inicial' ? 'Valor inicial' : m.auto_month ? 'Depósito do mês' : 'Depósito'}</div>
                    <div className="tx-sub">
                      <span className="dot" style={{ background: personColor(m.person_id) }} /> {firstName(personName(m.person_id))} · {fmtDate(m.date)}
                      {m.note && <> · {m.note}</>}
                      {!m.done && <span className="tag warn">a confirmar</span>}
                    </div>
                  </div>
                  <div className="tx-right">
                    <span className={`tx-amount ${Number(m.amount) < 0 ? '' : 'pos'}`}>{Number(m.amount) < 0 ? '- ' : '+ '}{brl(Math.abs(m.amount))}</span>
                    <PaidCheck paid={m.done} income onClick={() => actions.setMoveDone(m, !m.done)} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.section>
      </motion.div>
    </div>
  )
}

// =====================================================================
function useSubmitGoal() {
  const ui = useUI()
  const [busy, setBusy] = useState(false)
  const run = async (fn, ok) => {
    if (busy) return
    setBusy(true)
    try { await fn(); ui.close(); if (ok) ui.toast(ok) } catch (e) { ui.toast(e.message || 'Erro ao salvar', 'error'); setBusy(false) }
  }
  return [busy, run]
}

export function GoalForm({ goal }) {
  const { actions, userId } = useApp()
  const ui = useUI()
  const [f, setF] = useState(goal ? { ...goal, target_amount: Number(goal.target_amount) || 0, monthly_amount: Number(goal.monthly_amount) || 0 } : {
    name: '', purpose: '', emoji: '🎯', color: COLORS[0], target_amount: 0, target_month: '', person_id: null,
    monthly_amount: 0, monthly_day: 5, active: true, initial: 0
  })
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))
  const [busy, run] = useSubmitGoal()
  const submit = (e) => {
    e.preventDefault()
    if (!f.name.trim()) return ui.toast('Dê um nome para a meta', 'error')
    run(() => actions.saveGoal(f), goal ? 'Meta atualizada' : 'Meta criada 🎯')
  }
  const remove = async () => {
    const ok = await ui.confirm('Excluir meta?', 'A meta e todo o histórico de depósitos dela serão apagados.', [
      { label: 'Cancelar', value: false }, { label: 'Excluir', value: true, danger: true }])
    if (ok) {
      await actions.deleteGoal(goal)
      ui.closeAll()
      ui.toast('Meta excluída')
      history.back()
    }
  }
  return (
    <form onSubmit={submit} className="form">
      <div className="chips wrap emoji-pick">
        {EMOJIS.map((em) => <button type="button" key={em} className={`chip ${f.emoji === em ? 'on' : ''}`} onClick={() => set('emoji')(em)}>{em}</button>)}
      </div>
      <Field label="Nome da meta"><input className="input" placeholder="Ex.: Viagem para a praia, Reserva de emergência" value={f.name} onChange={(e) => set('name')(e.target.value)} /></Field>
      <Field label="Propósito / ideia (opcional)">
        <textarea className="input" rows={2} placeholder="Ex.: Juntar para a viagem de aniversário de namoro" value={f.purpose || ''} onChange={(e) => set('purpose')(e.target.value)} />
      </Field>
      <Field label="De quem é a meta"><PersonPicker value={f.person_id} onChange={set('person_id')} /></Field>
      <Field label="Quanto quer juntar (opcional)"><MoneyInput value={f.target_amount} onChange={set('target_amount')} /></Field>
      <Field label="Até quando (opcional)"><input className="input" type="month" value={f.target_month || ''} onChange={(e) => set('target_month')(e.target.value)} /></Field>
      <div className="row2">
        <Field label="Guardar todo mês" hint="Aparece todo mês para confirmar"><MoneyInput value={f.monthly_amount} onChange={set('monthly_amount')} /></Field>
        <Field label="No dia">
          <select className="input" value={f.monthly_day || 5} onChange={(e) => set('monthly_day')(Number(e.target.value))}>{Array.from({ length: 31 }, (_, i) => <option key={i + 1}>{i + 1}</option>)}</select>
        </Field>
      </div>
      {!goal && <Field label="Já tem algo guardado para ela? (opcional)"><MoneyInput value={f.initial} onChange={set('initial')} /></Field>}
      <div className="chips color-pick">
        {COLORS.map((c) => <button type="button" key={c} className={`color-dot ${f.color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => set('color')(c)} aria-label={'Cor ' + c} />)}
      </div>
      {goal && <label className="switch-row"><span>Ativa</span><input type="checkbox" className="switch" checked={f.active} onChange={(e) => set('active')(e.target.checked)} /></label>}
      <div className="form-actions">
        {goal && <button type="button" className="btn danger icon" onClick={remove} aria-label="Excluir"><Trash2 size={18} /></button>}
        <button className="btn primary grow" disabled={busy}>{busy ? 'Salvando…' : goal ? 'Salvar' : 'Criar meta'}</button>
      </div>
    </form>
  )
}

export function MoveForm({ goal, type: initialType = 'in', move }) {
  const { actions, userId } = useApp()
  const ui = useUI()
  const [f, setF] = useState(move ? {
    type: Number(move.amount) < 0 ? 'out' : 'in', amount: Math.abs(Number(move.amount)), date: move.date, person_id: move.person_id, note: move.note || '', done: move.done
  } : { type: initialType, amount: 0, date: todayISO(), person_id: userId, note: '', done: true })
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))
  const [busy, run] = useSubmitGoal()
  const submit = (e) => {
    e.preventDefault()
    if (!(f.amount > 0)) return ui.toast('Informe o valor', 'error')
    run(() => actions.saveMove({ ...f, goal_id: goal.id }, move), move ? 'Atualizado' : f.type === 'in' ? 'Guardado 🐷' : 'Retirada registrada')
  }
  const remove = async () => {
    const ok = await ui.confirm('Excluir movimentação?', null, [{ label: 'Cancelar', value: false }, { label: 'Excluir', value: true, danger: true }])
    if (ok) run(() => actions.deleteMove(move), 'Excluído')
  }
  return (
    <form onSubmit={submit} className="form">
      <div className="seg-wrap">
        <div className="chips">
          <button type="button" className={`chip ${f.type === 'in' ? 'on' : ''}`} onClick={() => set('type')('in')}>🐷 Guardar</button>
          <button type="button" className={`chip ${f.type === 'out' ? 'on' : ''}`} onClick={() => set('type')('out')}>↗️ Retirar</button>
        </div>
      </div>
      <MoneyInput big value={f.amount} onChange={set('amount')} autoFocus={!move} />
      <Field label="Quem"><PersonPicker value={f.person_id} onChange={set('person_id')} /></Field>
      <Field label="Data"><input className="input" type="date" value={f.date} onChange={(e) => set('date')(e.target.value)} required /></Field>
      <Field label="Observação (opcional)"><input className="input" placeholder="Ex.: 13º, sobra do mês" value={f.note} onChange={(e) => set('note')(e.target.value)} /></Field>
      <label className="switch-row"><span>{f.type === 'in' ? 'Já separei o dinheiro' : 'Já retirei'}</span><input type="checkbox" className="switch" checked={f.done} onChange={(e) => set('done')(e.target.checked)} /></label>
      <div className="form-actions">
        {move && <button type="button" className="btn danger icon" onClick={remove} aria-label="Excluir"><Trash2 size={18} /></button>}
        <button className={`btn ${f.type === 'in' ? 'success' : 'primary'} grow`} disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </form>
  )
}
