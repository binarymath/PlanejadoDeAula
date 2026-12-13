import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  AlertTriangle,
  Sparkles,
  Layers,
  Filter,
  CheckSquare,
  Square,
  ExternalLink,
  RefreshCw,
  Info,
  ChevronDown,
  ChevronUp,
  Eye,
  GitCompare,
  Target,
  ShieldAlert,
  BookOpen,
} from "lucide-react";
import { LessonPlanState } from "../../types/lessonPlan";
import { getBimesterTitles } from "../../utils/bimesterHelper";
import {
  DescritorHabilidade,
  getSheetNames,
  extrairNivelEscolar,
  extrairSegmentoEscolar,
  formatarRotuloNivelEscolar,
  formatarNomeSalaDaAba,
  ehAbaCurriculoOuProvaPaulista,
  obterSufixoBimestreRecuperacao,
  obterTurmaHistoricaAlvo,
  InfoTurmaHistorica,
  filtrarAbasPorNivel,
  carregarDescritoresDaAba,
  formatarPorcentagem2Casas,
  extrairValorPorcentagem,
  padronizarNomeTurma,
  SegmentoEscolar,
  ehDisciplinaCienciasNaturezaEM,
} from "../../services/googleSheetsService";
import {
  STORAGE_KEYS,
  obterUrlsDiagnosticoPorSegmento,
  obterUrlCurriculoPorSegmento,
  obterTodasUrlsCurriculoConfiguradas,
} from "../../services/configLinksService";
import {
  obterCurriculoEscopoAnualPorBimestre,
  ResultadoCurriculoAnualEscopo,
} from "../../services/curriculumService";
import {
  indexarCurriculoParaDiagnostico,
  vincularDescritorAoCurriculo,
  ResultadoVinculoCurriculoDescritor,
} from "../../services/diagnosticCurriculumMatcher";
import { Link, CheckCircle2 } from "lucide-react";

interface DiagnosticModuleProps {
  data: LessonPlanState;
  onChange: (field: keyof LessonPlanState, value: string) => void;
}

