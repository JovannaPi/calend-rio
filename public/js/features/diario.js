import { onAuth, getCurrentUser } from "../core/auth.js";
import {
  listenConfig,
  listenLivros,
  listenCapitulo,
  listenComentarios,
  enviarComentario,
  salvarCapitulo,
  atualizarLivro,
  updateConfig,
  registrarAtividade,
} from "../core/db.js";
import { capituloLembrado, lembrarCapitulo, confetti, el, rascunho, barraEscritaRapida, hojeLocal } from "../core/util.js";

const SUGESTOES_IMPRESSAO = [
  "Adorei esse capítulo",
  "Me emocionei muito",
  "Não esperava essa reviravolta",
  "Preciso comentar isso com você",
  "Um dos melhores até agora",
];

const EMOCOES = ["❤", "😭", "😲", "😡", "🤔", "😂", "😰", "🥰", "😤", "🤯"];

// Se a escrita no Firestore ficar pendurada sem nunca resolver nem falhar
// (conexão travada), isso evita o botão ficar preso em "Salvando..." pra
// sempre sem avisar nada.
function comTimeout(promise, ms = 8000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("tempo esgotado, sem resposta do servidor")), ms)),
  ]);
}

const content = document.getElementById("diarioContent");
let config = {};
let livros = [];
let capNum = 1;
let unsubCap = null;
let started = false;
let livroAtualId = null;

// Livros em que eu já li ou estou lendo (lendo agora, ou que já li e passei para a outra pessoa).
function meusLivros() {
  const me = getCurrentUser();
  return livros.filter((l) => {
    if (l.status === "lendo" && l.leitorAtualUid === me.uid) return true;
    return ["lendo", "trocar", "concluido"].includes(l.status) && !!l.leituras?.[me.uid]?.dataInicio;
  });
}

function livroAtual() {
  const me = getCurrentUser();
  const candidatos = meusLivros();
  const escolhido = localStorage.getItem(`cr_diario_livro_${me.uid}`);
  const id = config.livroAtualPorUid?.[me.uid];
  // Só vale livro que está sendo lido de verdade: o "livro atual" gravado de
  // antes pode apontar para um livro já concluído/largado.
  const apontado = livros.find((l) => l.id === id && l.status === "lendo");
  const lendoMeu = apontado || livros.find((l) => l.status === "lendo" && l.leitorAtualUid === me.uid) || null;
  return candidatos.find((l) => l.id === escolhido) || lendoMeu
    || [...candidatos].sort((a, b) => (b.leituras?.[me.uid]?.dataInicio || "").localeCompare(a.leituras?.[me.uid]?.dataInicio || ""))[0] || null;
}

function seletorDeLivro(livro) {
  const me = getCurrentUser();
  const lista = meusLivros();
  if (lista.length < 2) return null;
  const card = el("div", "panel-card");
  card.appendChild(el("label", null, "Livro"));
  const sel = document.createElement("select");
  sel.id = "diarioLivroSel";
  sel.setAttribute("aria-label", "Livro do diário");
  lista.forEach((l) => {
    const o = document.createElement("option");
    o.value = l.id;
    const quem = l.status === "lendo" && l.leitorAtualUid && l.leitorAtualUid !== me.uid ? " (ela está lendo)" : l.status === "lendo" ? " (lendo)" : "";
    o.textContent = l.titulo + quem;
    if (l.id === livro.id) o.selected = true;
    sel.appendChild(o);
  });
  sel.addEventListener("change", () => {
    localStorage.setItem(`cr_diario_livro_${me.uid}`, sel.value);
    render();
  });
  card.appendChild(sel);
  card.appendChild(el("p", "empty-hint", "Vocês leem o mesmo livro em momentos diferentes: o que a outra escreveu de cada capítulo aparece quando você salva o seu."));
  return card;
}

