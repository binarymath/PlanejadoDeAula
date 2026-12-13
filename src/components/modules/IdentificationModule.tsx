import React, { useRef, useState, useEffect, useMemo } from "react";
import {
  UserCheck,
  School,
  Upload,
  Trash2,
  Plus,
  Calendar,
  Layers,
  Calculator,
  AlertCircle,
  HelpCircle,
  Link as LinkIcon,
  Loader2,
  ExternalLink,
  CalendarRange,
  Settings2,
  X,
  Filter,
  WandSparkles,
  CheckCircle2,
  Sparkles,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import {
  LessonPlanState,
  TurmaPlanejada,
  FeriadoExcecao,
  TipoEventoEscolar,
  CalendarioBimestres,
  CALENDARIO_BIMESTRES_PADRAO,
} from "../../types/lessonPlan";
import { SPREADSHEETS_CONFIG } from "../../config/spreadsheets";
import { SpreadsheetConnector } from "../common/SpreadsheetConnector";
import {
  calcularAulasPrevistas,
  calcularDiasLetivosAno,
} from "../../utils/classCalculator";
import {
  obterDisciplinasCadastradas,
  obterConfiguracaoLinks,
  obterTodasUrlsCurriculoConfiguradas,
  obterTodasUrlsDiagnosticoConfiguradas,
  obterUrlCurriculoPorSegmento,
  aplicarDisciplinaSelecionada,
  cadastrarNovaDisciplina,
  removerDisciplinaCadastrada,
  removerTodasDisciplinasCadastradas,
  STORAGE_KEYS,
} from "../../services/configLinksService";
import {
  obterDisciplinasDaPlanilhaDiagnostico,
  obterTurmasEAnosDiagnosticoPorDisciplina,
  padronizarNomeTurma,
  limparNomeComponente,
  normalizarTexto,
  extrairNivelEscolar,
  extrairLetraTurma,
  extrairSegmentoEscolar,
  formatarRotuloNivelEscolar,
  SegmentoEscolar,
} from "../../services/googleSheetsService";
import {
  DisciplinaEscopoOrigem,
  ResultadoAnosEscopoDisciplina,
  obterDisciplinasEscopoDeUrls,
  obterAnosEscopoPorDisciplinaDeUrls,
  obterSegmentosPadraoComponente,
  obterAnosPadraoPorSegmentos,
  obterChaveCanonicaDisciplina,
} from "../../services/curriculumService";
import { urlParaBase64 } from "../../utils/imageHelper";
import { GuideSuggestionModal } from "../common/GuideSuggestionModal";
import {
  gerarSugestaoGuiaCompleto,
  OPCOES_SUGESTAO_PADRAO,
  ResumoSecaoGerada,
} from "../../services/guideSuggestionService";

interface IdentificationModuleProps {
  data: LessonPlanState;
  onChange: (field: keyof LessonPlanState, value: any) => void;
  onBatchChange?: (fields: Partial<LessonPlanState>) => void;
  onNavigateTab?: (tabId: string) => void;
  onOpenPreview?: () => void;
}

export const IdentificationModule: React.FC<IdentificationModuleProps> = ({
  data,
  onChange,
  onBatchChange,
  onNavigateTab,
  onOpenPreview,
}) => {
  const config = SPREADSHEETS_CONFIG.identificacao;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const turmas = Array.isArray(data.turmas) && data.turmas.length > 0 ? data.turmas : [
    { id: "1", nome: data.anoEscolar || "", aulasPorDia: { seg: 0, ter: 0, qua: 0, qui: 0, sex: 0 } }
  ];

  const feriados = Array.isArray(data.feriadosExcecoes) ? data.feriadosExcecoes : [];

  // Estado para novo evento / exceção
  const [novoFeriadoData, setNovoFeriadoData] = useState("");
  const [novoFeriadoDataFim, setNovoFeriadoDataFim] = useState("");
  const [novoFeriadoMotivo, setNovoFeriadoMotivo] = useState("");
  const [novoFeriadoTipo, setNovoFeriadoTipo] = useState<TipoEventoEscolar>("nao_letivo");

  // Estado para modal dos 4 bimestres e filtro de exibição de eventos
  const [modalBimestresAberto, setModalBimestresAberto] = useState<boolean>(false);
  const [verTodosEventosAno, setVerTodosEventosAno] = useState<boolean>(false);
  const [modalSugestaoGuiaAberto, setModalSugestaoGuiaAberto] = useState<boolean>(false);
  const [gerandoGuiaRapido, setGerandoGuiaRapido] = useState<boolean>(false);
  const [relatorioGuiaRapido, setRelatorioGuiaRapido] = useState<ResumoSecaoGerada[] | null>(null);

  const handlePreencherGuiaDireto = async () => {
    try {
      setGerandoGuiaRapido(true);
      const resultado = await gerarSugestaoGuiaCompleto(data, {
        ...OPCOES_SUGESTAO_PADRAO,
        modoPreenchimento: "substituir_tudo",
      });
      if (onBatchChange) {
        onBatchChange(resultado.camposAtualizados);
      } else {
        Object.entries(resultado.camposAtualizados).forEach(([k, v]) => {
          onChange(k as keyof LessonPlanState, v);
        });
      }
      setRelatorioGuiaRapido(resultado.relatorio);
      setModalSugestaoGuiaAberto(true);
    } catch (err) {
      console.error("Erro ao preencher guia automaticamente:", err);
      alert("Erro ao gerar sugestão do guia. Tente novamente.");
    } finally {
      setGerandoGuiaRapido(false);
    }
  };

  // Calendário efetivo dos 4 bimestres (persistido em data.calendarioBimestres)
  const calendarioEfetivo = useMemo<CalendarioBimestres>(() => {
    return {
      ...CALENDARIO_BIMESTRES_PADRAO,
      ...(data.calendarioBimestres || {}),
    };
  }, [data.calendarioBimestres]);

  // Listas SEPARADAS: Disciplinas Oficiais (Planilhas) vs. Disciplinas Vinculadas (Sistema / JSON)
  const [disciplinasJSON, setDisciplinasJSON] = useState<string[]>(() => obterDisciplinasCadastradas());
  const [disciplinasColunaD, setDisciplinasColunaD] = useState<string[]>([]);
  const [disciplinasEscopo, setDisciplinasEscopo] = useState<DisciplinaEscopoOrigem[]>([]);
  const [atualizandoDisciplinas, setAtualizandoDisciplinas] = useState<boolean>(false);
  const [origemDisciplinaSelecionada, setOrigemDisciplinaSelecionada] = useState<"oficial" | "vinculada" | null>(null);
  const [cadastrandoNovaDisc, setCadastrandoNovaDisc] = useState<boolean>(false);
  const [novaDiscTexto, setNovaDiscTexto] = useState<string>("");

  const obterChaveDisciplina = (nome: string): string => {
    const limpo = limparNomeComponente(nome);
    return obterChaveCanonicaDisciplina(limpo) || normalizarTexto(limpo);
  };

  // Disciplinas Oficiais (Planilha de Diagnóstico + abas Escopo da planilha de currículo, sem duplicidades)
  const disciplinasOficiais = useMemo(() => {
    const mapa = new Map<string, { nome: string; chaveCanonica: string; urlEscopo?: string }>();

    disciplinasColunaD.forEach((nomeBruto) => {
      const nomeLimpo = limparNomeComponente(nomeBruto);
      if (!nomeLimpo) return;
      const chave = obterChaveDisciplina(nomeLimpo);
      if (!mapa.has(chave)) {
        mapa.set(chave, { nome: nomeLimpo, chaveCanonica: chave });
      }
    });

    disciplinasEscopo.forEach((itemEscopo) => {
      const nomeLimpo = limparNomeComponente(itemEscopo.nome);
      if (!nomeLimpo) return;
      const chave = itemEscopo.chaveCanonica || obterChaveDisciplina(nomeLimpo);
      const existente = mapa.get(chave);
      if (existente) {
        if (!existente.urlEscopo && itemEscopo.urlOrigem) {
          existente.urlEscopo = itemEscopo.urlOrigem;
        }
      } else {
        mapa.set(chave, {
          nome: nomeLimpo,
          chaveCanonica: chave,
          urlEscopo: itemEscopo.urlOrigem,
        });
      }
    });

    return Array.from(mapa.values()).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [disciplinasColunaD, disciplinasEscopo]);

  // Disciplinas Vinculadas (salvas no JSON do Sistema em planilhas.disciplinas)
  const disciplinasVinculadas = useMemo(() => {
    const config = obterConfiguracaoLinks();
    const discObj: Record<string, string> = {
      ...(((config as any)?.disciplinas as Record<string, string>) || {}),
      ...(((config as any)?.planilhasGerais?.disciplinas as Record<string, string>) || {}),
      ...((config?.planilhas?.disciplinas as Record<string, string>) || {}),
    };
    const mapa = new Map<string, { nome: string; chaveCanonica: string; chaveSistemaOriginal: string; urlCurriculo: string }>();
    disciplinasJSON.forEach((nomeSistema) => {
      const nomeLimpo = limparNomeComponente(
        nomeSistema.replace(/\s*\(\s*(?:oficial|vinculada|sistema|planilha)\s*\)\s*$/i, "").trim()
      );
      if (!nomeLimpo) return;
      const chave = obterChaveDisciplina(nomeLimpo);
      if (!mapa.has(chave)) {
        mapa.set(chave, {
          nome: nomeLimpo,
          chaveCanonica: chave,
          chaveSistemaOriginal: nomeSistema,
          urlCurriculo: (discObj[nomeSistema] || discObj[nomeLimpo] || "").trim(),
        });
      }
    });
    return Array.from(mapa.values()).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [disciplinasJSON]);

  const handleRemoverDisciplinaVinculada = (
    chaveOriginal: string,
    nomeExibicao: string,
    chaveCanonica: string
  ) => {
    removerDisciplinaCadastrada(chaveOriginal || nomeExibicao);
    setDisciplinasJSON(obterDisciplinasCadastradas());

    if (
      disciplinaAtualInfo &&
      disciplinaAtualInfo.origem === "vinculada" &&
      obterChaveDisciplina(disciplinaAtualInfo.nome) === chaveCanonica
    ) {
      const existeNaPlanilha = disciplinasOficiais.find((d) => d.chaveCanonica === chaveCanonica);
      if (existeNaPlanilha) {
        setOrigemDisciplinaSelecionada("oficial");
        onChange("componenteCurricular", existeNaPlanilha.nome);
      } else {
        setOrigemDisciplinaSelecionada(null);
        onChange("componenteCurricular", "");
      }
    }
  };

  const handleRemoverTodasVinculadas = () => {
    removerTodasDisciplinasCadastradas();
    setDisciplinasJSON(obterDisciplinasCadastradas());

    if (disciplinaAtualInfo && disciplinaAtualInfo.origem === "vinculada") {
      const chaveAtual = obterChaveDisciplina(disciplinaAtualInfo.nome);
      const existeNaPlanilha = disciplinasOficiais.find((d) => d.chaveCanonica === chaveAtual);
      if (existeNaPlanilha) {
        setOrigemDisciplinaSelecionada("oficial");
        onChange("componenteCurricular", existeNaPlanilha.nome);
      } else {
        setOrigemDisciplinaSelecionada(null);
        onChange("componenteCurricular", "");
      }
    }
  };

  // Identifica a disciplina selecionada atual em cada lista separadamente
  const disciplinaAtualInfo = useMemo(() => {
    if (!data.componenteCurricular) return null;
    const chaveAtual = obterChaveDisciplina(data.componenteCurricular);
    const emOficiais = disciplinasOficiais.find((d) => d.chaveCanonica === chaveAtual) || null;
    const emVinculadas = disciplinasVinculadas.find((d) => d.chaveCanonica === chaveAtual) || null;

    if (origemDisciplinaSelecionada === "vinculada" && emVinculadas) {
      return { origem: "vinculada" as const, nome: emVinculadas.nome, chaveSistemaOriginal: emVinculadas.chaveSistemaOriginal };
    }
    if (origemDisciplinaSelecionada === "oficial" && emOficiais) {
      return { origem: "oficial" as const, nome: emOficiais.nome };
    }

    // Inferência inicial quando o plano é recarregado: compara a URL ativa com a URL vinculada no JSON
    const urlAtiva = (localStorage.getItem(STORAGE_KEYS.CURRICULO) || "").trim();
    if (emVinculadas && emVinculadas.urlCurriculo && emVinculadas.urlCurriculo === urlAtiva && !emOficiais) {
      return { origem: "vinculada" as const, nome: emVinculadas.nome, chaveSistemaOriginal: emVinculadas.chaveSistemaOriginal };
    }
    if (emOficiais) {
      return { origem: "oficial" as const, nome: emOficiais.nome };
    }
    if (emVinculadas) {
      return { origem: "vinculada" as const, nome: emVinculadas.nome, chaveSistemaOriginal: emVinculadas.chaveSistemaOriginal };
    }
    return null;
  }, [disciplinasOficiais, disciplinasVinculadas, data.componenteCurricular, origemDisciplinaSelecionada]);

  // Garante que o componente curricular ativo fique sempre em caixa alta
  useEffect(() => {
    if (!data.componenteCurricular) return;
    const caixaAlta = data.componenteCurricular.toLocaleUpperCase("pt-BR");
    if (data.componenteCurricular !== caixaAlta) {
      onChange("componenteCurricular", caixaAlta);
    }
  }, [data.componenteCurricular]);

  // Busca disciplinas, anos/séries e turmas diretamente nas planilhas conectadas
  const [turmasPlanilha, setTurmasPlanilha] = useState<string[]>([]);
  const [anosPlanilhaDiagnosticoDisciplina, setAnosPlanilhaDiagnosticoDisciplina] = useState<string[]>([]);
  const [resultadoEscopoDisciplina, setResultadoEscopoDisciplina] =
    useState<ResultadoAnosEscopoDisciplina>({
      anos: [],
      segmentos: [],
      encontrouDisciplina: false,
      urlsPorSegmento: {},
    });
  const [carregandoAnosComponente, setCarregandoAnosComponente] = useState<boolean>(false);
  const [componenteResolvido, setComponenteResolvido] = useState<string>("__inicial__");
  const [mostrarTodosAnosManual, setMostrarTodosAnosManual] = useState<boolean>(false);
  const [avisoTurmasLimpos, setAvisoTurmasLimpos] = useState<{
    componente: string;
    segmentosDestino: SegmentoEscolar[];
    turmasAnteriores: TurmaPlanejada[];
    anoEscolarAnterior: string;
    aulasPrevistasAnterior: string;
    controleFrequenciaAnterior: string;
    nomesRemovidos: string[];
  } | null>(null);
  const requisicaoPlanilhasRef = useRef<number>(0);

  const componenteAtivoTrim = (data.componenteCurricular || "").trim();

  // Ao trocar de Componente Curricular, volta à filtragem automática e limpa avisos antigos
  const componenteAnteriorRef = useRef<string>(componenteAtivoTrim);
  useEffect(() => {
    if (componenteAnteriorRef.current !== componenteAtivoTrim) {
      componenteAnteriorRef.current = componenteAtivoTrim;
      setMostrarTodosAnosManual(false);
      setAvisoTurmasLimpos(null);
    }
  }, [componenteAtivoTrim]);

  const OPCOES_ANO_ESCOLAR: {
    segmento: SegmentoEscolar;
    titulo: string;
    itens: { nivel: string; rotulo: string }[];
  }[] = [
    {
      segmento: "ef",
      titulo: "Ensino Fundamental",
      itens: [
        { nivel: "6", rotulo: "6º Ano" },
        { nivel: "7", rotulo: "7º Ano" },
        { nivel: "8", rotulo: "8º Ano" },
        { nivel: "9", rotulo: "9º Ano" },
      ],
    },
    {
      segmento: "em",
      titulo: "Ensino Médio",
      itens: [
        { nivel: "1", rotulo: "1ª Série" },
        { nivel: "2", rotulo: "2ª Série" },
        { nivel: "3", rotulo: "3ª Série" },
      ],
    },
  ];

  // Monta um texto oficial para data.anoEscolar preservando sempre o Ano/Série (EF ou EM) + turmas
  const montarResumoAnoEscolar = (
    turmasLista: TurmaPlanejada[],
    anoEscolarAtual: string
  ): string => {
    const nomesPreenchidos = turmasLista
      .map((t) => t.nome.trim())
      .filter(Boolean);

    if (nomesPreenchidos.length === 0) {
      return anoEscolarAtual;
    }

    const nomesPadrao = Array.from(
      new Set(nomesPreenchidos.map((n) => padronizarNomeTurma(n)).filter(Boolean))
    );
    const rotulosAno = Array.from(
      new Set(
        nomesPreenchidos
          .map((n) => {
            const nivel = extrairNivelEscolar(n);
            const seg = extrairSegmentoEscolar(n);
            return nivel ? formatarRotuloNivelEscolar(nivel, seg) : "";
          })
          .filter(Boolean)
      )
    );

    if (rotulosAno.length === 0) {
      return nomesPadrao.join(", ");
    }

    // Se todos os nomes digitados já forem apenas o rótulo do ano (ex.: "1ª Série" sem letra), evita redundância
    const temLetrasTurma = nomesPreenchidos.some((n) => Boolean(extrairLetraTurma(n)));
    if (!temLetrasTurma) {
      return rotulosAno.join(", ");
    }

    return `${rotulosAno.join(", ")} (${nomesPadrao.join(", ")})`;
  };

  // Filtro visual do Ano Escolar / Série ativo no seletor (trocar de série apenas muda a visualização sem apagar as turmas já selecionadas)
  const [anoFiltroUI, setAnoFiltroUI] = useState<{
    nivel: string;
    segmento: SegmentoEscolar;
  } | null>(null);

  // Detecta o Ano Escolar / Série ativo a partir da escolha no seletor, das turmas preenchidas ou de data.anoEscolar
  const anoEscolarAtivoInfo = useMemo(() => {
    if (anoFiltroUI) {
      const rotulo = formatarRotuloNivelEscolar(anoFiltroUI.nivel, anoFiltroUI.segmento);
      const nomeSegmento =
        anoFiltroUI.segmento === "em" ? "Ensino Médio" : "Ensino Fundamental";
      return {
        nivel: anoFiltroUI.nivel,
        segmento: anoFiltroUI.segmento,
        rotulo,
        nomeSegmento,
      };
    }

    const primeiraTurmaComNome = turmas.find((t) => t.nome.trim().length > 0)?.nome || "";
    const fonte = primeiraTurmaComNome || data.anoEscolar || "";
    const nivel = extrairNivelEscolar(fonte);
    const segmento = extrairSegmentoEscolar(fonte);
    const rotulo = nivel ? formatarRotuloNivelEscolar(nivel, segmento) : "";
    const nomeSegmento =
      segmento === "em"
        ? "Ensino Médio"
        : segmento === "ef"
          ? "Ensino Fundamental"
          : "";
    return { nivel, segmento, rotulo, nomeSegmento };
  }, [anoFiltroUI, turmas, data.anoEscolar]);

  const dadosAssincronosProntos =
    !carregandoAnosComponente && componenteResolvido === componenteAtivoTrim;

  // Motor de identificação automática de segmentos e anos/séries em 3 camadas:
  // 1) Planilhas de Currículo (Escopo/Prova Paulista) filtradas pelo componente
  // 2) Planilhas de Diagnóstico (Coluna D) filtradas pelo componente
  // 3) Fallback pedagógico BNCC / Currículo Paulista quando não houver planilhas ou o componente for manual
  const identificacaoAnosComponente = useMemo(() => {
    const ordenarAnos = (lista: string[]) =>
      Array.from(new Set(lista)).sort((a, b) => {
        const segA = extrairSegmentoEscolar(a) === "em" ? 1 : 0;
        const segB = extrairSegmentoEscolar(b) === "em" ? 1 : 0;
        if (segA !== segB) return segA - segB;
        return a.localeCompare(b, "pt-BR", { numeric: true });
      });

    // Enquanto as planilhas do novo componente estão sendo lidas, evita mostrar dados do componente anterior
    if (!dadosAssincronosProntos && componenteAtivoTrim) {
      const segsPadrao = obterSegmentosPadraoComponente(componenteAtivoTrim);
      return {
        anos: obterAnosPadraoPorSegmentos(segsPadrao),
        segmentos: segsPadrao as SegmentoEscolar[],
        origem: "bncc_provisorio" as const,
        anosDasPlanilhasSet: new Set<string>(),
      };
    }

    const anosCombinadosPlanilhas = ordenarAnos([
      ...resultadoEscopoDisciplina.anos,
      ...anosPlanilhaDiagnosticoDisciplina,
    ]);

    if (componenteAtivoTrim && anosCombinadosPlanilhas.length > 0) {
      const segs = Array.from(
        new Set(
          anosCombinadosPlanilhas
            .map((a) => extrairSegmentoEscolar(a))
            .filter((s): s is SegmentoEscolar => Boolean(s))
        )
      );
      return {
        anos: anosCombinadosPlanilhas,
        segmentos: segs,
        origem: "planilhas" as const,
        anosDasPlanilhasSet: new Set<string>(anosCombinadosPlanilhas),
      };
    }

    if (componenteAtivoTrim) {
      const segsPadrao = obterSegmentosPadraoComponente(componenteAtivoTrim);
      const anosPadrao = obterAnosPadraoPorSegmentos(segsPadrao);
      const anosEscolaNosSegmentos = ordenarAnos(
        turmasPlanilha
          .map((t) => {
            const n = extrairNivelEscolar(t);
            const s = extrairSegmentoEscolar(t);
            return n && s && segsPadrao.includes(s)
              ? formatarRotuloNivelEscolar(n, s)
              : "";
          })
          .filter(Boolean)
      );
      return {
        anos: anosPadrao,
        segmentos: segsPadrao as SegmentoEscolar[],
        origem: "bncc" as const,
        anosDasPlanilhasSet: new Set<string>(anosEscolaNosSegmentos),
      };
    }

    if (anosCombinadosPlanilhas.length > 0) {
      const segs = Array.from(
        new Set(
          anosCombinadosPlanilhas
            .map((a) => extrairSegmentoEscolar(a))
            .filter((s): s is SegmentoEscolar => Boolean(s))
        )
      );
      return {
        anos: anosCombinadosPlanilhas,
        segmentos: segs,
        origem: "geral_planilhas" as const,
        anosDasPlanilhasSet: new Set<string>(anosCombinadosPlanilhas),
      };
    }

    return {
      anos: [] as string[],
      segmentos: ["ef", "em"] as SegmentoEscolar[],
      origem: "padrao" as const,
      anosDasPlanilhasSet: new Set<string>(),
    };
  }, [
    dadosAssincronosProntos,
    componenteAtivoTrim,
    resultadoEscopoDisciplina.anos,
    anosPlanilhaDiagnosticoDisciplina,
    turmasPlanilha,
  ]);

  const anosReferenciaPlanilhas = identificacaoAnosComponente.anos;
  const anosDetectadosPlanilhas = identificacaoAnosComponente.anosDasPlanilhasSet;

  // Verifica se o filtro automático está efetivamente restringindo algum segmento/ano em relação ao catálogo completo
  const filtroAutomaticoRestritivo = useMemo(() => {
    if (anosReferenciaPlanilhas.length === 0) return false;
    const totalCatalogo = OPCOES_ANO_ESCOLAR.reduce((acc, g) => acc + g.itens.length, 0);
    return anosReferenciaPlanilhas.length < totalCatalogo;
  }, [anosReferenciaPlanilhas]);

  // Exibe apenas os segmentos e anos/séries reconhecidos para o Componente Curricular (ou catálogo completo se override manual estiver ativo)
  const gruposAnoEscolarVisiveis = useMemo(() => {
    if (mostrarTodosAnosManual || anosReferenciaPlanilhas.length === 0) {
      return OPCOES_ANO_ESCOLAR;
    }

    const efItens: { nivel: string; rotulo: string }[] = [];
    const emItens: { nivel: string; rotulo: string }[] = [];
    const vistos = new Set<string>();

    anosReferenciaPlanilhas.forEach((rotulo) => {
      const nivel = extrairNivelEscolar(rotulo);
      const seg = extrairSegmentoEscolar(rotulo);
      if (!nivel || !seg) return;
      const chave = `${seg}_${nivel}`;
      if (vistos.has(chave)) return;
      vistos.add(chave);
      const item = { nivel, rotulo: formatarRotuloNivelEscolar(nivel, seg) };
      if (seg === "em") emItens.push(item);
      else efItens.push(item);
    });

    const grupos: {
      segmento: SegmentoEscolar;
      titulo: string;
      itens: { nivel: string; rotulo: string }[];
    }[] = [];

    if (efItens.length > 0) {
      grupos.push({ segmento: "ef", titulo: "Ensino Fundamental", itens: efItens });
    }
    if (emItens.length > 0) {
      grupos.push({ segmento: "em", titulo: "Ensino Médio", itens: emItens });
    }

    return grupos.length > 0 ? grupos : OPCOES_ANO_ESCOLAR;
  }, [anosReferenciaPlanilhas, mostrarTodosAnosManual]);

  // Turmas da planilha elegíveis para o datalist dos campos de turma (respeitando o componente ativo)
  const turmasSugeridasDatalist = useMemo(() => {
    if (mostrarTodosAnosManual || anosReferenciaPlanilhas.length === 0) {
      return turmasPlanilha;
    }
    const permitidos = new Set(anosReferenciaPlanilhas);
    return turmasPlanilha.filter((tPlan) => {
      const nivel = extrairNivelEscolar(tPlan);
      const seg = extrairSegmentoEscolar(tPlan);
      if (!nivel || !seg) return true;
      return permitidos.has(formatarRotuloNivelEscolar(nivel, seg));
    });
  }, [turmasPlanilha, anosReferenciaPlanilhas, mostrarTodosAnosManual]);

  // Ao trocar de Ano Escolar / Série, preserva 100% das turmas já selecionadas pelo professor
  // e apenas alterna a série exibida para que ele possa selecionar/adicionar turmas de qualquer série.
  const handleSelecionarAnoEscolar = (nivel: string, segmento: SegmentoEscolar) => {
    setAnoFiltroUI({ nivel, segmento });
    const rotulo = formatarRotuloNivelEscolar(nivel, segmento);
    const temTurmaSelecionada = turmas.some((t) => t.nome.trim().length > 0);
    if (!temTurmaSelecionada && data.anoEscolar !== rotulo) {
      onChange("anoEscolar", rotulo);
    }
  };

  // Desfaz a limpeza automática de turmas incompatíveis caso o professor tenha trocado o componente por engano
  const handleDesfazerLimpezaTurmas = () => {
    if (!avisoTurmasLimpos) return;
    const {
      turmasAnteriores,
      anoEscolarAnterior,
      aulasPrevistasAnterior,
      controleFrequenciaAnterior,
    } = avisoTurmasLimpos;

    setMostrarTodosAnosManual(true);
    const primeiraNome = turmasAnteriores.find((t) => t.nome.trim().length > 0)?.nome || anoEscolarAnterior;
    const nRest = extrairNivelEscolar(primeiraNome);
    const sRest = extrairSegmentoEscolar(primeiraNome);
    if (nRest && sRest) {
      setAnoFiltroUI({ nivel: nRest, segmento: sRest });
    }

    if (onBatchChange) {
      onBatchChange({
        turmas: turmasAnteriores,
        anoEscolar: anoEscolarAnterior,
        aulasPrevistas: aulasPrevistasAnterior,
        controleFrequencia: controleFrequenciaAnterior,
      });
    } else {
      onChange("turmas", turmasAnteriores);
      onChange("anoEscolar", anoEscolarAnterior);
      onChange("aulasPrevistas", aulasPrevistasAnterior);
      onChange("controleFrequencia", controleFrequenciaAnterior);
    }
    setAvisoTurmasLimpos(null);
  };

  // Reconcilia automaticamente o Ano Escolar / Série e as turmas preenchidas sempre que o
  // Componente Curricular (ou suas planilhas) definir um novo conjunto de anos/séries compatíveis
  const ultimaAssinaturaReconciliacaoRef = useRef<string>("");
  useEffect(() => {
    if (!dadosAssincronosProntos) return;
    if (mostrarTodosAnosManual) return;
    if (anosReferenciaPlanilhas.length === 0) return;

    const assinatura = `${componenteAtivoTrim}::${anosReferenciaPlanilhas.join("|")}`;
    if (assinatura === ultimaAssinaturaReconciliacaoRef.current) return;
    ultimaAssinaturaReconciliacaoRef.current = assinatura;

    const permitidos = new Set(anosReferenciaPlanilhas);
    const turmaEhCompativel = (nomeTurma: string): boolean => {
      const limpo = nomeTurma.trim();
      if (!limpo) return true;
      const nivel = extrairNivelEscolar(limpo);
      const seg = extrairSegmentoEscolar(limpo);
      if (!nivel || !seg) return true; // preserva nomes personalizados sem série/segmento identificável
      return permitidos.has(formatarRotuloNivelEscolar(nivel, seg));
    };

    const turmasPreenchidas = turmas.filter((t) => t.nome.trim().length > 0);
    const turmasIncompativeis = componenteAtivoTrim
      ? turmasPreenchidas.filter((t) => !turmaEhCompativel(t.nome))
      : [];

    const primeiroAno = anosReferenciaPlanilhas[0];
    const primeiroNivel = extrairNivelEscolar(primeiroAno);
    const primeiroSeg = extrairSegmentoEscolar(primeiroAno);

    if (turmasIncompativeis.length > 0) {
      const turmasCompativeis = turmas.filter(
        (t) => t.nome.trim().length > 0 && turmaEhCompativel(t.nome)
      );
      const novasTurmas: TurmaPlanejada[] =
        turmasCompativeis.length > 0
          ? turmasCompativeis
          : [
              {
                id: turmas[0]?.id || String(Date.now()),
                nome: "",
                aulasPorDia: { seg: 0, ter: 0, qua: 0, qui: 0, sex: 0 },
                aulasSabadoLetivo: 0,
              },
            ];

      const primeiraCompativelNome = turmasCompativeis[0]?.nome || "";
      const nivelAlvo = extrairNivelEscolar(primeiraCompativelNome) || primeiroNivel;
      const segAlvo = extrairSegmentoEscolar(primeiraCompativelNome) || primeiroSeg;
      const novoAnoEscolar =
        turmasCompativeis.length > 0
          ? montarResumoAnoEscolar(turmasCompativeis, primeiroAno)
          : nivelAlvo && segAlvo
            ? formatarRotuloNivelEscolar(nivelAlvo, segAlvo)
            : primeiroAno;

      if (nivelAlvo && segAlvo) {
        setAnoFiltroUI({ nivel: nivelAlvo, segmento: segAlvo });
      }

      setAvisoTurmasLimpos({
        componente: componenteAtivoTrim,
        segmentosDestino: identificacaoAnosComponente.segmentos,
        turmasAnteriores: turmas.map((t) => ({
          ...t,
          aulasPorDia: { ...t.aulasPorDia },
        })),
        anoEscolarAnterior: data.anoEscolar,
        aulasPrevistasAnterior: data.aulasPrevistas,
        controleFrequenciaAnterior: data.controleFrequencia,
        nomesRemovidos: turmasIncompativeis.map((t) => padronizarNomeTurma(t.nome) || t.nome.trim()),
      });

      const camposAtualizados: Partial<LessonPlanState> = {
        turmas: novasTurmas,
        anoEscolar: novoAnoEscolar,
        ...(turmasCompativeis.length === 0
          ? { aulasPrevistas: "", controleFrequencia: "" }
          : {}),
      };

      if (onBatchChange) {
        onBatchChange(camposAtualizados);
      } else {
        Object.entries(camposAtualizados).forEach(([k, v]) => {
          onChange(k as keyof LessonPlanState, v);
        });
      }
      return;
    }

    const anoAtualCompativel =
      Boolean(anoEscolarAtivoInfo.rotulo) &&
      permitidos.has(anoEscolarAtivoInfo.rotulo);

    if (!anoAtualCompativel && primeiroNivel && primeiroSeg) {
      setAnoFiltroUI({ nivel: primeiroNivel, segmento: primeiroSeg });
      if (turmasPreenchidas.length === 0) {
        onChange("anoEscolar", formatarRotuloNivelEscolar(primeiroNivel, primeiroSeg));
      }
    }
  }, [
    dadosAssincronosProntos,
    mostrarTodosAnosManual,
    componenteAtivoTrim,
    anosReferenciaPlanilhas,
    identificacaoAnosComponente.segmentos,
    anoEscolarAtivoInfo.rotulo,
    turmas,
    data.anoEscolar,
    data.aulasPrevistas,
    data.controleFrequencia,
  ]);

  // Mantém STORAGE_KEYS.CURRICULO sincronizado com o segmento efetivo ativo (EF ou EM)
  useEffect(() => {
    if (!dadosAssincronosProntos) return;
    if (disciplinaAtualInfo?.origem === "vinculada") return;

    const segEfetivo =
      anoEscolarAtivoInfo.segmento ||
      (identificacaoAnosComponente.segmentos.length === 1
        ? identificacaoAnosComponente.segmentos[0]
        : null);
    if (!segEfetivo) return;

    const urlDestino = (
      obterUrlCurriculoPorSegmento(segEfetivo) ||
      resultadoEscopoDisciplina.urlsPorSegmento[segEfetivo] ||
      ""
    ).trim();
    const urlAtual = (localStorage.getItem(STORAGE_KEYS.CURRICULO) || "").trim();

    if (urlDestino && urlDestino !== urlAtual) {
      localStorage.setItem(STORAGE_KEYS.CURRICULO, urlDestino);
      window.dispatchEvent(new Event("storage_links_updated"));
    }
  }, [
    dadosAssincronosProntos,
    anoEscolarAtivoInfo.segmento,
    identificacaoAnosComponente.segmentos,
    resultadoEscopoDisciplina.urlsPorSegmento,
    disciplinaAtualInfo?.origem,
  ]);

  const recarregarDisciplinasDasPlanilhas = async (forcar = false) => {
    const reqId = ++requisicaoPlanilhasRef.current;
    const compAlvo = (data.componenteCurricular || "").trim();
    if (forcar) setAtualizandoDisciplinas(true);
    setCarregandoAnosComponente(true);
    try {
      const urlsCurriculo = obterTodasUrlsCurriculoConfiguradas();
      const urlsDiag = obterTodasUrlsDiagnosticoConfiguradas();

      const [escopoRes, diagDiscsRes, diagTurmasAnosRes, anosEscopoRes] = await Promise.allSettled([
        urlsCurriculo.length > 0
          ? obterDisciplinasEscopoDeUrls(urlsCurriculo, { forcar })
          : Promise.resolve<DisciplinaEscopoOrigem[]>([]),
        urlsDiag.length > 0
          ? Promise.all(
              urlsDiag.map((u) =>
                obterDisciplinasDaPlanilhaDiagnostico(undefined, u).catch(() => [] as string[])
              )
            ).then((listas) => Array.from(new Set(listas.flat())))
          : Promise.resolve<string[]>([]),
        urlsDiag.length > 0
          ? obterTurmasEAnosDiagnosticoPorDisciplina(urlsDiag, compAlvo, { forcar })
          : Promise.resolve({
              todasTurmasEscola: [] as string[],
              turmasDaDisciplina: [] as string[],
              anosDaDisciplina: [] as string[],
            }),
        urlsCurriculo.length > 0
          ? obterAnosEscopoPorDisciplinaDeUrls(urlsCurriculo, compAlvo, { forcar })
          : Promise.resolve<ResultadoAnosEscopoDisciplina>({
              anos: [],
              segmentos: [],
              encontrouDisciplina: false,
              urlsPorSegmento: {},
            }),
      ]);

      if (reqId !== requisicaoPlanilhasRef.current) return;

      if (escopoRes.status === "fulfilled") {
        setDisciplinasEscopo(escopoRes.value);
      }
      if (diagDiscsRes.status === "fulfilled") {
        setDisciplinasColunaD(diagDiscsRes.value);
      }
      if (diagTurmasAnosRes.status === "fulfilled") {
        setTurmasPlanilha(diagTurmasAnosRes.value.todasTurmasEscola);
        setAnosPlanilhaDiagnosticoDisciplina(diagTurmasAnosRes.value.anosDaDisciplina);
      }
      if (anosEscopoRes.status === "fulfilled") {
        setResultadoEscopoDisciplina(anosEscopoRes.value);
      }
      setComponenteResolvido(compAlvo);
    } finally {
      if (reqId === requisicaoPlanilhasRef.current) {
        setCarregandoAnosComponente(false);
      }
      if (forcar) setAtualizandoDisciplinas(false);
    }
  };

  useEffect(() => {
    let ativo = true;

    const carregarTudo = async () => {
      if (!ativo) return;
      const reqId = ++requisicaoPlanilhasRef.current;
      const compAlvo = (data.componenteCurricular || "").trim();

      setDisciplinasJSON(obterDisciplinasCadastradas());
      setCarregandoAnosComponente(true);

      const urlsCurriculo = obterTodasUrlsCurriculoConfiguradas();
      const urlsDiag = obterTodasUrlsDiagnosticoConfiguradas();

      try {
        const [escopoRes, anosEscopoRes, diagDiscsRes, diagTurmasAnosRes] = await Promise.allSettled([
          urlsCurriculo.length > 0
            ? obterDisciplinasEscopoDeUrls(urlsCurriculo)
            : Promise.resolve<DisciplinaEscopoOrigem[]>([]),
          urlsCurriculo.length > 0
            ? obterAnosEscopoPorDisciplinaDeUrls(urlsCurriculo, compAlvo)
            : Promise.resolve<ResultadoAnosEscopoDisciplina>({
                anos: [],
                segmentos: [],
                encontrouDisciplina: false,
                urlsPorSegmento: {},
              }),
          urlsDiag.length > 0
            ? Promise.all(
                urlsDiag.map((u) =>
                  obterDisciplinasDaPlanilhaDiagnostico(undefined, u).catch(() => [] as string[])
                )
              ).then((listas) => Array.from(new Set(listas.flat())))
            : Promise.resolve<string[]>([]),
          urlsDiag.length > 0
            ? obterTurmasEAnosDiagnosticoPorDisciplina(urlsDiag, compAlvo)
            : Promise.resolve({
                todasTurmasEscola: [] as string[],
                turmasDaDisciplina: [] as string[],
                anosDaDisciplina: [] as string[],
              }),
        ]);

        if (!ativo || reqId !== requisicaoPlanilhasRef.current) return;

        if (escopoRes.status === "fulfilled") {
          setDisciplinasEscopo(escopoRes.value);
        } else {
          setDisciplinasEscopo([]);
        }

        if (anosEscopoRes.status === "fulfilled") {
          setResultadoEscopoDisciplina(anosEscopoRes.value);
        } else {
          setResultadoEscopoDisciplina({
            anos: [],
            segmentos: [],
            encontrouDisciplina: false,
            urlsPorSegmento: {},
          });
        }

        if (diagDiscsRes.status === "fulfilled") {
          setDisciplinasColunaD(diagDiscsRes.value);
        } else {
          setDisciplinasColunaD([]);
        }

        if (diagTurmasAnosRes.status === "fulfilled") {
          setTurmasPlanilha(diagTurmasAnosRes.value.todasTurmasEscola);
          setAnosPlanilhaDiagnosticoDisciplina(diagTurmasAnosRes.value.anosDaDisciplina);
        } else {
          setTurmasPlanilha([]);
          setAnosPlanilhaDiagnosticoDisciplina([]);
        }

        setComponenteResolvido(compAlvo);
      } finally {
        if (ativo && reqId === requisicaoPlanilhasRef.current) {
          setCarregandoAnosComponente(false);
        }
      }
    };

    carregarTudo();
    window.addEventListener("storage_links_updated", carregarTudo);
    window.addEventListener("storage", carregarTudo);
    window.addEventListener("sheet_cache_updated", carregarTudo);
    return () => {
      ativo = false;
      window.removeEventListener("storage_links_updated", carregarTudo);
      window.removeEventListener("storage", carregarTudo);
      window.removeEventListener("sheet_cache_updated", carregarTudo);
    };
  }, [data.componenteCurricular]);

  // Mantém data.anoEscolar sempre sincronizado com o Ano Escolar / Série + Turmas (mesmo antes das datas)
  useEffect(() => {
    const temTurmaPreenchida = turmas.some((t) => t.nome.trim().length > 0);
    if (temTurmaPreenchida) {
      const novoResumoAno = montarResumoAnoEscolar(turmas, data.anoEscolar);
      if (novoResumoAno && novoResumoAno !== data.anoEscolar) {
        onChange("anoEscolar", novoResumoAno);
      }
    }
  }, [data.turmas]);

  // Recalcula as aulas sempre que mudar as datas, turmas ou feriados
  useEffect(() => {
    if (data.dataInicioBimestre && data.dataFimBimestre && turmas.length > 0) {
      const calculo = calcularAulasPrevistas(
        data.dataInicioBimestre,
        data.dataFimBimestre,
        turmas,
        feriados
      );

      // Atualiza automaticamente as Aulas Previstas (apenas por turma) e o Controle de Frequência
      if (calculo.resumoTextoAulas && calculo.resumoTextoAulas !== data.aulasPrevistas) {
        onChange("aulasPrevistas", calculo.resumoTextoAulas);
      }
      if (calculo.resumoControleFrequencia && calculo.resumoControleFrequencia !== data.controleFrequencia) {
        onChange("controleFrequencia", calculo.resumoControleFrequencia);
      }
    }
  }, [
    data.dataInicioBimestre,
    data.dataFimBimestre,
    data.turmas,
    data.feriadosExcecoes,
  ]);

  const handleSpreadsheetData = (_text: string, rawData: Record<string, any>[]) => {
    if (rawData.length > 0) {
      const first = rawData[0];
      if (first["Escola"]) onChange("nomeEscola", first["Escola"]);
      if (first["Professor"] || first["Nome"]) onChange("nomeProfessor", first["Professor"] || first["Nome"]);
      if (first["Disciplina"] || first["Componente"]) {
        onChange("componenteCurricular", limparNomeComponente(String(first["Disciplina"] || first["Componente"])));
      }
      if (first["Turma"] || first["Ano"]) onChange("anoEscolar", first["Turma"] || first["Ano"]);
      if (first["Bimestre"]) onChange("bimestre", first["Bimestre"]);
    }
  };

  // Estados para inserção de Logo via URL / Google Drive
  const [urlLogoInput, setUrlLogoInput] = useState<string>(data.logoEscolaUrl || "");
  const [modoUrlLogo, setModoUrlLogo] = useState<boolean>(Boolean(data.logoEscolaUrl));
  const [carregandoLogoUrl, setCarregandoLogoUrl] = useState<boolean>(false);
  const [erroLogoUrl, setErroLogoUrl] = useState<string>("");

  useEffect(() => {
    if (data.logoEscolaUrl && data.logoEscolaUrl !== urlLogoInput) {
      setUrlLogoInput(data.logoEscolaUrl);
    }
  }, [data.logoEscolaUrl]);

  const handleAplicarUrlLogo = async (urlCustom?: string) => {
    const linkParaAplicar = (urlCustom ?? urlLogoInput).trim();
    if (!linkParaAplicar) {
      setErroLogoUrl("Por favor, cole o link da imagem ou link do Google Drive.");
      return;
    }

    try {
      setCarregandoLogoUrl(true);
      setErroLogoUrl("");
      const base64 = await urlParaBase64(linkParaAplicar);
      onChange("logoEscolaBase64", base64);
      onChange("logoEscolaUrl", linkParaAplicar);
    } catch (err: any) {
      console.error("Erro ao converter logo via URL:", err);
      setErroLogoUrl(
        err.message ||
          "Não foi possível carregar a imagem. Verifique se o link é público (se for Google Drive, escolha 'Qualquer pessoa com o link')."
      );
    } finally {
      setCarregandoLogoUrl(false);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        alert("Por favor selecione um arquivo de imagem (PNG, JPG, etc).");
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        const base64 = event.target?.result as string;
        onChange("logoEscolaBase64", base64);
        onChange("logoEscolaUrl", "");
        setUrlLogoInput("");
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveLogo = () => {
    onChange("logoEscolaBase64", "");
    onChange("logoEscolaUrl", "");
    setUrlLogoInput("");
    setErroLogoUrl("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Operações de Turmas: acrescenta uma nova linha de turma em branco para o professor preencher/escolher
  const handleAddTurma = () => {
    const novaTurma: TurmaPlanejada = {
      id: String(Date.now()),
      nome: "",
      aulasPorDia: { seg: 0, ter: 0, qua: 0, qui: 0, sex: 0 },
    };
    onChange("turmas", [...data.turmas, novaTurma]);
  };


  const handleRemoveTurma = (id: string) => {
    if (data.turmas.length <= 1) {
      alert("É necessário manter ao menos 1 turma no planejamento.");
      return;
    }
    onChange(
      "turmas",
      data.turmas.filter((t) => t.id !== id)
    );
  };

  const handleTurmaNomeChange = (id: string, nome: string) => {
    onChange(
      "turmas",
      data.turmas.map((t) => (t.id === id ? { ...t, nome } : t))
    );
  };

  const handleTurmaBlur = (id: string, nomeAtual: string) => {
    if (!nomeAtual.trim()) return;
    const nomePadrao = padronizarNomeTurma(nomeAtual);
    const turmasAtuais = [...data.turmas];
    const indexAtual = turmasAtuais.findIndex((t) => t.id === id);
    if (indexAtual === -1) return;

    // Procura se já existe outra turma com o mesmo nome padronizado (fusão de turmas iguais)
    const indexOutra = turmasAtuais.findIndex(
      (t) => t.id !== id && padronizarNomeTurma(t.nome) === nomePadrao
    );

    if (indexOutra !== -1) {
      // Funde as aulas das duas turmas
      const turmaAlvo = turmasAtuais[indexOutra];
      const turmaOrigem = turmasAtuais[indexAtual];

      turmaAlvo.nome = nomePadrao;
      (
        ["seg", "ter", "qua", "qui", "sex"] as (keyof TurmaPlanejada["aulasPorDia"])[]
      ).forEach((dia) => {
        turmaAlvo.aulasPorDia[dia] = Math.max(
          turmaAlvo.aulasPorDia[dia] || 0,
          turmaOrigem.aulasPorDia[dia] || 0
        );
      });
      turmaAlvo.aulasSabadoLetivo = Math.max(
        turmaAlvo.aulasSabadoLetivo || 0,
        turmaOrigem.aulasSabadoLetivo || 0
      );

      // Remove a turma duplicada mantendo apenas a turma fundida
      const novasTurmas = turmasAtuais.filter((t) => t.id !== id);
      onChange("turmas", novasTurmas);
    } else {
      // Apenas normaliza o nome para o formato compacto (ex: 6A)
      turmasAtuais[indexAtual].nome = nomePadrao;
      onChange("turmas", turmasAtuais);
    }
  };

  const handleAulasDiaChange = (
    turmaId: string,
    dia: keyof TurmaPlanejada["aulasPorDia"],
    qtd: number
  ) => {
    onChange(
      "turmas",
      data.turmas.map((t) =>
        t.id === turmaId
          ? {
              ...t,
              aulasPorDia: {
                ...t.aulasPorDia,
                [dia]: Math.max(0, qtd),
              },
            }
          : t
      )
    );
  };

  const handleSabadoLetivoChange = (turmaId: string, qtd: number) => {
    onChange(
      "turmas",
      turmas.map((t) =>
        t.id === turmaId ? { ...t, aulasSabadoLetivo: Math.max(0, qtd) } : t
      )
    );
  };

  // Operações de Eventos Escolares e Feriados
  const handleAddFeriado = () => {
    if (!novoFeriadoData) {
      alert("Selecione a data de início do evento ou feriado.");
      return;
    }
    if (novoFeriadoDataFim && novoFeriadoDataFim < novoFeriadoData) {
      alert("A data de término não pode ser anterior à data de início.");
      return;
    }
    const novo: FeriadoExcecao = {
      id: String(Date.now()),
      data: novoFeriadoData,
      ...(novoFeriadoDataFim && novoFeriadoDataFim !== novoFeriadoData ? { dataFim: novoFeriadoDataFim } : {}),
      motivo:
        novoFeriadoMotivo ||
        (novoFeriadoTipo === "letivo" ? "Evento Escolar Letivo" : "Sem aula / Ponto facultativo"),
      tipo: novoFeriadoTipo,
    };
    onChange("feriadosExcecoes", [...(data.feriadosExcecoes || []), novo]);
    setNovoFeriadoData("");
    setNovoFeriadoDataFim("");
    setNovoFeriadoMotivo("");
  };

  const handleRemoveFeriado = (id: string) => {
    onChange(
      "feriadosExcecoes",
      data.feriadosExcecoes.filter((f) => f.id !== id)
    );
  };

  // Troca de Bimestre com carregamento automático das datas pré-configuradas
  const handleBimestreChange = (novoBimestre: string) => {
    onChange("bimestre", novoBimestre);
    if (novoBimestre && calendarioEfetivo[novoBimestre]) {
      const { inicio, fim } = calendarioEfetivo[novoBimestre];
      onChange("dataInicioBimestre", inicio);
      onChange("dataFimBimestre", fim);
    }
  };

  // Alteração manual da data de início do bimestre atual
  const handleDataInicioChange = (novaData: string) => {
    onChange("dataInicioBimestre", novaData);
    if (data.bimestre && calendarioEfetivo[data.bimestre]) {
      const novoCalendario: CalendarioBimestres = {
        ...calendarioEfetivo,
        [data.bimestre]: {
          ...calendarioEfetivo[data.bimestre],
          inicio: novaData,
        },
      };
      onChange("calendarioBimestres", novoCalendario);
    }
  };

  // Alteração manual da data de término do bimestre atual
  const handleDataFimChange = (novaData: string) => {
    onChange("dataFimBimestre", novaData);
    if (data.bimestre && calendarioEfetivo[data.bimestre]) {
      const novoCalendario: CalendarioBimestres = {
        ...calendarioEfetivo,
        [data.bimestre]: {
          ...calendarioEfetivo[data.bimestre],
          fim: novaData,
        },
      };
      onChange("calendarioBimestres", novoCalendario);
    }
  };

  // Atualização em lote pelo modal de configuração dos 4 bimestres
  const handleSalvarPeriodoBimestreModal = (bim: string, campo: "inicio" | "fim", valor: string) => {
    const novoCalendario: CalendarioBimestres = {
      ...calendarioEfetivo,
      [bim]: {
        ...(calendarioEfetivo[bim] || { inicio: "", fim: "" }),
        [campo]: valor,
      },
    };
    onChange("calendarioBimestres", novoCalendario);

    // Se estiver editando o bimestre atualmente ativo, reflete imediatamente
    if (data.bimestre === bim) {
      if (campo === "inicio") onChange("dataInicioBimestre", valor);
      if (campo === "fim") onChange("dataFimBimestre", valor);
    }
  };

  // Descobre a qual bimestre um evento pertence baseado nas datas cadastradas
  const identificarBimestreDoEvento = (dataEvento: string): string | null => {
    if (!dataEvento) return null;
    for (const [bimNome, periodo] of Object.entries(calendarioEfetivo)) {
      if (periodo.inicio && periodo.fim && dataEvento >= periodo.inicio && dataEvento <= periodo.fim) {
        return bimNome.replace("º Bimestre", "º Bim");
      }
    }
    return null;
  };

  // Verifica se o evento está dentro do bimestre atualmente selecionado
  const eventoPertenceAoBimestreAtual = (f: FeriadoExcecao): boolean => {
    if (!data.dataInicioBimestre || !data.dataFimBimestre) return true;
    const iniBim = data.dataInicioBimestre;
    const fimBim = data.dataFimBimestre;
    const dtFim = f.dataFim || f.data;
    // Sobreposição de intervalos: max(ini1, ini2) <= min(fim1, fim2)
    return f.data <= fimBim && dtFim >= iniBim;
  };

  const compararEventosPorData = (a: FeriadoExcecao, b: FeriadoExcecao): number => {
    const cmpInicio = (a.data || "").localeCompare(b.data || "");
    if (cmpInicio !== 0) return cmpInicio;
    const cmpFim = (a.dataFim || a.data || "").localeCompare(b.dataFim || b.data || "");
    if (cmpFim !== 0) return cmpFim;
    return (a.motivo || "").localeCompare(b.motivo || "", "pt-BR");
  };

  // Ano letivo de referência baseado nos bimestres configurados
  const anoCalendarioReferencia = useMemo(() => {
    for (const periodo of Object.values(calendarioEfetivo)) {
      const ano = periodo?.inicio?.split("-")[0];
      if (ano && /^\d{4}$/.test(ano)) return ano;
    }
    return "";
  }, [calendarioEfetivo]);

  // Eventos filtrados pela preferência de exibição (Bimestre Selecionado vs Todos do Ano)
  const eventosExibidos = useMemo(() => {
    if (verTodosEventosAno) {
      return [...feriados].sort(compararEventosPorData);
    }
    return feriados
      .filter(eventoPertenceAoBimestreAtual)
      .sort(compararEventosPorData);
  }, [feriados, verTodosEventosAno, data.dataInicioBimestre, data.dataFimBimestre]);

  const eventosLetivosAno = useMemo(
    () => eventosExibidos.filter((f) => f.tipo === "letivo"),
    [eventosExibidos]
  );

  const eventosNaoLetivosAno = useMemo(
    () => eventosExibidos.filter((f) => (f.tipo ?? "nao_letivo") === "nao_letivo"),
    [eventosExibidos]
  );

  const totalEventosNoBimestreAtual = useMemo(() => {
    return feriados.filter(eventoPertenceAoBimestreAtual).length;
  }, [feriados, data.dataInicioBimestre, data.dataFimBimestre]);

  const calculoAtual = calcularAulasPrevistas(
    data.dataInicioBimestre,
    data.dataFimBimestre,
    data.turmas,
    data.feriadosExcecoes || []
  );

  const calculoDiasLetivosAno = useMemo(
    () => calcularDiasLetivosAno(calendarioEfetivo, feriados),
    [calendarioEfetivo, feriados]
  );

  const tooltipDiasLetivosAno = useMemo(() => {
    const partesBimestres = ["1º Bimestre", "2º Bimestre", "3º Bimestre", "4º Bimestre"]
      .filter((b) => typeof calculoDiasLetivosAno.porBimestre[b] === "number")
      .map((b) => `${b.replace("º Bimestre", "º Bim")}: ${calculoDiasLetivosAno.porBimestre[b]} dia(s)`);
    const detalhes = [
      ...partesBimestres,
      `Sábados letivos incluídos: ${calculoDiasLetivosAno.sabadosLetivosContados}`,
      `Dias sem aula descontados: ${calculoDiasLetivosAno.diasNaoLetivosDescontadosAno}`,
    ];
    return detalhes.join(" | ");
  }, [calculoDiasLetivosAno]);

  const renderizarTagEvento = (f: FeriadoExcecao) => {
    const formatBRShort = (dt: string) => {
      const [y, m, d] = dt.split("-");
      if (!y || !m || !d) return dt;
      return anoCalendarioReferencia && y !== anoCalendarioReferencia
        ? `${d}/${m}/${y}`
        : `${d}/${m}`;
    };

    const temPeriodo = Boolean(f.dataFim && f.dataFim > f.data);
    const periodoFormatado = temPeriodo
      ? `${formatBRShort(f.data)} a ${formatBRShort(f.dataFim!)}`
      : formatBRShort(f.data);

    const isLetivo = f.tipo === "letivo";
    const bimDetectado = identificarBimestreDoEvento(f.data);

    return (
      <span
        key={f.id}
        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs shadow-2xs border border-slate-200 bg-white text-slate-800"
      >
        <span
          className={`w-2 h-2 rounded-full ${
            isLetivo ? "bg-sky-500" : "bg-rose-500"
          }`}
          title={isLetivo ? "Letivo (conta na contagem)" : "Não Letivo (não entra na contagem)"}
        />
        <span className="font-bold text-slate-900">{periodoFormatado}</span>
        <span className="text-slate-700 font-medium">{f.motivo}</span>
        <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-slate-100 text-slate-600 border border-slate-200/80">
          {isLetivo ? "Letivo" : "Sem aula"}
        </span>
        {bimDetectado && (
          <span className="text-[9px] px-1.5 py-0.2 rounded font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/60">
            {bimDetectado}
          </span>
        )}
        <button
          type="button"
          onClick={() => handleRemoveFeriado(f.id)}
          className="text-slate-400 hover:text-rose-600 ml-1 font-bold text-sm leading-none"
          title="Remover evento"
        >
          ×
        </button>
      </span>
    );
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-6">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-sky-50 text-sky-600 rounded-lg">
            <UserCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-800">
              1. Identificação Geral e Gestão de Turmas
            </h2>
            <p className="text-xs text-slate-500">
              Escola, professor, turmas planejadas, dias da semana e cálculo automático de aulas
            </p>
          </div>
        </div>
      </div>

      {/* Bloco de Personalização da Escola (Nome e Logo) */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase">
          <School className="w-4 h-4 text-sky-600" />
          <span>Dados Institucionais da Escola</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
          <div className="md:col-span-2">
            {(() => {
              const possuiLogo = Boolean(
                (data.logoEscolaBase64 || "").trim() || (data.logoEscolaUrl || "").trim()
              );
              return (
                <>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                    Nome da Unidade Escolar:
                    {possuiLogo && (
                      <span className="ml-1.5 text-[10px] font-medium text-slate-400 normal-case">
                        (Opcional quando há logotipo)
                      </span>
                    )}
                  </label>
                  <input
                    type="text"
                    value={data.nomeEscola}
                    onChange={(e) => onChange("nomeEscola", e.target.value)}
                    placeholder={
                      possuiLogo
                        ? "Opcional — deixe em branco para não exibir na visualização/impressão..."
                        : "Digite o nome da Unidade Escolar..."
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-800 focus:ring-2 focus:ring-sky-500 focus:outline-none transition-all text-sm font-semibold"
                  />
                </>
              );
            })()}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-600 uppercase">
                Logotipo da Escola:
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setModoUrlLogo(false)}
                  className={`px-1.5 py-0.5 text-[10px] rounded font-medium transition-colors ${
                    !modoUrlLogo
                      ? "bg-sky-100 text-sky-800 font-semibold"
                      : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/50"
                  }`}
                >
                  Arquivo
                </button>
                <span className="text-[10px] text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => setModoUrlLogo(true)}
                  className={`px-1.5 py-0.5 text-[10px] rounded font-medium transition-colors flex items-center gap-1 ${
                    modoUrlLogo
                      ? "bg-sky-100 text-sky-800 font-semibold"
                      : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/50"
                  }`}
                >
                  <LinkIcon className="w-2.5 h-2.5" />
                  <span>URL / Drive</span>
                </button>
              </div>
            </div>

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleLogoUpload}
              accept="image/*"
              className="hidden"
            />

            {data.logoEscolaBase64 ? (
              <div className="p-2 bg-white border border-slate-200 rounded-lg space-y-2">
                <div className="flex items-center gap-3">
                  <img
                    src={data.logoEscolaBase64}
                    alt="Logo da Escola"
                    className="w-12 h-12 object-contain rounded border border-slate-100 p-0.5"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-sky-600 truncate flex items-center gap-1">
                      <span>Logo carregado</span>
                      {data.logoEscolaUrl && <span className="text-[10px] text-slate-400 font-normal">(via URL)</span>}
                    </p>
                    {data.logoEscolaUrl && (
                      <p className="text-[10px] text-slate-400 truncate max-w-[160px]" title={data.logoEscolaUrl}>
                        {data.logoEscolaUrl}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={handleRemoveLogo}
                      className="inline-flex items-center gap-1 text-[11px] text-rose-600 hover:text-rose-800 font-medium mt-0.5"
                    >
                      <Trash2 className="w-3 h-3" />
                      Remover
                    </button>
                  </div>
                </div>
              </div>
            ) : modoUrlLogo ? (
              <div className="space-y-1.5">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={urlLogoInput}
                    onChange={(e) => {
                      setUrlLogoInput(e.target.value);
                      if (erroLogoUrl) setErroLogoUrl("");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAplicarUrlLogo();
                      }
                    }}
                    placeholder="Cole URL direta ou link Google Drive..."
                    className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-800 focus:outline-none focus:ring-1 focus:ring-sky-500 text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => handleAplicarUrlLogo()}
                    disabled={carregandoLogoUrl}
                    className="px-2.5 py-1.5 bg-sky-600 hover:bg-sky-700 disabled:bg-slate-400 text-white rounded text-xs font-semibold flex items-center gap-1 transition-colors whitespace-nowrap"
                  >
                    {carregandoLogoUrl ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <span>Carregar</span>
                    )}
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 leading-tight">
                  Suporta links de imagem ou <strong>Google Drive</strong> (compartilhado como público).
                </p>
                {erroLogoUrl && (
                  <p className="text-[11px] text-rose-600 bg-rose-50 p-1.5 rounded border border-rose-200">
                    {erroLogoUrl}
                  </p>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-2.5 px-3 border border-dashed border-slate-300 hover:border-sky-500 bg-white hover:bg-sky-50/50 rounded-lg text-xs font-semibold text-slate-600 hover:text-sky-700 flex items-center justify-center gap-2 transition-all"
              >
                <Upload className="w-4 h-4 text-sky-600" />
                <span>Upload Logo (Opcional)</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <SpreadsheetConnector config={config} onImportData={handleSpreadsheetData} />

      {/* Professor e Componente */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
            Nome do Professor:
          </label>
          <input
            type="text"
            value={data.nomeProfessor}
            onChange={(e) => onChange("nomeProfessor", e.target.value)}
            placeholder="Digite o nome do professor..."
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:bg-white focus:ring-2 focus:ring-sky-500 focus:outline-none transition-all text-sm"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label className="block text-xs font-semibold text-slate-600 uppercase whitespace-nowrap">
              Componente Curricular:
            </label>
            {!cadastrandoNovaDisc && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => recarregarDisciplinasDasPlanilhas(true)}
                  disabled={atualizandoDisciplinas}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-sky-700 font-medium whitespace-nowrap transition-colors disabled:opacity-50"
                  title="Recarregar disciplinas oficiais direto das planilhas de Diagnóstico e Escopo (ignora cache)"
                >
                  <RefreshCw className={`w-3 h-3 ${atualizandoDisciplinas ? "animate-spin" : ""}`} />
                  <span>{atualizandoDisciplinas ? "Atualizando..." : "Atualizar"}</span>
                </button>
                <span className="text-[11px] text-slate-300 select-none">|</span>
                <button
                  type="button"
                  onClick={() => setCadastrandoNovaDisc(true)}
                  className="text-[11px] text-sky-600 hover:text-sky-800 font-semibold hover:underline whitespace-nowrap"
                >
                  + Cadastrar
                </button>
              </div>
            )}
          </div>

          {!cadastrandoNovaDisc ? (
            <div className="space-y-1.5">
              <select
                value={
                  disciplinaAtualInfo
                    ? `${disciplinaAtualInfo.origem}::${disciplinaAtualInfo.nome}`
                    : data.componenteCurricular
                    ? "__outro__"
                    : ""
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "__cadastrar__") {
                    setCadastrandoNovaDisc(true);
                  } else if (val === "__outro__") {
                    setOrigemDisciplinaSelecionada(null);
                    onChange("componenteCurricular", "");
                  } else if (val.startsWith("oficial::")) {
                    const nome = val.slice("oficial::".length);
                    setOrigemDisciplinaSelecionada("oficial");
                    onChange("componenteCurricular", nome);
                    const itemOficial = disciplinasOficiais.find((d) => d.nome === nome);
                    const segsPadrao = obterSegmentosPadraoComponente(nome);
                    const segmentoPreferencial: SegmentoEscolar | null =
                      segsPadrao.length === 1 ? segsPadrao[0] : anoEscolarAtivoInfo.segmento;
                    const urlSegmento = obterUrlCurriculoPorSegmento(segmentoPreferencial);
                    const urlEscopo = (
                      urlSegmento ||
                      itemOficial?.urlEscopo ||
                      localStorage.getItem(STORAGE_KEYS.CURRICULO_ESCOPO) ||
                      ""
                    ).trim();
                    const urlAtual = (localStorage.getItem(STORAGE_KEYS.CURRICULO) || "").trim();
                    if (urlEscopo && urlEscopo !== urlAtual) {
                      localStorage.setItem(STORAGE_KEYS.CURRICULO, urlEscopo);
                      window.dispatchEvent(new Event("storage_links_updated"));
                    }
                  } else if (val.startsWith("vinculada::")) {
                    const nome = val.slice("vinculada::".length);
                    setOrigemDisciplinaSelecionada("vinculada");
                    onChange("componenteCurricular", nome);
                    aplicarDisciplinaSelecionada(nome);
                  } else {
                    setOrigemDisciplinaSelecionada(null);
                    onChange("componenteCurricular", "");
                  }
                }}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:bg-white focus:ring-2 focus:ring-sky-500 focus:outline-none transition-all text-sm font-medium"
              >
                <option value="">Selecione ou identifique a disciplina...</option>

                {disciplinasOficiais.length > 0 && (
                  <optgroup label="Disciplinas da Planilha">
                    {disciplinasOficiais.map((item) => (
                      <option key={`oficial_${item.chaveCanonica}`} value={`oficial::${item.nome}`}>
                        {item.nome.toLocaleUpperCase("pt-BR")}
                      </option>
                    ))}
                  </optgroup>
                )}

                {disciplinasVinculadas.length > 0 && (
                  <optgroup label="Disciplinas Vinculadas (Sistema / JSON)">
                    {disciplinasVinculadas.map((item) => (
                      <option key={`vinculada_${item.chaveCanonica}`} value={`vinculada::${item.nome}`}>
                        {item.nome.toLocaleUpperCase("pt-BR")} (Vinculada)
                      </option>
                    ))}
                  </optgroup>
                )}

                <option value="__cadastrar__">+ Cadastrar nova disciplina...</option>
                <option value="__outro__">Digitar manualmente...</option>
              </select>

              {/* Gerenciamento direto das Disciplinas Vinculadas (Sistema / JSON) */}
              {disciplinasVinculadas.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 px-1 pt-0.5 text-[11px] text-slate-500">
                  <span className="font-medium text-slate-500">Vinculadas (JSON):</span>
                  {disciplinasVinculadas.map((item) => (
                    <span
                      key={`chip_vinc_${item.chaveCanonica}`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 border border-slate-200 rounded-md text-slate-700 font-medium"
                    >
                      <span>{item.nome.toLocaleUpperCase("pt-BR")}</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleRemoverDisciplinaVinculada(
                            item.chaveSistemaOriginal,
                            item.nome,
                            item.chaveCanonica
                          )
                        }
                        className="text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                        title={`Remover "${item.nome}" das disciplinas vinculadas (Sistema / JSON)`}
                        aria-label={`Remover ${item.nome}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                  {disciplinasVinculadas.length > 1 && (
                    <button
                      type="button"
                      onClick={handleRemoverTodasVinculadas}
                      className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-800 font-semibold ml-auto cursor-pointer"
                      title="Remover todas as disciplinas vinculadas do JSON do sistema"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remover todas</span>
                    </button>
                  )}
                </div>
              )}

              {/* Se o professor escolheu Outro ou a disciplina não consta na lista, exibe input para digitar livremente */}
              {!disciplinaAtualInfo && data.componenteCurricular !== undefined && (
                <input
                  type="text"
                  value={data.componenteCurricular.toLocaleUpperCase("pt-BR")}
                  onChange={(e) => onChange("componenteCurricular", e.target.value.toLocaleUpperCase("pt-BR"))}
                  placeholder="Digite o nome da disciplina manualmente..."
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800 focus:ring-2 focus:ring-sky-500 focus:outline-none transition-all text-xs uppercase"
                />
              )}
            </div>
          ) : (
            /* Formulário rápido de cadastro de nova disciplina */
            <div className="flex gap-1.5 items-center p-2 bg-sky-50 border border-sky-200 rounded-lg">
              <input
                type="text"
                value={novaDiscTexto}
                onChange={(e) => setNovaDiscTexto(e.target.value.toLocaleUpperCase("pt-BR"))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    const nome = limparNomeComponente(novaDiscTexto);
                    if (nome) {
                      cadastrarNovaDisciplina(nome);
                      onChange("componenteCurricular", nome);
                      setNovaDiscTexto("");
                      setCadastrandoNovaDisc(false);
                    }
                  }
                }}
                placeholder="Nome da nova disciplina..."
                className="flex-1 px-2.5 py-1.5 bg-white border border-sky-300 rounded text-xs text-slate-800 focus:ring-1 focus:ring-sky-500 outline-none uppercase"
                autoFocus
              />
              <button
                type="button"
                onClick={() => {
                  const nome = limparNomeComponente(novaDiscTexto);
                  if (nome) {
                    cadastrarNovaDisciplina(nome);
                    onChange("componenteCurricular", nome);
                    setNovaDiscTexto("");
                    setCadastrandoNovaDisc(false);
                  }
                }}
                disabled={!novaDiscTexto.trim()}
                className="px-2.5 py-1.5 bg-sky-600 hover:bg-sky-700 disabled:bg-slate-300 text-white rounded text-xs font-semibold"
              >
                Salvar
              </button>
              <button
                type="button"
                onClick={() => {
                  setNovaDiscTexto("");
                  setCadastrandoNovaDisc(false);
                }}
                className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-700"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bimestre e Calendário do Período */}
      <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
          <label className="block text-xs font-bold text-slate-700 uppercase">
            Período do Bimestre (Define o intervalo de contagem das aulas):
          </label>
          <button
            type="button"
            onClick={() => setModalBimestresAberto(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors shadow-2xs"
            title="Visualizar e configurar datas de início e término dos 4 bimestres do ano letivo"
          >
            <CalendarRange className="w-3.5 h-3.5 text-sky-600" />
            <span>Configurar os 4 Bimestres</span>
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
              Bimestre:
            </label>
            <select
              value={data.bimestre}
              onChange={(e) => handleBimestreChange(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-800 focus:ring-2 focus:ring-sky-500 focus:outline-none transition-all text-sm font-medium"
            >
              <option value="">Selecione o Bimestre...</option>
              <option value="1º Bimestre">1º Bimestre</option>
              <option value="2º Bimestre">2º Bimestre</option>
              <option value="3º Bimestre">3º Bimestre</option>
              <option value="4º Bimestre">4º Bimestre</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
              Início do Bimestre:
            </label>
            <input
              type="date"
              value={data.dataInicioBimestre}
              onChange={(e) => handleDataInicioChange(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-800 focus:ring-2 focus:ring-sky-500 focus:outline-none transition-all text-sm"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
              Fim do Bimestre:
            </label>
            <input
              type="date"
              value={data.dataFimBimestre}
              onChange={(e) => handleDataFimChange(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-800 focus:ring-2 focus:ring-sky-500 focus:outline-none transition-all text-sm"
            />
          </div>
        </div>
      </div>

      {/* MODAL PARA CONFIGURAR AS DATAS DOS 4 BIMESTRES */}
      {modalBimestresAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-sky-100 text-sky-700 rounded-lg">
                  <CalendarRange className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800">
                    Calendário dos 4 Bimestres do Ano Letivo
                  </h3>
                  <p className="text-xs text-slate-500">
                    Defina o período de cada bimestre para preenchimento e filtros automáticos.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalBimestresAberto(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
                title="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 max-h-[70vh] overflow-y-auto">
              {(["1º Bimestre", "2º Bimestre", "3º Bimestre", "4º Bimestre"] as const).map((bimNome) => {
                const periodo = calendarioEfetivo[bimNome] || { inicio: "", fim: "" };
                const isAtivo = data.bimestre === bimNome;

                return (
                  <div
                    key={bimNome}
                    className={`p-3.5 rounded-xl border transition-colors ${
                      isAtivo
                        ? "bg-sky-50/50 border-sky-300 ring-1 ring-sky-300"
                        : "bg-white border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-800">{bimNome}</span>
                        {isAtivo && (
                          <span className="text-[10px] font-bold px-2 py-0.5 bg-sky-600 text-white rounded-full">
                            Bimestre Ativo
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {periodo.inicio && periodo.fim ? "Definido" : "Pendente"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                          Início
                        </label>
                        <input
                          type="date"
                          value={periodo.inicio}
                          onChange={(e) =>
                            handleSalvarPeriodoBimestreModal(bimNome, "inicio", e.target.value)
                          }
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800 text-xs focus:ring-1 focus:ring-sky-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                          Término
                        </label>
                        <input
                          type="date"
                          value={periodo.fim}
                          onChange={(e) =>
                            handleSalvarPeriodoBimestreModal(bimNome, "fim", e.target.value)
                          }
                          className="w-full px-2.5 py-1.5 border border-slate-300 bg-white rounded-lg text-slate-800 text-xs focus:ring-1 focus:ring-sky-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setModalBimestresAberto(false)}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-bold transition-colors shadow-xs"
              >
                Concluir e Salvar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EVENTOS ESCOLARES E CALENDÁRIO DO BIMESTRE */}
      <div className="border border-indigo-200 bg-indigo-50/20 rounded-xl p-5 space-y-3.5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-100 text-indigo-700 rounded-lg">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <span>Eventos Escolares e Calendário do Bimestre</span>
              </h3>
              <p className="text-xs text-slate-500">
                Cadastre feriados e dias sem aula (não entram na contagem de aulas) ou eventos escolares (que contam normalmente na carga horária).
              </p>
            </div>
          </div>

          {/* Seletor de visualização (Deste Bimestre vs Todos do Ano) */}
          <div className="inline-flex items-center p-0.5 bg-white border border-slate-200 rounded-lg shadow-2xs text-xs">
            <button
              type="button"
              onClick={() => setVerTodosEventosAno(false)}
              className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                !verTodosEventosAno
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Eventos deste Bimestre ({totalEventosNoBimestreAtual})
            </button>
            <button
              type="button"
              onClick={() => setVerTodosEventosAno(true)}
              className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                verTodosEventosAno
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Todos do Ano ({feriados.length})
            </button>
          </div>
        </div>

        {/* Adicionar Evento / Dia */}
        <div className="flex flex-col lg:flex-row gap-2.5 items-stretch lg:items-center bg-white border border-slate-200 p-3 rounded-lg shadow-2xs">
          <div className="flex items-center gap-2 w-full lg:w-72">
            <div className="flex-1">
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-0.5">
                Início
              </label>
              <input
                type="date"
                value={novoFeriadoData}
                onChange={(e) => setNovoFeriadoData(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs text-slate-800 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
              />
            </div>
            <div className="flex-1">
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-0.5" title="Opcional se for de 1 único dia">
                Término <span className="text-[9px] text-slate-400 font-normal">(Opc.)</span>
              </label>
              <input
                type="date"
                value={novoFeriadoDataFim}
                min={novoFeriadoData || undefined}
                onChange={(e) => setNovoFeriadoDataFim(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs text-slate-800 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 w-full">
            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-0.5">
              Nome ou Descrição do Evento
            </label>
            <input
              type="text"
              value={novoFeriadoMotivo}
              onChange={(e) => setNovoFeriadoMotivo(e.target.value)}
              placeholder="Ex: Carnaval, Semana Cultural, Reunião de Pais..."
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs text-slate-800 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
            />
          </div>

          <div className="w-full lg:w-36">
            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-0.5">
              Impacto nas Aulas
            </label>
            <select
              value={novoFeriadoTipo}
              onChange={(e) => setNovoFeriadoTipo(e.target.value as TipoEventoEscolar)}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs text-slate-800 bg-white font-medium focus:ring-1 focus:ring-indigo-500 focus:outline-none"
            >
              <option value="nao_letivo">Não Letivo</option>
              <option value="letivo">Letivo</option>
            </select>
          </div>

          <div className="pt-0 lg:pt-4">
            <button
              type="button"
              onClick={handleAddFeriado}
              className="w-full lg:w-auto px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar</span>
            </button>
          </div>
        </div>

        {/* Lista de Eventos Cadastrados */}
        {eventosExibidos && eventosExibidos.length > 0 ? (
          verTodosEventosAno ? (
            <div className="space-y-3 pt-1">
              {/* Grupo: Eventos Letivos */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-700 uppercase tracking-wide">
                  <span className="w-2 h-2 rounded-full bg-sky-500" />
                  <span>Eventos Letivos ({eventosLetivosAno.length})</span>
                </div>
                {eventosLetivosAno.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {eventosLetivosAno.map(renderizarTagEvento)}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic">
                    Nenhum evento letivo cadastrado no ano.
                  </p>
                )}
              </div>

              {/* Grupo: Não Letivos / Sem aula */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-700 uppercase tracking-wide">
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  <span>Não Letivos / Sem aula ({eventosNaoLetivosAno.length})</span>
                </div>
                {eventosNaoLetivosAno.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {eventosNaoLetivosAno.map(renderizarTagEvento)}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic">
                    Nenhum dia não letivo cadastrado no ano.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="pt-1">
              <div className="flex flex-wrap gap-2">
                {eventosExibidos.map(renderizarTagEvento)}
              </div>
            </div>
          )
        ) : (
          <p className="text-xs text-slate-400 italic">
            {verTodosEventosAno
              ? "Nenhum evento ou feriado cadastrado para o ano letivo."
              : `Nenhum evento ou feriado cadastrado para o ${data.bimestre || "bimestre selecionado"}.`}
          </p>
        )}

        {/* Resumo dinâmico de dias letivos do ano e eventos do bimestre */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 pt-1">
          <span title={tooltipDiasLetivosAno} className="cursor-help">
            • Quantidade de dias letivos do ano:{" "}
            <strong className="text-emerald-700 font-bold">
              {calculoDiasLetivosAno.totalDiasLetivosAno} dia(s)
            </strong>
            {calculoDiasLetivosAno.sabadosLetivosContados > 0 && (
              <span className="text-slate-500 font-medium ml-1">
                (inclui {calculoDiasLetivosAno.sabadosLetivosContados} sábado(s) letivo(s))
              </span>
            )}
          </span>
          <span>
            • Eventos escolares letivos no bimestre:{" "}
            <strong className="text-sky-700 font-bold">
              {calculoAtual.eventosLetivosTotais} evento(s)
            </strong>
          </span>
        </div>
      </div>

      {/* GESTÃO DE MÚLTIPLAS TURMAS E DIAS DA SEMANA (ABAIXO) */}
      <div className="border border-sky-200 bg-sky-50/30 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-sky-600 shrink-0" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-slate-800">
                  Turmas e Grade Semanal de Aulas
                </h3>
                {anoEscolarAtivoInfo.rotulo && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-100 text-sky-800 border border-sky-200">
                    {anoEscolarAtivoInfo.rotulo}
                    {anoEscolarAtivoInfo.nomeSegmento ? ` · ${anoEscolarAtivoInfo.nomeSegmento}` : ""}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Selecione o Ano Escolar / Série e informe as aulas semanais de cada turma. O sistema calcula a carga horária automaticamente.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAddTurma}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Adicionar Turma
          </button>
        </div>

        {/* Seletor dinâmico de Ano Escolar / Série (identificado automaticamente conforme o Componente Curricular) */}
        <div className="bg-white border border-sky-100 rounded-lg p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">
                Ano Escolar / Série do Plano
              </span>
              {carregandoAnosComponente && componenteAtivoTrim && (
                <Loader2
                  className="w-3 h-3 text-slate-400 animate-spin"
                  aria-label="Identificando séries"
                />
              )}
            </div>

            {filtroAutomaticoRestritivo && (
              <button
                type="button"
                onClick={() => {
                  setMostrarTodosAnosManual((prev) => {
                    if (prev) {
                      ultimaAssinaturaReconciliacaoRef.current = "";
                    }
                    return !prev;
                  });
                }}
                className="text-[11px] font-medium text-slate-400 hover:text-sky-700 hover:underline underline-offset-2 cursor-pointer whitespace-nowrap transition-colors"
                title={
                  mostrarTodosAnosManual
                    ? `Voltar à filtragem automática para ${componenteAtivoTrim || "o componente selecionado"}`
                    : `Exibir todos os anos do Ensino Fundamental e séries do Ensino Médio`
                }
              >
                {mostrarTodosAnosManual ? "Filtro automático" : "Ver todos"}
              </button>
            )}
          </div>

          {avisoTurmasLimpos && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-amber-50/80 border border-amber-200/80 text-[11px] text-amber-900">
              <div className="flex items-center gap-1.5 min-w-0">
                <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="leading-snug">
                  {avisoTurmasLimpos.nomesRemovidos.length === 1 ? "Turma" : "Turmas"}{" "}
                  <strong>{avisoTurmasLimpos.nomesRemovidos.join(", ")}</strong>{" "}
                  {avisoTurmasLimpos.nomesRemovidos.length === 1 ? "removida" : "removidas"} (incompatível com{" "}
                  <strong>{avisoTurmasLimpos.componente}</strong>).
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleDesfazerLimpezaTurmas}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 font-semibold text-[11px] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Desfazer</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAvisoTurmasLimpos(null)}
                  className="p-0.5 text-amber-700 hover:text-amber-950 rounded transition-colors cursor-pointer"
                  title="Fechar aviso"
                  aria-label="Fechar aviso"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          <div
            className={`grid grid-cols-1 ${
              gruposAnoEscolarVisiveis.length > 1 ? "md:grid-cols-2" : ""
            } gap-2.5`}
          >
            {gruposAnoEscolarVisiveis.map((grupo) => (
              <div
                key={grupo.segmento}
                className="flex flex-wrap items-center gap-1.5 bg-slate-50/80 border border-slate-200/80 rounded-lg px-2.5 py-2"
              >
                <span className="text-[10px] font-bold text-slate-500 uppercase mr-1">
                  {grupo.titulo}:
                </span>
                {grupo.itens.map((item) => {
                  const selecionado =
                    anoEscolarAtivoInfo.nivel === item.nivel &&
                    anoEscolarAtivoInfo.segmento === grupo.segmento;
                  const presenteNaPlanilha = anosDetectadosPlanilhas.has(item.rotulo);
                  const qtdTurmasNesteNivel = turmas.filter((t) => {
                    const nT = extrairNivelEscolar(t.nome);
                    const sT = extrairSegmentoEscolar(t.nome);
                    return (
                      t.nome.trim().length > 0 &&
                      nT === item.nivel &&
                      (!sT || sT === grupo.segmento)
                    );
                  }).length;
                  return (
                    <button
                      key={`${grupo.segmento}_${item.nivel}`}
                      type="button"
                      onClick={() => handleSelecionarAnoEscolar(item.nivel, grupo.segmento)}
                      title={
                        qtdTurmasNesteNivel > 0
                          ? `${item.rotulo} — ${qtdTurmasNesteNivel} ${qtdTurmasNesteNivel === 1 ? "turma selecionada" : "turmas selecionadas"}`
                          : presenteNaPlanilha
                            ? `${item.rotulo} (${grupo.titulo}) — identificado na planilha conectada`
                            : `Selecionar ${item.rotulo} (${grupo.titulo})`
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        selecionado
                          ? "bg-sky-600 text-white border border-sky-700 shadow-2xs"
                          : qtdTurmasNesteNivel > 0
                            ? "bg-sky-100 hover:bg-sky-200/80 text-sky-900 border border-sky-300"
                            : presenteNaPlanilha
                              ? "bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200"
                              : "bg-white hover:bg-slate-100 text-slate-700 border border-slate-200"
                      }`}
                    >
                      <span>{item.rotulo}</span>
                      {qtdTurmasNesteNivel > 0 ? (
                        <span
                          className={`inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold ${
                            selecionado
                              ? "bg-white/25 text-white"
                              : "bg-sky-600 text-white"
                          }`}
                        >
                          {qtdTurmasNesteNivel}
                        </span>
                      ) : presenteNaPlanilha && !selecionado ? (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-emerald-500"
                          aria-hidden="true"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Chips de Turmas Identificadas na Planilha Diagnóstica (exibidos quando existem turmas compatíveis com a série ativa) */}
        {(() => {
          const turmasCompativeisPlanilha = anoEscolarAtivoInfo.segmento
            ? turmasPlanilha.filter((tPlan) => {
                const segPlan = extrairSegmentoEscolar(tPlan);
                if (!segPlan) return true;
                if (segPlan !== anoEscolarAtivoInfo.segmento) return false;
                if (anoEscolarAtivoInfo.nivel) {
                  return extrairNivelEscolar(tPlan) === anoEscolarAtivoInfo.nivel;
                }
                return true;
              })
            : turmasPlanilha;

          if (turmasCompativeisPlanilha.length === 0) return null;

          return (
            <div className="flex flex-wrap items-center gap-1.5 p-2.5 bg-white border border-sky-100 rounded-lg text-xs">
              <span className="text-[11px] font-bold text-slate-500 uppercase mr-1">
                Turmas na Planilha:
              </span>
              {turmasCompativeisPlanilha.map((tPlan) => {
                const jaAdicionada = turmas.some(
                  (t) => padronizarNomeTurma(t.nome) === tPlan
                );
                return (
                  <button
                    key={tPlan}
                    type="button"
                    onClick={() => {
                      if (jaAdicionada) {
                        // Permite desmarcar clicando novamente no chip selecionado
                        const restantes = turmas.filter(
                          (t) => padronizarNomeTurma(t.nome) !== tPlan
                        );
                        if (restantes.length > 0) {
                          onChange("turmas", restantes);
                        } else {
                          const limpa: TurmaPlanejada[] = [
                            {
                              id: turmas[0]?.id || String(Date.now()),
                              nome: "",
                              aulasPorDia: { seg: 0, ter: 0, qua: 0, qui: 0, sex: 0 },
                              aulasSabadoLetivo: 0,
                            },
                          ];
                          if (onBatchChange) {
                            onBatchChange({
                              turmas: limpa,
                              anoEscolar: anoEscolarAtivoInfo.rotulo || "",
                            });
                          } else {
                            onChange("turmas", limpa);
                            onChange("anoEscolar", anoEscolarAtivoInfo.rotulo || "");
                          }
                        }
                        return;
                      }
                      const primeiroVazio = turmas.find(
                        (t) => !t.nome.trim() || !extrairLetraTurma(t.nome)
                      );
                      if (primeiroVazio) {
                        onChange(
                          "turmas",
                          turmas.map((t) => (t.id === primeiroVazio.id ? { ...t, nome: tPlan } : t))
                        );
                      } else {
                        const nova: TurmaPlanejada = {
                          id: String(Date.now()),
                          nome: tPlan,
                          aulasPorDia: { seg: 0, ter: 0, qua: 0, qui: 0, sex: 0 },
                        };
                        onChange("turmas", [...turmas, nova]);
                      }
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                      jaAdicionada
                        ? "bg-sky-600 hover:bg-sky-700 text-white border border-sky-700 shadow-2xs"
                        : "bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 shadow-2xs hover:shadow-xs"
                    }`}
                    title={
                      jaAdicionada
                        ? `Clique para remover ${tPlan} da sua grade`
                        : `Clique para incluir ${tPlan} na sua grade`
                    }
                  >
                    <span>{tPlan}</span>
                    {jaAdicionada ? (
                      <span className="text-[10px] text-white font-bold">✔</span>
                    ) : (
                      <span className="text-[10px] text-sky-600">+</span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })()}

        <div className="space-y-3">
          {turmas.map((turma, index) => {
            const aulasTurma = calculoAtual.totalAulasPorTurma[turma.id] || 0;
            const nivelTurma = extrairNivelEscolar(turma.nome) || anoEscolarAtivoInfo.nivel;
            const segTurma = extrairSegmentoEscolar(turma.nome) || anoEscolarAtivoInfo.segmento;
            const rotuloTurmaAno = nivelTurma ? formatarRotuloNivelEscolar(nivelTurma, segTurma) : "";
            return (
              <div
                key={turma.id}
                className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
              >
                <div className="w-full md:w-52">
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <label className="block text-[10px] font-bold text-slate-400 uppercase">
                      Turma #{index + 1}
                    </label>
                    {rotuloTurmaAno ? (
                      <span className="text-[10px] font-semibold text-sky-700 bg-sky-50 px-1.5 py-0.2 rounded border border-sky-200">
                        {rotuloTurmaAno}
                      </span>
                    ) : turmasPlanilha.length > 0 ? (
                      <span className="text-[9px] font-semibold text-sky-600 bg-sky-50 px-1 py-0.2 rounded border border-sky-200">
                        Planilha Ativa
                      </span>
                    ) : null}
                  </div>

                  <div className="relative">
                    <input
                      type="text"
                      list={`sugestoes_turmas_${turma.id}`}
                      value={turma.nome}
                      onChange={(e) => handleTurmaNomeChange(turma.id, e.target.value)}
                      onBlur={(e) => handleTurmaBlur(turma.id, e.target.value)}
                      placeholder={
                        anoEscolarAtivoInfo.segmento === "em"
                          ? `Ex: ${anoEscolarAtivoInfo.nivel || "1"}A ou ${anoEscolarAtivoInfo.rotulo || "1ª Série"} A`
                          : "Ex: 6A ou 1ª Série A"
                      }
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded font-bold text-sm text-slate-800 focus:bg-white focus:ring-1 focus:ring-sky-500"
                    />

                    {/* Datalist com turmas compatíveis identificadas na planilha de diagnóstico */}
                    <datalist id={`sugestoes_turmas_${turma.id}`}>
                      {turmasSugeridasDatalist.map((t) => (
                        <option key={t} value={t}>
                          Turma {t} (Identificada na Planilha)
                        </option>
                      ))}
                    </datalist>
                  </div>
                </div>

                {/* Seletor de Aulas por Dia (Segunda a Sexta + Sábado Letivo) */}
                <div className="flex-1">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                    Aulas por dia da semana e Sábado Letivo:
                  </label>
                  <div className="grid grid-cols-6 gap-1.5 text-center">
                    {(
                      [
                        { key: "seg", label: "Seg" },
                        { key: "ter", label: "Ter" },
                        { key: "qua", label: "Qua" },
                        { key: "qui", label: "Qui" },
                        { key: "sex", label: "Sex" },
                      ] as const
                    ).map((dia) => (
                      <div key={dia.key} className="bg-slate-50 border border-slate-200 rounded p-1">
                        <span className="block text-[10px] font-semibold text-slate-500 uppercase">
                          {dia.label}
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={10}
                          value={turma.aulasPorDia[dia.key]}
                          onChange={(e) =>
                            handleAulasDiaChange(turma.id, dia.key, parseInt(e.target.value) || 0)
                          }
                          className="w-full text-center text-xs font-bold text-sky-700 bg-white border border-slate-200 rounded py-0.5 mt-0.5 focus:outline-none focus:ring-1 focus:ring-sky-500"
                        />
                      </div>
                    ))}

                    {/* Coluna Especial: Sábados Letivos Pontuais */}
                    <div className="bg-amber-50 border border-amber-200 rounded p-1" title="Aulas pontuais em Sábados Letivos no bimestre">
                      <span className="block text-[10px] font-bold text-amber-800 uppercase">
                        Sáb. Letivo
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        value={turma.aulasSabadoLetivo ?? 0}
                        onChange={(e) =>
                          handleSabadoLetivoChange(turma.id, parseInt(e.target.value) || 0)
                        }
                        placeholder="0"
                        className="w-full text-center text-xs font-bold text-amber-800 bg-white border border-amber-300 rounded py-0.5 mt-0.5 focus:outline-none focus:ring-1 focus:ring-amber-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Subtotal da Turma e Limite de 25% de Faltas */}
                <div className="flex items-center justify-between w-full md:w-auto md:justify-end gap-3 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
                  <div className="text-right space-y-0.5">
                    <span className="block text-xs font-bold text-slate-800 bg-sky-50 px-2 py-0.5 rounded border border-sky-100">
                      {aulasTurma} aulas
                    </span>
                    <span className="block text-[10px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 font-semibold" title="Limite máximo de 25% de faltas no bimestre">
                      Máx. {Math.floor(aulasTurma * 0.25)} faltas (25%)
                    </span>
                  </div>

                  {turmas.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveTurma(turma.id)}
                      title="Remover turma"
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>




      {/* PREENCHIMENTO AUTOMÁTICO DO GUIA COMPLETO (DISCRETO E ALINHADO AO SISTEMA) */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 bg-sky-50 text-sky-600 rounded-lg border border-sky-100 shrink-0">
            <WandSparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-slate-700 uppercase">
              Sugestão de Guia Completo
            </h3>
            <p className="text-xs text-slate-500 leading-snug">
              Preenche automaticamente as demais seções do guia com base nos dados informados acima.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handlePreencherGuiaDireto}
          disabled={gerandoGuiaRapido}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-sky-600 hover:bg-sky-700 disabled:bg-slate-400 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {gerandoGuiaRapido ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Preenchendo...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>Sugerir e Preencher Guia</span>
            </>
          )}
        </button>
      </div>

      {/* Modal de Resumo Pós-Preenchimento do Guia Completo */}
      <GuideSuggestionModal
        isOpen={modalSugestaoGuiaAberto}
        onClose={() => setModalSugestaoGuiaAberto(false)}
        data={data}
        initialReport={relatorioGuiaRapido}
        onApplyBatch={(campos) => {
          if (onBatchChange) {
            onBatchChange(campos);
          } else {
            Object.entries(campos).forEach(([k, v]) => {
              onChange(k as keyof LessonPlanState, v);
            });
          }
        }}
        onNavigateTab={onNavigateTab}
        onOpenPreview={onOpenPreview}
      />
    </div>
  );
};
