# Contas de Casa

App Android (Expo/React Native) para o casal lançar as despesas da casa, definir quem paga e avisar o outro por push.

## O que faz

- Lançar despesa (planejada ou **imprevisto**), com valor opcional ("a confirmar"), vencimento, categoria e quem paga
- Marcar como paga com um toque na lista (otimista, desfaz se falhar)
- **Push para o outro** quando alguém lança, paga, desmarca, troca o responsável, define o valor, anexa comprovante ou exclui
- **Contas fixas**: lançadas sozinhas no 1º dia do mês; valor pode variar (luz, água)
- **Lembretes** às 08:00 para o responsável, de contas que vencem hoje ou amanhã
- **Comprovante** por câmera ou galeria (Storage privado, só a casa acessa)
- **Resumo do mês**: total, comparação com o mês anterior, planejadas x imprevistos, por categoria e por pessoa
- Lista atualiza em tempo real quando o outro mexe (Supabase Realtime)
- Tema claro/escuro, alvos de toque de 48dp, rótulos para TalkBack. Não há animações decorativas, então nada a desligar para quem prefere movimento reduzido.

## Arquitetura

```
App (Expo) ──supabase-js──▶ Postgres (RLS por casa) ──trigger──▶ pg_net ──▶ Edge Function notify ──▶ Expo Push ──▶ FCM ──▶ celular do outro
                                     ▲
                       pg_cron 08:00 ─┴─▶ Edge Function daily (gera fixas + lembretes)
```

- Toda a regra de quem pode ver o quê está no banco (RLS). O app nunca usa chave secreta.
- `paid_by` e `created_by` são definidos pelo banco, não pelo app.
- O push sai do banco, não do app: funciona mesmo se a despesa for criada pelo painel ou se o app fechar logo depois de salvar.
- Uma casa tem no máximo 2 pessoas; a segunda entra com um código de 6 caracteres.

```
src/app/            telas (Expo Router)
src/hooks/data.ts   consultas, mutações e Realtime (TanStack Query)
src/lib/            supabase, push, formatação, tema
supabase/migrations esquema, RLS, RPCs, storage, triggers, cron
supabase/functions  notify e daily (Deno)
```

## Configuração

### 1. Supabase

1. Crie um projeto em supabase.com.
2. Em **Authentication > Sign In / Providers > Email**, desligue **Confirm email**. Assim a conta já entra logada ao ser criada. Se ficar ligado, o app avisa para confirmar pelo link.
3. Em **Database > Extensions**, ative `pg_net` e `pg_cron` (o Vault já vem ativo).
4. Aplique as migrations (CLI ou cole no SQL Editor, na ordem):
   ```bash
   npx supabase login
   npx supabase link --project-ref SEU_REF
   npx supabase db push
   ```
5. Crie os segredos no SQL Editor (use um segredo longo e aleatório):
   ```sql
   select vault.create_secret('https://SEU_REF.supabase.co/functions/v1', 'functions_base_url');
   select vault.create_secret('COLE_UM_SEGREDO_ALEATORIO', 'webhook_secret');
   ```
6. Publique as funções com o **mesmo** segredo:
   ```bash
   npx supabase secrets set WEBHOOK_SECRET=COLE_UM_SEGREDO_ALEATORIO
   npx supabase functions deploy notify --no-verify-jwt
   npx supabase functions deploy daily --no-verify-jwt
   ```
   Opcional: crie um access token em expo.dev, ative "Enhanced push security" e rode `npx supabase secrets set EXPO_ACCESS_TOKEN=...`.

### 2. Expo + push no Android

1. `cp .env.example .env` e preencha URL e chave publishable/anon do Supabase.
2. `npx eas-cli@latest login` e `npx eas-cli@latest init`. Copie o `projectId` gerado para `extra.eas.projectId` no `app.json` (o init costuma fazer isso).
3. No Firebase Console, crie um projeto, adicione um app Android com o pacote `br.com.contasdecasa` e baixe o `google-services.json` para a raiz do projeto.
4. No Firebase, em **Configurações > Contas de serviço**, gere uma chave privada (JSON) e envie para o EAS: `npx eas-cli@latest credentials` > Android > Google Service Account > **FCM V1**.
5. Gere o APK de desenvolvimento e instale nos dois celulares:
   ```bash
   npx eas-cli@latest build --profile development --platform android
   npx expo start
   ```
   Push remoto não funciona no Expo Go. Para uso no dia a dia sem o Metro, gere o perfil `preview`.

### 3. Primeiro uso

1. Você cria a conta, escolhe "Criar a casa" e compartilha o código pela aba **Casa**.
2. Ela cria a conta e escolhe "Tenho um código".
3. Cada um aceita as notificações. A aba **Casa** mostra se o outro ainda não ativou.

## Testando o push sem esperar o cron

```sql
-- dispara a rotina diária agora
select public.call_edge_function('daily', '{}'::jsonb);
-- logs das chamadas HTTP feitas pelo banco
select * from net._http_response order by created desc limit 5;
```

Os logs das funções ficam em **Edge Functions > notify/daily > Logs**.

## Decisões e limites conhecidos

- **Horário**: lembretes e "mês atual" usam America/Sao_Paulo. O cron está em UTC (`0 11 * * *` = 08:00 de Brasília).
- **Conta fixa editada** muda só os próximos lançamentos, não o do mês corrente.
- **Conta fixa nova** pode ser lançada já no mês atual (opção no formulário, sugerida ligada se o vencimento ainda não passou).
- **Recibos do push** (Expo receipts) não são consultados; tokens inválidos são limpos pelo ticket de envio (`DeviceNotRegistered`).
- **Um aparelho por pessoa**: o token salvo é o do último celular em que a pessoa entrou.
- **Offline**: o app precisa de conexão para salvar. Cache local de leitura existe só durante a sessão.

## Próximos passos possíveis

- Divisão percentual e saldo entre vocês (hoje é "quem paga")
- Login com Google
- Orçamento por categoria com alerta ao estourar
- Widget na tela inicial com "falta pagar"
