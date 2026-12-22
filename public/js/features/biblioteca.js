import { onAuth, getCurrentUser } from "../core/auth.js";
import {
  listenLivros,
  salvarLivro,
  atualizarLivro,
  excluirLivro,
  listenCapitulos,
  listenUsuarios,
  updateConfig,
  registrarAtividade,
} from "../core/db.js";
import { girarRoleta, corPessoa, hojeLocal } from "../core/util.js";
import { ritmoDeLeitura, frasePrevisao } from "../core/ritmo.js";

const STATUS_LABELS = {
  planejado: "Planejado",
  lendo: "Lendo",
  trocar: "Prontos pra trocar",
  concluido: "Concluído",
  abandonado: "Abandonado",
};

const searchInput = document.getElementById("bookSearch");
const rouletteBtn = document.getElementById("rouletteBtn");
const rouletteResult = document.getElementById("rouletteResult");
const openBookFormBtn = document.getElementById("openBookFormBtn");

const bookFormModal = document.getElementById("bookFormModal");
const bookFormTitle = document.getElementById("bookFormTitle");
const bookForm = document.getElementById("bookForm");
const closeBookForm = document.getElementById("closeBookForm");
const deleteBookBtn = document.getElementById("deleteBookBtn");

const bookOnlineSearch = document.getElementById("bookOnlineSearch");
const bookOnlineSearchBtn = document.getElementById("bookOnlineSearchBtn");
const bookOnlineResults = document.getElementById("bookOnlineResults");

const bookDetailModal = document.getElementById("bookDetailModal");
const bookDetailBody = document.getElementById("bookDetailBody");
const closeBookDetail = document.getElementById("closeBookDetail");

const cartaModal = document.getElementById("cartaModal");
const cartaLivroTitulo = document.getElementById("cartaLivroTitulo");
const cartaTexto = document.getElementById("cartaTexto");
const pularCartaBtn = document.getElementById("pularCartaBtn");
const selarCartaBtn = document.getElementById("selarCartaBtn");

const toast = document.getElementById("toast");
function showToast(msg) {
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.add("hidden"), 2400);
}

let livros = [];
let started = false;
let livroParaCarta = null;

function jaLeu(livro, uid) {
  return livro.leituras?.[uid]?.nota != null;
}

function nomeCurto(name) {
  return name ? name.split(" ")[0] : "Alguém";
}

function filtrar(lista) {
  const termo = searchInput.value.trim().toLowerCase();
  if (!termo) return lista;
  return lista.filter(
    (l) => l.titulo.toLowerCase().includes(termo) || (l.autor || "").toLowerCase().includes(termo)
  );
}

function bookMiniCard(livro, { actionsHtml } = {}) {
  const card = document.createElement("div");
  card.className = "event-card book-card";

  const row = document.createElement("div");
  row.className = "book-card-row";

  if (livro.capaUrl) {
    const img = document.createElement("img");
    img.src = livro.capaUrl;
    img.alt = livro.titulo;
    img.className = "book-cover-sm";
    row.appendChild(img);
  }

  const info = document.createElement("div");
  info.className = "book-card-info";
  const title = document.createElement("div");
  title.className = "event-title";
  title.textContent = livro.titulo;
  info.appendChild(title);
  const meta = document.createElement("div");
  meta.className = "event-meta";
  meta.textContent = livro.autor || "";
  info.appendChild(meta);
  if (livro.motivoEscolha) {
    const motivo = document.createElement("div");
    motivo.className = "event-meta italic";
    motivo.textContent = `"${livro.motivoEscolha}"`;
    info.appendChild(motivo);
  }
  if (livro.sugeridoPorName) {
    const sug = document.createElement("div");
    sug.className = "event-meta";
    sug.textContent = `sugestão de ${nomeCurto(livro.sugeridoPorName)}`;
    info.appendChild(sug);
  }
  row.appendChild(info);
  card.appendChild(row);

  const actions = document.createElement("div");
  actions.className = "status-row";
  card.appendChild(actions);
  card.dataset.actionsSlot = "true";

  card.addEventListener("click", (e) => {
    if (e.target.closest("button")) return;
    abrirDetalhe(livro);
  });

  return { card, actions };
}

