import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Eye, EyeOff } from 'lucide-react'
import { backend, isCloudConfigured, switchToDemo } from '../lib/backend'
import { Segmented } from '../components/common'
import { useUI } from '../components/ui'

export function Logo({ size = 84 }) {
  return (
    <motion.div className="logo" style={{ width: size, height: size }}
      initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 14 }}>
      <motion.span animate={{ scale: [1, 1.12, 1] }} transition={{ repeat: Infinity, duration: 1.6, repeatDelay: 1 }}>💜</motion.span>
    </motion.div>
  )
}

export default function Auth() {
  const ui = useUI()
  const [mode, setMode] = useState('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      if (mode === 'signin') await backend.signIn(email.trim(), pass)
      else if (mode === 'signup') {
        if (!name.trim()) throw new Error('Informe seu nome')
        const s = await backend.signUp(email.trim(), pass, name.trim())
        localStorage.setItem('financas-casal-name', name.trim())
        if (!s) setSent(true)
      } else {
        await backend.resetPassword(email.trim())
        ui.toast('Enviamos um link para redefinir a senha')
        setMode('signin')
      }
    } catch (err) {
      ui.toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth">
      <div className="auth-bg" />
      <Logo />
      <motion.h1 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>Finanças do Casal</motion.h1>
      <motion.p className="muted center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }}>
        Gastos, cartões, contas e salários — juntos, em tempo real.
      </motion.p>

      {!isCloudConfigured ? (
        <motion.div className="card auth-card" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <p>O servidor ainda não foi configurado. Você pode testar o app agora em <b>modo demonstração</b> (dados só neste aparelho).</p>
          <button className="btn primary full" onClick={() => backend.signIn()}>Experimentar agora</button>
        </motion.div>
      ) : sent ? (
        <motion.div className="card auth-card center" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
          <div style={{ fontSize: 48 }}>📬</div>
          <h3>Confirme seu e-mail</h3>
          <p className="muted">Enviamos um link para <b>{email}</b>. Abra-o neste celular e depois entre aqui.</p>
          <button className="btn primary full" onClick={() => { setSent(false); setMode('signin') }}>Já confirmei, entrar</button>
        </motion.div>
      ) : (
        <motion.form className="card auth-card form" onSubmit={submit} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
          {mode !== 'reset' && (
            <Segmented layoutId="authseg" value={mode} onChange={setMode} options={[{ value: 'signin', label: 'Entrar' }, { value: 'signup', label: 'Criar conta' }]} />
          )}
          <AnimatePresence initial={false}>
            {mode === 'signup' && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
                <input className="input" placeholder="Seu nome" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" />
              </motion.div>
            )}
          </AnimatePresence>
          <input className="input" type="email" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          {mode !== 'reset' && (
            <div className="pass">
              <input className="input" type={show ? 'text' : 'password'} placeholder="Senha (mín. 6 caracteres)" value={pass} onChange={(e) => setPass(e.target.value)} required minLength={6}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
              <button type="button" className="icon-btn" onClick={() => setShow(!show)} aria-label="Mostrar senha">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div>
          )}
          <motion.button whileTap={{ scale: 0.96 }} className="btn primary full" disabled={busy}>
            {busy ? 'Aguarde…' : mode === 'signin' ? 'Entrar' : mode === 'signup' ? 'Criar conta' : 'Enviar link de redefinição'}
          </motion.button>
          {mode === 'signin' && <button type="button" className="link center" onClick={() => setMode('reset')}>Esqueci minha senha</button>}
          {mode === 'reset' && <button type="button" className="link center" onClick={() => setMode('signin')}>Voltar</button>}
        </motion.form>
      )}
      {isCloudConfigured && (
        <button className="link muted small" onClick={switchToDemo} style={{ marginTop: 16 }}>Só quero testar (modo demonstração)</button>
      )}
    </div>
  )
}

export function NewPassword({ onDone }) {
  const ui = useUI()
  const [pass, setPass] = useState('')
  return (
    <div className="auth">
      <Logo />
      <form className="card auth-card form" onSubmit={async (e) => {
        e.preventDefault()
        try { await backend.updatePassword(pass); ui.toast('Senha alterada'); onDone() } catch (err) { ui.toast(err.message, 'error') }
      }}>
        <h3>Nova senha</h3>
        <input className="input" type="password" minLength={6} required placeholder="Nova senha" value={pass} onChange={(e) => setPass(e.target.value)} />
        <button className="btn primary full">Salvar</button>
      </form>
    </div>
  )
}
