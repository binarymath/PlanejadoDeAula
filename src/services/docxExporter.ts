import PizZip from "pizzip";
import Docxtemplater from "docxtemplater";
import { saveAs } from "file-saver";
import { LessonPlanState } from "../types/lessonPlan";
import { getBimesterTitles } from "../utils/bimesterHelper";
import { urlParaBase64 } from "../utils/imageHelper";

interface LogoDocxPreparado {
  bytes: Uint8Array;
  ext: "png" | "jpeg";
  widthEmu: number;
  heightEmu: number;
}

const MAX_LOGO_WIDTH_EMU = 9400000; // ~26,1 cm (alinhado à largura da tabela em paisagem)
const MAX_LOGO_HEIGHT_EMU = 1371600; // ~3,81 cm (equivalente a max-h-36 / 144px do PDF)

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
 * Carrega a imagem no navegador para obter as dimensões reais e garantir formato compatível
 * com Word/LibreOffice/Google Docs (PNG ou JPEG), preservando a proporção exata do PDF.
 */
async function prepararLogoParaDocx(dataUri: string): Promise<LogoDocxPreparado | null> {
  if (!dataUri || !dataUri.startsWith("data:image/")) return null;

  const mimeMatch = dataUri.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
  const mime = (mimeMatch?.[1] || "image/png").toLowerCase();

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Não foi possível decodificar o logotipo."));
      el.src = dataUri;
    });

    const natW = img.naturalWidth || 800;
    const natH = img.naturalHeight || 200;
    const aspect = natW / natH;

    let widthEmu = MAX_LOGO_WIDTH_EMU;
    let heightEmu = Math.round(widthEmu / aspect);
    if (heightEmu > MAX_LOGO_HEIGHT_EMU) {
      heightEmu = MAX_LOGO_HEIGHT_EMU;
      widthEmu = Math.round(heightEmu * aspect);
    }

    // Word aceita PNG e JPEG nativamente; outros formatos (webp, svg, gif) são convertidos para PNG
    if (mime === "image/png" || mime === "image/jpeg" || mime === "image/jpg") {
      return {
        bytes: dataURItoUint8Array(dataUri),
        ext: mime === "image/png" ? "png" : "jpeg",
        widthEmu,
        heightEmu,
      };
    }

    const canvas = document.createElement("canvas");
    canvas.width = natW;
    canvas.height = natH;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(img, 0, 0, natW, natH);
      const pngUri = canvas.toDataURL("image/png");
      return {
        bytes: dataURItoUint8Array(pngUri),
        ext: "png",
        widthEmu,
        heightEmu,
      };
    }
  } catch (err) {
    console.warn("Falha ao medir/converter logotipo para DOCX, usando fallback:", err);
  }

  // Fallback seguro caso o navegador não consiga medir a imagem
  if (mime === "image/png" || mime === "image/jpeg" || mime === "image/jpg") {
    return {
      bytes: dataURItoUint8Array(dataUri),
      ext: mime === "image/png" ? "png" : "jpeg",
      widthEmu: MAX_LOGO_WIDTH_EMU,
      heightEmu: Math.round(MAX_LOGO_HEIGHT_EMU * 0.85),
    };
  }

  return null;
}

/**
 * Monta o parágrafo OpenXML com o logotipo centralizado no topo do documento,
 * espelhando fielmente a visualização de impressão / PDF.
 */
function criarParagrafoLogoXml(logo: LogoDocxPreparado): string {
  return (
    `<w:p>` +
    `<w:pPr>` +
    `<w:jc w:val="center"/>` +
    `<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="6" w:color="000000"/></w:pBdr>` +
    `<w:spacing w:before="0" w:after="160"/>` +
    `</w:pPr>` +
    `<w:r>` +
    `<w:drawing>` +
    `<wp:inline distT="0" distB="0" distL="0" distR="0">` +
    `<wp:extent cx="${logo.widthEmu}" cy="${logo.heightEmu}"/>` +
    `<wp:effectExtent l="0" t="0" r="0" b="0"/>` +
    `<wp:docPr id="101" name="LogoEscola" descr="Logotipo da Escola"/>` +
    `<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
    `<a:graphic>` +
    `<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
    `<pic:pic>` +
    `<pic:nvPicPr>` +
    `<pic:cNvPr id="101" name="logo_escola.${logo.ext}"/>` +
    `<pic:cNvPicPr><a:picLocks noChangeAspect="1" noChangeArrowheads="1"/></pic:cNvPicPr>` +
    `</pic:nvPicPr>` +
    `<pic:blipFill>` +
    `<a:blip r:embed="rIdLogoEscola"/>` +
    `<a:stretch><a:fillRect/></a:stretch>` +
    `</pic:blipFill>` +
    `<pic:spPr>` +
    `<a:xfrm><a:off x="0" y="0"/><a:ext cx="${logo.widthEmu}" cy="${logo.heightEmu}"/></a:xfrm>` +
    `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>` +
    `</pic:spPr>` +
    `</pic:pic>` +
    `</a:graphicData>` +
    `</a:graphic>` +
    `</wp:inline>` +
    `</w:drawing>` +
    `</w:r>` +
    `</w:p>`
  );
}

