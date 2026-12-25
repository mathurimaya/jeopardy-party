/**
 * Database row types, matching the SQL files in supabase/migrations/.
 * Keep in step with the migrations (or regenerate with `supabase gen types`).
 * Shape follows Supabase's generated `Database` type so the clients are typed.
 */

export type GameRow = {
  id: string;
  host_id: string;
  name: string;
  /** ISO date, e.g. "2026-12-28". */
  scheduled_date: string;
  round_count: 1 | 2;
  final_round_enabled: boolean;
  /** One-time id from the New game form (double-submit guard); null for older rows. */
  create_request_id: string | null;
  /** Which clues filled the board; "custom" for a typed theme (0013). */
  pack: string;
  /** The typed theme of a custom board, otherwise null. */
  theme_text: string | null;
  difficulty: "mixed" | "easy" | "medium" | "hard";
  mix_classic: boolean;
  created_at: string;
  updated_at: string;
};

export type GameCategoryRow = {
  id: string;
  game_id: string;
  round: 1 | 2;
  /** Column on the board, 0-5 left to right. */
  position: 0 | 1 | 2 | 3 | 4 | 5;
  title: string;
  created_at: string;
  updated_at: string;
};

export type GameClueRow = {
  id: string;
  category_id: string;
  /** Row on the board, 0-4 easiest to hardest. */
  row: 0 | 1 | 2 | 3 | 4;
  value: number;
  clue_text: string;
  answer: string;
  is_double_eureka: boolean;
  /** Path of the clue picture in the private clue-media bucket (<game id>/<file>), or null. */
  image_path: string | null;
  /** Path of the clue video in the private clue-video bucket (<game id>/<file>), or null. */
  video_path: string | null;
  created_at: string;
  updated_at: string;
};

export type GameFinalRoundRow = {
  id: string;
  game_id: string;
  category: string;
  clue_text: string;
  answer: string;
  created_at: string;
  updated_at: string;
};

export type LiveSessionRow = {
  id: string;
  game_id: string;
  /** 4-8 upper-case letters or digits; unique among sessions that have not ended. */
  join_code: string;
  status: "lobby" | "in_progress" | "ended";
  /** Host-private engine state (includes answers). */
  state: Json;
  /** Optimistic concurrency counter; never goes down. */
  version: number;
  started_at: string | null;
  /** Set exactly when status is "ended". */
  ended_at: string | null;
  created_at: string;
  updated_at: string;
};

export type SessionPlayerRow = {
  id: string;
  session_id: string;
  display_name: string;
  /** May be negative. */
  score: number;
  /** Hash of the player's device id, for rejoining. */
  device_token_hash: string | null;
  joined_at: string;
  removed_at: string | null;
  updated_at: string;
};

export type SessionFinalEntryRow = {
  id: string;
  session_id: string;
  player_id: string;
  wager: number | null;
  answer: string;
  submitted_at: string | null;
  /** Null until the host judges it. */
  result: "correct" | "incorrect" | null;
  created_at: string;
  updated_at: string;
};

/** A new phone's request to take over a player, resolved by the host. */
export type SessionRejoinRequestRow = {
  id: string;
  session_id: string;
  /** The player to take over; belongs to the same session. */
  player_id: string;
  /** SHA-256 hex of the requesting device's id, never the raw value. */
  device_token_hash: string;
  requested_at: string;
  resolution: "pending" | "approved" | "denied";
  /** Set exactly when resolution is not "pending". */
  resolved_at: string | null;
  updated_at: string;
};

/** Columns the database fills in (id, timestamps) or that have defaults. */
type Insert<Row, Required extends keyof Row, Optional extends keyof Row> = Pick<Row, Required> &
  Partial<Pick<Row, Optional>>;

export type GameInsert = Insert<
  GameRow,
  "name" | "scheduled_date",
  "id" | "host_id" | "round_count" | "final_round_enabled" | "create_request_id" | "pack" | "theme_text" | "difficulty" | "mix_classic" | "created_at" | "updated_at"
>;
export type GameCategoryInsert = Insert<
  GameCategoryRow,
  "game_id" | "round" | "position",
  "id" | "title" | "created_at" | "updated_at"
>;
export type GameClueInsert = Insert<
  GameClueRow,
  "category_id" | "row" | "value",
  "id" | "clue_text" | "answer" | "is_double_eureka" | "image_path" | "video_path" | "created_at" | "updated_at"
>;
export type GameFinalRoundInsert = Insert<
  GameFinalRoundRow,
  "game_id",
  "id" | "category" | "clue_text" | "answer" | "created_at" | "updated_at"
>;

export type LiveSessionInsert = Insert<
  LiveSessionRow,
  "game_id" | "join_code",
  "id" | "status" | "state" | "version" | "started_at" | "ended_at" | "created_at" | "updated_at"
>;
export type SessionPlayerInsert = Insert<
  SessionPlayerRow,
  "session_id" | "display_name",
  "id" | "score" | "device_token_hash" | "joined_at" | "removed_at" | "updated_at"
