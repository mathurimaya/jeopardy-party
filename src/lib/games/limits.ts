/**
 * Game input limits shared by the New game form (client) and its validation
 * (server). Kept in its own file so the client bundle never pulls in the
 * board generator or the starter clue bank.
 */

/** Longest game name allowed (matches the games_name_length check in the database). */
export const GAME_NAME_MAX_LENGTH = 120;
