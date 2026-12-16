import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronRight, CreditCard, Repeat, Landmark, Target, Users, Smartphone, LogOut, Wallet, Plus, Copy, Share2, Pencil, ChevronLeft, Cloud } from 'lucide-react'
import { useApp } from '../lib/store'
import { useUI } from '../components/ui'
import { backend, switchToCloud, isCloudConfigured } from '../lib/backend'
import { Avatar, MonthPicker, TxRow, Empty, ProgressBar, Segmented, stagger, CatIcon } from '../components/common'
import { CardForm, RecurringForm, LoanForm, BudgetForm, TxForm, Field } from '../components/forms'
import { invoicesFor, cardUsed } from '../lib/finance'
import { brl, fmtDate, firstName, monthLabel, todayISO } from '../lib/format'
import { catShort } from '../lib/categories'

export function PageHeader({ title, back, action }) {
  return (
    <header className="top page-head">
      <button className="icon-btn" onClick={back} aria-label="Voltar"><ChevronLeft size={22} /></button>
      <h1>{title}</h1>
      <div className="head-action">{action}</div>
    </header>
  )
}

// =====================================================================
export function More({ go }) {
  const { household, members, data, mode } = useApp()
  const ui = useUI()
  const items = [
    { id: 'cards', icon: CreditCard, color: '#8b5cf6', title: 'Cartões de crédito', sub: `${data.cards.length} cartão(ões) · faturas e limites` },
    { id: 'receivables', icon: Wallet, color: '#22c55e', title: 'Recebimentos e clientes', sub: 'Quem já pagou e quem falta este mês' },
    { id: 'recurring', icon: Repeat, color: '#f59e0b', title: 'Contas fixas e salários', sub: 'Aluguel, luz, internet, salário…' },
    { id: 'loans', icon: Landmark, color: '#ef4444', title: 'Empréstimos e financiamentos', sub: 'Prestação do carro, consignado…' },
    { id: 'budgets', icon: Target, color: '#22c55e', title: 'Orçamentos', sub: 'Limite de gastos por categoria' },
    { id: 'settings', icon: Users, color: '#38bdf8', title: household.name, sub: `${members.length} pessoa(s) · convidar e perfil` },
    { id: 'install', icon: Smartphone, color: '#ec4899', title: 'Instalar no celular', sub: 'Ícone na tela inicial, como um app' }
  ]
  return (
    <motion.div variants={stagger.container} initial="hidden" animate="show">
      <motion.header variants={stagger.item} className="top"><h1>Mais</h1></motion.header>
      {mode === 'local' && (
        <motion.div variants={stagger.item} className="hint-box warn">
          Você está no <b>modo demonstração</b>: os dados ficam só neste aparelho.
          {isCloudConfigured && <button className="link" onClick={switchToCloud}> Usar conta online</button>}
        </motion.div>
      )}
      <div className="menu">
        {items.map((it) => (
          <motion.button variants={stagger.item} whileTap={{ scale: 0.98 }} key={it.id} className="menu-item"
            onClick={() => (it.id === 'budgets' ? ui.open(<BudgetForm />, { title: 'Orçamento mensal' }) : it.id === 'install' ? ui.open(<InstallHelp />, { title: 'Instalar o app' }) : go(it.id))}>
            <span className="menu-ico" style={{ background: it.color + '26', color: it.color }}><it.icon size={20} /></span>
            <span className="grow"><b>{it.title}</b><small className="muted">{it.sub}</small></span>
            <ChevronRight size={18} className="muted" />
          </motion.button>
        ))}
        <motion.button variants={stagger.item} whileTap={{ scale: 0.98 }} className="menu-item"
          onClick={async () => { if (await ui.confirm('Sair da conta?', null, [{ label: 'Cancelar', value: false }, { label: 'Sair', value: true, danger: true }])) backend.signOut() }}>
          <span className="menu-ico" style={{ background: '#94a3b826', color: '#94a3b8' }}><LogOut size={20} /></span>
          <span className="grow"><b>Sair</b></span>
        </motion.button>
      </div>
      <p className="center muted small" style={{ marginTop: 24 }}>Finanças do Casal · feito com 💜</p>
    </motion.div>
  )
}

