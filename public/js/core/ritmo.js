// Cálculo de ritmo de leitura (sem tela, só contas — fácil de testar).
const DIA = 86400000;
const paraDia = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const paraIso = (ms) => new Date(ms).toISOString().slice(0, 10);

export function diasEntre(deIso, ateIso) {
  return Math.round((paraDia(ateIso) - paraDia(deIso)) / DIA);
}

/**
 * concluidos/total: capítulos feitos e totais · dataInicio: quando começou (AAAA-MM-DD) · hoje: AAAA-MM-DD
 * Devolve quantos faltam, o ritmo (capítulos por dia/semana) e quando termina nesse ritmo.
 */
export function ritmoDeLeitura({ concluidos, total, dataInicio, hoje }) {
  const falta = Math.max(0, (total || 0) - (concluidos || 0));
  if (!total) return { situacao: "sem-total", falta: 0 };
  if (falta === 0) return { situacao: "pronto", falta: 0 };
  const decorridos = dataInicio ? Math.max(1, diasEntre(dataInicio, hoje) + 1) : null;
  const porDia = decorridos && concluidos > 0 ? concluidos / decorridos : null;
  if (!porDia) return { situacao: "sem-ritmo", falta };
  return { situacao: "previsao", falta, porDia, porSemana: porDia * 7, terminaEm: paraIso(paraDia(hoje) + Math.ceil(falta / porDia) * DIA) };
}

export const fmtDia = (iso) => (iso ? iso.split("-").reverse().slice(0, 2).join("/") : "");
const um = (n) => (Math.round(n * 10) / 10).toString().replace(".", ",");

/** Frase curta para mostrar no card do livro. */
export function frasePrevisao(r) {
  switch (r.situacao) {
    case "pronto": return "Todos os capítulos feitos.";
    case "sem-ritmo": return "Marque o primeiro capítulo no Diário para calcular o ritmo.";
    case "previsao": return `No seu ritmo (${um(r.porSemana)} caps/semana) termina por volta de ${fmtDia(r.terminaEm)}.`;
    default: return "";
  }
}
