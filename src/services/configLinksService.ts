import { LessonPlanState, initialLessonPlanState } from "../types/lessonPlan";
import { urlParaBase64 } from "../utils/imageHelper";
import {
  limparNomeComponente,
  normalizarTexto,
  SegmentoEscolar,
} from "./googleSheetsService";
import { obterChaveCanonicaDisciplina } from "./curriculumService";

export interface PlanilhasLinksConfig {
  recuperacaoDiagnostica?: string;
  recuperacaoDiagnosticaAnterior?: string;
  recuperacaoDiagnosticaEF?: string;
  recuperacaoDiagnosticaAnteriorEF?: string;
  recuperacaoDiagnosticaEM?: string;
  recuperacaoDiagnosticaAnteriorEM?: string;
  curriculoEF?: string;
  curriculoEM?: string;
  curriculoProvaPaulistaEF?: string;
  curriculoProvaPaulistaEM?: string;
  curriculoEscopo?: string;
  socioemocionais?: string;
  metodologias?: string;
  avaliacao?: string;
  referencias?: string;
  disciplinas?: Record<string, string>;
}

export interface DisciplinaFundida {
  nome: string;              // Nome oficial ou limpo de exibição
  chaveCanonica: string;     // Chave normalizada para comparação
  origemPlanilhaOficial: boolean;
  origemSistema: boolean;
  urlCurriculo?: string;     // URL da planilha de currículo vinculada se houver
  chaveSistemaOriginal?: string; // Chave original que está no JSON se for diferente
}

/**
 * Estrutura Unificada e Sem Redundâncias (Opção A)
 * - 'planilhas': reúne todos os links gerais e a relação de disciplinas/conteúdos.
 * - 'planejamento': dados pedagógicos e cadastrais do plano de aula atual.
 * - A chave de API do Gemini NUNCA é incluída por motivos de segurança e privacidade.
 */
export interface BackupCompletoPlanejadorJSON {
  planilhas: PlanilhasLinksConfig;
  planejamento: LessonPlanState;
}

export const STORAGE_KEYS = {
  CONFIG_JSON: "planejador_configuracao_links_json",
  DADOS_AULA: "planejador_aula_dados_v1",
  DIAGNOSTICO: "planejador_url_planilha_diagnostico",
  DIAGNOSTICO_ANTERIOR: "planejador_url_planilha_diagnostico_anterior",
  DIAGNOSTICO_EF: "planejador_url_planilha_diagnostico_ef",
  DIAGNOSTICO_ANTERIOR_EF: "planejador_url_planilha_diagnostico_anterior_ef",
  DIAGNOSTICO_EM: "planejador_url_planilha_diagnostico_em",
  DIAGNOSTICO_ANTERIOR_EM: "planejador_url_planilha_diagnostico_anterior_em",
  CURRICULO: "planejador_url_planilha_curriculo",
  CURRICULO_EF: "planejador_url_planilha_curriculo_ef",
  CURRICULO_EM: "planejador_url_planilha_curriculo_em",
  CURRICULO_PP_EF: "planejador_url_planilha_curriculo_pp_ef",
  CURRICULO_PP_EM: "planejador_url_planilha_curriculo_pp_em",
  CURRICULO_ESCOPO: "planejador_url_planilha_curriculo_escopo",
  SOCIOEMOCIONAL: "planejador_url_planilha_socioemocional",
  METODOLOGIAS: "planejador_url_planilha_metodologias",
  AVALIACAO: "planejador_url_planilha_avaliacao",
  REFERENCIAS: "planejador_url_planilha_referencias",
};

/**
 * Retorna as URLs de diagnóstico (Ano Atual e Ano Anterior) para o segmento especificado ("ef" ou "em"),
 * mantendo retrocompatibilidade com as chaves legadas (DIAGNOSTICO / DIAGNOSTICO_ANTERIOR).
 */