// =====================================================================
export function InstallHelp() {
  const [prompt, setPrompt] = useState(window.__installPrompt || null)
  useEffect(() => {
    const f = (e) => { e.preventDefault(); window.__installPrompt = e; setPrompt(e) }
    window.addEventListener('beforeinstallprompt', f)
    return () => window.removeEventListener('beforeinstallprompt', f)
  }, [])
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone
  if (standalone) return <div className="form"><Empty emoji="✅" title="O app já está instalado!" /></div>
  return (
    <div className="form">
      {prompt && <button className="btn primary" onClick={async () => { prompt.prompt(); await prompt.userChoice; setPrompt(null) }}>📲 Instalar agora</button>}
      <div className={`install-box ${ios ? 'first' : ''}`}>
        <h4> iPhone (Safari)</h4>
        <ol>
          <li>Abra este site no <b>Safari</b>.</li>
          <li>Toque em <b>Compartilhar</b> (quadrado com seta ↑).</li>
          <li>Escolha <b>Adicionar à Tela de Início</b> e confirme.</li>
        </ol>
      </div>
      <div className="install-box">
        <h4>🤖 Android (Chrome)</h4>
        <ol>
          <li>Abra este site no <b>Chrome</b>.</li>
          <li>Toque nos <b>⋮ três pontinhos</b>.</li>
          <li>Escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</li>
        </ol>
      </div>
    </div>
  )
}

// =====================================================================
export function Cards({ go, back }) {
  const { data, month, setMonth, personName } = useApp()
  const ui = useUI()
  const inv = useMemo(() => invoicesFor(data.transactions, data.cards, month), [data, month])
  return (
    <div>
      <PageHeader title="Cartões" back={back} action={<button className="icon-btn" onClick={() => ui.open(<CardForm />, { title: 'Novo cartão' })} aria-label="Novo cartão"><Plus size={22} /></button>} />
      <MonthPicker month={month} setMonth={setMonth} />
      {data.cards.length === 0 ? (
        <Empty emoji="💳" title="Nenhum cartão cadastrado" text="Cadastre os cartões de vocês para controlar faturas, parcelas e limite."
          action={<button className="btn primary" onClick={() => ui.open(<CardForm />, { title: 'Novo cartão' })}>Adicionar cartão</button>} />
      ) : (
        <motion.div variants={stagger.container} initial="hidden" animate="show" className="cards-stack">
          {inv.map((i) => {
            const used = cardUsed(data.transactions, i.card.id)
            const limit = Number(i.card.credit_limit) || 0
            return (
              <motion.button variants={stagger.item} whileTap={{ scale: 0.97 }} key={i.card.id} className="credit-card" style={{ background: i.card.color }} onClick={() => go('card', { id: i.card.id })}>
                <div className="cc-top"><span>{i.card.name}</span><span className="small">{firstName(personName(i.card.owner_id))}</span></div>
                <div>
                  <small className="cc-dim">Fatura de {monthLabel(month)}</small>
                  <div className="cc-value">{brl(i.total)}</div>
                </div>
                <div className="cc-bottom">
                  <span>{i.total === 0 ? 'sem lançamentos' : i.paid ? '✅ paga' : `vence ${fmtDate(i.due)}`}</span>
                  <span>fecha dia {i.card.closing_day}</span>
                </div>
                {limit > 0 && (
                  <div className="cc-limit">
                    <ProgressBar value={used} max={limit} color="rgba(255,255,255,.9)" />
                    <small className="cc-dim">Limite usado {brl(used)} de {brl(limit)} · disponível {brl(Math.max(0, limit - used))}</small>
                  </div>
                )}
              </motion.button>
            )
          })}
        </motion.div>
      )}
    </div>
  )
}