export const DiagnosticModule: React.FC<DiagnosticModuleProps> = ({
  data,
  onChange,
}) => {
  const bimesterTitles = getBimesterTitles(data.bimestre);

  // 1. Planilhas do Ensino Fundamental (6º ao 9º Ano) — Ano Atual e Ano Anterior
  const [urlPlanilhaEF, setUrlPlanilhaEF] = useState<string>(
    () => obterUrlsDiagnosticoPorSegmento("ef").urlAtual
  );
  const [planilhaConectadaEF, setPlanilhaConectadaEF] = useState<boolean>(false);
  const [conectandoPlanilhaEF, setConectandoPlanilhaEF] = useState<boolean>(false);
  const [todasAbasEF, setTodasAbasEF] = useState<string[]>([]);

  const [urlPlanilhaAnteriorEF, setUrlPlanilhaAnteriorEF] = useState<string>(
    () => obterUrlsDiagnosticoPorSegmento("ef").urlAnterior
  );
  const [planilhaAnteriorConectadaEF, setPlanilhaAnteriorConectadaEF] = useState<boolean>(false);
  const [conectandoPlanilhaAnteriorEF, setConectandoPlanilhaAnteriorEF] = useState<boolean>(false);
  const [todasAbasAnteriorEF, setTodasAbasAnteriorEF] = useState<string[]>([]);

  // 2. Planilhas do Ensino Médio (1ª à 3ª Série) — Ano Atual e Ano Anterior
  const [urlPlanilhaEM, setUrlPlanilhaEM] = useState<string>(
    () => obterUrlsDiagnosticoPorSegmento("em").urlAtual
  );
  const [planilhaConectadaEM, setPlanilhaConectadaEM] = useState<boolean>(false);
  const [conectandoPlanilhaEM, setConectandoPlanilhaEM] = useState<boolean>(false);
  const [todasAbasEM, setTodasAbasEM] = useState<string[]>([]);

  const [urlPlanilhaAnteriorEM, setUrlPlanilhaAnteriorEM] = useState<string>(
    () => obterUrlsDiagnosticoPorSegmento("em").urlAnterior
  );
  const [planilhaAnteriorConectadaEM, setPlanilhaAnteriorConectadaEM] = useState<boolean>(false);
  const [conectandoPlanilhaAnteriorEM, setConectandoPlanilhaAnteriorEM] = useState<boolean>(false);
  const [todasAbasAnteriorEM, setTodasAbasAnteriorEM] = useState<string[]>([]);

  // Estados de controle das abas e descritores ativos
  const [abaSelecionada, setAbaSelecionada] = useState<string>("");
  const [descritores, setDescritores] = useState<DescritorHabilidade[]>([]);
  const [descritoresAnterior, setDescritoresAnterior] = useState<DescritorHabilidade[]>([]);
  const [modoExibicaoDescritores, setModoExibicaoDescritores] = useState<"atual" | "anterior" | "comparacao">("atual");
  const [carregandoAnterior, setCarregandoAnterior] = useState<boolean>(false);
  const [selecionadosIds, setSelecionadosIds] = useState<Set<string>>(new Set());
  const [carregando, setCarregando] = useState<boolean>(false);
  const [erroMsg, setErroMsg] = useState<string>("");
  const [painelAberto, setPainelAberto] = useState<boolean>(true);
  const [linksPlanilhasAbertos, setLinksPlanilhasAbertos] = useState<boolean>(false);
  const [filtroAfinidadeCN, setFiltroAfinidadeCN] = useState<"todos" | "foco">("todos");
  const [usandoFallback9AnoCN, setUsandoFallback9AnoCN] = useState<boolean>(false);

  // Estados para Prevenção Pedagógica Histórica do 6º Ano
  const [painelPrevencaoAberto, setPainelPrevencaoAberto] = useState<boolean>(false);
  const [habilidadesPrevencao, setHabilidadesPrevencao] = useState<DescritorHabilidade[]>([]);
  const [carregandoPrevencao, setCarregandoPrevencao] = useState<boolean>(false);

  // Estado do Mapa de Aprendizagens (Sessão 3) carregado silenciosamente do cache compartilhado
  const [curriculoEscopoAnual, setCurriculoEscopoAnual] =
    useState<ResultadoCurriculoAnualEscopo | null>(null);

  // Segmento escolar ativo detectado na Identificação ("ef" ou "em")
  const segmentoAtivo = useMemo<SegmentoEscolar | null>(() => {
    const primeiraTurmaBruta =
      (data.turmas || []).find((t) => t.nome.trim().length > 0)?.nome || "";
    return (
      extrairSegmentoEscolar(data.anoEscolar) ||
      extrairSegmentoEscolar(primeiraTurmaBruta)
    );
  }, [data.anoEscolar, data.turmas]);

  const anoEscolarCurriculo = useMemo(() => {
    if (data.anoEscolar && data.anoEscolar.trim()) return data.anoEscolar.trim();
    const primeira = (data.turmas || []).find((t) => t.nome.trim().length > 0)?.nome || "";
    return primeira.trim();
  }, [data.anoEscolar, data.turmas]);

  // Carrega em background o Escopo + Prova Paulista da Sessão 3 (reaproveitando o cache compartilhado)
  useEffect(() => {
    let ativo = true;

    const carregarCurriculoSessao3 = async () => {
      const urlCurriculo = obterUrlCurriculoPorSegmento(segmentoAtivo);
      if (!urlCurriculo || !data.componenteCurricular.trim()) {
        if (ativo) setCurriculoEscopoAnual(null);
        return;
      }

      try {
        const resultado = await obterCurriculoEscopoAnualPorBimestre(
          anoEscolarCurriculo,
          data.bimestre || "1º Bimestre",
          urlCurriculo,
          data.componenteCurricular,
          {
            urlsAlternativasProvaPaulista: obterTodasUrlsCurriculoConfiguradas(segmentoAtivo),
          }
        );
        if (ativo) {
          setCurriculoEscopoAnual(resultado);
        }
      } catch {
        if (ativo) {
          setCurriculoEscopoAnual(null);
        }
      }
    };

    carregarCurriculoSessao3();
    window.addEventListener("storage_links_updated", carregarCurriculoSessao3);
    window.addEventListener("storage", carregarCurriculoSessao3);
    return () => {
      ativo = false;
      window.removeEventListener("storage_links_updated", carregarCurriculoSessao3);
      window.removeEventListener("storage", carregarCurriculoSessao3);
    };
  }, [anoEscolarCurriculo, data.bimestre, data.componenteCurricular, segmentoAtivo]);

  const indiceCurriculo = useMemo(
    () => indexarCurriculoParaDiagnostico(curriculoEscopoAnual),
    [curriculoEscopoAnual]
  );

  // Pré-calcula o vínculo com as aulas previstas da Sessão 3 indexado por descrição (evita colisão de ID entre Atual e Anterior)
  const vinculosCurriculoPorDescricao = useMemo(() => {
    const mapa = new Map<string, ResultadoVinculoCurriculoDescritor>();
    if (!indiceCurriculo) return mapa;
    const todos = [...descritores, ...descritoresAnterior, ...habilidadesPrevencao];
    todos.forEach((d) => {
      const chave = (d.descricao || "").trim();
      if (!chave || mapa.has(chave)) return;
      const res = vincularDescritorAoCurriculo(d, indiceCurriculo);
      if (res) {
        mapa.set(chave, res);
      }
    });
    return mapa;
  }, [indiceCurriculo, descritores, descritoresAnterior, habilidadesPrevencao]);

  // Badge discreto exibido ao lado da matéria indicando bimestre e aulas previstas no Mapa de Aprendizagens
  const renderBadgeAulasPrevistas = (vinculo?: ResultadoVinculoCurriculoDescritor) => {
    if (!vinculo) return null;
    return (
      <span
        title={vinculo.tooltipDetalhes}
        onClick={(e) => e.stopPropagation()}
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium cursor-help transition-colors ${
          vinculo.noBimestreAtual
            ? "bg-sky-50/70 text-sky-800/90 border-sky-200/80 hover:bg-sky-50"
            : "bg-slate-50 text-slate-500 border-slate-200/80 hover:bg-slate-100/80"
        }`}
      >
        <BookOpen className="w-2.5 h-2.5 shrink-0 opacity-75" />
        <span>
          <span className="font-semibold">Aulas Previstas:</span> ({vinculo.bimestreExibicao} ·{" "}
          {vinculo.textoAulasCompacto})
        </span>
      </span>
    );
  };

  // Conecta e salva a planilha diagnóstica (Atual ou Anterior) para EF ou EM
  const conectarPlanilhaSegmento = async (
    segmento: SegmentoEscolar,
    tipo: "atual" | "anterior",
    urlCustom?: string,
    notificarGlobal = true
  ) => {
    const url = (
      urlCustom ??
      (segmento === "ef"
        ? tipo === "atual"
          ? urlPlanilhaEF
          : urlPlanilhaAnteriorEF
        : tipo === "atual"
          ? urlPlanilhaEM
          : urlPlanilhaAnteriorEM)
    ).trim();

    const chaveSegmento =
      segmento === "ef"
        ? tipo === "atual"
          ? STORAGE_KEYS.DIAGNOSTICO_EF
          : STORAGE_KEYS.DIAGNOSTICO_ANTERIOR_EF
        : tipo === "atual"
          ? STORAGE_KEYS.DIAGNOSTICO_EM
          : STORAGE_KEYS.DIAGNOSTICO_ANTERIOR_EM;

    const chaveLegada =
      tipo === "atual" ? STORAGE_KEYS.DIAGNOSTICO : STORAGE_KEYS.DIAGNOSTICO_ANTERIOR;

    const setConectando =
      segmento === "ef"
        ? tipo === "atual"
          ? setConectandoPlanilhaEF
          : setConectandoPlanilhaAnteriorEF
        : tipo === "atual"
          ? setConectandoPlanilhaEM
          : setConectandoPlanilhaAnteriorEM;

    const setConectada =
      segmento === "ef"
        ? tipo === "atual"
          ? setPlanilhaConectadaEF
          : setPlanilhaAnteriorConectadaEF
        : tipo === "atual"
          ? setPlanilhaConectadaEM
          : setPlanilhaAnteriorConectadaEM;

    const setAbas =
      segmento === "ef"
        ? tipo === "atual"
          ? setTodasAbasEF
          : setTodasAbasAnteriorEF
        : tipo === "atual"
          ? setTodasAbasEM
          : setTodasAbasAnteriorEM;

    if (!url) {
      setConectada(false);
      setAbas([]);
      localStorage.removeItem(chaveSegmento);
      if ((localStorage.getItem(chaveLegada) || "").trim() === "") {
        localStorage.removeItem(chaveLegada);
      }
      if (notificarGlobal) {
        window.dispatchEvent(new Event("storage_links_updated"));
      }
      return;
    }

    try {
      setConectando(true);
      setErroMsg("");
      if (segmento === segmentoAtivo || !segmentoAtivo) {
        if (tipo === "atual") {
          setDescritores([]);
          setAbaSelecionada("");
        } else {
          setDescritoresAnterior([]);
        }
      }
      const abas = await getSheetNames(url);
      if (!abas || abas.length === 0) {
        throw new Error(
          "Nenhuma aba encontrada. Certifique-se de que a planilha está pública para leitura ('Qualquer pessoa com o link')."
        );
      }
      setAbas(abas);
      setConectada(true);
      localStorage.setItem(chaveSegmento, url);
      if (segmento === "ef") {
        if (tipo === "atual") urlsCarregadasRef.current.efAtual = url;
        else urlsCarregadasRef.current.efAnt = url;
      } else {
        if (tipo === "atual") urlsCarregadasRef.current.emAtual = url;
        else urlsCarregadasRef.current.emAnt = url;
      }
      if (segmento === segmentoAtivo || (!segmentoAtivo && segmento === "ef")) {
        localStorage.setItem(chaveLegada, url);
      }
      if (notificarGlobal) {
        window.dispatchEvent(new Event("storage_links_updated"));
      }
    } catch (err: any) {
      console.error(`Erro ao conectar planilha (${segmento.toUpperCase()} - ${tipo}):`, err);
      if (tipo === "atual") {
        setErroMsg(
          err.message ||
            "Falha ao carregar abas da planilha. Verifique as permissões de compartilhamento."
        );
      }
      setConectada(false);
      setAbas([]);
    } finally {
      setConectando(false);
    }
  };

  const urlsCarregadasRef = useRef({ efAtual: "", efAnt: "", emAtual: "", emAnt: "" });

  // Carrega e conecta automaticamente todas as planilhas (EF e EM) já salvas ao abrir ou ao restaurar backup JSON
  useEffect(() => {
    const sincronizarLinksSalvos = () => {
      const ef = obterUrlsDiagnosticoPorSegmento("ef");
      const em = obterUrlsDiagnosticoPorSegmento("em");
      const prev = urlsCarregadasRef.current;

      if (ef.urlAtual !== prev.efAtual) {
        prev.efAtual = ef.urlAtual;
        setUrlPlanilhaEF(ef.urlAtual);
        if (ef.urlAtual) conectarPlanilhaSegmento("ef", "atual", ef.urlAtual, false);
        else {
          setPlanilhaConectadaEF(false);
          setTodasAbasEF([]);
        }
      }
      if (ef.urlAnterior !== prev.efAnt) {
        prev.efAnt = ef.urlAnterior;
        setUrlPlanilhaAnteriorEF(ef.urlAnterior);
        if (ef.urlAnterior) conectarPlanilhaSegmento("ef", "anterior", ef.urlAnterior, false);
        else {
          setPlanilhaAnteriorConectadaEF(false);
          setTodasAbasAnteriorEF([]);
        }
      }
      if (em.urlAtual !== prev.emAtual) {
        prev.emAtual = em.urlAtual;
        setUrlPlanilhaEM(em.urlAtual);
        if (em.urlAtual) conectarPlanilhaSegmento("em", "atual", em.urlAtual, false);
        else {
          setPlanilhaConectadaEM(false);
          setTodasAbasEM([]);
        }
      }
      if (em.urlAnterior !== prev.emAnt) {
        prev.emAnt = em.urlAnterior;
        setUrlPlanilhaAnteriorEM(em.urlAnterior);
        if (em.urlAnterior) conectarPlanilhaSegmento("em", "anterior", em.urlAnterior, false);
        else {
          setPlanilhaAnteriorConectadaEM(false);
          setTodasAbasAnteriorEM([]);
        }
      }
    };

    sincronizarLinksSalvos();
    window.addEventListener("storage", sincronizarLinksSalvos);
    window.addEventListener("storage_links_updated", sincronizarLinksSalvos);
    return () => {
      window.removeEventListener("storage", sincronizarLinksSalvos);
      window.removeEventListener("storage_links_updated", sincronizarLinksSalvos);
    };
  }, []);

  // Deriva automaticamente a planilha vigente e anterior conforme o segmento do plano (EF ou EM),
  // com suporte a planilha unificada (quando a outra planilha já contém abas do segmento ativo)
  const fonteAtiva = useMemo(() => {
    const usarEM = segmentoAtivo === "em";

    const atualPrimaria = usarEM
      ? { url: urlPlanilhaEM, conectada: planilhaConectadaEM, abas: todasAbasEM }
      : { url: urlPlanilhaEF, conectada: planilhaConectadaEF, abas: todasAbasEF };
    const atualSecundaria = usarEM
      ? { url: urlPlanilhaEF, conectada: planilhaConectadaEF, abas: todasAbasEF }
      : { url: urlPlanilhaEM, conectada: planilhaConectadaEM, abas: todasAbasEM };

    const antPrimaria = usarEM
      ? { url: urlPlanilhaAnteriorEM, conectada: planilhaAnteriorConectadaEM, abas: todasAbasAnteriorEM }
      : { url: urlPlanilhaAnteriorEF, conectada: planilhaAnteriorConectadaEF, abas: todasAbasAnteriorEF };
    const antSecundaria = usarEM
      ? { url: urlPlanilhaAnteriorEF, conectada: planilhaAnteriorConectadaEF, abas: todasAbasAnteriorEF }
      : { url: urlPlanilhaAnteriorEM, conectada: planilhaAnteriorConectadaEM, abas: todasAbasAnteriorEM };

    // Se o slot do segmento ativo estiver preenchido, usa-o estritamente;
    // se estiver vazio e a outra planilha já estiver conectada (ex.: planilha única com EF+EM juntos), usa-a com o filtro estrito de segmento.
    const atual = atualPrimaria.url.trim()
      ? atualPrimaria
      : atualSecundaria.conectada
        ? atualSecundaria
        : atualPrimaria;

    const anterior = antPrimaria.url.trim()
      ? antPrimaria
      : antSecundaria.conectada
        ? antSecundaria
        : antPrimaria;

    return {
      urlPlanilha: atual.url,
      planilhaConectada: atual.conectada,
      todasAbas: atual.abas,
      urlPlanilhaAnterior: anterior.url,
      planilhaAnteriorConectada: anterior.conectada,
      todasAbasAnterior: anterior.abas,
    };
  }, [
    segmentoAtivo,
    urlPlanilhaEF,
    planilhaConectadaEF,
    todasAbasEF,
    urlPlanilhaAnteriorEF,
    planilhaAnteriorConectadaEF,
    todasAbasAnteriorEF,
    urlPlanilhaEM,
    planilhaConectadaEM,
    todasAbasEM,
    urlPlanilhaAnteriorEM,
    planilhaAnteriorConectadaEM,
    todasAbasAnteriorEM,
  ]);

  const {
    urlPlanilha,
    planilhaConectada,
    todasAbas,
    urlPlanilhaAnterior,
    planilhaAnteriorConectada,
    todasAbasAnterior,
  } = fonteAtiva;
  const conectandoPlanilha = conectandoPlanilhaEF || conectandoPlanilhaEM;
  const conectandoPlanilhaAnterior = conectandoPlanilhaAnteriorEF || conectandoPlanilhaAnteriorEM;

  // Extrai nome compacto da sala a partir do nome da aba (suporta EF e EM: "7A-1B" -> "7A", "1ªA-1B" -> "1A", "1EM-A-1B" -> "1A")
  const formatarNomeSala = (aba: string) => formatarNomeSalaDaAba(aba);

  // Filtra abas diagnósticas reais (ignorando abas curriculares Escopo-* / Prova Paulista-*)
  const todasAbasDiagnostico = useMemo(
    () => todasAbas.filter((aba) => !ehAbaCurriculoOuProvaPaulista(aba)),
    [todasAbas]
  );
  const todasAbasAnteriorDiagnostico = useMemo(
    () => todasAbasAnterior.filter((aba) => !ehAbaCurriculoOuProvaPaulista(aba)),
    [todasAbasAnterior]
  );
  const planilhaAtualSomenteCurriculo =
    planilhaConectada && todasAbas.length > 0 && todasAbasDiagnostico.length === 0;
  const planilhaAnteriorSomenteCurriculo =
    planilhaAnteriorConectada &&
    todasAbasAnterior.length > 0 &&
    todasAbasAnteriorDiagnostico.length === 0;

  // 1. Identifica as turmas cadastradas na Seção de Identificação (ex: ["6A", "6B"] ou ["1A", "1B"])
  const turmasIdentificadas = useMemo(() => {
    const lista = (data.turmas && data.turmas.length > 0 ? data.turmas : [])
      .map((t) => padronizarNomeTurma(t.nome))
      .filter((n) => n.length > 0);
    return Array.from(new Set(lista));
  }, [data.turmas]);

  // Primeira turma ativa de referência (com fallback para data.anoEscolar se a turma ainda não tiver sido preenchida)
  const primeiraTurma = useMemo(() => {
    if (turmasIdentificadas.length > 0) return turmasIdentificadas[0];
    if (data.anoEscolar) return padronizarNomeTurma(data.anoEscolar);
    return "";
  }, [turmasIdentificadas, data.anoEscolar]);

  // 2. Mapeamento histórico (EF e EM):
  // - EF 1º Bim: 7A -> 6A, 8A -> 7A, 9A -> 8A, 6A -> 5A (transição)
  // - EM 1º Bim: 1ª Série (1A) -> 9A (transição do 9º Ano EF), 2A -> 1A, 3A -> 2A
  const infoHistorica = useMemo<InfoTurmaHistorica>(() => {
    return obterTurmaHistoricaAlvo(primeiraTurma, data.bimestre, segmentoAtivo);
  }, [primeiraTurma, data.bimestre, segmentoAtivo]);

  // Nível e segmento escolar da série/ano atual configurada na Identificação
  const nivelAtualDetectado =
    extrairNivelEscolar(primeiraTurma) || extrairNivelEscolar(data.anoEscolar);
  const nivelAlvoDetectado =
    infoHistorica.nivelHistorico || nivelAtualDetectado;
  const rotuloNivelCabecalho = useMemo(() => {
    if (!nivelAtualDetectado) return "Todos os Níveis";
    const rotulo = formatarRotuloNivelEscolar(nivelAtualDetectado, segmentoAtivo);
    const segLabel =
      segmentoAtivo === "em"
        ? "Ensino Médio"
        : segmentoAtivo === "ef"
          ? "Ensino Fundamental"
          : "";
    return segLabel ? `${rotulo} (${segLabel})` : rotulo;
  }, [nivelAtualDetectado, segmentoAtivo]);

  const isPrimeiroBimestre = (data.bimestre || "").includes("1");
  const ehPrimeiraSerieEM = segmentoAtivo === "em" && nivelAtualDetectado === "1";
  const areaCN = useMemo(
    () => ehDisciplinaCienciasNaturezaEM(data.componenteCurricular),
    [data.componenteCurricular]
  );
  const rotuloAreaCN =
    areaCN === "quimica"
      ? "QUÍMICA"
      : areaCN === "fisica"
        ? "FÍSICA"
        : areaCN === "biologia"
          ? "BIOLOGIA"
          : "";

  // Reseta o fallback de 9º Ano (CN nos 2º–4º Bim) e o filtro de afinidade ao mudar contexto
  useEffect(() => {
    setUsandoFallback9AnoCN(false);
    setFiltroAfinidadeCN("todos");
  }, [data.componenteCurricular, data.bimestre, segmentoAtivo, nivelAtualDetectado]);

  // Fonte dedicada de coorte dos 9º Anos (EF) para a 1ª Série do Ensino Médio:
  // Prioridade estrita: 1) EF Ano Anterior -> 2) EM Ano Anterior (se unificada) -> 3) EF Atual -> 4) EM Atual (se unificada)
  // Filtra estritamente abas do 9º Ano (nunca 6º, 7º ou 8º Ano).
  const fonteCoorte9Ano = useMemo(() => {
    const filtrarSomente9Ano = (abas: string[]) =>
      abas.filter(
        (aba) =>
          !ehAbaCurriculoOuProvaPaulista(aba) &&
          extrairNivelEscolar(aba) === "9" &&
          extrairSegmentoEscolar(aba) !== "em"
      );

    const candidatas = [
      {
        conectada: planilhaAnteriorConectadaEF,
        url: urlPlanilhaAnteriorEF.trim(),
        abas: filtrarSomente9Ano(todasAbasAnteriorEF),
        origemLabel: "Planilha do Ano Anterior — Ensino Fundamental",
      },
      {
        conectada: planilhaAnteriorConectadaEM,
        url: urlPlanilhaAnteriorEM.trim(),
        abas: filtrarSomente9Ano(todasAbasAnteriorEM),
        origemLabel: "Planilha do Ano Anterior",
      },
      {
        conectada: planilhaConectadaEF,
        url: urlPlanilhaEF.trim(),
        abas: filtrarSomente9Ano(todasAbasEF),
        origemLabel: "Planilha do Ensino Fundamental",
      },
      {
        conectada: planilhaConectadaEM,
        url: urlPlanilhaEM.trim(),
        abas: filtrarSomente9Ano(todasAbasEM),
        origemLabel: "Planilha Conectada",
      },
    ];

    const escolhida = candidatas.find((c) => c.conectada && c.url && c.abas.length > 0);
    return (
      escolhida || {
        conectada: false,
        url: "",
        abas: [] as string[],
        origemLabel: "",
      }
    );
  }, [
    planilhaAnteriorConectadaEF,
    urlPlanilhaAnteriorEF,
    todasAbasAnteriorEF,
    planilhaAnteriorConectadaEM,
    urlPlanilhaAnteriorEM,
    todasAbasAnteriorEM,
    planilhaConectadaEF,
    urlPlanilhaEF,
    todasAbasEF,
    planilhaConectadaEM,
    urlPlanilhaEM,
    todasAbasEM,
  ]);

  // Verifica se existem abas da própria 1ª Série (EM) na planilha ativa do EM
  const temAbasPropria1EM = useMemo(() => {
    const abasEM = [...todasAbasDiagnostico, ...todasAbasAnteriorDiagnostico];
    return abasEM.some(
      (a) => extrairNivelEscolar(a) === "1" && extrairSegmentoEscolar(a) === "em"
    );
  }, [todasAbasDiagnostico, todasAbasAnteriorDiagnostico]);

  // Ativa a leitura da coorte dos 9º Anos para:
  // 1) 1ª Série (EM) no 1º Bimestre (qualquer disciplina), quando houver abas de 9º Ano disponíveis
  // 2) 1ª Série (EM) de Química, Física ou Biologia nos demais bimestres quando a planilha EM não tiver dados próprios
  const deveUsarCoorte9Ano = useMemo(() => {
    if (!ehPrimeiraSerieEM || fonteCoorte9Ano.abas.length === 0) return false;
    if (modoExibicaoDescritores === "anterior") return false;
    if (isPrimeiroBimestre) return true;
    if (areaCN && (!temAbasPropria1EM || usandoFallback9AnoCN)) return true;
    return false;
  }, [
    ehPrimeiraSerieEM,
    fonteCoorte9Ano.abas.length,
    modoExibicaoDescritores,
    isPrimeiroBimestre,
    areaCN,
    temAbasPropria1EM,
    usandoFallback9AnoCN,
  ]);

  // Mapeamento histórico de TODAS as turmas cadastradas na Identificação (ex: 6A, 6B ou 1A, 1B)
  const infosHistoricasTurmas = useMemo<InfoTurmaHistorica[]>(() => {
    const base = turmasIdentificadas.length > 0 ? turmasIdentificadas : primeiraTurma ? [primeiraTurma] : [];
    return base.map((t) => obterTurmaHistoricaAlvo(t, data.bimestre, segmentoAtivo));
  }, [turmasIdentificadas, primeiraTurma, data.bimestre, segmentoAtivo]);

  // Verifica se uma aba diagnóstica é compatível com o segmento do plano (evita vazar EF em planos do EM e vice-versa)
  const abaCompativelComSegmento = (
    aba: string,
    permitirTransicao9AnoPara1EM: boolean
  ): boolean => {
    if (!segmentoAtivo) return true;
    const nivelAba = extrairNivelEscolar(aba);
    const segAba = extrairSegmentoEscolar(aba);
    if (!segAba) return true;
    if (segAba === segmentoAtivo) return true;
    if (
      permitirTransicao9AnoPara1EM &&
      segmentoAtivo === "em" &&
      nivelAtualDetectado === "1" &&
      nivelAba === "9"
    ) {
      return true;
    }
    return false;
  };

  // Descobre a turma atual (Identificação) correspondente a uma aba da planilha
  const obterTurmaAtualDaAba = (aba: string): string => {
    const sala = formatarNomeSala(aba);
    const info =
      infosHistoricasTurmas.find((i) => i.turmaAtual === sala) ||
      infosHistoricasTurmas.find((i) => i.turmaHistorica === sala);
    return info ? info.turmaAtual : primeiraTurma;
  };

  const abasDisponiveis = useMemo(() => {
    // Regra prioritária: 1ª Série (EM) usando coorte histórica dos 9º Anos (EF)
    // Disponibiliza todas as abas de 9º Ano (pré-selecionando a letra correspondente no useEffect)
    if (deveUsarCoorte9Ano) {
      return fonteCoorte9Ano.abas;
    }
    const permitirTransicao9 =
      isPrimeiroBimestre &&
      segmentoAtivo === "em" &&
      nivelAtualDetectado === "1" &&
      modoExibicaoDescritores !== "anterior";

    const abasAtuaisCompativeis = todasAbasDiagnostico.filter((a) =>
      abaCompativelComSegmento(a, permitirTransicao9)
    );
    const abasAnterioresCompativeis = todasAbasAnteriorDiagnostico.filter((a) =>
      abaCompativelComSegmento(a, permitirTransicao9)
    );

    const escolherOrigem = (preferirAnterior: boolean): string[] => {
      if (preferirAnterior) {
        return abasAnterioresCompativeis.length > 0
          ? abasAnterioresCompativeis
          : abasAtuaisCompativeis;
      }
      return abasAtuaisCompativeis.length > 0
        ? abasAtuaisCompativeis
        : abasAnterioresCompativeis;
    };

    if (infosHistoricasTurmas.length > 1) {
      // Múltiplas turmas: une as abas correspondentes a cada turma cadastrada
      const abasOrigemMulti = escolherOrigem(
        isPrimeiroBimestre && modoExibicaoDescritores !== "comparacao"
      );

      if (abasOrigemMulti.length === 0) return [];

      const resultado = new Set<string>();
      infosHistoricasTurmas.forEach((info) => {
        let alvos: string[];
        if (!isPrimeiroBimestre) {
          alvos = [info.turmaHistorica];
        } else if (modoExibicaoDescritores === "anterior") {
          alvos = [info.turmaAtual];
        } else if (modoExibicaoDescritores === "atual") {
          alvos = [info.turmaHistorica];
          // Transições de segmento (6º ano ou 1ª série EM no 1º bimestre):
          // se não houver coorte histórica (5º ou 9º ano), consulta a própria turma
          if (info.isFundamental1 || info.isTransicaoSegmento) {
            alvos.push(info.turmaAtual);
          }
        } else {
          alvos = [info.turmaAtual, info.turmaHistorica];
        }

        for (const alvo of alvos) {
          const encontradas = abasOrigemMulti.filter((aba) => formatarNomeSala(aba) === alvo);
          if (encontradas.length > 0) {
            encontradas.forEach((a) => resultado.add(a));
            break;
          }
        }
      });

      if (resultado.size > 0) {
        return abasOrigemMulti.filter((a) => resultado.has(a));
      }
    }

    let turmaAlvoFormatada = infoHistorica.turmaHistorica;
    let abasOrigem = escolherOrigem(false);

    if (isPrimeiroBimestre) {
      if (modoExibicaoDescritores === "anterior") {
        turmaAlvoFormatada = primeiraTurma;
        abasOrigem = escolherOrigem(true);
      } else if (modoExibicaoDescritores === "atual") {
        turmaAlvoFormatada = infoHistorica.turmaHistorica;
        abasOrigem = escolherOrigem(true);
      } else {
        turmaAlvoFormatada = primeiraTurma || infoHistorica.turmaHistorica;
        abasOrigem = escolherOrigem(false);
      }
    }

    if (abasOrigem.length === 0) return [];

    // 6º Ano no 1º Bimestre (modo "atual"): busca 5º ano ou 6º ano para consulta preventiva
    if (isPrimeiroBimestre && modoExibicaoDescritores === "atual" && infoHistorica.isFundamental1) {
      const abas5Ano = abasOrigem.filter((aba) => extrairNivelEscolar(aba) === "5");
      if (abas5Ano.length > 0) return abas5Ano;

      const abas6Ano = abasOrigem.filter((aba) => extrairNivelEscolar(aba) === "6");
      return abas6Ano;
    }

    // 1ª Série (EM) no 1º Bimestre (modo "atual"): se houver 9º ano (coorte) na planilha anterior, prioriza; senão usa a própria 1ª Série
    if (
      isPrimeiroBimestre &&
      modoExibicaoDescritores === "atual" &&
      infoHistorica.isTransicaoSegmento &&
      !infoHistorica.isFundamental1
    ) {
      const abasCoorte9 = abasOrigem.filter((aba) => formatarNomeSala(aba) === infoHistorica.turmaHistorica);
      if (abasCoorte9.length > 0) return abasCoorte9;
      const abasPropria1EM = abasOrigem.filter((aba) => formatarNomeSala(aba) === infoHistorica.turmaAtual);
      if (abasPropria1EM.length > 0) return abasPropria1EM;
      const abasNivel1EM = filtrarAbasPorNivel(abasOrigem, "1", "em");
      if (abasNivel1EM.length > 0) return abasNivel1EM;
      const abasNivel9EF = filtrarAbasPorNivel(abasOrigem, "9", "ef");
      if (abasNivel9EF.length > 0) return abasNivel9EF;
      return [];
    }

    if (turmaAlvoFormatada) {
      const filtradas = abasOrigem.filter((aba) => formatarNomeSala(aba) === turmaAlvoFormatada);
      if (filtradas.length > 0) return filtradas;
    }

    // Fallback estrito pelo nível e segmento alvo (nunca vaza abas de outro segmento!)
    if (nivelAlvoDetectado) {
      const segBusca =
        modoExibicaoDescritores === "anterior"
          ? segmentoAtivo
          : infoHistorica.segmentoHistorico || segmentoAtivo;
      const filtradasNivel = filtrarAbasPorNivel(abasOrigem, nivelAlvoDetectado, segBusca);
      if (filtradasNivel.length > 0) return filtradasNivel;
    }

    if (nivelAtualDetectado && nivelAtualDetectado !== nivelAlvoDetectado) {
      const filtradasNivelAtual = filtrarAbasPorNivel(abasOrigem, nivelAtualDetectado, segmentoAtivo);
      if (filtradasNivelAtual.length > 0) return filtradasNivelAtual;
    }

    // Se há nível/segmento configurado na Identificação e nenhuma aba compatível existe, retorna vazio
    // para evitar exibir turmas/descritores do Ensino Fundamental em um plano do Ensino Médio (ou vice-versa).
    if (segmentoAtivo || nivelAtualDetectado) {
      return [];
    }

    return abasOrigem;
  }, [
    todasAbasDiagnostico,
    todasAbasAnteriorDiagnostico,
    infoHistorica.turmaHistorica,
    infoHistorica.turmaAtual,
    infoHistorica.isFundamental1,
    infoHistorica.isTransicaoSegmento,
    infoHistorica.segmentoHistorico,
    infosHistoricasTurmas,
    nivelAlvoDetectado,
    nivelAtualDetectado,
    segmentoAtivo,
    isPrimeiroBimestre,
    modoExibicaoDescritores,
    primeiraTurma,
    deveUsarCoorte9Ano,
    fonteCoorte9Ano.abas,
  ]);

  // Função para formatar o rótulo limpo do seletor: ex: "1ª Série (1A) - 1º Bimestre", "9A - 1º Bimestre (9º Ano EF)" ou "6A - 1º Bimestre"
  const formatarRotuloAba = (aba: string) => {
    const sala = formatarNomeSala(aba);
    const nivel = extrairNivelEscolar(aba);
    const seg = extrairSegmentoEscolar(aba);
    const matchBim = aba.match(/[-–—]\s*([1-4])\s*[Bb]/i);
    let bimStr = data.bimestre || "1º Bimestre";
    if (matchBim) {
      bimStr = `${matchBim[1]}º Bimestre`;
    }
    if (nivel && seg === "em") {
      return `${nivel}ª Série (${sala}) - ${bimStr}`;
    }
    if (ehPrimeiraSerieEM && nivel === "9") {
      return `${sala} - ${bimStr} (9º Ano EF · Coorte anterior)`;
    }
    return `${sala} - ${bimStr}`;
  };

  // 4. Tenta encontrar a aba ideal para a turma e bimestre (e limpa imediatamente quando não há abas compatíveis!)
  useEffect(() => {
    const algumaPlanilhaConectada =
      planilhaConectada || planilhaAnteriorConectada || fonteCoorte9Ano.conectada;
    if (algumaPlanilhaConectada && abasDisponiveis.length > 0) {
      // Preserva a turma escolhida manualmente no seletor se ela continuar disponível,
      // ajustando apenas para a aba do bimestre correspondente dessa mesma turma
      if (abaSelecionada && abasDisponiveis.includes(abaSelecionada)) {
        const sufixo = obterSufixoBimestreRecuperacao(data.bimestre);
        const salaSel = formatarNomeSala(abaSelecionada);
        const abaMesmaSala = abasDisponiveis.find(
          (a) => formatarNomeSala(a) === salaSel && a.toUpperCase().includes(sufixo)
        );
        if (abaMesmaSala && abaMesmaSala !== abaSelecionada) setAbaSelecionada(abaMesmaSala);
        return;
      }

      const sufixoBim = obterSufixoBimestreRecuperacao(data.bimestre);
      const turmaAlvo = deveUsarCoorte9Ano
        ? infoHistorica.turmaHistorica
        : isPrimeiroBimestre
          ? modoExibicaoDescritores === "anterior"
            ? primeiraTurma
            : infoHistorica.turmaHistorica
          : infoHistorica.turmaHistorica;

      const abaEncontrada =
        (turmaAlvo &&
          abasDisponiveis.find((a) => {
            const sala = formatarNomeSala(a);
            return sala === turmaAlvo && a.toUpperCase().includes(sufixoBim);
          })) ||
        (turmaAlvo &&
          abasDisponiveis.find((a) => formatarNomeSala(a) === turmaAlvo)) ||
        abasDisponiveis.find((a) => a.toUpperCase().includes(sufixoBim)) ||
        abasDisponiveis[0];

      if (abaEncontrada && abaEncontrada !== abaSelecionada) {
        setAbaSelecionada(abaEncontrada);
      }
    } else {
      // Sem planilha conectada OU sem nenhuma aba compatível com a série/segmento atual:
      // limpa estados imediatamente para nunca exibir dados residuais de outro segmento (ex.: EF em EM).
      if (abaSelecionada) setAbaSelecionada("");
      setDescritores([]);
      setDescritoresAnterior([]);
      setSelecionadosIds(new Set());
    }
  }, [
    planilhaConectada,
    planilhaAnteriorConectada,
    fonteCoorte9Ano.conectada,
    deveUsarCoorte9Ano,
    abasDisponiveis,
    data.bimestre,
    infoHistorica.turmaHistorica,
    isPrimeiroBimestre,
    modoExibicaoDescritores,
    primeiraTurma,
  ]);

  // 4. Carrega os descritores ao selecionar a aba ou mudar o componente curricular
  useEffect(() => {
    if (!abaSelecionada || !abasDisponiveis.includes(abaSelecionada)) {
      setDescritores([]);
      setSelecionadosIds(new Set());
      return;
    }

    // Identifica qual planilha contém a abaSelecionada respeitando a coorte do 9º Ano e o modo ativo
    let urlParaCarregar = "";
    const prefereAnteriorNo1B =
      isPrimeiroBimestre && modoExibicaoDescritores !== "comparacao";

    if (deveUsarCoorte9Ano && fonteCoorte9Ano.abas.includes(abaSelecionada) && fonteCoorte9Ano.url) {
      urlParaCarregar = fonteCoorte9Ano.url;
    } else if (
      prefereAnteriorNo1B &&
      planilhaAnteriorConectada &&
      todasAbasAnteriorDiagnostico.includes(abaSelecionada)
    ) {
      urlParaCarregar = urlPlanilhaAnterior.trim();
    } else if (planilhaConectada && todasAbasDiagnostico.includes(abaSelecionada)) {
      urlParaCarregar = urlPlanilha.trim();
    } else if (
      planilhaAnteriorConectada &&
      todasAbasAnteriorDiagnostico.includes(abaSelecionada)
    ) {
      urlParaCarregar = urlPlanilhaAnterior.trim();
    }

    if (!urlParaCarregar) {
      setDescritores([]);
      setSelecionadosIds(new Set());
      return;
    }

    let ativo = true;
    // Limpa imediatamente descritores da turma anterior para evitar exibir dados residuais durante o carregamento
    setDescritores([]);
    setSelecionadosIds(new Set());
    setCarregando(true);
    setErroMsg("");

    const permitirFallbackCiencias9Ano = ehPrimeiraSerieEM && Boolean(areaCN);

    carregarDescritoresDaAba(
      abaSelecionada,
      data.componenteCurricular,
      urlParaCarregar,
      { permitirFallbackCiencias9Ano }
    )
      .then((items) => {
        if (!ativo) return;

        // Para 1ª Série (EM) de Química, Física ou Biologia nos 2º–4º Bimestres:
        // se a aba do EM não possuir descritores da disciplina e houver abas de 9º Ano (Ciências), ativa o fallback automaticamente
        if (
          items.length === 0 &&
          ehPrimeiraSerieEM &&
          Boolean(areaCN) &&
          !isPrimeiroBimestre &&
          !deveUsarCoorte9Ano &&
          !usandoFallback9AnoCN &&
          fonteCoorte9Ano.abas.length > 0 &&
          modoExibicaoDescritores !== "anterior"
        ) {
          setUsandoFallback9AnoCN(true);
          return;
        }

        setDescritores(items);

        // Identifica quais itens DESTA SALA ESPECÍFICA já estão presentes no texto
        const salaFormatada = formatarNomeSala(abaSelecionada);
        const mapa = parsearDescritoresDoTexto(data.aprendizagensNaoConsolidadas || "");
        const novosSelecionados = new Set<string>();

        items.forEach((item) => {
          const turmas = mapa.get(item.descricao);
          if (turmas && turmas.some((t) => t.sala === salaFormatada)) {
            novosSelecionados.add(item.id);
          }
        });

        setSelecionadosIds(novosSelecionados);
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });

    return () => {
      ativo = false;
    };
  }, [
    planilhaConectada,
    planilhaAnteriorConectada,
    todasAbasDiagnostico,
    todasAbasAnteriorDiagnostico,
    abasDisponiveis,
    abaSelecionada,
    data.componenteCurricular,
    urlPlanilha,
    urlPlanilhaAnterior,
    isPrimeiroBimestre,
    modoExibicaoDescritores,
    deveUsarCoorte9Ano,
    fonteCoorte9Ano.url,
    fonteCoorte9Ano.abas,
    ehPrimeiraSerieEM,
    areaCN,
    usandoFallback9AnoCN,
  ]);

  // 4.1 Carrega descritores da Planilha do Ano Anterior para a mesma turma/período (ou na planilha atual se compatível)
  useEffect(() => {
    if (!abaSelecionada || !abasDisponiveis.includes(abaSelecionada)) {
      setDescritoresAnterior([]);
      return;
    }

    const abasAntCompativeis = todasAbasAnteriorDiagnostico.filter((a) =>
      abaCompativelComSegmento(a, false)
    );
    const abasAtuCompativeis = todasAbasDiagnostico.filter((a) =>
      abaCompativelComSegmento(a, false)
    );

    const urlFonteAnterior =
      planilhaAnteriorConectada && urlPlanilhaAnterior.trim() && abasAntCompativeis.length > 0
        ? urlPlanilhaAnterior.trim()
        : planilhaConectada && urlPlanilha.trim() && abasAtuCompativeis.length > 0
          ? urlPlanilha.trim()
          : "";

    const abasFonteAnterior =
      planilhaAnteriorConectada && abasAntCompativeis.length > 0
        ? abasAntCompativeis
        : abasAtuCompativeis;

    if (!urlFonteAnterior || abasFonteAnterior.length === 0) {
      setDescritoresAnterior([]);
      return;
    }

    const turmaAtualDaAba = obterTurmaAtualDaAba(abaSelecionada);
    const turmaAnoAnteriorAlvo =
      isPrimeiroBimestre && turmaAtualDaAba
        ? turmaAtualDaAba
        : formatarNomeSala(abaSelecionada);

    const matchBim = abaSelecionada.match(/[-–—]\s*([1-4])\s*[Bb]/i);
    const sufixoBim = matchBim
      ? matchBim[1].toUpperCase() + "B"
      : obterSufixoBimestreRecuperacao(data.bimestre);

    const abaCorrespondenteAnterior =
      abasFonteAnterior.find(
        (a) => formatarNomeSala(a) === turmaAnoAnteriorAlvo && a.toUpperCase().includes(sufixoBim)
      ) ||
      abasFonteAnterior.find((a) => formatarNomeSala(a) === turmaAnoAnteriorAlvo) ||
      "";

    if (!abaCorrespondenteAnterior) {
      setDescritoresAnterior([]);
      return;
    }

    let ativo = true;
    setDescritoresAnterior([]);
    setCarregandoAnterior(true);
    carregarDescritoresDaAba(abaCorrespondenteAnterior, data.componenteCurricular, urlFonteAnterior)
      .then((items) => {
        if (!ativo) return;
        setDescritoresAnterior(items);
      })
      .catch((err) => {
        console.warn("Falha ao carregar descritores do ano anterior:", err);
      })
      .finally(() => {
        if (ativo) setCarregandoAnterior(false);
      });

    return () => {
      ativo = false;
    };
  }, [
    abaSelecionada,
    abasDisponiveis,
    primeiraTurma,
    infosHistoricasTurmas,
    segmentoAtivo,
    planilhaAnteriorConectada,
    urlPlanilhaAnterior,
    todasAbasAnteriorDiagnostico,
    planilhaConectada,
    urlPlanilha,
    todasAbasDiagnostico,
    data.componenteCurricular,
    data.bimestre,
    isPrimeiroBimestre,
  ]);

  // 5. Carrega habilidades históricas do 6º Ano para prevenção pedagógica (quando painel de prevenção for aberto)
  useEffect(() => {
    if (!planilhaConectada || !infoHistorica.isFundamental1 || !painelPrevencaoAberto) {
      return;
    }

    // Procura abas do 6º ano: prioriza na planilha do ano anterior (se conectada) ou na planilha atual
    const urlParaBuscar = planilhaAnteriorConectada && urlPlanilhaAnterior.trim()
      ? urlPlanilhaAnterior.trim()
      : urlPlanilha.trim();

    const abasDisponiveisBusca = planilhaAnteriorConectada && todasAbasAnterior.length > 0
      ? todasAbasAnterior
      : todasAbas;

    const aba6Ano =
      abasDisponiveisBusca.find((a) => formatarNomeSala(a).startsWith("6") && a.toUpperCase().includes("1B")) ||
      abasDisponiveisBusca.find((a) => formatarNomeSala(a).startsWith("6")) ||
      "";

    if (!aba6Ano) {
      setHabilidadesPrevencao([]);
      return;
    }

    let ativo = true;
    setCarregandoPrevencao(true);
    carregarDescritoresDaAba(aba6Ano, data.componenteCurricular, urlParaBuscar)
      .then((items) => {
        if (!ativo) return;
        // Ordena da menor taxa de acerto para a maior e pega as principais habilidades críticas
        const ordenadas = items.sort(
          (a, b) => extrairValorPorcentagem(a.taxaAcerto) - extrairValorPorcentagem(b.taxaAcerto)
        );
        setHabilidadesPrevencao(ordenadas);
      })
      .catch((err) => {
        console.warn("Falha ao carregar habilidades de prevenção do 6º ano:", err);
      })
      .finally(() => {
        if (ativo) setCarregandoPrevencao(false);
      });

    return () => {
      ativo = false;
    };
  }, [planilhaConectada, infoHistorica.isFundamental1, painelPrevencaoAberto, todasAbas, data.componenteCurricular, urlPlanilha]);


  // Estrutura interna para armazenar as seleções: mapa de descritor -> Map<sala, taxa>
  // Para manter compatibilidade com o campo de texto livre e permitir sincronização bidirecional,
  // fornecemos funções utilitárias de parse e formatação do texto.

  // Analisa o texto atual para saber quais salas têm determinado descritor marcado
  const parsearDescritoresDoTexto = (texto: string) => {
    // Mapa: descricao -> array de { sala, taxa }
    const mapa = new Map<string, { sala: string; taxa: string }[]>();
    if (!texto) return mapa;

    const linhas = texto.split("\n");
    linhas.forEach((l) => {
      const linha = l.trim();
      if (!linha) return;

      // Formato agrupado: • [6A: 10,00% | 6C: 8,70%]: Descrição... ou [6º A: 10,00%]
      const matchAgrupado = linha.match(/^•?\s*\[(.*?)\]:\s*(.*)$/);
      if (matchAgrupado) {
        const blocoSalas = matchAgrupado[1];
        const desc = matchAgrupado[2].trim();
        const pares = blocoSalas.split("|");
        const list: { sala: string; taxa: string }[] = [];
        pares.forEach((p) => {
          // ex: "6A: 10,00%" ou "6º A: 10,00%" ou "6A - 10,00%"
          const mPar = p.match(/([^:\-]+)[:\-]\s*([0-9.,]+%?)/);
          if (mPar) {
            const salaRaw = mPar[1].trim();
            const salaPadrao = padronizarNomeTurma(salaRaw);
            list.push({ sala: salaPadrao, taxa: formatarPorcentagem2Casas(mPar[2].trim()) });
          }
        });
        if (list.length > 0) {
          mapa.set(desc, list);
          return;
        }
      }

      // Formato legado: • [Acerto: 10,00% | Sala: 6º A] Descrição
      const matchLegado = linha.match(/^•?\s*\[Acerto:\s*([^|\]]+)\s*\|\s*Sala:\s*([^\]]+)\]\s*(.*)$/i);
      if (matchLegado) {
        const taxa = formatarPorcentagem2Casas(matchLegado[1].trim());
        const sala = padronizarNomeTurma(matchLegado[2].trim());
        const desc = matchLegado[3].trim();
        const existing = mapa.get(desc) || [];
        existing.push({ sala, taxa });
        mapa.set(desc, existing);
        return;
      }
    });

    return mapa;
  };

  // Reconstrói o texto agrupando por descritor
  const formatarMapaParaTexto = (mapa: Map<string, { sala: string; taxa: string }[]>): string => {
    const linhas: string[] = [];
    mapa.forEach((turmas, desc) => {
      if (turmas.length === 0) return;
      // Ordena as turmas por nome (ex: 6º A antes de 6º B)
      turmas.sort((a, b) => a.sala.localeCompare(b.sala, "pt-BR"));
      // Formato: • [6º A: 10,00% | 6º B: 19,44%]: Descrição
      const headerSalas = turmas.map((t) => `${t.sala}: ${t.taxa}`).join(" | ");
      linhas.push(`• [${headerSalas}]: ${desc}`);
    });
    return linhas.join("\n");
  };

  // Alterna o checkbox de um descritor e atualiza a caixa de texto
  const handleToggleDescritor = (item: DescritorHabilidade) => {
    const novosIds = new Set(selecionadosIds);
    const salaFormatada = formatarNomeSala(item.abaOrigem);
    const taxaFmt = formatarPorcentagem2Casas(item.taxaAcerto);
    const mapa = parsearDescritoresDoTexto(data.aprendizagensNaoConsolidadas || "");

    if (novosIds.has(item.id)) {
      novosIds.delete(item.id);
      // Remove a sala deste descritor
      const turmas = mapa.get(item.descricao) || [];
      const turmasFiltradas = turmas.filter((t) => t.sala !== salaFormatada);
      if (turmasFiltradas.length > 0) {
        mapa.set(item.descricao, turmasFiltradas);
      } else {
        mapa.delete(item.descricao);
      }
    } else {
      novosIds.add(item.id);
      const turmas = mapa.get(item.descricao) || [];
      // Se já existia, atualiza taxa; se não, adiciona
      const idx = turmas.findIndex((t) => t.sala === salaFormatada);
      if (idx >= 0) {
        turmas[idx].taxa = taxaFmt;
      } else {
        turmas.push({ sala: salaFormatada, taxa: taxaFmt });
      }
      mapa.set(item.descricao, turmas);
    }

    setSelecionadosIds(novosIds);
    onChange("aprendizagensNaoConsolidadas", formatarMapaParaTexto(mapa));
  };

  // Selecionar todos os descritores filtrados da sala atual (respeitando modo ativo e eventual filtro de foco CN)
  const handleSelectAll = () => {
    const baseAlvo =
      modoExibicaoDescritores === "anterior"
        ? descritoresAnterior
        : descritores.length > 0
          ? descritores
          : descritoresAnterior;
    const listaAlvo =
      filtroAfinidadeCN === "foco" && areaCN && baseAlvo.some((d) => Boolean(d.origemMapeada))
        ? baseAlvo.filter((d) => d.afinidadeArea === areaCN)
        : baseAlvo;
    const novosIds = new Set(selecionadosIds);
    const salaFormatada = formatarNomeSala(abaSelecionada);
    const mapa = parsearDescritoresDoTexto(data.aprendizagensNaoConsolidadas || "");

    listaAlvo.forEach((item) => {
      novosIds.add(item.id);
      const taxaFmt = formatarPorcentagem2Casas(item.taxaAcerto);
      const turmas = mapa.get(item.descricao) || [];
      const idx = turmas.findIndex((t) => t.sala === salaFormatada);
      if (idx >= 0) {
        turmas[idx].taxa = taxaFmt;
      } else {
        turmas.push({ sala: salaFormatada, taxa: taxaFmt });
      }
      mapa.set(item.descricao, turmas);
    });

    setSelecionadosIds(novosIds);
    onChange("aprendizagensNaoConsolidadas", formatarMapaParaTexto(mapa));
  };

  // Limpar seleção apenas da sala atual
  const handleClearSelection = () => {
    const salaFormatada = formatarNomeSala(abaSelecionada);
    const mapa = parsearDescritoresDoTexto(data.aprendizagensNaoConsolidadas || "");

    mapa.forEach((turmas, desc) => {
      const rest = turmas.filter((t) => t.sala !== salaFormatada);
      if (rest.length > 0) {
        mapa.set(desc, rest);
      } else {
        mapa.delete(desc);
      }
    });

    setSelecionadosIds(new Set());
    onChange("aprendizagensNaoConsolidadas", formatarMapaParaTexto(mapa));
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-6">
      {/* Cabeçalho do Módulo */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-amber-50 text-amber-600 rounded-lg">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-800">
              {bimesterTitles.tituloRecuperacao}
            </h2>
            <p className="text-xs text-slate-500">
              Habilidades diagnósticas não consolidadas puxadas da planilha oficial por turma e componente
            </p>
          </div>
        </div>
      </div>

      {/* PAINEL DISCRETO DE SINCRONIZAÇÃO COM A PLANILHA */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
        <div className="px-4 py-3 bg-slate-100/70 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <Layers className="w-4 h-4 text-amber-600" />
            <span>
              Planilha de Diagnóstico • {rotuloNivelCabecalho}
            </span>
            {data.componenteCurricular && (
              <span className="px-2 py-0.5 bg-sky-100 text-sky-800 rounded font-medium text-[11px]">
                Disciplina: {data.componenteCurricular}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setPainelAberto(!painelAberto)}
            className="text-slate-500 hover:text-slate-700 text-xs font-medium flex items-center gap-1"
          >
            <span>{painelAberto ? "Recolher" : "Expandir"}</span>
            {painelAberto ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {painelAberto && (
          <div className="p-4 space-y-4">
            {/* Links das Planilhas Diagnósticas (recolhido por padrão; links empilhados um acima do outro quando expandido) */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setLinksPlanilhasAbertos((v) => !v)}
                className="w-full px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Link className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="font-bold text-slate-800 uppercase text-[11px] tracking-wide">
                    Links das Planilhas de Diagnóstico (EF e EM)
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                      segmentoAtivo === "ef"
                        ? "bg-amber-50 text-amber-800 border-amber-200"
                        : planilhaConectadaEF || planilhaAnteriorConectadaEF
                          ? "bg-sky-50 text-sky-700 border-sky-200"
                          : "bg-slate-100 text-slate-500 border-slate-200"
                    }`}
                  >
                    EF:{" "}
                    {planilhaConectadaEF
                      ? `${todasAbasEF.length} abas`
                      : planilhaAnteriorConectadaEF
                        ? `${todasAbasAnteriorEF.length} abas (ant.)`
                        : "Não conectada"}
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                      segmentoAtivo === "em"
                        ? "bg-amber-50 text-amber-800 border-amber-200"
                        : planilhaConectadaEM || planilhaAnteriorConectadaEM
                          ? "bg-sky-50 text-sky-700 border-sky-200"
                          : "bg-slate-100 text-slate-500 border-slate-200"
                    }`}
                  >
                    EM:{" "}
                    {planilhaConectadaEM
                      ? `${todasAbasEM.length} abas`
                      : planilhaAnteriorConectadaEM
                        ? `${todasAbasAnteriorEM.length} abas (ant.)`
                        : "Não conectada"}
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
                <div className="p-3 border-t border-slate-200/80 bg-slate-50/50 space-y-3">
                  {/* BLOCO 1: ENSINO FUNDAMENTAL (6º ao 9º Ano) */}
                  <div
                    className={`rounded-xl p-3 space-y-2.5 border transition-colors ${
                      segmentoAtivo !== "em"
                        ? "bg-white border-amber-300 ring-1 ring-amber-200/70"
                        : "bg-white border-slate-200"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wide">
                          Ensino Fundamental (6º ao 9º Ano)
                        </span>
                        {segmentoAtivo === "ef" && (
                          <span className="text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-full">
                            Em uso neste plano
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {planilhaConectadaEF && (
                          <span className="text-[10px] font-semibold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-full border border-sky-200">
                            Atual ({todasAbasEF.length} abas)
                          </span>
                        )}
                        {planilhaAnteriorConectadaEF && (
                          <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200">
                            Anterior ({todasAbasAnteriorEF.length} abas)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      {/* EF — Ano Atual */}
                      <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-2.5 space-y-1.5">
                        <label className="block text-[10px] font-bold text-slate-700 uppercase flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-sky-500 inline-block"></span>
                          <span>1. Ano Atual (EF — Vigente):</span>
                        </label>
                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                              <Link className="w-3.5 h-3.5" />
                            </div>
                            <input
                              type="text"
                              value={urlPlanilhaEF}
                              onChange={(e) => {
                                setUrlPlanilhaEF(e.target.value);
                                if (planilhaConectadaEF) setPlanilhaConectadaEF(false);
                              }}
                              placeholder="Link da planilha diagnóstica atual (Ensino Fundamental)"
                              className="w-full pl-8 pr-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500 font-mono text-[11px]"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => conectarPlanilhaSegmento("ef", "atual")}
                            disabled={conectandoPlanilhaEF}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:bg-slate-400 text-white font-semibold rounded-lg text-xs transition-colors whitespace-nowrap shadow-2xs"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${conectandoPlanilhaEF ? "animate-spin" : ""}`} />
                            <span>{conectandoPlanilhaEF ? "..." : planilhaConectadaEF ? "Atualizar" : "Conectar"}</span>
                          </button>
                        </div>
                      </div>

                      {/* EF — Ano Anterior */}
                      <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-2.5 space-y-1.5">
                        <label className="block text-[10px] font-bold text-slate-700 uppercase flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-indigo-500 inline-block"></span>
                          <span>2. Ano Anterior (EF — Histórico / Comparação):</span>
                        </label>
                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                              <Link className="w-3.5 h-3.5" />
                            </div>
                            <input
                              type="text"
                              value={urlPlanilhaAnteriorEF}
                              onChange={(e) => {
                                setUrlPlanilhaAnteriorEF(e.target.value);
                                if (planilhaAnteriorConectadaEF) setPlanilhaAnteriorConectadaEF(false);
                              }}
                              placeholder="Link da planilha do ano anterior (Ensino Fundamental)"
                              className="w-full pl-8 pr-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono text-[11px]"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => conectarPlanilhaSegmento("ef", "anterior")}
                            disabled={conectandoPlanilhaAnteriorEF}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-400 text-white font-semibold rounded-lg text-xs transition-colors whitespace-nowrap shadow-2xs"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${conectandoPlanilhaAnteriorEF ? "animate-spin" : ""}`} />
                            <span>{conectandoPlanilhaAnteriorEF ? "..." : planilhaAnteriorConectadaEF ? "Atualizar" : "Conectar"}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* BLOCO 2: ENSINO MÉDIO (1ª à 3ª Série) */}
                  <div
                    className={`rounded-xl p-3 space-y-2.5 border transition-colors ${
                      segmentoAtivo === "em"
                        ? "bg-white border-amber-300 ring-1 ring-amber-200/70"
                        : "bg-white border-slate-200"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wide">
                          Ensino Médio (1ª à 3ª Série)
                        </span>
                        {segmentoAtivo === "em" && (
                          <span className="text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-full">
                            Em uso neste plano
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {planilhaConectadaEM && (
                          <span className="text-[10px] font-semibold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-full border border-sky-200">
                            Atual ({todasAbasEM.length} abas)
                          </span>
                        )}
                        {planilhaAnteriorConectadaEM && (
                          <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200">
                            Anterior ({todasAbasAnteriorEM.length} abas)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      {/* EM — Ano Atual */}
                      <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-2.5 space-y-1.5">
                        <label className="block text-[10px] font-bold text-slate-700 uppercase flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-sky-500 inline-block"></span>
                          <span>1. Ano Atual (EM — Vigente):</span>
                        </label>
                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                              <Link className="w-3.5 h-3.5" />
                            </div>
                            <input
                              type="text"
                              value={urlPlanilhaEM}
                              onChange={(e) => {
                                setUrlPlanilhaEM(e.target.value);
                                if (planilhaConectadaEM) setPlanilhaConectadaEM(false);
                              }}
                              placeholder="Link da planilha diagnóstica atual (Ensino Médio)"
                              className="w-full pl-8 pr-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500 font-mono text-[11px]"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => conectarPlanilhaSegmento("em", "atual")}
                            disabled={conectandoPlanilhaEM}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:bg-slate-400 text-white font-semibold rounded-lg text-xs transition-colors whitespace-nowrap shadow-2xs"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${conectandoPlanilhaEM ? "animate-spin" : ""}`} />
                            <span>{conectandoPlanilhaEM ? "..." : planilhaConectadaEM ? "Atualizar" : "Conectar"}</span>
                          </button>
                        </div>
                      </div>

                      {/* EM — Ano Anterior */}
                      <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-2.5 space-y-1.5">
                        <label className="block text-[10px] font-bold text-slate-700 uppercase flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-indigo-500 inline-block"></span>
                          <span>2. Ano Anterior (EM — Histórico / Comparação):</span>
                        </label>
                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                              <Link className="w-3.5 h-3.5" />
                            </div>
                            <input
                              type="text"
                              value={urlPlanilhaAnteriorEM}
                              onChange={(e) => {
                                setUrlPlanilhaAnteriorEM(e.target.value);
                                if (planilhaAnteriorConectadaEM) setPlanilhaAnteriorConectadaEM(false);
                              }}
                              placeholder="Link da planilha do ano anterior (Ensino Médio)"
                              className="w-full pl-8 pr-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono text-[11px]"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => conectarPlanilhaSegmento("em", "anterior")}
                            disabled={conectandoPlanilhaAnteriorEM}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-400 text-white font-semibold rounded-lg text-xs transition-colors whitespace-nowrap shadow-2xs"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${conectandoPlanilhaAnteriorEM ? "animate-spin" : ""}`} />
                            <span>{conectandoPlanilhaAnteriorEM ? "..." : planilhaAnteriorConectadaEM ? "Atualizar" : "Conectar"}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* AVISO PEDAGÓGICO: 6º Ano no 1º Bimestre (Transição do Fundamental I / Sem dados do 5A) */}
            {infoHistorica.isFundamental1 && (
              <div className="p-3.5 bg-amber-50/80 border border-amber-300 rounded-xl space-y-2.5 shadow-2xs">
                <div className="flex items-start gap-2.5">
                  <div className="p-1.5 bg-amber-100 text-amber-800 rounded-lg flex-shrink-0 mt-0.5">
                    <Info className="w-4 h-4" />
                  </div>
                  <div className="flex-1">
                    <h4 className="text-xs font-bold text-amber-900">
                      Atenção Pedagógica: Turma de 6º Ano no 1º Bimestre (Transição Fundamental I)
                    </h4>
                    <p className="text-xs text-amber-800 leading-relaxed mt-1">
                      {infoHistorica.motivoAviso}
                    </p>
                    <div className="mt-2 p-2 bg-white/80 rounded-lg border border-amber-200/80 text-[11px] text-amber-900">
                      <strong>Orientação para o planejamento:</strong> Utilize o campo de texto livre abaixo (<em>"Texto de Aprendizagens Não Consolidadas"</em>) para descrever as habilidades prioritárias observadas nas semanas de acolhimento e nivelamento inicial dos estudantes.
                    </div>
                  </div>
                </div>

                {/* BOTÃO E PAINEL DE PREVENÇÃO PEDAGÓGICA HISTÓRICA */}
                <div className="pt-1 border-t border-amber-200/70">
                  <button
                    type="button"
                    onClick={() => setPainelPrevencaoAberto(!painelPrevencaoAberto)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition-all shadow-2xs"
                  >
                    <Target className="w-3.5 h-3.5" />
                    <span>
                      {painelPrevencaoAberto
                        ? "Ocultar Habilidades Críticas Históricas do 6º Ano"
                        : "🎯 Consultar Habilidades Críticas do 6º Ano no Ano Anterior (Prevenção Pedagógica)"}
                    </span>
                    {painelPrevencaoAberto ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {painelPrevencaoAberto && (
                    <div className="mt-2.5 p-3 bg-white border border-amber-300 rounded-xl space-y-2.5 animate-in fade-in duration-150">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-950">
                          <ShieldAlert className="w-4 h-4 text-amber-600" />
                          <span>
                            Dificuldades Históricas do 6º Ano no 1º Bimestre ({data.componenteCurricular || "Disciplina"})
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-medium">
                          Ordenado pelas menores taxas de acerto
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 leading-snug">
                        Estas foram as habilidades com menores conceitos e acertos no 6º ano da escola. Você pode reforçá-las preventivamente para evitar defasagens na turma atual:
                      </p>

                      {carregandoPrevencao ? (
                        <div className="flex items-center gap-2 text-xs text-amber-700 py-2">
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Carregando dados históricos do 6º ano...</span>
                        </div>
                      ) : habilidadesPrevencao.length > 0 ? (
                        <div className="space-y-1.5 divide-y divide-slate-100">
                          {habilidadesPrevencao.slice(0, 10).map((hab) => {
                            const isAdded = (data.aprendizagensNaoConsolidadas || "").includes(
                              hab.descricao
                            );

                            const handleAdicionarFocoPreventivo = () => {
                              const turmaNome = primeiraTurma || "6A";
                              const linha = `• [${turmaNome} (Ação Preventiva - Histórico 6º Ano: ${hab.taxaAcerto})]: ${hab.descricao}`;
                              const textoAtual = (data.aprendizagensNaoConsolidadas || "").trim();
                              if (textoAtual.includes(hab.descricao)) return;
                              const novoTexto = textoAtual ? `${textoAtual}\n${linha}` : linha;
                              onChange("aprendizagensNaoConsolidadas", novoTexto);
                            };

                            return (
                              <div
                                key={hab.id}
                                className="flex items-start gap-2.5 p-2 rounded hover:bg-slate-50 transition-colors pt-2"
                              >
                                <span className="font-bold text-[11px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200 flex-shrink-0 mt-0.5">
                                  {hab.taxaAcerto}
                                </span>

                                <div className="flex-1 min-w-0">
                                  <p className="text-xs text-slate-800 leading-snug">
                                    {hab.descricao}
                                  </p>
                                  {vinculosCurriculoPorDescricao.has((hab.descricao || "").trim()) && (
                                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                      {renderBadgeAulasPrevistas(
                                        vinculosCurriculoPorDescricao.get((hab.descricao || "").trim())
                                      )}
                                    </div>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5 flex-shrink-0">
                                  {hab.linkMaterial && (
                                    <a
                                      href={hab.linkMaterial}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title="Material de Apoio (Coluna E)"
                                      className="p-1 text-amber-700 hover:text-amber-900 bg-amber-50 rounded border border-amber-200"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </a>
                                  )}
                                  {hab.linkQuestao && (
                                    <a
                                      href={hab.linkQuestao}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title="Questão de Referência (Coluna F)"
                                      className="p-1 text-sky-700 hover:text-sky-900 bg-sky-50 rounded border border-sky-200"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </a>
                                  )}

                                  <button
                                    type="button"
                                    onClick={handleAdicionarFocoPreventivo}
                                    disabled={isAdded}
                                    className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-all ${
                                      isAdded
                                        ? "bg-slate-100 text-slate-400 border border-slate-200 cursor-default"
                                        : "bg-sky-600 hover:bg-sky-700 text-white shadow-2xs"
                                    }`}
                                  >
                                    {isAdded ? "Adicionado" : "+ Foco Preventivo"}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 italic py-1">
                          Nenhum dado histórico encontrado para o 6º ano nesta planilha.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* AVISO PEDAGÓGICO: 1ª Série do Ensino Médio no 1º Bimestre (exibido quando não há abas de 9º Ano conectadas) */}
            {infoHistorica.isTransicaoSegmento && !infoHistorica.isFundamental1 && !deveUsarCoorte9Ano && (
              <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl flex items-start gap-2.5 shadow-2xs">
                <div className="p-1.5 bg-indigo-100 text-indigo-700 rounded-lg flex-shrink-0 mt-0.5">
                  <Info className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <h4 className="text-xs font-bold text-indigo-950">
                    Transição para o Ensino Médio — 1ª Série no 1º Bimestre
                  </h4>
                  <p className="text-xs text-indigo-900/90 leading-relaxed mt-0.5">
                    {infoHistorica.motivoAviso}
                  </p>
                </div>
              </div>
            )}

            {/* BANNER INFORMATIVO: Coorte dos 9º Anos (EF) ativa para a 1ª Série (EM) */}
            {deveUsarCoorte9Ano && (
              <div className="p-3 bg-sky-50/80 border border-sky-200 rounded-xl flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                  <p className="text-xs text-sky-950 leading-snug">
                    {areaCN && descritores.some((d) => Boolean(d.origemMapeada)) ? (
                      <>
                        <strong>Base diagnóstica dos 9º Anos (EF):</strong> exibindo descritores de{" "}
                        <strong>CIÊNCIAS</strong> ({fonteCoorte9Ano.origemLabel}) para{" "}
                        <strong>{rotuloAreaCN} — 1ª Série (EM)</strong>.
                      </>
                    ) : (
                      <>
                        <strong>Coorte dos 9º Anos do ano anterior:</strong> exibindo abas dos 9º Anos (
                        {fonteCoorte9Ano.origemLabel}) para a <strong>1ª Série</strong>.
                      </>
                    )}
                  </p>
                </div>

                {areaCN &&
                  descritores.some((d) => Boolean(d.origemMapeada)) &&
                  (() => {
                    const qtdFoco = descritores.filter((d) => d.afinidadeArea === areaCN).length;
                    if (qtdFoco === 0) return null;
                    return (
                      <div className="inline-flex items-center gap-1 bg-white p-0.5 rounded-lg border border-sky-200 shrink-0 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setFiltroAfinidadeCN("todos")}
                          className={`px-2 py-0.5 rounded font-semibold transition-colors cursor-pointer ${
                            filtroAfinidadeCN === "todos"
                              ? "bg-sky-600 text-white"
                              : "text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          Todos de CIÊNCIAS ({descritores.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setFiltroAfinidadeCN("foco")}
                          className={`px-2 py-0.5 rounded font-semibold transition-colors cursor-pointer ${
                            filtroAfinidadeCN === "foco"
                              ? "bg-indigo-600 text-white"
                              : "text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          Foco em {rotuloAreaCN} ({qtdFoco})
                        </button>
                      </div>
                    );
                  })()}
              </div>
            )}

            {/* AVISO: Planilha curricular (Escopo / Prova Paulista) conectada por engano na Sessão 2 */}
            {(planilhaAtualSomenteCurriculo || planilhaAnteriorSomenteCurriculo) && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start gap-2">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    A planilha conectada possui abas de Currículo (Escopo / Prova Paulista), não abas de Diagnóstico por turma.
                  </p>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    Conecte na Sessão 2 a planilha de desempenho diagnóstico por turma (abas como <code className="bg-amber-100 px-1 rounded">1A-1B</code>, <code className="bg-amber-100 px-1 rounded">2A-1B</code> ou <code className="bg-amber-100 px-1 rounded">6A-1B</code>). Planilhas de Escopo e Prova Paulista devem ser conectadas na Sessão 3.
                  </p>
                </div>
              </div>
            )}

            {/* Mensagem de Erro */}
            {erroMsg && (
              <p className="text-xs text-rose-600 bg-rose-50 p-2.5 rounded-lg border border-rose-200">
                {erroMsg}
              </p>
            )}

            {/* Seletor de Turma/Aba e Ações só aparecem DEPOIS de conectar ao menos uma planilha e se houver abas disponíveis */}
            {(planilhaConectada || planilhaAnteriorConectada || fonteCoorte9Ano.conectada) ? (
              abasDisponiveis.length > 0 ? (
                <div className="space-y-3 pt-1 border-t border-slate-200/60">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-600 font-semibold">Turma / Período:</span>
                        <select
                          value={abaSelecionada}
                          onChange={(e) => setAbaSelecionada(e.target.value)}
                          className="px-2.5 py-1.5 bg-white border border-slate-300 rounded font-bold text-slate-800 focus:ring-1 focus:ring-amber-500 focus:outline-none"
                        >
                          {abasDisponiveis.map((aba) => (
                            <option key={aba} value={aba}>
                              {formatarRotuloAba(aba)}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Botões discretos com fundo branco ao lado do seletor: Atual, Anterior, Comparação */}
                      <div className="inline-flex items-center gap-1 bg-white p-0.5 rounded-lg border border-slate-200 shadow-2xs">
                        <button
                          type="button"
                          onClick={() => setModoExibicaoDescritores("atual")}
                          className={`px-2.5 py-1 text-xs rounded font-medium transition-all ${
                            modoExibicaoDescritores === "atual"
                              ? "bg-amber-50 text-amber-800 font-bold border border-amber-300 shadow-2xs"
                              : "bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-transparent"
                          }`}
                        >
                          Atual
                        </button>
                        <button
                          type="button"
                          onClick={() => setModoExibicaoDescritores("anterior")}
                          className={`px-2.5 py-1 text-xs rounded font-medium transition-all ${
                            modoExibicaoDescritores === "anterior"
                              ? "bg-sky-50 text-sky-800 font-bold border border-sky-300 shadow-2xs"
                              : "bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-transparent"
                          }`}
                        >
                          Anterior
                        </button>
                        <button
                          type="button"
                          onClick={() => setModoExibicaoDescritores("comparacao")}
                          className={`px-2.5 py-1 text-xs rounded font-medium transition-all ${
                            modoExibicaoDescritores === "comparacao"
                              ? "bg-slate-100 text-slate-900 font-bold border border-slate-400 shadow-2xs"
                              : "bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-transparent"
                          }`}
                        >
                          Comparação
                        </button>
                      </div>
                    </div>

                    {(modoExibicaoDescritores === "anterior" ? descritoresAnterior : descritores).length > 0 && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleSelectAll}
                          className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded text-[11px] font-semibold transition-colors"
                        >
                          Marcar Todos
                        </button>
                        <button
                          type="button"
                          onClick={handleClearSelection}
                          className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-50 text-slate-500 rounded text-[11px] font-semibold transition-colors"
                        >
                          Desmarcar
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Estado de Carregamento */}
                  {(carregando || (modoExibicaoDescritores !== "atual" && carregandoAnterior)) && (
                    <div className="flex items-center gap-2 text-xs text-amber-700 py-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>
                        Carregando descritores{" "}
                        {modoExibicaoDescritores === "anterior"
                          ? "do ano anterior..."
                          : modoExibicaoDescritores === "comparacao"
                          ? "atuais e do ano anterior..."
                          : `da aba ${abaSelecionada}...`}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                !planilhaAtualSomenteCurriculo &&
                !planilhaAnteriorSomenteCurriculo && (
                  <div className="p-3 bg-slate-100/80 border border-slate-200 rounded-lg text-xs text-slate-700 space-y-1">
                    <p className="font-semibold text-slate-800">
                      Nenhuma aba compatível com {rotuloNivelCabecalho} encontrada na planilha de diagnóstico conectada.
                    </p>
                    {(todasAbasDiagnostico.length > 0 || todasAbasAnteriorDiagnostico.length > 0) && (
                      <p className="text-[11px] text-slate-500">
                        Abas presentes na planilha conectada:{" "}
                        <strong>
                          {Array.from(
                            new Set([...todasAbasDiagnostico, ...todasAbasAnteriorDiagnostico])
                          )
                            .slice(0, 8)
                            .join(", ")}
                          {todasAbasDiagnostico.length + todasAbasAnteriorDiagnostico.length > 8
                            ? "…"
                            : ""}
                        </strong>
                        . Conecte a planilha diagnóstica correspondente ao segmento selecionado na Sessão 1.
                      </p>
                    )}
                  </div>
                )
              )
            ) : (
              !conectandoPlanilha && !conectandoPlanilhaAnterior && !erroMsg && (
                <p className="text-xs text-slate-500 italic py-1">
                  Cole o link da sua planilha acima e clique em <strong>Conectar Planilha</strong> para carregar as salas e habilidades disponíveis.
                </p>
              )
            )}


            {/* LISTA COMPACTA DE DESCRITORES COM CHECKBOX */}
            {!carregando && (
              (() => {
                // Garante que ambas as listas estejam ordenadas da menor taxa de acerto para a maior
                const listaAtualOrdenada = descritores
                  .slice()
                  .sort((a, b) => extrairValorPorcentagem(a.taxaAcerto) - extrairValorPorcentagem(b.taxaAcerto));

                const listaAnteriorOrdenada = descritoresAnterior
                  .slice()
                  .sort((a, b) => extrairValorPorcentagem(a.taxaAcerto) - extrairValorPorcentagem(b.taxaAcerto));

                const temDadosAmbosAnos = listaAtualOrdenada.length > 0 && listaAnteriorOrdenada.length > 0;

                let listaParaExibir: DescritorHabilidade[] = [];
                if (modoExibicaoDescritores === "atual") {
                  listaParaExibir = listaAtualOrdenada;
                } else if (modoExibicaoDescritores === "anterior") {
                  listaParaExibir = listaAnteriorOrdenada;
                } else {
                  // Modo Comparação: se houver lista atual, usa a lista atual;
                  // se o 1º bimestre atual ainda não tiver dados, usa a lista anterior como referência para comparação
                  listaParaExibir = listaAtualOrdenada.length > 0 ? listaAtualOrdenada : listaAnteriorOrdenada;
                }

                // Aplica filtro opcional de afinidade (Química / Física / Biologia) quando os descritores vieram de Ciências (9º Ano EF)
                if (
                  filtroAfinidadeCN === "foco" &&
                  areaCN &&
                  listaParaExibir.some((d) => Boolean(d.origemMapeada))
                ) {
                  const filtradosCN = listaParaExibir.filter((d) => d.afinidadeArea === areaCN);
                  if (filtradosCN.length > 0) {
                    listaParaExibir = filtradosCN;
                  }
                }

                // Normalizador consistente: minúsculas, sem acentos, sem pontuações, espaços simples
                const normalizarChave = (txt: string) => {
                  if (!txt) return "";
                  return txt
                    .toLowerCase()
                    .normalize("NFD")
                    .replace(/[\u0300-\u036f]/g, "")
                    .replace(/[^a-z0-9]/g, " ")
                    .replace(/\s+/g, " ")
                    .trim();
                };

                // Extrai código de habilidade oficial (EF, EM, SAEB/SARESP ou ENEM/Provão Paulista)
                const extrairCodigoHabilidade = (txt: string) => {
                  if (!txt) return null;
                  const m = txt.match(
                    /\b(EF\d{2}[A-Z]{2}\d{2}[A-Z]?|EM\d{2}[A-Z]{2,3}\d{2,3}[A-Z]?|D\d{1,3}[A-Z]?|H\d{1,3}[A-Z]?)\b/i
                  );
                  return m ? m[1].toUpperCase() : null;
                };

                // Mapeia descritores do ano anterior:
                // 1. Por código de habilidade único (se presente e não ambíguo)
                const mapaPorCodigo = new Map<string, DescritorHabilidade>();
                const codigosDuplicados = new Set<string>();

                // 2. Por descrição normalizada
                const mapaPorChave = new Map<string, DescritorHabilidade>();
                // 3. Por descrição pura trim
                const mapaTextoPuro = new Map<string, DescritorHabilidade>();

                listaAnteriorOrdenada.forEach((d) => {
                  const textoLimpo = (d.descricao || "").trim();
                  if (textoLimpo) {
                    mapaTextoPuro.set(textoLimpo, d);
                  }

                  const chave = normalizarChave(d.descricao);
                  if (chave) {
                    mapaPorChave.set(chave, d);
                  }

                  const cod = extrairCodigoHabilidade(d.descricao);
                  if (cod) {
                    if (mapaPorCodigo.has(cod)) {
                      codigosDuplicados.add(cod);
                    } else {
                      mapaPorCodigo.set(cod, d);
                    }
                  }
                });

                // Remove códigos ambíguos para evitar correspondências falsas
                codigosDuplicados.forEach((cod) => mapaPorCodigo.delete(cod));

                // Função auxiliar para encontrar o descritor correspondente do ano anterior:
                // No modo comparação, ambos começam ordenados do menor para o maior percentual (posição 0 com 0, 1 com 1, etc.)
                const buscarCorrespondenteAnterior = (
                  itemAtual: DescritorHabilidade,
                  indiceOrdenado: number
                ): DescritorHabilidade | undefined => {
                  // Se o índice ordinal estiver dentro dos limites da lista anterior ordenada,
                  // alinha exatamente na mesma posição de menor para maior (1º menor com 1º menor, etc.)
                  if (indiceOrdenado >= 0 && indiceOrdenado < listaAnteriorOrdenada.length) {
                    return listaAnteriorOrdenada[indiceOrdenado];
                  }

                  const textoAtual = (itemAtual.descricao || "").trim();
                  if (mapaTextoPuro.has(textoAtual)) {
                    return mapaTextoPuro.get(textoAtual);
                  }

                  const chaveAtual = normalizarChave(textoAtual);
                  if (chaveAtual && mapaPorChave.has(chaveAtual)) {
                    return mapaPorChave.get(chaveAtual);
                  }

                  return undefined;
                };

                if (listaParaExibir.length === 0) {
                  if (modoExibicaoDescritores === "anterior") {
                    return (
                      <p className="text-xs text-slate-500 italic py-2">
                        {planilhaAnteriorConectada
                          ? "Nenhum descritor correspondente encontrado para esta turma na planilha do ano anterior."
                          : "Conecte a 'Planilha do Ano Anterior' no painel acima para visualizar os descritores do ano anterior."}
                      </p>
                    );
                  }
                  return null;
                }

                return (
                  <div className="space-y-1.5 divide-y divide-slate-100">
                    {listaParaExibir.map((item, index) => {
                        const isChecked = selecionadosIds.has(item.id);
                        const itemAnterior = buscarCorrespondenteAnterior(item, index);

                        return (
                          <div
                            key={item.id}
                            onClick={() => handleToggleDescritor(item)}
                            className={`flex items-start gap-2.5 p-2 rounded cursor-pointer transition-colors ${
                              isChecked
                                ? "bg-amber-50/70 border border-amber-200/80"
                                : "hover:bg-slate-100/70 border border-transparent"
                            }`}
                          >
                            <button
                              type="button"
                              className="mt-0.5 text-amber-600 flex-shrink-0"
                            >
                              {isChecked ? (
                                <CheckSquare className="w-4 h-4" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-400" />
                              )}
                            </button>

                            <div className="flex-1 min-w-0">
                              <p className="text-xs text-slate-800 leading-snug">
                                {item.descricao}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 mt-1 text-[10px]">
                                {modoExibicaoDescritores === "atual" && (
                                  <span className="font-semibold text-amber-700 bg-amber-100/60 px-1.5 py-0.5 rounded">
                                    {item.taxaAcerto} acerto
                                  </span>
                                )}

                                {modoExibicaoDescritores === "anterior" && (
                                  <span className="font-bold text-white bg-sky-600 px-2 py-0.5 rounded shadow-2xs">
                                    Anterior: {item.taxaAcerto}
                                  </span>
                                )}

                                {modoExibicaoDescritores === "comparacao" && (
                                  <div className="flex items-center gap-1.5">
                                    {/* Targeta Laranja para o Atual */}
                                    {temDadosAmbosAnos ? (
                                      <span className="font-bold text-white bg-amber-500 px-2 py-0.5 rounded shadow-2xs">
                                        Atual: {item.taxaAcerto}
                                      </span>
                                    ) : listaAtualOrdenada.length > 0 ? (
                                      <span className="font-bold text-white bg-amber-500 px-2 py-0.5 rounded shadow-2xs">
                                        Atual: {item.taxaAcerto}
                                      </span>
                                    ) : (
                                      <span className="font-bold text-amber-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded text-[10px]" title="Aguardando aplicação ou tabulação dos dados da turma deste ano">
                                        Atual: Aguardando
                                      </span>
                                    )}

                                    {/* Targeta Azul para o Anterior */}
                                    {temDadosAmbosAnos ? (
                                      itemAnterior ? (
                                        <span className="font-bold text-white bg-sky-600 px-2 py-0.5 rounded shadow-2xs" title={`Correspondência anterior: ${itemAnterior.taxaAcerto}`}>
                                          Anterior: {itemAnterior.taxaAcerto}
                                        </span>
                                      ) : (
                                        <span className="font-medium text-slate-500 bg-slate-200 px-2 py-0.5 rounded text-[9px]">
                                          Anterior: Aguardando
                                        </span>
                                      )
                                    ) : listaAnteriorOrdenada.length > 0 ? (
                                      <span className="font-bold text-white bg-sky-600 px-2 py-0.5 rounded shadow-2xs" title={`Histórico do ano anterior: ${item.taxaAcerto}`}>
                                        Anterior: {item.taxaAcerto}
                                      </span>
                                    ) : (
                                      <span className="font-bold text-sky-900 bg-sky-100 border border-sky-300 px-2 py-0.5 rounded text-[10px]">
                                        Anterior: Aguardando
                                      </span>
                                    )}
                                  </div>
                                )}

                                {item.anoEscolar && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 font-semibold">
                                    {item.anoEscolar}
                                  </span>
                                )}
                                <span className="text-slate-500 font-medium">{item.componente}</span>
                                {renderBadgeAulasPrevistas(
                                  vinculosCurriculoPorDescricao.get((item.descricao || "").trim())
                                )}
                                {item.origemMapeada && areaCN && item.afinidadeArea === areaCN && (
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold">
                                    Foco em {rotuloAreaCN}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Botões com o símbolo do Olho para visualizar Material (Coluna E) e Questão (Coluna F) */}
                            <div className="flex items-center gap-1.5 flex-shrink-0 mt-0.5">
                              {/* Coluna E: Material */}
                              {item.linkMaterial ? (
                                <a
                                  href={item.linkMaterial}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  title="Visualizar Material Pedagógico (Coluna E)"
                                  className="flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:text-amber-900 bg-amber-50 hover:bg-amber-100/90 px-2 py-0.5 rounded border border-amber-200 transition-all shadow-2xs hover:shadow-xs"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">Material</span>
                                </a>
                              ) : (
                                <span
                                  title="Sem Material Pedagógico (Coluna E)"
                                  className="flex items-center gap-1 text-[11px] text-slate-300 px-1 py-0.5 opacity-40 cursor-not-allowed"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">Material</span>
                                </span>
                              )}

                              {/* Coluna F: Questão */}
                              {item.linkQuestao ? (
                                <a
                                  href={item.linkQuestao}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  title="Visualizar Questão de Referência (Coluna F)"
                                  className="flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:text-sky-900 bg-sky-50 hover:bg-sky-100/90 px-2 py-0.5 rounded border border-sky-200 transition-all shadow-2xs hover:shadow-xs"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">Questão</span>
                                </a>
                              ) : (
                                <span
                                  title="Sem Questão cadastrada (Coluna F)"
                                  className="flex items-center gap-1 text-[11px] text-slate-300 px-1 py-0.5 opacity-40 cursor-not-allowed"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">Questão</span>
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                );
              })()
            )}

            {!carregando &&
              !(modoExibicaoDescritores !== "atual" && carregandoAnterior) &&
              (modoExibicaoDescritores === "atual"
                ? descritores.length === 0
                : modoExibicaoDescritores === "comparacao"
                  ? descritores.length === 0 && descritoresAnterior.length === 0
                  : false) &&
              !erroMsg &&
              !infoHistorica.isFundamental1 &&
              abasDisponiveis.length > 0 && (
                <p className="text-xs text-slate-500 italic py-2">
                  Nenhum descritor encontrado nesta aba para o componente curricular selecionado (
                  {data.componenteCurricular || "não definido"}).
                </p>
              )}
          </div>
        )}
      </div>

      {/* Caixa de Texto que migra para o DOCX */}
      <div>
        <label className="block text-xs font-semibold text-slate-600 uppercase mb-2">
          Texto de Aprendizagens Não Consolidadas:
        </label>
        <textarea
          rows={8}
          value={data.aprendizagensNaoConsolidadas}
          onChange={(e) => onChange("aprendizagensNaoConsolidadas", e.target.value)}
          placeholder="Selecione os descritores nos checkboxes acima ou digite aqui..."
          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none transition-all text-sm leading-relaxed"
        />
        <p className="text-[11px] text-slate-400 mt-1">
          Dica: Os descritores marcados nos checkboxes acima alimentam este campo automaticamente, permitindo que você adicione anotações ou edite o texto livremente.
        </p>
      </div>
    </div>
  );
};
