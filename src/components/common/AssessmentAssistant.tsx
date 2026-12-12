import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Sparkles,
  Printer,
  Copy,
  Check,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Target,
  BookOpen,
  RotateCcw,
  CheckCircle2,
  Compass,
  Pencil,
  ImagePlus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Plus,
  X,
  Upload,
  List,
  LayoutGrid,
  BarChart3,
} from "lucide-react";
import { LessonPlanState } from "../../types/lessonPlan";
import {
  AvaliacaoDiagnosticaGerada,
  FormatoQuestoesAvaliacao,
  ModoAvaliacao,
  QuestaoAvaliacao,
  ResumoBaseProvaPaulistaAvaliacao,
  gerarRecursoVisualParaQuestao,
  gerarSugestaoAvaliacaoGradual,
  montarContextoObjetosDoEscopo,
  montarContextoProvaPaulistaParaAvaliacao,
} from "../../services/geminiAssessmentService";
import {
  QuestionVisualSupport,
  formatarRecursoVisualParaTexto,
  renderizarRecursoVisualHtmlParaImpressao,
} from "./QuestionVisualSupport";
import { obterGeminiApiKey } from "../../services/geminiScheduleService";
import {
  GrupoAprendizagemEssencial,
  ResumoProvaPaulista,
  agruparPorAprendizagemEssencial,
  obterCurriculoEscopoDetalhado,
  obterResumoProvaPaulistaDireto,
  vincularProvaPaulistaAosGrupos,
} from "../../services/curriculumService";
import {
  aplicarDisciplinaSelecionada,
  obterTodasUrlsCurriculoConfiguradas,
  obterUrlCurriculoPorSegmento,
  obterUrlProvaPaulistaPorSegmento,
} from "../../services/configLinksService";
import { extrairSegmentoEscolar } from "../../services/googleSheetsService";

interface AssessmentAssistantProps {
  data: LessonPlanState;
}

const ROTULOS_MODO: Record<
  ModoAvaliacao,
  {
    titulo: string;
    tituloCurto: string;
    descricao: string;
    placeholderInstrucao: string;
    botaoGerar: string;
    rotuloOrientacao: string;
  }
> = {
  prova_paulista: {
    titulo: "Preparação para Prova Paulista",
    tituloCurto: "Prova Paulista",
    descricao:
      "Questões inéditas usando os conteúdos avaliados e descritores prioritários (P1/P2/P3) da Prova Paulista daquele bimestre.",
    placeholderInstrucao:
      "Instrução opcional (ex: focar mais em Prioridade 1, incluir gráficos/tabelas contextualizados)...",
    botaoGerar: "Gerar Simulado Prova Paulista",
    rotuloOrientacao: "Orientações de Aplicação — Preparação Prova Paulista:",
  },
  objetos_conhecimento: {
    titulo: "Objetos de Conhecimento do Bimestre",
    tituloCurto: "Objetos do Bimestre",
    descricao:
      "Avalia as Aprendizagens Essenciais e conteúdos previstos na Seção 3 (ou no Escopo da planilha) neste bimestre.",
    placeholderInstrucao:
      "Instrução opcional (ex: priorizar AE1 e AE2, incluir situações-problema do cotidiano)...",
    botaoGerar: "Gerar Avaliação dos Objetos",
    rotuloOrientacao: "Orientações Pedagógicas — Consolidação dos Objetos:",
  },
  diagnostico_retomada: {
    titulo: "Diagnóstico para Retomada",
    tituloCurto: "Diagnóstico / Retomada",
    descricao:
      "Baseada nas aprendizagens do bimestre ou ano anterior (Seção 2) para diagnosticar lacunas e indicar ações práticas de retomada.",
    placeholderInstrucao:
      "Instrução opcional (ex: focar em frações com denominadores simples, sugerir retomada em duplas)...",
    botaoGerar: "Gerar Diagnóstico de Retomada",
    rotuloOrientacao: "Plano de Ações para Retomada por Nível:",
  },
};

const ROTULOS_FORMATO: Record<FormatoQuestoesAvaliacao, string> = {
  multipla_escolha: "Múltipla escolha",
  discursiva: "Discursiva",
  mista: "Mista (Objetivas + Discursivas)",
};

const ROTULO_NIVEL_PADRAO: Record<1 | 2 | 3 | 4, string> = {
  1: "Nível 1 - Apoio (Base Inicial)",
  2: "Nível 2 - Intermediário (Em Desenvolvimento)",
  3: "Nível 3 - Adequado (Esperado)",
  4: "Nível 4 - Avançado (Domínio)",
};

const LETRAS_ALTERNATIVAS: ("A" | "B" | "C" | "D" | "E")[] = [
  "A",
  "B",
  "C",
  "D",
  "E",
];

function lerImagemComoDataUrlOtimizada(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const img = new Image();
      img.onload = () => {
        const maxDim = 1400;
        if (img.width <= maxDim && img.height <= maxDim) {
          resolve(dataUrl);
          return;
        }
        const escala = Math.min(maxDim / img.width, maxDim / img.height);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * escala);
        canvas.height = Math.round(img.height * escala);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.88));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function getClasseLarguraImagem(largura?: "pequena" | "media" | "grande"): string {
  if (largura === "pequena") return "max-w-[240px]";
  if (largura === "grande") return "max-w-full";
  return "max-w-[420px]";
}

function getEstiloLarguraImagemImpressao(largura?: "pequena" | "media" | "grande"): string {
  if (largura === "pequena") return "max-width: 240px;";
  if (largura === "grande") return "max-width: 100%;";
  return "max-width: 420px;";
}

