# Planner 2027

Planner pessoal com hábitos, metas, agenda, dinheiro e revisão do mês.
Feito em HTML, CSS e JavaScript, com dados no Supabase.

- [Guia de uso](docs/GUIA.md): como usar cada tela.
- [Documentação técnica](docs/TECNICA.md): como funciona, manutenção e solução de problemas.

Abaixo, a instalação do zero.

| Pasta | O que tem |
|---|---|
| `public/index.html` | As telas e a lógica do planner |
| `public/nuvem.js` | Login e gravação no Supabase |
| `supabase/schema.sql` | Tabela e regras de acesso |
| `api/` | Configuração pública e chamada à IA |
| `lib/ias.js` | Lista de IAs aceitas |
| `docs/` | Guia de uso e documentação técnica |
| `servidor.mjs` | Servidor para testar no computador ou usar no homelab |

## 1. Supabase

1. Crie um projeto em supabase.com.
2. No **SQL Editor**, cole o conteúdo de `supabase/schema.sql` e rode.
3. Em **Authentication > Users**, adicione o seu usuário com e-mail e senha, já confirmado.
4. Nas configurações de **Authentication**, desligue o cadastro de novos usuários.
5. Nas configurações da API, copie a **URL do projeto** e a **chave pública** (`publishable` ou `anon`).
   Nunca use a chave `secret` ou `service_role` aqui.

## 2. Testar no computador

Copie `.env.example` para `.env`, preencha `SUPABASE_URL` e `SUPABASE_CHAVE_PUBLICA` e rode:

```powershell
npm install
npm start
```

Abra http://localhost:3000.

## 3. Vercel

1. Importe o repositório do GitHub. Em **Framework Preset**, use **Other**.
2. Em **Environment Variables**, crie `SUPABASE_URL` e `SUPABASE_CHAVE_PUBLICA`.
3. Publique. No celular, abra o endereço e use "Adicionar à tela inicial".

Mudou uma variável? Publique de novo para ela valer.

## 4. IA das dicas (opcional)

Sem configurar nada, o botão "Pedir à IA" monta o pedido para você copiar e colar no app do Gemini,
do ChatGPT ou de outra IA. Dá para trazer a resposta de volta para o planner.

Para a resposta chegar direto, crie as variáveis na Vercel (ou no `.env`):

| Variável | Para quê |
|---|---|
| `EMAILS_PERMITIDOS` | Obrigatória: o seu e-mail de login. Só ele pode usar a IA |
| `GEMINI_API_KEY` | Liga o Gemini. A chave é criada no Google AI Studio |
| `ANTHROPIC_API_KEY` | Liga o Claude. Cobrada por uso, à parte da assinatura |
| `YOUTUBE_API_KEY` | Opcional: inclui vídeos do YouTube nos planos de estudo (YouTube Data API v3) |
| `IA_URL`, `IA_MODELO`, `IA_CHAVE`, `IA_NOME` | Liga outra IA compatível com `chat/completions` |

Com mais de uma, escolha quem responde em **Do seu jeito**.

No nível gratuito, o Google informa que usa o conteúdo enviado para melhorar os produtos dele; no pago, não.
As dicas enviam hábitos, metas, agenda e valores do mês. Nunca coloque as chaves no GitHub.

### Links das aulas

Antes de pedir um plano de estudo, o planner procura cursos nos catálogos públicos da Alura e da DIO
(se estiverem nas suas assinaturas; a DIO também entra como gratuita), do Microsoft Learn e do freeCodeCamp
em português. Se o tema for raro, a IA sugere outras páginas gratuitas e o servidor abre cada uma: só entra
a que existe e cita o tema no título. A IA monta o plano escolhendo números dessa lista.
A duração vem da própria plataforma (em artigos, é estimada pelo tamanho do texto). O planner divide os cursos
longos pelos minutos por dia, junta os curtos e deixa de fora o que não couber nas semanas escolhidas.
Aula sem página confirmada aparece como "Nenhum curso confirmado", com "Procurar no Google". A busca também exige `EMAILS_PERMITIDOS`.

## 5. Homelab

Precisa de Node 22 ou mais novo. Use o mesmo `.env` com `HOST=0.0.0.0` e rode `npm install` e `npm start`.
Coloque HTTPS na frente antes de acessar de fora da sua rede. Os dados continuam no Supabase;
para trazê-los também, instale o Supabase no homelab e troque a URL e a chave.
