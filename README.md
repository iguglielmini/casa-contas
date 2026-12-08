# Contas de Casa

App Android (Expo / React Native) para o casal organizar as contas da casa: quem lança, quem paga, o que já foi pago e o que falta, com aviso para o outro a cada mudança.

## Funcionalidades

**Despesas**
- Lançar despesa **planejada** ou **imprevisto**, com valor opcional ("a confirmar"), vencimento, categoria, quem paga e forma de pagamento
- Três jeitos de pagar no mesmo formulário: **única**, **todo mês** (conta fixa) ou **parcelada**
- **Parcelado**: informe o total ou o valor da parcela, de 2 a 48 vezes. Os centavos que sobram da divisão vão para a 1ª parcela e os vencimentos respeitam o fim do mês (31/jan → 28/fev → 31/mar)
- Editar ou excluir uma parcela pergunta se vale para **só esta** ou **esta e as próximas**
- **Contas fixas** entram sozinhas no início do mês; o valor pode variar (luz, água)
- Marcar como paga com um toque na lista (resposta imediata, desfaz se o servidor recusar)
- Comprovante por câmera ou galeria (armazenamento privado da casa)

**Casa e perfil**
- Uma pessoa cria a casa e compartilha um código de 6 caracteres; a outra entra com ele (máximo 2 pessoas)
- Cadastro com nome e sobrenome; tela **Meu perfil** com foto, dados e troca de senha (pede a senha atual)
- Tema **automático**, claro ou escuro

**Avisos**
- Push para o outro quando alguém lança, paga, desmarca, muda valor ou responsável, anexa comprovante ou exclui. Parcelamentos e alterações em lote geram **um** aviso só
- Lembrete às 08:00 (Brasília) para o responsável pelas contas que vencem hoje ou amanhã
- A lista se atualiza em tempo real quando o outro mexe (Supabase Realtime)

**Resumo**
- Visão por **mês** ou por **ano**, com variação em relação ao período anterior e ao mesmo mês do ano passado
- Gráfico dos últimos 6 meses ou de janeiro a dezembro (com o ano anterior ao lado), em "pago e pendente" ou "por pessoa"; tocar numa coluna abre o mês
- De quem são as contas, quem pagou (inclusive quanto um cobriu do outro), planejadas e imprevistos, categorias com variação, maiores despesas e parcelamentos em andamento

**Widgets da tela inicial (Android)**
- **Falta pagar** (4x2) e **Falta pagar (pequeno)** (2x2), com a próxima conta a vencer
- Atualizam na hora quando algo muda no app, com um push silencioso quando o app está fechado, e a cada 30 minutos pelo Android

**Acessibilidade e interface**
- Alvos de toque de 48dp, rótulos para TalkBack, leitura dos gráficos por texto
- Animações curtas em seletores, quadros que abrem e fecham, troca de telas e barra fixa do resumo; tudo sem movimento quando o celular está com "Remover animações" ligado

## Arquitetura

```
App (Expo) ──supabase-js──▶ Postgres (RLS por casa)
                               │ trigger + pg_net
                               ▼
                       Edge Function notify ──▶ Expo Push ──▶ FCM ──▶ celular do outro
                               ▲                                   └─▶ push silencioso ──▶ widget
            pg_cron 08:00 ─▶ Edge Function daily (lança contas fixas + lembretes)
```

- As regras de quem vê o quê ficam no banco (RLS). O app só usa a chave publicável.
- `paid_by` e `created_by` são definidos pelo banco, não pelo app.
- O push sai do banco, então funciona mesmo se a despesa for criada pelo painel ou se o app fechar logo depois de salvar.
- Parcelas são despesas normais ligadas por `installment_group`; as RPCs de lote desligam o aviso por linha e mandam um aviso único.

### Estrutura

```
index.ts                 entrada: registra widget e tarefa de push em segundo plano, depois o Expo Router
src/app/                 telas (Expo Router)
  (tabs)/                Despesas, Resumo, Fixas, Casa
  expense/               nova/editar despesa e detalhe
  recurring/edit.tsx     editar conta fixa
  perfil.tsx             Meu perfil
src/components/          interface (botões, campos, gráficos, cabeçalho, barra fixa)
src/hooks/data.ts        consultas, mutações e Realtime (TanStack Query)
src/lib/                 Supabase, push, formatação, estatísticas do resumo, tema
src/providers/           sessão e perfil, mês selecionado, preferência de tema
src/widget/              dados, layout e atualização dos widgets
supabase/migrations/     esquema, RLS, RPCs, storage, triggers, cron
supabase/functions/      notify e daily (Deno)
```

## Pré-requisitos

- Node 20 ou mais novo (testado com 22 e 24)
- Java 17 (`sdk default java 17.0.10-tem`)
- Android Studio com Android SDK (API 37), Build-Tools 37.0.0, NDK 27.1.12297006, CMake e um emulador com imagem **Google Play** (arm64 no Mac M)
- No `~/.zshrc`:
  ```bash
  export ANDROID_HOME=$HOME/Library/Android/sdk
  export PATH=$PATH:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator
  ```
- Contas gratuitas no Supabase, Firebase (plano Spark) e Expo

## Configuração

### 1. Supabase