function addActionBtn(container, label, onClick, danger) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "status-chip" + (danger ? " danger" : " active");
  btn.textContent = label;
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    onClick();
  });
  container.appendChild(btn);
  return btn;
}

async function definirComoAtual(livro) {
  const me = getCurrentUser();
  const lendoAgora = livros.find(
    (l) => l.status === "lendo" && l.leitorAtualUid === me.uid && l.id !== livro.id
  );
  if (lendoAgora) {
    const continuar = confirm(
      `Você já está lendo "${lendoAgora.titulo}". Pausar esse livro (volta pra Planejados) e começar este agora?`
    );
    if (!continuar) return;
    await atualizarLivro(lendoAgora.id, { status: "planejado", leitorAtualUid: null });
  }
  const hoje = hojeLocal();
  const leituras = { ...(livro.leituras || {}) };
  leituras[me.uid] = { ...(leituras[me.uid] || {}), dataInicio: hoje, name: me.name };

  await atualizarLivro(livro.id, { status: "lendo", leitorAtualUid: me.uid, leituras });
  await updateConfig({ livroAtualPorUid: { [me.uid]: livro.id } });
  await registrarAtividade({ tipo: "troca", uid: me.uid, name: me.name, livroId: livro.id, livroTitulo: livro.titulo });

  const jaEnviei = livro.cartas?.[me.uid]?.enviada;
  if (!jaEnviei) {
    livroParaCarta = livro;
    cartaLivroTitulo.textContent = livro.titulo;
    cartaTexto.value = "";
    cartaModal.classList.remove("hidden");
  }
}

async function desistir(livro) {
  if (!confirm(`Tem certeza que quer desistir de "${livro.titulo}"?`)) return;
  await atualizarLivro(livro.id, { status: "abandonado", leitorAtualUid: null });
  const eu = getCurrentUser();
  if (eu) await updateConfig({ livroAtualPorUid: { [eu.uid]: null } });
  fecharDetalhe();
}

async function recomecar(livro) {
  await atualizarLivro(livro.id, { status: "planejado" });
  fecharDetalhe();
}

const hojeIso = () => hojeLocal();

function capitulosFeitos(capitulos, uid) {
  return capitulos.filter((c) => {
    const e = c.entradas?.[uid];
    return e && (e.teoriaEnviada || e.impressao || e.frase || (e.emocoes && e.emocoes.length));
  }).length;
}

function ritmoDoLivro(livro, concluidos) {
  const uid = livro.leitorAtualUid;
  return ritmoDeLeitura({
    concluidos,
    total: livro.totalCapitulos,
    dataInicio: livro.leituras?.[uid]?.dataInicio,
    hoje: hojeIso(),
  });
}

function progressoCapitulos(livro, container) {
  if (!livro.totalCapitulos || !livro.leitorAtualUid) return;
  const box = document.createElement("div");
  box.className = "reveal-box";
  box.textContent = "Carregando progresso...";
  container.appendChild(box);

  const unsub = listenCapitulos(livro.id, (capitulos) => {
    const uid = livro.leitorAtualUid;
    const concluidos = capitulosFeitos(capitulos, uid);
    const pct = Math.round((concluidos / livro.totalCapitulos) * 100);
    box.innerHTML = "";
    const label = document.createElement("div");
    label.className = "event-meta";
    label.textContent = `Progresso de leitura: ${concluidos} de ${livro.totalCapitulos} capítulos (${pct}%)`;
    box.appendChild(label);
    const outer = document.createElement("div");
    outer.className = "progress-outer";
    const inner = document.createElement("div");
    inner.className = "progress-inner";
    inner.style.width = `${pct}%`;
    outer.appendChild(inner);
    box.appendChild(outer);
    const frase = frasePrevisao(ritmoDoLivro(livro, concluidos));
    if (frase) box.appendChild(Object.assign(document.createElement("div"), { className: "event-meta ritmo-frase", textContent: frase }));
  });
  container._unsub = container._unsub || [];
  container._unsub.push(unsub);
}

