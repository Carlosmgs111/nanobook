import type { APIRoute } from "astro";
import { getApp } from "../../../../../application/server/Application";

export const prerender = false;

const app = await getApp();

/** Público: documents decide si el nanobook sirve el desafío (`UnlockDocument`). */
export const POST: APIRoute = (context) =>
  app.nanobookModule.documentModule.unlockDocumentController.handle(context);