export function CardDetail({ params, back }) {
  const { data, month, setMonth, cardsById, actions } = useApp()
  const ui = useUI()
  const card = cardsById[params.id]
  if (!card) return <div><PageHeader title="Cartão" back={back} /><Empty title="Cartão não encontrado" /></div>
  const [inv] = invoicesFor(data.transactions, [card], month)
  const items = [...inv.items].sort((a, b) => b.date.localeCompare(a.date))
  const late = !inv.paid && inv.total > 0 && inv.due < todayISO()
  return (
    <div>
      <PageHeader title={card.name} back={back} action={<button className="icon-btn" onClick={() => ui.open(<CardForm card={card} />, { title: 'Editar cartão' })} aria-label="Editar"><Pencil size={20} /></button>} />
      <MonthPicker month={month} setMonth={setMonth} />
      <motion.div className="credit-card" style={{ background: card.color }} initial={{ rotateX: 20, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }}>
        <div className="cc-top"><span>Fatura de {monthLabel(month)}</span>{inv.paid ? <span className="pill ok">paga</span> : late ? <span className="pill late">atrasada</span> : null}</div>
        <div className="cc-value">{brl(inv.total)}</div>
        <div className="cc-bottom"><span>Fecha dia {card.closing_day}</span><span>Vence {fmtDate(inv.due)}</span></div>
      </motion.div>
      {inv.total > 0 && (
        <motion.button whileTap={{ scale: 0.97 }} className={`btn ${inv.paid ? 'ghost' : 'success'} full`} style={{ margin: '14px 0' }}
          onClick={() => actions.payInvoice(card.id, month, !inv.paid).then(() => ui.toast(inv.paid ? 'Fatura reaberta' : 'Fatura paga 🎉'))}>
          {inv.paid ? 'Desmarcar pagamento' : `Pagar fatura de ${brl(inv.total)}`}
        </motion.button>
      )}
      <button className="btn ghost full" onClick={() => ui.open(<TxForm defaultKind="expense" />, { title: 'Nova despesa' })}>+ Lançar compra</button>
      <div className="section">
        <div className="section-head"><h2>Compras desta fatura</h2></div>
        {items.length === 0 ? <Empty emoji="🧾" title="Fatura vazia" /> : (
          <div className="list">{items.map((t) => <TxRow key={t.id} tx={t} showDate onClick={() => ui.open(<TxForm tx={t} />, { title: 'Editar lançamento' })} />)}</div>
        )}
      </div>
    </div>
  )
}