// ── Placar: o livro de cada uma, lado a lado ───────────────────────────────
const placarEl = document.getElementById("placarLeitura");
let usuarios = [];
let capsPorLivro = {};
let placarUnsubs = {};

function atualizarPlacar() {
  if (!placarEl) return;
  const doUsuario = (uid) => livros.find((l) => l.status === "lendo" && l.leitorAtualUid === uid);
  const alvos = usuarios.map((u) => doUsuario(u.uid)).filter((l) => l && l.totalCapitulos);
  const ids = new Set(alvos.map((l) => l.id));
  Object.keys(placarUnsubs).forEach((id) => { if (!ids.has(id)) { placarUnsubs[id](); delete placarUnsubs[id]; delete capsPorLivro[id]; } });
  alvos.forEach((l) => {
    if (placarUnsubs[l.id]) return;
    placarUnsubs[l.id] = listenCapitulos(l.id, (caps) => {
      capsPorLivro[l.id] = capitulosFeitos(caps, l.leitorAtualUid);
      desenharPlacar();
    });
  });
  desenharPlacar();
}

function livroDoDestaque() {
  const me = getCurrentUser();
  return livros.find((l) => l.status === "lendo" && l.leitorAtualUid === me?.uid) || livros.find((l) => l.status === "lendo");
}

function desenharPlacar() {
  placarEl.innerHTML = "";
  const cartao = placarEl.closest(".panel-card");
  if (usuarios.length === 0) { if (cartao) cartao.hidden = true; return; }
  const destaque = livroDoDestaque();
  usuarios.forEach((u) => {
    const livro = livros.find((l) => l.status === "lendo" && l.leitorAtualUid === u.uid);
    // o livro que já aparece em destaque no topo não se repete aqui
    if (livro && destaque && livro.id === destaque.id) return;
    const linha = document.createElement("div");
    linha.className = "placar-linha";
    const nome = document.createElement("div");
    nome.className = "event-title";
    nome.style.color = corPessoa(u.uid);
    nome.textContent = nomeCurto(u.name);
    linha.appendChild(nome);
    if (!livro) {
      linha.appendChild(Object.assign(document.createElement("div"), { className: "event-meta", textContent: "Sem livro em andamento." }));
    } else {
      const feitos = capsPorLivro[livro.id] ?? 0;
      const total = livro.totalCapitulos || 0;
      linha.appendChild(Object.assign(document.createElement("div"), { className: "event-meta", textContent: total ? `${livro.titulo} · ${feitos} de ${total} capítulos` : `${livro.titulo} (sem nº de capítulos)` }));
      if (total) {
        const outer = document.createElement("div");
        outer.className = "progress-outer";
        const inner = document.createElement("div");
        inner.className = "progress-inner";
        inner.style.width = `${Math.min(100, Math.round((feitos / total) * 100))}%`;
        outer.appendChild(inner);
        linha.appendChild(outer);
        const frase = frasePrevisao(ritmoDeLeitura({ concluidos: feitos, total, dataInicio: livro.leituras?.[u.uid]?.dataInicio, hoje: hojeIso() }));
        if (frase) linha.appendChild(Object.assign(document.createElement("div"), { className: "event-meta ritmo-frase", textContent: frase }));
      }
    }
    placarEl.appendChild(linha);
  });
  if (cartao) cartao.hidden = placarEl.children.length === 0;
  desenharHero();
}

// ── Destaque: o livro que estou lendo agora, grande, como no Início da estante ──
const heroEl = document.getElementById("bibliotecaHero");
function irParaAba(tab) { document.querySelector(`.sub-tabs .tab-btn[data-tab="${tab}"]`)?.click(); }

