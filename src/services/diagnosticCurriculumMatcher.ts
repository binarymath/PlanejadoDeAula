import {
  AulaCurriculoItem,
  CurriculoBimestreEscopo,
  DescritorProvaPaulista,
  GrupoAprendizagemEssencial,
  ResultadoCurriculoAnualEscopo,
  extrairListaHabilidades,
} from "./curriculumService";
import { DescritorHabilidade } from "./googleSheetsService";

export type OrigemMatchCurriculo =
  | "codigo"
  | "descritor_pp"
  | "saresp"
  | "conteudo_objetivo"
  | "ae";

export interface CorrespondenciaAulaCurriculo {
  numero: number;
  titulo?: string;
  conteudo: string;
  codigosAE: string[];
  aesTexto: string[];
  score: number;
  confianca: "alta" | "media";
  origemMatch: OrigemMatchCurriculo;
}

export interface MatchBimestreCurriculo {
  bimestre: string;
  bimestreNumero: string;
  aulas: CorrespondenciaAulaCurriculo[];
  textoAulasCompacto: string;
  textoAulasCompleto: string;
  aesRelacionadas: string[];
  melhorScore: number;
}

export interface ResultadoVinculoCurriculoDescritor {
  /** True quando há correspondência no bimestre atualmente selecionado na Sessão 1/3. */
  noBimestreAtual: boolean;
  /** Bimestre exibido no badge (prioriza o bimestre atual; se não houver, usa o melhor outro bimestre). */
  bimestreExibicao: string;
  /** Lista compacta de aulas do bimestre em exibição (ex.: "Aulas 21 a 30, 34 e 35"). */
  textoAulasCompacto: string;
  /** Lista completa de aulas sem truncamento (usada no tooltip). */
  textoAulasCompleto: string;
  /** Aulas correspondentes do bimestre em exibição. */
  aulas: CorrespondenciaAulaCurriculo[];
  /** Códigos/títulos das AEs relacionadas no bimestre em exibição. */
  aesRelacionadas: string[];
  /** Texto pronto para tooltip (title) detalhando AE e títulos das aulas. */
  tooltipDetalhes: string;
  /** Eventuais correspondências em outros bimestres do mesmo ano escolar. */
  outrosBimestres: MatchBimestreCurriculo[];
}

// ---------------------------------------------------------------------------
// Normalização, stopwords pedagógicas e radicalização leve PT-BR
// ---------------------------------------------------------------------------

const STOPWORDS_PEDAGOGICAS = new Set([
  // Conectivos, artigos e preposições
  "para", "como", "com", "dos", "das", "nos", "nas", "uma", "uns", "umas",
  "que", "por", "pelo", "pela", "pelos", "pelas", "seu", "sua", "seus", "suas",
  "mais", "sobre", "entre", "partir", "meio", "atraves", "quando", "onde",
  "cada", "todo", "toda", "todos", "todas", "assim", "muito", "pode", "podem",
  "outro", "outra", "outros", "outras", "mesmo", "mesma", "qual", "quais",
  "bem", "sem", "sob", "apos", "ante", "ate", "nao", "sim", "sao", "ser",
  "ter", "esta", "este", "essa", "esse", "isso", "isto", "aquele", "aquela",
  "dois", "duas", "tres", "porem", "ainda", "tambem", "apenas", "somente",
  // Verbos e termos genéricos de enunciado pedagógico
  "resolver", "situacao", "situacoes", "problema", "problemas", "envolver",
  "envolvendo", "envolvam", "envolve", "diferente", "diferentes", "diverso",
  "diversos", "diversas", "variado", "variados", "variadas", "ideia", "ideias",
  "conceito", "conceitos", "significado", "significados", "estrategia",
  "estrategias", "procedimento", "procedimentos", "recurso", "recursos",
  "metodo", "metodos", "forma", "formas", "maneira", "maneiras", "tipo",
  "tipos", "parte", "partes", "elemento", "elementos", "dado", "dados",
  "informacao", "informacoes", "contexto", "contextos", "cotidiano",
  "relevante", "relevantes", "utilizar", "utilizando", "usar", "usando",
  "aplicar", "aplicando", "identificar", "reconhecer", "compreender",
  "entender", "analisar", "interpretar", "estabelecer", "relacionar",
  "associar", "diferenciar", "distinguir", "representar", "efetuar",
  "calcular", "calculo", "calculos", "obter", "determinar", "verificar",
  "explorar", "construir", "desenvolver", "ampliar", "sistematizar",
  "empregar", "classificar", "descrever", "explicar", "elaborar", "produzir",
  "realizar", "demonstrar", "apresentar", "apresentado", "apresentados",
  "apresentadas", "aula", "revisao", "verificacao", "retomada", "suporte",
  "apoio", "inclusive", "convencional", "pessoal", "pessoais", "numero",
  "numeros", "texto", "textos", "leitura", "escrita", "registro", "registros",
  "lingua", "materna", "outro", "outra", "caso", "casos", "uso", "usado",
  "usada", "nivel", "niveis", "grau", "graus", "quantidade", "quantidades",
  "varias", "varios", "algum", "alguma", "alguns", "algumas",
]);

/** Tokens curtos (2–3 letras) com forte significado disciplinar que não devem ser descartados. */
const TOKENS_CURTOS_VALIDOS = new Set([
  "mmc", "mdc", "dna", "rna", "ph", "mru", "mruv", "lei", "sol", "lua",
  "som", "luz", "gas", "sal", "cor", "voz", "onu", "pib", "idh", "pa", "pg",
]);

