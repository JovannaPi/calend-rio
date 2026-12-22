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
// o que estou digitando e ainda não salvei (sobrevive quando a outra pessoa salva e a tela refaz)
const rascunhos = {};

function nomeDaOutra(meUid) {
  for (const l of livros) {
    for (const [uid, d] of Object.entries(l.leituras || {})) {
      if (uid !== meUid && d.name) return d.name.split(" ")[0];
    }
  }
  return "A outra pessoa";
}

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
  if (content.firstChild !== corpoEl) {
    content.innerHTML = "";
    content.appendChild(corpoEl);
  }
  const chaveSeletor = lista.map((l) => `${l.id}:${l.titulo}`).join("|");
  if (chaveSeletor !== chaveLista) {
    chaveLista = chaveSeletor;
    livroAtualId = null; // refaz o cabeçalho com a lista nova
  }
  renderLivro(lista.find((l) => l.id === escolhidoId), lista);
}

// Só reconstrói quando o livro escolhido muda de verdade e ignora o eco instantâneo da
// própria escrita, senão apaga o que a pessoa está digitando.
function renderLivro(livro, lista) {
  const me = getCurrentUser();
  if (livro.id === livroAtualId) return;
  livroAtualId = livro.id;
  const outraNome = nomeDaOutra(me.uid);

  if (unsubPremiacao) unsubPremiacao();
  unsubPremiacao = listenPremiacao(livro.id, (premiacao, pendente) => {
    if (pendente) return;
    corpoEl.innerHTML = "";
    const card = el("div", "panel-card premio-form");

    // cabeçalho: capa, título, andamento e (se houver mais de um) troca de livro
    const respondidas = CATEGORIAS.filter(({ key }) => (premiacao[key]?.[me.uid] || "").trim()).length;
    const topo = el("div", "premio-topo");
    if (livro.capaUrl) {
      const img = document.createElement("img");
      img.src = livro.capaUrl;
      img.alt = "";
      img.className = "premio-capa";
      topo.appendChild(img);
    }
    const info = el("div", "premio-info");
    info.appendChild(el("h2", "premio-titulo", livro.titulo));
    info.appendChild(el("p", "premio-andamento", `${respondidas} de ${CATEGORIAS.length} respondidas por você`));
    if (lista.length > 1) {
      const select = document.createElement("select");
      select.setAttribute("aria-label", "Trocar de livro");
      lista.forEach((l) => {
        const o = document.createElement("option");
        o.value = l.id;
        o.textContent = l.titulo;
        select.appendChild(o);
      });
      select.value = livro.id;
      select.addEventListener("change", () => {
        escolhidoId = select.value;
        livroAtualId = null;
        render();
      });
      info.appendChild(select);
    }
    topo.appendChild(info);
    card.appendChild(topo);

    const valores = {};
    CATEGORIAS.forEach(({ key, label, placeholder }, i) => {
      const campo = el("div", "premio-campo");
      const rotulo = el("label", null);
      rotulo.appendChild(el("span", "premio-num", String(i + 1)));
      rotulo.appendChild(document.createTextNode(label));
      campo.appendChild(rotulo);

      const textarea = document.createElement("textarea");
      textarea.rows = 2;
      textarea.placeholder = placeholder;
      const rascKey = `${livro.id}|${key}`;
      textarea.value = rascunhos[rascKey] ?? (premiacao[key]?.[me.uid] || "");
      textarea.addEventListener("input", () => (rascunhos[rascKey] = textarea.value));
      valores[key] = textarea;
      campo.appendChild(textarea);

      const respostaOutra = Object.entries(premiacao[key] || {}).find(([uid, v]) => uid !== me.uid && String(v).trim());
      const euRespondi = !!(premiacao[key]?.[me.uid] || "").trim();
      if (respostaOutra && euRespondi) {
        const box = el("div", "reveal-box premio-outra");
        box.appendChild(el("p", "event-meta", `${outraNome} escolheu:`));
        box.appendChild(el("p", null, respostaOutra[1]));
        campo.appendChild(box);
      } else if (respostaOutra && !euRespondi) {
        campo.appendChild(el("p", "premio-dica", `${outraNome} já respondeu. Salve a sua para ver (sem spoiler).`));
      }
      card.appendChild(campo);
    });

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
        CATEGORIAS.forEach(({ key }) => delete rascunhos[`${livro.id}|${key}`]);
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
    card.appendChild(saveBtn);
    corpoEl.appendChild(card);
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
