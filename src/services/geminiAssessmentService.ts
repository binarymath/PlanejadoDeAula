import { GoogleGenAI, Type } from "@google/genai";
import { obterGeminiApiKey } from "./geminiScheduleService";
import { LessonPlanState } from "../types/lessonPlan";
import {
  GrupoAprendizagemEssencial,
  ResumoProvaPaulista,
  consolidarDescritoresUnicosPorPrioridade,
  formatarLinhaAprendizagemEssencial,
} from "./curriculumService";
import { extrairSegmentoEscolar } from "./googleSheetsService";

export type ModoAvaliacao =
  | "prova_paulista"
  | "objetos_conhecimento"
  | "diagnostico_retomada";

export type FormatoQuestoesAvaliacao =
  | "multipla_escolha"
  | "discursiva"
  | "mista";

export type TipoRecursoVisual =
  | "infografico"
  | "grafico_barras"
  | "grafico_pizza"
  | "tabela"
  | "quadro_texto";

export interface RecursoVisualQuestao {
  tipo: TipoRecursoVisual;
  titulo: string;
  subtitulo?: string;
  fonte?: string;
  unidade?: string;
  itens?: {
    rotulo: string;
    valor?: number;
    valorTexto?: string;
    detalhe?: string;
    destaque?: boolean;
  }[];
  colunas?: string[];
  linhas?: string[][];
  blocosTexto?: {
    cabecalho?: string;
    texto: string;
  }[];
}

export interface QuestaoAvaliacao {
  numero: number;
  nivel: 1 | 2 | 3 | 4;
  nivelRotulo: string; // Ex.: "Nível 1 - Apoio (Muita Dificuldade)"
  habilidadeOuDescritor: string;
  conteudoAvaliado?: string;
  prioridadeProvaPaulista?: string; // Ex.: "Prioridade 1", "Prioridade 2"
  enunciado: string;
  tipo: "multipla_escolha" | "discursiva";
  alternativas?: {
    letra: "A" | "B" | "C" | "D" | "E";
    texto: string;
  }[];
  respostaEsperadaOuGabarito: string;
  justificativaPedagogica: string;
  acaoRetomada?: string; // Ação prática de recomposição quando o foco é diagnóstico/retomada
  recursoVisual?: RecursoVisualQuestao; // Infográfico, gráfico, tabela ou quadro-texto estruturado
  imagemUrl?: string; // Imagem anexada (upload local base64, colada ou URL)
  imagemLegenda?: string; // Legenda / fonte opcional da imagem
  imagemLargura?: "pequena" | "media" | "grande";
}

export interface AvaliacaoDiagnosticaGerada {
  titulo: string;
  modoAvaliacao?: ModoAvaliacao;
  formatoQuestoes?: FormatoQuestoesAvaliacao;
  componenteCurricular: string;
  anoEscolar: string;
  bimestre?: string;
  questoes: QuestaoAvaliacao[];
  orientacoesGerais: string;
}

export interface ResumoBaseProvaPaulistaAvaliacao {
  textoEstruturado: string;
  totalAEs: number;
  totalQuestoesMatriz: number;
  totalDescritoresUnicos: number;
  totalP1: number;
  totalP2: number;
  totalP3: number;
  conteudosAvaliadosUnicos: string[];
  abaUtilizada: string;
}

/**
 * Monta o contexto estruturado e deduplicado da Prova Paulista do bimestre para geração da avaliação.
 */
export function montarContextoProvaPaulistaParaAvaliacao(
  gruposVinculados: GrupoAprendizagemEssencial[],
  provaPaulista?: ResumoProvaPaulista | null,
  anoEscolar?: string
): ResumoBaseProvaPaulistaAvaliacao | null {
  if (!provaPaulista) return null;

  const gruposComPP = gruposVinculados.filter((g) => Boolean(g.provaPaulista));
  const itensExtra = [
    ...Object.values(provaPaulista.itensPorCodigoAE || {}),
    ...Object.values(provaPaulista.itensPorTituloAE || {}),
  ];

  // Se não houve pareamento com grupos do Escopo, cria grupos sintéticos a partir da matriz da Prova Paulista
  const gruposParaConsolidacao: GrupoAprendizagemEssencial[] =
    gruposComPP.length > 0
      ? gruposComPP
      : itensExtra.map((item, idx) => ({
          id: `pp_extra_${idx + 1}`,
          codigoAE: item.codigoAE,
          aprendizagemEssencial: item.tituloAEOriginal || item.codigoAE,
          aulasCount: 0,
          aulas: [],
          conteudos: item.conteudosAvaliados || [],
          habilidades: [],
          descritoresSaresp: [],
          provaPaulista: item,
        }));

  const consolidado = consolidarDescritoresUnicosPorPrioridade(gruposParaConsolidacao);

  const conteudosSet = new Map<string, string>();
  const registrarConteudo = (c: string) => {
    const limpo = c.trim();
    if (!limpo) return;
    const chave = limpo
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    if (!conteudosSet.has(chave)) conteudosSet.set(chave, limpo);
  };

  gruposComPP.forEach((g) => {
    (g.provaPaulista?.conteudosAvaliados || []).forEach(registrarConteudo);
    g.aulas.forEach((a) => (a.conteudosAvaliadosVinculados || []).forEach(registrarConteudo));
  });
  itensExtra.forEach((item) => (item.conteudosAvaliados || []).forEach(registrarConteudo));

  const conteudosAvaliadosUnicos = Array.from(conteudosSet.values());
  const totalP1 = consolidado.prioridade1.length;
  const totalP2 = consolidado.prioridade2.length;
  const totalP3 = consolidado.prioridade3.length;
  const totalDescritoresUnicos = totalP1 + totalP2 + totalP3;

  if (
    gruposComPP.length === 0 &&
    itensExtra.length === 0 &&
    totalDescritoresUnicos === 0 &&
    conteudosAvaliadosUnicos.length === 0
  ) {
    return null;
  }

  const ehEM = extrairSegmentoEscolar(anoEscolar || "") === "em";
  const linhas: string[] = [];
  linhas.push(
    `ABA DA MATRIZ: ${provaPaulista.abaUtilizada} (Total oficial na prova: ${provaPaulista.totalQuestoesProva || provaPaulista.somaQuestoesCalculada} questões)`
  );

  if (gruposComPP.length > 0) {
    linhas.push("\nDISTRIBUIÇÃO POR APRENDIZAGEM ESSENCIAL (AE) NA PROVA PAULISTA:");
    gruposComPP.forEach((g) => {
      const pp = g.provaPaulista!;
      const aeTexto = formatarLinhaAprendizagemEssencial(g.aprendizagemEssencial).replace(
        /^•\s*/,
        ""
      );
      const pesoInfo =
        pp.questoes > 0
          ? `${pp.questoes}/${pp.totalQuestoesProva || provaPaulista.totalQuestoesProva} questões (${pp.percentualProva}%)`
          : "avaliada na matriz";
      const conteudosAE =
        pp.conteudosAvaliados.length > 0
          ? ` | Conteúdos avaliados: ${pp.conteudosAvaliados.join("; ")}`
          : "";
      linhas.push(`- ${aeTexto} — Peso: ${pesoInfo}${conteudosAE}`);
    });
  } else if (itensExtra.length > 0) {
    linhas.push("\nITENS DA MATRIZ DA PROVA PAULISTA:");
    const vistos = new Set<string>();
    itensExtra.forEach((item) => {
      const chave = `${item.codigoAE}|${item.tituloAEOriginal || ""}`;
      if (vistos.has(chave)) return;
      vistos.add(chave);
      const pesoInfo =
        item.questoes > 0
          ? `${item.questoes}/${item.totalQuestoesProva || provaPaulista.totalQuestoesProva} questões (${item.percentualProva}%)`
          : "avaliada na matriz";
      const conteudos =
        item.conteudosAvaliados.length > 0
          ? ` | Conteúdos avaliados: ${item.conteudosAvaliados.join("; ")}`
          : "";
      linhas.push(
        `- ${item.tituloAEOriginal || item.codigoAE} — Peso: ${pesoInfo}${conteudos}`
      );
    });
  }

  if (conteudosAvaliadosUnicos.length > 0) {
    linhas.push("\nCONTEÚDOS ABORDADOS NA PROVA PAULISTA NESTE BIMESTRE:");
    conteudosAvaliadosUnicos.forEach((c) => linhas.push(`- ${c}`));
  }

  const adicionarBlocoPrioridade = (
    titulo: string,
    itens: typeof consolidado.prioridade1
  ) => {
    if (itens.length === 0) return;
    linhas.push(`\n${titulo}:`);
    itens.forEach((entry) => {
      const cod = entry.codigo ? `${entry.codigo}: ` : "";
      const aesUnicas = Array.from(new Set(entry.ocorrencias.map((o) => o.rotuloAE)));
      const aes = aesUnicas.length > 0 ? ` (${aesUnicas.join(", ")})` : "";
      linhas.push(`- [P${entry.prioridade}] ${cod}${entry.descricao}${aes}`);
    });
  };

  adicionarBlocoPrioridade(
    ehEM || consolidado.ehEnemProvao
      ? "DESCRITORES PRIORIDADE 1 — ALTA INCIDÊNCIA (PROVA PAULISTA / ENEM / PROVÃO PAULISTA)"
      : "DESCRITORES PRIORIDADE 1 — ALTA INCIDÊNCIA",
    consolidado.prioridade1
  );
  adicionarBlocoPrioridade("DESCRITORES PRIORIDADE 2 — INCIDÊNCIA INTERMEDIÁRIA", consolidado.prioridade2);
  adicionarBlocoPrioridade("DESCRITORES PRIORIDADE 3 — COMPLEMENTARES", consolidado.prioridade3);

  return {
    textoEstruturado: linhas.join("\n"),
    totalAEs: gruposComPP.length || provaPaulista.totalAEsVinculadas,
    totalQuestoesMatriz:
      provaPaulista.totalQuestoesProva || provaPaulista.somaQuestoesCalculada,
    totalDescritoresUnicos,
    totalP1,
    totalP2,
    totalP3,
    conteudosAvaliadosUnicos,
    abaUtilizada: provaPaulista.abaUtilizada,
  };
}

