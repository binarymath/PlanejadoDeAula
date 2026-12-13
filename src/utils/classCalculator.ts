import {
  TurmaPlanejada,
  FeriadoExcecao,
  CalendarioBimestres,
} from "../types/lessonPlan";

export interface CalculoAulasResultado {
  totalAulasGeral: number;
  totalAulasPorTurma: Record<string, number>;
  limiteFaltasPorTurma: Record<string, number>; // 25% com Math.floor
  diasLetivosTotais: number;
  feriadosDescontados: number; // Dias não letivos que descontaram aulas
  eventosLetivosTotais: number; // Eventos escolares que são letivos e contam aula normalmente
  resumoTextoTurmas: string;
  resumoTextoAulas: string;      // Apenas por turma: ex: "6º Ano A: 48 aulas | 6º Ano B: 42 aulas" (ou "48 aulas" se for 1 turma)
  resumoControleFrequencia: string; // ex: "6º Ano A: 12 faltas (25%) | 6º Ano B: 10 faltas (25%)" ou "12 faltas (máx. 25%)"
}

export interface CalculoDiasLetivosAnoResultado {
  totalDiasLetivosAno: number;
  diasUteisLetivos: number;
  sabadosLetivosContados: number;
  diasNaoLetivosDescontadosAno: number;
  porBimestre: Record<string, number>;
}

/**
 * Formata uma Date local como YYYY-MM-DD
 */
