import { autorizado } from '../lib/acesso.js';
import { ias } from '../lib/ias.js';

export const config = { maxDuration: 120 };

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
