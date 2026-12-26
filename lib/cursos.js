// Procura cursos que existem de verdade nos catálogos públicos das plataformas.
// A IA só escolhe entre estes resultados, por isso não tem como inventar um link.
const ler = async (url, { espera = 9_000, ...opcoes } = {}) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(espera), ...opcoes });
  if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status });
  return r;
};
const mapa = (url, filtro) => async () => [...(await (await ler(url)).text()).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)]
  .map(m => m[1]).filter(u => filtro.test(u))
  .map(u => ({ u, t: decodeURIComponent(u.replace(/\/$/, '').split('/').pop()).replace(/^curso-online-/, '').replace(/-/g, ' ') }));
const microsoft = tipo => async () => (await (await ler('https://learn.microsoft.com/api/catalog/?locale=pt-br&type=' + tipo)).json())[tipo]
  .map(x => ({ u: x.url.split('?')[0], t: x.title, pronto: true }));

const FONTES = [
  { nome: 'Alura', assina: /alura/i, max: 12, listas: [
    mapa('https://www.alura.com.br/sitemap-cursos.xml', /\/curso-online-/),
    mapa('https://www.alura.com.br/sitemap-formacoes.xml', /\/formacao-/)] },
  { nome: 'DIO', assina: /\bdio\b/i, gratis: true, max: 8, listas: [mapa('https://www.dio.me/sitemap/courses.xml', /\/courses\//)] },
  { nome: 'Microsoft Learn', gratis: true, max: 7, listas: [microsoft('modules'), microsoft('learningPaths')] },
  { nome: 'freeCodeCamp', gratis: true, max: 5, listas: [mapa('https://www.freecodecamp.org/portuguese/news/sitemap-posts.xml', /\/news\/./)] }
];

const guardado = new Map();
async function comCache(chave, buscar, horas = 12) {
  const g = guardado.get(chave);
  if (g && g.ate > Date.now()) return g.valor;
  const valor = await buscar();
  if (guardado.size > 300) guardado.clear();
  guardado.set(chave, { valor, ate: Date.now() + horas * 36e5 });
  return valor;
}

const limpa = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const COMUNS = new Set('a o as os e de do da dos das em no na nos nas um uma com sem por para pra ao que como meu minha meus minhas mais quero aprender aprenda estudar estudo estudos saber sobre curso cursos aula aulas zero basico basica iniciante iniciantes intermediario avancado do'.split(' '));
export const palavras = s => [...new Set(limpa(s).split(/[^a-z0-9+#]+/).filter(p => p && !COMUNS.has(p)))];
// "planilha" combina com "planilhas"; palavras curtas, como "java", precisam ser iguais.
const combina = (p, q) => p === q || (p.length > 4 && q.startsWith(p.slice(0, Math.max(5, p.length - 2))));
const INICIO = /introducao|iniciante|fundamento|primeiros? pass|primeir|basico|comec|conhec|do zero/;

export function ordenar(itens, tema, iniciante) {
  const termos = palavras(tema);
  const lista = itens.map(x => ({ ...x, p: palavras(x.t) }));
  const peso = termos.map(t => { const n = lista.filter(x => x.p.some(q => combina(t, q))).length; return n ? Math.log(1 + lista.length / n) : 0; });
  const notas = lista.map(({ p, ...x }) => {
    const base = termos.reduce((s, t, i) => s + (p.some(q => combina(t, q)) ? peso[i] : 0), 0);
    return { ...x, base, nota: base ? base + (INICIO.test(limpa(x.t)) ? (iniciante ? 1.5 : -.5) : 0) - p.length * .03 : 0 };
  }).filter(x => x.base);
  // Cada palavra do tema garante alguns cursos, para um assunto raro não esconder o principal.
  const melhor = Math.max(0, ...notas.map(x => x.base));
  return notas.filter(x => x.base >= melhor * .3).sort((a, b) => b.nota - a.nota);
}

const texto = s => s.replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// Abre a página para confirmar que o curso existe e pegar o nome certo, com acentos.
const conferir = x => x.pronto ? x : comCache('pagina ' + x.u, async () => {
  let html;
  try { html = await (await ler(x.u, { espera: 5_000 })).text(); }
  catch (e) { if (e.status) return null; throw e; }
  let t = texto(html.match(/<title[^>]*>([^<]*)/i)?.[1] || '').split(' | ')[0];
  if (x.f === 'DIO' && t.split(':')[0].includes(' ')) t = t.split(':')[0];
  if (t.length < 5 || /^(alura|dio)\b/i.test(t)) t = x.t[0].toUpperCase() + x.t.slice(1);
  // A página da Alura traz o endereço da sala de aula, que já abre direto para quem assina.
  const sala = x.u.includes('/curso-online-') && html.match(/https:\/\/cursos\.alura\.com\.br\/course\/[a-z0-9-]+/)?.[0];
  return { ...x, t: t.slice(0, 140), u: sala || x.u };
}, 24).catch(() => x);

const youtube = (tema, iniciante, chave) => Promise.all(['medium', 'long'].map(duracao => {
  const q = new URLSearchParams({ part: 'snippet', type: 'video', maxResults: '12', relevanceLanguage: 'pt', regionCode: 'BR', safeSearch: 'moderate', videoDuration: duracao, q: tema + (iniciante ? ' aula para iniciantes' : ' aula') });
  return comCache('youtube ' + q, async () => (await (await ler('https://youtube.googleapis.com/youtube/v3/search?' + q, { headers: { 'x-goog-api-key': chave } })).json()).items
    .filter(i => /^[\w-]{6,20}$/.test(i.id?.videoId || '')).map(i => ({ t: (texto(i.snippet.title) + ', de ' + texto(i.snippet.channelTitle)).slice(0, 160), f: 'YouTube', k: 'gratuito', u: 'https://www.youtube.com/watch?v=' + i.id.videoId })));
})).then(l => l.flat());

export async function cursos({ tema, assin = '', gratis = true, iniciante = true }, env = process.env) {
  const falhou = nome => e => { console.error('Catálogo falhou:', nome, e.status || e.name); return []; };
  const usar = FONTES.filter(f => f.assina?.test(assin) || (gratis && f.gratis));
  const videos = gratis && env.YOUTUBE_API_KEY ? youtube(tema, iniciante, env.YOUTUBE_API_KEY).catch(falhou('YouTube')) : [];
  const tudo = (await Promise.all(usar.flatMap(f => f.listas.map((buscar, i) => comCache(f.nome + i, buscar)
    .then(l => l.map(x => ({ ...x, f: f.nome, k: f.assina?.test(assin) ? 'assinatura' : 'gratuito' })), falhou(f.nome)))))).flat();
  const bons = ordenar(tudo, tema, iniciante);
  const termos = palavras(tema);
  const escolhidos = usar.flatMap(f => {
    const daFonte = bons.filter(x => x.f === f.nome), porTermo = termos.length > 1 ? termos.flatMap(t => daFonte.filter(x => palavras(x.t).some(q => combina(t, q))).slice(0, 4)) : [];
    return [...new Set([...porTermo, ...daFonte])].slice(0, f.max);
  });
  const conferidos = (await Promise.all(escolhidos.map(conferir))).filter(Boolean);
  return [...conferidos, ...await videos].map(({ t, f, k, u }) => ({ t, f, k, u }));
}
