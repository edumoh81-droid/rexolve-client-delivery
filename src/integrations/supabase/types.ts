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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      admin_settings: {
        Row: {
          certificate_issuer: string
          certificate_note: string | null
          certificate_ownership_terms: string | null
          currency: string
          default_link_expiry_days: number | null
          first_admin_bootstrapped: boolean
          id: boolean
          notify_admin_on_download: boolean
          notify_admin_on_payment: boolean
          notify_client_on_payment: boolean
          owner_password_reset_applied: boolean
          product_name: string
          reference_prefix: string
          support_email: string | null
          tagline: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          certificate_issuer?: string
          certificate_note?: string | null
          certificate_ownership_terms?: string | null
          currency?: string
          default_link_expiry_days?: number | null
          first_admin_bootstrapped?: boolean
          id?: boolean
          notify_admin_on_download?: boolean
          notify_admin_on_payment?: boolean
          notify_client_on_payment?: boolean
          owner_password_reset_applied?: boolean
          product_name?: string
          reference_prefix?: string
          support_email?: string | null
          tagline?: string
          updated_at?: string
        }
        Update: {
          certificate_issuer?: string
          certificate_note?: string | null
          certificate_ownership_terms?: string | null
          currency?: string
          default_link_expiry_days?: number | null
          first_admin_bootstrapped?: boolean
          id?: boolean
          notify_admin_on_download?: boolean
          notify_admin_on_payment?: boolean
          notify_client_on_payment?: boolean
          owner_password_reset_applied?: boolean
          product_name?: string
          reference_prefix?: string
          support_email?: string | null
          tagline?: string
          updated_at?: string
        }
        Relationships: []
      }
      delivery_certificates: {
        Row: {
          id: string
          issued_at: string
          project_id: string
          snapshot: NonNullable<Json>
          verification_code: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          issued_at?: string
          project_id: string
          snapshot?: NonNullable<Json>
          verification_code: string
        }
        Update: {
          id?: string
          issued_at?: string
          project_id?: string
          snapshot?: NonNullable<Json>
          verification_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_certificates_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_tokens: {
        Row: {
          access_count: number
          created_at: string
          expires_at: string | null
          id: string
          last_accessed_at: string | null
          project_id: string
          revoked_at: string | null
          status: Database["public"]["Enums"]["token_status"]
          token_ciphertext: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          access_count?: number
          created_at?: string
          expires_at?: string | null
          id?: string
          last_accessed_at?: string | null
          project_id: string
          revoked_at?: string | null
          status?: Database["public"]["Enums"]["token_status"]
          token_ciphertext: string
          token_hash: string
        }
        Update: {
          access_count?: number
          created_at?: string
          expires_at?: string | null
          id?: string
          last_accessed_at?: string | null
          project_id?: string
          revoked_at?: string | null
          status?: Database["public"]["Enums"]["token_status"]
          token_ciphertext?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_tokens_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      download_logs: {
        Row: {
          created_at: string
          delivery_token_id: string | null
          file_id: string | null
          file_name: string
          id: string
          project_id: string
          project_reference: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delivery_token_id?: string | null
          file_id?: string | null
          file_name: string
          id?: string
          project_id: string
          project_reference: string
        }
        Update: {
          created_at?: string
          delivery_token_id?: string | null
          file_id?: string | null
          file_name?: string
          id?: string
          project_id?: string
          project_reference?: string
        }
        Relationships: [
          {
            foreignKeyName: "download_logs_delivery_token_id_fkey"
            columns: ["delivery_token_id"]
            isOneToOne: false
            referencedRelation: "delivery_tokens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "download_logs_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: false
            referencedRelation: "project_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "download_logs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          amount_received: number | null
          created_at: string
          currency: string
          delivery_token_id: string | null
          failure_reason: string | null
          flw_transaction_id: string | null
          id: string
          payer_email: string | null
          payment_method: string | null
          project_id: string
          status: Database["public"]["Enums"]["payment_tx_status"]
          tx_ref: string
          updated_at: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          amount_received?: number | null
          created_at?: string
          currency?: string
          delivery_token_id?: string | null
          failure_reason?: string | null
          flw_transaction_id?: string | null
          id?: string
          payer_email?: string | null
          payment_method?: string | null
          project_id: string
          status?: Database["public"]["Enums"]["payment_tx_status"]
          tx_ref: string
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          amount?: number
          amount_received?: number | null
          created_at?: string
          currency?: string
          delivery_token_id?: string | null
          failure_reason?: string | null
          flw_transaction_id?: string | null
          id?: string
          payer_email?: string | null
          payment_method?: string | null
          project_id?: string
          status?: Database["public"]["Enums"]["payment_tx_status"]
          tx_ref?: string
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_delivery_token_id_fkey"
            columns: ["delivery_token_id"]
            isOneToOne: false
            referencedRelation: "delivery_tokens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string | null
          id: string
          must_change_password: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          must_change_password?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          must_change_password?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      project_activity: {
        Row: {
          actor: string
          created_at: string
          id: string
          message: string
          metadata: NonNullable<Json>
          project_id: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          actor?: string
          created_at?: string
          id?: string
          message: string
          metadata?: NonNullable<Json>
          project_id?: string | null
          type: string
        }
        Update: {
          actor?: string
          created_at?: string
          id?: string
          message?: string
          metadata?: NonNullable<Json>
          project_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_activity_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_files: {
        Row: {
          category: Database["public"]["Enums"]["file_category"]
          created_at: string
          description: string | null
          id: string
          mime_type: string | null
          name: string
          project_id: string
          size_bytes: number
          sort_order: number
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          category?: Database["public"]["Enums"]["file_category"]
          created_at?: string
          description?: string | null
          id?: string
          mime_type?: string | null
          name: string
          project_id: string
          size_bytes?: number
          sort_order?: number
          storage_path: string
        }
        Update: {
          category?: Database["public"]["Enums"]["file_category"]
          created_at?: string
          description?: string | null
          id?: string
          mime_type?: string | null
          name?: string
          project_id?: string
          size_bytes?: number
          sort_order?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_files_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_previews: {
        Row: {
          caption: string | null
          created_at: string
          id: string
          kind: string
          project_id: string
          sort_order: number
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          id?: string
          kind?: string
          project_id: string
          sort_order?: number
          storage_path: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          id?: string
          kind?: string
          project_id?: string
          sort_order?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_previews_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          allow_partial_payments: boolean
          amount_paid_offline: number
          amount_paid_online: number
          client_email: string | null
          client_name: string
          client_organization: string | null
          created_at: string
          created_by: string | null
          currency: string
          delivered_at: string | null
          delivery_date: string | null
          delivery_instructions: string | null
          description: string | null
          id: string
          min_partial_amount: number | null
          name: string
          outstanding_balance: number | null
          payment_required: boolean
          payment_status: Database["public"]["Enums"]["payment_status"]
          preview_url: string | null
          reference: string
          status: Database["public"]["Enums"]["project_status"]
          total_price: number
          unlocked_at: string | null
          updated_at: string
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          allow_partial_payments?: boolean
          amount_paid_offline?: number
          amount_paid_online?: number
          client_email?: string | null
          client_name?: string
          client_organization?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          delivered_at?: string | null
          delivery_date?: string | null
          delivery_instructions?: string | null
          description?: string | null
          id?: string
          min_partial_amount?: number | null
          name: string
          outstanding_balance?: never
          payment_required?: boolean
          payment_status?: Database["public"]["Enums"]["payment_status"]
          preview_url?: string | null
          reference?: string
          status?: Database["public"]["Enums"]["project_status"]
          total_price?: number
          unlocked_at?: string | null
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          allow_partial_payments?: boolean
          amount_paid_offline?: number
          amount_paid_online?: number
          client_email?: string | null
          client_name?: string
          client_organization?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          delivered_at?: string | null
          delivery_date?: string | null
          delivery_instructions?: string | null
          description?: string | null
          id?: string
          min_partial_amount?: number | null
          name?: string
          outstanding_balance?: never
          payment_required?: boolean
          payment_status?: Database["public"]["Enums"]["payment_status"]
          preview_url?: string | null
          reference?: string
          status?: Database["public"]["Enums"]["project_status"]
          total_price?: number
          unlocked_at?: string | null
          updated_at?: string
          video_url?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      confirm_payment: {
        Args: {
          _amount: number
          _flw_transaction_id: string
          _method: string
          _tx_ref: string
        }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin"
      file_category: "source" | "documentation" | "other"
      payment_status: "unpaid" | "partial" | "paid"
      payment_tx_status: "initiated" | "successful" | "failed" | "cancelled"
      project_status: "draft" | "ready" | "delivered" | "archived"
      token_status: "active" | "revoked"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin"],
      file_category: ["source", "documentation", "other"],
      payment_status: ["unpaid", "partial", "paid"],
      payment_tx_status: ["initiated", "successful", "failed", "cancelled"],
      project_status: ["draft", "ready", "delivered", "archived"],
      token_status: ["active", "revoked"],
    },
  },
} as const
