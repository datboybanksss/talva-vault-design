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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admin_audit_log: {
        Row: {
          action: string
          actor_email: string | null
          actor_id: string | null
          created_at: string
          detail: Json | null
          id: string
          target_id: string | null
          target_label: string | null
          target_type: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          detail?: Json | null
          id?: string
          target_id?: string | null
          target_label?: string | null
          target_type?: string | null
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          detail?: Json | null
          id?: string
          target_id?: string | null
          target_label?: string | null
          target_type?: string | null
        }
        Relationships: []
      }
      admin_invitations: {
        Row: {
          accepted_at: string | null
          accepted_user_id: string | null
          created_at: string
          email: string
          email_sent_at: string | null
          expires_at: string
          id: string
          invited_by: string | null
          invited_by_email: string | null
          permission_level: Database["public"]["Enums"]["admin_permission_level"]
          revoked_at: string | null
          revoked_by: string | null
          status: string
          token: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_user_id?: string | null
          created_at?: string
          email: string
          email_sent_at?: string | null
          expires_at?: string
          id?: string
          invited_by?: string | null
          invited_by_email?: string | null
          permission_level?: Database["public"]["Enums"]["admin_permission_level"]
          revoked_at?: string | null
          revoked_by?: string | null
          status?: string
          token?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_user_id?: string | null
          created_at?: string
          email?: string
          email_sent_at?: string | null
          expires_at?: string
          id?: string
          invited_by?: string | null
          invited_by_email?: string | null
          permission_level?: Database["public"]["Enums"]["admin_permission_level"]
          revoked_at?: string | null
          revoked_by?: string | null
          status?: string
          token?: string
        }
        Relationships: []
      }
      admin_notification_dismissals: {
        Row: {
          dismissed_at: string
          kind: string
          snapshot: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          dismissed_at?: string
          kind: string
          snapshot: number
          user_id: string
        }
        Update: {
          dismissed_at?: string
          kind?: string
          snapshot?: number
          user_id?: string
        }
        Relationships: []
      }
      admin_notifications: {
        Row: {
          created_at: string
          detail: string | null
          dismissed_at: string | null
          dismissed_by: string | null
          id: string
          kind: Database["public"]["Enums"]["notif_kind"]
          target_id: string | null
          target_type: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string | null
          dismissed_at?: string | null
          dismissed_by?: string | null
          id?: string
          kind: Database["public"]["Enums"]["notif_kind"]
          target_id?: string | null
          target_type?: string | null
          title: string
        }
        Update: {
          created_at?: string
          detail?: string | null
          dismissed_at?: string | null
          dismissed_by?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["notif_kind"]
          target_id?: string | null
          target_type?: string | null
          title?: string
        }
        Relationships: []
      }
      agencies: {
        Row: {
          accent_color: string
          bank_account_holder: string | null
          bank_account_number: string | null
          bank_branch_code: string | null
          bank_name: string | null
          billing_address: string | null
          billing_from_email: string | null
          billing_from_last_sent_at: string | null
          billing_from_name: string | null
          billing_from_token: string | null
          billing_from_token_expires_at: string | null
          billing_from_verified_at: string | null
          business_type: string | null
          contact_email: string | null
          contact_person: string | null
          country: string | null
          created_at: string
          created_by: string | null
          default_invoice_payment_days: number
          default_quote_acceptance_days: number
          default_quote_reminder_days: number
          default_vat_rate_bp: number
          expiry_notice_days: number
          id: string
          invoice_overdue_grace_days: number
          is_test: boolean
          is_vat_registered: boolean
          logo_path: string | null
          main_contact_email: string | null
          main_contact_first_name: string | null
          main_contact_last_name: string | null
          main_contact_phone: string | null
          name: string
          notes: string | null
          pause_note: string | null
          pause_reason: string | null
          paused_at: string | null
          paused_banned_user_ids: string[]
          paused_by: string | null
          payment_instructions: string | null
          phone: string | null
          status: Database["public"]["Enums"]["agency_status"]
          suspended_at: string | null
          suspended_by: string | null
          suspension_note: string | null
          suspension_reason: string | null
          updated_at: string
          vat_number: string | null
        }
        ComputedFields: never
        Insert: {
          accent_color?: string
          bank_account_holder?: string | null
          bank_account_number?: string | null
          bank_branch_code?: string | null
          bank_name?: string | null
          billing_address?: string | null
          billing_from_email?: string | null
          billing_from_last_sent_at?: string | null
          billing_from_name?: string | null
          billing_from_token?: string | null
          billing_from_token_expires_at?: string | null
          billing_from_verified_at?: string | null
          business_type?: string | null
          contact_email?: string | null
          contact_person?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          default_invoice_payment_days?: number
          default_quote_acceptance_days?: number
          default_quote_reminder_days?: number
          default_vat_rate_bp?: number
          expiry_notice_days?: number
          id?: string
          invoice_overdue_grace_days?: number
          is_test?: boolean
          is_vat_registered?: boolean
          logo_path?: string | null
          main_contact_email?: string | null
          main_contact_first_name?: string | null
          main_contact_last_name?: string | null
          main_contact_phone?: string | null
          name: string
          notes?: string | null
          pause_note?: string | null
          pause_reason?: string | null
          paused_at?: string | null
          paused_banned_user_ids?: string[]
          paused_by?: string | null
          payment_instructions?: string | null
          phone?: string | null
          status?: Database["public"]["Enums"]["agency_status"]
          suspended_at?: string | null
          suspended_by?: string | null
          suspension_note?: string | null
          suspension_reason?: string | null
          updated_at?: string
          vat_number?: string | null
        }
        Update: {
          accent_color?: string
          bank_account_holder?: string | null
          bank_account_number?: string | null
          bank_branch_code?: string | null
          bank_name?: string | null
          billing_address?: string | null
          billing_from_email?: string | null
          billing_from_last_sent_at?: string | null
          billing_from_name?: string | null
          billing_from_token?: string | null
          billing_from_token_expires_at?: string | null
          billing_from_verified_at?: string | null
          business_type?: string | null
          contact_email?: string | null
          contact_person?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          default_invoice_payment_days?: number
          default_quote_acceptance_days?: number
          default_quote_reminder_days?: number
          default_vat_rate_bp?: number
          expiry_notice_days?: number
          id?: string
          invoice_overdue_grace_days?: number
          is_test?: boolean
          is_vat_registered?: boolean
          logo_path?: string | null
          main_contact_email?: string | null
          main_contact_first_name?: string | null
          main_contact_last_name?: string | null
          main_contact_phone?: string | null
          name?: string
          notes?: string | null
          pause_note?: string | null
          pause_reason?: string | null
          paused_at?: string | null
          paused_banned_user_ids?: string[]
          paused_by?: string | null
          payment_instructions?: string | null
          phone?: string | null
          status?: Database["public"]["Enums"]["agency_status"]
          suspended_at?: string | null
          suspended_by?: string | null
          suspension_note?: string | null
          suspension_reason?: string | null
          updated_at?: string
          vat_number?: string | null
        }
        Relationships: []
      }
      agency_audit_log: {
        Row: {
          action: string
          actor_email: string | null
          actor_id: string | null
          agency_id: string
          created_at: string
          detail: NonNullable<Json>
          id: string
          ip_address: string | null
          target_id: string | null
          target_label: string | null
          target_type: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_email?: string | null
          actor_id?: string | null
          agency_id: string
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          ip_address?: string | null
          target_id?: string | null
          target_label?: string | null
          target_type?: string | null
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_id?: string | null
          agency_id?: string
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          ip_address?: string | null
          target_id?: string | null
          target_label?: string | null
          target_type?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agency_audit_log_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_billing_counters: {
        Row: {
          agency_id: string
          kind: string
          next_value: number
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          agency_id: string
          kind: string
          next_value?: number
          updated_at?: string
          year: number
        }
        Update: {
          agency_id?: string
          kind?: string
          next_value?: number
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "agency_billing_counters_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_billing_doc_lines: {
        Row: {
          created_at: string
          description: string
          doc_id: string
          id: string
          quantity: number
          sort_order: number
          unit_price_cents: number
          updated_at: string
          vat_rate_bp: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          doc_id: string
          id?: string
          quantity?: number
          sort_order?: number
          unit_price_cents?: number
          updated_at?: string
          vat_rate_bp?: number
        }
        Update: {
          created_at?: string
          description?: string
          doc_id?: string
          id?: string
          quantity?: number
          sort_order?: number
          unit_price_cents?: number
          updated_at?: string
          vat_rate_bp?: number
        }
        Relationships: [
          {
            foreignKeyName: "agency_billing_doc_lines_doc_id_fkey"
            columns: ["doc_id"]
            isOneToOne: false
            referencedRelation: "agency_billing_docs"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_billing_docs: {
        Row: {
          acceptance_window_days: number | null
          accepted_at: string | null
          agency_id: string
          allow_partial_payment: boolean
          client_id: string | null
          client_name: string | null
          client_snapshot: Json | null
          client_snapshot_at: string | null
          contract_document_id: string | null
          converted_from_quote_id: string | null
          created_at: string
          currency: string
          description: string | null
          due_date: string | null
          id: string
          is_vat_invoice: boolean
          issued_at: string
          kind: Database["public"]["Enums"]["doc_kind"]
          last_sent_to: string[] | null
          notes: string | null
          number: string
          paid_at: string | null
          payment_terms_days: number | null
          recipient_address: string | null
          recipient_contact_person: string | null
          recipient_email: string | null
          recipient_emails: string[]
          recipient_vat_number: string | null
          sent_at: string | null
          shared_with_talent: boolean
          status: Database["public"]["Enums"]["doc_status"]
          subtotal_cents: number
          talent_link_id: string | null
          talent_name: string | null
          total_cents: number
          updated_at: string
          vat_cents: number
          vat_rate_bp: number
        }
        ComputedFields: never
        Insert: {
          acceptance_window_days?: number | null
          accepted_at?: string | null
          agency_id: string
          allow_partial_payment?: boolean
          client_id?: string | null
          client_name?: string | null
          client_snapshot?: Json | null
          client_snapshot_at?: string | null
          contract_document_id?: string | null
          converted_from_quote_id?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          due_date?: string | null
          id?: string
          is_vat_invoice?: boolean
          issued_at?: string
          kind: Database["public"]["Enums"]["doc_kind"]
          last_sent_to?: string[] | null
          notes?: string | null
          number: string
          paid_at?: string | null
          payment_terms_days?: number | null
          recipient_address?: string | null
          recipient_contact_person?: string | null
          recipient_email?: string | null
          recipient_emails?: string[]
          recipient_vat_number?: string | null
          sent_at?: string | null
          shared_with_talent?: boolean
          status?: Database["public"]["Enums"]["doc_status"]
          subtotal_cents?: number
          talent_link_id?: string | null
          talent_name?: string | null
          total_cents?: number
          updated_at?: string
          vat_cents?: number
          vat_rate_bp?: number
        }
        Update: {
          acceptance_window_days?: number | null
          accepted_at?: string | null
          agency_id?: string
          allow_partial_payment?: boolean
          client_id?: string | null
          client_name?: string | null
          client_snapshot?: Json | null
          client_snapshot_at?: string | null
          contract_document_id?: string | null
          converted_from_quote_id?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          due_date?: string | null
          id?: string
          is_vat_invoice?: boolean
          issued_at?: string
          kind?: Database["public"]["Enums"]["doc_kind"]
          last_sent_to?: string[] | null
          notes?: string | null
          number?: string
          paid_at?: string | null
          payment_terms_days?: number | null
          recipient_address?: string | null
          recipient_contact_person?: string | null
          recipient_email?: string | null
          recipient_emails?: string[]
          recipient_vat_number?: string | null
          sent_at?: string | null
          shared_with_talent?: boolean
          status?: Database["public"]["Enums"]["doc_status"]
          subtotal_cents?: number
          talent_link_id?: string | null
          talent_name?: string | null
          total_cents?: number
          updated_at?: string
          vat_cents?: number
          vat_rate_bp?: number
        }
        Relationships: [
          {
            foreignKeyName: "agency_billing_docs_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_billing_docs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "agency_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_billing_docs_contract_document_id_fkey"
            columns: ["contract_document_id"]
            isOneToOne: false
            referencedRelation: "talent_shared_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_billing_docs_converted_from_quote_id_fkey"
            columns: ["converted_from_quote_id"]
            isOneToOne: false
            referencedRelation: "agency_billing_docs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_billing_docs_talent_link_id_fkey"
            columns: ["talent_link_id"]
            isOneToOne: false
            referencedRelation: "agency_talent_links"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_clients: {
        Row: {
          address: string | null
          address_suburb: string | null
          agency_id: string
          archived_at: string | null
          city: string | null
          client_type: string | null
          company_registration_number: string | null
          contact_person: string | null
          contact_title: string | null
          country: string | null
          created_at: string
          created_by: string | null
          emails: string[]
          id: string
          name: string
          notes: string | null
          payment_terms_days: number | null
          phone: string | null
          postal_code: string | null
          province: string | null
          relationship_manager_user_id: string | null
          trading_name: string | null
          updated_at: string
          vat_number: string | null
          billing_client_address: string | null
        }
        ComputedFields: "billing_client_address"
        Insert: {
          address?: string | null
          address_suburb?: string | null
          agency_id: string
          archived_at?: string | null
          city?: string | null
          client_type?: string | null
          company_registration_number?: string | null
          contact_person?: string | null
          contact_title?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          emails?: string[]
          id?: string
          name: string
          notes?: string | null
          payment_terms_days?: number | null
          phone?: string | null
          postal_code?: string | null
          province?: string | null
          relationship_manager_user_id?: string | null
          trading_name?: string | null
          updated_at?: string
          vat_number?: string | null
        }
        Update: {
          address?: string | null
          address_suburb?: string | null
          agency_id?: string
          archived_at?: string | null
          city?: string | null
          client_type?: string | null
          company_registration_number?: string | null
          contact_person?: string | null
          contact_title?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          emails?: string[]
          id?: string
          name?: string
          notes?: string | null
          payment_terms_days?: number | null
          phone?: string | null
          postal_code?: string | null
          province?: string | null
          relationship_manager_user_id?: string | null
          trading_name?: string | null
          updated_at?: string
          vat_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agency_clients_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_compliance_documents: {
        Row: {
          agency_id: string | null
          business_type: string
          created_at: string
          doc_slot: string
          file_name: string
          id: string
          invitation_id: string
          mime_type: string | null
          quarantine_reason: string | null
          size_bytes: number | null
          storage_path: string
          uploaded_by: string
          validated_at: string | null
        }
        ComputedFields: never
        Insert: {
          agency_id?: string | null
          business_type: string
          created_at?: string
          doc_slot: string
          file_name: string
          id?: string
          invitation_id: string
          mime_type?: string | null
          quarantine_reason?: string | null
          size_bytes?: number | null
          storage_path: string
          uploaded_by: string
          validated_at?: string | null
        }
        Update: {
          agency_id?: string | null
          business_type?: string
          created_at?: string
          doc_slot?: string
          file_name?: string
          id?: string
          invitation_id?: string
          mime_type?: string | null
          quarantine_reason?: string | null
          size_bytes?: number | null
          storage_path?: string
          uploaded_by?: string
          validated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agency_compliance_documents_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_compliance_documents_invitation_id_fkey"
            columns: ["invitation_id"]
            isOneToOne: false
            referencedRelation: "agency_invitations"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_document_request_history: {
        Row: {
          actor_email: string | null
          actor_id: string | null
          agency_id: string
          created_at: string
          document_id: string | null
          event: string
          id: string
          notes: string | null
          reason_code: string | null
          request_id: string
        }
        ComputedFields: never
        Insert: {
          actor_email?: string | null
          actor_id?: string | null
          agency_id: string
          created_at?: string
          document_id?: string | null
          event: string
          id?: string
          notes?: string | null
          reason_code?: string | null
          request_id: string
        }
        Update: {
          actor_email?: string | null
          actor_id?: string | null
          agency_id?: string
          created_at?: string
          document_id?: string | null
          event?: string
          id?: string
          notes?: string | null
          reason_code?: string | null
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_document_request_history_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_document_request_history_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "talent_shared_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_document_request_history_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "agency_document_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_document_requests: {
        Row: {
          agency_id: string
          created_at: string
          current_document_id: string | null
          due_date: string | null
          folder: string
          id: string
          instructions: string | null
          reason_code: string | null
          requested_by: string | null
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["doc_request_status"]
          talent_link_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agency_id: string
          created_at?: string
          current_document_id?: string | null
          due_date?: string | null
          folder: string
          id?: string
          instructions?: string | null
          reason_code?: string | null
          requested_by?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["doc_request_status"]
          talent_link_id: string
          title: string
          updated_at?: string
        }
        Update: {
          agency_id?: string
          created_at?: string
          current_document_id?: string | null
          due_date?: string | null
          folder?: string
          id?: string
          instructions?: string | null
          reason_code?: string | null
          requested_by?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["doc_request_status"]
          talent_link_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_document_requests_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_document_requests_current_document_id_fkey"
            columns: ["current_document_id"]
            isOneToOne: false
            referencedRelation: "talent_shared_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_document_requests_talent_link_id_fkey"
            columns: ["talent_link_id"]
            isOneToOne: false
            referencedRelation: "agency_talent_links"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_documents: {
        Row: {
          agency_id: string
          id: string
          private_vault_count: number
          shared_folder_count: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agency_id: string
          id?: string
          private_vault_count?: number
          shared_folder_count?: number
          updated_at?: string
        }
        Update: {
          agency_id?: string
          id?: string
          private_vault_count?: number
          shared_folder_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_documents_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: true
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_folder_settings: {
        Row: {
          agency_id: string
          ai_filing_allowed: boolean
          applied_by_default: boolean
          can_untick_during_onboarding: boolean
          created_at: string
          default_validity_rule: string
          folder_name: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agency_id: string
          ai_filing_allowed?: boolean
          applied_by_default?: boolean
          can_untick_during_onboarding?: boolean
          created_at?: string
          default_validity_rule?: string
          folder_name: string
          id?: string
          updated_at?: string
        }
        Update: {
          agency_id?: string
          ai_filing_allowed?: boolean
          applied_by_default?: boolean
          can_untick_during_onboarding?: boolean
          created_at?: string
          default_validity_rule?: string
          folder_name?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_folder_settings_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_folder_subfolder_settings: {
        Row: {
          agency_id: string
          category_slug: string
          created_at: string
          enabled: boolean
          id: string
          kind: string
          name: string
          retention_years: number | null
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agency_id: string
          category_slug: string
          created_at?: string
          enabled?: boolean
          id?: string
          kind?: string
          name: string
          retention_years?: number | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          agency_id?: string
          category_slug?: string
          created_at?: string
          enabled?: boolean
          id?: string
          kind?: string
          name?: string
          retention_years?: number | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_folder_subfolder_settings_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_folder_subfolder_settings_category_slug_fkey"
            columns: ["category_slug"]
            isOneToOne: false
            referencedRelation: "folder_catalogue_categories"
            referencedColumns: ["slug"]
          },
        ]
      }
      agency_folder_template_items: {
        Row: {
          created_at: string
          default_retention_years: number | null
          folder_name: string
          id: string
          required_docs: NonNullable<Json>
          sort_order: number
          template_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_retention_years?: number | null
          folder_name: string
          id?: string
          required_docs?: NonNullable<Json>
          sort_order?: number
          template_id: string
        }
        Update: {
          created_at?: string
          default_retention_years?: number | null
          folder_name?: string
          id?: string
          required_docs?: NonNullable<Json>
          sort_order?: number
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_folder_template_items_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "agency_folder_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_folder_templates: {
        Row: {
          agency_id: string
          created_at: string
          description: string | null
          id: string
          is_default: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agency_id: string
          created_at?: string
          description?: string | null
          id?: string
          is_default?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          agency_id?: string
          created_at?: string
          description?: string | null
          id?: string
          is_default?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_folder_templates_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_invitations: {
        Row: {
          accepted_at: string | null
          agency_id: string | null
          agency_name: string
          batch_id: string | null
          business_type: string | null
          contact_person: string | null
          created_at: string
          email: string
          email_greeting: string | null
          email_message: string | null
          email_sent_at: string | null
          email_subject: string | null
          expires_at: string
          first_sent_at: string | null
          id: string
          invited_by: string | null
          kind: Database["public"]["Enums"]["agency_invitation_kind"]
          last_sent_at: string
          registered_contact_number: string | null
          registered_mobile_number: string | null
          role: string | null
          send_count: number
          sent_email_at: string | null
          sent_email_html: string | null
          sent_email_subject: string | null
          sent_email_text: string | null
          source: string | null
          status: Database["public"]["Enums"]["invitation_status"]
          supporting_docs: Json | null
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          agency_id?: string | null
          agency_name: string
          batch_id?: string | null
          business_type?: string | null
          contact_person?: string | null
          created_at?: string
          email: string
          email_greeting?: string | null
          email_message?: string | null
          email_sent_at?: string | null
          email_subject?: string | null
          expires_at?: string
          first_sent_at?: string | null
          id?: string
          invited_by?: string | null
          kind?: Database["public"]["Enums"]["agency_invitation_kind"]
          last_sent_at?: string
          registered_contact_number?: string | null
          registered_mobile_number?: string | null
          role?: string | null
          send_count?: number
          sent_email_at?: string | null
          sent_email_html?: string | null
          sent_email_subject?: string | null
          sent_email_text?: string | null
          source?: string | null
          status?: Database["public"]["Enums"]["invitation_status"]
          supporting_docs?: Json | null
          token?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          agency_id?: string | null
          agency_name?: string
          batch_id?: string | null
          business_type?: string | null
          contact_person?: string | null
          created_at?: string
          email?: string
          email_greeting?: string | null
          email_message?: string | null
          email_sent_at?: string | null
          email_subject?: string | null
          expires_at?: string
          first_sent_at?: string | null
          id?: string
          invited_by?: string | null
          kind?: Database["public"]["Enums"]["agency_invitation_kind"]
          last_sent_at?: string
          registered_contact_number?: string | null
          registered_mobile_number?: string | null
          role?: string | null
          send_count?: number
          sent_email_at?: string | null
          sent_email_html?: string | null
          sent_email_subject?: string | null
          sent_email_text?: string | null
          source?: string | null
          status?: Database["public"]["Enums"]["invitation_status"]
          supporting_docs?: Json | null
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_invitations_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_invitations_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "invitation_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_invoice_payments: {
        Row: {
          agency_id: string
          amount_cents: number
          created_at: string
          doc_id: string
          id: string
          method: string | null
          notes: string | null
          paid_on: string
          recorded_by: string | null
          reference: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agency_id: string
          amount_cents: number
          created_at?: string
          doc_id: string
          id?: string
          method?: string | null
          notes?: string | null
          paid_on?: string
          recorded_by?: string | null
          reference?: string | null
          updated_at?: string
        }
        Update: {
          agency_id?: string
          amount_cents?: number
          created_at?: string
          doc_id?: string
          id?: string
          method?: string | null
          notes?: string | null
          paid_on?: string
          recorded_by?: string | null
          reference?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_invoice_payments_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_invoice_payments_doc_id_fkey"
            columns: ["doc_id"]
            isOneToOne: false
            referencedRelation: "agency_billing_docs"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_members: {
        Row: {
          agency_id: string
          created_at: string
          id: string
          role: string
          suspended: boolean
          suspended_reason: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agency_id: string
          created_at?: string
          id?: string
          role?: string
          suspended?: boolean
          suspended_reason?: string | null
          user_id: string
        }
        Update: {
          agency_id?: string
          created_at?: string
          id?: string
          role?: string
          suspended?: boolean
          suspended_reason?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_members_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_notification_dismissals: {
        Row: {
          dismissed_at: string
          kind: string
          snapshot: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          dismissed_at?: string
          kind: string
          snapshot?: number
          user_id: string
        }
        Update: {
          dismissed_at?: string
          kind?: string
          snapshot?: number
          user_id?: string
        }
        Relationships: []
      }
      agency_retention_rules: {
        Row: {
          agency_id: string
          created_at: string
          created_by: string | null
          description: string | null
          document_id: string | null
          id: string
          retention_years: number
          scope: Database["public"]["Enums"]["retention_scope"]
          scope_value: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agency_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          document_id?: string | null
          id?: string
          retention_years: number
          scope: Database["public"]["Enums"]["retention_scope"]
          scope_value?: string | null
          updated_at?: string
        }
        Update: {
          agency_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          document_id?: string | null
          id?: string
          retention_years?: number
          scope?: Database["public"]["Enums"]["retention_scope"]
          scope_value?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_retention_rules_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_retention_rules_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "talent_shared_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_talent_folders: {
        Row: {
          agency_id: string
          category_slug: string | null
          created_at: string
          folder_name: string
          id: string
          needs_review: boolean
          parent_folder_id: string | null
          restricted: boolean
          retention_years: number | null
          sort_order: number
          source: string
          talent_link_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agency_id: string
          category_slug?: string | null
          created_at?: string
          folder_name: string
          id?: string
          needs_review?: boolean
          parent_folder_id?: string | null
          restricted?: boolean
          retention_years?: number | null
          sort_order?: number
          source?: string
          talent_link_id: string
          updated_at?: string
        }
        Update: {
          agency_id?: string
          category_slug?: string | null
          created_at?: string
          folder_name?: string
          id?: string
          needs_review?: boolean
          parent_folder_id?: string | null
          restricted?: boolean
          retention_years?: number | null
          sort_order?: number
          source?: string
          talent_link_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_talent_folders_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_talent_folders_category_slug_fkey"
            columns: ["category_slug"]
            isOneToOne: false
            referencedRelation: "folder_catalogue_categories"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "agency_talent_folders_parent_folder_id_fkey"
            columns: ["parent_folder_id"]
            isOneToOne: false
            referencedRelation: "agency_talent_folders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_talent_folders_talent_link_id_fkey"
            columns: ["talent_link_id"]
            isOneToOne: false
            referencedRelation: "agency_talent_links"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_talent_folders_backup_20261023: {
        Row: {
          agency_id: string | null
          category_slug: string | null
          created_at: string | null
          folder_name: string | null
          id: string | null
          needs_review: boolean | null
          parent_folder_id: string | null
          restricted: boolean | null
          retention_years: number | null
          sort_order: number | null
          source: string | null
          talent_link_id: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          agency_id?: string | null
          category_slug?: string | null
          created_at?: string | null
          folder_name?: string | null
          id?: string | null
          needs_review?: boolean | null
          parent_folder_id?: string | null
          restricted?: boolean | null
          retention_years?: number | null
          sort_order?: number | null
          source?: string | null
          talent_link_id?: string | null
          updated_at?: string | null
        }
        Update: {
          agency_id?: string | null
          category_slug?: string | null
          created_at?: string | null
          folder_name?: string | null
          id?: string | null
          needs_review?: boolean | null
          parent_folder_id?: string | null
          restricted?: boolean | null
          retention_years?: number | null
          sort_order?: number | null
          source?: string | null
          talent_link_id?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      agency_talent_links: {
        Row: {
          agency_id: string
          cancelled_at: string | null
          created_at: string
          declined_at: string | null
          display_name: string
          ended_at: string | null
          ended_by: string | null
          id: string
          manager_user_id: string | null
          next_action: string | null
          request_expires_at: string | null
          request_kind: string
          requested_at: string | null
          responded_at: string | null
          status: Database["public"]["Enums"]["agency_talent_link_status"]
          talent_invitation_id: string | null
          talent_profile_id: string | null
          talent_type: string | null
          talent_user_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agency_id: string
          cancelled_at?: string | null
          created_at?: string
          declined_at?: string | null
          display_name: string
          ended_at?: string | null
          ended_by?: string | null
          id?: string
          manager_user_id?: string | null
          next_action?: string | null
          request_expires_at?: string | null
          request_kind?: string
          requested_at?: string | null
          responded_at?: string | null
          status?: Database["public"]["Enums"]["agency_talent_link_status"]
          talent_invitation_id?: string | null
          talent_profile_id?: string | null
          talent_type?: string | null
          talent_user_id?: string | null
          updated_at?: string
        }
        Update: {
          agency_id?: string
          cancelled_at?: string | null
          created_at?: string
          declined_at?: string | null
          display_name?: string
          ended_at?: string | null
          ended_by?: string | null
          id?: string
          manager_user_id?: string | null
          next_action?: string | null
          request_expires_at?: string | null
          request_kind?: string
          requested_at?: string | null
          responded_at?: string | null
          status?: Database["public"]["Enums"]["agency_talent_link_status"]
          talent_invitation_id?: string | null
          talent_profile_id?: string | null
          talent_type?: string | null
          talent_user_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_talent_links_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_talent_links_talent_invitation_id_fkey"
            columns: ["talent_invitation_id"]
            isOneToOne: false
            referencedRelation: "talent_invitations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_talent_links_talent_profile_id_fkey"
            columns: ["talent_profile_id"]
            isOneToOne: false
            referencedRelation: "talent_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      document_ai_analyses: {
        Row: {
          agency_id: string | null
          attempts: number
          completed_at: string | null
          created_at: string
          document_id: string
          error_code: string | null
          id: string
          provider_ref: string | null
          requested_by: string
          scope: string
          status: string
          suggestion: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agency_id?: string | null
          attempts?: number
          completed_at?: string | null
          created_at?: string
          document_id: string
          error_code?: string | null
          id?: string
          provider_ref?: string | null
          requested_by: string
          scope: string
          status?: string
          suggestion?: Json | null
          updated_at?: string
        }
        Update: {
          agency_id?: string | null
          attempts?: number
          completed_at?: string | null
          created_at?: string
          document_id?: string
          error_code?: string | null
          id?: string
          provider_ref?: string | null
          requested_by?: string
          scope?: string
          status?: string
          suggestion?: Json | null
          updated_at?: string
        }
        Relationships: []
      }
      document_bulk_delete_flags: {
        Row: {
          agency_id: string
          created_at: string
          deleted_count: number
          first_deleted_at: string
          id: string
          last_deleted_at: string
          reviewed_at: string | null
          reviewed_by: string | null
          threshold: number
          window_minutes: number
        }
        ComputedFields: never
        Insert: {
          agency_id: string
          created_at?: string
          deleted_count: number
          first_deleted_at: string
          id?: string
          last_deleted_at: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          threshold: number
          window_minutes: number
        }
        Update: {
          agency_id?: string
          created_at?: string
          deleted_count?: number
          first_deleted_at?: string
          id?: string
          last_deleted_at?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          threshold?: number
          window_minutes?: number
        }
        Relationships: []
      }
      document_storage_purge_queue: {
        Row: {
          bucket: string
          id: string
          path: string
          queued_at: string
          removed_at: string | null
        }
        ComputedFields: never
        Insert: {
          bucket: string
          id?: string
          path: string
          queued_at?: string
          removed_at?: string | null
        }
        Update: {
          bucket?: string
          id?: string
          path?: string
          queued_at?: string
          removed_at?: string | null
        }
        Relationships: []
      }
      email_centre_messages: {
        Row: {
          cancelled_at: string | null
          cancelled_by: string | null
          content: NonNullable<Json>
          counts: NonNullable<Json>
          created_at: string
          created_by: string
          decided_at: string | null
          decided_by: string | null
          id: string
          message_type: string
          recipients: NonNullable<Json>
          scheduled_for: string | null
          source: string
          status: string
          template_key: string | null
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          cancelled_by?: string | null
          content: NonNullable<Json>
          counts: NonNullable<Json>
          created_at?: string
          created_by: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          message_type: string
          recipients: NonNullable<Json>
          scheduled_for?: string | null
          source?: string
          status: string
          template_key?: string | null
        }
        Update: {
          cancelled_at?: string | null
          cancelled_by?: string | null
          content?: NonNullable<Json>
          counts?: NonNullable<Json>
          created_at?: string
          created_by?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          message_type?: string
          recipients?: NonNullable<Json>
          scheduled_for?: string | null
          source?: string
          status?: string
          template_key?: string | null
        }
        Relationships: []
      }
      email_centre_preferences: {
        Row: {
          marketing_opt_in_at: string | null
          reminders_stopped_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          marketing_opt_in_at?: string | null
          reminders_stopped_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          marketing_opt_in_at?: string | null
          reminders_stopped_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      email_centre_settings: {
        Row: {
          domain_verified: boolean
          id: boolean
          paused_all: boolean
          sending_domain: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          domain_verified?: boolean
          id?: boolean
          paused_all?: boolean
          sending_domain: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          domain_verified?: boolean
          id?: boolean
          paused_all?: boolean
          sending_domain?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      email_centre_templates: {
        Row: {
          audience: string
          key: string
          kind: string
          live_version_id: string | null
          locked_reason: string | null
          message_type: string
          name: string
          rules: NonNullable<Json>
          sort: number
          state: string
        }
        ComputedFields: never
        Insert: {
          audience: string
          key: string
          kind: string
          live_version_id?: string | null
          locked_reason?: string | null
          message_type: string
          name: string
          rules: NonNullable<Json>
          sort: number
          state: string
        }
        Update: {
          audience?: string
          key?: string
          kind?: string
          live_version_id?: string | null
          locked_reason?: string | null
          message_type?: string
          name?: string
          rules?: NonNullable<Json>
          sort?: number
          state?: string
        }
        Relationships: []
      }
      email_centre_versions: {
        Row: {
          content: NonNullable<Json>
          created_at: string
          created_by: string | null
          decided_at: string | null
          decided_by: string | null
          id: string
          status: string
          template_key: string
          version: number
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          status: string
          template_key: string
          version: number
        }
        Update: {
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          status?: string
          template_key?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "email_centre_versions_template_key_fkey"
            columns: ["template_key"]
            isOneToOne: false
            referencedRelation: "email_centre_templates"
            referencedColumns: ["key"]
          },
        ]
      }
      email_preference_events: {
        Row: {
          at: string
          id: string
          kind: string
          on: boolean
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          at?: string
          id?: string
          kind: string
          on: boolean
          source: string
          user_id: string
        }
        Update: {
          at?: string
          id?: string
          kind?: string
          on?: boolean
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      email_preference_tokens: {
        Row: {
          created_at: string
          expires_at: string
          purpose: string
          token_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          purpose: string
          token_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          purpose?: string
          token_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      folder_catalogue_categories: {
        Row: {
          ai_filing_allowed: boolean
          can_untick: boolean
          created_at: string
          default_validity_rule: string
          name: string
          recommended: boolean
          restricted: boolean
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_filing_allowed?: boolean
          can_untick?: boolean
          created_at?: string
          default_validity_rule?: string
          name: string
          recommended?: boolean
          restricted?: boolean
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          ai_filing_allowed?: boolean
          can_untick?: boolean
          created_at?: string
          default_validity_rule?: string
          name?: string
          recommended?: boolean
          restricted?: boolean
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      folder_catalogue_subfolders: {
        Row: {
          category_slug: string
          created_at: string
          id: string
          kind: string
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          category_slug: string
          created_at?: string
          id?: string
          kind?: string
          name: string
          sort_order?: number
        }
        Update: {
          category_slug?: string
          created_at?: string
          id?: string
          kind?: string
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "folder_catalogue_subfolders_category_slug_fkey"
            columns: ["category_slug"]
            isOneToOne: false
            referencedRelation: "folder_catalogue_categories"
            referencedColumns: ["slug"]
          },
        ]
      }
      folder_catalogue_subfolders_backup_20261023: {
        Row: {
          category_slug: string | null
          created_at: string | null
          id: string | null
          kind: string | null
          name: string | null
          sort_order: number | null
        }
        ComputedFields: never
        Insert: {
          category_slug?: string | null
          created_at?: string | null
          id?: string | null
          kind?: string | null
          name?: string | null
          sort_order?: number | null
        }
        Update: {
          category_slug?: string | null
          created_at?: string | null
          id?: string | null
          kind?: string | null
          name?: string | null
          sort_order?: number | null
        }
        Relationships: []
      }
      folder_rename_migration_log: {
        Row: {
          batch_id: string
          batch_label: string
          column_name: string
          created_at: string
          id: string
          new_value: string | null
          old_value: string | null
          row_id: string | null
          row_snapshot: Json | null
          source_table: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          batch_label: string
          column_name: string
          created_at?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          row_id?: string | null
          row_snapshot?: Json | null
          source_table: string
        }
        Update: {
          batch_id?: string
          batch_label?: string
          column_name?: string
          created_at?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          row_id?: string | null
          row_snapshot?: Json | null
          source_table?: string
        }
        Relationships: []
      }
      folder_taxonomy_rename_log: {
        Row: {
          column_name: string
          created_at: string
          id: string
          migration_key: string
          new_value: string | null
          old_value: string | null
          record_id: string | null
          row_snapshot: Json | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          column_name: string
          created_at?: string
          id?: string
          migration_key: string
          new_value?: string | null
          old_value?: string | null
          record_id?: string | null
          row_snapshot?: Json | null
          table_name: string
        }
        Update: {
          column_name?: string
          created_at?: string
          id?: string
          migration_key?: string
          new_value?: string | null
          old_value?: string | null
          record_id?: string | null
          row_snapshot?: Json | null
          table_name?: string
        }
        Relationships: []
      }
      folder_type_template_items: {
        Row: {
          category_slug: string
          created_at: string
          id: string
          sort_order: number
          subfolder_name: string
          talent_type: string
        }
        ComputedFields: never
        Insert: {
          category_slug: string
          created_at?: string
          id?: string
          sort_order?: number
          subfolder_name: string
          talent_type: string
        }
        Update: {
          category_slug?: string
          created_at?: string
          id?: string
          sort_order?: number
          subfolder_name?: string
          talent_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "folder_type_template_items_category_slug_fkey"
            columns: ["category_slug"]
            isOneToOne: false
            referencedRelation: "folder_catalogue_categories"
            referencedColumns: ["slug"]
          },
        ]
      }
      independent_talent_invitations: {
        Row: {
          acceptance_unavailable_at: string | null
          accepted_at: string | null
          accepted_user_id: string | null
          batch_id: string | null
          created_at: string
          date_of_birth: string | null
          email: string
          email_greeting: string | null
          email_message: string | null
          email_sent_at: string | null
          email_subject: string | null
          expires_at: string
          first_sent_at: string | null
          id: string
          invited_by: string | null
          last_sent_at: string | null
          reminder_sent_at: string | null
          send_count: number
          sent_email_at: string | null
          sent_email_html: string | null
          sent_email_subject: string | null
          sent_email_text: string | null
          source: string | null
          status: Database["public"]["Enums"]["invitation_status"]
          talent_name: string
          talent_type: string | null
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acceptance_unavailable_at?: string | null
          accepted_at?: string | null
          accepted_user_id?: string | null
          batch_id?: string | null
          created_at?: string
          date_of_birth?: string | null
          email: string
          email_greeting?: string | null
          email_message?: string | null
          email_sent_at?: string | null
          email_subject?: string | null
          expires_at?: string
          first_sent_at?: string | null
          id?: string
          invited_by?: string | null
          last_sent_at?: string | null
          reminder_sent_at?: string | null
          send_count?: number
          sent_email_at?: string | null
          sent_email_html?: string | null
          sent_email_subject?: string | null
          sent_email_text?: string | null
          source?: string | null
          status?: Database["public"]["Enums"]["invitation_status"]
          talent_name: string
          talent_type?: string | null
          token?: string
          updated_at?: string
        }
        Update: {
          acceptance_unavailable_at?: string | null
          accepted_at?: string | null
          accepted_user_id?: string | null
          batch_id?: string | null
          created_at?: string
          date_of_birth?: string | null
          email?: string
          email_greeting?: string | null
          email_message?: string | null
          email_sent_at?: string | null
          email_subject?: string | null
          expires_at?: string
          first_sent_at?: string | null
          id?: string
          invited_by?: string | null
          last_sent_at?: string | null
          reminder_sent_at?: string | null
          send_count?: number
          sent_email_at?: string | null
          sent_email_html?: string | null
          sent_email_subject?: string | null
          sent_email_text?: string | null
          source?: string | null
          status?: Database["public"]["Enums"]["invitation_status"]
          talent_name?: string
          talent_type?: string | null
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "independent_talent_invitations_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "invitation_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      invitation_batch_items: {
        Row: {
          batch_id: string
          email: string
          id: string
          invitation_id: string | null
          name: string
          outcome: string
          reason: string | null
          result: string
          row_no: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          email?: string
          id?: string
          invitation_id?: string | null
          name?: string
          outcome?: string
          reason?: string | null
          result: string
          row_no: number
          updated_at?: string
        }
        Update: {
          batch_id?: string
          email?: string
          id?: string
          invitation_id?: string | null
          name?: string
          outcome?: string
          reason?: string | null
          result?: string
          row_no?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitation_batch_items_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "invitation_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      invitation_batches: {
        Row: {
          agency_id: string | null
          counts: NonNullable<Json>
          created_at: string
          file_name: string
          id: string
          kind: string
          portal: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          agency_id?: string | null
          counts?: NonNullable<Json>
          created_at?: string
          file_name: string
          id?: string
          kind: string
          portal: string
          uploaded_by: string
        }
        Update: {
          agency_id?: string | null
          counts?: NonNullable<Json>
          created_at?: string
          file_name?: string
          id?: string
          kind?: string
          portal?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitation_batches_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
        ]
      }
      legal_acceptances: {
        Row: {
          acceptance_method: string | null
          accepted_at: string
          agency_id: string | null
          body_sha256: string | null
          created_at: string
          doc_type: string
          document_id: string | null
          hash_retrospective: boolean
          id: string
          ip_address: string | null
          proof_ref: string | null
          user_agent: string | null
          user_email: string | null
          user_full_name: string | null
          user_id: string
          user_role: string | null
          version: string
        }
        ComputedFields: never
        Insert: {
          acceptance_method?: string | null
          accepted_at?: string
          agency_id?: string | null
          body_sha256?: string | null
          created_at?: string
          doc_type: string
          document_id?: string | null
          hash_retrospective?: boolean
          id?: string
          ip_address?: string | null
          proof_ref?: string | null
          user_agent?: string | null
          user_email?: string | null
          user_full_name?: string | null
          user_id: string
          user_role?: string | null
          version: string
        }
        Update: {
          acceptance_method?: string | null
          accepted_at?: string
          agency_id?: string | null
          body_sha256?: string | null
          created_at?: string
          doc_type?: string
          document_id?: string | null
          hash_retrospective?: boolean
          id?: string
          ip_address?: string | null
          proof_ref?: string | null
          user_agent?: string | null
          user_email?: string | null
          user_full_name?: string | null
          user_id?: string
          user_role?: string | null
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "legal_acceptances_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "legal_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      legal_copy_items: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          body: string | null
          id: string
          slug: string
          status: Database["public"]["Enums"]["legal_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          body?: string | null
          id?: string
          slug: string
          status?: Database["public"]["Enums"]["legal_status"]
          title: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          body?: string | null
          id?: string
          slug?: string
          status?: Database["public"]["Enums"]["legal_status"]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      legal_documents: {
        Row: {
          body: string
          body_sha256: string
          created_at: string
          doc_type: string
          effective_at: string
          id: string
          is_current: boolean
          title: string
          updated_at: string
          version: string
        }
        ComputedFields: never
        Insert: {
          body: string
          body_sha256: string
          created_at?: string
          doc_type: string
          effective_at?: string
          id?: string
          is_current?: boolean
          title: string
          updated_at?: string
          version: string
        }
        Update: {
          body?: string
          body_sha256?: string
          created_at?: string
          doc_type?: string
          effective_at?: string
          id?: string
          is_current?: boolean
          title?: string
          updated_at?: string
          version?: string
        }
        Relationships: []
      }
      loved_one_share_access_events: {
        Row: {
          created_at: string
          document_id: string | null
          document_name: string | null
          event: string
          id: string
          ip: string | null
          share_id: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_id?: string | null
          document_name?: string | null
          event: string
          id?: string
          ip?: string | null
          share_id: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          document_id?: string | null
          document_name?: string | null
          event?: string
          id?: string
          ip?: string | null
          share_id?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "loved_one_share_access_events_share_id_fkey"
            columns: ["share_id"]
            isOneToOne: false
            referencedRelation: "admin_loved_one_shares_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loved_one_share_access_events_share_id_fkey"
            columns: ["share_id"]
            isOneToOne: false
            referencedRelation: "loved_one_shares"
            referencedColumns: ["id"]
          },
        ]
      }
      loved_one_shares: {
        Row: {
          access_code_hash: string | null
          created_at: string
          created_by: string | null
          email_sent_at: string | null
          expires_at: string
          failed_attempts: number
          id: string
          is_active: boolean
          last_viewed_at: string | null
          locked_at: string | null
          loved_one_email: string
          loved_one_name: string | null
          note: string | null
          permission: string
          relationship: string | null
          revoked_at: string | null
          scope: NonNullable<Json>
          share_kind: string
          talent_id: string | null
          token: string
          view_count: number
        }
        ComputedFields: never
        Insert: {
          access_code_hash?: string | null
          created_at?: string
          created_by?: string | null
          email_sent_at?: string | null
          expires_at?: string
          failed_attempts?: number
          id?: string
          is_active?: boolean
          last_viewed_at?: string | null
          locked_at?: string | null
          loved_one_email: string
          loved_one_name?: string | null
          note?: string | null
          permission?: string
          relationship?: string | null
          revoked_at?: string | null
          scope?: NonNullable<Json>
          share_kind?: string
          talent_id?: string | null
          token?: string
          view_count?: number
        }
        Update: {
          access_code_hash?: string | null
          created_at?: string
          created_by?: string | null
          email_sent_at?: string | null
          expires_at?: string
          failed_attempts?: number
          id?: string
          is_active?: boolean
          last_viewed_at?: string | null
          locked_at?: string | null
          loved_one_email?: string
          loved_one_name?: string | null
          note?: string | null
          permission?: string
          relationship?: string | null
          revoked_at?: string | null
          scope?: NonNullable<Json>
          share_kind?: string
          talent_id?: string | null
          token?: string
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "loved_one_shares_talent_id_fkey"
            columns: ["talent_id"]
            isOneToOne: false
            referencedRelation: "talent_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mfa_codes: {
        Row: {
          attempts: number
          channel: string
          code_hash: string
          consumed_at: string | null
          created_at: string
          destination: string
          expires_at: string
          id: string
          session_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          channel?: string
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          destination: string
          expires_at: string
          id?: string
          session_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          channel?: string
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          destination?: string
          expires_at?: string
          id?: string
          session_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      mfa_settings: {
        Row: {
          channel: string
          created_at: string
          enrolled_at: string | null
          explainer_seen_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          created_at?: string
          enrolled_at?: string | null
          explainer_seen_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          channel?: string
          created_at?: string
          enrolled_at?: string | null
          explainer_seen_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      mfa_verified_sessions: {
        Row: {
          created_at: string
          session_id: string
          updated_at: string
          user_id: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          session_id: string
          updated_at?: string
          user_id: string
          verified_at?: string
        }
        Update: {
          created_at?: string
          session_id?: string
          updated_at?: string
          user_id?: string
          verified_at?: string
        }
        Relationships: []
      }
      onboarding_staged_uploads: {
        Row: {
          admin_id: string
          created_at: string
          doc_slot: string
          file_name: string
          id: string
          kind: string
          mime_type: string | null
          quarantine_reason: string | null
          session_id: string
          size_bytes: number | null
          storage_path: string
          validated_at: string | null
        }
        ComputedFields: never
        Insert: {
          admin_id: string
          created_at?: string
          doc_slot: string
          file_name: string
          id?: string
          kind: string
          mime_type?: string | null
          quarantine_reason?: string | null
          session_id: string
          size_bytes?: number | null
          storage_path: string
          validated_at?: string | null
        }
        Update: {
          admin_id?: string
          created_at?: string
          doc_slot?: string
          file_name?: string
          id?: string
          kind?: string
          mime_type?: string | null
          quarantine_reason?: string | null
          session_id?: string
          size_bytes?: number | null
          storage_path?: string
          validated_at?: string | null
        }
        Relationships: []
      }
      plan_allowance_versions: {
        Row: {
          allowances: NonNullable<Json>
          cancelled_at: string | null
          cancelled_by: string | null
          created_at: string
          created_by: string | null
          effective_from: string
          id: string
          note: string | null
        }
        ComputedFields: never
        Insert: {
          allowances: NonNullable<Json>
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          created_by?: string | null
          effective_from: string
          id?: string
          note?: string | null
        }
        Update: {
          allowances?: NonNullable<Json>
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          created_by?: string | null
          effective_from?: string
          id?: string
          note?: string | null
        }
        Relationships: []
      }
      plan_usage_events: {
        Row: {
          id: string
          kind: string
          occurred_at: string
          plan: string | null
          ref: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          kind: string
          occurred_at?: string
          plan?: string | null
          ref: string
          user_id: string
        }
        Update: {
          id?: string
          kind?: string
          occurred_at?: string
          plan?: string | null
          ref?: string
          user_id?: string
        }
        Relationships: []
      }
      platform_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      profiles: {
        Row: {
          ai_filing_enabled: boolean
          avatar_url: string | null
          created_at: string
          designation: string | null
          display_name: string | null
          email: string
          first_name: string | null
          has_seen_onboarding: boolean
          id: string
          last_name: string | null
          phone: string | null
          seen_tours: string[]
          terms_accepted_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_filing_enabled?: boolean
          avatar_url?: string | null
          created_at?: string
          designation?: string | null
          display_name?: string | null
          email: string
          first_name?: string | null
          has_seen_onboarding?: boolean
          id: string
          last_name?: string | null
          phone?: string | null
          seen_tours?: string[]
          terms_accepted_at?: string | null
          updated_at?: string
        }
        Update: {
          ai_filing_enabled?: boolean
          avatar_url?: string | null
          created_at?: string
          designation?: string | null
          display_name?: string | null
          email?: string
          first_name?: string | null
          has_seen_onboarding?: boolean
          id?: string
          last_name?: string | null
          phone?: string | null
          seen_tours?: string[]
          terms_accepted_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      public_rate_limits: {
        Row: {
          attempts: number
          blocked_until: string | null
          bucket: string
          created_at: string
          id: string
          subject: string
          updated_at: string
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          blocked_until?: string | null
          bucket: string
          created_at?: string
          id?: string
          subject: string
          updated_at?: string
          window_started_at?: string
        }
        Update: {
          attempts?: number
          blocked_until?: string | null
          bucket?: string
          created_at?: string
          id?: string
          subject?: string
          updated_at?: string
          window_started_at?: string
        }
        Relationships: []
      }
      reports_access: {
        Row: {
          role: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          role?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reports_channel_spend: {
        Row: {
          amount_cents: number
          channel: string
          currency: string
          month: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          channel: string
          currency?: string
          month: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount_cents?: number
          channel?: string
          currency?: string
          month?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      reports_export_history: {
        Row: {
          admin_id: string
          created_at: string
          dataset: string
          email_included: boolean
          filters: NonNullable<Json>
          id: string
          row_count: number
        }
        ComputedFields: never
        Insert: {
          admin_id: string
          created_at?: string
          dataset: string
          email_included?: boolean
          filters: NonNullable<Json>
          id?: string
          row_count: number
        }
        Update: {
          admin_id?: string
          created_at?: string
          dataset?: string
          email_included?: boolean
          filters?: NonNullable<Json>
          id?: string
          row_count?: number
        }
        Relationships: []
      }
      reports_launch_discount_events: {
        Row: {
          account_id: string
          account_kind: string
          actor_id: string | null
          at: string
          id: string
          keep_by: string | null
          reason: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          account_kind: string
          actor_id?: string | null
          at?: string
          id?: string
          keep_by?: string | null
          reason?: string | null
          status: string
        }
        Update: {
          account_id?: string
          account_kind?: string
          actor_id?: string | null
          at?: string
          id?: string
          keep_by?: string | null
          reason?: string | null
          status?: string
        }
        Relationships: []
      }
      reports_launch_members: {
        Row: {
          account_id: string
          account_kind: string
          account_name: string
          added_at: string
          added_by: string | null
          id: string
          import_id: string | null
          reason: string | null
          removed_at: string | null
          removed_by: string | null
          removed_reason: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          account_kind: string
          account_name: string
          added_at?: string
          added_by?: string | null
          id?: string
          import_id?: string | null
          reason?: string | null
          removed_at?: string | null
          removed_by?: string | null
          removed_reason?: string | null
          source: string
        }
        Update: {
          account_id?: string
          account_kind?: string
          account_name?: string
          added_at?: string
          added_by?: string | null
          id?: string
          import_id?: string | null
          reason?: string | null
          removed_at?: string | null
          removed_by?: string | null
          removed_reason?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_launch_members_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "reports_launch_sheet_imports"
            referencedColumns: ["id"]
          },
        ]
      }
      reports_launch_offer_settings: {
        Row: {
          founding_from: string
          id: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          founding_from: string
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          founding_from?: string
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      reports_launch_sheet_imports: {
        Row: {
          cleared_at: string | null
          cleared_by: string | null
          counts: NonNullable<Json>
          file_name: string
          id: string
          imported_at: string
          imported_by: string | null
        }
        ComputedFields: never
        Insert: {
          cleared_at?: string | null
          cleared_by?: string | null
          counts?: NonNullable<Json>
          file_name: string
          id?: string
          imported_at?: string
          imported_by?: string | null
        }
        Update: {
          cleared_at?: string | null
          cleared_by?: string | null
          counts?: NonNullable<Json>
          file_name?: string
          id?: string
          imported_at?: string
          imported_by?: string | null
        }
        Relationships: []
      }
      reports_plan_prices: {
        Row: {
          currency: string
          monthly_cents: number
          plan: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          currency?: string
          monthly_cents: number
          plan: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          currency?: string
          monthly_cents?: number
          plan?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      reports_saved_views: {
        Row: {
          created_at: string
          filters: NonNullable<Json>
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          filters: NonNullable<Json>
          id?: string
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          filters?: NonNullable<Json>
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reports_talent_milestones: {
        Row: {
          evidence_kind: string
          first_validated_upload_at: string
          recorded_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          evidence_kind: string
          first_validated_upload_at: string
          recorded_at?: string
          user_id: string
        }
        Update: {
          evidence_kind?: string
          first_validated_upload_at?: string
          recorded_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reports_targets: {
        Row: {
          active_users: number | null
          id: boolean
          onboarding_rate: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          active_users?: number | null
          id?: boolean
          onboarding_rate?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active_users?: number | null
          id?: boolean
          onboarding_rate?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      shared_folder_merge_doc_map: {
        Row: {
          batch: string
          created_at: string
          document_id: string
          id: string
          new_folder_name: string
          old_folder_name: string
        }
        ComputedFields: never
        Insert: {
          batch: string
          created_at?: string
          document_id: string
          id?: string
          new_folder_name: string
          old_folder_name: string
        }
        Update: {
          batch?: string
          created_at?: string
          document_id?: string
          id?: string
          new_folder_name?: string
          old_folder_name?: string
        }
        Relationships: []
      }
      shared_folder_merge_map: {
        Row: {
          action: string
          batch: string
          created_at: string
          folder_id: string
          id: string
          new_folder_name: string
          old_folder_name: string
          old_parent_folder_id: string | null
          old_row: NonNullable<Json>
          talent_link_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          batch: string
          created_at?: string
          folder_id: string
          id?: string
          new_folder_name: string
          old_folder_name: string
          old_parent_folder_id?: string | null
          old_row: NonNullable<Json>
          talent_link_id: string
        }
        Update: {
          action?: string
          batch?: string
          created_at?: string
          folder_id?: string
          id?: string
          new_folder_name?: string
          old_folder_name?: string
          old_parent_folder_id?: string | null
          old_row?: NonNullable<Json>
          talent_link_id?: string
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      talent_audit_log: {
        Row: {
          action: string
          actor_email: string | null
          actor_id: string
          created_at: string
          detail: NonNullable<Json>
          id: string
          ip_address: string | null
          sign_in_session_id: string | null
          target_id: string | null
          target_label: string | null
          target_type: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_email?: string | null
          actor_id: string
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          ip_address?: string | null
          sign_in_session_id?: string | null
          target_id?: string | null
          target_label?: string | null
          target_type?: string | null
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_id?: string
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          ip_address?: string | null
          sign_in_session_id?: string | null
          target_id?: string | null
          target_label?: string | null
          target_type?: string | null
          user_agent?: string | null
        }
        Relationships: []
      }
      talent_billing_counters: {
        Row: {
          kind: string
          next_value: number
          updated_at: string
          user_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          kind: string
          next_value?: number
          updated_at?: string
          user_id: string
          year: number
        }
        Update: {
          kind?: string
          next_value?: number
          updated_at?: string
          user_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "talent_billing_counters_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      talent_billing_doc_lines: {
        Row: {
          created_at: string
          description: string
          doc_id: string
          id: string
          quantity: number
          sort_order: number
          unit_price_cents: number
          updated_at: string
          vat_rate_bp: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          doc_id: string
          id?: string
          quantity?: number
          sort_order?: number
          unit_price_cents?: number
          updated_at?: string
          vat_rate_bp?: number
        }
        Update: {
          created_at?: string
          description?: string
          doc_id?: string
          id?: string
          quantity?: number
          sort_order?: number
          unit_price_cents?: number
          updated_at?: string
          vat_rate_bp?: number
        }
        Relationships: [
          {
            foreignKeyName: "talent_billing_doc_lines_doc_id_fkey"
            columns: ["doc_id"]
            isOneToOne: false
            referencedRelation: "talent_billing_docs"
            referencedColumns: ["id"]
          },
        ]
      }
      talent_billing_docs: {
        Row: {
          acceptance_window_days: number | null
          accepted_at: string | null
          allow_partial_payment: boolean
          client_id: string | null
          client_name: string | null
          client_snapshot: Json | null
          client_snapshot_at: string | null
          converted_from_quote_id: string | null
          created_at: string
          currency: string
          description: string | null
          due_date: string | null
          id: string
          is_vat_invoice: boolean
          issued_at: string
          kind: Database["public"]["Enums"]["doc_kind"]
          last_sent_to: string[] | null
          notes: string | null
          number: string
          paid_at: string | null
          payment_terms_days: number | null
          recipient_address: string | null
          recipient_contact_person: string | null
          recipient_email: string | null
          recipient_emails: string[]
          recipient_vat_number: string | null
          sent_at: string | null
          status: Database["public"]["Enums"]["doc_status"]
          subtotal_cents: number
          total_cents: number
          updated_at: string
          user_id: string
          vat_cents: number
          vat_rate_bp: number
        }
        ComputedFields: never
        Insert: {
          acceptance_window_days?: number | null
          accepted_at?: string | null
          allow_partial_payment?: boolean
          client_id?: string | null
          client_name?: string | null
          client_snapshot?: Json | null
          client_snapshot_at?: string | null
          converted_from_quote_id?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          due_date?: string | null
          id?: string
          is_vat_invoice?: boolean
          issued_at?: string
          kind: Database["public"]["Enums"]["doc_kind"]
          last_sent_to?: string[] | null
          notes?: string | null
          number: string
          paid_at?: string | null
          payment_terms_days?: number | null
          recipient_address?: string | null
          recipient_contact_person?: string | null
          recipient_email?: string | null
          recipient_emails?: string[]
          recipient_vat_number?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["doc_status"]
          subtotal_cents?: number
          total_cents?: number
          updated_at?: string
          user_id: string
          vat_cents?: number
          vat_rate_bp?: number
        }
        Update: {
          acceptance_window_days?: number | null
          accepted_at?: string | null
          allow_partial_payment?: boolean
          client_id?: string | null
          client_name?: string | null
          client_snapshot?: Json | null
          client_snapshot_at?: string | null
          converted_from_quote_id?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          due_date?: string | null
          id?: string
          is_vat_invoice?: boolean
          issued_at?: string
          kind?: Database["public"]["Enums"]["doc_kind"]
          last_sent_to?: string[] | null
          notes?: string | null
          number?: string
          paid_at?: string | null
          payment_terms_days?: number | null
          recipient_address?: string | null
          recipient_contact_person?: string | null
          recipient_email?: string | null
          recipient_emails?: string[]
          recipient_vat_number?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["doc_status"]
          subtotal_cents?: number
          total_cents?: number
          updated_at?: string
          user_id?: string
          vat_cents?: number
          vat_rate_bp?: number
        }
        Relationships: [
          {
            foreignKeyName: "talent_billing_docs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "talent_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talent_billing_docs_converted_from_quote_id_fkey"
            columns: ["converted_from_quote_id"]
            isOneToOne: false
            referencedRelation: "talent_billing_docs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talent_billing_docs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      talent_billing_settings: {
        Row: {
          accent_color: string | null
          bank_account_holder: string | null
          bank_account_number: string | null
          bank_branch_code: string | null
          bank_name: string | null
          created_at: string
          default_invoice_payment_days: number
          default_quote_acceptance_days: number
          default_vat_rate_bp: number
          is_vat_registered: boolean
          logo_path: string | null
          payment_instructions: string | null
          updated_at: string
          user_id: string
          vat_number: string | null
        }
        ComputedFields: never
        Insert: {
          accent_color?: string | null
          bank_account_holder?: string | null
          bank_account_number?: string | null
          bank_branch_code?: string | null
          bank_name?: string | null
          created_at?: string
          default_invoice_payment_days?: number
          default_quote_acceptance_days?: number
          default_vat_rate_bp?: number
          is_vat_registered?: boolean
          logo_path?: string | null
          payment_instructions?: string | null
          updated_at?: string
          user_id: string
          vat_number?: string | null
        }
        Update: {
          accent_color?: string | null
          bank_account_holder?: string | null
          bank_account_number?: string | null
          bank_branch_code?: string | null
          bank_name?: string | null
          created_at?: string
          default_invoice_payment_days?: number
          default_quote_acceptance_days?: number
          default_vat_rate_bp?: number
          is_vat_registered?: boolean
          logo_path?: string | null
          payment_instructions?: string | null
          updated_at?: string
          user_id?: string
          vat_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talent_billing_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      talent_clients: {
        Row: {
          address: string | null
          address_suburb: string | null
          archived_at: string | null
          city: string | null
          client_type: string | null
          company_registration_number: string | null
          contact_person: string | null
          contact_title: string | null
          country: string | null
          created_at: string
          emails: string[]
          id: string
          name: string
          notes: string | null
          payment_terms_days: number | null
          phone: string | null
          postal_code: string | null
          province: string | null
          trading_name: string | null
          updated_at: string
          user_id: string
          vat_number: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          address_suburb?: string | null
          archived_at?: string | null
          city?: string | null
          client_type?: string | null
          company_registration_number?: string | null
          contact_person?: string | null
          contact_title?: string | null
          country?: string | null
          created_at?: string
          emails?: string[]
          id?: string
          name: string
          notes?: string | null
          payment_terms_days?: number | null
          phone?: string | null
          postal_code?: string | null
          province?: string | null
          trading_name?: string | null
          updated_at?: string
          user_id: string
          vat_number?: string | null
        }
        Update: {
          address?: string | null
          address_suburb?: string | null
          archived_at?: string | null
          city?: string | null
          client_type?: string | null
          company_registration_number?: string | null
          contact_person?: string | null
          contact_title?: string | null
          country?: string | null
          created_at?: string
          emails?: string[]
          id?: string
          name?: string
          notes?: string | null
          payment_terms_days?: number | null
          phone?: string | null
          postal_code?: string | null
          province?: string | null
          trading_name?: string | null
          updated_at?: string
          user_id?: string
          vat_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talent_clients_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      talent_invitation_documents: {
        Row: {
          created_at: string
          doc_slot: string
          file_name: string
          id: string
          invitation_id: string
          mime_type: string | null
          quarantine_reason: string | null
          size_bytes: number | null
          storage_path: string
          uploaded_by: string
          validated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          doc_slot: string
          file_name: string
          id?: string
          invitation_id: string
          mime_type?: string | null
          quarantine_reason?: string | null
          size_bytes?: number | null
          storage_path: string
          uploaded_by: string
          validated_at?: string | null
        }
        Update: {
          created_at?: string
          doc_slot?: string
          file_name?: string
          id?: string
          invitation_id?: string
          mime_type?: string | null
          quarantine_reason?: string | null
          size_bytes?: number | null
          storage_path?: string
          uploaded_by?: string
          validated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talent_invitation_documents_invitation_id_fkey"
            columns: ["invitation_id"]
            isOneToOne: false
            referencedRelation: "independent_talent_invitations"
            referencedColumns: ["id"]
          },
        ]
      }
      talent_invitations: {
        Row: {
          acceptance_unavailable_at: string | null
          accepted_at: string | null
          agency_id: string
          batch_id: string | null
          created_at: string
          email: string
          email_sent_at: string | null
          expires_at: string
          first_sent_at: string | null
          folder_mode: string
          folder_selection: NonNullable<Json>
          id: string
          invited_by: string | null
          last_sent_at: string
          manager_user_id: string | null
          send_count: number
          source: string | null
          status: Database["public"]["Enums"]["invitation_status"]
          talent_name: string | null
          talent_type: string | null
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acceptance_unavailable_at?: string | null
          accepted_at?: string | null
          agency_id: string
          batch_id?: string | null
          created_at?: string
          email: string
          email_sent_at?: string | null
          expires_at?: string
          first_sent_at?: string | null
          folder_mode?: string
          folder_selection?: NonNullable<Json>
          id?: string
          invited_by?: string | null
          last_sent_at?: string
          manager_user_id?: string | null
          send_count?: number
          source?: string | null
          status?: Database["public"]["Enums"]["invitation_status"]
          talent_name?: string | null
          talent_type?: string | null
          token?: string
          updated_at?: string
        }
        Update: {
          acceptance_unavailable_at?: string | null
          accepted_at?: string | null
          agency_id?: string
          batch_id?: string | null
          created_at?: string
          email?: string
          email_sent_at?: string | null
          expires_at?: string
          first_sent_at?: string | null
          folder_mode?: string
          folder_selection?: NonNullable<Json>
          id?: string
          invited_by?: string | null
          last_sent_at?: string
          manager_user_id?: string | null
          send_count?: number
          source?: string | null
          status?: Database["public"]["Enums"]["invitation_status"]
          talent_name?: string | null
          talent_type?: string | null
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "talent_invitations_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talent_invitations_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "invitation_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      talent_invite_private: {
        Row: {
          agency_id: string
          cancelled_at: string | null
          created_at: string
          declined_at: string | null
          invitation_id: string
          kind: string
          link_id: string | null
          reason: string | null
          requested_at: string
          responded_at: string | null
          state: string
          talent_profile_id: string | null
          talent_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          agency_id: string
          cancelled_at?: string | null
          created_at?: string
          declined_at?: string | null
          invitation_id: string
          kind: string
          link_id?: string | null
          reason?: string | null
          requested_at?: string
          responded_at?: string | null
          state?: string
          talent_profile_id?: string | null
          talent_user_id?: string | null
        }
        Update: {
          agency_id?: string
          cancelled_at?: string | null
          created_at?: string
          declined_at?: string | null
          invitation_id?: string
          kind?: string
          link_id?: string | null
          reason?: string | null
          requested_at?: string
          responded_at?: string | null
          state?: string
          talent_profile_id?: string | null
          talent_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talent_invite_private_invitation_id_fkey"
            columns: ["invitation_id"]
            isOneToOne: true
            referencedRelation: "talent_invitations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talent_invite_private_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "agency_talent_links"
            referencedColumns: ["id"]
          },
        ]
      }
      talent_invoice_payments: {
        Row: {
          amount_cents: number
          created_at: string
          doc_id: string
          id: string
          method: string | null
          notes: string | null
          paid_on: string
          reference: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          doc_id: string
          id?: string
          method?: string | null
          notes?: string | null
          paid_on?: string
          reference?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          doc_id?: string
          id?: string
          method?: string | null
          notes?: string | null
          paid_on?: string
          reference?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "talent_invoice_payments_doc_id_fkey"
            columns: ["doc_id"]
            isOneToOne: false
            referencedRelation: "talent_billing_docs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talent_invoice_payments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      talent_notification_dismissals: {
        Row: {
          dismissed_at: string
          kind: string
          snapshot: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          dismissed_at?: string
          kind: string
          snapshot?: number
          user_id: string
        }
        Update: {
          dismissed_at?: string
          kind?: string
          snapshot?: number
          user_id?: string
        }
        Relationships: []
      }
      talent_notifications: {
        Row: {
          created_at: string
          dedupe_key: string
          detail: string | null
          dismissed_at: string | null
          due_at: string | null
          email_sent_at: string | null
          id: string
          kind: string
          read_at: string | null
          target_id: string | null
          target_type: string | null
          title: string
          tone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dedupe_key: string
          detail?: string | null
          dismissed_at?: string | null
          due_at?: string | null
          email_sent_at?: string | null
          id?: string
          kind: string
          read_at?: string | null
          target_id?: string | null
          target_type?: string | null
          title: string
          tone?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          dedupe_key?: string
          detail?: string | null
          dismissed_at?: string | null
          due_at?: string | null
          email_sent_at?: string | null
          id?: string
          kind?: string
          read_at?: string | null
          target_id?: string | null
          target_type?: string | null
          title?: string
          tone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      talent_plus_grants: {
        Row: {
          ended_by: string | null
          ended_reason: string | null
          ends_at: string | null
          id: string
          reason: string
          set_by: string | null
          starts_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ended_by?: string | null
          ended_reason?: string | null
          ends_at?: string | null
          id?: string
          reason: string
          set_by?: string | null
          starts_at?: string
          user_id: string
        }
        Update: {
          ended_by?: string | null
          ended_reason?: string | null
          ends_at?: string | null
          id?: string
          reason?: string
          set_by?: string | null
          starts_at?: string
          user_id?: string
        }
        Relationships: []
      }
      talent_private_documents: {
        Row: {
          created_at: string
          download_only: boolean
          expires_at: string | null
          expiry_source: string | null
          folder_id: string | null
          folder_source: string | null
          id: string
          mime_type: string | null
          name: string
          notes: string | null
          pending_review: boolean
          quarantine_reason: string | null
          reminder_at: string | null
          size_bytes: number | null
          storage_path: string | null
          updated_at: string
          user_id: string
          validated_at: string | null
          validation_pending_since: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          download_only?: boolean
          expires_at?: string | null
          expiry_source?: string | null
          folder_id?: string | null
          folder_source?: string | null
          id?: string
          mime_type?: string | null
          name: string
          notes?: string | null
          pending_review?: boolean
          quarantine_reason?: string | null
          reminder_at?: string | null
          size_bytes?: number | null
          storage_path?: string | null
          updated_at?: string
          user_id: string
          validated_at?: string | null
          validation_pending_since?: string | null
        }
        Update: {
          created_at?: string
          download_only?: boolean
          expires_at?: string | null
          expiry_source?: string | null
          folder_id?: string | null
          folder_source?: string | null
          id?: string
          mime_type?: string | null
          name?: string
          notes?: string | null
          pending_review?: boolean
          quarantine_reason?: string | null
          reminder_at?: string | null
          size_bytes?: number | null
          storage_path?: string | null
          updated_at?: string
          user_id?: string
          validated_at?: string | null
          validation_pending_since?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talent_private_documents_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "talent_private_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      talent_private_folders: {
        Row: {
          created_at: string
          icon: string | null
          id: string
          name: string
          parent_id: string | null
          removed_at: string | null
          sort_order: number
          tone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          icon?: string | null
          id?: string
          name: string
          parent_id?: string | null
          removed_at?: string | null
          sort_order?: number
          tone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          icon?: string | null
          id?: string
          name?: string
          parent_id?: string | null
          removed_at?: string | null
          sort_order?: number
          tone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "talent_private_folders_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "talent_private_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      talent_profiles: {
        Row: {
          activation_completed_at: string | null
          address_line1: string | null
          address_line2: string | null
          agency_id: string | null
          city: string | null
          country: string | null
          created_at: string
          date_of_birth: string | null
          deleted_at: string | null
          email: string | null
          expiry_notice_days: number
          full_name: string
          id: string
          id_number: string | null
          is_provisional_taxpayer: boolean | null
          is_test: boolean
          notification_prefs: NonNullable<Json>
          pause_note: string | null
          pause_reason: string | null
          paused_at: string | null
          paused_banned: boolean
          paused_by: string | null
          phone_number: string | null
          postal_code: string | null
          province: string | null
          suspended_at: string | null
          suspended_by: string | null
          suspension_note: string | null
          suspension_reason: string | null
          tax_number: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          activation_completed_at?: string | null
          address_line1?: string | null
          address_line2?: string | null
          agency_id?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          date_of_birth?: string | null
          deleted_at?: string | null
          email?: string | null
          expiry_notice_days?: number
          full_name: string
          id?: string
          id_number?: string | null
          is_provisional_taxpayer?: boolean | null
          is_test?: boolean
          notification_prefs?: NonNullable<Json>
          pause_note?: string | null
          pause_reason?: string | null
          paused_at?: string | null
          paused_banned?: boolean
          paused_by?: string | null
          phone_number?: string | null
          postal_code?: string | null
          province?: string | null
          suspended_at?: string | null
          suspended_by?: string | null
          suspension_note?: string | null
          suspension_reason?: string | null
          tax_number?: string | null
          user_id?: string | null
        }
        Update: {
          activation_completed_at?: string | null
          address_line1?: string | null
          address_line2?: string | null
          agency_id?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          date_of_birth?: string | null
          deleted_at?: string | null
          email?: string | null
          expiry_notice_days?: number
          full_name?: string
          id?: string
          id_number?: string | null
          is_provisional_taxpayer?: boolean | null
          is_test?: boolean
          notification_prefs?: NonNullable<Json>
          pause_note?: string | null
          pause_reason?: string | null
          paused_at?: string | null
          paused_banned?: boolean
          paused_by?: string | null
          phone_number?: string | null
          postal_code?: string | null
          province?: string | null
          suspended_at?: string | null
          suspended_by?: string | null
          suspension_note?: string | null
          suspension_reason?: string | null
          tax_number?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talent_profiles_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
        ]
      }
      talent_shared_document_versions: {
        Row: {
          created_at: string
          document_id: string
          id: string
          locked_until: string | null
          mime_type: string | null
          name: string
          quarantine_reason: string | null
          retention_min_years_at_upload: number | null
          retention_rule_id: string | null
          retention_stamped_at: string | null
          retention_years_at_upload: number | null
          size_bytes: number | null
          storage_path: string
          uploaded_by: string | null
          validated_at: string | null
          version_number: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_id: string
          id?: string
          locked_until?: string | null
          mime_type?: string | null
          name: string
          quarantine_reason?: string | null
          retention_min_years_at_upload?: number | null
          retention_rule_id?: string | null
          retention_stamped_at?: string | null
          retention_years_at_upload?: number | null
          size_bytes?: number | null
          storage_path: string
          uploaded_by?: string | null
          validated_at?: string | null
          version_number: number
        }
        Update: {
          created_at?: string
          document_id?: string
          id?: string
          locked_until?: string | null
          mime_type?: string | null
          name?: string
          quarantine_reason?: string | null
          retention_min_years_at_upload?: number | null
          retention_rule_id?: string | null
          retention_stamped_at?: string | null
          retention_years_at_upload?: number | null
          size_bytes?: number | null
          storage_path?: string
          uploaded_by?: string | null
          validated_at?: string | null
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "talent_shared_document_versions_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "talent_shared_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      talent_shared_documents: {
        Row: {
          agency_id: string
          agency_removed_at: string | null
          ai_suggested_expiry: string | null
          ai_suggested_folder: string | null
          contract_client_name: string | null
          contract_currency: string | null
          contract_end_date: string | null
          contract_notes: string | null
          contract_start_date: string | null
          contract_total_cents: number | null
          copied_from_vault_at: string | null
          created_at: string
          current_version_id: string | null
          deleted_at: string | null
          deleted_by: string | null
          expiry_source: string | null
          folder: string
          folder_source: string | null
          id: string
          locked_until: string | null
          mime_type: string | null
          name: string
          originator: string
          pending_review: boolean
          purge_after: string | null
          quarantine_reason: string | null
          reminder_at: string | null
          retention_min_years_at_upload: number | null
          retention_rule_id: string | null
          retention_stamped_at: string | null
          retention_years_at_upload: number | null
          revoked_at: string | null
          shared_with_talent_at: string | null
          sharing_stopped_at: string | null
          sharing_stopped_by: string | null
          size_bytes: number | null
          status: Database["public"]["Enums"]["shared_document_status"]
          storage_path: string | null
          talent_link_id: string | null
          updated_at: string
          uploaded_by: string | null
          validated_at: string | null
          validity_expires_at: string | null
        }
        ComputedFields: never
        Insert: {
          agency_id: string
          agency_removed_at?: string | null
          ai_suggested_expiry?: string | null
          ai_suggested_folder?: string | null
          contract_client_name?: string | null
          contract_currency?: string | null
          contract_end_date?: string | null
          contract_notes?: string | null
          contract_start_date?: string | null
          contract_total_cents?: number | null
          copied_from_vault_at?: string | null
          created_at?: string
          current_version_id?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          expiry_source?: string | null
          folder?: string
          folder_source?: string | null
          id?: string
          locked_until?: string | null
          mime_type?: string | null
          name: string
          originator?: string
          pending_review?: boolean
          purge_after?: string | null
          quarantine_reason?: string | null
          reminder_at?: string | null
          retention_min_years_at_upload?: number | null
          retention_rule_id?: string | null
          retention_stamped_at?: string | null
          retention_years_at_upload?: number | null
          revoked_at?: string | null
          shared_with_talent_at?: string | null
          sharing_stopped_at?: string | null
          sharing_stopped_by?: string | null
          size_bytes?: number | null
          status?: Database["public"]["Enums"]["shared_document_status"]
          storage_path?: string | null
          talent_link_id?: string | null
          updated_at?: string
          uploaded_by?: string | null
          validated_at?: string | null
          validity_expires_at?: string | null
        }
        Update: {
          agency_id?: string
          agency_removed_at?: string | null
          ai_suggested_expiry?: string | null
          ai_suggested_folder?: string | null
          contract_client_name?: string | null
          contract_currency?: string | null
          contract_end_date?: string | null
          contract_notes?: string | null
          contract_start_date?: string | null
          contract_total_cents?: number | null
          copied_from_vault_at?: string | null
          created_at?: string
          current_version_id?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          expiry_source?: string | null
          folder?: string
          folder_source?: string | null
          id?: string
          locked_until?: string | null
          mime_type?: string | null
          name?: string
          originator?: string
          pending_review?: boolean
          purge_after?: string | null
          quarantine_reason?: string | null
          reminder_at?: string | null
          retention_min_years_at_upload?: number | null
          retention_rule_id?: string | null
          retention_stamped_at?: string | null
          retention_years_at_upload?: number | null
          revoked_at?: string | null
          shared_with_talent_at?: string | null
          sharing_stopped_at?: string | null
          sharing_stopped_by?: string | null
          size_bytes?: number | null
          status?: Database["public"]["Enums"]["shared_document_status"]
          storage_path?: string | null
          talent_link_id?: string | null
          updated_at?: string
          uploaded_by?: string | null
          validated_at?: string | null
          validity_expires_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talent_shared_documents_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talent_shared_documents_talent_link_id_fkey"
            columns: ["talent_link_id"]
            isOneToOne: false
            referencedRelation: "agency_talent_links"
            referencedColumns: ["id"]
          },
        ]
      }
      talent_vault_catalogue_categories: {
        Row: {
          created_at: string
          icon: string
          is_starter: boolean
          name: string
          slug: string
          sort_order: number
          tone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          icon: string
          is_starter?: boolean
          name: string
          slug: string
          sort_order: number
          tone: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          icon?: string
          is_starter?: boolean
          name?: string
          slug?: string
          sort_order?: number
          tone?: string
          updated_at?: string
        }
        Relationships: []
      }
      talent_vault_catalogue_subfolders: {
        Row: {
          category_slug: string
          created_at: string
          id: string
          kind: string
          name: string
          parent_name: string | null
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_slug: string
          created_at?: string
          id?: string
          kind?: string
          name: string
          parent_name?: string | null
          sort_order: number
          updated_at?: string
        }
        Update: {
          category_slug?: string
          created_at?: string
          id?: string
          kind?: string
          name?: string
          parent_name?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "talent_vault_catalogue_subfolders_category_slug_fkey"
            columns: ["category_slug"]
            isOneToOne: false
            referencedRelation: "talent_vault_catalogue_categories"
            referencedColumns: ["slug"]
          },
        ]
      }
      tsd_folder_backup_20261023: {
        Row: {
          folder: string | null
          id: string | null
          talent_link_id: string | null
        }
        ComputedFields: never
        Insert: {
          folder?: string | null
          id?: string | null
          talent_link_id?: string | null
        }
        Update: {
          folder?: string | null
          id?: string | null
          talent_link_id?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          is_main_admin: boolean
          permission_level: Database["public"]["Enums"]["admin_permission_level"]
          role: Database["public"]["Enums"]["app_role"]
          suspended: boolean
          suspended_at: string | null
          suspended_by: string | null
          suspended_reason: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_main_admin?: boolean
          permission_level?: Database["public"]["Enums"]["admin_permission_level"]
          role: Database["public"]["Enums"]["app_role"]
          suspended?: boolean
          suspended_at?: string | null
          suspended_by?: string | null
          suspended_reason?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_main_admin?: boolean
          permission_level?: Database["public"]["Enums"]["admin_permission_level"]
          role?: Database["public"]["Enums"]["app_role"]
          suspended?: boolean
          suspended_at?: string | null
          suspended_by?: string | null
          suspended_reason?: string | null
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      admin_loved_one_shares_view: {
        Row: {
          created_at: string | null
          created_by: string | null
          email_sent_at: string | null
          expires_at: string | null
          failed_attempts: number | null
          has_access_code: boolean | null
          id: string | null
          is_active: boolean | null
          is_currently_active: boolean | null
          is_expired: boolean | null
          last_viewed_at: string | null
          locked_at: string | null
          loved_one_email: string | null
          loved_one_name: string | null
          note: string | null
          permission: string | null
          relationship: string | null
          revoked_at: string | null
          scope: Json | null
          share_kind: string | null
          talent_id: string | null
          view_count: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          email_sent_at?: string | null
          expires_at?: string | null
          failed_attempts?: number | null
          has_access_code?: never
          id?: string | null
          is_active?: boolean | null
          is_currently_active?: never
          is_expired?: never
          last_viewed_at?: string | null
          locked_at?: string | null
          loved_one_email?: string | null
          loved_one_name?: string | null
          note?: string | null
          permission?: string | null
          relationship?: string | null
          revoked_at?: string | null
          scope?: Json | null
          share_kind?: string | null
          talent_id?: string | null
          view_count?: number | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          email_sent_at?: string | null
          expires_at?: string | null
          failed_attempts?: number | null
          has_access_code?: never
          id?: string | null
          is_active?: boolean | null
          is_currently_active?: never
          is_expired?: never
          last_viewed_at?: string | null
          locked_at?: string | null
          loved_one_email?: string | null
          loved_one_name?: string | null
          note?: string | null
          permission?: string | null
          relationship?: string | null
          revoked_at?: string | null
          scope?: Json | null
          share_kind?: string | null
          talent_id?: string | null
          view_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "loved_one_shares_talent_id_fkey"
            columns: ["talent_id"]
            isOneToOne: false
            referencedRelation: "talent_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_independent_talent_invitation: {
        Args: { _email: string; _invitation_id: string; _user_id: string }
        Returns: string
      }
      accept_talent_invitation: {
        Args: { _email: string; _invitation_id: string; _user_id: string }
        Returns: string
      }
      account_paused: { Args: { _user_id: string }; Returns: boolean }
      account_read_allowed: { Args: { _user_id: string }; Returns: boolean }
      admin_sign_in_page: {
        Args: {
          _accounts?: string
          _agency?: string
          _as_of?: string
          _direction?: string
          _from: string
          _limit?: number
          _offset?: number
          _population?: string
          _sort?: string
          _to: string
          _type?: string
        }
        Returns: Json
      }
      admin_sign_in_people: {
        Args: {
          _accounts?: string
          _as_of?: string
          _from: string
          _to: string
        }
        Returns: {
          account_type: string
          active_days: number
          agency_ids: string[]
          agency_names: string[]
          average_per_week: number
          days_since_last: number
          dormant: boolean
          first_sign_in: string
          last_sign_in: string
          name: string
          onboarded_at: string
          person_id: string
          sign_ins: number
        }[]
      }
      admin_sign_in_summary: {
        Args: {
          _accounts?: string
          _as_of?: string
          _from: string
          _to: string
        }
        Returns: Json
      }
      agency_is_writable: { Args: { _agency_id: string }; Returns: boolean }
      agency_read_only_until: { Args: { _agency_id: string }; Returns: string }
      agency_staff_can_read: { Args: { _agency_id: string }; Returns: boolean }
      agency_staff_can_write: {
        Args: { _agency_id: string; _user_id: string }
        Returns: boolean
      }
      agency_staff_write_blocked: {
        Args: { _agency_id: string; _user_id: string }
        Returns: boolean
      }
      agency_vault_folder_counts: {
        Args: { _agency_id: string; _talent_link_id: string }
        Returns: {
          doc_count: number
          expiring_count: number
          folder: string
          review_count: number
        }[]
      }
      agency_vault_talent_summary: {
        Args: { _agency_id: string }
        Returns: {
          doc_count: number
          folder_count: number
          review_count: number
          talent_link_id: string
        }[]
      }
      attach_talent_invite_private: {
        Args: { _actor: string; _actor_email?: string; _invitation_id: string }
        Returns: string
      }
      billing_client_address: {
        Args: {
          c: Omit<
            Database["public"]["Tables"]["agency_clients"]["Row"],
            Database["public"]["Tables"]["agency_clients"]["ComputedFields"]
          >
        }
        Returns: string
      }
      bulk_invite_create: {
        Args: {
          _actor: string
          _actor_email: string
          _agency: string
          _counts: Json
          _expiry_days?: number
          _file: string
          _folder_mode?: string
          _folder_selection?: Json
          _kind: string
          _portal: string
          _rows: Json
        }
        Returns: string
      }
      bulk_invite_facts: {
        Args: {
          _agency: string
          _emails: string[]
          _kind: string
          _portal: string
        }
        Returns: {
          account: boolean
          email: string
          invited: boolean
          linked: boolean
          test: boolean
        }[]
      }
      can_access_talent_folder: {
        Args: {
          _restricted: boolean
          _talent_link_id: string
          _user_id: string
        }
        Returns: boolean
      }
      can_admin_edit: { Args: { _user_id: string }; Returns: boolean }
      cancel_link_request: { Args: { _link_id: string }; Returns: string }
      close_talent_invite_private: {
        Args: { _invitation_id: string }
        Returns: string
      }
      compute_document_locked_until: {
        Args: { _doc_id: string }
        Returns: string
      }
      consume_rate_limit: {
        Args: {
          _block_seconds?: number
          _bucket: string
          _max_attempts: number
          _subject: string
          _window_seconds: number
        }
        Returns: {
          allowed: boolean
          remaining: number
          retry_after_seconds: number
        }[]
      }
      current_retention_rule: {
        Args: { _agency_id: string; _doc_id: string; _folder: string }
        Returns: {
          rule_id: string
          years: number
        }[]
      }
      current_user_agency_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      document_setting: { Args: { _name: string }; Returns: number }
      email_centre_audience: {
        Args: { _people: Json; _type: string }
        Returns: Json
      }
      email_centre_decide: {
        Args: { _approve: boolean; _version: string }
        Returns: undefined
      }
      email_centre_message_audience: {
        Args: { _people: Json; _type: string }
        Returns: Json
      }
      email_centre_message_cancel: { Args: { _id: string }; Returns: undefined }
      email_centre_message_create: {
        Args: {
          _content: Json
          _people: Json
          _scheduled?: string
          _template: string
          _type: string
        }
        Returns: Json
      }
      email_centre_message_decide: {
        Args: { _approve: boolean; _id: string }
        Returns: undefined
      }
      email_centre_save_version: {
        Args: { _content: Json; _key: string }
        Returns: string
      }
      email_centre_set_paused: {
        Args: { _paused: boolean }
        Returns: undefined
      }
      email_centre_set_state: {
        Args: { _key: string; _state: string }
        Returns: undefined
      }
      email_preference_token_create: {
        Args: { _purpose: string; _user: string; _valid_days?: number }
        Returns: string
      }
      email_preference_token_redeem: { Args: { _token: string }; Returns: Json }
      email_preferences_apply: {
        Args: {
          _marketing: boolean
          _reminders: boolean
          _source: string
          _user: string
        }
        Returns: Json
      }
      email_preferences_for: { Args: { _user: string }; Returns: Json }
      email_preferences_get: { Args: Record<PropertyKey, never>; Returns: Json }
      email_preferences_set: {
        Args: { _marketing?: boolean; _reminders?: boolean }
        Returns: Json
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      expire_link_requests: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      has_accepted_current_terms: {
        Args: { _doc_type: string; _user_id: string }
        Returns: boolean
      }
      has_agency_role: {
        Args: { _agency_id: string; _role: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      invitation_counts_as_test: {
        Args: { _agency_id: string; _email: string }
        Returns: boolean
      }
      invitation_method: { Args: { _id: string }; Returns: string }
      invitation_method_for: { Args: { _email: string }; Returns: string }
      is_agency_member: {
        Args: { _agency_id: string; _user_id: string }
        Returns: boolean
      }
      is_main_admin: { Args: { _user_id: string }; Returns: boolean }
      is_restricted_folder_name: {
        Args: { _agency_id: string; _folder_name: string }
        Returns: boolean
      }
      is_test_email: { Args: { _email: string }; Returns: boolean }
      list_recently_deleted_documents: {
        Args: { _agency_id: string }
        Returns: {
          deleted_at: string
          deleted_by_email: string
          folder: string
          id: string
          name: string
          purge_after: string
          shared_with_talent: boolean
          talent_name: string
        }[]
      }
      log_document_event: {
        Args: {
          _action: string
          _actor: string
          _doc: Omit<
            Database["public"]["Tables"]["talent_shared_documents"]["Row"],
            Database["public"]["Tables"]["talent_shared_documents"]["ComputedFields"]
          >
          _extra?: Json
        }
        Returns: undefined
      }
      mfa_enforced: { Args: Record<PropertyKey, never>; Returns: boolean }
      mfa_session_ok: { Args: Record<PropertyKey, never>; Returns: boolean }
      mint_billing_doc_number: {
        Args: { _agency_id: string; _kind: string }
        Returns: string
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      my_account_access: { Args: Record<PropertyKey, never>; Returns: Json }
      my_billing_plan: { Args: Record<PropertyKey, never>; Returns: Json }
      my_link_requests: {
        Args: Record<PropertyKey, never>
        Returns: {
          agency_name: string
          expires_at: string
          link_id: string
          requested_at: string
        }[]
      }
      my_plan: { Args: Record<PropertyKey, never>; Returns: Json }
      my_portal_access: { Args: Record<PropertyKey, never>; Returns: Json }
      plan_allowance_rows: {
        Args: { _as_of?: string; _only?: string }
        Returns: {
          ai_fair_use: boolean
          ai_limit: number
          ai_used: number
          at_limit: string[]
          base_plan: string
          cycle_end: string
          cycle_no: number
          cycle_start: string
          free_end: string
          max_file: number
          near: string[]
          next_plan: string
          plan: string
          plus_source: string
          registered_at: string
          shares_limit: number
          shares_used: number
          storage_flagged: boolean
          storage_limit: number
          storage_used: number
          user_id: string
        }[]
      }
      plan_allowances_at: { Args: { _at?: string }; Returns: Json }
      plan_allowances_cancel: { Args: { _id: string }; Returns: undefined }
      plan_allowances_schedule: {
        Args: { _allowances: Json; _effective_from: string; _note?: string }
        Returns: string
      }
      plan_billing_rows: {
        Args: { _as_of?: string; _only?: string }
        Returns: {
          at_limit: string[]
          branding: boolean
          cycle_end: string
          cycle_start: string
          invoices_limit: number
          invoices_used: number
          near: string[]
          plan: string
          quotes_limit: number
          quotes_used: number
          user_id: string
        }[]
      }
      plan_check: { Args: { _action: string; _bytes?: number }; Returns: Json }
      plan_leaving_rows: {
        Args: { _as_of?: string; _only?: string }
        Returns: {
          left_agency_on: string
          moved_to_free_on: string
          user_id: string
        }[]
      }
      plan_note_limit: {
        Args: { _kind: string; _user: string }
        Returns: undefined
      }
      plan_plus_set: {
        Args: { _on: boolean; _reason: string; _user: string }
        Returns: undefined
      }
      post_end_read_only_years: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      provision_talent_folders: {
        Args: {
          _agency_id: string
          _category_names: string[]
          _talent_link_id: string
          _talent_type: string
        }
        Returns: number
      }
      purge_recently_deleted_documents: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      queue_abandoned_private_uploads: {
        Args: { _cutoff: string }
        Returns: number
      }
      queue_abandoned_upload_objects: {
        Args: { _cutoff: string }
        Returns: number
      }
      queue_stale_onboarding_uploads: {
        Args: { _cutoff: string }
        Returns: number
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      recompute_invoice_payment_status: {
        Args: { _doc_id: string }
        Returns: undefined
      }
      reconcile_talent_type_folders: {
        Args: { _new_talent_type: string; _talent_link_id: string }
        Returns: number
      }
      record_completed_sign_in: {
        Args: {
          _device?: string
          _ip?: string
          _new_device?: boolean
          _user_agent?: string
        }
        Returns: boolean
      }
      reopen_talent_invite_private: {
        Args: { _invitation_id: string }
        Returns: string
      }
      reports_ai_usage: { Args: { _as_of?: string }; Returns: Json }
      reports_allowance_history: { Args: { _as_of?: string }; Returns: Json }
      reports_can: { Args: { _permission: string }; Returns: boolean }
      reports_discount_reinstate: {
        Args: { _account_id: string; _kind: string; _reason: string }
        Returns: undefined
      }
      reports_evidence_page: {
        Args: {
          _as_of?: string
          _dataset: string
          _download?: boolean
          _filters: Json
          _from: string
          _limit?: number
          _offset?: number
          _to: string
        }
        Returns: Json
      }
      reports_history_snapshot: {
        Args: { _as_of?: string; _filters: Json; _from: string; _to: string }
        Returns: Json
      }
      reports_launch_offer_config: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      reports_launch_offers: {
        Args: { _as_of?: string }
        Returns: {
          account_id: string
          account_kind: string
          account_name: string
          account_registered_at: string
          discount_status: string
          free_end: string
          free_start: string
          keep_by: string
          offer_group: string
          offer_place: number
          person_id: string
        }[]
      }
      reports_login_history: {
        Args: Record<PropertyKey, never>
        Returns: {
          action: string
          actor_id: string
          created_at: string
          detail: Json
          id: string
          user_agent: string
        }[]
      }
      reports_login_range_complete: {
        Args: { _from: string; _to: string }
        Returns: boolean
      }
      reports_member_set: {
        Args: {
          _account_id: string
          _add: boolean
          _kind: string
          _reason: string
        }
        Returns: undefined
      }
      reports_north_star: {
        Args: { _as_of?: string; _filters: Json; _from: string; _to: string }
        Returns: Json
      }
      reports_options: { Args: Record<PropertyKey, never>; Returns: Json }
      reports_people_page: {
        Args: {
          _as_of?: string
          _direction?: string
          _download?: boolean
          _filters: Json
          _from: string
          _include_emails?: boolean
          _limit?: number
          _offset?: number
          _sort?: string
          _to: string
        }
        Returns: Json
      }
      reports_people_rows: {
        Args: { _as_of?: string; _filters: Json; _from: string; _to: string }
        Returns: Json[]
      }
      reports_person_timeline: {
        Args: {
          _as_of?: string
          _filters: Json
          _from: string
          _offset?: number
          _person_id: string
          _to: string
        }
        Returns: Json
      }
      reports_record_discount_losses: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      reports_set_access: {
        Args: { _role: string; _user_id: string }
        Returns: undefined
      }
      reports_set_channel_spend: {
        Args: { _amount_cents?: number; _channel: string; _month: string }
        Returns: undefined
      }
      reports_set_founding_from: {
        Args: { _date?: string }
        Returns: undefined
      }
      reports_set_plan_price: {
        Args: { _monthly_cents?: number; _plan: string }
        Returns: undefined
      }
      reports_set_targets: {
        Args: { _active_users?: number; _onboarding_rate?: number }
        Returns: undefined
      }
      reports_sheet_clear: { Args: { _reason: string }; Returns: number }
      reports_sheet_import: {
        Args: { _file: string; _replace?: boolean; _rows: Json }
        Returns: Json
      }
      reports_sheet_match: { Args: { _rows: Json }; Returns: Json }
      reports_sheet_preview: { Args: { _rows: Json }; Returns: Json }
      reports_sign_in_summary: {
        Args: {
          _as_of?: string
          _filters: Json
          _from: string
          _prior_from?: string
          _prior_to?: string
          _to: string
        }
        Returns: Json
      }
      request_talent_link: {
        Args: {
          _agency_id: string
          _display_name: string
          _email: string
          _expiry_days?: number
          _talent_type?: string
        }
        Returns: string
      }
      resend_link_request: {
        Args: { _expires_at: string; _link_id: string }
        Returns: string
      }
      reset_rate_limit: {
        Args: { _bucket: string; _subject: string }
        Returns: undefined
      }
      resolve_document_retention_years: {
        Args: { _doc_id: string }
        Returns: number
      }
      respond_link_request: {
        Args: { _accept: boolean; _link_id: string }
        Returns: string
      }
      restore_deleted_document: {
        Args: { _doc_id: string }
        Returns: undefined
      }
      rollback_folder_rename_batch: {
        Args: { _batch_id: string }
        Returns: number
      }
      rollback_folder_taxonomy_rename: {
        Args: { _migration_key?: string }
        Returns: number
      }
      seed_agency_owner_account: {
        Args: {
          _agency_id: string
          _email: string
          _full_name?: string
          _password?: string
        }
        Returns: string
      }
      seed_talent_default_folders: {
        Args: { _user_id: string }
        Returns: undefined
      }
      sign_in_capture_started_at: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      soft_delete_agency_document: {
        Args: { _doc_id: string }
        Returns: string
      }
      stop_sharing_document: { Args: { _doc_id: string }; Returns: undefined }
      storage_path_is_document: { Args: { _path: string }; Returns: boolean }
      sweep_overdue_invoices: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      talent_account_writable: { Args: { _user_id: string }; Returns: boolean }
      talent_billing_access: { Args: { _user: string }; Returns: boolean }
      talent_billing_branding: { Args: { _user: string }; Returns: boolean }
      talent_billing_limit_text: {
        Args: { _cycle_end: string; _kind: string; _limit: number }
        Returns: string
      }
      talent_billing_send_block: { Args: { _doc: string }; Returns: string }
      talent_billing_send_check: { Args: { _doc: string }; Returns: Json }
      talent_can_read_shared_doc: {
        Args: { _link_id: string; _originator: string; _years: number }
        Returns: boolean
      }
      talent_link_closed_at: { Args: { _link_id: string }; Returns: string }
      talent_link_is_ended: {
        Args: { _talent_link_id: string }
        Returns: boolean
      }
      talent_link_read_until: { Args: { _link_id: string }; Returns: string }
      talent_mint_billing_doc_number: {
        Args: { _kind: string }
        Returns: string
      }
      talent_post_end_access_years: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      talent_read_only_until: { Args: { _user_id: string }; Returns: string }
      terms_write_allowed: { Args: { _user_id: string }; Returns: boolean }
      test_email_key: { Args: { _email: string }; Returns: string }
      tv_map_legacy_folder: { Args: { _name: string }; Returns: string }
      validated_storage_object: {
        Args: { _bucket: string; _path: string }
        Returns: boolean
      }
    }
    Enums: {
      admin_permission_level: "view_only" | "agency_support" | "edit"
      agency_invitation_kind: "agency_onboarding" | "staff"
      agency_status:
        | "incomplete"
        | "invited"
        | "accepted"
        | "expired"
        | "declined"
        | "suspended"
      agency_talent_link_status:
        | "active"
        | "invited"
        | "expired"
        | "read_only"
        | "revoked"
        | "needs_review"
        | "ended"
      app_role:
        | "admin"
        | "agency_owner"
        | "agency_member"
        | "talent"
        | "loved_one"
      doc_kind: "quote" | "invoice"
      doc_request_status:
        | "pending"
        | "submitted"
        | "completed"
        | "resubmission_required"
        | "cancelled"
      doc_status:
        | "draft"
        | "sent"
        | "accepted"
        | "paid"
        | "overdue"
        | "cancelled"
        | "declined"
        | "partial"
      invitation_status:
        | "pending"
        | "accepted"
        | "expired"
        | "declined"
        | "revoked"
        | "draft"
      legal_status: "placeholder" | "in_review" | "approved"
      notif_kind:
        | "invite_expiring"
        | "invite_expired"
        | "agency_incomplete"
        | "talent_invite_pending"
        | "suspended_review"
        | "legal_copy_review"
      retention_scope: "folder" | "document"
      shared_document_status: "ai_suggested" | "filed" | "needs_review"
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
      admin_permission_level: ["view_only", "agency_support", "edit"],
      agency_invitation_kind: ["agency_onboarding", "staff"],
      agency_status: [
        "incomplete",
        "invited",
        "accepted",
        "expired",
        "declined",
        "suspended",
      ],
      agency_talent_link_status: [
        "active",
        "invited",
        "expired",
        "read_only",
        "revoked",
        "needs_review",
        "ended",
      ],
      app_role: [
        "admin",
        "agency_owner",
        "agency_member",
        "talent",
        "loved_one",
      ],
      doc_kind: ["quote", "invoice"],
      doc_request_status: [
        "pending",
        "submitted",
        "completed",
        "resubmission_required",
        "cancelled",
      ],
      doc_status: [
        "draft",
        "sent",
        "accepted",
        "paid",
        "overdue",
        "cancelled",
        "declined",
        "partial",
      ],
      invitation_status: [
        "pending",
        "accepted",
        "expired",
        "declined",
        "revoked",
        "draft",
      ],
      legal_status: ["placeholder", "in_review", "approved"],
      notif_kind: [
        "invite_expiring",
        "invite_expired",
        "agency_incomplete",
        "talent_invite_pending",
        "suspended_review",
        "legal_copy_review",
      ],
      retention_scope: ["folder", "document"],
      shared_document_status: ["ai_suggested", "filed", "needs_review"],
    },
  },
} as const
