/* App de simulados — PWA sem dependências.
 * Telas: login, cadastro, início, filtros, questão, limite diário, resultado, desempenho,
 * ajustes (acessibilidade e tema), assinar (PIX), exportar PDF.
 * DEMONSTRAÇÃO: contas, respostas e comentários ficam neste aparelho (localStorage).
 * Em produção, troque as funções do bloco "Backend" por chamadas ao Supabase.
 */
(function () {
  "use strict";
  const CFG = window.APP_CONFIG || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const LETRAS = ["A", "B", "C", "D", "E"];

  /* ---------- Armazenamento seguro ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem("sim:" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("sim:" + k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } },
    del(k) { try { localStorage.removeItem("sim:" + k); } catch (e) { } }
  };
  const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: CFG.FUSO || "America/Sao_Paulo" }).format(new Date());
  const fmtData = (iso) => { if (!iso) return ""; const [y, m, d] = iso.slice(0, 10).split("-"); return `${d}/${m}/${y}`; };
  const addDias = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const brl = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  /* ---------- Preferências (tema e acessibilidade) ---------- */
  const PREF_PADRAO = { tema: "system", escala: 100, contraste: false, reduzir: false, voz: true, velocidade: 1, atalhos: true, libras: false, tempoExtra: 0 };
  let prefs = Object.assign({}, PREF_PADRAO, store.get("prefs", {}));
  function aplicarPrefs() {
    const h = document.documentElement;
    h.dataset.theme = prefs.tema;
    h.dataset.contrast = prefs.contraste ? "high" : "normal";
    h.dataset.motion = prefs.reduzir ? "reduce" : "normal";
    h.style.setProperty("--scale", String(prefs.escala / 100));
    const escuro = prefs.tema === "dark" || (prefs.tema === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    const meta = $('meta[name="theme-color"]'); if (meta) meta.content = prefs.contraste ? "#000000" : (escuro ? "#0E1526" : "#14213D");
    if (prefs.libras) carregarVLibras();
  }
  function salvarPrefs() { store.set("prefs", prefs); aplicarPrefs(); }

  /* ---------- Backend ----------
   * Com APPS_SCRIPT_URL preenchido (config.js): contas, plano, contagem diária, comprovante e
   * comentários ficam na planilha Google, via Apps Script. O navegador guarda só um código de
   * sessão — nunca e-mail com senha.
   * Sem APPS_SCRIPT_URL: modo demonstração, tudo neste navegador (só para testar as telas). */
  const REMOTO = !!CFG.APPS_SCRIPT_URL;
  let USUARIO = null;
  async function api(acao, dados) {
    let r;
    try {
      r = await fetch(CFG.APPS_SCRIPT_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(Object.assign({ acao, token: store.get("token", null) }, dados || {})) });
    } catch (e) { throw new Error("Sem conexão com o servidor. Verifique a internet e tente de novo."); }
    let j; try { j = await r.json(); } catch (e) { throw new Error("Resposta inválida do servidor."); }
    if (!j.ok) { const err = new Error(j.erro || "Erro no servidor."); err.codigo = j.codigo; if (j.codigo === "SESSAO") { store.del("token"); USUARIO = null; } throw err; }
    return j;
  }
  async function hash(txt) {
    try { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt)); return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join(""); }
    catch (e) { let h = 0; for (const c of txt) h = (h * 31 + c.charCodeAt(0)) | 0; return "x" + h; }
  }
  const backend = {
    usuarios() { return store.get("usuarios", {}); },
    salvarUsuario(u) { if (REMOTO) { USUARIO = u; return; } const all = this.usuarios(); all[u.email] = u; store.set("usuarios", all); USUARIO = u; },
    async cadastrar(d) {
      if (REMOTO) { const r = await api("cadastrar", { nome: d.nome, email: d.email, celular: d.celular, senha: d.senha, aceite: !!d.aceite }); store.set("token", r.token); USUARIO = r.usuario; return USUARIO; }
      const email = d.email.trim().toLowerCase();
      if (this.usuarios()[email]) throw new Error("Já existe uma conta com este e-mail.");
      const u = { id: "ALU-" + String(Date.now()).slice(-6), nome: d.nome.trim(), email, celular: d.celular, senhaHash: await hash(d.senha), criadoEm: hoje(), consentimento: hoje(), pagamento: null, comprovante: null };
      this.salvarUsuario(u); store.set("sessao", email); return u;
    },
    async entrar(email, senha) {
      if (REMOTO) { const r = await api("entrar", { email, senha }); store.set("token", r.token); USUARIO = r.usuario; return USUARIO; }
      email = email.trim().toLowerCase();
      const u = this.usuarios()[email];
      const tent = store.get("tentativas:" + email, { n: 0, ate: 0 });
      if (tent.ate > Date.now()) throw new Error("Muitas tentativas. Tente de novo em alguns minutos.");
      if (!u || u.senhaHash !== await hash(senha)) {
        tent.n += 1; if (tent.n >= 5) { tent.ate = Date.now() + 5 * 60 * 1000; tent.n = 0; }
        store.set("tentativas:" + email, tent);
        throw new Error("E-mail ou senha incorretos.");
      }
      store.del("tentativas:" + email); store.set("sessao", email); USUARIO = u; return u;
    },
    async sair() { if (REMOTO) { try { await api("sair"); } catch (e) { } store.del("token"); store.del("cacheQuestoes"); } else store.del("sessao"); USUARIO = null; },
    atual() { return USUARIO; },
    async carregar() {
      if (REMOTO) {
        if (!store.get("token", null)) { USUARIO = null; return null; }
        try { USUARIO = (await api("eu")).usuario; } catch (e) { if (e.codigo === "SESSAO") USUARIO = null; else toast(e.message); }
      } else { const e = store.get("sessao", null); USUARIO = e ? this.usuarios()[e] || null : null; }
      return USUARIO;
    }
  };
  function plano(u) {
    if (u && u.planoInfo) return u.planoInfo;
    if (!u || !u.pagamento) return { pago: false, status: u && u.comprovante ? "Comprovante enviado" : "Gratuito" };
    const venc = addDias(u.pagamento, CFG.DIAS_ACESSO || 30);
    if (venc < hoje()) return { pago: false, status: "Gratuito", venceu: venc };
    return { pago: true, status: "Pago", vencimento: venc };
  }
  function usoHoje(u) { return store.get(`uso:${u.email}:${hoje()}`, 0); }
  function registrarUsoLocal(u) { store.set(`uso:${u.email}:${hoje()}`, usoHoje(u) + 1); }
  function restantes(u) {
    if (plano(u).pago) return Infinity;
    if (REMOTO) return Math.max(0, Number(u.restantes) || 0);
    return Math.max(0, (CFG.LIMITE_GRATIS || 2) - usoHoje(u));
  }

  /* ---------- Questões: planilha publicada (CSV) ou demonstração ---------- */
  let QUESTOES = [];
  let fonteDados = "demonstração";
  function parseCSV(text) {
    const rows = []; let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    const head = (rows.shift() || []).map((h) => h.trim().toLowerCase());
    return rows.filter((r) => r.some((x) => x.trim())).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] || "").trim()])));
  }
  async function carregarQuestoes() {
    let lista = null;
    if (REMOTO) {
      if (!USUARIO) { QUESTOES = []; return; }
      try { lista = (await api("questoes")).questoes; fonteDados = "planilha Google"; store.set("cacheQuestoes", lista); }
      catch (e) { lista = store.get("cacheQuestoes", null); fonteDados = lista ? "cópia salva (sem conexão)" : "nenhuma"; if (!lista) { toast(e.message); lista = []; } }
    }
    else if (CFG.SHEET_CSV_URL) {
      try {
        const r = await fetch(CFG.SHEET_CSV_URL, { cache: "no-store" });
        if (!r.ok) throw new Error(r.status);
        lista = parseCSV(await r.text()); fonteDados = "planilha Google";
        store.set("cacheQuestoes", lista);
      } catch (e) { lista = store.get("cacheQuestoes", null); fonteDados = lista ? "cópia salva da planilha (sem internet)" : "demonstração"; }
    }
    if (!lista) { lista = window.QUESTOES_DEMO || []; fonteDados = "demonstração"; }
    QUESTOES = lista.filter((q) => (q.status || "").toLowerCase() === "publicada" && q.enunciado && q.gabarito).map((q) => {
      const alts = ["alt_a", "alt_b", "alt_c", "alt_d", "alt_e"].map((k) => q[k]).filter(Boolean);
      const ce = (q.tipo_questao || "").startsWith("certo");
      return Object.assign({}, q, { alts: ce ? ["CERTO", "ERRADO"] : alts, ce, gabarito: String(q.gabarito).toUpperCase().trim() });
    });
  }
  const letraDe = (q, i) => (q.ce ? q.alts[i] : LETRAS[i]);

  /* ---------- Histórico e comentários (por usuário, neste aparelho) ---------- */
  const hist = { get(u) { return store.get("hist:" + (u.id || u.email), {}); }, set(u, h) { store.set("hist:" + (u.id || u.email), h); } };
  function registrarResposta(u, q, marcada) {
    const h = hist.get(u); const certa = marcada === q.gabarito;
    h[q.id] = { r: marcada, ok: certa, em: Date.now() }; hist.set(u, h); return certa;
  }
  const COMENT_SEED = {
    "JUR-PEN-0001": [{ id: "c1", autor: "Rafaela M.", tipo: "Macete", texto: "Abolitio apaga o crime, não o prejuízo: a vítima ainda pode cobrar na esfera cível.", votos: 38, aprovado: true }],
    "JUR-PEN-0003": [{ id: "c2", autor: "Equipe", tipo: "Macete", texto: "FURTO com explosivo é hediondo; ROUBO com explosivo não. A lista da lei é taxativa.", votos: 21, aprovado: true }]
  };
  const comCache = {};
  function comentarios(qid) { if (REMOTO) return comCache[qid] || []; const all = store.get("comentarios", COMENT_SEED); return all[qid] || []; }
  function salvarComentarios(qid, lista) { const all = store.get("comentarios", COMENT_SEED); all[qid] = lista; store.set("comentarios", all); }

  /* ---------- Filtros ---------- */
  const CAMPOS = [
    { k: "area", t: "Área" }, { k: "subarea", t: "Subárea" }, { k: "esfera", t: "Esfera" }, { k: "materia", t: "Matéria" },
    { k: "tipo_prova", t: "Tipo de prova" }, { k: "banca_ou_estilo", t: "Banca ou estilo de banca" }, { k: "ano", t: "Ano" },
    { k: "tipo_questao", t: "Tipo de questão" }, { k: "origem", t: "Origem" }, { k: "dificuldade", t: "Dificuldade" }
  ];
  const ROTULO_TIPO = { multipla_4: "Múltipla escolha (4)", multipla_5: "Múltipla escolha (5)", certo_errado: "Certo ou errado", discursiva: "Discursiva" };
  const valorCampo = (q, k) => (k === "banca_ou_estilo" ? (q.banca || q.estilo_banca || "") : (q[k] || ""));
  let filtro = store.get("filtro", { sel: {}, historico: "todas", modo: "treino", qtd: 20 });
  function aplicaFiltro(lista, sel, u, ignorar) {
    const h = u ? hist.get(u) : {};
    return lista.filter((q) => {
      for (const c of CAMPOS) {
        if (c.k === ignorar) continue;
        const vs = sel[c.k]; if (vs && vs.length && !vs.includes(valorCampo(q, c.k))) return false;
      }
      if (filtro.historico === "ineditas" && h[q.id]) return false;
      if (filtro.historico === "erradas" && !(h[q.id] && !h[q.id].ok)) return false;
      return true;
    });
  }
  function opcoes(campo, u) {
    // Opções nascem das questões publicadas: entram sozinhas quando a planilha cresce.
    const base = aplicaFiltro(QUESTOES, filtro.sel, u, campo);
    const m = new Map();
    for (const q of base) { const v = valorCampo(q, campo); if (v) m.set(v, (m.get(v) || 0) + 1); }
    for (const v of filtro.sel[campo] || []) if (!m.has(v)) m.set(v, 0);
    const arr = Array.from(m.entries());
    return campo === "ano" ? arr.sort((a, b) => b[0].localeCompare(a[0])) : arr.sort((a, b) => a[0].localeCompare(b[0], "pt-BR"));
  }

  /* ---------- Sessão de estudo ---------- */
  let sessao = store.get("sessaoEstudo", null);
  function salvarSessao() { store.set("sessaoEstudo", sessao); }
  function embaralhar(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function iniciar(ids, modo) {
    const minutos = modo === "simulado" ? Math.round(ids.length * 3 * (1 + (prefs.tempoExtra || 0) / 100)) : 0;
    sessao = { ids, modo, i: 0, respostas: {}, riscadas: {}, inicio: Date.now(), limiteMs: minutos * 60000, fim: null };
    salvarSessao(); go("#questao");
  }

  /* ---------- Utilidades de interface ---------- */
  const ICON = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 11l9-8 9 8v10H3z"/></svg>',
    filter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 5h16M7 12h10M10 19h4"/></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="15 6 9 12 15 18"/></svg>',
    sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>',
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true" width="22" height="22"><path d="M5 12l5 5 9-10"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true" width="22" height="22"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };
  function anunciar(msg) { const l = $("#live"); l.textContent = ""; setTimeout(() => { l.textContent = msg; }, 30); }
  function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 3200); }
  function go(h) { if (location.hash === h) render(); else location.hash = h; }
  function topo(titulo, voltar) {
    return `<div class="topbar">${voltar ? `<a class="btn ghost iconbtn" href="${voltar}" aria-label="Voltar">${ICON.back}</a>` : ""}<h1 id="titulo" tabindex="-1">${esc(titulo)}</h1></div>`;
  }
  function falar(txt) {
    if (!("speechSynthesis" in window)) { toast("Seu navegador não tem leitura em voz alta."); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(txt); u.lang = "pt-BR"; u.rate = prefs.velocidade || 1;
    const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.toLowerCase().startsWith("pt")); if (v) u.voice = v;
    speechSynthesis.speak(u);
  }
  let vlibrasOk = false;
  function carregarVLibras() {
    if (vlibrasOk) return; vlibrasOk = true;
    const box = document.createElement("div");
    box.setAttribute("vw", ""); box.className = "enabled";
    box.innerHTML = '<div vw-access-button class="active"></div><div vw-plugin-wrapper><div class="vw-plugin-top-wrapper"></div></div>';
    document.body.appendChild(box);
    const s = document.createElement("script"); s.src = "https://vlibras.gov.br/app/vlibras-plugin.js";
    s.onload = () => { try { new window.VLibras.Widget("https://vlibras.gov.br/app"); } catch (e) { } };
    s.onerror = () => toast("Não foi possível carregar o VLibras agora.");
    document.body.appendChild(s);
  }

  /* ---------- Instalação (ícone na tela inicial) ---------- */
  let promptInstalar = null;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); promptInstalar = e; if (rotaAtual() === "inicio" || rotaAtual() === "ajustes") render(); });
  const instalado = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const ehIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  function cartaoInstalar() {
    if (instalado()) return "";
    if (promptInstalar) return `<div class="card row between"><div><h2>Instale o app</h2><p class="muted small">Ganhe um ícone na tela inicial e abra em tela cheia.</p></div><button class="btn accent" data-act="instalar">${ICON.down} Instalar</button></div>`;
    if (ehIOS()) return `<div class="card"><h2>Instale o app no iPhone ou iPad</h2><p class="muted small">No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”.</p></div>`;
    return `<div class="card"><h2>Instale o app</h2><p class="muted small">No Chrome do celular ou tablet: menu ⋮ e “Instalar app” (ou “Adicionar à tela inicial”). No PC, use o ícone de instalar na barra de endereço.</p></div>`;
  }

  /* ---------- Navegação ---------- */
  function rotaAtual() { return (location.hash.replace(/^#\/?/, "").split("?")[0] || "inicio"); }
  function montarNav(rota) {
    const nav = $("#nav");
    const itens = [["inicio", "Início", ICON.home], ["filtros", "Questões", ICON.filter], ["desempenho", "Desempenho", ICON.chart], ["ajustes", "Ajustes", ICON.gear]];
    const u = backend.atual(); const p = plano(u);
    const ativo = (r) => (r === rota || (r === "filtros" && ["questao", "resultado", "limite", "exportar"].includes(rota)) || (r === "ajustes" && rota === "assinar") ? ' aria-current="page"' : "");
    nav.innerHTML = `<div class="brand"><img src="icons/icon-192.png" alt="">${esc(CFG.APP_NAME || "Simulados")}</div>` +
      itens.map(([r, t, i]) => `<a href="#${r}"${ativo(r)}>${i}<span>${t}</span></a>`).join("") +
      (p.pago ? "" : `<span class="spacer"></span><a href="#assinar"${rota === "assinar" ? ' aria-current="page"' : ""}>${ICON.star}<span>Assinar</span></a>`);
  }

  /* ---------- Telas ---------- */
  const V = {};

  V.login = () => `
    <div class="auth stack">
      <div class="auth-hero"><img src="icons/icon-192.png" alt=""><h1 id="titulo" tabindex="-1">${esc(CFG.APP_NAME)}</h1>
        <p class="muted" style="color:var(--on-hero-2)">Questões comentadas e simulados. Grátis: ${CFG.LIMITE_GRATIS} questões por dia. Ilimitado por ${brl(CFG.PRECO_MENSAL)} por mês (${brl(CFG.PRECO_MENSAL / 30)} por dia).</p></div>
      <form class="card stack" data-form="login" novalidate>
        <div class="field"><label for="email">E-mail</label><input class="input" id="email" name="email" type="email" autocomplete="username" required></div>
        <div class="field"><label for="senha">Senha</label>
          <div class="row" style="flex-wrap:nowrap"><input class="input" id="senha" name="senha" type="password" autocomplete="current-password" required>
          <button type="button" class="btn iconbtn" data-act="ver-senha" aria-pressed="false" aria-controls="senha">Mostrar</button></div></div>
        <p class="error" id="erro" role="alert"></p>
        <button class="btn primary block" type="submit">Entrar</button>
        <button type="button" class="btn ghost" data-act="esqueci">Esqueci minha senha</button>
      </form>
      ${REMOTO ? "" : '<div class="notice warn small" role="note"><b>Modo demonstração:</b> sem a planilha ligada, a conta fica só neste navegador. Para usar a planilha, preencha APPS_SCRIPT_URL em config.js.</div>'}
      <div class="card stack" style="align-items:center"><p class="muted">Ainda não tem conta?</p><a class="btn accent block" href="#cadastro">Criar conta grátis</a></div>
    </div>`;

  V.cadastro = () => `
    <div class="auth stack">${topo("Criar conta grátis", "#login")}
      <form class="card stack" data-form="cadastro" novalidate>
        <div class="field"><label for="nome">Nome completo</label><input class="input" id="nome" name="nome" autocomplete="name" required><span class="hint">Use o mesmo nome da conta que fará o PIX, se assinar.</span></div>
        <div class="field"><label for="cemail">E-mail (será seu usuário)</label><input class="input" id="cemail" name="email" type="email" autocomplete="email" required></div>
        <div class="field"><label for="cel">Celular com DDD</label><input class="input" id="cel" name="celular" type="tel" autocomplete="tel" inputmode="tel"></div>
        <div class="field"><label for="csenha">Senha</label><input class="input" id="csenha" name="senha" type="password" autocomplete="new-password" minlength="8" required aria-describedby="regra"><span class="hint" id="regra">Mínimo de 8 caracteres. Pode colar ou usar seu gerenciador de senhas.</span></div>
        <label class="check"><input type="checkbox" name="aceite" required><span>Li e aceito os Termos de uso e a Política de privacidade, e autorizo o uso dos meus dados para gerir minha conta.</span></label>
        <p class="error" id="erro" role="alert"></p>
        <button class="btn accent block" type="submit">Criar conta grátis</button>
        <p class="hint">A conta grátis dá ${CFG.LIMITE_GRATIS} questões por dia. Você pode assinar quando quiser.</p>
      </form></div>`;

  V.inicio = (u) => {
    const p = plano(u); const rest = restantes(u); const h = hist.get(u);
    const resp = Object.values(h); const acertos = resp.filter((x) => x.ok).length;
    const erradas = resp.filter((x) => !x.ok).length;
    const areas = new Map(); const subs = new Map();
    for (const q of QUESTOES) { areas.set(q.area, (areas.get(q.area) || 0) + 1); if (q.subarea) { const k = q.area; if (!subs.has(k)) subs.set(k, new Set()); subs.get(k).add(q.subarea); } }
    const planoCard = p.pago
      ? `<div class="card row between"><div><span class="badge ok">Plano pago</span><p class="muted small" style="margin-top:6px">Questões ilimitadas até ${fmtData(p.vencimento)}.</p></div></div>`
      : `<div class="card row between"><div><span class="badge">Plano gratuito</span><p style="margin-top:6px"><b>${rest} de ${CFG.LIMITE_GRATIS}</b> questões grátis restantes hoje</p>${p.status === "Comprovante enviado" ? '<p class="muted small">Comprovante enviado: aguardando conferência.</p>' : ""}</div><a class="btn accent" href="#assinar">Assinar ${brl(CFG.PRECO_MENSAL)}/mês</a></div>`;
    return `<div class="stack">
      <div class="hero stack"><div><p class="muted">Olá, ${esc(u.nome.split(" ")[0])}</p><h1 id="titulo" tabindex="-1">O que vamos treinar hoje?</h1></div>
        <div class="stats"><div class="stat"><span class="muted small">Respondidas</span><b>${resp.length}</b></div><div class="stat"><span class="muted small">Acertos</span><b>${resp.length ? Math.round((acertos / resp.length) * 100) + "%" : "—"}</b></div><div class="stat"><span class="muted small">Para revisar</span><b>${erradas}</b></div></div></div>
      ${planoCard}
      ${sessao && !sessao.fim && sessao.ids.length ? `<a class="card row between" href="#questao" style="text-decoration:none;color:inherit"><div><h2>Continuar de onde parei</h2><p class="muted small">${sessao.modo === "simulado" ? "Simulado" : "Treino"} · questão ${sessao.i + 1} de ${sessao.ids.length}</p></div><span aria-hidden="true">›</span></a>` : ""}
      <section class="stack" aria-labelledby="h-areas"><h2 id="h-areas">Escolha a área</h2>
        <div class="grid-areas">${Array.from(areas.entries()).sort((a, b) => a[0].localeCompare(b[0], "pt-BR")).map(([a, n]) => `
          <button class="area" data-act="area" data-v="${esc(a)}"><b>${esc(a)}</b><span class="n">${n} ${n === 1 ? "questão" : "questões"}</span>${subs.has(a) ? `<span class="n">${Array.from(subs.get(a)).map(esc).join(" · ")}</span>` : ""}</button>`).join("")}
        </div><p class="hint">Novas áreas aparecem aqui sozinhas quando a primeira questão delas é publicada na planilha.</p></section>
      ${erradas ? `<div class="card row between"><div><h2>Revisar erros</h2><p class="muted small">${erradas} ${erradas === 1 ? "questão errada" : "questões erradas"} esperando revisão.</p></div><button class="btn" data-act="revisar-erros">Revisar</button></div>` : ""}
      ${cartaoInstalar()}
    </div>`;
  };

  V.filtros = (u) => {
    const p = plano(u);
    const total = aplicaFiltro(QUESTOES, filtro.sel, u).length;
    const grupo = (c) => {
      const ops = opcoes(c.k, u);
      if (!ops.length) return "";
      if (c.k === "subarea" && !ops.some(([v]) => v)) return "";
      return `<fieldset class="card"><legend>${c.t}</legend><div class="chips">${ops.map(([v, n]) => `
        <label class="chip"><input type="checkbox" data-filtro="${c.k}" value="${esc(v)}" ${(filtro.sel[c.k] || []).includes(v) ? "checked" : ""}><span>${esc(c.k === "tipo_questao" ? (ROTULO_TIPO[v] || v) : v)} (${n})</span></label>`).join("")}</div></fieldset>`;
    };
    return `<div class="stack">${topo("Montar estudo")}
      <div class="filters-layout">
        <div class="stack">
          <fieldset class="card"><legend>Modo</legend><div class="seg">
            <label class="chip"><input type="radio" name="modo" value="treino" data-modo ${filtro.modo === "treino" ? "checked" : ""}><span>Treino · corrige na hora</span></label>
            <label class="chip"><input type="radio" name="modo" value="simulado" data-modo ${filtro.modo === "simulado" ? "checked" : ""} ${p.pago ? "" : "disabled"}><span>Simulado${p.pago ? " · com tempo" : " · só no plano pago"}</span></label></div></fieldset>
          ${CAMPOS.map(grupo).join("")}
          <fieldset class="card"><legend>Meu histórico</legend><div class="seg">
            ${[["todas", "Todas"], ["ineditas", "Inéditas"], ["erradas", "Que errei"]].map(([v, t]) => `<label class="chip"><input type="radio" name="hist" value="${v}" data-hist ${filtro.historico === v ? "checked" : ""}><span>${t}</span></label>`).join("")}</div></fieldset>
        </div>
        <aside class="summary card stack" aria-labelledby="h-resumo">
          <h2 id="h-resumo">Resumo</h2>
          <p aria-live="polite"><b style="font-size:1.6rem">${total}</b> ${total === 1 ? "questão atende" : "questões atendem"} aos filtros</p>
          ${filtro.modo === "simulado" ? `<div class="field"><label for="qtd">Número de questões</label><select class="input" id="qtd" data-qtd>${[10, 20, 40, 80].map((n) => `<option ${filtro.qtd === n ? "selected" : ""}>${n}</option>`).join("")}</select><span class="hint">Tempo: 3 min por questão${prefs.tempoExtra ? ` + ${prefs.tempoExtra}% de tempo adicional` : ""}.</span></div>` : ""}
          ${!p.pago ? `<p class="hint">Plano gratuito: ${restantes(u)} de ${CFG.LIMITE_GRATIS} questões restantes hoje.</p>` : ""}
          <button class="btn accent block" data-act="comecar" ${total ? "" : "disabled"}>Começar</button>
          <button class="btn block" data-act="limpar">Limpar filtros</button>
          <a class="btn ghost block" href="#exportar">${ICON.down} Exportar em PDF${p.pago ? "" : " (plano pago)"}</a>
          <p class="hint">Os filtros mostram só o que existe na planilha e se atualizam sozinhos quando novas questões são publicadas.</p>
        </aside>
      </div></div>`;
  };

  V.questao = (u) => {
    if (!sessao || !sessao.ids.length) return `<div class="stack">${topo("Questões")}<div class="card"><p>Nenhum estudo em andamento.</p><a class="btn primary" href="#filtros">Montar estudo</a></div></div>`;
    const q = QUESTOES.find((x) => x.id === sessao.ids[sessao.i]);
    if (!q) { sessao.i = Math.min(sessao.i + 1, sessao.ids.length - 1); salvarSessao(); return `<div class="card">Questão indisponível. <a href="#questao">Seguir</a></div>`; }
    const resp = sessao.respostas[q.id];
    const corrigida = sessao.modo === "treino" && resp && resp.enviada;
    const riscadas = sessao.riscadas[q.id] || [];
    const marcada = resp ? resp.r : null;
    const verCom = !!(resp && resp.verCom);
    const coms = comentarios(q.id).filter((c) => REMOTO || c.aprovado || c.autorEmail === u.email).sort((a, b) => b.votos - a.votos);
    const comCarregando = REMOTO && verCom && !comCache[q.id];
    const meta = [q.materia, q.assunto, q.area + (q.subarea ? " · " + q.subarea : ""), q.esfera].filter(Boolean).map((t) => `<span class="badge">${esc(t)}</span>`).join("");
    const origem = q.origem === "Oficial" ? `<span class="badge">${esc([q.banca, q.ano, q.exame_orgao].filter(Boolean).join(" · "))}</span>` : `<span class="badge ia">${q.origem === "IA" ? "Gerada por IA" : "Autoral"}${q.estilo_banca ? " · estilo " + esc(q.estilo_banca) : ""}</span>`;
    const tempo = sessao.modo === "simulado" && sessao.limiteMs ? `<span class="badge dark" id="timer" role="timer" aria-live="off"></span>` : "";
    const alts = q.alts.map((t, i) => {
      const L = letraDe(q, i); const ehCerta = L === q.gabarito; const ehMarcada = L === marcada;
      const cls = corrigida ? (ehCerta ? "certa" : (ehMarcada ? "errada" : "")) : "";
      const tag = corrigida ? (ehCerta ? "Correta" : (ehMarcada ? "Sua resposta" : "")) : "";
      return `<div class="alt ${cls} ${riscadas.includes(L) ? "riscada" : ""}">
        <input type="radio" name="alt" id="alt-${i}" value="${esc(L)}" ${ehMarcada ? "checked" : ""} ${corrigida ? "disabled" : ""}>
        <label for="alt-${i}">${q.ce ? "" : `<span class="l" aria-hidden="true">${L}</span>`}<span class="tx">${q.ce ? "" : `<span class="sr-only">Alternativa ${L}: </span>`}${esc(t)}</span>${tag ? `<span class="tag">${tag}</span>` : ""}</label>
        ${q.ce || corrigida ? "" : `<button type="button" class="riscar" data-act="riscar" data-v="${L}" aria-pressed="${riscadas.includes(L)}" aria-label="Riscar alternativa ${L}">${riscadas.includes(L) ? "↺" : "✕"}</button>`}
      </div>`;
    }).join("");
    const acertou = corrigida && marcada === q.gabarito;
    const correcao = corrigida ? `
      <div class="feedback ${acertou ? "ok" : "bad"}" role="status">${acertou ? ICON.ok + " Correta! Você acertou." : ICON.x + ` Você errou. Resposta certa: ${esc(q.gabarito)}.`}</div>
      <div class="card stack"><div class="row"><span class="badge dark">Comentário oficial</span></div><p>${esc(q.comentario_oficial)}</p>${q.fundamento ? `<p class="small" style="color:var(--primary);font-weight:700">${esc(q.fundamento)}</p>` : ""}</div>
      <button class="btn block" data-act="ver-comentarios" aria-expanded="${verCom}" aria-controls="painel-com">${verCom ? "Fechar comentários" : (REMOTO && !comCache[q.id] ? "Ver comentários" : `Ver comentários (${coms.length})`)}</button>` : "";
    const painel = corrigida && verCom ? `
      <section class="card stack" id="painel-com" aria-labelledby="h-com"><h2 id="h-com">Comentários da comunidade (${coms.length})</h2>
        <div class="list-divided">${comCarregando ? '<p class="muted comment">Carregando comentários…</p>' : coms.length ? coms.map((c) => `<div class="comment"><div class="row"><b>${esc(c.autor)}</b>${c.tipo ? `<span class="badge">${esc(c.tipo)}</span>` : ""}${c.aprovado ? "" : '<span class="badge ia">Aguardando aprovação</span>'}</div><p>${esc(c.texto)}</p>
          <div class="row"><button class="vote" data-act="votar" data-v="${esc(c.id)}" aria-pressed="${REMOTO ? !!c.votei : (c.votantes || []).includes(u.email)}">▲ Útil · ${c.votos}</button></div></div>`).join("") : '<p class="muted comment">Ninguém comentou ainda. Seja o primeiro.</p>'}</div>
        <form class="stack" data-form="comentario"><div class="field"><label for="tipo-com">Tipo</label><select class="input" id="tipo-com" name="tipo"><option>Explicação</option><option>Dúvida</option><option>Macete</option></select></div>
          <div class="field"><label for="txt-com">Seu comentário</label><textarea class="input" id="txt-com" name="texto" maxlength="800" required></textarea><span class="hint">Aparece para todos depois da aprovação da equipe.</span></div>
          <button class="btn primary" type="submit">Publicar comentário</button></form>
        <button class="btn ghost" data-act="reportar" aria-expanded="${!!resp.reportar}">Reportar erro nesta questão</button>
        ${resp.reportar ? `<form class="stack" data-form="reporte"><div class="field"><label for="motivo">Qual o problema?</label><select class="input" id="motivo" name="motivo"><option>Gabarito errado</option><option>Lei alterada</option><option>Enunciado confuso</option><option>Erro de digitação</option></select></div><button class="btn" type="submit">Enviar reporte</button></form>` : ""}
      </section>` : "";
    const ultima = sessao.i >= sessao.ids.length - 1;
    const botoes = corrigida
      ? `<button class="btn primary block" data-act="proxima">${ultima ? "Ver resultado" : "Próxima questão"}</button>`
      : `<button class="btn primary block" type="submit" form="form-q" ${marcada ? "" : "disabled"} id="btn-responder">${sessao.modo === "simulado" ? (ultima ? "Responder e finalizar" : "Responder e avançar") : "Responder"}</button>`;
    return `<div class="stack ${corrigida ? "answered" : ""}">
      <div class="row between"><a class="btn ghost iconbtn" href="#filtros" aria-label="Sair do estudo">${ICON.back}</a><h1 id="titulo" tabindex="-1" style="font-size:1.05rem">Questão ${sessao.i + 1} de ${sessao.ids.length}</h1>${tempo || '<span style="width:48px"></span>'}</div>
      <div class="progress" role="progressbar" aria-label="Progresso" aria-valuemin="1" aria-valuemax="${sessao.ids.length}" aria-valuenow="${sessao.i + 1}"><i style="width:${((sessao.i + 1) / sessao.ids.length) * 100}%"></i></div>
      <div class="qwrap ${painel ? "with-side" : ""}">
        <div class="stack">
          <div class="row">${meta}${origem}</div>
          <div class="row"><button class="btn" data-act="ouvir">${ICON.sound} Ouvir questão</button><button class="btn iconbtn" data-act="fonte" aria-label="Aumentar texto">A+</button><button class="btn iconbtn" data-act="fonte-menos" aria-label="Diminuir texto">A−</button></div>
          <p class="enunciado" id="enun">${esc(q.enunciado)}</p>
          <form id="form-q" data-form="responder"><fieldset><legend class="sr-only">Alternativas</legend><div class="alts">${alts}</div></fieldset></form>
          ${prefs.atalhos && !corrigida ? `<p class="hint">Teclado: ${q.ce ? "C ou E" : "A a " + LETRAS[q.alts.length - 1]} para marcar, Enter para responder. Desligue em Ajustes.</p>` : ""}
          ${correcao}
          <div class="stickybar">${botoes}</div>
        </div>
        ${painel ? `<div class="side">${painel}</div>` : ""}
      </div></div>`;
  };

  V.limite = (u) => `<div class="stack" style="max-width:560px">${topo("Você usou suas questões grátis de hoje")}
    <div class="card stack"><p>No plano gratuito são ${CFG.LIMITE_GRATIS} questões por dia. Amanhã, à meia-noite (horário de Brasília), você ganha mais ${CFG.LIMITE_GRATIS}.</p>
    <p>Com a assinatura de <b>${brl(CFG.PRECO_MENSAL)} por mês</b> (${brl(CFG.PRECO_MENSAL / 30)} por dia) você tem questões ilimitadas, simulados com tempo e exportação em PDF.</p>
    <a class="btn accent block" href="#assinar">Assinar com PIX</a><a class="btn block" href="#inicio">Voltar ao início</a></div></div>`;

  V.resultado = (u) => {
    if (!sessao || !sessao.fim) return `<div class="stack">${topo("Resultado")}<div class="card"><p>Termine um estudo para ver o resultado.</p></div></div>`;
    const qs = sessao.ids.map((id) => QUESTOES.find((q) => q.id === id)).filter(Boolean);
    const por = new Map(); let ac = 0;
    for (const q of qs) { const r = sessao.respostas[q.id]; const ok = !!(r && r.r === q.gabarito); if (ok) ac++; const m = por.get(q.materia) || [0, 0]; m[0] += ok ? 1 : 0; m[1]++; por.set(q.materia, m); }
    const min = Math.round((sessao.fim - sessao.inicio) / 60000);
    const pior = Array.from(por.entries()).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1])[0];
    sessao.erradas = qs.filter((q) => !(sessao.respostas[q.id] && sessao.respostas[q.id].r === q.gabarito)).map((q) => q.id);
    return `<div class="stack">
      <div class="hero stack"><p class="muted">${sessao.modo === "simulado" ? "Simulado" : "Treino"} · ${qs.length} questões</p><h1 id="titulo" tabindex="-1" style="font-size:2.4rem">${ac}<span class="muted" style="font-size:1.2rem">/${qs.length}</span></h1>
        <div class="stats" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div class="stat"><span class="muted small">Aproveitamento</span><b>${qs.length ? Math.round((ac / qs.length) * 100) : 0}%</b></div><div class="stat"><span class="muted small">Tempo</span><b>${min} min</b></div></div></div>
      <div class="two-col">
        <section class="card stack" aria-labelledby="h-mat"><h2 id="h-mat">Acertos por matéria</h2>
          ${Array.from(por.entries()).sort((a, b) => b[1][0] / b[1][1] - a[1][0] / a[1][1]).map(([m, [a, t]]) => `<div class="stack" style="gap:6px"><div class="row between"><span>${esc(m)}</span><b>${a}/${t}</b></div><div class="bar ${a / t < 0.6 ? "low" : ""}" role="img" aria-label="${esc(m)}: ${a} de ${t}"><i style="width:${(a / t) * 100}%"></i></div></div>`).join("")}
        </section>
        <div class="stack">${pior && pior[1][0] < pior[1][1] ? `<div class="notice">Sugestão: treine mais <b>${esc(pior[0])}</b>, onde você teve o menor aproveitamento.</div>` : ""}
          ${sessao.erradas.length ? `<button class="btn accent block" data-act="revisar-sessao">Revisar as ${sessao.erradas.length} erradas</button>` : ""}
          <a class="btn block" href="#exportar">${ICON.down} Exportar em PDF</a><a class="btn ghost block" href="#inicio">Voltar ao início</a></div>
      </div></div>`;
  };

  V.desempenho = (u) => {
    const h = hist.get(u); const por = new Map();
    for (const [id, r] of Object.entries(h)) { const q = QUESTOES.find((x) => x.id === id); if (!q) continue; const m = por.get(q.materia) || [0, 0]; m[0] += r.ok ? 1 : 0; m[1]++; por.set(q.materia, m); }
    const tot = Object.values(h).length; const ac = Object.values(h).filter((x) => x.ok).length;
    return `<div class="stack">${topo("Desempenho")}
      <div class="card"><p><b>${tot}</b> questões respondidas · <b>${tot ? Math.round((ac / tot) * 100) : 0}%</b> de acertos</p></div>
      <section class="card stack" aria-labelledby="h-d"><h2 id="h-d">Por matéria</h2>
      ${por.size ? Array.from(por.entries()).sort((a, b) => a[0].localeCompare(b[0], "pt-BR")).map(([m, [a, t]]) => `<div class="stack" style="gap:6px"><div class="row between"><span>${esc(m)}</span><b>${a}/${t}</b></div><div class="bar ${a / t < 0.6 ? "low" : ""}" role="img" aria-label="${esc(m)}: ${a} de ${t}"><i style="width:${(a / t) * 100}%"></i></div></div>`).join("") : '<p class="muted">Responda algumas questões para ver seu desempenho.</p>'}
      </section></div>`;
  };

  V.ajustes = (u) => {
    const p = plano(u);
    const sw = (k, t, d) => `<label class="switch"><span class="t"><b>${t}</b>${d ? `<span class="hint">${d}</span>` : ""}</span><input type="checkbox" role="switch" data-pref="${k}" ${prefs[k] ? "checked" : ""}></label>`;
    return `<div class="stack">${topo("Ajustes e acessibilidade")}
      <div class="two-col">
      <div class="stack">
      <section class="card stack" aria-labelledby="h-ap"><h2 id="h-ap">Aparência</h2>
        <fieldset><legend>Tema</legend><div class="seg">${[["light", "Claro"], ["dark", "Escuro"], ["system", "Do aparelho"]].map(([v, t]) => `<label class="chip"><input type="radio" name="tema" value="${v}" data-tema ${prefs.tema === v ? "checked" : ""}><span>${t}</span></label>`).join("")}</div></fieldset>
        <div class="field"><label for="escala">Tamanho do texto: <span id="escala-v">${prefs.escala}%</span></label><input id="escala" type="range" min="100" max="200" step="10" value="${prefs.escala}" data-escala aria-valuetext="${prefs.escala} por cento" style="accent-color:var(--primary);min-height:44px"></div>
        <div>${sw("contraste", "Alto contraste", "Preto e branco, contraste máximo")}${sw("reduzir", "Reduzir animações", "")}</div>
      </section>
      <section class="card stack" aria-labelledby="h-vi"><h2 id="h-vi">Visão</h2>
        <div>${sw("voz", "Botão “Ouvir questão”", "Lê enunciado e alternativas com a voz do aparelho")}</div>
        <div class="field"><label for="vel">Velocidade da voz</label><select class="input" id="vel" data-vel>${[0.75, 1, 1.25, 1.5].map((v) => `<option value="${v}" ${prefs.velocidade == v ? "selected" : ""}>${String(v).replace(".", ",")}×</option>`).join("")}</select></div>
        <p class="hint">O app funciona com TalkBack (Android) e VoiceOver (iPhone/iPad): botões com nome, ordem de leitura lógica e correção anunciada em texto, não só por cor.</p>
      </section>
      </div><div class="stack">
      <section class="card stack" aria-labelledby="h-au"><h2 id="h-au">Audição</h2>
        <div>${sw("libras", "Tradução em Libras (VLibras)", "Mostra o botão do VLibras, ferramenta gratuita do governo federal")}</div>
        <p class="hint">Vídeos e áudios de correção terão legenda e transcrição. Avisos de tempo usam alerta visual, sem depender de som.</p>
      </section>
      <section class="card stack" aria-labelledby="h-te"><h2 id="h-te">Prova e teclado</h2>
        <div class="field"><label for="extra">Tempo adicional nos simulados</label><select class="input" id="extra" data-extra>${[[0, "Nenhum"], [25, "+25%"], [50, "+50%"], [100, "+100%"]].map(([v, t]) => `<option value="${v}" ${prefs.tempoExtra == v ? "selected" : ""}>${t}</option>`).join("")}</select></div>
        <div>${sw("atalhos", "Atalhos de teclado", "Letras marcam a alternativa e Enter responde (PC e tablet com teclado)")}</div>
      </section>
      <section class="card stack" aria-labelledby="h-co"><h2 id="h-co">Conta</h2>
        <p>${esc(u.nome)} · ${esc(u.email)}</p><p>Plano: <b>${p.pago ? "Pago até " + fmtData(p.vencimento) : "Gratuito"}</b></p>
        ${p.pago ? "" : '<a class="btn accent" href="#assinar">Assinar</a>'}
        <p class="hint">Questões carregadas de: ${esc(fonteDados)} (${QUESTOES.length} publicadas).</p>
        <button class="btn" data-act="sair">Sair da conta</button>
      </section>
      ${cartaoInstalar()}
      </div></div></div>`;
  };

  V.assinar = (u) => {
    const p = plano(u);
    const qr = CFG.PIX_QR_IMAGE ? `<img src="${esc(CFG.PIX_QR_IMAGE)}" alt="QR Code PIX para pagar ${brl(CFG.PRECO_MENSAL)}">` : "Coloque aqui a imagem do seu QR Code PIX fixo (config.js → PIX_QR_IMAGE)";
    return `<div class="stack" style="max-width:720px">${topo("Assinar com PIX", "#inicio")}
      <div class="hero row between"><div><p class="muted">Assinatura mensal · questões ilimitadas</p><b style="font-size:1.8rem">${brl(CFG.PRECO_MENSAL)}</b></div><b style="color:var(--accent)">${brl(CFG.PRECO_MENSAL / 30)} por dia</b></div>
      ${p.pago ? `<div class="notice">Seu plano pago está ativo até ${fmtData(p.vencimento)}. Pagar agora soma mais ${CFG.DIAS_ACESSO} dias a partir da confirmação.</div>` : ""}
      <div class="two-col">
        <div class="card stack" style="align-items:center"><div class="qr">${qr}</div>
          <button class="btn block" data-act="copiar-pix" ${CFG.PIX_COPIA_E_COLA ? "" : "disabled"}>Copiar código PIX copia e cola</button></div>
        <div class="stack"><ol class="stack" style="padding-left:20px;margin:0;gap:8px"><li>Pague ${brl(CFG.PRECO_MENSAL)} pelo app do seu banco, com o QR Code ou o copia e cola.</li><li>Envie o comprovante aqui.</li><li>Conferimos o pagamento e liberamos ${CFG.DIAS_ACESSO} dias de acesso ilimitado. Você recebe um e-mail.</li></ol>
          <label class="btn primary block" for="comp" style="cursor:pointer">${ICON.down} Enviar comprovante</label><input id="comp" type="file" accept="image/*,application/pdf" class="sr-only" data-comprovante>
          <div class="notice" role="status">Status: <b>${p.pago ? "plano pago ativo" : (u.comprovante ? "comprovante enviado, aguardando conferência" : "aguardando pagamento")}</b></div>
          <p class="hint">Você pode cancelar em até 7 dias após o pagamento e receber o valor de volta.</p>
          ${CFG.DEMO && !REMOTO ? '<button class="btn ghost" data-act="demo-pago">Demonstração: simular PIX conferido pela equipe</button>' : ""}</div>
      </div></div>`;
  };

  V.exportar = (u) => {
    const p = plano(u);
    if (!p.pago) return `<div class="stack" style="max-width:560px">${topo("Exportar em PDF", "#filtros")}<div class="card stack"><p>Exportar questões em PDF faz parte do plano pago.</p><a class="btn accent" href="#assinar">Assinar por ${brl(CFG.PRECO_MENSAL)}/mês</a></div></div>`;
    const nFiltro = aplicaFiltro(QUESTOES, filtro.sel, u).length;
    const nSessao = sessao && sessao.ids ? sessao.ids.length : 0;
    const nErr = Object.values(hist.get(u)).filter((x) => !x.ok).length;
    const rd = (n, v, t, c) => `<label class="chip"><input type="radio" name="${n}" value="${v}" ${c ? "checked" : ""}><span>${t}</span></label>`;
    return `<form class="stack" data-form="exportar" style="max-width:820px">${topo("Exportar em PDF", "#filtros")}
      <div class="two-col"><div class="stack">
      <fieldset class="card"><legend>Quais questões</legend><div class="stack" style="gap:8px">${rd("origem", "filtro", `Filtro atual (${nFiltro})`, true)}${nSessao ? rd("origem", "sessao", `Último estudo (${nSessao})`) : ""}${nErr ? rd("origem", "erradas", `Que errei (${nErr})`) : ""}</div></fieldset>
      <fieldset class="card"><legend>Gabarito</legend><div class="seg">${rd("gab", "final", "No final", true)}${rd("gab", "apos", "Após cada")}${rd("gab", "sem", "Sem gabarito")}</div></fieldset>
      </div><div class="stack">
      <fieldset class="card"><legend>Incluir</legend>
        <label class="check"><input type="checkbox" name="com" checked><span>Comentário oficial</span></label>
        <label class="check"><input type="checkbox" name="fund" checked><span>Fundamento legal</span></label>
        <label class="check"><input type="checkbox" name="minhas"><span>Minhas respostas</span></label>
        <label class="check"><input type="checkbox" name="notas"><span>Espaço para anotações</span></label></fieldset>
      <fieldset class="card"><legend>Formato</legend><div class="seg">${rd("letra", "normal", "Letra 12 pt", true)}${rd("letra", "grande", "Letra 16 pt")}</div><div class="seg" style="margin-top:8px">${rd("col", "1", "1 coluna", true)}${rd("col", "2", "2 colunas")}</div></fieldset>
      </div></div>
      <p class="hint">Na janela que abrir, escolha “Salvar como PDF”. O arquivo sai em preto sobre branco, com texto selecionável e o seu nome no rodapé.</p>
      <button class="btn accent block" type="submit">${ICON.down} Gerar PDF</button></form>`;
  };

  /* ---------- PDF ---------- */
  function gerarPDF(u, f) {
    let ids;
    if (f.origem === "sessao" && sessao) ids = sessao.ids;
    else if (f.origem === "erradas") { const h = hist.get(u); ids = Object.keys(h).filter((k) => !h[k].ok); }
    else ids = aplicaFiltro(QUESTOES, filtro.sel, u).map((q) => q.id);
    const qs = ids.map((id) => QUESTOES.find((q) => q.id === id)).filter(Boolean).slice(0, 200);
    const h = hist.get(u);
    const gab = (q, n) => `<div class="gab"><b>${n}. Gabarito: ${esc(q.gabarito)}</b>${f.com ? `<p>${esc(q.comentario_oficial)}</p>` : ""}${f.fund && q.fundamento ? `<p><i>${esc(q.fundamento)}</i></p>` : ""}</div>`;
    const area = $("#print-area");
    area.className = (f.letra === "grande" ? "grande " : "") + (f.col === "2" ? "duas" : "");
    area.innerHTML = `<header><h1>${esc(CFG.APP_NAME)} — caderno de estudo</h1><div class="meta"><span>${qs.length} questões</span><span>Gerado em ${fmtData(hoje())} para ${esc(u.nome)} (${esc(u.email)})</span></div></header>` +
      qs.map((q, i) => `<article><div class="meta"><b>Questão ${i + 1}</b><span>${esc([q.materia, q.assunto, q.banca || (q.estilo_banca ? "estilo " + q.estilo_banca : ""), q.ano].filter(Boolean).join(" · "))}</span></div>
        <p>${esc(q.enunciado)}</p>${q.ce ? "<p>( ) Certo &nbsp; ( ) Errado</p>" : `<ol type="A">${q.alts.map((a) => `<li>${esc(a)}</li>`).join("")}</ol>`}
        ${f.minhas && h[q.id] ? `<p>Sua resposta: ${esc(h[q.id].r)}</p>` : ""}${f.notas ? '<div class="notas" aria-label="Espaço para anotações"></div>' : ""}${f.gab === "apos" ? gab(q, i + 1) : ""}</article>`).join("") +
      (f.gab === "final" ? `<div class="pagebreak"></div><h1>Gabarito comentado</h1>${qs.map((q, i) => gab(q, i + 1)).join("")}` : "") +
      `<footer>${esc(u.nome)} · ${esc(u.email)} · uso pessoal, proibida a distribuição.</footer>`;
    document.title = `${CFG.APP_NAME} - caderno ${fmtData(hoje()).replace(/\//g, "-")}`;
    setTimeout(() => { window.print(); setTimeout(() => { document.title = CFG.APP_NAME; }, 500); }, 50);
  }

  /* ---------- Renderização e eventos ---------- */
  let timerId = null; let ultimaRota = null;
  function chaveFoco() {
    const a = document.activeElement; if (!a || a === document.body) return null;
    if (a.id) return "#" + CSS.escape(a.id);
    for (const k of ["act", "filtro", "pref"]) if (a.dataset && a.dataset[k] !== undefined) {
      let sel = `[data-${k}="${CSS.escape(a.dataset[k])}"]`;
      if (a.dataset.v !== undefined) sel += `[data-v="${CSS.escape(a.dataset.v)}"]`;
      if (a.value !== undefined && a.dataset.filtro !== undefined) sel += `[value="${CSS.escape(a.value)}"]`;
      return sel;
    }
    return null;
  }
  function render() {
    const rota = rotaAtual(); const u = backend.atual();
    const publicas = ["login", "cadastro"];
    if (!u && !publicas.includes(rota)) { location.replace("#login"); return; }
    if (u && publicas.includes(rota)) { location.replace("#inicio"); return; }
    const app = $("#app"); const nav = $("#nav"); const main = $("#main");
    const comNav = !!u; app.classList.toggle("no-nav", !comNav); nav.hidden = !comNav;
    if (comNav) montarNav(rota);
    const view = V[rota] || V.inicio;
    const mesmaRota = rota === ultimaRota; const chave = mesmaRota ? chaveFoco() : null;
    main.innerHTML = view(u);
    document.title = `${CFG.APP_NAME}`;
    const voltar = chave && $(chave);
    if (voltar) voltar.focus({ preventScroll: true });
    else if (!mesmaRota) { const t = $("#titulo"); if (t) t.focus({ preventScroll: false }); window.scrollTo(0, 0); }
    ultimaRota = rota;
    clearInterval(timerId);
    if (rota === "questao" && sessao && sessao.modo === "simulado" && sessao.limiteMs) {
      const tick = () => {
        const el = $("#timer"); if (!el) return;
        const rest = Math.max(0, sessao.inicio + sessao.limiteMs - Date.now());
        const m = Math.floor(rest / 60000), s = Math.floor((rest % 60000) / 1000);
        el.textContent = `${m}:${String(s).padStart(2, "0")}`;
        if (rest <= 5 * 60000 && !sessao.aviso5) { sessao.aviso5 = true; salvarSessao(); toast("Faltam 5 minutos."); anunciar("Faltam 5 minutos."); if (navigator.vibrate) navigator.vibrate([200, 100, 200]); }
        if (rest === 0) { clearInterval(timerId); finalizar(); }
      };
      tick(); timerId = setInterval(tick, 1000);
    }
  }
  function finalizar() { sessao.fim = Date.now(); salvarSessao(); go("#resultado"); }
  function proxima() {
    if (sessao.i >= sessao.ids.length - 1) { finalizar(); return; }
    sessao.i++; salvarSessao();
    const u = backend.atual();
    if (sessao.modo === "treino" && restantes(u) <= 0) { go("#limite"); return; }
    render(); window.scrollTo(0, 0);
  }

  document.addEventListener("click", async (e) => {
    const el = e.target.closest("[data-act]"); if (!el) return;
    const act = el.dataset.act; const u = backend.atual();
    if (act === "ver-senha") { const i = $("#senha"); const on = i.type === "password"; i.type = on ? "text" : "password"; el.setAttribute("aria-pressed", String(on)); el.textContent = on ? "Ocultar" : "Mostrar"; }
    else if (act === "esqueci") toast(REMOTO ? "Fale com a equipe: ela gera uma senha temporária para você." : "Demonstração: crie outra conta para testar.");
    else if (act === "area") { filtro.sel = { area: [el.dataset.v] }; store.set("filtro", filtro); go("#filtros"); }
    else if (act === "limpar") { filtro.sel = {}; filtro.historico = "todas"; store.set("filtro", filtro); render(); }
    else if (act === "comecar") {
      let ids = aplicaFiltro(QUESTOES, filtro.sel, u).map((q) => q.id);
      if (!ids.length) return;
      embaralhar(ids);
      if (filtro.modo === "simulado" && plano(u).pago) ids = ids.slice(0, filtro.qtd || 20);
      else filtro.modo = "treino";
      if (filtro.modo === "treino" && restantes(u) <= 0) { go("#limite"); return; }
      iniciar(ids, filtro.modo);
    }
    else if (act === "revisar-erros") { const h = hist.get(u); const ids = Object.keys(h).filter((k) => !h[k].ok && QUESTOES.some((q) => q.id === k)); if (restantes(u) <= 0) { go("#limite"); return; } iniciar(ids, "treino"); }
    else if (act === "revisar-sessao") { if (restantes(u) <= 0) { go("#limite"); return; } iniciar(sessao.erradas.slice(), "treino"); }
    else if (act === "riscar") { const id = sessao.ids[sessao.i]; const arr = sessao.riscadas[id] || []; const L = el.dataset.v; sessao.riscadas[id] = arr.includes(L) ? arr.filter((x) => x !== L) : arr.concat(L); salvarSessao(); render(); }
    else if (act === "ouvir") { const q = QUESTOES.find((x) => x.id === sessao.ids[sessao.i]); falar(q.enunciado + ". " + q.alts.map((a, i) => (q.ce ? "" : "Alternativa " + LETRAS[i] + ": ") + a).join(". ")); }
    else if (act === "fonte" || act === "fonte-menos") { prefs.escala = Math.min(200, Math.max(100, prefs.escala + (act === "fonte" ? 10 : -10))); salvarPrefs(); anunciar(`Texto em ${prefs.escala}%`); }
    else if (act === "ver-comentarios") { const id = sessao.ids[sessao.i]; sessao.respostas[id].verCom = !sessao.respostas[id].verCom; salvarSessao(); render();
      if (REMOTO && sessao.respostas[id].verCom) { try { comCache[id] = (await api("comentarios", { qid: id })).comentarios; } catch (err) { comCache[id] = []; toast(err.message); } render(); } const p = $("#painel-com"); if (p) { p.scrollIntoView({ behavior: prefs.reduzir ? "auto" : "smooth", block: "start" }); $("#h-com").setAttribute("tabindex", "-1"); $("#h-com").focus(); } }
    else if (act === "votar" && REMOTO) { const qid = sessao.ids[sessao.i]; try { comCache[qid] = (await api("votar", { cid: el.dataset.v })).comentarios; render(); } catch (err) { toast(err.message); } }
    else if (act === "votar") {
      const qid = sessao.ids[sessao.i]; const lista = comentarios(qid); const c = lista.find((x) => x.id === el.dataset.v); if (!c) return;
      c.votantes = c.votantes || []; if (c.votantes.includes(u.email)) { c.votantes = c.votantes.filter((x) => x !== u.email); c.votos--; } else { c.votantes.push(u.email); c.votos++; }
      salvarComentarios(qid, lista); render();
    }
    else if (act === "reportar") { const id = sessao.ids[sessao.i]; sessao.respostas[id].reportar = !sessao.respostas[id].reportar; salvarSessao(); render(); const s = $("#motivo"); if (s) s.focus(); }
    else if (act === "proxima") proxima();
    else if (act === "sair") { await backend.sair(); QUESTOES = []; go("#login"); }
    else if (act === "instalar" && promptInstalar) { promptInstalar.prompt(); const r = await promptInstalar.userChoice; promptInstalar = null; if (r.outcome === "accepted") toast("App instalado! Procure o ícone na tela inicial."); render(); }
    else if (act === "copiar-pix") { try { await navigator.clipboard.writeText(CFG.PIX_COPIA_E_COLA); toast("Código PIX copiado."); } catch (err) { toast("Não deu para copiar. Código: " + CFG.PIX_COPIA_E_COLA); } }
    else if (act === "demo-pago" && !REMOTO) { u.pagamento = hoje(); u.comprovante = u.comprovante || "demo"; backend.salvarUsuario(u); toast("Demonstração: plano pago ativo por " + (CFG.DIAS_ACESSO || 30) + " dias."); go("#inicio"); }
  });

  document.addEventListener("change", (e) => {
    const el = e.target; const u = backend.atual();
    if (el.dataset.filtro !== undefined) {
      const k = el.dataset.filtro; const set = new Set(filtro.sel[k] || []); el.checked ? set.add(el.value) : set.delete(el.value);
      filtro.sel[k] = Array.from(set); if (k === "area") { delete filtro.sel.subarea; delete filtro.sel.materia; }
      store.set("filtro", filtro); const foco = `[data-filtro="${k}"][value="${CSS.escape(el.value)}"]`; render(); const f = $(foco); if (f) f.focus();
    }
    else if (el.dataset.modo !== undefined) { filtro.modo = el.value; store.set("filtro", filtro); render(); const f = $(`[data-modo][value="${el.value}"]`); if (f) f.focus(); }
    else if (el.dataset.hist !== undefined) { filtro.historico = el.value; store.set("filtro", filtro); render(); const f = $(`[data-hist][value="${el.value}"]`); if (f) f.focus(); }
    else if (el.dataset.qtd !== undefined) { filtro.qtd = Number(el.value); store.set("filtro", filtro); }
    else if (el.name === "alt" && sessao) {
      const id = sessao.ids[sessao.i]; sessao.respostas[id] = Object.assign({}, sessao.respostas[id], { r: el.value }); salvarSessao();
      const b = $("#btn-responder"); if (b) b.disabled = false;
    }
    else if (el.dataset.pref !== undefined) { prefs[el.dataset.pref] = el.checked; salvarPrefs(); if (el.dataset.pref === "contraste" || el.dataset.pref === "voz") anunciar(el.checked ? "Ativado" : "Desativado"); }
    else if (el.dataset.tema !== undefined) { prefs.tema = el.value; salvarPrefs(); anunciar("Tema alterado"); }
    else if (el.dataset.vel !== undefined) { prefs.velocidade = Number(el.value); salvarPrefs(); }
    else if (el.dataset.extra !== undefined) { prefs.tempoExtra = Number(el.value); salvarPrefs(); }
    else if (el.dataset.escala !== undefined) { prefs.escala = Number(el.value); salvarPrefs(); }
    else if (el.dataset.comprovante !== undefined && el.files && el.files[0]) {
      const f = el.files[0];
      if (!REMOTO) { u.comprovante = f.name; backend.salvarUsuario(u); toast("Comprovante enviado. Avisaremos por e-mail quando o acesso for liberado."); render(); return; }
      if (f.size > 5 * 1024 * 1024) { toast("Arquivo maior que 5 MB."); return; }
      toast("Enviando comprovante…");
      const rd = new FileReader();
      rd.onload = async () => {
        try { const r = await api("comprovante", { nome: f.name, tipo: f.type, base64: String(rd.result).split(",")[1] }); USUARIO = r.usuario; toast("Comprovante enviado. Avisaremos por e-mail quando o acesso for liberado."); render(); }
        catch (err) { toast(err.message); }
      };
      rd.readAsDataURL(f);
    }
  });
  document.addEventListener("input", (e) => {
    const el = e.target;
    if (el.dataset && el.dataset.escala !== undefined) { prefs.escala = Number(el.value); $("#escala-v").textContent = prefs.escala + "%"; el.setAttribute("aria-valuetext", prefs.escala + " por cento"); aplicarPrefs(); }
  });

  document.addEventListener("submit", async (e) => {
    const f = e.target; const tipo = f.dataset.form; if (!tipo) return; e.preventDefault();
    const d = Object.fromEntries(new FormData(f).entries()); const erro = $("#erro");
    try {
      if (tipo === "login") { if (!d.email || !d.senha) throw new Error("Preencha e-mail e senha."); const bt = f.querySelector("[type=submit]"); bt.disabled = true; bt.textContent = "Entrando…";
        try { await backend.entrar(d.email, d.senha); await carregarQuestoes(); } finally { bt.disabled = false; bt.textContent = "Entrar"; }
        go("#inicio"); }
      else if (tipo === "cadastro") {
        if (!d.nome || !d.email || !d.senha) throw new Error("Preencha nome, e-mail e senha.");
        if (!/^\S+@\S+\.\S+$/.test(d.email)) throw new Error("Digite um e-mail válido.");
        if (d.senha.length < 8) throw new Error("A senha precisa ter pelo menos 8 caracteres.");
        if (!d.aceite) throw new Error("Para criar a conta, aceite os Termos e a Política de privacidade.");
        const bt = f.querySelector("[type=submit]"); bt.disabled = true; bt.textContent = "Criando conta…";
        try { await backend.cadastrar(d); await carregarQuestoes(); } finally { bt.disabled = false; bt.textContent = "Criar conta grátis"; }
        toast("Conta criada! Você tem " + CFG.LIMITE_GRATIS + " questões grátis por dia."); go("#inicio");
      }
      else if (tipo === "responder") {
        const u = backend.atual(); const id = sessao.ids[sessao.i]; const r = sessao.respostas[id];
        if (!r || !r.r) return;
        if (sessao.modo === "treino") {
          if (restantes(u) <= 0) { go("#limite"); return; }
          if (REMOTO) {
            try { const res = await api("responder", { qid: id }); USUARIO.restantes = res.restantes; }
            catch (err) { if (err.codigo === "LIMITE") { USUARIO.restantes = 0; go("#limite"); return; } throw err; }
          } else registrarUsoLocal(u);
          r.enviada = true; salvarSessao();
          const q = QUESTOES.find((x) => x.id === id); const ok = registrarResposta(u, q, r.r);
          render(); anunciar(ok ? "Correta! Você acertou." : `Você errou. Resposta certa: ${q.gabarito}.`);
          const fb = $(".feedback"); if (fb) fb.scrollIntoView({ behavior: prefs.reduzir ? "auto" : "smooth", block: "center" });
        } else {
          r.enviada = true; const q = QUESTOES.find((x) => x.id === id); registrarResposta(u, q, r.r); salvarSessao(); proxima();
        }
      }
      else if (tipo === "comentario") {
        const u = backend.atual(); const qid = sessao.ids[sessao.i];
        if (!d.texto || !d.texto.trim()) return;
        if (REMOTO) { comCache[qid] = (await api("comentar", { qid, tipo: d.tipo, texto: d.texto })).comentarios; toast("Comentário enviado para aprovação."); render(); return; }
        const lista = comentarios(qid);
        lista.push({ id: "c" + Date.now(), autor: u.nome.split(" ")[0], autorEmail: u.email, tipo: d.tipo, texto: d.texto.trim(), votos: 0, aprovado: false });
        salvarComentarios(qid, lista); toast("Comentário enviado para aprovação."); render();
      }
      else if (tipo === "reporte") {
        const u = backend.atual(); const id = sessao.ids[sessao.i];
        if (REMOTO) await api("reportar", { qid: id, motivo: d.motivo });
        else { const r = store.get("reportes", []); r.push({ q: id, motivo: d.motivo, por: u.email, em: hoje() }); store.set("reportes", r); }
        sessao.respostas[id].reportar = false; salvarSessao(); render(); toast("Obrigado! A equipe vai revisar esta questão.");
      }
      else if (tipo === "exportar") {
        gerarPDF(backend.atual(), { origem: d.origem, gab: d.gab, com: !!d.com, fund: !!d.fund, minhas: !!d.minhas, notas: !!d.notas, letra: d.letra, col: d.col });
      }
    } catch (err) { if (erro) { erro.textContent = err.message; } else toast(err.message); }
  });

  document.addEventListener("keydown", (e) => {
    if (!prefs.atalhos || rotaAtual() !== "questao" || !sessao) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target.tagName || "").toLowerCase(); if (["input", "textarea", "select"].includes(tag) && e.target.type !== "radio") return;
    const q = QUESTOES.find((x) => x.id === sessao.ids[sessao.i]); if (!q) return;
    const r = sessao.respostas[q.id]; if (r && r.enviada && sessao.modo === "treino") return;
    const k = e.key.toUpperCase();
    let alvo = null;
    if (q.ce) alvo = k === "C" ? 0 : k === "E" ? 1 : null; else { const i = LETRAS.indexOf(k); if (i >= 0 && i < q.alts.length) alvo = i; }
    if (alvo !== null) { const inp = $("#alt-" + alvo); if (inp) { inp.checked = true; inp.dispatchEvent(new Event("change", { bubbles: true })); inp.focus(); e.preventDefault(); } }
  });

  window.addEventListener("hashchange", render);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", aplicarPrefs);

  /* ---------- Início ---------- */
  aplicarPrefs();
  $("#main").innerHTML = '<p class="muted" style="padding:24px" role="status">Carregando…</p>';
  backend.carregar().then(carregarQuestoes).then(render).catch((e) => { toast(e.message); render(); });
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(() => { /* hospedagem sem suporte: o app funciona igual, só sem modo offline */ });
  }
})();