// =====================================================================
export function Recurrings({ back }) {
  const { data, personName, cardsById } = useApp()
  const ui = useUI()
  const [kind, setKind] = useState('expense')
  const list = data.recurrings.filter((r) => r.kind === kind).sort((a, b) => a.day - b.day)
  const total = list.filter((r) => r.active && !r.eventual).reduce((s, r) => s + Number(r.amount), 0)
  return (
    <div>
      <PageHeader title="Contas fixas" back={back} action={<button className="icon-btn" onClick={() => ui.open(<RecurringForm defaultKind={kind} />, { title: kind === 'income' ? 'Nova receita fixa' : 'Nova conta fixa' })} aria-label="Adicionar"><Plus size={22} /></button>} />
      <Segmented layoutId="recseg" value={kind} onChange={setKind} options={[{ value: 'expense', label: '🧾 Contas' }, { value: 'income', label: '💼 Receitas' }]} />
      <div className="hint-box">Lançadas automaticamente todo mês. Total mensal{kind === 'income' ? ' (sem as eventuais)' : ''}: <b className={kind === 'income' ? 'pos' : 'neg'}>{brl(total)}</b></div>
      {list.length === 0 ? (
        <Empty emoji={kind === 'income' ? '💼' : '🏠'} title={kind === 'income' ? 'Nenhuma receita fixa' : 'Nenhuma conta fixa'}
          text={kind === 'income' ? 'Cadastre salários e clientes (PJ) para acompanhar o que entrou e o que falta entrar.' : 'Cadastre aluguel, luz, água, internet, escola… e nunca mais esqueça um vencimento.'}
          action={<button className="btn primary" onClick={() => ui.open(<RecurringForm defaultKind={kind} />, { title: 'Adicionar' })}>Adicionar</button>} />
      ) : (
        <motion.div className="list" variants={stagger.container} initial="hidden" animate="show">
          {list.map((r) => (
            <motion.div variants={stagger.item} key={r.id} className={`tx-row ${r.active ? '' : 'inactive'}`} onClick={() => ui.open(<RecurringForm rec={r} />, { title: 'Editar' })}>
              <CatIcon id={r.category} />
              <div className="tx-main">
                <div className="tx-desc">{r.description}</div>
                <div className="tx-sub">dia {r.day} · {firstName(personName(r.person_id))} · {catShort(r.category)}{r.card_id && cardsById[r.card_id] ? ` · 💳 ${cardsById[r.card_id].name}` : ''}{r.eventual && <span className="tag ev">eventual</span>}{!r.active && <span className="tag">pausada</span>}{r.end_month && <span className="tag">até {r.end_month.split('-').reverse().join('/')}</span>}</div>
              </div>
              <span className={`tx-amount ${kind === 'income' ? 'pos' : ''}`}>{brl(r.amount)}</span>
            </motion.div>
          ))}
        </motion.div>
      )}
    </div>
  )
}

// =====================================================================
export function Loans({ back }) {
  const { data, personName } = useApp()
  const ui = useUI()
  const loans = data.loans.map((l) => {
    const txs = data.transactions.filter((t) => t.loan_id === l.id)
    const paidCount = l.paid_before + txs.filter((t) => t.paid).length
    const owed = txs.filter((t) => !t.paid).reduce((s, t) => s + Number(t.amount), 0)
    const next = txs.filter((t) => !t.paid).sort((a, b) => a.date.localeCompare(b.date))[0]
    return { ...l, paidCount, owed, next }
  })
  const totalOwed = loans.reduce((s, l) => s + l.owed, 0)
  return (
    <div>
      <PageHeader title="Empréstimos" back={back} action={<button className="icon-btn" onClick={() => ui.open(<LoanForm />, { title: 'Novo empréstimo / financiamento' })} aria-label="Adicionar"><Plus size={22} /></button>} />
      {loans.length > 0 && <div className="hint-box">Saldo devedor total: <b className="neg">{brl(totalOwed)}</b></div>}
      {loans.length === 0 ? (
        <Empty emoji="🚙" title="Nada cadastrado" text="Cadastre a prestação do carro, empréstimos ou consignados. As parcelas entram sozinhas em cada mês."
          action={<button className="btn primary" onClick={() => ui.open(<LoanForm />, { title: 'Novo' })}>Adicionar</button>} />
      ) : (
        <motion.div variants={stagger.container} initial="hidden" animate="show">
          {loans.map((l) => (
            <motion.div variants={stagger.item} key={l.id} className="card loan" onClick={() => ui.open(<LoanForm loan={l} />, { title: 'Editar' })}>
              <div className="between">
                <span className="loan-title">{l.kind === 'financiamento' ? '🚙' : '🏦'} <b>{l.description}</b></span>
                <b>{brl(l.installment_amount)}/mês</b>
              </div>
              <small className="muted">{l.lender ? l.lender + ' · ' : ''}{firstName(personName(l.person_id))}</small>
              <ProgressBar value={l.paidCount} max={l.installments} color="linear-gradient(90deg,#a78bfa,#34d399)" />
              <div className="between small">
                <span>{l.paidCount} de {l.installments} pagas ({Math.round((l.paidCount / l.installments) * 100)}%)</span>
                <span>falta <b className="neg">{brl(l.owed)}</b></span>
              </div>
              {l.next && <small className="muted">Próxima: {fmtDate(l.next.date)}/{l.next.date.slice(2, 4)} · parcela {l.next.installment}</small>}
              {!l.next && <small className="pos">🎉 Quitado!</small>}
            </motion.div>
          ))}
        </motion.div>
      )}
    </div>
  )
}