function desenharHero() {
  if (!heroEl) return;
  const me = getCurrentUser();
  const livro = livros.find((l) => l.status === "lendo" && l.leitorAtualUid === me?.uid)
    || livros.find((l) => l.status === "lendo");
  heroEl.innerHTML = "";
  if (!livro) {
    heroEl.className = "hero-livro hero-vazio";
    heroEl.appendChild(Object.assign(document.createElement("p"), { className: "empty-hint", textContent: "Nenhum livro em leitura. Escolha um dos planejados abaixo, ou gire a roleta." }));
    return;
  }
  heroEl.className = "hero-livro";
  const minha = livro.leitorAtualUid === me?.uid;
  const feitos = capsPorLivro[livro.id] ?? 0;
  const total = livro.totalCapitulos || 0;

  const capa = document.createElement("div");
  capa.className = "hero-capa";
  if (livro.capaUrl) {
    const img = document.createElement("img");
    img.src = livro.capaUrl; img.alt = `Capa de ${livro.titulo}`; img.loading = "lazy";
    capa.appendChild(img);
  } else {
    capa.classList.add("sem-capa");
    capa.appendChild(Object.assign(document.createElement("span"), { textContent: livro.titulo }));
  }
  heroEl.appendChild(capa);

  const texto = document.createElement("div");
  texto.className = "hero-texto";
  const nomeLeitor = nomeCurto(livro.leituras?.[livro.leitorAtualUid]?.name);
  texto.appendChild(Object.assign(document.createElement("div"), { className: "hero-olho", textContent: minha ? "Lendo agora" : `${nomeLeitor || "Ela"} está lendo` }));
  texto.appendChild(Object.assign(document.createElement("h2"), { className: "hero-titulo", textContent: livro.titulo }));
  if (livro.autor) texto.appendChild(Object.assign(document.createElement("div"), { className: "event-meta", textContent: livro.autor }));
  if (total) {
    texto.appendChild(Object.assign(document.createElement("div"), { className: "event-meta", textContent: `${feitos} de ${total} capítulos` }));
    const outer = document.createElement("div"); outer.className = "progress-outer";
    const inner = document.createElement("div"); inner.className = "progress-inner";
    inner.style.width = `${Math.min(100, Math.round((feitos / total) * 100))}%`;
    outer.appendChild(inner); texto.appendChild(outer);
    const frase = frasePrevisao(ritmoDeLeitura({ concluidos: feitos, total, dataInicio: livro.leituras?.[livro.leitorAtualUid]?.dataInicio, hoje: hojeIso() }));
    if (frase) texto.appendChild(Object.assign(document.createElement("div"), { className: "event-meta ritmo-frase", textContent: frase }));
  }
  if (minha) {
    const acoes = document.createElement("div");
    acoes.className = "hero-acoes";
    const diario = Object.assign(document.createElement("button"), { type: "button", className: "primary-btn", textContent: "Escrever no nosso diário" });
    diario.addEventListener("click", () => irParaAba("diario"));
    acoes.append(diario);
    texto.appendChild(acoes);
  }
  heroEl.appendChild(texto);
}

function renderSection(containerId, lista, buildActions) {
  const container = document.getElementById(containerId);
  if (container._unsub) {
    container._unsub.forEach((u) => u());
    container._unsub = [];
  }
  container.innerHTML = "";
  if (lista.length === 0) {
    container.innerHTML = '<p class="empty-hint">Nada por aqui.</p>';
    return;
  }
  lista.forEach((livro) => {
    const { card, actions } = bookMiniCard(livro);
    buildActions(livro, actions, card);
    container.appendChild(card);
  });
}

