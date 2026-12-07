// Conexão com o servidor (Supabase) por HTTP simples, sem bibliotecas.
// Login, pedidos (tabela "pedidos") e PDFs (cofre privado "pdfs").
(function () {
  const URL_BASE = 'https://vtoildwiuupzksgkhjly.supabase.co';
  const CHAVE = 'sb_publishable_F-cKzIFKZfeE9QePINtyhg_XSyieV3i'; // chave pública: feita para ficar no app
  const DOMINIO_FAZENDA = '@fazendas.entregacff.app';
  const K = { auth: 'cffb_auth', perfil: 'cffb_perfil' };

  const ler = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const gravar = (k, v) => v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v));
  let auth = ler(K.auth);
  let perfil = ler(K.perfil);

  class ErroNuvem extends Error { constructor(msg, status, codigo) { super(msg); this.status = status; this.codigo = codigo; } }

  function guardarAuth(r) {
    auth = { access_token: r.access_token, refresh_token: r.refresh_token, expires_at: r.expires_at || (Math.floor(Date.now() / 1000) + (r.expires_in || 3600)), user_id: r.user && r.user.id, email: r.user && r.user.email };
    gravar(K.auth, auth);
  }
  async function bruto(caminho, opts) {
    opts = opts || {};
    const h = Object.assign({ apikey: CHAVE }, opts.headers || {});
    if (opts.json !== undefined) { h['Content-Type'] = 'application/json'; opts.body = JSON.stringify(opts.json); }
    let r;
    try { r = await fetch(URL_BASE + caminho, { method: opts.method || 'GET', headers: h, body: opts.body }); }
    catch (e) { throw new ErroNuvem('Sem conexão com o servidor.', 0, 'rede'); }
    return r;
  }
  async function msgErro(r) {
    let j = null; try { j = await r.json(); } catch (e) { }
    const m = j && (j.msg || j.message || j.error_description || j.error) || ('Erro ' + r.status);
    return new ErroNuvem(m, r.status, j && (j.error_code || j.code));
  }

  // ---------- LOGIN
  async function renovar() {
    if (!auth || !auth.refresh_token) throw new ErroNuvem('Sessão expirada.', 401, 'sessao');
    const r = await bruto('/auth/v1/token?grant_type=refresh_token', { method: 'POST', json: { refresh_token: auth.refresh_token } });
    if (!r.ok) {
      const e = await msgErro(r);
      if (r.status >= 400 && r.status < 500) { limpar(); window.dispatchEvent(new Event('cff-saiu')); }
      throw e;
    }
    guardarAuth(await r.json());
  }
  let renovando = null;
  async function garantirToken() {
    if (!auth) throw new ErroNuvem('Não conectado.', 401, 'sessao');
    if (auth.expires_at * 1000 - Date.now() < 90000) { renovando = renovando || renovar().finally(() => { renovando = null; }); await renovando; }
  }
  async function req(caminho, opts) {
    await garantirToken();
    opts = opts || {};
    const mk = () => Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + auth.access_token }, opts.headers || {}) });
    let r = await bruto(caminho, mk());
    if (r.status === 401) { await renovar(); r = await bruto(caminho, mk()); }
    if (!r.ok) throw await msgErro(r);
    return r;
  }
  async function carregarPerfil() {
    const r = await req('/rest/v1/perfis?select=nome,papel,fazenda_id,email&user_id=eq.' + encodeURIComponent(auth.user_id));
    const l = await r.json();
    if (!l.length) { limpar(); throw new ErroNuvem('Seu acesso não está liberado. Fale com a logística.', 403, 'sem_perfil'); }
    perfil = l[0];
    if (perfil.papel === 'escritorio') perfil.aprovador = await souAprovador();
    if (perfil.papel === 'arrendatario') {   // beta: fazendas em que é arrendatário ou subarrendatário
      const v = await (await req('/rest/v1/vinculos?select=fazenda_id,papel&order=fazenda_id')).json();
      perfil.vinculos = v; perfil.minhas = v.map(x => x.fazenda_id);
    }
    gravar(K.perfil, perfil);
    return perfil;
  }
  async function entrar(email, senha) {
    const r = await bruto('/auth/v1/token?grant_type=password', { method: 'POST', json: { email: String(email).trim().toLowerCase(), password: senha } });
    if (!r.ok) {
      const e = await msgErro(r);
      if (r.status === 400 || r.status === 401) e.codigo = e.codigo || 'senha';
      throw e;
    }
    guardarAuth(await r.json());
    return carregarPerfil();
  }
  const emailFazenda = id => id + DOMINIO_FAZENDA;
  const senhaFazenda = (id, pin) => 'cff' + pin + id;
  // Tenta a senha da fazenda; se não servir, tenta a senha mestra da equipe (login "suporte" da mesma fazenda).
  async function entrarFazenda(id, pin) {
    try { return await entrar(emailFazenda(id), senhaFazenda(id, pin)); }
    catch (e) {
      if (e.codigo !== 'senha' && e.codigo !== 'invalid_credentials') throw e;
      return entrar(id + '.suporte' + DOMINIO_FAZENDA, senhaFazenda(id, pin));
    }
  }
  // Primeiro acesso do escritório: cria a senha (só funciona para e-mails autorizados).
  async function criarSenha(email, senha) {
    const r = await bruto('/auth/v1/signup', { method: 'POST', json: { email: String(email).trim().toLowerCase(), password: senha } });
    if (!r.ok) throw await msgErro(r);
    const j = await r.json();
    if (j.access_token) { guardarAuth(j); await carregarPerfil(); return { pronto: true }; }
    return { confirmarEmail: true };
  }
  function limpar() { auth = null; perfil = null; gravar(K.auth, null); gravar(K.perfil, null); }
  async function sair() {
    const t = auth && auth.access_token;
    limpar();
    if (t) { try { await bruto('/auth/v1/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + t } }); } catch (e) { } }
  }

  // ---------- FAZENDAS (beta: cadastro no servidor, tabela "fazendas")
  // Antes do login: só id, nome e polo das fazendas da beta (visão pública "fazendas_login").
  async function fazendasLogin() {
    const r = await bruto('/rest/v1/fazendas_login?select=id,nome,polo,pacote&order=nome');
    if (!r.ok) throw await msgErro(r);
    return r.json();
  }
  async function baixarFazendas() { return (await req('/rest/v1/fazendas?select=*&order=nome')).json(); }

  // ---------- PEDIDOS
  const SEL = 'id,fazenda_id,dados,versao,atualizado_em';
  async function baixarPedidos(desde) {
    let q = '/rest/v1/pedidos?select=' + SEL + '&order=atualizado_em.asc&limit=1000';
    if (desde) q += '&atualizado_em=gte.' + encodeURIComponent(desde);
    return (await req(q)).json();
  }
  async function baixarPedido(id) {
    const l = await (await req('/rest/v1/pedidos?select=' + SEL + '&id=eq.' + encodeURIComponent(id))).json();
    return l[0] || null;
  }
  async function criarPedido(fazendaId, dados) {
    const r = await req('/rest/v1/pedidos?select=' + SEL, { method: 'POST', headers: { Prefer: 'return=representation' }, json: { fazenda_id: fazendaId, dados } });
    return (await r.json())[0];
  }
  // Grava só se ninguém mudou o pedido desde a versão que temos. null = conflito.
  async function atualizarPedido(id, versao, dados) {
    const r = await req('/rest/v1/pedidos?select=' + SEL + '&id=eq.' + encodeURIComponent(id) + '&versao=eq.' + versao,
      { method: 'PATCH', headers: { Prefer: 'return=representation' }, json: { dados } });
    const l = await r.json();
    return l[0] || null;
  }

  // ---------- APROVAÇÃO de alteração em pedido já enviado (pelo app, sem senha — 06/12/2026)
  // Tudo é gravado pelo servidor (no pedido e na tabela alteracoes_log). Quem aprova: Gustavo e Izael.
  const rpc = (nome, json) => req('/rest/v1/rpc/' + nome, { method: 'POST', json });
  async function solicitarAlteracao(pedidoId, motivo, explicacao) {
    await rpc('solicitar_alteracao', { p_pedido: String(pedidoId), p_motivo: String(motivo || ''), p_explicacao: String(explicacao || '') });
  }
  async function decidirAlteracao(pedidoId, aprovar, resposta) {
    await rpc('decidir_alteracao', { p_pedido: String(pedidoId), p_aprovar: !!aprovar, p_resposta: String(resposta || '') });
  }
  async function cancelarSolicitacao(pedidoId) { await rpc('cancelar_solicitacao', { p_pedido: String(pedidoId) }); }
  async function souAprovador() {
    try { return (await (await rpc('sou_aprovador', {})).json()) === true; } catch (e) { return false; }
  }
  // Para quem já estava logado antes desta versão: confere de novo se é aprovador. true = mudou.
  async function conferirAprovador() {
    if (!auth || !perfil || perfil.papel !== 'escritorio') return false;
    let v; try { v = (await (await rpc('sou_aprovador', {})).json()) === true; } catch (e) { return false; }
    if (!perfil || v === !!perfil.aprovador) return false;
    perfil.aprovador = v; gravar(K.perfil, perfil); return true;
  }

  // ---------- PDFs
  const cam = p => p.split('/').map(encodeURIComponent).join('/');
  async function subirPdf(caminho, blob) {
    await req('/storage/v1/object/pdfs/' + cam(caminho), { method: 'POST', headers: { 'Content-Type': 'application/pdf', 'x-upsert': 'false' }, body: blob });
    return caminho;
  }
  async function baixarPdf(caminho) {
    const r = await req('/storage/v1/object/authenticated/pdfs/' + cam(caminho));
    return r.arrayBuffer();
  }

  window.Nuvem = {
    entrar, entrarFazenda, criarSenha, sair, carregarPerfil,
    logado: () => !!(auth && perfil), perfil: () => perfil,
    fazendasLogin, baixarFazendas,
    baixarPedidos, baixarPedido, criarPedido, atualizarPedido, subirPdf, baixarPdf, solicitarAlteracao, decidirAlteracao, cancelarSolicitacao, souAprovador, conferirAprovador,
    ErroNuvem, _senhaFazenda: senhaFazenda
  };
})();
