/* Comparador de fundos de investimento (FIM e FII) - literaciafinanceira.pt
   Dados: data/fundos.json (scrapers/cmvm_fundos.py, fonte CMVM).
   Markup e classes lpc-* iguais ao comparador de PPR (comparador-ppr-v3).
   Classes lfc-* são as peças que o comparador de PPR não tem (lista e filtros). */
(function () {
  'use strict';

  var root = document.getElementById('lf-fc-calc');
  if (!root) return;

  var DATA_URL = window.LF_FUNDOS_DATA_URL
    || 'https://franklinsilvapt-arch.github.io/ppr-comparator/data/fundos.json';
  var DIF_DATA_URL = window.LF_FUNDOS_DIF_URL || DATA_URL.replace(/fundos\.json(\?.*)?$/, 'fundos-dif.json');
  var DIF_URL = 'https://investidor.cmvm.pt/PInvestidor/PDF_fundo?Input=';
  // Cotações diárias (FT e Yahoo Finance): métricas por categoria e série semanal para o gráfico.
  var METRICS_URL = window.LF_FUNDOS_METRICS_URL || DATA_URL.replace(/fundos\.json(\?.*)?$/, 'fundos-metrics.json');
  var SERIES_URL = window.LF_FUNDOS_SERIES_URL || DATA_URL.replace(/fundos\.json(\?.*)?$/, 'fundos_series/');
  var ETFS_URL = window.LF_FUNDOS_ETFS_URL || DATA_URL.replace(/fundos\.json(\?.*)?$/, 'fundos-etfs.json');
  // Os PPR têm comparador próprio. A pesquisa e o estado vazio levam para lá quem os procura aqui.
  var PPR_URL = window.LF_PPR_URL || '/comparador-ppr';
  var METRICS = {}, SERIES = {}, ETFS = null;   // ETFS: null por carregar, 'loading', {} carregado
  var DIFF_MAX = 0.3; // diferença máxima (p.p.) entre a rentabilidade do último ano civil pelas cotações e a da CMVM
  var SERIES_COLORS = ['#FD8D2B', '#2970FF', '#875BF7'];
  var MAX_SELECT = 3;
  var NA = '<span style="color:#96A0B0">-</span>';
  var SVG = { chevron: '<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M5 7.5L10 12.5L15 7.5" stroke="currentColor" stroke-width="1.67" stroke-linecap="round" stroke-linejoin="round"/></svg>', empty: '<svg width="48" height="48" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"> <path d="M0 19.2C0 12.4794 0 9.11905 1.30792 6.55211C2.4584 4.29417 4.29417 2.4584 6.55211 1.30792C9.11905 0 12.4794 0 19.2 0H28.8C35.5206 0 38.8809 0 41.4479 1.30792C43.7058 2.4584 45.5416 4.29417 46.6921 6.55211C48 9.11905 48 12.4794 48 19.2V28.8C48 35.5206 48 38.8809 46.6921 41.4479C45.5416 43.7058 43.7058 45.5416 41.4479 46.6921C38.8809 48 35.5206 48 28.8 48H19.2C12.4794 48 9.11905 48 6.55211 46.6921C4.29417 45.5416 2.4584 43.7058 1.30792 41.4479C0 38.8809 0 35.5206 0 28.8V19.2Z" fill="#F2F4F7"/> <path d="M28.2 33H18.9314C18.3256 33 18.0226 33 17.8824 32.8802C17.7607 32.7763 17.6961 32.6203 17.7086 32.4608C17.7231 32.2769 17.9373 32.0627 18.3657 31.6343L26.8686 23.1314C27.2646 22.7354 27.4627 22.5373 27.691 22.4632C27.8918 22.3979 28.1082 22.3979 28.309 22.4632C28.5373 22.5373 28.7354 22.7354 29.1314 23.1314L33 27V28.2M28.2 33C29.8802 33 30.7202 33 31.362 32.673C31.9265 32.3854 32.3854 31.9265 32.673 31.362C33 30.7202 33 29.8802 33 28.2M28.2 33H19.8C18.1198 33 17.2798 33 16.638 32.673C16.0735 32.3854 15.6146 31.9265 15.327 31.362C15 30.7202 15 29.8802 15 28.2V19.8C15 18.1198 15 17.2798 15.327 16.638C15.6146 16.0735 16.0735 15.6146 16.638 15.327C17.2798 15 18.1198 15 19.8 15H28.2C29.8802 15 30.7202 15 31.362 15.327C31.9265 15.6146 32.3854 16.0735 32.673 16.638C33 17.2798 33 18.1198 33 19.8V28.2M22.5 20.5C22.5 21.6046 21.6046 22.5 20.5 22.5C19.3954 22.5 18.5 21.6046 18.5 20.5C18.5 19.3954 19.3954 18.5 20.5 18.5C21.6046 18.5 22.5 19.3954 22.5 20.5Z" stroke="#CED5DF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/> </svg>', check: '<svg width="18" height="18" viewBox="0 0 20 20" fill="none"> <circle cx="10" cy="10" r="9" stroke="currentColor" stroke-width="1.5"/> <path d="M6 10.5l2.8 2.8L14.5 7.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/> </svg>', swipe: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M9 4l4 4-4 4M3 8h10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' };
  var INFO_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">'
    + '<circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.33"></circle>'
    + '<path d="M6.5 6.4a1.5 1.5 0 1 1 2 1.4.75.75 0 0 0-.5.7V9" stroke="currentColor" stroke-width="1.33" stroke-linecap="round"></path>'
    + '<circle cx="8" cy="11.2" r="0.75" fill="currentColor"></circle></svg>';

  var TYPE_NAMES = { fim: 'Fundos mobiliários', fii: 'Fundos imobiliários' };
  var CMVM_YEAR = null;   // ano civil das rentabilidades a 1 ano da CMVM, detetado pelas cotações (fundos-metrics.json)
  function lastYear() {
    if (CMVM_YEAR) return CMVM_YEAR;
    var iso = DATA && ((DATA.types[state.type] && DATA.types[state.type].cmvm_updated_on) || DATA.cmvm_updated_on || DATA.generated_at);
    var m = /^(\d{4})/.exec(iso || '');
    return (m ? parseInt(m[1], 10) : new Date().getFullYear()) - 1;
  }
  var TIP_SUB = 'Comissão máxima cobrada quando entras no fundo, segundo o DIF. Não está incluída na TEC nem nas rentabilidades apresentadas.';
  var TIP_RES = 'Comissão máxima cobrada quando resgatas, segundo o DIF. Em muitos fundos só se aplica nos primeiros anos e vai descendo com o tempo. Não está incluída na TEC nem nas rentabilidades apresentadas.';
  var TIP_TEC = 'Taxa de Encargos Correntes: percentagem do valor do fundo cobrada por ano em comissões de gestão, de depósito e outros custos recorrentes. Já está descontada nas rentabilidades apresentadas.';
  var TIP_RISK = 'Classe de risco de 1 (menor risco) a 7 (maior risco), calculada a partir da volatilidade do fundo segundo as regras da CMVM. Pode ser diferente do indicador de risco que aparece no DIF.';
  var TIP_DIF = 'Documento de Informação Fundamental: resumo oficial do fundo, com objetivos, riscos, cenários de desempenho e custos. O link abre o DIF mais recente no site da CMVM.';
  var TIP_MIN = 'Montante mínimo da primeira subscrição desta categoria, lido no DIF do fundo. Quando não aparece, o DIF não o indica: confirma no prospeto ou junto do banco que vende o fundo.';
  var TIP_ISIN = 'Código internacional que identifica esta categoria do fundo. Útil para o procurares num banco ou numa corretora.';
  var TIP_INICIO = 'Data de constituição ou de início de atividade do fundo indicada no seu documento (DIF ou prospeto). Algumas categorias começaram depois do fundo. Quando o documento não a indica, mostra a primeira cotação diária disponível, e "Mais de X anos" quando o fundo já existia antes disso mas a fonte de cotações não tem histórico mais antigo.';
  var TIP_RESGATE = 'Tempo entre o pedido de resgate e o pagamento, segundo os documentos do fundo. Nos fundos imobiliários o prazo é longo porque os imóveis demoram a vender.';
  var TIP_REND = 'Distribui: o fundo paga os rendimentos aos participantes de tempos a tempos, por isso o valor da unidade de participação cresce menos. Acumula: os rendimentos ficam no fundo e são reinvestidos. As rentabilidades apresentadas já incluem os rendimentos distribuídos.';
  var TIP_PRAZO = 'Período mínimo de detenção recomendado no DIF do fundo. Podes resgatar antes, mas o fundo foi pensado para este horizonte.';
  // ETF de referência por tipo de fundo (só fundos mobiliários). Nos flexíveis e nos
  // restantes mobiliários o tipo não diz quanto têm em ações, por isso segue-se a
  // classe de risco, como no comparador de PPR.
  var ETF_SHORT = { V20A: 'LifeStrategy 20', V40A: 'LifeStrategy 40', V60A: 'LifeStrategy 60', V80A: 'LifeStrategy 80', IWDA: 'MSCI World' };
  function benchTicker(f) {
    var t = typeLabel(f.type);
    if (/^Ações/.test(t)) return 'IWDA';
    if (/^Obrigações/.test(t)) return 'V20A';
    if (/^(Flexível|Outros)/.test(t) && f.risk != null) {
      var r = +f.risk;
      return r <= 2 ? 'V20A' : r === 3 ? 'V40A' : r === 4 ? 'V60A' : r === 5 ? 'V80A' : 'IWDA';
    }
    return null;   // mercado monetário e imobiliário: sem ETF comparável
  }
  var TIP_BENCH = 'Junta ao gráfico um ETF de referência para cada fundo: fundos de ações com o iShares Core MSCI World, fundos de obrigações com o Vanguard LifeStrategy 20% (80% em obrigações) e fundos flexíveis ou mistos segundo a classe de risco (1-2 LifeStrategy 20, 3 LifeStrategy 40, 4 LifeStrategy 60, 5 LifeStrategy 80, 6-7 MSCI World). Fundos do mercado monetário não têm ETF comparável. O ETF serve só como referência de mercado: a cotação já desconta os custos do ETF, mas não as comissões da corretora.';
  var TIP_10K = 'Quanto valiam a 31/12/{Y1} 10.000€ investidos a 31/12/{Y0}, o período mais longo em que todos os fundos escolhidos têm rentabilidades da CMVM (já líquidas da TEC). Desconta a comissão máxima de subscrição e o custo de saída que o DIF indica para o prazo recomendado. Quando o DIF não o indica, o resgate não é descontado. Não inclui impostos.';
  var MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  var DATA = null, LOAD_ERROR = null, chart = null;
  var state = { type: 'fim', selected: [null, null, null], committed: false,
    chartMode: null, period: 'max', bench: false, unit: 'pct' };
  var sel = { activeSlot: -1, query: '', highlightIdx: 0 };

  // ---------- helpers ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }
  function num(v, dp) { return v.toFixed(dp == null ? 2 : dp).replace('.', ','); }
  function pct(v) {
    if (v == null || isNaN(v)) return NA;
    var color = v >= 0 ? 'var(--green-text)' : '#B42318';
    return '<span style="color:' + color + ';font-weight:600">' + (v > 0 ? '+' : '') + num(v) + '%</span>';
  }
  // Cotações diárias de um fundo, só quando são fiáveis: nos fundos que distribuem
  // rendimentos só servem as cotações ajustadas (com os rendimentos), e a
  // rentabilidade do último ano civil (ou o YTD) tem de bater com a da CMVM.
  function quotes(f) {
    var m = f && METRICS[f.id];
    if (!m) return null;
    if ((m.distrib || f.rend === 'Distribui') && !m.adj) return null;
    if (m.cmvm_diff != null && Math.abs(m.cmvm_diff) > DIFF_MAX) return null;
    return m;
  }
  // Porque é que um fundo não tem cotações utilizáveis (para as notas).
  function noQuotesWhy(f) {
    var m = f && METRICS[f.id];
    if (!m) return 'sem cotações diárias';
    if ((m.distrib || f.rend === 'Distribui') && !m.adj) return 'distribui rendimentos, que a cotação não reflete';
    if (m.cmvm_diff != null && Math.abs(m.cmvm_diff) > DIFF_MAX) return 'as cotações não batem com a rentabilidade da CMVM';
    return 'menos de 1 ano de cotações';
  }
  // Rentabilidade de um ano civil: CMVM nos 3 últimos anos (calculada a partir das
  // anualizadas a 1, 2 e 3 anos), cotações diárias nos anteriores, YTD no ano em curso.
  function yearRet(f, y) {
    var ly = lastYear();
    if (y === ly + 1) return f.ytd == null ? null : f.ytd;
    var g = function (k, n) { return f[k] == null ? null : Math.pow(1 + f[k] / 100, n); };
    var v = null;
    if (y === ly) v = g('r1', 1);
    else if (y === ly - 1) v = g('r2', 2) != null && g('r1', 1) != null ? g('r2', 2) / g('r1', 1) : null;
    else if (y === ly - 2) v = g('r3', 3) != null && g('r2', 2) != null ? g('r3', 3) / g('r2', 2) : null;
    if (v != null) return Math.round((v - 1) * 10000) / 100;
    var m = quotes(f);
    return m && m.years && m.years[y] != null ? m.years[y] : null;
  }
  function yearFromQuotes(f, y) {
    var ly = lastYear();
    if (y >= ly - 2) return false;
    var m = quotes(f); return !!(m && m.years && m.years[y] != null);
  }
  function dmy(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
  function isoOf(ms) { return new Date(ms).toISOString().slice(0, 10); }
  // Rentabilidade acumulada a partir da anualizada: (1 + r)^anos - 1.
  function plainPct(v) { return v == null || isNaN(v) ? NA : num(v) + '%'; }
  function tipLabel(label, tip) {
    if (!tip) return label;
    var safe = esc(tip);
    // a última palavra fica colada ao ícone, para o ícone nunca ficar sozinho numa linha em mobile
    var cut = label.indexOf('<') === -1 ? label.lastIndexOf(' ') : -1;
    var head = cut > 0 ? label.slice(0, cut + 1) : '';
    var tail = cut > 0 ? label.slice(cut + 1) : label;
    return '<span class="lpc-label-tip">' + head + '<span class="lfc-nowrap">' + tail + '<span class="lpc-info-icon" tabindex="0" aria-label="' + safe + '">'
      + INFO_SVG + '<span class="lpc-tip-bubble">' + safe + '</span></span></span></span>';
  }
  function difLink(f, text) {
    if (!f.dif || !/^[0-9A-Fa-f]+$/.test(f.dif)) return NA;
    return '<a class="lfc-dif" href="' + DIF_URL + f.dif + '" target="_blank" rel="noopener noreferrer">' + text + '</a>';
  }
  function fmtInt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function minText(f) {
    if (f.closed) return 'Fechada a novas subscrições';
    if (f.min == null) return '';
    if (f.unit === 'UP') return fmtInt(f.min) + (f.min === 1 ? ' unidade' : ' unidades');
    if (f.unit === 'USD') return fmtInt(f.min) + ' USD';
    return fmtInt(f.min) + '€';
  }
  // Comissões máximas indicadas no DIF: 0 mostra "0%", acima disso "Até X%".
  function feeText(v) {
    if (v == null) return NA;
    if (v === 0) return '0%';
    return 'Até ' + num(v, v * 100 % 100 === 0 ? 0 : (v * 100 % 10 === 0 ? 1 : 2)) + '%';
  }
  function isInst(f) { return f.min != null && f.unit !== 'UP' && f.min >= 50000; }
  function riskPill(rc) {
    /* dados não confiáveis: a classe de risco só passa se for um número de 1 a 7 */
    rc = (typeof rc === 'number' && rc >= 1 && rc <= 7) ? rc : 0;
    if (!rc) return NA;
    var bars = '';
    for (var i = 1; i <= 7; i++) bars += '<span class="lpc-risk-bar h' + i + (i <= rc ? ' is-filled' : '') + '"></span>';
    return '<span class="lpc-risk-pill" aria-label="Classe de risco ' + rc + ' em 7">'
      + '<span class="lpc-risk-bars" aria-hidden="true">' + bars + '</span><span>' + rc + '/7</span></span>';
  }
  // "FUNDOS DE INVESTIMENTO DE AÇÕES HARMONIZADOS" -> "Ações"
  function typeLabel(t) {
    var u = String(t || '').toUpperCase();
    if (!u) return '';
    var alt = /ALTERNATIVO/.test(u) || /N[ÃA]O HARMONIZAD/.test(u);
    var base = null;
    if (/MERCADO MONET/.test(u)) base = 'Mercado monetário';
    else if (/OBRIGA[ÇC][ÕO]ES/.test(u)) base = 'Obrigações';
    else if (/(^|\s)A[ÇC][ÕO]ES/.test(u)) base = 'Ações';
    else if (/FLEX[ÍI]VE/.test(u)) base = 'Flexível';
    else if (/IMOBILI[ÁA]RI/.test(u)) base = 'Imobiliário';
    else if (/VALORES MOBILI[ÁA]RIOS|MOBILI[ÁA]RIO/.test(u) || /^FUNDOS DE INVESTIMENTO ALTERNATIVO N[ÃA]O HARMONIZADOS$/.test(u)) base = 'Outros';
    if (!base) { var l = String(t).toLowerCase(); return l.charAt(0).toUpperCase() + l.slice(1); }
    return base + (alt ? ' (alternativo)' : '');
  }
  function shortManager(m) {
    return String(m || '').replace(/\s*[-,]\s*(Sociedade Gestora de Organismos de Investimento Cole[c]?tivo|Sociedade de Capital de Risco|SGOIC|SCR|SGIIC).*$/i, '')
      .replace(/,?\s*S\.?A\.?$/i, '').trim();
  }
  // Nome curto: tira a designação legal ("Fundo de Investimento Mobiliário Aberto de
  // Ações", etc.) e passa as palavras em maiúsculas a maiúscula inicial.
  var LEGAL_RE = /(?:\s*[-–,]\s*|\s+|^)(?:sub)?fundo de investimento(?:\s+(?:mobili[áa]rio|imobili[áa]rio|alternativo|aberto|fl+ex[íi]vel|(?:de|e|em)\s+a[cç]+[õo]es|de\s+obriga[çc][õo]es|do\s+mercado\s+monet[áa]rio))*(?=\s|$)/gi;
  var KEEP_UP = { GNB: 1, BPI: 1, IMGA: 1, CA: 1, EUA: 1, USD: 1, BIZ: 1, VIP: 1, AF: 1, VTLS: 1, OIAVM: 1, OICVM: 1, GV: 1, BTG: 1, LFO: 1, US: 1, ABANCA: 1, LYNX: 1, DECO: 1, II: 1, III: 1 };
  var SMALL = { DE: 1, DO: 1, DA: 1, DOS: 1, DAS: 1, E: 1, EM: 1 };
  function shortName(name) {
    var n = String(name || '').replace(LEGAL_RE, ' ').replace(/\s+/g, ' ').replace(/^\s*[-–,]\s*|\s*[-–,]\s*$/g, '').trim();
    if (!n) n = String(name || '');
    n = n.split(' ').map(function (w, i) {
      if (i > 0 && SMALL[w]) return w.toLowerCase();
      if (/\d/.test(w) || w.length < 2 || w !== w.toUpperCase() || !/[A-ZÀ-Ý]/.test(w)) return w;
      if (KEEP_UP[w]) return w;
      return w.charAt(0) + w.slice(1).toLowerCase();
    }).join(' ');
    return n.replace(/DECO Proteste/i, 'DECO PROteste');
  }
  function shortCat(c) { return String(c || '').replace(/^Categoria\s+/i, 'Cat. '); }
  // Nome a mostrar de uma categoria: nome curto do fundo e, se o fundo tiver
  // mais de uma categoria, a categoria entre parênteses.
  function label(f) {
    var g = f._group;
    if (!g) return shortName(f.name);
    return g.name + (g.cats.length > 1 && f._cat ? ' (' + shortCat(f._cat) + ')' : '');
  }
  // Um fundo (NUM_FUN) pode ter várias categorias de unidades de participação.
  // A lista mostra uma linha por fundo, com a categoria de histórico mais longo
  // (em caso de empate, a de TEC mais alta); as restantes abrem por baixo.
  var CAT_RE = /\s+[-–]\s+((?:Categoria|Classe)\s+.+)$/i;
  var GROUPS = {};
  function splitName(name) {
    var m = CAT_RE.exec(name || '');
    return m ? { base: name.slice(0, m.index), cat: m[1] } : { base: name || '', cat: '' };
  }
  function histLen(f) {
    var n = 0; ['ytd', 'r1', 'r2', 'r3', 'r5', 'r10'].forEach(function (k) { if (f[k] != null) n++; });
    return n;
  }
  function buildGroups() {
    GROUPS = {};
    Object.keys(DATA.types).forEach(function (t) {
      var map = {}, list = [];
      (DATA.types[t].funds || []).forEach(function (f) {
        if (f.reserved || f.closed) return;   // categorias reservadas a entidades do grupo ou fechadas a novas subscrições não entram
        var sn = splitName(f.name); f._base = sn.base; f._cat = sn.cat;
        var key = (f.num_fun != null ? 'n' + f.num_fun : 'b') + '|' + norm(sn.base);   // subfundos partilham o NUM_FUN
        if (!map[key]) { map[key] = { key: key, cats: [] }; list.push(map[key]); }
        map[key].cats.push(f);
      });
      list.forEach(function (g) {
        g.cats.sort(function (a, b) {
          return ((a.closed ? 1 : 0) - (b.closed ? 1 : 0)) || (isInst(a) - isInst(b)) || (histLen(b) - histLen(a)) || ((a.tec == null ? 99 : a.tec) - (b.tec == null ? 99 : b.tec)) || a.name.localeCompare(b.name, 'pt');
        });
        g.rep = g.cats[0];
        // nome do fundo: parte comum quando todas as categorias a partilham
        var same = g.cats.every(function (c) { return c._base === g.rep._base; });
        g.name = shortName(same ? g.rep._base : g.rep.name);
        g.full = same ? g.rep._base : g.rep.name;
        g.cats.forEach(function (c) { c._group = g; });
      });
      GROUPS[t] = list;
    });
  }
  function groups() { return GROUPS[state.type] || []; }
  function funds() { return (DATA && DATA.types[state.type] && DATA.types[state.type].funds) || []; }
  function byId(id) { var a = funds(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function selectedIds() { return state.selected.filter(function (x) { return !!x; }); }
  function pairs() {
    if (!state.committed) return [];
    var out = [];
    state.selected.forEach(function (id, i) { var f = id && byId(id); if (f) out.push({ fund: f, slot: i }); });
    return out;
  }
  function el(id) { return document.getElementById(id); }

  // ---------- markup ----------
  function slotHtml(i) {
    return '<div class="lpc-slot" data-slot="' + i + '">'
      + '<div class="lpc-slot-label"><span class="lpc-slot-dot"></span>Fundo ' + (i + 1) + '</div>'
      + '<div class="lpc-slot-wrap"><input type="text" class="lpc-slot-input" placeholder="Pesquisar..." autocomplete="off" aria-label="Fundo ' + (i + 1) + '">'
      + '<span class="lpc-slot-chevron" aria-hidden="true">' + SVG.chevron + '</span>'
      + '<button type="button" class="lpc-slot-clear" aria-label="Remover">×</button></div></div>';
  }
  root.innerHTML = '<div class="lpc-container">'
    + '<div class="lpc-card">'
    + '<div class="lpc-section-label"><span>Tipo de fundo</span></div>'
    + '<div class="lfc-type-row"><div class="lpc-tabs lpc-mode-toggle" id="lfc-type-tabs" role="tablist">'
    + '<button type="button" class="lpc-tab is-active" data-type="fim">' + TYPE_NAMES.fim + '</button>'
    + '<button type="button" class="lpc-tab" data-type="fii">' + TYPE_NAMES.fii + '</button></div></div>'
    + '<div class="lpc-section-label"><span>Escolhe até 3 fundos para comparar</span>'
    + '<span class="lpc-counter" id="lfc-counter">0/3 selecionados</span></div>'
    + '<div class="lpc-slots" id="lfc-slots">' + slotHtml(0) + slotHtml(1) + slotHtml(2) + '</div>'
    + '<div class="lpc-calculate-row"><button type="button" class="lpc-calculate-btn" id="lfc-calculate-btn" disabled>Comparar</button></div>'
    + '</div>'
    + '<div class="lpc-empty-state" id="lfc-empty-state"><span class="lpc-empty-state-icon" aria-hidden="true">' + SVG.empty + '</span>'
    + '<p class="lpc-empty-state-text">Escolhe os fundos e clica em <strong>Comparar</strong> para veres os resultados.</p>'
    + '<p class="lpc-empty-state-text lfc-empty-ppr">Procuras um PPR? Estão no <a class="lfc-ppr-link" href="' + esc(PPR_URL) + '">comparador de PPR</a>.</p></div>'
    + '<div class="lpc-results" id="lfc-results" style="display:none">'
    + '<div class="lpc-chart-card" id="lfc-chart-card"><div class="lpc-chart-title-row"><div class="lpc-tabs-title" id="lfc-chart-title">Rentabilidade anual</div>'
    + '<div class="lpc-chart-menu"><button type="button" class="lpc-chart-menu-btn" id="lfc-chart-menu-btn" aria-label="Opções do gráfico" aria-haspopup="true" aria-expanded="false">'
    + '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="3" r="1.4" fill="currentColor"/><circle cx="8" cy="8" r="1.4" fill="currentColor"/><circle cx="8" cy="13" r="1.4" fill="currentColor"/></svg></button>'
    + '<div class="lpc-chart-menu-dropdown" id="lfc-chart-menu-dropdown" hidden role="menu">'
    + '<button type="button" class="lpc-chart-menu-item" data-action="export-png" role="menuitem"><span class="lpc-chart-menu-icon" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 16 16" fill="none"><rect x="2" y="2" width="12" height="12" rx="2" stroke="currentColor" stroke-width="1.33"/><path d="M5.33 11.33V9.33M8 11.33V6.67M10.67 11.33V4.67" stroke="currentColor" stroke-width="1.33" stroke-linecap="round"/></svg></span><span class="lpc-chart-menu-label">Descarregar gráfico</span></button>'
    + '<div class="lpc-chart-menu-divider" role="separator" aria-hidden="true"></div>'
    + '<button type="button" class="lpc-chart-menu-item" data-action="share-link" role="menuitem"><span class="lpc-chart-menu-icon" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M8 10.67V2M8 2L5 5M8 2l3 3M2.67 10.67v1.33a1.33 1.33 0 0 0 1.33 1.33h8a1.33 1.33 0 0 0 1.33-1.33v-1.33" stroke="currentColor" stroke-width="1.33" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span class="lpc-chart-menu-label">Copiar link</span></button>'
    + '</div></div></div>'
    + '<div class="lpc-chart-modes-row lfc-modes-row"><div class="lpc-tabs lpc-mode-toggle" id="lfc-mode-tabs">'
    + '<button type="button" class="lpc-tab is-active" data-mode="evo">Evolução</button>'
    + '<button type="button" class="lpc-tab" data-mode="year">Ano a ano</button></div>'
    + '<span class="lpc-mobile-label lpc-benchmark-label-mobile lfc-bench-el">Comparar com ETF de referência<span class="lpc-info-icon" tabindex="0" aria-label="' + esc(TIP_BENCH) + '">' + INFO_SVG + '<span class="lpc-tip-bubble">' + esc(TIP_BENCH) + '</span></span></span>'
    + '<label class="lpc-benchmark-toggle lfc-bench-el" for="lfc-bench-checkbox"><input type="checkbox" id="lfc-bench-checkbox">'
    + '<span class="lpc-benchmark-text">ETF de referência</span>'
    + '<span class="lpc-info-icon" tabindex="0" aria-label="' + esc(TIP_BENCH) + '">' + INFO_SVG + '<span class="lpc-tip-bubble">' + esc(TIP_BENCH) + '</span></span>'
    + '<span class="lpc-benchmark-state" id="lfc-bench-state">Inativo</span></label></div>'
    + '<div class="lpc-chart-periods-row lfc-periods-row" id="lfc-periods-row" style="display:none"><div class="lpc-tabs" id="lfc-period-tabs">'
    + '<button type="button" class="lpc-tab" data-period="1y">1 ano</button>'
    + '<button type="button" class="lpc-tab" data-period="3y">3 anos</button>'
    + '<button type="button" class="lpc-tab" data-period="5y">5 anos</button>'
    + '<button type="button" class="lpc-tab" data-period="max">Máximo</button></div>'
    + '<div class="lpc-tabs lfc-unit-tabs" id="lfc-unit-tabs" role="group" aria-label="Unidade do gráfico">'
    + '<button type="button" class="lpc-tab is-active" data-unit="pct">%</button>'
    + '<button type="button" class="lpc-tab" data-unit="eur">10.000€</button></div></div>'
    + '<div class="lfc-chart-since" id="lfc-chart-since" style="display:none"></div>'
    + '<div class="lpc-chart-canvas-wrap"><canvas id="lfc-chart"></canvas></div>'
    + '<div class="lpc-chart-note" id="lfc-chart-note"></div></div>'
    + '<div class="lpc-card" id="lfc-compare-card"><div class="lpc-section-title" style="margin-bottom: 24px;">Comparação detalhada</div>'
    + '<div class="lpc-table-scroll"><div class="lpc-table-wrap"><table class="lpc-table" id="lfc-compare-table">'
    + '<thead><tr id="lfc-compare-head"></tr><tr id="lfc-compare-cats" class="lfc-cats-row" style="display:none"></tr></thead><tbody id="lfc-compare-body"></tbody></table></div>'
    + '<div class="lpc-swipe-pipes" id="lfc-compare-pipes" aria-hidden="true"></div></div>'
    + '<div class="lpc-swipe-hint" aria-hidden="true">' + SVG.swipe + 'Desliza para ver todos os fundos</div>'
    + '<p class="lpc-risk-footnote" id="lfc-compare-note"></p></div>'
    + '<div class="lpc-card" id="lfc-risk-card" style="display:none"><div class="lpc-section-title" style="margin-bottom: 24px;">Métricas de risco</div>'
    + '<div class="lpc-table-scroll"><div class="lpc-table-wrap"><table class="lpc-table" id="lfc-risk-table">'
    + '<thead><tr id="lfc-risk-head"></tr></thead><tbody id="lfc-risk-body"></tbody></table></div>'
    + '<div class="lpc-swipe-pipes" id="lfc-risk-pipes" aria-hidden="true"></div></div>'
    + '<div class="lpc-swipe-hint" aria-hidden="true">' + SVG.swipe + 'Desliza para ver todos os fundos</div>'
    + '<p class="lpc-risk-footnote" id="lfc-risk-note"></p></div>'
    + '</div>'
    + '<div class="lpc-footer-updated" id="lfc-updated"><span class="lpc-updated-check" aria-hidden="true">' + SVG.check + '</span>'
    + '<span id="lfc-updated-text">A carregar dados...</span></div>'
    + '</div>';

  // ---------- selector (igual ao comparador de PPR) ----------
  var dropdownEl = null;
  // Quem escreve "PPR" ou "reforma" procura um PPR, que não está nesta lista.
  function wantsPpr(query) {
    var q = norm(query);
    return q.indexOf('ppr') !== -1 || q.indexOf('reforma') !== -1;
  }
  // Linha da lista que leva ao comparador de PPR (não conta para as setas nem para o Enter).
  function pprOptionHtml() {
    return '<a class="lpc-option lfc-ppr-option" href="' + esc(PPR_URL) + '">'
      + '<span class="lfc-option-name">Procuras um PPR?</span>'
      + '<span class="lfc-option-meta">Estão no comparador de PPR →</span></a>';
  }
  function filterFunds(query) {
    var q = norm(query).trim();
    var already = selectedIds();
    var pool = groups().filter(function (g) { return !g.cats.some(function (c) { return already.indexOf(c.id) !== -1; }); });
    if (q) pool = pool.filter(function (g) { return norm(g.name).indexOf(q) !== -1 || norm(g.full).indexOf(q) !== -1 || norm(g.rep.manager).indexOf(q) !== -1; });
    pool = pool.slice().sort(function (a, b) {
      return typeLabel(a.rep.type).localeCompare(typeLabel(b.rep.type), 'pt') || a.name.localeCompare(b.name, 'pt');
    });
    return pool.slice(0, 400).map(function (g) {
      return { id: g.rep.id, name: g.name, group: typeLabel(g.rep.type) || 'Outros', manager: shortManager(g.rep.manager) };
    });
  }
  function renderDropdown() {
    if (!dropdownEl) {
      dropdownEl = document.createElement('div');
      dropdownEl.className = 'lpc-dropdown';
      dropdownEl.setAttribute('data-lenis-prevent', '');
    }
    var dd = dropdownEl, idx = sel.activeSlot;
    root.querySelectorAll('.lpc-slot').forEach(function (s) {
      s.classList.toggle('is-open', parseInt(s.dataset.slot, 10) === idx);
    });
    if (idx < 0) { dd.classList.remove('is-open'); if (dd.parentNode) dd.parentNode.removeChild(dd); return; }
    var wrap = root.querySelectorAll('.lpc-slot')[idx].querySelector('.lpc-slot-wrap');
    if (dd.parentNode !== wrap) { if (dd.parentNode) dd.parentNode.removeChild(dd); wrap.appendChild(dd); }
    if (!DATA) {
      dd.innerHTML = '<div class="lpc-option-empty">' + (LOAD_ERROR ? 'Não foi possível carregar os dados' : 'A carregar dados...') + '</div>';
      dd.classList.add('is-open'); return;
    }
    var matches = filterFunds(sel.query);
    if (sel.highlightIdx >= matches.length) sel.highlightIdx = 0;
    var ppr = wantsPpr(sel.query);
    if (!matches.length) {
      // sem resultados: quem escreveu "PPR" vê só o atalho; os outros veem o aviso e o atalho por baixo
      dd.innerHTML = (ppr ? '' : '<div class="lpc-option-empty">Nenhum fundo encontrado</div>')
        + (ppr || norm(sel.query).trim() ? pprOptionHtml() : '');
    } else {
      var lastGroup = null;
      dd.innerHTML = (ppr ? pprOptionHtml() : '') + matches.map(function (f, i) {
        var head = '';
        if (f.group !== lastGroup) { lastGroup = f.group; head = '<div class="lfc-option-group">' + esc(f.group) + '</div>'; }
        return head + '<div class="lpc-option ' + (i === sel.highlightIdx ? 'is-highlighted' : '') + '" data-id="' + esc(f.id) + '">'
          + '<span class="lfc-option-name">' + esc(f.name) + '</span>'
          + (f.manager ? '<span class="lfc-option-meta">' + esc(f.manager) + '</span>' : '') + '</div>';
      }).join('');
      dd.querySelectorAll('.lpc-option[data-id]').forEach(function (opt) {
        opt.addEventListener('mousedown', function (e) { e.preventDefault(); selectFund(idx, opt.dataset.id); });
      });
    }
    // o link do PPR abre no clique; o mousedown só impede o campo de perder o foco e fechar a lista antes
    var pprOpt = dd.querySelector('.lfc-ppr-option');
    if (pprOpt) pprOpt.addEventListener('mousedown', function (e) { e.preventDefault(); });
    dd.classList.add('is-open');
  }
  function renderSelector() {
    root.querySelectorAll('.lpc-slot').forEach(function (slot, i) {
      var f = state.selected[i] ? byId(state.selected[i]) : null;
      var input = slot.querySelector('.lpc-slot-input');
      if (f) { slot.classList.add('is-filled'); input.value = label(f); input.title = f.name; input.readOnly = true; }
      else { slot.classList.remove('is-filled'); if (sel.activeSlot !== i) input.value = ''; input.title = ''; input.readOnly = false; }
    });
    el('lfc-counter').textContent = selectedIds().length + '/' + MAX_SELECT + ' selecionados';
    renderDropdown();
  }
  function updateBtn() {
    var btn = el('lfc-calculate-btn');
    var any = selectedIds().length > 0;
    btn.disabled = !any;
    btn.classList.toggle('is-dirty', any && !state.committed);
  }
  function selectFund(slotIdx, id) {
    var existing = state.selected.indexOf(id);
    if (existing !== -1 && existing !== slotIdx) state.selected[existing] = null;
    state.selected[slotIdx] = id;
    sel.query = ''; sel.highlightIdx = 0; sel.activeSlot = -1;
    // depois da primeira comparação, trocar de fundo atualiza logo os resultados
    if (state.committed) state.chartMode = null;
    renderAll();
  }
  function clearSlot(i) {
    state.selected[i] = null;
    if (!selectedIds().length) state.committed = false;
    renderAll();
  }
  root.querySelectorAll('.lpc-slot').forEach(function (slot) {
    var idx = parseInt(slot.dataset.slot, 10);
    var input = slot.querySelector('.lpc-slot-input');
    function open() {
      sel.activeSlot = idx; sel.query = ''; sel.highlightIdx = 0;
      if (state.selected[idx]) { input.readOnly = false; input.value = ''; }
      renderDropdown();
    }
    input.addEventListener('focus', open);
    input.addEventListener('click', open);
    input.addEventListener('blur', function () {
      setTimeout(function () {
        if (sel.activeSlot !== idx) return;
        sel.activeSlot = -1;
        var f = state.selected[idx] && byId(state.selected[idx]);
        if (f) { input.value = label(f); input.readOnly = true; } else { input.value = ''; }
        renderDropdown();
      }, 150);
    });
    input.addEventListener('input', function (e) {
      sel.activeSlot = idx; sel.query = e.target.value; sel.highlightIdx = 0; renderDropdown();
    });
    input.addEventListener('keydown', function (e) {
      var matches = filterFunds(sel.query);
      if (e.key === 'ArrowDown') { e.preventDefault(); sel.highlightIdx = Math.min(matches.length - 1, sel.highlightIdx + 1); renderDropdown(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel.highlightIdx = Math.max(0, sel.highlightIdx - 1); renderDropdown(); }
      else if (e.key === 'Enter' && matches[sel.highlightIdx]) { e.preventDefault(); selectFund(idx, matches[sel.highlightIdx].id); input.blur(); }
      else if (e.key === 'Enter' && !matches.length && wantsPpr(sel.query)) { e.preventDefault(); window.location.href = PPR_URL; }
      else if (e.key === 'Escape') { sel.activeSlot = -1; renderDropdown(); input.blur(); }
    });
    slot.querySelector('.lpc-slot-clear').addEventListener('click', function (e) { e.preventDefault(); clearSlot(idx); });
  });

  // ---------- resultados ----------
  // Período comum. Os dois gráficos e a linha dos 10.000€ comparam sempre o mesmo
  // período: os anos civis completos em que todos os fundos escolhidos têm rentabilidade.
  var CMVM_ASOF = null;   // data da última cotação nas rentabilidades da CMVM ("até hoje")
  function asofIso() {
    if (CMVM_ASOF) return CMVM_ASOF;
    var iso = DATA && ((DATA.types[state.type] && DATA.types[state.type].cmvm_updated_on) || DATA.cmvm_updated_on || DATA.generated_at);
    return String(iso || isoOf(Date.now())).slice(0, 10);
  }
  // Primeiro ano civil a partir do qual o fundo tem rentabilidade em todos os anos até ao último.
  function firstYear(f) {
    var ly = lastYear(), y = null;
    for (var k = ly; k > ly - 40; k--) { if (yearRet(f, k) == null) break; y = k; }
    return y;
  }
  // Valor do fundo a 31/12/y, com 31/12 do último ano civil = 1. Usa a anualizada da
  // CMVM quando há uma para esse prazo (exata) e, senão, a cadeia dos anos.
  function valAt(f, y) {
    var ly = lastYear(), n = ly - y;
    if (n <= 0) return 1;
    if (f['r' + n] != null) return Math.pow(1 + f['r' + n] / 100, -n);
    var g = 1;
    for (var k = ly; k > y; k--) { var r = yearRet(f, k); if (r == null) return null; g /= (1 + r / 100); }
    return g;
  }
  function span(ps) {
    // sem rentabilidades da CMVM (nem anos completos nem o ano em curso): ficam fora dos gráficos anuais
    var withData = [], none = [];
    ps.forEach(function (p) { (firstYear(p.fund) != null || p.fund.ytd != null ? withData : none).push(p); });
    var fy = withData.map(function (p) { return firstYear(p.fund); });
    var short = withData.filter(function (p, i) { return fy[i] == null; });
    var y0 = !withData.length || short.length ? null : Math.max.apply(null, fy);
    var lim = y0 == null ? [] : withData.filter(function (p, i) { return fy[i] === y0; });
    if (lim.length === withData.length) lim = [];
    return { all: ps, ps: withData, none: none, short: short, y0: y0, lim: lim,
      weekly: ps.length > 0 && ps.every(function (p) { return quotes(p.fund); }) };
  }
  // Fins de ano com valor para todos os fundos: do início do período comum ao último ano
  // civil e, quando todos têm a anualizada da CMVM a 5 ou a 10 anos, também esses pontos.
  function yearEnds(s) {
    var ly = lastYear(), ends = [];
    if (s.y0 == null) return ends;
    for (var y = s.y0 - 1; y <= ly; y++) ends.push(y);
    [5, 10].forEach(function (k) {
      if (ly - k < ends[0] && s.ps.every(function (p) { return p.fund['r' + k] != null; })) ends.unshift(ly - k);
    });
    return ends;
  }
  // Porque é que um fundo limita o período: recente (dados), com cotações a meio de um
  // ano (anos completos) ou antigo mas sem os anos um a um na CMVM.
  function limWord(s) {
    if (s.lim.every(function (p) { return quotes(p.fund); })) return 'anos completos';
    return s.lim.some(function (p) { return p.fund.r5 != null; }) ? 'rentabilidades ano a ano' : 'dados';
  }
  function joinE(a) { return a.length > 1 ? a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1] : (a[0] || ''); }
  function oFund(p) { return 'o ' + label(p.fund); }
  // Frase curta por cima do gráfico: desde quando se compara e porquê.
  function setSince(s, start, lim, word, weekly) {
    var t = '';
    if (start && lim && lim.length) {
      t = 'Comparação desde ' + start + ': ' + joinE(lim.map(oFund)) + (lim.length > 1 ? ' só têm ' : ' só tem ') + word + ' a partir daí.';
    } else if (!start && s.short.length && s.ps.length > 1) {
      t = joinE(s.short.map(oFund)) + (s.short.length > 1 ? ' ainda não têm' : ' ainda não tem') + ' um ano completo, por isso só dá para comparar ' + (lastYear() + 1) + '.';
      t = t.charAt(0).toUpperCase() + t.slice(1);
    }
    if (s.none.length && !weekly) t += (t ? ' ' : '') + 'Sem rentabilidades publicadas: ' + s.none.map(function (p) { return label(p.fund); }).join('; ') + '.';
    var box = el('lfc-chart-since');
    box.textContent = t; box.style.display = t ? '' : 'none';
  }
  // Botões de período (valem para os dois gráficos). Devolve o período em vigor.
  function setPeriods(avail, evo) {
    var period = avail[state.period] ? state.period : 'max', any = false;
    root.querySelectorAll('#lfc-period-tabs .lpc-tab').forEach(function (b) {
      var k = b.dataset.period, on = k === 'max' || !!avail[k];
      if (on && k !== 'max') any = true;
      b.style.display = on ? '' : 'none';
      b.classList.toggle('is-active', k === period);
    });
    // a unidade (% ou 10.000€) só existe na Evolução
    el('lfc-period-tabs').style.display = any ? '' : 'none';
    el('lfc-unit-tabs').style.display = evo ? '' : 'none';
    root.querySelectorAll('#lfc-unit-tabs .lpc-tab').forEach(function (b) { b.classList.toggle('is-active', b.dataset.unit === state.unit); });
    el('lfc-periods-row').style.display = any || evo ? '' : 'none';
    return period;
  }
  var PERIOD_YEARS = { '1y': 1, '3y': 3, '5y': 5 };
  // Modo do gráfico: abre sempre na Evolução, quando há dados para ela.
  function chartMode(s) {
    s = s || span(pairs());
    if (!(s.weekly || s.y0 != null)) return 'year';
    if (!s.ps.length) return 'evo';
    return state.chartMode || 'evo';
  }
  function loadSeries(id) {
    if (SERIES[id] !== undefined) return;
    SERIES[id] = 'loading';
    getJson(SERIES_URL + encodeURIComponent(id) + '.json')
      .then(function (d) { SERIES[id] = (d && d.start && d.values && d.values.length > 4) ? d : null; })
      .catch(function () { SERIES[id] = null; })
      .then(function () { if (state.committed && chartMode() === 'evo') renderChart(); });
  }
  function benchOn(ps) { return state.bench && state.type === 'fim' && ps.some(function (p) { return benchTicker(p.fund); }); }
  function loadEtfs() {
    ETFS = 'loading';
    getJson(ETFS_URL).then(function (d) { ETFS = (d && d.etfs) || {}; }).catch(function () { ETFS = {}; })
      .then(function () { if (state.committed && chartMode() === 'evo') renderChart(); });
  }
  var WEEK = 7 * 864e5, PERIOD_WEEKS = { '1y': 52, '3y': 156, '5y': 261 };
  var GREYS = ['#667085', '#98A2B3', '#344054'];
  // Legenda: nome do fundo e, ao lado, o resultado do período (d._res). O nome encurta
  // o que for preciso para o texto caber na largura do gráfico.
  function legendCfg() {
    return { position: 'bottom', labels: { boxWidth: 10, boxHeight: 10, font: { family: 'Inter', size: 12 }, color: '#3A4454',
      generateLabels: function (c) {
        var ctx = c.ctx, maxW = Math.max(140, c.width - 24);
        ctx.save(); ctx.font = '12px Inter, sans-serif';
        var out = c.data.datasets.map(function (d, i) {
          var name = d.label.length > 46 ? d.label.slice(0, 45) + '…' : d.label, res = d._res ? '  ' + d._res : '';
          while (name.length > 12 && ctx.measureText(name + res).width > maxW) name = name.replace(/…$/, '').slice(0, -1) + '…';
          var col = d.borderColor || d.backgroundColor;
          return { text: name + res, fillStyle: col, strokeStyle: col, lineWidth: 0, datasetIndex: i, hidden: !c.isDatasetVisible(i) };
        });
        ctx.restore();
        return out;
      } } };
  }
  // Unidade em vigor no gráfico desenhado: % ou o valor de 10.000€ investidos no início.
  var curEur = false;
  function EUR_NOTE() { return curEur ? ' Valores de 10.000€ investidos no início, sem comissões de subscrição e de resgate.' : ''; }
  function fmtVal(v) {
    if (v == null) return '-';
    return curEur ? fmtInt(Math.round(v)) + '€' : (v > 0 ? '+' : '') + num(v) + '%';
  }
  function applyUnit(datasets) {
    if (!curEur) return;
    function e(v) { return v == null ? null : Math.round(100 * (100 + v)); }
    datasets.forEach(function (d) {
      d.data = d.data.map(function (v) { return v != null && typeof v === 'object' ? { x: v.x, y: e(v.y) } : e(v); });
    });
  }
  function valTip(ctx) {
    var nm = ctx.dataset.label; if (nm.length > 40) nm = nm.slice(0, 39) + '…';
    return nm + ': ' + fmtVal(ctx.parsed.y);
  }
  // Rodapé do tooltip: diferença entre os fundos (o ETF de referência não entra).
  function diffTip(items) {
    var vals = items.filter(function (i) { return !i.dataset._etf && i.parsed.y != null; }).map(function (i) { return i.parsed.y; });
    if (vals.length < 2) return '';
    var d = Math.max.apply(null, vals) - Math.min.apply(null, vals);
    return (vals.length === 2 ? 'Diferença: ' : 'Do melhor ao pior: ') + (curEur ? fmtInt(Math.round(d)) + '€' : num(Math.round(d * 100) / 100) + ' p.p.');
  }
  function yAxis(grace) {
    var eur = curEur;
    return { grid: { color: '#F2F4F7' }, border: { display: false }, grace: grace || 0,
      ticks: { font: { family: 'Inter', size: 12 }, color: '#697386',
        callback: function (v) { return eur ? fmtInt(Math.round(v)) + '€' : String(v).replace('.', ',') + '%'; } } };
  }
  // Resultado à vista, na legenda: o valor final de cada linha ou o acumulado das barras.
  function resText(v) {
    return v == null ? '' : curEur ? fmtInt(Math.round(v)) + '€' : (v > 0 ? '+' : '') + v.toFixed(1).replace('.', ',') + '%';
  }
  function lineResult(datasets) {
    datasets.forEach(function (d) {
      var v = null;
      for (var i = d.data.length - 1; i >= 0 && v == null; i--) { var x = d.data[i]; v = x != null && typeof x === 'object' ? x.y : x; }
      d._res = resText(v);
    });
  }
  // Valores em cima das barras (Ano a ano com poucos anos). Só aparecem se couberem em todas.
  var BAR_LABELS = { id: 'lfcBarLabels', afterDatasetsDraw: function (c) {
    var o = c.options.plugins.lfcBarLabels;
    if (!o || !o.on) return;
    var ctx = c.ctx, bars = [];
    c.data.datasets.forEach(function (ds, i) {
      if (!c.isDatasetVisible(i)) return;
      c.getDatasetMeta(i).data.forEach(function (b, j) { if (ds.data[j] != null) bars.push({ b: b, v: ds.data[j], c: ds.backgroundColor }); });
    });
    function txt(v, d) { var n = Number(v.toFixed(d)); return (n > 0 ? '+' : '') + n.toFixed(d).replace('.', ',') + '%'; }
    function shade(hex) {   // cor da barra, mais escura, para o texto se ler
      var m = /^#([0-9a-f]{6})$/i.exec(hex || '');
      if (!m) return '#3A4454';
      var n = parseInt(m[1], 16);
      return 'rgb(' + [n >> 16, (n >> 8) & 255, n & 255].map(function (c) { return Math.round(c * 0.72); }).join(',') + ')';
    }
    ctx.save();
    ctx.font = '600 11px Inter, sans-serif'; ctx.textAlign = 'center';
    bars.sort(function (p, q) { return p.b.x - q.b.x; });
    // cada valor fica junto à sua barra; se chocar com o do lado, sobe um ou dois níveis
    function place(dec) {
      var done = [];
      for (var i = 0; i < bars.length; i++) {
        var x = bars[i], t = txt(x.v, dec), w = ctx.measureText(t).width, up = x.v >= 0, y = up ? x.b.y - 3 : x.b.y + 3, lvl = 0;
        var hit = function (yy) { return done.some(function (q) { return q.up === up && Math.abs(q.x - x.b.x) < (q.w + w) / 2 + 3 && Math.abs(q.y - yy) < 12; }); };
        while (hit(y) && lvl < 2) { y += up ? -12 : 12; lvl++; }
        if (hit(y)) return null;
        done.push({ x: x.b.x, y: y, w: w, up: up, t: t, c: shade(x.c) });
      }
      return done;
    }
    (place(1) || place(0) || []).forEach(function (q) {
      ctx.textBaseline = q.up ? 'bottom' : 'top'; ctx.fillStyle = q.c;
      ctx.fillText(q.t, q.x, q.y);
    });
    ctx.restore();
  } };
  // ETFs de referência dos fundos escolhidos. Devolve [{t, e}] ou null enquanto carregam.
  function benchList(ps) {
    if (!benchOn(ps)) return [];
    if (ETFS === null) loadEtfs();
    if (!ETFS || ETFS === 'loading') return null;
    var out = [];
    ps.forEach(function (p) { var t = benchTicker(p.fund); if (t && ETFS[t] && !out.some(function (x) { return x.t === t; })) out.push({ t: t, e: ETFS[t] }); });
    return out;
  }
  function benchNote(ps, list, late) {
    if (!benchOn(ps)) return '';
    if (list === null) return ' A carregar o ETF de referência...';
    var users = ps.map(function (p) { var t = benchTicker(p.fund); return label(p.fund) + ': ' + (t ? ETF_SHORT[t] : 'sem ETF comparável'); });
    return ' ETF de referência (a cinzento): ' + users.join('; ') + '.' + (late.length ? ' Sem cotações do ETF desde o início: ' + late.join('; ') + '.' : '');
  }
  function etfLabel(e) { return e.name.replace(/\s*\(EUR\)$/, '') + ' (ETF)'; }

  // Evolução com cotações semanais: só quando todos os fundos as têm.
  function renderWeekly(s) {
    var ps = s.all, note = el('lfc-chart-note');
    ps.forEach(function (p) { loadSeries(p.fund.id); });
    if (ps.some(function (p) { return SERIES[p.fund.id] === 'loading'; })) { setSince(s); note.textContent = 'A carregar cotações...'; return; }
    var ok = ps.filter(function (p) { return SERIES[p.fund.id]; });
    if (!ok.length) { setSince(s); note.textContent = 'Não foi possível carregar as cotações. Tenta novamente mais tarde.'; return; }
    var info = ok.map(function (p) {
      var d = SERIES[p.fund.id], t0 = Date.parse(d.start + 'T00:00:00Z');
      return { p: p, d: d, t0: t0, t1: t0 + (d.values.length - 1) * WEEK };
    });
    var start = Math.max.apply(null, info.map(function (x) { return x.t0; }));
    var end = Math.min.apply(null, info.map(function (x) { return x.t1; }));
    var weeks = Math.round((end - start) / WEEK);
    if (weeks < 4) { setSince(s); setPeriods({}, false); note.textContent = 'Os fundos selecionados ainda não têm cotações suficientes num período comum.'; return; }
    var avail = {};
    Object.keys(PERIOD_WEEKS).forEach(function (k) { avail[k] = weeks >= PERIOD_WEEKS[k]; });
    var period = setPeriods(avail, true);
    var from = period === 'max' ? start : end - PERIOD_WEEKS[period] * WEEK;
    var n = Math.round((end - from) / WEEK) + 1;
    var asof = info.map(function (x) { return x.d.asof || ''; }).sort()[0];
    var labels = [];
    for (var i = 0; i < n; i++) {
      var iso = isoOf(from + i * WEEK);
      labels.push(dmy(i === n - 1 && asof && iso > asof ? asof : iso));
    }
    var datasets = info.map(function (x) {
      var off = Math.round((from - x.t0) / WEEK), base = x.d.values[off];
      return { label: label(x.p.fund), borderColor: SERIES_COLORS[x.p.slot], backgroundColor: SERIES_COLORS[x.p.slot],
        borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: 0.15,
        data: x.d.values.slice(off, off + n).map(function (v) { return Math.round((v / base - 1) * 10000) / 100; }) };
    });
    var list = benchList(ps), late = [];
    (list || []).forEach(function (b, j) {
      var e0 = Date.parse(b.e.start + 'T00:00:00Z'), data = [], base = null, first = null;
      for (var k = 0; k < n; k++) {
        var idx = Math.round((from + k * WEEK - e0) / WEEK), v = idx >= 0 && idx < b.e.values.length ? b.e.values[idx] : null;
        if (v != null && base == null) { base = v; first = k; }
        data.push(v == null || base == null ? null : Math.round((v / base - 1) * 10000) / 100);
      }
      if (base == null) { late.push(ETF_SHORT[b.t]); return; }
      if (first > 0) late.push(ETF_SHORT[b.t] + ' (começa a ' + labels[first] + ')');
      datasets.push({ label: etfLabel(b.e), _etf: true, borderColor: GREYS[j % 3], backgroundColor: GREYS[j % 3],
        borderWidth: 1.5, borderDash: [4, 3], pointRadius: 0, pointHoverRadius: 3, tension: 0.15, data: data });
    });
    curEur = state.unit === 'eur'; applyUnit(datasets); lineResult(datasets);
    // eixo: com mais de ~14 meses, um rótulo por ano, no início de cada ano
    var yearTicks = n > 60, tickYears = {};
    if (yearTicks) {
      var prevY = null, all = [];
      labels.forEach(function (t, k) { var yy = t.slice(6); if (prevY !== null && yy !== prevY) all.push(k); prevY = yy; });
      var step = Math.ceil(all.length / (window.innerWidth < 640 ? 4 : 11));
      all.forEach(function (k, j) { if (j % step === 0) tickYears[k] = labels[k].slice(6); });
    }
    chart = new window.Chart(el('lfc-chart').getContext('2d'), {
      type: 'line',
      data: { labels: labels, datasets: datasets },
      options: {
        responsive: true, maintainAspectRatio: false, animation: { duration: 300 },
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: legendCfg(), tooltip: { callbacks: { label: valTip, footer: diffTip } } },
        scales: {
          x: { grid: { display: false }, ticks: yearTicks
            ? { font: { family: 'Inter', size: 12 }, color: '#697386', autoSkip: false, maxRotation: 0,
                callback: function (v) { return tickYears[v] || ''; } }
            : { font: { family: 'Inter', size: 12 }, color: '#697386', autoSkip: true, maxTicksLimit: window.innerWidth < 640 ? 4 : 7, maxRotation: 0 } },
          y: yAxis()
        }
      }
    });
    var lim = [];
    if (period === 'max' && info.length > 1) {
      var early = Math.min.apply(null, info.map(function (x) { return x.t0; }));
      if (start > early + WEEK) lim = info.filter(function (x) { return x.t0 === start; }).map(function (x) { return x.p; });
    }
    setSince(s, labels[0], lim, 'cotações', true);
    note.textContent = 'Fonte: cotações semanais dos fundos, até ' + labels[n - 1] + '.' + EUR_NOTE() + benchNote(ps, list, late);
  }

  // Evolução com um ponto no fim de cada ano (CMVM): quando algum fundo não tem
  // cotações, todos passam a este detalhe, para a comparação ser justa.
  function renderAnnual(s) {
    var ps = s.ps, ly = lastYear(), note = el('lfc-chart-note');
    var ends = yearEnds(s);
    var avail = {};
    Object.keys(PERIOD_YEARS).forEach(function (k) { var b = ly - PERIOD_YEARS[k]; avail[k] = b > ends[0] && ends.indexOf(b) !== -1; });
    var period = setPeriods(avail, true);
    var base = period === 'max' ? ends[0] : ly - PERIOD_YEARS[period];
    var asof = asofIso(), today = ps.every(function (p) { return p.fund.ytd != null; });
    var xs = ends.filter(function (y) { return y >= base; }).map(function (y) { return Date.parse(y + '-12-31T00:00:00Z'); });
    var tNow = Date.parse(asof + 'T00:00:00Z');
    if (today && tNow > xs[xs.length - 1]) xs.push(tNow); else today = false;
    var nEnds = xs.length - (today ? 1 : 0);
    var datasets = ps.map(function (p) {
      var f = p.fund, b = valAt(f, base);
      var data = ends.filter(function (y) { return y >= base; }).map(function (y, i) { return { x: xs[i], y: Math.round((valAt(f, y) / b - 1) * 10000) / 100 }; });
      if (today) data.push({ x: tNow, y: Math.round(((1 + f.ytd / 100) / b - 1) * 10000) / 100 });
      return { label: label(f), borderColor: SERIES_COLORS[p.slot], backgroundColor: SERIES_COLORS[p.slot],
        borderWidth: 2, pointRadius: 3, pointHoverRadius: 5, tension: 0, data: data };
    });
    var list = benchList(ps), late = [];
    (list || []).forEach(function (b, j) {
      var e0 = Date.parse(b.e.start + 'T00:00:00Z');
      var vals = xs.map(function (t) { var idx = Math.floor((t - e0) / WEEK); return idx >= 0 ? b.e.values[Math.min(idx, b.e.values.length - 1)] : null; });
      if (vals[0] == null) { late.push(ETF_SHORT[b.t]); return; }
      datasets.push({ label: etfLabel(b.e), _etf: true, borderColor: GREYS[j % 3], backgroundColor: GREYS[j % 3],
        borderWidth: 1.5, borderDash: [4, 3], pointRadius: 2, pointHoverRadius: 4, tension: 0,
        data: xs.map(function (t, i) { return { x: t, y: Math.round((vals[i] / vals[0] - 1) * 10000) / 100 }; }) });
    });
    curEur = state.unit === 'eur'; applyUnit(datasets); lineResult(datasets);
    // rótulos do eixo: do mais recente para trás, só os que cabem sem se sobreporem
    var small = window.innerWidth < 640, show = {}, lastT = null;
    var plotW = Math.max(200, el('lfc-chart').parentNode.clientWidth - 70), labW = small ? 62 : 84;
    for (var q = xs.length - 1; q >= 0; q--) {
      if (lastT === null || (lastT - xs[q]) / (xs[xs.length - 1] - xs[0]) * plotW >= labW) { show[xs[q]] = 1; lastT = xs[q]; }
    }
    function xLabel(t) { var d = dmy(isoOf(t)); return small ? d.slice(0, 6) + d.slice(8) : d; }
    var pad = (xs[xs.length - 1] - xs[0]) * 0.03;
    chart = new window.Chart(el('lfc-chart').getContext('2d'), {
      type: 'line',
      data: { datasets: datasets },
      options: {
        responsive: true, maintainAspectRatio: false, animation: { duration: 300 },
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: legendCfg(), tooltip: { callbacks: {
          title: function (items) { return dmy(isoOf(items[0].parsed.x)); }, label: valTip, footer: diffTip } } },
        scales: {
          x: { type: 'linear', min: xs[0] - pad, max: xs[xs.length - 1] + pad, grid: { display: false },
            afterBuildTicks: function (axis) { axis.ticks = xs.map(function (t) { return { value: t }; }); },
            ticks: { font: { family: 'Inter', size: 12 }, color: '#697386', maxRotation: 0, autoSkip: false,
              callback: function (v) { return show[v] ? xLabel(v) : ''; } } },
          y: yAxis()
        }
      }
    });
    setSince(s, period === 'max' && base === s.y0 - 1 ? '31/12/' + base : '', s.lim, limWord(s));
    note.textContent = 'Fonte: CMVM, com ' + (base < s.y0 - 1 ? 'pontos nos fins de ano que a CMVM publica' : 'um ponto no fim de cada ano')
      + (today ? '. ' + (ly + 1) + ' vai até ' + dmy(asof).slice(0, 5) + '.' : ', até 31/12/' + ly + '.')
      + EUR_NOTE() + benchNote(ps, list, late);
    return nEnds;
  }

  // Ano a ano: uma barra por ano civil do período comum e o ano em curso até hoje.
  function renderYears(s) {
    var ps = s.ps, ly = lastYear(), note = el('lfc-chart-note');
    var n = s.y0 == null ? 0 : ly - s.y0 + 1;
    var period = setPeriods({ '1y': n > 1, '3y': n > 3, '5y': n > 5 }, false);
    var from = s.y0 == null ? ly + 1 : (period === 'max' ? s.y0 : ly - PERIOD_YEARS[period] + 1);
    var years = [];
    for (var y = from; y <= ly; y++) years.push(y);
    var ytd = ps.some(function (p) { return p.fund.ytd != null; });
    if (ytd) years.push(ly + 1);
    if (!years.length) { setSince(s); note.textContent = 'Os fundos escolhidos ainda não têm rentabilidades publicadas pela CMVM.'; return; }
    var datasets = ps.map(function (p) {
      return { label: label(p.fund), data: years.map(function (y) { return yearRet(p.fund, y); }),
        backgroundColor: SERIES_COLORS[p.slot], borderRadius: 4, maxBarThickness: 28 };
    });
    curEur = false;
    // na legenda, o acumulado dos anos mostrados (só para os fundos com todas as barras)
    datasets.forEach(function (d) {
      var g = 1;
      d.data.forEach(function (v) { g = g == null || v == null ? null : g * (1 + v / 100); });
      d._res = years.length > 1 ? resText(g == null ? null : (g - 1) * 100) : '';
    });
    var showVals = years.length <= 4;
    chart = new window.Chart(el('lfc-chart').getContext('2d'), {
      type: 'bar', plugins: [BAR_LABELS],
      // no telemóvel, com muitos anos, os rótulos encurtam ('17) para não se sobreporem
      data: { labels: years.map(function (y) {
        var t = window.innerWidth < 640 && years.length > 6 ? "'" + String(y).slice(2) : String(y);
        return y === ly + 1 ? [t, 'até hoje'] : t;
      }), datasets: datasets },
      options: {
        responsive: true, maintainAspectRatio: false, animation: { duration: 300 },
        plugins: {
          legend: legendCfg(), lfcBarLabels: { on: showVals },
          tooltip: { mode: 'index', intersect: false, callbacks: {
            title: function (items) { var y = years[items[0].dataIndex]; return y === ly + 1 ? y + ' (até hoje)' : String(y); },
            label: valTip, footer: diffTip } }
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { family: 'Inter', size: 12 }, color: '#697386', maxRotation: 0, autoSkip: false } },
          y: yAxis(showVals ? '18%' : 0)
        }
      }
    });
    var usedQuotes = ps.some(function (p) { return years.some(function (y) { return yearFromQuotes(p.fund, y); }); });
    if (s.y0 == null) setSince(s);
    else setSince(s, period === 'max' ? '31/12/' + (s.y0 - 1) : '', s.lim, limWord(s));
    note.textContent = 'Fonte: CMVM' + (usedQuotes ? ' e cotações dos fundos' : '') + '.'
      + (ytd ? ' ' + (ly + 1) + ' vai até ' + dmy(asofIso()).slice(0, 5) + '.' : '')
      + (years.length > 1 ? ' Na legenda, a rentabilidade acumulada destes anos.' : '');
  }
  // Com cats=true, um fundo com várias categorias abertas mostra uma lista para escolher a categoria.
  function catOption(c) {
    var t = shortCat(c._cat) || 'Categoria única', m = minText(c);
    return t + (c.tec != null ? ' · TEC ' + num(c.tec) + '%' : '') + (m ? ' · mín. ' + m : '');
  }
  function headHtml(ps) {
    return '<th></th>' + ps.map(function (p) {
      return '<th class="lpc-fund-col"><div class="lpc-fund-col-inner"><span class="lpc-fund-pipe" style="background:' + SERIES_COLORS[p.slot] + '"></span>'
        + '<div class="lpc-fund-col-text"><span class="lpc-fund-manager">' + esc(shortManager(p.fund.manager)) + '</span>'
        + '<span class="lpc-fund-name" title="' + esc(p.fund.name) + '">' + esc(label(p.fund)) + '</span></div></div></th>';
    }).join('');
  }
  // Linha própria para as listas de categorias, para ficarem alinhadas entre fundos
  // mesmo quando um nome ocupa duas linhas e outro só uma. Vazia se nenhum fundo tem várias.
  function catsHtml(ps) {
    if (!ps.some(function (p) { var g = p.fund._group; return g && g.cats.length > 1; })) return '';
    return '<th></th>' + ps.map(function (p) {
      var g = p.fund._group, pick = '';
      if (g && g.cats.length > 1) {
        pick = '<select class="lfc-cat-select" data-slot="' + p.slot + '" aria-label="Categoria de ' + esc(g.name) + '">'
          + g.cats.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === p.fund.id ? ' selected' : '') + '>' + esc(catOption(c)) + '</option>'; }).join('')
          + '</select>';
      }
      return '<th class="lpc-fund-col lfc-cat-cell">' + pick + '</th>';
    }).join('');
  }
  // Data de início: data de constituição do documento do fundo (manual.json) ou, na falta
  // dela, a primeira cotação diária. Quando a cotação esbarra no limite da fonte ou a
  // CMVM tem rentabilidades de anos anteriores, mostra-se "Antes de <ano>".
  // Início do histórico de cada fonte: uma primeira cotação antes destas datas
  // pode ser só o limite da fonte e não o início do fundo.
  var QUOTES_FROM = { ft: '2017-01-01', yahoo: '2022-04-01' };
  function startText(f) {
    if (f.inicio) return /^\d{4}$/.test(f.inicio) ? f.inicio : dmy(f.inicio);   // data do documento do fundo (DIF ou prospeto)
    var m = METRICS[f.id];
    var ok = m && m.first && (m.distrib || f.rend === 'Distribui' || m.cmvm_diff == null || Math.abs(m.cmvm_diff) <= DIFF_MAX);
    var q = ok ? m.first : null, capped = !!(q && q < (QUOTES_FROM[m.src] || QUOTES_FROM.ft)), cy = null;
    var capY = capped ? parseInt(q.slice(0, 4), 10) + 1 : null;
    [10, 5, 3, 2, 1].some(function (n) { if (f['r' + n] != null) { cy = lastYear() - n + 1; return true; } return false; });
    if (q && !capped && (!cy || q < cy + '-01-01')) return dmy(q);
    var before = cy ? (capped ? Math.min(cy, capY) : cy) : (capped ? capY : null);
    if (before == null) return NA;
    // "Antes de 2016" lê-se melhor como "Mais de 10 anos"
    var yrs = Math.floor((Date.now() - Date.UTC(before, 0, 1)) / (365.25 * 864e5));
    return yrs >= 1 ? 'Mais de ' + yrs + (yrs === 1 ? ' ano' : ' anos') : 'Antes de ' + before;
  }
  // métricas de risco só com pelo menos 1 ano de cotações
  function longEnough(m) { return !!(m && m.first && m.asof && (Date.parse(m.asof) - Date.parse(m.first)) >= 365 * 864e5); }
  // Linhas da tabela; com 2 ou mais valores, o melhor de cada linha fica a verde.
  function rowsHtml(rows, ps) {
    return rows.map(function (r) {
      // linhas sem valor em nenhum fundo não aparecem
      if (ps.every(function (p) { return r.f(p.fund) === NA; })) return '';
      var best = null;
      if (r.best && r.v) {
        var vals = ps.map(function (p) { var x = r.v(p.fund); return x == null || isNaN(x) ? null : +x; });
        var ok = vals.filter(function (x) { return x != null; });
        if (ok.length >= 2) {
          var b = r.best === 'max' ? Math.max.apply(null, ok) : Math.min.apply(null, ok);
          if (ok.some(function (x) { return x !== b; })) best = b;
        }
      }
      return '<tr><th scope="row">' + tipLabel(r.label, r.tip) + '</th>'
        + ps.map(function (p) {
          var x = best != null ? r.v(p.fund) : null;
          return '<td' + (best != null && x != null && +x === best ? ' class="lfc-best"' : '') + '>' + r.f(p.fund) + '</td>';
        }).join('') + '</tr>';
    }).join('');
  }
  function renderRisk() {
    var card = el('lfc-risk-card'), ps = pairs();
    var any = ps.some(function (p) { return longEnough(quotes(p.fund)); });
    card.style.display = any ? '' : 'none';
    if (!any) return;
    el('lfc-risk-head').innerHTML = headHtml(ps);
    function rk(f, k) { var m = quotes(f); return longEnough(m) && m.risk && m.risk[k] != null && isFinite(m.risk[k]) ? m.risk[k] : null; }
    var rows = [
      { label: 'Volatilidade anual', tip: 'Desvio-padrão anualizado das variações diárias da cotação. Mede quanto o fundo oscila.',
        f: function (f) { var v = rk(f, 'vol'); return v == null ? NA : num(v) + '%'; }, v: function (f) { return rk(f, 'vol'); }, best: 'min' },
      { label: 'Drawdown máximo', tip: 'Maior queda do valor do fundo desde um máximo anterior, no histórico analisado.',
        f: function (f) { var v = rk(f, 'maxDD'); return v == null ? NA : '<span style="color:#B42318;font-weight:600">' + num(v) + '%</span>'; }, v: function (f) { return rk(f, 'maxDD'); }, best: 'max' },
      { label: 'Sharpe Ratio', tip: 'Rentabilidade acima da taxa sem risco (2,5% ao ano) por cada unidade de volatilidade. Quanto mais alto, melhor foi a relação entre retorno e risco.',
        f: function (f) { var v = rk(f, 'sharpe'); return v == null ? NA : num(v); }, v: function (f) { return rk(f, 'sharpe'); }, best: 'max' },
      { label: 'VaR diário (95%)', tip: 'Perda diária que só foi ultrapassada em 5% dos dias do histórico analisado.',
        f: function (f) { var v = rk(f, 'var95'); return v == null ? NA : num(v) + '%'; } }
    ];
    el('lfc-risk-body').innerHTML = rowsHtml(rows, ps);
    var missing = ps.filter(function (p) { return !longEnough(quotes(p.fund)); });
    el('lfc-risk-note').textContent = 'Métricas calculadas pelo Literacia Financeira com as cotações diárias de cada fundo. Cada fundo é analisado desde a sua primeira cotação disponível, por isso históricos diferentes não são diretamente comparáveis.'
      + (missing.length ? ' Sem métricas: ' + missing.map(function (p) { return label(p.fund) + ' (' + noQuotesWhy(p.fund) + ')'; }).join('; ') + '.' : '');
    el('lfc-risk-pipes').innerHTML = ps.map(function (p) {
      return '<span class="lpc-swipe-pipe" style="background:' + SERIES_COLORS[p.slot] + '"></span>';
    }).join('');
  }
  function renderChart() {
    var card = el('lfc-chart-card'), ps = pairs();
    if (!window.Chart || !ps.length) { card.style.display = window.Chart ? '' : 'none'; if (chart) { chart.destroy(); chart = null; } return; }
    card.style.display = '';
    var s = span(ps), mode = chartMode(s), evoOk = s.weekly || s.y0 != null;
    root.querySelectorAll('#lfc-mode-tabs .lpc-tab').forEach(function (b) { b.classList.toggle('is-active', b.dataset.mode === mode); });
    var canBench = mode === 'evo' && state.type === 'fim' && (s.weekly ? s.all : s.ps).some(function (p) { return benchTicker(p.fund); });
    root.querySelectorAll('.lfc-bench-el').forEach(function (x) { x.style.display = canBench ? '' : 'none'; });
    el('lfc-bench-checkbox').checked = state.bench; el('lfc-bench-state').textContent = state.bench ? 'Ativo' : 'Inativo';
    root.querySelector('.lfc-modes-row').style.display = evoOk ? '' : 'none';
    root.querySelector('#lfc-mode-tabs').style.display = s.ps.length ? '' : 'none';
    el('lfc-chart-title').textContent = mode === 'evo' ? 'Evolução da rentabilidade' : 'Rentabilidade anual';
    if (chart) { chart.destroy(); chart = null; }
    if (!s.ps.length && mode !== 'evo') {
      setPeriods({}, false); setSince({ none: [], short: [], ps: [] });
      el('lfc-chart-note').textContent = 'A CMVM ainda não publica rentabilidades para os fundos escolhidos.';
      return;
    }
    if (mode !== 'evo') renderYears(s);
    else if (s.weekly) renderWeekly(s);
    else renderAnnual(s);
  }
  function renderCompare() {
    var ps = pairs();
    el('lfc-compare-head').innerHTML = headHtml(ps);
    var cats = catsHtml(ps), catsRow = el('lfc-compare-cats');
    catsRow.innerHTML = cats; catsRow.style.display = cats ? '' : 'none';
    el('lfc-compare-head').classList.toggle('lfc-with-cats', !!cats);
    var rows = [
      { label: 'Tipo de fundo', f: function (f) { return esc(typeLabel(f.type)) || NA; } },
      { label: 'TEC (custo anual)', tip: TIP_TEC, f: function (f) { return plainPct(f.tec); }, v: function (f) { return f.tec; }, best: 'min' },
      { label: 'Subscrição mínima', tip: TIP_MIN, f: function (f) { return minText(f) || NA; } },
      { label: 'Comissão de subscrição', tip: TIP_SUB, opt: 'sub', f: function (f) { return feeText(f.sub); }, v: function (f) { return f.sub; }, best: 'min' },
      { label: 'Comissão de resgate', tip: TIP_RES, opt: 'res', f: function (f) { return feeText(f.res); }, v: function (f) { return f.res; }, best: 'min' },
      { label: 'Classe de risco', tip: TIP_RISK, f: function (f) { return riskPill(f.risk); } }
    ];
    if (ps.some(function (p) { return p.fund.rend; })) {
      rows.push({ label: 'Rendimentos', tip: TIP_REND, f: function (f) { return f.rend ? esc(f.rend) : NA; } });
    }
    if (ps.some(function (p) { return p.fund.prazo; })) {
      rows.push({ label: 'Prazo recomendado', tip: TIP_PRAZO, f: function (f) { return f.prazo ? esc(f.prazo) : NA; } });
    }
    if (ps.some(function (p) { return p.fund.resgate; })) {
      rows.push({ label: 'Prazo de resgate', tip: TIP_RESGATE, f: function (f) { return f.resgate ? esc(f.resgate) : NA; } });
    }
    rows = rows.concat([
      // um ISIN sem fonte primária (isinCheck) só aparece se as cotações baterem com a CMVM
      { label: 'ISIN', tip: TIP_ISIN, f: function (f) { return f.isin && !(f.isinCheck && !quotes(f)) ? esc(f.isin) : NA; } },
      { label: 'Data de início', tip: TIP_INICIO, f: startText },
      { label: 'Documento (DIF)', tip: TIP_DIF, f: function (f) { return difLink(f, 'Abrir DIF'); } }
    ]);
    // Rentabilidades por ano civil, como no gráfico Ano a ano, e médias anuais a 5 e 10 anos
    var ly = lastYear();
    function retRow(lbl, tip, get) { return { label: lbl, tip: tip, f: function (f) { return pct(get(f)); }, v: get, best: 'max' }; }
    rows.push(retRow('Rentabilidade ' + (ly + 1) + ' até hoje', 'Rentabilidade desde 1 de janeiro de ' + (ly + 1) + ' até à última cotação comunicada à CMVM. Não é anualizada.', function (f) { return f.ytd; }));
    [ly, ly - 1, ly - 2].forEach(function (y) {
      rows.push(retRow('Rentabilidade ' + y, 'Rentabilidade no ano civil de ' + y + ' (de 1 de janeiro a 31 de dezembro), calculada a partir das rentabilidades anualizadas publicadas pela CMVM.', function (f) { return yearRet(f, y); }));
    });
    rows.push(retRow('Média anual a 5 anos (' + (ly - 4) + '-' + ly + ')', 'Retorno médio por ano (anualizado) nos 5 anos civis de ' + (ly - 4) + ' a ' + ly + ', publicado pela CMVM.', function (f) { return f.r5; }));
    // 10.000€ no período comum (o mesmo dos gráficos; com um só fundo, o prazo mais longo
    // que a CMVM publica). Desconta a subscrição máxima e o custo de saída que o DIF dá
    // para o prazo recomendado; se o DIF não o der, o resgate não é descontado.
    var sp = span(ps), y10 = sp.y0 == null ? null : yearEnds(sp)[0];
    function exitFee(f) { return !f.res ? 0 : (f.resRhp != null ? f.resRhp : 0); }
    function tenK(f) {
      var v = y10 == null ? null : valAt(f, y10);
      return v == null ? null : 10000 * (1 - (f.sub || 0) / 100) / v * (1 - exitFee(f) / 100);
    }
    if (y10 != null) {
      rows.push({ label: '10.000€ investidos a 31/12/' + y10, tip: TIP_10K.replace('{Y1}', ly).replace('{Y0}', y10),
        f: function (f) { var v = tenK(f); return v == null ? NA : fmtInt(Math.round(v)) + '€<span class="lfc-asof">a 31/12/' + ly + '</span>'; }, v: tenK, best: 'max' });
    }
    rows.push(retRow('Média anual a 10 anos (' + (ly - 9) + '-' + ly + ')', 'Retorno médio por ano (anualizado) nos 10 anos civis de ' + (ly - 9) + ' a ' + ly + ', publicado pela CMVM.', function (f) { return f.r10; }));
    rows = rows.filter(function (r) { return !r.opt || ps.some(function (p) { return p.fund[r.opt] != null; }); });
    el('lfc-compare-body').innerHTML = rowsHtml(rows, ps);
    var noYears = ps.filter(function (p) { return ['r1', 'r2', 'r3', 'r5', 'r10'].every(function (k) { return p.fund[k] == null; }); });
    el('lfc-compare-note').textContent = 'A rentabilidade histórica não é garantia de rentabilidade futura. Rentabilidades líquidas de comissões de gestão e de depósito, antes de impostos. Os anos e as médias a 5 e 10 anos contam anos civis completos, até 31/12/' + ly + '. A verde, o melhor valor de cada linha.'
      + (noYears.length ? ' A CMVM ainda não publica rentabilidades de anos completos para: ' + noYears.map(function (p) { return label(p.fund); }).join('; ') + '.' : '');
    el('lfc-compare-pipes').innerHTML = ps.map(function (p) {
      return '<span class="lpc-swipe-pipe" style="background:' + SERIES_COLORS[p.slot] + '"></span>';
    }).join('');
  }

  function renderFooter() {
    var t = el('lfc-updated-text');
    if (!DATA) { t.textContent = LOAD_ERROR ? 'Não foi possível carregar os dados.' : 'A carregar dados...'; return; }
    var iso = (DATA.types[state.type] && DATA.types[state.type].cmvm_updated_on) || DATA.cmvm_updated_on || DATA.generated_at;
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    t.textContent = m ? 'Atualizado a ' + parseInt(m[3], 10) + ' de ' + MONTHS[parseInt(m[2], 10) - 1] + ' de ' + m[1] : 'Dados atualizados semanalmente';
  }
  // Banner de publicidade (componente do Webflow, a seguir ao embed): antes do
  // "Calcular" fica antes do cartão vazio, depois fica antes da comparação
  // detalhada. Igual ao comparador de PPR.
  var bannerEl = null;
  function placeBanner(show) {
    if (!bannerEl) {
      var wrap = root.closest('.calculadora-content_wrapper') || root.parentNode.parentNode;
      bannerEl = wrap && wrap.querySelector('.table-results_wrapper.is-pub');
    }
    if (!bannerEl) return;
    var before = show ? el('lfc-compare-card') : el('lfc-empty-state');
    if (bannerEl.nextElementSibling !== before) before.parentNode.insertBefore(bannerEl, before);
  }
  function renderAll() {
    renderSelector(); updateBtn();
    var show = state.committed && pairs().length > 0;
    el('lfc-empty-state').style.display = show ? 'none' : '';
    el('lfc-results').style.display = show ? '' : 'none';
    placeBanner(show);
    if (show) { renderCompare(); renderRisk(); renderChart(); }
    renderFooter();
    syncUrl(show);
  }
  // O URL acompanha a comparação (tipo e fundos), para se poder partilhar.
  function shareUrl() {
    var base = window.location.href.split('?')[0].split('#')[0];
    var ids = selectedIds();
    return ids.length ? base + '?tipo=' + state.type + '&fundos=' + ids.join(',') : base;
  }
  function syncUrl(show) {
    if (!DATA || !window.history || !history.replaceState) return;
    try { history.replaceState(history.state, '', show ? shareUrl() : window.location.href.split('?')[0].split('#')[0]); } catch (e) { /* iframe ou file:// */ }
  }
  function setType(t) {
    if (!TYPE_NAMES[t] || t === state.type) return;
    state.type = t; state.selected = [null, null, null]; state.committed = false; state.chartMode = null; state.period = 'max';
    root.querySelectorAll('#lfc-type-tabs .lpc-tab').forEach(function (b) { b.classList.toggle('is-active', b.dataset.type === t); });
    renderAll();
  }

  // ---------- eventos ----------
  el('lfc-type-tabs').addEventListener('click', function (e) {
    var b = e.target.closest('.lpc-tab'); if (b) setType(b.dataset.type);
  });
  function smoothScrollTo(target) {
    if (!target) return;
    var startY = window.pageYOffset || document.documentElement.scrollTop || 0;
    var distance = target.getBoundingClientRect().top - 80;
    if (Math.abs(distance) < 2) return;
    var t0 = null, duration = 1100;
    function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function step(ts) {
      if (t0 === null) t0 = ts;
      var p = Math.min((ts - t0) / duration, 1);
      window.scrollTo(0, startY + distance * ease(p));
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  el('lfc-calculate-btn').addEventListener('click', function () {
    if (this.disabled) return;
    state.committed = true; renderAll();
    requestAnimationFrame(function () { smoothScrollTo(el('lfc-results')); });
  });
  // Menu do gráfico: descarregar a imagem e copiar o link (como no comparador de PPR)
  (function () {
    var btn = el('lfc-chart-menu-btn'), dd = el('lfc-chart-menu-dropdown');
    function close() { dd.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (!dd.hidden) { close(); return; }
      dd.hidden = false; btn.setAttribute('aria-expanded', 'true');
    });
    document.addEventListener('click', function (e) { if (!dd.hidden && !dd.contains(e.target) && !btn.contains(e.target)) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !dd.hidden) close(); });
    var share = dd.querySelector('[data-action="share-link"]'), lbl = share.querySelector('.lpc-chart-menu-label'), timer = null;
    function feedback(msg) {
      lbl.textContent = msg;
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () { lbl.textContent = 'Copiar link'; timer = null; }, 1600);
    }
    function fallbackCopy(text) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '-1000px';
        document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
        var ok = document.execCommand('copy'); document.body.removeChild(ta); return ok;
      } catch (e) { return false; }
    }
    share.addEventListener('click', function () {
      var url = shareUrl();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () { feedback('Link copiado!'); })
          .catch(function () { feedback(fallbackCopy(url) ? 'Link copiado!' : 'Copia manualmente'); });
      } else feedback(fallbackCopy(url) ? 'Link copiado!' : 'Copia manualmente');
    });
    dd.querySelector('[data-action="export-png"]').addEventListener('click', function () {
      close();
      if (!chart) return;
      // imagem do gráfico com fundo branco (o canvas é transparente)
      var src = chart.canvas, c = document.createElement('canvas');
      c.width = src.width; c.height = src.height;
      var ctx = c.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(src, 0, 0);
      var a = document.createElement('a');
      a.href = c.toDataURL('image/png'); a.download = 'comparador-fundos-' + (chartMode() === 'evo' ? 'evolucao' : 'ano-a-ano') + '.png';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
    });
  })();
  el('lfc-mode-tabs').addEventListener('click', function (e) {
    var b = e.target.closest('.lpc-tab'); if (!b || b.dataset.mode === chartMode()) return;
    state.chartMode = b.dataset.mode; renderChart();
  });
  // escolher outra categoria do mesmo fundo (por exemplo, a de comissões mais baixas a que tens acesso)
  el('lfc-compare-cats').addEventListener('change', function (e) {
    var s = e.target.closest('.lfc-cat-select'); if (!s) return;
    state.selected[parseInt(s.dataset.slot, 10)] = s.value; renderAll();
  });
  el('lfc-unit-tabs').addEventListener('click', function (e) {
    var b = e.target.closest('.lpc-tab'); if (!b) return;
    state.unit = b.dataset.unit; renderChart();
  });
  el('lfc-bench-checkbox').addEventListener('change', function () { state.bench = this.checked; renderChart(); });
  el('lfc-period-tabs').addEventListener('click', function (e) {
    var b = e.target.closest('.lpc-tab'); if (!b || b.dataset.period === state.period) return;
    state.period = b.dataset.period; renderChart();
  });

  // tooltips (igual ao comparador de PPR)
  function positionTip(icon) {
    var bubble = icon.querySelector('.lpc-tip-bubble'); if (!bubble) return;
    var ir = icon.getBoundingClientRect(), br = bubble.getBoundingClientRect(), margin = 8, gap = 6;
    var vw = document.documentElement.clientWidth || window.innerWidth;
    var cx = ir.left + ir.width / 2, x = cx - br.width / 2, y = ir.top - br.height - gap, below = false;
    if (y < margin) { y = ir.bottom + gap; below = true; }
    if (x < margin) x = margin;
    if (x + br.width > vw - margin) x = vw - br.width - margin;
    var ax = Math.max(12, Math.min(br.width - 12, cx - x));
    bubble.style.setProperty('--lpc-tip-x', Math.round(x) + 'px');
    bubble.style.setProperty('--lpc-tip-y', Math.round(y) + 'px');
    bubble.style.setProperty('--lpc-arrow-x', Math.round(ax) + 'px');
    bubble.classList.toggle('is-below', below);
  }
  function showTip(icon) { var b = icon.querySelector('.lpc-tip-bubble'); if (b) { positionTip(icon); b.classList.add('is-visible'); } }
  function hideTip(icon) { var b = icon.querySelector('.lpc-tip-bubble'); if (b) b.classList.remove('is-visible'); }
  function iconOf(e) { return e.target && e.target.closest ? e.target.closest('.lpc-info-icon') : null; }
  root.addEventListener('mouseover', function (e) { var i = iconOf(e); if (i && !(e.relatedTarget && i.contains(e.relatedTarget))) showTip(i); });
  root.addEventListener('mouseout', function (e) { var i = iconOf(e); if (i && !(e.relatedTarget && i.contains(e.relatedTarget)) && !i.classList.contains('is-open')) hideTip(i); });
  root.addEventListener('focusin', function (e) { var i = iconOf(e); if (i) showTip(i); });
  root.addEventListener('focusout', function (e) { var i = iconOf(e); if (i && !i.classList.contains('is-open')) hideTip(i); });
  root.addEventListener('click', function (e) {
    var icon = iconOf(e);
    root.querySelectorAll('.lpc-info-icon.is-open').forEach(function (x) { if (x !== icon) { x.classList.remove('is-open'); hideTip(x); } });
    if (icon) { e.preventDefault(); e.stopPropagation(); if (icon.classList.toggle('is-open')) showTip(icon); else hideTip(icon); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    root.querySelectorAll('.lpc-info-icon.is-open').forEach(function (x) { x.classList.remove('is-open'); });
    root.querySelectorAll('.lpc-tip-bubble.is-visible').forEach(function (b) { b.classList.remove('is-visible'); });
  });
  function reposition() {
    root.querySelectorAll('.lpc-tip-bubble.is-visible').forEach(function (b) { positionTip(b.parentElement); });
  }
  window.addEventListener('scroll', reposition, { passive: true });
  window.addEventListener('resize', reposition);

  // ---------- dados ----------
  function applyUrlParams() {
    var p;
    try { p = new URLSearchParams(window.location.search); } catch (e) { return; }
    var t = p.get('tipo');
    if (t && TYPE_NAMES[t] && DATA.types[t]) {
      state.type = t;
      root.querySelectorAll('#lfc-type-tabs .lpc-tab').forEach(function (b) { b.classList.toggle('is-active', b.dataset.type === t); });
    }
    var ids = (p.get('fundos') || '').split(',').filter(function (id) { return id && byId(id) && !byId(id).reserved && !byId(id).closed; }).slice(0, MAX_SELECT);
    if (ids.length) { state.selected = [ids[0] || null, ids[1] || null, ids[2] || null]; state.committed = true; }
  }
  renderAll();
  var bust = Math.floor(Date.now() / 3600000);
  // 3 tentativas: duas no GitHub Pages e a última numa cópia no jsDelivr (falhas de rede pontuais)
  var MIRROR = 'https://cdn.jsdelivr.net/gh/franklinsilvapt-arch/ppr-comparator@main/';
  function getJson(url, attempt) {
    attempt = attempt || 0;
    var u = url, m = /github\.io\/ppr-comparator\/(.+)$/.exec(url);
    if (attempt === 2 && m) u = MIRROR + m[1];
    return fetch(u + (u.indexOf('?') !== -1 ? '&' : '?') + 'v=' + bust + (attempt ? '-' + attempt : ''))
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .catch(function (e) {
        if (attempt >= 2) throw e;
        return new Promise(function (res) { setTimeout(res, attempt ? 1500 : 600); }).then(function () { return getJson(url, attempt + 1); });
      });
  }
  Promise.all([getJson(DATA_URL), getJson(DIF_DATA_URL).catch(function () { return null; }), getJson(METRICS_URL).catch(function () { return null; })])
    .then(function (res) {
      var d = res[0], extra = (res[1] && res[1].funds) || {};
      METRICS = (res[2] && res[2].funds) || {};
      CMVM_YEAR = (res[2] && res[2].cmvm_year) || null;
      var seen = {}, top = 0;
      Object.keys(METRICS).forEach(function (k) { var a = METRICS[k].asof; if (!a) return; seen[a] = (seen[a] || 0) + 1; if (seen[a] > top) { top = seen[a]; CMVM_ASOF = a; } });
      if (!d || !d.types || !d.types.fim) throw new Error('formato inesperado');
      Object.keys(d.types).forEach(function (t) {
        (d.types[t].funds || []).forEach(function (f) {
          var x = extra[f.id] || {};
          f.isin = x.isin || null; f.isinCheck = !!x.isin_check; f.min = x.min == null ? null : x.min; f.unit = x.unit || null;
          f.resgate = x.resgate || null; f.prazo = x.prazo || null; f.rend = x.rend || null; f.sub = x.sub == null ? null : x.sub; f.res = x.res == null ? null : x.res; f.resRhp = x.res_rhp == null ? null : x.res_rhp; f.reserved = !!x.reserved; f.closed = !!x.closed; f.inicio = x.inicio || null;
        });
      });
      DATA = d; buildGroups();
      root.querySelector('[data-type="fii"]').style.display = (d.types.fii && d.types.fii.funds && d.types.fii.funds.length) ? '' : 'none';
      applyUrlParams(); renderAll();
    })
    .catch(function (e) { LOAD_ERROR = String(e && e.message || e); renderAll(); });
})();