// Só reconstrói a página inteira quando o livro atual muda (ou na primeira
// vez). Fora isso, atualiza só a carta/nota final — nunca mexe no formulário
// do capítulo, senão apaga o que a pessoa está digitando toda vez que
// qualquer outro dado do app mudar em segundo plano (o livros/config são
// coleções compartilhadas, mudam por qualquer motivo, não só por causa
// deste livro).
function render() {
  const me = getCurrentUser();
  const livro = livroAtual();

  if (!livro) {
    if (unsubCap) { unsubCap(); unsubCap = null; }
    if (unsubDiscussao) { unsubDiscussao(); unsubDiscussao = null; }
    livroAtualId = null;
    content.innerHTML = "";
    content.appendChild(el("p", "empty-hint", "Nenhum livro seu ainda. Comece um na Biblioteca."));
    return;
  }

  // reconstrói se mudou o livro ou a lista de livros do seletor
  const assinatura = livro.id + "|" + meusLivros().map((l) => l.id + l.status).join(",");
  if (assinatura === livroAtualId) {
    atualizarExtras(livro);
    return;
  }

  livroAtualId = assinatura;
  capNum = capituloLembrado(livro.id, me.uid);
  const maxCap = livro.totalCapitulos || 99;
  content.innerHTML = "";

  const seletor = seletorDeLivro(livro);
  if (seletor) content.appendChild(seletor);

  const cartaArea = el("div");
  cartaArea.id = "diarioCartaArea";
  content.appendChild(cartaArea);

  const nav = el("div", "panel-card chapter-nav-row");
  const prevBtn = el("button", "nav-btn", "‹");
  prevBtn.type = "button";
  const nextBtn = el("button", "nav-btn", "›");
  nextBtn.type = "button";
  const center = el("div", "chapter-nav-center");
  const capLabel = el("p", "event-title", `Capítulo ${capNum}`);
  center.appendChild(capLabel);
  center.appendChild(el("p", "empty-hint", livro.titulo));
  prevBtn.addEventListener("click", () => {
    if (capNum > 1) {
      capNum--;
      capLabel.textContent = `Capítulo ${capNum}`;
      lembrarCapitulo(livro.id, me.uid, capNum);
      renderCapitulo(livro);
      atualizarExtras(livro);
    }
  });
  nextBtn.addEventListener("click", () => {
    if (capNum < maxCap) {
      capNum++;
      capLabel.textContent = `Capítulo ${capNum}`;
      lembrarCapitulo(livro.id, me.uid, capNum);
      renderCapitulo(livro);
      atualizarExtras(livro);
    }
  });
  nav.appendChild(prevBtn);
  nav.appendChild(center);
  nav.appendChild(nextBtn);
  content.appendChild(nav);

  const capForm = el("div");
  capForm.id = "diarioCapForm";
  content.appendChild(capForm);

  const duasArea = el("div");
  duasArea.id = "diarioDuas";
  content.appendChild(duasArea);

  const notasArea = el("div");
  notasArea.id = "diarioNotasArea";
  content.appendChild(notasArea);

  atualizarExtras(livro);
  renderCapitulo(livro);
}

function atualizarExtras(livro) {
  const me = getCurrentUser();
  const cartaArea = document.getElementById("diarioCartaArea");
  const notasArea = document.getElementById("diarioNotasArea");
  if (!cartaArea || !notasArea) return;

  const cartaMinha = livro.cartas?.[me.uid];
  cartaArea.innerHTML = "";
  if (!cartaMinha?.enviada) {
    cartaArea.appendChild(cartaFormulario(livro));
  } else {
    cartaArea.appendChild(cartaStatus(livro));
  }

  notasArea.innerHTML = "";
  if (livro.totalCapitulos && capNum >= livro.totalCapitulos) {
    notasArea.appendChild(notasFinais(livro));
  } else if (!livro.totalCapitulos) {
    // Sem o nº de capítulos não dá para saber qual é o último: deixa terminar quando quiser.
    const card = el("div", "panel-card");
    card.appendChild(el("p", "empty-hint", "Este livro não tem o número de capítulos cadastrado. Quando terminar de ler, é só avisar aqui."));
    const abrir = el("button", "status-chip", "Terminei este livro");
    abrir.type = "button";
    abrir.addEventListener("click", () => {
      card.innerHTML = "";
      card.appendChild(notasFinais(livro));
    });
    card.appendChild(abrir);
    notasArea.appendChild(card);
  }
}

const SUGESTOES_TEORIA = [
  "Eu acho que...",
  "A reviravolta vai ser...",
  "Aposto que o culpado é...",
  "Isso vai terminar em tragédia",
  "Tenho certeza que vai dar tudo certo",
];

const temConteudo = (e) => !!e && !!((e.impressao || "").trim() || (e.frase || "").trim() || (e.teoria || "").trim() || e.emocoes?.length || e.teoriaEnviada);
let formDe = null; // "livro:capítulo" do formulário já montado (para não apagar o que está sendo digitado)
let unsubDiscussao = null;
let discussaoDe = null;

