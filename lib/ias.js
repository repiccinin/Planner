import Anthropic from '@anthropic-ai/sdk';

const erro = codigo => Object.assign(new Error('IA respondeu ' + codigo), { codigo });

// Formato "chat/completions", aceito pelo Gemini, OpenAI, OpenRouter, Ollama e outros.
async function compativel({ url, chave, modelo, extra = {}, sinal = AbortSignal.timeout(55_000) }, pedido) {
  const r = await fetch(url.replace(/\/+$/, '') + '/chat/completions', {
    method: 'POST',
    signal: sinal,
    headers: { 'content-type': 'application/json', ...(chave && { authorization: 'Bearer ' + chave }) },
    body: JSON.stringify({ model: modelo, messages: [{ role: 'user', content: pedido }], ...extra })
  });
  if (!r.ok) throw erro(r.status);
  const escolha = (await r.json()).choices?.[0];
  const text = escolha?.message?.content;
  if (typeof text !== 'string' || !text.trim()) throw erro('vazio');
  return { text, truncated: escolha.finish_reason === 'length' };
}

// O modelo principal pode levar mais de um minuto. Se ele demorar ou falhar, o modelo
// rápido entra junto e vale a primeira resposta que chegar.
export function gemini(env, pedido, { espera = 8_000, limite = 90_000 } = {}) {
  const principal = env.GEMINI_MODELO || 'gemini-3.8-flash';
  const rapido = env.GEMINI_RAPIDO || 'gemini-3.5-flash-lite';
  const fila = [principal, rapido, rapido];
  const corta = new AbortController();
  return new Promise((resolve, reject) => {
    let ativos = 0, falha, relogio;
    const fim = (acao, valor) => { clearTimeout(relogio); clearTimeout(prazo); acao(valor); corta.abort(); };
    const prazo = setTimeout(() => fim(reject, falha || erro('demorou')), limite);
    const proximo = () => {
      clearTimeout(relogio);
      const modelo = fila.shift();
      if (!modelo) return;
      if (fila.length) relogio = setTimeout(proximo, fila.length === 2 ? espera : espera * 3);
      ativos++;
      const inicio = Date.now();
      compativel({
        url: 'https://generativelanguage.googleapis.com/v1beta/openai',
        chave: env.GEMINI_API_KEY, modelo, sinal: corta.signal,
        extra: { reasoning_effort: modelo.includes('flash-lite') ? 'minimal' : 'low' }
      }, pedido).then(resposta => fim(resolve, resposta), e => {
        if (corta.signal.aborted) return;
        ativos--;
        const atual = e.codigo ? e : erro('sem conexão');
        console.error('Gemini falhou:', modelo, atual.codigo, Date.now() - inicio + ' ms');
        falha ||= atual;
        // Chave, pedido ou projeto recusados não melhoram com nova tentativa.
        if (modelo === principal && [400, 401, 402, 403].includes(atual.codigo)) return fim(reject, atual);
        if (fila.length) proximo(); else if (!ativos) fim(reject, falha);
      });
    };
    proximo();
  });
}

async function claude(pedido) {
  const client = new Anthropic({ timeout: 55_000, maxRetries: 0 });
  try {
    const r = await client.beta.messages.create({
      model: 'claude-opus-5-6',
      max_tokens: 16000,
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages: [{ role: 'user', content: pedido }]
    });
    const text = r.content.filter(b => b.type === 'text').map(b => b.text).join('');
    if (r.stop_reason === 'refusal' || !text.trim()) throw erro('vazio');
    return { text, truncated: r.stop_reason === 'max_tokens' };
  } catch (e) {
    if (e instanceof Anthropic.APIError) throw erro(e.status || 'sem conexão');
    throw e;
  }
}

// Só aparecem no planner as IAs configuradas. A primeira da lista é a padrão.
export function ias(env = process.env) {
  if (!env.EMAILS_PERMITIDOS) return [];
  const lista = [];
  if (env.GEMINI_API_KEY) lista.push({
    id: 'gemini', nome: 'Gemini',
    perguntar: p => gemini(env, p)
  });
  if (env.ANTHROPIC_API_KEY) lista.push({ id: 'claude', nome: 'Claude', perguntar: claude });
  if (env.IA_URL && env.IA_MODELO) lista.push({
    id: 'outra', nome: env.IA_NOME || env.IA_MODELO,
    perguntar: p => compativel({ url: env.IA_URL, chave: env.IA_CHAVE, modelo: env.IA_MODELO }, p)
  });
  return lista;
}
