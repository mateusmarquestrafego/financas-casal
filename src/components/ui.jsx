import { createContext, useContext, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useDragControls, useIsPresent } from 'framer-motion'
import { Check, TriangleAlert, X } from 'lucide-react'

const UICtx = createContext(null)
export const useUI = () => useContext(UICtx)

function Sheet({ sheet, onClose }) {
  const controls = useDragControls()
  // enquanto fecha, não aceita toques (evita salvar duas vezes)
  const present = useIsPresent()
  const pe = present ? undefined : 'none'
  return (
    <>
      <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ pointerEvents: pe }} onClick={onClose} />
      <motion.div
        className="sheet"
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        style={{ pointerEvents: pe }}
        transition={{ type: 'spring', damping: 30, stiffness: 320 }}
        drag="y"
        dragControls={controls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.8 }}
        onDragEnd={(_, i) => { if (i.offset.y > 110 || i.velocity.y > 600) onClose() }}
      >
        <div className="sheet-handle-area" onPointerDown={(e) => controls.start(e)}>
          <div className="sheet-handle" />
          {sheet.title && (
            <div className="sheet-title">
              <h3>{sheet.title}</h3>
              <button className="icon-btn" onClick={onClose} aria-label="Fechar"><X size={20} /></button>
            </div>
          )}
        </div>
        <div className="sheet-body">{sheet.content}</div>
      </motion.div>
    </>
  )
}

export function UIProvider({ children }) {
  const [sheets, setSheets] = useState([])
  const [toast, setToast] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const t = useRef()

  const api = useMemo(() => ({
    open: (content, opts = {}) => setSheets((s) => [...s, { content, ...opts, key: Math.random() }]),
    close: () => setSheets((s) => s.slice(0, -1)),
    closeAll: () => setSheets([]),
    toast: (msg, type = 'ok') => {
      clearTimeout(t.current)
      setToast({ msg, type, key: Math.random() })
      t.current = setTimeout(() => setToast(null), 2800)
    },
    confirm: (title, message, actions) =>
      new Promise((resolve) =>
        setConfirm({
          title, message, resolve,
          actions: actions || [{ label: 'Cancelar', value: false }, { label: 'Confirmar', value: true, danger: true }]
        })
      )
  }), [])

  const state = { sheets, toast, confirm, setConfirm }
  return (
    <UICtx.Provider value={api}>
      <StateCtx.Provider value={state}>{children}</StateCtx.Provider>
    </UICtx.Provider>
  )
}

const StateCtx = createContext(null)

/** Renderiza janelas/avisos. Fica dentro do DataProvider para as janelas acessarem os dados. */
export function UIHost() {
  const api = useUI()
  const { sheets, toast, confirm, setConfirm } = useContext(StateCtx)
  const answer = (v) => { confirm.resolve(v); setConfirm(null) }
  return (
    <>
      <AnimatePresence>
        {sheets.map((s) => <Sheet key={s.key} sheet={s} onClose={api.close} />)}
      </AnimatePresence>
      <AnimatePresence>
        {confirm && (
          <motion.div className="overlay center" key="c" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="dialog" initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}>
              <h3>{confirm.title}</h3>
              {confirm.message && <p className="muted">{confirm.message}</p>}
              <div className="dialog-actions">
                {confirm.actions.map((a) => (
                  <button key={a.label} className={`btn ${a.danger ? 'danger' : a.primary ? 'primary' : 'ghost'}`} onClick={() => answer(a.value)}>
                    {a.label}
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.key}
            className={`toast ${toast.type}`}
            initial={{ y: -80, opacity: 0, x: '-50%' }}
            animate={{ y: 0, opacity: 1, x: '-50%' }}
            exit={{ y: -80, opacity: 0, x: '-50%' }}
            transition={{ type: 'spring', damping: 22, stiffness: 300 }}
          >
            {toast.type === 'error' ? <TriangleAlert size={18} /> : <Check size={18} />}
            <span>{toast.msg}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
