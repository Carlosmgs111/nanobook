import type { GuideReader } from "./ports/GuideReader";

/** Entrega la guía de un tema o, si no se indica o no existe, el índice de los temas disponibles. */
export class GetGuide {
  constructor(private readonly reader: GuideReader) {}

  execute(topic?: string): string {
    const guide = topic ? this.reader.find(topic) : undefined;
    if (guide) return guide.content;

    const index = this.reader
      .list()
      .map(({ topic: name, summary }) => `- ${name}: ${summary}`)
      .join("\n");
    const prefix = topic ? `No existe la guía "${topic}". ` : "";
    return `${prefix}Guías disponibles:\n${index}`;
  }
}
