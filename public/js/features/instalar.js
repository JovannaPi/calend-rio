// Botão "Instalar app": no Android/Chrome abre o convite de instalação; no iPhone mostra o passo a passo.
const btn = document.getElementById("instalarApp");
const dica = document.getElementById("instalarDica");
let evento = null;

const instalado = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

if (btn && !instalado()) {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    evento = e;
    btn.classList.remove("hidden");
  });
  window.addEventListener("appinstalled", () => { btn.classList.add("hidden"); evento = null; });
  btn.addEventListener("click", async () => {
    if (!evento) return;
    evento.prompt();
    await evento.userChoice;
    evento = null;
    btn.classList.add("hidden");
  });
  if (dica && /iphone|ipad|ipod/i.test(navigator.userAgent)) {
    dica.textContent = "Para instalar no iPhone: toque em Compartilhar e depois em “Adicionar à Tela de Início”.";
    dica.classList.remove("hidden");
  }
}
