/**
 * Retorna os títulos dinâmicos das seções 2 e 3 com base no bimestre selecionado.
 */
export function getBimesterTitles(bimestre: string) {
  const b = bimestre || "1º Bimestre";

  if (b.includes("1")) {
    return {
      tituloRecuperacao: "Descritores Foco de Atenção (Ano Anterior)",
      tituloConteudos: "Mapa de Aprendizagens Essenciais — (1º Bimestre)",
      abaRecuperacao: "2. Descritores Foco Ano Anterior",
      abaConteudos: "3. Mapa de Aprendizagens 1º Bim.",
    };
  }

  if (b.includes("2")) {
    return {
      tituloRecuperacao: "Descritores Foco de Atenção (1º Bimestre)",
      tituloConteudos: "Mapa de Aprendizagens Essenciais — (2º Bimestre)",
      abaRecuperacao: "2. Descritores Foco 1º Bim.",
      abaConteudos: "3. Mapa de Aprendizagens 2º Bim.",
    };
  }

  if (b.includes("3")) {
    return {
      tituloRecuperacao: "Descritores Foco de Atenção (2º Bimestre)",
      tituloConteudos: "Mapa de Aprendizagens Essenciais — (3º Bimestre)",
      abaRecuperacao: "2. Descritores Foco 2º Bim.",
      abaConteudos: "3. Mapa de Aprendizagens 3º Bim.",
    };
  }

  // Padrão 4º Bimestre
  return {
    tituloRecuperacao: "Descritores Foco de Atenção (3º Bimestre)",
    tituloConteudos: "Mapa de Aprendizagens Essenciais — (4º Bimestre)",
    abaRecuperacao: "2. Descritores Foco 3º Bim.",
    abaConteudos: "3. Mapa de Aprendizagens 4º Bim.",
  };
}
