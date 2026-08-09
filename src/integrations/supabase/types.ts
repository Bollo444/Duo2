export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      couples: {
        Row: {
          anniversary_date: string | null
          background_color: string | null
          chat_bubble_partner: string | null
          chat_bubble_user: string | null
          couple_icon: string | null
          created_at: string
          font_choice: string | null
          id: string
          is_premium: boolean | null
          last_question_date: string | null
          next_visit_date: string | null
          premium_until: string | null
          primary_color: string | null
          question_streak: number | null
          secondary_color: string | null
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          theme_mode: string | null
          user1_id: string
          user2_id: string
        }
        Insert: {
          anniversary_date?: string | null
          background_color?: string | null
          chat_bubble_partner?: string | null
          chat_bubble_user?: string | null
          couple_icon?: string | null
          created_at?: string
          font_choice?: string | null
          id?: string
          is_premium?: boolean | null
          last_question_date?: string | null
          next_visit_date?: string | null
          premium_until?: string | null
          primary_color?: string | null
          question_streak?: number | null
          secondary_color?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          theme_mode?: string | null
          user1_id: string
          user2_id: string
        }
        Update: {
          anniversary_date?: string | null
          background_color?: string | null
          chat_bubble_partner?: string | null
          chat_bubble_user?: string | null
          couple_icon?: string | null
          created_at?: string
          font_choice?: string | null
          id?: string
          is_premium?: boolean | null
          last_question_date?: string | null
          next_visit_date?: string | null
          premium_until?: string | null
          primary_color?: string | null
          question_streak?: number | null
          secondary_color?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          theme_mode?: string | null
          user1_id?: string
          user2_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "couples_user1_id_fkey"
            columns: ["user1_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "couples_user2_id_fkey"
            columns: ["user2_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      daily_questions: {
        Row: {
          couple_id: string
          created_at: string | null
          id: string
          question_id: number
          question_text: string
          question_type: string
          revealed: boolean | null
          user1_answer: string | null
          user1_answered_at: string | null
          user2_answer: string | null
          user2_answered_at: string | null
        }
        Insert: {
          couple_id: string
          created_at?: string | null
          id?: string
          question_id: number
          question_text: string
          question_type: string
          revealed?: boolean | null
          user1_answer?: string | null
          user1_answered_at?: string | null
          user2_answer?: string | null
          user2_answered_at?: string | null
        }
        Update: {
          couple_id?: string
          created_at?: string | null
          id?: string
          question_id?: number
          question_text?: string
          question_type?: string
          revealed?: boolean | null
          user1_answer?: string | null
          user1_answered_at?: string | null
          user2_answer?: string | null
          user2_answered_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "daily_questions_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
        ]
      }
      location_shares: {
        Row: {
          couple_id: string
          created_at: string
          expires_at: string
          id: string
          latitude: number
          longitude: number
          updated_at: string | null
          user_id: string
        }
        Insert: {
          couple_id: string
          created_at?: string
          expires_at: string
          id?: string
          latitude: number
          longitude: number
          updated_at?: string | null
          user_id: string
        }
        Update: {
          couple_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          latitude?: number
          longitude?: number
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "location_shares_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "location_shares_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      message_reactions: {
        Row: {
          created_at: string | null
          emoji: string
          id: string
          message_id: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string | null
          emoji: string
          id?: string
          message_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          emoji?: string
          id?: string
          message_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      messages: {
        Row: {
          content: string | null
          couple_id: string
          created_at: string
          file_name: string | null
          file_url: string | null
          gif_url: string | null
          id: string
          is_read: boolean | null
          is_starred: boolean | null
          message_type: string | null
          private: boolean | null
          reactions: Json | null
          sender_id: string
        }
        Insert: {
          content?: string | null
          couple_id: string
          created_at?: string
          file_name?: string | null
          file_url?: string | null
          gif_url?: string | null
          id?: string
          is_read?: boolean | null
          is_starred?: boolean | null
          message_type?: string | null
          private?: boolean | null
          reactions?: Json | null
          sender_id: string
        }
        Update: {
          content?: string | null
          couple_id?: string
          created_at?: string
          file_name?: string | null
          file_url?: string | null
          gif_url?: string | null
          id?: string
          is_read?: boolean | null
          is_starred?: boolean | null
          message_type?: string | null
          private?: boolean | null
          reactions?: Json | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      nudges: {
        Row: {
          couple_id: string
          created_at: string
          id: string
          sender_id: string
        }
        Insert: {
          couple_id: string
          created_at?: string
          id?: string
          sender_id: string
        }
        Update: {
          couple_id?: string
          created_at?: string
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nudges_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nudges_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      webrtc_signals: {
        Row: {
          couple_id: string
          created_at: string | null
          id: string
          sender_id: string
          signal_data: Json
          type: string
        }
        Insert: {
          couple_id: string
          created_at?: string | null
          id?: string
          sender_id: string
          signal_data: Json
          type: string
        }
        Update: {
          couple_id?: string
          created_at?: string | null
          id?: string
          sender_id?: string
          signal_data?: Json
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "webrtc_signals_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "webrtc_signals_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          couple_code: string | null
          created_at: string
          display_name: string | null
          email: string
          id: string
          is_paired: boolean | null
          mood: string | null
          updated_at: string
          user_id: string
          username: string
        }
        Insert: {
          avatar_url?: string | null
          couple_code?: string | null
          created_at?: string
          display_name?: string | null
          email: string
          id?: string
          is_paired?: boolean | null
          mood?: string | null
          updated_at?: string
          user_id: string
          username: string
        }
        Update: {
          avatar_url?: string | null
          couple_code?: string | null
          created_at?: string
          display_name?: string | null
          email?: string
          id?: string
          is_paired?: boolean | null
          mood?: string | null
          updated_at?: string
          user_id?: string
          username?: string
        }
        Relationships: []
      }
      scheduled_messages: {
        Row: {
          content: string | null
          couple_id: string | null
          created_at: string | null
          file_name: string | null
          file_url: string | null
          id: string
          message_type: string | null
          scheduled_for: string
          sender_id: string | null
          sent_at: string | null
          status: string | null
          updated_at: string | null
        }
        Insert: {
          content?: string | null
          couple_id?: string | null
          created_at?: string | null
          file_name?: string | null
          file_url?: string | null
          id?: string
          message_type?: string | null
          scheduled_for: string
          sender_id?: string | null
          sent_at?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          content?: string | null
          couple_id?: string | null
          created_at?: string | null
          file_name?: string | null
          file_url?: string | null
          id?: string
          message_type?: string | null
          scheduled_for?: string
          sender_id?: string | null
          sent_at?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_messages_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      todo_items: {
        Row: {
          completed_at: string | null
          completed_by: string | null
          content: string
          created_at: string | null
          created_by: string | null
          due_date: string | null
          id: string
          is_completed: boolean | null
          list_id: string | null
          position: number | null
          priority: number | null
          updated_at: string | null
        }
        Insert: {
          completed_at?: string | null
          completed_by?: string | null
          content: string
          created_at?: string | null
          created_by?: string | null
          due_date?: string | null
          id?: string
          is_completed?: boolean | null
          list_id?: string | null
          position?: number | null
          priority?: number | null
          updated_at?: string | null
        }
        Update: {
          completed_at?: string | null
          completed_by?: string | null
          content?: string
          created_at?: string | null
          created_by?: string | null
          due_date?: string | null
          id?: string
          is_completed?: boolean | null
          list_id?: string | null
          position?: number | null
          priority?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "todo_items_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "todo_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "todo_items_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "todo_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      todo_lists: {
        Row: {
          color: string | null
          couple_id: string | null
          created_at: string | null
          created_by: string | null
          icon: string | null
          id: string
          is_archived: boolean | null
          name: string
          updated_at: string | null
        }
        Insert: {
          color?: string | null
          couple_id?: string | null
          created_at?: string | null
          created_by?: string | null
          icon?: string | null
          id?: string
          is_archived?: boolean | null
          name: string
          updated_at?: string | null
        }
        Update: {
          color?: string | null
          couple_id?: string | null
          created_at?: string | null
          created_by?: string | null
          icon?: string | null
          id?: string
          is_archived?: boolean | null
          name?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "todo_lists_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "todo_lists_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_list_couple_id: { Args: { p_list_id: string }; Returns: string }
      get_message_couple_id: { Args: { p_message_id: string }; Returns: string }
      is_couple_member: { Args: { p_couple_id: string }; Returns: boolean }
      search_partner: {
        Args: { search_query: string }
        Returns: {
          avatar_url: string
          couple_code: string
          display_name: string
          user_id: string
          username: string
        }[]
      }
      send_due_scheduled_messages: { Args: never; Returns: number }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      unpair_users: { Args: never; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
  | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
  ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
    DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
  : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
    DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
  ? R
  : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
    DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] &
    DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
  ? R
  : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
  | keyof DefaultSchema["Tables"]
  | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
  ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
  : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
    Insert: infer I
  }
  ? I
  : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
    Insert: infer I
  }
  ? I
  : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
  | keyof DefaultSchema["Tables"]
  | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
  ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
  : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
    Update: infer U
  }
  ? U
  : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
    Update: infer U
  }
  ? U
  : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
  | keyof DefaultSchema["Enums"]
  | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
  ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
  : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
  | keyof DefaultSchema["CompositeTypes"]
  | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
  ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
  : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
