import { ias } from '../lib/ias.js';

export const config = { maxDuration: 120 };

// Só responde a quem entrou no planner com um e-mail de EMAILS_PERMITIDOS.
async function autorizado(req) {
  const autorizacao = req.headers.authorization || '';
  if (!autorizacao.startsWith('Bearer ')) return false;
  const r = await fetch(process.env.SUPABASE_URL + '/auth/v1/user', {
    headers: { authorization: autorizacao, apikey: process.env.SUPABASE_CHAVE_PUBLICA }
  });
  if (!r.ok) return false;
  const { email } = await r.json();
  const lista = (process.env.EMAILS_PERMITIDOS || '').toLowerCase().split(',').map(e => e.trim()).filter(Boolean);
  return Boolean(email) && lista.includes(email.toLowerCase());
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'use POST' });
  const lista = ias();
  if (!lista.length || !process.env.SUPABASE_URL) return res.status(503).json({ erro: 'não configurado' });
  try {
    if (!await autorizado(req)) return res.status(403).json({ erro: 'sem permissão' });
    const { pedido, ia } = req.body || {};
    if (typeof pedido !== 'string' || !pedido.trim() || pedido.length > 60000) return res.status(400).json({ erro: 'pedido inválido' });
    const escolhida = lista.find(i => i.id === ia) || lista[0];
    return res.status(200).json(await escolhida.perguntar(pedido));
  } catch (e) {
    console.error('Falha ao chamar a IA:', e.codigo || e.name);
    return res.status(e.codigo === 429 ? 429 : 502).json({ erro: 'falha ao chamar a IA', motivo: String(e.codigo || (e.name === 'TimeoutError' ? 'demorou' : 'sem conexão')) });
  }
}
