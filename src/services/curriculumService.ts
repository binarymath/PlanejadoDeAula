import { obterPlanilha, PlanilhaParseada } from "./sheetCache";
import curriculoLocal from "../config/curriculo_matematica.json";

export const CURRICULO_SHEET_ID = "";
export const CURRICULO_XLSX_URL = CURRICULO_SHEET_ID
  ? `https://docs.google.com/spreadsheets/d/${CURRICULO_SHEET_ID}/export?format=xlsx`
  : "";

export interface AulaCurriculoItem {
  id: string;
  anoEscolar: string;
  bimestre: string;
  aula: number;
  tituloAula?: string;
  conteudo: string;
  objetivos: string;
  habilidades: string;
  aprendizagemEssencial: string;
  descritorSaresp: string;
  prioridadeDescritor?: string;
  codigoDescritor?: string;
}

export interface DescritorVinculadoAula {
  descritor: DescritorProvaPaulista;
  /** "direto" quando há afinidade temática clara com o título/conteúdo/objetivo da aula; "ae" quando herdado da AE. */
  tipoVinculo: "direto" | "ae";
}

export interface AulaDoGrupoAE {
  numero: number;
  titulo?: string;
  conteudo: string;
  objetivos?: string;
  habilidades?: string[];
  compartilhadaCom?: string[];
  descritoresProvaPaulista?: DescritorVinculadoAula[];
  conteudosAvaliadosVinculados?: string[];
  descritoresDiretosColuna?: DescritorProvaPaulista[];
  conteudosDiretosColuna?: string[];
}

export interface DescritorProvaPaulista {
  prioridade: 1 | 2 | 3;
  nivel?: string;
  codigo?: string;
  descricao: string;
  textoOriginal: string;
}

export interface DadosProvaPaulistaAE {
  codigoAE: string;
  tituloAEOriginal?: string;
  questoes: number;
  totalQuestoesProva: number;
  percentualProva: number;
  prioridade1: DescritorProvaPaulista[];
  prioridade2: DescritorProvaPaulista[];
  prioridade3: DescritorProvaPaulista[];
  conteudosAvaliados: string[];
}

export interface ResumoProvaPaulista {
  abaUtilizada: string;
  /** "aba_prova_paulista" quando lido de aba dedicada "Prova Paulista-(Disciplina)"; "colunas_escopo" quando sintetizado de colunas de descritores da própria aba. */
  origem?: "aba_prova_paulista" | "colunas_escopo";
  totalQuestoesProva: number;
  somaQuestoesCalculada: number;
  pareamentoPorPrefixoTruncado?: boolean;
  anosDisponiveis: string[];
  bimestresDisponiveis: string[];
  totalAEsVinculadas: number;
  temDescritores: boolean;
  itensPorCodigoAE: Record<string, DadosProvaPaulistaAE>;
  itensPorTituloAE?: Record<string, DadosProvaPaulistaAE>;
  itensNaoVinculados?: DadosProvaPaulistaAE[];
}

export interface GrupoAprendizagemEssencial {
  id: string;
  codigoAE?: string;
  ordemNumerica?: number;
  aprendizagemEssencial: string;
  aulasCount: number;
  aulas: AulaDoGrupoAE[];
  conteudos: string[];
  habilidades: string[];
  descritoresSaresp: string[];
  provaPaulista?: DadosProvaPaulistaAE;
}

export interface OpcoesLeituraCurriculo {
  /** Quando true, restringe estritamente a busca às abas no formato "Escopo - (Disciplina)" (usado somente na Sessão 3). */
  somenteAbaEscopo?: boolean;
  /** Quando true, ignora o cache local e baixa a versão mais recente da planilha. */
  forcarAtualizacao?: boolean;
  /** URLs adicionais de planilhas configuradas para buscar a aba "Prova Paulista-(Disciplina)" caso a planilha ativa não a contenha. */
  urlsAlternativasProvaPaulista?: string[];
}

export interface ResultadoLeituraCurriculo {
  aulas: AulaCurriculoItem[];
  aulasSemAE: AulaCurriculoItem[];
  abaUtilizada: string;
  anosDisponiveis: string[];
  bimestresDisponiveis: string[];
  /** True quando a planilha contém uma aba dedicada de Prova Paulista para esta disciplina (mesmo sem matriz para o ano/bimestre atual). */
  possuiAbaProvaPaulista: boolean;
  /** True apenas quando há matriz da Prova Paulista efetivamente vinculável para o ano e bimestre selecionados. */
  possuiProvaPaulista: boolean;
  provaPaulista?: ResumoProvaPaulista;
}

export interface OpcoesFormatacaoObjetos {
  incluirConteudos?: boolean;
  incluirHabilidades?: boolean;
  incluirAulasCount?: boolean;
  incluirDescritoresProvaPaulista?: boolean;
  incluirConteudosProvaPaulista?: boolean;
}

interface MapaColunasCurriculo {
  headerIdx: number;
  ano: number;
  bimestre: number;
  numeroAula: number;
  tituloAula: number;
  conteudo: number;
  objetivos: number;
  habilidades: number;
  aprendizagemEssencial: number;
  descritorSaresp: number;
  prioridadeDescritor: number;
  codigoDescritor: number;
}

const REGEX_ABA_ESCOPO =
  /^\s*escopo(?:\s*[-–—−_:/|]?\s*(?:e\s+)?sequ[eê]ncia)?\s*(?:[-–—−_:/|]+\s*|\s+(?:de|da|do)\s+|\s+)?(.+?)\s*$/i;
const REGEX_ABA_ESCOPO_SUFIXO =
  /^\s*(.+?)\s*(?:[-–—−_:/|]+\s*escopo|\(\s*escopo\s*\))\s*$/i;
const REGEX_ABA_PROVA_PAULISTA =
  /^\s*(?:matriz\s*(?:da\s+)?)?(?:prova\s*paulista|pp)\s*(?:[-–—−_:/|]+\s*|\s+(?:de|da|do)\s+|\s+)(.+?)\s*$/i;
const REGEX_ABA_PROVA_PAULISTA_SUFIXO =
  /^\s*(.+?)\s*(?:[-–—−_:/|]+\s*(?:prova\s*paulista|pp)|\(\s*(?:prova\s*paulista|pp)\s*\))\s*$/i;

function ehAbaProvaPaulista(nomeAba: string): boolean {
  const bruto = String(nomeAba ?? "").trim();
  if (!bruto) return false;
  return (
    REGEX_ABA_PROVA_PAULISTA.test(bruto) ||
    REGEX_ABA_PROVA_PAULISTA_SUFIXO.test(bruto) ||
    /^\s*(?:matriz\s*(?:da\s+)?)?prova\s*paulista\s*$/i.test(bruto)
  );
}

const ALIASES_DISCIPLINA: Record<string, string> = {
  portugues: "linguaportuguesa",
  linguaportuguesa: "linguaportuguesa",
  linguaportugues: "linguaportuguesa",
  linguaportuguesaeliteratura: "linguaportuguesa",
  lp: "linguaportuguesa",
  ingles: "linguainglesa",
  linguainglesa: "linguainglesa",
  linguaingles: "linguainglesa",
  li: "linguainglesa",
  arte: "arte",
  artes: "arte",
  artesvisuais: "arte",
  educacaoartistica: "arte",
  edartistica: "arte",
  arteeducacaoartistica: "arte",
  matematica: "matematica",
  mat: "matematica",
  ciencia: "ciencias",
  ciencias: "ciencias",
  cienciasdanatureza: "ciencias",
  biologia: "biologia",
  bio: "biologia",
  fisica: "fisica",
  fis: "fisica",
  quimica: "quimica",
  quim: "quimica",
  filosofia: "filosofia",
  filo: "filosofia",
  sociologia: "sociologia",
  soc: "sociologia",
  geografia: "geografia",
  geo: "geografia",
  historia: "historia",
  hist: "historia",
  educacaofisica: "educacaofisica",
  edfisica: "educacaofisica",
  efisica: "educacaofisica",
};

function ehColisaoFisicaEdFisica(chaveA: string, chaveB: string): boolean {
  return (
    (chaveA === "fisica" && chaveB === "educacaofisica") ||
    (chaveA === "educacaofisica" && chaveB === "fisica")
  );
}

function ehColisaoDisciplinas(chaveA: string, chaveB: string): boolean {
  if (!chaveA || !chaveB) return false;
  if (ehColisaoFisicaEdFisica(chaveA, chaveB)) return true;

  const par = [chaveA, chaveB];
  const temCienciasPura = par.includes("ciencias");
  const temCienciasComposta = par.some(
    (c) =>
      c !== "ciencias" &&
      (c.startsWith("ciencias") || c.startsWith("ciencia"))
  );
  if (temCienciasPura && temCienciasComposta) return true;

  return false;
}

const SEGMENTOS_PADRAO_POR_DISCIPLINA: Record<string, ("ef" | "em")[]> = {
  ciencias: ["ef"],
  biologia: ["em"],
  fisica: ["em"],
  quimica: ["em"],
  filosofia: ["em"],
  sociologia: ["em"],
};

/**
 * Retorna os segmentos escolares padrão (BNCC / Currículo Paulista) de um componente curricular.
 * Usado como referência quando nenhuma planilha está conectada ou quando o componente não aparece nas abas.
 */
export function obterSegmentosPadraoComponente(
  componenteCurricular: string
): ("ef" | "em")[] {
  const chave = obterChaveCanonicaDisciplina(componenteCurricular);
  if (!chave) return ["ef", "em"];
  return SEGMENTOS_PADRAO_POR_DISCIPLINA[chave] || ["ef", "em"];
}

/**
 * Retorna os rótulos padrão de anos/séries para os segmentos informados.
 */
export function obterAnosPadraoPorSegmentos(
  segmentos: ("ef" | "em")[]
): string[] {
  const anos: string[] = [];
  if (segmentos.includes("ef")) {
    anos.push("6º Ano", "7º Ano", "8º Ano", "9º Ano");
  }
  if (segmentos.includes("em")) {
    anos.push("1ª Série", "2ª Série", "3ª Série");
  }
  return anos;
}

function limparSufixoCodigoDisciplina(nome: string): string {
  return nome
    .replace(/\s*\(\s*(?:oficial|vinculada|sistema|planilha)\s*\)\s*$/i, "")
    .replace(/\s*[-–]\s*\d+\s*$/, "")
    .replace(/\s*\(\s*\d+\s*\)\s*$/, "")
    .trim();
}

