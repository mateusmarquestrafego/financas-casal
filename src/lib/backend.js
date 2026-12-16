import { createClient } from '@supabase/supabase-js'

const URL_ = import.meta.env.VITE_SUPABASE_URL
const KEY_ = import.meta.env.VITE_SUPABASE_ANON_KEY
export const isCloudConfigured = !!(URL_ && KEY_)

export const TABLES = ['cards', 'transactions', 'recurrings', 'loans', 'budgets', 'goals', 'goal_moves']

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  }))

const appUrl = () => window.location.origin + import.meta.env.BASE_URL

const ERRORS = [
  [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
  [/already registered|already been registered/i, 'Este e-mail já tem uma conta. Use "Entrar".'],
  [/email not confirmed/i, 'Confirme seu e-mail primeiro (veja sua caixa de entrada e o spam).'],
  [/at least 6 characters|password should be/i, 'A senha precisa ter pelo menos 6 caracteres.'],
  [/rate limit|too many/i, 'Muitas tentativas. Aguarde um minuto e tente de novo.'],
  [/unable to validate email|invalid email/i, 'E-mail inválido.'],
  [/failed to fetch|network/i, 'Sem conexão com a internet.']
]
const tr = (e) => {
  const msg = e?.message || String(e)
  const hit = ERRORS.find(([re]) => re.test(msg))
  return new Error(hit ? hit[1] : msg)
}

// =====================================================================
// Nuvem (Supabase) — dados compartilhados entre os dois celulares
// =====================================================================
function makeCloud() {
  const sb = createClient(URL_, KEY_, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  })

  const fetchAll = async (table, hid) => {
    const out = []
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from(table).select('*').eq('household_id', hid).range(from, from + 999)
      if (error) throw tr(error)
      out.push(...data)
      if (data.length < 1000) break
    }
    return out
  }
  const chk = ({ error }) => { if (error) throw tr(error) }

  return {
    mode: 'cloud',
    async getSession() {
      const { data } = await sb.auth.getSession()
      return data.session
    },
    onAuth(cb) {
      const { data } = sb.auth.onAuthStateChange((e, s) => cb(s, e))
      return () => data.subscription.unsubscribe()
    },
    async signIn(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password })
      if (error) throw tr(error)
      return data.session
    },
    async signUp(email, password, name) {
      const { data, error } = await sb.auth.signUp({
        email, password, options: { data: { name }, emailRedirectTo: appUrl() }
      })
      if (error) throw tr(error)
      if (data.user && data.user.identities && data.user.identities.length === 0)
        throw new Error('Este e-mail já tem uma conta. Use "Entrar".')
      return data.session
    },
    async resetPassword(email) {
      chk(await sb.auth.resetPasswordForEmail(email, { redirectTo: appUrl() }))
    },
    async updatePassword(password) {
      chk(await sb.auth.updateUser({ password }))
    },
    async signOut() { await sb.auth.signOut() },

    async getHousehold(userId) {
      const { data: m, error } = await sb.from('members').select('household_id').eq('user_id', userId).maybeSingle()
      if (error) throw tr(error)
      if (!m) return null
      const [h, mem] = await Promise.all([
        sb.from('households').select('*').eq('id', m.household_id).single(),
        sb.from('members').select('*').eq('household_id', m.household_id).order('created_at')
      ])
      if (h.error) throw tr(h.error)
      if (mem.error) throw tr(mem.error)
      return { household: h.data, members: mem.data }
    },
    async createHousehold(name, displayName) {
      const { data, error } = await sb.rpc('create_household', { p_name: name, p_display_name: displayName })
      if (error) throw tr(error)
      return data
    },
    async joinHousehold(code, displayName) {
      const { data, error } = await sb.rpc('join_household', { p_code: code, p_display_name: displayName })
      if (error) throw tr(error)
      return data
    },
    async leaveHousehold() { chk(await sb.rpc('leave_household')) },
    async updateHousehold(hid, patch) { chk(await sb.from('households').update(patch).eq('id', hid)) },
    async updateMember(hid, userId, patch) {
      chk(await sb.from('members').update(patch).eq('household_id', hid).eq('user_id', userId))
    },

    async loadAll(hid) {
      const res = await Promise.all(TABLES.map((t) => fetchAll(t, hid)))
      return Object.fromEntries(TABLES.map((t, i) => [t, res[i]]))
    },
    async insert(table, rows) {
      for (let i = 0; i < rows.length; i += 200) chk(await sb.from(table).insert(rows.slice(i, i + 200)))
    },
    async upsert(table, rows, onConflict, ignoreDuplicates = false) {
      chk(await sb.from(table).upsert(rows, { onConflict, ignoreDuplicates }))
    },
    async update(table, ids, patch) {
      for (let i = 0; i < ids.length; i += 100) chk(await sb.from(table).update(patch).in('id', ids.slice(i, i + 100)))
    },
    async remove(table, ids) {
      for (let i = 0; i < ids.length; i += 100) chk(await sb.from(table).delete().in('id', ids.slice(i, i + 100)))
    },
    subscribe(hid, onChange) {
      const ch = sb.channel('lar-' + hid)
      for (const t of [...TABLES, 'members'])
        ch.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: `household_id=eq.${hid}` }, onChange)
      ch.subscribe()
      return () => { sb.removeChannel(ch) }
    }
  }
}

