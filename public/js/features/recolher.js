// Ajustes como uma lista organizada: cada bloco é uma linha (título + subtítulo) que abre e fecha.
// Só um fica aberto por vez, e todos começam fechados. A ordem vem de data-ordem.
const painel = document.getElementById("tab-config");

function preparar() {
  if (!painel) return;
  painel.querySelectorAll(".panel-card").forEach((card) => {
    const h2 = card.querySelector(":scope > h2");
    if (!h2 || card.dataset.recolhivel) return;
    card.dataset.recolhivel = "1";
    card.classList.add("ajuste", "recolhido");
    if (card.dataset.ordem) card.style.order = card.dataset.ordem;

    h2.setAttribute("role", "button");
    h2.tabIndex = 0;
    h2.setAttribute("aria-expanded", "false");
    if (card.dataset.sub) {
      const sub = document.createElement("span");
      sub.className = "ajuste-sub";
      sub.textContent = card.dataset.sub;
      h2.appendChild(sub);
    }
    const alternar = () => {
      const abrir = card.classList.contains("recolhido");
      painel.querySelectorAll(".ajuste").forEach((c) => {
        c.classList.add("recolhido");
        c.querySelector(":scope > h2")?.setAttribute("aria-expanded", "false");
      });
      if (abrir) {
        card.classList.remove("recolhido");
        h2.setAttribute("aria-expanded", "true");
        card.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    };
    h2.addEventListener("click", alternar);
    h2.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); alternar(); } });
  });
}

if (painel) {
  new MutationObserver(preparar).observe(painel, { childList: true, subtree: true });
  preparar();
}
