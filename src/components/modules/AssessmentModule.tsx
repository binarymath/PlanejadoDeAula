import React, { useState, useEffect } from "react";
import { Check, Sparkles } from "lucide-react";
import { LessonPlanState } from "../../types/lessonPlan";
import { AssessmentAssistant } from "../common/AssessmentAssistant";
import { obterGeminiApiKey } from "../../services/geminiScheduleService";

interface AssessmentModuleProps {
  data: LessonPlanState;
}

export const AssessmentModule: React.FC<AssessmentModuleProps> = ({ data }) => {
  const [apiKey, setApiKey] = useState<string>(() => obterGeminiApiKey());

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

  return (
    <div className="space-y-6">
      {/* Cabeçalho do Módulo */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-sky-50 text-sky-600 rounded-lg border border-sky-100">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800">
                9. Sugestão de Avaliação
              </h2>
              <p className="text-xs text-slate-500">
                Escolha o foco da prova: <strong>Preparação para Prova Paulista</strong>,{" "}
                <strong>Objetos de Conhecimento do bimestre</strong> ou{" "}
                <strong>Diagnóstico para Retomada</strong> (bimestre ou ano anterior).
              </p>
            </div>
          </div>

          {/* Status da IA */}
          <div className="flex items-center gap-2">
            {apiKey ? (
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-50 border border-sky-200 text-sky-800 rounded-lg text-xs font-semibold shadow-2xs">
                <Check className="w-4 h-4 stroke-[3] text-sky-600" />
                <span>IA Pronta</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg text-xs font-medium">
                <span>Chave Gemini não configurada (configure no topo do sistema)</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Assistente de Formação e Gerenciamento da Avaliação */}
      <AssessmentAssistant data={data} />
    </div>
  );
};
