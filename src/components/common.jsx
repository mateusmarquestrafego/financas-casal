import { useEffect, useRef, useState } from 'react'
import { animate, motion } from 'framer-motion'
import { Check, ChevronLeft, ChevronRight, CreditCard, Landmark, Repeat } from 'lucide-react'
import { brl, fmtDate, monthKey, monthLabel, addMonths, firstName } from '../lib/format'
import { catOf, catShort } from '../lib/categories'
import { useApp } from '../lib/store'
import { isOverdue } from '../lib/finance'

/** Valor em R$ com animação de contagem. */
export function Money({ value, className = '', signed = false }) {
  const [shown, setShown] = useState(value)
  const prev = useRef(value)
  useEffect(() => {
    const c = animate(prev.current, value, { duration: 0.7, ease: 'easeOut', onUpdate: setShown })
    prev.current = value
    return () => c.stop()
  }, [value])
  const txt = brl(Math.abs(shown))
  return <span className={`money ${className}`}>{signed && value < 0 ? '- ' : signed && value > 0 ? '+ ' : value < 0 ? '- ' : ''}{txt}</span>
}

export function MonthPicker({ month, setMonth, compact = false }) {
  const [dir, setDir] = useState(0)
  const go = (n) => { setDir(n); setMonth(addMonths(month, n)) }
  const isNow = month === monthKey()
  return (
    <div className={`month-picker ${compact ? 'compact' : ''}`}>
      <button className="icon-btn" onClick={() => go(-1)} aria-label="Mês anterior"><ChevronLeft size={20} /></button>
      <button className="month-label" onClick={() => { setDir(0); setMonth(monthKey()) }}>
        <motion.span key={month} initial={{ opacity: 0, x: dir * 24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25 }}>
          {monthLabel(month)}
        </motion.span>
        {!isNow && <small>toque para voltar ao mês atual</small>}
      </button>
      <button className="icon-btn" onClick={() => go(1)} aria-label="Próximo mês"><ChevronRight size={20} /></button>
    </div>
  )
}

export function Avatar({ name, color, size = 32 }) {
  return (
    <span className="avatar" style={{ background: color, width: size, height: size, fontSize: size * 0.42 }}>
      {(name || '?').trim().charAt(0).toUpperCase()}
    </span>
  )
}

export function CatIcon({ id, size = 40 }) {
  const c = catOf(id)
  return (
    <span className="cat-icon" style={{ background: c.color + '26', width: size, height: size, fontSize: size * 0.5 }}>
      {c.emoji}
    </span>
  )
}

export function PaidCheck({ paid, onClick, overdue, income }) {
  return (
    <motion.button
      whileTap={{ scale: 0.8 }}
      className={`paid-check ${paid ? 'on' : ''} ${overdue ? 'late' : ''} ${income ? 'income' : ''}`}
      onClick={(e) => { e.stopPropagation(); onClick() }}
      aria-label={paid ? 'Marcar como pendente' : income ? 'Marcar como recebido' : 'Marcar como pago'}
    >
      <motion.span initial={false} animate={{ scale: paid ? 1 : 0 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>
        <Check size={16} strokeWidth={3} />
      </motion.span>
    </motion.button>
  )
}

export function TxRow({ tx, onClick, showDate = false }) {
  const { personName, personColor, cardsById, actions } = useApp()
  const card = tx.card_id && cardsById[tx.card_id]
  const overdue = isOverdue(tx, cardsById)
  const income = tx.kind === 'income'
  return (
    <motion.div layout className="tx-row" onClick={onClick} whileTap={{ scale: 0.98 }}>
      <CatIcon id={tx.category} />
      <div className="tx-main">
        <div className="tx-desc">{tx.description}</div>
        <div className="tx-sub">
          <span className="dot" style={{ background: personColor(tx.person_id) }} />
          {firstName(personName(tx.person_id))} · {catShort(tx.category)}
          {showDate && <> · {fmtDate(tx.date)}</>}
          {card && <span className="tag"><CreditCard size={11} /> {card.name}</span>}
          {tx.installments && <span className="tag">{tx.installment}/{tx.installments}</span>}
          {tx.recurring_id && <span className="tag"><Repeat size={11} /></span>}
          {income && !tx.recurring_id && !tx.group_id && <span className="tag">avulso</span>}
          {tx.loan_id && <span className="tag"><Landmark size={11} /></span>}
          {income && tx.eventual && <span className="tag ev">eventual</span>}
          {overdue && <span className={`tag ${income && tx.eventual ? '' : 'late'}`}>{income ? 'não recebido' : 'atrasado'}</span>}
        </div>
      </div>
      <div className="tx-right">
        <span className={`tx-amount ${income ? 'pos' : ''} ${income && tx.eventual && !tx.paid ? 'faded' : ''}`}>{income ? '+ ' : ''}{brl(tx.amount)}</span>
        {!card && <PaidCheck paid={tx.paid} overdue={overdue} income={income} onClick={() => actions.setPaid([tx], !tx.paid)} />}
        {card && <span className={`mini-status ${tx.paid ? 'ok' : ''}`}>{tx.paid ? 'fatura paga' : 'na fatura'}</span>}
      </div>
    </motion.div>
  )
}

export function Segmented({ options, value, onChange, layoutId }) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button key={o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {value === o.value && <motion.span layoutId={layoutId} className="seg-bg" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
          <span className="seg-label">{o.label}</span>
        </button>
      ))}
    </div>
  )
}