/** Substantivos disciplinares curtos (4 letras) de alta especificidade (ex.: área, reta, raiz, cubo, onda, mito). */
const TOKENS_CURTOS_ALTA_ESPECIFICIDADE = new Set([
  "area", "reta", "raiz", "cubo", "cone", "raio", "arco", "seno", "juro",
  "moda", "onda", "gene", "mito", "mapa", "solo", "agua", "arte", "atom",
  "base", "face", "peso", "polo", "fuso", "mapa", "tema", "tese", "iron",
]);

/** Tokens de ação/qualificação úteis mas menos específicos que substantivos disciplinares. */
const TOKENS_BAIXA_ESPECIFICIDADE = new Set([
  "natural", "ordem", "comparar", "ordenar", "localizar", "operacao",
  "fundamental", "sistema", "relacao", "medida", "grandeza", "valor",
  "padrao", "sequencia", "regularidade", "sentido", "efeito", "imagem",
  "espaco", "tempo", "historia", "sociedade", "cultura", "natureza",
  "ambiente", "processo", "estrutura", "funcao", "mudanca", "movimento",
  "numerico", "figura", "plano", "plana", "unidade", "objeto", "simples",
]);

/** Equivalências morfológicas estritas para unificar flexões comuns em PT-BR. */
const SINONIMOS_MORFOLOGICOS: Record<string, string> = {
  combinatoria: "combinatoria",
  combinatorio: "combinatoria",
  combinacao: "combinatoria",
  proporcionalidade: "proporcionalidade",
  proporcao: "proporcionalidade",
  proporcional: "proporcionalidade",
  fracao: "fracao",
  fracionario: "fracao",
  fracionaria: "fracao",
  porcentagem: "porcentagem",
  percentual: "porcentagem",
  divisibilidade: "divisor",
  divisor: "divisor",
  multiplo: "multiplo",
  multiplicacao: "multiplicacao",
  multiplicativo: "multiplicacao",
  multiplicativa: "multiplicacao",
  adicao: "adicao",
  aditivo: "adicao",
  aditiva: "adicao",
  subtracao: "subtracao",
  subtrativo: "subtracao",
  subtrativa: "subtracao",
  divisao: "divisao",
  quociente: "divisao",
  quadratico: "quadratica",
  quadratica: "quadratica",
  logaritmo: "logaritmo",
  logaritmico: "logaritmo",
  logaritmica: "logaritmo",
  trigonometria: "trigonometria",
  trigonometrico: "trigonometria",
  trigonometrica: "trigonometria",
  algebra: "algebra",
  algebrico: "algebra",
  algebrica: "algebra",
  estatistica: "estatistica",
  estatistico: "estatistica",
  geometria: "geometria",
  geometrico: "geometria",
  geometrica: "geometria",
  numerico: "numerico",
  numerica: "numerico",
  compor: "compor",
  composicao: "compor",
  decompor: "decompor",
  decomposicao: "decompor",
  localizar: "localizar",
  localizacao: "localizar",
  comparar: "comparar",
  comparacao: "comparar",
  comparativo: "comparar",
  comparativa: "comparar",
  ordenar: "ordenar",
  ordenacao: "ordenar",
  equivalente: "equivalencia",
  equivalencia: "equivalencia",
  retangular: "retangular",
  retangulo: "retangular",
  triangulo: "triangulo",
  triangular: "triangulo",
  circunferencia: "circunferencia",
  circulo: "circunferencia",
  circular: "circunferencia",
  simetria: "simetria",
  simetrico: "simetria",
  simetrica: "simetria",
  estimativa: "estimativa",
  estimar: "estimativa",
  arredondamento: "arredondar",
  arredondar: "arredondar",
  potencia: "potencia",
  potenciacao: "potencia",
  radiciacao: "raiz",
  raiz: "raiz",
  probabilidade: "probabilidade",
  probabilistico: "probabilidade",
  cartesiano: "cartesiano",
  cartesiana: "cartesiano",
  congruencia: "congruencia",
  congruente: "congruencia",
  semelhanca: "semelhanca",
  semelhante: "semelhanca",
  inferir: "inferencia",
  inferencia: "inferencia",
  implicito: "inferencia",
  implicita: "inferencia",
  explicito: "explicito",
  explicita: "explicito",
  coesao: "coesao",
  coesivo: "coesao",
  coesiva: "coesao",
  coerencia: "coerencia",
  coerente: "coerencia",
  argumentacao: "argumentacao",
  argumento: "argumentacao",
  argumentativo: "argumentacao",
  argumentativa: "argumentacao",
  pontuacao: "pontuacao",
  pontuar: "pontuacao",
  ortografia: "ortografia",
  ortografico: "ortografia",
  ortografica: "ortografia",
  hereditariedade: "hereditariedade",
  hereditario: "hereditariedade",
  hereditaria: "hereditariedade",
  eletricidade: "eletricidade",
  eletrico: "eletricidade",
  eletrica: "eletricidade",
  magnetismo: "magnetismo",
  magnetico: "magnetismo",
  magnetica: "magnetismo",
  gravidade: "gravidade",
  gravitacional: "gravidade",
  urbanizacao: "urbanizacao",
  urbano: "urbanizacao",
  urbana: "urbanizacao",
  industrializacao: "industrializacao",
  industrial: "industrializacao",
  industria: "industrializacao",
  globalizacao: "globalizacao",
  global: "globalizacao",
  colonizacao: "colonizacao",
  colonial: "colonizacao",
  colonia: "colonizacao",
  democracia: "democracia",
  democratico: "democracia",
  democratica: "democracia",
  cidadania: "cidadania",
  cidadao: "cidadania",
  decimal: "decimal",
  natural: "natural",
  racional: "racional",
  irracional: "irracional",
  inteiro: "inteiro",
};

