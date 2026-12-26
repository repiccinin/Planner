// Servidor simples para testar no computador ou hospedar no homelab: npm start
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import configuracao from './api/config.js';
import cursos from './api/cursos.js';
import ia from './api/ia.js';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const rotas = { '/api/config': configuracao, '/api/ia': ia, '/api/cursos': cursos };
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };

http.createServer(async (req, res) => {
  res.status = c => { res.statusCode = c; return res; };
  res.json = o => { res.setHeader('content-type', 'application/json; charset=utf-8'); res.end(JSON.stringify(o)); };
  try {
    const rota = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (rotas[rota]) {
      let corpo = '';
      for await (const p of req) { corpo += p; if (corpo.length > 300000) return res.status(413).json({ erro: 'grande demais' }); }
      try { req.body = corpo ? JSON.parse(corpo) : {}; } catch { return res.status(400).json({ erro: 'JSON inválido' }); }
      return await rotas[rota](req, res);
    }
    const arquivo = path.join(raiz, rota === '/' ? 'index.html' : rota);
    if (!arquivo.startsWith(raiz + path.sep)) return res.status(404).end();
    const dados = await readFile(arquivo);
    res.setHeader('content-type', tipos[path.extname(arquivo)] || 'application/octet-stream');
    res.end(dados);
  } catch { if (!res.headersSent) res.status(404); res.end(); }
}).listen(process.env.PORT || 3000, process.env.HOST || '127.0.0.1', () => console.log('Planner em http://localhost:' + (process.env.PORT || 3000)));
