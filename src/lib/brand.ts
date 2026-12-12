/** Product name shown to players and hosts. Keep all user-facing branding here. */
export const APP_NAME = "Eureka!";

export const APP_TAGLINE = "Party trivia on your TV, with phones as buzzers.";

/** Builds a page title such as "My Games · Eureka!". */
export function pageTitle(page?: string): string {
  return page ? `${page} · ${APP_NAME}` : APP_NAME;
}
