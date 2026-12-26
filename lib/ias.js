import Anthropic from '@anthropic-ai/sdk';

const erro = codigo => Object.assign(new Error('IA respondeu ' + codigo), { codigo });

// Formato "chat/completions", aceito pelo Gemini, OpenAI, OpenRouter, Ollama e outros.
async function compativel({ url, chave, modelo, extra = {}, limite = 55_000 }, pedido) {
  const r = await fetch(url.replace(/\/+$/, '') + '/chat/completions', {
    method: 'POST',
    signal: AbortSignal.timeout(limite),
    headers: { 'content-type': 'application/json', ...(chave && { authorization: 'Bearer ' + chave }) },
    body: JSON.stringify({ model: modelo, messages: [{ role: 'user', content: pedido }], ...extra })
  });
  if (!r.ok) throw erro(r.status);
  const escolha = (await r.json()).choices?.[0];
  const text = escolha?.message?.content;
  if (typeof text !== 'string' || !text.trim()) throw erro('vazio');
  return { text, truncated: escolha.finish_reason === 'length' };
}

// O Gemini às vezes está sobrecarregado: tenta de novo e depois usa o modelo reserva.
// Chave ou pedido recusados (400 a 403) não melhoram com nova tentativa.
async function gemini(env, pedido) {
  const principal = env.GEMINI_MODELO || 'gemini-3.8-flash';
  const reserva = env.GEMINI_RESERVA || 'gemini-3.6-flash';
  const fim = Date.now() + 52_000;
  let ultimo;
  for (const [i, modelo] of [principal, principal, reserva].entries()) {
    // Limite de uso, modelo inexistente ou demora: vai direto para a reserva.
    if (i === 1 && [429, 404, 'demorou'].includes(ultimo.codigo)) continue;
    if (i === 1) await new Promise(r => setTimeout(r, 1000));
    const resta = fim - Date.now();
    if (resta < 3000) break;
    try {
      return await compativel({
        url: 'https://generativelanguage.googleapis.com/v1beta/openai',
        chave: env.GEMINI_API_KEY, modelo, extra: { reasoning_effort: 'low' }, limite: Math.min(resta, 30_000)
      }, pedido);
    } catch (e) {
      ultimo = e.codigo ? e : erro(e.name === 'TimeoutError' ? 'demorou' : 'sem conexão');
      console.error('Gemini falhou:', modelo, ultimo.codigo);
      if ([400, 401, 402, 403].includes(ultimo.codigo)) break;
    }
  }
  throw ultimo;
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
