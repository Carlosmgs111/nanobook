import { HttpAuthApi, type AuthApi } from "./infrastructure/http/HttpAuthApi";

class Signout {
  constructor(
    private readonly authApi: AuthApi,
    private readonly confirm: () => boolean,
    private readonly navigate: (destination: string) => void
  ) {}

  async execute(): Promise<void> {
    if (!this.confirm()) return;

    await this.authApi.signOut();
    this.navigate("/");
  }
}

export class AuthModule {
  private constructor(
    public readonly signOut: Signout
  ) {}
  static create() {
    // El servidor entrega la sesión ya resuelta en cada página y cerrar sesión recarga la página:
    // el navegador no guarda una sesión propia que haya que invalidar.
    const signOut = new Signout(
      new HttpAuthApi(),
      () => globalThis.confirm("¿Seguro que deseas cerrar sesión?"),
      // A fresh URL bypasses redirects cached for /; reload clears client state.
      (destination) =>
        globalThis.location.replace(`${destination}?signed-out=${Date.now()}`)
    );
    return new AuthModule(signOut);
  }
}
