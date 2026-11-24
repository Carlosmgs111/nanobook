import type { RegisterGuides } from "../../../../agents/server";
import {
  type FinancialBlockName,
  financialBlockNotes,
  financialGuideExamples,
  financialRulesGuide,
  renderFinancialBlockGuide,
} from "../../../shared/guide/financialAuthoringGuide";

/**
 * Guías de autoría de los bloques financieros: una general (`financial-blocks`) y una por bloque.
 * La validación de las fences la aporta `rendering`.
 */
export function registerFinancialAgentGuides(guides: RegisterGuides) {
  guides.register({
    topic: "financial-blocks",
    summary:
      "Reglas, elección de bloque, flujo y errores frecuentes al escribir datos financieros (perfil, métricas, gráficos, noticias, fuentes, precios) en un documento. Léela antes de escribirlos.",
    content: financialRulesGuide,
  });
  for (const name of Object.keys(financialGuideExamples) as FinancialBlockName[]) {
    guides.register({
      topic: name,
      summary: financialBlockNotes[name].summary,
      content: renderFinancialBlockGuide(name),
    });
  }
}