1. Crie o projeto. Em **Authentication > Sign In / Providers > Email**, desligue **Confirm email**.
2. Em **Database > Extensions**, ative `pg_net` e `pg_cron`.
3. Aplique as migrations:
   ```bash
   npx supabase login
   npx supabase link --project-ref SEU_REF
   npx supabase db push --remote
   ```
4. Crie os segredos no **SQL Editor** (use o mesmo segredo nos dois lugares; gere com `openssl rand -hex 32`):
   ```sql
   select vault.create_secret('https://SEU_REF.supabase.co/functions/v1', 'functions_base_url');
   select vault.create_secret('SEU_SEGREDO', 'webhook_secret');
   ```
5. Publique as funções:
   ```bash
   npx supabase secrets set WEBHOOK_SECRET=SEU_SEGREDO --project-ref SEU_REF
   npx supabase functions deploy notify --no-verify-jwt --project-ref SEU_REF
   npx supabase functions deploy daily --no-verify-jwt --project-ref SEU_REF
   ```

### 2. App

```bash
npm install
cp .env.example .env
```

Preencha no `.env` a URL do projeto e a chave **publishable** (`sb_publishable_...`). Nunca coloque a chave secreta no app.

### 3. Push (Firebase + EAS)

1. No Firebase, crie um app Android com o pacote `br.com.contasdecasa` e salve o `google-services.json` na raiz do projeto (ele está no `.gitignore`).
2. Em **Configurações do projeto > Contas de serviço**, gere uma chave privada. Ela **não** entra no projeto.
3. Vincule o EAS e envie a chave:
   ```bash
   npx eas-cli@latest login
   npx eas-cli@latest init
   npx eas-cli@latest credentials
   ```
   Android › development › Google Service Account › Push Notifications (FCM V1) › Set up, e aponte para o arquivo baixado.

## Rodando no emulador

```bash
npx expo prebuild --clean --platform android
npx expo run:android
```

Depois disso, no dia a dia basta `npx expo start` e apertar `a`.

Rode o `prebuild --clean` de novo sempre que mudar algo nativo: `app.json`, `app.config.ts`, ícones, `google-services.json` ou um pacote com código nativo. A pasta `android/` é gerada e não deve ser editada à mão.

## Gerando o APK

### Opção A: no próprio Mac (recomendado para uso a dois)

Usa o `.env` e o `google-services.json` que já estão na pasta.

```bash
npx expo prebuild --clean --platform android
cd android
./gradlew assembleRelease
```

O APK fica em `android/app/build/outputs/apk/release/app-release.apk`. Mande para o outro celular (WhatsApp, Drive, cabo) e instale permitindo "fontes desconhecidas".

Ele é assinado com a chave de depuração do projeto. Para instalar uma versão nova por cima, gere sempre no mesmo computador; se a assinatura mudar, é preciso desinstalar o app antes.

### Opção B: na nuvem do EAS

O `.env` e o `google-services.json` não sobem para o EAS (estão no `.gitignore`), então cadastre-os como variáveis do ambiente `preview` uma vez:

```bash
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_SUPABASE_URL --value "https://SEU_REF.supabase.co" --visibility plaintext
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_SUPABASE_KEY --value "sb_publishable_..." --visibility plaintext
npx eas-cli@latest env:create --environment preview --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility secret
npx eas-cli@latest build --platform android --profile preview
```

No fim, o EAS mostra um link e um QR code para baixar o APK. A chave de assinatura fica guardada no EAS.

## Testando

```sql
-- Token de push salvo para cada pessoa
select display_name, expo_push_token from members;

-- Respostas das chamadas que o banco fez às funções
select status_code, content::text, created from net._http_response order by created desc limit 5;

-- Rodar a rotina diária agora (contas fixas + lembretes)
select public.call_edge_function('daily', '{}'::jsonb);
```

Os logs das funções ficam em **Edge Functions > notify / daily > Logs**. Para um teste rápido de push, cole o token em **expo.dev/notifications**.

Para o fluxo completo são precisos dois aparelhos com contas diferentes na mesma casa: quem faz a ação não recebe o próprio aviso.

## Problemas comuns

| Sintoma | Causa e solução |
|---|---|
| `Could not find the function ... in the schema cache` | Migrations não aplicadas: `npx supabase db push --remote` |
| `Default FirebaseApp is not initialized` | A pasta `android/` foi gerada antes do `google-services.json`: `npx expo prebuild --clean` |
| `expo_push_token` vazio | Permissão negada ou build antigo. Aba **Casa › Ativar notificações** |
| `db push` tenta o banco local | Falta `--remote` |
| Emulador não recebe push | Use uma imagem com **Google Play** |
| `No Android connected device found` | Ligue o emulador e confira com `adb devices` |

## Decisões e limites

- **Horário**: lembretes e "mês atual" usam America/Sao_Paulo. O cron está em UTC (`0 11 * * *` = 08:00).
- **Conta fixa editada** muda só os próximos lançamentos.
- **Parcela**: mudar o vencimento de uma não move as outras.
- **Fatura do cartão** não é lançada; só as contas da casa pagas no cartão, para não contar o mesmo gasto duas vezes.
- **Um aparelho por pessoa**: o token salvo é o do último celular em que a pessoa entrou.
- **Widget**: sem o push silencioso (por exemplo, em economia de bateria), o Android atualiza a cada 30 minutos.
- **Offline**: o app precisa de conexão para salvar; o widget mostra o último valor conhecido.