const OPERACOES_ATOMICAS = ["adicao", "subtracao", "multiplicacao", "divisao"] as const;
const CONJUNTOS_NUMERICOS = ["natural", "fracao", "decimal", "inteiro", "racional", "irracional"] as const;

const REGEX_CODIGOS_OFICIAIS =
  /\b(EF\d{2}[A-Z]{2}\d{2}[A-Z]?|EM\d{2}[A-Z]{2,3}\d{2,3}[A-Z]?|D\d{1,3}[A-Z]?|H\d{1,3}[A-Z]?|MP\d+|LP\d+)\b/gi;

function normalizarTextoSimples(texto: string): string {
  if (!texto) return "";
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stemmarPalavraPtBr(palavra: string): string {
  let w = palavra;
  if (SINONIMOS_MORFOLOGICOS[w]) return SINONIMOS_MORFOLOGICOS[w];

  if (w.length >= 6 && w.endsWith("oes")) {
    w = `${w.slice(0, -3)}ao`;
  } else if (w.length >= 6 && w.endsWith("aes")) {
    w = `${w.slice(0, -3)}ao`;
  } else if (w.length >= 5 && w.endsWith("ais")) {
    w = `${w.slice(0, -3)}al`;
  } else if (w.length >= 6 && w.endsWith("eis")) {
    w = `${w.slice(0, -3)}el`;
  } else if (w.length >= 6 && w.endsWith("res")) {
    w = w.slice(0, -2);
  } else if (w.length >= 5 && w.endsWith("zes")) {
    w = w.slice(0, -2);
  } else if (w.length >= 5 && w.endsWith("ns")) {
    w = `${w.slice(0, -2)}m`;
  } else if (
    w.length >= 5 &&
    w.endsWith("s") &&
    !w.endsWith("ss") &&
    !w.endsWith("us") &&
    !w.endsWith("is")
  ) {
    w = w.slice(0, -1);
  }

  return SINONIMOS_MORFOLOGICOS[w] || w;
}

function extrairCodigos(texto: string): Set<string> {
  const codigos = new Set<string>();
  if (!texto) return codigos;
  const matches = texto.match(REGEX_CODIGOS_OFICIAIS);
  if (matches) {
    matches.forEach((m) => codigos.add(m.toUpperCase()));
  }
  return codigos;
}

interface TextoAnalisado {
  norm: string;
  tokens: Set<string>;
  tokensEspecificos: Set<string>;
  bigramas: Set<string>;
  operacoes: Set<string>;
  ehOperacoesMistas: boolean;
  conjuntos: Set<string>;
}

function analisarTexto(texto: string): TextoAnalisado {
  const norm = normalizarTextoSimples(texto);
  const tokens = new Set<string>();
  const tokensEspecificos = new Set<string>();
  const bigramas = new Set<string>();
  const listaStemmada: string[] = [];

  if (norm) {
    const palavras = norm.split(" ");
    for (const p of palavras) {
      if (!p) continue;
      if (p.length < 4 && !TOKENS_CURTOS_VALIDOS.has(p)) continue;
      if (STOPWORDS_PEDAGOGICAS.has(p)) continue;

      const stem = stemmarPalavraPtBr(p);
      if (!stem || STOPWORDS_PEDAGOGICAS.has(stem)) continue;

      tokens.add(stem);
      if (!TOKENS_BAIXA_ESPECIFICIDADE.has(stem)) {
        tokensEspecificos.add(stem);
      }
      listaStemmada.push(stem);
    }

    for (let i = 0; i < listaStemmada.length - 1; i++) {
      const a = listaStemmada[i];
      const b = listaStemmada[i + 1];
      if (a !== b) {
        bigramas.add(`${a} ${b}`);
      }
    }
  }

  const operacoes = new Set<string>();
  OPERACOES_ATOMICAS.forEach((op) => {
    if (tokens.has(op)) operacoes.add(op);
  });
  const ehOperacoesMistas =
    /\b(?:quatro operacoes|operacoes fundamentais|4 operacoes)\b/.test(norm);

  const conjuntos = new Set<string>();
  // "sistema de numeração decimal" / "numeração decimal" refere-se à base 10 dos números naturais, não a racionais decimais
  const normSemSistemaDecimal = norm.replace(/\b(?:sistema\s+de\s+)?numeracao\s+decimal\b/g, " ");
  CONJUNTOS_NUMERICOS.forEach((cj) => {
    if (cj === "decimal") {
      if (/\bdecima(?:l|is)\b/.test(normSemSistemaDecimal)) {
        conjuntos.add("decimal");
      }
    } else if (tokens.has(cj)) {
      conjuntos.add(cj);
    }
  });

  return {
    norm,
    tokens,
    tokensEspecificos,
    bigramas,
    operacoes,
    ehOperacoesMistas,
    conjuntos,
  };
}

// ---------------------------------------------------------------------------
// Estruturas indexadas por bimestre (pré-computadas 1x por mudança de contexto)
// ---------------------------------------------------------------------------

interface DescritorAulaIndexado {
  textoNorm: string;
  analise: TextoAnalisado;
  codigo?: string;
  direto: boolean;
}

interface AulaIndexada {
  numero: number;
  titulo?: string;
  conteudo: string;
  codigosAE: string[];
  aesTexto: string[];
  codigosDiretos: Set<string>;
  codigosAEHerdados: Set<string>;
  descritoresPPDiretos: DescritorAulaIndexado[];
  descritoresPPAE: DescritorAulaIndexado[];
  descritoresSaresp: DescritorAulaIndexado[];
  tituloConteudo: TextoAnalisado;
  objetivos: TextoAnalisado;
  proprioCombinado: TextoAnalisado;
  aeCombinada: TextoAnalisado;
}

interface BimestreIndexado {
  bimestre: string;
  bimestreNumero: string;
  aulas: AulaIndexada[];
}

export interface IndiceCurriculoDiagnostico {
  abaUtilizada: string;
  bimestreAtual: string;
  bimestres: BimestreIndexado[];
}

function extrairCodigoAECurto(aeTexto: string): string | null {
  const m = (aeTexto || "").trim().match(/^(AE\s*\d+(?:\s*\/\s*AE\s*\d+)*)/i);
  return m ? m[1].replace(/\s+/g, "").toUpperCase() : null;
}

function indexarBimestre(bim: CurriculoBimestreEscopo): BimestreIndexado {
  // Mapa por número da aula para consolidar múltiplas AEs/descritores PP na mesma aula
  const mapaAulas = new Map<
    number,
    {
      numero: number;
      titulo?: string;
      conteudo: string;
      objetivos: string;
      habilidades: Set<string>;
      codigosAE: Set<string>;
      aesTexto: Set<string>;
      descritoresSarespTextos: Set<string>;
      descritoresPPDiretos: DescritorProvaPaulista[];
      descritoresPPAE: DescritorProvaPaulista[];
      codigosDiretosColuna: Set<string>;
    }
  >();

  const obterOuCriar = (numero: number) => {
    let entry = mapaAulas.get(numero);
    if (!entry) {
      entry = {
        numero,
        conteudo: "",
        objetivos: "",
        habilidades: new Set(),
        codigosAE: new Set(),
        aesTexto: new Set(),
        descritoresSarespTextos: new Set(),
        descritoresPPDiretos: [],
        descritoresPPAE: [],
        codigosDiretosColuna: new Set(),
      };
      mapaAulas.set(numero, entry);
    }
    return entry;
  };

  // 1. Ingere todas as aulas brutas (incluindo aulas sem AE)
  bim.aulas.forEach((item: AulaCurriculoItem) => {
    const entry = obterOuCriar(item.aula);
    if (!entry.titulo && item.tituloAula) entry.titulo = item.tituloAula;
    if (item.conteudo && !entry.conteudo.includes(item.conteudo)) {
      entry.conteudo = entry.conteudo ? `${entry.conteudo}; ${item.conteudo}` : item.conteudo;
    }
    if (item.objetivos && !entry.objetivos.includes(item.objetivos)) {
      entry.objetivos = entry.objetivos ? `${entry.objetivos} ${item.objetivos}` : item.objetivos;
    }
    extrairListaHabilidades(item.habilidades).forEach((h) => entry.habilidades.add(h));

    if (item.aprendizagemEssencial) {
      entry.aesTexto.add(item.aprendizagemEssencial.trim());
      const codAE = extrairCodigoAECurto(item.aprendizagemEssencial);
      if (codAE) entry.codigosAE.add(codAE);
    }

    if (item.descritorSaresp) {
      item.descritorSaresp
        .split(/\r?\n+|\s+\/\s+|;\s*/)
        .map((s) => s.trim())
        .filter((s) => s && s !== "-" && s !== "—" && s !== "–")
        .forEach((s) => entry.descritoresSarespTextos.add(s));
    }

    if (item.codigoDescritor) {
      extrairCodigos(item.codigoDescritor).forEach((c) => entry.codigosDiretosColuna.add(c));
    }
  });

  // 2. Enriquece com os grupos AE + vínculos da Prova Paulista da Sessão 3
  bim.gruposAE.forEach((grupo: GrupoAprendizagemEssencial) => {
    const codGrupo = grupo.codigoAE || extrairCodigoAECurto(grupo.aprendizagemEssencial);
    grupo.aulas.forEach((aulaGrupo) => {
      const entry = obterOuCriar(aulaGrupo.numero);
      if (!entry.titulo && aulaGrupo.titulo) entry.titulo = aulaGrupo.titulo;
      if (codGrupo) entry.codigosAE.add(codGrupo);
      if (grupo.aprendizagemEssencial) entry.aesTexto.add(grupo.aprendizagemEssencial);

      (aulaGrupo.descritoresProvaPaulista || []).forEach((v) => {
        if (v.tipoVinculo === "direto") {
          entry.descritoresPPDiretos.push(v.descritor);
        } else {
          entry.descritoresPPAE.push(v.descritor);
        }
      });
    });
  });

  // 3. Pré-calcula tokens e códigos por aula
  const aulasIndexadas: AulaIndexada[] = Array.from(mapaAulas.values())
    .sort((a, b) => a.numero - b.numero)
    .map((entry) => {
      const codigosDiretos = new Set<string>(entry.codigosDiretosColuna);
      entry.habilidades.forEach((h) => {
        extrairCodigos(h).forEach((c) => codigosDiretos.add(c));
      });
      entry.descritoresPPDiretos.forEach((d) => {
        if (d.codigo) codigosDiretos.add(d.codigo.toUpperCase());
        extrairCodigos(d.textoOriginal).forEach((c) => codigosDiretos.add(c));
      });

      const codigosAEHerdados = new Set<string>();
      entry.descritoresPPAE.forEach((d) => {
        if (d.codigo) codigosAEHerdados.add(d.codigo.toUpperCase());
        extrairCodigos(d.textoOriginal).forEach((c) => codigosAEHerdados.add(c));
      });

      const indexarPP = (lista: DescritorProvaPaulista[], direto: boolean): DescritorAulaIndexado[] => {
        const vistos = new Set<string>();
        const out: DescritorAulaIndexado[] = [];
        lista.forEach((d) => {
          const texto = d.descricao || d.textoOriginal;
          const norm = normalizarTextoSimples(texto);
          if (!norm || vistos.has(norm)) return;
          vistos.add(norm);
          out.push({
            textoNorm: norm,
            analise: analisarTexto(texto),
            codigo: d.codigo?.toUpperCase(),
            direto,
          });
        });
        return out;
      };

      const descritoresSaresp: DescritorAulaIndexado[] = [];
      entry.descritoresSarespTextos.forEach((txt) => {
        const norm = normalizarTextoSimples(txt);
        if (!norm) return;
        descritoresSaresp.push({
          textoNorm: norm,
          analise: analisarTexto(txt),
          direto: true,
        });
      });

      const tituloConteudoTxt = `${entry.titulo || ""} ${entry.conteudo || ""}`.trim();
      const tituloConteudo = analisarTexto(tituloConteudoTxt);
      const objetivos = analisarTexto(entry.objetivos);
      const proprioCombinado = analisarTexto(`${tituloConteudoTxt} ${entry.objetivos}`.trim());
      const aesArr = Array.from(entry.aesTexto);
      const aeCombinada = analisarTexto(aesArr.join(" "));

      return {
        numero: entry.numero,
        titulo: entry.titulo,
        conteudo: entry.conteudo,
        codigosAE: Array.from(entry.codigosAE),
        aesTexto: aesArr,
        codigosDiretos,
        codigosAEHerdados,
        descritoresPPDiretos: indexarPP(entry.descritoresPPDiretos, true),
        descritoresPPAE: indexarPP(entry.descritoresPPAE, false),
        descritoresSaresp,
        tituloConteudo,
        objetivos,
        proprioCombinado,
        aeCombinada,
      };
    });

  return {
    bimestre: bim.bimestre,
    bimestreNumero: bim.bimestreNumero,
    aulas: aulasIndexadas,
  };
}

export function indexarCurriculoParaDiagnostico(
  curriculoAnual: ResultadoCurriculoAnualEscopo | null
): IndiceCurriculoDiagnostico | null {
  if (!curriculoAnual) return null;
  const entradas = Object.values(curriculoAnual.bimestres);
  if (entradas.length === 0) return null;

  const bimestres = entradas
    .sort((a, b) => Number(a.bimestreNumero) - Number(b.bimestreNumero))
    .map(indexarBimestre);

  return {
    abaUtilizada: curriculoAnual.abaUtilizada,
    bimestreAtual: curriculoAnual.bimestreAtual,
    bimestres,
  };
}

// ---------------------------------------------------------------------------
// Motor de Pontuação em Camadas (Anti-Falso-Positivo)
// ---------------------------------------------------------------------------

function calcularSimilaridadeAnalise(
  desc: TextoAnalisado,
  alvo: TextoAnalisado,
  pesoMaximo: number
): { score: number; matchedTokens: number; matchedEspecificos: number; matchedBigrams: number } {
  if (desc.tokens.size === 0 || alvo.tokens.size === 0) {
    return { score: 0, matchedTokens: 0, matchedEspecificos: 0, matchedBigrams: 0 };
  }

  let matchedTokens = 0;
  let matchedEspecificos = 0;
  let somaPesoTokens = 0;
  let totalPesoDesc = 0;

  desc.tokens.forEach((t) => {
    const ehEspecifico = desc.tokensEspecificos.has(t);
    const ehCurtoForte = TOKENS_CURTOS_ALTA_ESPECIFICIDADE.has(t);
    const peso = ehEspecifico ? (t.length >= 7 || ehCurtoForte ? 2.2 : 1.7) : 0.65;
    totalPesoDesc += peso;
    if (alvo.tokens.has(t)) {
      matchedTokens += 1;
      if (ehEspecifico) matchedEspecificos += 1;
      somaPesoTokens += peso;
    }
  });

  let matchedBigrams = 0;
  desc.bigramas.forEach((bg) => {
    if (alvo.bigramas.has(bg)) matchedBigrams += 1;
  });

  if (matchedTokens === 0) {
    return { score: 0, matchedTokens: 0, matchedEspecificos: 0, matchedBigrams: 0 };
  }

  // Requer ao menos 1 token específico (nunca casar só por palavras amplas como "natural" + "ordem" + "numerico")
  if (desc.tokensEspecificos.size > 0 && matchedEspecificos === 0) {
    return { score: 0, matchedTokens, matchedEspecificos: 0, matchedBigrams };
  }

  // Quando o descritor tem 2+ tokens, exige ao menos 2 tokens coincidentes OU 1 bigrama técnico
  // OU 1 token específico muito distintivo (>= 8 caracteres ou substantivo curto forte) quando o descritor é curto (<= 3 tokens)
  const temUnicoMuitoDistintivo =
    desc.tokens.size <= 3 &&
    matchedEspecificos === 1 &&
    Array.from(desc.tokensEspecificos).some(
      (t) => (t.length >= 8 || TOKENS_CURTOS_ALTA_ESPECIFICIDADE.has(t)) && alvo.tokens.has(t)
    );

  if (
    desc.tokens.size >= 2 &&
    matchedTokens < 2 &&
    matchedBigrams === 0 &&
    !temUnicoMuitoDistintivo
  ) {
    return { score: 0, matchedTokens, matchedEspecificos, matchedBigrams };
  }

  const coberturaPonderada = totalPesoDesc > 0 ? somaPesoTokens / totalPesoDesc : 0;

  // Bônus para descritores longos/enumerados que citam vários subtópicos (ex.: proporcionalidade + retangular + combinatória)
  const bonusMultiplosEspecificos =
    matchedEspecificos >= 3
      ? 0.22
      : matchedEspecificos === 2
        ? 0.12
        : 0;
  const bonusBigrama = matchedBigrams >= 2 ? 0.24 : matchedBigrams === 1 ? 0.14 : 0;

  const fator = Math.min(1, coberturaPonderada + bonusMultiplosEspecificos + bonusBigrama);
  return {
    score: Math.round(pesoMaximo * fator),
    matchedTokens,
    matchedEspecificos,
    matchedBigrams,
  };
}

function avaliarConflitoSubdominio(desc: TextoAnalisado, aula: AulaIndexada): boolean {
  // 1. Separação estrita de operações aritméticas específicas (ex.: divisão vs adição/subtração)
  if (desc.operacoes.size > 0 && !desc.ehOperacoesMistas) {
    const opsAula = aula.proprioCombinado.operacoes;
    const temOperacaoDoDescritor = Array.from(desc.operacoes).some((op) => opsAula.has(op));
    if (!temOperacaoDoDescritor) {
      // Se a aula trata explicitamente de OUTRA(S) operação(ões) e não é mista ("quatro operações"), bloqueia
      if (opsAula.size > 0 && !aula.proprioCombinado.ehOperacoesMistas) {
        return true;
      }
      // Mesmo sem operação explícita no título, se o descritor é focado numa operação específica
      // (ex.: só "divisão"), não deixa casar com aulas genéricas de "cálculo mental" de adição/subtração
      if (aula.proprioCombinado.ehOperacoesMistas) {
        return true;
      }
    }
  }

  // 2. Separação de conjuntos numéricos (ex.: números naturais vs frações/decimais)
  if (desc.conjuntos.size === 1) {
    const unicoConjunto = Array.from(desc.conjuntos)[0];
    const conjAula = aula.proprioCombinado.conjuntos;
    if (conjAula.size > 0 && !conjAula.has(unicoConjunto)) {
      // Ex.: descritor de "números naturais" não deve casar com aula exclusiva de "frações" ou "decimais"
      return true;
    }
  }

  return false;
}

function pontuarAulaParaDescritor(
  descTextoNorm: string,
  descCodigos: Set<string>,
  descAnalise: TextoAnalisado,
  aula: AulaIndexada
): { score: number; origemMatch: OrigemMatchCurriculo; confianca: "alta" | "media" } | null {
  // Camada 1: Correspondência exata por código oficial (BNCC / SAEB / ENEM)
  if (descCodigos.size > 0) {
    for (const cod of descCodigos) {
      if (aula.codigosDiretos.has(cod)) {
        return { score: 100, origemMatch: "codigo", confianca: "alta" };
      }
    }
    for (const cod of descCodigos) {
      if (aula.codigosAEHerdados.has(cod)) {
        return { score: 74, origemMatch: "codigo", confianca: "media" };
      }
    }
  }

  // Filtro anti-falso-positivo por subdomínio
  if (avaliarConflitoSubdominio(descAnalise, aula)) {
    return null;
  }

  let melhorScore = 0;
  let melhorOrigem: OrigemMatchCurriculo = "conteudo_objetivo";

  const considerar = (score: number, origem: OrigemMatchCurriculo) => {
    if (score > melhorScore) {
      melhorScore = score;
      melhorOrigem = origem;
    }
  };

  // Camada 2A: Descritores da Prova Paulista vinculados à aula
  const avaliarDescritoresLista = (
    lista: DescritorAulaIndexado[],
    pesoExato: number,
    pesoSim: number,
    origem: OrigemMatchCurriculo
  ) => {
    for (const item of lista) {
      if (
        item.textoNorm === descTextoNorm ||
        (descTextoNorm.length >= 22 &&
          item.textoNorm.length >= 22 &&
          (item.textoNorm.includes(descTextoNorm) || descTextoNorm.includes(item.textoNorm)))
      ) {
        considerar(pesoExato, origem);
        continue;
      }
      const sim = calcularSimilaridadeAnalise(descAnalise, item.analise, pesoSim);
      if (sim.score > 0) {
        considerar(sim.score, origem);
      }
    }
  };

  avaliarDescritoresLista(aula.descritoresPPDiretos, 94, 86, "descritor_pp");
  avaliarDescritoresLista(aula.descritoresSaresp, 92, 84, "saresp");
  avaliarDescritoresLista(aula.descritoresPPAE, 74, 64, "descritor_pp");

  // Camada 3: Título, Conteúdo e Objetivos da própria aula
  const simTituloConteudo = calcularSimilaridadeAnalise(descAnalise, aula.tituloConteudo, 86);
  const simObjetivos = calcularSimilaridadeAnalise(descAnalise, aula.objetivos, 80);
  const simProprio = calcularSimilaridadeAnalise(descAnalise, aula.proprioCombinado, 84);

  const scoreConteudoObj = Math.max(simTituloConteudo.score, simObjetivos.score, simProprio.score);
  if (scoreConteudoObj > 0) {
    considerar(scoreConteudoObj, "conteudo_objetivo");
  }

  // Camada 4: Aprendizagem Essencial (AE) — reforça ou captura aulas da mesma AE coerente
  // Só permite match puramente via AE se a AE cobrir forte similaridade (ex.: bigrama técnico ou >=2 tokens específicos)
  const simAE = calcularSimilaridadeAnalise(descAnalise, aula.aeCombinada, 66);
  const aeConfiavel =
    simAE.matchedBigrams >= 1 ||
    simAE.matchedEspecificos >= 2 ||
    (descAnalise.tokensEspecificos.size === 1 && simAE.matchedEspecificos === 1 && simAE.matchedTokens >= 2);

  if (simAE.score > 0 && aeConfiavel) {
    // Se já houve match direto no conteúdo/objetivo, soma pequeno bônus de coerência
    if (scoreConteudoObj >= 40) {
      considerar(Math.min(95, scoreConteudoObj + 8), melhorOrigem);
    } else {
      considerar(simAE.score, "ae");
    }
  }

  const LIMIAR_MINIMO = 42;
  if (melhorScore < LIMIAR_MINIMO) {
    return null;
  }

  return {
    score: melhorScore,
    origemMatch: melhorOrigem,
    confianca: melhorScore >= 68 ? "alta" : "media",
  };
}

// ---------------------------------------------------------------------------
// Formatação compacta de números de aulas e tooltip
// ---------------------------------------------------------------------------

function construirSegmentosAulas(numerosOrdenados: number[]): string[] {
  if (numerosOrdenados.length === 0) return [];
  const segmentos: string[] = [];
  let inicio = numerosOrdenados[0];
  let fim = numerosOrdenados[0];

  const fecharSegmento = () => {
    if (fim === inicio) {
      segmentos.push(`${inicio}`);
    } else if (fim === inicio + 1) {
      segmentos.push(`${inicio}`);
      segmentos.push(`${fim}`);
    } else {
      segmentos.push(`${inicio} a ${fim}`);
    }
  };

  for (let i = 1; i < numerosOrdenados.length; i++) {
    const atual = numerosOrdenados[i];
    if (atual === fim + 1) {
      fim = atual;
    } else {
      fecharSegmento();
      inicio = atual;
      fim = atual;
    }
  }
  fecharSegmento();
  return segmentos;
}

function juntarListaPortugues(itens: string[]): string {
  if (itens.length === 0) return "";
  if (itens.length === 1) return itens[0];
  if (itens.length === 2) return `${itens[0]} e ${itens[1]}`;
  return `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`;
}

export function formatarNumerosAulas(
  numeros: number[],
  maxSegmentosVisiveis?: number
): string {
  const unicos = Array.from(new Set(numeros.filter((n) => Number.isFinite(n) && n > 0))).sort(
    (a, b) => a - b
  );
  if (unicos.length === 0) return "";

  const prefixo = unicos.length === 1 ? "Aula" : "Aulas";
  const segmentos = construirSegmentosAulas(unicos);

  if (maxSegmentosVisiveis && segmentos.length > maxSegmentosVisiveis) {
    const visiveis = segmentos.slice(0, maxSegmentosVisiveis);
    const restantes = segmentos.length - maxSegmentosVisiveis;
    return `${prefixo} ${visiveis.join(", ")} (+${restantes})`;
  }

  return `${prefixo} ${juntarListaPortugues(segmentos)}`;
}

function construirTooltipDetalhes(
  bimestreExibicao: string,
  noBimestreAtual: boolean,
  aulas: CorrespondenciaAulaCurriculo[],
  aesRelacionadas: string[],
  outrosBimestres: MatchBimestreCurriculo[]
): string {
  const linhas: string[] = [
    noBimestreAtual
      ? `Previsto no Mapa de Aprendizagens — ${bimestreExibicao}`
      : `Não encontrado no bimestre atual · Previsto no ${bimestreExibicao}`,
  ];

  if (aesRelacionadas.length > 0) {
    linhas.push(`Aprendizagem Essencial: ${aesRelacionadas.slice(0, 2).join(" / ")}`);
  }

  const maxLinhasAula = 8;
  aulas.slice(0, maxLinhasAula).forEach((a) => {
    const resumo = a.titulo || a.conteudo || "";
    const curto = resumo.length > 80 ? `${resumo.slice(0, 77)}...` : resumo;
    linhas.push(`• Aula ${a.numero}${curto ? `: ${curto}` : ""}`);
  });
  if (aulas.length > maxLinhasAula) {
    linhas.push(`• ... e mais ${aulas.length - maxLinhasAula} aula(s) (${formatarNumerosAulas(aulas.map((x) => x.numero))})`);
  }

  if (noBimestreAtual && outrosBimestres.length > 0) {
    const resumoOutros = outrosBimestres
      .map((o) => `${o.bimestre} (${o.textoAulasCompacto})`)
      .join(" | ");
    linhas.push(`Também abordado em: ${resumoOutros}`);
  }

  return linhas.join("\n");
}

// ---------------------------------------------------------------------------
// API Principal de Cruzamento
// ---------------------------------------------------------------------------

function buscarMatchesNoBimestre(
  descTextoNorm: string,
  descCodigos: Set<string>,
  descAnalise: TextoAnalisado,
  bim: BimestreIndexado
): MatchBimestreCurriculo | null {
  const candidatas: CorrespondenciaAulaCurriculo[] = [];

  for (const aula of bim.aulas) {
    const res = pontuarAulaParaDescritor(descTextoNorm, descCodigos, descAnalise, aula);
    if (!res) continue;
    candidatas.push({
      numero: aula.numero,
      titulo: aula.titulo,
      conteudo: aula.conteudo,
      codigosAE: aula.codigosAE,
      aesTexto: aula.aesTexto,
      score: res.score,
      confianca: res.confianca,
      origemMatch: res.origemMatch,
    });
  }

  if (candidatas.length === 0) return null;

  const melhorScore = Math.max(...candidatas.map((c) => c.score));

  // Quando há correspondência forte, filtra ruídos fracos mantendo todo o bloco relevante
  const corteDinamico = melhorScore >= 72 ? Math.max(42, Math.round(melhorScore * 0.55)) : 42;
  const filtradas = candidatas
    .filter((c) => c.score >= corteDinamico)
    .sort((a, b) => a.numero - b.numero);

  if (filtradas.length === 0) return null;

  const aesSet = new Set<string>();
  filtradas.forEach((a) => {
    if (a.aesTexto.length > 0) {
      a.aesTexto.forEach((ae) => aesSet.add(ae));
    } else {
      a.codigosAE.forEach((c) => aesSet.add(c));
    }
  });

  const numeros = filtradas.map((a) => a.numero);
  return {
    bimestre: bim.bimestre,
    bimestreNumero: bim.bimestreNumero,
    aulas: filtradas,
    textoAulasCompacto: formatarNumerosAulas(numeros, 3),
    textoAulasCompleto: formatarNumerosAulas(numeros),
    aesRelacionadas: Array.from(aesSet),
    melhorScore,
  };
}

export function vincularDescritorAoCurriculo(
  descritor: DescritorHabilidade,
  indice: IndiceCurriculoDiagnostico | null
): ResultadoVinculoCurriculoDescritor | null {
  if (!indice || !descritor?.descricao?.trim()) return null;

  const descTexto = descritor.descricao.trim();
  const descTextoNorm = normalizarTextoSimples(descTexto);
  const descCodigos = extrairCodigos(descTexto);
  const descAnalise = analisarTexto(descTexto);

  if (descCodigos.size === 0 && descAnalise.tokens.size === 0) {
    return null;
  }

  const bimAtualNum = indice.bimestreAtual.match(/([1-4])/)?.[1] || "1";
  let matchAtual: MatchBimestreCurriculo | null = null;
  const outrosBimestres: MatchBimestreCurriculo[] = [];

  for (const bim of indice.bimestres) {
    const match = buscarMatchesNoBimestre(descTextoNorm, descCodigos, descAnalise, bim);
    if (!match) continue;
    if (bim.bimestreNumero === bimAtualNum) {
      matchAtual = match;
    } else {
      outrosBimestres.push(match);
    }
  }

  if (matchAtual) {
    return {
      noBimestreAtual: true,
      bimestreExibicao: matchAtual.bimestre,
      textoAulasCompacto: matchAtual.textoAulasCompacto,
      textoAulasCompleto: matchAtual.textoAulasCompleto,
      aulas: matchAtual.aulas,
      aesRelacionadas: matchAtual.aesRelacionadas,
      tooltipDetalhes: construirTooltipDetalhes(
        matchAtual.bimestre,
        true,
        matchAtual.aulas,
        matchAtual.aesRelacionadas,
        outrosBimestres
      ),
      outrosBimestres,
    };
  }

  if (outrosBimestres.length > 0) {
    // Prioriza o outro bimestre com maior confiança (e, em caso de empate, o mais próximo cronologicamente)
    const ordenados = [...outrosBimestres].sort((a, b) => {
      if (b.melhorScore !== a.melhorScore) return b.melhorScore - a.melhorScore;
      return Number(a.bimestreNumero) - Number(b.bimestreNumero);
    });
    const principal = ordenados[0];
    return {
      noBimestreAtual: false,
      bimestreExibicao: principal.bimestre,
      textoAulasCompacto: principal.textoAulasCompacto,
      textoAulasCompleto: principal.textoAulasCompleto,
      aulas: principal.aulas,
      aesRelacionadas: principal.aesRelacionadas,
      tooltipDetalhes: construirTooltipDetalhes(
        principal.bimestre,
        false,
        principal.aulas,
        principal.aesRelacionadas,
        ordenados.slice(1)
      ),
      outrosBimestres: ordenados,
    };
  }

  return null;
}
