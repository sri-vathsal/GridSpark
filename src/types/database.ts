import type {
  ChristmasFeatureKey,
  FeatureKey,
  SeasonalEdition,
} from "@/types/domain";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type BestieQuestionOptionIndex = 0 | 1 | 2 | 3;

export type BestieQuizQuestion = {
  prompt: string;
  options: [string, string, string, string];
  correctIndex: BestieQuestionOptionIndex;
};

/**
 * Sanitized Bestie Check question payload safe to render for guests.
 * Never includes `correctIndex`.
 */
export type BestieQuizPublicQuestion = Omit<BestieQuizQuestion, "correctIndex">;

export type BingoPredictionCategory =
  | "PERSONAL LIFE"
  | "FRIENDSHIP & RELATIONSHIPS"
  | "FUN & ADVENTURE"
  | "LIFESTYLE"
  | "UNEXPECTED MOMENTS"
  | "ACHIEVEMENTS";

export type PredictionBingoTile = {
  index: number;
  label: string;
  is_completed_by_owner: boolean;
  emoji?: string;
  category?: BingoPredictionCategory;
};

export type SpaceFeatureConfig = {
  [key: string]: Json | undefined;
};

export type ChristmasEntryPayload = {
  [key: string]: Json | undefined;
};

export type ChristmasSubmissionFeatureKey = Exclude<
  ChristmasFeatureKey,
  "christmas_unboxing"
>;

export type FriendshipTreeItemType = "ornament" | "memory" | "milestone" | "photo";

export type FriendshipAwardCategory = "funny" | "friendship" | "special";

export type UnboxingLinkStatus = "not_opened" | "opened" | "replied";

export type VirtualTreeTheme =
  | "classic_christmas"
  | "golden_christmas"
  | "candy_cane"
  | "winter_wonderland"
  | "colorful_christmas";

export type VirtualTreeDecorationType =
  | "ornament"
  | "star"
  | "bell"
  | "ribbon"
  | "gift_box";

export type VirtualTreeDecorationShape =
  | "bauble"
  | "star"
  | "bell"
  | "heart"
  | "snowflake"
  | "ribbon"
  | "gift";

export type VirtualTreeDecorationColor =
  | "crimson"
  | "gold"
  | "emerald"
  | "ivory"
  | "candy"
  | "ice_blue"
  | "violet"
  | "amber";

export type ResolutionCategory =
  | "academics"
  | "health"
  | "career"
  | "friendships"
  | "creative"
  | "personal";

export type ModerationReporterType = "owner" | "guest";

export type ModerationTargetTable =
  | "christmas_entries"
  | "bestie_attempts"
  | "wrapped_contributions"
  | "prediction_bingo_stamps"
  | "user_spaces"
  | "bestie_quizzes"
  | "prediction_bingo_boards";