function render() {
  const me = getCurrentUser();
  const filtrados = filtrar(livros);
  atualizarPlacar();
  desenharHero();

  const lendo = filtrados.filter((l) => l.status === "lendo");
  const trocar = filtrados.filter((l) => l.status === "trocar");
  const planejados = filtrados.filter((l) => l.status === "planejado");
  const concluidos = filtrados.filter((l) => l.status === "concluido");
  const abandonados = filtrados.filter((l) => l.status === "abandonado");

  // contagens nas abas das listas e card "Lendo agora" só quando há algo
  const contar = { nLendo: lendo, nPlanejados: planejados, nTrocar: trocar, nConcluidos: concluidos, nAbandonados: abandonados };
  Object.entries(contar).forEach(([id, l]) => { const el = document.getElementById(id); if (el) el.textContent = l.length ? `(${l.length})` : ""; });
  document.getElementById("cardLendo")?.classList.toggle("hidden", lendo.length === 0);

  renderSection("booksLendo", lendo, (livro, actions, card) => {
    if (livro.leitorAtualUid) {
      const tag = document.createElement("span");
      tag.className = "event-type-tag";
      tag.style.color = "var(--accent)";
      tag.style.background = "var(--accent-light)";
      tag.textContent = `${nomeCurto(livro.leituras?.[livro.leitorAtualUid]?.name)} está lendo`;
      card.insertBefore(tag, card.firstChild);
    }
    addActionBtn(actions, "Desistir", () => desistir(livro), true);
    progressoCapitulos(livro, card);
  });

  renderSection("booksTrocar", trocar, (livro, actions) => {
    const jaLi = jaLeu(livro, me.uid);
    if (jaLi) {
      const info = document.createElement("p");
      info.className = "empty-hint";
      info.textContent = "Você já leu este — esperando a outra pessoa.";
      actions.appendChild(info);
    } else {
      addActionBtn(actions, "Agora é sua vez de ler", () => definirComoAtual(livro));
    }
  });

  renderSection("booksPlanejados", planejados, (livro, actions) => {
    addActionBtn(actions, "Começar a ler", () => definirComoAtual(livro));
  });

  renderSection("booksConcluidos", concluidos, (livro, actions, card) => {
    const notas = document.createElement("div");
    notas.className = "event-meta";
    notas.textContent = Object.values(livro.leituras || {})
      .filter((l) => l.nota != null)
      .map((l) => `${nomeCurto(l.name)}: ${l.nota}/10`)
      .join(" · ");
    card.appendChild(notas);
  });

  renderSection("booksAbandonados", abandonados, (livro, actions) => {
    addActionBtn(actions, "Recomeçar depois", () => recomecar(livro));
  });
}

function rodarRoleta() {
  const me = getCurrentUser();
  const planejados = livros.filter((l) => l.status === "planejado");
  if (planejados.length === 0) {
    showToast("Adicione livros em Planejados pra poder sortear!");
    return;
  }
  rouletteBtn.disabled = true;
  rouletteBtn.classList.add("spinning");
  girarRoleta({
    itens: planejados,
    container: rouletteResult,
    obterTitulo: (l) => l.titulo,
    obterCapa: (l) => l.capaUrl,
    aoParar: (sorteado) => {
      rouletteBtn.disabled = false;
      rouletteBtn.classList.remove("spinning");
      const actions = document.createElement("div");
      actions.className = "status-row";
      addActionBtn(actions, "Começar a ler este livro", () => definirComoAtual(sorteado));
      addActionBtn(actions, "Ver detalhes", () => abrirDetalhe(sorteado));
      actions.style.justifyContent = "center";
      rouletteResult.appendChild(actions);
    },
  });
}

