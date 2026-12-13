/**
 * Utilitários para conversão e manipulação de imagens e URLs de Logo (incluindo Google Drive).
 */

/**
 * Extrai o ID do arquivo a partir de qualquer formato conhecido de URL do Google Drive.
 */
export function extrairIdGoogleDrive(url: string): string | null {
  const urlLimpa = (url || "").trim();
  if (!urlLimpa) return null;

  // 1. Padrão: /file/d/ID/...
  const matchFileD = urlLimpa.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (matchFileD?.[1]) return matchFileD[1];

  // 2. Padrão: id=ID (open?id=, uc?id=, thumbnail?id=, download?id=)
  const matchIdParam = urlLimpa.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (matchIdParam?.[1] && /google\.com|googleusercontent\.com/i.test(urlLimpa)) {
    return matchIdParam[1];
  }

  // 3. Padrão: lh3.googleusercontent.com/d/ID (com ou sem sufixo =w1000/=s1000)
  const matchLh3 = urlLimpa.match(/googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);
  if (matchLh3?.[1]) return matchLh3[1];

  return null;
}

/**
 * Converte qualquer link de compartilhamento do Google Drive para link direto de imagem
 * no domínio lh3.googleusercontent.com (retorna HTTP 200 direto com Access-Control-Allow-Origin: *,
 * evitando o redirecionamento 302 sem CORS de drive.google.com/thumbnail).
 *
 * Formatos suportados:
 * - https://drive.google.com/file/d/FILE_ID/view?usp=sharing
 * - https://drive.google.com/file/d/FILE_ID/view?usp=drive_link
 * - https://drive.google.com/open?id=FILE_ID
 * - https://drive.google.com/uc?id=FILE_ID
 * - https://drive.google.com/thumbnail?id=FILE_ID&sz=w1000
 * - https://lh3.googleusercontent.com/d/FILE_ID
 */
export function converterUrlGoogleDrive(url: string): string {
  const urlLimpa = url.trim();
  if (!urlLimpa) return "";

  const fileId = extrairIdGoogleDrive(urlLimpa);
  if (fileId) {
    return `https://lh3.googleusercontent.com/d/${fileId}=w1000`;
  }

  return urlLimpa;
}

function obterUrlsCandidatas(url: string): string[] {
  const urlLimpa = url.trim();
  if (!urlLimpa) return [];

  const fileId = extrairIdGoogleDrive(urlLimpa);
  if (fileId) {
    return [
      `https://lh3.googleusercontent.com/d/${fileId}=w1000`,
      `https://lh3.googleusercontent.com/d/${fileId}`,
      `https://drive.google.com/thumbnail?id=${fileId}&sz=w1000`,
    ];
  }

  return [urlLimpa];
}

async function tentarFetchImagem(url: string): Promise<string> {
  const response = await fetch(url, {
    mode: "cors",
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok) {
    throw new Error(`Falha HTTP ${response.status}`);
  }

  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  if (contentType && !contentType.startsWith("image/")) {
    throw new Error(`Resposta não é uma imagem (${contentType}).`);
  }

  const blob = await response.blob();
  if (!blob.size || (blob.type && !blob.type.startsWith("image/"))) {
    throw new Error("Conteúdo recebido não é uma imagem válida.");
  }

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const resultado = typeof reader.result === "string" ? reader.result : "";
      if (resultado.startsWith("data:image/")) {
        resolve(resultado);
      } else {
        reject(new Error("Falha ao converter o arquivo em Base64 de imagem."));
      }
    };
    reader.onerror = () => reject(new Error("Erro ao ler os bytes da imagem."));
    reader.readAsDataURL(blob);
  });
}

function tentarCanvasImagem(url: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";

    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          throw new Error("Não foi possível criar contexto 2D para a imagem.");
        }
        ctx.drawImage(img, 0, 0);
        const dataUrl = canvas.toDataURL("image/png");
        resolve(dataUrl);
      } catch (err) {
        reject(err);
      }
    };

    img.onerror = () => {
      reject(new Error("Falha ao carregar imagem via elemento HTML Image."));
    };

    img.src = url;
  });
}

/**
 * Converte uma URL de imagem (Google Drive ou link web direto) para Base64 Data URI.
 * Para Google Drive, usa diretamente lh3.googleusercontent.com/d/ID=w1000 (CORS liberado),
 * preservando formato e transparência via fetch e usando Canvas como fallback.
 */
export async function urlParaBase64(url: string): Promise<string> {
  const urlLimpa = (url || "").trim();
  if (!urlLimpa) return "";

  if (urlLimpa.startsWith("data:image/")) {
    return urlLimpa;
  }

  const candidatas = obterUrlsCandidatas(urlLimpa);

  for (const candidata of candidatas) {
    try {
      return await tentarFetchImagem(candidata);
    } catch {
      try {
        return await tentarCanvasImagem(candidata);
      } catch {
        // Tenta a próxima URL candidata
      }
    }
  }

  throw new Error(
    "Não foi possível converter a imagem. Certifique-se de que o arquivo no Google Drive esteja com o compartilhamento definido para 'Qualquer pessoa com o link' e seja uma imagem válida (PNG, JPG, WebP)."
  );
}
