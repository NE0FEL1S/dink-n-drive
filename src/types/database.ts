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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      bookings: {
        Row: {
          block_note: string | null
          cancel_fee: number
          cancelled_at: string | null
          cancelled_by: Database["public"]["Enums"]["booking_actor"] | null
          contact_email: string | null
          contact_name: string | null
          contact_phone: string | null
          court_fee: number
          created_at: string
          end_at: string
          guest_token_hash: string | null
          hold_expires_at: string | null
          hourly_rate: number
          hours: number
          id: string
          kind: Database["public"]["Enums"]["booking_kind"]
          paddle_fee: number
          paddle_rented: boolean
          payment_method: string | null
          payment_proof_path: string | null
          payment_submitted_at: string | null
          ref_code: string
          reject_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          start_at: string
          status: Database["public"]["Enums"]["booking_status"]
          status_before_request:
            | Database["public"]["Enums"]["booking_status"]
            | null
          total: number
          updated_at: string
          user_id: string | null
        }
        Insert: {
          block_note?: string | null
          cancel_fee?: number
          cancelled_at?: string | null
          cancelled_by?: Database["public"]["Enums"]["booking_actor"] | null
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          court_fee?: number
          created_at?: string
          end_at: string
          guest_token_hash?: string | null
          hold_expires_at?: string | null
          hourly_rate?: number
          hours: number
          id?: string
          kind?: Database["public"]["Enums"]["booking_kind"]
          paddle_fee?: number
          paddle_rented?: boolean
          payment_method?: string | null
          payment_proof_path?: string | null
          payment_submitted_at?: string | null
          ref_code: string
          reject_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_at: string
          status?: Database["public"]["Enums"]["booking_status"]
          status_before_request?:
            | Database["public"]["Enums"]["booking_status"]
            | null
          total?: number
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          block_note?: string | null
          cancel_fee?: number
          cancelled_at?: string | null
          cancelled_by?: Database["public"]["Enums"]["booking_actor"] | null
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          court_fee?: number
          created_at?: string
          end_at?: string
          guest_token_hash?: string | null
          hold_expires_at?: string | null
          hourly_rate?: number
          hours?: number
          id?: string
          kind?: Database["public"]["Enums"]["booking_kind"]
          paddle_fee?: number
          paddle_rented?: boolean
          payment_method?: string | null
          payment_proof_path?: string | null
          payment_submitted_at?: string | null
          ref_code?: string
          reject_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_at?: string
          status?: Database["public"]["Enums"]["booking_status"]
          status_before_request?:
            | Database["public"]["Enums"]["booking_status"]
            | null
          total?: number
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bookings_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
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
      comments: {
        Row: {
          body: string
          created_at: string
          deleted_at: string | null
          feedback_id: string | null
          id: string
          post_id: string | null
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          deleted_at?: string | null
          feedback_id?: string | null
          id?: string
          post_id?: string | null
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          deleted_at?: string | null
          feedback_id?: string | null
          id?: string
          post_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_feedback_id_fkey"
            columns: ["feedback_id"]
            isOneToOne: false
            referencedRelation: "feedback"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          is_anonymous: boolean
          message: string
          owner_reply: string | null
          replied_at: string | null
          status: Database["public"]["Enums"]["feedback_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_anonymous?: boolean
          message: string
          owner_reply?: string | null
          replied_at?: string | null
          status?: Database["public"]["Enums"]["feedback_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_anonymous?: boolean
          message?: string
          owner_reply?: string | null
          replied_at?: string | null
          status?: Database["public"]["Enums"]["feedback_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_photos: {
        Row: {
          created_at: string
          feedback_id: string
          id: string
          path: string
          position: number
        }
        Insert: {
          created_at?: string
          feedback_id: string
          id?: string
          path: string
          position: number
        }
        Update: {
          created_at?: string
          feedback_id?: string
          id?: string
          path?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "feedback_photos_feedback_id_fkey"
            columns: ["feedback_id"]
            isOneToOne: false
            referencedRelation: "feedback"
            referencedColumns: ["id"]
          },
        ]
      }
      open_play_registrations: {
        Row: {
          cancelled_at: string | null
          cancelled_by: Database["public"]["Enums"]["booking_actor"] | null
          contact_email: string | null
          contact_phone: string
          created_at: string
          fee: number
          hold_expires_at: string | null
          id: string
          open_play_id: string
          payment_method: string | null
          payment_proof_path: string | null
          payment_submitted_at: string | null
          player_name: string
          ref_code: string
          reject_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["registration_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          cancelled_at?: string | null
          cancelled_by?: Database["public"]["Enums"]["booking_actor"] | null
          contact_email?: string | null
          contact_phone: string
          created_at?: string
          fee: number
          hold_expires_at?: string | null
          id?: string
          open_play_id: string
          payment_method?: string | null
          payment_proof_path?: string | null
          payment_submitted_at?: string | null
          player_name: string
          ref_code: string
          reject_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["registration_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          cancelled_at?: string | null
          cancelled_by?: Database["public"]["Enums"]["booking_actor"] | null
          contact_email?: string | null
          contact_phone?: string
          created_at?: string
          fee?: number
          hold_expires_at?: string | null
          id?: string
          open_play_id?: string
          payment_method?: string | null
          payment_proof_path?: string | null
          payment_submitted_at?: string | null
          player_name?: string
          ref_code?: string
          reject_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["registration_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "open_play_registrations_open_play_id_fkey"
            columns: ["open_play_id"]
            isOneToOne: false
            referencedRelation: "open_plays"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "open_play_registrations_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "open_play_registrations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      open_plays: {
        Row: {
          block_id: string | null
          cancelled_at: string | null
          created_at: string
          created_by: string | null
          end_at: string
          fee: number
          hours: number
          id: string
          level: Database["public"]["Enums"]["open_play_level"]
          max_players: number | null
          note: string | null
          start_at: string
          status: Database["public"]["Enums"]["open_play_status"]
          updated_at: string
        }
        Insert: {
          block_id?: string | null
          cancelled_at?: string | null
          created_at?: string
          created_by?: string | null
          end_at: string
          fee: number
          hours: number
          id?: string
          level?: Database["public"]["Enums"]["open_play_level"]
          max_players?: number | null
          note?: string | null
          start_at: string
          status?: Database["public"]["Enums"]["open_play_status"]
          updated_at?: string
        }
        Update: {
          block_id?: string | null
          cancelled_at?: string | null
          created_at?: string
          created_by?: string | null
          end_at?: string
          fee?: number
          hours?: number
          id?: string
          level?: Database["public"]["Enums"]["open_play_level"]
          max_players?: number | null
          note?: string | null
          start_at?: string
          status?: Database["public"]["Enums"]["open_play_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "open_plays_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "open_plays_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_photos: {
        Row: {
          created_at: string
          id: string
          path: string
          position: number
          post_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          path: string
          position: number
          post_id: string
        }
        Update: {
          created_at?: string
          id?: string
          path?: string
          position?: number
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_photos_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          caption: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          user_id: string
        }
        Insert: {
          caption?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          user_id: string
        }
        Update: {
          caption?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          phone: string | null
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Relationships: []
      }
      reactions: {
        Row: {
          created_at: string
          feedback_id: string | null
          id: string
          post_id: string | null
          type: Database["public"]["Enums"]["reaction_type"]
          user_id: string
        }
        Insert: {
          created_at?: string
          feedback_id?: string | null
          id?: string
          post_id?: string | null
          type: Database["public"]["Enums"]["reaction_type"]
          user_id: string
        }
        Update: {
          created_at?: string
          feedback_id?: string | null
          id?: string
          post_id?: string | null
          type?: Database["public"]["Enums"]["reaction_type"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reactions_feedback_id_fkey"
            columns: ["feedback_id"]
            isOneToOne: false
            referencedRelation: "feedback"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reactions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      refunds: {
        Row: {
          booking_id: string | null
          cancel_fee: number
          completed_at: string | null
          completed_by: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decline_reason: string | null
          gcash_name: string | null
          gcash_number: string | null
          id: string
          refund_amount: number
          refund_proof_path: string | null
          registration_id: string | null
          requested_at: string
          status: Database["public"]["Enums"]["refund_status"]
          updated_at: string
        }
        Insert: {
          booking_id?: string | null
          cancel_fee: number
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decline_reason?: string | null
          gcash_name?: string | null
          gcash_number?: string | null
          id?: string
          refund_amount: number
          refund_proof_path?: string | null
          registration_id?: string | null
          requested_at?: string
          status?: Database["public"]["Enums"]["refund_status"]
          updated_at?: string
        }
        Update: {
          booking_id?: string | null
          cancel_fee?: number
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decline_reason?: string | null
          gcash_name?: string | null
          gcash_number?: string | null
          id?: string
          refund_amount?: number
          refund_proof_path?: string | null
          registration_id?: string | null
          requested_at?: string
          status?: Database["public"]["Enums"]["refund_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "refunds_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refunds_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refunds_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refunds_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "open_play_registrations"
            referencedColumns: ["id"]
          },
        ]
      }
      settings: {
        Row: {
          cancel_cutoff_hours: number
          cancel_fee: number
          close_hour: number
          court_name: string
          gcash_qr_path: string | null
          gotyme_qr_path: string | null
          hold_minutes: number
          hourly_rate: number
          id: boolean
          max_advance_days: number
          max_unpaid_bookings: number
          open_hour: number
          open_play_fee: number
          paddle_count: number
          paddle_fee: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          cancel_cutoff_hours?: number
          cancel_fee?: number
          close_hour?: number
          court_name?: string
          gcash_qr_path?: string | null
          gotyme_qr_path?: string | null
          hold_minutes?: number
          hourly_rate?: number
          id?: boolean
          max_advance_days?: number
          max_unpaid_bookings?: number
          open_hour?: number
          open_play_fee?: number
          paddle_count?: number
          paddle_fee?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          cancel_cutoff_hours?: number
          cancel_fee?: number
          close_hour?: number
          court_name?: string
          gcash_qr_path?: string | null
          gotyme_qr_path?: string | null
          hold_minutes?: number
          hourly_rate?: number
          id?: boolean
          max_advance_days?: number
          max_unpaid_bookings?: number
          open_hour?: number
          open_play_fee?: number
          paddle_count?: number
          paddle_fee?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "settings_updated_by_fkey"
            columns: ["updated_by"]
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
      admin_approve_cancellation: {
        Args: { p_refund_id: string }
        Returns: Database["public"]["Enums"]["refund_status"]
      }
      admin_approve_payment: {
        Args: { p_booking_id: string }
        Returns: Database["public"]["Enums"]["booking_status"]
      }
      admin_approve_registration: {
        Args: { p_registration_id: string }
        Returns: Database["public"]["Enums"]["registration_status"]
      }
      admin_cancel_booking: {
        Args: {
          p_booking_id: string
          p_gcash_name?: string
          p_gcash_number?: string
        }
        Returns: {
          refund_amount: number
          refund_id: string
        }[]
      }
      admin_cancel_open_play: {
        Args: { p_open_play_id: string }
        Returns: number
      }
      admin_complete_refund: {
        Args: { p_proof_path: string; p_refund_id: string }
        Returns: Database["public"]["Enums"]["refund_status"]
      }
      admin_create_block: {
        Args: { p_hours: number; p_note?: string; p_start_at: string }
        Returns: {
          booking_id: string
          ref_code: string
        }[]
      }
      admin_create_open_play: {
        Args: {
          p_fee?: number
          p_hours: number
          p_level?: Database["public"]["Enums"]["open_play_level"]
          p_max_players?: number
          p_note?: string
          p_start_at: string
        }
        Returns: string
      }
      admin_customers: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_search?: string
          p_sort?: string
        }
        Returns: {
          accounts: Json
          bookings: number
          email: string
          first_seen: string
          guest_bookings: number
          hours: number
          last_visit: string
          name: string
          next_visit: string
          open_plays: number
          phone: string
          total_count: number
          total_spent: number
        }[]
      }
      admin_daily_earnings: {
        Args: { p_from: string; p_to: string }
        Returns: {
          bookings: number
          cancel_fees: number
          court_revenue: number
          day: string
          earnings: number
          hours: number
          open_play_fees: number
          paddle_revenue: number
        }[]
      }
      admin_decline_cancellation: {
        Args: { p_reason: string; p_refund_id: string }
        Returns: Database["public"]["Enums"]["booking_status"]
      }
      admin_password_reset_target: {
        Args: { p_phone: string; p_user_id: string }
        Returns: string
      }
      admin_reject_payment: {
        Args: { p_booking_id: string; p_reason: string }
        Returns: Database["public"]["Enums"]["booking_status"]
      }
      admin_reject_registration: {
        Args: { p_reason: string; p_registration_id: string }
        Returns: Database["public"]["Enums"]["registration_status"]
      }
      admin_remove_block: { Args: { p_booking_id: string }; Returns: undefined }
      admin_reply_feedback: {
        Args: { p_feedback_id: string; p_reply: string }
        Returns: string
      }
      admin_set_feedback_status: {
        Args: {
          p_feedback_id: string
          p_status: Database["public"]["Enums"]["feedback_status"]
        }
        Returns: undefined
      }
      admin_summary: {
        Args: { p_from: string; p_to: string }
        Returns: {
          bookings: number
          cancel_fees: number
          court_revenue: number
          hours: number
          open_play_fees: number
          open_play_players: number
          paddle_revenue: number
          pending_review: number
          pending_review_amount: number
          refunds: number
          total_earnings: number
        }[]
      }
      admin_update_open_play: {
        Args: {
          p_fee: number
          p_hours?: number
          p_level: Database["public"]["Enums"]["open_play_level"]
          p_max_players: number
          p_note: string
          p_open_play_id: string
          p_start_at?: string
        }
        Returns: undefined
      }
      cancel_registration: {
        Args: { p_registration_id: string }
        Returns: Database["public"]["Enums"]["registration_status"]
      }
      cancel_unpaid_booking: {
        Args: { p_booking_id: string; p_guest_token?: string }
        Returns: Database["public"]["Enums"]["booking_status"]
      }
      check_payment_upload: {
        Args: { p_booking_id: string; p_guest_token?: string }
        Returns: boolean
      }
      check_registration_upload: {
        Args: { p_registration_id: string }
        Returns: boolean
      }
      claim_guest_bookings: { Args: { p_guest_token: string }; Returns: number }
      comment_on_feedback: {
        Args: { p_body: string; p_feedback_id: string }
        Returns: {
          created_at: string
          id: string
        }[]
      }
      comment_on_post: {
        Args: { p_body: string; p_post_id: string }
        Returns: {
          created_at: string
          id: string
        }[]
      }
      community_feed: {
        Args: { p_before?: string; p_before_id?: string; p_limit?: number }
        Returns: {
          author_name: string
          caption: string
          comment_count: number
          created_at: string
          edited_at: string
          haha_count: number
          id: string
          is_mine: boolean
          like_count: number
          my_reaction: Database["public"]["Enums"]["reaction_type"]
          photo_paths: string[]
        }[]
      }
      create_booking: {
        Args: {
          p_email?: string
          p_guest_token?: string
          p_hours: number
          p_name?: string
          p_paddles?: boolean
          p_phone?: string
          p_start_at: string
        }
        Returns: {
          booking_id: string
          hold_expires_at: string
          ref_code: string
          total: number
        }[]
      }
      create_feedback: {
        Args: {
          p_feedback_id: string
          p_is_anonymous: boolean
          p_message: string
          p_photo_paths: string[]
        }
        Returns: string
      }
      create_post: {
        Args: { p_caption: string; p_photo_paths: string[]; p_post_id: string }
        Returns: string
      }
      delete_comment: { Args: { p_comment_id: string }; Returns: undefined }
      delete_feedback: { Args: { p_feedback_id: string }; Returns: string[] }
      delete_post: { Args: { p_post_id: string }; Returns: string[] }
      edit_post_caption: {
        Args: { p_caption: string; p_post_id: string }
        Returns: string
      }
      feedback_comments: {
        Args: { p_feedback_id: string }
        Returns: {
          author_name: string
          body: string
          created_at: string
          id: string
          is_mine: boolean
        }[]
      }
      feedback_feed: {
        Args: {
          p_before?: string
          p_before_id?: string
          p_limit?: number
          p_status?: Database["public"]["Enums"]["feedback_status"]
        }
        Returns: {
          author_name: string
          comment_count: number
          created_at: string
          haha_count: number
          id: string
          is_anonymous: boolean
          is_mine: boolean
          like_count: number
          message: string
          my_reaction: Database["public"]["Enums"]["reaction_type"]
          owner_reply: string
          photo_paths: string[]
          replied_at: string
          status: Database["public"]["Enums"]["feedback_status"]
        }[]
      }
      get_availability: {
        Args: { p_day: string }
        Returns: {
          end_at: string
          start_at: string
        }[]
      }
      my_bookings: {
        Args: { p_guest_token?: string }
        Returns: {
          cancel_fee: number
          cancelled_at: string
          cancelled_by: Database["public"]["Enums"]["booking_actor"]
          contact_email: string
          contact_name: string
          contact_phone: string
          court_fee: number
          created_at: string
          end_at: string
          has_payment_proof: boolean
          has_refund_proof: boolean
          hold_expires_at: string
          hourly_rate: number
          hours: number
          id: string
          is_guest: boolean
          paddle_fee: number
          paddle_rented: boolean
          payment_submitted_at: string
          ref_code: string
          refund_amount: number
          refund_cancel_fee: number
          refund_completed_at: string
          refund_decided_at: string
          refund_decline_reason: string
          refund_gcash_name: string
          refund_gcash_number: string
          refund_requested_at: string
          refund_status: Database["public"]["Enums"]["refund_status"]
          reject_reason: string
          start_at: string
          status: Database["public"]["Enums"]["booking_status"]
          total: number
        }[]
      }
      my_open_play_registrations: {
        Args: never
        Returns: {
          created_at: string
          end_at: string
          fee: number
          has_refund_proof: boolean
          hold_expires_at: string
          hours: number
          id: string
          level: Database["public"]["Enums"]["open_play_level"]
          open_play_id: string
          ref_code: string
          refund_amount: number
          refund_status: Database["public"]["Enums"]["refund_status"]
          reject_reason: string
          session_status: Database["public"]["Enums"]["open_play_status"]
          start_at: string
          status: Database["public"]["Enums"]["registration_status"]
        }[]
      }
      my_refund_proof: {
        Args: { p_booking_id: string; p_guest_token?: string }
        Returns: string
      }
      open_play_feed: {
        Args: { p_open_play_id?: string }
        Returns: {
          confirmed: number
          end_at: string
          fee: number
          hours: number
          id: string
          is_open: boolean
          level: Database["public"]["Enums"]["open_play_level"]
          max_players: number
          my_hold_expires: string
          my_registration: string
          my_status: Database["public"]["Enums"]["registration_status"]
          note: string
          start_at: string
          status: Database["public"]["Enums"]["open_play_status"]
          taken: number
        }[]
      }
      open_play_players: {
        Args: { p_open_play_id: string }
        Returns: {
          is_me: boolean
          player: string
        }[]
      }
      post_comments: {
        Args: { p_post_id: string }
        Returns: {
          author_name: string
          body: string
          created_at: string
          id: string
          is_mine: boolean
        }[]
      }
      register_open_play: {
        Args: { p_open_play_id: string }
        Returns: {
          fee: number
          hold_expires_at: string
          ref_code: string
          registration_id: string
        }[]
      }
      request_cancellation: {
        Args: {
          p_booking_id: string
          p_gcash_name: string
          p_gcash_number: string
          p_guest_token?: string
        }
        Returns: {
          refund_amount: number
          refund_id: string
        }[]
      }
      set_feedback_reaction: {
        Args: {
          p_feedback_id: string
          p_type: Database["public"]["Enums"]["reaction_type"]
        }
        Returns: {
          haha_count: number
          like_count: number
          my_reaction: Database["public"]["Enums"]["reaction_type"]
        }[]
      }
      set_post_reaction: {
        Args: {
          p_post_id: string
          p_type: Database["public"]["Enums"]["reaction_type"]
        }
        Returns: {
          haha_count: number
          like_count: number
          my_reaction: Database["public"]["Enums"]["reaction_type"]
        }[]
      }
      submit_payment_proof: {
        Args: { p_booking_id: string; p_guest_token?: string; p_method?: string; p_path: string }
        Returns: Database["public"]["Enums"]["booking_status"]
      }
      submit_registration_proof: {
        Args: { p_method?: string; p_path: string; p_registration_id: string }
        Returns: Database["public"]["Enums"]["registration_status"]
      }
    }
    Enums: {
      booking_actor: "customer" | "owner"
      booking_kind: "customer" | "block"
      booking_status:
        | "pending_payment"
        | "pending_review"
        | "confirmed"
        | "rejected"
        | "expired"
        | "cancelled"
        | "cancel_requested"
        | "blocked"
      feedback_status: "open" | "in_progress" | "resolved"
      open_play_level: "all" | "beginner" | "intermediate" | "advanced"
      open_play_status: "scheduled" | "cancelled"
      reaction_type: "like" | "haha"
      refund_status: "requested" | "approved" | "declined" | "completed"
      registration_status:
        | "pending_payment"
        | "pending_review"
        | "confirmed"
        | "rejected"
        | "expired"
        | "cancelled"
      user_role: "customer" | "owner"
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
      booking_actor: ["customer", "owner"],
      booking_kind: ["customer", "block"],
      booking_status: [
        "pending_payment",
        "pending_review",
        "confirmed",
        "rejected",
        "expired",
        "cancelled",
        "cancel_requested",
        "blocked",
      ],
      feedback_status: ["open", "in_progress", "resolved"],
      open_play_level: ["all", "beginner", "intermediate", "advanced"],
      open_play_status: ["scheduled", "cancelled"],
      reaction_type: ["like", "haha"],
      refund_status: ["requested", "approved", "declined", "completed"],
      registration_status: [
        "pending_payment",
        "pending_review",
        "confirmed",
        "rejected",
        "expired",
        "cancelled",
      ],
      user_role: ["customer", "owner"],
    },
  },
} as const
