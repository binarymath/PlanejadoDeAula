/**
 * Retorna os títulos dinâmicos das seções 2 e 3 com base no bimestre selecionado.
 */
export function getBimesterTitles(bimestre: string) {
  const b = bimestre || "1º Bimestre";

  if (b.includes("1")) {
    return {
      tituloRecuperacao: "Aprendizagens Essenciais não consolidadas do ano anterior",
      tituloConteudos: "Mapa de Aprendizagens Essenciais — (1º Bimestre)",
      abaRecuperacao: "2. Aprendizagens Ano Anterior",
      abaConteudos: "3. Mapa de Aprendizagens 1º Bim.",
    };
  }

  if (b.includes("2")) {
    return {
      tituloRecuperacao: "Aprendizagens Essenciais não consolidadas do 1º bimestre",
      tituloConteudos: "Mapa de Aprendizagens Essenciais — (2º Bimestre)",
      abaRecuperacao: "2. Aprendizagens 1º Bim.",
      abaConteudos: "3. Mapa de Aprendizagens 2º Bim.",
    };
  }

  if (b.includes("3")) {
    return {
      tituloRecuperacao: "Aprendizagens Essenciais não consolidadas do 2º bimestre",
      tituloConteudos: "Mapa de Aprendizagens Essenciais — (3º Bimestre)",
      abaRecuperacao: "2. Aprendizagens 2º Bim.",
      abaConteudos: "3. Mapa de Aprendizagens 3º Bim.",
    };
  }

  // Padrão 4º Bimestre
  return {
    tituloRecuperacao: "Aprendizagens Essenciais não consolidadas do 3º bimestre",
    tituloConteudos: "Mapa de Aprendizagens Essenciais — (4º Bimestre)",
    abaRecuperacao: "2. Aprendizagens 3º Bim.",
    abaConteudos: "3. Mapa de Aprendizagens 4º Bim.",
  };
}