function formatarDataISO(data: Date): string {
  const y = data.getFullYear();
  const m = String(data.getMonth() + 1).padStart(2, "0");
  const d = String(data.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Converte YYYY-MM-DD em Date local válida, ou null se inválida
 */
function parsearDataISO(dataStr?: string): Date | null {
  if (!dataStr) return null;
  const partes = dataStr.trim().split("-").map(Number);
  if (partes.length !== 3 || partes.some((n) => Number.isNaN(n))) return null;
  const [y, m, d] = partes;
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

/**
 * Mapeia eventos por data (expandindo intervalos de múltiplos dias quando houver dataFim)
 */
function mapearEventosPorData(feriados: FeriadoExcecao[]): Map<string, FeriadoExcecao[]> {
  const eventosPorData = new Map<string, FeriadoExcecao[]>();
  feriados.forEach((f) => {
    if (!f.data) return;
    const inicioStr = f.data.trim();
    const fimStr = (f.dataFim || f.data).trim();

    if (fimStr && fimStr > inicioStr) {
      const cur = parsearDataISO(inicioStr);
      const endEvt = parsearDataISO(fimStr);
      if (!cur || !endEvt || cur > endEvt) return;

      while (cur <= endEvt) {
        const k = formatarDataISO(cur);
        if (!eventosPorData.has(k)) {
          eventosPorData.set(k, []);
        }
        eventosPorData.get(k)!.push(f);
        cur.setDate(cur.getDate() + 1);
      }
    } else {
      if (!eventosPorData.has(inicioStr)) {
        eventosPorData.set(inicioStr, []);
      }
      eventosPorData.get(inicioStr)!.push(f);
    }
  });
  return eventosPorData;
}

/**
 * Calcula a quantidade total de dias letivos do ano considerando exclusivamente as datas
 * compreendidas nos períodos dos 4 bimestres cadastrados:
 * - Não conta domingos;
 * - De segunda a sexta, desconta datas com evento marcado como não letivo ("Sem aula");
 * - Não conta sábados regulares; conta somente sábados que possuam evento letivo ("com aula")
 *   e sem sobreposição de evento não letivo.
 */
export function calcularDiasLetivosAno(
  calendarioBimestres: CalendarioBimestres,
  feriados: FeriadoExcecao[]
): CalculoDiasLetivosAnoResultado {
  const resultado: CalculoDiasLetivosAnoResultado = {
    totalDiasLetivosAno: 0,
    diasUteisLetivos: 0,
    sabadosLetivosContados: 0,
    diasNaoLetivosDescontadosAno: 0,
    porBimestre: {},
  };

  if (!calendarioBimestres) return resultado;

  const eventosPorData = mapearEventosPorData(feriados || []);
  const datasProcessadas = new Set<string>();
  const ordemBimestres = ["1º Bimestre", "2º Bimestre", "3º Bimestre", "4º Bimestre"];

  ordemBimestres.forEach((bimNome) => {
    const periodo = calendarioBimestres[bimNome];
    if (!periodo?.inicio || !periodo?.fim) return;

    const start = parsearDataISO(periodo.inicio);
    const end = parsearDataISO(periodo.fim);
    if (!start || !end || start > end) return;

    let diasNoBimestre = 0;
    const current = new Date(start);

    while (current <= end) {
      const dateFormatted = formatarDataISO(current);
      if (!datasProcessadas.has(dateFormatted)) {
        datasProcessadas.add(dateFormatted);
        const dayOfWeek = current.getDay();
        const eventosNoDia = eventosPorData.get(dateFormatted) || [];
        const isNaoLetivo = eventosNoDia.some((e) => (e.tipo ?? "nao_letivo") === "nao_letivo");
        const isEventoLetivo = eventosNoDia.some((e) => e.tipo === "letivo");

        if (dayOfWeek >= 1 && dayOfWeek <= 5) {
          if (isNaoLetivo) {
            resultado.diasNaoLetivosDescontadosAno++;
          } else {
            resultado.diasUteisLetivos++;
            diasNoBimestre++;
          }
        } else if (dayOfWeek === 6) {
          if (isEventoLetivo && !isNaoLetivo) {
            resultado.sabadosLetivosContados++;
            diasNoBimestre++;
          }
        }
      }
      current.setDate(current.getDate() + 1);
    }

    resultado.porBimestre[bimNome] = diasNoBimestre;
  });

  resultado.totalDiasLetivosAno =
    resultado.diasUteisLetivos + resultado.sabadosLetivosContados;

  return resultado;
}

/**
 * Mapeia dia da semana JS (1=Seg, 2=Ter, 3=Qua, 4=Qui, 5=Sex)
 */
function getDiaChave(day: number): keyof TurmaPlanejada["aulasPorDia"] | null {
  switch (day) {
    case 1: return "seg";
    case 2: return "ter";
    case 3: return "qua";
    case 4: return "qui";
    case 5: return "sex";
    default: return null;
  }
}

/**
 * Calcula automaticamente:
 * 1. Aulas previstas estritamente por turma (sem somar o total global).
 * 2. Limite máximo de faltas de 25% por turma arredondado para o inteiro menor mais próximo (Math.floor).
 */
export function calcularAulasPrevistas(
  dataInicioStr: string,
  dataFimStr: string,
  turmas: TurmaPlanejada[],
  feriados: FeriadoExcecao[]
): CalculoAulasResultado {
  const result: CalculoAulasResultado = {
    totalAulasGeral: 0,
    totalAulasPorTurma: {},
    limiteFaltasPorTurma: {},
    diasLetivosTotais: 0,
    feriadosDescontados: 0,
    eventosLetivosTotais: 0,
    resumoTextoTurmas: "",
    resumoTextoAulas: "",
    resumoControleFrequencia: "",
  };

  if (!dataInicioStr || !dataFimStr || turmas.length === 0) {
    return result;
  }

  // Mapeia eventos por data (expandindo intervalos de múltiplos dias quando houver dataFim)
  const eventosPorData = mapearEventosPorData(feriados);

  turmas.forEach((t) => {
    result.totalAulasPorTurma[t.id] = 0;
  });

  const start = parsearDataISO(dataInicioStr);
  const end = parsearDataISO(dataFimStr);

  if (!start || !end || start > end) {
    return result;
  }

  const current = new Date(start);
  while (current <= end) {
    const dayOfWeek = current.getDay();
    const dateFormatted = formatarDataISO(current);
    const eventosNoDia = eventosPorData.get(dateFormatted) || [];
    // Se tiver pelo menos um evento marcado como não letivo (ou sem tipo, por padrão retrocompatível é não letivo), desconta
    const isNaoLetivo = eventosNoDia.some((e) => (e.tipo ?? "nao_letivo") === "nao_letivo");
    const isEventoLetivo = eventosNoDia.some((e) => e.tipo === "letivo");

    if (dayOfWeek >= 1 && dayOfWeek <= 5) {
      if (isNaoLetivo) {
        result.feriadosDescontados++;
      } else {
        result.diasLetivosTotais++;
        if (isEventoLetivo) {
          result.eventosLetivosTotais++;
        }

        const chaveDia = getDiaChave(dayOfWeek);

        if (chaveDia) {
          turmas.forEach((turma) => {
            const aulasNoDia = Number(turma.aulasPorDia[chaveDia]) || 0;
            result.totalAulasPorTurma[turma.id] += aulasNoDia;
            result.totalAulasGeral += aulasNoDia;
          });
        }
      }
    } else if (dayOfWeek === 6 && isEventoLetivo && !isNaoLetivo) {
      result.diasLetivosTotais++;
      result.eventosLetivosTotais++;
    }

    current.setDate(current.getDate() + 1);
  }

  // Soma as aulas pontuais de Sábado Letivo
  turmas.forEach((turma) => {
    const sabados = Number(turma.aulasSabadoLetivo) || 0;
    result.totalAulasPorTurma[turma.id] = (result.totalAulasPorTurma[turma.id] || 0) + sabados;
    result.totalAulasGeral += sabados;
  });

  // Calcula o limite de faltas (25% com Math.floor)
  turmas.forEach((turma) => {
    const totalAulasTurma = result.totalAulasPorTurma[turma.id] || 0;
    result.limiteFaltasPorTurma[turma.id] = Math.floor(totalAulasTurma * 0.25);
  });

  // Texto consolidado das Turmas
  result.resumoTextoTurmas = turmas.map((t) => t.nome).filter(Boolean).join(", ");

  // Formatação: Apenas por turma, sem exibir a soma total!
  if (turmas.length === 1) {
    const t = turmas[0];
    const aulasT = result.totalAulasPorTurma[t.id] || 0;
    const faltasT = result.limiteFaltasPorTurma[t.id] || 0;

    result.resumoTextoAulas = `${t.nome}: ${aulasT}`;
    result.resumoControleFrequencia = `${t.nome} ${faltasT}`;
  } else {
    // Múltiplas turmas: lista apenas turma a turma
    const aulasPartes = turmas.map(
      (t) => `${t.nome}: ${result.totalAulasPorTurma[t.id] || 0}`
    );
    result.resumoTextoAulas = aulasPartes.join(" | ");

    // Formato com separador ' | ' e espaçamento entre turmas: "6º Ano A 12 | 6º Ano B 10"
    const faltasPartes = turmas.map(
      (t) => `${t.nome} ${result.limiteFaltasPorTurma[t.id] || 0}`
    );
    result.resumoControleFrequencia = faltasPartes.join(" | ");
  }

  return result;
}
