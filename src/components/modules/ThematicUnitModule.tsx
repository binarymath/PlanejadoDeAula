import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  BookOpen,
  Layers,
  CheckSquare,
  Square,
  ChevronDown,
  ChevronUp,
  Link,
  CheckCircle2,
  RefreshCw,
  ArrowUpRight,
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
  formatarGrupoAprendizagemParaTexto,
  formatarResumoProvaPaulistaParaCopia,
  extrairListaHabilidades,
} from "../../services/curriculumService";

import { STORAGE_KEYS } from "../../services/configLinksService";

const STORAGE_CURRICULO_URL_KEY = STORAGE_KEYS.CURRICULO;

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

function chaveDescritor(d: DescritorProvaPaulista): string {
  return `${d.prioridade}|${d.codigo || ""}|${d.descricao}`;
}

export const ThematicUnitModule: React.FC<ThematicUnitModuleProps> = ({
  data,
  onChange,
}) => {
  const bimesterTitles = getBimesterTitles(data.bimestre);

  // Link da planilha do professor
  const [urlPlanilha, setUrlPlanilha] = useState<string>(() => {
    return localStorage.getItem(STORAGE_CURRICULO_URL_KEY) || "";
  });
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
  const [copiadoResumo, setCopiadoResumo] = useState<boolean>(false);
  const [painelAberto, setPainelAberto] = useState<boolean>(true);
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

  // Ano e bimestre selecionados
  const anoEscolarAtivo =
    data.anoEscolar || (data.turmas && data.turmas.length > 0 && data.turmas[0].nome ? data.turmas[0].nome : "");
  const bimestreAtivo = data.bimestre || "";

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
    setRevisoesAbertas(false);
    setFiltroPP("todas");
  };

  const handleConectarPlanilha = async (
    urlParaConectar?: string,
    forcarAtualizacao = false
  ) => {
    const requisicaoAtual = ++requisicaoCurriculoRef.current;
    const url = (urlParaConectar ?? urlPlanilha).trim();
    const componente = data.componenteCurricular.trim();

    if (!url) {
      setErroMsg("Por favor, cole o link da sua planilha de Currículo/Conteúdos.");
      limparDadosCarregados();
      return;
    }

    // Persiste o link assim que informado para que a Identificação descubra as abas Escopo mesmo antes de escolher a disciplina
    const urlAnterior = localStorage.getItem(STORAGE_CURRICULO_URL_KEY) || "";
    if (urlAnterior !== url) {
      localStorage.setItem(STORAGE_CURRICULO_URL_KEY, url);
      window.dispatchEvent(new Event("storage_links_updated"));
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

      const resultado = await obterCurriculoEscopoDetalhado(
        anoEscolarAtivo,
        bimestreAtivo,
        url,
        componente,
        { forcarAtualizacao }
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
      setResumoProvaPaulista(resultado.possuiProvaPaulista ? resultado.provaPaulista || null : null);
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
      localStorage.setItem(STORAGE_CURRICULO_URL_KEY, url);
      if (/escopo/i.test(resultado.abaUtilizada)) {
        localStorage.setItem(STORAGE_KEYS.CURRICULO_ESCOPO, url);
      }
      if (urlAnterior !== url || forcarAtualizacao) {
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
      handleConectarPlanilha(urlPlanilha.trim(), false);
    }
  }, [anoEscolarAtivo, bimestreAtivo, data.componenteCurricular]);

  // Ouvir atualizações de links (ex: via modal JSON ou troca de disciplina)
  useEffect(() => {
    const handleStorageChange = () => {
      const novaUrl = localStorage.getItem(STORAGE_CURRICULO_URL_KEY) || "";
      if (novaUrl !== urlPlanilha) {
        setUrlPlanilha(novaUrl);
        if (novaUrl.trim()) {
          handleConectarPlanilha(novaUrl.trim(), false);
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
  }, [urlPlanilha, anoEscolarAtivo, bimestreAtivo, data.componenteCurricular]);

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

  // Formata o conjunto de AEs selecionadas conforme as opções ativas
  const formatarGruposParaTexto = (
    selecionados: Set<string>,
    opcoes: OpcoesFormatacaoObjetos = opcoesFormatacao
  ): string => {
    const blocos: string[] = [];

    gruposAE.forEach((g) => {
      if (selecionados.has(g.id)) {
        blocos.push(formatarGrupoAprendizagemParaTexto(g, opcoes));
      }
    });

    return blocos.join("\n");
  };

  const abrirModalGrupo = (
    grupo: GrupoAprendizagemEssencial,
    descritorInicial?: DescritorProvaPaulista
  ) => {
    setGrupoDetalhes(grupo);
    setDescritorModalSelecionado(descritorInicial ? chaveDescritor(descritorInicial) : null);
    setCopiadoResumo(false);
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

  useEffect(() => {
    if (!grupoDetalhes) return;
    const fecharComEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setGrupoDetalhes(null);
    };
    window.addEventListener("keydown", fecharComEscape);
    return () => window.removeEventListener("keydown", fecharComEscape);
  }, [grupoDetalhes]);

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

  const aulasModalVisiveis = useMemo(() => {
    if (!grupoDetalhes) return [];
    if (!descritorModalSelecionado) return grupoDetalhes.aulas;
    return grupoDetalhes.aulas.filter((aula) =>
      aula.descritoresProvaPaulista?.some(
        (v) => chaveDescritor(v.descritor) === descritorModalSelecionado
      )
    );
  }, [grupoDetalhes, descritorModalSelecionado]);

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

  const temProvaPaulista = Boolean(resumoProvaPaulista);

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
                  ? ` · Prova Paulista: ${resumoProvaPaulista.totalQuestoesProva} questões`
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
            {/* Link da Planilha */}
            <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
              <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wide">
                {temProvaPaulista
                  ? "Link da Planilha Google (Escopo + Prova Paulista)"
                  : "Link da Planilha Google (Escopo Curricular)"}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                    <Link className="w-3.5 h-3.5" />
                  </div>
                  <input
                    type="text"
                    value={urlPlanilha}
                    onChange={(e) => {
                      setUrlPlanilha(e.target.value);
                      if (planilhaConectada) setPlanilhaConectada(false);
                    }}
                    placeholder="Cole aqui o link da planilha (ex: https://docs.google.com/spreadsheets/d/...)"
                    className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-400 font-mono text-[11px]"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => handleConectarPlanilha(undefined, true)}
                  disabled={conectandoPlanilha}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 bg-slate-800 hover:bg-slate-900 disabled:bg-slate-400 text-white font-semibold rounded-md text-xs transition-colors whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${conectandoPlanilha ? "animate-spin" : ""}`} />
                  <span>{conectandoPlanilha ? "Conectando..." : planilhaConectada ? "Atualizar Planilha" : "Conectar Planilha"}</span>
                </button>
              </div>

              {/* Status limpo em linha única */}
              {planilhaConectada && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] text-slate-600">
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
                          Prova Paulista:{" "}
                          <strong className="text-slate-800">{resumoProvaPaulista.abaUtilizada}</strong>{" "}
                          ({resumoProvaPaulista.totalQuestoesProva} questões · {gruposComPP.length}{" "}
                          {gruposComPP.length === 1 ? "AE vinculada" : "AEs vinculadas"})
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
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
                    Peso na Prova Paulista ({resumoProvaPaulista.totalQuestoesProva} questões) — clique para inspecionar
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

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {gruposComPP.map((g) => {
                    const pp = g.provaPaulista!;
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
                            {pp.questoes} {pp.questoes === 1 ? "questão" : "questões"} ({pp.percentualProva}%)
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-slate-700 rounded-full transition-all"
                            style={{ width: `${Math.min(100, Math.max(4, pp.percentualProva))}%` }}
                          />
                        </div>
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
              <div className="max-h-96 overflow-y-auto space-y-2 pr-1">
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
                                Prova Paulista: {pp.questoes} {pp.questoes === 1 ? "questão" : "questões"} ({pp.percentualProva}%)
                              </span>
                            ) : gruposComPP.length > 0 ? (
                              <span className="text-slate-400 px-1">
                                Fora da Prova Paulista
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
                    <ol className="space-y-2 max-h-56 overflow-y-auto pr-1">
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

      {/* Card Modal Unificado: Prova Paulista + Descritores (esquerda) e Aulas do Escopo ligadas (direita) */}
      {grupoDetalhes && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setGrupoDetalhes(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="aprendizagem-modal-title"
            className="bg-white rounded-xl w-full max-w-[min(94vw,76rem)] shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
          >
            {/* Cabeçalho do Modal com Métricas Claras */}
            <header className="px-5 py-4 bg-white border-b border-slate-200 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <p className="text-[11px] font-medium text-slate-500">
                    {abaUtilizada ? `${abaUtilizada} · ` : ""}
                    {data.componenteCurricular || "Componente curricular"}
                    {anoEscolarAtivo ? ` · ${anoEscolarAtivo}` : ""}
                    {bimestreAtivo ? ` · ${bimestreAtivo}` : ""}
                  </p>
                  <h2 id="aprendizagem-modal-title" className="text-base font-bold leading-snug text-slate-900">
                    {grupoDetalhes.aprendizagemEssencial}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setGrupoDetalhes(null)}
                  aria-label="Fechar detalhes"
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Faixa de Resumo Rápido */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 bg-slate-100 text-slate-800 rounded-md font-semibold">
                    {grupoDetalhes.aulas.length}{" "}
                    {grupoDetalhes.aulas.length === 1 ? "aula no Escopo" : "aulas no Escopo"}
                  </span>

                  {grupoDetalhes.provaPaulista ? (
                    <span className="inline-flex items-center gap-2 px-2.5 py-1 bg-slate-100 text-slate-800 rounded-md font-semibold">
                      <span>
                        Prova Paulista: {grupoDetalhes.provaPaulista.questoes} de{" "}
                        {grupoDetalhes.provaPaulista.totalQuestoesProva} questões (
                        {grupoDetalhes.provaPaulista.percentualProva}%)
                      </span>
                      <span className="hidden sm:inline-block w-16 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <span
                          className="block h-full bg-slate-700 rounded-full"
                          style={{
                            width: `${Math.min(100, Math.max(6, grupoDetalhes.provaPaulista.percentualProva))}%`,
                          }}
                        />
                      </span>
                    </span>
                  ) : temProvaPaulista ? (
                    <span className="px-2.5 py-1 bg-slate-50 border border-slate-200 text-slate-500 rounded-md">
                      Fora da matriz da Prova Paulista
                    </span>
                  ) : null}

                  {descritoresModal.length > 0 && (
                    <span className="px-2.5 py-1 bg-slate-50 border border-slate-200 text-slate-700 rounded-md font-medium">
                      {descritoresModal.length}{" "}
                      {descritoresModal.length === 1 ? "descritor" : "descritores"}
                    </span>
                  )}
                </div>

                {grupoDetalhes.provaPaulista && (
                  <button
                    type="button"
                    onClick={handleCopiarResumoPP}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-md text-xs font-semibold transition-colors"
                  >
                    {copiadoResumo ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-slate-800" />
                        <span>Resumo copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-slate-500" />
                        <span>Copiar resumo da Prova Paulista</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </header>

            {/* Corpo do Modal: 2 Colunas Integradas (Prova Paulista à esquerda + Aulas à direita) */}
            <div className="flex-1 overflow-y-auto bg-slate-50/60 p-5">
              <div
                className={
                  grupoDetalhes.provaPaulista
                    ? "grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
                    : "space-y-5"
                }
              >
                {/* Coluna Esquerda: Prova Paulista, Descritores (filtro interativo) e Conteúdos Avaliados */}
                {grupoDetalhes.provaPaulista && (
                  <aside className="lg:col-span-5 lg:sticky lg:top-0 space-y-4">
                    <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                        <div>
                          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                            Descritores da Prova Paulista
                          </h3>
                          {descritoresModal.length > 0 && (
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Clique em um descritor para filtrar as aulas ao lado
                            </p>
                          )}
                        </div>
                        {descritorModalSelecionado && (
                          <button
                            type="button"
                            onClick={() => setDescritorModalSelecionado(null)}
                            className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 underline underline-offset-2"
                          >
                            Ver todos
                          </button>
                        )}
                      </div>

                      {descritoresModal.length > 0 ? (
                        <ul className="space-y-2">
                          {descritoresModal.map((desc, idx) => {
                            const chave = chaveDescritor(desc);
                            const ativo = descritorModalSelecionado === chave;
                            const qtdAulasDiretas = grupoDetalhes.aulas.filter((a) =>
                              a.descritoresProvaPaulista?.some(
                                (v) => chaveDescritor(v.descritor) === chave && v.tipoVinculo === "direto"
                              )
                            ).length;

                            return (
                              <li key={`${chave}-${idx}`}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDescritorModalSelecionado((atual) =>
                                      atual === chave ? null : chave
                                    )
                                  }
                                  aria-pressed={ativo}
                                  className={`w-full text-left p-3 rounded-lg border transition-all space-y-1.5 ${
                                    ativo
                                      ? "bg-slate-100 border-slate-500 ring-1 ring-slate-300"
                                      : "bg-slate-50/50 border-slate-200 hover:bg-slate-50 hover:border-slate-300"
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className={`w-2 h-2 rounded-full ${COR_PONTO_PRIORIDADE[desc.prioridade]}`}
                                      />
                                      <span className="text-[11px] font-semibold text-slate-600">
                                        {ROTULO_PRIORIDADE[desc.prioridade]}
                                      </span>
                                    </div>
                                    <span className="text-[10px] font-medium text-slate-500">
                                      {qtdAulasDiretas > 0
                                        ? `${qtdAulasDiretas} ${qtdAulasDiretas === 1 ? "aula direta" : "aulas diretas"}`
                                        : "Toda a AE"}
                                    </span>
                                  </div>

                                  <div className="flex items-start gap-2">
                                    {desc.codigo && (
                                      <span className="font-mono text-[11px] font-bold text-slate-900 bg-white border border-slate-200 px-1.5 py-0.5 rounded shrink-0">
                                        {desc.nivel ? `${desc.nivel} · ` : ""}
                                        {desc.codigo}
                                      </span>
                                    )}
                                    <p className="text-xs text-slate-700 leading-relaxed">
                                      {desc.descricao}
                                    </p>
                                  </div>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="text-xs text-slate-500 leading-relaxed">
                          Esta disciplina não possui descritores SAEB/SARESP vinculados nesta matriz. Utilize os <strong>Conteúdos Avaliados</strong> abaixo para orientar o foco das aulas.
                        </p>
                      )}
                    </div>

                    {/* Conteúdos Avaliados na Prova Paulista */}
                    {grupoDetalhes.provaPaulista.conteudosAvaliados.length > 0 && (
                      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800 pb-2 border-b border-slate-100">
                          Conteúdos Avaliados ({grupoDetalhes.provaPaulista.conteudosAvaliados.length})
                        </h3>
                        <ul className="space-y-1.5">
                          {grupoDetalhes.provaPaulista.conteudosAvaliados.map((item, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-2 text-xs text-slate-700 leading-relaxed"
                            >
                              <span className="text-slate-400 mt-0.5">•</span>
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </aside>
                )}

                {/* Coluna Direita: Aulas do Escopo (com descritores vinculados em cada aula) */}
                <div className={grupoDetalhes.provaPaulista ? "lg:col-span-7 space-y-4" : "space-y-4"}>
                  <section className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                        Aulas do Escopo ({aulasModalVisiveis.length}
                        {descritorModalSelecionado ? ` de ${grupoDetalhes.aulas.length}` : ""})
                      </h3>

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
                            onClick={() => setDescritorModalSelecionado(null)}
                            aria-label="Limpar filtro de descritor"
                            className="text-slate-600 hover:text-slate-900 ml-0.5"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      )}
                    </div>

                    {aulasModalVisiveis.length > 0 ? (
                      <ol className="space-y-2.5">
                        {aulasModalVisiveis.map((aula, index) => {
                          const vinculos = aula.descritoresProvaPaulista || [];
                          const temDiretos = vinculos.some((v) => v.tipoVinculo === "direto");

                          return (
                            <li
                              key={`${aula.numero}-${index}`}
                              className="p-3.5 bg-white border border-slate-200 rounded-xl space-y-2"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-slate-800 text-[11px] bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                                  Aula {aula.numero}
                                </span>
                                {aula.titulo && (
                                  <span className="font-semibold text-slate-900 text-sm">
                                    {aula.titulo}
                                  </span>
                                )}
                                {aula.compartilhadaCom && aula.compartilhadaCom.length > 0 && (
                                  <span className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded">
                                    Também em {aula.compartilhadaCom.join(", ")}
                                  </span>
                                )}
                              </div>

                              {/* Descritores vinculados à aula */}
                              {vinculos.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[11px] font-medium text-slate-500">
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
                                        onClick={() =>
                                          setDescritorModalSelecionado((atual) =>
                                            atual === chave ? null : chave
                                          )
                                        }
                                        title={`${ROTULO_PRIORIDADE[d.prioridade]} (${v.tipoVinculo === "direto" ? "vínculo direto com esta aula" : "herdado da AE"}) — ${d.textoOriginal}`}
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium transition-colors ${
                                          destacado
                                            ? "bg-slate-800 text-white border-slate-800"
                                            : v.tipoVinculo === "direto"
                                              ? "bg-slate-50 text-slate-800 border-slate-300 hover:bg-slate-100"
                                              : "bg-white text-slate-500 border-slate-200 hover:bg-slate-50"
                                        }`}
                                      >
                                        <span
                                          className={`w-1.5 h-1.5 rounded-full ${
                                            destacado ? "bg-white" : COR_PONTO_PRIORIDADE[d.prioridade]
                                          }`}
                                        />
                                        <span>P{d.prioridade}</span>
                                        {d.codigo && <span className="font-mono font-semibold">{d.codigo}</span>}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              {aula.conteudosAvaliadosVinculados &&
                                aula.conteudosAvaliadosVinculados.length > 0 && (
                                  <div className="p-2 bg-slate-50 border border-slate-200/80 rounded-md text-[11px] text-slate-600 space-y-0.5">
                                    <span className="font-semibold text-slate-700">
                                      Foco avaliado na Prova Paulista nesta aula:
                                    </span>{" "}
                                    <span>{aula.conteudosAvaliadosVinculados.join("; ")}</span>
                                  </div>
                                )}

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
                                  <span className="text-[11px] font-medium text-slate-500">Habilidades:</span>
                                  {aula.habilidades.map((hab, idxHab) => (
                                    <span
                                      key={`${hab}-${idxHab}`}
                                      className="px-1.5 py-0.2 bg-slate-50 text-slate-600 border border-slate-200 rounded text-[10px] font-mono"
                                    >
                                      {hab}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ol>
                    ) : (
                      <p className="text-xs text-slate-500 bg-white border border-slate-200 rounded-lg p-4">
                        Nenhuma aula corresponde ao descritor selecionado.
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

                      {grupoDetalhes.descritoresSaresp.length > 0 && (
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

            {/* Rodapé com ação direta de incluir/remover no Guia + Fechar */}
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

              <button
                type="button"
                onClick={() => setGrupoDetalhes(null)}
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
