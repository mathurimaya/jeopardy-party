/**
 * Name and date checks shared by the New game form and the game page's
 * Settings panel, on the client and the server. Pure, and free of server and
 * starter-bank imports so the browser bundle stays small.
 */
import { GAME_NAME_MAX_LENGTH } from "./limits";

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar date written as YYYY-MM-DD. */
export function isIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** The message for a game name that can't be saved, or null. Pass the name already trimmed. */
export function gameNameError(name: string): string | null {
  if (name.length === 0) return "Enter a name for the game.";
  if (name.length > GAME_NAME_MAX_LENGTH) return `Keep the name to ${GAME_NAME_MAX_LENGTH} characters or fewer.`;
  // Postgres cannot store a NUL character.
  if (name.includes("\0")) return "The name has a character that can't be saved.";
  return null;
}

/** The message for a game date that can't be saved, or null. Pass the date already trimmed. */
export function gameDateError(date: string): string | null {
  if (date.length === 0) return "Choose a date for the game.";
  if (!isIsoDate(date)) return "Enter a real date.";
  return null;
}
