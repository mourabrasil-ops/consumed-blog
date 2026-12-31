/* Origem do paciente — Consumed Clínica de Olhos (ligação site → WhatsApp da Central → sistema da clínica).
   Mantido pela aba "Site e Google Ads" (conta da clínica). Pedido do Dr. Gelson, 03/12/2026.
   1) Guarda por 90 dias de onde a pessoa chegou (anúncio do Google: gclid, campanha, cidade; ou site).
   2) No clique do WhatsApp da Central (21) 97873-4616, acrescenta "(cód. XXXXXX)" no fim da mensagem pronta
      e registra o clique no sistema (só gravação; ninguém de fora consegue ler).
   3) "Consultas para hoje ou amanhã" (pedido do Dr. Gelson, 05/12/2026; revisado 10/12): o texto da página e a mensagem
      do botão mudam conforme o dia, para a promessa ser sempre verdade: seg–qui "hoje ou amanhã" (depois das 16h: "amanhã");
      sexta "hoje ou amanhã" (depois das 16h: "sábado ou segunda-feira"); sábado até 12h "hoje ou segunda-feira";
      sábado à tarde e domingo "a partir de segunda-feira".
   4) Atendimento fora do horário da clínica (pedido do Dr. Gelson, 10/12/2026): seg–sex antes das 8h e depois das 18h,
      sábado antes das 8h e depois das 12h, e domingo, o site mostra uma faixa "Estamos atendendo agora pelo WhatsApp"
      e esconde os links de telefone (ninguém atende ligação nesses horários). A faixa só aparece quando o robô atende
      (seg–sex 6h–22h, sábado 6h–12h, domingo 16h–22h).
   Se algo falhar, o WhatsApp abre normalmente, sem o código. */