// ── Modal: adicionar/editar livro ────────────────────────────────────────
function abrirFormLivro(livro) {
  bookFormTitle.textContent = livro ? "Editar livro" : "Novo livro";
  document.getElementById("bookId").value = livro ? livro.id : "";
  document.getElementById("bookTitle").value = livro ? livro.titulo : "";
  document.getElementById("bookAuthor").value = livro ? livro.autor || "" : "";
  document.getElementById("bookCapaUrl").value = livro ? livro.capaUrl || "" : "";
  document.getElementById("bookGenero").value = livro ? livro.genero || "" : "";
  document.getElementById("bookTotalCapitulos").value = livro ? livro.totalCapitulos || "" : "";
  document.getElementById("bookSinopse").value = livro ? livro.sinopse || "" : "";
  document.getElementById("bookMotivo").value = livro ? livro.motivoEscolha || "" : "";
  deleteBookBtn.classList.toggle("hidden", !livro);
  bookOnlineResults.innerHTML = "";
  bookOnlineSearch.value = "";
  bookFormModal.classList.remove("hidden");
}
function fecharFormLivro() {
  bookFormModal.classList.add("hidden");
  bookForm.reset();
}

openBookFormBtn.addEventListener("click", () => abrirFormLivro(null));
closeBookForm.addEventListener("click", fecharFormLivro);
bookFormModal.addEventListener("click", (e) => e.target === bookFormModal && fecharFormLivro());

bookForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const me = getCurrentUser();
  const id = document.getElementById("bookId").value;
  const dados = {
    titulo: document.getElementById("bookTitle").value.trim(),
    autor: document.getElementById("bookAuthor").value.trim(),
    capaUrl: document.getElementById("bookCapaUrl").value.trim(),
    genero: document.getElementById("bookGenero").value.trim(),
    totalCapitulos: Number(document.getElementById("bookTotalCapitulos").value) || null,
    sinopse: document.getElementById("bookSinopse").value.trim(),
    motivoEscolha: document.getElementById("bookMotivo").value.trim(),
  };
  if (!dados.titulo) return;
  try {
    if (id) {
      await atualizarLivro(id, dados);
    } else {
      await salvarLivro({
        ...dados,
        status: "planejado",
        sugeridoPorUid: me.uid,
        sugeridoPorName: me.name,
        createdAt: Date.now(),
      });
    }
    fecharFormLivro();
  } catch {
    showToast("Não foi possível salvar o livro.");
  }
});

deleteBookBtn.addEventListener("click", async () => {
  const id = document.getElementById("bookId").value;
  if (!id || !confirm("Tem certeza que deseja excluir este livro?")) return;
  await excluirLivro(id);
  fecharFormLivro();
});

// ── Busca online (Google Books + Open Library, combinadas) ──────────────
async function buscarGoogleBooks(busca) {
  const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(busca)}&maxResults=8`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("google books");
  const data = await res.json();
  return (data.items || []).map((item) => {
    const info = item.volumeInfo || {};
    return {
      id: `gb-${item.id}`,
      titulo: info.title || "",
      autor: (info.authors || []).join(", "),
      capaUrl: (info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail || "").replace("http://", "https://"),
      sinopse: info.description || "",
      genero: (info.categories || [])[0] || "",
    };
  });
}

async function buscarOpenLibrary(busca) {
  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(busca)}&limit=8`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("open library");
  const data = await res.json();
  return (data.docs || []).map((d) => ({
    id: `ol-${d.key}`,
    titulo: d.title || "",
    autor: (d.author_name || []).join(", "),
    capaUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : "",
    sinopse: "",
    genero: (d.subject || [])[0] || "",
  }));
}

// Normaliza "título + autor" pra detectar a mesma edição vinda das duas
// fontes (cada API tem seu próprio id, não dá pra comparar isso).
function chaveDuplicata(item) {
  return `${item.titulo}|${item.autor}`.toLowerCase().replace(/[^a-z0-9|]/g, "");
}

async function buscarLivrosOnline(busca) {
  const [google, openLibrary] = await Promise.allSettled([buscarGoogleBooks(busca), buscarOpenLibrary(busca)]);
  const combinados = [
    ...(google.status === "fulfilled" ? google.value : []),
    ...(openLibrary.status === "fulfilled" ? openLibrary.value : []),
  ].filter((item) => item.titulo);

  if (google.status === "rejected" && openLibrary.status === "rejected") {
    throw new Error("busca de livros indisponível");
  }

  // Junta duplicatas (mesmo livro nas duas fontes), preferindo a versão que
  // já vem com capa.
  const porChave = new Map();
  for (const item of combinados) {
    const chave = chaveDuplicata(item);
    const atual = porChave.get(chave);
    if (!atual || (!atual.capaUrl && item.capaUrl)) {
      porChave.set(chave, item);
    }
  }
  return [...porChave.values()].slice(0, 10);
}

