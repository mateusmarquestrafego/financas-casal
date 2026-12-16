# 💜 Finanças do Casal

App gratuito (PWA) para o casal controlar salários, cartões de crédito, contas fixas, empréstimos e gastos, com relatórios. Funciona em **iPhone e Android**, instalado pela tela inicial, e sincroniza em tempo real entre os dois celulares.

**Link do app:** https://mateusmarquestrafego.github.io/financas-casal/

## Custo: R$ 0

| Peça | Serviço | Plano |
|---|---|---|
| Site / app | GitHub Pages | grátis |
| Login + banco + tempo real | Supabase | grátis (500 MB, sobra para muitos anos) |

> No plano grátis do Supabase, um projeto **sem nenhum acesso por 7 dias seguidos** é pausado. Basta abrir o painel do Supabase e clicar em *Restore*. Usando o app toda semana, isso não acontece.

## Configurar o Supabase (uma única vez, ~5 min)

1. Crie uma conta grátis em https://supabase.com e clique em **New project** (região: *South America (São Paulo)*).
2. No projeto, abra **SQL Editor → New query**, cole todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
3. Em **Authentication → URL Configuration**, coloque em *Site URL*:
   `https://mateusmarquestrafego.github.io/financas-casal/`
4. *(Recomendado)* Em **Authentication → Sign In / Providers → Email**, desligue **Confirm email** para não precisar confirmar o e-mail ao criar a conta.
5. Em **Project Settings → API** (ou *Data API / API Keys*), copie a **Project URL** e a chave **anon / publishable**.
6. No GitHub: **Settings → Secrets and variables → Actions → aba Variables**, crie:
   - `VITE_SUPABASE_URL` = a Project URL
   - `VITE_SUPABASE_ANON_KEY` = a chave anon/publishable
7. Em **Actions → Publicar no GitHub Pages → Run workflow**. Em ~1 min o app já usa o servidor.

## Usar

1. Você abre o link, toca em **Criar conta** e depois em **Criar nosso lar**.
2. Em **Mais → Nosso lar**, toque em **Enviar convite** (vai pelo WhatsApp).
3. Seu amor abre o link, cria a conta e entra com o código. A partir daí tudo é compartilhado.
4. Instale: **iPhone** → Safari → Compartilhar → *Adicionar à Tela de Início*. **Android** → Chrome → ⋮ → *Instalar app*.

## Funcionalidades

- **Painel do mês**: saldo previsto, recebido × a receber, pago × a pagar, contas atrasadas, próximos vencimentos.
- **Lançamentos**: despesas e receitas, por pessoa ou "do casal", com busca e filtros.
- **Cartões**: fechamento e vencimento, compras parceladas na fatura certa, pagar fatura, limite usado.
- **Contas fixas e salários**: aluguel, luz, internet, salário… lançados automaticamente todo mês.
- **Empréstimos e financiamentos**: parcelas automáticas, progresso e saldo devedor.
- **Relatórios**: por categoria, por pessoa, últimos 6 meses, projeção dos próximos meses, orçamentos e exportação para Excel (CSV).

## Desenvolvimento

```bash
npm install
cp .env.example .env.local   # preencha com os dados do Supabase (opcional)
npm run dev
```

Sem `.env.local`, o app roda em **modo demonstração** (dados só no aparelho).