/**
 * Monta um resumo textual dos Objetos de Conhecimento a partir dos grupos do Escopo
 * (usado como fallback caso a Seção 3 ainda esteja vazia no plano).
 */
export function montarContextoObjetosDoEscopo(
  grupos: GrupoAprendizagemEssencial[]
): string {
  if (grupos.length === 0) return "";
  return grupos
    .map((g) => {
      const linhaAE = formatarLinhaAprendizagemEssencial(g.aprendizagemEssencial);
      const conteudos =
        g.conteudos.length > 0
          ? `\n  - Conteúdos do Escopo: ${g.conteudos.slice(0, 6).join("; ")}`
          : "";
      const habilidades =
        g.habilidades.length > 0
          ? `\n  - Habilidades: ${g.habilidades.join("; ")}`
          : "";
      return `${linhaAE}${conteudos}${habilidades}`;
    })
    .join("\n");
}

export function calcularDistribuicaoNiveis(totalQuestoes: number): {
  n1: [number, number];
  n2: [number, number];
  n3: [number, number];
  n4: [number, number];
} {
  const n = Math.max(1, Math.min(30, Math.round(totalQuestoes)));
  if (n <= 3) {
    return {
      n1: [1, 1],
      n2: [Math.min(2, n), Math.min(2, n)],
      n3: [Math.min(3, n), Math.min(3, n)],
      n4: [n, n],
    };
  }
  if (n === 5) return { n1: [1, 1], n2: [2, 3], n3: [4, 4], n4: [5, 5] };
  if (n === 10) return { n1: [1, 3], n2: [4, 6], n3: [7, 8], n4: [9, 10] };
  if (n === 15) return { n1: [1, 4], n2: [5, 9], n3: [10, 12], n4: [13, 15] };

  const q1 = Math.max(1, Math.round(n * 0.25));
  const q2 = Math.max(1, Math.round(n * 0.35));
  const q3 = Math.max(1, Math.round(n * 0.22));
  const q4 = Math.max(1, n - q1 - q2 - q3);
  const soma = q1 + q2 + q3 + q4;
  const ajusteQ2 = soma > n ? Math.max(1, q2 - (soma - n)) : q2;

  const fim1 = q1;
  const fim2 = fim1 + ajusteQ2;
  const fim3 = Math.min(n - 1, fim2 + q3);

  return {
    n1: [1, fim1],
    n2: [fim1 + 1, fim2],
    n3: [fim2 + 1, fim3],
    n4: [fim3 + 1, n],
  };
}

function dividirEmLotesBalanceados(total: number, maxPorLote = 5): number[] {
  if (total <= maxPorLote) return [total];
  const qtdLotes = Math.ceil(total / maxPorLote);
  const base = Math.floor(total / qtdLotes);
  const resto = total % qtdLotes;
  return Array.from({ length: qtdLotes }, (_, idx) => base + (idx < resto ? 1 : 0));
}

/**
 * Sanitiza strings JSON retornadas por LLMs (escapa barras invertidas inválidas como LaTeX
 * "\sqrt", "\Delta", "\%", quebras de linha literais dentro de strings e vírgulas finais).
 */
function sanitizarJsonLlm(textoBruto: string): string {
  let texto = textoBruto.trim();
  // Remove cercas markdown ```json ... ``` se presentes
  texto = texto
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();

  // Extrai o objeto JSON principal caso haja texto antes/depois
  const primeiroAbre = texto.indexOf("{");
  const ultimoFecha = texto.lastIndexOf("}");
  if (primeiroAbre >= 0 && ultimoFecha > primeiroAbre) {
    texto = texto.slice(primeiroAbre, ultimoFecha + 1);
  }

  let resultado = "";
  let dentroString = false;

  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];

    if (!dentroString) {
      if (ch === '"') {
        dentroString = true;
      }
      resultado += ch;
      continue;
    }

    // Dentro de uma string JSON
    if (ch === "\\") {
      const prox = texto[i + 1];
      if (prox === undefined) {
        resultado += "\\\\";
        continue;
      }

      // Escapes JSON válidos: \" \\ \/ \b \f \n \r \t \uXXXX
      if (
        prox === '"' ||
        prox === "\\" ||
        prox === "/" ||
        prox === "b" ||
        prox === "f" ||
        prox === "n" ||
        prox === "r" ||
        prox === "t"
      ) {
        // Atenção a comandos LaTeX comuns iniciados com \f, \t, \b, \r, \n (ex.: \frac, \times, \theta, \beta, \rightarrow, \nu)
        const resto = texto.slice(i + 1);
        const pareceLatex =
          /^(?:frac|times|theta|text|tan|tau|beta|bar|binom|rightarrow|Rightarrow|rho|nu|neq|nabla)\b/.test(
            resto
          );
        if (pareceLatex) {
          resultado += "\\\\";
          continue;
        }
        resultado += ch + prox;
        i++;
        continue;
      }

      if (prox === "u") {
        const hex = texto.slice(i + 2, i + 6);
        if (/^[0-9a-fA-F]{4}$/.test(hex)) {
          resultado += texto.slice(i, i + 6);
          i += 5;
          continue;
        }
        resultado += "\\\\";
        continue;
      }

      // Qualquer outro escape inválido em JSON (ex.: \sqrt, \Delta, \alpha, \%, \_, \(, \), \cdot)
      resultado += "\\\\";
      continue;
    }

    if (ch === '"') {
      dentroString = false;
      resultado += ch;
      continue;
    }

    // Caracteres de controle literais dentro de strings JSON
    if (ch === "\n") {
      resultado += "\\n";
      continue;
    }
    if (ch === "\r") {
      continue;
    }
    if (ch === "\t") {
      resultado += "\\t";
      continue;
    }
    const code = ch.charCodeAt(0);
    if (code < 0x20) {
      resultado += " ";
      continue;
    }

    resultado += ch;
  }

  // Remove vírgulas finais antes de } ou ]
  resultado = resultado.replace(/,\s*([}\]])/g, "$1");
  return resultado;
}

