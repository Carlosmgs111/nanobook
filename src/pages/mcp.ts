import type { APIRoute } from "astro";
import { getApp } from "../application/server/Application";

export const prerender = false;

const app = await getApp();

export const POST: APIRoute = ({ request }) =>
  app.agentModule.mcpEndpoint(request);