function renderCapitulo(livro) {
  const me = getCurrentUser();
  const capForm = document.getElementById("diarioCapForm");
  const duas = document.getElementById("diarioDuas");
  if (!capForm || !duas) return;
  capForm.innerHTML = "";
  duas.innerHTML = "";
  formDe = null;
  discussaoDe = null;
  if (unsubCap) unsubCap();
  if (unsubDiscussao) { unsubDiscussao(); unsubDiscussao = null; }

  // O formulário é montado uma vez por capítulo; a parte "Das duas" se atualiza ao vivo.
  // Ignora a confirmação instantânea (hasPendingWrites) da própria escrita para o botão
  // não ser trocado sem feedback.
  unsubCap = listenCapitulo(livro.id, capNum, (cap, pendente) => {
    if (pendente) return;
    const chave = `${livro.id}:${capNum}`;
    if (formDe !== chave) {
      formDe = chave;
      montarFormulario(livro, cap.entradas?.[me.uid] || {}, capForm);
    }
    atualizarDuas(livro, cap.entradas || {}, duas);
  });
}

function montarFormulario(livro, minha, capForm) {
  const me = getCurrentUser();
  capForm.innerHTML = "";
  const rascunhoImpressao = rascunho(`diario_${livro.id}_${capNum}_impressao_${me.uid}`);
  const rascunhoFrase = rascunho(`diario_${livro.id}_${capNum}_frase_${me.uid}`);
  const rascunhoTeoria = rascunho(`diario_${livro.id}_${capNum}_teoria_${me.uid}`);

  const intro = el("p", "empty-hint", "Escreva o seu lado deste capítulo. Quando você salvar, o que ela escreveu sobre a mesma parte aparece logo abaixo (e o seu aparece para ela quando ela salvar o dela).");
  capForm.appendChild(intro);

  const impressaoCard = el("div", "panel-card");
  impressaoCard.appendChild(el("label", null, "Impressão geral"));
  const impressaoInput = document.createElement("textarea");
  impressaoInput.rows = 4;
  impressaoInput.placeholder = "O que você achou deste capítulo?";
  impressaoInput.value = rascunhoImpressao.get() || minha.impressao || "";
  impressaoInput.addEventListener("input", () => rascunhoImpressao.set(impressaoInput.value));
  impressaoCard.appendChild(barraEscritaRapida(impressaoInput, SUGESTOES_IMPRESSAO));
  impressaoCard.appendChild(impressaoInput);
  capForm.appendChild(impressaoCard);

  const emocoesCard = el("div", "panel-card");
  emocoesCard.appendChild(el("label", null, "Como você se sentiu?"));
  const emocoesRow = el("div", "emoji-row");
  let emocoesSelecionadas = [...(minha.emocoes || [])];
  EMOCOES.forEach((emo) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "emoji-btn" + (emocoesSelecionadas.includes(emo) ? " active" : "");
    btn.textContent = emo;
    btn.addEventListener("click", () => {
      if (emocoesSelecionadas.includes(emo)) {
        emocoesSelecionadas = emocoesSelecionadas.filter((e) => e !== emo);
        btn.classList.remove("active");
      } else {
        emocoesSelecionadas.push(emo);
        btn.classList.add("active");
      }
    });
    emocoesRow.appendChild(btn);
  });
  emocoesCard.appendChild(emocoesRow);
  capForm.appendChild(emocoesCard);

  const fraseCard = el("div", "panel-card");
  fraseCard.appendChild(el("label", null, "Frase favorita"));
  const fraseInput = document.createElement("textarea");
  fraseInput.rows = 2;
  fraseInput.placeholder = "A frase que mais te marcou neste capítulo...";
  fraseInput.value = rascunhoFrase.get() || minha.frase || "";
  fraseInput.addEventListener("input", () => rascunhoFrase.set(fraseInput.value));
  fraseCard.appendChild(fraseInput);
  capForm.appendChild(fraseCard);

  const teoriaCard = el("div", "panel-card");
  teoriaCard.appendChild(el("label", null, "Palpite (opcional)"));
  const teoriaInput = document.createElement("textarea");
  teoriaInput.rows = 3;
  teoriaInput.placeholder = "O que você acha que vai acontecer? Quem é o culpado? Qual a reviravolta?";
  teoriaInput.value = rascunhoTeoria.get() || minha.teoria || "";
  teoriaInput.addEventListener("input", () => rascunhoTeoria.set(teoriaInput.value));
  teoriaCard.appendChild(barraEscritaRapida(teoriaInput, SUGESTOES_TEORIA));
  teoriaCard.appendChild(teoriaInput);
  capForm.appendChild(teoriaCard);

  const saveBtn = el("button", "primary-btn full-width", "Salvar no nosso diário");
  saveBtn.type = "button";
  saveBtn.addEventListener("click", async () => {
    const dados = {
      impressao: impressaoInput.value,
      emocoes: emocoesSelecionadas,
      frase: fraseInput.value,
      teoria: teoriaInput.value.trim(),
      name: me.name,
    };
    if (!temConteudo(dados)) { alert("Escreva alguma coisa antes de salvar."); return; }
    dados.teoriaEnviada = true;
    saveBtn.textContent = "Salvando...";
    saveBtn.disabled = true;
    try {
      await comTimeout(salvarCapitulo(livro.id, capNum, { entradas: { [me.uid]: dados } }));
      await registrarAtividade({ tipo: "diario", uid: me.uid, name: me.name, livroId: livro.id, livroTitulo: livro.titulo, capitulo: capNum });
      rascunhoImpressao.clear();
      rascunhoFrase.clear();
      rascunhoTeoria.clear();
      saveBtn.textContent = "✓ Salvo!";
      setTimeout(() => (saveBtn.textContent = "Salvar no nosso diário"), 1800);
    } catch (err) {
      console.error("Falha ao salvar diário:", err);
      alert(
        "Não consegui salvar (" + (err?.code || err?.message || "erro desconhecido") + "). Se isso continuar acontecendo, pode ser que as regras do Firestore ainda não foram publicadas no console do Firebase."
      );
      saveBtn.textContent = "Salvar no nosso diário";
    } finally {
      saveBtn.disabled = false;
    }
  });
  capForm.appendChild(saveBtn);
}

