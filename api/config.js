// A URL e a chave pública (publishable/anon) podem aparecer no navegador:
// quem protege os dados é o login junto com as regras do schema.sql.
import { ias } from '../lib/ias.js';

export default function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  res.status(200).json({
    url: process.env.SUPABASE_URL || '',
    chave: process.env.SUPABASE_CHAVE_PUBLICA || '',
    ias: ias().map(({ id, nome }) => ({ id, nome }))
  });
}
