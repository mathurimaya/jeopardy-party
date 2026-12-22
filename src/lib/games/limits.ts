/**
 * Game input limits shared by the New game form (client) and its validation
 * (server). Kept in its own file so the client bundle never pulls in the
 * board generator or the starter clue bank.
 */

/** Longest game name allowed (matches the games_name_length check in the database). */
export const GAME_NAME_MAX_LENGTH = 120;

/** Longest typed theme for an AI-written board (the generator's own limit, CATEGORY_HINT_MAX_LENGTH). */
export const GAME_THEME_MAX_LENGTH = 200;