// =====================================================================
// Modo demonstração — guarda só neste aparelho (sem login real)
// =====================================================================
function makeLocal() {
  const KEY = 'financas-casal-demo'
  const blank = () => ({ session: null, household: null, members: [], cards: [], transactions: [], recurrings: [], loans: [], budgets: [], goals: [], goal_moves: [] })
  const read = () => { try { return { ...blank(), ...JSON.parse(localStorage.getItem(KEY)) } } catch { return blank() } }
  const write = (s) => localStorage.setItem(KEY, JSON.stringify(s))
  const listeners = new Set()
  const emit = (s) => listeners.forEach((f) => f(s))
  const login = () => {
    const s = read()
    s.session = { user: { id: 'demo-eu', email: 'demo@aparelho' } }
    write(s); emit(s.session); return s.session
  }
  const mkHousehold = (name, displayName) => {
    const s = read()
    const id = uid()
    s.household = { id, name, invite_code: 'DEMO42' }
    s.members = [
      { household_id: id, user_id: 'demo-eu', display_name: displayName, color: '#8b5cf6' },
      { household_id: id, user_id: 'demo-amor', display_name: 'Amor', color: '#10b981' }
    ]
    write(s); return id
  }
  return {
    mode: 'local',
    async getSession() { return read().session },
    onAuth(cb) { listeners.add(cb); return () => listeners.delete(cb) },
    async signIn() { return login() },
    async signUp() { return login() },
    async resetPassword() {},
    async updatePassword() {},
    async signOut() {
      const s = read(); s.session = null; write(s)
      // saindo da demonstração, volta para o login da conta online
      if (isCloudConfigured) { localStorage.removeItem('financas-casal-mode'); location.reload(); return }
      emit(null)
    },
    async getHousehold() { const s = read(); return s.household ? { household: s.household, members: s.members } : null },
    async createHousehold(name, displayName) { return mkHousehold(name, displayName) },
    async joinHousehold(_c, displayName) { return mkHousehold('Nosso Lar', displayName) },
    async leaveHousehold() { localStorage.removeItem(KEY); login() },
    async updateHousehold(_h, patch) { const s = read(); s.household = { ...s.household, ...patch }; write(s) },
    async updateMember(_h, userId, patch) {
      const s = read(); s.members = s.members.map((m) => (m.user_id === userId ? { ...m, ...patch } : m)); write(s)
    },
    async loadAll() { const s = read(); return Object.fromEntries(TABLES.map((t) => [t, s[t]])) },
    async insert(table, rows) {
      const s = read(); s[table] = [...s[table], ...rows.map((r) => ({ created_at: new Date().toISOString(), ...r }))]; write(s)
    },
    async upsert(table, rows, onConflict, ignoreDuplicates = false) {
      const s = read(); const cols = onConflict.split(',')
      for (const r of rows) {
        const i = s[table].findIndex((x) => cols.every((c) => x[c] === r[c]))
        if (i < 0) s[table].push(r)
        else if (!ignoreDuplicates) s[table][i] = { ...s[table][i], ...r, id: s[table][i].id }
      }
      write(s)
    },
    async update(table, ids, patch) {
      const s = read(); const set = new Set(ids)
      s[table] = s[table].map((r) => (set.has(r.id) ? { ...r, ...patch } : r)); write(s)
    },
    async remove(table, ids) {
      const s = read(); const set = new Set(ids)
      s[table] = s[table].filter((r) => !set.has(r.id))
      // imita os "on delete cascade" do banco
      if (table === 'cards') s.transactions = s.transactions.filter((t) => !set.has(t.card_id))
      if (table === 'loans') s.transactions = s.transactions.filter((t) => !set.has(t.loan_id))
      if (table === 'goals') s.goal_moves = s.goal_moves.filter((m) => !set.has(m.goal_id))
      if (table === 'recurrings') s.transactions = s.transactions.map((t) => (set.has(t.recurring_id) ? { ...t, recurring_id: null } : t))
      write(s)
    },
    subscribe() { return () => {} }
  }
}

const MODE_KEY = 'financas-casal-mode'
export const backend = isCloudConfigured && localStorage.getItem(MODE_KEY) !== 'demo' ? makeCloud() : makeLocal()

export function switchToDemo() {
  localStorage.setItem(MODE_KEY, 'demo')
  // já entra logado no modo demonstração
  const KEY = 'financas-casal-demo'
  let d = {}
  try { d = JSON.parse(localStorage.getItem(KEY)) || {} } catch { d = {} }
  d.session = { user: { id: 'demo-eu', email: 'demo@aparelho' } }
  localStorage.setItem(KEY, JSON.stringify(d))
  location.reload()
}
export function switchToCloud() { localStorage.removeItem(MODE_KEY); location.reload() }
