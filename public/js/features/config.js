import { onAuth, getCurrentUser, atualizarPerfil } from "../core/auth.js";
import {
  listenConfig,
  updateConfig,
  listenLivros,
  listarCapitulosUmaVez,
  listenPremiacao,
  restaurarLivro,
  salvarCapitulo,
  salvarPremiacao,
  criarEvento,
} from "../core/db.js";
import { enviarFoto } from "../core/upload.js";
import { el } from "../core/util.js";

const content = document.getElementById("configContent");

// ordem e subtítulo de cada bloco dos Ajustes (a lista é montada por recolher.js)
function definirAjuste(card, ordem, sub) {
  card.dataset.ordem = String(ordem);
  card.dataset.sub = sub;
}
let config = {};
let livros = [];
let started = false;

function atualizarHeader() {
  const nameEl = document.getElementById("calendarName");
  const subtitleEl = document.getElementById("headerSubtitle");
  if (nameEl) nameEl.textContent = config.nomeclube || "Meu Calendário";
  if (subtitleEl) {
    subtitleEl.textContent = config.citacaoFavorita
      ? `"${config.citacaoFavorita}"`
      : "provas, atividades, leituras e trabalhos, num só lugar";
  }
}

function cardMeuPerfil() {
  const me = getCurrentUser();
  const card = el("div", "panel-card");
  card.appendChild(el("h2", null, "Meu perfil"));

  const fotoPreview = document.createElement("img");
  fotoPreview.className = "profile-preview";
  fotoPreview.src = me.fotoUrl || "";
  fotoPreview.classList.toggle("hidden", !me.fotoUrl);
  card.appendChild(fotoPreview);

  card.appendChild(el("label", null, "Nome"));
  const nomeInput = document.createElement("input");
  nomeInput.type = "text";
  nomeInput.value = me.name || "";
  card.appendChild(nomeInput);

  const uploadBtn = el("button", "status-chip", "Enviar uma foto do dispositivo");
  uploadBtn.type = "button";
  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/*";
  fileInput.className = "hidden";
  let novaFotoUrl = me.fotoUrl || "";
  uploadBtn.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file) return;
    uploadBtn.textContent = "Enviando...";
    try {
      novaFotoUrl = await enviarFoto(file, { folder: `calend-rio/perfil/${me.uid}`, publicId: "foto", overwrite: true });
      fotoPreview.src = novaFotoUrl;
      fotoPreview.classList.remove("hidden");
    } catch (err) {
      alert(err.message || "Falha ao enviar foto.");
    } finally {
      uploadBtn.textContent = "Enviar uma foto do dispositivo";
    }
  });
  card.appendChild(uploadBtn);
  card.appendChild(fileInput);

  card.appendChild(el("label", null, "Sua cor (aparece nas etiquetas de quem fez o quê)"));
  const corInput = document.createElement("input");
  corInput.type = "color";
  corInput.value = me.cor || "#e07a5f";
  card.appendChild(corInput);

  const saveBtn = el("button", "primary-btn full-width", "Salvar perfil");
  saveBtn.type = "button";
  saveBtn.addEventListener("click", async () => {
    const nome = nomeInput.value.trim();
    if (!nome) return;
    await atualizarPerfil({ name: nome, fotoUrl: novaFotoUrl, cor: corInput.value });
    saveBtn.textContent = "✓ Salvo!";
    setTimeout(() => (saveBtn.textContent = "Salvar perfil"), 1800);
  });
  card.appendChild(saveBtn);

  return card;
}

function render() {
  // Evita reconstruir a tela (e apagar o que a pessoa está digitando no
  // perfil/personalização) toda vez que livros ou config mudam por outro
  // motivo qualquer — essas são coleções compartilhadas, mudam o tempo
  // todo por ações que não têm nada a ver com esta tela.
  if (content.contains(document.activeElement) && document.activeElement !== document.body) return;

  atualizarHeader();
  content.innerHTML = "";
  const perfilCard = cardMeuPerfil();
  definirAjuste(perfilCard, 10, "Nome, foto e a sua cor");
  content.appendChild(perfilCard);

  const card = el("div", "panel-card");
  card.appendChild(el("h2", null, "Aparência do clube"));
  definirAjuste(card, 20, "Nome, frase e foto do topo");

  card.appendChild(el("label", null, "Nome do clube"));
  const nomeInput = document.createElement("input");
  nomeInput.type = "text";
  nomeInput.value = config.nomeclube || "";
  nomeInput.placeholder = "Meu Calendário";
  card.appendChild(nomeInput);

  card.appendChild(el("label", null, "Citação favorita (aparece no topo)"));
  const citacaoInput = document.createElement("textarea");
  citacaoInput.rows = 2;
  citacaoInput.value = config.citacaoFavorita || "";
  card.appendChild(citacaoInput);

  card.appendChild(el("label", null, "Foto (URL, aparece no topo)"));
  const fotoInput = document.createElement("input");
  fotoInput.type = "url";
  fotoInput.value = config.fotoUrl || "";
  card.appendChild(fotoInput);

  const uploadBtn = el("button", "status-chip", "Ou enviar uma foto do dispositivo");
  uploadBtn.type = "button";
  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/*";
  fileInput.className = "hidden";
  uploadBtn.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file) return;
    uploadBtn.textContent = "Enviando...";
    try {
      fotoInput.value = await enviarFoto(file, { folder: "calend-rio/config", publicId: "foto-topo", overwrite: true });
    } catch (err) {
      alert(err.message || "Falha ao enviar foto.");
    } finally {
      uploadBtn.textContent = "Ou enviar uma foto do dispositivo";
    }
  });
  card.appendChild(uploadBtn);
  card.appendChild(fileInput);

  const saveBtn = el("button", "primary-btn full-width", "Salvar");
  saveBtn.type = "button";
  saveBtn.addEventListener("click", async () => {
    await updateConfig({
      nomeclube: nomeInput.value.trim(),
      citacaoFavorita: citacaoInput.value.trim(),
      fotoUrl: fotoInput.value.trim(),
    });
    saveBtn.textContent = "✓ Salvo!";
    setTimeout(() => (saveBtn.textContent = "Salvar"), 1800);
  });
  card.appendChild(saveBtn);
  content.appendChild(card);

  const metaCard = el("div", "panel-card");
  metaCard.appendChild(el("h2", null, "Meta de leitura"));
  definirAjuste(metaCard, 30, "Quantos livros no ano");
  metaCard.appendChild(el("label", null, `Meta de livros no ano (${new Date().getFullYear()})`));
  const metaInput = document.createElement("input");
  metaInput.type = "number";
  metaInput.min = "0";
  metaInput.value = config.metaAnual || "";
  metaCard.appendChild(metaInput);
  const concluidos = livros.filter((l) => l.status === "concluido").length;
  if (config.metaAnual > 0) metaCard.appendChild(el("p", "empty-hint", `${concluidos} de ${config.metaAnual} lidos até agora.`));
  const salvarMeta = el("button", "primary-btn full-width", "Salvar");
  salvarMeta.type = "button";
  salvarMeta.addEventListener("click", async () => {
    await updateConfig({ metaAnual: Number(metaInput.value) || 0 });
    salvarMeta.textContent = "✓ Salvo!";
    setTimeout(() => (salvarMeta.textContent = "Salvar"), 1800);
  });
  metaCard.appendChild(salvarMeta);
  content.appendChild(metaCard);

  const backupCard = el("div", "panel-card");
  backupCard.appendChild(el("h2", null, "Backup"));
  definirAjuste(backupCard, 60, "Baixar ou restaurar seus dados");
  backupCard.appendChild(
    el("p", "empty-hint", "Baixa um arquivo com todos os livros, diários, teorias e premiações.")
  );
  const backupBtn = el("button", "status-chip", "Baixar backup (.json)");
  backupBtn.type = "button";
  backupBtn.addEventListener("click", async () => {
    backupBtn.textContent = "Gerando backup...";
    try {
      const livrosCompletos = await Promise.all(
        livros.map(async (l) => {
          const capitulos = await listarCapitulosUmaVez(l.id);
          const premiacao = await new Promise((resolve) => {
            const unsub = listenPremiacao(l.id, (p) => {
              unsub();
              resolve(p);
            });
          });
          return { ...l, capitulos, premiacao };
        })
      );
      const backup = { exportadoEm: new Date().toISOString(), config, livros: livrosCompletos };
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `calend-rio-backup-${new Date().toISOString().split("T")[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      backupBtn.textContent = "Baixar backup (.json)";
    }
  });
  backupCard.appendChild(backupBtn);

  const restoreBtn = el("button", "status-chip", "Restaurar backup (.json)");
  restoreBtn.type = "button";
  restoreBtn.style.marginLeft = "0.5rem";
  const restoreFileInput = document.createElement("input");
  restoreFileInput.type = "file";
  restoreFileInput.accept = "application/json,.json";
  restoreFileInput.className = "hidden";
  restoreBtn.addEventListener("click", () => restoreFileInput.click());
  restoreFileInput.addEventListener("change", async () => {
    const file = restoreFileInput.files?.[0];
    restoreFileInput.value = "";
    if (!file) return;
    if (
      !confirm(
        "Isso vai trazer de volta os livros, diários e premiações desse arquivo (sobrescrevendo os que tiverem o mesmo id). Continuar?"
      )
    )
      return;
    restoreBtn.textContent = "Restaurando...";
    try {
      const texto = await file.text();
      const backup = JSON.parse(texto);
      if (backup.config) await updateConfig(backup.config);
      for (const livro of backup.livros || []) {
        const { id, capitulos, premiacao, ...dados } = livro;
        if (!id) continue;
        await restaurarLivro(id, dados);
        for (const cap of capitulos || []) {
          await salvarCapitulo(id, cap.numero, cap);
        }
        if (premiacao && Object.keys(premiacao).length > 0) {
          await salvarPremiacao(id, premiacao);
        }
      }
      alert("Backup restaurado!");
    } catch (err) {
      alert("Não foi possível restaurar esse arquivo. Confira se é um backup válido do Calend.rio.");
    } finally {
      restoreBtn.textContent = "Restaurar backup (.json)";
    }
  });
  backupCard.appendChild(restoreBtn);
  backupCard.appendChild(restoreFileInput);
  content.appendChild(backupCard);

  const importar = cardImportarDatasAcademicas();
  definirAjuste(importar, 70, "Provas e entregas de 2026 (avançado)");
  content.appendChild(importar);
}

// ── Importar datas acadêmicas (provas/trabalhos/entregas) em lote ───────
const DATAS_ACADEMICAS = [
  // PCP II (TK0267)
  { date: "2026-09-03", title: "Prazo p/ escolher tema da apresentação (Sigaa)", type: "trabalho", theme: "PCP II (TK0267)", color: "#e07a5f" },
  { date: "2026-11-17", title: "Apresentação: Teoria das Restrições", type: "trabalho", theme: "PCP II (TK0267)", color: "#e07a5f" },
  { date: "2026-12-08", title: "2ª Chamada (individual, toda matéria)", type: "prova", theme: "PCP II (TK0267)", color: "#e07a5f" },
  { date: "2026-12-15", title: "Avaliação Final (AF)", type: "prova", theme: "PCP II (TK0267)", color: "#e07a5f" },

  // Sistema de Informação Gerencial (TK0231)
  { date: "2026-09-02", title: "Apresentação projeto SIG (MS Access)", type: "trabalho", theme: "Sistema de Informação Gerencial (TK0231)", color: "#4d8cff" },
  { date: "2026-09-09", title: "Apresentação projeto SIG (MS Access) — cont.", type: "trabalho", theme: "Sistema de Informação Gerencial (TK0231)", color: "#4d8cff" },
  { date: "2026-10-14", title: "Apresentação projeto BI (Power BI)", type: "trabalho", theme: "Sistema de Informação Gerencial (TK0231)", color: "#4d8cff" },
  { date: "2026-10-19", title: "Apresentação projeto BI (Power BI) — cont.", type: "trabalho", theme: "Sistema de Informação Gerencial (TK0231)", color: "#4d8cff" },
  { date: "2026-11-18", title: "Apresentação projeto ML (Orange Canvas)", type: "trabalho", theme: "Sistema de Informação Gerencial (TK0231)", color: "#4d8cff" },
  { date: "2026-11-23", title: "Apresentação projeto ML (Orange Canvas) — cont.", type: "trabalho", theme: "Sistema de Informação Gerencial (TK0231)", color: "#4d8cff" },
  { date: "2026-11-30", title: "Entrega do artigo (AP2)", type: "trabalho", theme: "Sistema de Informação Gerencial (TK0231)", color: "#4d8cff" },
  { date: "2026-12-14", title: "Avaliação Final (AF)", type: "prova", theme: "Sistema de Informação Gerencial (TK0231)", color: "#4d8cff" },

  // Pesquisa Operacional II
  { date: "2026-09-21", title: "AP1 — 1ª chamada", type: "prova", theme: "Pesquisa Operacional II", color: "#06b6a4" },
  { date: "2026-09-23", title: "AP1 — 2ª chamada", type: "prova", theme: "Pesquisa Operacional II", color: "#06b6a4" },
  { date: "2026-11-25", title: "Apresentação dos projetos", type: "trabalho", theme: "Pesquisa Operacional II", color: "#06b6a4" },
  { date: "2026-11-30", title: "Apresentação dos projetos", type: "trabalho", theme: "Pesquisa Operacional II", color: "#06b6a4" },
  { date: "2026-12-02", title: "Apresentação dos projetos", type: "trabalho", theme: "Pesquisa Operacional II", color: "#06b6a4" },
  { date: "2026-12-07", title: "Apresentação dos projetos", type: "trabalho", theme: "Pesquisa Operacional II", color: "#06b6a4" },
  { date: "2026-12-09", title: "Apresentação dos projetos", type: "trabalho", theme: "Pesquisa Operacional II", color: "#06b6a4" },
  { date: "2026-12-14", title: "Reserva (reposição/encerramento)", type: "atividade", theme: "Pesquisa Operacional II", color: "#06b6a4" },

  // Métodos e Sistemas de Trabalho (TK0266)
  { date: "2026-09-08", title: "Entrega/apresentação de propostas comerciais e alocação de projetos", type: "trabalho", theme: "Métodos e Sistemas de Trabalho (TK0266)", color: "#a78bfa" },
  { date: "2026-11-19", title: "1ª Avaliação da disciplina", type: "prova", theme: "Métodos e Sistemas de Trabalho (TK0266)", color: "#a78bfa" },
  { date: "2026-11-24", title: "2ª chamada da 1ª Avaliação", type: "prova", theme: "Métodos e Sistemas de Trabalho (TK0266)", color: "#a78bfa" },
  { date: "2026-12-01", title: "2ª Avaliação: apresentação dos projetos (sala de aula)", type: "trabalho", theme: "Métodos e Sistemas de Trabalho (TK0266)", color: "#a78bfa" },
  { date: "2026-12-03", title: "2ª Avaliação: apresentação dos projetos (Hospital Universitário)", type: "trabalho", theme: "Métodos e Sistemas de Trabalho (TK0266)", color: "#a78bfa" },
  { date: "2026-12-08", title: "Rodada de apresentação final dos projetos", type: "trabalho", theme: "Métodos e Sistemas de Trabalho (TK0266)", color: "#a78bfa" },
  { date: "2026-12-15", title: "Avaliação Final (AF)", type: "prova", theme: "Métodos e Sistemas de Trabalho (TK0266)", color: "#a78bfa" },
];

function cardImportarDatasAcademicas() {
  const card = el("div", "panel-card");
  card.appendChild(el("h2", null, "Importar datas acadêmicas"));
  card.appendChild(
    el(
      "p",
      "empty-hint",
      "Provas, trabalhos e entregas do semestre, uma cor por disciplina. Desmarque o que não quiser trazer e clique em importar."
    )
  );

  const lista = el("div", "import-datas-lista");
  const checks = DATAS_ACADEMICAS.map((ev) => {
    const linha = el("label", "import-data-linha");
    linha.style.borderLeftColor = ev.color;
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = true;
    const d = new Date(ev.date + "T00:00:00");
    const dataFmt = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    linha.appendChild(checkbox);
    linha.appendChild(el("span", null, `${dataFmt} — ${ev.title} (${ev.theme})`));
    lista.appendChild(linha);
    return checkbox;
  });
  card.appendChild(lista);

  const importBtn = el("button", "primary-btn full-width", "Importar selecionadas");
  importBtn.type = "button";
  importBtn.addEventListener("click", async () => {
    const selecionadas = DATAS_ACADEMICAS.filter((_, i) => checks[i].checked);
    if (selecionadas.length === 0) return;
    importBtn.disabled = true;
    importBtn.textContent = "Importando...";
    try {
      for (const ev of selecionadas) {
        await criarEvento({ ...ev, updatedAt: Date.now() });
      }
      importBtn.textContent = `✓ ${selecionadas.length} datas importadas!`;
      checks.forEach((c) => (c.disabled = true));
    } catch (err) {
      console.error("Falha ao importar datas acadêmicas:", err);
      alert("Não consegui importar (" + (err?.code || err?.message || "erro desconhecido") + "). Tente de novo.");
      importBtn.disabled = false;
      importBtn.textContent = "Importar selecionadas";
    }
  });
  card.appendChild(importBtn);

  return card;
}

// ── Importar o backup do Clube do Livro antigo (formato diferente) ──────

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