async function executarBuscaOnline() {
  const termo = bookOnlineSearch.value.trim();
  if (!termo) {
    bookOnlineResults.innerHTML = "";
    return;
  }
  bookOnlineResults.innerHTML = '<p class="empty-hint">Buscando...</p>';
  let resultados = [];
  try {
    resultados = await buscarLivrosOnline(termo);
  } catch {
    bookOnlineResults.innerHTML = '<p class="empty-hint">Não consegui buscar agora. Preencha manualmente.</p>';
    return;
  }
  bookOnlineResults.innerHTML = "";
  if (resultados.length === 0) {
    bookOnlineResults.innerHTML = '<p class="empty-hint">Nenhum resultado.</p>';
    return;
  }
  resultados.forEach((item) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "book-search-result";
    row.innerHTML = "";
    if (item.capaUrl) {
      const img = document.createElement("img");
      img.src = item.capaUrl;
      row.appendChild(img);
    }
    const info = document.createElement("div");
    const t = document.createElement("div");
    t.className = "event-title";
    t.textContent = item.titulo || "Sem título";
    const a = document.createElement("div");
    a.className = "event-meta";
    a.textContent = item.autor || "Autor desconhecido";
    info.appendChild(t);
    info.appendChild(a);
    row.appendChild(info);
    row.addEventListener("click", () => {
      document.getElementById("bookTitle").value = item.titulo;
      document.getElementById("bookAuthor").value = item.autor;
      document.getElementById("bookCapaUrl").value = item.capaUrl;
      document.getElementById("bookSinopse").value = item.sinopse;
      document.getElementById("bookGenero").value = item.genero;
      bookOnlineResults.innerHTML = "";
      bookOnlineSearch.value = "";
    });
    bookOnlineResults.appendChild(row);
  });
}

let buscaOnlineTimer = null;
bookOnlineSearch.addEventListener("input", () => {
  clearTimeout(buscaOnlineTimer);
  if (bookOnlineSearch.value.trim().length < 3) {
    bookOnlineResults.innerHTML = "";
    return;
  }
  buscaOnlineTimer = setTimeout(executarBuscaOnline, 450);
});
bookOnlineSearchBtn.addEventListener("click", executarBuscaOnline);

