import {
  AulaCurriculoItem,
  AulaDoGrupoAE,
  DescritorProvaPaulista,
  GrupoAprendizagemEssencial,
  ResumoProvaPaulista,
  agruparPorAprendizagemEssencial,
  formatarLinhaAprendizagemEssencial,
  vincularProvaPaulistaAosGrupos,
} from "./curriculumService";
import { extrairSegmentoEscolar } from "./googleSheetsService";
import { SemanaCronogramaInfo } from "../utils/scheduleHelper";

export type ColunaCurriculoOpcao =
  | "tituloConteudo"
  | "tituloAula"
  | "conteudo"
  | "objetivos"
  | "habilidades"
  | "blocosAE"
  | "aprendizagemEssencial"
  | "conteudoComProvaPaulista"
  | "descritorSaresp"
  | "conteudosAvaliadosPP"
  | "objetosSecao3";

export type GrupoOpcaoCronogramaId =
  | "escopo"
  | "aprendizagens"
  | "avaliacoes"
  | "plano";

export interface ColunaCurriculoConfig {
  id: ColunaCurriculoOpcao;
  grupo: GrupoOpcaoCronogramaId;
  grupoLabel: string;
  label: string;
  descricao: string;
  unidadeSingular: string;
  unidadePlural: string;
}

export interface ItemDistribuicaoCronograma {
  id: string;
  texto: string;
  peso: number;
  aula?: number;
}

export interface OpcaoConteudoCronograma extends ColunaCurriculoConfig {
  itens: ItemDistribuicaoCronograma[];
  quantidade: number;
  disponivel: boolean;
}

export interface ContextoConteudoCronograma {
  aulasCurriculo: AulaCurriculoItem[];
  provaPaulista?: ResumoProvaPaulista | null;
  anoEscolar?: string;
  objetosConhecimento?: string;
  aprendizagensNaoConsolidadas?: string;
}

export const GRUPOS_OPCOES_CRONOGRAMA: { id: GrupoOpcaoCronogramaId; label: string }[] = [
  { id: "escopo", label: "Escopo Curricular (Aula a Aula)" },
  { id: "aprendizagens", label: "Aprendizagens Essenciais" },
  { id: "avaliacoes", label: "Foco Avaliativo (Prova Paulista / ENEM / SARESP)" },
  { id: "plano", label: "Integração com o Plano Atual" },
];