// "Das duas": só mostra o que ela escreveu depois que EU salvei a minha parte do mesmo capítulo.
function atualizarDuas(livro, entradas, duas) {
  const me = getCurrentUser();
  const minha = entradas[me.uid];
  const euEscrevi = temConteudo(minha);
  const outras = Object.entries(entradas).filter(([uid, e]) => uid !== me.uid && temConteudo(e));

  let topo = duas.querySelector(".duas-topo");
  if (!topo) {
    topo = el("div", "duas-topo");
    duas.appendChild(topo);
  }
  topo.innerHTML = "";
  topo.appendChild(el("h2", null, `Das duas · capítulo ${capNum}`));

  if (!euEscrevi) {
    const box = el("div", "reveal-box");
    box.appendChild(el("p", null, outras.length
      ? `🔒 ${outras.map(([, e]) => (e.name || "Ela").split(" ")[0]).join(" e ")} já escreveu sobre este capítulo. Salve a sua parte para ler.`
      : "Ninguém escreveu sobre este capítulo ainda. Escreva a sua parte acima."));
    topo.appendChild(box);
    if (unsubDiscussao) { unsubDiscussao(); unsubDiscussao = null; }
    discussaoDe = null;
    duas.querySelector(".duas-discussao")?.remove();
    return;
  }

  const lista = [[me.uid, minha, true], ...outras.map(([uid, e]) => [uid, e, false])];
  if (!outras.length) topo.appendChild(el("p", "empty-hint", "Sua parte está salva. Quando ela escrever a dela, aparece aqui."));
  lista.forEach(([uid, e, minhaEntrada]) => {
    const card = el("div", "panel-card duas-card");
    card.appendChild(el("p", "event-title", minhaEntrada ? "Você" : e.name || "Ela"));
    if (e.emocoes?.length) card.appendChild(el("p", null, e.emocoes.join(" ")));
    if ((e.impressao || "").trim()) card.appendChild(el("p", null, e.impressao));
    if ((e.frase || "").trim()) card.appendChild(el("p", "duas-frase", `“${e.frase.trim()}”`));
    if ((e.teoria || "").trim()) card.appendChild(el("p", "event-meta", `Palpite: ${e.teoria}`));
    topo.appendChild(card);
  });

  if (outras.length && discussaoDe !== `${livro.id}:${capNum}`) {
    duas.querySelector(".duas-discussao")?.remove();
    discussaoDe = `${livro.id}:${capNum}`;
    const area = el("div", "duas-discussao");
    duas.appendChild(area);
    renderDiscussao(livro, area);
  }
}