/**
 * Último recurso quando uma resposta longa do LLM foi truncada no meio de uma questão:
 * extrai todos os objetos completos dentro do array "questoes": [ ... ] e os metadados de cabeçalho.
 */
function recuperarAvaliacaoDeJsonTruncado(
  textoBruto: string
): AvaliacaoDiagnosticaGerada | null {
  const texto = sanitizarJsonLlm(textoBruto);
  const idxQuestoes = texto.search(/"questoes"\s*:\s*\[/);
  if (idxQuestoes < 0) return null;

  const idxAbreArray = texto.indexOf("[", idxQuestoes);
  if (idxAbreArray < 0) return null;

  const questoesRecuperadas: QuestaoAvaliacao[] = [];
  let i = idxAbreArray + 1;
  let dentroString = false;
  let escapando = false;
  let profundidade = 0;
  let inicioObj = -1;

  for (; i < texto.length; i++) {
    const ch = texto[i];
    if (dentroString) {
      if (escapando) {
        escapando = false;
      } else if (ch === "\\") {
        escapando = true;
      } else if (ch === '"') {
        dentroString = false;
      }
      continue;
    }

    if (ch === '"') {
      dentroString = true;
      continue;
    }

    if (ch === "{") {
      if (profundidade === 0) inicioObj = i;
      profundidade++;
    } else if (ch === "}") {
      profundidade--;
      if (profundidade === 0 && inicioObj >= 0) {
        const fatia = texto.slice(inicioObj, i + 1);
        try {
          const obj = JSON.parse(fatia);
          if (obj && typeof obj.enunciado === "string" && obj.enunciado.trim()) {
            questoesRecuperadas.push(obj);
          }
        } catch {
          // ignora objeto malformado
        }
        inicioObj = -1;
      }
    }
  }

  if (questoesRecuperadas.length === 0) return null;

  const extrairCampoCabecalho = (campo: string, padrao: string): string => {
    const cabecalho = texto.slice(0, idxQuestoes);
    const match = cabecalho.match(
      new RegExp(`"${campo}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"`)
    );
    if (!match) return padrao;
    try {
      return JSON.parse(`"${match[1]}"`);
    } catch {
      return match[1];
    }
  };

  return {
    titulo: extrairCampoCabecalho("titulo", "Avaliação Pedagógica"),
    componenteCurricular: extrairCampoCabecalho("componenteCurricular", "Geral"),
    anoEscolar: extrairCampoCabecalho("anoEscolar", ""),
    bimestre: extrairCampoCabecalho("bimestre", ""),
    orientacoesGerais: extrairCampoCabecalho("orientacoesGerais", ""),
    questoes: questoesRecuperadas,
  };
}

/**
 * Faz o parse resiliente da resposta JSON do Gemini para a avaliação estruturada.
 */
export function parsearRespostaAvaliacaoJSON(
  textoResposta: string
): AvaliacaoDiagnosticaGerada {
  const limpo = textoResposta
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();

  let parsed: AvaliacaoDiagnosticaGerada | null = null;
  try {
    parsed = JSON.parse(limpo);
  } catch {
    try {
      const sanitizado = sanitizarJsonLlm(textoResposta);
      parsed = JSON.parse(sanitizado);
    } catch {
      parsed = recuperarAvaliacaoDeJsonTruncado(textoResposta);
    }
  }

  if (!parsed || !Array.isArray(parsed.questoes) || parsed.questoes.length === 0) {
    throw new Error("Formato de questões inválido retornado pelo Gemini.");
  }

  return parsed;
}

function normalizarRecursoVisual(
  bruto?: RecursoVisualQuestao | null
): RecursoVisualQuestao | undefined {
  if (!bruto || typeof bruto !== "object") return undefined;
  const titulo = (bruto.titulo || "").trim();
  if (!titulo) return undefined;

  const tiposValidos: TipoRecursoVisual[] = [
    "infografico",
    "grafico_barras",
    "grafico_pizza",
    "tabela",
    "quadro_texto",
  ];
  const tipo: TipoRecursoVisual = tiposValidos.includes(bruto.tipo)
    ? bruto.tipo
    : bruto.colunas && bruto.colunas.length > 0
      ? "tabela"
      : bruto.blocosTexto && bruto.blocosTexto.length > 0
        ? "quadro_texto"
        : "infografico";

  const itens = Array.isArray(bruto.itens)
    ? bruto.itens
        .filter((i) => i && typeof i.rotulo === "string" && i.rotulo.trim())
        .map((i) => ({
          rotulo: i.rotulo.trim(),
          valor: typeof i.valor === "number" && Number.isFinite(i.valor) ? i.valor : undefined,
          valorTexto: i.valorTexto ? String(i.valorTexto).trim() : undefined,
          detalhe: i.detalhe ? String(i.detalhe).trim() : undefined,
          destaque: Boolean(i.destaque),
        }))
    : undefined;

  const colunas = Array.isArray(bruto.colunas)
    ? bruto.colunas.map((c) => String(c || "").trim()).filter(Boolean)
    : undefined;
  const linhas = Array.isArray(bruto.linhas)
    ? bruto.linhas
        .filter((l) => Array.isArray(l) && l.length > 0)
        .map((l) => l.map((cel) => String(cel ?? "").trim()))
    : undefined;

  const blocosTexto = Array.isArray(bruto.blocosTexto)
    ? bruto.blocosTexto
        .filter((b) => b && typeof b.texto === "string" && b.texto.trim())
        .map((b) => ({
          cabecalho: b.cabecalho ? String(b.cabecalho).trim() : undefined,
          texto: b.texto.trim(),
        }))
    : undefined;

  const temConteudo =
    (itens && itens.length > 0) ||
    (colunas && colunas.length > 0 && linhas && linhas.length > 0) ||
    (blocosTexto && blocosTexto.length > 0);
  if (!temConteudo) return undefined;

  return {
    tipo,
    titulo,
    subtitulo: bruto.subtitulo ? String(bruto.subtitulo).trim() : undefined,
    fonte: bruto.fonte ? String(bruto.fonte).trim() : undefined,
    unidade: bruto.unidade ? String(bruto.unidade).trim() : undefined,
    itens,
    colunas,
    linhas,
    blocosTexto,
  };
}

const SCHEMA_RECURSO_VISUAL = {
  type: Type.OBJECT,
  description:
    "Apoio visual opcional (infográfico, gráfico, tabela ou quadro de texto). Omitir se a questão não citar recurso visual.",
  required: ["tipo", "titulo"],
  properties: {
    tipo: {
      type: Type.STRING,
      enum: [
        "infografico",
        "grafico_barras",
        "grafico_pizza",
        "tabela",
        "quadro_texto",
      ],
    },
    titulo: {
      type: Type.STRING,
      description: "Título curto (máx. 12 palavras).",
    },
    fonte: {
      type: Type.STRING,
      description: "Fonte breve (máx. 8 palavras).",
    },
    itens: {
      type: Type.ARRAY,
      description:
        "Para infografico, grafico_barras ou grafico_pizza (3 a 5 itens; inclua a unidade dentro de valorTexto, ex.: '135 L' ou '42%').",
      items: {
        type: Type.OBJECT,
        required: ["rotulo"],
        properties: {
          rotulo: { type: Type.STRING },
          valor: { type: Type.NUMBER },
          valorTexto: { type: Type.STRING },
          detalhe: { type: Type.STRING },
          destaque: { type: Type.BOOLEAN },
        },
      },
    },
    colunas: {
      type: Type.ARRAY,
      description: "Cabeçalhos (apenas para tabela).",
      items: { type: Type.STRING },
    },
    linhas: {
      type: Type.ARRAY,
      description: "Linhas (apenas para tabela).",
      items: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
    },
    blocosTexto: {
      type: Type.ARRAY,
      description: "Quadros curtos (apenas para quadro_texto: tirinha, cartum, notícia ou cartaz).",
      items: {
        type: Type.OBJECT,
        required: ["texto"],
        properties: {
          cabecalho: { type: Type.STRING },
          texto: { type: Type.STRING },
        },
      },
    },
  },
};

const REGEX_REFERENCIA_VISUAL_ENUNCIADO =
  /\b(infogr[aá]fico|gr[aá]fico|tabela|charge|cartum|tirinha|cartaz|quadro\s+(?:abaixo|acima|apresentado|ao\s+lado)|figura\s+(?:abaixo|acima|apresentada)|imagem\s+(?:abaixo|acima|apresentada))\b/i;

/**
 * Garante coerência entre enunciado e recurso visual (ajusta "abaixo" → "acima" quando o apoio
 * visual é exibido acima da pergunta e evita enunciados incompletos sem comando de resposta).
 */
export function higienizarEnunciadoQuestao(q: QuestaoAvaliacao): QuestaoAvaliacao {
  let enunciado = (q.enunciado || "").trim();
  if (!enunciado) return q;

  // Como o recurso visual é exibido acima do enunciado (padrão ENEM / Prova Paulista), corrige "abaixo" -> "acima"
  if (q.recursoVisual) {
    enunciado = enunciado.replace(
      /\b(infogr[aá]fico|gr[aá]fico|tabela|charge|cartum|tirinha|cartaz|quadro|texto(?:-base)?|figura)\s+(?:apresentad[oa]\s+)?(?:no\s+quadro\s+)?abaixo\b/gi,
      (match) => match.replace(/\babaixo\b/i, "acima")
    );
    enunciado = enunciado.replace(/\bno\s+quadro\s+abaixo\b/gi, "no quadro acima");
  }

  // Evita enunciado solto sem pergunta/comando (ex.: "Analise a charge apresentada no quadro acima para responder à questão.")
  const terminaSemPergunta =
    /para\s+responder\s+[àa]\s+quest[ãa]o\.?$/i.test(enunciado) &&
    !enunciado.includes("?") &&
    !enunciado.includes(":");
  if (terminaSemPergunta) {
    const complemento =
      q.tipo === "discursiva"
        ? " Com base nos elementos apresentados, explique a ideia central ou crítica construída."
        : " Com base nos elementos apresentados, assinale a alternativa correta:";
    enunciado = `${enunciado}${complemento}`;
  }

  return enunciado === q.enunciado ? q : { ...q, enunciado };
}

function formatarIntervaloQuestoes([inicio, fim]: [number, number]): string {
  return inicio === fim ? `QUESTÃO ${inicio}` : `QUESTÕES ${inicio} A ${fim}`;
}

/**
 * Gera uma avaliação estruturada com Gemini adaptada ao foco escolhido pelo professor:
 * 1) Preparação para Prova Paulista (conteúdos e descritores da Prova Paulista do bimestre)
 * 2) Objetos de Conhecimento do Bimestre (Seção 3 / Escopo)
 * 3) Diagnóstico para Retomada (Seção 2 — bimestre ou ano anterior)
 */
export interface ParamsGeracaoAvaliacao {
  apiKey?: string;
  plano: LessonPlanState;
  modoAvaliacao?: ModoAvaliacao;
  formatoQuestoes?: FormatoQuestoesAvaliacao;
  quantidadeQuestoes?: number;
  aprendizagensNaoConsolidadas?: string;
  objetosConhecimentoBase?: string;
  contextoProvaPaulista?: string;
  instrucoesPersonalizadas?: string;
  numeroInicial?: number;
  questoesExistentesResumo?: string[];
  onProgresso?: (mensagem: string) => void;
}

/**
 * Gera um único lote de questões (até 12 questões por chamada para manter alta fidelidade JSON).
 */
async function gerarLoteQuestoesAvaliacao(params: {
  chave: string;
  plano: LessonPlanState;
  modoAvaliacao: ModoAvaliacao;
  formatoQuestoes: FormatoQuestoesAvaliacao;
  totalQuestoesLote: number;
  totalQuestoesProva: number;
  numeroInicial: number;
  aprendizagensNaoConsolidadas: string;
  objetosConhecimentoBase: string;
  contextoProvaPaulista: string;
  instrucoesPersonalizadas: string;
  questoesExistentesResumo: string[];
  incluirRecursoVisual?: boolean;
  temperatura?: number;
}): Promise<AvaliacaoDiagnosticaGerada> {
  const {
    chave,
    plano,
    modoAvaliacao,
    formatoQuestoes,
    totalQuestoesLote,
    totalQuestoesProva,
    numeroInicial,
    aprendizagensNaoConsolidadas,
    objetosConhecimentoBase,
    contextoProvaPaulista,
    instrucoesPersonalizadas,
    questoesExistentesResumo,
    incluirRecursoVisual = true,
    temperatura = 0.55,
  } = params;

  const numeroFinal = numeroInicial + totalQuestoesLote - 1;
  const dist = calcularDistribuicaoNiveis(totalQuestoesProva);
  const ehEnsinoMedio = extrairSegmentoEscolar(plano.anoEscolar || "") === "em";
  const bimestreLabel = plano.bimestre || "Bimestre Corrente";

  // Validação da base conforme o modo escolhido
  let blocoBasePedagogica = "";
  let objetivoPapel = "";
  let tituloSugerido = "";
  let regrasEspecificasModo = "";
  let exemploCampoExtra = "";

  if (modoAvaliacao === "prova_paulista") {
    if (!contextoProvaPaulista.trim()) {
      throw new Error(
        "Nenhuma matriz da Prova Paulista foi encontrada para esta disciplina/bimestre. Conecte a planilha com a aba Prova Paulista na Seção 3 ou escolha outro modo de formação da prova."
      );
    }

    objetivoPapel = ehEnsinoMedio
      ? `Você é um especialista na elaboração de itens no padrão oficial da PROVA PAULISTA, PROVÃO PAULISTA e ENEM (SEDUC-SP / Currículo Paulista / BNCC).
Seu objetivo é elaborar um SIMULADO PREPARATÓRIO PARA A PROVA PAULISTA contendo ESTRITAMENTE ${totalQuestoesLote} QUESTÕES (numeradas de ${numeroInicial} a ${numeroFinal}, de um total de ${totalQuestoesProva} questões) inéditas, contextualizadas e em escala de dificuldade gradual, utilizando EXCLUSIVAMENTE os conteúdos abordados na Prova Paulista e os descritores prioritários daquele bimestre.`
      : `Você é um especialista na elaboração de itens no padrão oficial da PROVA PAULISTA e SARESP (SEDUC-SP / Currículo Paulista / BNCC).
Seu objetivo é elaborar uma AVALIAÇÃO PREPARATÓRIA PARA A PROVA PAULISTA contendo ESTRITAMENTE ${totalQuestoesLote} QUESTÕES (numeradas de ${numeroInicial} a ${numeroFinal}, de um total de ${totalQuestoesProva} questões) inéditas, contextualizadas e em escala de dificuldade gradual, utilizando EXCLUSIVAMENTE os conteúdos abordados na Prova Paulista e os descritores prioritários daquele bimestre.`;

    blocoBasePedagogica = `MATRIZ OFICIAL DA PROVA PAULISTA DO BIMESTRE (${bimestreLabel}):\n${contextoProvaPaulista}`;
    tituloSugerido = `Avaliação Preparatória — Prova Paulista (${bimestreLabel})`;
    regrasEspecificasModo = `DIRETRIZES ESPECÍFICAS DO MODO PREPARAÇÃO PARA PROVA PAULISTA:
- TODAS as ${totalQuestoesLote} questões devem abordar diretamente os CONTEÚDOS AVALIADOS e os DESCRITORES listados na matriz da Prova Paulista acima.
- Distribua as questões proporcionalmente ao peso percentual de cada AE na matriz da Prova Paulista e dê maior cobertura aos descritores de Prioridade 1 (P1), complementando com Prioridade 2 (P2) e Prioridade 3 (P3) nos níveis mais altos.
- Utilize textos-base curtos, situações-problema contextualizadas e gráficos/tabelas descritos quando pertinente, alinhados ao estilo da Prova Paulista.
- Preencha os campos "conteudoAvaliado" (conteúdo exato da matriz abordado na questão) e "prioridadeProvaPaulista" (ex.: "Prioridade 1", "Prioridade 2" ou "Prioridade 3").
- Em "orientacoesGerais", apresente dicas práticas de aplicação em formato de simulado e revisão de véspera focada nos descritores de maior peso da Prova Paulista.`;
    exemploCampoExtra = `      "conteudoAvaliado": "Conteúdo exato da matriz da Prova Paulista avaliado nesta questão",
      "prioridadeProvaPaulista": "Prioridade 1",`;
  } else if (modoAvaliacao === "objetos_conhecimento") {
    const baseObjetos = (objetosConhecimentoBase || plano.objetosConhecimento || "").trim();
    if (!baseObjetos) {
      throw new Error(
        "Nenhum Objeto de Conhecimento foi encontrado na Seção 3 ou na planilha de Escopo para gerar esta avaliação."
      );
    }

    objetivoPapel = `Você é um especialista em avaliação escolar formativa e somativa alinhado ao Currículo Paulista (SEDUC-SP) e à BNCC.
Seu objetivo é elaborar uma AVALIAÇÃO BIMESTRAL baseada nos OBJETOS DE CONHECIMENTO e APRENDIZAGENS ESSENCIAIS do bimestre, contendo ESTRITAMENTE ${totalQuestoesLote} QUESTÕES (numeradas de ${numeroInicial} a ${numeroFinal}, de um total de ${totalQuestoesProva}) em escala de dificuldade gradual.`;

    blocoBasePedagogica = `OBJETOS DE CONHECIMENTO E APRENDIZAGENS ESSENCIAIS DO BIMESTRE (${bimestreLabel}):\n${baseObjetos}`;
    tituloSugerido = `Avaliação dos Objetos de Conhecimento — ${bimestreLabel}`;
    regrasEspecificasModo = `DIRETRIZES ESPECÍFICAS DO MODO OBJETOS DE CONHECIMENTO:
- Cubra de forma equilibrada todos os Objetos de Conhecimento, Aprendizagens Essenciais e habilidades listados acima para o ${bimestreLabel}.
- Preencha "conteudoAvaliado" indicando qual Objeto de Conhecimento / AE do bimestre está sendo verificado naquela questão.
- Em "orientacoesGerais", oriente o professor sobre critérios de correção e acompanhamento da consolidação dos objetos do bimestre.`;
    exemploCampoExtra = `      "conteudoAvaliado": "Objeto de Conhecimento / AE do bimestre avaliado nesta questão",`;
  } else {
    const baseDiag = (aprendizagensNaoConsolidadas || plano.aprendizagensNaoConsolidadas || "").trim();
    if (!baseDiag) {
      throw new Error(
        "Nenhuma aprendizagem não consolidada foi selecionada ou preenchida na Seção 2 para gerar a avaliação diagnóstica de retomada."
      );
    }

    objetivoPapel = `Você é um especialista em avaliação pedagógica diagnóstica, psicometria educacional e recomposição de aprendizagens alinhado às diretrizes paulistas (SEDUC-SP, Prova Paulista, SARESP e BNCC).
Seu objetivo é elaborar uma AVALIAÇÃO DIAGNÓSTICA DE RETOMADA contendo ESTRITAMENTE ${totalQuestoesLote} QUESTÕES (numeradas de ${numeroInicial} a ${numeroFinal}, de um total de ${totalQuestoesProva}) em escala de DIFICULDADE GRADUAL, cobrindo as aprendizagens não consolidadas do bimestre ou ano anterior para diagnosticar com precisão as ações de retomada necessárias.`;

    blocoBasePedagogica = `APRENDIZAGENS NÃO CONSOLIDADAS (BIMESTRE OU ANO ANTERIOR) A DIAGNOSTICAR E RETOMAR:\n${baseDiag}`;
    tituloSugerido = `Avaliação Diagnóstica de Retomada e Recomposição — ${bimestreLabel}`;
    regrasEspecificasModo = `DIRETRIZES ESPECÍFICAS DO MODO DIAGNÓSTICO PARA RETOMADA:
- Cada questão deve ajudar o professor a diagnosticar ONDE está a dificuldade do estudante nas aprendizagens do bimestre ou ano anterior listadas acima.
- Os distratores devem mapear hipóteses e erros típicos de aprendizagem, explicados claramente em "justificativaPedagogica".
- Preencha OBRIGATORIAMENTE o campo "acaoRetomada" em cada questão com uma ação pedagógica concreta e prática (ex.: agrupamento produtivo, uso de material concreto/visual, resolução guiada passo a passo) para o professor aplicar com os estudantes que errarem aquela questão.
- Em "orientacoesGerais", inclua um plano objetivo de ações de retomada por faixa de desempenho (Nível 1 a Nível 4).`;
    exemploCampoExtra = `      "acaoRetomada": "Ação pedagógica prática recomendada para recompor esta habilidade caso o estudante erre a questão.",`;
  }

  const qtdDiscursivasMista = Math.max(1, Math.round(totalQuestoesLote * 0.3));
  const qtdObjetivasMista = totalQuestoesLote - qtdDiscursivasMista;

  let regrasFormatoQuestoes = "";
  let exemploTipoQuestao = "";

  if (formatoQuestoes === "discursiva") {
    regrasFormatoQuestoes = `FORMATO OBRIGATÓRIO DAS QUESTÕES — 100% DISCURSIVA (ABERTA):
- TODAS as ${totalQuestoesLote} questões DEVEM ser DISCURSIVAS ("tipo": "discursiva").
- NÃO inclua alternativas (NÃO gere letras A, B, C, D ou E, nem no enunciado nem no campo "alternativas").
- Em "respostaEsperadaOuGabarito", escreva a RESPOSTA ESPERADA COMPLETA e/ou resolução passo a passo que o estudante deve apresentar (NUNCA escreva "Alternativa A", "Alternativa B", "Letra C" ou similar!).
- Em "justificativaPedagogica", indique os critérios de correção (o que considerar como acerto pleno, parcial e erros comuns a observar).`;
    exemploTipoQuestao = `      "tipo": "discursiva",
      "respostaEsperadaOuGabarito": "Resposta esperada completa e objetiva com o raciocínio ou explicação esperada do estudante (sem mencionar letras de alternativa).",
      "justificativaPedagogica": "Critérios de correção: o que caracteriza resposta completa, parcial e quais erros conceituais observar."`;
  } else if (formatoQuestoes === "mista") {
    regrasFormatoQuestoes = `FORMATO OBRIGATÓRIO DAS QUESTÕES — MISTA (MÚLTIPLA ESCOLHA + DISCURSIVA):
- Elabore ${qtdObjetivasMista} questões de MÚLTIPLA ESCOLHA ("tipo": "multipla_escolha") nos níveis iniciais/intermediários e ${qtdDiscursivasMista} questões DISCURSIVAS ("tipo": "discursiva") nos níveis mais altos.
- Nas questões de "multipla_escolha": forneça OBRIGATORIAMENTE 4 alternativas (letras A, B, C, D) no campo "alternativas", e em "respostaEsperadaOuGabarito" indique a alternativa correta (ex.: "Alternativa B").
- Nas questões "discursiva": NÃO inclua "alternativas" (omita o campo ou deixe vazio), e em "respostaEsperadaOuGabarito" forneça a RESPOSTA ESPERADA COMPLETA passo a passo (NUNCA escreva "Alternativa A/B/C/D" em questão discursiva!).`;
    exemploTipoQuestao = `      "tipo": "multipla_escolha",
      "alternativas": [
        { "letra": "A", "texto": "Texto alternativa A" },
        { "letra": "B", "texto": "Texto alternativa B" },
        { "letra": "C", "texto": "Texto alternativa C" },
        { "letra": "D", "texto": "Texto alternativa D" }
      ],
      "respostaEsperadaOuGabarito": "Alternativa A (ou, quando tipo for discursiva, a resposta esperada completa sem letra de alternativa)",
      "justificativaPedagogica": "Explicação pedagógica do gabarito/distratores ou critérios de correção da resposta discursiva."`;
  } else {
    regrasFormatoQuestoes = `FORMATO OBRIGATÓRIO DAS QUESTÕES — 100% MÚLTIPLA ESCOLHA (OBJETIVA):
- TODAS as ${totalQuestoesLote} questões DEVEM ser de MÚLTIPLA ESCOLHA ("tipo": "multipla_escolha").
- TODA questão DEVE conter OBRIGATORIAMENTE 4 alternativas claras e plausíveis no campo "alternativas" com letras "A", "B", "C" e "D"${ehEnsinoMedio ? " (ou 5 alternativas A–E caso o professor peça)" : ""}.
- Em "respostaEsperadaOuGabarito", informe a alternativa correta (ex.: "Alternativa B").
- Em "justificativaPedagogica", explique por que a alternativa correta resolve o item e qual equívoco cada distrator revela.`;
    exemploTipoQuestao = `      "tipo": "multipla_escolha",
      "alternativas": [
        { "letra": "A", "texto": "Texto alternativa A" },
        { "letra": "B", "texto": "Texto alternativa B" },
        { "letra": "C", "texto": "Texto alternativa C" },
        { "letra": "D", "texto": "Texto alternativa D" }
      ],
      "respostaEsperadaOuGabarito": "Alternativa A",
      "justificativaPedagogica": "Explicação pedagógica do porquê a alternativa A é correta e qual equívoco conceitual os distratores revelam."`;
  }

  const blocoEvitarRepeticao =
    questoesExistentesResumo.length > 0
      ? `\nQUESTÕES JÁ EXISTENTES NA PROVA (NÃO REPITA OS MESMOS CENÁRIOS/ENUNCIADOS — CRIE QUESTÕES INÉDITAS COMPLEMENTARES):\n${questoesExistentesResumo
          .slice(-25)
          .map((q) => `- ${q}`)
          .join("\n")}\n`
      : "";

  const ai = new GoogleGenAI({ apiKey: chave });

  const regrasRecursosVisuaisPrompt = incluirRecursoVisual
    ? `- ENUNCIADO COMPLETO E AUTOSSUFICIENTE (OBRIGATÓRIO):
  * TODO enunciado DEVE trazer uma pergunta clara ou comando explícito completo (ex.: "Com base no infográfico acima, qual conclusão...", "Qual crítica social é expressa pelo anúncio apresentado?").
  * NUNCA escreva enunciados incompletos como "Analise a charge apresentada no quadro abaixo para responder à questão." sem formular a pergunta real!
- PROIBIDO FAZER REFERÊNCIA A IMAGEM, CHARGE OU RECURSO VISUAL INEXISTENTE:
  * NÃO crie questões que dependam de ilustrações ou desenhos que não existem.
  * Quando o descritor envolver gráficos, tabelas, infográficos, campanhas, tirinhas, charges ou linguagem verbal/não verbal, você DEVE OBRIGATORIAMENTE preencher "recursoVisual" com TODOS os dados ou a cena completa para que o estudante consiga determinar a resposta com 100% de clareza:
    - "infografico": rankings, campanhas ou dados temáticos (preencha "itens" com 3 a 5 itens contendo rotulo, valor, valorTexto, detalhe e destaque: true no item principal).
    - "grafico_barras" ou "grafico_pizza": gráficos quantitativos (preencha "itens" com rotulo, valor numérico e valorTexto com unidade).
    - "tabela": tabelas de dados ou quadros comparativos (preencha "colunas" e "linhas").
    - "quadro_texto": cartazes, anúncios, manchetes, notícias curtas ou tirinhas/charges integralmente descritas em "blocosTexto" (cada bloco contendo descrição concreta da cena visual + todas as falas/legendas entre aspas, ex.: "Cena: ... | Fala: '...'").
  * Como o "recursoVisual" é exibido ACIMA da pergunta, refira-se a ele sempre como "apresentado acima" ou "no quadro/infográfico/gráfico/tabela acima" (NUNCA escreva "abaixo").
  * Se a questão NÃO precisar de apoio visual, OMITA "recursoVisual" e inclua o texto-base completo (notícia, crônica, poema, propaganda ou diálogo) diretamente no enunciado.`
    : `- ENUNCIADO 100% AUTOSSUFICIENTE (OBRIGATÓRIO):
  * NÃO mencione infográficos, gráficos, tabelas, charges, cartuns, tirinhas ou imagens externas.
  * Inclua integralmente no próprio enunciado todo o texto-base, diálogo, dados numéricos ou cenário necessário E formule sempre uma pergunta completa e explícita para que o estudante consiga determinar a resposta com 100% de autonomia.`;

  const systemInstruction = `
${objetivoPapel}

INFORMAÇÕES DA TURMA:
- Ano Escolar / Série: ${plano.anoEscolar || "Ensino Fundamental"}
- Componente Curricular: ${plano.componenteCurricular || "Geral"}
- Bimestre: ${bimestreLabel}

${blocoBasePedagogica}
${blocoEvitarRepeticao}
${instrucoesPersonalizadas.trim() ? `INSTRUÇÕES ADICIONAIS DO PROFESSOR:\n${instrucoesPersonalizadas.trim()}\n` : ""}
${regrasEspecificasModo}

${regrasFormatoQuestoes}

ESCALA DE DIFICULDADE GRADUAL DA PROVA COMPLETA (${totalQuestoesProva} QUESTÕES — NESTE LOTE GERE SOMENTE AS QUESTÕES ${numeroInicial} A ${numeroFinal}):
1. ${formatarIntervaloQuestoes(dist.n1)} -> NÍVEL 1 (APOIO / BASE INICIAL):
   - Foco: Reconhecer, identificar termos, vocabulário básico, leitura direta de informação evidente ou procedimento direto com suporte claro.
2. ${formatarIntervaloQuestoes(dist.n2)} -> NÍVEL 2 (INTERMEDIÁRIO / EM DESENVOLVIMENTO):
   - Foco: Compreensão de regras simples, aplicação em contexto cotidiano curto, interpretação de tabelas/gráficos simples ou etapas sequenciais guiadas.
3. ${formatarIntervaloQuestoes(dist.n3)} -> NÍVEL 3 (ADEQUADO / ESPERADO):
   - Foco: Resolução autônoma de problemas da habilidade, análise de situações com múltiplos dados, inferência de sentido ou deduções lógicas da matéria.
4. ${formatarIntervaloQuestoes(dist.n4)} -> NÍVEL 4 (AVANÇADO / DOMÍNIO DO CONTEÚDO):
   - Foco: Raciocínio crítico, síntese, resolução de situações complexas, justificativa reflexiva ou conexão interdisciplinar/generalização conceitual.

REGRAS DE ESCRITA, NOTAÇÃO E RECURSOS VISUAIS (OBRIGATÓRIO):
- NÃO utilize comandos LaTeX nem barras invertidas (NUNCA escreva \\frac, \\sqrt, \\times, \\Delta, \\alpha, \\%, \\_, \\( ou \\)).
- Utilize sempre símbolos Unicode limpos e legíveis diretamente no texto: ×, ÷, √, Δ, π, α, β, →, ², ³, ≤, ≥, ≠, ≈, ±, °, % e frações simples como 3/4 ou (a + b)/2.
${regrasRecursosVisuaisPrompt}

FORMATO DE RESPOSTA OBRIGATÓRIO:
Você DEVE responder EXCLUSIVAMENTE em formato JSON VÁLIDO (sem comentários, sem crases extras ou texto fora do JSON).
O JSON deve ter rigorosamente a seguinte estrutura:

{
  "titulo": "${tituloSugerido}",
  "componenteCurricular": "${plano.componenteCurricular || "Geral"}",
  "anoEscolar": "${plano.anoEscolar || "Ensino Fundamental"}",
  "bimestre": "${bimestreLabel}",
  "orientacoesGerais": "Orientação pedagógica objetiva ao professor sobre a aplicação desta avaliação e os encaminhamentos após a correção.",
  "questoes": [
    {
      "numero": ${numeroInicial},
      "nivel": 1,
      "nivelRotulo": "Nível 1 - Apoio (Base Inicial)",
      "habilidadeOuDescritor": "Código e descrição da habilidade/descritor trabalhado nesta questão",
${exemploCampoExtra}
      "enunciado": "Texto claro e bem contextualizado do enunciado da questão...",
${exemploTipoQuestao}
    }
  ]
}
(Repita o objeto dentro de "questoes" até completar exatamente ${totalQuestoesLote} questões numeradas de ${numeroInicial} a ${numeroFinal}.)
`;

  const propriedadesQuestaoSchema: Record<string, any> = {
    numero: { type: Type.INTEGER },
    nivel: { type: Type.INTEGER },
    nivelRotulo: { type: Type.STRING },
    habilidadeOuDescritor: { type: Type.STRING },
    conteudoAvaliado: { type: Type.STRING },
    prioridadeProvaPaulista: { type: Type.STRING },
    enunciado: { type: Type.STRING },
    tipo: { type: Type.STRING },
    respostaEsperadaOuGabarito: { type: Type.STRING },
    justificativaPedagogica: { type: Type.STRING },
    acaoRetomada: { type: Type.STRING },
  };

  if (incluirRecursoVisual) {
    propriedadesQuestaoSchema.recursoVisual = SCHEMA_RECURSO_VISUAL;
  }

  const obrigatoriosQuestaoSchema = [
    "numero",
    "nivel",
    "nivelRotulo",
    "habilidadeOuDescritor",
    "enunciado",
    "tipo",
    "respostaEsperadaOuGabarito",
    "justificativaPedagogica",
  ];

  if (formatoQuestoes !== "discursiva") {
    propriedadesQuestaoSchema.alternativas = {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["letra", "texto"],
        properties: {
          letra: { type: Type.STRING },
          texto: { type: Type.STRING },
        },
      },
    };
    if (formatoQuestoes === "multipla_escolha") {
      obrigatoriosQuestaoSchema.push("alternativas");
    }
  }

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Gere agora exatamente ${totalQuestoesLote} questões (numeradas de ${numeroInicial} a ${numeroFinal}) para "${tituloSugerido}" no formato ${
              formatoQuestoes === "discursiva"
                ? "100% DISCURSIVO (sem alternativas e com resposta esperada completa)"
                : formatoQuestoes === "mista"
                  ? "MISTO (múltipla escolha e discursiva)"
                  : "100% MÚLTIPLA ESCOLHA (com alternativas A, B, C e D)"
            } em JSON válido.`,
          },
        ],
      },
    ],
    config: {
      systemInstruction,
      temperature: temperatura,
      maxOutputTokens: 8192,
      thinkingConfig: { thinkingBudget: 0 },
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        required: [
          "titulo",
          "componenteCurricular",
          "anoEscolar",
          "orientacoesGerais",
          "questoes",
        ],
        properties: {
          titulo: { type: Type.STRING },
          componenteCurricular: { type: Type.STRING },
          anoEscolar: { type: Type.STRING },
          bimestre: { type: Type.STRING },
          orientacoesGerais: { type: Type.STRING },
          questoes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              required: obrigatoriosQuestaoSchema,
              properties: propriedadesQuestaoSchema,
            },
          },
        },
      },
    },
  });

  const textoResposta = response.text || "";
  if (!textoResposta.trim()) {
    throw new Error("O Gemini não retornou dados para a avaliação.");
  }

  try {
    const parsed = parsearRespostaAvaliacaoJSON(textoResposta);

    const questoesNormalizadas: QuestaoAvaliacao[] = parsed.questoes.map((q, idx) => {
      const ehDiscursiva =
        formatoQuestoes === "discursiva" ||
        q.tipo === "discursiva" ||
        !q.alternativas ||
        q.alternativas.length === 0;

      const numeroFinalItem = numeroInicial + idx;
      const recursoNormalizado = normalizarRecursoVisual(q.recursoVisual);
      if (ehDiscursiva) {
        const respostaLimpa = (q.respostaEsperadaOuGabarito || "")
          .replace(/^(?:alternativa|gabarito|letra)\s*[a-e]\s*[:\-–—.]?\s*/i, "")
          .trim();
        return {
          ...q,
          numero: numeroFinalItem,
          tipo: "discursiva",
          alternativas: undefined,
          recursoVisual: recursoNormalizado,
          respostaEsperadaOuGabarito:
            respostaLimpa ||
            q.justificativaPedagogica ||
            "Conforme critérios pedagógicos descritos abaixo.",
        };
      }

      return {
        ...q,
        numero: numeroFinalItem,
        tipo: "multipla_escolha",
        recursoVisual: recursoNormalizado,
      };
    });

    return {
      ...parsed,
      questoes: questoesNormalizadas,
      modoAvaliacao,
      formatoQuestoes,
      bimestre: parsed.bimestre || bimestreLabel,
    };
  } catch (err: any) {
    console.error("Erro ao analisar JSON retornado pelo Gemini:", textoResposta);
    throw new Error(
      "Não foi possível processar a resposta da IA para gerar a avaliação. Tente novamente."
    );
  }
}

/**
 * Gera uma avaliação estruturada com Gemini (de 1 a 30 questões, com loteamento automático
 * acima de 12 questões para suportar provas de 20, 25 ou 30 questões sem perda de qualidade).
 */
export async function gerarSugestaoAvaliacaoGradual(
  params: ParamsGeracaoAvaliacao
): Promise<AvaliacaoDiagnosticaGerada> {
  const chave = (params.apiKey || obterGeminiApiKey()).trim();
  if (!chave) {
    throw new Error(
      "Chave da API do Gemini não configurada. Por favor, insira sua chave da API do Google Gemini."
    );
  }

  const {
    plano,
    modoAvaliacao = "diagnostico_retomada",
    formatoQuestoes = "multipla_escolha",
    quantidadeQuestoes = 10,
    aprendizagensNaoConsolidadas = "",
    objetosConhecimentoBase = "",
    contextoProvaPaulista = "",
    instrucoesPersonalizadas = "",
    numeroInicial = 1,
    questoesExistentesResumo = [],
    onProgresso,
  } = params;

  const totalSolicitado = Math.max(1, Math.min(30, Math.round(quantidadeQuestoes || 10)));
  const totalProvaCompleta = numeroInicial - 1 + totalSolicitado;
  const lotes = dividirEmLotesBalanceados(totalSolicitado, 5);

  let avaliacaoBase: AvaliacaoDiagnosticaGerada | null = null;
  const todasQuestoes: QuestaoAvaliacao[] = [];
  const resumosAcumulados = [...questoesExistentesResumo];
  let proximoNumero = numeroInicial;

  for (let i = 0; i < lotes.length; i++) {
    const tamanhoLote = lotes[i];
    const fimLote = proximoNumero + tamanhoLote - 1;
    if (lotes.length > 1) {
      onProgresso?.(
        `Gerando questões ${proximoNumero} a ${fimLote} de ${totalProvaCompleta}...`
      );
    } else {
      onProgresso?.(
        numeroInicial > 1
          ? `Gerando +${tamanhoLote} questões (${proximoNumero} a ${fimLote})...`
          : `Gerando ${tamanhoLote} ${tamanhoLote === 1 ? "questão" : "questões"}...`
      );
    }

    let resLote: AvaliacaoDiagnosticaGerada | null = null;
    let ultimoErro: unknown;
    const configuracoesTentativa = [
      { incluirRecursoVisual: true, temperatura: 0.55 },
      { incluirRecursoVisual: true, temperatura: 0.72 },
      { incluirRecursoVisual: false, temperatura: 0.65 },
    ];

    for (let tentativa = 0; tentativa < configuracoesTentativa.length; tentativa++) {
      try {
        resLote = await gerarLoteQuestoesAvaliacao({
          chave,
          plano,
          modoAvaliacao,
          formatoQuestoes,
          totalQuestoesLote: tamanhoLote,
          totalQuestoesProva: totalProvaCompleta,
          numeroInicial: proximoNumero,
          aprendizagensNaoConsolidadas,
          objetosConhecimentoBase,
          contextoProvaPaulista,
          instrucoesPersonalizadas,
          questoesExistentesResumo: resumosAcumulados,
          incluirRecursoVisual: configuracoesTentativa[tentativa].incluirRecursoVisual,
          temperatura: configuracoesTentativa[tentativa].temperatura,
        });
        break;
      } catch (err) {
        ultimoErro = err;
        if (tentativa < configuracoesTentativa.length - 1) {
          onProgresso?.(
            `Revalidando lote ${proximoNumero} a ${fimLote} de ${totalProvaCompleta}...`
          );
        }
      }
    }

    if (!resLote) {
      throw ultimoErro instanceof Error
        ? ultimoErro
        : new Error("Não foi possível gerar este lote de questões.");
    }

    if (!avaliacaoBase) {
      avaliacaoBase = resLote;
    }

    for (const qBruta of resLote.questoes) {
      let qAtual: QuestaoAvaliacao = {
        ...qBruta,
        numero: numeroInicial + todasQuestoes.length,
      };

      // Rede de segurança automática: se o enunciado citar gráfico/infográfico/tabela/charge/cartum sem recursoVisual, gera na hora
      if (
        !qAtual.recursoVisual &&
        REGEX_REFERENCIA_VISUAL_ENUNCIADO.test(qAtual.enunciado || "")
      ) {
        try {
          onProgresso?.(
            `Completando apoio visual da Questão ${qAtual.numero}...`
          );
          const recursoGerado = await gerarRecursoVisualParaQuestao({
            apiKey: chave,
            questao: qAtual,
            plano,
          });
          qAtual = { ...qAtual, recursoVisual: recursoGerado };
        } catch {
          // segue sem bloquear a geração da prova; o botão manual "Gerar recurso visual agora" permanece disponível
        }
      }

      qAtual = higienizarEnunciadoQuestao(qAtual);
      todasQuestoes.push(qAtual);
      const resumoCurto = `Q${qAtual.numero} (${qAtual.conteudoAvaliado || qAtual.habilidadeOuDescritor}): ${qAtual.enunciado.slice(0, 95).replace(/\s+/g, " ")}`;
      resumosAcumulados.push(resumoCurto);
    }

    proximoNumero = numeroInicial + todasQuestoes.length;
  }

  return {
    ...(avaliacaoBase as AvaliacaoDiagnosticaGerada),
    questoes: todasQuestoes,
    modoAvaliacao,
    formatoQuestoes,
  };
}

/**
 * Gera sob demanda um Recurso Visual (infográfico, gráfico de barras/pizza, tabela ou quadro de texto)
 * 100% coerente com o enunciado e o gabarito de uma questão específica.
 */
export async function gerarRecursoVisualParaQuestao(params: {
  apiKey?: string;
  questao: QuestaoAvaliacao;
  plano: LessonPlanState;
}): Promise<RecursoVisualQuestao> {
  const chave = (params.apiKey || obterGeminiApiKey()).trim();
  if (!chave) {
    throw new Error(
      "Chave da API do Gemini não configurada. Configure a chave no topo do sistema."
    );
  }

  const { questao, plano } = params;
  const ai = new GoogleGenAI({ apiKey: chave });

  const alternativasTexto = (questao.alternativas || [])
    .map((a) => `${a.letra}) ${a.texto}`)
    .join("\n");

  const systemInstruction = `