// ── Modal: detalhes ──────────────────────────────────────────────────────
function abrirDetalhe(livro) {
  const me = getCurrentUser();
  bookDetailBody.innerHTML = "";

  if (livro.capaUrl) {
    const img = document.createElement("img");
    img.src = livro.capaUrl;
    img.className = "book-cover-lg";
    bookDetailBody.appendChild(img);
  }
  bookDetailBody.appendChild(Object.assign(document.createElement("h2"), { textContent: livro.titulo }));
  if (livro.autor) {
    bookDetailBody.appendChild(Object.assign(document.createElement("p"), { className: "empty-hint", textContent: livro.autor }));
  }
  if (livro.sinopse) {
    const p = document.createElement("p");
    p.className = "event-meta";
    p.textContent = livro.sinopse;
    bookDetailBody.appendChild(p);
  }
  const tags = document.createElement("div");
  tags.className = "status-row";
  if (livro.genero) {
    const t = document.createElement("span");
    t.className = "event-type-tag";
    t.style.color = "var(--accent)";
    t.style.background = "var(--accent-light)";
    t.textContent = livro.genero;
    tags.appendChild(t);
  }
  if (livro.totalCapitulos) {
    const t = document.createElement("span");
    t.className = "event-type-tag";
    t.style.color = "var(--accent-2)";
    t.style.background = "color-mix(in srgb, var(--accent-2) 16%, white)";
    t.textContent = `${livro.totalCapitulos} capítulos`;
    tags.appendChild(t);
  }
  bookDetailBody.appendChild(tags);

  if (livro.motivoEscolha) {
    const p = document.createElement("p");
    p.className = "event-meta italic";
    p.textContent = `"${livro.motivoEscolha}"`;
    bookDetailBody.appendChild(p);
  }
  if (livro.sugeridoPorName) {
    const p = document.createElement("p");
    p.className = "event-meta";
    p.textContent = `Sugerido por ${nomeCurto(livro.sugeridoPorName)}`;
    bookDetailBody.appendChild(p);
  }

  if (livro.status === "concluido" || livro.status === "trocar") {
    const box = document.createElement("div");
    box.className = "reveal-box";
    Object.values(livro.leituras || {}).forEach((l) => {
      if (l.nota == null) return;
      const p = document.createElement("p");
      p.textContent = `${nomeCurto(l.name)}: nota ${l.nota}/10${l.dataInicio ? ` · de ${l.dataInicio}` : ""}${l.dataFim ? ` até ${l.dataFim}` : ""}`;
      box.appendChild(p);
    });
    bookDetailBody.appendChild(box);
  }

  const actions = document.createElement("div");
  actions.className = "form-actions column";
  addActionBtn(actions, "Editar informações", () => {
    fecharDetalhe();
    abrirFormLivro(livro);
  });
  if (livro.status === "lendo" && livro.leitorAtualUid === me.uid) {
    addActionBtn(actions, "Desistir deste livro", () => desistir(livro), true);
  }
  addActionBtn(
    actions,
    "Excluir livro",
    async () => {
      if (confirm("Tem certeza que deseja excluir este livro?")) {
        await excluirLivro(livro.id);
        fecharDetalhe();
      }
    },
    true
  );
  bookDetailBody.appendChild(actions);

  bookDetailModal.classList.remove("hidden");
}
function fecharDetalhe() {
  bookDetailModal.classList.add("hidden");
}
closeBookDetail.addEventListener("click", fecharDetalhe);
bookDetailModal.addEventListener("click", (e) => e.target === bookDetailModal && fecharDetalhe());

// ── Modal: carta pro futuro ───────────────────────────────────────────────
selarCartaBtn.addEventListener("click", async () => {
  if (!livroParaCarta || !cartaTexto.value.trim()) return;
  const me = getCurrentUser();
  const cartas = { ...(livroParaCarta.cartas || {}) };
  cartas[me.uid] = { texto: cartaTexto.value.trim(), enviada: true, name: me.name };
  await atualizarLivro(livroParaCarta.id, { cartas });
  await registrarAtividade({ tipo: "carta", uid: me.uid, name: me.name, livroId: livroParaCarta.id, livroTitulo: livroParaCarta.titulo });
  cartaModal.classList.add("hidden");
  livroParaCarta = null;
});
pularCartaBtn.addEventListener("click", () => {
  cartaModal.classList.add("hidden");
  livroParaCarta = null;
});

searchInput.addEventListener("input", render);
rouletteBtn.addEventListener("click", rodarRoleta);

onAuth((user) => {
  if (!user || started) return;
  started = true;
  listenUsuarios((u) => {
    usuarios = u;
    atualizarPlacar();
  });
  listenLivros((lista) => {
    livros = lista;
    render();
  });
});

// ── Listas do clube: uma de cada vez, em abas ───────────────────────────────
document.getElementById("listaChips")?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-lista]");
  if (!btn) return;
  document.querySelectorAll("#listaChips [data-lista]").forEach((c) => c.classList.toggle("active", c === btn));
  document.querySelectorAll(".estante-clube .lista-corpo").forEach((c) => c.classList.toggle("ativa", c.dataset.lista === btn.dataset.lista));
});
