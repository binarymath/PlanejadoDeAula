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
  totalQuestoesProva: number;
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
}

export interface ResultadoLeituraCurriculo {
  aulas: AulaCurriculoItem[];
  aulasSemAE: AulaCurriculoItem[];
  abaUtilizada: string;
  anosDisponiveis: string[];
  bimestresDisponiveis: string[];
  /** True apenas quando a planilha contém uma aba dedicada de Prova Paulista para esta disciplina. */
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
  lp: "linguaportuguesa",
  ingles: "linguainglesa",
  linguainglesa: "linguainglesa",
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
  geografia: "geografia",
  geo: "geografia",
  historia: "historia",
  hist: "historia",
  educacaofisica: "educacaofisica",
  edfisica: "educacaofisica",
};

function limparSufixoCodigoDisciplina(nome: string): string {
  return nome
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
      return { nome: nomeLimpo, explicitaEscopo: true };
    }
  }

  if (incluirAbaDisciplinaDireta) {
    const direto = limparSufixoCodigoDisciplina(bruto);
    const normDireto = normalizarNomeAba(direto);
    if (direto && normDireto && Boolean(ALIASES_DISCIPLINA[normDireto])) {
      return { nome: direto, explicitaEscopo: false };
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
      const nomeNormalizado = normalizarNomeAba(nome);
      return Boolean(nomeNormalizado) && (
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
        e.sufixoNorm.includes(discNorm) ||
        discNorm.includes(e.sufixoNorm) ||
        e.sufixoCanonico.includes(discCanonica) ||
        discCanonica.includes(e.sufixoCanonico)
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
  };

  // Primeira passagem: colunas inequívocas (inclui "Número da Aula")
  headerNorm.forEach((h, idx) => {
    if (!h) return;
    if (mapa.ano === -1 && (h === "ano" || h.includes("ano escolar") || h === "serie")) {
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
    } else if (mapa.conteudo === -1 && (h.includes("conteudo") || h.includes("objeto"))) {
      mapa.conteudo = idx;
    } else if (mapa.objetivos === -1 && h.includes("objetivo")) {
      mapa.objetivos = idx;
    } else if (mapa.habilidades === -1 && h.includes("habilidade")) {
      mapa.habilidades = idx;
    } else if (mapa.aprendizagemEssencial === -1 && h.includes("aprendizagem")) {
      mapa.aprendizagemEssencial = idx;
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

function correspondeAnoEscolar(anoLinha: string, anoSelecionado: string): boolean {
  if (!anoLinha || !anoSelecionado) return true;
  const numeroLinha = anoLinha.match(/[1-9]/)?.[0];
  const numeroSelecionado = anoSelecionado.match(/[1-9]/)?.[0];
  return !numeroLinha || !numeroSelecionado || numeroLinha === numeroSelecionado;
}

function normalizarRotuloAnoDisponivel(anoRaw: string): string {
  const num = anoRaw.match(/[1-9]/)?.[0];
  if (num) return `${num}º Ano`;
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
  return limparSufixoCodigoDisciplina(limpo) || null;
}

function encontrarAbaProvaPaulistaDisciplina(
  nomesAbas: string[],
  disciplina: string
): string | undefined {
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

  const encontrada =
    entradasPP.find((e) => e.sufixoNorm === discNorm) ||
    entradasPP.find((e) => e.sufixoCanonico === discCanonica) ||
    // Suporte a nomes de aba truncados no limite de 31 caracteres (ex.: "Prova Paulista-Língua Portugues")
    entradasPP.find(
      (e) =>
        e.sufixoNorm.length >= 6 &&
        (discNorm.startsWith(e.sufixoNorm) || discCanonica.startsWith(e.sufixoNorm))
    ) ||
    entradasPP.find(
      (e) =>
        !ALIASES_DISCIPLINA[e.sufixoNorm] &&
        (e.sufixoNorm.includes(discNorm) ||
          discNorm.includes(e.sufixoNorm) ||
          e.sufixoCanonico.includes(discCanonica) ||
          discCanonica.includes(e.sufixoCanonico))
    );

  return encontrada?.nomeAba;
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
  };

  headerNorm.forEach((h, idx) => {
    if (!h) return;
    if (mapa.ano === -1 && (h === "ano" || h.includes("ano escolar") || h === "serie")) {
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

  // Divide por quebra de linha ou por ";" somente quando inicia outro código oficial (D24, H05, EF06CI01, etc.)
  const segmentos = textoBruto
    .split(/\r?\n+|;\s*(?=(?:\d+\s*(?:EF|EM)\s*[-–—]\s*)?(?:\(\s*)?(?:D\d+[A-Z]?|H\d+[A-Z]?|MP\d+|LP\d+|EF\d{2}[A-Z]{2}\d{2}|EM\d{2}[A-Z]{2,3}\d{2}))/i)
    .map((l) => l.replace(/^[•●▪▸\*]+\s*/, "").trim())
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
    .split(/\r?\n+/)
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

function mesclarDescritores(
  atuais: DescritorProvaPaulista[],
  novos: DescritorProvaPaulista[]
): DescritorProvaPaulista[] {
  if (novos.length === 0) return atuais;
  const vistos = new Set(atuais.map((d) => d.textoOriginal.toLowerCase()));
  const resultado = [...atuais];
  novos.forEach((d) => {
    const chave = d.textoOriginal.toLowerCase();
    if (!vistos.has(chave)) {
      vistos.add(chave);
      resultado.push(d);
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

function lerResumoProvaPaulista(
  planilha: PlanilhaParseada,
  componenteCurricular: string,
  anoNorm: string,
  bimNumero: string
): ResumoProvaPaulista | undefined {
  const abaPP = encontrarAbaProvaPaulistaDisciplina(planilha.sheetNames, componenteCurricular);
  if (!abaPP) return undefined;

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
      bimEfetivo.match(/\b([1-4])\b/)?.[1] === bimNumero;

    if (!correspondeAnoEscolar(anoEfetivo, anoNorm) || !correspondeBim) return;

    const p1 = parsearDescritoresPrioridade(lerCelulaTexto(r, cols.prioridade1), 1);
    const p2 = parsearDescritoresPrioridade(lerCelulaTexto(r, cols.prioridade2), 2);
    const p3 = parsearDescritoresPrioridade(lerCelulaTexto(r, cols.prioridade3), 3);
    const conteudos = parsearConteudosAvaliados(lerCelulaTexto(r, cols.conteudosAvaliados));
    const questoesLinha = extrairNumeroInteiroPositivo(lerCelulaTexto(r, cols.questoes)) ?? 0;

    const aeHerdadaDeMesclagem = !aeCelula && Boolean(ultimaAE);
    const aeEfetiva = aeCelula || (p1.length > 0 || p2.length > 0 || p3.length > 0 || conteudos.length > 0 ? ultimaAE : "");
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

  const totalQuestoesProva =
    totaisValidos.length > 0 ? totaisValidos[0] : somaQuestoes;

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
    abaUtilizada: abaPP,
    totalQuestoesProva,
    anosDisponiveis,
    bimestresDisponiveis,
    totalAEsVinculadas:
      Object.keys(itensPorCodigoAE).length + Object.keys(itensPorTituloAE).length,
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
  ["celula", "celulas", "celular", "organismo", "organismos", "tecido", "tecidos", "microscopio", "seres vivos"],
  ["materia", "mistura", "misturas", "substancia", "substancias", "separacao", "transformacao quimica", "transformacoes quimicas", "fisica", "atomo", "atomos", "molecula", "moleculas"],
  ["energia", "calor", "temperatura", "termica", "eletricidade", "circuito", "circuitos", "corrente eletrica", "combustivel", "combustiveis"],
  ["sistema solar", "planeta", "planetas", "terra", "lua", "eclipse", "rotacao", "translacao", "estacoes", "atmosfera", "efeito estufa", "camada de ozonio"],
  ["ecossistema", "ecossistemas", "cadeia alimentar", "teia alimentar", "bioma", "biomas", "biodiversidade", "fotossintese", "decomposicao"],
  ["corpo humano", "sistema nervoso", "sistema digestorio", "respiratorio", "circulatorio", "locomotor", "reproducao", "puberdade", "vacina", "vacinacao", "imunizacao", "saude"],
  ["genetica", "hereditariedade", "dna", "gene", "genes", "cromossomo", "evolucao", "selecao natural", "darwin", "lamarck"],
  ["onda", "ondas", "luz", "som", "radiacao", "eletromagnetica", "forca", "movimento", "gravidade", "maquinas simples"],
  // História
  ["fontes historicas", "tempo historico", "patrimonio", "memoria", "arqueologia", "pre historia", "sedentarizacao", "agricultura"],
  ["antiguidade", "mesopotamia", "egito", "grecia", "roma", "imperio romano", "cidadania ateniense", "democracia grega"],
  ["idade media", "feudalismo", "feudo", "igreja medieval", "cruzadas", "bizantino", "islamismo"],
  ["renascimento", "humanismo", "reforma protestante", "contrarreforma", "grandes navegacoes", "expansao maritima", "mercantilismo", "absolutismo"],
  ["colonizacao", "brasil colonia", "america portuguesa", "escravidao", "escravizados", "indigenas", "povos indigenas", "engenho", "mineracao", "bandeirantes"],
  ["iluminismo", "revolucao francesa", "revolucao industrial", "independencia", "imperio", "primeiro reinado", "segundo reinado", "abolicao", "republica"],
  ["guerra mundial", "guerra fria", "fascismo", "nazismo", "era vargas", "ditadura", "ditadura militar", "redemocratizacao", "direitos humanos", "constituicao"],
  // Geografia
  ["cartografia", "mapa", "mapas", "escala", "coordenadas geograficas", "latitude", "longitude", "fuso horario", "projecao cartografica", "paisagem", "lugar", "espaco geografico"],
  ["relevo", "hidrografia", "bacia hidrografica", "clima", "climatico", "vegetacao", "solo", "placas tectonicas", "intemperismo", "erosao"],
  ["urbanizacao", "cidade", "cidades", "campo", "rural", "populacao", "demografia", "migracao", "migracoes", "desigualdade social"],
  ["globalizacao", "industria", "industrializacao", "agropecuaria", "comercio", "blocos economicos", "economia", "trabalho", "capitalismo"],
  ["geopolitica", "territorio", "fronteira", "fronteiras", "estado nacao", "conflitos", "america latina", "africa", "europa", "asia", "oceania"],
  ["meio ambiente", "sustentabilidade", "desmatamento", "poluicao", "recursos naturais", "recursos hidricos", "impactos ambientais"],
  // Língua Inglesa
  ["reading", "comprehension", "skimming", "scanning", "cognatos", "cognates", "false friends", "inferencia lexical"],
  ["simple present", "simple past", "present continuous", "future", "going to", "will", "modal", "modals", "imperative", "verb to be", "verbo", "verbos"],
  ["linking words", "conectivos", "conjuncoes", "pronouns", "adjectives", "adverbs", "prepositions", "vocabulary", "vocabulario"],
  ["biography", "news", "headline", "poster", "infographic", "email", "comic", "lyrics", "interview", "review", "advertisement"],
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

function vincularConteudosAvaliadosNaAula(
  aula: AulaDoGrupoAE,
  conteudosAvaliados: string[]
): string[] {
  if (conteudosAvaliados.length === 0) return [];

  const textoAula = `${aula.titulo || ""} ${aula.conteudo || ""} ${aula.objetivos || ""}`;
  const tokensAula = extrairTokensConceituais(textoAula);
  const gruposAula = extrairGruposConceito(textoAula);

  return conteudosAvaliados.filter((topico) => {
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
      const conteudosVinculados = vincularConteudosAvaliadosNaAula(
        aula,
        dadosPP.conteudosAvaliados
      );
      return {
        ...aula,
        descritoresProvaPaulista: vincularDescritoresNaAula(aula, todosDescritores),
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
  let abaAno = "6º Ano";
  if (anoNorm.includes("7")) abaAno = "7º Ano";
  else if (anoNorm.includes("8")) abaAno = "8º Ano";
  else if (anoNorm.includes("9")) abaAno = "9º Ano";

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
            `Não foi encontrada uma aba "Escopo - ${limparSufixoCodigoDisciplina(componenteCurricular)}" para esta disciplina. Abas de Escopo disponíveis: ${resultadoBusca.abasEscopoDisponiveis.join(", ")}.`
          );
        }
        throw new Error(
          `Não foi encontrada uma aba para a disciplina "${componenteCurricular}". Abas disponíveis: ${planilha.sheetNames.join(", ")}.`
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

      rows.slice(cols.headerIdx + 1).forEach((r, idx) => {
        if (!Array.isArray(r) || !r.some((c) => String(c ?? "").trim() !== "")) return;

        const anoRow = lerCelulaTexto(r, cols.ano);
        const bimRow = lerCelulaTexto(r, cols.bimestre);

        if (anoRow) anosSet.add(normalizarRotuloAnoDisponivel(anoRow));
        if (bimRow) bimestresSet.add(normalizarRotuloBimestreDisponivel(bimRow));

        const correspondeBim = bimRow.includes(`${bimNumero}º`) || bimRow.match(/\b([1-4])\b/)?.[1] === bimNumero;

        if (correspondeAnoEscolar(anoRow, anoNorm) && correspondeBim) {
          const numeroBruto = lerCelulaTexto(r, cols.numeroAula);
          const numeroMatch = numeroBruto.match(/\d+/);
          const numeroAula = numeroMatch ? Number(numeroMatch[0]) : idx + 1;
          const tituloAula = lerCelulaTexto(r, cols.tituloAula);
          const conteudo = lerCelulaTexto(r, cols.conteudo);
          const objetivos = lerCelulaTexto(r, cols.objetivos);
          const habilidades = lerCelulaTexto(r, cols.habilidades);
          const aprendizagemEssencial = lerCelulaTexto(r, cols.aprendizagemEssencial);
          const descritorSaresp = lerCelulaTexto(r, cols.descritorSaresp);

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
          };

          itens.push(item);
          if (!aprendizagemEssencial) {
            aulasSemAE.push(item);
          }
        }
      });

      const anosDisponiveis = Array.from(anosSet).sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
      const bimestresDisponiveis = Array.from(bimestresSet).sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));

      // Cruza automaticamente com a aba "Prova Paulista - (Disciplina)" somente quando ela existir para a disciplina
      const provaPaulista =
        opcoes.somenteAbaEscopo && componenteCurricular
          ? lerResumoProvaPaulista(planilha, componenteCurricular, anoNorm, bimNumero)
          : undefined;

      return {
        aulas: itens,
        aulasSemAE,
        abaUtilizada: sheetName,
        anosDisponiveis,
        bimestresDisponiveis,
        possuiProvaPaulista: Boolean(provaPaulista),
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
    possuiProvaPaulista: false,
  };
}

export interface DisciplinaEscopoOrigem {
  nome: string;
  chaveCanonica: string;
  urlOrigem: string;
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
        explicitaEscopo: d.explicitaEscopo,
      }));
    })
  );

  const consolidadas = new Map<string, DisciplinaEscopoOrigem>();
  resultados.forEach((res) => {
    if (res.status !== "fulfilled") return;
    res.value.forEach((item) => {
      const existente = consolidadas.get(item.chaveCanonica);
      if (!existente || (item.explicitaEscopo && !existente.explicitaEscopo)) {
        consolidadas.set(item.chaveCanonica, item);
      }
    });
  });

  return Array.from(consolidadas.values()).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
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
  opcoes?: { forcarAtualizacao?: boolean }
): Promise<ResultadoLeituraCurriculo> {
  return carregarCurriculoDetalhado(anoTexto, bimestreTexto, customUrl, componenteCurricular, {
    somenteAbaEscopo: true,
    forcarAtualizacao: opcoes?.forcarAtualizacao,
  });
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
    const todosDescritores = [
      ...pp.prioridade1,
      ...pp.prioridade2,
      ...pp.prioridade3,
    ];
    if (todosDescritores.length > 0) {
      const descFormatados = todosDescritores.map((d) => {
        const prefixoCodigo = d.codigo
          ? `${d.nivel ? `${d.nivel} - ` : ""}${d.codigo}: `
          : "";
        return `[P${d.prioridade}] ${prefixoCodigo}${d.descricao}`;
      });
      linhas.push(`  - Descritores (Prova Paulista): ${descFormatados.join(" | ")}`);
    }
  }

  if (opcoes.incluirConteudosProvaPaulista && pp) {
    const peso =
      pp.totalQuestoesProva > 0
        ? `${pp.questoes}/${pp.totalQuestoesProva} questões (${pp.percentualProva}%)`
        : `${pp.questoes} ${pp.questoes === 1 ? "questão" : "questões"}`;
    const resumoConteudos =
      pp.conteudosAvaliados.length > 0 ? ` — ${pp.conteudosAvaliados.join("; ")}` : "";
    linhas.push(`  - Prova Paulista (${peso})${resumoConteudos}`);
  }

  return linhas.join("\n");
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

  const linhas: string[] = [
    grupo.aprendizagemEssencial,
    `Prova Paulista: ${pp.questoes} de ${pp.totalQuestoesProva} questões (${pp.percentualProva}% da prova)`,
  ];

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