/**
 * Gera e realiza o download do arquivo .docx final preenchido.
 * - Sem cabeçalho institucional fixo no modelo: o logotipo exibido no topo é exatamente
 *   o mesmo logotipo (arquivo ou URL) configurado pelo usuário para a visualização/PDF.
 * - Se não houver logotipo, o documento inicia diretamente na tabela.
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

    // 2. Resolve o logotipo da escola (arquivo em base64 ou URL configurada — mesmo do PDF)
    let logoDataUri =
      data.logoEscolaBase64 && data.logoEscolaBase64.startsWith("data:image/")
        ? data.logoEscolaBase64
        : "";

    if (!logoDataUri && data.logoEscolaUrl && data.logoEscolaUrl.trim()) {
      try {
        logoDataUri = await urlParaBase64(data.logoEscolaUrl.trim());
      } catch (e) {
        console.warn("Não foi possível converter o logotipo por URL para o DOCX:", e);
      }
    }

    const hasLogo = Boolean(
      logoDataUri ||
        (data.logoEscolaBase64 && data.logoEscolaBase64.trim().length > 0) ||
        (data.logoEscolaUrl && data.logoEscolaUrl.trim().length > 0)
    );

    const logoPreparado = logoDataUri ? await prepararLogoParaDocx(logoDataUri) : null;

    // 3. Injeta o logotipo do usuário no topo do documento (ou remove o espaço reservado se não houver logo)
    const placeholderXml = "<w:p><w:r><w:t>{logoPlaceholder}</w:t></w:r></w:p>";
    const documentXmlFile = zip.file("word/document.xml");
    if (documentXmlFile) {
      let documentXml = documentXmlFile.asText();
      if (logoPreparado) {
        const mediaPath = `word/media/logo_escola.${logoPreparado.ext}`;
        zip.file(mediaPath, logoPreparado.bytes);

        const relsFile = zip.file("word/_rels/document.xml.rels");
        if (relsFile) {
          let relsXml = relsFile.asText();
          if (!relsXml.includes('Id="rIdLogoEscola"')) {
            relsXml = relsXml.replace(
              "</Relationships>",
              `<Relationship Id="rIdLogoEscola" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo_escola.${logoPreparado.ext}"/></Relationships>`
            );
            zip.file("word/_rels/document.xml.rels", relsXml);
          }
        }

        documentXml = documentXml.replace(placeholderXml, criarParagrafoLogoXml(logoPreparado));
      } else {
        documentXml = documentXml.replace(placeholderXml, "");
      }
      zip.file("word/document.xml", documentXml);
    }

    // 4. Inicializa o docxtemplater com suporte a quebra de linha (\n)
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
    const exibirEscola = Boolean(nomeEscolaLimpo) || !hasLogo;
    const nomeEscolaDocx =
      nomeEscolaLimpo || "________________________________________________";

    // 5. Formata os dados para o template
    const renderData = {
      // Títulos dinâmicos conforme o bimestre selecionado
      tituloSecaoRecuperacao: bimesterTitles.tituloRecuperacao,
      tituloSecaoConteudos: bimesterTitles.tituloConteudos,

      exibirEscola,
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

    // 6. Executa a substituição dos dados
    doc.render(renderData);

    // 7. Gera o blob final do Word
    const out = doc.getZip().generate({
      type: "blob",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    // 8. Define o nome do arquivo final
    const professorSanitized = (data.nomeProfessor || "Professor").replace(/[^a-zA-Z0-9]/g, "_");
    const materiaSanitized = (data.componenteCurricular || "Materia").replace(/[^a-zA-Z0-9]/g, "_");
    const fileName = customFileName || `GUIA_BIMESTRAL_${materiaSanitized}_${professorSanitized}.docx`;

    // 9. Dispara o download no navegador
    saveAs(out, fileName);
    return true;
  } catch (error) {
    console.error("Erro ao gerar o documento DOCX:", error);
    throw error;
  }
}