Você é um designer instrucional especialista em provas escolares paulistas (Prova Paulista / SARESP / ENEM).
Sua tarefa é criar o RECURSO VISUAL estruturado (infográfico, gráfico de barras, gráfico de pizza, tabela ou quadro de texto/tirinha) que acompanha e dá suporte real à questão informada.

REGRAS OBRIGATÓRIAS:
1. Analise o enunciado, as alternativas e o gabarito para escolher o melhor "tipo":
   - "infografico": rankings, campanhas educativas, consumo/dados com destaque visual (preencha "itens" com 3 a 5 itens contendo rotulo, valor numérico realista, valorTexto com unidade, detalhe e destaque: true no item chave).
   - "grafico_barras": comparações numéricas diretas (preencha "itens" com rotulo, valor numérico e valorTexto com unidade).
   - "grafico_pizza": distribuições percentuais que somam 100% (preencha "itens" com rotulo, valor numérico e valorTexto).
   - "tabela": dados organizados em linhas e colunas (preencha "colunas" e "linhas").
   - "quadro_texto": tirinha em quadros, charge/cartum descrito em cena completa + falas entre aspas, notícia curta, cartaz ou anúncio (preencha "blocosTexto" com todos os elementos visuais e verbais necessários para responder à questão com total clareza).
