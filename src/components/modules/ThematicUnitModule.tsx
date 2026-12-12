import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  BookOpen,
  Layers,
  CheckSquare,
  Square,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Link,
  CheckCircle2,
  RefreshCw,
  ArrowUpRight,
  ArrowLeftRight,
  LayoutGrid,
  X,
  AlertCircle,
  Search,
  ListChecks,
  Copy,
  Check,
} from "lucide-react";
import { LessonPlanState } from "../../types/lessonPlan";
import { getBimesterTitles } from "../../utils/bimesterHelper";
import {
  AulaCurriculoItem,
  AulaDoGrupoAE,
  DadosProvaPaulistaAE,
  DescritorProvaPaulista,
  GrupoAprendizagemEssencial,
  OpcoesFormatacaoObjetos,
  ResumoProvaPaulista,
  obterCurriculoEscopoDetalhado,
  agruparPorAprendizagemEssencial,
  vincularProvaPaulistaAosGrupos,
  obterItensProvaPaulistaNaoVinculados,
  formatarLinhaAprendizagemEssencial,
  formatarConjuntoAEsParaTexto,
  consolidarDescritoresUnicosPorPrioridade,
  formatarResumoProvaPaulistaParaCopia,
  formatarResumoBimestreProvaPaulistaParaCopia,
  extrairListaHabilidades,
} from "../../services/curriculumService";

import {
  STORAGE_KEYS,
  obterTodasUrlsCurriculoConfiguradas,
  obterUrlCurriculoPorSegmento,
  obterUrlProvaPaulistaPorSegmento,
  salvarUrlCurriculoPorSegmento,
} from "../../services/configLinksService";
import {
  extrairSegmentoEscolar,
  SegmentoEscolar,
} from "../../services/googleSheetsService";

type FiltroProvaPaulista = "todas" | "avaliadas_pp" | "prioridade_1";

interface ThematicUnitModuleProps {
  data: LessonPlanState;
  onChange: (field: keyof LessonPlanState, value: string) => void;
}

const COR_PONTO_PRIORIDADE: Record<1 | 2 | 3, string> = {
  1: "bg-rose-500",
  2: "bg-amber-500",
  3: "bg-sky-500",
};

const ROTULO_PRIORIDADE: Record<1 | 2 | 3, string> = {
  1: "Prioridade 1 (Alta)",
  2: "Prioridade 2 (Média)",
  3: "Prioridade 3 (Complementar)",
};

const CORES_SEGMENTO_BARRA = [
  "bg-slate-800",
  "bg-indigo-600",
  "bg-slate-600",
  "bg-indigo-400",
  "bg-slate-500",
  "bg-indigo-800",
  "bg-slate-400",
];

function chaveDescritor(d: DescritorProvaPaulista): string {
  return `${d.prioridade}|${d.codigo || ""}|${d.descricao}`;
}

function formatarFaixaAulas(aulas: AulaDoGrupoAE[]): string {
  if (aulas.length === 0) return "";
  const nums = Array.from(new Set(aulas.map((a) => a.numero))).sort((a, b) => a - b);
  if (nums.length === 1) return `Aula ${nums[0]}`;
  const min = nums[0];
  const max = nums[nums.length - 1];
  return `Aulas ${min} a ${max}`;
}

