import { autorizado } from '../lib/acesso.js';
import { cursos } from '../lib/cursos.js';
import { ias } from '../lib/ias.js';

export const config = { maxDuration: 90 };

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'use POST' });
  if (!process.env.EMAILS_PERMITIDOS || !process.env.SUPABASE_URL) return res.status(503).json({ erro: 'não configurado' });
  try {
    if (!await autorizado(req)) return res.status(403).json({ erro: 'sem permissão' });
    const { tema, assin, gratis, iniciante } = req.body || {};
    if (typeof tema !== 'string' || !tema.trim() || tema.length > 200) return res.status(400).json({ erro: 'pedido inválido' });
    return res.status(200).json(await cursos({ tema, assin: String(assin || '').slice(0, 400), gratis: gratis !== false, iniciante: iniciante !== false }, { perguntar: ias()[0]?.perguntar }));
  } catch (e) {
    console.error('Falha ao procurar cursos:', e.name);
    return res.status(502).json({ erro: 'falha ao procurar cursos' });
  }
}