(function () {
  'use strict';
  if (window.__consumedOrigem) return;
  window.__consumedOrigem = true;

  var NUM = '978734616';
  var API = 'https://ogflxjolbwrzayjtxvhj.supabase.co/rest/v1/site_cliques';
  var KEY = 'sb_publishable_yCe68KKjOhjZ6aFknnvIrQ_fNI6W_QP';
  var LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var CHAVE = 'consumed_origem';
  var VALIDADE = 90 * 864e5;
  var CAMPOS = ['gclid', 'gbraid', 'wbraid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'loc', 'int'];

  function ler() { try { return JSON.parse(localStorage.getItem(CHAVE) || 'null'); } catch (e) { return null; } }
  function gravar(o) { try { localStorage.setItem(CHAVE, JSON.stringify(o)); } catch (e) {} }
  function corta(v, n) { return v ? String(v).slice(0, n) : null; }

  // 1) Chegada: anúncio novo sempre substitui; visita comum só grava se não houver nada guardado
  var origem = ler();
  if (origem && Date.now() - origem.t > VALIDADE) origem = null;
  try {
    var q = new URLSearchParams(location.search), novo = {}, temAnuncio = false;
    CAMPOS.forEach(function (c) { var v = q.get(c); if (v) { novo[c] = corta(v, 200); temAnuncio = true; } });
    if (temAnuncio || !origem) {
      novo.t = Date.now();
      novo.entrada = corta(location.pathname, 300);
      novo.ref = corta(document.referrer, 300);
      origem = novo;
      gravar(origem);
    }
  } catch (e) {}

  // 3) Promessa de vaga conforme o dia (horário de São Paulo)
  var PROMESSA = 'para hoje ou amanh\u00e3';
  // (revisado 10/12/2026, Dr. Gelson: sábado de manhã também tem médico)
  function promessa() {
    try {
      var a = agoraSP(), dia = a.dia, hora = a.hora;
      if (dia === 'Sun') return 'a partir de segunda-feira';
      if (dia === 'Sat') return hora < 12 ? 'para hoje ou segunda-feira' : 'a partir de segunda-feira';
      if (dia === 'Fri') return hora >= 16 ? 'para s\u00e1bado ou segunda-feira' : PROMESSA;
      return hora >= 16 ? 'para amanh\u00e3' : PROMESSA;
    } catch (e) { return PROMESSA; }
  }
  function agoraSP() {
    var p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: 'numeric', hourCycle: 'h23' })
      .formatToParts(new Date());
    var r = { dia: '', hora: 0 };
    p.forEach(function (x) { if (x.type === 'weekday') r.dia = x.value; if (x.type === 'hour') r.hora = parseInt(x.value, 10); });
    return r;
  }
  // 4) Telefone: seg–sex 8h–18h e sábado 8h–12h. Robô do WhatsApp (faixa "atendendo agora"): seg–sex 6h–22h,
  //    sábado 6h–12h e domingo 16h–22h. A faixa só aparece quando o robô atende e o telefone não.
  function foraDoHorario() {
    try {
      var a = agoraSP();
      if (a.dia === 'Sun') return true;
      if (a.dia === 'Sat') return a.hora < 8 || a.hora >= 12;
      return a.hora < 8 || a.hora >= 18;
    } catch (e) { return false; }
  }
  // Robô da Central atende 24 h, 7 dias (desde 11/12/2026).
  function roboAtende() { return true; }
  function ajustaForaDoHorario() {
    if (!foraDoHorario() || !document.body || document.getElementById('consumed-agora')) return;
    try {
      var links = document.querySelectorAll('a[href^="tel:"]');
      for (var i = 0; i < links.length; i++) links[i].style.display = 'none';
      if (!roboAtende()) return;
      var msg = 'Ol\u00e1! Quero marcar uma consulta ' + promessa() + '.';
      var faixa = document.createElement('a');
      faixa.id = 'consumed-agora';
      faixa.href = 'https://wa.me/5521978734616?text=' + encodeURIComponent(msg);
      faixa.target = '_blank';
      faixa.rel = 'noopener';
      faixa.textContent = '\ud83d\udcf2 Estamos atendendo agora pelo WhatsApp \u2014 marque sua consulta ' + promessa() + ' (ou no dia que preferir). Toque aqui.';
      faixa.setAttribute('style', 'display:block;background:#1f9d55;color:#fff;text-align:center;padding:10px 16px;' +
        'font:600 15px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;text-decoration:none;position:relative;z-index:99999');
      document.body.insertBefore(faixa, document.body.firstChild);
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ajustaForaDoHorario); else ajustaForaDoHorario();

  // 4) Quem veio do ANÚNCIO vê o telefone exclusivo do anúncio (Api4Com (21) 3642-1100); os demais continuam com (21) 2667-0532.
  //    Aprovado pelo Dr. Gelson em 16/12/2026 (número novo só para o Google Ads; Perfil da Empresa e visitas comuns ficam com o fixo).
  function veioDoAnuncio() {
    var o = ler();
    return !!(o && (o.gclid || o.gbraid || o.wbraid || String(o.utm_medium || '').toLowerCase() === 'cpc'));
  }
  function trocaTelefone() {
    if (!veioDoAnuncio() || !document.body) return;
    try {
      var links = document.querySelectorAll('a[href^="tel:"]');
      for (var i = 0; i < links.length; i++) {
        var h = links[i].getAttribute('href').replace(/[^0-9+]/g, '');
        if (h.slice(-10) === '2126670532') links[i].setAttribute('href', 'tel:+552136421100');
      }
      var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), n;
      while ((n = w.nextNode())) {
        if (n.nodeValue.indexOf('2667') > -1) n.nodeValue = n.nodeValue.replace(/2667[-\s.]?0532/g, '3642-1100');
      }
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', trocaTelefone); else trocaTelefone();

  // Klini suspensa a partir de 01/01/2027 (Dr. Gelson, 31/12): tira o nome de listas de convênios que vêm de blocos fixos
  function tiraKlini() {
    try {
      var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), n;
      while ((n = w.nextNode())) {
        if (n.nodeValue.indexOf('Klini') > -1) n.nodeValue = n.nodeValue.replace(/,\s*Klini(\s*Sa[uú]de)?(?=\s*[,e])/g, '');
      }
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tiraKlini); else tiraKlini();

  function ajustaTexto(t) { return t && t.indexOf(PROMESSA) > -1 ? t.split(PROMESSA).join(promessa()) : t; }
  function ajustaPagina() {
    if (promessa() === PROMESSA || !document.body) return;
    try {
      var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), n;
      while ((n = w.nextNode())) if (n.nodeValue.indexOf(PROMESSA) > -1) n.nodeValue = ajustaTexto(n.nodeValue);
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ajustaPagina); else ajustaPagina();

  function codigo() {
    var a = new Uint8Array(6), s = '', i;
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
    else for (i = 0; i < 6; i++) a[i] = Math.floor(Math.random() * 256);
    for (i = 0; i < 6; i++) s += LETRAS.charAt(a[i] % 32);
    return s;
  }

  function eDaCentral(url) {
    return typeof url === 'string' && url.indexOf(NUM) > -1 &&
      /(api\.whatsapp\.com\/send|wa\.me\/|web\.whatsapp\.com\/send|whatsapp:\/\/send)/i.test(url);
  }

  function registrar(cod) {
    var o = origem || {};
    var corpo = {
      codigo: cod, gclid: o.gclid || null, gbraid: o.gbraid || null, wbraid: o.wbraid || null,
      utm_source: o.utm_source || null, utm_medium: o.utm_medium || null, utm_campaign: o.utm_campaign || null,
      utm_content: o.utm_content || null, utm_term: o.utm_term || null, loc: corta(o.loc, 20), interesse: corta(o.int, 20),
      pagina: corta(location.pathname, 300), entrada: o.entrada || null,
      entrada_em: o.t ? new Date(o.t).toISOString() : null, referencia: o.ref || null
    };
    try {
      fetch(API, {
        method: 'POST', keepalive: true,
        headers: { 'apikey': KEY, 'Content-Type': 'application/json', 'Prefer': 'return=minimal' },
        body: JSON.stringify(corpo)
      }).catch(function () {});
    } catch (e) {}
  }

  // Acrescenta o código à mensagem pronta (uma vez só por link)
  function marcar(url) {
    try {
      if (!eDaCentral(url) || /c%C3%B3d\.|c\u00f3d\./i.test(url)) return url;
      var u = new URL(url, location.href);
      var cod = codigo();
      var texto = ajustaTexto(u.searchParams.get('text') || 'Ol\u00e1!');
      u.searchParams.delete('text');
      var resto = u.search ? u.search + '&' : '?';
      registrar(cod);
      // espaços como %20 (não "+") para o WhatsApp mostrar a mensagem certinha
      return u.origin + u.pathname + resto + 'text=' + encodeURIComponent(texto + ' (c\u00f3d. ' + cod + ')') + u.hash;
    } catch (e) { return url; }
  }

  // Links comuns (botões do site): troca o endereço na hora do clique, antes de abrir
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!a || !eDaCentral(a.href)) return;
    var original = a.getAttribute('href');
    a.href = marcar(a.href);
    // volta ao original depois, para o próximo clique gerar outro código
    setTimeout(function () { a.setAttribute('href', original); }, 1500);
  }, true);

  // Botão flutuante (plugin) que abre o WhatsApp por window.open
  var abrir = window.open;
  window.open = function (url) {
    var args = Array.prototype.slice.call(arguments);
    if (eDaCentral(url)) args[0] = marcar(url);
    return abrir.apply(window, args);
  };
})();
