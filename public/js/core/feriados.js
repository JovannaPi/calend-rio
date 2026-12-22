// Feriados e datas importantes calculados no próprio app (sem internet e sem chave de API).
// Os feriados que dependem da Páscoa (Carnaval, Sexta-feira Santa, Corpus Christi) são calculados por ano.
const CHAVE = "calendario.feriados";
const PADRAO = { nacionais: true, comemorativas: true, ceara: true };

export function lerPreferencias() {
  try {
    return { ...PADRAO, ...(JSON.parse(localStorage.getItem(CHAVE)) || {}) };
  } catch {
    return { ...PADRAO };
  }
}

export function salvarPreferencias(p) {
  localStorage.setItem(CHAVE, JSON.stringify({ ...PADRAO, ...p }));
}

function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(ano, mes - 1, dia);
}

const fmt = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const somar = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const fixa = (ano, mes, dia) => fmt(new Date(ano, mes - 1, dia));
// n-ésimo domingo do mês (ex.: 2º domingo de maio)
function enesimoDomingo(ano, mes, n) {
  const primeiro = new Date(ano, mes - 1, 1);
  const dia = 1 + ((7 - primeiro.getDay()) % 7) + (n - 1) * 7;
  return fmt(new Date(ano, mes - 1, dia));
}

const cache = {};

export function feriadosDoAno(ano, prefs = lerPreferencias()) {
  const chave = `${ano}|${prefs.nacionais}|${prefs.comemorativas}|${prefs.ceara}`;
  if (cache[chave]) return cache[chave];
  const mapa = {};
  const add = (data, nome, tipo) => {
    (mapa[data] ||= []).push({ nome, tipo });
  };
  const p = pascoa(ano);

  if (prefs.nacionais) {
    add(fixa(ano, 1, 1), "Confraternização Universal", "feriado");
    add(fmt(somar(p, -48)), "Carnaval (segunda)", "facultativo");
    add(fmt(somar(p, -47)), "Carnaval", "facultativo");
    add(fmt(somar(p, -46)), "Quarta de Cinzas", "facultativo");
    add(fmt(somar(p, -2)), "Sexta-feira Santa", "feriado");
    add(fmt(p), "Páscoa", "comemorativa");
    add(fixa(ano, 4, 21), "Tiradentes", "feriado");
    add(fixa(ano, 5, 1), "Dia do Trabalho", "feriado");
    add(fmt(somar(p, 60)), "Corpus Christi", "facultativo");
    add(fixa(ano, 9, 7), "Independência do Brasil", "feriado");
    add(fixa(ano, 10, 12), "Nossa Senhora Aparecida", "feriado");
    add(fixa(ano, 11, 2), "Finados", "feriado");
    add(fixa(ano, 11, 15), "Proclamação da República", "feriado");
    add(fixa(ano, 11, 20), "Consciência Negra", "feriado");
    add(fixa(ano, 12, 25), "Natal", "feriado");
  }
  if (prefs.comemorativas) {
    add(fixa(ano, 3, 8), "Dia da Mulher", "comemorativa");
    add(fixa(ano, 4, 23), "Dia Mundial do Livro", "comemorativa");
    add(enesimoDomingo(ano, 5, 2), "Dia das Mães", "comemorativa");
    add(fixa(ano, 6, 12), "Dia dos Namorados", "comemorativa");
    add(enesimoDomingo(ano, 8, 2), "Dia dos Pais", "comemorativa");
    add(fixa(ano, 10, 15), "Dia do Professor", "comemorativa");
    add(fixa(ano, 10, 29), "Dia Nacional do Livro", "comemorativa");
    add(fixa(ano, 12, 24), "Véspera de Natal", "comemorativa");
    add(fixa(ano, 12, 31), "Réveillon", "comemorativa");
  }
  if (prefs.ceara) {
    add(fixa(ano, 3, 19), "São José (Ceará)", "feriado");
    add(fixa(ano, 3, 25), "Data Magna do Ceará", "feriado");
    add(fixa(ano, 8, 15), "Assunção de Nossa Senhora (Fortaleza)", "feriado");
  }
  cache[chave] = mapa;
  return mapa;
}

export function feriadosDoDia(dateStr, prefs) {
  const ano = Number(dateStr.slice(0, 4));
  return feriadosDoAno(ano, prefs)[dateStr] || [];
}
