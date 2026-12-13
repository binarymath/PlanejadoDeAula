import React, { useState, useEffect, useMemo } from "react";
import {
  ExternalLink,
  BookOpen,
  Sparkles,
  RefreshCw,
  AlertCircle,
  FolderOpen,
  Search,
  X,
} from "lucide-react";
import {
  carregarNotebookLMLinks,
  NotebookLMCardItem,
} from "../../services/notebooklmService";

const LINK_PASTA_CURRICULOS_PRIORIZADOS =
  "https://drive.google.com/drive/folders/1pKWDyUETkfhJfq2KjVYWNZ-Bo757eUR3?usp=sharing";

type FiltroSegmento = "todos" | "ef" | "em";

function normalizarBusca(texto: string): string {
  return (texto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function detectarSegmentoCard(card: NotebookLMCardItem): "ef" | "em" | "outro" {
  const texto = normalizarBusca(`${card.titulo} ${card.descricao} ${card.categoria}`);
  if (texto.includes("ensino medio") || /\b1ª|2ª|3ª\s*serie\b/.test(texto)) {
    return "em";
  }
  if (texto.includes("ensino fundamental") || /\b[6-9]º?\s*(ao|ano)\b/.test(texto)) {
    return "ef";
  }
  return "outro";
}

export const NotebookLMModule: React.FC = () => {
  const [cards, setCards] = useState<NotebookLMCardItem[]>([]);
  const [carregando, setCarregando] = useState<boolean>(true);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState<string>("");
  const [filtroSegmento, setFiltroSegmento] = useState<FiltroSegmento>("todos");

  const carregarDados = async () => {
    try {
      setCarregando(true);
      setErro(null);
      const dados = await carregarNotebookLMLinks();
      setCards(dados);
    } catch (e: any) {
      setErro(e.message || "Erro ao carregar os links do NotebookLM.");
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    carregarDados();
  }, []);

  const contagensSegmento = useMemo(() => {
    let ef = 0;
    let em = 0;
    cards.forEach((c) => {
      const seg = detectarSegmentoCard(c);
      if (seg === "ef") ef++;
      else if (seg === "em") em++;
    });
    return { total: cards.length, ef, em };
  }, [cards]);

  const cardsFiltrados = useMemo(() => {
    const termos = normalizarBusca(busca)
      .split(/\s+/)
      .filter(Boolean);

    return cards.filter((card) => {
      if (filtroSegmento !== "todos") {
        const seg = detectarSegmentoCard(card);
        if (seg !== filtroSegmento) return false;
      }

      if (termos.length === 0) return true;
      const textoCard = normalizarBusca(
        `${card.titulo} ${card.categoria} ${card.descricao}`
      );
      return termos.every((t) => textoCard.includes(t));
    });
  }, [cards, busca, filtroSegmento]);

  const temFiltroAtivo = busca.trim().length > 0 || filtroSegmento !== "todos";

  // Paleta de temas para o efeito autoadesivo 3D
  const obterEstiloFigurinha = (cor: NotebookLMCardItem["cor"]) => {
    switch (cor) {
      case "roxo":
        return {
          fundo: "bg-gradient-to-br from-purple-50 via-white to-purple-100/60",
          accent: "text-purple-700 bg-purple-100/80 border-purple-200",
          detalhe: "bg-purple-500",
          borda: "border-purple-200/60",
          sombra: "hover:shadow-purple-500/15",
          btn: "bg-purple-600 hover:bg-purple-700 text-white",
        };
      case "verde":
        return {
          fundo: "bg-gradient-to-br from-sky-50 via-white to-sky-100/60",
          accent: "text-sky-700 bg-sky-100/80 border-sky-200",
          detalhe: "bg-sky-500",
          borda: "border-sky-200/60",
          sombra: "hover:shadow-sky-500/15",
          btn: "bg-sky-600 hover:bg-sky-700 text-white",
        };
      case "amarelo":
        return {
          fundo: "bg-gradient-to-br from-amber-50 via-white to-amber-100/60",
          accent: "text-amber-800 bg-amber-100/80 border-amber-200",
          detalhe: "bg-amber-500",
          borda: "border-amber-200/60",
          sombra: "hover:shadow-amber-500/15",
          btn: "bg-amber-600 hover:bg-amber-700 text-white",
        };
      case "rosa":
        return {
          fundo: "bg-gradient-to-br from-rose-50 via-white to-rose-100/60",
          accent: "text-rose-700 bg-rose-100/80 border-rose-200",
          detalhe: "bg-rose-500",
          borda: "border-rose-200/60",
          sombra: "hover:shadow-rose-500/15",
          btn: "bg-rose-600 hover:bg-rose-700 text-white",
        };
      case "cinza":
        return {
          fundo: "bg-gradient-to-br from-slate-50 via-white to-slate-100/60",
          accent: "text-slate-700 bg-slate-100/80 border-slate-200",
          detalhe: "bg-slate-500",
          borda: "border-slate-200/60",
          sombra: "hover:shadow-slate-500/15",
          btn: "bg-slate-700 hover:bg-slate-800 text-white",
        };
      case "azul":
      default:
        return {
          fundo: "bg-gradient-to-br from-sky-50 via-white to-sky-100/60",
          accent: "text-sky-800 bg-sky-100/80 border-sky-200",
          detalhe: "bg-sky-500",
          borda: "border-sky-200/60",
          sombra: "hover:shadow-sky-500/15",
          btn: "bg-sky-600 hover:bg-sky-700 text-white",
        };
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho Limpo em Fundo Branco com Busca e Filtro */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-tr from-sky-500 to-indigo-600 text-white rounded-xl shadow-sm shadow-sky-500/20">
              <BookOpen className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800">
                Consulte o nosso Gemini Notebook
              </h2>
              <p className="text-xs text-slate-500">
                Acesse cadernos de apoio inteligente gerados com materiais curriculares oficiais e planos de aula.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={LINK_PASTA_CURRICULOS_PRIORIZADOS}
              target="_blank"
              rel="noopener noreferrer"
              title="Abrir pasta dos Currículos Priorizados no Google Drive"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-sky-50 text-slate-600 hover:text-sky-700 border border-slate-200 hover:border-sky-300 rounded-lg text-xs font-semibold transition-colors shadow-2xs"
            >
              <FolderOpen className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span>Currículos Priorizados</span>
              <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />
            </a>

            {!carregando && cards.length > 0 && (
              <span className="text-xs font-semibold text-slate-500 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-full">
                {temFiltroAtivo
                  ? `${cardsFiltrados.length} de ${cards.length} cadernos`
                  : `${cards.length} cadernos disponíveis`}
              </span>
            )}
          </div>
        </div>

        {/* Barra de Busca com Lupa + Filtros por Segmento */}
        {!carregando && cards.length > 0 && (
          <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar disciplina, segmento ou tema (ex.: Matemática, Biologia, Ensino Médio)..."
                aria-label="Buscar cadernos do Gemini Notebook"
                className="w-full pl-9 pr-9 py-2 bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 focus:border-sky-500 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 transition-all"
              />
              {busca && (
                <button
                  type="button"
                  onClick={() => setBusca("")}
                  title="Limpar busca"
                  aria-label="Limpar busca"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 rounded hover:bg-slate-100 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {(contagensSegmento.ef > 0 || contagensSegmento.em > 0) && (
              <div className="inline-flex items-center gap-1 bg-slate-100/80 p-1 rounded-lg border border-slate-200/80 self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setFiltroSegmento("todos")}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${
                    filtroSegmento === "todos"
                      ? "bg-white text-sky-700 shadow-2xs border border-slate-200/80"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Todos ({contagensSegmento.total})
                </button>
                {contagensSegmento.ef > 0 && (
                  <button
                    type="button"
                    onClick={() => setFiltroSegmento("ef")}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${
                      filtroSegmento === "ef"
                        ? "bg-white text-sky-700 shadow-2xs border border-slate-200/80"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Fundamental ({contagensSegmento.ef})
                  </button>
                )}
                {contagensSegmento.em > 0 && (
                  <button
                    type="button"
                    onClick={() => setFiltroSegmento("em")}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${
                      filtroSegmento === "em"
                        ? "bg-white text-sky-700 shadow-2xs border border-slate-200/80"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Ensino Médio ({contagensSegmento.em})
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Erro ao carregar */}
      {erro && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3 text-xs text-rose-700">
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Aviso: </span>
            <span>{erro}</span>
          </div>
        </div>
      )}

      {/* Grid de Cards em formato de Figurinhas Autoadesivas 3D */}
      {carregando ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
          <RefreshCw className="w-8 h-8 animate-spin text-sky-500" />
          <span className="text-xs font-medium">Carregando cadernos do Gemini Notebook...</span>
        </div>
      ) : cards.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <FolderOpen className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-700">Nenhum link cadastrado no arquivo</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Abra o arquivo <code className="font-mono font-bold">public/notebooklm_links.txt</code> e adicione seus cadernos do Gemini Notebook para visualizá-los aqui como figurinhas.
          </p>
        </div>
      ) : cardsFiltrados.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
          <div className="w-11 h-11 rounded-full bg-sky-50 text-sky-600 flex items-center justify-center mx-auto">
            <Search className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-slate-700">
            Nenhum caderno encontrado{busca.trim() ? ` para "${busca.trim()}"` : ""}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Tente buscar por outra disciplina (ex.: Matemática, História, Física) ou limpe os filtros ativos.
          </p>
          <button
            type="button"
            onClick={() => {
              setBusca("");
              setFiltroSegmento("todos");
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold transition-colors shadow-2xs"
          >
            <X className="w-3.5 h-3.5" />
            <span>Limpar filtros</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 p-2">
          {cardsFiltrados.map((card) => {
            const estilo = obterEstiloFigurinha(card.cor);

            return (
              <div
                key={card.id}
                className={`group relative transition-all duration-300 ease-out transform ${card.rotacao} hover:-translate-y-2.5 hover:z-20`}
              >
                {/* Sombra da Figurinha Projetada no Fundo */}
                <div className="absolute inset-0 rounded-2xl bg-slate-800/10 blur-md transform translate-y-3 translate-x-1 group-hover:translate-y-6 group-hover:blur-xl group-hover:bg-slate-900/15 transition-all duration-300" />

                {/* Corpo do Adesivo: Borda Branca Grossa de Vinil + Recorte 3D */}
                <div
                  className={`relative rounded-2xl p-5 ${estilo.fundo} border-4 border-white shadow-[0_4px_12px_rgba(0,0,0,0.08),0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-slate-200/70 transition-all duration-300 group-hover:shadow-2xl ${estilo.sombra} flex flex-col justify-between min-h-[220px] overflow-hidden`}
                >
                  {/* Detalhe de Brilho Translúcido Superior (Glossy Sticker Finish) */}
                  <div className="absolute top-0 left-0 right-0 h-16 bg-gradient-to-b from-white/70 via-white/20 to-transparent pointer-events-none rounded-t-xl" />

                  {/* Dobra de Adesivo Descolando no Canto Superior Direito (Peel Corner) */}
                  <div className="absolute top-0 right-0 w-8 h-8 pointer-events-none overflow-hidden">
                    <div className="absolute top-0 right-0 w-12 h-12 bg-gradient-to-bl from-slate-200/70 via-white/80 to-transparent transform rotate-45 translate-x-6 -translate-y-6 shadow-2xs border-b border-l border-white/60" />
                  </div>

                  {/* Topo do Card: Categoria + Ícone Gemini Notebook */}
                  <div className="relative z-10 flex items-center justify-between gap-2 mb-3">
                    <span
                      className={`px-2.5 py-0.5 text-[10px] font-bold rounded-full uppercase tracking-wider border shadow-2xs ${estilo.accent}`}
                    >
                      {card.categoria}
                    </span>

                    <div className="flex items-center gap-1 text-[11px] font-bold text-slate-500 bg-white/80 px-2 py-0.5 rounded-md border border-slate-200/60 shadow-2xs">
                      <Sparkles className="w-3 h-3 text-sky-500" />
                      <span>Gemini Notebook</span>
                    </div>
                  </div>

                  {/* Título e Descrição */}
                  <div className="relative z-10 space-y-1.5 flex-1">
                    <h3 className="text-sm font-bold text-slate-900 leading-snug group-hover:text-sky-700 transition-colors">
                      {card.titulo}
                    </h3>
                    <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                      {card.descricao}
                    </p>
                  </div>

                  {/* Rodapé do Adesivo: Botão de Ação Direta */}
                  <div className="relative z-10 pt-4 mt-2 border-t border-slate-200/50 flex items-center justify-between">
                    <span className="text-[10px] text-slate-400 font-medium">
                      Gemini Notebook
                    </span>

                    <a
                      href={card.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold shadow-xs transition-transform group-hover:scale-105 active:scale-95 ${estilo.btn}`}
                    >
                      <span>Abrir Caderno</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
