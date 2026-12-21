// Em Ajustes: cada bloco vira uma seção que abre e fecha (no celular, só o primeiro começa aberto).
const painel = document.getElementById("tab-config");
function preparar() {
  if (!painel) return;
  const celular = window.matchMedia("(max-width: 600px)").matches;
  painel.querySelectorAll(".panel-card").forEach((card, i) => {
    const h2 = card.querySelector(":scope > h2");
    if (!h2 || card.dataset.recolhivel) return;
    card.dataset.recolhivel = "1";
    h2.setAttribute("role", "button");
    h2.tabIndex = 0;
    const alternar = () => {
      const fechado = card.classList.toggle("recolhido");
      h2.setAttribute("aria-expanded", String(!fechado));
    };
    h2.addEventListener("click", alternar);
    h2.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); alternar(); } });
    if (celular && i > 0) card.classList.add("recolhido");
    h2.setAttribute("aria-expanded", String(!card.classList.contains("recolhido")));
  });
}
if (painel) {
  new MutationObserver(preparar).observe(painel, { childList: true, subtree: true });
  preparar();
}
