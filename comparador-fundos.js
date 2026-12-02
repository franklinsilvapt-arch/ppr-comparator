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
  var METRICS = {}, SERIES = {};
  var DIFF_MAX = 0.3; // diferença máxima (p.p.) entre a rentabilidade do último ano civil pelas cotações e a da CMVM
  var SERIES_COLORS = ['#FD8D2B', '#2970FF', '#875BF7'];
  var MAX_SELECT = 3;
  var PAGE = (window.matchMedia && window.matchMedia('(max-width: 640px)').matches) ? 10 : 20;
  var NA = '<span style="color:#96A0B0">-</span>';
  var SVG = { chevron: '<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M5 7.5L10 12.5L15 7.5" stroke="currentColor" stroke-width="1.67" stroke-linecap="round" stroke-linejoin="round"/></svg>', empty: '<svg width="48" height="48" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"> <path d="M0 19.2C0 12.4794 0 9.11905 1.30792 6.55211C2.4584 4.29417 4.29417 2.4584 6.55211 1.30792C9.11905 0 12.4794 0 19.2 0H28.8C35.5206 0 38.8809 0 41.4479 1.30792C43.7058 2.4584 45.5416 4.29417 46.6921 6.55211C48 9.11905 48 12.4794 48 19.2V28.8C48 35.5206 48 38.8809 46.6921 41.4479C45.5416 43.7058 43.7058 45.5416 41.4479 46.6921C38.8809 48 35.5206 48 28.8 48H19.2C12.4794 48 9.11905 48 6.55211 46.6921C4.29417 45.5416 2.4584 43.7058 1.30792 41.4479C0 38.8809 0 35.5206 0 28.8V19.2Z" fill="#F2F4F7"/> <path d="M28.2 33H18.9314C18.3256 33 18.0226 33 17.8824 32.8802C17.7607 32.7763 17.6961 32.6203 17.7086 32.4608C17.7231 32.2769 17.9373 32.0627 18.3657 31.6343L26.8686 23.1314C27.2646 22.7354 27.4627 22.5373 27.691 22.4632C27.8918 22.3979 28.1082 22.3979 28.309 22.4632C28.5373 22.5373 28.7354 22.7354 29.1314 23.1314L33 27V28.2M28.2 33C29.8802 33 30.7202 33 31.362 32.673C31.9265 32.3854 32.3854 31.9265 32.673 31.362C33 30.7202 33 29.8802 33 28.2M28.2 33H19.8C18.1198 33 17.2798 33 16.638 32.673C16.0735 32.3854 15.6146 31.9265 15.327 31.362C15 30.7202 15 29.8802 15 28.2V19.8C15 18.1198 15 17.2798 15.327 16.638C15.6146 16.0735 16.0735 15.6146 16.638 15.327C17.2798 15 18.1198 15 19.8 15H28.2C29.8802 15 30.7202 15 31.362 15.327C31.9265 15.6146 32.3854 16.0735 32.673 16.638C33 17.2798 33 18.1198 33 19.8V28.2M22.5 20.5C22.5 21.6046 21.6046 22.5 20.5 22.5C19.3954 22.5 18.5 21.6046 18.5 20.5C18.5 19.3954 19.3954 18.5 20.5 18.5C21.6046 18.5 22.5 19.3954 22.5 20.5Z" stroke="#CED5DF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/> </svg>', check: '<svg width="18" height="18" viewBox="0 0 20 20" fill="none"> <circle cx="10" cy="10" r="9" stroke="currentColor" stroke-width="1.5"/> <path d="M6 10.5l2.8 2.8L14.5 7.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/> </svg>', swipe: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M9 4l4 4-4 4M3 8h10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' };
  var INFO_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">'
    + '<circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.33"></circle>'
    + '<path d="M6.5 6.4a1.5 1.5 0 1 1 2 1.4.75.75 0 0 0-.5.7V9" stroke="currentColor" stroke-width="1.33" stroke-linecap="round"></path>'
    + '<circle cx="8" cy="11.2" r="0.75" fill="currentColor"></circle></svg>';

  var TYPE_NAMES = { fim: 'Fundos mobiliários', fii: 'Fundos imobiliários' };
  // As rentabilidades a 1, 2, 3, 5 e 10 anos da CMVM contam anos civis completos
  // (até ao último dia útil do último ano civil). O YTD é o ano em curso.
  var HORIZONS = [
    { key: 'ytd', years: 0, label: 'YTD' }, { key: 'r1', years: 1, label: '1 ano' }, { key: 'r2', years: 2, label: '2 anos' },
    { key: 'r3', years: 3, label: '3 anos' }, { key: 'r5', years: 5, label: '5 anos' }, { key: 'r10', years: 10, label: '10 anos' }
  ];
  function lastYear() {
    var iso = DATA && ((DATA.types[state.type] && DATA.types[state.type].cmvm_updated_on) || DATA.cmvm_updated_on || DATA.generated_at);
    var m = /^(\d{4})/.exec(iso || '');
    return (m ? parseInt(m[1], 10) : new Date().getFullYear()) - 1;
  }
  function span(h) {   // "2025", "2023-2025", "2026"
    var y = lastYear();
    return h.years === 0 ? String(y + 1) : (h.years === 1 ? String(y) : (y - h.years + 1) + '-' + y);
  }
  function longLabel(h) { return 'Rentabilidade ' + h.label + ' (' + span(h) + ')'; }
  function hTip(h) {
    var y = lastYear();
    if (h.years === 0) return 'YTD (Year-to-Date): rentabilidade desde 1 de janeiro de ' + (y + 1) + ' até à última cotação comunicada à CMVM. Não é anualizada.';
    if (h.years === 1) return 'Rentabilidade no ano civil de ' + y + ' (de 1 de janeiro a 31 de dezembro).';
    return 'Valor anualizado: retorno médio por ano nos ' + h.years + ' anos civis de ' + (y - h.years + 1) + ' a ' + y + '.';
  }
  var TIP_12M = 'Rentabilidade dos últimos 12 meses até à última cotação de cada fundo, calculada pelo Literacia Financeira com as cotações diárias. As restantes rentabilidades são as publicadas pela CMVM, por anos civis.';
  var TIP_TEC = 'Taxa de Encargos Correntes: percentagem do valor do fundo cobrada por ano em comissões de gestão, de depósito e outros custos recorrentes. Já está descontada nas rentabilidades apresentadas.';
  var TIP_RISK = 'Classe de risco de 1 (menor risco) a 7 (maior risco), calculada a partir da volatilidade do fundo segundo as regras da CMVM. Pode ser diferente do indicador de risco que aparece no DIF.';
  var TIP_DIF = 'Documento de Informação Fundamental: resumo oficial do fundo, com objetivos, riscos, cenários de desempenho e custos. O link abre o DIF mais recente no site da CMVM.';
  var TIP_MIN = 'Montante mínimo da primeira subscrição desta categoria, lido no DIF do fundo. Quando não aparece, o DIF não o indica: confirma no prospeto ou junto do banco que vende o fundo.';
  var TIP_ISIN = 'Código internacional que identifica esta categoria do fundo. Útil para o procurares num banco ou numa corretora.';
  var TIP_RESGATE = 'Tempo entre o pedido de resgate e o pagamento, segundo os documentos do fundo. Nos fundos imobiliários o prazo é longo porque os imóveis demoram a vender.';
  var TIP_REND = 'Distribui: o fundo paga os rendimentos aos participantes de tempos a tempos, por isso o valor da unidade de participação cresce menos. Acumula: os rendimentos ficam no fundo e são reinvestidos. As rentabilidades apresentadas já incluem os rendimentos distribuídos.';
  var TIP_PRAZO = 'Período mínimo de detenção recomendado no DIF do fundo. Podes resgatar antes, mas o fundo foi pensado para este horizonte.';
  var MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  var DATA = null, LOAD_ERROR = null, chart = null;
  var state = { type: 'fim', selected: [null, null, null], committed: false,
    q: '', manager: '', ftype: '', risk: '', sort: 'name', dir: 1, shown: PAGE, open: {}, chartMode: null, period: 'max' };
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
  // Cotações diárias de um fundo, só quando são fiáveis: o fundo não distribui rendimentos
  // (a cotação não os reflete) e a rentabilidade do último ano civil bate com a da CMVM.
  function quotes(f) {
    var m = f && METRICS[f.id];
    if (!m || m.distrib || f.rend === 'Distribui') return null;
    if (m.cmvm_diff != null && Math.abs(m.cmvm_diff) > DIFF_MAX) return null;
    return m;
  }
  function dmy(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
  function isoOf(ms) { return new Date(ms).toISOString().slice(0, 10); }
  // Rentabilidade acumulada a partir da anualizada: (1 + r)^anos - 1.
  var YEARS = { r2: 2, r3: 3, r5: 5, r10: 10 };
  function accum(v, key) {
    if (v == null || isNaN(v)) return null;
    var n = YEARS[key];
    return n ? Math.round((Math.pow(1 + v / 100, n) - 1) * 10000) / 100 : v;
  }
  function plainPct(v) { return v == null || isNaN(v) ? NA : num(v) + '%'; }
  function tipLabel(label, tip) {
    if (!tip) return label;
    var safe = esc(tip);
    return '<span class="lpc-label-tip">' + label + '<span class="lpc-info-icon" tabindex="0" aria-label="' + safe + '">'
      + INFO_SVG + '<span class="lpc-tip-bubble">' + safe + '</span></span></span>';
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
  function isInst(f) { return f.min != null && f.unit !== 'UP' && f.min >= 50000; }
  function riskPill(rc) {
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
        if (f.reserved) return;   // categoria que o DIF reserva a entidades do grupo
        var sn = splitName(f.name); f._base = sn.base; f._cat = sn.cat;
        var key = (f.num_fun != null ? 'n' + f.num_fun : 'b') + '|' + norm(sn.base);   // subfundos partilham o NUM_FUN
        if (!map[key]) { map[key] = { key: key, cats: [] }; list.push(map[key]); }
        map[key].cats.push(f);
      });
      list.forEach(function (g) {
        g.cats.sort(function (a, b) {
          return ((a.closed ? 1 : 0) - (b.closed ? 1 : 0)) || (isInst(a) - isInst(b)) || (histLen(b) - histLen(a)) || ((b.tec == null ? -1 : b.tec) - (a.tec == null ? -1 : a.tec)) || a.name.localeCompare(b.name, 'pt');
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
    + '<div class="lfc-type-row"><div class="lpc-tabs lpc-mode-toggle" id="lfc-type-tabs" role="tablist">'
    + '<button type="button" class="lpc-tab is-active" data-type="fim">' + TYPE_NAMES.fim + '</button>'
    + '<button type="button" class="lpc-tab" data-type="fii">' + TYPE_NAMES.fii + '</button></div></div>'
    + '<div class="lpc-section-label"><span>Escolhe até 3 fundos para comparar</span>'
    + '<span class="lpc-counter" id="lfc-counter">0/3 selecionados</span></div>'
    + '<div class="lpc-slots" id="lfc-slots">' + slotHtml(0) + slotHtml(1) + slotHtml(2) + '</div>'
    + '<div class="lpc-calculate-row"><button type="button" class="lpc-calculate-btn" id="lfc-calculate-btn" disabled>Calcular</button></div>'
    + '</div>'
    + '<div class="lpc-empty-state" id="lfc-empty-state"><span class="lpc-empty-state-icon" aria-hidden="true">' + SVG.empty + '</span>'
    + '<p class="lpc-empty-state-text">Escolhe os fundos e clica em <strong>Calcular</strong> para veres os resultados.</p></div>'
    + '<div class="lpc-results" id="lfc-results" style="display:none">'
    + '<div class="lpc-chart-card" id="lfc-chart-card"><div class="lpc-chart-title-row"><div class="lpc-tabs-title" id="lfc-chart-title">Rentabilidade acumulada</div></div>'
    + '<div class="lpc-chart-modes-row lfc-modes-row"><div class="lpc-tabs lpc-mode-toggle" id="lfc-mode-tabs">'
    + '<button type="button" class="lpc-tab" data-mode="evo">Evolução</button>'
    + '<button type="button" class="lpc-tab is-active" data-mode="acc">Acumulada</button>'
    + '<button type="button" class="lpc-tab" data-mode="ann">Anualizada</button></div></div>'
    + '<div class="lpc-chart-periods-row lfc-periods-row" id="lfc-periods-row" style="display:none"><div class="lpc-tabs" id="lfc-period-tabs">'
    + '<button type="button" class="lpc-tab" data-period="1y">1 ano</button>'
    + '<button type="button" class="lpc-tab" data-period="3y">3 anos</button>'
    + '<button type="button" class="lpc-tab" data-period="5y">5 anos</button>'
    + '<button type="button" class="lpc-tab" data-period="max">Máximo</button></div></div>'
    + '<div class="lpc-chart-canvas-wrap"><canvas id="lfc-chart"></canvas></div>'
    + '<div class="lpc-chart-note" id="lfc-chart-note"></div></div>'
    + '<div class="lpc-card" id="lfc-compare-card"><div class="lpc-section-title" style="margin-bottom: 24px;">Comparação detalhada</div>'
    + '<div class="lpc-table-scroll"><div class="lpc-table-wrap"><table class="lpc-table" id="lfc-compare-table">'
    + '<thead><tr id="lfc-compare-head"></tr></thead><tbody id="lfc-compare-body"></tbody></table></div>'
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
    + '<div class="lpc-card lfc-list-card" id="lfc-list-card" style="display:none"><div class="lfc-list-head"><div class="lpc-section-title" id="lfc-list-title">Todos os fundos</div>'
    + '<span class="lpc-counter" id="lfc-list-count"></span></div>'
    + '<div class="lfc-filters">'
    + '<input type="search" class="lfc-input" id="lfc-q" placeholder="Pesquisar fundo ou gestora" aria-label="Pesquisar fundo ou gestora" autocomplete="off">'
    + '<select class="lfc-input" id="lfc-manager" aria-label="Sociedade gestora"></select>'
    + '<select class="lfc-input" id="lfc-ftype" aria-label="Tipo de fundo"></select>'
    + '<select class="lfc-input" id="lfc-risk" aria-label="Classe de risco"></select>'
    + '<select class="lfc-input lfc-sort-m" id="lfc-sort-m" aria-label="Ordenar por">'
    + '<option value="name:1">Ordenar: nome</option><option value="tec:1">Ordenar: menor TEC</option><option value="risk:1">Ordenar: menor risco</option>'
    + '<option value="ytd:-1">Ordenar: maior rentabilidade YTD</option><option value="r1:-1">Ordenar: maior rentabilidade 1 ano</option>'
    + '<option value="r3:-1">Ordenar: maior rentabilidade 3 anos</option><option value="r5:-1">Ordenar: maior rentabilidade 5 anos</option>'
    + '<option value="r10:-1">Ordenar: maior rentabilidade 10 anos</option></select>'
    + '</div>'
    + '<p class="lfc-list-note" id="lfc-list-note"></p>'
    + '<div class="lfc-list-wrap" data-lenis-prevent><table class="lfc-list"><thead><tr id="lfc-list-headrow"></tr></thead><tbody id="lfc-list-body"></tbody></table></div>'
    + '<div class="lfc-more-row"><button type="button" class="lfc-more" id="lfc-more" style="display:none">Mostrar mais fundos</button></div>'
    + '</div>'
    + '<div class="lpc-footer-updated" id="lfc-updated"><span class="lpc-updated-check" aria-hidden="true">' + SVG.check + '</span>'
    + '<span id="lfc-updated-text">A carregar dados...</span></div>'
    + '</div>';

  // ---------- selector (igual ao comparador de PPR) ----------
  var dropdownEl = null;
  function filterFunds(query) {
    var q = norm(query).trim();
    var already = selectedIds();
    var pool = groups().filter(function (g) { return already.indexOf(g.rep.id) === -1; });
    if (q) pool = pool.filter(function (g) { return norm(g.name).indexOf(q) !== -1 || norm(g.full).indexOf(q) !== -1 || norm(g.rep.manager).indexOf(q) !== -1; });
    pool = pool.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'pt'); });
    return pool.slice(0, 400).map(function (g) { return { id: g.rep.id, name: g.name }; });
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
    if (!matches.length) {
      dd.innerHTML = '<div class="lpc-option-empty">Nenhum fundo encontrado</div>';
    } else {
      dd.innerHTML = matches.map(function (f, i) {
        return '<div class="lpc-option ' + (i === sel.highlightIdx ? 'is-highlighted' : '') + '" data-id="' + esc(f.id) + '">' + esc(f.name) + '</div>';
      }).join('');
      dd.querySelectorAll('.lpc-option').forEach(function (opt) {
        opt.addEventListener('mousedown', function (e) { e.preventDefault(); selectFund(idx, opt.dataset.id); });
      });
    }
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
    state.committed = false;
    renderAll();
  }
  function clearSlot(i) { state.selected[i] = null; state.committed = false; renderAll(); }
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
      else if (e.key === 'Escape') { sel.activeSlot = -1; renderDropdown(); input.blur(); }
    });
    slot.querySelector('.lpc-slot-clear').addEventListener('click', function (e) { e.preventDefault(); clearSlot(idx); });
  });

  // ---------- resultados ----------
  // Modo do gráfico: a evolução (cotações) é o modo inicial quando todos os fundos escolhidos a têm.
  function chartMode() {
    var ps = pairs(), q = ps.filter(function (p) { return quotes(p.fund); });
    if (!q.length) return state.chartMode === 'ann' ? 'ann' : 'acc';
    if (state.chartMode) return state.chartMode;
    return q.length === ps.length ? 'evo' : 'acc';
  }
  function loadSeries(id) {
    if (SERIES[id] !== undefined) return;
    SERIES[id] = 'loading';
    getJson(SERIES_URL + encodeURIComponent(id) + '.json')
      .then(function (d) { SERIES[id] = (d && d.start && d.values && d.values.length > 4) ? d : null; })
      .catch(function () { SERIES[id] = null; })
      .then(function () { if (state.committed && chartMode() === 'evo') renderChart(); });
  }
  var WEEK = 7 * 864e5, PERIOD_WEEKS = { '1y': 52, '3y': 156, '5y': 261 };
  function legendCfg() {
    return { position: 'bottom', labels: { boxWidth: 10, boxHeight: 10, font: { family: 'Inter', size: 12 }, color: '#3A4454',
      generateLabels: function (c) {
        return c.data.datasets.map(function (d, i) {
          var t = d.label.length > 46 ? d.label.slice(0, 45) + '…' : d.label, col = d.borderColor || d.backgroundColor;
          return { text: t, fillStyle: col, strokeStyle: col, lineWidth: 0, datasetIndex: i, hidden: !c.isDatasetVisible(i) };
        });
      } } };
  }
  function renderEvolution(ps) {
    el('lfc-chart-title').textContent = 'Evolução da rentabilidade';
    var note = el('lfc-chart-note');
    var qs = ps.filter(function (p) { return quotes(p.fund); });
    qs.forEach(function (p) { loadSeries(p.fund.id); });
    if (chart) { chart.destroy(); chart = null; }
    if (qs.some(function (p) { return SERIES[p.fund.id] === 'loading'; })) { note.textContent = 'A carregar cotações...'; return; }
    var ok = qs.filter(function (p) { return SERIES[p.fund.id]; });
    if (!ok.length) { note.textContent = 'Não foi possível carregar as cotações. Tenta novamente mais tarde.'; return; }
    // todas as séries são semanais (sexta-feira): janela comum a todos os fundos com cotações
    var info = ok.map(function (p) {
      var d = SERIES[p.fund.id], t0 = Date.parse(d.start + 'T00:00:00Z');
      return { p: p, d: d, t0: t0, t1: t0 + (d.values.length - 1) * WEEK };
    });
    var start = Math.max.apply(null, info.map(function (x) { return x.t0; }));
    var end = Math.min.apply(null, info.map(function (x) { return x.t1; }));
    var weeks = Math.round((end - start) / WEEK);
    if (weeks < 4) { note.textContent = 'Os fundos selecionados ainda não têm cotações suficientes num período comum.'; return; }
    var avail = {};
    Object.keys(PERIOD_WEEKS).forEach(function (k) { avail[k] = weeks >= PERIOD_WEEKS[k]; });
    var period = avail[state.period] ? state.period : 'max';
    root.querySelectorAll('#lfc-period-tabs .lpc-tab').forEach(function (b) {
      var k = b.dataset.period;
      b.style.display = (k === 'max' || avail[k]) ? '' : 'none';
      b.classList.toggle('is-active', k === period);
    });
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
    chart = new window.Chart(el('lfc-chart').getContext('2d'), {
      type: 'line',
      data: { labels: labels, datasets: datasets },
      options: {
        responsive: true, maintainAspectRatio: false, animation: { duration: 300 },
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: legendCfg(),
          tooltip: { callbacks: { label: function (ctx) {
            var v = ctx.parsed.y; var nm = ctx.dataset.label; if (nm.length > 40) nm = nm.slice(0, 39) + '…';
            return nm + ': ' + (v == null ? '-' : (v > 0 ? '+' : '') + num(v) + '%');
          } } }
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { family: 'Inter', size: 12 }, color: '#697386', autoSkip: true, maxTicksLimit: window.innerWidth < 640 ? 4 : 7, maxRotation: 0,
            callback: function (v) { var t = this.getLabelForValue(v); return n > 60 ? t.slice(3) : t; } } },
          y: { grid: { color: '#F2F4F7' }, border: { display: false },
            ticks: { font: { family: 'Inter', size: 12 }, color: '#697386', callback: function (v) { return String(v).replace('.', ',') + '%'; } } }
        }
      }
    });
    var txt = 'Rentabilidade acumulada desde ' + labels[0] + ' até ' + labels[n - 1] + ', calculada com as cotações semanais de cada fundo e líquida de comissões.';
    if (period === 'max' && info.length > 1) txt += ' O gráfico começa na data a partir da qual todos os fundos selecionados têm cotações.';
    var out = ps.filter(function (p) { return !SERIES[p.fund.id] || !quotes(p.fund); });
    if (out.length) {
      txt += ' Sem linha: ' + out.map(function (p) {
        var dist = p.fund.rend === 'Distribui' || (METRICS[p.fund.id] && METRICS[p.fund.id].distrib);
        return label(p.fund) + (dist ? ' (distribui rendimentos, que a cotação não reflete)' : ' (sem cotações diárias)');
      }).join('; ') + '.';
    }
    note.textContent = txt;
  }
  function headHtml(ps) {
    return '<th></th>' + ps.map(function (p) {
      return '<th class="lpc-fund-col"><div class="lpc-fund-col-inner"><span class="lpc-fund-pipe" style="background:' + SERIES_COLORS[p.slot] + '"></span>'
        + '<div class="lpc-fund-col-text"><span class="lpc-fund-manager">' + esc(shortManager(p.fund.manager)) + '</span>'
        + '<span class="lpc-fund-name" title="' + esc(p.fund.name) + '">' + esc(label(p.fund)) + '</span></div></div></th>';
    }).join('');
  }
  // métricas de risco só com pelo menos 1 ano de cotações
  function longEnough(m) { return !!(m && m.first && m.asof && (Date.parse(m.asof) - Date.parse(m.first)) >= 365 * 864e5); }
  function renderRisk() {
    var card = el('lfc-risk-card'), ps = pairs();
    var any = ps.some(function (p) { return longEnough(quotes(p.fund)); });
    card.style.display = any ? '' : 'none';
    if (!any) return;
    el('lfc-risk-head').innerHTML = headHtml(ps);
    function rk(f, k) { var m = quotes(f); return longEnough(m) && m.risk && m.risk[k] != null && isFinite(m.risk[k]) ? m.risk[k] : null; }
    var rows = [
      { label: 'Volatilidade anual', tip: 'Desvio-padrão anualizado das variações diárias da cotação. Mede quanto o fundo oscila.',
        f: function (f) { var v = rk(f, 'vol'); return v == null ? NA : num(v) + '%'; } },
      { label: 'Drawdown máximo', tip: 'Maior queda do valor do fundo desde um máximo anterior, no histórico analisado.',
        f: function (f) { var v = rk(f, 'maxDD'); return v == null ? NA : '<span style="color:#B42318;font-weight:600">' + num(v) + '%</span>'; } },
      { label: 'Sharpe Ratio', tip: 'Rentabilidade acima da taxa sem risco (2,5% ao ano) por cada unidade de volatilidade. Quanto mais alto, melhor foi a relação entre retorno e risco.',
        f: function (f) { var v = rk(f, 'sharpe'); return v == null ? NA : num(v); } },
      { label: 'VaR diário (95%)', tip: 'Perda diária que só foi ultrapassada em 5% dos dias do histórico analisado.',
        f: function (f) { var v = rk(f, 'var95'); return v == null ? NA : num(v) + '%'; } },
      { label: 'Histórico analisado', tip: 'Data da primeira cotação usada no cálculo das métricas de cada fundo.',
        f: function (f) { var m = quotes(f); return longEnough(m) ? 'Desde ' + dmy(m.first) : NA; } }
    ];
    el('lfc-risk-body').innerHTML = rows.map(function (r) {
      return '<tr><th scope="row">' + tipLabel(r.label, r.tip) + '</th>'
        + ps.map(function (p) { return '<td>' + r.f(p.fund) + '</td>'; }).join('') + '</tr>';
    }).join('');
    var missing = ps.filter(function (p) { return !longEnough(quotes(p.fund)); });
    el('lfc-risk-note').textContent = 'Métricas calculadas pelo Literacia Financeira com as cotações diárias de cada fundo. Cada fundo é analisado desde a sua primeira cotação disponível, por isso históricos diferentes não são diretamente comparáveis.'
      + (missing.length ? ' Sem métricas: ' + missing.map(function (p) { return label(p.fund); }).join('; ') + ' (menos de 1 ano de cotações diárias fiáveis ou distribuição de rendimentos).' : '');
    el('lfc-risk-pipes').innerHTML = ps.map(function (p) {
      return '<span class="lpc-swipe-pipe" style="background:' + SERIES_COLORS[p.slot] + '"></span>';
    }).join('');
  }
  function renderChart() {
    var card = el('lfc-chart-card'), ps = pairs();
    if (!window.Chart || !ps.length) { card.style.display = window.Chart ? '' : 'none'; if (chart) { chart.destroy(); chart = null; } return; }
    card.style.display = '';
    var mode = chartMode();
    root.querySelector('#lfc-mode-tabs [data-mode="evo"]').style.display = ps.some(function (p) { return quotes(p.fund); }) ? '' : 'none';
    root.querySelectorAll('#lfc-mode-tabs .lpc-tab').forEach(function (b) { b.classList.toggle('is-active', b.dataset.mode === mode); });
    el('lfc-periods-row').style.display = mode === 'evo' ? '' : 'none';
    if (mode === 'evo') { renderEvolution(ps); return; }
    var acc = mode === 'acc';
    var hs = acc ? HORIZONS : HORIZONS.filter(function (h) { return h.key !== 'ytd'; });
    var datasets = ps.map(function (p) {
      return { label: label(p.fund), data: hs.map(function (h) { return acc ? accum(p.fund[h.key], h.key) : p.fund[h.key]; }),
        backgroundColor: SERIES_COLORS[p.slot], borderRadius: 4, maxBarThickness: 28 };
    });
    el('lfc-chart-title').textContent = acc ? 'Rentabilidade acumulada' : 'Rentabilidade anualizada';
    if (chart) chart.destroy();
    chart = new window.Chart(el('lfc-chart').getContext('2d'), {
      type: 'bar',
      data: { labels: hs.map(function (h) { return h.years === 0 ? 'YTD ' + span(h) : span(h); }), datasets: datasets },
      options: {
        responsive: true, maintainAspectRatio: false, animation: { duration: 300 },
        plugins: {
          legend: legendCfg(),
          tooltip: { callbacks: { label: function (ctx) {
            var v = ctx.parsed.y; var n = ctx.dataset.label; if (n.length > 40) n = n.slice(0, 39) + '…';
            return n + ': ' + (v == null ? '-' : num(v) + '%');
          } } }
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { family: 'Inter', size: 12 }, color: '#697386' } },
          y: { grid: { color: '#F2F4F7' }, border: { display: false },
            ticks: { font: { family: 'Inter', size: 12 }, color: '#697386', callback: function (v) { return String(v).replace('.', ',') + '%'; } } }
        }
      }
    });
    var missing = ps.filter(function (p) { return hs.every(function (h) { return p.fund[h.key] == null; }); });
    el('lfc-chart-note').textContent = missing.length
      ? 'Sem barras: ' + missing.map(function (p) { return label(p.fund); }).join('; ') + ' (ainda sem rentabilidades publicadas).'
      : (acc ? 'Retorno total em cada período, líquido de comissões. Os períodos são anos civis completos, até 31/12/' + lastYear() + ', e a rentabilidade acumulada resulta da anualizada publicada pela CMVM.'
        : 'Retorno médio por ano em cada período (anos civis completos, até 31/12/' + lastYear() + '), líquido de comissões.') + ' Fundos sem barra num período ainda não têm esse histórico.';
  }
  function renderCompare() {
    var ps = pairs();
    el('lfc-compare-head').innerHTML = headHtml(ps);
    var rows = [
      { label: 'Sociedade gestora', f: function (f) { return f.manager ? esc(shortManager(f.manager)) : NA; } },
      { label: 'Tipo de fundo', f: function (f) { return esc(typeLabel(f.type)) || NA; } },
      { label: 'TEC (custo anual)', tip: TIP_TEC, f: function (f) { return plainPct(f.tec); } },
      { label: 'Subscrição mínima', tip: TIP_MIN, f: function (f) { return minText(f) || NA; } },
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
      { label: 'ISIN', tip: TIP_ISIN, f: function (f) { return f.isin ? esc(f.isin) : NA; } },
      { label: 'Documento (DIF)', tip: TIP_DIF, f: function (f) { return difLink(f, 'Abrir DIF'); } }
    ]);
    if (ps.some(function (p) { var m = quotes(p.fund); return m && m.ret && m.ret['1y'] != null; })) {
      rows.push({ label: 'Rentabilidade 12 meses', tip: TIP_12M,
        f: function (f) { var m = quotes(f); return m && m.ret && m.ret['1y'] != null ? pct(m.ret['1y']) + '<span class="lfc-asof">até ' + dmy(m.asof) + '</span>' : NA; } });
    }
    rows = rows.concat(HORIZONS.map(function (h) {
      return { label: longLabel(h), tip: hTip(h), f: function (f) { return pct(f[h.key]); } };
    }));
    el('lfc-compare-body').innerHTML = rows.map(function (r) {
      return '<tr><th scope="row">' + tipLabel(r.label, r.tip) + '</th>'
        + ps.map(function (p) { return '<td>' + r.f(p.fund) + '</td>'; }).join('') + '</tr>';
    }).join('');
    el('lfc-compare-note').textContent = 'A rentabilidade histórica não é garantia de rentabilidade futura. Rentabilidades líquidas de comissões de gestão e de depósito, antes de impostos. As rentabilidades a 1, 2, 3, 5 e 10 anos contam anos civis completos, até 31/12/' + lastYear() + '.';
    el('lfc-compare-pipes').innerHTML = ps.map(function (p) {
      return '<span class="lpc-swipe-pipe" style="background:' + SERIES_COLORS[p.slot] + '"></span>';
    }).join('');
  }

  // ---------- lista ----------
  var COLS = [
    { key: 'name', label: 'Fundo' },
    { key: 'risk', label: 'Risco', tip: TIP_RISK, numeric: true },
    { key: 'tec', label: 'TEC', tip: TIP_TEC, numeric: true },
    { key: 'ytd', label: 'YTD', numeric: true },
    { key: 'r1', label: '1 ano', numeric: true },
    { key: 'r3', label: '3 anos', numeric: true },
    { key: 'r5', label: '5 anos', numeric: true },
    { key: 'r10', label: '10 anos', numeric: true }
  ];
  function fillSelect(id, first, values, labelFn, current) {
    el(id).innerHTML = '<option value="">' + first + '</option>' + values.map(function (v) {
      return '<option value="' + esc(v) + '"' + (String(v) === String(current) ? ' selected' : '') + '>' + esc(labelFn ? labelFn(v) : v) + '</option>';
    }).join('');
  }
  function uniq(arr) {
    var seen = {}, out = [];
    arr.forEach(function (v) { if (v != null && v !== '' && !seen[v]) { seen[v] = 1; out.push(v); } });
    return out;
  }
  function renderFilters() {
    var fs = groups().map(function (g) { return g.rep; });
    fillSelect('lfc-manager', 'Todas as gestoras',
      uniq(fs.map(function (f) { return f.manager; })).sort(function (a, b) { return a.localeCompare(b, 'pt'); }), shortManager, state.manager);
    fillSelect('lfc-ftype', 'Todos os tipos',
      uniq(fs.map(function (f) { return typeLabel(f.type); })).sort(function (a, b) { return a.localeCompare(b, 'pt'); }), null, state.ftype);
    fillSelect('lfc-risk', 'Todas as classes de risco',
      uniq(fs.map(function (f) { return f.risk; })).sort(function (a, b) { return a - b; }), function (v) { return 'Risco ' + v + '/7'; }, state.risk);
    el('lfc-manager').style.display = fs.some(function (f) { return f.manager; }) ? '' : 'none';
  }
  function filteredList() {
    var q = norm(state.q).trim();
    var out = groups().filter(function (g) {
      var f = g.rep;
      if (q && norm(g.name).indexOf(q) === -1 && norm(g.full).indexOf(q) === -1 && norm(f.manager).indexOf(q) === -1) return false;
      if (state.manager && f.manager !== state.manager) return false;
      if (state.ftype && typeLabel(f.type) !== state.ftype) return false;
      if (state.risk && String(f.risk) !== String(state.risk)) return false;
      return true;
    });
    var k = state.sort, d = state.dir;
    out.sort(function (a, b) {
      if (k === 'name') return d * a.name.localeCompare(b.name, 'pt');
      var x = a.rep[k], y = b.rep[k];
      if (x == null && y == null) return a.name.localeCompare(b.name, 'pt');
      if (x == null) return 1;   // sem valor fica sempre no fim
      if (y == null) return -1;
      return d * (x - y) || a.name.localeCompare(b.name, 'pt');
    });
    return out;
  }
  function rowHtml(f, g, isSub, ids, full) {
    var on = ids.indexOf(f.id) !== -1, extra = g.cats.length - 1, open = !!state.open[g.key];
    var mt = f.closed ? 'fechada a novas subscrições' : (minText(f) ? 'mín. ' + minText(f) : '');
    var sub = [shortManager(f.manager), typeLabel(f.type), f._cat, mt, f.rend === 'Distribui' ? 'distribui rendimentos' : ''].filter(Boolean).map(esc).join(' · ');
    var dif = difLink(f, 'DIF');
    var name = isSub
      ? '<span class="lfc-fund-name">' + esc(f._cat || label(f)) + '</span>' + (mt ? '<span class="lfc-fund-sub">' + esc(mt) + '</span>' : '')
      : '<span class="lfc-fund-name" title="' + esc(g.full) + '">' + esc(g.name) + '</span><span class="lfc-fund-sub">' + sub
        + (dif !== NA ? ' · ' + dif : '') + '</span>'
        + (extra > 0 ? '<button type="button" class="lfc-cats" data-group="' + esc(g.key) + '" aria-expanded="' + open + '">'
          + (open ? 'Esconder ' : 'Ver ') + (extra === 1 ? 'outra categoria' : 'outras ' + extra + ' categorias') + '</button>' : '');
    return '<tr' + (isSub ? ' class="lfc-sub"' : '') + '><td class="lfc-name" data-label="Fundo">' + name + '</td>'
      + '<td class="is-num" data-label="Risco">' + (f.risk ? f.risk + '/7' : NA) + '</td>'
      + '<td class="is-num" data-label="TEC">' + plainPct(f.tec) + '</td>'
      + ['ytd', 'r1', 'r3', 'r5', 'r10'].map(function (k, i) {
        return '<td class="is-num" data-label="' + ['YTD', '1 ano', '3 anos', '5 anos', '10 anos'][i] + '">' + pct(f[k]) + '</td>';
      }).join('')
      + '<td class="lfc-action"><button type="button" class="lfc-add' + (on ? ' is-on' : '') + '" data-id="' + esc(f.id) + '"'
      + (!on && full ? ' disabled title="Já tens 3 fundos escolhidos"' : '') + '>' + (on ? 'Remover' : 'Comparar') + '</button></td></tr>';
  }
  function renderList() {
    el('lfc-list-title').textContent = 'Todos os ' + TYPE_NAMES[state.type].toLowerCase();
    el('lfc-list-headrow').innerHTML = COLS.map(function (c) {
      var active = state.sort === c.key;
      return '<th class="' + (c.numeric ? 'is-num' : '') + '" aria-sort="' + (active ? (state.dir > 0 ? 'ascending' : 'descending') : 'none') + '">'
        + '<button type="button" class="lfc-sort' + (active ? ' is-active' : '') + '" data-sort="' + c.key + '">' + c.label
        + '<span class="lfc-sort-arrow" aria-hidden="true">' + (active ? (state.dir > 0 ? '↑' : '↓') : '') + '</span></button></th>';
    }).join('') + '<th><span class="lfc-sr">Comparar</span></th>';
    if (!DATA) {
      el('lfc-list-body').innerHTML = '<tr><td class="lfc-empty" colspan="' + (COLS.length + 1) + '">'
        + (LOAD_ERROR ? 'Não foi possível carregar os dados. Tenta novamente mais tarde.' : 'A carregar dados...') + '</td></tr>';
      el('lfc-more').style.display = 'none'; el('lfc-list-count').textContent = ''; return;
    }
    el('lfc-list-note').textContent = 'YTD: desde 1 de janeiro de ' + (lastYear() + 1) + '. 1, 3, 5 e 10 anos: rentabilidade anualizada em anos civis completos, até 31/12/' + lastYear() + '.';
    var list = filteredList(), ids = selectedIds(), full = ids.length >= MAX_SELECT;
    el('lfc-list-count').textContent = list.length + (list.length === 1 ? ' fundo' : ' fundos');
    if (!list.length) {
      el('lfc-list-body').innerHTML = '<tr><td class="lfc-empty" colspan="' + (COLS.length + 1) + '">Nenhum fundo corresponde aos filtros.</td></tr>';
    } else {
      el('lfc-list-body').innerHTML = list.slice(0, state.shown).map(function (g) {
        var html = rowHtml(g.rep, g, false, ids, full);
        if (state.open[g.key]) html += g.cats.slice(1).map(function (c) { return rowHtml(c, g, true, ids, full); }).join('');
        return html;
      }).join('');
    }
    el('lfc-more').style.display = list.length > state.shown ? '' : 'none';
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
    // a lista completa só aparece depois do primeiro "Calcular" (e mantém-se enquanto o utilizador ajusta a seleção)
    if (show) state.revealed = true;
    el('lfc-list-card').style.display = (state.revealed && DATA) ? '' : 'none';
    placeBanner(show);
    if (show) { renderCompare(); renderRisk(); renderChart(); }
    renderList(); renderFooter();
  }
  function setType(t) {
    if (!TYPE_NAMES[t] || t === state.type) return;
    state.type = t; state.selected = [null, null, null]; state.committed = false; state.revealed = false; state.chartMode = null; state.period = 'max';
    state.q = ''; state.manager = ''; state.ftype = ''; state.risk = ''; state.sort = 'name'; state.dir = 1; state.shown = PAGE; state.open = {};
    el('lfc-q').value = ''; el('lfc-sort-m').value = 'name:1';
    root.querySelectorAll('#lfc-type-tabs .lpc-tab').forEach(function (b) { b.classList.toggle('is-active', b.dataset.type === t); });
    renderFilters(); renderAll();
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
  el('lfc-mode-tabs').addEventListener('click', function (e) {
    var b = e.target.closest('.lpc-tab'); if (!b || b.dataset.mode === chartMode()) return;
    state.chartMode = b.dataset.mode; renderChart();
  });
  el('lfc-period-tabs').addEventListener('click', function (e) {
    var b = e.target.closest('.lpc-tab'); if (!b || b.dataset.period === state.period) return;
    state.period = b.dataset.period; renderChart();
  });
  el('lfc-q').addEventListener('input', function (e) { state.q = e.target.value; state.shown = PAGE; renderList(); });
  [['lfc-manager', 'manager'], ['lfc-ftype', 'ftype'], ['lfc-risk', 'risk']].forEach(function (p) {
    el(p[0]).addEventListener('change', function (e) { state[p[1]] = e.target.value; state.shown = PAGE; renderList(); });
  });
  el('lfc-sort-m').addEventListener('change', function (e) {
    var p = e.target.value.split(':'); state.sort = p[0]; state.dir = parseInt(p[1], 10); state.shown = PAGE; renderList();
  });
  el('lfc-more').addEventListener('click', function () { state.shown += PAGE; renderList(); });
  el('lfc-list-headrow').addEventListener('click', function (e) {
    if (e.target.closest('.lpc-info-icon')) return;
    var b = e.target.closest('.lfc-sort'); if (!b) return;
    var k = b.dataset.sort;
    if (state.sort === k) state.dir = -state.dir;
    else { state.sort = k; state.dir = (k === 'name' || k === 'risk' || k === 'tec') ? 1 : -1; }
    state.shown = PAGE; renderList();
  });
  el('lfc-list-body').addEventListener('click', function (e) {
    var c = e.target.closest('.lfc-cats');
    if (c) { state.open[c.dataset.group] = !state.open[c.dataset.group]; renderList(); return; }
    var b = e.target.closest('.lfc-add'); if (!b || b.disabled) return;
    var id = b.dataset.id, i = state.selected.indexOf(id);
    if (i !== -1) { clearSlot(i); return; }
    var free = state.selected.indexOf(null);
    if (free === -1) return;
    state.selected[free] = id; state.committed = false; renderAll();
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
    var ids = (p.get('fundos') || '').split(',').filter(function (id) { return id && byId(id) && !byId(id).reserved; }).slice(0, MAX_SELECT);
    if (ids.length) { state.selected = [ids[0] || null, ids[1] || null, ids[2] || null]; state.committed = true; }
  }
  renderFilters(); renderAll();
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
      if (!d || !d.types || !d.types.fim) throw new Error('formato inesperado');
      Object.keys(d.types).forEach(function (t) {
        (d.types[t].funds || []).forEach(function (f) {
          var x = extra[f.id] || {};
          f.isin = x.isin || null; f.min = x.min == null ? null : x.min; f.unit = x.unit || null;
          f.resgate = x.resgate || null; f.prazo = x.prazo || null; f.rend = x.rend || null; f.reserved = !!x.reserved; f.closed = !!x.closed;
        });
      });
      DATA = d; buildGroups();
      root.querySelector('[data-type="fii"]').style.display = (d.types.fii && d.types.fii.funds && d.types.fii.funds.length) ? '' : 'none';
      applyUrlParams(); renderFilters(); renderAll();
    })
    .catch(function (e) { LOAD_ERROR = String(e && e.message || e); renderAll(); });
})();
