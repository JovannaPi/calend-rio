// Cálculo de ritmo e prazo de leitura (sem tela, só contas — fácil de testar).
const DIA = 86400000;
const paraDia = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const paraIso = (ms) => new Date(ms).toISOString().slice(0, 10);

export function diasEntre(deIso, ateIso) {
  return Math.round((paraDia(ateIso) - paraDia(deIso)) / DIA);
}

/**
 * concluidos/total: capítulos feitos e totais · dataInicio: quando começou (AAAA-MM-DD)
 * hoje: AAAA-MM-DD · prazo: data-limite opcional
 * Devolve falta, capítulos por dia, quando termina no ritmo atual e se está em dia com o prazo.
 */
export function ritmoDeLeitura({ concluidos, total, dataInicio, hoje, prazo }) {
  const falta = Math.max(0, (total || 0) - (concluidos || 0));
  if (!total) return { situacao: "sem-total", falta: 0 };
  if (falta === 0) return { situacao: "pronto", falta: 0 };
  const decorridos = dataInicio ? Math.max(1, diasEntre(dataInicio, hoje) + 1) : null;
  const porDia = decorridos && concluidos > 0 ? concluidos / decorridos : null;
  const terminaEm = porDia ? paraIso(paraDia(hoje) + Math.ceil(falta / porDia) * DIA) : null;
  const r = { falta, porDia, porSemana: porDia ? porDia * 7 : null, terminaEm, prazo: prazo || null };
  if (!prazo) return { ...r, situacao: porDia ? "sem-prazo" : "sem-ritmo" };
  const diasAtePrazo = diasEntre(hoje, prazo);
  const precisaPorSemana = diasAtePrazo >= 1 ? falta / (diasAtePrazo / 7) : null;
  const base = { ...r, diasAtePrazo, precisaPorSemana };
  if (diasAtePrazo < 0) return { ...base, situacao: "vencido" };
  if (!terminaEm) return { ...base, situacao: "sem-ritmo" };
  return { ...base, situacao: terminaEm <= prazo ? "em-dia" : "atrasado" };
}

export const fmtDia = (iso) => (iso ? iso.split("-").reverse().slice(0, 2).join("/") : "");
const um = (n) => (Math.round(n * 10) / 10).toString().replace(".", ",");

/** Frase curta para mostrar no card do livro. */
export function frasePrazo(r) {
  switch (r.situacao) {
    case "pronto": return "Todos os capítulos feitos.";
    case "sem-total": return "";
    case "sem-ritmo": return r.prazo ? `Prazo ${fmtDia(r.prazo)}: faltam ${r.falta} capítulos${r.precisaPorSemana ? ` (≈ ${um(r.precisaPorSemana)} por semana)` : ""}.` : "Marque o primeiro capítulo no Diário para calcular o ritmo.";
    case "sem-prazo": return `No seu ritmo (${um(r.porSemana)} caps/semana) termina por volta de ${fmtDia(r.terminaEm)}.`;
    case "em-dia": return `Em dia com o prazo de ${fmtDia(r.prazo)}: no ritmo atual termina em ${fmtDia(r.terminaEm)}.`;
    case "atrasado": return `Atenção: no ritmo atual termina em ${fmtDia(r.terminaEm)}, depois do prazo de ${fmtDia(r.prazo)}. Precisa de ≈ ${um(r.precisaPorSemana ?? r.falta)} caps/semana.`;
    case "vencido": return `O prazo de ${fmtDia(r.prazo)} passou e faltam ${r.falta} capítulos.`;
    default: return "";
  }
}
