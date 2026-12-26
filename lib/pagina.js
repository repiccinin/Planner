// Abre uma página sugerida pela IA para confirmar que ela existe. Só aceita https em endereços públicos.
import { lookup } from 'node:dns/promises';
import { BlockList, isIPv4 } from 'node:net';

const privados = new BlockList();
for (const [rede, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) privados.addSubnet(rede, bits, 'ipv4');
const publico = ip => isIPv4(ip) ? !privados.check(ip, 'ipv4') : /^[23]/.test(ip) && !/^2002:/i.test(ip);

async function endereco(texto) {
  const u = new URL(texto);
  if (u.protocol !== 'https:' || u.port || u.username || u.password || !/\.[a-z]{2,}$/i.test(u.hostname)) throw new Error('endereço recusado');
  const ips = await lookup(u.hostname, { all: true });
  if (!ips.length || !ips.every(i => publico(i.address))) throw new Error('endereço recusado');
  return u;
}

export async function abrir(texto, espera = 7_000) {
  const signal = AbortSignal.timeout(espera);
  let u = await endereco(texto);
  for (let i = 0; i < 4; i++) {
    const r = await fetch(u, { signal, redirect: 'manual', headers: { accept: 'text/html', 'accept-language': 'pt-BR,pt;q=0.9,en;q=0.7' } });
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { u = await endereco(new URL(r.headers.get('location'), u).href); continue; }
    if (!r.ok || !/text\/html/.test(r.headers.get('content-type') || '')) throw new Error('HTTP ' + r.status);
    let html = '';
    const leitor = r.body.pipeThrough(new TextDecoderStream()).getReader();
    while (html.length < 400_000) { const { done, value } = await leitor.read(); if (done) break; html += value; }
    leitor.cancel().catch(() => {});
    return { url: u.href, html };
  }
  throw new Error('muitos desvios');
}
