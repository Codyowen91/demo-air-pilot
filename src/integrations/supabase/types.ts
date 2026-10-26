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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      appointments: {
        Row: {
          address: string | null
          business_id: string
          created_at: string
          customer_name: string
          ends_at: string
          id: string
          is_simulation: boolean
          lead_id: string | null
          ref_code: string
          service_id: string | null
          service_label: string
          slot_id: string | null
          source: string
          starts_at: string
          status: string
          value: number
        }
        Insert: {
          address?: string | null
          business_id: string
          created_at?: string
          customer_name: string
          ends_at: string
          id?: string
          is_simulation?: boolean
          lead_id?: string | null
          ref_code: string
          service_id?: string | null
          service_label: string
          slot_id?: string | null
          source?: string
          starts_at: string
          status?: string
          value?: number
        }
        Update: {
          address?: string | null
          business_id?: string
          created_at?: string
          customer_name?: string
          ends_at?: string
          id?: string
          is_simulation?: boolean
          lead_id?: string | null
          ref_code?: string
          service_id?: string | null
          service_label?: string
          slot_id?: string | null
          source?: string
          starts_at?: string
          status?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "appointments_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: false
            referencedRelation: "availability_slots"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_user_id: string | null
          business_id: string
          created_at: string
          details: Json
          entity_id: string | null
          entity_type: string | null
          id: string
        }
        Insert: {
          action: string
          actor_user_id?: string | null
          business_id: string
          created_at?: string
          details?: Json
          entity_id?: string | null
          entity_type?: string | null
          id?: string
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          business_id?: string
          created_at?: string
          details?: Json
          entity_id?: string | null
          entity_type?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      availability_slots: {
        Row: {
          business_id: string
          created_at: string
          ends_at: string
          id: string
          is_booked: boolean
          is_simulation: boolean
          starts_at: string
        }
        Insert: {
          business_id: string
          created_at?: string
          ends_at: string
          id?: string
          is_booked?: boolean
          is_simulation?: boolean
          starts_at: string
        }
        Update: {
          business_id?: string
          created_at?: string
          ends_at?: string
          id?: string
          is_booked?: boolean
          is_simulation?: boolean
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "availability_slots_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      business_members: {
        Row: {
          business_id: string
          created_at: string
          id: string
          role: Database["public"]["Enums"]["business_role"]
          user_id: string
        }
        Insert: {
          business_id: string
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["business_role"]
          user_id: string
        }
        Update: {
          business_id?: string
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["business_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_members_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      business_rules: {
        Row: {
          action: string
          business_id: string
          condition_type: string
          condition_value: number | null
          context_keywords: string[]
          created_at: string
          description: string
          id: string
          is_active: boolean
          keywords: string[]
          priority: number
          rule_type: string
        }
        Insert: {
          action?: string
          business_id: string
          condition_type?: string
          condition_value?: number | null
          context_keywords?: string[]
          created_at?: string
          description: string
          id?: string
          is_active?: boolean
          keywords?: string[]
          priority?: number
          rule_type: string
        }
        Update: {
          action?: string
          business_id?: string
          condition_type?: string
          condition_value?: number | null
          context_keywords?: string[]
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          keywords?: string[]
          priority?: number
          rule_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_rules_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      businesses: {
        Row: {
          address: string | null
          business_hours: Json
          created_at: string
          description: string | null
          email: string | null
          id: string
          name: string
          phone: string | null
          service_area_zips: string[]
          slug: string
          timezone: string
          updated_at: string
          zip: string | null
        }
        Insert: {
          address?: string | null
          business_hours?: Json
          created_at?: string
          description?: string | null
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          service_area_zips?: string[]
          slug: string
          timezone?: string
          updated_at?: string
          zip?: string | null
        }
        Update: {
          address?: string | null
          business_hours?: Json
          created_at?: string
          description?: string | null
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          service_area_zips?: string[]
          slug?: string
          timezone?: string
          updated_at?: string
          zip?: string | null
        }
        Relationships: []
      }
      conversations: {
        Row: {
          business_id: string
          channel: string
          created_at: string
          customer_name: string
          customer_phone: string | null
          id: string
          is_simulation: boolean
          last_active_at: string
          lead_id: string | null
          outcome: string
          ref_code: string
          sim_state: Json
          summary: string | null
        }
        Insert: {
          business_id: string
          channel: string
          created_at?: string
          customer_name: string
          customer_phone?: string | null
          id?: string
          is_simulation?: boolean
          last_active_at?: string
          lead_id?: string | null
          outcome?: string
          ref_code: string
          sim_state?: Json
          summary?: string | null
        }
        Update: {
          business_id?: string
          channel?: string
          created_at?: string
          customer_name?: string
          customer_phone?: string | null
          id?: string
          is_simulation?: boolean
          last_active_at?: string
          lead_id?: string | null
          outcome?: string
          ref_code?: string
          sim_state?: Json
          summary?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversations_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      escalations: {
        Row: {
          business_id: string
          collected: Json
          conversation_id: string | null
          customer_name: string
          decision: Json
          detail: string | null
          id: string
          is_emergency: boolean
          is_simulation: boolean
          kind: string
          lead_id: string | null
          phone: string | null
          raised_at: string
          reason: string
          ref_code: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          reviewed_at: string | null
          rule_id: string | null
          status: string
          trigger_message: string | null
          urgency: string
        }
        Insert: {
          business_id: string
          collected?: Json
          conversation_id?: string | null
          customer_name: string
          decision?: Json
          detail?: string | null
          id?: string
          is_emergency?: boolean
          is_simulation?: boolean
          kind?: string
          lead_id?: string | null
          phone?: string | null
          raised_at?: string
          reason: string
          ref_code: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          reviewed_at?: string | null
          rule_id?: string | null
          status?: string
          trigger_message?: string | null
          urgency?: string
        }
        Update: {
          business_id?: string
          collected?: Json
          conversation_id?: string | null
          customer_name?: string
          decision?: Json
          detail?: string | null
          id?: string
          is_emergency?: boolean
          is_simulation?: boolean
          kind?: string
          lead_id?: string | null
          phone?: string | null
          raised_at?: string
          reason?: string
          ref_code?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          reviewed_at?: string | null
          rule_id?: string | null
          status?: string
          trigger_message?: string | null
          urgency?: string
        }
        Relationships: [
          {
            foreignKeyName: "escalations_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "escalations_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "escalations_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      follow_ups: {
        Row: {
          business_id: string
          channel: string
          conversation_id: string | null
          created_at: string
          id: string
          lead_id: string | null
          note: string | null
          scheduled_for: string
          status: string
        }
        Insert: {
          business_id: string
          channel?: string
          conversation_id?: string | null
          created_at?: string
          id?: string
          lead_id?: string | null
          note?: string | null
          scheduled_for: string
          status?: string
        }
        Update: {
          business_id?: string
          channel?: string
          conversation_id?: string | null
          created_at?: string
          id?: string
          lead_id?: string | null
          note?: string | null
          scheduled_for?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "follow_ups_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_ups_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_ups_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          business_id: string
          created_at: string
          customer_name: string
          estimated_value: number
          id: string
          is_simulation: boolean
          phone: string | null
          received_at: string
          ref_code: string
          service_id: string | null
          service_requested: string
          status: string
          urgency: string
          zip: string | null
        }
        Insert: {
          business_id: string
          created_at?: string
          customer_name: string
          estimated_value?: number
          id?: string
          is_simulation?: boolean
          phone?: string | null
          received_at?: string
          ref_code: string
          service_id?: string | null
          service_requested: string
          status?: string
          urgency?: string
          zip?: string | null
        }
        Update: {
          business_id?: string
          created_at?: string
          customer_name?: string
          estimated_value?: number
          id?: string
          is_simulation?: boolean
          phone?: string | null
          received_at?: string
          ref_code?: string
          service_id?: string | null
          service_requested?: string
          status?: string
          urgency?: string
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          business_id: string
          conversation_id: string
          id: string
          sender: string
          sent_at: string
        }
        Insert: {
          body: string
          business_id: string
          conversation_id: string
          id?: string
          sender: string
          sent_at?: string
        }
        Update: {
          body?: string
          business_id?: string
          conversation_id?: string
          id?: string
          sender?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          business_id: string
          created_at: string
          id: string
          kind: string
          read_at: string | null
          title: string
          tone: string
        }
        Insert: {
          business_id: string
          created_at?: string
          id?: string
          kind?: string
          read_at?: string | null
          title: string
          tone?: string
        }
        Update: {
          business_id?: string
          created_at?: string
          id?: string
          kind?: string
          read_at?: string | null
          title?: string
          tone?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          base_price: number | null
          business_id: string
          created_at: string
          description: string | null
          duration_minutes: number | null
          id: string
          is_active: boolean
          name: string
          price_label: string
          price_max: number | null
          requires_quote: boolean
          sort_order: number
        }
        Insert: {
          base_price?: number | null
          business_id: string
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          id?: string
          is_active?: boolean
          name: string
          price_label: string
          price_max?: number | null
          requires_quote?: boolean
          sort_order?: number
        }
        Update: {
          base_price?: number | null
          business_id?: string
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          id?: string
          is_active?: boolean
          name?: string
          price_label?: string
          price_max?: number | null
          requires_quote?: boolean
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "services_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      web_inquiries: {
        Row: {
          business_id: string
          contact_method: string
          contact_value: string
          created_at: string
          description: string
          emergency_rule_id: string | null
          id: string
          in_service_area: boolean
          lead_id: string | null
          notified_at: string | null
          service_address: string
          submission_id: string
        }
        Insert: {
          business_id: string
          contact_method: string
          contact_value: string
          created_at?: string
          description?: string
          emergency_rule_id?: string | null
          id?: string
          in_service_area: boolean
          lead_id?: string | null
          notified_at?: string | null
          service_address: string
          submission_id: string
        }
        Update: {
          business_id?: string
          contact_method?: string
          contact_value?: string
          created_at?: string
          description?: string
          emergency_rule_id?: string | null
          id?: string
          in_service_area?: boolean
          lead_id?: string | null
          notified_at?: string | null
          service_address?: string
          submission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "web_inquiries_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "web_inquiries_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      book_slot: {
        Args: {
          _address: string
          _business_id: string
          _lead_id: string
          _service_label: string
          _slot_id: string
        }
        Returns: Json
      }
      claim_demo_business: { Args: never; Returns: string }
      has_business_role: {
        Args: {
          _business_id: string
          _role: Database["public"]["Enums"]["business_role"]
        }
        Returns: boolean
      }
      is_business_member: { Args: { _business_id: string }; Returns: boolean }
      submit_web_inquiry: {
        Args: {
          _address: string
          _contact_method: string
          _contact_value: string
          _description: string
          _emergency_rule_id: string
          _in_area: boolean
          _name: string
          _service: string
          _slug: string
          _submission_id: string
          _urgency: string
          _zip: string
        }
        Returns: Json
      }
    }
    Enums: {
      business_role: "owner" | "staff"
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
      business_role: ["owner", "staff"],
    },
  },
} as const