2. Os dados do recurso visual DEVEM ser 100% coerentes com o enunciado e confirmar sem ambiguidade a resposta correta, SEM entregar a resposta escrita literalmente quando a questão exige inferência implícita.
3. NÃO use barras invertidas nem comandos LaTeX. Use símbolos Unicode limpos (%, °, ², ×, →).
4. Responda EXCLUSIVAMENTE em JSON válido seguindo o schema.
`;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Componente: ${plano.componenteCurricular || "Geral"} | Ano/Série: ${plano.anoEscolar || ""}
Enunciado da questão:
${questao.enunciado}
${alternativasTexto ? `\nAlternativas:\n${alternativasTexto}` : ""}
Resposta/Gabarito: ${questao.respostaEsperadaOuGabarito}

Gere agora o JSON do recurso visual ideal para acompanhar esta questão.`,
          },
        ],
      },
    ],
    config: {
      systemInstruction,
      temperature: 0.45,
      maxOutputTokens: 4096,
      thinkingConfig: { thinkingBudget: 0 },
      responseMimeType: "application/json",
      responseSchema: SCHEMA_RECURSO_VISUAL,
    },
  });

  const texto = response.text || "";
  if (!texto.trim()) {
    throw new Error("A IA não retornou dados para o recurso visual.");
  }

  let parsed: RecursoVisualQuestao;
  try {
    parsed = JSON.parse(texto.trim());
  } catch {
    parsed = JSON.parse(sanitizarJsonLlm(texto));
  }

  const normalizado = normalizarRecursoVisual(parsed);
  if (!normalizado) {
    throw new Error("Não foi possível estruturar o recurso visual retornado pela IA.");
  }
  return normalizado;
}