export function Empty({ emoji = '🌱', title, text, action }) {
  return (
    <motion.div className="empty" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <motion.div className="empty-emoji" animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 2.4 }}>{emoji}</motion.div>
      <h4>{title}</h4>
      {text && <p className="muted">{text}</p>}
      {action}
    </motion.div>
  )
}

export function ProgressBar({ value, max, color = 'var(--accent)', danger }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div className="progress">
      <motion.div
        className="progress-fill"
        style={{ background: danger && value > max ? 'var(--red)' : color }}
        initial={{ width: 0 }}
        animate={{ width: pct + '%' }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
      />
    </div>
  )
}

/** Rosca animada. data: [{value, color, label}] */
export function Donut({ data, size = 180, stroke = 22, center }) {
  const total = data.reduce((s, d) => s + d.value, 0)
  const r = (size - stroke) / 2
  const C = 2 * Math.PI * r
  let acc = 0
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
        {total > 0 && data.map((d, i) => {
          const len = (d.value / total) * C
          const gap = data.length > 1 ? Math.min(3, len / 3) : 0
          const off = acc
          acc += len
          return (
            <motion.circle
              key={d.label + i}
              cx={size / 2} cy={size / 2} r={r} fill="none"
              stroke={d.color} strokeWidth={stroke} strokeLinecap="butt"
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              initial={{ strokeDasharray: `0 ${C}`, strokeDashoffset: -off }}
              animate={{ strokeDasharray: `${Math.max(0, len - gap)} ${C}`, strokeDashoffset: -off }}
              transition={{ duration: 0.9, delay: i * 0.08, ease: 'easeOut' }}
            />
          )
        })}
      </svg>
      <div className="donut-center">{center}</div>
    </div>
  )
}

/** Barras verticais agrupadas. groups: [{label, bars:[{value,color}]}] */
export function BarChart({ groups, height = 150, onSelect, selected }) {
  const max = Math.max(1, ...groups.flatMap((g) => g.bars.map((b) => b.value)))
  return (
    <div className="barchart" style={{ height: height + 28 }}>
      {groups.map((g, gi) => (
        <button key={g.label + gi} className={`bar-group ${selected === g.key ? 'sel' : ''}`} onClick={() => onSelect && onSelect(g.key)}>
          <div className="bars" style={{ height }}>
            {g.bars.map((b, bi) => (
              <motion.div
                key={bi}
                className="bar"
                style={{ background: b.color }}
                initial={{ height: 0 }}
                animate={{ height: Math.max(2, (b.value / max) * height) }}
                transition={{ duration: 0.7, delay: gi * 0.05 + bi * 0.05, ease: 'easeOut' }}
              />
            ))}
          </div>
          <span className="bar-label">{g.label}</span>
        </button>
      ))}
    </div>
  )
}

export const stagger = {
  container: { hidden: {}, show: { transition: { staggerChildren: 0.05 } } },
  item: { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 26 } } }
}
