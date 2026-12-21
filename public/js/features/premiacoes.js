import { onAuth, getCurrentUser } from "../core/auth.js";
import { listenConfig, listenLivros, listenPremiacao, salvarPremiacao } from "../core/db.js";
import { el } from "../core/util.js";

const CATEGORIAS = [
  { key: "melhorPersonagem", label: "Melhor personagem", placeholder: "Nome do personagem..." },
  { key: "cenaFavorita", label: "Cena favorita", placeholder: "Descreva a cena..." },
  { key: "teoriaMaisLoucas", label: "Teoria mais maluca", placeholder: "Sua teoria mais absurda..." },
  { key: "maiorSurpresa", label: "Maior surpresa", placeholder: "O que te surpreendeu mais?" },
];

const content = document.getElementById("premiacaoContent");
let config = {};
let livros = [];
let unsubPremiacao = null;
let started = false;
let livroAtualId = null;

// Livros sobre os quais dá para dar premiações: o que estou lendo agora e os que já li
// (as premiações fazem mais sentido depois de terminar, quando o "livro atual" já foi limpo).
function livrosParaPremiar() {
  const me = getCurrentUser();
  const atualId = config.livroAtualPorUid?.[me.uid];
  const fim = (l) => l.leituras?.[me.uid]?.dataFim || "";
  return livros
    .filter((l) => l.id === atualId || (l.leituras?.[me.uid]?.dataInicio && ["lendo", "trocar", "concluido"].includes(l.status)))
    .sort((a, b) => (b.id === atualId) - (a.id === atualId) || fim(b).localeCompare(fim(a)));
}

let escolhidoId = null;
let chaveLista = null;
const seletorEl = el("div");
const corpoEl = el("div");

function render() {
  const lista = livrosParaPremiar();


  if (lista.length === 0) {
    livroAtualId = null;
    chaveLista = null;
    content.innerHTML = "";
    content.appendChild(el("p", "empty-hint", "Nenhum livro lido ou em leitura ainda."));
    return;
  }
  if (!lista.some((l) => l.id === escolhidoId)) escolhidoId = lista[0].id;
  if (content.firstChild !== seletorEl) {
    content.innerHTML = "";
    content.appendChild(seletorEl);
    content.appendChild(corpoEl);
  }
  const chaveSeletor = lista.map((l) => `${l.id}:${l.titulo}`).join("|");
  if (chaveSeletor !== chaveLista) {
    chaveLista = chaveSeletor;
    seletorEl.innerHTML = "";
    const card = el("div", "panel-card");
    card.appendChild(el("label", null, "Livro"));
    const select = document.createElement("select");
    lista.forEach((l) => {
      const o = document.createElement("option");
      o.value = l.id;
      o.textContent = l.titulo;
      select.appendChild(o);
    });
    select.value = escolhidoId;
    select.addEventListener("change", () => {
      escolhidoId = select.value;
      livroAtualId = null;
      render();
    });
    card.appendChild(select);
    seletorEl.appendChild(card);
  }

  renderLivro(lista.find((l) => l.id === escolhidoId));
}

// Só reconstrói quando o livro escolhido muda de verdade (não a cada mudança alheia
// em config/livros) e ignora o eco instantâneo da própria escrita — senão apaga o que
// a pessoa está digitando e troca o botão "Salvar" assim que ela clica nele.
function renderLivro(livro) {
  const me = getCurrentUser();
  if (livro.id === livroAtualId) return;
  livroAtualId = livro.id;
  corpoEl.innerHTML = "";
  const content = corpoEl;

  if (unsubPremiacao) unsubPremiacao();
  unsubPremiacao = listenPremiacao(livro.id, (premiacao, pendente) => {
    if (pendente) return;
    content.innerHTML = "";
    const header = el("div", "panel-card");
    header.appendChild(el("div", "event-title", livro.titulo));
    header.appendChild(el("div", "empty-hint", "Premiações do livro"));
    content.appendChild(header);

    const valores = {};
    const form = el("div", "panel-card premio-form");

    CATEGORIAS.forEach(({ key, label, placeholder }) => {
      const card = el("div", "premio-campo");
      card.appendChild(el("label", null, label));
      const textarea = document.createElement("textarea");
      textarea.rows = 1;
      textarea.placeholder = placeholder;
      textarea.value = premiacao[key]?.[me.uid] || "";
      valores[key] = textarea;
      card.appendChild(textarea);

      const respostaOutra = Object.entries(premiacao[key] || {}).find(([uid]) => uid !== me.uid);
      const euRespondi = !!premiacao[key]?.[me.uid];
      if (respostaOutra && euRespondi) {
        const box = el("div", "reveal-box");
        box.appendChild(el("p", "event-meta", "A outra pessoa escolheu:"));
        box.appendChild(el("p", null, respostaOutra[1]));
        card.appendChild(box);
      } else if (respostaOutra && !euRespondi) {
        card.appendChild(el("p", "empty-hint", "A outra pessoa já respondeu — salve a sua pra ver (evita spoiler)."));
      }
      form.appendChild(card);
    });
    content.appendChild(form);

    const saveBtn = el("button", "primary-btn full-width", "Salvar premiações");
    saveBtn.type = "button";
    saveBtn.addEventListener("click", async () => {
      saveBtn.disabled = true;
      try {
        // grava só a MINHA resposta de cada categoria (o merge preserva a da outra pessoa)
        const data = {};
        CATEGORIAS.forEach(({ key }) => {
          data[key] = { [me.uid]: valores[key].value };
        });
        await salvarPremiacao(livro.id, data);
        saveBtn.textContent = "✓ Salvo!";
        setTimeout(() => (saveBtn.textContent = "Salvar premiações"), 1800);
      } catch (err) {
        console.error("Falha ao salvar premiações:", err);
        alert("Não consegui salvar (" + (err?.code || err?.message || "erro desconhecido") + ").");
        saveBtn.textContent = "Salvar premiações";
      } finally {
        saveBtn.disabled = false;
      }
    });
    content.appendChild(saveBtn);
  });
}

onAuth((user) => {
  if (!user || started) return;
  started = true;
  listenConfig((c) => {
    config = c;
    render();
  });
  listenLivros((l) => {
    livros = l;
    render();
  });
});
