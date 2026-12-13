import PizZip from "pizzip";
import Docxtemplater from "docxtemplater";
import { saveAs } from "file-saver";
import { LessonPlanState } from "../types/lessonPlan";
import { getBimesterTitles } from "../utils/bimesterHelper";

/**
 * Converte data URI em Uint8Array
 */
function dataURItoUint8Array(dataURI: string): Uint8Array {
  const parts = dataURI.split(",");
  const binary = atob(parts[1]);
  const array = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    array[i] = binary.charCodeAt(i);
  }
  return array;
}

/**
 * Gera e realiza o download do arquivo .docx final preenchido.
 * - Cabeçalho: só é exibido se houver Logo da Escola enviado.
 * - Se não houver logo, o cabeçalho fica completamente vazio e o documento inicia na tabela.
 */
export async function generateAndDownloadDocx(data: LessonPlanState, customFileName?: string) {
  try {
    // 1. Carrega o template preparado contendo os marcadores
    const response = await fetch("/template_preparado.docx");
    if (!response.ok) {
      throw new Error("Não foi possível carregar o arquivo modelo 'template_preparado.docx'.");
    }

    const content = await response.arrayBuffer();
    const zip = new PizZip(content);

    const hasLogoBase64 = Boolean(data.logoEscolaBase64 && data.logoEscolaBase64.startsWith("data:image/"));
    const hasLogo = hasLogoBase64 || Boolean(data.logoEscolaUrl && data.logoEscolaUrl.trim().length > 0);

    // 2. Se o usuário enviou logo personalizado da escola, injeta em image2.png (posição do logo escolar)
    if (hasLogoBase64) {
      try {
        const imgBytes = dataURItoUint8Array(data.logoEscolaBase64);
        zip.file("word/media/image2.png", imgBytes);
      } catch (e) {
        console.warn("Falha ao injetar logo da escola:", e);
      }
    }

    // 3. Inicializa o docxtemplater com suporte a quebra de linha (\n)
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
    });

    const bimesterTitles = getBimesterTitles(data.bimestre);

    let bimestreFormatado = data.bimestre || "1º Bimestre";
    if (data.dataInicioBimestre || data.dataFimBimestre) {
      const formatBR = (d?: string) => {
        if (!d) return "__/__/____";
        const [y, m, day] = d.split("-");
        return y && m && day ? `${day}/${m}/${y}` : d;
      };
      bimestreFormatado += ` (Período: ${formatBR(data.dataInicioBimestre)} até ${formatBR(data.dataFimBimestre)})`;
    }

    const limparColchetes = (texto?: string) =>
      texto && texto.trim() ? texto.replace(/\[|\]/g, "") : "Não informado.";

    const nomeEscolaLimpo = (data.nomeEscola || "").trim();
    const nomeEscolaDocx =
      nomeEscolaLimpo || (hasLogo ? "" : "________________________________________________");

    // 4. Formata os dados para o template
    const renderData = {
      // Título do cabeçalho oficial de largura total
      headerEscolaNome: nomeEscolaDocx.toUpperCase(),

      // Títulos dinâmicos conforme o bimestre selecionado
      tituloSecaoRecuperacao: bimesterTitles.tituloRecuperacao,
      tituloSecaoConteudos: bimesterTitles.tituloConteudos,

      nomeEscola: nomeEscolaDocx,
      nomeProfessor: data.nomeProfessor || "_______________________________",
      componenteCurricular: data.componenteCurricular
        ? data.componenteCurricular.toLocaleUpperCase("pt-BR")
        : "___________________",
      anoEscolar: data.anoEscolar || "__________",
      bimestre: bimestreFormatado,
      aulasPrevistas: data.aulasPrevistas || "____",
      controleFrequencia: data.controleFrequencia || "Acompanhamento diário no Diário Digital (SED)",

      aprendizagensNaoConsolidadas: limparColchetes(data.aprendizagensNaoConsolidadas),
      objetosConhecimento: limparColchetes(data.objetosConhecimento),
      competenciasSocioemocionais: limparColchetes(data.competenciasSocioemocionais),
      cronograma: limparColchetes(data.cronograma),
      metodologiaAtiva: limparColchetes(data.metodologiaAtiva),
      criterioAvaliacao: limparColchetes(data.criterioAvaliacao),
      referenciasApoio: limparColchetes(data.referenciasApoio),
    };

    // 5. Executa a substituição dos dados
    doc.render(renderData);

    // 6. Gera o blob final do Word
    const out = doc.getZip().generate({
      type: "blob",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    // 7. Define o nome do arquivo final
    const professorSanitized = (data.nomeProfessor || "Professor").replace(/[^a-zA-Z0-9]/g, "_");
    const materiaSanitized = (data.componenteCurricular || "Materia").replace(/[^a-zA-Z0-9]/g, "_");
    const fileName = customFileName || `GUIA_BIMESTRAL_${materiaSanitized}_${professorSanitized}.docx`;

    // 8. Dispara o download no navegador
    saveAs(out, fileName);
    return true;
  } catch (error) {
    console.error("Erro ao gerar o documento DOCX:", error);
    throw error;
  }
}