export const COLUNAS_CURRICULO_DISPONIVEIS: ColunaCurriculoConfig[] = [
  {
    id: "tituloConteudo",
    grupo: "escopo",
    grupoLabel: "Escopo Curricular (Aula a Aula)",
    label: "Título + Conteúdo da Aula",
    descricao: "Combina o título e o detalhamento de cada aula do Escopo (EF e EM).",
    unidadeSingular: "aula",
    unidadePlural: "aulas",
  },
  {
    id: "tituloAula",
    grupo: "escopo",
    grupoLabel: "Escopo Curricular (Aula a Aula)",
    label: "Somente Título da Aula (enxuto)",
    descricao: "Apenas o título de cada aula para um cronograma mais limpo e objetivo.",
    unidadeSingular: "aula",
    unidadePlural: "aulas",
  },
  {
    id: "conteudo",
    grupo: "escopo",
    grupoLabel: "Escopo Curricular (Aula a Aula)",
    label: "Conteúdo da Aula (detalhado)",
    descricao: "Tópicos de conteúdo específicos de cada aula na planilha.",
    unidadeSingular: "aula",
    unidadePlural: "aulas",
  },
  {
    id: "objetivos",
    grupo: "escopo",
    grupoLabel: "Escopo Curricular (Aula a Aula)",
    label: "Objetivos de Aprendizagem",
    descricao: "Detalhamento das metas de aprendizagem previstas para cada aula.",
    unidadeSingular: "aula",
    unidadePlural: "aulas",
  },
  {
    id: "habilidades",
    grupo: "escopo",
    grupoLabel: "Escopo Curricular (Aula a Aula)",
    label: "Habilidades (BNCC / Currículo)",
    descricao: "Códigos e descrições oficiais das habilidades do Currículo Paulista / BNCC.",
    unidadeSingular: "aula",
    unidadePlural: "aulas",
  },
  {
    id: "blocosAE",
    grupo: "aprendizagens",
    grupoLabel: "Aprendizagens Essenciais",
    label: "Blocos de Aprendizagem Essencial (sem repetição)",
    descricao: "1 cartão por AE com faixa de aulas e peso na Prova Paulista, sem repetir aula a aula.",
    unidadeSingular: "bloco",
    unidadePlural: "blocos",
  },
  {
    id: "aprendizagemEssencial",
    grupo: "aprendizagens",
    grupoLabel: "Aprendizagens Essenciais",
    label: "Aprendizagem Essencial (por aula)",
    descricao: "Macro-habilidade formatada [AE] vinculada a cada aula numerada.",
    unidadeSingular: "aula",
    unidadePlural: "aulas",
  },
  {
    id: "conteudoComProvaPaulista",
    grupo: "avaliacoes",
    grupoLabel: "Foco Avaliativo (Prova Paulista / ENEM / SARESP)",
    label: "Conteúdo + Foco Prova Paulista",
    descricao: "Une o conteúdo da aula aos descritores prioritários da Prova Paulista / ENEM.",
    unidadeSingular: "aula",
    unidadePlural: "aulas",
  },
  {
    id: "descritorSaresp",
    grupo: "avaliacoes",
    grupoLabel: "Foco Avaliativo (Prova Paulista / ENEM / SARESP)",
    label: "Descritores Prova Paulista / SARESP",
    descricao: "Descritores avaliativos (P1/P2/P3 da Prova Paulista, ENEM ou coluna SARESP).",
    unidadeSingular: "aula",
    unidadePlural: "aulas",
  },
  {
    id: "conteudosAvaliadosPP",
    grupo: "avaliacoes",
    grupoLabel: "Foco Avaliativo (Prova Paulista / ENEM / SARESP)",
    label: "Conteúdos Avaliados na Prova Paulista",
    descricao: "Tópicos avaliados diretamente vinculados a cada aula na matriz da Prova Paulista.",
    unidadeSingular: "aula",
    unidadePlural: "aulas",
  },
  {
    id: "objetosSecao3",
    grupo: "plano",
    grupoLabel: "Integração com o Plano Atual",
    label: "Objetos Selecionados na Seção 3",
    descricao: "Distribui exatamente os objetos/AEs já escolhidos e salvos na Seção 3 do plano.",
    unidadeSingular: "item",
    unidadePlural: "itens",
  },
];

