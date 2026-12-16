import { useState } from 'react'
import { motion } from 'framer-motion'
import { backend } from '../lib/backend'
import { useUI } from '../components/ui'
import { Logo } from './Auth'

export default function Onboarding({ session, onDone }) {
  const ui = useUI()
  const invite = new URLSearchParams(location.search).get('convite') || localStorage.getItem('financas-casal-convite') || ''
  const [step, setStep] = useState(invite ? 'join' : 'choose')
  const [name, setName] = useState(session.user.user_metadata?.name || localStorage.getItem('financas-casal-name') || '')
  const [home, setHome] = useState('Nosso Lar')
  const [code, setCode] = useState(invite)
  const [busy, setBusy] = useState(false)

  const go = async (fn) => {
    if (!name.trim()) return ui.toast('Informe seu nome', 'error')
    setBusy(true)
    try {
      await fn()
      localStorage.removeItem('financas-casal-convite')
      history.replaceState(null, '', location.pathname)
      onDone()
    } catch (e) {
      ui.toast(e.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth">
      <div className="auth-bg" />
      <Logo size={72} />
      <h1>Bem-vindo(a)! 🎉</h1>
      <p className="muted center">Vamos montar a conta conjunta de vocês.</p>
      <motion.div key={step} className="card auth-card form" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }}>
        <input className="input" placeholder="Seu nome" value={name} onChange={(e) => setName(e.target.value)} />
        {step === 'choose' && (
          <>
            <button className="choice" onClick={() => setStep('create')}>
              <span>🏡</span><div><b>Criar nosso lar</b><small className="muted">Sou o primeiro a entrar. Depois convido meu amor.</small></div>
            </button>
            <button className="choice" onClick={() => setStep('join')}>
              <span>💌</span><div><b>Tenho um código de convite</b><small className="muted">Meu amor já criou e me mandou o código.</small></div>
            </button>
          </>
        )}
        {step === 'create' && (
          <>
            <input className="input" placeholder="Nome do lar (ex.: Casa da Ana e do João)" value={home} onChange={(e) => setHome(e.target.value)} />
            <button className="btn primary full" disabled={busy} onClick={() => go(() => backend.createHousehold(home.trim() || 'Nosso Lar', name.trim()))}>{busy ? 'Criando…' : 'Criar'}</button>
            <button className="link center" onClick={() => setStep('choose')}>Voltar</button>
          </>
        )}
        {step === 'join' && (
          <>
            <input className="input code-input" placeholder="CÓDIGO" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <button className="btn primary full" disabled={busy || code.length < 6} onClick={() => go(() => backend.joinHousehold(code, name.trim()))}>{busy ? 'Entrando…' : 'Entrar no lar'}</button>
            <button className="link center" onClick={() => setStep('choose')}>Voltar</button>
          </>
        )}
      </motion.div>
      <button className="link muted small" style={{ marginTop: 16 }} onClick={() => backend.signOut()}>Sair</button>
    </div>
  )
}