export type ModerationStatus = "open" | "reviewed" | "dismissed";

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "12";
  };
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          username: string;
          display_name: string;
          avatar_url: string | null;
          student_tag: string | null;
          preferred_edition: SeasonalEdition;
          is_premium: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          username: string;
          display_name: string;
          avatar_url?: string | null;
          student_tag?: string | null;
          preferred_edition?: SeasonalEdition;
          /** Locked for authenticated clients by RLS (must remain false) & column grants. */
          is_premium?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          /** Immutable in PostgreSQL (blocked by protect_profile_columns trigger & column grants). */
          id?: string;
          username?: string;
          display_name?: string;
          avatar_url?: string | null;
          student_tag?: string | null;
          preferred_edition?: SeasonalEdition;
          /** Service-role only; blocked for authenticated clients by column grants & trigger. */
          is_premium?: boolean;
          /** Immutable in PostgreSQL (blocked by protect_profile_columns trigger & column grants). */
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_spaces: {
        Row: {
          id: string;
          owner_id: string;
          edition: SeasonalEdition;
          season_year: number;
          title: string | null;
          share_code: string;
          passcode_hash: string | null;
          accepting_responses: boolean;
          unboxing_unlocked: boolean;
          unlock_at: string | null;
          premiere_timezone: string;
          friendship_id?: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          edition: SeasonalEdition;
          season_year: number;
          title?: string | null;
          share_code: string;
          passcode_hash?: string | null;
          accepting_responses?: boolean;
          unboxing_unlocked?: boolean;
          unlock_at?: string | null;
          premiere_timezone?: string;
          friendship_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          edition?: SeasonalEdition;
          season_year?: number;
          title?: string | null;
          share_code?: string;
          passcode_hash?: string | null;
          accepting_responses?: boolean;
          unboxing_unlocked?: boolean;
          unlock_at?: string | null;
          premiere_timezone?: string;
          friendship_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_spaces_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      space_features: {
        Row: {
          id: string;
          space_id: string;
          owner_id: string;
          feature_key: FeatureKey;
          /** GENERATED ALWAYS AS (derived from feature_key) STORED in PostgreSQL. */
          edition: SeasonalEdition;
          is_enabled: boolean;
          custom_prompt: string | null;
          config_json: SpaceFeatureConfig;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          space_id: string;
          owner_id: string;
          feature_key: FeatureKey;
          /** Generated column: omit on INSERT. */
          edition?: never;
          is_enabled?: boolean;
          custom_prompt?: string | null;
          config_json?: SpaceFeatureConfig;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          space_id?: string;
          owner_id?: string;
          feature_key?: FeatureKey;
          /** Generated column: omit on UPDATE. */
          edition?: never;
          is_enabled?: boolean;
          custom_prompt?: string | null;
          config_json?: SpaceFeatureConfig;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "space_features_space_owner_edition_fk";
            columns: ["space_id", "owner_id", "edition"];
            isOneToOne: false;
            referencedRelation: "user_spaces";
            referencedColumns: ["id", "owner_id", "edition"];
          },
        ];
      };
      christmas_entries: {
        Row: {
          id: string;
          space_id: string;
          owner_id: string;
          edition: "christmas";
          feature_key: ChristmasSubmissionFeatureKey;
          sender_user_id: string | null;
          sender_alias: string;
          is_anonymous: boolean;
          message: string;
          payload: ChristmasEntryPayload;
          owner_guess: string | null;
          is_opened: boolean;
          is_hidden: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          space_id: string;
          owner_id: string;
          edition?: "christmas";
          feature_key: ChristmasSubmissionFeatureKey;
          sender_user_id?: string | null;
          sender_alias: string;
          is_anonymous?: boolean;
          message: string;
          payload?: ChristmasEntryPayload;
          owner_guess?: string | null;
          is_opened?: boolean;
          is_hidden?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          space_id?: string;
          owner_id?: string;
          edition?: "christmas";
          feature_key?: ChristmasSubmissionFeatureKey;
          sender_user_id?: string | null;
          sender_alias?: string;
          is_anonymous?: boolean;
          message?: string;
          payload?: ChristmasEntryPayload;
          owner_guess?: string | null;
          is_opened?: boolean;
          is_hidden?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "christmas_entries_sender_user_id_fkey";
            columns: ["sender_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "christmas_entries_space_owner_edition_fk";
            columns: ["space_id", "owner_id", "edition"];
            isOneToOne: false;
            referencedRelation: "user_spaces";
            referencedColumns: ["id", "owner_id", "edition"];
          },
        ];
      };
      bestie_quizzes: {
        Row: {
          id: string;
          space_id: string;
          owner_id: string;
          edition: "new-year";
          title: string;
          questions: BestieQuizQuestion[];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          space_id: string;
          owner_id: string;
          edition?: "new-year";
          title?: string;
          questions: BestieQuizQuestion[];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          space_id?: string;
          owner_id?: string;
          edition?: "new-year";
          title?: string;
          questions?: BestieQuizQuestion[];
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "bestie_quizzes_space_owner_edition_fk";
            columns: ["space_id", "owner_id", "edition"];
            isOneToOne: true;
            referencedRelation: "user_spaces";
            referencedColumns: ["id", "owner_id", "edition"];
          },
        ];
      };
      bestie_attempts: {
        Row: {
          id: string;
          quiz_id: string;
          owner_id: string;
          guest_name: string;
          answers: BestieQuestionOptionIndex[];
          score: number;
          total_questions: number;
          is_hidden: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          quiz_id: string;
          owner_id: string;
          guest_name: string;
          answers: BestieQuestionOptionIndex[];
          /** Populated/overwritten authoritatively by BEFORE INSERT trigger validate_bestie_attempt(). */
          score?: number;
          /** Populated/overwritten authoritatively by BEFORE INSERT trigger validate_bestie_attempt(). */
          total_questions?: number;
          is_hidden?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          quiz_id?: string;
          owner_id?: string;
          guest_name?: string;
          answers?: BestieQuestionOptionIndex[];
          score?: number;
          total_questions?: number;
          is_hidden?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "bestie_attempts_quiz_owner_fk";
            columns: ["quiz_id", "owner_id"];
            isOneToOne: false;
            referencedRelation: "bestie_quizzes";
            referencedColumns: ["id", "owner_id"];
          },
        ];
      };
      wrapped_contributions: {
        Row: {
          id: string;
          space_id: string;
          owner_id: string;
          edition: "new-year";
          contributor_alias: string;
          core_memory: string;
          one_word: string;
          song_or_vibe: string;
          is_hidden: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          space_id: string;
          owner_id: string;
          edition?: "new-year";
          contributor_alias: string;
          core_memory: string;
          one_word: string;
          song_or_vibe: string;
          is_hidden?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          space_id?: string;
          owner_id?: string;
          edition?: "new-year";
          contributor_alias?: string;
          core_memory?: string;
          one_word?: string;
          song_or_vibe?: string;
          is_hidden?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "wrapped_contributions_space_owner_edition_fk";
            columns: ["space_id", "owner_id", "edition"];
            isOneToOne: false;
            referencedRelation: "user_spaces";
            referencedColumns: ["id", "owner_id", "edition"];
          },
        ];
      };
      prediction_bingo_boards: {
        Row: {
          id: string;
          space_id: string;
          owner_id: string;
          edition: "new-year";
          grid_size: 4;
          tiles: PredictionBingoTile[];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          space_id: string;
          owner_id: string;
          edition?: "new-year";
          grid_size?: 4;
          tiles: PredictionBingoTile[];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          space_id?: string;
          owner_id?: string;
          edition?: "new-year";
          grid_size?: 4;
          tiles?: PredictionBingoTile[];
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "prediction_bingo_boards_space_owner_edition_fk";
            columns: ["space_id", "owner_id", "edition"];
            isOneToOne: true;
            referencedRelation: "user_spaces";
            referencedColumns: ["id", "owner_id", "edition"];
          },
        ];
      };
      prediction_bingo_stamps: {
        Row: {
          id: string;
          board_id: string;
          owner_id: string;
          guest_alias: string;
          selected_indices: number[];
          custom_prediction: string | null;
          is_hidden: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          board_id: string;
          owner_id: string;
          guest_alias: string;
          selected_indices: number[];
          custom_prediction?: string | null;
          is_hidden?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          board_id?: string;
          owner_id?: string;
          guest_alias?: string;
          selected_indices?: number[];
          custom_prediction?: string | null;
          is_hidden?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "prediction_bingo_stamps_board_owner_fk";
            columns: ["board_id", "owner_id"];
            isOneToOne: false;
            referencedRelation: "prediction_bingo_boards";
            referencedColumns: ["id", "owner_id"];
          },
        ];
      };
      resolutions: {
        Row: {
          id: string;
          space_id: string;
          owner_id: string;
          edition: "new-year";
          title: string;
          category: ResolutionCategory;
          is_completed: boolean;
          is_private: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          space_id: string;
          owner_id: string;
          edition?: "new-year";
          title: string;
          category?: ResolutionCategory;
          is_completed?: boolean;
          is_private?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          space_id?: string;
          owner_id?: string;
          edition?: "new-year";
          title?: string;
          category?: ResolutionCategory;
          is_completed?: boolean;
          is_private?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "resolutions_space_owner_edition_fk";
            columns: ["space_id", "owner_id", "edition"];
            isOneToOne: false;
            referencedRelation: "user_spaces";
            referencedColumns: ["id", "owner_id", "edition"];
          },
        ];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          edition: SeasonalEdition;
          feature_key: FeatureKey;
          title: string;
          body: string;
          is_read: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          edition: SeasonalEdition;
          feature_key: FeatureKey;
          title: string;
          body: string;
          is_read?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          edition?: SeasonalEdition;
          feature_key?: FeatureKey;
          title?: string;
          body?: string;
          is_read?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      moderation_reports: {
        Row: {
          id: string;
          reporter_type: ModerationReporterType;
          reporter_owner_id: string | null;
          space_id: string | null;
          target_table: ModerationTargetTable;
          target_id: string;
          reason: string;
          status: ModerationStatus;
          created_at: string;
        };
        Insert: {
          id?: string;
          reporter_type?: ModerationReporterType;
          reporter_owner_id?: string | null;
          /** Must be NULL for owner reports; required for service-role guest reports. */
          space_id?: string | null;
          target_table: ModerationTargetTable;
          target_id: string;
          reason: string;
          status?: ModerationStatus;
          created_at?: string;
        };
        Update: {
          id?: string;
          reporter_type?: ModerationReporterType;
          reporter_owner_id?: string | null;
          space_id?: string | null;
          target_table?: ModerationTargetTable;
          target_id?: string;
          reason?: string;
          status?: ModerationStatus;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "moderation_reports_reporter_owner_id_fkey";
            columns: ["reporter_owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "moderation_reports_space_id_fkey";
            columns: ["space_id"];
            isOneToOne: false;
            referencedRelation: "user_spaces";
            referencedColumns: ["id"];
          },
        ];
      };
      submission_rate_limits: {
        Row: {
          key_hash: string;
          window_start: string;
          request_count: number;
        };
        Insert: {
          key_hash: string;
          window_start?: string;
          request_count?: number;
        };
        Update: {
          key_hash?: string;
          window_start?: string;
          request_count?: number;
        };
        Relationships: [];
      };
      friendship_connections: {
        Row: {
          id: string;
          space_id: string;
          owner_id: string;
          edition: "christmas";
          partner_user_id: string | null;
          invite_code: string;
          joined_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          space_id: string;
          owner_id: string;
          edition?: "christmas";
          partner_user_id?: string | null;
          invite_code: string;
          joined_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          space_id?: string;
          owner_id?: string;
          edition?: "christmas";
          partner_user_id?: string | null;
          invite_code?: string;
          joined_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      friendship_tree_items: {
        Row: {
          id: string;
          space_id: string;
          author_user_id: string | null;
          author_name: string;
          item_type: FriendshipTreeItemType;
          title: string;
          content: string;
          ornament_style: string | null;
          milestone_date: string | null;
          photo_url: string | null;
          version: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          space_id: string;
          author_user_id?: string | null;
          author_name: string;
          item_type?: FriendshipTreeItemType;
          title: string;
          content: string;
          ornament_style?: string | null;
          milestone_date?: string | null;
          photo_url?: string | null;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          space_id?: string;
          author_user_id?: string | null;
          author_name?: string;
          item_type?: FriendshipTreeItemType;
          title?: string;
          content?: string;
          ornament_style?: string | null;
          milestone_date?: string | null;
          photo_url?: string | null;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      friendship_awards: {
        Row: {
          id: string;
          space_id: string;
          sender_user_id: string | null;
          recipient_user_id: string | null;
          sender_name: string;
          recipient_name: string;
          award_key: string | null;
          category: FriendshipAwardCategory;
          title: string;
          description: string;
          personal_message: string | null;
          is_custom: boolean;
          is_revealed: boolean;
          revealed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          space_id: string;
          sender_user_id?: string | null;
          recipient_user_id?: string | null;
          sender_name: string;
          recipient_name: string;
          award_key?: string | null;
          category: FriendshipAwardCategory;
          title: string;
          description: string;
          personal_message?: string | null;
          is_custom?: boolean;
          is_revealed?: boolean;
          revealed_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          space_id?: string;
          sender_user_id?: string | null;
          recipient_user_id?: string | null;
          sender_name?: string;
          recipient_name?: string;
          award_key?: string | null;
          category?: FriendshipAwardCategory;
          title?: string;
          description?: string;
          personal_message?: string | null;
          is_custom?: boolean;
          is_revealed?: boolean;
          revealed_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      unboxing_links: {
        Row: {
          id: string;
          space_id: string;
          owner_id: string;
          edition: "christmas";
          recipient_label: string;
          link_token: string;
          is_default: boolean;
          status: UnboxingLinkStatus;
          first_opened_at: string | null;
          last_opened_at: string | null;
          open_count: number;
          replied_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          space_id: string;
          owner_id: string;
          edition?: "christmas";
          recipient_label: string;
          link_token: string;
          is_default?: boolean;
          status?: UnboxingLinkStatus;
          first_opened_at?: string | null;
          last_opened_at?: string | null;
          open_count?: number;
          replied_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          space_id?: string;
          owner_id?: string;
          edition?: "christmas";
          recipient_label?: string;
          link_token?: string;
          is_default?: boolean;
          status?: UnboxingLinkStatus;
          first_opened_at?: string | null;
          last_opened_at?: string | null;
          open_count?: number;
          replied_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      unboxing_replies: {
        Row: {
          id: string;
          unboxing_link_id: string;
          space_id: string;
          owner_id: string;
          edition: "christmas";
          sender_alias: string;
          reply_message: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          unboxing_link_id: string;
          space_id: string;
          owner_id: string;
          edition?: "christmas";
          sender_alias?: string;
          reply_message: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          unboxing_link_id?: string;
          space_id?: string;
          owner_id?: string;
          edition?: "christmas";
          sender_alias?: string;
          reply_message?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      virtual_tree_configs: {
        Row: {
          id: string;
          space_id: string;
          theme: VirtualTreeTheme;
          lights_on: boolean;
          snowfall_on: boolean;
          star_greeting: string;
          version: number;
          updated_by_user_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          space_id: string;
          theme?: VirtualTreeTheme;
          lights_on?: boolean;
          snowfall_on?: boolean;
          star_greeting?: string;
          version?: number;
          updated_by_user_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          theme?: VirtualTreeTheme;
          lights_on?: boolean;
          snowfall_on?: boolean;
          star_greeting?: string;
          version?: number;
          updated_by_user_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      virtual_tree_decorations: {
        Row: {
          id: string;
          space_id: string;
          author_user_id: string | null;
          author_name: string;
          author_initials: string | null;
          decoration_type: VirtualTreeDecorationType;
          shape: VirtualTreeDecorationShape;
          color: VirtualTreeDecorationColor;
          message: string;
          photo_url: string | null;
          pos_x: number;
          pos_y: number;
          version: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          space_id: string;
          author_user_id?: string | null;
          author_name: string;
          author_initials?: string | null;
          decoration_type: VirtualTreeDecorationType;
          shape?: VirtualTreeDecorationShape;
          color?: VirtualTreeDecorationColor;
          message: string;
          photo_url?: string | null;
          pos_x?: number;
          pos_y?: number;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          author_initials?: string | null;
          decoration_type?: VirtualTreeDecorationType;
          shape?: VirtualTreeDecorationShape;
          color?: VirtualTreeDecorationColor;
          message?: string;
          photo_url?: string | null;
          pos_x?: number;
          pos_y?: number;
          version?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      midnight_premiere_videos: {
        Row: {
          id: string;
          space_id: string;
          owner_id: string;
          edition: "new-year";
          storage_path: string;
          original_filename: string;
          mime_type: "video/mp4";
          file_size_bytes: number;
          duration_seconds: number | null;
          greeting_message: string | null;
          reveal_timezone: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          space_id: string;
          owner_id: string;
          edition?: "new-year";
          storage_path: string;
          original_filename: string;
          mime_type?: "video/mp4";
          file_size_bytes: number;
          duration_seconds?: number | null;
          greeting_message?: string | null;
          reveal_timezone?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          storage_path?: string;
          original_filename?: string;
          mime_type?: "video/mp4";
          file_size_bytes?: number;
          duration_seconds?: number | null;
          greeting_message?: string | null;
          reveal_timezone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_christmas_space_participant: {
        Args: {
          p_space_id: string;
          p_user_id: string;
        };
        Returns: boolean;
      };
      check_and_increment_rate_limit: {
        Args: {
          p_key_hash: string;
          p_window_seconds?: number;
          p_max_requests?: number;
        };
        Returns: {
          allowed: boolean;
          current_count: number;
          retry_after_seconds: number;
        }[];
      };
      cleanup_expired_rate_limits: {
        Args: {
          p_older_than_seconds?: number;
        };
        Returns: number;
      };
      is_valid_bestie_questions: {
        Args: {
          p_questions: Json;
        };
        Returns: boolean;
      };
      is_valid_bingo_indices: {
        Args: {
          p_indices: number[];
        };
        Returns: boolean;
      };
      is_valid_bingo_tiles: {
        Args: {
          p_tiles: Json;
        };
        Returns: boolean;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

export type PublicSchema = Database["public"];

export type TableName = keyof PublicSchema["Tables"];

export type TableRow<T extends TableName> = PublicSchema["Tables"][T]["Row"];
export type TableInsert<T extends TableName> = PublicSchema["Tables"][T]["Insert"];
export type TableUpdate<T extends TableName> = PublicSchema["Tables"][T]["Update"];

export type ProfileRow = TableRow<"profiles">;
export type UserSpaceRow = TableRow<"user_spaces">;
export type SpaceFeatureRow = TableRow<"space_features">;
export type ChristmasEntryRow = TableRow<"christmas_entries">;
export type BestieQuizRow = TableRow<"bestie_quizzes">;
export type BestieAttemptRow = TableRow<"bestie_attempts">;
export type WrappedContributionRow = TableRow<"wrapped_contributions">;
export type PredictionBingoBoardRow = TableRow<"prediction_bingo_boards">;
export type PredictionBingoStampRow = TableRow<"prediction_bingo_stamps">;
export type ResolutionRow = TableRow<"resolutions">;
export type NotificationRow = TableRow<"notifications">;
export type ModerationReportRow = TableRow<"moderation_reports">;
export type SubmissionRateLimitRow = TableRow<"submission_rate_limits">;
export type FriendshipConnectionRow = TableRow<"friendship_connections">;
export type FriendshipTreeItemRow = TableRow<"friendship_tree_items">;
export type FriendshipAwardRow = TableRow<"friendship_awards">;
export type UnboxingLinkRow = TableRow<"unboxing_links">;
export type UnboxingReplyRow = TableRow<"unboxing_replies">;
export type VirtualTreeConfigRow = TableRow<"virtual_tree_configs">;
export type VirtualTreeDecorationRow = TableRow<"virtual_tree_decorations">;
export type MidnightPremiereVideoRow = TableRow<"midnight_premiere_videos">;

export interface PersonalInviteCodeRow {
  user_id: string;
  invite_code: string;
  is_active: boolean;
  created_at: string;
}

export interface FriendshipRow {
  id: string;
  owner_id: string;
  friend_id: string;
  status: "pending" | "accepted";
  source_invite_code: string | null;
  created_at: string;
  updated_at: string;
}
