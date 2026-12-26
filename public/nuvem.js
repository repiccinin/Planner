// Liga o planner ao Supabase quando ele roda fora do claude.ai.
// Dentro do claude.ai, window.claude já existe e este arquivo não faz nada.
if (!window.claude) {
  const carregar = src => new Promise((ok, erro) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = erro; document.head.append(s);
  });

  let sb, cfg;
  const inicio = (async () => {
    const r = await fetch('/api/config').catch(() => null);
    cfg = r?.ok ? await r.json() : null;
    if (!cfg?.url || !cfg?.chave) return null; // sem configuração: modo teste, sem salvar
    await carregar('vendor/supabase.js');
    sb = window.supabase.createClient(cfg.url, cfg.chave);
    const { data } = await sb.auth.getSession();
    const usuario = data.session?.user || await entrar();
    sb.auth.onAuthStateChange(evento => { if (evento === 'SIGNED_OUT') location.reload(); });
    ouvir();
    return usuario;
  })();

  function entrar() {
    return new Promise(ok => {
      const d = document.createElement('div');
      d.style.cssText = 'position:fixed;inset:0;z-index:20;background:#173540;display:grid;place-items:center;padding:20px;overflow:auto';
      d.innerHTML = `<form style="background:var(--panel);color:var(--ink);padding:26px;border-radius:18px;width:min(380px,100%);display:grid;gap:14px">
        <h1 style="font-size:32px">Planner 2027</h1>
        <label>E-mail<input id="login_email" type="email" autocomplete="username" required></label>
        <label>Senha<input id="login_senha" type="password" autocomplete="current-password" required></label>
        <p role="alert" style="color:var(--fill);font-weight:600"></p><button class="p">Entrar</button></form>`;
      document.body.append(d);
      const f = d.querySelector('form'), aviso = d.querySelector('p'), botao = d.querySelector('button');
      f.onsubmit = async e => {
        e.preventDefault(); botao.disabled = true; aviso.textContent = '';
        const { data, error } = await sb.auth.signInWithPassword({ email: f.login_email.value.trim(), password: f.login_senha.value });
        botao.disabled = false;
        if (error) { aviso.textContent = error.status === 400 ? 'E-mail ou senha incorretos.' : 'Não consegui entrar. Tente de novo.'; return; }
        d.remove(); ok(data.user);
      };
    });
  }

  const ouvintes = {}, versao = {}, espera = {};

  async function buscar(colecao) {
    const v = versao[colecao] || 0, linhas = [];
    for (let i = 0; ; i += 1000) {
      const { data, error } = await sb.from('registros').select('id,dados').eq('colecao', colecao).order('id').range(i, i + 999);
      if (error) { agendar(colecao, 5000); return; }
      linhas.push(...data);
      if (data.length < 1000) break;
    }
    if (v !== (versao[colecao] || 0)) return agendar(colecao, 100); // algo foi salvo durante a leitura
    ouvintes[colecao]?.({ docs: linhas.map(l => ({ id: l.id, exists: true, data: () => l.dados })), metadata: { fromCache: false } });
  }
  const agendar = (c, ms = 200) => { clearTimeout(espera[c]); espera[c] = setTimeout(() => buscar(c), ms); };
  const todas = () => Object.keys(ouvintes).forEach(c => agendar(c));

  // Mudanças feitas em outro aparelho
  function ouvir() {
    sb.channel('registros').on('postgres_changes', { event: '*', schema: 'public', table: 'registros' }, todas).subscribe();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) todas(); });
  }

  async function gravar(colecao, consulta) {
    versao[colecao] = (versao[colecao] || 0) + 1;
    const { error } = await consulta();
    versao[colecao]++;
    if (error) throw { code: 'unavailable', message: error.message };
  }
  const documento = (colecao, id) => {
    const mesclar = p => gravar(colecao, () => sb.rpc('mesclar_registro', { p_colecao: colecao, p_id: id, p_dados: p }));
    return { id, set: mesclar, update: mesclar, delete: () => gravar(colecao, () => sb.from('registros').delete().eq('colecao', colecao).eq('id', id)) };
  };
  const db = { doc: () => ({ collection: c => ({ doc: id => documento(c, id), onSnapshot(fn) { ouvintes[c] = fn; buscar(c); } }) }) };

  async function chamar(rota, dados, signal) {
    const { data } = await sb.auth.getSession();
    const r = await fetch(rota, {
      method: 'POST', signal,
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + data.session?.access_token },
      body: JSON.stringify(dados)
    });
    const corpo = await r.json().catch(() => ({}));
    if (!r.ok) throw { code: r.status === 429 ? 'rate_limited' : r.status === 403 ? 'not_granted' : 'unavailable', motivo: corpo.motivo || String(r.status) };
    return corpo;
  }
  const perguntar = (pedido, { signal, ia } = {}) => chamar('/api/ia', { pedido, ia }, signal);

  window.claude = {
    async use(nome) {
      const usuario = await inicio;
      if (!usuario) return null;
      if (nome === 'db') return db;
      if (nome === 'user') return { id: async () => usuario.id };
      // A IA pode ter sido configurada depois que a página abriu: confere de novo.
      if (nome === 'sample' && !cfg.ias?.length) cfg.ias = await fetch('/api/config').then(r => r.json()).then(c => c.ias, () => null);
      if (nome === 'sample') return cfg.ias?.length ? Object.assign(perguntar, { ias: cfg.ias }) : null;
      return null;
    },
    cursos: async (dados, signal) => (await chamar('/api/cursos', dados, signal)).cursos,
    sair: () => sb?.auth.signOut()
  };
}