// =====================================================================
export function Settings({ back }) {
  const { household, members, me, userId, actions, mode } = useApp()
  const ui = useUI()
  const [name, setName] = useState(me.display_name)
  const [hname, setHname] = useState(household.name)
  const link = `${window.location.origin}${import.meta.env.BASE_URL}?convite=${household.invite_code}`
  const msg = `Vem controlar nossas finanças comigo 💜\n1) Abra: ${link}\n2) Crie sua conta\n3) Use o código: ${household.invite_code}`
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ title: 'Finanças do Casal', text: msg }) } catch { /* cancelado */ } }
    else { await navigator.clipboard.writeText(msg); ui.toast('Convite copiado') }
  }
  const COLORS = ['#8b5cf6', '#10b981', '#f43f5e', '#38bdf8', '#f59e0b', '#ec4899', '#14b8a6']
  return (
    <div>
      <PageHeader title="Nosso lar" back={back} />
      <div className="card invite">
        <small className="muted">Código de convite</small>
        <motion.div className="invite-code" initial={{ letterSpacing: '0em' }} animate={{ letterSpacing: '0.3em' }}>{household.invite_code}</motion.div>
        <p className="muted small">Seu amor cria uma conta no app e entra com este código. Vocês passam a ver e lançar tudo juntos, em tempo real.</p>
        <div className="row2">
          <button className="btn ghost" onClick={() => { navigator.clipboard.writeText(household.invite_code); ui.toast('Código copiado') }}><Copy size={16} /> Copiar</button>
          <button className="btn primary" onClick={share}><Share2 size={16} /> Enviar convite</button>
        </div>
        <a className="btn whatsapp full" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">Enviar pelo WhatsApp</a>
      </div>

      <div className="section">
        <div className="section-head"><h2>Membros</h2></div>
        <div className="list">
          {members.map((m) => (
            <div key={m.user_id} className="tx-row">
              <Avatar name={m.display_name} color={m.color} size={40} />
              <div className="tx-main"><div className="tx-desc">{m.display_name}{m.user_id === userId ? ' (você)' : ''}</div></div>
            </div>
          ))}
        </div>
      </div>

      <div className="section form">
        <div className="section-head"><h2>Meu perfil</h2></div>
        <Field label="Meu nome"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Minha cor">
          <div className="chips">{COLORS.map((c) => <button key={c} className={`color-dot ${me.color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => actions.updateMe({ color: c })} aria-label="cor" />)}</div>
        </Field>
        <Field label="Nome do lar"><input className="input" value={hname} onChange={(e) => setHname(e.target.value)} /></Field>
        <button className="btn primary" onClick={async () => {
          try {
            if (name.trim() && name !== me.display_name) await actions.updateMe({ display_name: name.trim() })
            if (hname.trim() && hname !== household.name) await actions.renameHousehold(hname.trim())
            ui.toast('Salvo')
          } catch (e) { ui.toast(e.message, 'error') }
        }}>Salvar</button>
        <button className="btn ghost danger-text" onClick={async () => {
          const ok = await ui.confirm('Sair deste lar?', mode === 'local' ? 'Os dados de demonstração serão apagados.' : 'Você deixa de ver os dados deste lar. Pode voltar depois com o código.')
          if (ok) actions.leave()
        }}>Sair deste lar</button>
      </div>
    </div>
  )
}