function renderDiscussao(livro, container) {
  const me = getCurrentUser();
  const box = el("div", "panel-card");
  box.appendChild(el("h2", null, "Conversa"));
  const messagesEl = el("div", "chat-messages small");
  box.appendChild(messagesEl);
  const form = document.createElement("form");
  form.className = "chat-form";
  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = "Comentar...";
  input.required = true;
  const btn = el("button", "primary-btn", "Enviar");
  btn.type = "submit";
  form.appendChild(input);
  form.appendChild(btn);
  box.appendChild(form);
  container.appendChild(box);

  const capDaConversa = capNum;
  if (unsubDiscussao) unsubDiscussao();
  unsubDiscussao = listenComentarios(livro.id, capDaConversa, (comentarios) => {
    messagesEl.innerHTML = "";
    comentarios.forEach((c) => {
      const bubble = el("div", "chat-bubble" + (c.uid === me.uid ? " mine" : ""));
      bubble.appendChild(el("div", "chat-author", c.name || "Alguém"));
      bubble.appendChild(el("div", null, c.text));
      messagesEl.appendChild(bubble);
    });
    messagesEl.scrollTop = messagesEl.scrollHeight;
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    await enviarComentario(livro.id, capDaConversa, { text, uid: me.uid, name: me.name });
  });
}

function cartaFormulario(livro) {
  const me = getCurrentUser();
  const card = el("div", "panel-card");
  card.appendChild(el("h2", null, "Carta para o futuro"));
  card.appendChild(el("p", "empty-hint", "O que você espera deste livro? Fica selada até vocês duas terminarem."));
  const textarea = document.createElement("textarea");
  textarea.rows = 2;
  textarea.placeholder = "O que você espera deste livro?";
  textarea.value = livro.cartas?.[me.uid]?.texto || "";
  card.appendChild(textarea);
  const btn = el("button", "primary-btn full-width", "Selar carta");
  btn.type = "button";
  btn.addEventListener("click", async () => {
    if (!textarea.value.trim()) return;
    btn.disabled = true;
    try {
      const cartas = { ...(livro.cartas || {}) };
      cartas[me.uid] = { texto: textarea.value.trim(), enviada: true, name: me.name };
      await atualizarLivro(livro.id, { cartas });
      await registrarAtividade({ tipo: "carta", uid: me.uid, name: me.name, livroId: livro.id, livroTitulo: livro.titulo });
    } catch (err) {
      console.error("Falha ao selar carta:", err);
      alert("Não consegui salvar a carta (" + (err?.code || err?.message || "erro desconhecido") + ").");
      btn.disabled = false;
    }
  });
  card.appendChild(btn);
  return card;
}

