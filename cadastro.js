// Cadastros vindos do servidor (fazendas, arrendatários, transportadoras) — 21/12/2026.
// O dados.js fica só como reserva: vale até a primeira resposta do servidor ou se ele não responder.
// A última resposta fica guardada no aparelho para abrir sem sinal.
(function () {
  const K = 'cff_cadastro', INTERVALO = 10 * 60000;
  const RESERVA = JSON.parse(JSON.stringify(window.DADOS));
  let atual = null, ultima = 0;

  const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' });
  const quem = () => { const p = window.Nuvem && Nuvem.logado() ? Nuvem.perfil() : null; return p ? p.papel + ':' + (p.fazenda_id || p.email) : ''; };

  // DADOS.fazendas guarda todas (as que saíram da lista têm ativa=false): pedidos antigos continuam com nome e polo.
  function aplicar(cad) {
    if (!cad || !Array.isArray(cad.fazendas) || !cad.fazendas.length) return false;
    atual = cad;
    DADOS.fazendas = cad.fazendas.map(f => {
      const r = RESERVA.fazendas.find(x => x.id === f.id) || { whatsapp: '', contato: '', arrendatarios: [] };
      return Object.assign({}, r, f, { ativa: f.ativa !== false });
    }).sort(porNome);
    if (Array.isArray(cad.transportadores)) {
      const l = cad.transportadores.filter(t => t.ativo !== false).map(t => t.nome);
      if (l.length) DADOS.transportadores = l;
    }
    return true;
  }
  function restaurar() {
    atual = null;
    DADOS.fazendas = JSON.parse(JSON.stringify(RESERVA.fazendas));
    DADOS.transportadores = RESERVA.transportadores.slice();
  }
  // Busca no servidor. true = mudou alguma coisa. Erro (sem sinal, servidor antigo) deixa tudo como está.
  async function atualizar() {
    if (!window.Nuvem || !Nuvem.cadastros) return false;
    const de = quem();
    const cad = await Nuvem.cadastros();
    if (de !== quem()) return false;   // entrou ou saiu alguém enquanto a resposta vinha
    ultima = Date.now();
    const novo = JSON.stringify(cad);
    if (atual && JSON.stringify(atual) === novo) return false;
    if (!aplicar(cad)) return false;
    try { localStorage.setItem(K, JSON.stringify({ de, cad })); } catch (e) { }
    window.dispatchEvent(new Event('cff-cadastro'));
    return true;
  }
  const tentar = () => atualizar().catch(e => { console.warn('cadastros:', e.message); return false; });
  // Depois do login, espera o cadastro da pessoa por no máximo 5 s.
  const aposEntrar = () => Promise.race([tentar(), new Promise(ok => setTimeout(ok, 5000))]);
  // Ao sair: apaga os contatos guardados neste aparelho.
  function esquecer() { localStorage.removeItem(K); restaurar(); tentar(); }
  function iniciar() {
    let g = null; try { g = JSON.parse(localStorage.getItem(K)); } catch (e) { }
    if (g && g.de === quem()) aplicar(g.cad);
    tentar();
    setInterval(() => { if (!document.hidden) tentar(); }, INTERVALO);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - ultima > INTERVALO / 2) tentar(); });
  }

  const ativas = () => DADOS.fazendas.filter(f => f.ativa !== false);
  // Lista para escolher: mantém a opção que já está no pedido, mesmo que tenha saído do cadastro ou mudado de nome.
  const comAtual = (lista, v) => v && lista.indexOf(v) < 0 ? lista.concat(v) : lista;
  // '(91) 98888-7777' → '5591988887777'; vazio → ''; inválido → null
  function fone(v) {
    let d = String(v || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.length === 11) d = '55' + d;
    return /^55\d{2}9\d{8}$/.test(d) ? d : null;
  }
  const foneTela = v => String(v || '').replace(/^55(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
  // Um nome por linha → MAIÚSCULAS, sem linha vazia nem repetida
  function nomes(txt) {
    return [...new Set(String(txt || '').split('\n').map(s => s.trim().replace(/\s+/g, ' ').toLocaleUpperCase('pt-BR')).filter(Boolean))];
  }

  const CARGOS = {
    head: { nome: 'Head Operações', pode: 'Tudo: atende, aprova, altera todos os cadastros, a equipe e quem recebe avisos.' },
    gestor_operacoes: { nome: 'Gestor Operações', pode: 'Atende, aprova alterações e cancelamentos e altera fazendas, arrendatários, transportadoras e senhas de fazenda. Não mexe na equipe.' },
    gestor_analitico: { nome: 'Gestor Analítico', pode: 'Só consulta: pedidos, PDFs, resumo e Excel.' },
    analista: { nome: 'Analista', pode: 'Faz os atendimentos. Para mudar pedido já enviado, precisa de aprovação.' }
  };

  window.Cadastro = {
    iniciar, atualizar, aposEntrar, esquecer, aplicar, restaurar, ativas, comAtual, fone, foneTela, nomes,
    doServidor: () => !!atual, gestor: () => !!(atual && atual.gestor),
    // Cargos (26/12/2026). gestor() = altera fazendas e transportadoras; head() = altera também a equipe.
    CARGOS, cargo: () => (atual && atual.cargo) || '', head: () => (atual && atual.cargo) === 'head', soConsulta: () => (atual && atual.cargo) === 'gestor_analitico', recebeAvisos: () => !!(atual && atual.avisos), transportadores: () => (atual && atual.transportadores) || []
  };
})();
