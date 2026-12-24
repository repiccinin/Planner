import Anthropic from '@anthropic-ai/sdk';

const erro = codigo => Object.assign(new Error('IA respondeu ' + codigo), { codigo });

// Formato "chat/completions", aceito pelo Gemini, OpenAI, OpenRouter, Ollama e outros.
async function compativel({ url, chave, modelo, extra = {} }, pedido) {
  const r = await fetch(url.replace(/\/+$/, '') + '/chat/completions', {
    method: 'POST',
    signal: AbortSignal.timeout(55_000),
    headers: { 'content-type': 'application/json', ...(chave && { authorization: 'Bearer ' + chave }) },
    body: JSON.stringify({ model: modelo, messages: [{ role: 'user', content: pedido }], ...extra })
  });
  if (!r.ok) throw erro(r.status);
  const escolha = (await r.json()).choices?.[0];
  const text = escolha?.message?.content;
  if (typeof text !== 'string' || !text.trim()) throw erro('vazio');
  return { text, truncated: escolha.finish_reason === 'length' };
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
    perguntar: p => compativel({
      url: 'https://generativelanguage.googleapis.com/v1beta/openai',
      chave: env.GEMINI_API_KEY, modelo: env.GEMINI_MODELO || 'gemini-3.8-flash', extra: { reasoning_effort: 'low' }
    }, p)
  });
  if (env.ANTHROPIC_API_KEY) lista.push({ id: 'claude', nome: 'Claude', perguntar: claude });
  if (env.IA_URL && env.IA_MODELO) lista.push({
    id: 'outra', nome: env.IA_NOME || env.IA_MODELO,
    perguntar: p => compativel({ url: env.IA_URL, chave: env.IA_CHAVE, modelo: env.IA_MODELO }, p)
  });
  return lista;
}