export function obterUrlsDiagnosticoPorSegmento(segmento: SegmentoEscolar | null): {
  urlAtual: string;
  urlAnterior: string;
  urlAtualOutroSegmento: string;
  urlAnteriorOutroSegmento: string;
} {
  const atualEF = (localStorage.getItem(STORAGE_KEYS.DIAGNOSTICO_EF) || "").trim();
  const anteriorEF = (localStorage.getItem(STORAGE_KEYS.DIAGNOSTICO_ANTERIOR_EF) || "").trim();
  const atualEM = (localStorage.getItem(STORAGE_KEYS.DIAGNOSTICO_EM) || "").trim();
  const anteriorEM = (localStorage.getItem(STORAGE_KEYS.DIAGNOSTICO_ANTERIOR_EM) || "").trim();
  const atualLegado = (localStorage.getItem(STORAGE_KEYS.DIAGNOSTICO) || "").trim();
  const anteriorLegado = (localStorage.getItem(STORAGE_KEYS.DIAGNOSTICO_ANTERIOR) || "").trim();

  if (segmento === "ef") {
    const urlAtual = atualEF || (atualLegado && atualLegado !== atualEM ? atualLegado : "");
    const urlAnterior =
      anteriorEF || (anteriorLegado && anteriorLegado !== anteriorEM ? anteriorLegado : "");
    return {
      urlAtual,
      urlAnterior,
      urlAtualOutroSegmento: atualEM,
      urlAnteriorOutroSegmento: anteriorEM,
    };
  }

  if (segmento === "em") {
    const urlAtual = atualEM || (atualLegado && atualLegado !== atualEF ? atualLegado : "");
    const urlAnterior =
      anteriorEM || (anteriorLegado && anteriorLegado !== anteriorEF ? anteriorLegado : "");
    return {
      urlAtual,
      urlAnterior,
      urlAtualOutroSegmento: atualEF || atualLegado,
      urlAnteriorOutroSegmento: anteriorEF || anteriorLegado,
    };
  }

  return {
    urlAtual: atualLegado || atualEF || atualEM,
    urlAnterior: anteriorLegado || anteriorEF || anteriorEM,
    urlAtualOutroSegmento: atualEF && atualEM ? atualEM : "",
    urlAnteriorOutroSegmento: anteriorEF && anteriorEM ? anteriorEM : "",
  };
}

/**
 * Retorna todas as URLs únicas de planilhas diagnósticas configuradas (EF, EM e legado)
 */
export function obterTodasUrlsDiagnosticoConfiguradas(): string[] {
  const urls: string[] = [];
  const vistas = new Set<string>();
  const adicionar = (raw?: string | null) => {
    const limpa = (raw || "").trim();
    if (!limpa || vistas.has(limpa)) return;
    vistas.add(limpa);
    urls.push(limpa);
  };

  adicionar(localStorage.getItem(STORAGE_KEYS.DIAGNOSTICO_EF));
  adicionar(localStorage.getItem(STORAGE_KEYS.DIAGNOSTICO_EM));
  adicionar(localStorage.getItem(STORAGE_KEYS.DIAGNOSTICO));
  return urls;
}

/**
 * Retorna a URL da planilha de Currículo (Escopo + Prova Paulista) correspondente ao segmento ativo ("ef" ou "em"),
 * sem misturar links do Ensino Fundamental com o Ensino Médio.
 */
export function obterUrlCurriculoPorSegmento(segmento: SegmentoEscolar | null): string {
  const ef = (localStorage.getItem(STORAGE_KEYS.CURRICULO_EF) || "").trim();
  const em = (localStorage.getItem(STORAGE_KEYS.CURRICULO_EM) || "").trim();
  const legado = (localStorage.getItem(STORAGE_KEYS.CURRICULO) || "").trim();

  if (segmento === "ef") {
    if (ef) return ef;
    if (legado && legado !== em) return legado;
    return "";
  }

  if (segmento === "em") {
    if (em) return em;
    if (legado && legado !== ef) return legado;
    return "";
  }

  return legado || ef || em || "";
}

/**
 * Retorna a URL opcional de planilha secundária da Prova Paulista para o segmento ativo ("ef" ou "em")
 */
export function obterUrlProvaPaulistaPorSegmento(segmento: SegmentoEscolar | null): string {
  const ppEF = (localStorage.getItem(STORAGE_KEYS.CURRICULO_PP_EF) || "").trim();
  const ppEM = (localStorage.getItem(STORAGE_KEYS.CURRICULO_PP_EM) || "").trim();
  const legado = (localStorage.getItem(STORAGE_KEYS.CURRICULO_ESCOPO) || "").trim();
  const curEF = (localStorage.getItem(STORAGE_KEYS.CURRICULO_EF) || "").trim();
  const curEM = (localStorage.getItem(STORAGE_KEYS.CURRICULO_EM) || "").trim();

  if (segmento === "ef") {
    if (ppEF) return ppEF;
    if (legado && legado !== curEM && legado !== ppEM) return legado;
    return "";
  }

  if (segmento === "em") {
    if (ppEM) return ppEM;
    if (legado && legado !== curEF && legado !== ppEF) return legado;
    return "";
  }

  return legado || ppEF || ppEM || "";
}

