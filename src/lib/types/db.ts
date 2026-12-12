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

/** Columns the database fills in (id, timestamps) or that have defaults. */
type Insert<Row, Required extends keyof Row, Optional extends keyof Row> = Pick<Row, Required> &
  Partial<Pick<Row, Optional>>;

export type GameInsert = Insert<
  GameRow,
  "name" | "scheduled_date",
  "id" | "host_id" | "round_count" | "final_round_enabled" | "created_at" | "updated_at"
>;
export type GameCategoryInsert = Insert<
  GameCategoryRow,
  "game_id" | "round" | "position",
  "id" | "title" | "created_at" | "updated_at"
>;
export type GameClueInsert = Insert<
  GameClueRow,
  "category_id" | "row" | "value",
  "id" | "clue_text" | "answer" | "is_double_eureka" | "created_at" | "updated_at"
>;
export type GameFinalRoundInsert = Insert<
  GameFinalRoundRow,
  "game_id",
  "id" | "category" | "clue_text" | "answer" | "created_at" | "updated_at"
>;

export type ApprovedHostEmailRow = {
  /** Stored trimmed and lowercase. */
  email: string;
  created_at: string;
};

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
      approved_host_emails: {
        Row: ApprovedHostEmailRow;
        Insert: Pick<ApprovedHostEmailRow, "email"> & Partial<Pick<ApprovedHostEmailRow, "created_at">>;
        Update: Partial<ApprovedHostEmailRow>;
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: Record<never, never>;
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
