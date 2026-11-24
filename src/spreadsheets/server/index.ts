import type { RegisterGuides } from "../../agents/server";
import type { Authorizer } from "../../authorization/server";
import type { DocumentModule } from "../../documents/server";
import { SaveSpreadsheet } from "./application/SaveSpreadsheet";
import { registerSpreadsheetAgentGuides } from "./infraestructure/agents/registerSpreadsheetAgentGuides";
import { DocumentModuleSpreadsheetDocuments } from "./infraestructure/documents/DocumentModuleSpreadsheetDocuments";
import { SaveSpreadsheetController } from "./infraestructure/rest/SaveSpreadsheetController";

/** Compositor del lado servidor de `spreadsheets`: guarda en el documento los cambios de una hoja y registra sus guías de uso. */
export class SpreadsheetsServerModule {
  private constructor(
    public readonly saveSpreadsheet: SaveSpreadsheet,
    public readonly saveSpreadsheetController: SaveSpreadsheetController
  ) {}

  static create(
    documents: Pick<DocumentModule, "getDocument" | "updateDocument">,
    authorizer: Authorizer,
    agentGuides: RegisterGuides
  ): SpreadsheetsServerModule {
    registerSpreadsheetAgentGuides(agentGuides);
    const saveSpreadsheet = new SaveSpreadsheet(
      authorizer,
      new DocumentModuleSpreadsheetDocuments(documents)
    );
    return new SpreadsheetsServerModule(
      saveSpreadsheet,
      new SaveSpreadsheetController(saveSpreadsheet)
    );
  }
}
