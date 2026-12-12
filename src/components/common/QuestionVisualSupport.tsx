import React from "react";
import type { RecursoVisualQuestao } from "../../services/geminiAssessmentService";

const CORES_GRAFICO = [
  "#0284c7", // sky-600
  "#0ea5e9", // sky-500
  "#6366f1", // indigo-500
  "#10b981", // emerald-500
  "#f59e0b", // amber-500
  "#ec4899", // pink-500
  "#64748b", // slate-500
];

function escaparHtml(str?: string): string {
  return (str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function obterValorNumerico(item: { valor?: number; valorTexto?: string }): number | null {
  if (typeof item.valor === "number" && Number.isFinite(item.valor) && item.valor >= 0) {
    return item.valor;
  }
  if (item.valorTexto) {
    const match = item.valorTexto.replace(/\./g, "").replace(",", ".").match(/\d+(?:\.\d+)?/);
    if (match) {
      const n = Number(match[0]);
      if (Number.isFinite(n) && n >= 0) return n;
    }
  }
  return null;
}

function construirSegmentosPizza(
  itens: NonNullable<RecursoVisualQuestao["itens"]>
): { rotulo: string; valor: number; percentual: number; cor: string; path: string }[] {
  const validos = itens
    .map((item, idx) => ({
      rotulo: item.rotulo,
      valor: obterValorNumerico(item) ?? 0,
      cor: item.destaque ? "#0284c7" : CORES_GRAFICO[idx % CORES_GRAFICO.length],
    }))
    .filter((i) => i.valor > 0);

  const total = validos.reduce((acc, i) => acc + i.valor, 0);
  if (total <= 0) return [];

  let anguloAtual = -Math.PI / 2;
  const cx = 80;
  const cy = 80;
  const r = 70;

  return validos.map((item) => {
    const fracao = item.valor / total;
    const angulo = fracao * Math.PI * 2;
    const x1 = cx + r * Math.cos(anguloAtual);
    const y1 = cy + r * Math.sin(anguloAtual);
    const anguloFim = anguloAtual + angulo;
    const x2 = cx + r * Math.cos(anguloFim);
    const y2 = cy + r * Math.sin(anguloFim);
    const largeArc = angulo > Math.PI ? 1 : 0;

    // Caso 100% em um único item
    const path =
      fracao >= 0.9999
        ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
        : `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;

    anguloAtual = anguloFim;
    return {
      rotulo: item.rotulo,
      valor: item.valor,
      percentual: Math.round(fracao * 100),
      cor: item.cor,
      path,
    };
  });
}

interface QuestionVisualSupportProps {
  recurso: RecursoVisualQuestao;
  compacto?: boolean;
}

export const QuestionVisualSupport: React.FC<QuestionVisualSupportProps> = ({
  recurso,
  compacto = false,
}) => {
  const itens = recurso.itens || [];
  const valoresNumericos = itens
    .map((item) => obterValorNumerico(item))
    .filter((v): v is number => v !== null);
  const maxValor = valoresNumericos.length > 0 ? Math.max(...valoresNumericos, 1) : 1;

  return (
    <figure className="my-2.5 rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
      {/* Cabeçalho do Recurso Visual */}
      <div className="px-3.5 py-2.5 bg-slate-800 text-white">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold tracking-tight">{recurso.titulo}</span>
          <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-white/15 text-sky-100 font-semibold">
            {recurso.tipo === "infografico"
              ? "Infográfico"
              : recurso.tipo === "grafico_barras"
                ? "Gráfico de Barras"
                : recurso.tipo === "grafico_pizza"
                  ? "Gráfico de Setores"
                  : recurso.tipo === "tabela"
                    ? "Tabela"
                    : "Texto-Base"}
          </span>
        </div>
        {recurso.subtitulo && (
          <p className="text-[11px] text-slate-300 mt-0.5">{recurso.subtitulo}</p>
        )}
      </div>

      {/* Corpo do Recurso */}
      <div className="p-3.5 bg-white space-y-2.5">
        {/* 1. INFOGRÁFICO */}
        {recurso.tipo === "infografico" && itens.length > 0 && (
          <div className="space-y-2">
            {itens.map((item, idx) => {
              const num = obterValorNumerico(item);
              const pct = num !== null ? Math.max(8, Math.round((num / maxValor) * 100)) : null;
              const valorExibicao =
                item.valorTexto ||
                (num !== null ? `${num}${recurso.unidade ? ` ${recurso.unidade}` : ""}` : "");

              return (
                <div
                  key={`${item.rotulo}-${idx}`}
                  className={`p-2.5 rounded-lg border ${
                    item.destaque
                      ? "bg-sky-50/80 border-sky-300"
                      : "bg-slate-50/70 border-slate-200"
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                          item.destaque
                            ? "bg-sky-600 text-white"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span
                        className={`text-xs ${
                          item.destaque ? "font-bold text-sky-950" : "font-semibold text-slate-800"
                        }`}
                      >
                        {item.rotulo}
                      </span>
                    </div>
                    {valorExibicao && (
                      <span
                        className={`text-xs font-extrabold whitespace-nowrap ${
                          item.destaque ? "text-sky-700" : "text-slate-700"
                        }`}
                      >
                        {valorExibicao}
                      </span>
                    )}
                  </div>

                  {pct !== null && (
                    <div className="mt-1.5 h-2 w-full rounded-full bg-slate-200/80 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          item.destaque ? "bg-sky-600" : "bg-slate-500"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}

                  {item.detalhe && (
                    <p className="mt-1 text-[11px] text-slate-600 leading-snug">
                      {item.detalhe}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* 2. GRÁFICO DE BARRAS */}
        {recurso.tipo === "grafico_barras" && itens.length > 0 && (
          <div className="space-y-2.5">
            {itens.map((item, idx) => {
              const num = obterValorNumerico(item) ?? 0;
              const pct = Math.max(4, Math.round((num / maxValor) * 100));
              const cor = item.destaque
                ? "#0284c7"
                : CORES_GRAFICO[idx % CORES_GRAFICO.length];
              const valorExibicao =
                item.valorTexto || `${num}${recurso.unidade ? ` ${recurso.unidade}` : ""}`;

              return (
                <div key={`${item.rotulo}-${idx}`} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={
                        item.destaque
                          ? "font-bold text-slate-900"
                          : "font-medium text-slate-700"
                      }
                    >
                      {item.rotulo}
                    </span>
                    <span className="font-bold text-slate-800 whitespace-nowrap">
                      {valorExibicao}
                    </span>
                  </div>
                  <div className="h-4 w-full bg-slate-100 rounded border border-slate-200/80 overflow-hidden">
                    <div
                      className="h-full rounded-r"
                      style={{ width: `${pct}%`, backgroundColor: cor }}
                    />
                  </div>
                  {item.detalhe && (
                    <p className="text-[10px] text-slate-500">{item.detalhe}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* 3. GRÁFICO DE PIZZA / SETORES */}
        {recurso.tipo === "grafico_pizza" && itens.length > 0 && (() => {
          const segmentos = construirSegmentosPizza(itens);
          if (segmentos.length === 0) return null;
          return (
            <div
              className={`flex ${
                compacto ? "flex-col items-center" : "flex-col sm:flex-row items-center"
              } gap-4 justify-center`}
            >
              <svg
                viewBox="0 0 160 160"
                className="w-36 h-36 shrink-0"
                role="img"
                aria-label={recurso.titulo}
              >
                {segmentos.map((seg, i) => (
                  <path
                    key={i}
                    d={seg.path}
                    fill={seg.cor}
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                ))}
              </svg>
              <ul className="space-y-1.5 text-xs flex-1 min-w-0 w-full">
                {segmentos.map((seg, i) => (
                  <li key={i} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-xs shrink-0"
                        style={{ backgroundColor: seg.cor }}
                      />
                      <span className="text-slate-700 truncate">{seg.rotulo}</span>
                    </span>
                    <span className="font-bold text-slate-900 whitespace-nowrap">
                      {seg.percentual}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })()}

        {/* 4. TABELA */}
        {recurso.tipo === "tabela" &&
          recurso.colunas &&
          recurso.colunas.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-800">
                    {recurso.colunas.map((col, idx) => (
                      <th
                        key={idx}
                        className="border border-slate-300 px-2.5 py-1.5 text-left font-bold"
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(recurso.linhas || []).map((linha, rIdx) => (
                    <tr
                      key={rIdx}
                      className={rIdx % 2 === 1 ? "bg-slate-50/70" : "bg-white"}
                    >
                      {linha.map((celula, cIdx) => (
                        <td
                          key={cIdx}
                          className="border border-slate-200 px-2.5 py-1.5 text-slate-700"
                        >
                          {celula}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

        {/* 5. QUADRO DE TEXTO / TIRINHA / CARTAZ */}
        {recurso.tipo === "quadro_texto" &&
          recurso.blocosTexto &&
          recurso.blocosTexto.length > 0 && (
            <div
              className={`grid gap-2.5 ${
                !compacto && recurso.blocosTexto.length > 1
                  ? recurso.blocosTexto.length === 2
                    ? "grid-cols-1 sm:grid-cols-2"
                    : "grid-cols-1 sm:grid-cols-3"
                  : "grid-cols-1"
              }`}
            >
              {recurso.blocosTexto.map((bloco, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg border border-slate-300 bg-slate-50/60 space-y-1"
                >
                  {bloco.cabecalho && (
                    <div className="text-[10px] font-bold uppercase tracking-wide text-sky-700">
                      {bloco.cabecalho}
                    </div>
                  )}
                  <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-line">
                    {bloco.texto}
                  </p>
                </div>
              ))}
            </div>
          )}
      </div>

      {/* Fonte */}
      {recurso.fonte && (
        <figcaption className="px-3.5 py-1.5 bg-slate-50 border-t border-slate-200 text-[10px] text-slate-500 italic">
          Fonte: {recurso.fonte}
        </figcaption>
      )}
    </figure>
  );
};

/**
 * Renderiza o Recurso Visual em HTML/SVG vetorial limpo para a janela de impressão em separado.
 */
export function renderizarRecursoVisualHtmlParaImpressao(
  recurso?: RecursoVisualQuestao,
  compacto = false
): string {
  if (!recurso) return "";
  const itens = recurso.itens || [];
  const valores = itens
    .map((item) => obterValorNumerico(item))
    .filter((v): v is number => v !== null);
  const maxValor = valores.length > 0 ? Math.max(...valores, 1) : 1;

  let corpo = "";

  if (recurso.tipo === "infografico" && itens.length > 0) {
    corpo = itens
      .map((item, idx) => {
        const num = obterValorNumerico(item);
        const pct = num !== null ? Math.max(8, Math.round((num / maxValor) * 100)) : null;
        const val =
          item.valorTexto ||
          (num !== null ? `${num}${recurso.unidade ? ` ${recurso.unidade}` : ""}` : "");
        return `
          <div style="border: 1px solid ${item.destaque ? "#0284c7" : "#cbd5e1"}; background: ${item.destaque ? "#f0f9ff" : "#f8fafc"}; border-radius: 6px; padding: 7px 10px; margin-bottom: 6px;">
            <div style="display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: 9.5pt;">
              <span><strong>${idx + 1}. ${escaparHtml(item.rotulo)}</strong></span>
              ${val ? `<span style="font-weight: bold; color: ${item.destaque ? "#0369a1" : "#1e293b"};">${escaparHtml(val)}</span>` : ""}
            </div>
            ${
              pct !== null
                ? `<div style="height: 7px; background: #e2e8f0; border-radius: 4px; overflow: hidden; margin-top: 5px;">
                    <div style="height: 100%; width: ${pct}%; background: ${item.destaque ? "#0284c7" : "#64748b"};"></div>
                  </div>`
                : ""
            }
            ${item.detalhe ? `<div style="font-size: 8.5pt; color: #475569; margin-top: 3px;">${escaparHtml(item.detalhe)}</div>` : ""}
          </div>
        `;
      })
      .join("");
  } else if (recurso.tipo === "grafico_barras" && itens.length > 0) {
    corpo = itens
      .map((item, idx) => {
        const num = obterValorNumerico(item) ?? 0;
        const pct = Math.max(4, Math.round((num / maxValor) * 100));
        const cor = item.destaque ? "#0284c7" : CORES_GRAFICO[idx % CORES_GRAFICO.length];
        const val =
          item.valorTexto || `${num}${recurso.unidade ? ` ${recurso.unidade}` : ""}`;
        return `
          <div style="margin-bottom: 7px;">
            <div style="display: flex; justify-content: space-between; font-size: 9.5pt; margin-bottom: 2px;">
              <span>${item.destaque ? `<strong>${escaparHtml(item.rotulo)}</strong>` : escaparHtml(item.rotulo)}</span>
              <strong>${escaparHtml(val)}</strong>
            </div>
            <div style="height: 12px; background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 3px; overflow: hidden;">
              <div style="height: 100%; width: ${pct}%; background: ${cor};"></div>
            </div>
          </div>
        `;
      })
      .join("");
  } else if (recurso.tipo === "grafico_pizza" && itens.length > 0) {
    const segmentos = construirSegmentosPizza(itens);
    if (segmentos.length > 0) {
      const paths = segmentos
        .map(
          (seg) =>
            `<path d="${seg.path}" fill="${seg.cor}" stroke="#ffffff" stroke-width="1.5" />`
        )
        .join("");
      const legenda = segmentos
        .map(
          (seg) =>
            `<div style="display:flex; justify-content:space-between; gap:10px; font-size:9.5pt; margin-bottom:4px;">
              <span><span style="display:inline-block; width:10px; height:10px; background:${seg.cor}; margin-right:6px;"></span>${escaparHtml(seg.rotulo)}</span>
              <strong>${seg.percentual}%</strong>
            </div>`
        )
        .join("");
      corpo = `
        <div style="display:flex; flex-direction:${compacto ? "column" : "row"}; align-items:center; gap:${compacto ? "10px" : "18px"}; justify-content:center;">
          <svg viewBox="0 0 160 160" width="${compacto ? "105" : "130"}" height="${compacto ? "105" : "130"}">${paths}</svg>
          <div style="flex:1; width:100%;">${legenda}</div>
        </div>
      `;
    }
  } else if (recurso.tipo === "tabela" && recurso.colunas && recurso.colunas.length > 0) {
    const ths = recurso.colunas
      .map(
        (c) =>
          `<th style="border:1px solid #94a3b8; background:#f1f5f9; padding:5px 8px; text-align:left; font-size:9.5pt;">${escaparHtml(c)}</th>`
      )
      .join("");
    const trs = (recurso.linhas || [])
      .map(
        (linha) =>
          `<tr>${linha
            .map(
              (cel) =>
                `<td style="border:1px solid #cbd5e1; padding:5px 8px; font-size:9.5pt;">${escaparHtml(cel)}</td>`
            )
            .join("")}</tr>`
      )
      .join("");
    corpo = `<table style="width:100%; border-collapse:collapse;"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`;
  } else if (
    recurso.tipo === "quadro_texto" &&
    recurso.blocosTexto &&
    recurso.blocosTexto.length > 0
  ) {
    const cols = compacto ? 1 : Math.min(3, recurso.blocosTexto.length);
    const quadros = recurso.blocosTexto
      .map(
        (b) => `
        <div style="border:1px solid #94a3b8; background:#f8fafc; border-radius:4px; padding:8px; font-size:9.5pt;">
          ${b.cabecalho ? `<div style="font-size:8pt; font-weight:bold; text-transform:uppercase; color:#0369a1; margin-bottom:4px;">${escaparHtml(b.cabecalho)}</div>` : ""}
          <div style="white-space:pre-line;">${escaparHtml(b.texto)}</div>
        </div>
      `
      )
      .join("");
    corpo = `<div style="display:grid; grid-template-columns:repeat(${cols}, 1fr); gap:8px;">${quadros}</div>`;
  }

  if (!corpo) return "";

  return `
    <div style="border: 1px solid #94a3b8; border-radius: 6px; overflow: hidden; margin: 10px 0; page-break-inside: avoid;">
      <div style="background: #1e293b; color: #ffffff; padding: 6px 10px;">
        <div style="font-weight: bold; font-size: 10pt;">${escaparHtml(recurso.titulo)}</div>
        ${recurso.subtitulo ? `<div style="font-size: 8.5pt; color: #cbd5e1; margin-top: 2px;">${escaparHtml(recurso.subtitulo)}</div>` : ""}
      </div>
      <div style="padding: 10px; background: #ffffff;">
        ${corpo}
      </div>
      ${recurso.fonte ? `<div style="background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 4px 10px; font-size: 8pt; color: #475569; font-style: italic;">Fonte: ${escaparHtml(recurso.fonte)}</div>` : ""}
    </div>
  `;
}

/**
 * Formata o Recurso Visual em texto estruturado para a função "Copiar Texto".
 */
export function formatarRecursoVisualParaTexto(recurso?: RecursoVisualQuestao): string {
  if (!recurso) return "";
  const linhas: string[] = [];
  linhas.push(`[${recurso.titulo.toUpperCase()}]`);
  if (recurso.subtitulo) linhas.push(recurso.subtitulo);

  if (recurso.itens && recurso.itens.length > 0) {
    recurso.itens.forEach((item, idx) => {
      const val =
        item.valorTexto ||
        (item.valor !== undefined
          ? `${item.valor}${recurso.unidade ? ` ${recurso.unidade}` : ""}`
          : "");
      linhas.push(
        `  ${idx + 1}. ${item.rotulo}${val ? `: ${val}` : ""}${item.detalhe ? ` (${item.detalhe})` : ""}`
      );
    });
  } else if (recurso.colunas && recurso.colunas.length > 0) {
    linhas.push(`  | ${recurso.colunas.join(" | ")} |`);
    (recurso.linhas || []).forEach((l) => linhas.push(`  | ${l.join(" | ")} |`));
  } else if (recurso.blocosTexto && recurso.blocosTexto.length > 0) {
    recurso.blocosTexto.forEach((b) => {
      linhas.push(`  ${b.cabecalho ? `[${b.cabecalho}] ` : ""}${b.texto}`);
    });
  }

  if (recurso.fonte) linhas.push(`  Fonte: ${recurso.fonte}`);
  return linhas.join("\n");
}