/**
 * Salva a URL da planilha de Currículo para um segmento específico ("ef" ou "em") e dispara sincronização global.
 */
export function salvarUrlCurriculoPorSegmento(
  segmento: SegmentoEscolar,
  url: string,
  atualizarLegado = false
): void {
  const limpa = (url || "").trim();
  const chave = segmento === "em" ? STORAGE_KEYS.CURRICULO_EM : STORAGE_KEYS.CURRICULO_EF;
  if (limpa) {
    localStorage.setItem(chave, limpa);
    if (atualizarLegado) {
      localStorage.setItem(STORAGE_KEYS.CURRICULO, limpa);
    }
  } else {
    localStorage.removeItem(chave);
  }
  window.dispatchEvent(new Event("storage_links_updated"));
}

/**
 * Retorna todas as URLs únicas de planilhas de currículo/escopo disponíveis.
 * Quando um segmento ("ef" ou "em") é informado, restringe às URLs compatíveis com esse segmento
 * para evitar cruzar Prova Paulista do EF com Escopo do EM (e vice-versa).
 */
export function obterTodasUrlsCurriculoConfiguradas(segmento?: SegmentoEscolar | null): string[] {
  const urls: string[] = [];
  const vistas = new Set<string>();

  const curEF = (localStorage.getItem(STORAGE_KEYS.CURRICULO_EF) || "").trim();
  const curEM = (localStorage.getItem(STORAGE_KEYS.CURRICULO_EM) || "").trim();
  const ppEF = (localStorage.getItem(STORAGE_KEYS.CURRICULO_PP_EF) || "").trim();
  const ppEM = (localStorage.getItem(STORAGE_KEYS.CURRICULO_PP_EM) || "").trim();

  const adicionar = (raw?: string | null) => {
    const limpa = (raw || "").trim();
    if (!limpa || vistas.has(limpa)) return;
    if (segmento === "ef" && ((curEM && limpa === curEM) || (ppEM && limpa === ppEM))) return;
    if (segmento === "em" && ((curEF && limpa === curEF) || (ppEF && limpa === ppEF))) return;
    vistas.add(limpa);
    urls.push(limpa);
  };

  if (segmento === "ef") {
    adicionar(curEF);
    adicionar(ppEF);
    adicionar(obterUrlCurriculoPorSegmento("ef"));
    adicionar(obterUrlProvaPaulistaPorSegmento("ef"));
  } else if (segmento === "em") {
    adicionar(curEM);
    adicionar(ppEM);
    adicionar(obterUrlCurriculoPorSegmento("em"));
    adicionar(obterUrlProvaPaulistaPorSegmento("em"));
  } else {
    adicionar(curEF);
    adicionar(curEM);
    adicionar(ppEF);
    adicionar(ppEM);
    adicionar(localStorage.getItem(STORAGE_KEYS.CURRICULO));
    adicionar(localStorage.getItem(STORAGE_KEYS.CURRICULO_ESCOPO));
  }

  const config = obterConfiguracaoLinks();
  if (!segmento) {
    adicionar(config?.planilhas?.curriculoEF);
    adicionar(config?.planilhas?.curriculoEM);
    adicionar(config?.planilhas?.curriculoEscopo);
  }
  const discObj: Record<string, string> =
    (config?.planilhas?.disciplinas as Record<string, string>) ||
    ((config as any)?.disciplinas as Record<string, string>) ||
    {};

  Object.values(discObj).forEach((u) => {
    if (typeof u === "string") adicionar(u);
  });

  return urls;
}

/**
 * Lê a configuração JSON salva
 */
export function obterConfiguracaoLinks(): BackupCompletoPlanejadorJSON | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CONFIG_JSON);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    console.error("Erro ao ler JSON de backup:", e);
    return null;
  }
}

/**
 * Funde disciplinas da planilha oficial com as salvas no sistema JSON em uma lista única consolidada
 */
