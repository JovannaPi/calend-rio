import { lerPreferencias, salvarPreferencias } from "../core/feriados.js";

const campos = { nacionais: "fer-nacionais", comemorativas: "fer-comemorativas", ceara: "fer-ceara" };
const prefs = lerPreferencias();

Object.entries(campos).forEach(([chave, id]) => {
  const input = document.getElementById(id);
  if (!input) return;
  input.checked = !!prefs[chave];
  input.addEventListener("change", () => {
    salvarPreferencias({ ...lerPreferencias(), [chave]: input.checked });
    window.dispatchEvent(new Event("feriados-mudou"));
  });
});