function normalizarNomeAba(nome: string): string {
  return limparSufixoCodigoDisciplina(nome)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function normalizarCabecalho(valor: unknown): string {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function obterChaveCanonicaDisciplina(nome: string): string {
  const normalizada = normalizarNomeAba(nome);
  return ALIASES_DISCIPLINA[normalizada] || normalizada;
}

/**
 * Extrai o nome da disciplina de uma aba no formato "Escopo - (Disciplina)" (ou variações como
 * "Escopo-Arte", "Escopo — Arte", "Escopo Sequência - Arte", "Arte - Escopo").
 * Opcionalmente também reconhece abas nomeadas diretamente com uma disciplina conhecida (ex.: "Arte"),
 * nunca capturando abas da Prova Paulista, anos escolares ou turmas.
 */
function extrairNomeDisciplinaDaAbaEscopo(
  nomeAba: string,
  incluirAbaDisciplinaDireta = true
): { nome: string; explicitaEscopo: boolean } | null {
  const bruto = String(nomeAba ?? "").trim();
  if (!bruto || ehAbaProvaPaulista(bruto)) return null;

  const limparExtracao = (texto: string): string => {
    let limpo = texto
      .replace(/^[-–—−_:/|\s]+/, "")
      .replace(/[-–—−_:/|\s]+$/, "")
      .trim();
    const entreParenteses = limpo.match(/^\((.+)\)$/);
    if (entreParenteses) {
      limpo = entreParenteses[1].trim();
    }
    limpo = limpo.replace(/^(?:de|da|do)\s+/i, "").trim();
    return limparSufixoCodigoDisciplina(limpo);
  };

  const matchPrefixo = bruto.match(REGEX_ABA_ESCOPO);
  const matchSufixo = !matchPrefixo ? bruto.match(REGEX_ABA_ESCOPO_SUFIXO) : null;
  const capturado = matchPrefixo?.[1] || matchSufixo?.[1];

  if (capturado) {
    const nomeLimpo = limparExtracao(capturado);
    const norm = normalizarNomeAba(nomeLimpo);
    if (
      nomeLimpo &&
      norm &&
      norm !== "escopo" &&
      norm !== "sequencia" &&
      norm !== "escoposequencia" &&
      !/^\d+[a-z]?$/.test(norm) &&
      !/^\d+o?ano$/.test(norm)
    ) {
      return { nome: nomeLimpo.toLocaleUpperCase("pt-BR"), explicitaEscopo: true };
    }
  }

  if (incluirAbaDisciplinaDireta) {
    const direto = limparSufixoCodigoDisciplina(bruto);
    const normDireto = normalizarNomeAba(direto);
    if (direto && normDireto && Boolean(ALIASES_DISCIPLINA[normDireto])) {
      return { nome: direto.toLocaleUpperCase("pt-BR"), explicitaEscopo: false };
    }
  }

  return null;
}

function encontrarAbaDisciplina(nomesAbas: string[], disciplina: string): string | undefined {
  const disciplinaNormalizada = normalizarNomeAba(disciplina);
  const disciplinaCanonica = obterChaveCanonicaDisciplina(disciplina);
  if (!disciplinaNormalizada) return undefined;

  // Nunca selecionar uma aba de Prova Paulista como aba de aulas/Escopo
  const abasElegiveis = nomesAbas.filter((nome) => !ehAbaProvaPaulista(nome));
  if (abasElegiveis.length === 0) return undefined;

  const buscaEscopo = encontrarAbaEscopoDisciplina(abasElegiveis, disciplina);
  if (buscaEscopo.abaEncontrada) return buscaEscopo.abaEncontrada;

  return abasElegiveis.find((nome) => normalizarNomeAba(nome) === disciplinaNormalizada)
    || abasElegiveis.find((nome) => {
      const semPrefixo = nome.replace(/^\s*escopo\s*[-–—−_:/|]?\s*/i, "");
      const canonica = obterChaveCanonicaDisciplina(semPrefixo);
      return Boolean(canonica) && canonica === disciplinaCanonica;
    })
    || abasElegiveis.find((nome) => {
      const semPrefixo = nome.replace(/^\s*escopo\s*[-–—−_:/|]?\s*/i, "");
      const canonica = obterChaveCanonicaDisciplina(semPrefixo);
      if (ehColisaoDisciplinas(disciplinaCanonica, canonica)) return false;
      const nomeNormalizado = normalizarNomeAba(nome);
      return Boolean(nomeNormalizado) && nomeNormalizado.length >= 4 && disciplinaNormalizada.length >= 4 && (
        nomeNormalizado.includes(disciplinaNormalizada)
        || disciplinaNormalizada.includes(nomeNormalizado)
        || nomeNormalizado.includes(disciplinaCanonica)
      );
    });
}

function encontrarAbaEscopoDisciplina(
  nomesAbas: string[],
  disciplina: string
): { abaEncontrada?: string; abasEscopoDisponiveis: string[] } {
  const entradasEscopo = nomesAbas
    .map((nomeAba) => {
      const extraida = extrairNomeDisciplinaDaAbaEscopo(nomeAba, false);
      if (!extraida) return null;
      return {
        nomeAba,
        sufixo: extraida.nome,
        sufixoNorm: normalizarNomeAba(extraida.nome),
        sufixoCanonico: obterChaveCanonicaDisciplina(extraida.nome),
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item && item.sufixoNorm));

  const abasEscopoDisponiveis = entradasEscopo.map((item) => item.nomeAba);
  const discNorm = normalizarNomeAba(disciplina);
  const discCanonica = obterChaveCanonicaDisciplina(disciplina);

  if (!discNorm) {
    return { abaEncontrada: undefined, abasEscopoDisponiveis };
  }

  const encontrada =
    entradasEscopo.find((e) => e.sufixoNorm === discNorm) ||
    entradasEscopo.find((e) => e.sufixoCanonico === discCanonica) ||
    entradasEscopo.find(
      (e) =>
        !ehColisaoDisciplinas(discCanonica, e.sufixoCanonico) &&
        e.sufixoNorm.length >= 4 &&
        discNorm.length >= 4 &&
        (e.sufixoNorm.includes(discNorm) ||
          discNorm.includes(e.sufixoNorm) ||
          e.sufixoCanonico.includes(discCanonica) ||
          discCanonica.includes(e.sufixoCanonico))
    );

  if (encontrada) {
    return {
      abaEncontrada: encontrada.nomeAba,
      abasEscopoDisponiveis,
    };
  }

  // Fallback seguro: aba nomeada diretamente com a disciplina (ex.: "Arte"), nunca "Prova Paulista"
  const abaDireta = nomesAbas.find((nomeAba) => {
    const extraida = extrairNomeDisciplinaDaAbaEscopo(nomeAba, true);
    if (!extraida || extraida.explicitaEscopo) return false;
    return (
      normalizarNomeAba(extraida.nome) === discNorm ||
      obterChaveCanonicaDisciplina(extraida.nome) === discCanonica
    );
  });

  return {
    abaEncontrada: abaDireta,
    abasEscopoDisponiveis,
  };
}

function mapearColunasCurriculo(rows: any[][]): MapaColunasCurriculo {
  const fallback: MapaColunasCurriculo = {
    headerIdx: 0,
    ano: 0,
    bimestre: 1,
    numeroAula: 2,
    tituloAula: -1,
    conteudo: 3,
    objetivos: 4,
    habilidades: 5,
    aprendizagemEssencial: 6,
    descritorSaresp: 7,
    prioridadeDescritor: -1,
    codigoDescritor: -1,
  };

  const headerIdx = rows.findIndex(
    (r) => Array.isArray(r) && r.some((cell) => String(cell ?? "").trim() !== "")
  );
  if (headerIdx < 0) return fallback;

  const headerNorm = rows[headerIdx].map(normalizarCabecalho);

  const mapa: MapaColunasCurriculo = {
    headerIdx,
    ano: -1,
    bimestre: -1,
    numeroAula: -1,
    tituloAula: -1,
    conteudo: -1,
    objetivos: -1,
    habilidades: -1,
    aprendizagemEssencial: -1,
    descritorSaresp: -1,
    prioridadeDescritor: -1,
    codigoDescritor: -1,
  };

  // Primeira passagem: colunas inequívocas (inclui "Número da Aula", "Prioridade do Descritor" e "Código do Descritor")
  headerNorm.forEach((h, idx) => {
    if (!h) return;
    if (
      mapa.ano === -1 &&
      (h === "ano" ||
        h.includes("ano escolar") ||
        h === "serie" ||
        ((/\bano\b/.test(h) || /\bserie\b/.test(h)) && !h.includes("anterior")))
    ) {
      mapa.ano = idx;
    } else if (mapa.bimestre === -1 && h.includes("bimestre")) {
      mapa.bimestre = idx;
    } else if (
      mapa.numeroAula === -1 &&
      ((h.includes("numero") && h.includes("aula")) ||
        h === "n aula" ||
        h === "no aula" ||
        h === "nº aula" ||
        h === "num aula")
    ) {
      mapa.numeroAula = idx;
    } else if (
      mapa.descritorSaresp === -1 &&
      (h.includes("prova paulista") || (h.includes("conteudo") && h.includes("avaliad")))
    ) {
      mapa.descritorSaresp = idx;
    } else if (mapa.conteudo === -1 && (h.includes("conteudo") || h.includes("objeto"))) {
      mapa.conteudo = idx;
    } else if (mapa.objetivos === -1 && h.includes("objetivo")) {
      mapa.objetivos = idx;
    } else if (mapa.habilidades === -1 && h.includes("habilidade")) {
      mapa.habilidades = idx;
    } else if (mapa.aprendizagemEssencial === -1 && h.includes("aprendizagem")) {
      mapa.aprendizagemEssencial = idx;
    } else if (mapa.prioridadeDescritor === -1 && h.includes("prioridade")) {
      mapa.prioridadeDescritor = idx;
    } else if (mapa.codigoDescritor === -1 && h.includes("codigo") && h.includes("descritor")) {
      mapa.codigoDescritor = idx;
    } else if (mapa.descritorSaresp === -1 && (h.includes("descritor") || h.includes("saresp"))) {
      mapa.descritorSaresp = idx;
    }
  });

  // Segunda passagem: diferencia coluna "Aula" como título (layout novo) vs. número (layout antigo)
  headerNorm.forEach((h, idx) => {
    if (!h) return;
    if (idx === mapa.numeroAula) return;
    if (h === "aula" || (h.includes("titulo") && h.includes("aula"))) {
      if (mapa.numeroAula === -1) {
        mapa.numeroAula = idx;
      } else if (mapa.tituloAula === -1) {
        mapa.tituloAula = idx;
      }
    }
  });

  const camposReconhecidos = [
    mapa.ano,
    mapa.bimestre,
    mapa.conteudo,
    mapa.habilidades,
    mapa.aprendizagemEssencial,
  ].filter((idx) => idx !== -1).length;

  if (camposReconhecidos < 2) {
    return fallback;
  }

  return mapa;
}

function lerCelulaTexto(row: any[], colIdx: number): string {
  if (colIdx < 0 || !row || colIdx >= row.length) return "";
  return String(row[colIdx] ?? "").trim();
}

export function extrairListaHabilidades(habilidadesTexto: string): string[] {
  if (!habilidadesTexto) return [];
  const vistos = new Set<string>();
  const lista: string[] = [];

  habilidadesTexto
    .split(/[;,\n]+/)
    .map((h) => h.trim())
    .filter((h) => h && h !== "-")
    .forEach((h) => {
      if (!vistos.has(h)) {
        vistos.add(h);
        lista.push(h);
      }
    });

  return lista;
}

function extrairListaConteudos(conteudoTexto: string): string[] {
  if (!conteudoTexto) return [];
  const vistos = new Set<string>();
  const lista: string[] = [];

  conteudoTexto
    .split(/[;\n]+/)
    .map((c) => c.trim())
    .filter((c) => c && c !== "-")
    .forEach((c) => {
      const chave = c.replace(/\.+$/, "").toLowerCase();
      if (!vistos.has(chave)) {
        vistos.add(chave);
        lista.push(c);
      }
    });

  return lista;
}

function detectarSegmentoEscolar(texto: string): "em" | "ef" | null {
  const norm = normalizarCabecalho(texto);
  if (!norm) return null;
  if (/\b(?:serie|series|em|ensino medio)\b/.test(norm) || /(?:^|[^\d])[123]\s*ª/.test(norm)) {
    return "em";
  }
  if (/\b(?:ef|fundamental)\b/.test(norm)) {
    return "ef";
  }
  const num = norm.match(/[1-9]/)?.[0];
  if (num && ["5", "6", "7", "8", "9"].includes(num)) return "ef";
  if (num && ["1", "2", "3"].includes(num)) return "em";
  if (/\bano\b/.test(norm)) return "ef";
  return null;
}

function correspondeAnoEscolar(anoLinha: string, anoSelecionado: string): boolean {
  if (!anoLinha || !anoSelecionado) return true;
  const numeroLinha = anoLinha.match(/[1-9]/)?.[0];
  const numeroSelecionado = anoSelecionado.match(/[1-9]/)?.[0];
  if (numeroLinha && numeroSelecionado && numeroLinha !== numeroSelecionado) {
    return false;
  }
  const segLinha = detectarSegmentoEscolar(anoLinha);
  const segSelecionado = detectarSegmentoEscolar(anoSelecionado);
  if (segLinha && segSelecionado && segLinha !== segSelecionado) {
    return false;
  }
  return true;
}

function normalizarRotuloAnoDisponivel(anoRaw: string): string {
  const num = anoRaw.match(/[1-9]/)?.[0];
  if (num) {
    return detectarSegmentoEscolar(anoRaw) === "em" ? `${num}ª Série` : `${num}º Ano`;
  }
  return anoRaw.trim();
}

function normalizarRotuloBimestreDisponivel(bimRaw: string): string {
  const num = bimRaw.match(/[1-4]/)?.[0];
  if (num) return `${num}º Bimestre`;
  return bimRaw.trim();
}

function normalizarUrlPlanilha(url: string): string {
  try {
    const parsedUrl = new URL(url);
    const publicado = parsedUrl.pathname.match(/\/spreadsheets\/d\/e\/([^/]+)/);
    if (publicado) {
      return `${parsedUrl.origin}/spreadsheets/d/e/${publicado[1]}/pub?output=xlsx`;
    }

    const planilha = parsedUrl.pathname.match(/\/spreadsheets\/d\/([^/]+)/);
    if (planilha && planilha[1] !== "e") {
      return `${parsedUrl.origin}/spreadsheets/d/${planilha[1]}/export?format=xlsx`;
    }
  } catch {
    return url;
  }

  return url;
}

interface SegmentoAE {
  chave: string;
  codigo?: string;
  ordem: number;
  texto: string;
}

/**
 * Desmembra AEs compostas (ex.: "AE1 - Desc 1 / AE5 - Desc 5") em unidades individuais
 * para evitar duplicação na lista e no Guia Bimestral.
 */
function desmembrarAprendizagensEssenciais(aeBruta: string): SegmentoAE[] {
  const texto = aeBruta.trim();
  if (!texto) return [];

  // Divide somente quando após "/" inicia explicitamente outro código "AE<n> -" ou "AE<n>:"
  const partes = texto
    .split(/\s*\/\s*(?=AE\s*\d+\s*[-–:])/i)
    .map((p) => p.trim())
    .filter(Boolean);

  const resultado: SegmentoAE[] = [];
  const chavesVistas = new Set<string>();

  partes.forEach((parte) => {
    const matchSimples = parte.match(/^(AE\s*\d+)\s*[-–:]\s*(.*)$/i);
    if (matchSimples) {
      const codigo = matchSimples[1].replace(/\s+/g, "").toUpperCase();
      const ordem = parseInt(codigo.replace(/\D/g, ""), 10) || 9999;
      const descricao = matchSimples[2].trim();
      const textoLimpo = descricao ? `${codigo} - ${descricao}` : codigo;
      if (!chavesVistas.has(codigo)) {
        chavesVistas.add(codigo);
        resultado.push({ chave: codigo, codigo, ordem, texto: textoLimpo });
      }
      return;
    }

    const matchCompostoUnico = parte.match(/^(AE\s*\d+(?:\s*\/\s*AE\s*\d+)+)\s*[-–:]\s*(.*)$/i);
    if (matchCompostoUnico) {
      const codigo = matchCompostoUnico[1].replace(/\s+/g, "").toUpperCase();
      const primeiroNum = codigo.match(/\d+/)?.[0];
      const ordem = primeiroNum ? parseInt(primeiroNum, 10) : 9999;
      const descricao = matchCompostoUnico[2].trim();
      const textoLimpo = descricao ? `${codigo} - ${descricao}` : codigo;
      if (!chavesVistas.has(codigo)) {
        chavesVistas.add(codigo);
        resultado.push({ chave: codigo, codigo, ordem, texto: textoLimpo });
      }
      return;
    }

    const chave = normalizarCabecalho(parte);
    if (chave && !chavesVistas.has(chave)) {
      chavesVistas.add(chave);
      resultado.push({ chave, ordem: 9999, texto: parte });
    }
  });

  return resultado;
}

interface MapaColunasProvaPaulista {
  headerIdx: number;
  ano: number;
  bimestre: number;
  totalQuestoes: number;
  aprendizagemEssencial: number;
  prioridade1: number;
  prioridade2: number;
  prioridade3: number;
  questoes: number;
  conteudosAvaliados: number;
  habilidadesEnemProvao: number;
}

function extrairDisciplinaDaAbaProvaPaulista(nomeAba: string): string | null {
  const bruto = String(nomeAba ?? "").trim();
  if (!bruto) return null;

  const matchPrefixo = bruto.match(REGEX_ABA_PROVA_PAULISTA);
  const matchSufixo = !matchPrefixo ? bruto.match(REGEX_ABA_PROVA_PAULISTA_SUFIXO) : null;
  const capturado = matchPrefixo?.[1] || matchSufixo?.[1];
  if (!capturado) return null;

  let limpo = capturado
    .replace(/^[-–—−_:/|\s]+/, "")
    .replace(/[-–—−_:/|\s]+$/, "")
    .trim();
  const entreParenteses = limpo.match(/^\((.+)\)$/);
  if (entreParenteses) {
    limpo = entreParenteses[1].trim();
  }
  limpo = limpo.replace(/^(?:de|da|do)\s+/i, "").trim();
  const extraido = limparSufixoCodigoDisciplina(limpo);
  return extraido ? extraido.toLocaleUpperCase("pt-BR") : null;
}

/**
 * Formata o nome de uma aba para exibição garantindo que o nome da disciplina apareça em CAIXA ALTA
 * (ex.: "Escopo-Arte" -> "Escopo-ARTE", "Prova Paulista - Arte" -> "Prova Paulista - ARTE", "Arte" -> "ARTE").
 */
export function formatarRotuloAbaDisciplina(nomeAba: string): string {
  const bruto = String(nomeAba ?? "").trim();
  if (!bruto) return "";

  const extraidaEscopo = extrairNomeDisciplinaDaAbaEscopo(bruto, true);
  if (extraidaEscopo) {
    if (!extraidaEscopo.explicitaEscopo) {
      return bruto.toLocaleUpperCase("pt-BR");
    }
    const matchPref = bruto.match(REGEX_ABA_ESCOPO);
    if (matchPref && matchPref[1]) {
      const idx = bruto.lastIndexOf(matchPref[1]);
      if (idx >= 0) {
        return (
          bruto.slice(0, idx) +
          matchPref[1].toLocaleUpperCase("pt-BR") +
          bruto.slice(idx + matchPref[1].length)
        );
      }
    }
    const matchSuf = bruto.match(REGEX_ABA_ESCOPO_SUFIXO);
    if (matchSuf && matchSuf[1]) {
      const idx = bruto.indexOf(matchSuf[1]);
      if (idx >= 0) {
        return (
          bruto.slice(0, idx) +
          matchSuf[1].toLocaleUpperCase("pt-BR") +
          bruto.slice(idx + matchSuf[1].length)
        );
      }
    }
  }

  const discPP = extrairDisciplinaDaAbaProvaPaulista(bruto);
  if (discPP) {
    const matchPref = bruto.match(REGEX_ABA_PROVA_PAULISTA);
    if (matchPref && matchPref[1]) {
      const idx = bruto.lastIndexOf(matchPref[1]);
      if (idx >= 0) {
        return (
          bruto.slice(0, idx) +
          matchPref[1].toLocaleUpperCase("pt-BR") +
          bruto.slice(idx + matchPref[1].length)
        );
      }
    }
    const matchSuf = bruto.match(REGEX_ABA_PROVA_PAULISTA_SUFIXO);
    if (matchSuf && matchSuf[1]) {
      const idx = bruto.indexOf(matchSuf[1]);
      if (idx >= 0) {
        return (
          bruto.slice(0, idx) +
          matchSuf[1].toLocaleUpperCase("pt-BR") +
          bruto.slice(idx + matchSuf[1].length)
        );
      }
    }
  }

  return bruto;
}

function encontrarAbaProvaPaulistaDisciplina(
  nomesAbas: string[],
  disciplina: string
): { nomeAba: string; pareamentoPorPrefixoTruncado: boolean } | undefined {
  const entradasPP = nomesAbas
    .map((nomeAba) => {
      const sufixo = extrairDisciplinaDaAbaProvaPaulista(nomeAba);
      if (!sufixo) return null;
      return {
        nomeAba,
        sufixoNorm: normalizarNomeAba(sufixo),
        sufixoCanonico: obterChaveCanonicaDisciplina(sufixo),
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item && item.sufixoNorm));

  const discNorm = normalizarNomeAba(disciplina);
  const discCanonica = obterChaveCanonicaDisciplina(disciplina);

  if (!discNorm || entradasPP.length === 0) return undefined;

  const exata =
    entradasPP.find((e) => e.sufixoNorm === discNorm) ||
    entradasPP.find((e) => e.sufixoCanonico === discCanonica);
  if (exata) {
    return { nomeAba: exata.nomeAba, pareamentoPorPrefixoTruncado: false };
  }

  // Suporte a nomes de aba truncados no limite de 31 caracteres do XLSX (ex.: "Prova Paulista-Língua Portugues")
  const truncada = entradasPP.find(
    (e) =>
      e.sufixoNorm.length >= 6 &&
      (discNorm.startsWith(e.sufixoNorm) || discCanonica.startsWith(e.sufixoNorm))
  );
  if (truncada) {
    return { nomeAba: truncada.nomeAba, pareamentoPorPrefixoTruncado: true };
  }

  const aproximada = entradasPP.find(
    (e) =>
      !ALIASES_DISCIPLINA[e.sufixoNorm] &&
      !ehColisaoFisicaEdFisica(discCanonica, e.sufixoCanonico) &&
      (e.sufixoNorm.includes(discNorm) ||
        discNorm.includes(e.sufixoNorm) ||
        e.sufixoCanonico.includes(discCanonica) ||
        discCanonica.includes(e.sufixoCanonico))
  );

  return aproximada
    ? { nomeAba: aproximada.nomeAba, pareamentoPorPrefixoTruncado: false }
    : undefined;
}

function mapearColunasProvaPaulista(rows: any[][]): MapaColunasProvaPaulista {
  const fallback: MapaColunasProvaPaulista = {
    headerIdx: 0,
    ano: 0,
    bimestre: 1,
    totalQuestoes: 2,
    aprendizagemEssencial: 3,
    prioridade1: 4,
    prioridade2: 5,
    prioridade3: 6,
    questoes: 7,
    conteudosAvaliados: 8,
    habilidadesEnemProvao: -1,
  };

  const headerIdx = rows.findIndex(
    (r) => Array.isArray(r) && r.some((cell) => String(cell ?? "").trim() !== "")
  );
  if (headerIdx < 0) return fallback;

  const headerNorm = rows[headerIdx].map(normalizarCabecalho);
  const mapa: MapaColunasProvaPaulista = {
    headerIdx,
    ano: -1,
    bimestre: -1,
    totalQuestoes: -1,
    aprendizagemEssencial: -1,
    prioridade1: -1,
    prioridade2: -1,
    prioridade3: -1,
    questoes: -1,
    conteudosAvaliados: -1,
    habilidadesEnemProvao: -1,
  };

  headerNorm.forEach((h, idx) => {
    if (!h) return;
    if (
      mapa.ano === -1 &&
      (h === "ano" ||
        h.includes("ano escolar") ||
        h === "serie" ||
        ((/\bano\b/.test(h) || /\bserie\b/.test(h)) && !h.includes("anterior")))
    ) {
      mapa.ano = idx;
    } else if (mapa.bimestre === -1 && h.includes("bimestre")) {
      mapa.bimestre = idx;
    } else if (mapa.totalQuestoes === -1 && h.includes("quantidade") && h.includes("quest")) {
      mapa.totalQuestoes = idx;
    } else if (mapa.aprendizagemEssencial === -1 && h.includes("aprendizagem")) {
      mapa.aprendizagemEssencial = idx;
    } else if (mapa.prioridade1 === -1 && h.includes("prioridade") && h.includes("1")) {
      mapa.prioridade1 = idx;
    } else if (mapa.prioridade2 === -1 && h.includes("prioridade") && h.includes("2")) {
      mapa.prioridade2 = idx;
    } else if (mapa.prioridade3 === -1 && h.includes("prioridade") && h.includes("3")) {
      mapa.prioridade3 = idx;
    } else if (mapa.questoes === -1 && (h === "questoes" || h === "questao")) {
      mapa.questoes = idx;
    } else if (mapa.conteudosAvaliados === -1 && (h.includes("conteudo") || h.includes("avaliad"))) {
      mapa.conteudosAvaliados = idx;
    } else if (
      mapa.habilidadesEnemProvao === -1 &&
      (h.includes("enem") ||
        h.includes("provao") ||
        (h.includes("habilidade") && h.includes("prioritari")))
    ) {
      mapa.habilidadesEnemProvao = idx;
    }
  });

  const reconhecidos = [
    mapa.ano,
    mapa.bimestre,
    mapa.aprendizagemEssencial,
    mapa.questoes,
    mapa.conteudosAvaliados,
  ].filter((idx) => idx !== -1).length;

  return reconhecidos < 2 ? fallback : mapa;
}

const REGEX_CODIGO_DESCRITOR_INICIO =
  /^(?:(\d+\s*(?:EF|EM))\s*[-–—]\s*)?(?:\(\s*)?(D\d+[A-Z]?|H\d+[A-Z]?|MP\d+|LP\d+|EF\d{2}[A-Z]{2}\d{2}[A-Z]?|EM\d{2}[A-Z]{2,3}\d{2,3}[A-Z]?)(?:\s*\))?\s*[:\-–—]?\s*(.*)$/i;

export function parsearDescritoresPrioridade(
  textoBruto: string,
  prioridade: 1 | 2 | 3
): DescritorProvaPaulista[] {
  if (!textoBruto) return [];

  // Divide por quebra de linha, por ";" (incluindo listas de códigos curtos como "H25; H16; H1; H4")
  // ou por início explícito de novo descritor (ex.: "9EF - D24:") na mesma linha
  const segmentos = textoBruto
    .split(
      /\r?\n+|(?:;\s*|(?<=\.)\s+)(?=(?:\d+\s*(?:EF|EM)\s*[-–—]\s*)?(?:\(\s*)?(?:D\d+[A-Z]?|H\d+[A-Z]?|MP\d+|LP\d+|EF\d{2}[A-Z]{2}\d{2}|EM\d{2}[A-Z]{2,3}\d{2,3})(?:\s*[:\-–—)]|\s*(?:;|,|$)))/i
    )
    .map((l) => l.replace(/^[•●▪▸\*]+\s*/, "").replace(/;\s*$/, "").trim())
    .filter((l) => l && l !== "-" && l !== "—" && l !== "–");

  const vistos = new Set<string>();
  const lista: DescritorProvaPaulista[] = [];

  segmentos.forEach((linha) => {
    const chave = linha.toLowerCase();
    if (vistos.has(chave)) return;
    vistos.add(chave);

    const match = linha.match(REGEX_CODIGO_DESCRITOR_INICIO);
    if (match && match[2]) {
      const codigo = match[2].toUpperCase();
      const descricao = (match[3] || "").trim() || linha;
      lista.push({
        prioridade,
        nivel: match[1] ? match[1].replace(/\s+/g, "").toUpperCase() : undefined,
        codigo,
        descricao,
        textoOriginal: linha,
      });
      return;
    }

    lista.push({
      prioridade,
      descricao: linha,
      textoOriginal: linha,
    });
  });

  return lista;
}

function parsearConteudosAvaliados(textoBruto: string): string[] {
  if (!textoBruto) return [];
  const vistos = new Set<string>();
  const lista: string[] = [];

  textoBruto
    .split(/\r?\n+|\s+(?=[•●▪▸]\s*)/)
    .map((l) => l.replace(/^[•●▪▸\-\*]+\s*/, "").trim())
    .filter((l) => l && l !== "-" && l !== "—" && l !== "–")
    .forEach((item) => {
      const chave = item.toLowerCase();
      if (!vistos.has(chave)) {
        vistos.add(chave);
        lista.push(item);
      }
    });

  return lista;
}

function extrairNumeroInteiroPositivo(valor: string): number | null {
  const limpo = valor.trim();
  if (!/^\d+$/.test(limpo)) return null;
  const num = parseInt(limpo, 10);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function extrairCodigoAESimples(textoAE: string): string | null {
  const m = textoAE.trim().match(/^(AE\s*\d+)/i);
  return m ? m[1].replace(/\s+/g, "").toUpperCase() : null;
}

function extrairTodosCodigosAE(textoAE: string): string[] {
  if (!textoAE) return [];
  const matches = textoAE.match(/\bAE\s*\d+/gi);
  if (!matches) return [];
  const vistos = new Set<string>();
  const lista: string[] = [];
  matches.forEach((m) => {
    const cod = m.replace(/\s+/g, "").toUpperCase();
    if (!vistos.has(cod)) {
      vistos.add(cod);
      lista.push(cod);
    }
  });
  return lista;
}

function parsearHabilidadesEnemProvao(textoBruto: string): {
  porCodigo: Map<string, DescritorProvaPaulista>;
  lista: DescritorProvaPaulista[];
} {
  const porCodigo = new Map<string, DescritorProvaPaulista>();
  const lista: DescritorProvaPaulista[] = [];
  if (!textoBruto) return { porCodigo, lista };

  const linhas = textoBruto
    .split(/\r?\n+|\s+(?=[•●▪▸]\s*)/)
    .map((l) => l.replace(/^[•●▪▸\-\*]+\s*/, "").trim())
    .filter((l) => l && l !== "-" && l !== "—" && l !== "–");

  linhas.forEach((linha) => {
    const match = linha.match(
      /^(?:(\d+\s*(?:EF|EM))\s*[-–—]\s*)?(D\d+[A-Z]?|H\d+[A-Z]?|MP\d+|LP\d+|EF\d{2}[A-Z]{2}\d{2}[A-Z]?|EM\d{2}[A-Z]{2,3}\d{2,3}[A-Z]?)\s*(?:\(\s*P\s*([123])\s*\))?\s*[:\-–—]\s*(.+)$/i
    );
    if (!match) return;

    const nivel = match[1] ? match[1].replace(/\s+/g, "").toUpperCase() : undefined;
    const codigo = match[2].toUpperCase();
    const prioridade = (match[3] ? Number(match[3]) : 1) as 1 | 2 | 3;
    const descricao = match[4].trim();
    if (!descricao) return;

    const item: DescritorProvaPaulista = {
      prioridade,
      nivel,
      codigo,
      descricao,
      textoOriginal: `${nivel ? `${nivel} - ` : ""}${codigo}: ${descricao}`,
    };

    const existente = porCodigo.get(codigo);
    if (!existente || item.descricao.length > existente.descricao.length) {
      porCodigo.set(codigo, item);
    }
    lista.push(item);
  });

  return { porCodigo, lista };
}

function enriquecerDescritoresComEnemProvao(
  p1: DescritorProvaPaulista[],
  p2: DescritorProvaPaulista[],
  p3: DescritorProvaPaulista[],
  textoEnemProvao: string
): {
  p1: DescritorProvaPaulista[];
  p2: DescritorProvaPaulista[];
  p3: DescritorProvaPaulista[];
} {
  if (!textoEnemProvao) return { p1, p2, p3 };
  const { porCodigo, lista } = parsearHabilidadesEnemProvao(textoEnemProvao);
  if (porCodigo.size === 0) return { p1, p2, p3 };

  const enriquecerLista = (
    origem: DescritorProvaPaulista[],
    prioridadeAlvo: 1 | 2 | 3
  ): DescritorProvaPaulista[] =>
    origem.map((d) => {
      if (!d.codigo) return d;
      const info = porCodigo.get(d.codigo.toUpperCase());
      if (!info) return d;
      const descricaoCurta =
        !d.descricao ||
        d.descricao.toUpperCase() === d.codigo.toUpperCase() ||
        d.descricao.length < info.descricao.length;
      if (!descricaoCurta) return d;
      return {
        ...d,
        prioridade: prioridadeAlvo,
        nivel: d.nivel || info.nivel,
        descricao: info.descricao,
        textoOriginal: `${d.nivel || info.nivel ? `${d.nivel || info.nivel} - ` : ""}${d.codigo}: ${info.descricao}`,
      };
    });

  const p1Enr = enriquecerLista(p1, 1);
  const p2Enr = enriquecerLista(p2, 2);
  const p3Enr = enriquecerLista(p3, 3);

  const codigosPresentes = new Set<string>();
  [...p1Enr, ...p2Enr, ...p3Enr].forEach((d) => {
    if (d.codigo) codigosPresentes.add(d.codigo.toUpperCase());
  });

  // Inclui habilidades da 10ª coluna que não tenham sido repetidas nas colunas P1–P3
  lista.forEach((extra) => {
    if (!extra.codigo) return;
    const cod = extra.codigo.toUpperCase();
    if (codigosPresentes.has(cod)) return;
    codigosPresentes.add(cod);
    if (extra.prioridade === 1) p1Enr.push(extra);
    else if (extra.prioridade === 2) p2Enr.push(extra);
    else p3Enr.push(extra);
  });

  return { p1: p1Enr, p2: p2Enr, p3: p3Enr };
}

function mesclarDescritores(
  atuais: DescritorProvaPaulista[],
  novos: DescritorProvaPaulista[]
): DescritorProvaPaulista[] {
  if (novos.length === 0) return atuais;
  const resultado = [...atuais];
  const indicePorChave = new Map<string, number>();

  const obterChave = (d: DescritorProvaPaulista): string =>
    d.codigo
      ? `cod:${d.codigo.toUpperCase()}`
      : `txt:${d.textoOriginal.toLowerCase()}`;

  resultado.forEach((d, idx) => {
    indicePorChave.set(obterChave(d), idx);
  });

  novos.forEach((d) => {
    const chave = obterChave(d);
    const idxExistente = indicePorChave.get(chave);
    if (idxExistente === undefined) {
      indicePorChave.set(chave, resultado.length);
      resultado.push(d);
    } else if (d.descricao.length > resultado[idxExistente].descricao.length) {
      resultado[idxExistente] = d;
    }
  });
  return resultado;
}

function mesclarConteudosLista(atuais: string[], novos: string[]): string[] {
  if (novos.length === 0) return atuais;
  const vistos = new Set(atuais.map((c) => c.toLowerCase()));
  const resultado = [...atuais];
  novos.forEach((c) => {
    const chave = c.toLowerCase();
    if (!vistos.has(chave)) {
      vistos.add(chave);
      resultado.push(c);
    }
  });
  return resultado;
}

function calcularModaPositiva(valores: number[]): number | null {
  if (valores.length === 0) return null;
  const freq = new Map<number, number>();
  let melhor = valores[0];
  let maiorFreq = 0;
  valores.forEach((v) => {
    const f = (freq.get(v) || 0) + 1;
    freq.set(v, f);
    if (f > maiorFreq) {
      maiorFreq = f;
      melhor = v;
    }
  });
  return melhor;
}

function lerResumoProvaPaulista(
  planilha: PlanilhaParseada,
  componenteCurricular: string,
  anoNorm: string,
  bimNumero: string
): ResumoProvaPaulista | undefined {
  const buscaPP = encontrarAbaProvaPaulistaDisciplina(planilha.sheetNames, componenteCurricular);
  if (!buscaPP) return undefined;
  const abaPP = buscaPP.nomeAba;

  const rows = planilha.sheets[abaPP];
  if (!rows || rows.length === 0) return undefined;

  const cols = mapearColunasProvaPaulista(rows);
  const anosSet = new Set<string>();
  const bimestresSet = new Set<string>();

  interface EntradaAcumuladaPP {
    codigoAE: string;
    tituloAEOriginal?: string;
    questoes: number;
    totalInformado: number | null;
    prioridade1: DescritorProvaPaulista[];
    prioridade2: DescritorProvaPaulista[];
    prioridade3: DescritorProvaPaulista[];
    conteudosAvaliados: string[];
  }

  const acumuladasPorCodigo = new Map<string, EntradaAcumuladaPP>();
  const acumuladasPorTitulo = new Map<string, EntradaAcumuladaPP>();
  const totaisValidos: number[] = [];

  // Forward-fill resiliente para células mescladas na exportação XLSX (Ano, Bimestre, Total, AE)
  let ultimoAno = "";
  let ultimoBimestre = "";
  let ultimoTotalInformado: number | null = null;
  let ultimaAE = "";

  rows.slice(cols.headerIdx + 1).forEach((r) => {
    if (!Array.isArray(r) || !r.some((c) => String(c ?? "").trim() !== "")) return;

    const anoCelula = lerCelulaTexto(r, cols.ano);
    const bimCelula = lerCelulaTexto(r, cols.bimestre);
    const aeCelula = lerCelulaTexto(r, cols.aprendizagemEssencial);
    const totalCelula = extrairNumeroInteiroPositivo(lerCelulaTexto(r, cols.totalQuestoes));

    if (anoCelula) {
      if (anoCelula !== ultimoAno) {
        ultimoAno = anoCelula;
        ultimoBimestre = "";
        ultimoTotalInformado = null;
        ultimaAE = "";
      }
    }
    if (bimCelula) {
      if (bimCelula !== ultimoBimestre) {
        ultimoBimestre = bimCelula;
        ultimoTotalInformado = null;
        ultimaAE = "";
      }
    }
    if (totalCelula !== null) {
      ultimoTotalInformado = totalCelula;
    }

    const anoEfetivo = anoCelula || ultimoAno;
    const bimEfetivo = bimCelula || ultimoBimestre;

    if (anoEfetivo) anosSet.add(normalizarRotuloAnoDisponivel(anoEfetivo));
    if (bimEfetivo) bimestresSet.add(normalizarRotuloBimestreDisponivel(bimEfetivo));

    const correspondeBim =
      bimEfetivo.includes(`${bimNumero}º`) ||
      bimEfetivo.includes(`${bimNumero}°`) ||
      bimEfetivo.match(/(?:^|\D)([1-4])(?:\s*[º°o]|\D|$)/i)?.[1] === bimNumero;

    if (!correspondeAnoEscolar(anoEfetivo, anoNorm) || !correspondeBim) return;

    const p1Bruto = parsearDescritoresPrioridade(lerCelulaTexto(r, cols.prioridade1), 1);
    const p2Bruto = parsearDescritoresPrioridade(lerCelulaTexto(r, cols.prioridade2), 2);
    const p3Bruto = parsearDescritoresPrioridade(lerCelulaTexto(r, cols.prioridade3), 3);
    const textoEnemProvao =
      cols.habilidadesEnemProvao >= 0 ? lerCelulaTexto(r, cols.habilidadesEnemProvao) : "";
    const { p1, p2, p3 } = enriquecerDescritoresComEnemProvao(
      p1Bruto,
      p2Bruto,
      p3Bruto,
      textoEnemProvao
    );
    const conteudos = parsearConteudosAvaliados(lerCelulaTexto(r, cols.conteudosAvaliados));
    const questoesLinha = extrairNumeroInteiroPositivo(lerCelulaTexto(r, cols.questoes)) ?? 0;

    const temConteudoOuDescritorNaLinha =
      p1.length > 0 || p2.length > 0 || p3.length > 0 || conteudos.length > 0 || questoesLinha > 0;
    const aeHerdadaDeMesclagem = !aeCelula && Boolean(ultimaAE);
    const aeEfetiva =
      aeCelula ||
      (temConteudoOuDescritorNaLinha
        ? ultimaAE || `Conteúdos Avaliados — ${normalizarRotuloBimestreDisponivel(bimEfetivo || `${bimNumero}º Bimestre`)}`
        : "");
    if (aeCelula) {
      ultimaAE = aeCelula;
    }
    if (!aeEfetiva) return;

    const totalEfetivo = totalCelula ?? ultimoTotalInformado;
    if (totalEfetivo !== null) {
      totaisValidos.push(totalEfetivo);
    }

    const mesclarNoMapa = (
      mapa: Map<string, EntradaAcumuladaPP>,
      chave: string,
      codigoDisplay: string
    ) => {
      const existente = mapa.get(chave);
      if (!existente) {
        mapa.set(chave, {
          codigoAE: codigoDisplay,
          tituloAEOriginal: aeEfetiva,
          questoes: questoesLinha,
          totalInformado: totalEfetivo,
          prioridade1: p1,
          prioridade2: p2,
          prioridade3: p3,
          conteudosAvaliados: conteudos,
        });
      } else {
        // Evita duplicar contagem de questões quando a linha é continuação de célula mesclada
        if (!aeHerdadaDeMesclagem && questoesLinha > 0) {
          existente.questoes += questoesLinha;
        } else if (existente.questoes === 0 && questoesLinha > 0) {
          existente.questoes = questoesLinha;
        }
        if (existente.totalInformado === null && totalEfetivo !== null) {
          existente.totalInformado = totalEfetivo;
        }
        if (aeEfetiva.length > (existente.tituloAEOriginal?.length || 0)) {
          existente.tituloAEOriginal = aeEfetiva;
        }
        existente.prioridade1 = mesclarDescritores(existente.prioridade1, p1);
        existente.prioridade2 = mesclarDescritores(existente.prioridade2, p2);
        existente.prioridade3 = mesclarDescritores(existente.prioridade3, p3);
        existente.conteudosAvaliados = mesclarConteudosLista(existente.conteudosAvaliados, conteudos);
      }
    };

    const codigosAE = extrairTodosCodigosAE(aeEfetiva);
    if (codigosAE.length > 0) {
      codigosAE.forEach((cod) => mesclarNoMapa(acumuladasPorCodigo, cod, cod));
    } else {
      const chaveTitulo = normalizarCabecalho(aeEfetiva);
      if (chaveTitulo) {
        mesclarNoMapa(acumuladasPorTitulo, chaveTitulo, aeEfetiva);
      }
    }
  });

  // Soma das questões usando entradas únicas (evita dupla contagem se houver código + título separados)
  const somaQuestoes =
    Array.from(acumuladasPorCodigo.values()).reduce((acc, item) => acc + item.questoes, 0) +
    Array.from(acumuladasPorTitulo.values()).reduce((acc, item) => acc + item.questoes, 0);

  const modaTotalInformado = calcularModaPositiva(totaisValidos);
  const totalQuestoesProva = modaTotalInformado ?? somaQuestoes;

  const itensPorCodigoAE: Record<string, DadosProvaPaulistaAE> = {};
  const itensPorTituloAE: Record<string, DadosProvaPaulistaAE> = {};
  let temDescritores = false;

  const finalizarEntrada = (item: EntradaAcumuladaPP): DadosProvaPaulistaAE => {
    if (
      item.prioridade1.length > 0 ||
      item.prioridade2.length > 0 ||
      item.prioridade3.length > 0
    ) {
      temDescritores = true;
    }

    const percentualProva =
      totalQuestoesProva > 0
        ? Math.round((item.questoes / totalQuestoesProva) * 100)
        : 0;

    return {
      codigoAE: item.codigoAE,
      tituloAEOriginal: item.tituloAEOriginal,
      questoes: item.questoes,
      totalQuestoesProva,
      percentualProva,
      prioridade1: item.prioridade1,
      prioridade2: item.prioridade2,
      prioridade3: item.prioridade3,
      conteudosAvaliados: item.conteudosAvaliados,
    };
  };

  acumuladasPorCodigo.forEach((item, chave) => {
    itensPorCodigoAE[chave] = finalizarEntrada(item);
  });
  acumuladasPorTitulo.forEach((item, chave) => {
    itensPorTituloAE[chave] = finalizarEntrada(item);
  });

  const anosDisponiveis = Array.from(anosSet).sort((a, b) =>
    a.localeCompare(b, "pt-BR", { numeric: true })
  );
  const bimestresDisponiveis = Array.from(bimestresSet).sort((a, b) =>
    a.localeCompare(b, "pt-BR", { numeric: true })
  );

  return {
    abaUtilizada: formatarRotuloAbaDisciplina(abaPP),
    origem: "aba_prova_paulista",
    totalQuestoesProva,
    somaQuestoesCalculada: somaQuestoes,
    pareamentoPorPrefixoTruncado: buscaPP.pareamentoPorPrefixoTruncado || undefined,
    anosDisponiveis,
    bimestresDisponiveis,
    totalAEsVinculadas:
      Object.keys(itensPorCodigoAE).length + Object.keys(itensPorTituloAE).length,
    temDescritores,
    itensPorCodigoAE,
    itensPorTituloAE: Object.keys(itensPorTituloAE).length > 0 ? itensPorTituloAE : undefined,
  };
}

function extrairPrioridadeNivel(texto: string): 1 | 2 | 3 {
  const m = texto.match(/[123]/);
  if (m?.[0] === "2") return 2;
  if (m?.[0] === "3") return 3;
  return 1;
}

function extrairDescritoresEConteudosDaLinhaAula(item: AulaCurriculoItem): {
  descritores: DescritorProvaPaulista[];
  conteudos: string[];
} {
  const conteudosBrutos = (item.descritorSaresp || "")
    .split(/\r?\n+|\s+\/\s+|;\s*/)
    .map((s) => s.replace(/^[•●▪▸\-\*]+\s*/, "").trim())
    .filter((s) => s && s !== "-" && s !== "—" && s !== "–");

  const conteudosUnicos: string[] = [];
  const vistosCont = new Set<string>();
  conteudosBrutos.forEach((c) => {
    const k = c.toLowerCase();
    if (!vistosCont.has(k)) {
      vistosCont.add(k);
      conteudosUnicos.push(c);
    }
  });

  const codigosBrutos = (item.codigoDescritor || "")
    .split(/\s*\/\s*|\r?\n+|;\s*/)
    .map((s) => s.trim())
    .filter((s) => s && s !== "-" && s !== "—" && s !== "–");

  const prioridadesBrutas = (item.prioridadeDescritor || "")
    .split(/\s*\/\s*|\r?\n+|;\s*/)
    .map((s) => s.trim())
    .filter((s) => s && s !== "-" && s !== "—" && s !== "–");

  const descritores: DescritorProvaPaulista[] = [];
  if (codigosBrutos.length > 0) {
    const vistosDesc = new Set<string>();
    codigosBrutos.forEach((codRaw, idx) => {
      const prioStr =
        prioridadesBrutas[idx] ||
        prioridadesBrutas[prioridadesBrutas.length - 1] ||
        "Prioridade 1";
      const prioridade = extrairPrioridadeNivel(prioStr);
      const match = codRaw.match(REGEX_CODIGO_DESCRITOR_INICIO);
      const nivel = match?.[1] ? match[1].replace(/\s+/g, "").toUpperCase() : undefined;
      const codigo = match?.[2] ? match[2].toUpperCase() : codRaw.toUpperCase();
      const descricaoEmparelhada =
        conteudosUnicos.length === codigosBrutos.length
          ? conteudosUnicos[idx]
          : conteudosUnicos[0] || codRaw;
      const chave = `${prioridade}|${codigo}`;
      if (!vistosDesc.has(chave)) {
        vistosDesc.add(chave);
        descritores.push({
          prioridade,
          nivel,
          codigo,
          descricao: descricaoEmparelhada,
          textoOriginal: `${nivel ? `${nivel} - ` : ""}${codigo}: ${descricaoEmparelhada}`,
        });
      }
    });
  }

  return { descritores, conteudos: conteudosUnicos };
}

/**
 * Sintetiza um ResumoProvaPaulista a partir das colunas de descritores/prioridades
 * presentes diretamente na aba de currículo (ex.: "Descritor SARESP", "Prioridade do Descritor",
 * "Código do Descritor"), quando não houver aba dedicada "Prova Paulista-(Disciplina)".
 */
function sintetizarResumoProvaPaulistaDasAulas(
  aulas: AulaCurriculoItem[],
  abaUtilizada: string,
  anosDisponiveis: string[],
  bimestresDisponiveis: string[]
): ResumoProvaPaulista | undefined {
  const temDados = aulas.some(
    (a) =>
      Boolean(a.descritorSaresp && a.descritorSaresp !== "-") ||
      Boolean(a.codigoDescritor && a.codigoDescritor !== "-")
  );
  if (!temDados) return undefined;

  const itensPorCodigoAE: Record<string, DadosProvaPaulistaAE> = {};
  const itensPorTituloAE: Record<string, DadosProvaPaulistaAE> = {};
  let temDescritores = false;

  const adicionarDescritorSemDuplicarCodigo = (
    lista: DescritorProvaPaulista[],
    novo: DescritorProvaPaulista
  ) => {
    const chaveNovo = novo.codigo
      ? `cod:${novo.prioridade}|${novo.codigo.toUpperCase()}`
      : `txt:${novo.textoOriginal.toLowerCase()}`;
    const existe = lista.some((d) => {
      const chaveExist = d.codigo
        ? `cod:${d.prioridade}|${d.codigo.toUpperCase()}`
        : `txt:${d.textoOriginal.toLowerCase()}`;
      return chaveExist === chaveNovo;
    });
    if (!existe) {
      lista.push(novo);
    }
  };

  aulas.forEach((aula) => {
    const { descritores, conteudos } = extrairDescritoresEConteudosDaLinhaAula(aula);
    if (descritores.length === 0 && conteudos.length === 0) return;

    const segmentosBrutos = desmembrarAprendizagensEssenciais(aula.aprendizagemEssencial);
    const segmentos =
      segmentosBrutos.length > 0
        ? segmentosBrutos
        : [
            {
              chave: "conteudos_avaliados_prova_paulista",
              codigo: undefined,
              ordem: 9999,
              texto: "Conteúdos Avaliados na Prova Paulista",
            },
          ];

    segmentos.forEach((seg) => {
      const destino = seg.codigo ? itensPorCodigoAE : itensPorTituloAE;
      const chave = seg.codigo || seg.chave;
      if (!chave) return;

      if (!destino[chave]) {
        destino[chave] = {
          codigoAE: seg.codigo || seg.texto,
          tituloAEOriginal: seg.texto,
          questoes: 0,
          totalQuestoesProva: 0,
          percentualProva: 0,
          prioridade1: [],
          prioridade2: [],
          prioridade3: [],
          conteudosAvaliados: [],
        };
      }

      const entrada = destino[chave];
      descritores.forEach((d) => {
        temDescritores = true;
        if (d.prioridade === 1) adicionarDescritorSemDuplicarCodigo(entrada.prioridade1, d);
        else if (d.prioridade === 2) adicionarDescritorSemDuplicarCodigo(entrada.prioridade2, d);
        else adicionarDescritorSemDuplicarCodigo(entrada.prioridade3, d);
      });
      entrada.conteudosAvaliados = mesclarConteudosLista(entrada.conteudosAvaliados, conteudos);
    });
  });

  const totalAEsVinculadas =
    Object.keys(itensPorCodigoAE).length + Object.keys(itensPorTituloAE).length;
  if (totalAEsVinculadas === 0) return undefined;

  return {
    abaUtilizada: formatarRotuloAbaDisciplina(abaUtilizada),
    origem: "colunas_escopo",
    totalQuestoesProva: 0,
    somaQuestoesCalculada: 0,
    anosDisponiveis,
    bimestresDisponiveis,
    totalAEsVinculadas,
    temDescritores,
    itensPorCodigoAE,
    itensPorTituloAE: Object.keys(itensPorTituloAE).length > 0 ? itensPorTituloAE : undefined,
  };
}

const STOPWORDS_PEDAGOGICAS = new Set([
  "para", "como", "com", "dos", "das", "nos", "nas", "uma", "uns", "umas",
  "que", "por", "pelo", "pela", "pelos", "pelas", "seu", "sua", "seus", "suas",
  "mais", "sobre", "entre", "partir", "diferentes", "diversos", "diversas",
  "meio", "atraves", "usando", "utilizando", "texto", "textos", "numero", "numeros",
  "problema", "problemas", "identificar", "reconhecer", "analisar", "compreender",
  "resolver", "estabelecer", "diferenciar", "interpretar", "efetuar", "calcular",
  "envolve", "envolvendo", "relacionar", "associar", "comparar", "utilizar",
  "representar", "informacao", "informacoes", "elementos", "partes", "forma",
  "formas", "outros", "outras", "mesmo", "mesma", "quando", "onde", "cada",
  "todo", "toda", "todos", "todas", "assim", "muito", "pode", "podem",
]);

const GRUPOS_CONCEITOS_DOMINIO: string[][] = [
  // Matemática
  ["reta numerica"],
  ["sistema de numeracao", "decimal", "decimais", "valor posicional", "ordens", "decimos", "centesimos", "milesimos"],
  ["fracao", "fracoes", "fracionaria", "fracionario", "equivalente", "equivalentes", "denominador", "denominadores"],
  ["operacoes", "adicao", "subtracao", "multiplicacao", "divisao", "potenciacao", "soma", "diferenca", "produto", "quociente"],
  ["porcentagem", "porcentagens", "percentual", "desconto", "acrescimo"],
  ["grafico", "graficos", "tabela", "tabelas", "dupla entrada", "estatistica"],
  ["perimetro", "area", "volume", "medida", "medidas", "grandeza", "grandezas", "comprimento", "massa", "capacidade"],
  ["angulo", "angulos", "triangulo", "triangulos", "poligono", "poligonos", "quadrilatero", "circunferencia", "simetria", "plano cartesiano", "coordenadas"],
  ["equacao", "equacoes", "expressao algebrica", "algebrica", "variavel", "incognita", "funcao", "proporcao", "proporcionalidade", "regra de tres"],
  // Língua Portuguesa
  ["material grafico", "nao verbal", "tirinha", "tirinhas", "quadrinhos", "meme", "memes", "propaganda", "anuncio", "imagem", "imagens", "visual", "multimodais", "charge"],
  ["pontuacao", "virgula", "ponto final", "exclamacao", "interrogacao", "travessao", "aspas", "notacoes"],
  ["implicita", "implicitas", "subentendida", "subentendidas", "inferir", "nuances"],
  ["explicita", "explicitas", "localizar"],
  ["tema", "assunto", "ideia principal", "partes principais", "secundarias"],
  ["finalidade", "funcao social", "proposito"],
  ["repeticao", "repeticoes", "substituicao", "substituicoes", "pronome", "pronomes", "referente", "coesao", "sinonimos", "antonimos"],
  ["causa", "consequencia", "consequencias"],
  ["efeito de sentido", "escolha de palavra", "palavras e expressoes", "ironia", "humor"],
  ["opiniao", "ponto de vista", "argumento", "argumentos", "tese"],
  // Ciências
  ["celula", "celulas", "celular", "organismo", "organismos", "tecido", "tecidos", "microscopio", "seres vivos", "unicelulares", "pluricelulares", "biosfera"],
  ["materia", "mistura", "misturas", "substancia", "substancias", "separacao", "transformacao quimica", "transformacoes quimicas", "fisica", "atomo", "atomos", "molecula", "moleculas", "materiais"],
  ["energia", "calor", "temperatura", "termica", "eletricidade", "circuito", "circuitos", "corrente eletrica", "combustivel", "combustiveis"],
  ["sistema solar", "planeta", "planetas", "terra", "lua", "eclipse", "rotacao", "translacao", "estacoes", "atmosfera", "efeito estufa", "camada de ozonio", "esfericidade", "eratostenes", "satelites", "sombras"],
  ["litosfera", "hidrosfera", "crosta", "manto", "nucleo", "campo magnetico", "bussola", "rochas", "igneas", "sedimentares", "metamorficas", "metamorfismo", "fosseis", "fossilizacao", "placas tectonicas", "vulcoes", "terremotos", "tsunamis"],
  ["ecossistema", "ecossistemas", "cadeia alimentar", "teia alimentar", "bioma", "biomas", "biodiversidade", "fotossintese", "decomposicao"],
  ["corpo humano", "sistema nervoso", "neuronio", "neuronios", "estimulos", "sistema digestorio", "respiratorio", "circulatorio", "locomotor", "reproducao", "puberdade", "vacina", "vacinacao", "imunizacao", "saude", "virus", "bacterias", "doencas"],
  ["genetica", "hereditariedade", "dna", "gene", "genes", "cromossomo", "evolucao", "selecao natural", "darwin", "lamarck"],
  ["onda", "ondas", "luz", "som", "radiacao", "eletromagnetica", "forca", "movimento", "gravidade", "maquinas simples"],
  // História
  ["fontes historicas", "tempo historico", "tempo cronologico", "calendario", "patrimonio", "patrimonio imaterial", "memoria", "arqueologia", "pre historia", "neolitico", "paleolitico", "sedentarizacao", "agricultura", "povoamento", "serra da capivara", "rotas migratorias"],
  ["antiguidade", "mesopotamia", "uruk", "jerico", "egito", "grecia", "roma", "imperio romano", "cidadania ateniense", "democracia grega", "civilizacoes"],
  ["idade media", "feudalismo", "feudo", "igreja medieval", "cruzadas", "bizantino", "islamismo"],
  ["renascimento", "humanismo", "reforma protestante", "contrarreforma", "grandes navegacoes", "expansao maritima", "rotas comerciais", "mercantilismo", "absolutismo"],
  ["colonizacao", "brasil colonia", "america portuguesa", "escravidao", "escravizados", "indigenas", "povos indigenas", "engenho", "mineracao", "bandeirantes"],
  ["iluminismo", "revolucao francesa", "revolucao industrial", "independencia", "imperio", "primeiro reinado", "segundo reinado", "abolicao", "republica"],
  ["guerra mundial", "guerra fria", "fascismo", "nazismo", "era vargas", "ditadura", "ditadura militar", "redemocratizacao", "direitos humanos", "constituicao"],
  // Geografia
  ["cartografia", "mapa", "mapas", "escala", "coordenadas geograficas", "latitude", "longitude", "paralelos", "meridianos", "fuso horario", "fusos horarios", "projecao cartografica", "projecoes cartograficas", "orientacao espacial", "paisagem", "lugar", "espaco geografico"],
  ["relevo", "hidrografia", "hidrosfera", "ciclo hidrologico", "bacia hidrografica", "clima", "climatico", "mudancas climaticas", "aquecimento global", "solsticios", "equinocios", "vegetacao", "solo", "placas tectonicas", "intemperismo", "erosao"],
  ["urbanizacao", "cidade", "cidades", "campo", "rural", "populacao", "demografia", "migracao", "migracoes", "desigualdade social"],
  ["globalizacao", "industria", "industrializacao", "revolucao industrial", "setor primario", "setor secundario", "setor terciario", "extrativismo", "agropecuaria", "agricultura", "pecuaria", "comercio", "servicos", "blocos economicos", "economia", "trabalho", "capitalismo"],
  ["geopolitica", "territorio", "tratados territoriais", "regionalizacao", "regioes brasileiras", "fronteira", "fronteiras", "estado nacao", "conflitos", "america latina", "africa", "europa", "asia", "oceania"],
  ["meio ambiente", "sustentabilidade", "desmatamento", "poluicao", "recursos naturais", "recursos hidricos", "impactos ambientais"],
  // Língua Inglesa
  ["reading", "comprehension", "skimming", "scanning", "cognatos", "cognatas", "cognates", "false friends", "inferencia lexical"],
  ["simple present", "simple past", "present continuous", "future", "going to", "will", "modal", "modals", "imperative", "verb to be", "action verbs", "verbo", "verbos"],
  ["linking words", "conectivos", "conjuncoes", "pronouns", "question words", "adjectives", "adverbs", "prepositions", "vocabulary", "vocabulario"],
  ["greetings", "saudacoes", "classroom", "rotina", "routine", "moradia", "preferences", "hobbies", "nationalities", "countries", "alphabet", "spelling", "forms", "formulario"],
  ["biography", "news", "headline", "poster", "infographic", "email", "comic", "lyrics", "interview", "review", "advertisement"],
  // Ensino Médio — Matemática
  ["funcao afim", "funcao quadratica", "funcao exponencial", "logaritmo", "logaritmos", "progressao aritmetica", "progressao geometrica", "trigonometria", "seno", "cosseno", "tangente", "matriz", "matrizes", "determinante", "probabilidade", "combinatoria", "analise combinatoria", "geometria espacial", "geometria analitica", "juros compostos", "matematica financeira"],
  // Ensino Médio — Física
  ["cinematica", "velocidade", "aceleracao", "mru", "mruv", "queda livre", "leis de newton", "dinamica", "inercia", "atrito", "trabalho mecanico", "energia cinetica", "energia potencial", "impulso", "quantidade de movimento", "gravitacao"],
  ["termodinamica", "termologia", "calorimetria", "dilatacao", "gases", "entropia", "maquinas termicas", "mudanca de estado"],
  ["optica", "reflexao", "refracao", "espelhos", "lentes", "ondulatoria", "frequencia", "comprimento de onda", "acustica", "efeito doppler"],
  ["eletrostatica", "eletrodinamica", "eletromagnetismo", "resistencia eletrica", "lei de ohm", "potencia eletrica", "campo eletrico", "inducao magnetica"],
  // Ensino Médio — Química
  ["modelos atomicos", "tabela periodica", "ligacao quimica", "ligacoes quimicas", "ionica", "covalente", "metalica", "polaridade", "forcas intermoleculares", "geometria molecular"],
  ["estequiometria", "mol", "massa molar", "reacoes quimicas", "balanceamento", "acidos", "bases", "sais", "oxidos", "ph", "solucoes", "concentracao", "termoquimica", "cinetica quimica", "equilibrio quimico", "eletroquimica", "quimica organica", "hidrocarbonetos"],
  // Ensino Médio — Biologia
  ["citologia", "organelas", "membrana plasmatica", "transporte celular", "mitose", "meiose", "divisao celular", "metabolismo", "respiracao celular", "fermentacao", "sintese proteica", "rna"],
  ["ecologia", "fluxo de energia", "ciclos biogeoquimicos", "relacoes ecologicas", "sucessao ecologica", "impacto ambiental", "taxonomia", "botanica", "zoologia", "fisiologia", "biotecnologia", "engenharia genetica"],
  // Ensino Médio — Filosofia e Sociologia
  ["filosofia", "mito", "logos", "pre socraticos", "socrates", "platao", "aristoteles", "epistemologia", "racionalismo", "empirismo", "etica", "moral", "estetica", "logica", "existencialismo", "contratualismo", "hobbes", "locke", "rousseau", "maquiavel", "kant"],
  ["sociologia", "socializacao", "cultura", "etnocentrismo", "relativismo cultural", "estratificacao", "desigualdade", "classe social", "durkheim", "fato social", "weber", "acao social", "marx", "mais valia", "alienacao", "cidadania", "estado", "democracia", "movimentos sociais", "industria cultural"],
];

function extrairTokensConceituais(texto: string): Set<string> {
  const norm = normalizarCabecalho(texto).replace(/[^a-z0-9\s]/g, " ");
  const tokens = new Set<string>();
  norm
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOPWORDS_PEDAGOGICAS.has(w))
    .forEach((w) => tokens.add(w));
  return tokens;
}

function contemTermoExato(textoNorm: string, termo: string): boolean {
  const escaped = termo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`).test(textoNorm);
}

function extrairGruposConceito(texto: string): Set<number> {
  const norm = normalizarCabecalho(texto).replace(/[^a-z0-9\s]/g, " ");
  const grupos = new Set<number>();
  GRUPOS_CONCEITOS_DOMINIO.forEach((termos, idxGrupo) => {
    if (termos.some((termo) => contemTermoExato(norm, termo))) {
      grupos.add(idxGrupo);
    }
  });
  return grupos;
}

function extrairCodigosHabilidadeDoTexto(texto: string): Set<string> {
  const codigos = new Set<string>();
  const matches = texto.match(/\b(?:EF\d{2}[A-Z]{2}\d{2}[A-Z]?|EM\d{2}[A-Z]{2,3}\d{2,3}[A-Z]?|D\d+[A-Z]?|H\d+[A-Z]?)\b/gi);
  if (matches) {
    matches.forEach((m) => codigos.add(m.toUpperCase()));
  }
  return codigos;
}

function vincularDescritoresNaAula(
  aula: AulaDoGrupoAE,
  todosDescritores: DescritorProvaPaulista[]
): DescritorVinculadoAula[] {
  if (todosDescritores.length === 0) return [];

  const habilidadesStr = (aula.habilidades || []).join(" ");
  const textoAula = `${aula.titulo || ""} ${aula.conteudo || ""} ${aula.objetivos || ""} ${habilidadesStr}`;
  const tokensAula = extrairTokensConceituais(textoAula);
  const gruposAula = extrairGruposConceito(textoAula);
  const codigosAula = extrairCodigosHabilidadeDoTexto(textoAula);

  const diretos: DescritorVinculadoAula[] = [];

  todosDescritores.forEach((desc) => {
    // Sinal 1: correspondência direta por código oficial (BNCC/SAEB/SARESP)
    if (desc.codigo && codigosAula.has(desc.codigo.toUpperCase())) {
      diretos.push({ descritor: desc, tipoVinculo: "direto" });
      return;
    }

    const tokensDesc = extrairTokensConceituais(desc.descricao);
    const gruposDesc = extrairGruposConceito(desc.descricao);

    let overlapTokens = 0;
    let temTokenDistintivo = false;
    tokensDesc.forEach((t) => {
      if (tokensAula.has(t)) {
        overlapTokens += 1;
        if (t.length >= 7) temTokenDistintivo = true;
      }
    });

    let overlapGrupos = 0;
    gruposDesc.forEach((g) => {
      if (gruposAula.has(g)) overlapGrupos += 1;
    });

    if (overlapGrupos > 0 || overlapTokens >= 2 || (overlapTokens === 1 && temTokenDistintivo)) {
      diretos.push({ descritor: desc, tipoVinculo: "direto" });
    }
  });

  if (diretos.length > 0) {
    return diretos;
  }

  // Sem correspondência lexical específica na aula: herda os descritores oficiais da AE
  return todosDescritores.map((descritor) => ({
    descritor,
    tipoVinculo: "ae",
  }));
}

function extrairNumerosAulaCitados(texto: string): number[] {
  if (!texto) return [];
  const numeros = new Set<number>();
  const regex = /\baulas?\s+([0-9]+(?:\s*(?:,|e|a|[-–—])\s*[0-9]+)*)/gi;
  let m: RegExpExecArray | null;

  while ((m = regex.exec(texto)) !== null) {
    const trecho = m[1];
    // Expande intervalos explícitos como "2 a 4" ou "2-4"
    const semIntervalos = trecho.replace(
      /(\d+)\s*(?:a|[-–—])\s*(\d+)/gi,
      (_full, iniStr, fimStr) => {
        const ini = parseInt(iniStr, 10);
        const fim = parseInt(fimStr, 10);
        if (Number.isFinite(ini) && Number.isFinite(fim) && fim >= ini && fim - ini <= 30) {
          for (let n = ini; n <= fim; n++) numeros.add(n);
        }
        return " ";
      }
    );
    const individuais = semIntervalos.match(/\d+/g);
    if (individuais) {
      individuais.forEach((nStr) => {
        const n = parseInt(nStr, 10);
        if (Number.isFinite(n) && n > 0) numeros.add(n);
      });
    }
  }

  return Array.from(numeros);
}

function vincularConteudosAvaliadosNaAula(
  aula: AulaDoGrupoAE,
  conteudosAvaliados: string[]
): string[] {
  if (conteudosAvaliados.length === 0) return [];

  const textoAula = `${aula.titulo || ""} ${aula.conteudo || ""} ${aula.objetivos || ""}`;
  const tokensAula = extrairTokensConceituais(textoAula);
  const gruposAula = extrairGruposConceito(textoAula);

  return conteudosAvaliados.filter((topico) => {
    // Sinal prioritário: quando o tópico cita explicitamente "(Aula 2)" ou "(Aulas 2, 3, 5)"
    const aulasCitadas = extrairNumerosAulaCitados(topico);
    if (aulasCitadas.length > 0) {
      return aulasCitadas.includes(aula.numero);
    }

    const tokensTopico = extrairTokensConceituais(topico);
    const gruposTopico = extrairGruposConceito(topico);

    for (const g of gruposTopico) {
      if (gruposAula.has(g)) return true;
    }

    let overlap = 0;
    let temDistintivo = false;
    tokensTopico.forEach((t) => {
      if (tokensAula.has(t)) {
        overlap += 1;
        if (t.length >= 7) temDistintivo = true;
      }
    });

    return overlap >= 2 || (overlap === 1 && temDistintivo);
  });
}

function localizarDadosProvaPaulistaParaGrupo(
  grupo: GrupoAprendizagemEssencial,
  provaPaulista: ResumoProvaPaulista
): { chaveUsada: string; dados: DadosProvaPaulistaAE } | null {
  // Nível 1: correspondência por código AE (suporta simples e compostas como AE1/AE2)
  const codigosCandidatos = extrairTodosCodigosAE(
    `${grupo.codigoAE || ""} ${grupo.aprendizagemEssencial || ""}`
  );
  for (const cod of codigosCandidatos) {
    const encontrado = provaPaulista.itensPorCodigoAE[cod];
    if (encontrado) {
      return { chaveUsada: `cod:${cod}`, dados: encontrado };
    }
  }

  // Nível 2: correspondência por título normalizado da AE (para matrizes sem prefixo AE1/AE2)
  const tituloGrupoNorm = normalizarCabecalho(
    grupo.aprendizagemEssencial.replace(/^AE\s*\d+\s*[-–—:]\s*/i, "")
  );
  if (tituloGrupoNorm && provaPaulista.itensPorTituloAE) {
    const exato = provaPaulista.itensPorTituloAE[tituloGrupoNorm];
    if (exato) {
      return { chaveUsada: `tit:${tituloGrupoNorm}`, dados: exato };
    }
    if (tituloGrupoNorm.length >= 12) {
      for (const [chaveTit, dados] of Object.entries(provaPaulista.itensPorTituloAE)) {
        if (chaveTit.length >= 12 && (chaveTit.includes(tituloGrupoNorm) || tituloGrupoNorm.includes(chaveTit))) {
          return { chaveUsada: `tit:${chaveTit}`, dados };
        }
      }
    }
  }

  // Nível 3: fallback por interseção de códigos BNCC/descritores quando a AE não usa numeração padrão
  if (grupo.habilidades.length > 0 && provaPaulista.itensPorTituloAE) {
    const habsGrupo = new Set(grupo.habilidades.map((h) => h.toUpperCase()));
    for (const [chaveTit, dados] of Object.entries(provaPaulista.itensPorTituloAE)) {
      const todosDesc = [...dados.prioridade1, ...dados.prioridade2, ...dados.prioridade3];
      if (todosDesc.some((d) => d.codigo && habsGrupo.has(d.codigo.toUpperCase()))) {
        return { chaveUsada: `tit:${chaveTit}`, dados };
      }
    }
  }

  return null;
}

/**
 * Vincula os dados da matriz da Prova Paulista (questões, descritores P1/P2/P3 e conteúdos avaliados)
 * a cada Aprendizagem Essencial agrupada do Escopo e a cada aula interna da AE.
 */
export function vincularProvaPaulistaAosGrupos(
  grupos: GrupoAprendizagemEssencial[],
  provaPaulista?: ResumoProvaPaulista
): GrupoAprendizagemEssencial[] {
  if (!provaPaulista) return grupos;
  const temItens =
    Object.keys(provaPaulista.itensPorCodigoAE).length > 0 ||
    Object.keys(provaPaulista.itensPorTituloAE || {}).length > 0;
  if (!temItens) return grupos;

  return grupos.map((grupo) => {
    const match = localizarDadosProvaPaulistaParaGrupo(grupo, provaPaulista);
    if (!match) return grupo;
    const dadosPP = match.dados;

    const todosDescritores = [
      ...dadosPP.prioridade1,
      ...dadosPP.prioridade2,
      ...dadosPP.prioridade3,
    ];

    const aulasEnriquecidas = grupo.aulas.map((aula) => {
      // Se a própria aula já possui descritores/conteúdos estruturados nas colunas da planilha, prioriza vínculo direto exato
      let descritoresAula: DescritorVinculadoAula[];
      if (aula.descritoresDiretosColuna && aula.descritoresDiretosColuna.length > 0 && todosDescritores.length > 0) {
        const diretosExatos: DescritorVinculadoAula[] = [];
        const vistos = new Set<string>();
        aula.descritoresDiretosColuna.forEach((dAula) => {
          const correspondente = todosDescritores.find(
            (dGrupo) =>
              (dAula.codigo &&
                dGrupo.codigo &&
                dAula.codigo.toUpperCase() === dGrupo.codigo.toUpperCase()) ||
              dAula.textoOriginal.toLowerCase() === dGrupo.textoOriginal.toLowerCase()
          );
          const alvo = correspondente || dAula;
          const chave = `${alvo.prioridade}|${alvo.codigo || ""}|${alvo.descricao}`;
          if (!vistos.has(chave)) {
            vistos.add(chave);
            diretosExatos.push({ descritor: alvo, tipoVinculo: "direto" });
          }
        });
        descritoresAula =
          diretosExatos.length > 0
            ? diretosExatos
            : vincularDescritoresNaAula(aula, todosDescritores);
      } else {
        descritoresAula = vincularDescritoresNaAula(aula, todosDescritores);
      }

      let conteudosVinculados: string[];
      if (
        provaPaulista.origem === "colunas_escopo" &&
        aula.conteudosDiretosColuna &&
        aula.conteudosDiretosColuna.length > 0
      ) {
        conteudosVinculados = aula.conteudosDiretosColuna.filter((c) =>
          dadosPP.conteudosAvaliados.some((item) => item.toLowerCase() === c.toLowerCase())
        );
        if (conteudosVinculados.length === 0) {
          conteudosVinculados = aula.conteudosDiretosColuna;
        }
      } else {
        conteudosVinculados = vincularConteudosAvaliadosNaAula(
          aula,
          dadosPP.conteudosAvaliados
        );
      }

      return {
        ...aula,
        descritoresProvaPaulista: descritoresAula,
        conteudosAvaliadosVinculados:
          conteudosVinculados.length > 0 ? conteudosVinculados : undefined,
      };
    });

    return {
      ...grupo,
      aulas: aulasEnriquecidas,
      provaPaulista: dadosPP,
    };
  });
}

/**
 * Retorna eventuais itens da matriz da Prova Paulista que não encontraram correspondência
 * direta nas AEs do Escopo daquele ano/bimestre, evitando perda silenciosa de informação.
 */
export function obterItensProvaPaulistaNaoVinculados(
  grupos: GrupoAprendizagemEssencial[],
  provaPaulista?: ResumoProvaPaulista
): DadosProvaPaulistaAE[] {
  if (!provaPaulista) return [];

  const chavesUsadas = new Set<string>();
  grupos.forEach((g) => {
    const match = localizarDadosProvaPaulistaParaGrupo(g, provaPaulista);
    if (match) chavesUsadas.add(match.chaveUsada);
  });

  const naoVinculados: DadosProvaPaulistaAE[] = [];
  Object.entries(provaPaulista.itensPorCodigoAE).forEach(([cod, dados]) => {
    if (!chavesUsadas.has(`cod:${cod}`)) {
      naoVinculados.push(dados);
    }
  });
  Object.entries(provaPaulista.itensPorTituloAE || {}).forEach(([tit, dados]) => {
    if (!chavesUsadas.has(`tit:${tit}`)) {
      naoVinculados.push(dados);
    }
  });

  return naoVinculados;
}

/**
 * Núcleo de leitura detalhada do currículo com suporte opcional à restrição estrita "Escopo - (Disciplina)".
 */
async function carregarCurriculoDetalhado(
  anoTexto: string,
  bimestreTexto: string,
  customUrl?: string,
  componenteCurricular?: string,
  opcoes: OpcoesLeituraCurriculo = {}
): Promise<ResultadoLeituraCurriculo> {
  // 1. Detectar o ano escolar
  const anoNorm = anoTexto || "";
  const abaAno = anoNorm.trim() ? normalizarRotuloAnoDisponivel(anoNorm) : "6º Ano";

  // 2. Detectar o bimestre
  const bimNorm = bimestreTexto || "1º Bimestre";
  const bimNumero = bimNorm.match(/([1234])/)?.[1] || "1";

  const rawUrl = (customUrl || CURRICULO_XLSX_URL).trim();
  const targetUrl = normalizarUrlPlanilha(rawUrl);

  // Tenta carregar da planilha remota se uma URL válida for configurada (cache compartilhado)
  let planilha: PlanilhaParseada | null = null;
  let erroLeitura: unknown;
  try {
    if (targetUrl) {
      planilha = await obterPlanilha(targetUrl, {
        forcar: Boolean(opcoes.forcarAtualizacao),
      });
    }
  } catch (err) {
    erroLeitura = err instanceof TypeError && /fetch/i.test(err.message)
      ? new Error("Falha ao buscar a planilha. Verifique se o link está acessível sem login e se a planilha foi compartilhada ou publicada na Web.")
      : err;
    console.warn("Erro ao ler planilha de currículo:", err);
  }

  if (planilha) {
    let abaDisciplina: string | undefined;

    if (componenteCurricular) {
      const buscarAba = (nomesAbas: string[]) => {
        if (opcoes.somenteAbaEscopo) {
          const buscaEscopo = encontrarAbaEscopoDisciplina(nomesAbas, componenteCurricular);
          // Se a planilha contém abas "Escopo - (Disciplina)", restringe estritamente a elas (nunca lê Prova Paulista)
          if (buscaEscopo.abasEscopoDisponiveis.length > 0) {
            return {
              aba: buscaEscopo.abaEncontrada,
              abasEscopoDisponiveis: buscaEscopo.abasEscopoDisponiveis,
              possuiAbasEscopo: true,
            };
          }
          // Se a planilha não possui nenhuma aba "Escopo - ..." (ex.: planilha clássica/vinculada com abas MATEMÁTICA, ARTE...),
          // faz fallback seguro entre abas que não sejam "Prova Paulista"
          const abasNaoProvaPaulista = nomesAbas.filter((n) => !ehAbaProvaPaulista(n));
          return {
            aba: encontrarAbaDisciplina(abasNaoProvaPaulista, componenteCurricular),
            abasEscopoDisponiveis: [] as string[],
            possuiAbasEscopo: false,
          };
        }
        return {
          aba: encontrarAbaDisciplina(nomesAbas, componenteCurricular),
          abasEscopoDisponiveis: [] as string[],
          possuiAbasEscopo: false,
        };
      };

      let resultadoBusca = buscarAba(planilha.sheetNames);

      // Se a aba não existir na cópia em cache (ou se o cache não tiver abas Escopo), revalida uma vez na rede
      if (
        (!resultadoBusca.aba || (opcoes.somenteAbaEscopo && !resultadoBusca.possuiAbasEscopo)) &&
        !opcoes.forcarAtualizacao &&
        targetUrl
      ) {
        try {
          const planilhaAtualizada = await obterPlanilha(targetUrl, { forcar: true });
          if (planilhaAtualizada) {
            planilha = planilhaAtualizada;
            resultadoBusca = buscarAba(planilha.sheetNames);
          }
        } catch (errRevalidacao) {
          console.warn("Falha ao revalidar planilha na rede:", errRevalidacao);
        }
      }

      abaDisciplina = resultadoBusca.aba;

      if (!abaDisciplina) {
        if (opcoes.somenteAbaEscopo && resultadoBusca.possuiAbasEscopo) {
          throw new Error(
            `Não foi encontrada uma aba "Escopo - ${limparSufixoCodigoDisciplina(componenteCurricular).toLocaleUpperCase("pt-BR")}" para esta disciplina. Abas de Escopo disponíveis: ${resultadoBusca.abasEscopoDisponiveis.map(formatarRotuloAbaDisciplina).join(", ")}.`
          );
        }
        throw new Error(
          `Não foi encontrada uma aba para a disciplina "${componenteCurricular.toLocaleUpperCase("pt-BR")}". Abas disponíveis: ${planilha.sheetNames.map(formatarRotuloAbaDisciplina).join(", ")}.`
        );
      }
    }

    const sheetName = abaDisciplina || abaAno;
    const rows = planilha.sheets[sheetName];
    if (rows) {
      const cols = mapearColunasCurriculo(rows);
      const itens: AulaCurriculoItem[] = [];
      const aulasSemAE: AulaCurriculoItem[] = [];
      const anosSet = new Set<string>();
      const bimestresSet = new Set<string>();

      // Forward-fill resiliente para células em branco/mescladas de Ano e Bimestre no Escopo
      let ultimoAnoEscopo = "";
      let ultimoBimEscopo = "";

      rows.slice(cols.headerIdx + 1).forEach((r, idx) => {
        if (!Array.isArray(r) || !r.some((c) => String(c ?? "").trim() !== "")) return;

        const anoCelula = lerCelulaTexto(r, cols.ano);
        const bimCelula = lerCelulaTexto(r, cols.bimestre);

        if (anoCelula) {
          if (anoCelula !== ultimoAnoEscopo) {
            ultimoAnoEscopo = anoCelula;
            if (!bimCelula) {
              ultimoBimEscopo = "";
            }
          }
        }
        if (bimCelula) {
          ultimoBimEscopo = bimCelula;
        }

        const anoRow = anoCelula || ultimoAnoEscopo;
        const bimRow = bimCelula || ultimoBimEscopo;

        if (anoRow) anosSet.add(normalizarRotuloAnoDisponivel(anoRow));
        if (bimRow) bimestresSet.add(normalizarRotuloBimestreDisponivel(bimRow));

        const correspondeBim = bimRow.includes(`${bimNumero}º`) || bimRow.match(/\b([1-4])\b/)?.[1] === bimNumero;

        // Evita que linhas sem ano identificável vazem para todos os anos escolares
        const anoCompativel =
          anoRow ? correspondeAnoEscolar(anoRow, anoNorm) : !anoNorm.trim();

        if (anoCompativel && correspondeBim) {
          const numeroBruto = lerCelulaTexto(r, cols.numeroAula);
          const numeroMatch = numeroBruto.match(/\d+/);
          const numeroAula = numeroMatch ? Number(numeroMatch[0]) : idx + 1;
          let tituloAula = lerCelulaTexto(r, cols.tituloAula);
          let conteudo = lerCelulaTexto(r, cols.conteudo);

          // Em planilhas de 7 colunas (ex.: Ensino Médio) sem coluna "Aula" separada,
          // o título e o detalhamento vêm juntos em "Conteúdo" separados por " — "
          if (!tituloAula && conteudo.includes(" — ")) {
            const idxSep = conteudo.indexOf(" — ");
            const parteTitulo = conteudo.slice(0, idxSep).trim();
            const parteConteudo = conteudo.slice(idxSep + 3).trim();
            if (parteTitulo && parteConteudo) {
              tituloAula = parteTitulo;
              conteudo = parteConteudo;
            }
          }

          const objetivos = lerCelulaTexto(r, cols.objetivos);
          const habilidades = lerCelulaTexto(r, cols.habilidades);
          const aprendizagemEssencial = lerCelulaTexto(r, cols.aprendizagemEssencial);
          const descritorSaresp = lerCelulaTexto(r, cols.descritorSaresp);
          const prioridadeDescritor = lerCelulaTexto(r, cols.prioridadeDescritor);
          const codigoDescritor = lerCelulaTexto(r, cols.codigoDescritor);

          const item: AulaCurriculoItem = {
            id: `${sheetName}_${idx + 1}`,
            anoEscolar: anoRow || abaAno,
            bimestre: bimRow,
            aula: numeroAula,
            tituloAula: tituloAula || undefined,
            conteudo,
            objetivos,
            habilidades,
            aprendizagemEssencial,
            descritorSaresp,
            prioridadeDescritor: prioridadeDescritor || undefined,
            codigoDescritor: codigoDescritor || undefined,
          };

          itens.push(item);
          if (!aprendizagemEssencial) {
            aulasSemAE.push(item);
          }
        }
      });

      const anosDisponiveis = Array.from(anosSet).sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
      const bimestresDisponiveis = Array.from(bimestresSet).sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));

      // 1) Tenta cruzar com a aba "Prova Paulista - (Disciplina)" na planilha ativa
      let provaPaulista: ResumoProvaPaulista | undefined =
        opcoes.somenteAbaEscopo && componenteCurricular
          ? lerResumoProvaPaulista(planilha, componenteCurricular, anoNorm, bimNumero)
          : undefined;

      // 2) Se a planilha ativa não tiver a aba Prova Paulista (ou não tiver matriz para este período),
      // busca automaticamente nas demais planilhas de currículo configuradas (ex.: planilha de Escopo memorizada)
      if (
        opcoes.somenteAbaEscopo &&
        componenteCurricular &&
        (!provaPaulista || provaPaulista.totalAEsVinculadas === 0) &&
        opcoes.urlsAlternativasProvaPaulista &&
        opcoes.urlsAlternativasProvaPaulista.length > 0
      ) {
        const vistas = new Set<string>([targetUrl]);
        for (const rawAlt of opcoes.urlsAlternativasProvaPaulista) {
          const urlAlt = normalizarUrlPlanilha((rawAlt || "").trim());
          if (!urlAlt || vistas.has(urlAlt)) continue;
          vistas.add(urlAlt);
          try {
            const planilhaAlt = await obterPlanilha(urlAlt, {
              forcar: Boolean(opcoes.forcarAtualizacao),
            });
            const resumoAlt = lerResumoProvaPaulista(
              planilhaAlt,
              componenteCurricular,
              anoNorm,
              bimNumero
            );
            if (resumoAlt && resumoAlt.totalAEsVinculadas > 0) {
              provaPaulista = resumoAlt;
              break;
            }
            if (resumoAlt && !provaPaulista) {
              provaPaulista = resumoAlt;
            }
          } catch {
            // Falha silenciosa em URLs alternativas para não bloquear a leitura principal
          }
        }
      }

      // 3) Se não houver matriz ativa de aba "Prova Paulista-(Disciplina)", mas a própria aba tiver
      // colunas de Descritor SARESP / Prioridade / Código do Descritor, sintetiza a matriz por aula
      if (
        opcoes.somenteAbaEscopo &&
        (!provaPaulista || provaPaulista.totalAEsVinculadas === 0) &&
        itens.length > 0
      ) {
        const sintetizado = sintetizarResumoProvaPaulistaDasAulas(
          itens,
          sheetName,
          anosDisponiveis,
          bimestresDisponiveis
        );
        if (sintetizado) {
          provaPaulista = sintetizado;
        }
      }

      const possuiAbaProvaPaulista = Boolean(provaPaulista);
      const possuiMatrizNoPeriodo = Boolean(provaPaulista && provaPaulista.totalAEsVinculadas > 0);

      return {
        aulas: itens,
        aulasSemAE,
        abaUtilizada: formatarRotuloAbaDisciplina(sheetName),
        anosDisponiveis,
        bimestresDisponiveis,
        possuiAbaProvaPaulista,
        possuiProvaPaulista: possuiMatrizNoPeriodo,
        provaPaulista,
      };
    }
  }

  if (componenteCurricular && erroLeitura) {
    throw erroLeitura;
  }

  // Sem uma leitura válida da aba da disciplina, não use o catálogo local exclusivo de Matemática.
  if (componenteCurricular) {
    return {
      aulas: [],
      aulasSemAE: [],
      abaUtilizada: "",
      anosDisponiveis: [],
      bimestresDisponiveis: [],
      possuiAbaProvaPaulista: false,
      possuiProvaPaulista: false,
    };
  }

  // Se não foi informada ou conectada nenhuma planilha, não traz dados pré-definidos
  if (!targetUrl) {
    return {
      aulas: [],
      aulasSemAE: [],
      abaUtilizada: "",
      anosDisponiveis: [],
      bimestresDisponiveis: [],
      possuiAbaProvaPaulista: false,
      possuiProvaPaulista: false,
    };
  }

  // Fallback nos dados locais catalogados somente se o usuário estava tentando ler uma planilha existente
  const localAba = (curriculoLocal as Record<string, AulaCurriculoItem[]>)[abaAno] || [];
  const filtradas = localAba.filter((item) => item.bimestre.includes(`${bimNumero}º`));
  return {
    aulas: filtradas,
    aulasSemAE: filtradas.filter((i) => !i.aprendizagemEssencial.trim()),
    abaUtilizada: abaAno,
    anosDisponiveis: Object.keys(curriculoLocal),
    bimestresDisponiveis: ["1º Bimestre", "2º Bimestre", "3º Bimestre", "4º Bimestre"],
    possuiAbaProvaPaulista: false,
    possuiProvaPaulista: false,
  };
}

export interface DisciplinaEscopoOrigem {
  nome: string;
  chaveCanonica: string;
  urlOrigem: string;
  urlsOrigem?: string[];
  explicitaEscopo: boolean;
}

function extrairDisciplinasEscopoDasAbas(
  sheetNames: string[]
): Array<{ nome: string; chaveCanonica: string; explicitaEscopo: boolean }> {
  const mapa = new Map<string, { nome: string; chaveCanonica: string; explicitaEscopo: boolean }>();

  sheetNames.forEach((nomeAba) => {
    const extraida = extrairNomeDisciplinaDaAbaEscopo(nomeAba, true);
    if (!extraida) return;
    const chaveCanonica = obterChaveCanonicaDisciplina(extraida.nome);
    if (!chaveCanonica) return;

    const existente = mapa.get(chaveCanonica);
    if (!existente || (extraida.explicitaEscopo && !existente.explicitaEscopo)) {
      mapa.set(chaveCanonica, {
        nome: extraida.nome,
        chaveCanonica,
        explicitaEscopo: extraida.explicitaEscopo,
      });
    }
  });

  return Array.from(mapa.values()).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/**
 * Extrai os nomes das disciplinas presentes nas abas "Escopo - (Disciplina)" (ou abas diretas de
 * disciplina) da planilha de currículo (ex.: "Escopo-Arte" -> "Arte"), para disponibilizá-las no
 * seletor de Identificação mesmo quando a disciplina não constar na planilha diagnóstica da Prova Paulista.
 */
export async function obterDisciplinasEscopoDaPlanilha(
  customUrl?: string,
  opcoes?: { forcar?: boolean }
): Promise<string[]> {
  const rawUrl = (customUrl || CURRICULO_XLSX_URL).trim();
  const targetUrl = normalizarUrlPlanilha(rawUrl);
  if (!targetUrl) return [];

  try {
    let planilha = await obterPlanilha(targetUrl, { forcar: Boolean(opcoes?.forcar) });
    if (!planilha || !planilha.sheetNames) return [];

    let encontradas = extrairDisciplinasEscopoDasAbas(planilha.sheetNames);

    // Se a cópia em cache não tiver nenhuma aba de Escopo/disciplina, revalida uma vez na rede
    if (encontradas.length === 0 && !opcoes?.forcar) {
      try {
        const atualizada = await obterPlanilha(targetUrl, { forcar: true });
        if (atualizada?.sheetNames) {
          planilha = atualizada;
          encontradas = extrairDisciplinasEscopoDasAbas(planilha.sheetNames);
        }
      } catch (errReval) {
        console.warn("Falha ao revalidar planilha de Escopo na rede:", errReval);
      }
    }

    return encontradas.map((d) => d.nome);
  } catch (err) {
    console.warn("Não foi possível listar disciplinas das abas Escopo:", err);
    return [];
  }
}

/**
 * Varre uma ou mais URLs de planilhas de currículo/escopo (deduplicadas por planilha) e retorna
 * todas as disciplinas encontradas com a respectiva URL de origem.
 */
export async function obterDisciplinasEscopoDeUrls(
  urls: string[],
  opcoes?: { forcar?: boolean }
): Promise<DisciplinaEscopoOrigem[]> {
  const porTargetUrl = new Map<string, string>();
  urls.forEach((raw) => {
    const limpa = (raw || "").trim();
    if (!limpa) return;
    const normalizada = normalizarUrlPlanilha(limpa);
    if (normalizada && !porTargetUrl.has(normalizada)) {
      porTargetUrl.set(normalizada, limpa);
    }
  });

  if (porTargetUrl.size === 0) return [];

  const resultados = await Promise.allSettled(
    Array.from(porTargetUrl.entries()).map(async ([targetUrl, rawUrl]) => {
      let planilha = await obterPlanilha(targetUrl, { forcar: Boolean(opcoes?.forcar) });
      if (!planilha || !planilha.sheetNames) return [] as DisciplinaEscopoOrigem[];

      let encontradas = extrairDisciplinasEscopoDasAbas(planilha.sheetNames);
      const temExplicita = encontradas.some((d) => d.explicitaEscopo);

      // Revalida uma vez na rede se o cache não possuir abas explícitas de Escopo
      if ((!temExplicita || encontradas.length === 0) && !opcoes?.forcar) {
        try {
          const atualizada = await obterPlanilha(targetUrl, { forcar: true });
          if (atualizada?.sheetNames) {
            planilha = atualizada;
            encontradas = extrairDisciplinasEscopoDasAbas(planilha.sheetNames);
          }
        } catch (errReval) {
          console.warn("Falha ao revalidar planilha de Escopo na rede:", errReval);
        }
      }

      return encontradas.map((d) => ({
        nome: d.nome,
        chaveCanonica: d.chaveCanonica,
        urlOrigem: rawUrl,
        urlsOrigem: [rawUrl],
        explicitaEscopo: d.explicitaEscopo,
      }));
    })
  );

  const consolidadas = new Map<string, DisciplinaEscopoOrigem>();
  resultados.forEach((res) => {
    if (res.status !== "fulfilled") return;
    res.value.forEach((item) => {
      const existente = consolidadas.get(item.chaveCanonica);
      if (!existente) {
        consolidadas.set(item.chaveCanonica, {
          ...item,
          urlsOrigem: item.urlsOrigem ? [...item.urlsOrigem] : [item.urlOrigem],
        });
      } else {
        const urlsCombinadas = Array.from(
          new Set([
            ...(existente.urlsOrigem || [existente.urlOrigem]),
            ...(item.urlsOrigem || [item.urlOrigem]),
          ].filter(Boolean))
        );
        if (item.explicitaEscopo && !existente.explicitaEscopo) {
          consolidadas.set(item.chaveCanonica, {
            ...item,
            urlsOrigem: urlsCombinadas,
          });
        } else {
          existente.urlsOrigem = urlsCombinadas;
        }
      }
    });
  });

  return Array.from(consolidadas.values()).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/**
 * Lê diretamente a matriz da aba "Prova Paulista-(Disciplina)" nas URLs informadas,
 * independentemente de existir uma aba "Escopo-(Disciplina)" na mesma planilha.
 */
export async function obterResumoProvaPaulistaDireto(
  anoTexto: string,
  bimestreTexto: string,
  urls: string[],
  componenteCurricular: string,
  opcoes?: { forcarAtualizacao?: boolean }
): Promise<ResumoProvaPaulista | null> {
  if (!componenteCurricular.trim() || urls.length === 0) return null;

  const anoNorm = anoTexto || "";
  const bimNorm = bimestreTexto || "1º Bimestre";
  const bimNumero = bimNorm.match(/([1234])/)?.[1] || "1";

  const vistas = new Set<string>();
  let fallbackSemPeriodo: ResumoProvaPaulista | null = null;

  for (const rawUrl of urls) {
    const urlNorm = normalizarUrlPlanilha((rawUrl || "").trim());
    if (!urlNorm || vistas.has(urlNorm)) continue;
    vistas.add(urlNorm);

    try {
      const planilha = await obterPlanilha(urlNorm, {
        forcar: Boolean(opcoes?.forcarAtualizacao),
      });
      const resumo = lerResumoProvaPaulista(
        planilha,
        componenteCurricular,
        anoNorm,
        bimNumero
      );
      if (resumo && resumo.totalAEsVinculadas > 0) {
        return resumo;
      }
      if (resumo && !fallbackSemPeriodo) {
        fallbackSemPeriodo = resumo;
      }
    } catch {
      // ignora URLs inacessíveis e continua buscando nas demais
    }
  }

  return fallbackSemPeriodo && fallbackSemPeriodo.totalAEsVinculadas > 0
    ? fallbackSemPeriodo
    : null;
}

/**
 * Leitura dedicada à Sessão 3 (Objetos de Conhecimento):
 * restringe estritamente às abas "Escopo - (Disciplina)" e devolve metadados diagnósticos.
 */
export async function obterCurriculoEscopoDetalhado(
  anoTexto: string,
  bimestreTexto: string,
  customUrl?: string,
  componenteCurricular?: string,
  opcoes?: { forcarAtualizacao?: boolean; urlsAlternativasProvaPaulista?: string[] }
): Promise<ResultadoLeituraCurriculo> {
  return carregarCurriculoDetalhado(anoTexto, bimestreTexto, customUrl, componenteCurricular, {
    somenteAbaEscopo: true,
    forcarAtualizacao: opcoes?.forcarAtualizacao,
    urlsAlternativasProvaPaulista: opcoes?.urlsAlternativasProvaPaulista,
  });
}

export interface CurriculoBimestreEscopo {
  bimestre: string;
  bimestreNumero: string;
  aulas: AulaCurriculoItem[];
  gruposAE: GrupoAprendizagemEssencial[];
  provaPaulista?: ResumoProvaPaulista;
}

export interface ResultadoCurriculoAnualEscopo {
  abaUtilizada: string;
  bimestreAtual: string;
  bimestres: Record<string, CurriculoBimestreEscopo>;
}

/**
 * Lê todos os bimestres disponíveis do ano escolar ativo a partir da mesma planilha
 * de Escopo + Prova Paulista já em cache (sem downloads adicionais), para permitir o
 * cruzamento dos descritores diagnósticos (Sessão 2) com o Mapa de Aprendizagens (Sessão 3).
 */
export async function obterCurriculoEscopoAnualPorBimestre(
  anoTexto: string,
  bimestreTexto: string,
  customUrl?: string,
  componenteCurricular?: string,
  opcoes?: { forcarAtualizacao?: boolean; urlsAlternativasProvaPaulista?: string[] }
): Promise<ResultadoCurriculoAnualEscopo | null> {
  const componente = (componenteCurricular || "").trim();
  const rawUrl = (customUrl || CURRICULO_XLSX_URL).trim();
  const targetUrl = normalizarUrlPlanilha(rawUrl);
  if (!componente || !targetUrl) return null;

  const anoNorm = anoTexto || "";
  const abaAno = anoNorm.trim() ? normalizarRotuloAnoDisponivel(anoNorm) : "6º Ano";
  const bimNorm = bimestreTexto || "1º Bimestre";
  const bimAtualNum = bimNorm.match(/([1234])/)?.[1] || "1";
  const bimestreAtual = `${bimAtualNum}º Bimestre`;

  let planilha: PlanilhaParseada | null = null;
  try {
    planilha = await obterPlanilha(targetUrl, {
      forcar: Boolean(opcoes?.forcarAtualizacao),
    });
  } catch {
    return null;
  }
  if (!planilha) return null;

  const buscaEscopo = encontrarAbaEscopoDisciplina(planilha.sheetNames, componente);
  let abaDisciplina: string | undefined;
  if (buscaEscopo.abasEscopoDisponiveis.length > 0) {
    abaDisciplina = buscaEscopo.abaEncontrada;
  } else {
    const abasNaoPP = planilha.sheetNames.filter((n) => !ehAbaProvaPaulista(n));
    abaDisciplina = encontrarAbaDisciplina(abasNaoPP, componente);
  }
  if (!abaDisciplina) return null;

  const rows = planilha.sheets[abaDisciplina];
  if (!rows || rows.length === 0) return null;

  const cols = mapearColunasCurriculo(rows);
  const aulasPorBimNumero = new Map<string, AulaCurriculoItem[]>();
  const anosSet = new Set<string>();
  const bimestresSet = new Set<string>();

  let ultimoAnoEscopo = "";
  let ultimoBimEscopo = "";

  rows.slice(cols.headerIdx + 1).forEach((r, idx) => {
    if (!Array.isArray(r) || !r.some((c) => String(c ?? "").trim() !== "")) return;

    const anoCelula = lerCelulaTexto(r, cols.ano);
    const bimCelula = lerCelulaTexto(r, cols.bimestre);

    if (anoCelula) {
      if (anoCelula !== ultimoAnoEscopo) {
        ultimoAnoEscopo = anoCelula;
        if (!bimCelula) {
          ultimoBimEscopo = "";
        }
      }
    }
    if (bimCelula) {
      ultimoBimEscopo = bimCelula;
    }

    const anoRow = anoCelula || ultimoAnoEscopo;
    const bimRow = bimCelula || ultimoBimEscopo;

    if (anoRow) anosSet.add(normalizarRotuloAnoDisponivel(anoRow));
    if (bimRow) bimestresSet.add(normalizarRotuloBimestreDisponivel(bimRow));

    const anoCompativel = anoRow ? correspondeAnoEscolar(anoRow, anoNorm) : !anoNorm.trim();
    if (!anoCompativel) return;

    const bimNumMatch = bimRow.match(/([1-4])/);
    if (!bimNumMatch) return;
    const bimNum = bimNumMatch[1];

    const numeroBruto = lerCelulaTexto(r, cols.numeroAula);
    const numeroMatch = numeroBruto.match(/\d+/);
    const numeroAula = numeroMatch ? Number(numeroMatch[0]) : idx + 1;
    let tituloAula = lerCelulaTexto(r, cols.tituloAula);
    let conteudo = lerCelulaTexto(r, cols.conteudo);

    if (!tituloAula && conteudo.includes(" — ")) {
      const idxSep = conteudo.indexOf(" — ");
      const parteTitulo = conteudo.slice(0, idxSep).trim();
      const parteConteudo = conteudo.slice(idxSep + 3).trim();
      if (parteTitulo && parteConteudo) {
        tituloAula = parteTitulo;
        conteudo = parteConteudo;
      }
    }

    const item: AulaCurriculoItem = {
      id: `${abaDisciplina}_${idx + 1}`,
      anoEscolar: anoRow || abaAno,
      bimestre: `${bimNum}º Bimestre`,
      aula: numeroAula,
      tituloAula: tituloAula || undefined,
      conteudo,
      objetivos: lerCelulaTexto(r, cols.objetivos),
      habilidades: lerCelulaTexto(r, cols.habilidades),
      aprendizagemEssencial: lerCelulaTexto(r, cols.aprendizagemEssencial),
      descritorSaresp: lerCelulaTexto(r, cols.descritorSaresp),
      prioridadeDescritor: lerCelulaTexto(r, cols.prioridadeDescritor) || undefined,
      codigoDescritor: lerCelulaTexto(r, cols.codigoDescritor) || undefined,
    };

    const lista = aulasPorBimNumero.get(bimNum) || [];
    lista.push(item);
    aulasPorBimNumero.set(bimNum, lista);
  });

  if (aulasPorBimNumero.size === 0) {
    return {
      abaUtilizada: formatarRotuloAbaDisciplina(abaDisciplina),
      bimestreAtual,
      bimestres: {},
    };
  }

  const anosDisponiveis = Array.from(anosSet).sort((a, b) =>
    a.localeCompare(b, "pt-BR", { numeric: true })
  );
  const bimestresDisponiveis = Array.from(bimestresSet).sort((a, b) =>
    a.localeCompare(b, "pt-BR", { numeric: true })
  );

  // Carrega eventuais planilhas alternativas da Prova Paulista no máximo 1 vez
  const planilhasAltPP: PlanilhaParseada[] = [];
  const temAbaPPNaPrincipal = Boolean(
    encontrarAbaProvaPaulistaDisciplina(planilha.sheetNames, componente)
  );
  if (!temAbaPPNaPrincipal && opcoes?.urlsAlternativasProvaPaulista?.length) {
    const vistas = new Set<string>([targetUrl]);
    for (const rawAlt of opcoes.urlsAlternativasProvaPaulista) {
      const urlAlt = normalizarUrlPlanilha((rawAlt || "").trim());
      if (!urlAlt || vistas.has(urlAlt)) continue;
      vistas.add(urlAlt);
      try {
        const planilhaAlt = await obterPlanilha(urlAlt, {
          forcar: Boolean(opcoes.forcarAtualizacao),
        });
        if (planilhaAlt) planilhasAltPP.push(planilhaAlt);
      } catch {
        // Ignora URLs alternativas indisponíveis
      }
    }
  }

  const bimestres: Record<string, CurriculoBimestreEscopo> = {};
  const numerosOrdenados = Array.from(aulasPorBimNumero.keys()).sort();

  for (const bimNum of numerosOrdenados) {
    const aulasBim = aulasPorBimNumero.get(bimNum) || [];
    const rotuloBim = `${bimNum}º Bimestre`;

    let provaPaulista = lerResumoProvaPaulista(planilha, componente, anoNorm, bimNum);
    if ((!provaPaulista || provaPaulista.totalAEsVinculadas === 0) && planilhasAltPP.length > 0) {
      for (const planilhaAlt of planilhasAltPP) {
        const resumoAlt = lerResumoProvaPaulista(planilhaAlt, componente, anoNorm, bimNum);
        if (resumoAlt && resumoAlt.totalAEsVinculadas > 0) {
          provaPaulista = resumoAlt;
          break;
        }
      }
    }
    if ((!provaPaulista || provaPaulista.totalAEsVinculadas === 0) && aulasBim.length > 0) {
      const sintetizado = sintetizarResumoProvaPaulistaDasAulas(
        aulasBim,
        abaDisciplina,
        anosDisponiveis,
        bimestresDisponiveis
      );
      if (sintetizado) {
        provaPaulista = sintetizado;
      }
    }

    const gruposBase = agruparPorAprendizagemEssencial(aulasBim);
    const gruposAE =
      provaPaulista && provaPaulista.totalAEsVinculadas > 0
        ? vincularProvaPaulistaAosGrupos(gruposBase, provaPaulista)
        : gruposBase;

    bimestres[rotuloBim] = {
      bimestre: rotuloBim,
      bimestreNumero: bimNum,
      aulas: aulasBim,
      gruposAE,
      provaPaulista:
        provaPaulista && provaPaulista.totalAEsVinculadas > 0 ? provaPaulista : undefined,
    };
  }

  return {
    abaUtilizada: formatarRotuloAbaDisciplina(abaDisciplina),
    bimestreAtual,
    bimestres,
  };
}

/**
 * Obtém todas as aulas do ano e bimestre informados,
 * primeiro tentando a planilha online caso configurada (com fallback instantâneo no catálogo local).
 */
export async function obterAulasCurriculo(
  anoTexto: string,
  bimestreTexto: string,
  customUrl?: string,
  componenteCurricular?: string,
  opcoes?: OpcoesLeituraCurriculo
): Promise<AulaCurriculoItem[]> {
  const resultado = await carregarCurriculoDetalhado(
    anoTexto,
    bimestreTexto,
    customUrl,
    componenteCurricular,
    opcoes
  );
  return resultado.aulas;
}

/**
 * Formata uma string de Aprendizagem Essencial para o padrão com colchetes,
 * suportando AEs simples e compostas (ex: "[AE1]: ..." ou "[AE1/AE2]: ...").
 */
export function formatarLinhaAprendizagemEssencial(aeBruta: string): string {
  const texto = aeBruta.trim();
  if (!texto) return "";

  // Caso contenha múltiplas AEs separadas por " / " (ex: "AE1 - Desc 1 / AE2 - Desc 2")
  if (/\bAE\s*\d+/i.test(texto) && texto.includes("/")) {
    const partes = texto
      .split(/\s*\/\s*(?=AE\s*\d+)/i)
      .map((p) => p.trim())
      .filter(Boolean);

    if (partes.length > 1) {
      const codigos: string[] = [];
      const descricoes: string[] = [];

      partes.forEach((p) => {
        const m = p.match(/^(AE\s*\d+)\s*[-–:]\s*(.*)$/i);
        if (m) {
          const cod = m[1].replace(/\s+/g, "").toUpperCase();
          if (!codigos.includes(cod)) codigos.push(cod);
          if (m[2].trim()) descricoes.push(m[2].trim());
        } else {
          descricoes.push(p);
        }
      });

      if (codigos.length > 0) {
        return `• [${codigos.join("/")}]: ${descricoes.join(" / ")}`;
      }
    }
  }

  // Caso já venha como "AE1/AE2 - Descrição" ou "AE1 - Descrição"
  const matchAE = texto.match(/^(AE\s*\d+(?:\s*\/\s*AE\s*\d+)*)\s*[-–:]\s*(.*)$/i);
  if (matchAE) {
    const tagLimpa = matchAE[1].replace(/\s+/g, "").toUpperCase();
    return `• [${tagLimpa}]: ${matchAE[2].trim()}`;
  }

  return `• [AE]: ${texto}`;
}

/**
 * Formata um grupo de Aprendizagem Essencial para inserção no campo Objetos de Conhecimento,
 * respeitando as opções adicionais (Objetos de Conhecimento, Habilidades e Contagem de Aulas).
 */
export function formatarGrupoAprendizagemParaTexto(
  grupo: GrupoAprendizagemEssencial,
  opcoes: OpcoesFormatacaoObjetos = {}
): string {
  const linhas: string[] = [formatarLinhaAprendizagemEssencial(grupo.aprendizagemEssencial)];

  if (opcoes.incluirConteudos && grupo.conteudos.length > 0) {
    linhas.push(`  - Objetos de conhecimento: ${grupo.conteudos.join("; ")}`);
  }

  if (opcoes.incluirHabilidades && grupo.habilidades.length > 0) {
    linhas.push(`  - Habilidades: ${grupo.habilidades.join(", ")}`);
  }

  if (opcoes.incluirAulasCount && grupo.aulasCount > 0) {
    linhas.push(
      `  - Aulas previstas no escopo: ${grupo.aulasCount} ${grupo.aulasCount === 1 ? "aula" : "aulas"}`
    );
  }

  const pp = grupo.provaPaulista;
  if (opcoes.incluirDescritoresProvaPaulista && pp) {
    const prioridades: { titulo: string; lista: DescritorProvaPaulista[] }[] = [
      { titulo: "Prioridade 1 (Alta)", lista: pp.prioridade1 },
      { titulo: "Prioridade 2 (Média)", lista: pp.prioridade2 },
      { titulo: "Prioridade 3 (Complementar)", lista: pp.prioridade3 },
    ].filter((p) => p.lista.length > 0);

    if (prioridades.length > 0) {
      linhas.push("  - Descritores (Prova Paulista):");
      prioridades.forEach(({ titulo, lista }) => {
        linhas.push(`    • ${titulo}:`);
        lista.forEach((d) => {
          const prefixoCodigo = d.codigo
            ? `${d.nivel ? `${d.nivel} - ` : ""}${d.codigo}: `
            : "";
          linhas.push(`      - ${prefixoCodigo}${d.descricao}`);
        });
      });
    }
  }

  if (opcoes.incluirConteudosProvaPaulista && pp) {
    const peso =
      pp.totalQuestoesProva > 0
        ? `${pp.questoes}/${pp.totalQuestoesProva} questões (${pp.percentualProva}%)`
        : pp.questoes > 0
          ? `${pp.questoes} ${pp.questoes === 1 ? "questão" : "questões"}`
          : "";
    const resumoConteudos =
      pp.conteudosAvaliados.length > 0 ? pp.conteudosAvaliados.join("; ") : "";
    if (peso && resumoConteudos) {
      linhas.push(`  - Prova Paulista (${peso}) — ${resumoConteudos}`);
    } else if (peso) {
      linhas.push(`  - Prova Paulista (${peso})`);
    } else if (resumoConteudos) {
      linhas.push(`  - Conteúdos avaliados (Prova Paulista / SARESP): ${resumoConteudos}`);
    }
  }

  return linhas.join("\n");
}

export interface DescritorConsolidadoOcorrencia {
  rotuloAE: string;
  prioridade: 1 | 2 | 3;
}

export interface DescritorConsolidadoItem {
  chave: string;
  prioridade: 1 | 2 | 3;
  nivel?: string;
  codigo?: string;
  descricao: string;
  ocorrencias: DescritorConsolidadoOcorrencia[];
}

export interface ResumoDescritoresConsolidados {
  prioridade1: DescritorConsolidadoItem[];
  prioridade2: DescritorConsolidadoItem[];
  prioridade3: DescritorConsolidadoItem[];
  todos: DescritorConsolidadoItem[];
  ehEnemProvao: boolean;
}

function obterRotuloCurtoAE(grupo: GrupoAprendizagemEssencial, idx: number): string {
  if (grupo.codigoAE) return grupo.codigoAE.replace(/\s+/g, "").toUpperCase();
  const m = grupo.aprendizagemEssencial.match(/^(AE\s*\d+)/i);
  if (m) return m[1].replace(/\s+/g, "").toUpperCase();
  return `AE${idx + 1}`;
}

function obterChaveUnicaDescritor(d: DescritorProvaPaulista): string {
  if (d.codigo) {
    const nivelNorm = d.nivel ? `${d.nivel.replace(/\s+/g, "").toUpperCase()}|` : "";
    return `cod:${nivelNorm}${d.codigo.replace(/\s+/g, "").toUpperCase()}`;
  }
  return `txt:${normalizarCabecalho(d.descricao).replace(/[^a-z0-9\s]/g, "").trim()}`;
}

/**
 * Consolida todos os descritores/habilidades de um conjunto de AEs sem repetição,
 * elevando conflitos para a maior prioridade (P1 > P2 > P3), preservando a lista de AEs
 * onde cada item aparece e ordenando numericamente por código dentro de cada prioridade.
 */
export function consolidarDescritoresUnicosPorPrioridade(
  grupos: GrupoAprendizagemEssencial[]
): ResumoDescritoresConsolidados {
  const mapa = new Map<string, DescritorConsolidadoItem>();
  let qtdH = 0;
  let qtdD = 0;

  grupos.forEach((grupo, idx) => {
    const pp = grupo.provaPaulista;
    if (!pp) return;
    const rotuloAE = obterRotuloCurtoAE(grupo, idx);

    const processar = (lista: DescritorProvaPaulista[], prioridade: 1 | 2 | 3) => {
      lista.forEach((d) => {
        const chave = obterChaveUnicaDescritor(d);
        if (!chave || chave === "txt:") return;

        if (d.codigo) {
          if (/^H\d+/i.test(d.codigo)) qtdH++;
          else if (/^D\d+/i.test(d.codigo)) qtdD++;
        }

        const existente = mapa.get(chave);
        if (!existente) {
          mapa.set(chave, {
            chave,
            prioridade,
            nivel: d.nivel,
            codigo: d.codigo,
            descricao: d.descricao,
            ocorrencias: [{ rotuloAE, prioridade }],
          });
        } else {
          if (prioridade < existente.prioridade) {
            existente.prioridade = prioridade;
          }
          if (d.descricao.length > existente.descricao.length) {
            existente.descricao = d.descricao;
          }
          if (!existente.nivel && d.nivel) {
            existente.nivel = d.nivel;
          }
          const jaExisteAE = existente.ocorrencias.find((o) => o.rotuloAE === rotuloAE);
          if (!jaExisteAE) {
            existente.ocorrencias.push({ rotuloAE, prioridade });
          } else if (prioridade < jaExisteAE.prioridade) {
            jaExisteAE.prioridade = prioridade;
          }
        }
      });
    };

    processar(pp.prioridade1, 1);
    processar(pp.prioridade2, 2);
    processar(pp.prioridade3, 3);
  });

  const ordenar = (a: DescritorConsolidadoItem, b: DescritorConsolidadoItem) => {
    const chaveA = a.codigo || a.descricao;
    const chaveB = b.codigo || b.descricao;
    return chaveA.localeCompare(chaveB, "pt-BR", { numeric: true });
  };

  const todos = Array.from(mapa.values());
  const prioridade1 = todos.filter((d) => d.prioridade === 1).sort(ordenar);
  const prioridade2 = todos.filter((d) => d.prioridade === 2).sort(ordenar);
  const prioridade3 = todos.filter((d) => d.prioridade === 3).sort(ordenar);

  return {
    prioridade1,
    prioridade2,
    prioridade3,
    todos: [...prioridade1, ...prioridade2, ...prioridade3],
    ehEnemProvao: qtdH > 0 && qtdH >= qtdD,
  };
}

function formatarReferenciaAEs(item: DescritorConsolidadoItem): string {
  const temPrioridadesDistintas = item.ocorrencias.some(
    (o) => o.prioridade !== item.prioridade
  );
  if (temPrioridadesDistintas) {
    return item.ocorrencias
      .map((o) => `${o.rotuloAE} · P${o.prioridade}`)
      .join("; ");
  }
  return item.ocorrencias.map((o) => o.rotuloAE).join(", ");
}

function formatarResumoCurtoDescritoresAE(pp: DadosProvaPaulistaAE): string {
  const partes: string[] = [];
  const adicionar = (tag: string, lista: DescritorProvaPaulista[]) => {
    if (lista.length === 0) return;
    const codigos = Array.from(
      new Set(
        lista
          .map((d) =>
            d.codigo ? `${d.nivel ? `${d.nivel} - ` : ""}${d.codigo}` : ""
          )
          .filter(Boolean)
      )
    ).sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));

    if (codigos.length > 0) {
      partes.push(`${tag} (${codigos.join(", ")})`);
    } else {
      partes.push(
        `${tag} (${lista.length} ${lista.length === 1 ? "descritor" : "descritores"})`
      );
    }
  };

  adicionar("P1", pp.prioridade1);
  adicionar("P2", pp.prioridade2);
  adicionar("P3", pp.prioridade3);
  return partes.join(" | ");
}

/**
 * Formata um conjunto de Aprendizagens Essenciais para o campo Objetos de Conhecimento / DOCX
 * usando a Opção A (sem repetições):
 * - Quando há 1 AE selecionada: exibe a lista hierárquica direta na própria AE.
 * - Quando há 2+ AEs selecionadas: exibe referência curta por código/prioridade em cada AE
 *   e uma seção consolidada única por Prioridade ao final, indicando as AEs de cada descritor.
 */
export function formatarConjuntoAEsParaTexto(
  grupos: GrupoAprendizagemEssencial[],
  opcoes: OpcoesFormatacaoObjetos = {}
): string {
  if (grupos.length === 0) return "";
  if (grupos.length === 1) {
    return formatarGrupoAprendizagemParaTexto(grupos[0], opcoes);
  }

  const blocosAE: string[] = [];
  const conteudosPPJaExibidos = new Set<string>();

  grupos.forEach((grupo) => {
    const linhas: string[] = [formatarLinhaAprendizagemEssencial(grupo.aprendizagemEssencial)];

    if (opcoes.incluirConteudos && grupo.conteudos.length > 0) {
      linhas.push(`  - Objetos de conhecimento: ${grupo.conteudos.join("; ")}`);
    }

    if (opcoes.incluirHabilidades && grupo.habilidades.length > 0) {
      linhas.push(`  - Habilidades: ${grupo.habilidades.join(", ")}`);
    }

    if (opcoes.incluirAulasCount && grupo.aulasCount > 0) {
      linhas.push(
        `  - Aulas previstas no escopo: ${grupo.aulasCount} ${grupo.aulasCount === 1 ? "aula" : "aulas"}`
      );
    }

    const pp = grupo.provaPaulista;
    if (opcoes.incluirDescritoresProvaPaulista && pp) {
      const resumoCurto = formatarResumoCurtoDescritoresAE(pp);
      if (resumoCurto) {
        linhas.push(`  - Descritores (Prova Paulista): ${resumoCurto}`);
      }
    }

    if (opcoes.incluirConteudosProvaPaulista && pp) {
      const peso =
        pp.totalQuestoesProva > 0
          ? `${pp.questoes}/${pp.totalQuestoesProva} questões (${pp.percentualProva}%)`
          : pp.questoes > 0
            ? `${pp.questoes} ${pp.questoes === 1 ? "questão" : "questões"}`
            : "";

      const conteudosNovos = pp.conteudosAvaliados.filter((c) => {
        const chave = normalizarCabecalho(c).replace(/\.+$/, "");
        if (!chave || conteudosPPJaExibidos.has(chave)) return false;
        conteudosPPJaExibidos.add(chave);
        return true;
      });
      const resumoConteudos = conteudosNovos.join("; ");

      if (peso && resumoConteudos) {
        linhas.push(`  - Prova Paulista (${peso}) — ${resumoConteudos}`);
      } else if (peso) {
        linhas.push(`  - Prova Paulista (${peso})`);
      } else if (resumoConteudos) {
        linhas.push(`  - Conteúdos avaliados (Prova Paulista / SARESP): ${resumoConteudos}`);
      }
    }

    blocosAE.push(linhas.join("\n"));
  });

  if (opcoes.incluirDescritoresProvaPaulista) {
    const consolidado = consolidarDescritoresUnicosPorPrioridade(grupos);
    if (consolidado.todos.length > 0) {
      const tituloSecao = consolidado.ehEnemProvao
        ? "Habilidades Prioritárias (Prova Paulista / ENEM):"
        : "Descritores Prioritários (Prova Paulista / SAEB):";
      const linhasSecao: string[] = ["", tituloSecao];

      const adicionarBlocoPrioridade = (
        titulo: string,
        lista: DescritorConsolidadoItem[]
      ) => {
        if (lista.length === 0) return;
        linhasSecao.push(`• ${titulo}:`);
        lista.forEach((d) => {
          const refAEs = formatarReferenciaAEs(d);
          if (d.codigo) {
            const codCompleto = `${d.nivel ? `${d.nivel} - ` : ""}${d.codigo}`;
            linhasSecao.push(`  - ${codCompleto} (${refAEs}): ${d.descricao}`);
          } else {
            linhasSecao.push(`  - (${refAEs}) ${d.descricao}`);
          }
        });
      };

      adicionarBlocoPrioridade("Prioridade 1 (Alta)", consolidado.prioridade1);
      adicionarBlocoPrioridade("Prioridade 2 (Média)", consolidado.prioridade2);
      adicionarBlocoPrioridade("Prioridade 3 (Complementar)", consolidado.prioridade3);

      return `${blocosAE.join("\n")}\n${linhasSecao.join("\n")}`;
    }
  }

  return blocosAE.join("\n");
}

/**
 * Gera um resumo limpo e legível dos descritores e conteúdos avaliados da Prova Paulista
 * de uma AE para cópia rápida na área de transferência.
 */
export function formatarResumoProvaPaulistaParaCopia(
  grupo: GrupoAprendizagemEssencial
): string {
  const pp = grupo.provaPaulista;
  if (!pp) return grupo.aprendizagemEssencial;

  const linhas: string[] = [grupo.aprendizagemEssencial];
  if (pp.totalQuestoesProva > 0) {
    linhas.push(
      `Prova Paulista: ${pp.questoes} de ${pp.totalQuestoesProva} questões (${pp.percentualProva}% da prova)`
    );
  } else {
    linhas.push("Matriz Avaliativa (Prova Paulista / SARESP vinculada por aula)");
  }

  const adicionarPrioridade = (titulo: string, lista: DescritorProvaPaulista[]) => {
    if (lista.length === 0) return;
    linhas.push("", `${titulo}:`);
    lista.forEach((d) => {
      const cod = d.codigo ? `${d.nivel ? `${d.nivel} - ` : ""}${d.codigo}: ` : "";
      linhas.push(`  • ${cod}${d.descricao}`);
    });
  };

  adicionarPrioridade("Prioridade 1 (Foco Principal)", pp.prioridade1);
  adicionarPrioridade("Prioridade 2 (Foco Secundário)", pp.prioridade2);
  adicionarPrioridade("Prioridade 3 (Complementar)", pp.prioridade3);

  if (pp.conteudosAvaliados.length > 0) {
    linhas.push("", "Conteúdos Avaliados na Prova Paulista:");
    pp.conteudosAvaliados.forEach((c) => linhas.push(`  • ${c}`));
  }

  return linhas.join("\n");
}

/**
 * Gera um resumo consolidado de todas as AEs do bimestre (Escopo × Prova Paulista)
 * para cópia rápida na área de transferência a partir do modal panorâmico.
 */
export function formatarResumoBimestreProvaPaulistaParaCopia(params: {
  disciplina: string;
  ano: string;
  bimestre: string;
  abaEscopo: string;
  resumoPP?: ResumoProvaPaulista | null;
  grupos: GrupoAprendizagemEssencial[];
}): string {
  const { disciplina, ano, bimestre, abaEscopo, resumoPP, grupos } = params;
  const cabecalho = [
    disciplina ? disciplina.toLocaleUpperCase("pt-BR") : "",
    ano,
    bimestre,
  ]
    .filter(Boolean)
    .join(" · ");
  const abaEscopoFormatada = formatarRotuloAbaDisciplina(abaEscopo);
  const abaPPFormatada = resumoPP ? formatarRotuloAbaDisciplina(resumoPP.abaUtilizada) : "";
  const detalhePP = resumoPP
    ? resumoPP.totalQuestoesProva > 0
      ? ` ↔ Prova Paulista: ${abaPPFormatada} (${resumoPP.totalQuestoesProva} questões)`
      : ` · Matriz avaliativa: ${abaPPFormatada}`
    : "";
  const linhas: string[] = [
    `CRUZAMENTO CURRICULAR — ${cabecalho || "Escopo × Prova Paulista"}`,
    `Escopo: ${abaEscopoFormatada}${detalhePP}`,
    "",
  ];

  const conteudosJaExibidos = new Set<string>();

  grupos.forEach((g) => {
    const pp = g.provaPaulista;
    const pesoTexto = pp
      ? pp.totalQuestoesProva > 0
        ? `${pp.questoes}/${pp.totalQuestoesProva} questões (${pp.percentualProva}%)`
        : "Descritores/tópicos vinculados por aula"
      : "Sem questões vinculadas";
    linhas.push(`${g.aprendizagemEssencial}`);
    linhas.push(`  • Escopo: ${g.aulasCount} ${g.aulasCount === 1 ? "aula" : "aulas"} | Prova Paulista: ${pesoTexto}`);
    if (pp) {
      const resumoCurto = formatarResumoCurtoDescritoresAE(pp);
      if (resumoCurto) {
        linhas.push(`  • Descritores: ${resumoCurto}`);
      }
      const conteudosNovos = pp.conteudosAvaliados.filter((c) => {
        const chave = normalizarCabecalho(c).replace(/\.+$/, "");
        if (!chave || conteudosJaExibidos.has(chave)) return false;
        conteudosJaExibidos.add(chave);
        return true;
      });
      if (conteudosNovos.length > 0) {
        linhas.push("  • Conteúdos Avaliados:");
        conteudosNovos.forEach((c) => linhas.push(`    - ${c}`));
      }
    }
    linhas.push("");
  });

  const consolidado = consolidarDescritoresUnicosPorPrioridade(grupos);
  if (consolidado.todos.length > 0) {
    linhas.push(
      consolidado.ehEnemProvao
        ? "HABILIDADES PRIORITÁRIAS CONSOLIDADAS (SEM REPETIÇÃO):"
        : "DESCRITORES PRIORITÁRIOS CONSOLIDADOS (SEM REPETIÇÃO):"
    );
    const adicionarBloco = (titulo: string, lista: DescritorConsolidadoItem[]) => {
      if (lista.length === 0) return;
      linhas.push(`• ${titulo}:`);
      lista.forEach((d) => {
        const refAEs = formatarReferenciaAEs(d);
        if (d.codigo) {
          const cod = `${d.nivel ? `${d.nivel} - ` : ""}${d.codigo}`;
          linhas.push(`  - ${cod} (${refAEs}): ${d.descricao}`);
        } else {
          linhas.push(`  - (${refAEs}) ${d.descricao}`);
        }
      });
    };
    adicionarBloco("Prioridade 1 (Alta)", consolidado.prioridade1);
    adicionarBloco("Prioridade 2 (Média)", consolidado.prioridade2);
    adicionarBloco("Prioridade 3 (Complementar)", consolidado.prioridade3);
  }

  return linhas.join("\n").trim();
}

/**
 * Agrupa as aulas por Aprendizagem Essencial (AE), desmembrando AEs compostas em AEs únicas
 * e ordenando naturalmente pelo número da AE (AE1, AE2, ..., AE10).
 */
export function agruparPorAprendizagemEssencial(
  aulas: AulaCurriculoItem[]
): GrupoAprendizagemEssencial[] {
  const gruposMap = new Map<string, GrupoAprendizagemEssencial>();

  aulas.forEach((item) => {
    const segmentos = desmembrarAprendizagensEssenciais(item.aprendizagemEssencial);
    if (segmentos.length === 0) return;

    const habilidadesAula = extrairListaHabilidades(item.habilidades);
    const conteudosAula = extrairListaConteudos(item.conteudo);
    const dadosColunaAula = extrairDescritoresEConteudosDaLinhaAula(item);

    segmentos.forEach((seg) => {
      const compartilhadaCom = segmentos
        .filter((outro) => outro.chave !== seg.chave)
        .map((outro) => outro.codigo || outro.texto);

      if (!gruposMap.has(seg.chave)) {
        gruposMap.set(seg.chave, {
          id: seg.chave,
          codigoAE: seg.codigo,
          ordemNumerica: seg.ordem,
          aprendizagemEssencial: seg.texto,
          aulasCount: 0,
          aulas: [],
          conteudos: [],
          habilidades: [],
          descritoresSaresp: [],
        });
      }

      const g = gruposMap.get(seg.chave)!;

      // Mantém a descrição mais completa caso haja variação de preenchimento entre aulas
      if (seg.texto.length > g.aprendizagemEssencial.length) {
        g.aprendizagemEssencial = seg.texto;
      }

      g.aulas.push({
        numero: item.aula,
        titulo: item.tituloAula,
        conteudo: item.conteudo,
        objetivos: item.objetivos,
        habilidades: habilidadesAula,
        compartilhadaCom: compartilhadaCom.length > 0 ? compartilhadaCom : undefined,
        descritoresDiretosColuna:
          dadosColunaAula.descritores.length > 0 ? dadosColunaAula.descritores : undefined,
        conteudosDiretosColuna:
          dadosColunaAula.conteudos.length > 0 ? dadosColunaAula.conteudos : undefined,
      });
      g.aulasCount = g.aulas.length;

      conteudosAula.forEach((c) => {
        const existe = g.conteudos.some(
          (existente) => existente.replace(/\.+$/, "").toLowerCase() === c.replace(/\.+$/, "").toLowerCase()
        );
        if (!existe) {
          g.conteudos.push(c);
        }
      });

      habilidadesAula.forEach((hClean) => {
        if (!g.habilidades.includes(hClean)) {
          g.habilidades.push(hClean);
        }
      });

      if (item.descritorSaresp) {
        item.descritorSaresp.split(/[;\/\n]+/).forEach((d) => {
          const dClean = d.trim();
          if (dClean && dClean !== "-" && !g.descritoresSaresp.includes(dClean)) {
            g.descritoresSaresp.push(dClean);
          }
        });
      }
    });
  });

  const grupos = Array.from(gruposMap.values());

  grupos.forEach((g) => {
    g.aulas.sort((a, b) => a.numero - b.numero);
  });

  grupos.sort((a, b) => {
    const ordA = a.ordemNumerica ?? 9999;
    const ordB = b.ordemNumerica ?? 9999;
    if (ordA !== ordB) return ordA - ordB;
    return a.aprendizagemEssencial.localeCompare(b.aprendizagemEssencial, "pt-BR", { numeric: true });
  });

  return grupos;
}

export interface ResultadoAnosEscopoDisciplina {
  anos: string[];
  segmentos: ("ef" | "em")[];
  encontrouDisciplina: boolean;
  urlsPorSegmento: Partial<Record<"ef" | "em", string>>;
}

/**
 * Extrai os Anos Escolares / Séries e segmentos reais de uma disciplina a partir das
 * planilhas de currículo (Escopo e, complementarmente, Prova Paulista).
 *
 * Regra anti-contaminação: quando `componenteCurricular` é informado, planilhas que
 * NÃO contêm aba para essa disciplina são ignoradas (nunca leem abas de outras disciplinas).
 */
export async function obterAnosEscopoPorDisciplinaDeUrls(
  urls: string[],
  componenteCurricular?: string,
  opcoes?: { forcar?: boolean }
): Promise<ResultadoAnosEscopoDisciplina> {
  const porTargetUrl = new Map<string, string>();
  urls.forEach((raw) => {
    const limpa = (raw || "").trim();
    if (!limpa) return;
    const normalizada = normalizarUrlPlanilha(limpa);
    if (normalizada && !porTargetUrl.has(normalizada)) {
      porTargetUrl.set(normalizada, limpa);
    }
  });

  if (porTargetUrl.size === 0) {
    return {
      anos: [],
      segmentos: [],
      encontrouDisciplina: false,
      urlsPorSegmento: {},
    };
  }

  const componenteTrim = (componenteCurricular || "").trim();
  const anosSet = new Set<string>();
  const segmentosSet = new Set<"ef" | "em">();
  const urlsPorSegmento: Partial<Record<"ef" | "em", string>> = {};
  const urlsEscopoPrioritarias = new Set<"ef" | "em">();
  let encontrouDisciplina = false;

  const coletarAnosDaAba = (
    rows: any[][],
    headerIdx: number,
    colAno: number,
    rawUrl: string,
    ehEscopoPrioritario: boolean
  ) => {
    if (!rows || rows.length < 2 || colAno < 0) return;

    rows.slice(headerIdx + 1).forEach((r) => {
      if (!Array.isArray(r)) return;
      const anoCelula = lerCelulaTexto(r, colAno);
      if (!anoCelula) return;
      const rotulo = normalizarRotuloAnoDisponivel(anoCelula);
      if (rotulo && /[1-9]/.test(rotulo)) {
        anosSet.add(rotulo);
        const seg = detectarSegmentoEscolar(rotulo);
        if (seg) {
          segmentosSet.add(seg);
          if (ehEscopoPrioritario) {
            urlsPorSegmento[seg] = rawUrl;
            urlsEscopoPrioritarias.add(seg);
          } else if (!urlsEscopoPrioritarias.has(seg) && !urlsPorSegmento[seg]) {
            urlsPorSegmento[seg] = rawUrl;
          }
        }
      }
    });
  };

  await Promise.all(
    Array.from(porTargetUrl.entries()).map(async ([targetUrl, rawUrl]) => {
      try {
        const planilha = await obterPlanilha(targetUrl, {
          forcar: Boolean(opcoes?.forcar),
        });
        if (!planilha || !planilha.sheetNames.length) return;

        if (componenteTrim) {
          const abaDisc = encontrarAbaDisciplina(planilha.sheetNames, componenteTrim);
          if (abaDisc) {
            encontrouDisciplina = true;
            const rows = planilha.sheets[abaDisc];
            if (rows && rows.length >= 2) {
              const cols = mapearColunasCurriculo(rows);
              coletarAnosDaAba(rows, cols.headerIdx, cols.ano, rawUrl, true);
            }
            return;
          }

          // Complemento seguro: verifica se existe aba dedicada da Prova Paulista para a MESMA disciplina
          const buscaPP = encontrarAbaProvaPaulistaDisciplina(
            planilha.sheetNames,
            componenteTrim
          );
          if (buscaPP?.nomeAba) {
            encontrouDisciplina = true;
            const rows = planilha.sheets[buscaPP.nomeAba];
            if (rows && rows.length >= 2) {
              const colsPP = mapearColunasProvaPaulista(rows);
              coletarAnosDaAba(rows, colsPP.headerIdx, colsPP.ano, rawUrl, false);
            }
          }
          // Se esta planilha não possui a disciplina selecionada, ignora sem contaminar com outras matérias
          return;
        }

        // Sem componente curricular definido: lista visão geral das abas de currículo disponíveis
        const abasGerais = planilha.sheetNames
          .filter((nome) => !ehAbaProvaPaulista(nome))
          .slice(0, 6);

        abasGerais.forEach((aba) => {
          const rows = planilha.sheets[aba];
          if (!rows || rows.length < 2) return;
          const cols = mapearColunasCurriculo(rows);
          coletarAnosDaAba(rows, cols.headerIdx, cols.ano, rawUrl, true);
        });
      } catch {
        // Falha silenciosa para não bloquear a tela de Identificação
      }
    })
  );

  const anos = Array.from(anosSet).sort((a, b) => {
    const segA = detectarSegmentoEscolar(a) === "em" ? 1 : 0;
    const segB = detectarSegmentoEscolar(b) === "em" ? 1 : 0;
    if (segA !== segB) return segA - segB;
    return a.localeCompare(b, "pt-BR", { numeric: true });
  });

  const segmentos: ("ef" | "em")[] = [];
  if (segmentosSet.has("ef")) segmentos.push("ef");
  if (segmentosSet.has("em")) segmentos.push("em");

  return {
    anos,
    segmentos,
    encontrouDisciplina,
    urlsPorSegmento,
  };
}

/**
 * Extrai todos os Anos Escolares / Séries disponíveis nas abas de currículo (Escopo)
 * das URLs configuradas, filtrando estritamente pela disciplina quando informada.
 */
export async function obterAnosEscopoDeUrls(
  urls: string[],
  componenteCurricular?: string
): Promise<string[]> {
  const res = await obterAnosEscopoPorDisciplinaDeUrls(urls, componenteCurricular);
  return res.anos;
}