export const AssessmentAssistant: React.FC<AssessmentAssistantProps> = ({ data }) => {
  const [apiKey, setApiKey] = useState<string>(() => obterGeminiApiKey());
  const [modoAvaliacao, setModoAvaliacao] = useState<ModoAvaliacao>("prova_paulista");
  const [formatoQuestoes, setFormatoQuestoes] =
    useState<FormatoQuestoesAvaliacao>("multipla_escolha");
  const usuarioEscolheuModoRef = useRef<boolean>(false);
  const [quantidadeQuestoes, setQuantidadeQuestoes] = useState<number>(10);
  const [usandoQuantidadePersonalizada, setUsandoQuantidadePersonalizada] =
    useState<boolean>(false);
  const [instrucaoExtra, setInstrucaoExtra] = useState<string>("");
  const [carregando, setCarregando] = useState<boolean>(false);
  const [carregandoMais, setCarregandoMais] = useState<boolean>(false);
  const [progressoGeracao, setProgressoGeracao] = useState<string>("");
  const [carregandoMatriz, setCarregandoMatriz] = useState<boolean>(false);
  const [erro, setErro] = useState<string>("");
  const [avaliacao, setAvaliacao] = useState<AvaliacaoDiagnosticaGerada | null>(null);
  const [modoVisualizacao, setModoVisualizacao] = useState<"professor" | "aluno">("professor");
  const [layoutQuestoes, setLayoutQuestoes] = useState<"lista" | "cards">("lista");
  const [copiado, setCopiado] = useState<boolean>(false);
  const [painelAberto, setPainelAberto] = useState<boolean>(false);
  const [mostrarBaseUtilizada, setMostrarBaseUtilizada] = useState<boolean>(false);

  // Estados de edição inline e anexação de imagens / recursos visuais
  const [editandoCabecalho, setEditandoCabecalho] = useState<boolean>(false);
  const [questaoEditandoNum, setQuestaoEditandoNum] = useState<number | null>(null);
  const [questaoImagemAbertaNum, setQuestaoImagemAbertaNum] = useState<number | null>(null);
  const [gerandoVisualQuestaoNum, setGerandoVisualQuestaoNum] = useState<number | null>(null);
  const [urlImagemInput, setUrlImagemInput] = useState<string>("");

  const [gruposEscopo, setGruposEscopo] = useState<GrupoAprendizagemEssencial[]>([]);
  const [baseProvaPaulista, setBaseProvaPaulista] =
    useState<ResumoBaseProvaPaulistaAvaliacao | null>(null);

  const anoAtivo =
    data.anoEscolar ||
    (data.turmas && data.turmas.length > 0 && data.turmas[0].nome
      ? data.turmas[0].nome
      : "");
  const bimestreAtivo = data.bimestre || "";
  const segmentoAtivo = extrairSegmentoEscolar(anoAtivo);
  const ehEnsinoMedio = segmentoAtivo === "em";

  // Mantém apiKey sincronizada caso seja atualizada pelo modal no topo
  useEffect(() => {
    const atualizar = () => {
      setApiKey(obterGeminiApiKey());
    };
    window.addEventListener("storage", atualizar);
    window.addEventListener("focus", atualizar);
    return () => {
      window.removeEventListener("storage", atualizar);
      window.removeEventListener("focus", atualizar);
    };
  }, []);

  // Carrega automaticamente em memória a matriz da Prova Paulista e o Escopo do bimestre
  useEffect(() => {
    let ativo = true;

    const carregarBasePlanilha = async () => {
      const componente = data.componenteCurricular.trim();
      const urlSegmento = obterUrlCurriculoPorSegmento(segmentoAtivo);
      const urlDisciplina = componente
        ? (aplicarDisciplinaSelecionada(componente) || "").trim()
        : "";
      const urlPPExtra = obterUrlProvaPaulistaPorSegmento(segmentoAtivo);
      const urlsSegmento = obterTodasUrlsCurriculoConfiguradas(segmentoAtivo);
      const urlsTodas = obterTodasUrlsCurriculoConfiguradas();

      const urlsBuscaPP = Array.from(
        new Set(
          [urlSegmento, urlPPExtra, urlDisciplina, ...urlsSegmento, ...urlsTodas].filter(Boolean)
        )
      );
      const urlPrincipal = urlSegmento || urlDisciplina || urlPPExtra || urlsSegmento[0] || "";

      if (!componente || urlsBuscaPP.length === 0) {
        if (ativo) {
          setGruposEscopo([]);
          setBaseProvaPaulista(null);
          setCarregandoMatriz(false);
        }
        return;
      }

      if (ativo) setCarregandoMatriz(true);

      let gruposCarregados: GrupoAprendizagemEssencial[] = [];
      let provaPaulistaDetectada: ResumoProvaPaulista | null = null;

      try {
        if (urlPrincipal) {
          const resultado = await obterCurriculoEscopoDetalhado(
            anoAtivo,
            bimestreAtivo,
            urlPrincipal,
            componente,
            {
              urlsAlternativasProvaPaulista: urlsBuscaPP,
            }
          );

          if (!ativo) return;
          const gruposBase = agruparPorAprendizagemEssencial(resultado.aulas);
          provaPaulistaDetectada = resultado.possuiProvaPaulista
            ? resultado.provaPaulista || null
            : null;
          gruposCarregados = provaPaulistaDetectada
            ? vincularProvaPaulistaAosGrupos(gruposBase, provaPaulistaDetectada)
            : gruposBase;
        }
      } catch {
        // Mesmo que não haja aba Escopo na planilha principal, segue para leitura direta da aba Prova Paulista
      }

      if (!provaPaulistaDetectada) {
        try {
          const ppDireta = await obterResumoProvaPaulistaDireto(
            anoAtivo,
            bimestreAtivo,
            urlsBuscaPP,
            componente
          );
          if (!ativo) return;
          if (ppDireta) {
            provaPaulistaDetectada = ppDireta;
            if (gruposCarregados.length > 0) {
              gruposCarregados = vincularProvaPaulistaAosGrupos(gruposCarregados, ppDireta);
            }
          }
        } catch {
          // ignora erro silencioso
        }
      }

      if (!ativo) return;
      setGruposEscopo(gruposCarregados);
      const resumoPP = montarContextoProvaPaulistaParaAvaliacao(
        gruposCarregados,
        provaPaulistaDetectada,
        anoAtivo
      );
      setBaseProvaPaulista(resumoPP);
      setCarregandoMatriz(false);
    };

    carregarBasePlanilha();
    window.addEventListener("storage_links_updated", carregarBasePlanilha);
    window.addEventListener("storage", carregarBasePlanilha);
    return () => {
      ativo = false;
      window.removeEventListener("storage_links_updated", carregarBasePlanilha);
      window.removeEventListener("storage", carregarBasePlanilha);
    };
  }, [anoAtivo, bimestreAtivo, data.componenteCurricular, segmentoAtivo]);

  const totalQuestoesProvaPaulista = baseProvaPaulista?.totalQuestoesMatriz || 0;

  // Opções dinâmicas do seletor de quantidade (inclui automaticamente o número oficial da disciplina na Prova Paulista)
  const opcoesQuantidade = useMemo(() => {
    const padroes = [5, 10, 15, 20, 25, 30];
    const conjunto = new Set<number>(padroes);
    if (totalQuestoesProvaPaulista > 0 && totalQuestoesProvaPaulista <= 30) {
      conjunto.add(totalQuestoesProvaPaulista);
    }
    return Array.from(conjunto).sort((a, b) => a - b);
  }, [totalQuestoesProvaPaulista]);

  const textoObjetosSecao3 = (data.objetosConhecimento || "").trim();
  const textoObjetosEscopo = useMemo(
    () => montarContextoObjetosDoEscopo(gruposEscopo),
    [gruposEscopo]
  );
  const baseObjetosEfetiva = textoObjetosSecao3 || textoObjetosEscopo;
  const origemObjetos: "secao3" | "escopo" | "nenhuma" = textoObjetosSecao3
    ? "secao3"
    : textoObjetosEscopo
      ? "escopo"
      : "nenhuma";

  const baseDiagnosticoEfetiva = (data.aprendizagensNaoConsolidadas || "").trim();

  const disponibilidadePorModo: Record<ModoAvaliacao, boolean> = {
    prova_paulista: Boolean(baseProvaPaulista),
    objetos_conhecimento: Boolean(baseObjetosEfetiva),
    diagnostico_retomada: Boolean(baseDiagnosticoEfetiva),
  };

  useEffect(() => {
    if (carregandoMatriz || usuarioEscolheuModoRef.current) return;
    if (disponibilidadePorModo[modoAvaliacao]) return;

    if (disponibilidadePorModo.prova_paulista) {
      setModoAvaliacao("prova_paulista");
    } else if (disponibilidadePorModo.objetos_conhecimento) {
      setModoAvaliacao("objetos_conhecimento");
    } else if (disponibilidadePorModo.diagnostico_retomada) {
      setModoAvaliacao("diagnostico_retomada");
    }
  }, [
    carregandoMatriz,
    disponibilidadePorModo.prova_paulista,
    disponibilidadePorModo.objetos_conhecimento,
    disponibilidadePorModo.diagnostico_retomada,
    modoAvaliacao,
  ]);

  const handleSelecionarModo = (novoModo: ModoAvaliacao) => {
    usuarioEscolheuModoRef.current = true;
    setModoAvaliacao(novoModo);
    setErro("");
  };

  const previewBaseAtiva = useMemo(() => {
    if (modoAvaliacao === "prova_paulista") {
      return baseProvaPaulista?.textoEstruturado || "";
    }
    if (modoAvaliacao === "objetos_conhecimento") {
      return baseObjetosEfetiva;
    }
    return baseDiagnosticoEfetiva;
  }, [modoAvaliacao, baseProvaPaulista, baseObjetosEfetiva, baseDiagnosticoEfetiva]);

  const configModoAtual = ROTULOS_MODO[modoAvaliacao];

  const validarBaseParaGeracao = (): boolean => {
    if (modoAvaliacao === "prova_paulista" && !baseProvaPaulista) {
      setErro(
        "Não há matriz da Prova Paulista vinculada para esta disciplina/bimestre. Conecte a planilha com a aba Prova Paulista na Seção 3 ou escolha outro modo acima."
      );
      return false;
    }
    if (modoAvaliacao === "objetos_conhecimento" && !baseObjetosEfetiva) {
      setErro(
        "Preencha a Seção 3 (Objetos de Conhecimento) ou conecte a planilha de Escopo para gerar a avaliação pelos objetos do bimestre."
      );
      return false;
    }
    if (modoAvaliacao === "diagnostico_retomada" && !baseDiagnosticoEfetiva) {
      setErro(
        "Selecione ou insira pelo menos uma aprendizagem do bimestre ou ano anterior na Seção 2 para gerar a avaliação diagnóstica de retomada."
      );
      return false;
    }
    return true;
  };

  // Gerar Avaliação Completa
  const handleGerar = async () => {
    if (!validarBaseParaGeracao()) return;
    const qtdFinal = Math.max(1, Math.min(30, Math.round(quantidadeQuestoes || 10)));

    try {
      setCarregando(true);
      setProgressoGeracao(`Gerando ${qtdFinal} questões...`);
      setErro("");
      const res = await gerarSugestaoAvaliacaoGradual({
        apiKey,
        plano: data,
        modoAvaliacao,
        formatoQuestoes,
        quantidadeQuestoes: qtdFinal,
        aprendizagensNaoConsolidadas: baseDiagnosticoEfetiva,
        objetosConhecimentoBase: baseObjetosEfetiva,
        contextoProvaPaulista: baseProvaPaulista?.textoEstruturado || "",
        instrucoesPersonalizadas: instrucaoExtra,
        onProgresso: (msg) => setProgressoGeracao(msg),
      });
      setAvaliacao(res);
      setPainelAberto(true);
      setQuestaoEditandoNum(null);
      setQuestaoImagemAbertaNum(null);
      setEditandoCabecalho(false);
    } catch (err: any) {
      console.error("Erro ao gerar sugestão de avaliação:", err);
      setErro(
        err.message ||
          "Erro ao conectar com a API do Gemini. Verifique a chave ou tente novamente."
      );
    } finally {
      setCarregando(false);
      setProgressoGeracao("");
    }
  };

  // Gerar +N questões adicionais com IA mantendo as questões e edições atuais
  const handleGerarMaisQuestoesIA = async (qtdAdicionar: number) => {
    if (!avaliacao || !validarBaseParaGeracao()) return;

    const existentesResumo = avaliacao.questoes.map(
      (q) =>
        `Q${q.numero} (${q.conteudoAvaliado || q.habilidadeOuDescritor}): ${q.enunciado
          .slice(0, 95)
          .replace(/\s+/g, " ")}`
    );

    try {
      setCarregandoMais(true);
      setProgressoGeracao(`Gerando +${qtdAdicionar} questões com IA...`);
      setErro("");
      const resExtras = await gerarSugestaoAvaliacaoGradual({
        apiKey,
        plano: data,
        modoAvaliacao,
        formatoQuestoes,
        quantidadeQuestoes: qtdAdicionar,
        aprendizagensNaoConsolidadas: baseDiagnosticoEfetiva,
        objetosConhecimentoBase: baseObjetosEfetiva,
        contextoProvaPaulista: baseProvaPaulista?.textoEstruturado || "",
        instrucoesPersonalizadas: instrucaoExtra,
        numeroInicial: avaliacao.questoes.length + 1,
        questoesExistentesResumo: existentesResumo,
        onProgresso: (msg) => setProgressoGeracao(msg),
      });

      setAvaliacao((prev) => {
        if (!prev) return resExtras;
        const combinadas = [...prev.questoes, ...resExtras.questoes].map((q, idx) => ({
          ...q,
          numero: idx + 1,
        }));
        return { ...prev, questoes: combinadas };
      });
    } catch (err: any) {
      console.error("Erro ao gerar questões adicionais:", err);
      setErro(err.message || "Não foi possível gerar questões adicionais.");
    } finally {
      setCarregandoMais(false);
      setProgressoGeracao("");
    }
  };

  // Adicionar questão manual em branco para o professor criar/editar livremente
  const handleAdicionarQuestaoManual = () => {
    const ehDiscursiva = formatoQuestoes === "discursiva";
    const criarNova = (numero: number): QuestaoAvaliacao => ({
      numero,
      nivel: 2,
      nivelRotulo: ROTULO_NIVEL_PADRAO[2],
      habilidadeOuDescritor: "",
      conteudoAvaliado: "",
      enunciado: "",
      tipo: ehDiscursiva ? "discursiva" : "multipla_escolha",
      alternativas: ehDiscursiva
        ? undefined
        : [
            { letra: "A", texto: "" },
            { letra: "B", texto: "" },
            { letra: "C", texto: "" },
            { letra: "D", texto: "" },
          ],
      respostaEsperadaOuGabarito: ehDiscursiva ? "" : "Alternativa A",
      justificativaPedagogica: "",
    });

    if (!avaliacao) {
      const nova = criarNova(1);
      setAvaliacao({
        titulo: `Avaliação — ${data.componenteCurricular || "Geral"} (${bimestreAtivo || "Bimestre"})`,
        modoAvaliacao,
        formatoQuestoes,
        componenteCurricular: data.componenteCurricular || "Geral",
        anoEscolar: anoAtivo || "Ensino Fundamental",
        bimestre: bimestreAtivo || "",
        orientacoesGerais: "",
        questoes: [nova],
      });
      setPainelAberto(true);
      setQuestaoEditandoNum(1);
      return;
    }

    const proximoNum = avaliacao.questoes.length + 1;
    setAvaliacao((prev) =>
      prev ? { ...prev, questoes: [...prev.questoes, criarNova(proximoNum)] } : prev
    );
    setModoVisualizacao("professor");
    setQuestaoEditandoNum(proximoNum);
  };

  // Helpers de edição de questão
  const atualizarQuestao = (
    numero: number,
    updater: (q: QuestaoAvaliacao) => QuestaoAvaliacao
  ) => {
    setAvaliacao((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        questoes: prev.questoes.map((q) => (q.numero === numero ? updater(q) : q)),
      };
    });
  };

  const moverQuestao = (index: number, direcao: -1 | 1) => {
    setAvaliacao((prev) => {
      if (!prev) return prev;
      const destino = index + direcao;
      if (destino < 0 || destino >= prev.questoes.length) return prev;
      const lista = [...prev.questoes];
      const [item] = lista.splice(index, 1);
      lista.splice(destino, 0, item);
      const renumeradas = lista.map((q, i) => ({ ...q, numero: i + 1 }));
      return { ...prev, questoes: renumeradas };
    });
    setQuestaoEditandoNum(null);
    setQuestaoImagemAbertaNum(null);
  };

  const excluirQuestao = (numero: number) => {
    setAvaliacao((prev) => {
      if (!prev) return prev;
      const filtradas = prev.questoes
        .filter((q) => q.numero !== numero)
        .map((q, i) => ({ ...q, numero: i + 1 }));
      return { ...prev, questoes: filtradas };
    });
    if (questaoEditandoNum === numero) setQuestaoEditandoNum(null);
    if (questaoImagemAbertaNum === numero) setQuestaoImagemAbertaNum(null);
  };

  const handleUploadImagemQuestao = async (
    numero: number,
    file?: File | null
  ) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErro("Selecione um arquivo de imagem válido (PNG, JPG, WebP, GIF).");
      return;
    }
    try {
      const dataUrl = await lerImagemComoDataUrlOtimizada(file);
      atualizarQuestao(numero, (q) => ({
        ...q,
        imagemUrl: dataUrl,
        imagemLargura: q.imagemLargura || "media",
      }));
      setErro("");
    } catch (e: any) {
      setErro(e?.message || "Não foi possível carregar a imagem.");
    }
  };

  const handleGerarRecursoVisualQuestao = async (questao: QuestaoAvaliacao) => {
    if (!questao.enunciado.trim()) {
      setErro("Preencha o enunciado da questão antes de gerar o infográfico/gráfico.");
      return;
    }
    try {
      setGerandoVisualQuestaoNum(questao.numero);
      setErro("");
      const recurso = await gerarRecursoVisualParaQuestao({
        apiKey,
        questao,
        plano: data,
      });
      atualizarQuestao(questao.numero, (q) => ({
        ...q,
        recursoVisual: recurso,
      }));
    } catch (e: any) {
      setErro(e?.message || "Não foi possível gerar o recurso visual para esta questão.");
    } finally {
      setGerandoVisualQuestaoNum(null);
    }
  };

  const handleColarImagemQuestao = async (
    numero: number,
    event: React.ClipboardEvent
  ) => {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith("image/")) {
        event.preventDefault();
        const file = item.getAsFile();
        if (file) {
          await handleUploadImagemQuestao(numero, file);
        }
        return;
      }
    }
  };

  // Copiar Texto Formatado
  const handleCopiarTexto = () => {
    if (!avaliacao) return;

    const rotuloFoco = avaliacao.modoAvaliacao
      ? ROTULOS_MODO[avaliacao.modoAvaliacao].titulo
      : "Avaliação Pedagógica";
    const anoSerieLimpo = (avaliacao.anoEscolar || "")
      .replace(/\s*\([^)]*\)\s*/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    let texto = `========================================================\n`;
    texto += `${avaliacao.titulo.toUpperCase()}\n`;
    if (modoVisualizacao === "professor") {
      texto += `Foco: ${rotuloFoco}\n`;
      texto += `Componente: ${avaliacao.componenteCurricular} | Ano/Série: ${anoSerieLimpo || avaliacao.anoEscolar}${
        avaliacao.bimestre ? ` | ${avaliacao.bimestre}` : ""
      }\n`;
    } else {
      texto += `Componente: ${avaliacao.componenteCurricular}${
        avaliacao.bimestre ? ` | Período: ${avaliacao.bimestre}` : ""
      }\n`;
      texto += `Aluno(a): __________________________________  Ano/Série: ______________  Data: ____/____/________\n`;
    }
    texto += `========================================================\n\n`;

    if (modoVisualizacao === "professor" && avaliacao.orientacoesGerais) {
      texto += `ORIENTAÇÕES PEDAGÓGICAS:\n${avaliacao.orientacoesGerais}\n\n`;
    }

    avaliacao.questoes.forEach((q) => {
      texto += `QUESTÃO ${q.numero}${
        modoVisualizacao === "professor" ? ` [${q.nivelRotulo}]` : ""
      }\n`;
      if (modoVisualizacao === "professor") {
        if (q.prioridadeProvaPaulista) {
          texto += `Prioridade Prova Paulista: ${q.prioridadeProvaPaulista}\n`;
        }
        if (q.conteudoAvaliado) {
          texto += `Conteúdo Avaliado: ${q.conteudoAvaliado}\n`;
        }
        if (q.habilidadeOuDescritor) {
          texto += `Habilidade / Descritor: ${q.habilidadeOuDescritor}\n`;
        }
      }
      if (q.recursoVisual) {
        texto += `${formatarRecursoVisualParaTexto(q.recursoVisual)}\n\n`;
      }
      texto += `${q.enunciado}\n`;
      if (q.imagemUrl) {
        texto += `[Imagem anexada${q.imagemLegenda ? `: ${q.imagemLegenda}` : ""}]\n`;
      }
      texto += `\n`;

      const ehDiscursiva =
        q.tipo === "discursiva" || !q.alternativas || q.alternativas.length === 0;

      if (!ehDiscursiva && q.alternativas) {
        q.alternativas.forEach((alt) => {
          texto += `( ${alt.letra} ) ${alt.texto}\n`;
        });
        texto += `\n`;
      } else {
        texto += `Resposta:\n____________________________________________________________________________\n____________________________________________________________________________\n____________________________________________________________________________\n\n`;
      }

      if (modoVisualizacao === "professor") {
        texto += `>> ${ehDiscursiva ? "RESPOSTA ESPERADA" : "GABARITO"}: ${q.respostaEsperadaOuGabarito}\n`;
        texto += `>> ${ehDiscursiva ? "CRITÉRIOS DE CORREÇÃO" : "JUSTIFICATIVA PEDAGÓGICA"}: ${q.justificativaPedagogica}\n`;
        if (q.acaoRetomada) {
          texto += `>> AÇÃO PARA RETOMADA: ${q.acaoRetomada}\n`;
        }
        texto += `\n--------------------------------------------------------\n\n`;
      }
    });

    navigator.clipboard.writeText(texto);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2500);
  };

  // Imprimir Avaliação em Janela Separada (com suporte completo a imagens)
  const handleImprimirEmSeparado = () => {
    if (!avaliacao) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      alert("Por favor, permita pop-ups para imprimir a avaliação.");
      return;
    }

    const rotuloFoco = avaliacao.modoAvaliacao
      ? ROTULOS_MODO[avaliacao.modoAvaliacao].titulo
      : "Avaliação Pedagógica";

    const escaparHtml = (str?: string) =>
      (str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    const anoSerieLimpo = (avaliacao.anoEscolar || "")
      .replace(/\s*\([^)]*\)\s*/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const imprimirEmCards = layoutQuestoes === "cards";

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="pt-BR">
      <head>
        <meta charset="UTF-8">
        <title>${escaparHtml(avaliacao.titulo)}</title>
        <style>
          * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          @page {
            size: ${imprimirEmCards ? "A4 landscape" : "A4 portrait"};
            margin: ${imprimirEmCards ? "10mm" : "15mm"};
          }
          body {
            font-family: Arial, sans-serif;
            color: #111827;
            margin: ${imprimirEmCards ? "10mm" : "20mm"};
            line-height: ${imprimirEmCards ? "1.35" : "1.4"};
            font-size: ${imprimirEmCards ? "9pt" : "11pt"};
          }
          .header {
            border: 1px solid #374151;
            padding: ${imprimirEmCards ? "8px 12px" : "10px 15px"};
            margin-bottom: ${imprimirEmCards ? "12px" : "20px"};
            border-radius: 6px;
          }
          .header h1 {
            font-size: ${imprimirEmCards ? "12pt" : "14pt"};
            margin: 0 0 5px 0;
            text-align: center;
            text-transform: uppercase;
          }
          .info-grid {
            display: grid;
            grid-template-columns: ${
              modoVisualizacao === "aluno" ? "1.6fr 1fr" : "1.5fr 1fr 1fr"
            };
            gap: 8px;
            font-size: ${imprimirEmCards ? "9pt" : "10pt"};
          }
          .student-line {
            margin-top: 8px;
            border-top: 1px dashed #9ca3af;
            padding-top: 8px;
            display: flex;
            align-items: baseline;
            gap: 14px;
            font-size: ${imprimirEmCards ? "9pt" : "10pt"};
          }
          .student-field-grow {
            flex: 1;
            display: flex;
            align-items: baseline;
            gap: 6px;
            min-width: 0;
          }
          .student-field-fixed {
            white-space: nowrap;
            display: inline-flex;
            align-items: baseline;
            gap: 6px;
          }
          .fill-line {
            flex: 1;
            border-bottom: 1px solid #374151;
            display: inline-block;
            min-width: 60px;
            height: 1em;
          }
          .questoes-container {
            ${
              imprimirEmCards
                ? "display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; align-items: start;"
                : "display: block;"
            }
          }
          .questao-card {
            ${
              imprimirEmCards
                ? "border: 1px solid #cbd5e1; border-radius: 8px; padding: 9px 10px; background: #ffffff; break-inside: avoid; page-break-inside: avoid; min-width: 0; overflow-wrap: break-word;"
                : "margin-bottom: 18px; break-inside: avoid; page-break-inside: avoid;"
            }
          }
          .questao-num {
            font-weight: bold;
            color: #1f2937;
          }
          .badge-nivel {
            display: inline-block;
            font-size: ${imprimirEmCards ? "7.5pt" : "8pt"};
            font-weight: bold;
            padding: 2px 6px;
            border-radius: 3px;
            margin-left: 4px;
            background: #f3f4f6;
            color: #4b5563;
          }
          .questao-figura {
            margin: 8px 0;
            text-align: center;
          }
          .questao-figura img {
            max-width: 100% !important;
            height: auto;
            display: block;
            margin: 0 auto;
            border-radius: 4px;
          }
          .questao-legenda {
            font-size: ${imprimirEmCards ? "7.5pt" : "8.5pt"};
            color: #4b5563;
            font-style: italic;
            margin-top: 4px;
          }
          .alternativas {
            margin-top: 6px;
            margin-left: ${imprimirEmCards ? "4px" : "15px"};
          }
          .alt-item {
            margin-bottom: ${imprimirEmCards ? "3px" : "4px"};
          }
          .gabarito-box {
            background-color: #f8fafc;
            border-left: 3px solid #0284c7;
            padding: ${imprimirEmCards ? "5px 7px" : "6px 10px"};
            margin-top: 6px;
            font-size: ${imprimirEmCards ? "8pt" : "9.5pt"};
          }
          .retomada-box {
            background-color: #fffbeb;
            border-left: 3px solid #d97706;
            padding: ${imprimirEmCards ? "5px 7px" : "6px 10px"};
            margin-top: 6px;
            font-size: ${imprimirEmCards ? "8pt" : "9.5pt"};
          }
          @media print {
            body { margin: 0; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>${escaparHtml(avaliacao.titulo)}</h1>
          <div class="info-grid">
            <div><strong>Componente:</strong> ${escaparHtml(avaliacao.componenteCurricular)}</div>
            ${
              modoVisualizacao === "professor"
                ? `<div><strong>Ano/Série:</strong> ${escaparHtml(anoSerieLimpo || avaliacao.anoEscolar)}</div>`
                : ""
            }
            <div><strong>Período:</strong> ${escaparHtml(avaliacao.bimestre || bimestreAtivo || "-")}</div>
          </div>
          ${
            modoVisualizacao === "professor"
              ? `<div style="margin-top: 6px; font-size: ${imprimirEmCards ? "8.5pt" : "9.5pt"}; color: #475569;"><strong>Foco da Prova:</strong> ${escaparHtml(rotuloFoco)} &nbsp;|&nbsp; <strong>Total:</strong> ${avaliacao.questoes.length} questões</div>`
              : `
            <div class="student-line">
              <div class="student-field-grow"><strong>Aluno(a):</strong><span class="fill-line"></span></div>
              <div class="student-field-fixed"><strong>Ano/Série:</strong><span class="fill-line" style="width: 90px;"></span></div>
              <div class="student-field-fixed"><strong>Data:</strong> ____/____/________</div>
            </div>
            `
          }
        </div>

        ${
          modoVisualizacao === "professor" && avaliacao.orientacoesGerais
            ? `<div class="gabarito-box" style="margin-bottom: ${imprimirEmCards ? "10px" : "16px"};"><strong>Orientações Pedagógicas:</strong> ${escaparHtml(avaliacao.orientacoesGerais)}</div>`
            : ""
        }

        <div class="questoes-container">
        ${avaliacao.questoes
          .map(
            (q) => `
          <div class="questao-card">
            <div>
              <span class="questao-num">Questão ${q.numero}</span>
              ${
                modoVisualizacao === "professor"
                  ? `<span class="badge-nivel">${escaparHtml(q.nivelRotulo)}</span>`
                  : ""
              }
              ${
                modoVisualizacao === "professor" && q.prioridadeProvaPaulista
                  ? `<span class="badge-nivel">${escaparHtml(q.prioridadeProvaPaulista)}</span>`
                  : ""
              }
            </div>
            ${
              modoVisualizacao === "professor"
                ? `<div style="font-size: ${imprimirEmCards ? "8pt" : "9pt"}; color: #6b7280; margin-bottom: 4px;">
                    ${q.conteudoAvaliado ? `<strong>Conteúdo:</strong> ${escaparHtml(q.conteudoAvaliado)} &nbsp;|&nbsp; ` : ""}
                    ${q.habilidadeOuDescritor ? `<em>Habilidade: ${escaparHtml(q.habilidadeOuDescritor)}</em>` : ""}
                  </div>`
                : ""
            }
            ${renderizarRecursoVisualHtmlParaImpressao(q.recursoVisual, imprimirEmCards)}
            <div style="margin-top: 4px; white-space: pre-line;">${escaparHtml(q.enunciado)}</div>

            ${
              q.imagemUrl
                ? `
              <div class="questao-figura">
                <img src="${q.imagemUrl.replace(/"/g, "&quot;")}" alt="Imagem da questão ${q.numero}" style="${imprimirEmCards ? "max-width: 100%;" : getEstiloLarguraImagemImpressao(q.imagemLargura)}" />
                ${q.imagemLegenda ? `<div class="questao-legenda">${escaparHtml(q.imagemLegenda)}</div>` : ""}
              </div>
            `
                : ""
            }

            ${
              q.tipo !== "discursiva" && q.alternativas && q.alternativas.length > 0
                ? `
              <div class="alternativas">
                ${q.alternativas
                  .map(
                    (alt) => `
                  <div class="alt-item"><strong>( ${escaparHtml(alt.letra)} )</strong> ${escaparHtml(alt.texto)}</div>
                `
                  )
                  .join("")}
              </div>
            `
                : `
              <div style="margin-top: ${imprimirEmCards ? "8px" : "12px"};">
                <div style="border-bottom: 1px solid #9ca3af; height: ${imprimirEmCards ? "20px" : "24px"};"></div>
                <div style="border-bottom: 1px solid #9ca3af; height: ${imprimirEmCards ? "20px" : "24px"};"></div>
                <div style="border-bottom: 1px solid #9ca3af; height: ${imprimirEmCards ? "20px" : "24px"};"></div>
                ${imprimirEmCards ? "" : '<div style="border-bottom: 1px solid #9ca3af; height: 24px;"></div>'}
              </div>
            `
            }

            ${
              modoVisualizacao === "professor"
                ? `
              <div class="gabarito-box">
                <div><strong>${
                  q.tipo === "discursiva" || !q.alternativas || q.alternativas.length === 0
                    ? "Resposta Esperada"
                    : "Gabarito"
                }:</strong> ${escaparHtml(q.respostaEsperadaOuGabarito)}</div>
                ${
                  q.justificativaPedagogica
                    ? `<div style="margin-top: 2px;"><strong>${
                        q.tipo === "discursiva" || !q.alternativas || q.alternativas.length === 0
                          ? "Critérios de Correção"
                          : "Justificativa Pedagógica"
                      }:</strong> ${escaparHtml(q.justificativaPedagogica)}</div>`
                    : ""
                }
              </div>
              ${
                q.acaoRetomada
                  ? `<div class="retomada-box"><strong>Ação para Retomada:</strong> ${escaparHtml(q.acaoRetomada)}</div>`
                  : ""
              }
            `
                : ""
            }
          </div>
        `
          )
          .join("")}
        </div>

        <script>
          window.onload = function() { window.print(); }
        </script>
      </body>
      </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  const getCorNivel = (nivel: number) => {
    switch (nivel) {
      case 1:
        return "bg-sky-50 text-sky-800 border-sky-200";
      case 2:
        return "bg-emerald-50 text-emerald-800 border-emerald-200";
      case 3:
        return "bg-amber-50 text-amber-800 border-amber-200";
      case 4:
        return "bg-purple-50 text-purple-800 border-purple-200";
      default:
        return "bg-slate-50 text-slate-800 border-slate-200";
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5 shadow-sm print:hidden">
      {/* 1. Escolha da Formação / Foco da Prova */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
            1. Escolha como formar a prova
          </h3>
          {carregandoMatriz && (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-sky-700">
              <RefreshCw className="w-3 h-3 animate-spin" />
              Lendo matriz da Prova Paulista e Escopo...
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Opção 1: Preparação para Prova Paulista */}
          <button
            type="button"
            onClick={() => handleSelecionarModo("prova_paulista")}
            className={`text-left p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 cursor-pointer ${
              modoAvaliacao === "prova_paulista"
                ? "bg-sky-50/70 border-sky-500 ring-1 ring-sky-500 shadow-2xs"
                : "bg-slate-50/50 border-slate-200 hover:border-sky-300 hover:bg-white"
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div
                    className={`p-1.5 rounded-lg ${
                      modoAvaliacao === "prova_paulista"
                        ? "bg-sky-600 text-white"
                        : "bg-white border border-slate-200 text-sky-600"
                    }`}
                  >
                    <Target className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-slate-900">
                    Preparação Prova Paulista
                  </span>
                </div>
                {modoAvaliacao === "prova_paulista" && (
                  <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                )}
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Usa os <strong>conteúdos abordados na Prova Paulista</strong> e os descritores prioritários (P1/P2/P3{ehEnsinoMedio ? " + ENEM" : ""}) deste bimestre.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {baseProvaPaulista ? (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {[
                    totalQuestoesProvaPaulista > 0
                      ? `${totalQuestoesProvaPaulista} questões na prova`
                      : "Matriz pronta",
                    baseProvaPaulista.totalDescritoresUnicos > 0
                      ? `${baseProvaPaulista.totalDescritoresUnicos} ${
                          baseProvaPaulista.totalDescritoresUnicos === 1
                            ? "descritor"
                            : "descritores"
                        }`
                      : "",
                    baseProvaPaulista.conteudosAvaliadosUnicos.length > 0
                      ? `${baseProvaPaulista.conteudosAvaliadosUnicos.length} ${
                          baseProvaPaulista.conteudosAvaliadosUnicos.length === 1
                            ? "conteúdo"
                            : "conteúdos"
                        }`
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                  {carregandoMatriz ? "Verificando matriz..." : "Sem matriz neste bimestre"}
                </span>
              )}
            </div>
          </button>

          {/* Opção 2: Objetos de Conhecimento */}
          <button
            type="button"
            onClick={() => handleSelecionarModo("objetos_conhecimento")}
            className={`text-left p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 cursor-pointer ${
              modoAvaliacao === "objetos_conhecimento"
                ? "bg-sky-50/70 border-sky-500 ring-1 ring-sky-500 shadow-2xs"
                : "bg-slate-50/50 border-slate-200 hover:border-sky-300 hover:bg-white"
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div
                    className={`p-1.5 rounded-lg ${
                      modoAvaliacao === "objetos_conhecimento"
                        ? "bg-sky-600 text-white"
                        : "bg-white border border-slate-200 text-sky-600"
                    }`}
                  >
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-slate-900">
                    Objetos de Conhecimento
                  </span>
                </div>
                {modoAvaliacao === "objetos_conhecimento" && (
                  <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                )}
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Avalia diretamente os <strong>Objetos de Conhecimento</strong> e Aprendizagens Essenciais do bimestre atual.
              </p>
            </div>
          </button>

          {/* Opção 3: Diagnóstico para Retomada */}
          <button
            type="button"
            onClick={() => handleSelecionarModo("diagnostico_retomada")}
            className={`text-left p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 cursor-pointer ${
              modoAvaliacao === "diagnostico_retomada"
                ? "bg-sky-50/70 border-sky-500 ring-1 ring-sky-500 shadow-2xs"
                : "bg-slate-50/50 border-slate-200 hover:border-sky-300 hover:bg-white"
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div
                    className={`p-1.5 rounded-lg ${
                      modoAvaliacao === "diagnostico_retomada"
                        ? "bg-sky-600 text-white"
                        : "bg-white border border-slate-200 text-sky-600"
                    }`}
                  >
                    <RotateCcw className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-slate-900">
                    Diagnóstico para Retomada
                  </span>
                </div>
                {modoAvaliacao === "diagnostico_retomada" && (
                  <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                )}
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Usa as <strong>aprendizagens do bimestre ou ano anterior</strong> (Seção 2) para diagnosticar lacunas e mapear ações de retomada.
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Prévia discreta e recolhível da base que será enviada para a IA */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
        <button
          type="button"
          onClick={() => setMostrarBaseUtilizada((prev) => !prev)}
          className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-slate-700 hover:bg-slate-100/60 transition-colors cursor-pointer"
        >
          <div className="flex flex-wrap items-center gap-2 text-left">
            <Compass className="w-3.5 h-3.5 text-sky-600 shrink-0" />
            <span className="font-semibold">
              Base selecionada: {configModoAtual.titulo}
            </span>
            {modoAvaliacao === "prova_paulista" && baseProvaPaulista && (
              <span className="text-[11px] text-slate-500">
                ({baseProvaPaulista.abaUtilizada}
                {totalQuestoesProvaPaulista > 0
                  ? ` · ${totalQuestoesProvaPaulista} questões previstas na Prova Paulista`
                  : ""}{" "}
                · {baseProvaPaulista.totalAEs}{" "}
                {baseProvaPaulista.totalAEs === 1 ? "AE" : "AEs"} · P1: {baseProvaPaulista.totalP1}, P2:{" "}
                {baseProvaPaulista.totalP2}, P3: {baseProvaPaulista.totalP3})
              </span>
            )}
            {modoAvaliacao === "objetos_conhecimento" && origemObjetos !== "nenhuma" && (
              <span className="text-[11px] text-slate-500">
                (
                {origemObjetos === "secao3"
                  ? "Lido da Seção 3 do plano"
                  : `Lido automaticamente do Escopo (${gruposEscopo.length} AEs)`}
                )
              </span>
            )}
            {modoAvaliacao === "diagnostico_retomada" && baseDiagnosticoEfetiva && (
              <span className="text-[11px] text-slate-500">
                (Lido das Aprendizagens Não Consolidadas — Seção 2)
              </span>
            )}
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 shrink-0">
            {mostrarBaseUtilizada ? "Ocultar base" : "Ver base"}
            {mostrarBaseUtilizada ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </span>
        </button>

        {mostrarBaseUtilizada && (
          <div className="px-4 pb-3 pt-1 border-t border-slate-200/80 bg-white">
            {previewBaseAtiva ? (
              <pre className="text-[11px] text-slate-600 whitespace-pre-wrap font-sans leading-relaxed">
                {previewBaseAtiva}
              </pre>
            ) : (
              <p className="text-xs text-slate-500 py-1">
                {modoAvaliacao === "prova_paulista"
                  ? "Nenhuma aba Prova Paulista foi vinculada para o ano/bimestre atual. Conecte a planilha na Seção 3 ou selecione outro modo acima."
                  : modoAvaliacao === "objetos_conhecimento"
                    ? "Preencha a Seção 3 (Objetos de Conhecimento) ou conecte a planilha de Escopo para utilizar este modo."
                    : "Preencha a Seção 2 (Aprendizagens do bimestre ou ano anterior) para utilizar este modo."}
              </p>
            )}
          </div>
        )}
      </div>

      {/* 2. Barra de Configuração Rápida e Geração */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-700">Tipo de prova:</span>
            <div
              className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50"
              role="group"
              aria-label="Formato das questões da prova"
            >
              {(
                [
                  { id: "multipla_escolha", label: "Múltipla escolha" },
                  { id: "discursiva", label: "Discursiva" },
                  { id: "mista", label: "Mista" },
                ] as { id: FormatoQuestoesAvaliacao; label: string }[]
              ).map((opcao) => (
                <button
                  key={opcao.id}
                  type="button"
                  onClick={() => setFormatoQuestoes(opcao.id)}
                  aria-pressed={formatoQuestoes === opcao.id}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                    formatoQuestoes === opcao.id
                      ? "bg-white text-sky-700 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opcao.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-700">Questões:</span>
            <select
              value={usandoQuantidadePersonalizada ? "custom" : String(quantidadeQuestoes)}
              onChange={(e) => {
                if (e.target.value === "custom") {
                  setUsandoQuantidadePersonalizada(true);
                } else {
                  setUsandoQuantidadePersonalizada(false);
                  setQuantidadeQuestoes(Number(e.target.value));
                }
              }}
              aria-label="Quantidade de questões da avaliação"
              className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              {opcoesQuantidade.map((qtd) => {
                const ehPadraoPP =
                  totalQuestoesProvaPaulista > 0 && qtd === totalQuestoesProvaPaulista;
                const sufixo = ehPadraoPP
                  ? " (Prova Paulista da disciplina)"
                  : qtd === 5
                    ? " (Rápida)"
                    : qtd === 10
                      ? " (Padrão)"
                      : qtd >= 20
                        ? " (Simulado completo)"
                        : "";
                return (
                  <option key={qtd} value={String(qtd)}>
                    {qtd} questões{sufixo}
                  </option>
                );
              })}
              <option value="custom">Personalizado (1 a 30)...</option>
            </select>

            {usandoQuantidadePersonalizada && (
              <input
                type="number"
                min={1}
                max={30}
                value={quantidadeQuestoes}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(30, Number(e.target.value) || 1));
                  setQuantidadeQuestoes(val);
                }}
                aria-label="Digite o número de questões (1 a 30)"
                className="w-20 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            )}

            {totalQuestoesProvaPaulista > 0 &&
              quantidadeQuestoes !== totalQuestoesProvaPaulista && (
                <button
                  type="button"
                  onClick={() => {
                    setUsandoQuantidadePersonalizada(false);
                    setQuantidadeQuestoes(Math.min(30, totalQuestoesProvaPaulista));
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[11px] font-semibold text-sky-700 transition-colors cursor-pointer"
                  title="Ajustar quantidade para o número oficial de questões desta disciplina na Prova Paulista"
                >
                  <Target className="w-3 h-3" />
                  <span>Usar {totalQuestoesProvaPaulista} questões (Prova Paulista)</span>
                </button>
              )}
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-2.5 items-stretch lg:items-center">
          <input
            type="text"
            value={instrucaoExtra}
            onChange={(e) => setInstrucaoExtra(e.target.value)}
            placeholder={configModoAtual.placeholderInstrucao}
            className="flex-1 w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <button
              type="button"
              onClick={handleGerar}
              disabled={carregando || carregandoMais || !disponibilidadePorModo[modoAvaliacao]}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-700 disabled:bg-slate-300 text-white font-semibold text-xs rounded-lg shadow-2xs transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {carregando ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>{progressoGeracao || `Gerando ${quantidadeQuestoes} Questões...`}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {avaliacao
                      ? `Regenerar (${quantidadeQuestoes} Questões)`
                      : `${configModoAtual.botaoGerar} (${quantidadeQuestoes})`}
                  </span>
                </>
              )}
            </button>

            {!avaliacao && (
              <button
                type="button"
                onClick={handleAdicionarQuestaoManual}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold text-xs rounded-lg transition-colors cursor-pointer"
                title="Montar questões manualmente com texto e imagens"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Criar Manual</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Erro */}
      {erro && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2 text-xs text-rose-700">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{erro}</span>
        </div>
      )}

      {/* Painel com as Questões Geradas / Editáveis */}
      {avaliacao && painelAberto && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
          {/* Cabeçalho da Avaliação Gerada e Controles */}
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="space-y-2 flex-1 min-w-[260px]">
              {editandoCabecalho ? (
                <div className="space-y-2 max-w-2xl">
                  <input
                    type="text"
                    value={avaliacao.titulo}
                    onChange={(e) =>
                      setAvaliacao((prev) =>
                        prev ? { ...prev, titulo: e.target.value } : prev
                      )
                    }
                    className="w-full px-3 py-1.5 bg-white border border-sky-400 rounded-lg text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    placeholder="Título da avaliação"
                  />
                  <textarea
                    rows={2}
                    value={avaliacao.orientacoesGerais}
                    onChange={(e) =>
                      setAvaliacao((prev) =>
                        prev ? { ...prev, orientacoesGerais: e.target.value } : prev
                      )
                    }
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    placeholder="Orientações pedagógicas (visível apenas para o professor)"
                  />
                  <button
                    type="button"
                    onClick={() => setEditandoCabecalho(false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-sky-600 text-white rounded-md text-xs font-semibold"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Concluir cabeçalho
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-bold text-slate-900">{avaliacao.titulo}</h4>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                    {avaliacao.questoes.length}{" "}
                    {avaliacao.questoes.length === 1 ? "questão" : "questões"}
                  </span>
                  {avaliacao.modoAvaliacao && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                      {ROTULOS_MODO[avaliacao.modoAvaliacao].tituloCurto}
                    </span>
                  )}
                  {avaliacao.formatoQuestoes && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                      {ROTULOS_FORMATO[avaliacao.formatoQuestoes]}
                    </span>
                  )}
                  {modoVisualizacao === "professor" && (
                    <button
                      type="button"
                      onClick={() => setEditandoCabecalho(true)}
                      className="p-1 text-slate-400 hover:text-sky-700 hover:bg-sky-50 rounded transition-colors"
                      title="Editar título e orientações"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-600">Exibição:</span>
                  <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                    <button
                      type="button"
                      onClick={() => setModoVisualizacao("professor")}
                      className={`px-2.5 py-1 rounded text-xs font-medium transition-all cursor-pointer ${
                        modoVisualizacao === "professor"
                          ? "bg-white text-sky-700 shadow-2xs font-bold"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Visão do Professor (Editar / Gabarito)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setModoVisualizacao("aluno");
                        setQuestaoEditandoNum(null);
                        setQuestaoImagemAbertaNum(null);
                        setEditandoCabecalho(false);
                      }}
                      className={`px-2.5 py-1 rounded text-xs font-medium transition-all cursor-pointer ${
                        modoVisualizacao === "aluno"
                          ? "bg-white text-sky-700 shadow-2xs font-bold"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Folha de Prova (Para os Alunos)
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-600">Layout:</span>
                  <div
                    className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50"
                    role="group"
                    aria-label="Layout de exibição das questões"
                  >
                    <button
                      type="button"
                      onClick={() => setLayoutQuestoes("lista")}
                      aria-pressed={layoutQuestoes === "lista"}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition-all cursor-pointer ${
                        layoutQuestoes === "lista"
                          ? "bg-white text-sky-700 shadow-2xs font-bold"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                      title="Visualizar questões em lista"
                    >
                      <List className="w-3.5 h-3.5" />
                      <span>Lista</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLayoutQuestoes("cards")}
                      aria-pressed={layoutQuestoes === "cards"}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition-all cursor-pointer ${
                        layoutQuestoes === "cards"
                          ? "bg-white text-sky-700 shadow-2xs font-bold"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                      title="Visualizar questões em 3 cards por linha"
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>Cards (3 por linha)</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopiarTexto}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                title="Copiar texto para colar no Word ou Google Docs"
              >
                {copiado ? (
                  <Check className="w-3.5 h-3.5 text-sky-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiado ? "Copiado!" : "Copiar Texto"}</span>
              </button>

              <button
                type="button"
                onClick={handleImprimirEmSeparado}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors shadow-2xs"
                title="Imprimir ou salvar PDF exclusivo desta avaliação em folha separada"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimir Avaliação em Separado</span>
              </button>
            </div>
          </div>

          {/* Orientações Gerais */}
          {avaliacao.orientacoesGerais &&
            modoVisualizacao === "professor" &&
            !editandoCabecalho && (
              <div className="p-3.5 bg-sky-50/60 border border-sky-200/70 rounded-lg text-xs text-sky-950 leading-relaxed">
                <strong>
                  {avaliacao.modoAvaliacao
                    ? ROTULOS_MODO[avaliacao.modoAvaliacao].rotuloOrientacao
                    : "Orientações Pedagógicas:"}
                </strong>{" "}
                {avaliacao.orientacoesGerais}
              </div>
            )}

          {/* Lista ou Grid de Cards (3 por linha) — rola junto com a tela, sem barra de rolagem interna */}
          <div
            className={
              layoutQuestoes === "cards"
                ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start"
                : "space-y-5 divide-y divide-slate-100"
            }
          >
            {avaliacao.questoes.map((q, idxQuestao) => {
              const emEdicao =
                modoVisualizacao === "professor" && questaoEditandoNum === q.numero;
              const painelImagemAberto =
                modoVisualizacao === "professor" &&
                (questaoImagemAbertaNum === q.numero || emEdicao);
              const ehDiscursiva =
                q.tipo === "discursiva" ||
                !q.alternativas ||
                q.alternativas.length === 0;

              return (
                <div
                  key={`${q.numero}-${idxQuestao}`}
                  className={
                    layoutQuestoes === "cards"
                      ? `p-4 rounded-xl border bg-white shadow-2xs space-y-2.5 transition-colors ${
                          emEdicao
                            ? "border-sky-400 md:col-span-2 lg:col-span-3"
                            : "border-slate-200 hover:border-sky-300"
                        }`
                      : "pt-5 first:pt-0 space-y-2.5"
                  }
                >
                  {/* Cabeçalho da Questão + Ações de Edição/Imagem/Ordem */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-xs text-slate-900">
                        Questão {q.numero}
                      </span>
                      {modoVisualizacao === "professor" && (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getCorNivel(
                            q.nivel
                          )}`}
                        >
                          {q.nivelRotulo}
                        </span>
                      )}
                      {modoVisualizacao === "professor" && q.prioridadeProvaPaulista && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                          {q.prioridadeProvaPaulista}
                        </span>
                      )}
                    </div>

                    {modoVisualizacao === "professor" && (
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setQuestaoEditandoNum(emEdicao ? null : q.numero);
                            if (emEdicao) setQuestaoImagemAbertaNum(null);
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                            emEdicao
                              ? "bg-sky-600 text-white"
                              : "text-slate-600 hover:text-sky-700 hover:bg-sky-50 border border-slate-200"
                          }`}
                          title="Editar enunciado, alternativas, gabarito e justificativa"
                        >
                          {emEdicao ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Concluir</span>
                            </>
                          ) : (
                            <>
                              <Pencil className="w-3 h-3" />
                              <span>Editar</span>
                            </>
                          )}
                        </button>

                        {!emEdicao && (
                          <button
                            type="button"
                            onClick={() => {
                              setQuestaoImagemAbertaNum(
                                questaoImagemAbertaNum === q.numero ? null : q.numero
                              );
                              setUrlImagemInput(
                                q.imagemUrl && !q.imagemUrl.startsWith("data:")
                                  ? q.imagemUrl
                                  : ""
                              );
                            }}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                              q.imagemUrl
                                ? "bg-sky-50 border-sky-300 text-sky-700"
                                : "border-slate-200 text-slate-600 hover:text-sky-700 hover:bg-sky-50"
                            }`}
                            title="Anexar, colar ou trocar imagem desta questão"
                          >
                            <ImagePlus className="w-3 h-3" />
                            <span>{q.imagemUrl ? "Imagem" : "+ Imagem"}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => moverQuestao(idxQuestao, -1)}
                          disabled={idxQuestao === 0}
                          className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 rounded"
                          title="Mover questão para cima"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moverQuestao(idxQuestao, 1)}
                          disabled={idxQuestao === avaliacao.questoes.length - 1}
                          className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 rounded"
                          title="Mover questão para baixo"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => excluirQuestao(q.numero)}
                          className="p-1 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded"
                          title="Excluir questão"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Painel de Imagem (Upload, Colar Ctrl+V ou Link + Legenda + Tamanho) */}
                  {painelImagemAberto && (
                    <div
                      onPaste={(e) => handleColarImagemQuestao(q.numero, e)}
                      className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                          <ImagePlus className="w-3.5 h-3.5 text-sky-600" />
                          Imagem da Questão {q.numero} (envie arquivo, cole Ctrl+V ou informe URL)
                        </span>
                        {!emEdicao && (
                          <button
                            type="button"
                            onClick={() => setQuestaoImagemAbertaNum(null)}
                            className="p-0.5 text-slate-400 hover:text-slate-600 rounded"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold rounded-md cursor-pointer transition-colors">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Enviar imagem</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              handleUploadImagemQuestao(q.numero, e.target.files?.[0]);
                              e.target.value = "";
                            }}
                          />
                        </label>

                        <input
                          type="text"
                          value={urlImagemInput}
                          onChange={(e) => setUrlImagemInput(e.target.value)}
                          placeholder="Ou cole a URL da imagem (ou aperte Ctrl+V aqui)..."
                          className="flex-1 min-w-[200px] px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-sky-500"
                        />

                        <button
                          type="button"
                          disabled={!urlImagemInput.trim()}
                          onClick={() => {
                            atualizarQuestao(q.numero, (item) => ({
                              ...item,
                              imagemUrl: urlImagemInput.trim(),
                              imagemLargura: item.imagemLargura || "media",
                            }));
                            setUrlImagemInput("");
                          }}
                          className="px-3 py-1.5 bg-white hover:bg-slate-100 disabled:opacity-40 border border-slate-300 text-slate-700 text-xs font-semibold rounded-md"
                        >
                          Aplicar URL
                        </button>
                        <button
                          type="button"
                          disabled={gerandoVisualQuestaoNum === q.numero}
                          onClick={() => handleGerarRecursoVisualQuestao(q)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold rounded-md transition-colors cursor-pointer"
                          title="Gerar automaticamente um infográfico, gráfico ou tabela coerente com o enunciado desta questão"
                        >
                          {gerandoVisualQuestaoNum === q.numero ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <BarChart3 className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {q.recursoVisual
                              ? "Recriar Infográfico/Gráfico (IA)"
                              : "Gerar Infográfico/Gráfico (IA)"}
                          </span>
                        </button>

                        {q.recursoVisual && (
                          <button
                            type="button"
                            onClick={() =>
                              atualizarQuestao(q.numero, (item) => ({
                                ...item,
                                recursoVisual: undefined,
                              }))
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-md"
                          >
                            <Trash2 className="w-3 h-3" />
                            Remover gráfico/infográfico
                          </button>
                        )}
                      </div>

                      {q.imagemUrl && (
                        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200/80">
                          <input
                            type="text"
                            value={q.imagemLegenda || ""}
                            onChange={(e) =>
                              atualizarQuestao(q.numero, (item) => ({
                                ...item,
                                imagemLegenda: e.target.value,
                              }))
                            }
                            placeholder="Legenda ou fonte opcional (ex.: Fonte: IBGE, 2024)"
                            className="flex-1 min-w-[200px] px-2.5 py-1 bg-white border border-slate-200 rounded-md text-xs text-slate-700"
                          />

                          <select
                            value={q.imagemLargura || "media"}
                            onChange={(e) =>
                              atualizarQuestao(q.numero, (item) => ({
                                ...item,
                                imagemLargura: e.target.value as
                                  | "pequena"
                                  | "media"
                                  | "grande",
                              }))
                            }
                            aria-label="Tamanho da imagem"
                            className="px-2 py-1 bg-white border border-slate-200 rounded-md text-xs text-slate-700"
                          >
                            <option value="pequena">Pequena</option>
                            <option value="media">Média</option>
                            <option value="grande">Grande</option>
                          </select>

                          <button
                            type="button"
                            onClick={() =>
                              atualizarQuestao(q.numero, (item) => ({
                                ...item,
                                imagemUrl: undefined,
                                imagemLegenda: undefined,
                              }))
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-md"
                          >
                            <Trash2 className="w-3 h-3" />
                            Remover imagem
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* MODO DE EDIÇÃO INLINE DA QUESTÃO */}
                  {emEdicao ? (
                    <div className="p-4 rounded-xl bg-sky-50/40 border border-sky-200 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Tipo da questão
                          </label>
                          <select
                            value={ehDiscursiva ? "discursiva" : "multipla_escolha"}
                            onChange={(e) => {
                              const novoTipo = e.target.value as
                                | "multipla_escolha"
                                | "discursiva";
                              atualizarQuestao(q.numero, (item) => ({
                                ...item,
                                tipo: novoTipo,
                                alternativas:
                                  novoTipo === "discursiva"
                                    ? undefined
                                    : item.alternativas && item.alternativas.length > 0
                                      ? item.alternativas
                                      : [
                                          { letra: "A", texto: "" },
                                          { letra: "B", texto: "" },
                                          { letra: "C", texto: "" },
                                          { letra: "D", texto: "" },
                                        ],
                              }));
                            }}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs text-slate-800"
                          >
                            <option value="multipla_escolha">Múltipla escolha</option>
                            <option value="discursiva">Discursiva</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Nível de dificuldade
                          </label>
                          <select
                            value={q.nivel}
                            onChange={(e) => {
                              const novoNivel = Number(e.target.value) as 1 | 2 | 3 | 4;
                              atualizarQuestao(q.numero, (item) => ({
                                ...item,
                                nivel: novoNivel,
                                nivelRotulo: ROTULO_NIVEL_PADRAO[novoNivel],
                              }));
                            }}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs text-slate-800"
                          >
                            <option value={1}>Nível 1 - Apoio</option>
                            <option value={2}>Nível 2 - Intermediário</option>
                            <option value={3}>Nível 3 - Adequado</option>
                            <option value={4}>Nível 4 - Avançado</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Prioridade (opcional)
                          </label>
                          <input
                            type="text"
                            value={q.prioridadeProvaPaulista || ""}
                            onChange={(e) =>
                              atualizarQuestao(q.numero, (item) => ({
                                ...item,
                                prioridadeProvaPaulista: e.target.value || undefined,
                              }))
                            }
                            placeholder="Ex.: Prioridade 1"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs text-slate-800"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Conteúdo avaliado
                          </label>
                          <input
                            type="text"
                            value={q.conteudoAvaliado || ""}
                            onChange={(e) =>
                              atualizarQuestao(q.numero, (item) => ({
                                ...item,
                                conteudoAvaliado: e.target.value || undefined,
                              }))
                            }
                            placeholder="Objeto ou conteúdo avaliado..."
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs text-slate-800"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Habilidade / Descritor
                          </label>
                          <input
                            type="text"
                            value={q.habilidadeOuDescritor}
                            onChange={(e) =>
                              atualizarQuestao(q.numero, (item) => ({
                                ...item,
                                habilidadeOuDescritor: e.target.value,
                              }))
                            }
                            placeholder="Código e descrição da habilidade/descritor..."
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs text-slate-800"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Enunciado da questão
                        </label>
                        <textarea
                          rows={4}
                          value={q.enunciado}
                          onChange={(e) =>
                            atualizarQuestao(q.numero, (item) => ({
                              ...item,
                              enunciado: e.target.value,
                            }))
                          }
                          placeholder="Digite o enunciado da questão..."
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-sky-500"
                        />
                      </div>

                      {/* Pré-visualização do recurso visual / imagem dentro do modo de edição */}
                      {q.recursoVisual && (
                        <QuestionVisualSupport recurso={q.recursoVisual} />
                      )}
                      {q.imagemUrl && (
                        <figure className="flex flex-col items-center p-2 bg-white border border-slate-200 rounded-lg">
                          <img
                            src={q.imagemUrl}
                            alt={`Imagem da questão ${q.numero}`}
                            className={`w-full h-auto rounded ${getClasseLarguraImagem(
                              q.imagemLargura
                            )}`}
                          />
                          {q.imagemLegenda && (
                            <figcaption className="mt-1.5 text-[11px] text-slate-500 italic">
                              {q.imagemLegenda}
                            </figcaption>
                          )}
                        </figure>
                      )}

                      {/* Edição das alternativas (quando múltipla escolha) */}
                      {!ehDiscursiva && q.alternativas && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-semibold text-slate-600">
                              Alternativas
                            </label>
                            {q.alternativas.length < 5 && (
                              <button
                                type="button"
                                onClick={() =>
                                  atualizarQuestao(q.numero, (item) => {
                                    const atuais = item.alternativas || [];
                                    const proxLetra =
                                      LETRAS_ALTERNATIVAS[atuais.length] || "E";
                                    return {
                                      ...item,
                                      alternativas: [
                                        ...atuais,
                                        { letra: proxLetra, texto: "" },
                                      ],
                                    };
                                  })
                                }
                                className="text-[11px] font-semibold text-sky-700 hover:underline"
                              >
                                + Adicionar alternativa
                              </button>
                            )}
                          </div>
                          {q.alternativas.map((alt, altIdx) => (
                            <div key={alt.letra} className="flex items-center gap-2">
                              <span className="w-6 text-xs font-bold text-slate-700 text-center">
                                {alt.letra})
                              </span>
                              <input
                                type="text"
                                value={alt.texto}
                                onChange={(e) =>
                                  atualizarQuestao(q.numero, (item) => ({
                                    ...item,
                                    alternativas: (item.alternativas || []).map((a, i) =>
                                      i === altIdx ? { ...a, texto: e.target.value } : a
                                    ),
                                  }))
                                }
                                placeholder={`Texto da alternativa ${alt.letra}...`}
                                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs text-slate-800"
                              />
                              {q.alternativas && q.alternativas.length > 2 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    atualizarQuestao(q.numero, (item) => ({
                                      ...item,
                                      alternativas: (item.alternativas || [])
                                        .filter((_, i) => i !== altIdx)
                                        .map((a, i) => ({
                                          ...a,
                                          letra: LETRAS_ALTERNATIVAS[i] || "E",
                                        })),
                                    }))
                                  }
                                  className="p-1 text-slate-400 hover:text-rose-600 rounded"
                                  title="Remover alternativa"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {ehDiscursiva ? "Resposta Esperada" : "Gabarito"}
                        </label>
                        <textarea
                          rows={ehDiscursiva ? 3 : 1}
                          value={q.respostaEsperadaOuGabarito}
                          onChange={(e) =>
                            atualizarQuestao(q.numero, (item) => ({
                              ...item,
                              respostaEsperadaOuGabarito: e.target.value,
                            }))
                          }
                          placeholder={
                            ehDiscursiva
                              ? "Escreva a resposta esperada completa..."
                              : "Ex.: Alternativa B"
                          }
                          className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-md text-xs text-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {ehDiscursiva
                            ? "Critérios de Correção"
                            : "Justificativa Pedagógica"}
                        </label>
                        <textarea
                          rows={2}
                          value={q.justificativaPedagogica}
                          onChange={(e) =>
                            atualizarQuestao(q.numero, (item) => ({
                              ...item,
                              justificativaPedagogica: e.target.value,
                            }))
                          }
                          className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-md text-xs text-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Ação para Retomada (opcional)
                        </label>
                        <input
                          type="text"
                          value={q.acaoRetomada || ""}
                          onChange={(e) =>
                            atualizarQuestao(q.numero, (item) => ({
                              ...item,
                              acaoRetomada: e.target.value || undefined,
                            }))
                          }
                          placeholder="Sugestão prática de recomposição para quem errar esta questão..."
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs text-slate-800"
                        />
                      </div>
                    </div>
                  ) : (
                    <>
                      {modoVisualizacao === "professor" &&
                        (q.conteudoAvaliado || q.habilidadeOuDescritor) && (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                            {q.conteudoAvaliado && (
                              <span>
                                <strong className="text-slate-700">Conteúdo:</strong>{" "}
                                {q.conteudoAvaliado}
                              </span>
                            )}
                            {q.habilidadeOuDescritor && (
                              <span className="italic">{q.habilidadeOuDescritor}</span>
                            )}
                          </div>
                        )}

                      {/* Recurso visual estruturado (infográfico, gráfico, tabela ou quadro-texto) */}
                      {q.recursoVisual && (
                        <div className="space-y-1">
                          <QuestionVisualSupport
                            recurso={q.recursoVisual}
                            compacto={layoutQuestoes === "cards"}
                          />
                        </div>
                      )}

                      {/* Alerta inteligente com 1 clique se o enunciado mencionar infográfico/gráfico/tabela sem apoio visual */}
                      {modoVisualizacao === "professor" &&
                        !q.recursoVisual &&
                        !q.imagemUrl &&
                        /\b(infogr[aá]fico|gr[aá]fico|tabela|tirinha|charge|cartaz|quadro\s+comparativo)\b/i.test(
                          q.enunciado
                        ) && (
                          <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-900">
                            <span>
                              Esta questão cita um recurso visual (infográfico/gráfico/tabela) ainda ausente.
                            </span>
                            <button
                              type="button"
                              disabled={gerandoVisualQuestaoNum === q.numero}
                              onClick={() => handleGerarRecursoVisualQuestao(q)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-md font-semibold text-[11px] cursor-pointer"
                            >
                              {gerandoVisualQuestaoNum === q.numero ? (
                                <RefreshCw className="w-3 h-3 animate-spin" />
                              ) : (
                                <BarChart3 className="w-3 h-3" />
                              )}
                              <span>
                                {gerandoVisualQuestaoNum === q.numero
                                  ? "Criando..."
                                  : "Gerar recurso visual agora"}
                              </span>
                            </button>
                          </div>
                        )}

                      <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-line font-medium">
                        {q.enunciado || (
                          <span className="text-slate-400 italic">
                            Clique em "Editar" para preencher o enunciado desta questão.
                          </span>
                        )}
                      </p>

                      {/* Imagem anexada à questão (visível tanto para o professor quanto na folha do aluno) */}
                      {q.imagemUrl && (
                        <figure className="my-2 flex flex-col items-center">
                          <img
                            src={q.imagemUrl}
                            alt={`Imagem da questão ${q.numero}`}
                            className={`w-full h-auto rounded-lg border border-slate-200 ${getClasseLarguraImagem(
                              q.imagemLargura
                            )}`}
                          />
                          {q.imagemLegenda && (
                            <figcaption className="mt-1.5 text-[11px] text-slate-500 italic text-center">
                              {q.imagemLegenda}
                            </figcaption>
                          )}
                        </figure>
                      )}

                      {/* Alternativas (Múltipla Escolha) ou Espaço Pautado (Discursiva na Folha do Aluno) */}
                      {!ehDiscursiva && q.alternativas ? (
                        <div
                          className={`grid gap-2 mt-2 ${
                            layoutQuestoes === "cards"
                              ? "grid-cols-1"
                              : "grid-cols-1 sm:grid-cols-2"
                          }`}
                        >
                          {q.alternativas.map((alt) => (
                            <div
                              key={alt.letra}
                              className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 ${
                                modoVisualizacao === "professor" &&
                                new RegExp(`\\b${alt.letra}\\b`).test(
                                  q.respostaEsperadaOuGabarito
                                )
                                  ? "bg-sky-50/80 border-sky-300 font-semibold text-sky-950"
                                  : "bg-slate-50 border-slate-200 text-slate-700"
                              }`}
                            >
                              <span className="font-bold">{alt.letra})</span>
                              <span>{alt.texto}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        modoVisualizacao === "aluno" && (
                          <div className="mt-3 space-y-4 pt-1">
                            <div className="border-b border-slate-300 h-4" />
                            <div className="border-b border-slate-300 h-4" />
                            <div className="border-b border-slate-300 h-4" />
                            <div className="border-b border-slate-300 h-4" />
                          </div>
                        )
                      )}

                      {/* Gabarito / Resposta Esperada, Justificativa Pedagógica e Ação de Retomada */}
                      {modoVisualizacao === "professor" && (
                        <div className="mt-2 space-y-2">
                          <div className="p-3 bg-sky-50/60 border border-sky-100 rounded-lg text-xs space-y-1">
                            <div className="font-bold text-sky-950">
                              {ehDiscursiva ? "Resposta Esperada:" : "Gabarito:"}{" "}
                              <span className="font-normal">
                                {q.respostaEsperadaOuGabarito}
                              </span>
                            </div>
                            {q.justificativaPedagogica && (
                              <div className="text-sky-900 leading-relaxed">
                                <strong>
                                  {ehDiscursiva
                                    ? "Critérios de Correção:"
                                    : "Justificativa Pedagógica:"}
                                </strong>{" "}
                                {q.justificativaPedagogica}
                              </div>
                            )}
                          </div>

                          {q.acaoRetomada && (
                            <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-lg text-xs text-amber-950 leading-relaxed">
                              <strong>Ação para Retomada:</strong> {q.acaoRetomada}
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* Barra inferior para expandir a prova (gerar mais questões com IA ou adicionar manual) */}
          {modoVisualizacao === "professor" && (
            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-600">
                  Construir mais questões:
                </span>
                {[3, 5, 10].map((qtdExtra) => (
                  <button
                    key={qtdExtra}
                    type="button"
                    disabled={
                      carregando ||
                      carregandoMais ||
                      !disponibilidadePorModo[modoAvaliacao]
                    }
                    onClick={() => handleGerarMaisQuestoesIA(qtdExtra)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-sky-50 hover:bg-sky-100 disabled:opacity-40 text-sky-800 border border-sky-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    {carregandoMais ? (
                      <RefreshCw className="w-3 h-3 animate-spin" />
                    ) : (
                      <Sparkles className="w-3 h-3" />
                    )}
                    <span>+{qtdExtra} com IA</span>
                  </button>
                ))}
                {carregandoMais && progressoGeracao && (
                  <span className="text-[11px] text-sky-700 font-medium">
                    {progressoGeracao}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleAdicionarQuestaoManual}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nova questão manual</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
