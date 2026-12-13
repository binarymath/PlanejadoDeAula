import { obterPlanilha, linhasDaAba, PlanilhaParseada } from "./sheetCache";

export const GOOGLE_SHEET_ID = "";
export const GOOGLE_SHEET_XLSX_URL = GOOGLE_SHEET_ID
  ? `https://docs.google.com/spreadsheets/d/${GOOGLE_SHEET_ID}/export?format=xlsx`
  : "";

export type AreaCienciasNaturezaEM = "quimica" | "fisica" | "biologia";

export interface DescritorHabilidade {
  id: string;
  anoEscolar: string;       // ex: "7° ANO"
  taxaAcerto: string;       // ex: "81,8%"
  descricao: string;        // ex: "Inferir os termos ausentes..."
  componente: string;       // ex: "MATEMÁTICA" (Coluna D)
  linkMaterial?: string;    // Material de Referência (Coluna E)
  linkQuestao?: string;     // Questão de Referência (Coluna F)
  linkDrive?: string;       // Alias retrocompatível para linkQuestao
  abaOrigem: string;        // ex: "7A-1B"
  origemMapeada?: string;   // ex: "Ciências (9º Ano EF)" quando mapeado para Química/Física/Biologia na 1ª Série
  afinidadeArea?: AreaCienciasNaturezaEM | "geral";
}

/**
 * Converte links comuns do Google Sheets (/edit, /view, etc.) para endpoint de exportação XLSX
 */
export function normalizarGoogleSheetsXlsxUrl(rawUrl: string): string {
  if (!rawUrl || !rawUrl.trim()) return "";
  const trimmed = rawUrl.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match) {
    return `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=xlsx`;
  }
  return trimmed;
}

/**
 * Obtém a planilha (já convertida em linhas por aba) a partir do cache compartilhado.
 * O cache deduplica downloads simultâneos, persiste no IndexedDB e processa o XLSX em um Web Worker.
 */
export async function getGoogleWorkbook(
  customUrl?: string,
  opcoes?: { forcar?: boolean }
): Promise<PlanilhaParseada | null> {
  const targetUrl = normalizarGoogleSheetsXlsxUrl(customUrl || GOOGLE_SHEET_XLSX_URL);
  if (!targetUrl) {
    return null;
  }
  return obterPlanilha(targetUrl, opcoes);
}

/**
 * Retorna todos os nomes de abas existentes na planilha
 */
export async function getSheetNames(customUrl?: string): Promise<string[]> {
  const wb = await getGoogleWorkbook(customUrl);
  return wb ? wb.sheetNames : [];
}



/**
 * Converte qualquer formato de porcentagem ou número para valor numérico float (ex: "8,70%" -> 8.7, 0.087 -> 8.7)
 */
export function extrairValorPorcentagem(valor: string | number): number {
  if (valor === undefined || valor === null) return 0;
  const str = String(valor).trim();
  if (!str) return 0;

  if (str.includes("%")) {
    const num = parseFloat(str.replace("%", "").replace(",", "."));
    return isNaN(num) ? 0 : num;
  }

  const num = parseFloat(str.replace(",", "."));
  if (isNaN(num)) return 0;

  // Se for decimal entre 0 e 1 (ex: 0.0869565...)
  if (num > 0 && num <= 1) {
    return num * 100;
  }
  return num;
}

/**
 * Converte qualquer valor numérico ou decimal (ex: 0.086956..., "87,9%", "0.1")
 * em porcentagem brasileira com exatamente duas casas decimais (ex: "8,70%", "87,90%")
 */
export function formatarPorcentagem2Casas(valor: string | number): string {
  if (valor === undefined || valor === null) return "0,00%";
  const str = String(valor).trim();
  if (!str) return "0,00%";

  // Se já tiver símbolo de %, limpa e converte
  if (str.includes("%")) {
    const num = parseFloat(str.replace("%", "").replace(",", "."));
    if (!isNaN(num)) {
      return `${num.toFixed(2).replace(".", ",")}%`;
    }
    return str;
  }

  const num = parseFloat(str.replace(",", "."));
  if (isNaN(num)) return str;

  // Se for decimal entre 0 e 1 (ex: 0.0869565...), multiplica por 100
  if (num > 0 && num <= 1) {
    const perc = num * 100;
    return `${perc.toFixed(2).replace(".", ",")}%`;
  }

  // Se já for na escala 0-100 (ex: 8.79 ou 87.9)
  return `${num.toFixed(2).replace(".", ",")}%`;
}

/**
 * Normaliza o texto removendo acentos e espaços extras para comparações confiáveis
 */