export function fundirDisciplinas(
  disciplinasPlanilha: string[],
  disciplinasSistema: string[]
): DisciplinaFundida[] {
  const mapa = new Map<string, DisciplinaFundida>();
  const config = obterConfiguracaoLinks();
  const discObj: Record<string, string> =
    (config?.planilhas?.disciplinas as Record<string, string>) ||
    ((config as any)?.disciplinas as Record<string, string>) ||
    {};

  // 1. Processa disciplinas da Planilha Oficial (prioridade de nomenclatura)
  disciplinasPlanilha.forEach((nomeBruto) => {
    const nomeLimpo = limparNomeComponente(nomeBruto);
    if (!nomeLimpo) return;
    const chave = normalizarTexto(nomeLimpo);
    mapa.set(chave, {
      nome: nomeLimpo,
      chaveCanonica: chave,
      origemPlanilhaOficial: true,
      origemSistema: false,
    });
  });

  // 2. Funde as disciplinas salvas no Sistema (JSON)
  disciplinasSistema.forEach((nomeSistema) => {
    const nomeLimpo = limparNomeComponente(nomeSistema);
    if (!nomeLimpo) return;
    const chave = normalizarTexto(nomeLimpo);
    const url = discObj[nomeSistema] || discObj[nomeLimpo] || "";

    const existente = mapa.get(chave);
    if (existente) {
      // Já existia na planilha oficial: apenas marca como presente no sistema e associa a URL da planilha
      existente.origemSistema = true;
      if (url) existente.urlCurriculo = url;
      existente.chaveSistemaOriginal = nomeSistema;
    } else {
      // Não existia na planilha oficial: adiciona como disciplina salva no sistema
      mapa.set(chave, {
        nome: nomeLimpo,
        chaveCanonica: chave,
        origemPlanilhaOficial: false,
        origemSistema: true,
        urlCurriculo: url,
        chaveSistemaOriginal: nomeSistema,
      });
    }
  });

  // Retorna em ordem alfabética
  return Array.from(mapa.values()).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/**
 * Retorna os nomes das disciplinas cadastradas em 'planilhas.disciplinas' (ou formatos legados do JSON)
 */
export function obterDisciplinasCadastradas(): string[] {
  const config = obterConfiguracaoLinks();
  const fontes = [
    config?.planilhas?.disciplinas,
    (config as any)?.planilhasGerais?.disciplinas,
    (config as any)?.disciplinas,
  ];
  const vistas = new Set<string>();
  const lista: string[] = [];
  fontes.forEach((obj) => {
    if (!obj || typeof obj !== "object") return;
    Object.keys(obj).forEach((d) => {
      const limpo = d.trim();
      if (limpo && !vistas.has(limpo)) {
        vistas.add(limpo);
        lista.push(d);
      }
    });
  });
  return lista;
}

/**
 * Aplica a planilha de uma disciplina específica no localStorage
 */
export function aplicarDisciplinaSelecionada(nomeDisciplina: string): string | null {
  const config = obterConfiguracaoLinks();
  const disciplinasObj: Record<string, string> =
    (config?.planilhas?.disciplinas as Record<string, string>) ||
    ((config as any)?.disciplinas as Record<string, string>) ||
    {};

  // Busca exata ou por correspondência canônica (limpa códigos como - 2700)
  let url = disciplinasObj[nomeDisciplina];
  if (!url) {
    const chaveAlvo = normalizarTexto(limparNomeComponente(nomeDisciplina));
    for (const [k, v] of Object.entries(disciplinasObj)) {
      if (normalizarTexto(limparNomeComponente(k)) === chaveAlvo) {
        url = v;
        break;
      }
    }
  }

  if (url && url.trim()) {
    localStorage.setItem(STORAGE_KEYS.CURRICULO, url.trim());
    window.dispatchEvent(new Event("storage_links_updated"));
    return url.trim();
  }
  return null;
}

/**
 * Cadastra uma nova disciplina no arquivo de configuração do sistema
 */
export function cadastrarNovaDisciplina(nomeDisciplina: string, urlPlanilhaCurriculo?: string): void {
  const nomeLimpo = limparNomeComponente(nomeDisciplina.trim());
  if (!nomeLimpo) return;

  const configAtual = obterConfiguracaoLinks() || {
    planilhas: {
      recuperacaoDiagnostica: localStorage.getItem(STORAGE_KEYS.DIAGNOSTICO) || "",
      socioemocionais: localStorage.getItem(STORAGE_KEYS.SOCIOEMOCIONAL) || "",
      metodologias: localStorage.getItem(STORAGE_KEYS.METODOLOGIAS) || "",
      avaliacao: localStorage.getItem(STORAGE_KEYS.AVALIACAO) || "",
      referencias: localStorage.getItem(STORAGE_KEYS.REFERENCIAS) || "",
      disciplinas: {},
    },
    planejamento: {} as any,
  };

  if (!configAtual.planilhas) {
    configAtual.planilhas = {};
  }
  const discMap: Record<string, string> = (configAtual.planilhas.disciplinas as Record<string, string>) || {};
  const chaveAlvo = normalizarTexto(nomeLimpo);
  let urlExistente = discMap[nomeLimpo] || "";
  for (const k of Object.keys(discMap)) {
    if (k !== nomeLimpo && normalizarTexto(limparNomeComponente(k)) === chaveAlvo) {
      if (!urlExistente && typeof discMap[k] === "string" && discMap[k].trim()) {
        urlExistente = discMap[k].trim();
      }
      delete discMap[k];
    }
  }
  if (!discMap[nomeLimpo]) {
    discMap[nomeLimpo] = urlPlanilhaCurriculo?.trim() || urlExistente;
  }
  configAtual.planilhas.disciplinas = discMap;

  localStorage.setItem(STORAGE_KEYS.CONFIG_JSON, JSON.stringify(configAtual, null, 2));
  window.dispatchEvent(new Event("storage_links_updated"));
}

function limparSufixoRotuloDisciplina(nome: string): string {
  return limparNomeComponente(
    (nome || "").replace(/\s*\(\s*(?:oficial|vinculada|sistema|planilha)\s*\)\s*$/i, "").trim()
  );
}

/**
 * Remove uma disciplina do arquivo de configuração do sistema (cobre planilhas.disciplinas e formatos legados)
 */
export function removerDisciplinaCadastrada(nomeDisciplina: string): void {
  const nomeBruto = (nomeDisciplina || "").trim();
  const nomeLimpo = limparSufixoRotuloDisciplina(nomeBruto);
  if (!nomeBruto && !nomeLimpo) return;

  const configAtual = obterConfiguracaoLinks();
  if (!configAtual || typeof configAtual !== "object") return;

  const chaveAlvoNorm = normalizarTexto(nomeLimpo);
  const chaveAlvoCanonica = obterChaveCanonicaDisciplina(nomeLimpo);
  const urlsRemovidas = new Set<string>();

  const limparObjetoDisciplinas = (obj: Record<string, string> | undefined): Record<string, string> | undefined => {
    if (!obj || typeof obj !== "object") return obj;
    const novoMapa: Record<string, string> = { ...obj };
    for (const k of Object.keys(novoMapa)) {
      const kLimpo = limparSufixoRotuloDisciplina(k);
      const kNorm = normalizarTexto(kLimpo);
      const kCanonica = obterChaveCanonicaDisciplina(kLimpo);

      const corresponde =
        k === nomeBruto ||
        k.trim() === nomeBruto ||
        (Boolean(chaveAlvoNorm) && kNorm === chaveAlvoNorm) ||
        (Boolean(chaveAlvoCanonica) && kCanonica === chaveAlvoCanonica);

      if (corresponde) {
        if (typeof novoMapa[k] === "string" && novoMapa[k].trim()) {
          urlsRemovidas.add(novoMapa[k].trim());
        }
        delete novoMapa[k];
      }
    }
    return novoMapa;
  };

  if (configAtual.planilhas && configAtual.planilhas.disciplinas) {
    configAtual.planilhas.disciplinas = limparObjetoDisciplinas(
      configAtual.planilhas.disciplinas as Record<string, string>
    );
  }
  if ((configAtual as any).planilhasGerais?.disciplinas) {
    (configAtual as any).planilhasGerais.disciplinas = limparObjetoDisciplinas(
      (configAtual as any).planilhasGerais.disciplinas
    );
  }
  if ((configAtual as any).disciplinas) {
    (configAtual as any).disciplinas = limparObjetoDisciplinas((configAtual as any).disciplinas);
  }

  localStorage.setItem(STORAGE_KEYS.CONFIG_JSON, JSON.stringify(configAtual, null, 2));

  // Se o link ativo do currículo pertencia exclusivamente à disciplina vinculada removida e há uma planilha de Escopo memorizada, restaura-a
  const urlCurriculoAtual = (localStorage.getItem(STORAGE_KEYS.CURRICULO) || "").trim();
  const urlEscopoSalva = (localStorage.getItem(STORAGE_KEYS.CURRICULO_ESCOPO) || "").trim();
  if (urlCurriculoAtual && urlsRemovidas.has(urlCurriculoAtual) && urlEscopoSalva && urlEscopoSalva !== urlCurriculoAtual) {
    localStorage.setItem(STORAGE_KEYS.CURRICULO, urlEscopoSalva);
  }

  window.dispatchEvent(new Event("storage_links_updated"));
}

/**
 * Remove todas as disciplinas vinculadas salvas no JSON do sistema
 */
export function removerTodasDisciplinasCadastradas(): void {
  const configAtual = obterConfiguracaoLinks();
  if (!configAtual || typeof configAtual !== "object") return;

  if (configAtual.planilhas) {
    configAtual.planilhas.disciplinas = {};
  }
  if ((configAtual as any).planilhasGerais?.disciplinas) {
    (configAtual as any).planilhasGerais.disciplinas = {};
  }
  if ((configAtual as any).disciplinas) {
    (configAtual as any).disciplinas = {};
  }

  localStorage.setItem(STORAGE_KEYS.CONFIG_JSON, JSON.stringify(configAtual, null, 2));

  const urlEscopoSalva = (localStorage.getItem(STORAGE_KEYS.CURRICULO_ESCOPO) || "").trim();
  if (urlEscopoSalva) {
    localStorage.setItem(STORAGE_KEYS.CURRICULO, urlEscopoSalva);
  }

  window.dispatchEvent(new Event("storage_links_updated"));
}


/**
 * Gera o backup no padrão Opção A (sem redundâncias)
 */
export function gerarBackupCompleto(dadosAtuais: LessonPlanState): BackupCompletoPlanejadorJSON {
  const configSalva = obterConfiguracaoLinks();
  const discNome = limparNomeComponente(dadosAtuais.componenteCurricular || "") || "MATEMÁTICA";

  const disciplinasBrutas: Record<string, string> =
    configSalva?.planilhas?.disciplinas ||
    (configSalva as any)?.disciplinas ||
    {
      [discNome]: localStorage.getItem(STORAGE_KEYS.CURRICULO) || "",
    };

  const disciplinasSalvas: Record<string, string> = {};
  Object.entries(disciplinasBrutas).forEach(([k, v]) => {
    const chave = limparNomeComponente(k);
    if (chave && typeof v === "string") {
      if (!disciplinasSalvas[chave] || v.trim()) {
        disciplinasSalvas[chave] = v;
      }
    }
  });

  return {
    planilhas: {
      recuperacaoDiagnostica: localStorage.getItem(STORAGE_KEYS.DIAGNOSTICO) || "",
      recuperacaoDiagnosticaAnterior: localStorage.getItem(STORAGE_KEYS.DIAGNOSTICO_ANTERIOR) || "",
      recuperacaoDiagnosticaEF: localStorage.getItem(STORAGE_KEYS.DIAGNOSTICO_EF) || "",
      recuperacaoDiagnosticaAnteriorEF: localStorage.getItem(STORAGE_KEYS.DIAGNOSTICO_ANTERIOR_EF) || "",
      recuperacaoDiagnosticaEM: localStorage.getItem(STORAGE_KEYS.DIAGNOSTICO_EM) || "",
      recuperacaoDiagnosticaAnteriorEM: localStorage.getItem(STORAGE_KEYS.DIAGNOSTICO_ANTERIOR_EM) || "",
      curriculoEF: localStorage.getItem(STORAGE_KEYS.CURRICULO_EF) || "",
      curriculoEM: localStorage.getItem(STORAGE_KEYS.CURRICULO_EM) || "",
      curriculoProvaPaulistaEF: localStorage.getItem(STORAGE_KEYS.CURRICULO_PP_EF) || "",
      curriculoProvaPaulistaEM: localStorage.getItem(STORAGE_KEYS.CURRICULO_PP_EM) || "",
      curriculoEscopo: localStorage.getItem(STORAGE_KEYS.CURRICULO_ESCOPO) || "",
      socioemocionais: localStorage.getItem(STORAGE_KEYS.SOCIOEMOCIONAL) || "",
      metodologias: localStorage.getItem(STORAGE_KEYS.METODOLOGIAS) || "",
      avaliacao: localStorage.getItem(STORAGE_KEYS.AVALIACAO) || "",
      referencias: localStorage.getItem(STORAGE_KEYS.REFERENCIAS) || "",
      disciplinas: disciplinasSalvas,
    },
    planejamento: {
      ...dadosAtuais,
      componenteCurricular: dadosAtuais.componenteCurricular
        ? dadosAtuais.componenteCurricular.toLocaleUpperCase("pt-BR")
        : "",
    },
  };
}

/**
 * Salva e restaura o backup no sistema
 */
export function restaurarBackupCompleto(
  backup: any,
  onRestaurarDados?: (novosDados: LessonPlanState) => void
): { sucesso: boolean; mensagem: string } {
  if (!backup || typeof backup !== "object") {
    throw new Error("Arquivo ou texto JSON inválido.");
  }

  const normalizarMapaDisciplinas = (obj: any): Record<string, string> | undefined => {
    if (!obj || typeof obj !== "object") return obj;
    const resultado: Record<string, string> = {};
    Object.entries(obj).forEach(([k, v]) => {
      const chave = limparNomeComponente(k);
      if (chave && typeof v === "string") {
        if (!resultado[chave] || v.trim()) {
          resultado[chave] = v;
        }
      }
    });
    return resultado;
  };

  const backupNormalizado = {
    ...backup,
    ...(backup.planilhas && typeof backup.planilhas === "object"
      ? {
          planilhas: {
            ...backup.planilhas,
            ...(backup.planilhas.disciplinas
              ? { disciplinas: normalizarMapaDisciplinas(backup.planilhas.disciplinas) }
              : {}),
          },
        }
      : {}),
    ...(backup.planilhasGerais && typeof backup.planilhasGerais === "object"
      ? {
          planilhasGerais: {
            ...backup.planilhasGerais,
            ...(backup.planilhasGerais.disciplinas
              ? { disciplinas: normalizarMapaDisciplinas(backup.planilhasGerais.disciplinas) }
              : {}),
          },
        }
      : {}),
    ...(backup.disciplinas ? { disciplinas: normalizarMapaDisciplinas(backup.disciplinas) } : {}),
    ...(backup.planejamento && typeof backup.planejamento === "object"
      ? {
          planejamento: {
            ...backup.planejamento,
            ...(typeof backup.planejamento.componenteCurricular === "string"
              ? { componenteCurricular: backup.planejamento.componenteCurricular.toLocaleUpperCase("pt-BR") }
              : {}),
          },
        }
      : {}),
  };

  // 1. Salva a configuração JSON normalizada
  localStorage.setItem(STORAGE_KEYS.CONFIG_JSON, JSON.stringify(backupNormalizado, null, 2));

  // 2. Extrai e salva links de planilhas (incluindo campos separados EF e EM + retrocompatibilidade)
  const planilhas = backupNormalizado.planilhas || backupNormalizado.planilhasGerais;
  if (planilhas) {
    const salvarOuLimpar = (chave: string, valor?: string) => {
      if (typeof valor !== "string") return;
      const limpo = valor.trim();
      if (limpo) localStorage.setItem(chave, limpo);
      else localStorage.removeItem(chave);
    };

    if (planilhas.recuperacaoDiagnostica) {
      localStorage.setItem(STORAGE_KEYS.DIAGNOSTICO, planilhas.recuperacaoDiagnostica.trim());
    }
    if (planilhas.recuperacaoDiagnosticaAnterior) {
      localStorage.setItem(STORAGE_KEYS.DIAGNOSTICO_ANTERIOR, planilhas.recuperacaoDiagnosticaAnterior.trim());
    }
    salvarOuLimpar(STORAGE_KEYS.DIAGNOSTICO_EF, planilhas.recuperacaoDiagnosticaEF);
    salvarOuLimpar(STORAGE_KEYS.DIAGNOSTICO_ANTERIOR_EF, planilhas.recuperacaoDiagnosticaAnteriorEF);
    salvarOuLimpar(STORAGE_KEYS.DIAGNOSTICO_EM, planilhas.recuperacaoDiagnosticaEM);
    salvarOuLimpar(STORAGE_KEYS.DIAGNOSTICO_ANTERIOR_EM, planilhas.recuperacaoDiagnosticaAnteriorEM);
    salvarOuLimpar(STORAGE_KEYS.CURRICULO_EF, planilhas.curriculoEF);
    salvarOuLimpar(STORAGE_KEYS.CURRICULO_EM, planilhas.curriculoEM);
    salvarOuLimpar(STORAGE_KEYS.CURRICULO_PP_EF, planilhas.curriculoProvaPaulistaEF);
    salvarOuLimpar(STORAGE_KEYS.CURRICULO_PP_EM, planilhas.curriculoProvaPaulistaEM);

    if (planilhas.curriculoEscopo) {
      localStorage.setItem(STORAGE_KEYS.CURRICULO_ESCOPO, planilhas.curriculoEscopo.trim());
    }
    if (planilhas.socioemocionais) {
      localStorage.setItem(STORAGE_KEYS.SOCIOEMOCIONAL, planilhas.socioemocionais.trim());
    }
    if (planilhas.metodologias) {
      localStorage.setItem(STORAGE_KEYS.METODOLOGIAS, planilhas.metodologias.trim());
    }
    if (planilhas.avaliacao) {
      localStorage.setItem(STORAGE_KEYS.AVALIACAO, planilhas.avaliacao.trim());
    }
    if (planilhas.referencias) {
      localStorage.setItem(STORAGE_KEYS.REFERENCIAS, planilhas.referencias.trim());
    }
  }

  // 3. Disciplinas e planilha de currículo
  const disciplinasObj = planilhas?.disciplinas || backup.disciplinas;
  let disciplinaAtiva = "";
  if (backup.planejamento && backup.planejamento.componenteCurricular) {
    disciplinaAtiva = limparNomeComponente(String(backup.planejamento.componenteCurricular));
  }

  if (disciplinasObj) {
    const listaDiscs = Object.keys(disciplinasObj);
    const chaveAtiva = normalizarTexto(disciplinaAtiva);
    const alvo =
      (disciplinaAtiva &&
        listaDiscs.find(
          (k) => k === disciplinaAtiva || normalizarTexto(limparNomeComponente(k)) === chaveAtiva
        )) ||
      listaDiscs[0];
    if (alvo && disciplinasObj[alvo]) {
      localStorage.setItem(STORAGE_KEYS.CURRICULO, disciplinasObj[alvo].trim());
    }
  }

  // 4. Restaura dados pedagógicos do planejamento se presentes
  let restaurouPlanejamento = false;
  if (backup.planejamento && typeof backup.planejamento === "object") {
    const dadosCombinados: LessonPlanState = {
      ...initialLessonPlanState,
      ...backup.planejamento,
      componenteCurricular:
        typeof backup.planejamento.componenteCurricular === "string"
          ? backup.planejamento.componenteCurricular.toLocaleUpperCase("pt-BR")
          : initialLessonPlanState.componenteCurricular,
    };

    // Se o backup tiver logoEscolaUrl mas o logoEscolaBase64 estiver vazio, converte assincronamente em background
    if (dadosCombinados.logoEscolaUrl && !dadosCombinados.logoEscolaBase64) {
      urlParaBase64(dadosCombinados.logoEscolaUrl)
        .then((b64) => {
          if (b64) {
            dadosCombinados.logoEscolaBase64 = b64;
            localStorage.setItem(STORAGE_KEYS.DADOS_AULA, JSON.stringify(dadosCombinados));
            if (onRestaurarDados) onRestaurarDados({ ...dadosCombinados });
          }
        })
        .catch((e) => console.warn("Não foi possível carregar imagem do logo restaurada por URL:", e));
    }

    localStorage.setItem(STORAGE_KEYS.DADOS_AULA, JSON.stringify(dadosCombinados));
    if (onRestaurarDados) {
      onRestaurarDados(dadosCombinados);
    }
    restaurouPlanejamento = true;
  }

  // 5. Dispara evento global para que todas as abas e seletor atualizem instantaneamente
  window.dispatchEvent(new Event("storage_links_updated"));

  return {
    sucesso: true,
    mensagem: restaurouPlanejamento
      ? "Backup completo restaurado! Todos os dados pedagógicos, disciplinas e links foram sincronizados. ✔"
      : "Configuração de links e disciplinas sincronizada com sucesso! ✔",
  };
}
