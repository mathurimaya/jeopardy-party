/** The name used last time on this device. Only the name is ever kept in localStorage. */
const KEY = "eureka.playerName";

export function readRememberedName(): string {
  try {
    return window.localStorage.getItem(KEY) ?? "";
  } catch {
    return ""; // Storage can be blocked (private browsing).
  }
}

export function rememberName(name: string): void {
  try {
    window.localStorage.setItem(KEY, name);
  } catch {
    // Not remembering is fine.
  }
}