>;
export type SessionFinalEntryInsert = Insert<
  SessionFinalEntryRow,
  "session_id" | "player_id",
  "id" | "wager" | "answer" | "submitted_at" | "result" | "created_at" | "updated_at"
>;

export type SessionRejoinRequestInsert = Insert<
  SessionRejoinRequestRow,
  "session_id" | "player_id" | "device_token_hash",
  "id" | "requested_at" | "resolution" | "resolved_at" | "updated_at"
>;

export type ApprovedHostEmailRow = {
  /** Stored trimmed and lowercase. */
  email: string;
  created_at: string;
};

/** A JSON value, as Postgres json/jsonb columns and function arguments take it. */
export type Json = string | number | boolean | null | { readonly [key: string]: Json | undefined } | readonly Json[];

export type Database = {
  public: {
    Tables: {
      games: {
        Row: GameRow;
        Insert: GameInsert;
        Update: Partial<GameRow>;
        Relationships: [];
      };
      game_categories: {
        Row: GameCategoryRow;
        Insert: GameCategoryInsert;
        Update: Partial<GameCategoryRow>;
        Relationships: [
          {
            foreignKeyName: "game_categories_game_id_fkey";
            columns: ["game_id"];
            isOneToOne: false;
            referencedRelation: "games";
            referencedColumns: ["id"];
          },
        ];
      };
      game_clues: {
        Row: GameClueRow;
        Insert: GameClueInsert;
        Update: Partial<GameClueRow>;
        Relationships: [
          {
            foreignKeyName: "game_clues_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "game_categories";
            referencedColumns: ["id"];
          },
        ];
      };
      game_final_rounds: {
        Row: GameFinalRoundRow;
        Insert: GameFinalRoundInsert;
        Update: Partial<GameFinalRoundRow>;
        Relationships: [
          {
            foreignKeyName: "game_final_rounds_game_id_fkey";
            columns: ["game_id"];
            isOneToOne: true;
            referencedRelation: "games";
            referencedColumns: ["id"];
          },
        ];
      };
      live_sessions: {
        Row: LiveSessionRow;
        Insert: LiveSessionInsert;
        Update: Partial<LiveSessionRow>;
        Relationships: [
          {
            foreignKeyName: "live_sessions_game_id_fkey";
            columns: ["game_id"];
            isOneToOne: false;
            referencedRelation: "games";
            referencedColumns: ["id"];
          },
        ];
      };
      session_players: {
        Row: SessionPlayerRow;
        Insert: SessionPlayerInsert;
        Update: Partial<SessionPlayerRow>;
        Relationships: [
          {
            foreignKeyName: "session_players_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "live_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      session_final_entries: {
        Row: SessionFinalEntryRow;
        Insert: SessionFinalEntryInsert;
        Update: Partial<SessionFinalEntryRow>;
        Relationships: [
          {
            foreignKeyName: "session_final_entries_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "live_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "session_final_entries_player_id_session_id_fkey";
            columns: ["player_id", "session_id"];
            isOneToOne: true;
            referencedRelation: "session_players";
            referencedColumns: ["id", "session_id"];
          },
        ];
      };
      session_rejoin_requests: {
        Row: SessionRejoinRequestRow;
        Insert: SessionRejoinRequestInsert;
        Update: Partial<SessionRejoinRequestRow>;
        Relationships: [
          {
            foreignKeyName: "session_rejoin_requests_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "live_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "session_rejoin_requests_player_id_session_id_fkey";
            columns: ["player_id", "session_id"];
            isOneToOne: false;
            referencedRelation: "session_players";
            referencedColumns: ["id", "session_id"];
          },
        ];
      };
      approved_host_emails: {
        Row: ApprovedHostEmailRow;
        Insert: Pick<ApprovedHostEmailRow, "email"> & Partial<Pick<ApprovedHostEmailRow, "created_at">>;
        Update: Partial<ApprovedHostEmailRow>;
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: {
      /** supabase/migrations/0003_create_game_fn.sql (settings added in 0013): the game and its whole board, atomically. */
      create_game: {
        Args: {
          p_name: string;
          p_scheduled_date: string;
          p_round_count: number;
          p_final_round_enabled: boolean;
          p_request_id: string;
          p_board: Json;
        };
        Returns: string;
      };
      /** supabase/migrations/0008_replace_category_content_fn.sql: a category's title and five clues, atomically. */
      replace_category_content: {
        Args: {
          p_category_id: string;
          p_title: string;
          p_clues: Json;
        };
        Returns: undefined;
      };
      /** supabase/migrations/0009_replace_board_fn.sql (settings added in 0013): a game's whole board and Final Round clue, atomically. */
      replace_board: {
        Args: {
          p_game_id: string;
          p_round_count: number;
          p_board: Json;
        };
        Returns: undefined;
      };
      /** supabase/migrations/0012_purge_expired_sessions.sql: clears player data of old ended sessions; returns the count. service_role only. */
      purge_expired_sessions: {
        Args: { p_days?: number };
        Returns: number;
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
