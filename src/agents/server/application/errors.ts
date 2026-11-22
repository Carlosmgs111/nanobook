export class AgentScopeDeniedError extends Error {
  constructor(public readonly requiredScope: string) {
    super(`El token no incluye el scope ${requiredScope}`);
    this.name = "AgentScopeDeniedError";
  }
}
