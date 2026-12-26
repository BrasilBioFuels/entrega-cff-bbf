// Notificação no celular de quem o Head marcou (Cadastros › Equipe) quando uma fazenda lança solicitação nova (26/12/2026).
// Cada aparelho liga o seu. Quem decide o que avisa é o servidor (docs/supabase-12-cargos-avisos.sql).
(function () {
  const K = 'cff_avisos';   // '1' = ligado neste aparelho
  const ligado = () => localStorage.getItem(K) === '1' && 'Notification' in window && Notification.permission === 'granted';
  const temSuporte = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const ehIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const deB64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  let ocupado = false;

  function registro() {
    return Promise.race([navigator.serviceWorker.ready, new Promise((ok, erro) => setTimeout(() => erro(new Error('O app ainda não terminou de instalar neste aparelho. Feche, abra de novo e tente outra vez.')), 10000))]);
  }
  // Inscreve o aparelho no serviço de notificação e grava no servidor. Devolve o endereço do aparelho.
  async function inscrever() {
    const chave = await Nuvem.cad('notif_chave'), reg = await registro();
    let s = await reg.pushManager.getSubscription();
    if (s && b64u(s.options.applicationServerKey || new ArrayBuffer(0)) !== chave) { await s.unsubscribe(); s = null; }
    if (!s) s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deB64u(chave) });
    await Nuvem.cad('notif_ligar', { p_endpoint: s.endpoint, p_p256dh: b64u(s.getKey('p256dh')), p_auth: b64u(s.getKey('auth')) });
    return s.endpoint;
  }
  async function desligar() {
    localStorage.removeItem(K);
    const reg = await navigator.serviceWorker.getRegistration(), s = reg && await reg.pushManager.getSubscription();
    if (!s) return;
    try { if (Nuvem.logado()) await Nuvem.cad('notif_desligar', { p_endpoint: s.endpoint }); }
    finally { await s.unsubscribe(); }   // mesmo sem internet, este aparelho para de receber
  }

  async function alternar() {
    if (ocupado) return;
    if (!temSuporte()) {
      await App.confirmar(ehIphone()
        ? 'No iPhone, os avisos só funcionam com o app na Tela de Início (iOS 16.4 ou mais novo).\n\nNo Safari, toque em Compartilhar → Adicionar à Tela de Início. Depois abra o app pelo ícone, entre com a sua senha e toque aqui de novo.'
        : 'Este navegador não recebe avisos. Abra o app pelo Google Chrome.', 'ENTENDI', null);
      return;
    }
    if (ligado()) {
      if (!await App.confirmar('Este aparelho avisa quando uma fazenda lança solicitação nova. Desligar os avisos aqui?', 'DESLIGAR', 'MANTER LIGADOS')) return;
      ocupado = true;
      try { await desligar(); App.toast('Avisos desligados neste aparelho.', 'ok'); }
      catch (e) { App.toast('Avisos desligados neste aparelho.', 'ok'); }
      finally { ocupado = false; App.render(); }
      return;
    }
    ocupado = true;
    try {
      const perm = await Notification.requestPermission();   // primeiro de tudo: o celular só pergunta logo após o toque
      if (perm !== 'granted') {
        await App.confirmar(perm === 'denied' ? 'As notificações deste app estão bloqueadas no aparelho. Libere nas configurações do celular (Notificações → ' + (ehIphone() ? 'Entrega CFF' : 'Chrome ou Entrega CFF') + ') e toque aqui de novo.' : 'Para receber os avisos, toque em PERMITIR quando o celular perguntar.', 'ENTENDI', null);
        return;
      }
      const endpoint = await inscrever();
      localStorage.setItem(K, '1');
      App.toast('✔ Avisos ligados. Um aviso de teste chega em alguns segundos.', 'ok');
      try { await Nuvem.cad('notif_testar', { p_endpoint: endpoint }); } catch (e) { App.toast('Avisos ligados, mas o teste não saiu: ' + App.msgErro(e), 'alerta'); }
    } catch (e) { App.toast('Não consegui ligar os avisos: ' + App.msgErro(e), 'erro'); }
    finally { ocupado = false; App.render(); }
  }

  function botao() {
    if (!window.Cadastro || !Cadastro.recebeAvisos()) return '';
    return '<button class="btn-e btn-e-claro" onclick="Avisos.alternar()" title="Notificação quando uma fazenda lançar solicitação nova (atendimento direto não avisa)">' + (ligado() ? '🔔 Avisos ligados ✔' : '🔔 Avisar neste celular') + '</button>';
  }
  // O celular às vezes troca o endereço do aparelho: ao abrir o app, confere e regrava.
  async function conferir() {
    if (!ligado() || !temSuporte() || !Nuvem.logado() || (Nuvem.perfil() || {}).papel !== 'escritorio') return;
    try { await inscrever(); } catch (e) { }
  }
  function iniciar() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.addEventListener('message', e => {
      if (!e.data || e.data.tipo !== 'abrir-fila') return;
      Store.Sinc.agendar(0);
      if (App.modo() === 'escritorio' && App.estado.tela !== 'e_novo') App.ir('e_fila');   // atendimento direto em preenchimento não se perde
    });
    conferir();
  }
  window.Avisos = { botao, alternar, desligar, ligado, iniciar, conferir };
})();
