import { McpServer } from "@modelcontextprotocol/server";
import type { AgentActor } from "../../application/dto";
import type { McpToolRegistry } from "./McpToolRegistry";
import { NANOBOOK_MCP_INSTRUCTIONS } from "./nanobookMcpInstructions";

/** Un servidor MCP nuevo para el actor de una solicitud, con las herramientas registradas hasta ahora. */
export function createMcpServer(tools: McpToolRegistry, actor: AgentActor): McpServer {
  const server = new McpServer(
    { name: "nanobook", version: "0.5.1" },
    { instructions: NANOBOOK_MCP_INSTRUCTIONS }
  );
  tools.mount(server, actor);
  return server;
}