export function normalizarTexto(texto: string): string {
  if (!texto) return "";
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export type SegmentoEscolar = "ef" | "em";

/**
 * Identifica se uma aba pertence a planilhas curriculares (Escopo / Prova Paulista)
 * e, portanto, não é uma aba de diagnóstico por turma.
 */
export function ehAbaCurriculoOuProvaPaulista(nomeAba: string): boolean {
  const norm = normalizarTexto(nomeAba);
  if (!norm) return false;
  return (
    /^escopo\b/.test(norm) ||
    /\bescopo\s*$/.test(norm) ||
    /^(?:matriz\s*(?:da\s+)?)?(?:prova\s*paulista|pp)\b/.test(norm) ||
    /\b(?:prova\s*paulista)\s*$/.test(norm)
  );
}

function removerMarcadoresBimestreECodigos(texto: string): string {
  return normalizarTexto(texto)
    .replace(/\b(?:ef\d{2}[a-z]{2}\d{2}[a-z]?|em\d{2}[a-z]{2,3}\d{2,3}[a-z]?)\b/gi, " ")
    .replace(/\b[1-4]\s*[º°]?\s*bim(?:estre)?\b/gi, " ")
    .replace(/[-–—]\s*[1-4]\s*b(?:im(?:estre)?)?\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Detecta o segmento escolar ("ef" = Ensino Fundamental, "em" = Ensino Médio)
 * a partir do ano escolar, nome da turma ou nome da aba.
 */
export function extrairSegmentoEscolar(texto: string): SegmentoEscolar | null {
  if (!texto) return null;
  const limpo = removerMarcadoresBimestreECodigos(texto);
  if (!limpo) return null;

  if (
    /\b(?:ensino\s+medio|e\.?\s*m\.?|em|serie|series)\b/.test(limpo) ||
    /\b[123]\s*(?:ª|em)\b/.test(limpo) ||
    /(?:^|[^\d])[123]\s*ª/.test(limpo) ||
    /\b[123]\s*em\b/.test(limpo)
  ) {
    return "em";
  }

  if (/\b(?:ensino\s+fundamental|fundamental|e\.?\s*f\.?|ef)\b/.test(limpo)) {
    return "ef";
  }

  const nivel = extrairNivelEscolar(texto);
  if (nivel && ["5", "6", "7", "8", "9"].includes(nivel)) {
    return "ef";
  }
  if (nivel && ["1", "2", "3"].includes(nivel)) {
    return "em";
  }
  if (/\bano\b/.test(limpo)) {
    return "ef";
  }

  return null;
}

/**
 * Formata o rótulo oficial do nível escolar ("6º Ano" no EF, "1ª Série" no EM)
 */
export function formatarRotuloNivelEscolar(
  nivel: string | null,
  segmento?: SegmentoEscolar | null
): string {
  if (!nivel) return "";
  const segEfetivo: SegmentoEscolar =
    segmento || (["1", "2", "3"].includes(nivel) ? "em" : "ef");
  return segEfetivo === "em" ? `${nivel}ª Série` : `${nivel}º Ano`;
}

/**
 * Detecta o nível escolar ("6"–"9" no EF, "1"–"3" no EM, ou "5" em transição)
 * a partir do texto do ano, turma ou aba de diagnóstico.
 */
export function extrairNivelEscolar(textoAnoOuTurma: string): string | null {
  if (!textoAnoOuTurma) return null;
  const limpo = removerMarcadoresBimestreECodigos(textoAnoOuTurma);
  if (!limpo) return null;

  const matchExplicito = limpo.match(
    /(?:^|[^\d])([1-9])\s*(?:ª|º|°|\^)?\s*(?:serie|ano|em)\b/i
  );
  if (matchExplicito) return matchExplicito[1];

  const matchTurma = limpo.match(
    /(?:^|[^\d])([1-9])\s*(?:ª|º|°|\^)?\s*(?:(?:serie|ano|turma)\s*)?(?:(?:em|ef)\s*)?[-–—\s]*([a-z])\b/i
  );
  if (matchTurma) return matchTurma[1];

  const matchIsolado = limpo.match(/(?:^|[^\d])([1-9])(?:\s*(?:ª|º|°|\^)|(?=\s|$))/i);
  return matchIsolado ? matchIsolado[1] : null;
}

/**
 * Detecta a letra da turma (A–Z) em formatos de EF e EM
 * (ex.: "6A", "6º Ano B", "1ª Série A", "1ªA-1B", "1EM-C-1B"), sem capturar "S" de "Série" ou "A" de "Ano".
 */
export function extrairLetraTurma(textoTurma: string): string | null {
  if (!textoTurma) return null;
  const limpo = removerMarcadoresBimestreECodigos(textoTurma);
  if (!limpo) return null;

  const match = limpo.match(
    /(?:^|[^\d])[1-9]\s*(?:ª|º|°|\^)?\s*(?:(?:serie|ano|turma)\s*)?(?:(?:do\s+)?(?:ensino\s+medio|ensino\s+fundamental|e\.?\s*m\.?|e\.?\s*f\.?|em|ef)\s*)?[-–—\s]*([a-z])\b(?!\s*\d)/i
  );
  return match ? match[1].toUpperCase() : null;
}

/**
 * Padroniza o nome da turma para o formato compacto oficial (ex.: "6º Ano A" -> "6A", "1ª Série A" -> "1A", "1EM-B" -> "1B").
 * Quando apenas o ano/série é informado sem letra da turma (ex.: "1ª Série", "6º Ano"), preserva o rótulo limpo sem corrompê-lo.
 */
export function padronizarNomeTurma(nomeTurma: string): string {
  if (!nomeTurma) return "";
  const limpo = nomeTurma.trim();
  if (!limpo) return "";

  const nivel = extrairNivelEscolar(limpo);
  const letra = extrairLetraTurma(limpo);

  if (nivel && letra) {
    return `${nivel}${letra}`;
  }

  if (nivel && !letra) {
    const seg = extrairSegmentoEscolar(limpo);
    return formatarRotuloNivelEscolar(nivel, seg);
  }

  return limpo.toUpperCase();
}

/**
 * Extrai o código padronizado da sala a partir do nome de uma aba diagnóstica
 * (ex.: "6A-1B" -> "6A", "1ªA-1B" -> "1A", "1EM-A-1B" -> "1A").
 */
export function formatarNomeSalaDaAba(aba: string): string {
  const limpo = String(aba || "").trim();
  if (!limpo) return "";
  const nivel = extrairNivelEscolar(limpo);
  const letra = extrairLetraTurma(limpo);
  if (nivel && letra) {
    return `${nivel}${letra}`;
  }
  return limpo.replace(/[-–—]\s*[1-4]\s*b(?:im(?:estre)?)?.*$/i, "").trim().toUpperCase();
}

/**
 * Verifica se uma aba parece ser uma aba diagnóstica de turma/período (ex.: "6A-1B", "1A-1B", "1ªA-1B", "1EM-A").
 */
export function ehAbaDiagnosticoTurma(aba: string): boolean {
  const limpo = String(aba || "").trim();
  if (!limpo || ehAbaCurriculoOuProvaPaulista(limpo)) return false;
  const nivel = extrairNivelEscolar(limpo);
  const letra = extrairLetraTurma(limpo);
  return Boolean(nivel && letra);
}

/**
 * Extrai todas as turmas únicas identificadas nas abas da planilha de diagnóstico (EF e EM)
 * (ex.: "6A-1B" -> "6A", "1ªA-1B" -> "1A", "1EM-B-1B" -> "1B")
 */
export async function obterTurmasDaPlanilhaDiagnostico(
  customUrl?: string
): Promise<string[]> {
  const wb = await getGoogleWorkbook(customUrl);
  if (!wb || !wb.sheetNames) return [];

  const turmasSet = new Set<string>();

  wb.sheetNames.forEach((aba) => {
    if (!ehAbaDiagnosticoTurma(aba)) return;
    const sala = formatarNomeSalaDaAba(aba);
    if (sala) {
      turmasSet.add(sala);
    }
  });

  return Array.from(turmasSet).sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
}

export interface ResultadoDiagnosticoDisciplina {
  /** Todas as salas existentes nas abas diagnósticas da escola (EF e EM). */
  todasTurmasEscola: string[];
  /** Salas cuja Coluna D contém o Componente Curricular selecionado. */
  turmasDaDisciplina: string[];
  /** Anos/séries onde o Componente Curricular aparece efetivamente na Coluna D. */
  anosDaDisciplina: string[];
}

function componenteLinhaCorrespondeFiltro(
  componenteBruto: string,
  filtroNorm: string,
  filtroChave: string
): boolean {
  if (!componenteBruto || !filtroNorm) return false;
  const componenteLimpo = limparNomeComponente(componenteBruto);
  const compLower = componenteLimpo.toLowerCase();
  if (
    !componenteLimpo ||
    compLower === "componente" ||
    compLower === "disciplina" ||
    compLower === "matéria" ||
    compLower === "materia"
  ) {
    return false;
  }

  const rowCompNorm = normalizarTexto(componenteLimpo);
  const rowCompChave = obterChaveDisciplinaDiagnostico(componenteLimpo);

  const bloquearColisaoFisica =
    (filtroChave === "educacao_fisica" && rowCompChave === "fisica") ||
    (filtroChave === "fisica" && rowCompChave === "educacao_fisica");

  const bloquearColisaoCiencias =
    (filtroChave === "ciencias" && rowCompChave !== "ciencias" && rowCompNorm.includes("cienc")) ||
    (rowCompChave === "ciencias" && filtroChave !== "ciencias" && filtroNorm.includes("cienc"));

  if (bloquearColisaoFisica || bloquearColisaoCiencias) return false;

  return (
    rowCompChave === filtroChave ||
    rowCompNorm === filtroNorm ||
    (rowCompNorm.length >= 4 &&
      filtroNorm.length >= 4 &&
      (rowCompNorm.includes(filtroNorm) || filtroNorm.includes(rowCompNorm)))
  );
}

/**
 * Varre as URLs de planilhas diagnósticas configuradas e identifica:
 * - Todas as salas existentes na escola (`todasTurmasEscola`)
 * - Quais salas e anos/séries realmente contêm o Componente Curricular na Coluna D
 *   (sem aplicar o fallback de Ciências 9º Ano para Química/Física/Biologia, para não
 *   classificar disciplinas exclusivas do EM como Ensino Fundamental).
 */
export async function obterTurmasEAnosDiagnosticoPorDisciplina(
  urls: string[],
  componenteCurricular?: string,
  opcoes?: { forcar?: boolean }
): Promise<ResultadoDiagnosticoDisciplina> {
  const porUrlNorm = new Map<string, string>();
  urls.forEach((u) => {
    const limpa = (u || "").trim();
    if (!limpa) return;
    const norm = normalizarGoogleSheetsXlsxUrl(limpa);
    if (norm && !porUrlNorm.has(norm)) {
      porUrlNorm.set(norm, limpa);
    }
  });

  if (porUrlNorm.size === 0) {
    return {
      todasTurmasEscola: [],
      turmasDaDisciplina: [],
      anosDaDisciplina: [],
    };
  }

  const componenteTrim = (componenteCurricular || "").trim();
  const filtroNorm = componenteTrim ? normalizarTexto(limparNomeComponente(componenteTrim)) : "";
  const filtroChave = componenteTrim ? obterChaveDisciplinaDiagnostico(componenteTrim) : "";

  const todasTurmasSet = new Set<string>();
  const turmasDisciplinaSet = new Set<string>();
  const anosDisciplinaSet = new Set<string>();

  await Promise.all(
    Array.from(porUrlNorm.values()).map(async (rawUrl) => {
      try {
        const wb = await getGoogleWorkbook(rawUrl, opcoes);
        if (!wb || !wb.sheetNames) return;

        wb.sheetNames.forEach((aba) => {
          if (!ehAbaDiagnosticoTurma(aba)) return;
          const sala = formatarNomeSalaDaAba(aba);
          if (!sala) return;
          todasTurmasSet.add(sala);

          const registrarSalaEAno = () => {
            turmasDisciplinaSet.add(sala);
            const nivel = extrairNivelEscolar(sala);
            const seg = extrairSegmentoEscolar(sala);
            if (nivel) {
              anosDisciplinaSet.add(formatarRotuloNivelEscolar(nivel, seg));
            }
          };

          if (!filtroNorm) {
            registrarSalaEAno();
            return;
          }

          const rawRows = linhasDaAba(wb, aba);
          const possuiComponente = rawRows.some((row) => {
            if (!row || row.length < 4) return false;
            const compBruto = String(row[3] || "").trim();
            return componenteLinhaCorrespondeFiltro(compBruto, filtroNorm, filtroChave);
          });

          if (possuiComponente) {
            registrarSalaEAno();
          }
        });
      } catch {
        // Falha silenciosa para não bloquear a tela de Identificação
      }
    })
  );

  const ordenarTurmas = (a: string, b: string) => a.localeCompare(b, "pt-BR", { numeric: true });
  const ordenarAnos = (a: string, b: string) => {
    const segA = extrairSegmentoEscolar(a) === "em" ? 1 : 0;
    const segB = extrairSegmentoEscolar(b) === "em" ? 1 : 0;
    if (segA !== segB) return segA - segB;
    return a.localeCompare(b, "pt-BR", { numeric: true });
  };

  return {
    todasTurmasEscola: Array.from(todasTurmasSet).sort(ordenarTurmas),
    turmasDaDisciplina: Array.from(turmasDisciplinaSet).sort(ordenarTurmas),
    anosDaDisciplina: Array.from(anosDisciplinaSet).sort(ordenarAnos),
  };
}

/**
 * Informações de mapeamento da turma diagnóstica
 */
export interface InfoTurmaHistorica {
  turmaAtual: string;                        // ex: "7A" ou "1A"
  turmaHistorica: string;                    // ex: "6A" ou "9A" no 1º Bimestre; mesma turma nos demais
  nivelHistorico: string | null;             // ex: "6" ou "9"
  segmentoAtual?: SegmentoEscolar | null;    // "ef" | "em"
  segmentoHistorico?: SegmentoEscolar | null;// "ef" | "em"
  isFundamental1: boolean;                   // true se for 6º ano no 1º bimestre (transição do 5º ano)
  isTransicaoSegmento?: boolean;             // true para 6º Ano (5º->6º) e 1ª Série EM (9º->1ª) no 1º bimestre
  motivoAviso?: string;                      // Mensagem pedagógica quando não há dados na planilha
}

/**
 * Calcula a turma e nível histórico alvo para EF (6º–9º Ano) e EM (1ª–3ª Série):
 * - No 1º Bimestre:
 *   - 6º Ano (EF) -> veio do 5º Ano (Fundamental I)
 *   - 7º/8º/9º Ano (EF) -> busca 6º/7º/8º Ano (EF)
 *   - 1ª Série (EM) -> veio do 9º Ano (EF)
 *   - 2ª/3ª Série (EM) -> busca 1ª/2ª Série (EM)
 * - Nos 2º, 3º e 4º Bimestres:
 *   - Mantém a mesma turma para recuperação contínua do bimestre anterior.
 */
export function obterTurmaHistoricaAlvo(
  turmaAtualPadronizada: string,
  bimestreAtual: string,
  segmentoExplicito?: SegmentoEscolar | null
): InfoTurmaHistorica {
  const bruto = (turmaAtualPadronizada || "").trim();
  const t = padronizarNomeTurma(bruto);
  const b = bimestreAtual || "1º Bimestre";
  const isPrimeiroBimestre = b.includes("1");

  const nivel = extrairNivelEscolar(bruto) || extrairNivelEscolar(t);
  const letra = extrairLetraTurma(bruto) || extrairLetraTurma(t) || "A";
  const segmentoAtual =
    segmentoExplicito || extrairSegmentoEscolar(bruto) || extrairSegmentoEscolar(t);

  if (!isPrimeiroBimestre) {
    return {
      turmaAtual: t,
      turmaHistorica: t,
      nivelHistorico: nivel,
      segmentoAtual,
      segmentoHistorico: segmentoAtual,
      isFundamental1: false,
      isTransicaoSegmento: false,
    };
  }

  // 1º Bimestre: Coorte histórica dos alunos no ano letivo anterior
  if (segmentoAtual === "em") {
    if (nivel === "1") {
      return {
        turmaAtual: t,
        turmaHistorica: `9${letra}`,
        nivelHistorico: "9",
        segmentoAtual: "em",
        segmentoHistorico: "ef",
        isFundamental1: false,
        isTransicaoSegmento: true,
        motivoAviso: `Os estudantes da 1ª Série (${t || "1ª Série"}) ingressaram no Ensino Médio vindos do 9º Ano do Ensino Fundamental. Caso a planilha do ano anterior não possua abas do 9º Ano, utilize a sondagem diagnóstica da própria 1ª Série ou registre os descritores no campo de texto abaixo.`,
      };
    }

    if (nivel === "2" || nivel === "3") {
      const nivelAnterior = String(parseInt(nivel, 10) - 1);
      return {
        turmaAtual: t,
        turmaHistorica: `${nivelAnterior}${letra}`,
        nivelHistorico: nivelAnterior,
        segmentoAtual: "em",
        segmentoHistorico: "em",
        isFundamental1: false,
        isTransicaoSegmento: false,
      };
    }
  }

  if (nivel === "6") {
    // 6º Ano: no ano anterior estavam no 5º Ano (Fundamental I)
    return {
      turmaAtual: t,
      turmaHistorica: `5${letra}`,
      nivelHistorico: "5",
      segmentoAtual: "ef",
      segmentoHistorico: "ef",
      isFundamental1: true,
      isTransicaoSegmento: true,
      motivoAviso: `Os estudantes do ${t || "6º Ano"} ingressaram recentemente no Ensino Fundamental II (Anos Finais) vindos do 5º Ano (Fundamental I). Como a planilha diagnóstica da escola contempla turmas do 6º ao 9º ano, não há dados históricos do 5º Ano cadastrados. Realize uma sondagem diagnóstica inicial em sala de aula e anote os descritores diretamente no campo de texto abaixo.`,
    };
  }

  if (nivel && parseInt(nivel, 10) > 6) {
    const nivelAnterior = String(parseInt(nivel, 10) - 1);
    const turmaAnterior = `${nivelAnterior}${letra}`;
    return {
      turmaAtual: t,
      turmaHistorica: turmaAnterior,
      nivelHistorico: nivelAnterior,
      segmentoAtual: "ef",
      segmentoHistorico: "ef",
      isFundamental1: false,
      isTransicaoSegmento: false,
    };
  }

  return {
    turmaAtual: t,
    turmaHistorica: t,
    nivelHistorico: nivel,
    segmentoAtual,
    segmentoHistorico: segmentoAtual,
    isFundamental1: false,
    isTransicaoSegmento: false,
  };
}

/**
 * Identifica qual bimestre da planilha buscar para recuperação:
 * - Se o plano for do 1º Bimestre -> busca "1B" (diagnóstico)
 * - Se o plano for do 2º Bimestre -> busca "1B"
 * - Se o plano for do 3º Bimestre -> busca "2B"
 * - Se o plano for do 4º Bimestre -> busca "3B"
 */
export function obterSufixoBimestreRecuperacao(bimestreAtual: string): string {
  const b = bimestreAtual || "";
  if (b.includes("2")) return "1B";
  if (b.includes("3")) return "2B";
  if (b.includes("4")) return "3B";
  // 1º Bimestre: busca a avaliação diagnóstica inicial (1B)
  return "1B";
}

/**
 * Filtra as abas da planilha restringindo pelo nível escolar (e segmento, quando informado),
 * ignorando abas de Escopo / Prova Paulista.
 */
export function filtrarAbasPorNivel(
  todasAbas: string[],
  nivel: string | null,
  segmento?: SegmentoEscolar | null
): string[] {
  const abasDiagnostico = todasAbas.filter((aba) => !ehAbaCurriculoOuProvaPaulista(aba));
  if (!nivel && !segmento) return abasDiagnostico;

  return abasDiagnostico.filter((aba) => {
    const nivelAba = extrairNivelEscolar(aba);
    if (nivel && nivelAba !== nivel) {
      return false;
    }
    if (segmento) {
      const segAba = extrairSegmentoEscolar(aba);
      if (segAba && segAba !== segmento) {
        return false;
      }
    }
    return true;
  });
}

/**
 * Resolve uma chave canônica de disciplina para evitar colisões (ex.: "Educação Física" vs. "Física")
 * e suportar todas as disciplinas do Ensino Fundamental e Ensino Médio.
 */
function obterChaveDisciplinaDiagnostico(nome: string): string {
  const norm = normalizarTexto(limparNomeComponente(nome));
  if (!norm) return "";

  if (norm.includes("educacao fisica") || /\bed\.?\s*fisica\b/.test(norm)) {
    return "educacao_fisica";
  }
  if (norm === "fisica" || /\bfisica\b/.test(norm)) {
    return "fisica";
  }
  if (norm.includes("portugues") || norm === "lp") return "lingua_portuguesa";
  if (norm.includes("ingles") || norm === "li") return "lingua_inglesa";
  if (norm.includes("matemat") || norm === "mat") return "matematica";
  if (norm.includes("biolog") || norm === "bio") return "biologia";
  if (norm.includes("quimic") || norm === "quim") return "quimica";
  if (
    norm === "ciencias" ||
    norm === "ciencia" ||
    (norm.includes("cienc") &&
      !norm.includes("human") &&
      !norm.includes("sociai") &&
      !norm.includes("politic"))
  ) {
    return "ciencias";
  }
  if (norm.includes("filosof") || norm === "filo") return "filosofia";
  if (norm.includes("sociolog") || norm === "soc") return "sociologia";
  if (norm.includes("hist")) return "historia";
  if (norm.includes("geog")) return "geografia";
  if (norm.includes("arte")) return "arte";
  if (norm.includes("tecnolog")) return "tecnologia";

  return norm.replace(/[^a-z0-9]/g, "");
}

/**
 * Limpa códigos e sufixos numéricos do nome do componente e padroniza em caixa alta
 * (ex: "Matemática - 2700" -> "MATEMÁTICA")
 */
export function limparNomeComponente(nome: string): string {
  if (!nome) return "";
  return nome
    .replace(/\s*[-–]\s*\d+\s*$/, "") // remove sufixo como "- 2700" ou "- 2800"
    .replace(/\s*\(\s*\d+\s*\)\s*$/, "") // remove sufixo como "(2700)"
    .trim()
    .toLocaleUpperCase("pt-BR");
}

/**
 * Extrai todas as disciplinas únicas presentes na coluna D (índice 3) de uma aba ou de todas as abas
 */
export async function obterDisciplinasDaPlanilhaDiagnostico(
  abaNome?: string,
  customUrl?: string
): Promise<string[]> {
  const wb = await getGoogleWorkbook(customUrl);
  if (!wb) return [];

  const disciplinasSet = new Set<string>();
  const abasParaVarredura =
    abaNome && wb.sheets[abaNome]
      ? [abaNome]
      : wb.sheetNames.filter((aba) => !ehAbaCurriculoOuProvaPaulista(aba));

  abasParaVarredura.forEach((aba) => {
    const rawRows = linhasDaAba(wb, aba);
    rawRows.forEach((row) => {
      if (!row || row.length < 4) return;
      const compBruto = String(row[3] || "").trim(); // Coluna D (índice 3)
      const comp = limparNomeComponente(compBruto);
      if (
        comp &&
        comp.toLowerCase() !== "componente" &&
        comp.toLowerCase() !== "disciplina" &&
        comp.toLowerCase() !== "matéria" &&
        comp.toLowerCase() !== "materia" &&
        comp.length < 50
      ) {
        disciplinasSet.add(comp);
      }
    });
  });

  return Array.from(disciplinasSet).sort((a, b) => a.localeCompare(b, "pt-BR"));
}

/**
 * Identifica se a disciplina pertence à área de Ciências da Natureza do Ensino Médio
 * (Química, Física ou Biologia), que se origina de "Ciências" no 9º Ano do Ensino Fundamental.
 */
export function ehDisciplinaCienciasNaturezaEM(
  componente?: string
): AreaCienciasNaturezaEM | null {
  if (!componente) return null;
  const chave = obterChaveDisciplinaDiagnostico(componente);
  if (chave === "quimica") return "quimica";
  if (chave === "fisica") return "fisica";
  if (chave === "biologia") return "biologia";
  return null;
}

const TERMOS_AFINIDADE_CN: Record<AreaCienciasNaturezaEM, string[]> = {
  quimica: [
    "atomo", "atomos", "atomico", "atomicos", "molecula", "moleculas",
    "substancia", "substancias", "mistura", "misturas", "materia", "materiais",
    "reacao quimica", "reacoes quimicas", "transformacao quimica", "transformacoes quimicas",
    "tabela periodica", "elemento quimico", "elementos quimicos", "acido", "acidos",
    "base", "bases", "ph", "sal", "sais", "oxido", "oxidos", "solucao", "solucoes",
    "estequiometria", "ligacao quimica", "ligacoes quimicas", "conservacao de massa",
    "conservacao da massa", "estado fisico", "estados fisicos", "mudanca de estado",
    "destilacao", "filtracao", "decantacao", "combustao", "quimica", "quimico",
  ],
  fisica: [
    "forca", "forcas", "movimento", "movimentos", "velocidade", "aceleracao",
    "energia", "calor", "temperatura", "termica", "termico", "termodinamica",
    "onda", "ondas", "som", "sonora", "sonoras", "luz", "luminosa", "optica",
    "espelho", "espelhos", "lente", "lentes", "reflexao", "refracao",
    "radiacao", "radiacoes", "eletromagnetica", "eletromagneticas", "espectro",
    "eletricidade", "eletrica", "eletrico", "circuito", "circuitos", "corrente eletrica",
    "tensao", "potencia eletrica", "magnetismo", "magnetico", "ima", "bussola",
    "gravidade", "gravitacional", "astronomia", "sistema solar", "planeta", "planetas",
    "estrela", "estrelas", "galaxia", "universo", "satelite", "satelites", "orbita",
    "maquinas simples", "alavanca", "polia", "trabalho mecanico", "pressao", "densidade",
  ],
  biologia: [
    "celula", "celulas", "celular", "celulares", "organismo", "organismos", "seres vivos",
    "genetica", "hereditariedade", "hereditaria", "dna", "rna", "gene", "genes",
    "cromossomo", "cromossomos", "mendel", "alelo", "alelos", "fenotipo", "genotipo",
    "evolucao", "evolucionismo", "selecao natural", "darwin", "lamarck", "especie", "especies",
    "ecossistema", "ecossistemas", "bioma", "biomas", "biodiversidade", "cadeia alimentar",
    "teia alimentar", "fotossintese", "respiracao celular", "decomposicao", "ciclo do carbono",
    "corpo humano", "sistema nervoso", "digestorio", "respiratorio", "circulatorio",
    "reproducao", "gameta", "gametas", "puberdade", "hormonio", "hormonios",
    "vacina", "vacinas", "vacinacao", "imunizacao", "saude", "doenca", "doencas",
    "virus", "bacteria", "bacterias", "fungo", "fungos", "protozoario", "microorganismo",
    "unidade de conservacao", "sustentabilidade", "preservacao", "flora", "fauna",
  ],
};

/**
 * Classifica a afinidade temática de um descritor de Ciências (9º Ano EF)
 * em relação às disciplinas Química, Física e Biologia do Ensino Médio.
 */
export function classificarAfinidadeCienciasEM(
  descricao: string
): AreaCienciasNaturezaEM | "geral" {
  const norm = normalizarTexto(descricao).replace(/[^a-z0-9\s]/g, " ");
  if (!norm) return "geral";

  const pontuacao: Record<AreaCienciasNaturezaEM, number> = {
    quimica: 0,
    fisica: 0,
    biologia: 0,
  };

  (Object.keys(TERMOS_AFINIDADE_CN) as AreaCienciasNaturezaEM[]).forEach((area) => {
    TERMOS_AFINIDADE_CN[area].forEach((termo) => {
      const escaped = termo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`).test(norm)) {
        pontuacao[area] += termo.includes(" ") ? 2 : 1;
      }
    });
  });

  const melhor = (Object.entries(pontuacao) as [AreaCienciasNaturezaEM, number][]).sort(
    (a, b) => b[1] - a[1]
  )[0];
  return melhor && melhor[1] > 0 ? melhor[0] : "geral";
}

export interface OpcoesLeituraDescritores {
  /**
   * Quando true e a aba for do 9º Ano (EF), se a disciplina for Química, Física ou Biologia
   * e não houver descritores rotulados diretamente com esse nome, carrega automaticamente os
   * descritores de "Ciências" do 9º Ano com classificação de afinidade temática.
   */
  permitirFallbackCiencias9Ano?: boolean;
}

/**
 * Carrega e extrai os descritores de uma aba específica, filtrando pelo Componente Curricular (Coluna D)
 */
export async function carregarDescritoresDaAba(
  abaNome: string,
  componenteFiltro?: string,
  customUrl?: string,
  opcoes?: OpcoesLeituraDescritores
): Promise<DescritorHabilidade[]> {
  if (ehAbaCurriculoOuProvaPaulista(abaNome)) return [];
  const wb = await getGoogleWorkbook(customUrl);
  if (!wb || !wb.sheets[abaNome]) return [];

  const rawRows = linhasDaAba(wb, abaNome);

  const extrairComFiltro = (
    filtroNorm: string,
    filtroChave: string,
    origemMapeada?: string,
    classificarCN = false
  ): DescritorHabilidade[] => {
    const lista: DescritorHabilidade[] = [];

    rawRows.forEach((row, idx) => {
      if (!row || row.length < 3) return;

      const ano = String(row[0] || "").trim();
      const taxaRaw = String(row[1] || "").trim();
      const taxa = formatarPorcentagem2Casas(taxaRaw);
      const descricao = String(row[2] || "").trim();
      const componenteBruto = String(row[3] || "").trim(); // Coluna D (Componente Curricular)
      const componenteLimpo = limparNomeComponente(componenteBruto);
      const linkMaterial = String(row[4] || "").trim();    // Coluna E (Material)
      const linkQuestao = String(row[5] || "").trim();     // Coluna F (Questão)

      const descLower = descricao.toLowerCase();
      if (!descricao || descLower === "descritor" || descLower === "habilidade" || descLower === "descrição") return;

      // Se houver componente configurado e for diferente de vazio/"todos", filtra com correspondência canônica (EF e EM)
      if (filtroNorm && componenteBruto) {
        const rowCompNorm = normalizarTexto(componenteLimpo);
        const rowCompChave = obterChaveDisciplinaDiagnostico(componenteLimpo);

        const bloquearColisaoFisica =
          (filtroChave === "educacao_fisica" && rowCompChave === "fisica") ||
          (filtroChave === "fisica" && rowCompChave === "educacao_fisica");

        const matches =
          !bloquearColisaoFisica &&
          (rowCompChave === filtroChave ||
            rowCompNorm === filtroNorm ||
            (rowCompNorm.length >= 4 &&
              filtroNorm.length >= 4 &&
              (rowCompNorm.includes(filtroNorm) || filtroNorm.includes(rowCompNorm))));

        if (!matches) {
          return;
        }
      }

      lista.push({
        id: `${abaNome}_${idx}`,
        anoEscolar: ano,
        taxaAcerto: taxa,
        descricao: descricao,
        componente: componenteLimpo,
        linkMaterial: linkMaterial,
        linkQuestao: linkQuestao,
        linkDrive: linkQuestao, // retrocompatibilidade
        abaOrigem: abaNome,
        origemMapeada,
        afinidadeArea: classificarCN ? classificarAfinidadeCienciasEM(descricao) : undefined,
      });
    });

    return lista;
  };

  const compFiltroNorm = componenteFiltro ? normalizarTexto(limparNomeComponente(componenteFiltro)) : "";
  const compFiltroChave = componenteFiltro ? obterChaveDisciplinaDiagnostico(componenteFiltro) : "";

  let descritores = extrairComFiltro(compFiltroNorm, compFiltroChave);

  // Fallback pedagógico: 1ª Série (EM) de Química, Física ou Biologia lendo aba do 9º Ano (EF) -> busca "Ciências"
  const areaCN = ehDisciplinaCienciasNaturezaEM(componenteFiltro);
  if (
    descritores.length === 0 &&
    opcoes?.permitirFallbackCiencias9Ano &&
    areaCN &&
    extrairNivelEscolar(abaNome) === "9"
  ) {
    descritores = extrairComFiltro(
      "ciencias",
      "ciencias",
      "CIÊNCIAS (9º Ano EF)",
      true
    );
  }

  // Ordena sempre em ordem crescente da menor porcentagem para a maior
  return descritores.sort((a, b) => {
    const valA = extrairValorPorcentagem(a.taxaAcerto);
    const valB = extrairValorPorcentagem(b.taxaAcerto);
    return valA - valB;
  });
}