export const ThematicUnitModule: React.FC<ThematicUnitModuleProps> = ({
  data,
  onChange,
}) => {
  const bimesterTitles = getBimesterTitles(data.bimestre);

  // Ano, segmento e bimestre selecionados
  const anoEscolarAtivo =
    data.anoEscolar || (data.turmas && data.turmas.length > 0 && data.turmas[0].nome ? data.turmas[0].nome : "");
  const bimestreAtivo = data.bimestre || "";
  const segmentoAtivo = useMemo<SegmentoEscolar | null>(
    () => extrairSegmentoEscolar(anoEscolarAtivo),
    [anoEscolarAtivo]
  );
  const segmentoEfetivo: SegmentoEscolar = segmentoAtivo === "em" ? "em" : "ef";

  // Links separados das planilhas de Ensino Fundamental (EF) e Ensino Médio (EM)
  const [urlPlanilhaEF, setUrlPlanilhaEF] = useState<string>(() =>
    obterUrlCurriculoPorSegmento("ef")
  );
  const [urlPlanilhaEM, setUrlPlanilhaEM] = useState<string>(() =>
    obterUrlCurriculoPorSegmento("em")
  );
  const [feedbackSegmentoSecundario, setFeedbackSegmentoSecundario] = useState<
    Partial<Record<SegmentoEscolar, string>>
  >({});

  const urlPlanilha =
    segmentoAtivo === "em"
      ? urlPlanilhaEM
      : segmentoAtivo === "ef"
        ? urlPlanilhaEF
        : urlPlanilhaEF || urlPlanilhaEM;

  const [urlProvaPaulistaExtra, setUrlProvaPaulistaExtra] = useState<string>(() =>
    obterUrlProvaPaulistaPorSegmento(segmentoEfetivo)
  );
  const [mostrarInputPPExtra, setMostrarInputPPExtra] = useState<boolean>(false);
  const [planilhaConectada, setPlanilhaConectada] = useState<boolean>(false);
  const [conectandoPlanilha, setConectandoPlanilha] = useState<boolean>(false);
  const [erroMsg, setErroMsg] = useState<string>("");

  const [abaUtilizada, setAbaUtilizada] = useState<string>("");
  const [totalAulasBimestre, setTotalAulasBimestre] = useState<number>(0);
  const [anosDisponiveis, setAnosDisponiveis] = useState<string[]>([]);
  const [bimestresDisponiveis, setBimestresDisponiveis] = useState<string[]>([]);
  const [gruposAE, setGruposAE] = useState<GrupoAprendizagemEssencial[]>([]);
  const [aulasSemAE, setAulasSemAE] = useState<AulaCurriculoItem[]>([]);
  const [resumoProvaPaulista, setResumoProvaPaulista] = useState<ResumoProvaPaulista | null>(null);
  const [itensNaoVinculadosPP, setItensNaoVinculadosPP] = useState<DadosProvaPaulistaAE[]>([]);
  const [naoVinculadosAbertos, setNaoVinculadosAbertos] = useState<boolean>(false);
  const [revisoesAbertas, setRevisoesAbertas] = useState<boolean>(false);

  const [selecionadasAE, setSelecionadasAE] = useState<Set<string>>(new Set());
  const [grupoDetalhes, setGrupoDetalhes] = useState<GrupoAprendizagemEssencial | null>(null);
  const [descritorModalSelecionado, setDescritorModalSelecionado] = useState<string | null>(null);
  const [conteudoPPModalSelecionado, setConteudoPPModalSelecionado] = useState<string | null>(null);
  const [somenteVinculoDiretoModal, setSomenteVinculoDiretoModal] = useState<boolean>(false);
  const [modalMatrizAberto, setModalMatrizAberto] = useState<boolean>(false);
  const [retornarParaMatriz, setRetornarParaMatriz] = useState<boolean>(false);
  const [copiadoResumo, setCopiadoResumo] = useState<boolean>(false);
  const [copiadoMatrizCompleta, setCopiadoMatrizCompleta] = useState<boolean>(false);
  const [painelAberto, setPainelAberto] = useState<boolean>(true);
  const [linksPlanilhasAbertos, setLinksPlanilhasAbertos] = useState<boolean>(false);
  const [filtroBusca, setFiltroBusca] = useState<string>("");
  const [filtroPP, setFiltroPP] = useState<FiltroProvaPaulista>("todas");

  // Opções opcionais de formatação do texto inserido (padrão enxuto: todas desmarcadas)
  const [opcoesFormatacao, setOpcoesFormatacao] = useState<OpcoesFormatacaoObjetos>({
    incluirConteudos: false,
    incluirHabilidades: false,
    incluirAulasCount: false,
    incluirDescritoresProvaPaulista: false,
    incluirConteudosProvaPaulista: false,
  });

  const requisicaoCurriculoRef = useRef(0);

  // Atualiza a URL opcional de Prova Paulista quando o segmento ativo mudar
  useEffect(() => {
    setUrlProvaPaulistaExtra(obterUrlProvaPaulistaPorSegmento(segmentoEfetivo));
  }, [segmentoEfetivo]);

  const limparDadosCarregados = () => {
    setPlanilhaConectada(false);
    setAbaUtilizada("");
    setTotalAulasBimestre(0);
    setAnosDisponiveis([]);
    setBimestresDisponiveis([]);
    setGruposAE([]);
    setAulasSemAE([]);
    setResumoProvaPaulista(null);
    setItensNaoVinculadosPP([]);
    setNaoVinculadosAbertos(false);
    setSelecionadasAE(new Set());
    setGrupoDetalhes(null);
    setModalMatrizAberto(false);
    setRetornarParaMatriz(false);
    setDescritorModalSelecionado(null);
    setConteudoPPModalSelecionado(null);
    setSomenteVinculoDiretoModal(false);
    setRevisoesAbertas(false);
    setFiltroPP("todas");
  };

  const handleConectarPlanilha = async (
    urlParaConectar?: string,
    forcarAtualizacao = false,
    segmentoAlvo?: SegmentoEscolar
  ) => {
    const seg = segmentoAlvo || segmentoEfetivo;
    const url = (
      urlParaConectar ?? (seg === "em" ? urlPlanilhaEM : urlPlanilhaEF)
    ).trim();

    // Persiste a URL no slot do segmento escolhido (EF ou EM)
    const chaveSeg = seg === "em" ? STORAGE_KEYS.CURRICULO_EM : STORAGE_KEYS.CURRICULO_EF;
    const urlSalvaAnterior = (localStorage.getItem(chaveSeg) || "").trim();
    const ehSegmentoEmUso = seg === segmentoEfetivo || (!segmentoAtivo && Boolean(url));

    if (urlSalvaAnterior !== url || (ehSegmentoEmUso && forcarAtualizacao)) {
      salvarUrlCurriculoPorSegmento(seg, url, ehSegmentoEmUso);
    }

    // Se o usuário salvou a planilha do outro segmento (ex.: salvou EM enquanto está planejando EF),
    // apenas confirma e preserva o carregamento atual da tela sem substituir o segmento ativo
    if (!ehSegmentoEmUso) {
      setFeedbackSegmentoSecundario((prev) => ({
        ...prev,
        [seg]: url
          ? `Link de ${seg === "em" ? "Ensino Médio" : "Ensino Fundamental"} salvo! Será usado automaticamente ao selecionar esse segmento na Sessão 1.`
          : "",
      }));
      return;
    }

    const requisicaoAtual = ++requisicaoCurriculoRef.current;
    const componente = data.componenteCurricular.trim();

    if (!url) {
      setErroMsg(
        `Cole o link da planilha de ${
          seg === "em" ? "Ensino Médio (1ª–3ª Série)" : "Ensino Fundamental (6º–9º Ano)"
        } no campo correspondente acima.`
      );
      limparDadosCarregados();
      return;
    }

    if (!componente) {
      setErroMsg("Link salvo! Agora selecione o Componente Curricular na página de Identificação para carregar a aba Escopo correspondente.");
      limparDadosCarregados();
      setConectandoPlanilha(false);
      return;
    }

    try {
      setConectandoPlanilha(true);
      setErroMsg("");
      limparDadosCarregados();

      const urlsAlternativas = [
        ...obterTodasUrlsCurriculoConfiguradas(seg),
        ...(urlProvaPaulistaExtra.trim() ? [urlProvaPaulistaExtra.trim()] : []),
      ];

      const resultado = await obterCurriculoEscopoDetalhado(
        anoEscolarAtivo,
        bimestreAtivo,
        url,
        componente,
        {
          forcarAtualizacao,
          urlsAlternativasProvaPaulista: urlsAlternativas,
        }
      );
      if (requisicaoAtual !== requisicaoCurriculoRef.current) return;

      const gruposBase = agruparPorAprendizagemEssencial(resultado.aulas);
      const grupos = resultado.possuiProvaPaulista
        ? vincularProvaPaulistaAosGrupos(gruposBase, resultado.provaPaulista)
        : gruposBase;
      const naoVinculados = resultado.possuiProvaPaulista
        ? obterItensProvaPaulistaNaoVinculados(gruposBase, resultado.provaPaulista)
        : [];
      setGruposAE(grupos);
      setAulasSemAE(resultado.aulasSemAE);
      setResumoProvaPaulista(
        resultado.possuiAbaProvaPaulista ? resultado.provaPaulista || null : null
      );
      setItensNaoVinculadosPP(naoVinculados);
      if (!resultado.possuiProvaPaulista) {
        setOpcoesFormatacao((prev) =>
          prev.incluirDescritoresProvaPaulista || prev.incluirConteudosProvaPaulista
            ? {
                ...prev,
                incluirDescritoresProvaPaulista: false,
                incluirConteudosProvaPaulista: false,
              }
            : prev
        );
      }
      setAbaUtilizada(resultado.abaUtilizada);
      setTotalAulasBimestre(resultado.aulas.length);
      setAnosDisponiveis(resultado.anosDisponiveis);
      setBimestresDisponiveis(resultado.bimestresDisponiveis);
      setPlanilhaConectada(true);
      setFeedbackSegmentoSecundario((prev) => ({ ...prev, [seg]: "" }));

      if (/escopo/i.test(resultado.abaUtilizada)) {
        const chavePPSeg = seg === "em" ? STORAGE_KEYS.CURRICULO_PP_EM : STORAGE_KEYS.CURRICULO_PP_EF;
        localStorage.setItem(chavePPSeg, url);
        localStorage.setItem(STORAGE_KEYS.CURRICULO_ESCOPO, url);
        setUrlProvaPaulistaExtra(url);
      }
      if (urlSalvaAnterior !== url || forcarAtualizacao) {
        window.dispatchEvent(new Event("storage_links_updated"));
      }
    } catch (err: any) {
      if (requisicaoAtual !== requisicaoCurriculoRef.current) return;
      console.error("Erro ao conectar planilha de currículo (Escopo):", err);
      setErroMsg(err.message || "Não foi possível carregar a planilha. Verifique as permissões de compartilhamento.");
      limparDadosCarregados();
    } finally {
      if (requisicaoAtual === requisicaoCurriculoRef.current) {
        setConectandoPlanilha(false);
      }
    }
  };

  useEffect(() => {
    if (urlPlanilha.trim()) {
      handleConectarPlanilha(urlPlanilha.trim(), false, segmentoEfetivo);
    } else {
      limparDadosCarregados();
      setErroMsg("");
    }
  }, [anoEscolarAtivo, bimestreAtivo, data.componenteCurricular, segmentoEfetivo]);

  // Ouvir atualizações de links (ex: via modal JSON ou troca de disciplina)
  useEffect(() => {
    const handleStorageChange = () => {
      const novaEF = obterUrlCurriculoPorSegmento("ef");
      const novaEM = obterUrlCurriculoPorSegmento("em");
      const novaPP = obterUrlProvaPaulistaPorSegmento(segmentoEfetivo);

      if (novaEF !== urlPlanilhaEF) setUrlPlanilhaEF(novaEF);
      if (novaEM !== urlPlanilhaEM) setUrlPlanilhaEM(novaEM);
      if (novaPP !== urlProvaPaulistaExtra) setUrlProvaPaulistaExtra(novaPP);

      const novaAtiva =
        segmentoAtivo === "em"
          ? novaEM
          : segmentoAtivo === "ef"
            ? novaEF
            : novaEF || novaEM;

      if (novaAtiva !== urlPlanilha) {
        if (novaAtiva.trim()) {
          handleConectarPlanilha(novaAtiva.trim(), false, segmentoEfetivo);
        } else {
          limparDadosCarregados();
        }
      }
    };
    window.addEventListener("storage_links_updated", handleStorageChange);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener("storage_links_updated", handleStorageChange);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [
    urlPlanilhaEF,
    urlPlanilhaEM,
    urlPlanilha,
    urlProvaPaulistaExtra,
    segmentoAtivo,
    segmentoEfetivo,
    anoEscolarAtivo,
    bimestreAtivo,
    data.componenteCurricular,
  ]);

  // Sincroniza AEs selecionadas com o texto atual
  useEffect(() => {
    const textoAtual = data.objetosConhecimento || "";
    const novosIds = new Set<string>();
    gruposAE.forEach((g) => {
      const linhaFormatada = formatarLinhaAprendizagemEssencial(g.aprendizagemEssencial);
      const semBullet = linhaFormatada.replace(/^•\s*/, "").trim();
      if (
        textoAtual.includes(g.aprendizagemEssencial) ||
        (semBullet && textoAtual.includes(semBullet))
      ) {
        novosIds.add(g.id);
        return;
      }

      const matchAE = g.aprendizagemEssencial.match(/^(AE\s*\d+)\s*[-–:]\s*(.*)$/i);
      if (matchAE) {
        const tag = `[${matchAE[1].replace(/\s+/g, "").toUpperCase()}]:`;
        const titulo = matchAE[2].trim();
        if (textoAtual.includes(tag) && (titulo === "" || textoAtual.includes(titulo))) {
          novosIds.add(g.id);
          return;
        }
      } else {
        const titulo = g.aprendizagemEssencial.trim();
        if (titulo && textoAtual.includes(titulo)) {
          novosIds.add(g.id);
        }
      }
    });
    setSelecionadasAE(novosIds);
  }, [gruposAE, data.objetosConhecimento]);

  // Formata o conjunto de AEs selecionadas conforme as opções ativas (sem repetição de descritores entre AEs)
  const formatarGruposParaTexto = (
    selecionados: Set<string>,
    opcoes: OpcoesFormatacaoObjetos = opcoesFormatacao
  ): string => {
    const gruposSelecionados = gruposAE.filter((g) => selecionados.has(g.id));
    return formatarConjuntoAEsParaTexto(gruposSelecionados, opcoes);
  };

  const abrirModalGrupo = (
    grupo: GrupoAprendizagemEssencial,
    descritorInicial?: DescritorProvaPaulista,
    opcoes?: { vindoDaMatriz?: boolean }
  ) => {
    setGrupoDetalhes(grupo);
    setDescritorModalSelecionado(descritorInicial ? chaveDescritor(descritorInicial) : null);
    setConteudoPPModalSelecionado(null);
    setSomenteVinculoDiretoModal(false);
    setCopiadoResumo(false);
    if (opcoes?.vindoDaMatriz) {
      setModalMatrizAberto(false);
      setRetornarParaMatriz(true);
    } else {
      setRetornarParaMatriz(false);
    }
  };

  const fecharModalGrupo = () => {
    setGrupoDetalhes(null);
    setDescritorModalSelecionado(null);
    setConteudoPPModalSelecionado(null);
    setSomenteVinculoDiretoModal(false);
    setRetornarParaMatriz(false);
  };

  const voltarParaMatrizCompleta = () => {
    setGrupoDetalhes(null);
    setDescritorModalSelecionado(null);
    setConteudoPPModalSelecionado(null);
    setSomenteVinculoDiretoModal(false);
    setRetornarParaMatriz(false);
    setModalMatrizAberto(true);
  };

  const alternarDescritorModal = (chave: string) => {
    setConteudoPPModalSelecionado(null);
    setSomenteVinculoDiretoModal(false);
    setDescritorModalSelecionado((atual) => (atual === chave ? null : chave));
  };

  const alternarConteudoPPModal = (conteudo: string) => {
    setDescritorModalSelecionado(null);
    setSomenteVinculoDiretoModal(false);
    setConteudoPPModalSelecionado((atual) => (atual === conteudo ? null : conteudo));
  };

  // Alterna uma AE no checkbox
  const handleToggleAE = (grupo: GrupoAprendizagemEssencial) => {
    const novos = new Set(selecionadasAE);
    if (novos.has(grupo.id)) {
      novos.delete(grupo.id);
    } else {
      novos.add(grupo.id);
    }
    setSelecionadasAE(novos);
    onChange("objetosConhecimento", formatarGruposParaTexto(novos));
  };

  // Alterna opção adicional de formatação e regenera o texto se houver AEs marcadas
  const handleToggleOpcaoFormatacao = (campo: keyof OpcoesFormatacaoObjetos) => {
    const novasOpcoes: OpcoesFormatacaoObjetos = {
      ...opcoesFormatacao,
      [campo]: !opcoesFormatacao[campo],
    };
    setOpcoesFormatacao(novasOpcoes);
    if (selecionadasAE.size > 0) {
      onChange("objetosConhecimento", formatarGruposParaTexto(selecionadasAE, novasOpcoes));
    }
  };

  const handleCopiarResumoPP = async () => {
    if (!grupoDetalhes) return;
    try {
      await navigator.clipboard.writeText(formatarResumoProvaPaulistaParaCopia(grupoDetalhes));
      setCopiadoResumo(true);
      setTimeout(() => setCopiadoResumo(false), 2000);
    } catch {
      // Fallback silencioso caso clipboard não esteja disponível
    }
  };

  const handleCopiarResumoMatrizCompleta = async () => {
    try {
      const texto = formatarResumoBimestreProvaPaulistaParaCopia({
        disciplina: data.componenteCurricular || "",
        ano: anoEscolarAtivo,
        bimestre: bimestreAtivo,
        abaEscopo: abaUtilizada,
        resumoPP: resumoProvaPaulista,
        grupos: gruposAE,
      });
      await navigator.clipboard.writeText(texto);
      setCopiadoMatrizCompleta(true);
      setTimeout(() => setCopiadoMatrizCompleta(false), 2000);
    } catch {
      // Fallback silencioso caso clipboard não esteja disponível
    }
  };

  const indiceGrupoDetalhes = useMemo(() => {
    if (!grupoDetalhes) return -1;
    return gruposAE.findIndex((g) => g.id === grupoDetalhes.id);
  }, [grupoDetalhes, gruposAE]);

  const navegarGrupoModal = (direcao: -1 | 1) => {
    if (indiceGrupoDetalhes < 0 || gruposAE.length <= 1) return;
    const proximoIndice = (indiceGrupoDetalhes + direcao + gruposAE.length) % gruposAE.length;
    const proximoGrupo = gruposAE[proximoIndice];
    if (proximoGrupo) {
      setGrupoDetalhes(proximoGrupo);
      setDescritorModalSelecionado(null);
      setConteudoPPModalSelecionado(null);
      setSomenteVinculoDiretoModal(false);
      setCopiadoResumo(false);
    }
  };

  useEffect(() => {
    if (!grupoDetalhes && !modalMatrizAberto) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (grupoDetalhes) fecharModalGrupo();
        else if (modalMatrizAberto) setModalMatrizAberto(false);
        return;
      }
      if (!grupoDetalhes || gruposAE.length <= 1) return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        navegarGrupoModal(-1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        navegarGrupoModal(1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [grupoDetalhes, modalMatrizAberto, indiceGrupoDetalhes, gruposAE]);

  // Marcar todas as AEs do bimestre
  const handleSelectAll = () => {
    const novos = new Set(gruposAE.map((g) => g.id));
    setSelecionadasAE(novos);
    onChange("objetosConhecimento", formatarGruposParaTexto(novos));
  };

  // Desmarcar todas
  const handleClearAll = () => {
    setSelecionadasAE(new Set());
    onChange("objetosConhecimento", "");
  };

  // Estatísticas de ligação com a Prova Paulista
  const gruposComPP = useMemo(
    () => gruposAE.filter((g) => Boolean(g.provaPaulista)),
    [gruposAE]
  );

  const gruposComP1 = useMemo(
    () => gruposAE.filter((g) => (g.provaPaulista?.prioridade1.length || 0) > 0),
    [gruposAE]
  );

  const temDescritoresPP = useMemo(
    () =>
      gruposComPP.some(
        (g) =>
          (g.provaPaulista?.prioridade1.length || 0) > 0 ||
          (g.provaPaulista?.prioridade2.length || 0) > 0 ||
          (g.provaPaulista?.prioridade3.length || 0) > 0
      ),
    [gruposComPP]
  );

  // Detecta se os códigos avaliativos seguem o padrão ENEM / Provão Paulista (H1..H30 / EM) ou SAEB (D1..D37)
  const ehMatrizEnemProvao = useMemo(() => {
    let qtdH = 0;
    let qtdD = 0;
    gruposComPP.forEach((g) => {
      const pp = g.provaPaulista;
      if (!pp) return;
      [...pp.prioridade1, ...pp.prioridade2, ...pp.prioridade3].forEach((d) => {
        if (!d.codigo) return;
        if (/^H\d+/i.test(d.codigo)) qtdH++;
        else if (/^D\d+/i.test(d.codigo)) qtdD++;
      });
    });
    if (qtdH > 0 && qtdH >= qtdD) return true;
    return /s[eé]rie|\bem\b|ensino\s+m[eé]dio/i.test(anoEscolarAtivo);
  }, [gruposComPP, anoEscolarAtivo]);

  const totaisPrioridadesBimestre = useMemo(() => {
    const consolidado = consolidarDescritoresUnicosPorPrioridade(gruposComPP);
    const conteudosUnicos = new Set<string>();
    gruposComPP.forEach((g) => {
      const pp = g.provaPaulista;
      if (!pp) return;
      pp.conteudosAvaliados.forEach((c) => {
        const norm = c.trim().toLowerCase().replace(/\.+$/, "");
        if (norm) conteudosUnicos.add(norm);
      });
    });
    return {
      p1: consolidado.prioridade1.length,
      p2: consolidado.prioridade2.length,
      p3: consolidado.prioridade3.length,
      totalDescritores: consolidado.todos.length,
      conteudos: conteudosUnicos.size,
    };
  }, [gruposComPP]);

  // Filtro de busca + filtros rápidos da Prova Paulista
  const gruposFiltrados = useMemo(() => {
    const termo = filtroBusca.trim().toLowerCase();
    return gruposAE.filter((g) => {
      if (filtroPP === "avaliadas_pp" && !g.provaPaulista) return false;
      if (filtroPP === "prioridade_1" && (g.provaPaulista?.prioridade1.length || 0) === 0) {
        return false;
      }

      if (!termo) return true;
      if (g.aprendizagemEssencial.toLowerCase().includes(termo)) return true;
      if (g.habilidades.some((h) => h.toLowerCase().includes(termo))) return true;
      if (g.conteudos.some((c) => c.toLowerCase().includes(termo))) return true;
      if (g.aulas.some((a) => (a.titulo || "").toLowerCase().includes(termo))) return true;

      if (g.provaPaulista) {
        const todosDesc = [
          ...g.provaPaulista.prioridade1,
          ...g.provaPaulista.prioridade2,
          ...g.provaPaulista.prioridade3,
        ];
        if (
          todosDesc.some(
            (d) =>
              d.textoOriginal.toLowerCase().includes(termo) ||
              (d.codigo && d.codigo.toLowerCase().includes(termo)) ||
              `p${d.prioridade}` === termo ||
              `prioridade ${d.prioridade}`.includes(termo)
          )
        ) {
          return true;
        }
        if (g.provaPaulista.conteudosAvaliados.some((c) => c.toLowerCase().includes(termo))) {
          return true;
        }
      }

      return false;
    });
  }, [gruposAE, filtroBusca, filtroPP]);

  // Contagem única de aulas cobertas pelas AEs selecionadas
  const aulasUnicasSelecionadas = useMemo(() => {
    const numeros = new Set<number>();
    gruposAE.forEach((g) => {
      if (selecionadasAE.has(g.id)) {
        g.aulas.forEach((a) => numeros.add(a.numero));
      }
    });
    return numeros.size;
  }, [gruposAE, selecionadasAE]);

  // Dados derivados do Modal Unificado aberto
  const descritoresModal = useMemo(() => {
    const pp = grupoDetalhes?.provaPaulista;
    if (!pp) return [];
    return [...pp.prioridade1, ...pp.prioridade2, ...pp.prioridade3];
  }, [grupoDetalhes]);

  const descritorModalAtivo = useMemo(
    () =>
      descritorModalSelecionado
        ? descritoresModal.find((d) => chaveDescritor(d) === descritorModalSelecionado) || null
        : null,
    [descritoresModal, descritorModalSelecionado]
  );

  const contagemVinculosDescritorAtivo = useMemo(() => {
    if (!grupoDetalhes || !descritorModalSelecionado) {
      return { total: 0, diretas: 0, herdadas: 0 };
    }
    let diretas = 0;
    let herdadas = 0;
    grupoDetalhes.aulas.forEach((aula) => {
      const vinculo = aula.descritoresProvaPaulista?.find(
        (v) => chaveDescritor(v.descritor) === descritorModalSelecionado
      );
      if (!vinculo) return;
      if (vinculo.tipoVinculo === "direto") diretas += 1;
      else herdadas += 1;
    });
    return { total: diretas + herdadas, diretas, herdadas };
  }, [grupoDetalhes, descritorModalSelecionado]);

  const aulasModalVisiveis = useMemo(() => {
    if (!grupoDetalhes) return [];

    if (conteudoPPModalSelecionado) {
      const correspondentes = grupoDetalhes.aulas.filter((aula) =>
        aula.conteudosAvaliadosVinculados?.includes(conteudoPPModalSelecionado)
      );
      return correspondentes.length > 0 ? correspondentes : grupoDetalhes.aulas;
    }

    if (!descritorModalSelecionado) return grupoDetalhes.aulas;

    const filtradas = grupoDetalhes.aulas.filter((aula) => {
      const vinculo = aula.descritoresProvaPaulista?.find(
        (v) => chaveDescritor(v.descritor) === descritorModalSelecionado
      );
      if (!vinculo) return false;
      if (somenteVinculoDiretoModal && vinculo.tipoVinculo !== "direto") return false;
      return true;
    });

    // Prioriza aulas com vínculo direto mantendo a ordem numérica dentro de cada grupo
    return [...filtradas].sort((a, b) => {
      const vA = a.descritoresProvaPaulista?.find(
        (v) => chaveDescritor(v.descritor) === descritorModalSelecionado
      );
      const vB = b.descritoresProvaPaulista?.find(
        (v) => chaveDescritor(v.descritor) === descritorModalSelecionado
      );
      const pA = vA?.tipoVinculo === "direto" ? 0 : 1;
      const pB = vB?.tipoVinculo === "direto" ? 0 : 1;
      if (pA !== pB) return pA - pB;
      return a.numero - b.numero;
    });
  }, [
    grupoDetalhes,
    descritorModalSelecionado,
    conteudoPPModalSelecionado,
    somenteVinculoDiretoModal,
  ]);

  const conteudoPPAtivoTemVinculoDireto = useMemo(() => {
    if (!grupoDetalhes || !conteudoPPModalSelecionado) return false;
    return grupoDetalhes.aulas.some((aula) =>
      aula.conteudosAvaliadosVinculados?.includes(conteudoPPModalSelecionado)
    );
  }, [grupoDetalhes, conteudoPPModalSelecionado]);

  // Descrição dinâmica da dica do campo de texto
  const descricaoCamposIncluidos = useMemo(() => {
    const partes = ["Aprendizagem Essencial"];
    if (opcoesFormatacao.incluirConteudos) partes.push("Objetos de Conhecimento");
    if (opcoesFormatacao.incluirHabilidades) partes.push("Habilidades BNCC");
    if (opcoesFormatacao.incluirAulasCount) partes.push("contagem de aulas do escopo");
    if (opcoesFormatacao.incluirDescritoresProvaPaulista) partes.push("Descritores da Prova Paulista");
    if (opcoesFormatacao.incluirConteudosProvaPaulista) partes.push("peso e conteúdos da Prova Paulista");
    if (partes.length === 1) return partes[0];
    return `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
  }, [opcoesFormatacao]);

  const temAbaProvaPaulista = Boolean(resumoProvaPaulista);
  const temProvaPaulista = Boolean(
    resumoProvaPaulista && resumoProvaPaulista.totalAEsVinculadas > 0
  );

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-6">
      {/* Cabeçalho do Módulo */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-slate-100 text-slate-700 rounded-lg">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {bimesterTitles.tituloConteudos}
            </h2>
            <p className="text-xs text-slate-500">
              {temProvaPaulista
                ? "Aprendizagens Essenciais do Escopo integradas aos descritores e matriz da Prova Paulista"
                : "Aprendizagens Essenciais, objetos de conhecimento e habilidades do Escopo"}
            </p>
          </div>
        </div>
      </div>

      {/* Painel Integrado da Planilha */}
      <div className="bg-slate-50/70 border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-800">
            <Layers className="w-4 h-4 text-slate-500" />
            <span>
              {data.componenteCurricular || "Currículo Oficial"}
              {anoEscolarAtivo ? ` · ${anoEscolarAtivo}` : ""}
              {bimestreAtivo ? ` · ${bimestreAtivo}` : ""}
            </span>
            {planilhaConectada && (
              <span className="text-[11px] font-medium text-slate-500">
                ({gruposAE.length} {gruposAE.length === 1 ? "AE" : "AEs"}
                {totalAulasBimestre > 0 ? ` · ${totalAulasBimestre} aulas` : ""}
                {gruposComPP.length > 0 && resumoProvaPaulista
                  ? resumoProvaPaulista.totalQuestoesProva > 0
                    ? ` · Prova Paulista: ${resumoProvaPaulista.totalQuestoesProva} questões`
                    : ` · Prova Paulista / SARESP: ${gruposComPP.length} ${gruposComPP.length === 1 ? "AE" : "AEs"}`
                  : ""}
                )
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setPainelAberto(!painelAberto)}
            className="text-slate-500 hover:text-slate-800 text-xs font-medium flex items-center gap-1"
          >
            <span>{painelAberto ? "Recolher" : "Expandir"}</span>
            {painelAberto ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {painelAberto && (
          <div className="p-4 space-y-4">
            {/* Links das Planilhas Google (recolhido por padrão; empilhados um acima do outro quando expandido) */}
            <div className="space-y-2.5">
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() => setLinksPlanilhasAbertos((v) => !v)}
                  className="w-full px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Link className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span className="font-bold text-slate-700 uppercase text-[11px] tracking-wide">
                      Links das Planilhas (Escopo + Prova Paulista)
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                        segmentoEfetivo === "ef"
                          ? "bg-indigo-50 text-indigo-800 border-indigo-200"
                          : urlPlanilhaEF.trim()
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-100 text-slate-500 border-slate-200"
                      }`}
                    >
                      EF: {urlPlanilhaEF.trim() ? (segmentoEfetivo === "ef" ? "Ativa" : "Configurada") : "Não configurada"}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                        segmentoEfetivo === "em"
                          ? "bg-indigo-50 text-indigo-800 border-indigo-200"
                          : urlPlanilhaEM.trim()
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-100 text-slate-500 border-slate-200"
                      }`}
                    >
                      EM: {urlPlanilhaEM.trim() ? (segmentoEfetivo === "em" ? "Ativa" : "Configurada") : "Não configurada"}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                    <span>{linksPlanilhasAbertos ? "Recolher links" : "Expandir links"}</span>
                    {linksPlanilhasAbertos ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </span>
                </button>

                {linksPlanilhasAbertos && (
                  <div className="p-3 pt-2.5 border-t border-slate-200/80 bg-slate-50/50 space-y-2.5">
                    {/* Card 1: Ensino Fundamental (6º ao 9º Ano) */}
                    <div
                      className={`bg-white rounded-lg p-3 space-y-2 border transition-colors ${
                        segmentoEfetivo === "ef"
                          ? "border-indigo-300 ring-1 ring-indigo-200/70"
                          : "border-slate-200"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                          Ensino Fundamental (6º–9º Ano) — Escopo + Prova Paulista
                        </label>
                        {segmentoEfetivo === "ef" ? (
                          <span className="text-[10px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
                            Ativa neste plano
                          </span>
                        ) : urlPlanilhaEF.trim() ? (
                          <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                            Configurada
                          </span>
                        ) : null}
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                            <Link className="w-3.5 h-3.5" />
                          </div>
                          <input
                            type="text"
                            value={urlPlanilhaEF}
                            onChange={(e) => {
                              setUrlPlanilhaEF(e.target.value);
                              if (segmentoEfetivo === "ef" && planilhaConectada) {
                                setPlanilhaConectada(false);
                              }
                            }}
                            placeholder="Link da planilha do Ensino Fundamental (Escopo + Prova Paulista)"
                            className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-400 font-mono text-[11px]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleConectarPlanilha(urlPlanilhaEF, true, "ef")}
                          disabled={conectandoPlanilha && segmentoEfetivo === "ef"}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-900 disabled:bg-slate-400 text-white font-semibold rounded-md text-xs transition-colors whitespace-nowrap"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${
                              conectandoPlanilha && segmentoEfetivo === "ef" ? "animate-spin" : ""
                            }`}
                          />
                          <span>
                            {conectandoPlanilha && segmentoEfetivo === "ef"
                              ? "Conectando..."
                              : segmentoEfetivo === "ef"
                                ? planilhaConectada
                                  ? "Atualizar"
                                  : "Conectar"
                                : "Salvar"}
                          </span>
                        </button>
                      </div>
                      {feedbackSegmentoSecundario.ef && segmentoEfetivo !== "ef" && (
                        <p className="text-[11px] text-emerald-700 font-medium">
                          {feedbackSegmentoSecundario.ef}
                        </p>
                      )}
                    </div>

                    {/* Card 2: Ensino Médio (1ª à 3ª Série) */}
                    <div
                      className={`bg-white rounded-lg p-3 space-y-2 border transition-colors ${
                        segmentoEfetivo === "em"
                          ? "border-indigo-300 ring-1 ring-indigo-200/70"
                          : "border-slate-200"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                          Ensino Médio (1ª–3ª Série) — Escopo + Prova Paulista
                        </label>
                        {segmentoEfetivo === "em" ? (
                          <span className="text-[10px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
                            Ativa neste plano
                          </span>
                        ) : urlPlanilhaEM.trim() ? (
                          <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                            Configurada
                          </span>
                        ) : null}
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                            <Link className="w-3.5 h-3.5" />
                          </div>
                          <input
                            type="text"
                            value={urlPlanilhaEM}
                            onChange={(e) => {
                              setUrlPlanilhaEM(e.target.value);
                              if (segmentoEfetivo === "em" && planilhaConectada) {
                                setPlanilhaConectada(false);
                              }
                            }}
                            placeholder="Link da planilha do Ensino Médio (Escopo + Prova Paulista)"
                            className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-400 font-mono text-[11px]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleConectarPlanilha(urlPlanilhaEM, true, "em")}
                          disabled={conectandoPlanilha && segmentoEfetivo === "em"}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-900 disabled:bg-slate-400 text-white font-semibold rounded-md text-xs transition-colors whitespace-nowrap"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${
                              conectandoPlanilha && segmentoEfetivo === "em" ? "animate-spin" : ""
                            }`}
                          />
                          <span>
                            {conectandoPlanilha && segmentoEfetivo === "em"
                              ? "Conectando..."
                              : segmentoEfetivo === "em"
                                ? planilhaConectada
                                  ? "Atualizar"
                                  : "Conectar"
                                : "Salvar"}
                          </span>
                        </button>
                      </div>
                      {feedbackSegmentoSecundario.em && segmentoEfetivo !== "em" && (
                        <p className="text-[11px] text-emerald-700 font-medium">
                          {feedbackSegmentoSecundario.em}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Status da planilha ativa + vínculo opcional de Prova Paulista separada para o segmento ativo */}
              {planilhaConectada && (
                <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 space-y-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-slate-700 flex-shrink-0" />
                      <span>
                        Aba <strong className="text-slate-800">{abaUtilizada}</strong>
                        {aulasSemAE.length > 0 ? ` (${aulasSemAE.length} revisão)` : ""}
                      </span>
                    </span>

                    {resumoProvaPaulista && (
                      <>
                        <span className="text-slate-300">|</span>
                        {gruposComPP.length > 0 ? (
                          <span>
                            {resumoProvaPaulista.origem === "colunas_escopo" ? (
                              <>
                                Descritores na aba{" "}
                                <strong className="text-slate-800">{resumoProvaPaulista.abaUtilizada}</strong>{" "}
                                ({gruposComPP.length}{" "}
                                {gruposComPP.length === 1 ? "AE" : "AEs"} · sem aba Prova Paulista nesta planilha)
                              </>
                            ) : (
                              <>
                                Prova Paulista:{" "}
                                <strong className="text-slate-800">{resumoProvaPaulista.abaUtilizada}</strong>{" "}
                                ({resumoProvaPaulista.totalQuestoesProva} questões · {gruposComPP.length}{" "}
                                {gruposComPP.length === 1 ? "AE vinculada" : "AEs vinculadas"})
                              </>
                            )}
                          </span>
                        ) : (
                          <span className="text-slate-500">
                            Prova Paulista ({resumoProvaPaulista.abaUtilizada}): sem matriz para{" "}
                            {anoEscolarAtivo || "este ano"}
                            {bimestreAtivo ? ` · ${bimestreAtivo}` : ""}
                            {resumoProvaPaulista.anosDisponiveis.length > 0
                              ? ` (disponível: ${resumoProvaPaulista.anosDisponiveis.join(", ")} · ${resumoProvaPaulista.bimestresDisponiveis.join(", ")})`
                              : ""}
                          </span>
                        )}
                      </>
                    )}

                    {resumoProvaPaulista?.origem !== "aba_prova_paulista" && (
                      <>
                        <span className="text-slate-300">|</span>
                        <button
                          type="button"
                          onClick={() => setMostrarInputPPExtra((v) => !v)}
                          className="text-indigo-700 hover:text-indigo-900 font-semibold underline underline-offset-2"
                        >
                          {mostrarInputPPExtra
                            ? "Ocultar link da Prova Paulista"
                            : urlProvaPaulistaExtra.trim() && urlProvaPaulistaExtra.trim() !== urlPlanilha.trim()
                              ? "Alterar planilha da Prova Paulista"
                              : "+ Vincular planilha da Prova Paulista"}
                        </button>
                      </>
                    )}
                  </div>

                  {/* Campo opcional para vincular uma planilha separada que contenha as abas Prova Paulista-(Disciplina) */}
                  {mostrarInputPPExtra && (
                    <div className="pt-2 border-t border-slate-100 space-y-1.5">
                      <label className="block text-[10.5px] font-semibold text-slate-600">
                        Link da planilha com abas &ldquo;Prova Paulista-(Disciplina)&rdquo; —{" "}
                        {segmentoEfetivo === "em" ? "Ensino Médio" : "Ensino Fundamental"} (opcional)
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={urlProvaPaulistaExtra}
                          onChange={(e) => setUrlProvaPaulistaExtra(e.target.value)}
                          placeholder="Cole aqui o link da planilha que contém as abas Prova Paulista-..."
                          className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-400 font-mono text-[11px]"
                        />
                        <button
                          type="button"
                          disabled={conectandoPlanilha}
                          onClick={() => {
                            const limpa = urlProvaPaulistaExtra.trim();
                            const chavePPSeg =
                              segmentoEfetivo === "em"
                                ? STORAGE_KEYS.CURRICULO_PP_EM
                                : STORAGE_KEYS.CURRICULO_PP_EF;
                            if (limpa) {
                              localStorage.setItem(chavePPSeg, limpa);
                              localStorage.setItem(STORAGE_KEYS.CURRICULO_ESCOPO, limpa);
                            } else {
                              localStorage.removeItem(chavePPSeg);
                            }
                            window.dispatchEvent(new Event("storage_links_updated"));
                            handleConectarPlanilha(undefined, true, segmentoEfetivo);
                          }}
                          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 disabled:bg-slate-400 text-white rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors"
                        >
                          Vincular Prova Paulista
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Erro */}
            {erroMsg && (
              <p className="text-xs text-rose-700 bg-white p-2.5 rounded-lg border border-rose-200">
                {erroMsg}
              </p>
            )}

            {/* Loading */}
            {conectandoPlanilha && (
              <div className="flex items-center gap-2 text-xs text-slate-600 py-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Carregando Aprendizagens Essenciais e aulas do Escopo...</span>
              </div>
            )}

            {/* Aviso diagnóstico quando Escopo está vazio no Ano/Bimestre */}
            {!conectandoPlanilha && planilhaConectada && gruposAE.length === 0 && aulasSemAE.length === 0 && (
              <div className="flex items-start gap-2.5 text-xs text-slate-700 bg-white p-3 rounded-lg border border-slate-200">
                <AlertCircle className="w-4 h-4 text-slate-500 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold text-slate-800">
                    Nenhum registro encontrado na aba &ldquo;{abaUtilizada}&rdquo; para {anoEscolarAtivo || "o ano selecionado"}
                    {bimestreAtivo ? ` · ${bimestreAtivo}` : ""}.
                  </p>
                  {(anosDisponiveis.length > 0 || bimestresDisponiveis.length > 0) && (
                    <p className="text-[11px] text-slate-500">
                      {anosDisponiveis.length > 0 && (
                        <span>
                          <strong>Anos disponíveis:</strong> {anosDisponiveis.join(", ")}.{" "}
                        </span>
                      )}
                      {bimestresDisponiveis.length > 0 && (
                        <span>
                          <strong>Bimestres disponíveis:</strong> {bimestresDisponiveis.join(", ")}.
                        </span>
                      )}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Mapa Compacto e Clean de Peso da Prova Paulista */}
            {!conectandoPlanilha && planilhaConectada && gruposComPP.length > 0 && resumoProvaPaulista && (
              <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
                      {resumoProvaPaulista.totalQuestoesProva > 0
                        ? `Peso na Prova Paulista (${resumoProvaPaulista.totalQuestoesProva} questões) — clique para inspecionar`
                        : `Matriz Avaliativa (${resumoProvaPaulista.abaUtilizada}) — clique para inspecionar`}
                    </span>

                    {temDescritoresPP && (
                      <div className="flex items-center gap-3 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-rose-500" /> P1 Alta
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-amber-500" /> P2 Média
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-sky-500" /> P3 Complementar
                        </span>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setModalMatrizAberto(true)}
                    aria-haspopup="dialog"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded-md text-[11px] font-semibold transition-colors"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Ver matriz completa</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {gruposComPP.map((g) => {
                    const pp = g.provaPaulista!;
                    const qtdDesc =
                      pp.prioridade1.length + pp.prioridade2.length + pp.prioridade3.length;
                    const temQuestoes = pp.totalQuestoesProva > 0;
                    return (
                      <button
                        key={`mapa-${g.id}`}
                        type="button"
                        onClick={() => abrirModalGrupo(g)}
                        title={`Abrir detalhes de ${g.aprendizagemEssencial}`}
                        className="text-left px-2.5 py-2 rounded-md bg-slate-50/70 hover:bg-slate-100 border border-slate-200/80 transition-colors space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-slate-800">
                            {g.codigoAE || g.id}
                          </span>
                          <span className="font-medium text-slate-600">
                            {temQuestoes
                              ? `${pp.questoes} ${pp.questoes === 1 ? "questão" : "questões"} (${pp.percentualProva}%)`
                              : qtdDesc > 0
                                ? `${qtdDesc} ${qtdDesc === 1 ? "descritor" : "descritores"}`
                                : `${pp.conteudosAvaliados.length} ${pp.conteudosAvaliados.length === 1 ? "tópico" : "tópicos"}`}
                          </span>
                        </div>
                        {temQuestoes ? (
                          <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-slate-700 rounded-full transition-all"
                              style={{ width: `${Math.min(100, Math.max(4, pp.percentualProva))}%` }}
                            />
                          </div>
                        ) : (
                          <p className="text-[10.5px] text-slate-500 truncate">
                            {g.aulasCount} {g.aulasCount === 1 ? "aula" : "aulas"} ·{" "}
                            {pp.conteudosAvaliados.length}{" "}
                            {pp.conteudosAvaliados.length === 1 ? "conteúdo avaliado" : "conteúdos avaliados"}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Itens da matriz da Prova Paulista sem correspondência direta no Escopo */}
                {itensNaoVinculadosPP.length > 0 && (
                  <div className="pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setNaoVinculadosAbertos(!naoVinculadosAbertos)}
                      className="w-full flex items-center justify-between text-[11px] text-amber-700 hover:text-amber-900 font-medium"
                    >
                      <span>
                        {itensNaoVinculadosPP.length}{" "}
                        {itensNaoVinculadosPP.length === 1
                          ? "item da matriz da Prova Paulista sem correspondência direta nesta aba de Escopo"
                          : "itens da matriz da Prova Paulista sem correspondência direta nesta aba de Escopo"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        {naoVinculadosAbertos ? "Ocultar" : "Ver"}
                        {naoVinculadosAbertos ? (
                          <ChevronUp className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        )}
                      </span>
                    </button>

                    {naoVinculadosAbertos && (
                      <ul className="mt-2 space-y-1.5">
                        {itensNaoVinculadosPP.map((item, idx) => (
                          <li
                            key={`pp-orfao-${item.codigoAE}-${idx}`}
                            className="p-2 bg-amber-50/60 border border-amber-200/70 rounded-md text-[11px] text-slate-700 space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <strong className="text-slate-900">
                                {item.tituloAEOriginal || item.codigoAE}
                              </strong>
                              <span className="text-slate-600 shrink-0">
                                {item.questoes} {item.questoes === 1 ? "questão" : "questões"} ({item.percentualProva}%)
                              </span>
                            </div>
                            {item.conteudosAvaliados.length > 0 && (
                              <p className="text-slate-600">
                                Conteúdos avaliados: {item.conteudosAvaliados.join("; ")}
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Barra de Seleção, Busca e Filtros */}
            {planilhaConectada ? (
              gruposAE.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-slate-600 font-medium">
                        {temProvaPaulista
                          ? "Marque as AEs para o Guia ou clique no card para abrir aulas e descritores"
                          : "Marque as AEs para o Guia ou clique no card para ver aulas, objetivos e habilidades"}
                      </span>
                      <span className="px-2 py-0.5 bg-white border border-slate-200 text-slate-700 rounded text-[11px] font-medium">
                        {selecionadasAE.size} de {gruposAE.length} selecionadas
                        {aulasUnicasSelecionadas > 0
                          ? ` · ${aulasUnicasSelecionadas} ${aulasUnicasSelecionadas === 1 ? "aula" : "aulas"}`
                          : ""}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleSelectAll}
                        className="px-2.5 py-1 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-md text-[11px] font-semibold transition-colors"
                      >
                        Marcar Todas
                      </button>
                      <button
                        type="button"
                        onClick={handleClearAll}
                        className="px-2.5 py-1 bg-white border border-slate-200 hover:bg-slate-100 text-slate-500 rounded-md text-[11px] font-semibold transition-colors"
                      >
                        Desmarcar
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    {gruposAE.length > 2 && (
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={filtroBusca}
                          onChange={(e) => setFiltroBusca(e.target.value)}
                          placeholder={
                            temProvaPaulista
                              ? "Filtrar por AE, descritor (ex: D24), habilidade, aula ou conteúdo..."
                              : "Filtrar por AE, habilidade, aula ou conteúdo..."
                          }
                          className="w-full pl-8 pr-8 py-1.5 bg-white border border-slate-200 rounded-md text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-slate-400"
                        />
                        {filtroBusca && (
                          <button
                            type="button"
                            onClick={() => setFiltroBusca("")}
                            aria-label="Limpar filtro"
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}

                    {temProvaPaulista && gruposComPP.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setFiltroPP("todas")}
                          className={`px-2.5 py-1 rounded-md border font-medium transition-colors ${
                            filtroPP === "todas"
                              ? "bg-slate-800 text-white border-slate-800"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          Todas ({gruposAE.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setFiltroPP("avaliadas_pp")}
                          className={`px-2.5 py-1 rounded-md border font-medium transition-colors ${
                            filtroPP === "avaliadas_pp"
                              ? "bg-slate-800 text-white border-slate-800"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          Prova Paulista ({gruposComPP.length})
                        </button>
                        {gruposComP1.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setFiltroPP("prioridade_1")}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-medium transition-colors ${
                              filtroPP === "prioridade_1"
                                ? "bg-slate-800 text-white border-slate-800"
                                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                filtroPP === "prioridade_1" ? "bg-rose-400" : "bg-rose-500"
                              }`}
                            />
                            <span>Prioridade 1 ({gruposComP1.length})</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )
            ) : (
              !conectandoPlanilha && !erroMsg && (
                <p className="text-xs text-slate-500 italic py-1">
                  Cole o link da planilha acima e clique em <strong>Conectar Planilha</strong> para carregar as Aprendizagens Essenciais do Escopo.
                </p>
              )
            )}

            {/* Lista Compacta de Cards (clique abre o Card Modal Unificado) */}
            {!conectandoPlanilha && gruposAE.length > 0 && (
              <div className="space-y-2">
                {gruposFiltrados.length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-4 text-center bg-white rounded-lg border border-slate-200">
                    Nenhuma Aprendizagem Essencial corresponde aos filtros ativos.
                  </p>
                ) : (
                  gruposFiltrados.map((g) => {
                    const isChecked = selecionadasAE.has(g.id);
                    const pp = g.provaPaulista;
                    const todosDescritores = pp
                      ? [...pp.prioridade1, ...pp.prioridade2, ...pp.prioridade3]
                      : [];

                    return (
                      <div
                        key={g.id}
                        className={`flex items-start gap-3 p-3.5 rounded-lg border transition-colors ${
                          isChecked
                            ? "bg-white border-slate-400 shadow-2xs"
                            : "bg-white border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleAE(g)}
                          aria-label={isChecked ? "Desmarcar aprendizagem" : "Marcar aprendizagem"}
                          aria-pressed={isChecked}
                          className="mt-0.5 text-slate-800 flex-shrink-0"
                        >
                          {isChecked ? (
                            <CheckSquare className="w-4 h-4 text-indigo-600" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-300 hover:text-slate-500" />
                          )}
                        </button>

                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => abrirModalGrupo(g)}
                              aria-haspopup="dialog"
                              className="text-left text-xs sm:text-[13px] font-semibold text-slate-900 leading-snug hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 rounded flex-1"
                            >
                              {g.aprendizagemEssencial}
                            </button>

                            <button
                              type="button"
                              onClick={() => abrirModalGrupo(g)}
                              aria-haspopup="dialog"
                              className="inline-flex items-center gap-1 self-start shrink-0 px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-md text-[11px] font-semibold transition-colors"
                            >
                              <span>Abrir detalhes</span>
                              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                            </button>
                          </div>

                          {/* Métricas + Chips de descritores clicáveis (já abrem o modal filtrado naquele descritor!) */}
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                            <span className="font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                              {g.aulasCount} {g.aulasCount === 1 ? "aula" : "aulas"}
                            </span>

                            {pp ? (
                              <span className="font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                                {pp.totalQuestoesProva > 0
                                  ? `Prova Paulista: ${pp.questoes} ${pp.questoes === 1 ? "questão" : "questões"} (${pp.percentualProva}%)`
                                  : `Prova Paulista / SARESP: ${pp.conteudosAvaliados.length} ${pp.conteudosAvaliados.length === 1 ? "tópico" : "tópicos"}`}
                              </span>
                            ) : gruposComPP.length > 0 ? (
                              <span className="text-slate-400 px-1">
                                {resumoProvaPaulista?.origem === "colunas_escopo"
                                  ? "Sem descritor na coluna"
                                  : "Fora da Prova Paulista"}
                              </span>
                            ) : null}

                            {todosDescritores.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1">
                                {todosDescritores.map((desc, idxDesc) => (
                                  <button
                                    key={`${g.id}-chip-${idxDesc}`}
                                    type="button"
                                    onClick={() => abrirModalGrupo(g, desc)}
                                    title={`${ROTULO_PRIORIDADE[desc.prioridade]} — ${desc.textoOriginal} (clique para ver as aulas deste descritor)`}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 hover:border-slate-400 text-[10px] font-medium text-slate-700 transition-colors"
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full ${COR_PONTO_PRIORIDADE[desc.prioridade]}`}
                                    />
                                    <span>P{desc.prioridade}</span>
                                    {desc.codigo && (
                                      <span className="font-mono font-semibold text-slate-900">
                                        {desc.codigo}
                                      </span>
                                    )}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Habilidades e Objetos resumidos */}
                          <div className="space-y-0.5 text-[11px] text-slate-500">
                            {g.habilidades.length > 0 && (
                              <p className="truncate">
                                <span className="font-medium text-slate-600">Habilidades: </span>
                                <span className="font-mono text-[10.5px]">{g.habilidades.join(" · ")}</span>
                              </p>
                            )}
                            {g.conteudos.length > 0 && (
                              <p className="line-clamp-1">
                                <span className="font-medium text-slate-600">Objetos: </span>
                                {g.conteudos.slice(0, 4).join("; ")}
                                {g.conteudos.length > 4 ? "..." : ""}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Bloco Recolhível: Aulas de Revisão / Sem AE vinculada */}
            {!conectandoPlanilha && planilhaConectada && aulasSemAE.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() => setRevisoesAbertas(!revisoesAbertas)}
                  className="w-full px-3.5 py-2.5 hover:bg-slate-50 flex items-center justify-between text-left transition-colors"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <ListChecks className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      Aulas de revisão / sem AE vinculada ({aulasSemAE.length}{" "}
                      {aulasSemAE.length === 1 ? "aula" : "aulas"})
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500 flex items-center gap-1">
                    {revisoesAbertas ? "Ocultar" : "Consultar"}
                    {revisoesAbertas ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </span>
                </button>

                {revisoesAbertas && (
                  <div className="p-3.5 space-y-2 border-t border-slate-100 bg-slate-50/50">
                    <p className="text-[11px] text-slate-500">
                      Estas aulas constam na aba <strong>{abaUtilizada}</strong> sem código de AE preenchido (revisões ou quizzes) e não são inseridas automaticamente no campo de AEs.
                    </p>
                    <ol className="space-y-2">
                      {aulasSemAE.map((aula) => {
                        const habs = extrairListaHabilidades(aula.habilidades);
                        return (
                          <li
                            key={aula.id}
                            className="p-2.5 bg-white border border-slate-200/80 rounded-md text-xs space-y-1"
                          >
                            <div className="font-semibold text-slate-800">
                              <span className="text-slate-600">Aula {aula.aula}</span>
                              {aula.tituloAula ? ` — ${aula.tituloAula}` : ""}
                            </div>
                            {aula.conteudo && (
                              <p className="text-[11px] text-slate-600">
                                <span className="font-medium text-slate-700">Conteúdo: </span>
                                {aula.conteudo}
                              </p>
                            )}
                            {aula.objetivos && (
                              <p className="text-[11px] text-slate-600">
                                <span className="font-medium text-slate-700">Objetivos: </span>
                                {aula.objetivos}
                              </p>
                            )}
                            {habs.length > 0 && (
                              <p className="text-[10.5px] font-mono text-slate-500">
                                {habs.join(" · ")}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Caixa de Texto que migra para o DOCX */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide">
            Unidades Temáticas e Objetos de Conhecimento
          </label>

          {/* Opções opcionais de enriquecimento do texto gerado */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-600">
            <span className="font-semibold text-slate-400">Incluir ao marcar:</span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none hover:text-slate-900">
              <input
                type="checkbox"
                checked={Boolean(opcoesFormatacao.incluirConteudos)}
                onChange={() => handleToggleOpcaoFormatacao("incluirConteudos")}
                className="rounded border-slate-300 text-slate-800 focus:ring-slate-500"
              />
              <span>Objetos de conhecimento</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none hover:text-slate-900">
              <input
                type="checkbox"
                checked={Boolean(opcoesFormatacao.incluirHabilidades)}
                onChange={() => handleToggleOpcaoFormatacao("incluirHabilidades")}
                className="rounded border-slate-300 text-slate-800 focus:ring-slate-500"
              />
              <span>Habilidades</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none hover:text-slate-900">
              <input
                type="checkbox"
                checked={Boolean(opcoesFormatacao.incluirAulasCount)}
                onChange={() => handleToggleOpcaoFormatacao("incluirAulasCount")}
                className="rounded border-slate-300 text-slate-800 focus:ring-slate-500"
              />
              <span>Qtd. de aulas</span>
            </label>
            {temDescritoresPP && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none hover:text-slate-900">
                <input
                  type="checkbox"
                  checked={Boolean(opcoesFormatacao.incluirDescritoresProvaPaulista)}
                  onChange={() => handleToggleOpcaoFormatacao("incluirDescritoresProvaPaulista")}
                  className="rounded border-slate-300 text-slate-800 focus:ring-slate-500"
                />
                <span>Descritores Prova Paulista</span>
              </label>
            )}
            {gruposComPP.length > 0 && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none hover:text-slate-900">
                <input
                  type="checkbox"
                  checked={Boolean(opcoesFormatacao.incluirConteudosProvaPaulista)}
                  onChange={() => handleToggleOpcaoFormatacao("incluirConteudosProvaPaulista")}
                  className="rounded border-slate-300 text-slate-800 focus:ring-slate-500"
                />
                <span>Peso/Conteúdos Prova Paulista</span>
              </label>
            )}
          </div>
        </div>

        <textarea
          rows={9}
          value={data.objetosConhecimento}
          onChange={(e) => onChange("objetosConhecimento", e.target.value)}
          placeholder="Selecione as Aprendizagens Essenciais acima para preencher automaticamente ou digite aqui..."
          className="w-full px-4 py-3 bg-slate-50/70 border border-slate-200 rounded-lg text-slate-800 focus:bg-white focus:ring-2 focus:ring-slate-300 focus:outline-none transition-all text-sm leading-relaxed"
        />
        <p className="text-[11px] text-slate-400">
          Dica: Os itens marcados acima preenchem este campo com {descricaoCamposIncluidos}. Você pode editar livremente.
        </p>
      </div>

      {/* Card Modal Unificado: Prova Paulista + Descritores/Conteúdos Avaliados (esquerda) e Aulas do Escopo ligadas (direita) */}
      {grupoDetalhes && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) fecharModalGrupo();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="aprendizagem-modal-title"
            className="bg-white rounded-xl w-full max-w-[min(95vw,78rem)] shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]"
          >
            {/* Cabeçalho do Modal com Navegação, Pareamento de Abas e Distribuição de Indicadores */}
            <header className="px-5 py-4 bg-white border-b border-slate-200 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-500">
                    {retornarParaMatriz && (
                      <button
                        type="button"
                        onClick={voltarParaMatrizCompleta}
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded font-semibold transition-colors"
                      >
                        <ChevronLeft className="w-3 h-3" />
                        <span>Matriz completa</span>
                      </button>
                    )}

                    <span className="inline-flex items-center gap-1.5 flex-wrap">
                      {abaUtilizada && <span className="font-semibold text-slate-700">{abaUtilizada}</span>}
                      {grupoDetalhes.provaPaulista && resumoProvaPaulista && (
                        <>
                          <ArrowLeftRight className="w-3 h-3 text-slate-400" />
                          <span
                            className="font-semibold text-slate-700"
                            title={
                              resumoProvaPaulista.pareamentoPorPrefixoTruncado
                                ? "Aba vinculada automaticamente (nome truncado no limite de 31 caracteres da planilha)"
                                : undefined
                            }
                          >
                            {resumoProvaPaulista.abaUtilizada}
                          </span>
                        </>
                      )}
                      <span>
                        · {data.componenteCurricular || "Componente curricular"}
                        {anoEscolarAtivo ? ` · ${anoEscolarAtivo}` : ""}
                        {bimestreAtivo ? ` · ${bimestreAtivo}` : ""}
                      </span>
                    </span>
                  </div>

                  <h2 id="aprendizagem-modal-title" className="text-base font-bold leading-snug text-slate-900">
                    {grupoDetalhes.aprendizagemEssencial}
                  </h2>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {gruposAE.length > 1 && indiceGrupoDetalhes >= 0 && (
                    <div className="hidden sm:inline-flex items-center bg-slate-50 border border-slate-200 rounded-md overflow-hidden">
                      <button
                        type="button"
                        onClick={() => navegarGrupoModal(-1)}
                        title="Aprendizagem anterior (seta esquerda)"
                        aria-label="Aprendizagem anterior"
                        className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="px-2 text-[11px] font-semibold text-slate-600 tabular-nums border-x border-slate-200">
                        {indiceGrupoDetalhes + 1} / {gruposAE.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => navegarGrupoModal(1)}
                        title="Próxima aprendizagem (seta direita)"
                        aria-label="Próxima aprendizagem"
                        className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={fecharModalGrupo}
                    aria-label="Fechar detalhes"
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Grade Estruturada de Métricas (Escopo × Prova Paulista) */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-0.5">
                {/* Bloco 1: Cobertura no Escopo */}
                <div className="px-3 py-2 bg-slate-50/80 border border-slate-200/80 rounded-lg space-y-0.5">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    Escopo Curricular
                  </p>
                  <p className="text-xs font-bold text-slate-900">
                    {grupoDetalhes.aulas.length}{" "}
                    {grupoDetalhes.aulas.length === 1 ? "aula prevista" : "aulas previstas"}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {formatarFaixaAulas(grupoDetalhes.aulas)}
                    {totalAulasBimestre > 0
                      ? ` · ${Math.round((grupoDetalhes.aulas.length / totalAulasBimestre) * 100)}% do bimestre`
                      : ""}
                  </p>
                </div>

                {/* Bloco 2: Peso na Prova Paulista */}
                <div className="px-3 py-2 bg-slate-50/80 border border-slate-200/80 rounded-lg space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    Prova Paulista
                  </p>
                  {grupoDetalhes.provaPaulista ? (
                    grupoDetalhes.provaPaulista.totalQuestoesProva > 0 ? (
                      <>
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-xs font-bold text-slate-900">
                            {grupoDetalhes.provaPaulista.questoes} de{" "}
                            {grupoDetalhes.provaPaulista.totalQuestoesProva}{" "}
                            {grupoDetalhes.provaPaulista.questoes === 1 ? "questão" : "questões"}
                          </p>
                          <span className="text-xs font-bold text-indigo-700">
                            {grupoDetalhes.provaPaulista.percentualProva}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-slate-700 rounded-full transition-all"
                            style={{
                              width: `${Math.min(100, Math.max(6, grupoDetalhes.provaPaulista.percentualProva))}%`,
                            }}
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        <p className="text-xs font-bold text-slate-900">
                          Matriz vinculada por aula
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {grupoDetalhes.provaPaulista.conteudosAvaliados.length}{" "}
                          {grupoDetalhes.provaPaulista.conteudosAvaliados.length === 1
                            ? "conteúdo avaliado"
                            : "conteúdos avaliados"}{" "}
                          na aba {resumoProvaPaulista?.abaUtilizada || abaUtilizada}
                        </p>
                      </>
                    )
                  ) : temProvaPaulista ? (
                    resumoProvaPaulista?.origem === "colunas_escopo" ? (
                      <>
                        <p className="text-xs font-semibold text-slate-600">
                          Sem descritor nesta AE
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Planilha ativa sem aba Prova Paulista
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-xs font-semibold text-slate-600">
                          Não avaliada nesta prova
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Sem questões atribuídas na matriz ativa
                        </p>
                      </>
                    )
                  ) : temAbaProvaPaulista && resumoProvaPaulista ? (
                    <>
                      <p className="text-xs font-semibold text-slate-600">
                        Sem matriz neste período
                      </p>
                      <p className="text-[11px] text-slate-500 truncate" title={`Disponível: ${resumoProvaPaulista.anosDisponiveis.join(", ")} · ${resumoProvaPaulista.bimestresDisponiveis.join(", ")}`}>
                        Aba cobre: {resumoProvaPaulista.anosDisponiveis.join(", ")}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-xs font-semibold text-slate-600">
                        Somente Escopo
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Disciplina sem aba de Prova Paulista
                      </p>
                    </>
                  )}
                </div>

                {/* Bloco 3: Foco Avaliativo (Descritores ou Conteúdos Avaliados) */}
                <div className="px-3 py-2 bg-slate-50/80 border border-slate-200/80 rounded-lg space-y-0.5">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    {descritoresModal.length > 0
                      ? ehMatrizEnemProvao
                        ? "Habilidades ENEM / Provão"
                        : "Descritores SAEB"
                      : "Foco Avaliativo"}
                  </p>
                  {grupoDetalhes.provaPaulista ? (
                    descritoresModal.length > 0 ? (
                      <>
                        <p className="text-xs font-bold text-slate-900">
                          {descritoresModal.length}{" "}
                          {ehMatrizEnemProvao
                            ? descritoresModal.length === 1
                              ? "habilidade vinculada"
                              : "habilidades vinculadas"
                            : descritoresModal.length === 1
                              ? "descritor vinculado"
                              : "descritores vinculados"}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                          {grupoDetalhes.provaPaulista.prioridade1.length > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                              P1: {grupoDetalhes.provaPaulista.prioridade1.length}
                            </span>
                          )}
                          {grupoDetalhes.provaPaulista.prioridade2.length > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              P2: {grupoDetalhes.provaPaulista.prioridade2.length}
                            </span>
                          )}
                          {grupoDetalhes.provaPaulista.prioridade3.length > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                              P3: {grupoDetalhes.provaPaulista.prioridade3.length}
                            </span>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        <p className="text-xs font-bold text-slate-900">
                          {grupoDetalhes.provaPaulista.conteudosAvaliados.length}{" "}
                          {grupoDetalhes.provaPaulista.conteudosAvaliados.length === 1
                            ? "conteúdo avaliado"
                            : "conteúdos avaliados"}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Matriz direta por tópicos (sem P1–P3)
                        </p>
                      </>
                    )
                  ) : (
                    <>
                      <p className="text-xs font-bold text-slate-900">
                        {grupoDetalhes.conteudos.length}{" "}
                        {grupoDetalhes.conteudos.length === 1 ? "objeto" : "objetos"}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Mapeados no Escopo Curricular
                      </p>
                    </>
                  )}
                </div>

                {/* Bloco 4: Habilidades & Ações Rápidas */}
                <div className="px-3 py-2 bg-slate-50/80 border border-slate-200/80 rounded-lg flex flex-col justify-between gap-1">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                      Cobertura BNCC
                    </p>
                    <p className="text-xs font-bold text-slate-900">
                      {grupoDetalhes.habilidades.length}{" "}
                      {grupoDetalhes.habilidades.length === 1 ? "habilidade" : "habilidades"} ·{" "}
                      {grupoDetalhes.conteudos.length}{" "}
                      {grupoDetalhes.conteudos.length === 1 ? "objeto" : "objetos"}
                    </p>
                  </div>
                  {grupoDetalhes.provaPaulista && (
                    <button
                      type="button"
                      onClick={handleCopiarResumoPP}
                      className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded text-[11px] font-semibold transition-colors w-full"
                    >
                      {copiadoResumo ? (
                        <>
                          <Check className="w-3 h-3 text-slate-800" />
                          <span>Resumo copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 text-slate-500" />
                          <span>Copiar resumo da Prova Paulista</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </header>

            {/* Corpo do Modal: 2 Colunas Integradas (Prova Paulista à esquerda + Aulas do Escopo à direita) */}
            <div className="flex-1 overflow-y-auto bg-slate-50/60 p-5">
              {/* Aviso diagnóstico limpo quando a aba Prova Paulista existe, mas não tem matriz para este Ano/Bimestre */}
              {!grupoDetalhes.provaPaulista && temAbaProvaPaulista && !temProvaPaulista && resumoProvaPaulista && (
                <div className="mb-4 flex items-start gap-2.5 p-3 bg-white border border-slate-200 rounded-lg text-xs text-slate-600">
                  <AlertCircle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <p>
                    A aba <strong className="text-slate-800">{resumoProvaPaulista.abaUtilizada}</strong> foi identificada na planilha, mas não possui matriz cadastrada para{" "}
                    <strong className="text-slate-800">
                      {anoEscolarAtivo || "este ano"}
                      {bimestreAtivo ? ` · ${bimestreAtivo}` : ""}
                    </strong>
                    {resumoProvaPaulista.anosDisponiveis.length > 0
                      ? ` (disponível na aba: ${resumoProvaPaulista.anosDisponiveis.join(", ")} · ${resumoProvaPaulista.bimestresDisponiveis.join(", ")}).`
                      : "."}
                  </p>
                </div>
              )}

              <div
                className={
                  grupoDetalhes.provaPaulista
                    ? "grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
                    : "space-y-5"
                }
              >
                {/* Coluna Esquerda: Matriz da Prova Paulista (Descritores P1/P2/P3 + Conteúdos Avaliados interativos) */}
                {grupoDetalhes.provaPaulista && (
                  <aside className="lg:col-span-5 space-y-4">
                    {/* Bloco de Descritores (renderizado no topo quando a disciplina possui P1/P2/P3) */}
                    {descritoresModal.length > 0 && (
                      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                          <div>
                            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                              {ehMatrizEnemProvao
                                ? `Habilidades Prioritárias ENEM / Provão (${descritoresModal.length})`
                                : `Descritores da Prova Paulista (${descritoresModal.length})`}
                            </h3>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {ehMatrizEnemProvao
                                ? "Clique em uma habilidade para filtrar as aulas do Escopo ao lado"
                                : "Clique em um descritor para filtrar as aulas do Escopo ao lado"}
                            </p>
                          </div>
                          {descritorModalSelecionado && (
                            <button
                              type="button"
                              onClick={() => {
                                setDescritorModalSelecionado(null);
                                setSomenteVinculoDiretoModal(false);
                              }}
                              className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 underline underline-offset-2 shrink-0"
                            >
                              Ver todos
                            </button>
                          )}
                        </div>

                        <div className="space-y-3">
                          {(
                            [
                              { nivel: 1 as const, lista: grupoDetalhes.provaPaulista.prioridade1 },
                              { nivel: 2 as const, lista: grupoDetalhes.provaPaulista.prioridade2 },
                              { nivel: 3 as const, lista: grupoDetalhes.provaPaulista.prioridade3 },
                            ]
                          )
                            .filter((sec) => sec.lista.length > 0)
                            .map((sec) => (
                              <div key={`grupo-p-${sec.nivel}`} className="space-y-1.5">
                                <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                                  <span
                                    className={`w-2 h-2 rounded-full ${COR_PONTO_PRIORIDADE[sec.nivel]}`}
                                  />
                                  <span>{ROTULO_PRIORIDADE[sec.nivel]}</span>
                                  <span className="text-slate-400 font-medium">
                                    ({sec.lista.length})
                                  </span>
                                </div>

                                <ul className="space-y-1.5">
                                  {sec.lista.map((desc, idx) => {
                                    const chave = chaveDescritor(desc);
                                    const ativo = descritorModalSelecionado === chave;
                                    const qtdAulasDiretas = grupoDetalhes.aulas.filter((a) =>
                                      a.descritoresProvaPaulista?.some(
                                        (v) =>
                                          chaveDescritor(v.descritor) === chave &&
                                          v.tipoVinculo === "direto"
                                      )
                                    ).length;

                                    return (
                                      <li key={`${chave}-${idx}`}>
                                        <button
                                          type="button"
                                          onClick={() => alternarDescritorModal(chave)}
                                          aria-pressed={ativo}
                                          className={`w-full text-left p-3 rounded-lg border transition-all space-y-1.5 ${
                                            ativo
                                              ? "bg-slate-100 border-slate-500 ring-1 ring-slate-300"
                                              : "bg-slate-50/50 border-slate-200 hover:bg-slate-50 hover:border-slate-300"
                                          }`}
                                        >
                                          <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-1.5">
                                              {desc.codigo ? (
                                                <span className="font-mono text-[11px] font-bold text-slate-900 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                                                  {desc.nivel ? `${desc.nivel} · ` : ""}
                                                  {desc.codigo}
                                                </span>
                                              ) : (
                                                <span className="text-[11px] font-semibold text-slate-700">
                                                  P{desc.prioridade}
                                                </span>
                                              )}
                                            </div>
                                            <span
                                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                                qtdAulasDiretas > 0
                                                  ? "bg-white border border-slate-200 text-slate-700"
                                                  : "text-slate-400"
                                              }`}
                                            >
                                              {qtdAulasDiretas > 0
                                                ? `${qtdAulasDiretas} ${qtdAulasDiretas === 1 ? "aula direta" : "aulas diretas"}`
                                                : "Toda a AE"}
                                            </span>
                                          </div>

                                          <p className="text-xs text-slate-700 leading-relaxed">
                                            {desc.descricao}
                                          </p>
                                        </button>
                                      </li>
                                    );
                                  })}
                                </ul>
                              </div>
                            ))}
                        </div>
                      </div>
                    )}

                    {/* Conteúdos Avaliados na Prova Paulista (interativo em todas as disciplinas; promovido ao topo quando não há P1–P3) */}
                    {grupoDetalhes.provaPaulista.conteudosAvaliados.length > 0 && (
                      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                          <div>
                            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                              Conteúdos Avaliados na Prova Paulista (
                              {grupoDetalhes.provaPaulista.conteudosAvaliados.length})
                            </h3>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Clique em um tópico para destacar as aulas do Escopo relacionadas
                            </p>
                          </div>
                          {conteudoPPModalSelecionado && (
                            <button
                              type="button"
                              onClick={() => setConteudoPPModalSelecionado(null)}
                              className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 underline underline-offset-2 shrink-0"
                            >
                              Ver todos
                            </button>
                          )}
                        </div>

                        <ul className="space-y-1.5">
                          {grupoDetalhes.provaPaulista.conteudosAvaliados.map((item, idx) => {
                            const ativo = conteudoPPModalSelecionado === item;
                            const qtdAulasRelacionadas = grupoDetalhes.aulas.filter((a) =>
                              a.conteudosAvaliadosVinculados?.includes(item)
                            ).length;

                            return (
                              <li key={idx}>
                                <button
                                  type="button"
                                  onClick={() => alternarConteudoPPModal(item)}
                                  aria-pressed={ativo}
                                  className={`w-full text-left p-2.5 rounded-lg border transition-all flex items-start justify-between gap-2.5 ${
                                    ativo
                                      ? "bg-slate-100 border-slate-500 ring-1 ring-slate-300"
                                      : "bg-slate-50/50 border-slate-200/80 hover:bg-slate-50 hover:border-slate-300"
                                  }`}
                                >
                                  <span className="flex items-start gap-2 text-xs text-slate-700 leading-relaxed min-w-0">
                                    <span
                                      className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                                        ativo ? "bg-indigo-600" : "bg-slate-400"
                                      }`}
                                    />
                                    <span>{item}</span>
                                  </span>

                                  <span
                                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 whitespace-nowrap ${
                                      qtdAulasRelacionadas > 0
                                        ? "bg-white border border-slate-200 text-slate-700"
                                        : "text-slate-400"
                                    }`}
                                  >
                                    {qtdAulasRelacionadas > 0
                                      ? `${qtdAulasRelacionadas} ${qtdAulasRelacionadas === 1 ? "aula" : "aulas"}`
                                      : "Toda a AE"}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>

                        {descritoresModal.length === 0 && (
                          <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100 leading-relaxed">
                            Esta disciplina organiza a matriz da Prova Paulista diretamente pelos conteúdos avaliados acima (sem códigos SAEB P1–P3).
                          </p>
                        )}
                      </div>
                    )}
                  </aside>
                )}

                {/* Coluna Direita: Aulas do Escopo (com separação clara entre Escopo Curricular e Vínculo com a Prova Paulista) */}
                <div className={grupoDetalhes.provaPaulista ? "lg:col-span-7 space-y-4" : "space-y-4"}>
                  <section className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                        Aulas do Escopo ({aulasModalVisiveis.length}
                        {descritorModalSelecionado || conteudoPPModalSelecionado
                          ? ` de ${grupoDetalhes.aulas.length}`
                          : ""}
                        )
                      </h3>

                      <div className="flex flex-wrap items-center gap-2">
                        {/* Toggle Vínculo Direto vs. Todas quando o descritor tem ambos os tipos */}
                        {descritorModalAtivo &&
                          contagemVinculosDescritorAtivo.diretas > 0 &&
                          contagemVinculosDescritorAtivo.herdadas > 0 && (
                            <div className="inline-flex items-center bg-white border border-slate-200 rounded-md p-0.5 text-[10.5px]">
                              <button
                                type="button"
                                onClick={() => setSomenteVinculoDiretoModal(false)}
                                className={`px-2 py-0.5 rounded font-medium transition-colors ${
                                  !somenteVinculoDiretoModal
                                    ? "bg-slate-800 text-white"
                                    : "text-slate-600 hover:text-slate-900"
                                }`}
                              >
                                Todas ({contagemVinculosDescritorAtivo.total})
                              </button>
                              <button
                                type="button"
                                onClick={() => setSomenteVinculoDiretoModal(true)}
                                className={`px-2 py-0.5 rounded font-medium transition-colors ${
                                  somenteVinculoDiretoModal
                                    ? "bg-slate-800 text-white"
                                    : "text-slate-600 hover:text-slate-900"
                                }`}
                              >
                                Vínculo direto ({contagemVinculosDescritorAtivo.diretas})
                              </button>
                            </div>
                          )}

                        {descritorModalAtivo && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-200/80 text-slate-800 rounded-md text-[11px] font-medium">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${COR_PONTO_PRIORIDADE[descritorModalAtivo.prioridade]}`}
                            />
                            <span>
                              Filtrando por P{descritorModalAtivo.prioridade}
                              {descritorModalAtivo.codigo ? ` · ${descritorModalAtivo.codigo}` : ""}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setDescritorModalSelecionado(null);
                                setSomenteVinculoDiretoModal(false);
                              }}
                              aria-label="Limpar filtro de descritor"
                              className="text-slate-600 hover:text-slate-900 ml-0.5"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        )}

                        {conteudoPPModalSelecionado && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-200/80 text-slate-800 rounded-md text-[11px] font-medium max-w-xs">
                            <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 shrink-0" />
                            <span className="truncate" title={conteudoPPModalSelecionado}>
                              {conteudoPPAtivoTemVinculoDireto
                                ? `Tópico: ${conteudoPPModalSelecionado}`
                                : `Toda a AE: ${conteudoPPModalSelecionado}`}
                            </span>
                            <button
                              type="button"
                              onClick={() => setConteudoPPModalSelecionado(null)}
                              aria-label="Limpar filtro de conteúdo avaliado"
                              className="text-slate-600 hover:text-slate-900 ml-0.5 shrink-0"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        )}
                      </div>
                    </div>

                    {aulasModalVisiveis.length > 0 ? (
                      <ol className="space-y-3">
                        {aulasModalVisiveis.map((aula, index) => {
                          const vinculos = aula.descritoresProvaPaulista || [];
                          const temDiretos = vinculos.some((v) => v.tipoVinculo === "direto");
                          const vinculoAtivo = descritorModalSelecionado
                            ? vinculos.find(
                                (v) => chaveDescritor(v.descritor) === descritorModalSelecionado
                              )
                            : undefined;
                          const conteudosPP = aula.conteudosAvaliadosVinculados || [];
                          const temBlocoPP = vinculos.length > 0 || conteudosPP.length > 0;

                          return (
                            <li
                              key={`${aula.numero}-${index}`}
                              className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                            >
                              {/* Cabeçalho + Dados do Escopo da Aula */}
                              <div className="p-3.5 space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-bold text-slate-800 text-[11px] bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                                      Aula {aula.numero}
                                    </span>
                                    {aula.titulo && (
                                      <span className="font-semibold text-slate-900 text-sm">
                                        {aula.titulo}
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {vinculoAtivo && (
                                      <span
                                        className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                                          vinculoAtivo.tipoVinculo === "direto"
                                            ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                                            : "bg-slate-50 text-slate-500 border-slate-200"
                                        }`}
                                      >
                                        {vinculoAtivo.tipoVinculo === "direto"
                                          ? "Vínculo direto"
                                          : "Herdado da AE"}
                                      </span>
                                    )}
                                    {aula.compartilhadaCom && aula.compartilhadaCom.length > 0 && (
                                      <span className="text-[10.5px] text-slate-500 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded">
                                        Também em {aula.compartilhadaCom.join(", ")}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {aula.conteudo && (
                                  <p className="text-xs text-slate-700 leading-relaxed">
                                    <span className="font-semibold text-slate-800">Conteúdo: </span>
                                    {aula.conteudo}
                                  </p>
                                )}

                                {aula.objetivos && (
                                  <p className="text-xs text-slate-600 leading-relaxed">
                                    <span className="font-semibold text-slate-700">Objetivos: </span>
                                    {aula.objetivos}
                                  </p>
                                )}

                                {aula.habilidades && aula.habilidades.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                    <span className="text-[11px] font-medium text-slate-500">
                                      Habilidades:
                                    </span>
                                    {aula.habilidades.map((hab, idxHab) => (
                                      <span
                                        key={`${hab}-${idxHab}`}
                                        className="px-1.5 py-0.5 bg-slate-50 text-slate-600 border border-slate-200 rounded text-[10px] font-mono"
                                      >
                                        {hab}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>

                              {/* Faixa Integrada de Ligação com a Prova Paulista na Aula */}
                              {temBlocoPP && (
                                <div className="px-3.5 py-2.5 bg-slate-50/90 border-t border-slate-100 space-y-2">
                                  {vinculos.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                                        {temDiretos ? "Descritores da aula:" : "Descritores da AE:"}
                                      </span>
                                      {vinculos.map((v, idxV) => {
                                        const d = v.descritor;
                                        const chave = chaveDescritor(d);
                                        const destacado = descritorModalSelecionado === chave;
                                        return (
                                          <button
                                            key={`${aula.numero}-${chave}-${idxV}`}
                                            type="button"
                                            onClick={() => alternarDescritorModal(chave)}
                                            title={`${ROTULO_PRIORIDADE[d.prioridade]} (${v.tipoVinculo === "direto" ? "vínculo direto com esta aula" : "herdado da AE"}) — ${d.textoOriginal}`}
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium transition-colors ${
                                              destacado
                                                ? "bg-slate-800 text-white border-slate-800"
                                                : v.tipoVinculo === "direto"
                                                  ? "bg-white text-slate-800 border-slate-300 hover:bg-slate-100"
                                                  : "bg-white/70 text-slate-500 border-slate-200 hover:bg-white"
                                            }`}
                                          >
                                            <span
                                              className={`w-1.5 h-1.5 rounded-full ${
                                                destacado ? "bg-white" : COR_PONTO_PRIORIDADE[d.prioridade]
                                              }`}
                                            />
                                            <span>P{d.prioridade}</span>
                                            {d.codigo && (
                                              <span className="font-mono font-semibold">{d.codigo}</span>
                                            )}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}

                                  {conteudosPP.length > 0 && (
                                    <div className="space-y-1">
                                      <span className="block text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                                        Foco avaliado na Prova Paulista nesta aula:
                                      </span>
                                      <div className="flex flex-wrap gap-1.5">
                                        {conteudosPP.map((topico, idxTop) => {
                                          const ativoTop = conteudoPPModalSelecionado === topico;
                                          return (
                                            <button
                                              key={`${aula.numero}-top-${idxTop}`}
                                              type="button"
                                              onClick={() => alternarConteudoPPModal(topico)}
                                              className={`text-left text-[11px] px-2 py-1 rounded border transition-colors leading-snug ${
                                                ativoTop
                                                  ? "bg-slate-800 text-white border-slate-800"
                                                  : "bg-white text-slate-700 border-slate-200 hover:border-slate-400"
                                              }`}
                                            >
                                              {topico}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ol>
                    ) : (
                      <p className="text-xs text-slate-500 bg-white border border-slate-200 rounded-lg p-4">
                        Nenhuma aula corresponde ao filtro selecionado.
                      </p>
                    )}
                  </section>

                  {/* Consolidação discreta de Habilidades e Objetos */}
                  {(grupoDetalhes.habilidades.length > 0 ||
                    grupoDetalhes.conteudos.length > 0 ||
                    grupoDetalhes.descritoresSaresp.length > 0) && (
                    <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
                      {grupoDetalhes.habilidades.length > 0 && (
                        <section className="space-y-1.5">
                          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                            Habilidades consolidadas ({grupoDetalhes.habilidades.length})
                          </h4>
                          <div className="flex flex-wrap gap-1.5">
                            {grupoDetalhes.habilidades.map((hab, idx) => (
                              <span
                                key={`${hab}-${idx}`}
                                className="px-2 py-0.5 bg-slate-50 text-slate-700 border border-slate-200 rounded text-xs font-mono"
                              >
                                {hab}
                              </span>
                            ))}
                          </div>
                        </section>
                      )}

                      {grupoDetalhes.conteudos.length > 0 && (
                        <section className="space-y-1.5">
                          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                            Objetos de conhecimento ({grupoDetalhes.conteudos.length})
                          </h4>
                          <ul className="list-disc list-inside space-y-1 text-xs text-slate-600">
                            {grupoDetalhes.conteudos.map((conteudo, idx) => (
                              <li key={`${conteudo}-${idx}`}>{conteudo}</li>
                            ))}
                          </ul>
                        </section>
                      )}

                      {grupoDetalhes.descritoresSaresp.length > 0 && !grupoDetalhes.provaPaulista && (
                        <section className="space-y-1.5">
                          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                            Descritores (planilha legada)
                          </h4>
                          <div className="flex flex-wrap gap-1.5">
                            {grupoDetalhes.descritoresSaresp.map((desc, idx) => (
                              <span
                                key={`${desc}-${idx}`}
                                className="px-2 py-0.5 bg-slate-50 text-slate-700 border border-slate-200 rounded text-xs"
                              >
                                {desc}
                              </span>
                            ))}
                          </div>
                        </section>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Rodapé com ação direta de incluir/remover no Guia + Navegação entre AEs + Fechar */}
            <footer className="px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => handleToggleAE(grupoDetalhes)}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                  selecionadasAE.has(grupoDetalhes.id)
                    ? "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100"
                    : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                }`}
              >
                {selecionadasAE.has(grupoDetalhes.id) ? (
                  <>
                    <CheckSquare className="w-4 h-4" />
                    <span>Incluída no Guia Bimestral</span>
                  </>
                ) : (
                  <>
                    <Square className="w-4 h-4 text-slate-400" />
                    <span>Incluir esta AE no Guia Bimestral</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-2">
                {gruposAE.length > 1 && indiceGrupoDetalhes >= 0 && (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => navegarGrupoModal(-1)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-md text-xs font-semibold transition-colors"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Anterior</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navegarGrupoModal(1)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-md text-xs font-semibold transition-colors"
                    >
                      <span className="hidden sm:inline">Próxima</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={fecharModalGrupo}
                  className="px-4 py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-md"
                >
                  Fechar
                </button>
              </div>
            </footer>
          </section>
        </div>
      )}

      {/* Modal Consolidado do Bimestre: Cruzamento Panorâmico Escopo × Prova Paulista */}
      {modalMatrizAberto && resumoProvaPaulista && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setModalMatrizAberto(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="matriz-bimestre-modal-title"
            className="bg-white rounded-xl w-full max-w-[min(95vw,78rem)] shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]"
          >
            {/* Cabeçalho */}
            <header className="px-5 py-4 bg-white border-b border-slate-200 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-500">
                    <span className="font-semibold text-slate-700">{abaUtilizada}</span>
                    <ArrowLeftRight className="w-3 h-3 text-slate-400" />
                    <span className="font-semibold text-slate-700">
                      {resumoProvaPaulista.abaUtilizada}
                    </span>
                    {resumoProvaPaulista.pareamentoPorPrefixoTruncado && (
                      <span
                        className="px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px]"
                        title="Nome da aba truncado no limite de 31 caracteres da planilha"
                      >
                        pareamento automático
                      </span>
                    )}
                  </div>
                  <h2
                    id="matriz-bimestre-modal-title"
                    className="text-base font-bold leading-snug text-slate-900"
                  >
                    Matriz Integrada: Escopo × Prova Paulista —{" "}
                    {data.componenteCurricular || "Componente Curricular"}
                    {anoEscolarAtivo ? ` · ${anoEscolarAtivo}` : ""}
                    {bimestreAtivo ? ` · ${bimestreAtivo}` : ""}
                  </h2>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopiarResumoMatrizCompleta}
                    className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-md text-xs font-semibold transition-colors"
                  >
                    {copiadoMatrizCompleta ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-slate-800" />
                        <span>Resumo copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-slate-500" />
                        <span>Copiar resumo do bimestre</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalMatrizAberto(false)}
                    aria-label="Fechar matriz completa"
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* 4 Indicadores Consolidados do Bimestre */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div className="px-3 py-2 bg-slate-50/80 border border-slate-200/80 rounded-lg space-y-0.5">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    Aprendizagens Essenciais
                  </p>
                  <p className="text-xs font-bold text-slate-900">
                    {gruposAE.length} {gruposAE.length === 1 ? "AE no Escopo" : "AEs no Escopo"}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {selecionadasAE.size} incluídas no Guia Bimestral
                  </p>
                </div>

                <div className="px-3 py-2 bg-slate-50/80 border border-slate-200/80 rounded-lg space-y-0.5">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    Aulas Previstas
                  </p>
                  <p className="text-xs font-bold text-slate-900">
                    {totalAulasBimestre} {totalAulasBimestre === 1 ? "aula" : "aulas"}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {aulasSemAE.length > 0
                      ? `${aulasSemAE.length} ${aulasSemAE.length === 1 ? "aula de revisão/sem AE" : "aulas de revisão/sem AE"}`
                      : "Todas vinculadas a uma AE"}
                  </p>
                </div>

                <div className="px-3 py-2 bg-slate-50/80 border border-slate-200/80 rounded-lg space-y-0.5">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    Prova Paulista
                  </p>
                  <p className="text-xs font-bold text-slate-900">
                    {resumoProvaPaulista.totalQuestoesProva > 0
                      ? `${resumoProvaPaulista.totalQuestoesProva} ${resumoProvaPaulista.totalQuestoesProva === 1 ? "questão" : "questões"}`
                      : "Matriz vinculada por aula"}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {gruposComPP.length} de {gruposAE.length}{" "}
                    {gruposComPP.length === 1 ? "AE avaliada" : "AEs avaliadas"}
                    {resumoProvaPaulista.totalQuestoesProva > 0 &&
                      resumoProvaPaulista.somaQuestoesCalculada > 0 &&
                      resumoProvaPaulista.somaQuestoesCalculada !==
                        resumoProvaPaulista.totalQuestoesProva &&
                      ` (soma: ${resumoProvaPaulista.somaQuestoesCalculada})`}
                  </p>
                </div>

                <div className="px-3 py-2 bg-slate-50/80 border border-slate-200/80 rounded-lg space-y-0.5">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    {temDescritoresPP
                      ? ehMatrizEnemProvao
                        ? "Habilidades ENEM / Provão"
                        : "Descritores SAEB"
                      : "Conteúdos Avaliados"}
                  </p>
                  {temDescritoresPP ? (
                    <>
                      <p className="text-xs font-bold text-slate-900">
                        {totaisPrioridadesBimestre.totalDescritores}{" "}
                        {ehMatrizEnemProvao ? "habilidades no bimestre" : "descritores no bimestre"}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                          P1: {totaisPrioridadesBimestre.p1}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                          P2: {totaisPrioridadesBimestre.p2}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                          P3: {totaisPrioridadesBimestre.p3}
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="text-xs font-bold text-slate-900">
                        {totaisPrioridadesBimestre.conteudos} tópicos avaliados
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Disciplina sem descritores P1–P3
                      </p>
                    </>
                  )}
                </div>
              </div>
            </header>

            {/* Corpo do Modal Consolidado */}
            <div className="flex-1 overflow-y-auto bg-slate-50/60 p-5 space-y-5">
              {/* Barra Proporcional de Distribuição das Questões por AE (quando a aba informa total de questões) */}
              {gruposComPP.length > 0 && resumoProvaPaulista.totalQuestoesProva > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                      Distribuição de Peso na Prova Paulista ({resumoProvaPaulista.totalQuestoesProva} questões)
                    </h3>
                    <span className="text-[11px] text-slate-500">
                      Clique em uma faixa ou card abaixo para abrir o detalhamento completo
                    </span>
                  </div>

                  <div className="flex w-full h-7 rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                    {gruposComPP.map((g, idx) => {
                      const pp = g.provaPaulista!;
                      const cor = CORES_SEGMENTO_BARRA[idx % CORES_SEGMENTO_BARRA.length];
                      return (
                        <button
                          key={`barra-${g.id}`}
                          type="button"
                          onClick={() => abrirModalGrupo(g, undefined, { vindoDaMatriz: true })}
                          title={`${g.aprendizagemEssencial} — ${pp.questoes}/${pp.totalQuestoesProva} questões (${pp.percentualProva}%)`}
                          style={{ width: `${Math.max(4, pp.percentualProva)}%` }}
                          className={`${cor} hover:opacity-90 text-white text-[10.5px] font-bold flex items-center justify-center px-1.5 truncate border-r border-white/25 last:border-r-0 transition-opacity`}
                        >
                          {pp.percentualProva >= 10
                            ? `${g.codigoAE || g.id} (${pp.percentualProva}%)`
                            : g.codigoAE || g.id}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Lista Comparativa Escopo × Prova Paulista por AE */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                  Cruzamento por Aprendizagem Essencial ({gruposAE.length})
                </h3>

                <div className="space-y-2.5">
                  {gruposAE.map((g) => {
                    const isChecked = selecionadasAE.has(g.id);
                    const pp = g.provaPaulista;
                    const todosDesc = pp
                      ? [...pp.prioridade1, ...pp.prioridade2, ...pp.prioridade3]
                      : [];

                    return (
                      <div
                        key={`matriz-row-${g.id}`}
                        className={`bg-white rounded-xl border p-4 transition-colors ${
                          isChecked ? "border-slate-400" : "border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                          {/* Lado Esquerdo: Identificação + Escopo */}
                          <div className="lg:col-span-6 flex items-start gap-3">
                            <button
                              type="button"
                              onClick={() => handleToggleAE(g)}
                              aria-label={isChecked ? "Desmarcar aprendizagem" : "Marcar aprendizagem"}
                              aria-pressed={isChecked}
                              className="mt-0.5 text-slate-800 shrink-0"
                            >
                              {isChecked ? (
                                <CheckSquare className="w-4 h-4 text-indigo-600" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-300 hover:text-slate-500" />
                              )}
                            </button>

                            <div className="min-w-0 space-y-1.5 flex-1">
                              <button
                                type="button"
                                onClick={() => abrirModalGrupo(g, undefined, { vindoDaMatriz: true })}
                                className="text-left text-xs sm:text-[13px] font-semibold text-slate-900 hover:text-indigo-700 leading-snug"
                              >
                                {g.aprendizagemEssencial}
                              </button>

                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                                <span className="px-2 py-0.5 bg-slate-100 text-slate-700 font-semibold rounded">
                                  {g.aulasCount} {g.aulasCount === 1 ? "aula" : "aulas"} ({formatarFaixaAulas(g.aulas)})
                                </span>
                                {g.habilidades.length > 0 && (
                                  <span className="px-2 py-0.5 bg-slate-50 border border-slate-200 text-slate-600 rounded">
                                    {g.habilidades.length}{" "}
                                    {g.habilidades.length === 1 ? "habilidade" : "habilidades"}
                                  </span>
                                )}
                              </div>

                              {g.conteudos.length > 0 && (
                                <p className="text-[11px] text-slate-500 line-clamp-1">
                                  <span className="font-medium text-slate-600">Escopo: </span>
                                  {g.conteudos.slice(0, 3).join("; ")}
                                  {g.conteudos.length > 3 ? "..." : ""}
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Lado Direito: Matriz Prova Paulista + Ação Detalhar */}
                          <div className="lg:col-span-6 lg:border-l lg:border-slate-100 lg:pl-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-2">
                              {pp ? (
                                <>
                                  {pp.totalQuestoesProva > 0 ? (
                                    <div className="space-y-1">
                                      <div className="flex items-center justify-between gap-2 text-xs">
                                        <span className="font-bold text-slate-800">
                                          {pp.questoes} de {pp.totalQuestoesProva}{" "}
                                          {pp.questoes === 1 ? "questão" : "questões"}
                                        </span>
                                        <span className="font-bold text-indigo-700">
                                          {pp.percentualProva}% da prova
                                        </span>
                                      </div>
                                      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                        <div
                                          className="h-full bg-slate-700 rounded-full"
                                          style={{
                                            width: `${Math.min(100, Math.max(4, pp.percentualProva))}%`,
                                          }}
                                        />
                                      </div>
                                    </div>
                                  ) : (
                                    <p className="text-xs font-bold text-slate-800">
                                      Matriz avaliativa vinculada ({pp.conteudosAvaliados.length}{" "}
                                      {pp.conteudosAvaliados.length === 1 ? "tópico" : "tópicos"})
                                    </p>
                                  )}

                                  {todosDesc.length > 0 ? (
                                    <div className="flex flex-wrap items-center gap-1">
                                      {todosDesc.map((d, idxD) => (
                                        <button
                                          key={`mat-desc-${g.id}-${idxD}`}
                                          type="button"
                                          onClick={() =>
                                            abrirModalGrupo(g, d, { vindoDaMatriz: true })
                                          }
                                          title={`${ROTULO_PRIORIDADE[d.prioridade]} — ${d.textoOriginal}`}
                                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-50 border border-slate-200 hover:border-slate-400 text-[10px] font-medium text-slate-700 transition-colors"
                                        >
                                          <span
                                            className={`w-1.5 h-1.5 rounded-full ${COR_PONTO_PRIORIDADE[d.prioridade]}`}
                                          />
                                          <span>P{d.prioridade}</span>
                                          {d.codigo && (
                                            <span className="font-mono font-semibold text-slate-900">
                                              {d.codigo}
                                            </span>
                                          )}
                                        </button>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="text-[11px] text-slate-600 line-clamp-2">
                                      <span className="font-semibold text-slate-700">
                                        {pp.conteudosAvaliados.length}{" "}
                                        {pp.conteudosAvaliados.length === 1
                                          ? "conteúdo avaliado:"
                                          : "conteúdos avaliados:"}
                                      </span>{" "}
                                      {pp.conteudosAvaliados.slice(0, 2).join("; ")}
                                      {pp.conteudosAvaliados.length > 2 ? "..." : ""}
                                    </p>
                                  )}
                                </>
                              ) : (
                                <p className="text-xs text-slate-400 italic">
                                  Sem questões vinculadas na Prova Paulista neste bimestre
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => abrirModalGrupo(g, undefined, { vindoDaMatriz: true })}
                              className="inline-flex items-center gap-1 self-start shrink-0 px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-md text-[11px] font-semibold transition-colors"
                            >
                              <span>Detalhar AE</span>
                              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Eventuais itens da Prova Paulista sem correspondência no Escopo */}
              {itensNaoVinculadosPP.length > 0 && (
                <div className="bg-white border border-amber-200 rounded-xl p-4 space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-amber-800">
                    Itens da Prova Paulista sem correspondência direta no Escopo ({itensNaoVinculadosPP.length})
                  </h3>
                  <ul className="space-y-2">
                    {itensNaoVinculadosPP.map((item, idx) => {
                      const descOrfaos = [
                        ...item.prioridade1,
                        ...item.prioridade2,
                        ...item.prioridade3,
                      ];
                      return (
                        <li
                          key={`mat-orfao-${item.codigoAE}-${idx}`}
                          className="p-3 bg-amber-50/50 border border-amber-200/70 rounded-lg text-xs space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-slate-900">
                              {item.tituloAEOriginal || item.codigoAE}
                            </strong>
                            <span className="font-semibold text-slate-700 shrink-0">
                              {item.questoes}/{item.totalQuestoesProva} questões ({item.percentualProva}%)
                            </span>
                          </div>
                          {descOrfaos.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {descOrfaos.map((d, idxD) => (
                                <span
                                  key={idxD}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-medium text-slate-700"
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${COR_PONTO_PRIORIDADE[d.prioridade]}`}
                                  />
                                  P{d.prioridade} {d.codigo || d.descricao}
                                </span>
                              ))}
                            </div>
                          )}
                          {item.conteudosAvaliados.length > 0 && (
                            <p className="text-[11px] text-slate-600">
                              <strong className="text-slate-700">Conteúdos avaliados:</strong>{" "}
                              {item.conteudosAvaliados.join("; ")}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* Aulas de revisão / sem AE no bimestre */}
              {aulasSemAE.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                    Aulas de revisão / sem AE vinculada ({aulasSemAE.length})
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {aulasSemAE.map((aula) => (
                      <span
                        key={`mat-rev-${aula.id}`}
                        className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-md text-[11px] text-slate-700"
                      >
                        <strong className="text-slate-900">Aula {aula.aula}</strong>
                        {aula.tituloAula ? ` — ${aula.tituloAula}` : ""}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Rodapé do Modal Consolidado */}
            <footer className="px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-md text-xs font-semibold transition-colors"
                >
                  Marcar todas no Guia
                </button>
                <span className="text-xs text-slate-500">
                  {selecionadasAE.size} de {gruposAE.length} selecionadas
                </span>
              </div>

              <button
                type="button"
                onClick={() => setModalMatrizAberto(false)}
                className="px-4 py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-md"
              >
                Fechar
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
};