function cartaStatus(livro) {
  const me = getCurrentUser();
  const cartas = livro.cartas || {};
  const outras = Object.entries(cartas).filter(([uid]) => uid !== me.uid);
  const todasEnviadas = Object.values(cartas).filter((c) => c.enviada).length >= 2;
  const card = el("div", "panel-card");

  if (livro.status === "concluido" && todasEnviadas) {
    card.appendChild(el("h2", null, "Cartas escritas antes de começar"));
    Object.values(cartas).forEach((c) => {
      const box = el("div", "reveal-box");
      box.appendChild(el("p", "event-meta", c.name || "Alguém"));
      box.appendChild(el("p", null, `"${c.texto}"`));
      card.appendChild(box);
    });
  } else {
    const outraEnviou = outras.some(([, c]) => c.enviada);
    card.classList.add("carta-selada");
    const linha = el("div", "carta-linha");
    const icone = el("div", "carta-icone");
    icone.innerHTML =
      '<svg viewBox="0 0 48 40" aria-hidden="true"><rect x="2" y="6" width="44" height="30" rx="5" fill="#fffaf0" stroke="#c9b48a" stroke-width="2"/><path d="M3 9l21 15L45 9" fill="none" stroke="#c9b48a" stroke-width="2" stroke-linejoin="round"/><circle cx="24" cy="24" r="7.5" fill="#c0504d"/><path d="M24 28.5s-4.2-2.7-4.2-5.600a2.300 2.300 0 0 1 4.200-1.300 2.300 2.300 0 0 1 4.200 1.300c0 2.900-4.200 5.600-4.200 5.600z" fill="#fffaf0"/></svg>';
    linha.appendChild(icone);
    const textos = el("div", "carta-textos");
    textos.appendChild(el("strong", "carta-titulo", "Sua carta está selada"));
    textos.appendChild(
      el("span", "carta-sub", outraEnviou ? "Vai revelar quando o livro for concluído." : "Esperando a outra pessoa escrever a dela.")
    );
    linha.appendChild(textos);
    card.appendChild(linha);
    // Só você pode reler (e reescrever) a sua carta; a outra pessoa só vê quando o livro for concluído.
    const minha = cartas[me.uid];
    if (minha?.texto) {
      const ver = el("button", "carta-ver", "Ver minha carta");
      ver.type = "button";
      ver.setAttribute("aria-expanded", "false");
      const caixa = el("div", "reveal-box carta-aberta hidden");
      caixa.appendChild(el("p", "event-meta", `Você escreveu${minha.name ? ` (${minha.name})` : ""}:`));
      caixa.appendChild(el("p", null, `"${minha.texto}"`));
      const reescrever = el("button", "status-chip", "Reescrever");
      reescrever.type = "button";
      reescrever.addEventListener("click", () => card.replaceWith(cartaFormulario(livro)));
      caixa.appendChild(reescrever);
      ver.addEventListener("click", () => {
        const aberta = caixa.classList.toggle("hidden") === false;
        ver.textContent = aberta ? "Esconder" : "Ver minha carta";
        ver.setAttribute("aria-expanded", String(aberta));
      });
      linha.appendChild(ver);
      card.appendChild(caixa);
    }
  }
  return card;
}

function notasFinais(livro) {
  const me = getCurrentUser();
  const minhaNota = livro.leituras?.[me.uid]?.nota;
  const card = el("div", "panel-card");

  if (minhaNota != null) {
    card.appendChild(el("p", "empty-hint", `Você já deu sua nota final: ${minhaNota}/10.`));
    return card;
  }

  card.appendChild(el("h2", null, `Terminei de ler ${livro.titulo}`));
  card.appendChild(el("p", "empty-hint", "Dê sua nota final. O livro vai pra fila de troca até a outra pessoa também terminar."));

  const notaLabel = el("p", "event-title", "5/10");
  card.appendChild(notaLabel);
  const slider = document.createElement("input");
  slider.type = "range";
  slider.min = "0";
  slider.max = "10";
  slider.step = "1";
  slider.value = "5";
  slider.style.width = "100%";
  slider.addEventListener("input", () => (notaLabel.textContent = `${slider.value}/10`));
  card.appendChild(slider);

  const btn = el("button", "primary-btn full-width", "Terminei — salvar nota");
  btn.type = "button";
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    try {
      const hoje = hojeLocal();
      const leituras = { ...(livro.leituras || {}) };
      leituras[me.uid] = { ...(leituras[me.uid] || {}), nota: Number(slider.value), dataFim: hoje, name: me.name };
      const outrasNotas = Object.entries(leituras).filter(([uid]) => uid !== me.uid && leituras[uid].nota != null);
      const outraJaLeu = outrasNotas.length > 0;
      await atualizarLivro(livro.id, {
        leituras,
        status: outraJaLeu ? "concluido" : "trocar",
        leitorAtualUid: null,
      });
      // terminou: o Diário e o Secreto deixam de apontar para este livro
      await updateConfig({ livroAtualPorUid: { [me.uid]: null } });
      await registrarAtividade({ tipo: "nota", uid: me.uid, name: me.name, livroId: livro.id, livroTitulo: livro.titulo });
      if (outraJaLeu) confetti();
    } catch (err) {
      console.error("Falha ao salvar nota final:", err);
      alert("Não consegui salvar a nota (" + (err?.code || err?.message || "erro desconhecido") + ").");
      btn.disabled = false;
    }
  });
  card.appendChild(btn);
  return card;
}

onAuth((user) => {
  if (!user || started) return;
  started = true;
  listenConfig((c) => {
    config = c;
    render();
  });
  listenLivros((lista) => {
    livros = lista;
    render();
  });
});