function normalizarComparacao(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function limparPlaceholderVazio(valor?: string): string {
  const limpo = (valor || "").trim();
  if (!limpo || limpo === "-" || limpo === "—" || limpo === "–") return "";
  return limpo;
}

function garantirPrefixoAula(numAula: number, texto: string): string {
  const limpo = texto.trim();
  if (!limpo) return "";
  return /^Aula\s+\d+\s*:/i.test(limpo) ? limpo : `Aula ${numAula}: ${limpo}`;
}

function combinarTituloEConteudo(aula: AulaCurriculoItem): string {
  const titulo = limparPlaceholderVazio(aula.tituloAula);
  const conteudo = limparPlaceholderVazio(aula.conteudo);
  if (titulo && conteudo) {
    const normTitulo = normalizarComparacao(titulo);
    const normConteudo = normalizarComparacao(conteudo);
    if (normTitulo === normConteudo || normConteudo.startsWith(normTitulo)) {
      return conteudo;
    }
    if (normTitulo.startsWith(normConteudo)) {
      return titulo;
    }
    return `${titulo} — ${conteudo}`;
  }
  return titulo || conteudo;
}

function deduplicarDescritores(lista: DescritorProvaPaulista[]): DescritorProvaPaulista[] {
  const vistos = new Set<string>();
  const unicos: DescritorProvaPaulista[] = [];

  for (const d of lista) {
    const chave = `${d.prioridade}|${(d.codigo || "").toUpperCase()}|${normalizarComparacao(d.descricao || d.textoOriginal)}`;
    if (!vistos.has(chave)) {
      vistos.add(chave);
      unicos.push(d);
    }
  }

  return unicos.sort((a, b) => a.prioridade - b.prioridade);
}

function formatarDescritorTexto(
  d: DescritorProvaPaulista,
  modo: "completo" | "compacto" = "completo"
): string {
  const prefixo = `[P${d.prioridade}]${d.codigo ? ` ${d.codigo}` : ""}`;
  const desc = (d.descricao || d.textoOriginal || "").trim();
  if (!desc) return prefixo;
  if (modo === "compacto") {
    const textoCurto = desc.length > 95 ? `${desc.slice(0, 92).trim()}...` : desc;
    return `${prefixo}: ${textoCurto}`;
  }
  return `${prefixo}: ${desc}`;
}

function formatarFaixaAulas(numeros: number[]): string {
  const unicos = Array.from(new Set(numeros.filter((n) => Number.isFinite(n) && n > 0))).sort(
    (a, b) => a - b
  );
  if (unicos.length === 0) return "";
  if (unicos.length === 1) return `Aula ${unicos[0]}`;

  const intervalos: string[] = [];
  let inicio = unicos[0];
  let fim = unicos[0];

  for (let i = 1; i < unicos.length; i++) {
    if (unicos[i] === fim + 1) {
      fim = unicos[i];
    } else {
      intervalos.push(inicio === fim ? `${inicio}` : `${inicio} a ${fim}`);
      inicio = unicos[i];
      fim = unicos[i];
    }
  }
  intervalos.push(inicio === fim ? `${inicio}` : `${inicio} a ${fim}`);
  return `Aulas ${intervalos.join(", ")}`;
}

function extrairItensObjetosSecao3(textoBruto?: string): ItemDistribuicaoCronograma[] {
  const texto = (textoBruto || "").trim();
  if (!texto) return [];

  // Remove eventual bloco de resumo consolidado da Prova Paulista ao final do campo
  const semResumoPP = texto
    .split(/\n\s*={3,}\s*RESUMO\s+DA\s+PROVA\s+PAULISTA/i)[0]
    .trim();
  if (!semResumoPP) return [];

  const linhas = semResumoPP
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const linhasPrincipais = linhas.filter((l) => /^•\s+/.test(l) || /^\[AE/i.test(l));
  const fonte =
    linhasPrincipais.length > 0
      ? linhasPrincipais
      : linhas.filter(
          (l) =>
            !/^[-–—]{3,}$/.test(l) &&
            !/^prioridade\s+[123]\b/i.test(l) &&
            !/^-\s*(descritores|habilidades|objetos\s+de\s+conhecimento|conte[uú]dos\s+avaliados)\b/i.test(l)
        );

  const vistos = new Set<string>();
  const itens: ItemDistribuicaoCronograma[] = [];

  fonte.forEach((linha, idx) => {
    const limpa = linha.replace(/^[•\-*]\s*/, "").trim();
    if (!limpa) return;
    const chave = normalizarComparacao(limpa);
    if (vistos.has(chave)) return;
    vistos.add(chave);
    itens.push({
      id: `sec3_${idx + 1}`,
      texto: limpa,
      peso: 1,
    });
  });

  return itens;
}

/**
 * Monta um cartão conciso de retomada/nivelamento a partir da Seção 2 para a 1ª semana do cronograma.
 */
export function montarCartaoRetomadaSecao2(textoSecao2?: string): string {
  const texto = (textoSecao2 || "").trim();
  if (!texto) return "";

  const linhasUteis = texto
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((l) => {
      if (/^={2,}|^-{3,}/.test(l)) return false;
      if (/^(diagn[oó]stico|turmas?\s+analisadas?|per[ií]odo|fonte|observa[cç][aã]o|refer[eê]ncia)\s*:/i.test(l)) {
        return false;
      }
      return true;
    });

  if (linhasUteis.length === 0) return "";

  const topicos = linhasUteis
    .slice(0, 3)
    .map((l) => l.replace(/^[•\-*]\s*/, "").trim())
    .map((l) => (l.length > 130 ? `${l.slice(0, 127).trim()}...` : l));

  const sufixoExtra =
    linhasUteis.length > 3 ? ` (+${linhasUteis.length - 3} ponto(s) da Seção 2)` : "";

  return `Retomada / Nivelamento (Seção 2): ${topicos.join(" | ")}${sufixoExtra}`;
}

interface VinculoAulaResolvido {
  aulaGrupo: AulaDoGrupoAE;
  grupo: GrupoAprendizagemEssencial;
}

function construirMapaVinculosPorAula(
  aulasCurriculo: AulaCurriculoItem[],
  provaPaulista?: ResumoProvaPaulista | null
): {
  gruposVinculados: GrupoAprendizagemEssencial[];
  mapaPorNumeroAula: Map<number, VinculoAulaResolvido>;
} {
  const gruposBase = agruparPorAprendizagemEssencial(aulasCurriculo);
  const gruposVinculados = provaPaulista
    ? vincularProvaPaulistaAosGrupos(gruposBase, provaPaulista)
    : gruposBase;

  const mapaPorNumeroAula = new Map<number, VinculoAulaResolvido>();
  gruposVinculados.forEach((grupo) => {
    grupo.aulas.forEach((aulaGrupo) => {
      if (!mapaPorNumeroAula.has(aulaGrupo.numero)) {
        mapaPorNumeroAula.set(aulaGrupo.numero, { aulaGrupo, grupo });
      }
    });
  });

  return { gruposVinculados, mapaPorNumeroAula };
}

function obterDescritoresDaAula(
  aula: AulaCurriculoItem,
  vinculo?: VinculoAulaResolvido
): {
  descritoresPP: DescritorProvaPaulista[];
  descritoresDiretos: DescritorProvaPaulista[];
  descritorLegado: string;
} {
  const vinculados = vinculo?.aulaGrupo.descritoresProvaPaulista || [];
  const diretos = deduplicarDescritores(
    vinculados.filter((v) => v.tipoVinculo === "direto").map((v) => v.descritor)
  );
  const todosVinculados = deduplicarDescritores(vinculados.map((v) => v.descritor));

  let descritoresPP = diretos.length > 0 ? diretos : todosVinculados;
  if (descritoresPP.length === 0 && vinculo?.grupo.provaPaulista) {
    const pp = vinculo.grupo.provaPaulista;
    descritoresPP = deduplicarDescritores([
      ...pp.prioridade1,
      ...pp.prioridade2,
      ...pp.prioridade3,
    ]);
  }

  return {
    descritoresPP,
    descritoresDiretos: diretos,
    descritorLegado: limparPlaceholderVazio(aula.descritorSaresp),
  };
}

/**
 * Resolve todas as opções do seletor "Conteúdo a distribuir" com rótulos contextuais,
 * contagem real de itens disponíveis e cartões já formatados para distribuição.
 */
export function resolverOpcoesConteudoCronograma(
  contexto: ContextoConteudoCronograma
): OpcaoConteudoCronograma[] {
  const {
    aulasCurriculo,
    provaPaulista,
    anoEscolar = "",
    objetosConhecimento = "",
  } = contexto;

  const ehEnsinoMedio = extrairSegmentoEscolar(anoEscolar) === "em";
  const { gruposVinculados, mapaPorNumeroAula } = construirMapaVinculosPorAula(
    aulasCurriculo,
    provaPaulista
  );

  // 1. Título + Conteúdo da Aula
  const itensTituloConteudo: ItemDistribuicaoCronograma[] = aulasCurriculo
    .map((aula, idx) => {
      const numAula = aula.aula || idx + 1;
      const texto = combinarTituloEConteudo(aula);
      if (!texto) return null;
      return {
        id: `${aula.id}_tc`,
        texto: garantirPrefixoAula(numAula, texto),
        peso: 1,
        aula: numAula,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  // 2. Somente Título da Aula
  const itensTituloAula: ItemDistribuicaoCronograma[] = aulasCurriculo
    .map((aula, idx) => {
      const numAula = aula.aula || idx + 1;
      const titulo = limparPlaceholderVazio(aula.tituloAula);
      if (!titulo) return null;
      return {
        id: `${aula.id}_tit`,
        texto: garantirPrefixoAula(numAula, titulo),
        peso: 1,
        aula: numAula,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  // 3. Conteúdo da Aula (detalhado)
  const itensConteudo: ItemDistribuicaoCronograma[] = aulasCurriculo
    .map((aula, idx) => {
      const numAula = aula.aula || idx + 1;
      const conteudo = limparPlaceholderVazio(aula.conteudo);
      if (!conteudo) return null;
      return {
        id: `${aula.id}_cont`,
        texto: garantirPrefixoAula(numAula, conteudo),
        peso: 1,
        aula: numAula,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  // 4. Objetivos de Aprendizagem
  const itensObjetivos: ItemDistribuicaoCronograma[] = aulasCurriculo
    .map((aula, idx) => {
      const numAula = aula.aula || idx + 1;
      const obj = limparPlaceholderVazio(aula.objetivos);
      if (!obj) return null;
      return {
        id: `${aula.id}_obj`,
        texto: garantirPrefixoAula(numAula, obj),
        peso: 1,
        aula: numAula,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  // 5. Habilidades (BNCC / Currículo)
  const itensHabilidades: ItemDistribuicaoCronograma[] = aulasCurriculo
    .map((aula, idx) => {
      const numAula = aula.aula || idx + 1;
      const hab = limparPlaceholderVazio(aula.habilidades);
      if (!hab) return null;
      return {
        id: `${aula.id}_hab`,
        texto: garantirPrefixoAula(numAula, hab),
        peso: 1,
        aula: numAula,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  // 6. Blocos de Aprendizagem Essencial (sem repetição)
  const itensBlocosAE: ItemDistribuicaoCronograma[] = gruposVinculados
    .map((grupo) => {
      const linhaAE = formatarLinhaAprendizagemEssencial(grupo.aprendizagemEssencial)
        .replace(/^•\s*/, "")
        .trim();
      if (!linhaAE) return null;

      const faixa = formatarFaixaAulas(grupo.aulas.map((a) => a.numero));
      const pp = grupo.provaPaulista;
      const infoPP =
        pp && pp.questoes > 0
          ? `${pp.questoes} ${pp.questoes === 1 ? "questão" : "questões"} / ${pp.percentualProva}% PP`
          : "";
      const meta = [faixa, infoPP].filter(Boolean).join(" · ");

      const matchTag = linhaAE.match(/^(\[[^\]]+\])\s*:\s*(.*)$/);
      const textoFinal = matchTag
        ? `${matchTag[1]}${meta ? ` (${meta})` : ""}: ${matchTag[2]}`
        : `${linhaAE}${meta ? ` (${meta})` : ""}`;

      return {
        id: `bloco_${grupo.id}`,
        texto: textoFinal,
        peso: Math.max(1, grupo.aulasCount || grupo.aulas.length || 1),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  // 7. Aprendizagem Essencial (por aula)
  const itensAEPorAula: ItemDistribuicaoCronograma[] = aulasCurriculo
    .map((aula, idx) => {
      const numAula = aula.aula || idx + 1;
      const aeBruta = limparPlaceholderVazio(aula.aprendizagemEssencial);
      if (!aeBruta) return null;
      const aeFormatada = formatarLinhaAprendizagemEssencial(aeBruta)
        .replace(/^•\s*/, "")
        .trim();
      return {
        id: `${aula.id}_ae`,
        texto: garantirPrefixoAula(numAula, aeFormatada || aeBruta),
        peso: 1,
        aula: numAula,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  // 8 & 9. Descritores da Prova Paulista / ENEM / SARESP e Conteúdo + Foco Prova Paulista
  let usaDescritoresProvaPaulista = false;
  const itensDescritores: ItemDistribuicaoCronograma[] = [];
  const itensConteudoComPP: ItemDistribuicaoCronograma[] = [];
  const itensConteudosAvaliadosPP: ItemDistribuicaoCronograma[] = [];

  aulasCurriculo.forEach((aula, idx) => {
    const numAula = aula.aula || idx + 1;
    const vinculo = mapaPorNumeroAula.get(numAula);
    const { descritoresPP, descritoresDiretos, descritorLegado } = obterDescritoresDaAula(
      aula,
      vinculo
    );

    if (descritoresPP.length > 0) {
      usaDescritoresProvaPaulista = true;
      const textoDescritores = descritoresPP
        .slice(0, 3)
        .map((d) => formatarDescritorTexto(d, descritoresPP.length > 1 ? "compacto" : "completo"))
        .join(" | ");
      const sufixoMais = descritoresPP.length > 3 ? ` (+${descritoresPP.length - 3})` : "";
      itensDescritores.push({
        id: `${aula.id}_desc`,
        texto: garantirPrefixoAula(numAula, `${textoDescritores}${sufixoMais}`),
        peso: 1,
        aula: numAula,
      });

      // Conteúdo + Foco Prova Paulista (prioriza descritores diretos ou P1 para manter cartão enxuto)
      const baseConteudo = combinarTituloEConteudo(aula);
      if (baseConteudo) {
        const focoCandidatos =
          descritoresDiretos.length > 0
            ? descritoresDiretos
            : descritoresPP.filter((d) => d.prioridade === 1).length > 0
              ? descritoresPP.filter((d) => d.prioridade === 1)
              : descritoresPP;
        const focoTexto = focoCandidatos
          .slice(0, 2)
          .map((d) => formatarDescritorTexto(d, "compacto"))
          .join("; ");
        const rotuloFoco = ehEnsinoMedio ? "Foco PP/ENEM" : "Foco PP";
        itensConteudoComPP.push({
          id: `${aula.id}_cpp`,
          texto: garantirPrefixoAula(numAula, `${baseConteudo} · ${rotuloFoco}: ${focoTexto}`),
          peso: 1,
          aula: numAula,
        });
      }
    } else if (descritorLegado) {
      itensDescritores.push({
        id: `${aula.id}_desc`,
        texto: garantirPrefixoAula(numAula, descritorLegado),
        peso: 1,
        aula: numAula,
      });

      const baseConteudo = combinarTituloEConteudo(aula);
      if (baseConteudo) {
        const focoCurto =
          descritorLegado.length > 110
            ? `${descritorLegado.slice(0, 107).trim()}...`
            : descritorLegado;
        itensConteudoComPP.push({
          id: `${aula.id}_cpp`,
          texto: garantirPrefixoAula(numAula, `${baseConteudo} · Descritor: ${focoCurto}`),
          peso: 1,
          aula: numAula,
        });
      }
    }

    // 10. Conteúdos Avaliados na Prova Paulista
    const conteudosVinculados =
      vinculo?.aulaGrupo.conteudosAvaliadosVinculados?.length
        ? vinculo.aulaGrupo.conteudosAvaliadosVinculados
        : vinculo?.grupo.provaPaulista?.conteudosAvaliados || [];
    if (conteudosVinculados.length > 0) {
      const unicos = Array.from(new Set(conteudosVinculados.map((c) => c.trim()).filter(Boolean)));
      if (unicos.length > 0) {
        itensConteudosAvaliadosPP.push({
          id: `${aula.id}_capp`,
          texto: garantirPrefixoAula(numAula, unicos.slice(0, 4).join("; ")),
          peso: 1,
          aula: numAula,
        });
      }
    }
  });

  // 11. Objetos Selecionados na Seção 3
  const itensSecao3 = extrairItensObjetosSecao3(objetosConhecimento);

  const labelDescritores = usaDescritoresProvaPaulista
    ? ehEnsinoMedio
      ? "Descritores Prova Paulista / ENEM"
      : "Descritores Prova Paulista (P1/P2/P3)"
    : "Descritor SARESP";

  const labelConteudoComPP = ehEnsinoMedio
    ? "Conteúdo + Foco Prova Paulista / ENEM"
    : "Conteúdo + Foco Prova Paulista";

  const mapaItens: Record<ColunaCurriculoOpcao, ItemDistribuicaoCronograma[]> = {
    tituloConteudo: itensTituloConteudo,
    tituloAula: itensTituloAula,
    conteudo: itensConteudo,
    objetivos: itensObjetivos,
    habilidades: itensHabilidades,
    blocosAE: itensBlocosAE,
    aprendizagemEssencial: itensAEPorAula,
    conteudoComProvaPaulista: itensConteudoComPP,
    descritorSaresp: itensDescritores,
    conteudosAvaliadosPP: itensConteudosAvaliadosPP,
    objetosSecao3: itensSecao3,
  };

  return COLUNAS_CURRICULO_DISPONIVEIS.map((cfg) => {
    const itens = mapaItens[cfg.id] || [];
    const labelDinamico =
      cfg.id === "descritorSaresp"
        ? labelDescritores
        : cfg.id === "conteudoComProvaPaulista"
          ? labelConteudoComPP
          : cfg.label;

    return {
      ...cfg,
      label: labelDinamico,
      itens,
      quantidade: itens.length,
      disponivel: itens.length > 0,
    };
  });
}

/**
 * Seleciona a melhor opção disponível quando a opção atual está sem dados.
 */
export function escolherMelhorOpcaoDisponivel(
  opcoes: OpcaoConteudoCronograma[],
  atual: ColunaCurriculoOpcao
): ColunaCurriculoOpcao {
  const encontrada = opcoes.find((o) => o.id === atual);
  if (encontrada && encontrada.disponivel) return atual;

  const prioridadeFallback: ColunaCurriculoOpcao[] = [
    "tituloConteudo",
    "conteudo",
    "tituloAula",
    "blocosAE",
    "aprendizagemEssencial",
    "objetivos",
    "habilidades",
    "descritorSaresp",
    "objetosSecao3",
  ];

  for (const id of prioridadeFallback) {
    const cand = opcoes.find((o) => o.id === id && o.disponivel);
    if (cand) return cand.id;
  }

  return atual;
}

/**
 * Distribui itens (aulas ou blocos ponderados) proporcionalmente pelas semanas letivas.
 */
export function distribuirItensNasSemanas(
  itens: ItemDistribuicaoCronograma[],
  semanas: SemanaCronogramaInfo[],
  opcoes?: {
    cartaoInicialSemana1?: string;
    alinharBlocosAoInicio?: boolean;
  }
): string[][] {
  if (semanas.length === 0) return [];
  const itensPorSemana = semanas.map(() => [] as string[]);

  if (opcoes?.cartaoInicialSemana1?.trim()) {
    itensPorSemana[0].push(opcoes.cartaoInicialSemana1.trim());
  }

  if (itens.length === 0) return itensPorSemana;

  const pesosSemanas = semanas.map((semana) => semana.aulasPrevistas);
  const pesoTotalSemanas = pesosSemanas.reduce((total, peso) => total + peso, 0);
  const pesosDistribuicao = pesoTotalSemanas > 0 ? pesosSemanas : pesosSemanas.map(() => 1);
  const capacidadeTotal = pesosDistribuicao.reduce((total, peso) => total + peso, 0);

  let acumuladoSem = 0;
  const limites = pesosDistribuicao.map((peso) => {
    acumuladoSem += peso;
    return acumuladoSem;
  });

  const pesoTotalItens = itens.reduce((acc, item) => acc + Math.max(1, item.peso || 1), 0);
  const usarInicioDoBloco =
    Boolean(opcoes?.alinharBlocosAoInicio) && itens.length < semanas.length;

  let pesoAcumuladoItem = 0;
  itens.forEach((item) => {
    const pesoItem = Math.max(1, item.peso || 1);
    const posicaoRelativa = usarInicioDoBloco
      ? pesoAcumuladoItem / pesoTotalItens
      : (pesoAcumuladoItem + pesoItem * 0.5) / pesoTotalItens;
    const ponto = posicaoRelativa * capacidadeTotal;
    const indiceSemana = limites.findIndex((limite) => ponto < limite);
    const idxFinal = indiceSemana === -1 ? semanas.length - 1 : Math.max(indiceSemana, 0);
    itensPorSemana[idxFinal].push(item.texto);
    pesoAcumuladoItem += pesoItem;
  });

  return itensPorSemana;
}
