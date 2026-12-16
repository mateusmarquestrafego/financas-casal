import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { House, List, Plus, ChartPie, LayoutGrid, PiggyBank } from 'lucide-react'
import { backend } from './lib/backend'
import { DataProvider, useApp } from './lib/store'
import { UIProvider, UIHost, useUI } from './components/ui'
import { TxForm } from './components/forms'
import Auth, { NewPassword, Logo } from './screens/Auth'
import Onboarding from './screens/Onboarding'
import Dashboard from './screens/Dashboard'
import Transactions from './screens/Transactions'
import Reports from './screens/Reports'
import Receivables from './screens/Receivables'
import Goals, { GoalDetail } from './screens/Goals'
import { More, Cards, CardDetail, Recurrings, Loans, Settings } from './screens/More'

function Splash() {
  return <div className="splash"><Logo /></div>
}

export default function App() {
  return (
    <UIProvider>
      <Root />
    </UIProvider>
  )
}

function Root() {
  const [session, setSession] = useState(undefined)
  const [recovery, setRecovery] = useState(false)
  useEffect(() => {
    backend.getSession().then((s) => setSession(s || null))
    return backend.onAuth((s, e) => {
      if (e === 'PASSWORD_RECOVERY') setRecovery(true)
      setSession(s || null)
    })
  }, [])
  if (session === undefined) return <Splash />
  if (recovery && session) return <><NewPassword onDone={() => setRecovery(false)} /><UIHost /></>
  if (!session) return <><Auth /><UIHost /></>
  return <HouseholdGate key={session.user.id} session={session} />
}

function HouseholdGate({ session }) {
  const ui = useUI()
  const [hh, setHh] = useState(undefined)
  const load = useCallback(() => {
    backend.getHousehold(session.user.id).then(setHh).catch((e) => { ui.toast(e.message, 'error'); setHh(null) })
  }, [session.user.id]) // eslint-disable-line
  useEffect(() => { load() }, [load])
  if (hh === undefined) return <Splash />
  if (!hh) return <><Onboarding session={session} onDone={load} /><UIHost /></>
  return (
    <DataProvider session={session} initial={hh} onLeft={() => setHh(null)}>
      <Shell />
      <UIHost />
    </DataProvider>
  )
}

const TABS = [
  { id: 'home', label: 'Início', icon: House },
  { id: 'tx', label: 'Extrato', icon: List },
  { id: 'add' },
  { id: 'goals', label: 'Metas', icon: PiggyBank },
  { id: 'reports', label: 'Relatórios', icon: ChartPie },
  { id: 'more', label: 'Mais', icon: LayoutGrid }
]
const SUBPAGES = { goal: 'goals', receivables: 'home', cards: 'more', card: 'more', recurring: 'more', loans: 'more', settings: 'more' }

function Shell() {
  const ui = useUI()
  const { loading } = useApp()
  const [stack, setStack] = useState([{ page: 'home', params: {} }])
  const cur = stack[stack.length - 1]

  const go = (page, params = {}) => {
    if (['home', 'tx', 'goals', 'reports', 'more'].includes(page)) setStack([{ page, params }])
    else {
      setStack((s) => [...s, { page, params }])
      history.pushState({ app: true }, '')
    }
    window.scrollTo({ top: 0 })
  }
  const back = () => {
    if (stack.length > 1) history.back()
  }
  // botão "voltar" do Android
  useEffect(() => {
    const f = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s))
    window.addEventListener('popstate', f)
    return () => window.removeEventListener('popstate', f)
  }, [])

  const activeTab = SUBPAGES[cur.page] || cur.page
  const pages = {
    home: <Dashboard go={go} />,
    tx: <Transactions params={cur.params} />,
    reports: <Reports />,
    more: <More go={go} />,
    cards: <Cards go={go} back={back} />,
    card: <CardDetail params={cur.params} back={back} />,
    recurring: <Recurrings back={back} />,
    loans: <Loans back={back} />,
    settings: <Settings back={back} />,
    receivables: <Receivables back={back} />,
    goals: <Goals go={go} />,
    goal: <GoalDetail params={cur.params} back={back} />
  }

  if (loading) return <Splash />

  return (
    <div className="app">
      {/* só anima a entrada: com mode="wait", trocar de aba rápido deixava a tela vazia */}
      <motion.main
        key={cur.page + JSON.stringify(cur.params)}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18 }}
      >
        {pages[cur.page]}
      </motion.main>

      <nav className="bottom-nav six">
        {TABS.map((t) =>
          t.id === 'add' ? (
            <motion.button key="add" className="fab" whileTap={{ scale: 0.88, rotate: 90 }} whileHover={{ scale: 1.05 }}
              onClick={() => ui.open(<TxForm />, { title: 'Novo lançamento' })} aria-label="Novo lançamento">
              <Plus size={28} strokeWidth={2.6} />
            </motion.button>
          ) : (
            <button key={t.id} className={`nav-btn ${activeTab === t.id ? 'on' : ''}`} onClick={() => go(t.id)}>
              {activeTab === t.id && <motion.span layoutId="navpill" className="nav-pill" transition={{ type: 'spring', stiffness: 400, damping: 30 }} />}
              <t.icon size={22} />
              <span>{t.label}</span>
            </button>
          )
        )}
      </nav>
    </div>
  )
}
