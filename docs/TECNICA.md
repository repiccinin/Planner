# Documentação técnica do Planner 2027

Como o projeto funciona por dentro, onde mexer e como manter.
Para instalar do zero, siga o [README](../README.md). Para usar, veja o [guia](GUIA.md).

## Índice

- [Visão geral](#visão-geral)
- [Arquivos](#arquivos)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Banco de dados](#banco-de-dados)
- [Tela principal](#tela-principal)
- [Login e sincronização](#login-e-sincronização)
- [API do servidor](#api-do-servidor)
- [IAs](#ias)
- [Metas de estudo](#metas-de-estudo)
- [Segurança e privacidade](#segurança-e-privacidade)
- [Publicar e voltar atrás](#publicar-e-voltar-atrás)
- [Manutenção](#manutenção)
- [Como fazer mudanças comuns](#como-fazer-mudanças-comuns)
- [Diagnóstico](#diagnóstico)
- [Limitações conhecidas](#limitações-conhecidas)

## Visão geral

```mermaid
flowchart LR
  N["Navegador<br>index.html + nuvem.js"] -->|login, leitura e gravação| S["Supabase<br>Auth, Postgres, Realtime"]
  N -->|pedidos com o token do login| V["Funções na Vercel<br>/api"]
  V -->|confere o login| S
  V --> I["Gemini, Claude<br>ou outra IA"]
  V --> C["Catálogos de cursos<br>e YouTube"]
```

- **Sem etapa de compilação.** A tela é HTML, CSS e JavaScript puro, servida como está.
- **O navegador fala direto com o Supabase.** O servidor não lê nem grava os dados do planner.
- **O servidor existe para guardar as chaves** da IA e do YouTube e para buscar cursos.
- **O mesmo código roda na Vercel e no homelab.** `servidor.mjs` imita o que a Vercel oferece às funções.

Requisito: Node 22 ou mais novo. A única dependência em produção é `@anthropic-ai/sdk`.

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `public/index.html` | Estilos, telas, cálculos, formulários e textos dos pedidos à IA |
| `public/nuvem.js` | Login, leitura, gravação, atualização ao vivo e chamadas à API |
| `public/vendor/supabase.js` | Cópia local da biblioteca do Supabase para o navegador |
| `public/manifest.webmanifest` | Nome, cores e ícones do app instalado |
| `public/*.webp`, `public/*.png` | Cookie, Peach, céu e ícones |
| `api/config.js` | Entrega a configuração pública |
| `api/ia.js` | Recebe um pedido e devolve a resposta da IA |
| `api/cursos.js` | Recebe um tema e devolve cursos conferidos |
| `lib/acesso.js` | Confere o login e o e-mail |
| `lib/ias.js` | Conexão com cada IA |
| `lib/cursos.js` | Busca, ordenação, duração e conferência de cursos |
| `lib/pagina.js` | Abre páginas externas com proteção contra endereços internos |
| `servidor.mjs` | Servidor local e do homelab |
| `supabase/schema.sql` | Tabela, permissões e função de mesclagem |

## Variáveis de ambiente

No computador e no homelab, ficam no arquivo `.env`. Na Vercel, em **Settings > Environment Variables**.
Depois de mudar uma variável na Vercel, publique de novo.

| Variável | Obrigatória | Uso |
|---|---|---|
| `SUPABASE_URL` | Sim | Endereço do projeto |
| `SUPABASE_CHAVE_PUBLICA` | Sim | Chave `publishable` ou `anon`. Nunca `secret` nem `service_role` |
| `EMAILS_PERMITIDOS` | Para IA e cursos | E-mails com acesso, separados por vírgula |
| `GEMINI_API_KEY` | Não | Liga o Gemini |
| `GEMINI_MODELO` | Não | Modelo principal. Padrão: `gemini-3.8-flash` |
| `GEMINI_RAPIDO` | Não | Modelo de reserva. Padrão: `gemini-3.5-flash-lite` |
| `ANTHROPIC_API_KEY` | Não | Liga o Claude |
| `IA_URL`, `IA_MODELO` | Não | Ligam outra IA no formato `chat/completions`. As duas são necessárias |
| `IA_CHAVE`, `IA_NOME` | Não | Chave e nome mostrado dessa outra IA |
| `YOUTUBE_API_KEY` | Não | Inclui vídeos nos planos de estudo |
| `HOST`, `PORT` | Não | Só para `servidor.mjs`. Padrão: `127.0.0.1` e `3000` |

Sem `SUPABASE_URL` e `SUPABASE_CHAVE_PUBLICA`, o planner abre em **modo teste** e não salva nada.

## Banco de dados

Há uma tabela só, `public.registros`:

| Coluna | Tipo | Observação |
|---|---|---|
| `user_id` | `uuid` | Preenchida com o usuário do login. Apagar o usuário apaga os dados |
| `colecao` | `text` | `dias`, `metas`, `agenda`, `lanc`, `meses` ou `conf` |
| `id` | `text` | Até 100 caracteres |
| `dados` | `jsonb` | O conteúdo |
| `atualizado` | `timestamptz` | Última gravação |

A chave primária é `(user_id, colecao, id)`.

### Conteúdo de cada coleção

| Coleção | `id` | Campos em `dados` |
|---|---|---|
| `dias` | Data, `2027-03-18` | `h_<hábito>` (número, ou 1/0 em feito/não feito), `dormi`, `acordei`, `prio`, `priok`, `nota` |
| `metas` | Gerado | `titulo`, `area`, `atual`, `alvo`, `un` e, conforme o tipo, `estudo` ou `projeto` |
| `agenda` | Gerado | `titulo`, `data`, `hora`, `feito` |
| `lanc` | Gerado | `tipo` (`guardei` ou `entrou`), `valor`, `data`, `desc` |
| `meses` | Mês, `2027-03` | `bom`, `ruim`, `muda`, `foco`, `claude` (leitura da IA, qualquer que seja ela) |
| `conf` | Sempre `geral` | `nome`, `mGuardar`, `mEntrar`, `habitos`, `ia`, `assin`, `gostos`, `plano`, `planoEm`, `dica_<hábito>` |

**`metas.estudo`** tem `resumo`, `hora`, `min`, `dias` (0 é domingo) e `aulas`. Cada aula:

| Campo | Significado |
|---|---|
| `t`, `d`, `ok` | Título, data e se foi concluída |
| `k` | `assinatura`, `gratuito`, `pratica` ou `livre` (sem curso) |
| `u`, `c`, `f` | Link, nome do curso e plataforma |
| `m`, `e` | Duração em minutos, e se é estimada |
| `p` | Trecho do curso naquele dia, `[início, fim]` em minutos |
| `s` | Minutos que sobram para praticar |
| `x` | Outros cursos no mesmo dia, até dois |
| `b` | Termos para a busca no Google |

**`metas.projeto`** tem `ideia`, `ferramentas`, `pedido` e `passos` (`t` e `ok`).

**`conf.habitos`** guarda só o que foi alterado nos hábitos iniciais, mais os hábitos criados.
`off` esconde o hábito e `fim` marca um hábito apagado. O histórico em `dias` continua lá.

### Permissões e gravação

- **RLS** ligado: cada pessoa lê e altera só as próprias linhas. Quem não fez login não acessa a tabela.
- **`mesclar_registro`** junta os campos enviados aos que já existem (`dados || novos`). Assim, a água marcada no celular não apaga a anotação feita no computador.
- A mesclagem é só no primeiro nível. Listas e objetos internos, como `estudo` e `habitos`, são trocados inteiros: vale a última gravação.
- `schema.sql` pode ser rodado mais de uma vez.

## Tela principal

Tudo está em `public/index.html`, em um bloco de script. As partes, na ordem:

| Parte | O que contém |
|---|---|
| Estado | `D` guarda as seis coleções em memória. `BASE` traz os sete hábitos iniciais |
| Gravação | `save`, `flush` e `drop` |
| Desenho | Componentes (`ring`, `hring`, `pet`, `kpi`) e o objeto `V`, com uma função por tela |
| Formulários | O objeto `F`, com um formulário por tipo |
| IA | `facts` monta os dados, `Q` os pedidos e `RULES` as regras |
| Estudos e projetos | `estudar`, `lerPlano`, `encaixa`, `cabe`, `sortear`, `lerProjeto` |
| Ações | Um ouvinte de cliques que lê `data-a` e outro de campos que lê `data-c` |
| Início | `connect` e `start` |

O endereço guarda a tela aberta, como `/#metas`.

### Como uma mudança é salva

1. `save(coleção, id, campos)` altera `D` na hora e agenda a gravação para 350 ms depois.
2. Toques seguidos no mesmo registro viram uma gravação só.
3. `flush` grava um registro de cada vez. Se falhar, tenta de novo a cada 6 segundos.
4. `draw` redesenha a tela. Se a pessoa estiver digitando, espera ela sair do campo.

### Regras de cálculo

| Conta | Regra |
|---|---|
| Dia | Hábitos cumpridos ÷ hábitos previstos para aquele dia da semana |
| Estrela de Cookie | Dia com 80% ou mais |
| Consistência do mês | Média dos dias, do dia 1 até hoje |
| Sequência | Dias seguidos cumpridos. Folga e hoje em branco não quebram; "Não foi hoje" zera |
| Ritmo da meta | Quanto falta ÷ meses restantes, contando o atual |
| Traço rosa | Parte de 2027 que já passou |

Os cálculos usam a configuração atual dos hábitos, inclusive para dias passados.

## Login e sincronização

`nuvem.js` cria `window.claude` com a mesma forma usada quando o planner roda dentro do claude.ai.
Por isso, `index.html` não sabe se está falando com o Supabase. Se `window.claude` já existir, o arquivo não faz nada.

| Função | Devolve |
|---|---|
| `use('db')` | Leitura e gravação das coleções |
| `use('user')` | O `id` do usuário |
| `use('sample')` | A função que pergunta à IA, com a lista `ias`, ou `null` |
| `cursos(dados, sinal)` | Resposta de `/api/cursos` |
| `sair()` | Encerra a sessão |

1. A página pede `/api/config` e abre a sessão. Sem sessão, mostra o formulário de login.
2. As seis coleções são lidas em páginas de 1.000 linhas.
3. Qualquer mudança na tabela, avisada pelo Realtime, relê as coleções.
4. Voltar para a aba também relê tudo.
5. Se algo for gravado durante uma leitura, ela é descartada e refeita.

## API do servidor

### `GET /api/config`

Pública. Devolve `url`, `chave` (a pública) e `ias`, com `id` e `nome`. Nunca inclui chaves secretas.

### `POST /api/ia`

Cabeçalho `Authorization: Bearer <token do login>`.

```json
{ "pedido": "texto do pedido", "ia": "gemini" }
```

Resposta: `{ "text": "...", "truncated": false }`. Limite de 60.000 caracteres e 120 segundos.
Se `ia` não existir, responde a primeira da lista.

### `POST /api/cursos`

Mesmo cabeçalho. Limite de 90 segundos.

```json
{ "tema": "Python", "assin": "Alura", "gratis": true, "iniciante": true }
```

Resposta:

```json
{
  "cursos": [{ "t": "título", "f": "plataforma", "k": "gratuito", "u": "https://...", "m": 60 }],
  "sem": ["Alura"]
}
```

`e` indica duração estimada. `base` diz que o item serve só como base para o tema.
`sem` lista as assinaturas consultadas que não têm curso do tema.

### Códigos de erro

| Código | Significado |
|---|---|
| 400 | Pedido vazio, longo demais ou inválido |
| 403 | Sem login, ou e-mail fora de `EMAILS_PERMITIDOS` |
| 405 | Método diferente de `POST` |
| 413 | Corpo grande demais (só em `servidor.mjs`; a Vercel tem limite próprio) |
| 429 | A IA atingiu o limite de uso |
| 502 | A IA ou a busca falhou. Em `/api/ia`, `motivo` traz o código original |
| 503 | Falta configurar as variáveis |

## IAs

`lib/ias.js` só oferece IAs quando `EMAILS_PERMITIDOS` está preenchida.
A ordem é Gemini, Claude e a compatível. A primeira é a padrão.

**Gemini.** Usa o endereço compatível com `chat/completions`.

1. Começa pelo modelo principal.
2. Se ele falhar ou passar de 8 segundos, o modelo rápido entra junto. Vale a primeira resposta.
3. Uma terceira tentativa, também no modelo rápido, entra se a segunda falhar ou passar de mais 24 segundos.
4. Erros 400, 401, 402 e 403 do modelo principal param tudo, porque repetir não resolve.
5. O limite total é de 90 segundos.

**Claude.** Usa o SDK oficial com `claude-opus-5-6` e esforço baixo.

**Outra IA.** Qualquer serviço no formato `chat/completions`, como Ollama ou OpenRouter.
Um Ollama no homelab não é alcançado pela Vercel, a menos que esteja acessível pela internet.
O caminho mais simples é rodar o planner também no homelab.

Sem IA configurada, a tela oferece copiar o pedido e colar a resposta.

## Metas de estudo

O modelo de linguagem não fornece links direto para o plano. Ele escolhe números de uma lista conferida.

```mermaid
flowchart TD
  A["Tema, nível e tempo"] --> B["/api/cursos lê os catálogos"]
  B --> C["Ordena pelo tema e abre as páginas"]
  C --> D{"Menos de 10 itens?"}
  D -->|sim| E["DEV e páginas sugeridas pela IA,<br>só as que passam na conferência"]
  D -->|não| F["Lista numerada, com duração"]
  E --> F
  F --> G["A IA escolhe itens e a ordem"]
  G --> H["O planner divide pelo tempo diário<br>e calcula as datas"]
```

### Fontes

| Fonte | De onde vem | Quando entra |
|---|---|---|
| Alura | Mapas do site (cursos e formações) | Se estiver nas assinaturas |
| DIO | Mapa do site | Assinatura ou gratuitos |
| Microsoft Learn | API do catálogo | Gratuitos |
| freeCodeCamp em português | Mapa do site | Gratuitos |
| YouTube | API oficial | Gratuitos, com `YOUTUBE_API_KEY` |
| DEV Community | API pública | Gratuitos, com poucos resultados |
| Páginas sugeridas pela IA | Conferidas uma a uma | Gratuitos, com poucos resultados |

Os catálogos ficam em memória por 12 horas e as páginas conferidas por 24 horas.
Na Vercel, essa memória some quando a função é reiniciada.

### Conferência

- **Catálogos:** a página é aberta para confirmar que existe e pegar título e duração. Se o site estiver fora do ar ou demorar, o item do catálogo é mantido sem conferência.
- **Sugestões da IA:** a página precisa abrir, falar do tema no título e ser diferente da página de erro do site. Links da Alura e da DIO sugeridos pela IA são recusados: só valem os do catálogo.

### Duração e encaixe

A duração vem da plataforma. Em artigos, é estimada em 150 palavras por minuto.

- `partes`: quantas sessões um curso ocupa. Até 15% de sobra cabe na última.
- `encaixa`: divide os longos e junta até três curtos no mesmo dia.
- `cabe`: retira cursos inteiros até caber nas sessões pedidas.
- `sessoes`: transforma os dias da semana em datas.

## Segurança e privacidade

- **Chaves secretas** ficam só no servidor. `.env` está no `.gitignore`.
- **URL e chave pública do Supabase** aparecem no navegador por projeto. A proteção vem do login e do RLS.
- **Cadastro de novos usuários** deve ficar desligado no Supabase.
- **`EMAILS_PERMITIDOS`** impede que outra pessoa gaste a cota da IA. A conferência usa o token no Supabase, em `lib/acesso.js`.
- **Páginas externas** (`lib/pagina.js`): só HTTPS, sem porta nem senha no endereço, só IPs públicos, até três redirecionamentos conferidos e tamanho limitado. O IP é conferido antes da conexão, mas a conexão resolve o nome de novo, então a proteção não é absoluta.
- **Texto na tela** passa por `esc`, que evita HTML injetado. Mantenha isso em qualquer tela nova.
- **Registros do servidor** trazem só o tipo da falha, sem o conteúdo dos pedidos.
- **O que vai para a IA** está listado no [guia](GUIA.md#o-que-é-enviado-para-a-ia). Se mudar `facts()`, atualize o guia.
- **Google Fonts** é carregado de fora, então o Google recebe o IP de quem abre a página.

O repositório é público. Não coloque nele cópias de dados, e-mails, chaves ou capturas com dados reais.

## Publicar e voltar atrás

Todo envio para o ramo `main` publica o site sozinho na Vercel.

1. Teste no computador com `npm start` e abra http://localhost:3000.
2. Confira o que mudou com `git status` e `git diff`.
3. Faça o commit e envie para `main`.
4. Abra o site e verifique a tela alterada.

O teste local usa o mesmo Supabase se o `.env` tiver as mesmas chaves. Nesse caso, o que você marcar vai para os dados reais.
Para testar sem risco, deixe `SUPABASE_URL` vazia e use o modo teste.

**Para voltar atrás**, na Vercel, abra **Deployments**, escolha a versão anterior e use **Instant Rollback**.
Depois, corrija também o código, com `git revert` do commit e um novo envio.

Voltar o código não desfaz mudanças nos dados.

## Manutenção

### Limites dos serviços

Valores consultados em dezembro de 2026. Podem mudar.

| Serviço | Limite | Fonte |
|---|---|---|
| Supabase gratuito | Pausa após 7 dias com pouco uso. Pode ser reativado por até 1 ano | [Pausa de projetos](https://supabase.com/docs/guides/platform/free-project-pausing) |
| Supabase gratuito | Sem cópias automáticas | [Preços](https://supabase.com/pricing) |
| YouTube | 100 buscas por dia. Cada tema novo usa duas | [Cota](https://developers.google.com/youtube/v3/determine_quota_cost) |
| Gemini | Varia por modelo e por projeto | Painel do Google AI Studio |

### Ver quantos registros existem

No **SQL Editor** do Supabase:

```sql
select colecao, count(*), max(atualizado)
from public.registros
group by colecao
order by colecao;
```

### Restaurar uma cópia

A cópia vem de **Do seu jeito > Copiar meus dados**.

1. No planner, copie os dados atuais antes de mexer.
2. Feche o planner em todos os aparelhos.
3. No **SQL Editor** do Supabase, cole o comando abaixo.
4. Troque `voce@exemplo.com` pelo e-mail do login e `COLE_AQUI` pelo texto da cópia.
5. Rode e abra o planner.

```sql
insert into public.registros (user_id, colecao, id, dados)
select u.id, c.key, d.key, d.value
from auth.users u,
     jsonb_each($copia$COLE_AQUI$copia$::jsonb) c,
     jsonb_each(c.value) d
where u.email = 'voce@exemplo.com'
on conflict (user_id, colecao, id)
do update set dados = excluded.dados, atualizado = now();
```

O comando repõe os registros da cópia e sobrescreve os que têm o mesmo `id`. Registros criados depois da cópia continuam lá.

### Atualizar dependências

`npm outdated` mostra o que está velho. A biblioteca do navegador é uma cópia: depois de atualizar
`@supabase/supabase-js`, copie de novo o arquivo e teste o login.

```powershell
Copy-Item node_modules/@supabase/supabase-js/dist/umd/supabase.js public/vendor/supabase.js
```

### Trocar uma chave

Crie a nova, atualize na Vercel e no `.env`, publique de novo, teste e só então apague a antiga.

## Como fazer mudanças comuns

**Trocar o modelo do Gemini.** Preencha `GEMINI_MODELO` ou `GEMINI_RAPIDO` e publique de novo. Não precisa mexer no código.

**Adicionar um hábito inicial.** Inclua um item em `BASE` e, se quiser um desenho próprio, em `LOOK`. Não mude o `id` depois: o histórico depende dele.

**Mudar os textos dos pedidos à IA.** Edite `RULES` e `Q`. Nos estudos e projetos, o formato JSON pedido precisa combinar com `lerPlano` e `lerProjeto`.

**Adicionar uma tela.**

1. Inclua o nome em `VIEWS` e o desenho em `ICON`.
2. Crie a função com o mesmo nome em `V`.
3. Escolha a imagem em `BICHO`.

**Adicionar uma plataforma de cursos.** Se ela tiver um mapa do site público, inclua um item em `FONTES`, em `lib/cursos.js`. Confira antes se os termos de uso permitem.

**Adicionar uma coleção.** Inclua o nome no objeto `D`, atualize `schema.sql` e rode no Supabase **antes** de publicar o código.
Rodar só o `schema.sql` não basta, porque a tabela já existe. Use, com a lista completa:

```sql
alter table public.registros drop constraint registros_colecao_check;
alter table public.registros add constraint registros_colecao_check
  check (colecao in ('dias','metas','agenda','lanc','meses','conf','treinos'));
```

**Usar em outro ano.** O ano 2027 está fixo em `index.html` (contagem do dia, mapa do ano, ritmo das metas e textos). Procure por `2027`. Os dados não precisam mudar.

## Diagnóstico

Nas mensagens de IA, o `motivo` entre parênteses indica a causa.

| Sintoma | Onde olhar |
|---|---|
| Modo teste no site | `/api/config` deve trazer `url` e `chave`. Se vierem vazias, faltam variáveis ou um novo deploy |
| Não consigo entrar | Usuário confirmado em **Authentication > Users** e projeto ativo no Supabase |
| "Não foi autorizado neste planner" | `EMAILS_PERMITIDOS` com o mesmo e-mail do login |
| "Nenhuma IA está ligada" | `GEMINI_API_KEY` e `EMAILS_PERMITIDOS`, seguidas de um novo deploy |
| Motivo 400 ou 401 | Chave copiada com erro ou apagada |
| Motivo 402 ou 403 | Avisos do projeto no Google AI Studio |
| Motivo 404 | O modelo saiu do ar. Troque `GEMINI_MODELO` |
| Motivo 429 ou limite de uso | Cota da IA |
| Estudos sem vídeos | API do YouTube ativada no Google Cloud, chave e cota do dia |
| Uma plataforma parou de aparecer | O mapa do site pode ter mudado. Procure `Busca falhou` nos registros |
| Mudança não aparece no outro aparelho | Volte para a aba. Se resolver, confira se `registros` está no Realtime |

Os registros das funções ficam na Vercel, em **Logs**. No computador, aparecem na janela onde você rodou `npm start`.

## Limitações conhecidas

- Não funciona sem internet e não envia notificações.
- Não há testes automáticos no repositório.
- A restauração da cópia é manual.
- Se dois aparelhos mudarem o mesmo plano de estudo quase juntos, vale a última gravação.
- A IA recebe só texto, sem imagens nem PDF.
- Udemy, Coursera e outras plataformas não têm busca.
- No topo da proposta de estudo, o número de aulas é contado antes da divisão dos cursos longos. A meta criada usa o número certo.
