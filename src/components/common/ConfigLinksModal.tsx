import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Upload,
  Download,
  CheckCircle2,
  AlertCircle,
  Shield,
  HardDrive,
} from "lucide-react";
import { LessonPlanState } from "../../types/lessonPlan";
import {
  gerarBackupCompleto,
  restaurarBackupCompleto,
} from "../../services/configLinksService";

interface ConfigLinksModalProps {
  isOpen: boolean;
  onClose: () => void;
  dadosAtuais: LessonPlanState;
  onRestaurarDados: (novosDados: LessonPlanState) => void;
}

export const ConfigLinksModal: React.FC<ConfigLinksModalProps> = ({
  isOpen,
  onClose,
  dadosAtuais,
  onRestaurarDados,
}) => {
  const [feedback, setFeedback] = useState<{
    tipo: "sucesso" | "erro";
    mensagem: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setFeedback(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCarregarArquivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const conteudo = event.target?.result as string;
        const parsed = JSON.parse(conteudo);
        restaurarBackupCompleto(parsed, onRestaurarDados);
        setFeedback({
          tipo: "sucesso",
          mensagem: `Backup "${file.name}" restaurado com sucesso!`,
        });

        setTimeout(() => {
          onClose();
        }, 1500);
      } catch {
        setFeedback({
          tipo: "erro",
          mensagem:
            "Não foi possível restaurar o arquivo selecionado. Verifique se escolheu um arquivo de backup válido.",
        });
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleBaixarBackup = () => {
    try {
      const backup = gerarBackupCompleto(dadosAtuais);
      const nomeArquivo = `backup-planejamento-${dadosAtuais.componenteCurricular || "aula"}-${
        dadosAtuais.bimestre || "bimestre"
      }.json`
        .toLowerCase()
        .replace(/\s+/g, "-");

      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nomeArquivo;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setFeedback({
        tipo: "sucesso",
        mensagem:
          "Backup baixado com sucesso! Guarde o arquivo em um local seguro.",
      });
    } catch {
      setFeedback({
        tipo: "erro",
        mensagem: "Não foi possível gerar o arquivo de backup. Tente novamente.",
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-sky-50 text-sky-600 border border-sky-100 rounded-xl">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Backup e Restauração
              </h3>
              <p className="text-xs text-slate-500">
                Salve ou recupere seus links, disciplinas e planejamentos em 1 clique
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Conteúdo */}
        <div className="p-6 space-y-5">
          {feedback && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-center gap-2.5 ${
                feedback.tipo === "sucesso"
                  ? "bg-sky-50 border-sky-200 text-sky-800"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              {feedback.tipo === "sucesso" ? (
                <CheckCircle2 className="w-4 h-4 text-sky-600 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
              )}
              <span className="font-medium">{feedback.mensagem}</span>
            </div>
          )}

          <input
            type="file"
            ref={fileInputRef}
            accept=".json,application/json"
            onChange={handleCarregarArquivo}
            className="hidden"
          />

          {/* Ações Principais */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-5 rounded-xl border border-slate-200 bg-white hover:border-sky-300 transition-colors flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                  <Download className="w-5 h-5" />
                </div>
                <h4 className="text-sm font-bold text-slate-900">
                  Salvar Backup
                </h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Guarda escola, turmas, feriados, textos gerados, disciplinas e links de planilhas.
                </p>
              </div>
              <button
                type="button"
                onClick={handleBaixarBackup}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-semibold transition-colors shadow-2xs"
              >
                <Download className="w-4 h-4" />
                <span>Baixar Backup Completo</span>
              </button>
            </div>

            <div className="p-5 rounded-xl border border-slate-200 bg-white hover:border-sky-300 transition-colors flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                  <Upload className="w-5 h-5" />
                </div>
                <h4 className="text-sm font-bold text-slate-900">
                  Restaurar Backup
                </h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Envie um arquivo de backup salvo anteriormente para recuperar tudo automaticamente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-800 hover:text-sky-700 border border-slate-300 hover:border-sky-400 rounded-xl text-xs font-semibold transition-colors"
              >
                <Upload className="w-4 h-4" />
                <span>Enviar Arquivo de Backup</span>
              </button>
            </div>
          </div>

          {/* Aviso discreto de privacidade */}
          <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200/80">
            <Shield className="w-4 h-4 text-sky-600 mt-0.5 flex-shrink-0" />
            <p className="text-xs text-slate-600 leading-relaxed">
              <strong className="text-slate-800">Privacidade protegida:</strong> sua chave de API do Gemini nunca é incluída no backup. Você pode restaurar seus dados em outro computador ou após limpar o navegador.
            </p>
          </div>
        </div>

        {/* Rodapé */}
        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
