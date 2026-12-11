export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      app_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: number
          new_data: Json | null
          old_data: Json | null
          row_id: string | null
          table_name: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          row_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          row_id?: string | null
          table_name?: string
        }
        Relationships: []
      }
      bookings: {
        Row: {
          cancel_reason: string | null
          cancelled_at: string | null
          completed_at: string | null
          confirmed_at: string | null
          consultant_id: string
          created_at: string
          ends_at: string
          fee_paise: number
          hold_expires_at: string | null
          id: string
          meet_url: string | null
          order_id: string | null
          starts_at: string
          status: Database["public"]["Enums"]["booking_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          confirmed_at?: string | null
          consultant_id: string
          created_at?: string
          ends_at: string
          fee_paise: number
          hold_expires_at?: string | null
          id?: string
          meet_url?: string | null
          order_id?: string | null
          starts_at: string
          status?: Database["public"]["Enums"]["booking_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          confirmed_at?: string | null
          consultant_id?: string
          created_at?: string
          ends_at?: string
          fee_paise?: number
          hold_expires_at?: string | null
          id?: string
          meet_url?: string | null
          order_id?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["booking_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_consultant_id_fkey"
            columns: ["consultant_id"]
            isOneToOne: false
            referencedRelation: "consultants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      busy_slots: {
        Row: {
          booking_id: string | null
          consultant_id: string
          created_at: string
          ends_at: string
          id: string
          reason: string | null
          starts_at: string
        }
        Insert: {
          booking_id?: string | null
          consultant_id: string
          created_at?: string
          ends_at: string
          id?: string
          reason?: string | null
          starts_at: string
        }
        Update: {
          booking_id?: string | null
          consultant_id?: string
          created_at?: string
          ends_at?: string
          id?: string
          reason?: string | null
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "busy_slots_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "busy_slots_consultant_id_fkey"
            columns: ["consultant_id"]
            isOneToOne: false
            referencedRelation: "consultants"
            referencedColumns: ["id"]
          },
        ]
      }
      consultant_applications: {
        Row: {
          aadhaar_card_path: string | null
          aadhaar_last4: string
          aadhaar_sealed: string
          account_holder: string
          account_last4: string
          account_sealed: string
          age: number
          bank_name: string
          consent_at: string
          created_at: string
          experience_details: string | null
          experience_years: number
          full_name: string
          id: string
          ifsc: string
          pan_card_path: string | null
          pan_last4: string
          pan_sealed: string
          phone: string
          photo_path: string | null
          qualification: string
          resume_path: string | null
          status: string
          visitor: string
        }
        Insert: {
          aadhaar_card_path?: string | null
          aadhaar_last4: string
          aadhaar_sealed: string
          account_holder: string
          account_last4: string
          account_sealed: string
          age: number
          bank_name: string
          consent_at: string
          created_at?: string
          experience_details?: string | null
          experience_years: number
          full_name: string
          id?: string
          ifsc: string
          pan_card_path?: string | null
          pan_last4: string
          pan_sealed: string
          phone: string
          photo_path?: string | null
          qualification: string
          resume_path?: string | null
          status?: string
          visitor: string
        }
        Update: {
          aadhaar_card_path?: string | null
          aadhaar_last4?: string
          aadhaar_sealed?: string
          account_holder?: string
          account_last4?: string
          account_sealed?: string
          age?: number
          bank_name?: string
          consent_at?: string
          created_at?: string
          experience_details?: string | null
          experience_years?: number
          full_name?: string
          id?: string
          ifsc?: string
          pan_card_path?: string | null
          pan_last4?: string
          pan_sealed?: string
          phone?: string
          photo_path?: string | null
          qualification?: string
          resume_path?: string | null
          status?: string
          visitor?: string
        }
        Relationships: []
      }
      consultant_availability: {
        Row: {
          consultant_id: string
          id: string
          start_time: string
          weekday: number
        }
        Insert: {
          consultant_id: string
          id?: string
          start_time: string
          weekday: number
        }
        Update: {
          consultant_id?: string
          id?: string
          start_time?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "consultant_availability_consultant_id_fkey"
            columns: ["consultant_id"]
            isOneToOne: false
            referencedRelation: "consultants"
            referencedColumns: ["id"]
          },
        ]
      }
      consultant_payouts: {
        Row: {
          amount_paise: number
          consultant_id: string
          created_at: string
          id: string
          paid_at: string | null
          period_month: string
          reference: string | null
          status: string
        }
        Insert: {
          amount_paise: number
          consultant_id: string
          created_at?: string
          id?: string
          paid_at?: string | null
          period_month: string
          reference?: string | null
          status?: string
        }
        Update: {
          amount_paise?: number
          consultant_id?: string
          created_at?: string
          id?: string
          paid_at?: string | null
          period_month?: string
          reference?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "consultant_payouts_consultant_id_fkey"
            columns: ["consultant_id"]
            isOneToOne: false
            referencedRelation: "consultants"
            referencedColumns: ["id"]
          },
        ]
      }
      consultant_reviews: {
        Row: {
          booking_id: string
          comment: string | null
          consultant_id: string
          created_at: string
          id: string
          rating: number
          user_id: string
        }
        Insert: {
          booking_id: string
          comment?: string | null
          consultant_id: string
          created_at?: string
          id?: string
          rating: number
          user_id: string
        }
        Update: {
          booking_id?: string
          comment?: string | null
          consultant_id?: string
          created_at?: string
          id?: string
          rating?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "consultant_reviews_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_reviews_consultant_id_fkey"
            columns: ["consultant_id"]
            isOneToOne: false
            referencedRelation: "consultants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_reviews_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      consultants: {
        Row: {
          about: string
          categories: Database["public"]["Enums"]["property_type"][]
          consultations_count: number
          created_at: string
          duration_mins: number
          expertise: string[]
          fee_paise: number
          highlights: string[]
          id: string
          is_active: boolean
          is_listed: boolean
          is_verified: boolean
          languages: string[]
          list_photo_url: string | null
          name: string
          payout_share_bp: number
          photo_url: string | null
          profile_id: string | null
          rating: number | null
          rating_sum: number
          review_count: number
          slug: string
          tags: string[]
          timezone: string
          updated_at: string
          years_experience: number
        }
        Insert: {
          about?: string
          categories?: Database["public"]["Enums"]["property_type"][]
          consultations_count?: number
          created_at?: string
          duration_mins?: number
          expertise?: string[]
          fee_paise: number
          highlights?: string[]
          id?: string
          is_active?: boolean
          is_listed?: boolean
          is_verified?: boolean
          languages?: string[]
          list_photo_url?: string | null
          name: string
          payout_share_bp?: number
          photo_url?: string | null
          profile_id?: string | null
          rating?: number | null
          rating_sum?: number
          review_count?: number
          slug: string
          tags?: string[]
          timezone?: string
          updated_at?: string
          years_experience?: number
        }
        Update: {
          about?: string
          categories?: Database["public"]["Enums"]["property_type"][]
          consultations_count?: number
          created_at?: string
          duration_mins?: number
          expertise?: string[]
          fee_paise?: number
          highlights?: string[]
          id?: string
          is_active?: boolean
          is_listed?: boolean
          is_verified?: boolean
          languages?: string[]
          list_photo_url?: string | null
          name?: string
          payout_share_bp?: number
          photo_url?: string | null
          profile_id?: string | null
          rating?: number | null
          rating_sum?: number
          review_count?: number
          slug?: string
          tags?: string[]
          timezone?: string
          updated_at?: string
          years_experience?: number
        }
        Relationships: [
          {
            foreignKeyName: "consultants_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      coupon_redemptions: {
        Row: {
          coupon_id: string
          created_at: string
          id: string
          payment_id: string
          user_id: string
        }
        Insert: {
          coupon_id: string
          created_at?: string
          id?: string
          payment_id: string
          user_id: string
        }
        Update: {
          coupon_id?: string
          created_at?: string
          id?: string
          payment_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coupon_redemptions_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupon_redemptions_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: true
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupon_redemptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          applies_to: Database["public"]["Enums"]["payment_purpose"][]
          code: string
          created_at: string
          expires_at: string | null
          id: string
          is_active: boolean
          kind: string
          max_discount_paise: number | null
          max_uses: number | null
          min_amount_paise: number
          per_user_limit: number
          starts_at: string | null
          used_count: number
          value: number
        }
        Insert: {
          applies_to?: Database["public"]["Enums"]["payment_purpose"][]
          code: string
          created_at?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          kind: string
          max_discount_paise?: number | null
          max_uses?: number | null
          min_amount_paise?: number
          per_user_limit?: number
          starts_at?: string | null
          used_count?: number
          value: number
        }
        Update: {
          applies_to?: Database["public"]["Enums"]["payment_purpose"][]
          code?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          kind?: string
          max_discount_paise?: number | null
          max_uses?: number | null
          min_amount_paise?: number
          per_user_limit?: number
          starts_at?: string | null
          used_count?: number
          value?: number
        }
        Relationships: []
      }
      invoice_counters: {
        Row: {
          fy: string
          last_no: number
        }
        Insert: {
          fy: string
          last_no?: number
        }
        Update: {
          fy?: string
          last_no?: number
        }
        Relationships: []
      }
      invoices: {
        Row: {
          buyer_name: string | null
          buyer_phone: string | null
          currency: string
          description: string
          id: string
          invoice_no: string
          issued_at: string
          payment_id: string
          tax_paise: number
          tax_rate_bp: number
          taxable_paise: number
          total_paise: number
          user_id: string
        }
        Insert: {
          buyer_name?: string | null
          buyer_phone?: string | null
          currency?: string
          description: string
          id?: string
          invoice_no: string
          issued_at?: string
          payment_id: string
          tax_paise: number
          tax_rate_bp: number
          taxable_paise: number
          total_paise: number
          user_id: string
        }
        Update: {
          buyer_name?: string | null
          buyer_phone?: string | null
          currency?: string
          description?: string
          id?: string
          invoice_no?: string
          issued_at?: string
          payment_id?: string
          tax_paise?: number
          tax_rate_bp?: number
          taxable_paise?: number
          total_paise?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: true
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_deliveries: {
        Row: {
          attempts: number
          channel: Database["public"]["Enums"]["notification_channel"]
          created_at: string
          id: number
          last_error: string | null
          next_attempt_at: string
          notification_id: string
          sent_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          attempts?: number
          channel: Database["public"]["Enums"]["notification_channel"]
          created_at?: string
          id?: never
          last_error?: string | null
          next_attempt_at?: string
          notification_id: string
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          channel?: Database["public"]["Enums"]["notification_channel"]
          created_at?: string
          id?: never
          last_error?: string | null
          next_attempt_at?: string
          notification_id?: string
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_deliveries_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          channel: Database["public"]["Enums"]["notification_channel"]
          enabled: boolean
          kind: string
          user_id: string
        }
        Insert: {
          channel: Database["public"]["Enums"]["notification_channel"]
          enabled?: boolean
          kind?: string
          user_id: string
        }
        Update: {
          channel?: Database["public"]["Enums"]["notification_channel"]
          enabled?: boolean
          kind?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          data: Json
          id: string
          kind: string
          link: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          data?: Json
          id?: string
          kind: string
          link?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          data?: Json
          id?: string
          kind?: string
          link?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      order_assignments: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          id: string
          order_id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          id?: string
          order_id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          id?: string
          order_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_assignments_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_assignments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_assignments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      order_events: {
        Row: {
          actor_id: string | null
          created_at: string
          from_status: Database["public"]["Enums"]["order_status"] | null
          id: number
          note: string | null
          order_id: string
          status: Database["public"]["Enums"]["order_status"]
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["order_status"] | null
          id?: never
          note?: string | null
          order_id: string
          status: Database["public"]["Enums"]["order_status"]
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["order_status"] | null
          id?: never
          note?: string | null
          order_id?: string
          status?: Database["public"]["Enums"]["order_status"]
        }
        Relationships: [
          {
            foreignKeyName: "order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_files: {
        Row: {
          created_at: string
          file_name: string
          id: string
          kind: Database["public"]["Enums"]["order_file_kind"]
          mime_type: string
          order_id: string
          size_bytes: number
          storage_path: string
          user_id: string
        }
        Insert: {
          created_at?: string
          file_name: string
          id?: string
          kind: Database["public"]["Enums"]["order_file_kind"]
          mime_type: string
          order_id: string
          size_bytes: number
          storage_path: string
          user_id?: string
        }
        Update: {
          created_at?: string
          file_name?: string
          id?: string
          kind?: Database["public"]["Enums"]["order_file_kind"]
          mime_type?: string
          order_id?: string
          size_bytes?: number
          storage_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_files_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_files_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      order_transitions: {
        Row: {
          allowed_roles: Database["public"]["Enums"]["app_role"][]
          from_status: Database["public"]["Enums"]["order_status"]
          to_status: Database["public"]["Enums"]["order_status"]
        }
        Insert: {
          allowed_roles?: Database["public"]["Enums"]["app_role"][]
          from_status: Database["public"]["Enums"]["order_status"]
          to_status: Database["public"]["Enums"]["order_status"]
        }
        Update: {
          allowed_roles?: Database["public"]["Enums"]["app_role"][]
          from_status?: Database["public"]["Enums"]["order_status"]
          to_status?: Database["public"]["Enums"]["order_status"]
        }
        Relationships: []
      }
      orders: {
        Row: {
          amount_paise: number | null
          cancelled_at: string | null
          compass_center_cardinal: string | null
          compass_center_deg: number | null
          compass_entrance_cardinal: string | null
          compass_entrance_deg: number | null
          compass_last_wall_cardinal: string | null
          compass_last_wall_deg: number | null
          created_at: string
          delivered_at: string | null
          expected_delivery_at: string | null
          id: string
          order_number: string
          paid_at: string | null
          product_id: string
          property_id: string
          status: Database["public"]["Enums"]["order_status"]
          submitted_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_paise?: number | null
          cancelled_at?: string | null
          compass_center_cardinal?: string | null
          compass_center_deg?: number | null
          compass_entrance_cardinal?: string | null
          compass_entrance_deg?: number | null
          compass_last_wall_cardinal?: string | null
          compass_last_wall_deg?: number | null
          created_at?: string
          delivered_at?: string | null
          expected_delivery_at?: string | null
          id?: string
          order_number?: string
          paid_at?: string | null
          product_id: string
          property_id: string
          status?: Database["public"]["Enums"]["order_status"]
          submitted_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_paise?: number | null
          cancelled_at?: string | null
          compass_center_cardinal?: string | null
          compass_center_deg?: number | null
          compass_entrance_cardinal?: string | null
          compass_entrance_deg?: number | null
          compass_last_wall_cardinal?: string | null
          compass_last_wall_deg?: number | null
          created_at?: string
          delivered_at?: string | null
          expected_delivery_at?: string | null
          id?: string
          order_number?: string
          paid_at?: string | null
          product_id?: string
          property_id?: string
          status?: Database["public"]["Enums"]["order_status"]
          submitted_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_events: {
        Row: {
          event_type: string
          id: number
          payload: Json
          payment_id: string | null
          provider: string
          provider_event_id: string
          received_at: string
        }
        Insert: {
          event_type: string
          id?: never
          payload: Json
          payment_id?: string | null
          provider: string
          provider_event_id: string
          received_at?: string
        }
        Update: {
          event_type?: string
          id?: never
          payload?: Json
          payment_id?: string | null
          provider?: string
          provider_event_id?: string
          received_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_events_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount_paise: number
          base_paise: number
          booking_id: string | null
          coupon_id: string | null
          created_at: string
          currency: string
          discount_paise: number
          failure_reason: string | null
          id: string
          method: string | null
          order_id: string | null
          paid_at: string | null
          provider: string
          provider_order_id: string | null
          provider_payment_id: string | null
          purpose: Database["public"]["Enums"]["payment_purpose"]
          raw: Json | null
          refund_required: boolean
          status: Database["public"]["Enums"]["payment_status"]
          tax_paise: number
          tax_rate_bp: number
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_paise: number
          base_paise: number
          booking_id?: string | null
          coupon_id?: string | null
          created_at?: string
          currency?: string
          discount_paise?: number
          failure_reason?: string | null
          id?: string
          method?: string | null
          order_id?: string | null
          paid_at?: string | null
          provider?: string
          provider_order_id?: string | null
          provider_payment_id?: string | null
          purpose: Database["public"]["Enums"]["payment_purpose"]
          raw?: Json | null
          refund_required?: boolean
          status?: Database["public"]["Enums"]["payment_status"]
          tax_paise?: number
          tax_rate_bp?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_paise?: number
          base_paise?: number
          booking_id?: string | null
          coupon_id?: string | null
          created_at?: string
          currency?: string
          discount_paise?: number
          failure_reason?: string | null
          id?: string
          method?: string | null
          order_id?: string | null
          paid_at?: string | null
          provider?: string
          provider_order_id?: string | null
          provider_payment_id?: string | null
          purpose?: Database["public"]["Enums"]["payment_purpose"]
          raw?: Json | null
          refund_required?: boolean
          status?: Database["public"]["Enums"]["payment_status"]
          tax_paise?: number
          tax_rate_bp?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          created_at: string
          description: string | null
          free_questions: number
          id: string
          is_active: boolean
          kind: string
          name: string
          price_paise: number
          property_type: Database["public"]["Enums"]["property_type"] | null
          sku: string
          sla_hours: number
          sort_order: number
          tax_rate_bp: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          free_questions?: number
          id?: string
          is_active?: boolean
          kind?: string
          name: string
          price_paise: number
          property_type?: Database["public"]["Enums"]["property_type"] | null
          sku: string
          sla_hours?: number
          sort_order?: number
          tax_rate_bp?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          free_questions?: number
          id?: string
          is_active?: boolean
          kind?: string
          name?: string
          price_paise?: number
          property_type?: Database["public"]["Enums"]["property_type"] | null
          sku?: string
          sla_hours?: number
          sort_order?: number
          tax_rate_bp?: number
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          client_id: number
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          phone: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          client_id?: number
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          client_id?: number
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      properties: {
        Row: {
          address_line: string | null
          city: string
          country: string
          created_at: string
          id: string
          latitude: number | null
          longitude: number | null
          name: string
          postal_code: string | null
          property_type: Database["public"]["Enums"]["property_type"]
          state: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          address_line?: string | null
          city: string
          country?: string
          created_at?: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          name: string
          postal_code?: string | null
          property_type: Database["public"]["Enums"]["property_type"]
          state?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          address_line?: string | null
          city?: string
          country?: string
          created_at?: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          name?: string
          postal_code?: string | null
          property_type?: Database["public"]["Enums"]["property_type"]
          state?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "properties_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      question_replies: {
        Row: {
          attachment_path: string | null
          author_id: string
          body: string
          created_at: string
          id: string
          question_id: string
        }
        Insert: {
          attachment_path?: string | null
          author_id?: string
          body: string
          created_at?: string
          id?: string
          question_id: string
        }
        Update: {
          attachment_path?: string | null
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_replies_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_replies_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      questions: {
        Row: {
          answered_at: string | null
          attachment_path: string | null
          body: string
          created_at: string
          id: string
          report_id: string
          status: Database["public"]["Enums"]["question_status"]
          user_id: string
        }
        Insert: {
          answered_at?: string | null
          attachment_path?: string | null
          body: string
          created_at?: string
          id?: string
          report_id: string
          status?: Database["public"]["Enums"]["question_status"]
          user_id?: string
        }
        Update: {
          answered_at?: string | null
          attachment_path?: string | null
          body?: string
          created_at?: string
          id?: string
          report_id?: string
          status?: Database["public"]["Enums"]["question_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "questions_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      refunds: {
        Row: {
          amount_paise: number
          created_at: string
          id: string
          payment_id: string
          processed_at: string | null
          provider_refund_id: string | null
          reason: string | null
          requested_by: string | null
          status: string
        }
        Insert: {
          amount_paise: number
          created_at?: string
          id?: string
          payment_id: string
          processed_at?: string | null
          provider_refund_id?: string | null
          reason?: string | null
          requested_by?: string | null
          status?: string
        }
        Update: {
          amount_paise?: number
          created_at?: string
          id?: string
          payment_id?: string
          processed_at?: string | null
          provider_refund_id?: string | null
          reason?: string | null
          requested_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "refunds_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refunds_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      report_versions: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          page_count: number | null
          pdf_path: string
          pdf_size_bytes: number | null
          report_id: string
          version: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          page_count?: number | null
          pdf_path: string
          pdf_size_bytes?: number | null
          report_id: string
          version: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          page_count?: number | null
          pdf_path?: string
          pdf_size_bytes?: number | null
          report_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "report_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_versions_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      report_workspaces: {
        Row: {
          floor_key: string
          geometry: Json
          order_id: string
          page: number
          review: Json | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          floor_key: string
          geometry?: Json
          order_id: string
          page?: number
          review?: Json | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          floor_key?: string
          geometry?: Json
          order_id?: string
          page?: number
          review?: Json | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "report_workspaces_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_workspaces_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          created_at: string
          created_by: string | null
          current_version: number
          delivered_at: string | null
          directions_summary: Json
          id: string
          order_id: string
          page_count: number | null
          pdf_path: string | null
          pdf_size_bytes: number | null
          remedies: Json
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          current_version?: number
          delivered_at?: string | null
          directions_summary?: Json
          id?: string
          order_id: string
          page_count?: number | null
          pdf_path?: string | null
          pdf_size_bytes?: number | null
          remedies?: Json
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          current_version?: number
          delivered_at?: string | null
          directions_summary?: Json
          id?: string
          order_id?: string
          page_count?: number | null
          pdf_path?: string | null
          pdf_size_bytes?: number | null
          remedies?: Json
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          granted_by: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          granted_by?: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _price_quote: {
        Args: {
          p_coupon: string
          p_purpose: Database["public"]["Enums"]["payment_purpose"]
          p_ref: string
          p_user: string
        }
        Returns: Record<string, unknown>
      }
      anonymise_user: { Args: { p_user: string }; Returns: string[] }
      assign_order: {
        Args: {
          p_order: string
          p_role: Database["public"]["Enums"]["app_role"]
          p_user: string
        }
        Returns: {
          assigned_at: string
          assigned_by: string | null
          id: string
          order_id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "order_assignments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      available_slots: {
        Args: { p_consultant: string; p_date: string }
        Returns: {
          slot_start: string
        }[]
      }
      cancel_booking: {
        Args: { p_booking: string }
        Returns: {
          cancel_reason: string | null
          cancelled_at: string | null
          completed_at: string | null
          confirmed_at: string | null
          consultant_id: string
          created_at: string
          ends_at: string
          fee_paise: number
          hold_expires_at: string | null
          id: string
          meet_url: string | null
          order_id: string | null
          starts_at: string
          status: Database["public"]["Enums"]["booking_status"]
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "bookings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      claim_notification_deliveries: {
        Args: {
          p_channel: Database["public"]["Enums"]["notification_channel"]
          p_limit?: number
        }
        Returns: {
          attempts: number
          body: string
          channel: Database["public"]["Enums"]["notification_channel"]
          delivery_id: number
          email: string
          kind: string
          link: string
          notification_id: string
          phone: string
          title: string
          user_id: string
        }[]
      }
      claim_order: {
        Args: { p_order: string }
        Returns: {
          assigned_at: string
          assigned_by: string | null
          id: string
          order_id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "order_assignments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      complete_notification_delivery: {
        Args: { p_error?: string; p_id: number; p_ok: boolean }
        Returns: undefined
      }
      complete_refund: {
        Args: { p_provider_refund_id?: string; p_refund: string }
        Returns: {
          amount_paise: number
          created_at: string
          id: string
          payment_id: string
          processed_at: string | null
          provider_refund_id: string | null
          reason: string | null
          requested_by: string | null
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "refunds"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_booking: {
        Args: { p_consultant: string; p_order?: string; p_starts_at: string }
        Returns: {
          cancel_reason: string | null
          cancelled_at: string | null
          completed_at: string | null
          confirmed_at: string | null
          consultant_id: string
          created_at: string
          ends_at: string
          fee_paise: number
          hold_expires_at: string | null
          id: string
          meet_url: string | null
          order_id: string | null
          starts_at: string
          status: Database["public"]["Enums"]["booking_status"]
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "bookings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_payment: {
        Args: {
          p_coupon?: string
          p_method?: string
          p_purpose: Database["public"]["Enums"]["payment_purpose"]
          p_ref: string
        }
        Returns: {
          amount_paise: number
          base_paise: number
          booking_id: string | null
          coupon_id: string | null
          created_at: string
          currency: string
          discount_paise: number
          failure_reason: string | null
          id: string
          method: string | null
          order_id: string | null
          paid_at: string | null
          provider: string
          provider_order_id: string | null
          provider_payment_id: string | null
          purpose: Database["public"]["Enums"]["payment_purpose"]
          raw: Json | null
          refund_required: boolean
          status: Database["public"]["Enums"]["payment_status"]
          tax_paise: number
          tax_rate_bp: number
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      default_report_product: {
        Args: { p_type: Database["public"]["Enums"]["property_type"] }
        Returns: string
      }
      deliver_generated_report: {
        Args: {
          p_analysis?: Json
          p_directions?: Json
          p_notes?: string
          p_order: string
          p_pages: number
          p_path: string
          p_remedies?: Json
          p_size: number
        }
        Returns: {
          created_at: string
          created_by: string | null
          current_version: number
          delivered_at: string | null
          directions_summary: Json
          id: string
          order_id: string
          page_count: number | null
          pdf_path: string | null
          pdf_size_bytes: number | null
          remedies: Json
          title: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "reports"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      finish_booking: {
        Args: {
          p_booking: string
          p_status: Database["public"]["Enums"]["booking_status"]
        }
        Returns: {
          cancel_reason: string | null
          cancelled_at: string | null
          completed_at: string | null
          confirmed_at: string | null
          consultant_id: string
          created_at: string
          ends_at: string
          fee_paise: number
          hold_expires_at: string | null
          id: string
          meet_url: string | null
          order_id: string | null
          starts_at: string
          status: Database["public"]["Enums"]["booking_status"]
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "bookings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      generator_tasks: {
        Args: never
        Returns: {
          address: string
          city: string
          client_name: string
          expected_delivery_at: string
          floor_count: number
          last_note: string
          latitude: number
          longitude: number
          mine: boolean
          order_id: string
          order_number: string
          paid_at: string
          property_name: string
          property_type: Database["public"]["Enums"]["property_type"]
          state: string
          status: Database["public"]["Enums"]["order_status"]
        }[]
      }
      has_role: {
        Args: { r: Database["public"]["Enums"]["app_role"] }
        Returns: boolean
      }
      is_admin: { Args: never; Returns: boolean }
      is_order_consultant: { Args: { p_order: string }; Returns: boolean }
      is_order_generator: { Args: { p_order: string }; Returns: boolean }
      issue_invoice: {
        Args: { p_payment: string }
        Returns: {
          buyer_name: string | null
          buyer_phone: string | null
          currency: string
          description: string
          id: string
          invoice_no: string
          issued_at: string
          payment_id: string
          tax_paise: number
          tax_rate_bp: number
          taxable_paise: number
          total_paise: number
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "invoices"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mark_payment_failed: {
        Args: { p_payment: string; p_reason?: string }
        Returns: {
          amount_paise: number
          base_paise: number
          booking_id: string | null
          coupon_id: string | null
          created_at: string
          currency: string
          discount_paise: number
          failure_reason: string | null
          id: string
          method: string | null
          order_id: string | null
          paid_at: string | null
          provider: string
          provider_order_id: string | null
          provider_payment_id: string | null
          purpose: Database["public"]["Enums"]["payment_purpose"]
          raw: Json | null
          refund_required: boolean
          status: Database["public"]["Enums"]["payment_status"]
          tax_paise: number
          tax_rate_bp: number
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mark_payment_paid: {
        Args: {
          p_method?: string
          p_payment: string
          p_provider_payment_id?: string
          p_raw?: Json
        }
        Returns: {
          amount_paise: number
          base_paise: number
          booking_id: string | null
          coupon_id: string | null
          created_at: string
          currency: string
          discount_paise: number
          failure_reason: string | null
          id: string
          method: string | null
          order_id: string | null
          paid_at: string | null
          provider: string
          provider_order_id: string | null
          provider_payment_id: string | null
          purpose: Database["public"]["Enums"]["payment_purpose"]
          raw: Json | null
          refund_required: boolean
          status: Database["public"]["Enums"]["payment_status"]
          tax_paise: number
          tax_rate_bp: number
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      notify_user: {
        Args: {
          p_body?: string
          p_channels?: Database["public"]["Enums"]["notification_channel"][]
          p_data?: Json
          p_kind: string
          p_link?: string
          p_title: string
          p_user: string
        }
        Returns: string
      }
      publish_report_version: {
        Args: {
          p_notes?: string
          p_order: string
          p_pages?: number
          p_path: string
          p_size?: number
        }
        Returns: {
          created_at: string
          created_by: string | null
          current_version: number
          delivered_at: string | null
          directions_summary: Json
          id: string
          order_id: string
          page_count: number | null
          pdf_path: string | null
          pdf_size_bytes: number | null
          remedies: Json
          title: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "reports"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      enquiry_release: { Args: { p_attempt_id: number }; Returns: undefined }
      enquiry_slot: {
        Args: { p_max_total?: number; p_visitor: string }
        Returns: { attempt_id: number | null; status: string }[]
      }
      quote_checkout: {
        Args: {
          p_coupon?: string
          p_purpose: Database["public"]["Enums"]["payment_purpose"]
          p_ref: string
        }
        Returns: {
          base_paise: number
          discount_paise: number
          tax_paise: number
          total_paise: number
        }[]
      }
      record_payment_event: {
        Args: {
          p_event_id: string
          p_payload: Json
          p_payment?: string
          p_provider: string
          p_type: string
        }
        Returns: boolean
      }
      release_expired_holds: { Args: never; Returns: number }
      request_refund: {
        Args: { p_amount: number; p_payment: string; p_reason?: string }
        Returns: {
          amount_paise: number
          created_at: string
          id: string
          payment_id: string
          processed_at: string | null
          provider_refund_id: string | null
          reason: string | null
          requested_by: string | null
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "refunds"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_compass_heading: {
        Args: {
          p_cardinal?: string | null
          p_deg?: number | null
          p_order: string
          p_slot: string
        }
        Returns: undefined
      }
      save_property_location: {
        Args: {
          p_latitude: number
          p_longitude: number
          p_order: string
        }
        Returns: undefined
      }
      set_property_location: {
        Args: {
          p_latitude: number
          p_longitude: number
          p_order: string
        }
        Returns: undefined
      }
      save_order_draft: {
        Args: {
          p_address?: string
          p_city: string
          p_name: string
          p_property_type: Database["public"]["Enums"]["property_type"]
          p_state?: string
        }
        Returns: {
          amount_paise: number | null
          cancelled_at: string | null
          created_at: string
          delivered_at: string | null
          expected_delivery_at: string | null
          id: string
          order_number: string
          paid_at: string | null
          product_id: string
          property_id: string
          status: Database["public"]["Enums"]["order_status"]
          submitted_at: string | null
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_report_workspace: {
        Args: {
          p_floor: string
          p_geometry: Json
          p_order: string
          p_page?: number
          p_review?: Json
        }
        Returns: string
      }
      setting_int: {
        Args: { p_default?: number; p_key: string }
        Returns: number
      }
      staff_set_order_status: {
        Args: {
          p_note?: string
          p_order: string
          p_status: Database["public"]["Enums"]["order_status"]
        }
        Returns: {
          amount_paise: number | null
          cancelled_at: string | null
          created_at: string
          delivered_at: string | null
          expected_delivery_at: string | null
          id: string
          order_number: string
          paid_at: string | null
          product_id: string
          property_id: string
          status: Database["public"]["Enums"]["order_status"]
          submitted_at: string | null
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_review: {
        Args: { p_booking: string; p_comment?: string; p_rating: number }
        Returns: {
          booking_id: string
          comment: string | null
          consultant_id: string
          created_at: string
          id: string
          rating: number
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "consultant_reviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      app_role: "customer" | "consultant" | "report_generator" | "admin"
      booking_status:
        | "pending_payment"
        | "confirmed"
        | "completed"
        | "cancelled"
        | "no_show"
      notification_channel: "in_app" | "sms" | "email" | "push" | "whatsapp"
      order_file_kind:
        | "floor_plan"
        | "compass_entrance"
        | "compass_center"
        | "compass_last_wall"
      order_status:
        | "draft"
        | "awaiting_payment"
        | "paid"
        | "data_verification"
        | "report_preparation"
        | "in_review"
        | "delivered"
        | "cancelled"
        | "refunded"
      payment_purpose: "report_order" | "consultation"
      payment_status: "created" | "paid" | "failed" | "refunded"
      property_type: "residential" | "commercial" | "industrial"
      question_status: "open" | "answered"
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
    Enums: {
      app_role: ["customer", "consultant", "report_generator", "admin"],
      booking_status: [
        "pending_payment",
        "confirmed",
        "completed",
        "cancelled",
        "no_show",
      ],
      notification_channel: ["in_app", "sms", "email", "push", "whatsapp"],
      order_file_kind: [
        "floor_plan",
        "compass_entrance",
        "compass_center",
        "compass_last_wall",
      ],
      order_status: [
        "draft",
        "awaiting_payment",
        "paid",
        "data_verification",
        "report_preparation",
        "in_review",
        "delivered",
        "cancelled",
        "refunded",
      ],
      payment_purpose: ["report_order", "consultation"],
      payment_status: ["created", "paid", "failed", "refunded"],
      property_type: ["residential", "commercial", "industrial"],
      question_status: ["open", "answered"],
    },
  },
} as const

