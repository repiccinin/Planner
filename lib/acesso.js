// Só responde a quem entrou no planner com um e-mail de EMAILS_PERMITIDOS.
export async function autorizado(req) {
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
