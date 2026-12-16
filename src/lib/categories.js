export const EXPENSE_CATS = [
  { id: 'moradia', label: 'Moradia / Aluguel', short: 'Moradia', emoji: '🏠', color: '#8b5cf6' },
  { id: 'contas', label: 'Contas (luz, água, net)', short: 'Contas', emoji: '💡', color: '#f59e0b' },
  { id: 'mercado', label: 'Mercado', emoji: '🛒', color: '#22c55e' },
  { id: 'alimentacao', label: 'Restaurantes / Delivery', short: 'Restaurantes', emoji: '🍔', color: '#f97316' },
  { id: 'transporte', label: 'Transporte / Combustível', short: 'Transporte', emoji: '⛽', color: '#38bdf8' },
  { id: 'veiculo', label: 'Carro (manutenção, IPVA)', short: 'Carro', emoji: '🚗', color: '#0ea5e9' },
  { id: 'saude', label: 'Saúde / Farmácia', short: 'Saúde', emoji: '💊', color: '#f43f5e' },
  { id: 'educacao', label: 'Educação', emoji: '📚', color: '#6366f1' },
  { id: 'lazer', label: 'Lazer', emoji: '🎉', color: '#ec4899' },
  { id: 'compras', label: 'Compras', emoji: '🛍️', color: '#d946ef' },
  { id: 'assinaturas', label: 'Assinaturas', emoji: '📺', color: '#14b8a6' },
  { id: 'pets', label: 'Pets', emoji: '🐾', color: '#a3e635' },
  { id: 'impostos', label: 'Impostos (DAS, IPTU, IPVA)', short: 'Impostos', emoji: '🧾', color: '#eab308' },
  { id: 'emprestimo', label: 'Empréstimos', emoji: '🏦', color: '#ef4444' },
  { id: 'financiamento', label: 'Financiamentos', emoji: '🚙', color: '#fb7185' },
  { id: 'outros', label: 'Outros', emoji: '📦', color: '#94a3b8' }
]

export const INCOME_CATS = [
  { id: 'salario', label: 'Salário', emoji: '💼', color: '#22c55e' },
  { id: 'extra', label: 'Renda extra', emoji: '💰', color: '#84cc16' },
  { id: 'investimentos', label: 'Investimentos', emoji: '📈', color: '#06b6d4' },
  { id: 'vendas', label: 'Vendas', emoji: '🏷️', color: '#eab308' },
  { id: 'presente', label: 'Presente', emoji: '🎁', color: '#f472b6' },
  { id: 'outros_r', label: 'Outras receitas', short: 'Outras', emoji: '✨', color: '#94a3b8' }
]

const ALL = [...EXPENSE_CATS, ...INCOME_CATS]

export const catOf = (id) =>
  ALL.find((c) => c.id === id) || { id, label: id || 'Outros', emoji: '📦', color: '#94a3b8' }

export const catShort = (id) => {
  const c = catOf(id)
  return c.short || c.label
}

export const CARD_COLORS = [
  'linear-gradient(135deg,#7c3aed,#4c1d95)',
  'linear-gradient(135deg,#f97316,#be123c)',
  'linear-gradient(135deg,#0ea5e9,#1e3a8a)',
  'linear-gradient(135deg,#10b981,#065f46)',
  'linear-gradient(135deg,#334155,#0f172a)',
  'linear-gradient(135deg,#ec4899,#831843)',
  'linear-gradient(135deg,#eab308,#a16207)'
]
