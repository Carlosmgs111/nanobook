const LOCAL_ORIGINS = ["http://localhost:4322", "http://127.0.0.1:4322"] as const;

/** `true` solo con `astro dev`: nunca en producción ni en Vercel. */
export function isLocalDevelopment(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === "development" && env.VERCEL !== "1";
}

/**
 * Orígenes locales del servidor de desarrollo. Permiten usar la aplicación por `localhost`
 * (inicio de sesión y mutaciones) aunque `BETTER_AUTH_URL` apunte a un túnel público.
 */
export function localDevelopmentOrigins(development: boolean = isLocalDevelopment()): readonly string[] {
  return development ? LOCAL_ORIGINS : [];
}
