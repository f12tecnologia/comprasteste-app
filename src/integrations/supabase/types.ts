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
      app_settings: {
        Row: {
          approval_deadline_days: number
          company_name: string
          currency: string
          id: boolean
          logo_url: string | null
          print_footer: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          approval_deadline_days?: number
          company_name?: string
          currency?: string
          id?: boolean
          logo_url?: string | null
          print_footer?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          approval_deadline_days?: number
          company_name?: string
          currency?: string
          id?: boolean
          logo_url?: string | null
          print_footer?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      approval_delegations: {
        Row: {
          active: boolean
          created_at: string
          delegate_id: string
          delegator_id: string
          ends_at: string
          id: string
          note: string | null
          role: Database["public"]["Enums"]["app_role"]
          starts_at: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          delegate_id: string
          delegator_id: string
          ends_at: string
          id?: string
          note?: string | null
          role: Database["public"]["Enums"]["app_role"]
          starts_at?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          delegate_id?: string
          delegator_id?: string
          ends_at?: string
          id?: string
          note?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          starts_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      cities: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          state: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          state: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          state?: string
        }
        Relationships: []
      }
      companies: {
        Row: {
          address: string | null
          created_at: string
          document: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          created_at?: string
          document?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          document?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      departments: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      destinations: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      items: {
        Row: {
          category_id: string | null
          code: string | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          unit: string
          updated_at: string
        }
        Insert: {
          category_id?: string | null
          code?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          unit?: string
          updated_at?: string
        }
        Update: {
          category_id?: string | null
          code?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          link: string | null
          message: string | null
          read_at: string | null
          title: string
          type: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          link?: string | null
          message?: string | null
          read_at?: string | null
          title: string
          type?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          link?: string | null
          message?: string | null
          read_at?: string | null
          title?: string
          type?: string | null
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          department_id: string | null
          email: string
          full_name: string
          id: string
          is_active: boolean
          notifications_enabled: boolean
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          department_id?: string | null
          email: string
          full_name?: string
          id: string
          is_active?: boolean
          notifications_enabled?: boolean
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          department_id?: string | null
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          notifications_enabled?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_department_fk"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      quotation_items: {
        Row: {
          created_at: string
          delivery_days: number | null
          id: string
          notes: string | null
          quantity: number
          quotation_id: string
          solicitation_item_id: string
          total: number | null
          unit_price: number
        }
        Insert: {
          created_at?: string
          delivery_days?: number | null
          id?: string
          notes?: string | null
          quantity?: number
          quotation_id: string
          solicitation_item_id: string
          total?: number | null
          unit_price?: number
        }
        Update: {
          created_at?: string
          delivery_days?: number | null
          id?: string
          notes?: string | null
          quantity?: number
          quotation_id?: string
          solicitation_item_id?: string
          total?: number | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "quotation_items_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: false
            referencedRelation: "quotations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotation_items_solicitation_item_id_fkey"
            columns: ["solicitation_item_id"]
            isOneToOne: false
            referencedRelation: "solicitation_items"
            referencedColumns: ["id"]
          },
        ]
      }
      quotations: {
        Row: {
          created_at: string
          created_by: string
          delivery_days: number | null
          discount: number
          id: string
          is_winner: boolean
          items_total: number
          notes: string | null
          payment_terms: string | null
          shipping_cost: number
          solicitation_id: string
          supplier_id: string
          total: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          delivery_days?: number | null
          discount?: number
          id?: string
          is_winner?: boolean
          items_total?: number
          notes?: string | null
          payment_terms?: string | null
          shipping_cost?: number
          solicitation_id: string
          supplier_id: string
          total?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          delivery_days?: number | null
          discount?: number
          id?: string
          is_winner?: boolean
          items_total?: number
          notes?: string | null
          payment_terms?: string | null
          shipping_cost?: number
          solicitation_id?: string
          supplier_id?: string
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quotations_solicitation_id_fkey"
            columns: ["solicitation_id"]
            isOneToOne: false
            referencedRelation: "solicitations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      receipt_items: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          quantity: number
          receipt_id: string
          solicitation_item_id: string
          stock_item_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          quantity: number
          receipt_id: string
          solicitation_item_id: string
          stock_item_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          quantity?: number
          receipt_id?: string
          solicitation_item_id?: string
          stock_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "receipt_items_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: false
            referencedRelation: "receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipt_items_solicitation_item_id_fkey"
            columns: ["solicitation_item_id"]
            isOneToOne: false
            referencedRelation: "solicitation_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipt_items_stock_item_id_fkey"
            columns: ["stock_item_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["id"]
          },
        ]
      }
      receipts: {
        Row: {
          created_at: string
          id: string
          invoice_number: string | null
          notes: string | null
          received_at: string
          received_by: string
          solicitation_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          invoice_number?: string | null
          notes?: string | null
          received_at?: string
          received_by: string
          solicitation_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          invoice_number?: string | null
          notes?: string | null
          received_at?: string
          received_by?: string
          solicitation_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "receipts_solicitation_id_fkey"
            columns: ["solicitation_id"]
            isOneToOne: false
            referencedRelation: "solicitations"
            referencedColumns: ["id"]
          },
        ]
      }
      solicitation_attachments: {
        Row: {
          created_at: string
          filename: string
          id: string
          kind: string
          mime_type: string | null
          size_bytes: number | null
          solicitation_id: string
          storage_path: string
          uploader_id: string
        }
        Insert: {
          created_at?: string
          filename: string
          id?: string
          kind?: string
          mime_type?: string | null
          size_bytes?: number | null
          solicitation_id: string
          storage_path: string
          uploader_id: string
        }
        Update: {
          created_at?: string
          filename?: string
          id?: string
          kind?: string
          mime_type?: string | null
          size_bytes?: number | null
          solicitation_id?: string
          storage_path?: string
          uploader_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "solicitation_attachments_solicitation_id_fkey"
            columns: ["solicitation_id"]
            isOneToOne: false
            referencedRelation: "solicitations"
            referencedColumns: ["id"]
          },
        ]
      }
      solicitation_comments: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          solicitation_id: string
        }
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          solicitation_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          solicitation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "solicitation_comments_solicitation_id_fkey"
            columns: ["solicitation_id"]
            isOneToOne: false
            referencedRelation: "solicitations"
            referencedColumns: ["id"]
          },
        ]
      }
      solicitation_history: {
        Row: {
          action: string
          actor_id: string | null
          comment: string | null
          created_at: string
          from_status: Database["public"]["Enums"]["solicitation_status"] | null
          id: string
          solicitation_id: string
          to_status: Database["public"]["Enums"]["solicitation_status"] | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          comment?: string | null
          created_at?: string
          from_status?:
            | Database["public"]["Enums"]["solicitation_status"]
            | null
          id?: string
          solicitation_id: string
          to_status?: Database["public"]["Enums"]["solicitation_status"] | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          comment?: string | null
          created_at?: string
          from_status?:
            | Database["public"]["Enums"]["solicitation_status"]
            | null
          id?: string
          solicitation_id?: string
          to_status?: Database["public"]["Enums"]["solicitation_status"] | null
        }
        Relationships: [
          {
            foreignKeyName: "solicitation_history_solicitation_id_fkey"
            columns: ["solicitation_id"]
            isOneToOne: false
            referencedRelation: "solicitations"
            referencedColumns: ["id"]
          },
        ]
      }
      solicitation_items: {
        Row: {
          category_id: string | null
          created_at: string
          description: string
          estimated_total: number | null
          estimated_unit_price: number
          id: string
          item_id: string | null
          notes: string | null
          position: number
          quantity: number
          solicitation_id: string
          unit: string
          updated_at: string
        }
        Insert: {
          category_id?: string | null
          created_at?: string
          description: string
          estimated_total?: number | null
          estimated_unit_price?: number
          id?: string
          item_id?: string | null
          notes?: string | null
          position?: number
          quantity?: number
          solicitation_id: string
          unit?: string
          updated_at?: string
        }
        Update: {
          category_id?: string | null
          created_at?: string
          description?: string
          estimated_total?: number | null
          estimated_unit_price?: number
          id?: string
          item_id?: string | null
          notes?: string | null
          position?: number
          quantity?: number
          solicitation_id?: string
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "solicitation_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitation_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitation_items_solicitation_id_fkey"
            columns: ["solicitation_id"]
            isOneToOne: false
            referencedRelation: "solicitations"
            referencedColumns: ["id"]
          },
        ]
      }
      solicitations: {
        Row: {
          approved_manager_at: string | null
          approved_manager_by: string | null
          approved_purchases_at: string | null
          approved_purchases_by: string | null
          approved_purchases_manager_at: string | null
          approved_purchases_manager_by: string | null
          company_id: string | null
          completed_at: string | null
          created_at: string
          department_id: string | null
          destination_id: string | null
          estimated_total: number
          final_total: number | null
          id: string
          invoice_number: string | null
          justification: string | null
          needed_by: string | null
          number: string
          paid_at: string | null
          paid_by: string | null
          payment_method: string | null
          priority: Database["public"]["Enums"]["solicitation_priority"]
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          requester_id: string
          status: Database["public"]["Enums"]["solicitation_status"]
          submitted_at: string | null
          title: string
          tracking_code: string | null
          updated_at: string
          winning_supplier_id: string | null
        }
        Insert: {
          approved_manager_at?: string | null
          approved_manager_by?: string | null
          approved_purchases_at?: string | null
          approved_purchases_by?: string | null
          approved_purchases_manager_at?: string | null
          approved_purchases_manager_by?: string | null
          company_id?: string | null
          completed_at?: string | null
          created_at?: string
          department_id?: string | null
          destination_id?: string | null
          estimated_total?: number
          final_total?: number | null
          id?: string
          invoice_number?: string | null
          justification?: string | null
          needed_by?: string | null
          number?: string
          paid_at?: string | null
          paid_by?: string | null
          payment_method?: string | null
          priority?: Database["public"]["Enums"]["solicitation_priority"]
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          requester_id: string
          status?: Database["public"]["Enums"]["solicitation_status"]
          submitted_at?: string | null
          title: string
          tracking_code?: string | null
          updated_at?: string
          winning_supplier_id?: string | null
        }
        Update: {
          approved_manager_at?: string | null
          approved_manager_by?: string | null
          approved_purchases_at?: string | null
          approved_purchases_by?: string | null
          approved_purchases_manager_at?: string | null
          approved_purchases_manager_by?: string | null
          company_id?: string | null
          completed_at?: string | null
          created_at?: string
          department_id?: string | null
          destination_id?: string | null
          estimated_total?: number
          final_total?: number | null
          id?: string
          invoice_number?: string | null
          justification?: string | null
          needed_by?: string | null
          number?: string
          paid_at?: string | null
          paid_by?: string | null
          payment_method?: string | null
          priority?: Database["public"]["Enums"]["solicitation_priority"]
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          requester_id?: string
          status?: Database["public"]["Enums"]["solicitation_status"]
          submitted_at?: string | null
          title?: string
          tracking_code?: string | null
          updated_at?: string
          winning_supplier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "solicitations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitations_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitations_destination_id_fkey"
            columns: ["destination_id"]
            isOneToOne: false
            referencedRelation: "destinations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitations_winning_supplier_id_fkey"
            columns: ["winning_supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_items: {
        Row: {
          category_id: string | null
          created_at: string
          id: string
          is_active: boolean
          is_tool: boolean
          item_id: string | null
          location: string | null
          min_quantity: number
          name: string
          notes: string | null
          quantity: number
          sku: string | null
          unit: string
          updated_at: string
        }
        Insert: {
          category_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          is_tool?: boolean
          item_id?: string | null
          location?: string | null
          min_quantity?: number
          name: string
          notes?: string | null
          quantity?: number
          sku?: string | null
          unit?: string
          updated_at?: string
        }
        Update: {
          category_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          is_tool?: boolean
          item_id?: string | null
          location?: string | null
          min_quantity?: number
          name?: string
          notes?: string | null
          quantity?: number
          sku?: string | null
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          loan_id: string | null
          notes: string | null
          quantity: number
          stock_item_id: string
          type: Database["public"]["Enums"]["stock_movement_type"]
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          loan_id?: string | null
          notes?: string | null
          quantity: number
          stock_item_id: string
          type: Database["public"]["Enums"]["stock_movement_type"]
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          loan_id?: string | null
          notes?: string | null
          quantity?: number
          stock_item_id?: string
          type?: Database["public"]["Enums"]["stock_movement_type"]
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_stock_item_id_fkey"
            columns: ["stock_item_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          address: string | null
          created_at: string
          document: string | null
          email: string | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          phone: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          created_at?: string
          document?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          document?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      tool_loans: {
        Row: {
          borrowed_at: string
          borrowed_by: string | null
          borrower_id: string
          created_at: string
          due_at: string | null
          id: string
          notes: string | null
          quantity: number
          returned_at: string | null
          returned_by: string | null
          status: Database["public"]["Enums"]["tool_loan_status"]
          stock_item_id: string
          updated_at: string
        }
        Insert: {
          borrowed_at?: string
          borrowed_by?: string | null
          borrower_id: string
          created_at?: string
          due_at?: string | null
          id?: string
          notes?: string | null
          quantity?: number
          returned_at?: string | null
          returned_by?: string | null
          status?: Database["public"]["Enums"]["tool_loan_status"]
          stock_item_id: string
          updated_at?: string
        }
        Update: {
          borrowed_at?: string
          borrowed_by?: string | null
          borrower_id?: string
          created_at?: string
          due_at?: string | null
          id?: string
          notes?: string | null
          quantity?: number
          returned_at?: string | null
          returned_by?: string | null
          status?: Database["public"]["Enums"]["tool_loan_status"]
          stock_item_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tool_loans_borrower_id_fkey"
            columns: ["borrower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tool_loans_stock_item_id_fkey"
            columns: ["stock_item_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          is_primary: boolean
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_primary?: boolean
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_primary?: boolean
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
      can_view_solicitation: {
        Args: { _requester_id: string; _user_id: string }
        Returns: boolean
      }
      create_receipt: {
        Args: {
          _invoice_number: string
          _items: Json
          _notes: string
          _solicitation_id: string
        }
        Returns: {
          created_at: string
          id: string
          invoice_number: string | null
          notes: string | null
          received_at: string
          received_by: string
          solicitation_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "receipts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_stock_movement: {
        Args: {
          _notes?: string
          _quantity: number
          _stock_item_id: string
          _type: Database["public"]["Enums"]["stock_movement_type"]
        }
        Returns: {
          actor_id: string | null
          created_at: string
          id: string
          loan_id: string | null
          notes: string | null
          quantity: number
          stock_item_id: string
          type: Database["public"]["Enums"]["stock_movement_type"]
        }
        SetofOptions: {
          from: "*"
          to: "stock_movements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_tool_loan: {
        Args: {
          _borrower_id: string
          _due_at: string
          _notes?: string
          _quantity: number
          _stock_item_id: string
        }
        Returns: {
          borrowed_at: string
          borrowed_by: string | null
          borrower_id: string
          created_at: string
          due_at: string | null
          id: string
          notes: string | null
          quantity: number
          returned_at: string | null
          returned_by: string | null
          status: Database["public"]["Enums"]["tool_loan_status"]
          stock_item_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "tool_loans"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      generate_solicitation_number: { Args: never; Returns: string }
      get_my_active_delegated_roles: {
        Args: never
        Returns: {
          delegator_id: string
          ends_at: string
          role: Database["public"]["Enums"]["app_role"]
        }[]
      }
      get_my_roles: {
        Args: never
        Returns: Database["public"]["Enums"]["app_role"][]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      report_summary: {
        Args: {
          _category?: string
          _department?: string
          _from?: string
          _to?: string
        }
        Returns: Json
      }
      return_tool_loan: {
        Args: { _loan_id: string; _notes?: string }
        Returns: {
          borrowed_at: string
          borrowed_by: string | null
          borrower_id: string
          created_at: string
          due_at: string | null
          id: string
          notes: string | null
          quantity: number
          returned_at: string | null
          returned_by: string | null
          status: Database["public"]["Enums"]["tool_loan_status"]
          stock_item_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "tool_loans"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_winning_quotation: {
        Args: { _quotation_id: string }
        Returns: {
          created_at: string
          created_by: string
          delivery_days: number | null
          discount: number
          id: string
          is_winner: boolean
          items_total: number
          notes: string | null
          payment_terms: string | null
          shipping_cost: number
          solicitation_id: string
          supplier_id: string
          total: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "quotations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      solicitation_advance: {
        Args: { _comment?: string; _id: string }
        Returns: {
          approved_manager_at: string | null
          approved_manager_by: string | null
          approved_purchases_at: string | null
          approved_purchases_by: string | null
          approved_purchases_manager_at: string | null
          approved_purchases_manager_by: string | null
          company_id: string | null
          completed_at: string | null
          created_at: string
          department_id: string | null
          destination_id: string | null
          estimated_total: number
          final_total: number | null
          id: string
          invoice_number: string | null
          justification: string | null
          needed_by: string | null
          number: string
          paid_at: string | null
          paid_by: string | null
          payment_method: string | null
          priority: Database["public"]["Enums"]["solicitation_priority"]
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          requester_id: string
          status: Database["public"]["Enums"]["solicitation_status"]
          submitted_at: string | null
          title: string
          tracking_code: string | null
          updated_at: string
          winning_supplier_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "solicitations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      solicitation_cancel: {
        Args: { _id: string; _reason?: string }
        Returns: {
          approved_manager_at: string | null
          approved_manager_by: string | null
          approved_purchases_at: string | null
          approved_purchases_by: string | null
          approved_purchases_manager_at: string | null
          approved_purchases_manager_by: string | null
          company_id: string | null
          completed_at: string | null
          created_at: string
          department_id: string | null
          destination_id: string | null
          estimated_total: number
          final_total: number | null
          id: string
          invoice_number: string | null
          justification: string | null
          needed_by: string | null
          number: string
          paid_at: string | null
          paid_by: string | null
          payment_method: string | null
          priority: Database["public"]["Enums"]["solicitation_priority"]
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          requester_id: string
          status: Database["public"]["Enums"]["solicitation_status"]
          submitted_at: string | null
          title: string
          tracking_code: string | null
          updated_at: string
          winning_supplier_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "solicitations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      solicitation_reject: {
        Args: { _id: string; _reason: string }
        Returns: {
          approved_manager_at: string | null
          approved_manager_by: string | null
          approved_purchases_at: string | null
          approved_purchases_by: string | null
          approved_purchases_manager_at: string | null
          approved_purchases_manager_by: string | null
          company_id: string | null
          completed_at: string | null
          created_at: string
          department_id: string | null
          destination_id: string | null
          estimated_total: number
          final_total: number | null
          id: string
          invoice_number: string | null
          justification: string | null
          needed_by: string | null
          number: string
          paid_at: string | null
          paid_by: string | null
          payment_method: string | null
          priority: Database["public"]["Enums"]["solicitation_priority"]
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          requester_id: string
          status: Database["public"]["Enums"]["solicitation_status"]
          submitted_at: string | null
          title: string
          tracking_code: string | null
          updated_at: string
          winning_supplier_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "solicitations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      solicitation_submit: {
        Args: { _id: string }
        Returns: {
          approved_manager_at: string | null
          approved_manager_by: string | null
          approved_purchases_at: string | null
          approved_purchases_by: string | null
          approved_purchases_manager_at: string | null
          approved_purchases_manager_by: string | null
          company_id: string | null
          completed_at: string | null
          created_at: string
          department_id: string | null
          destination_id: string | null
          estimated_total: number
          final_total: number | null
          id: string
          invoice_number: string | null
          justification: string | null
          needed_by: string | null
          number: string
          paid_at: string | null
          paid_by: string | null
          payment_method: string | null
          priority: Database["public"]["Enums"]["solicitation_priority"]
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          requester_id: string
          status: Database["public"]["Enums"]["solicitation_status"]
          submitted_at: string | null
          title: string
          tracking_code: string | null
          updated_at: string
          winning_supplier_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "solicitations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "solicitante"
        | "gerente"
        | "compras"
        | "gerente_compras"
        | "financeiro"
        | "estoque"
      solicitation_priority: "baixa" | "normal" | "alta" | "urgente"
      solicitation_status:
        | "rascunho"
        | "aguardando_gerente"
        | "aguardando_compras"
        | "aguardando_gerente_compras"
        | "aguardando_comprovante"
        | "aguardando_pagamento"
        | "concluido"
        | "rejeitado"
        | "cancelado"
      stock_movement_type:
        | "entrada"
        | "saida"
        | "ajuste"
        | "emprestimo"
        | "devolucao"
      tool_loan_status: "ativo" | "devolvido" | "atrasado"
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
      app_role: [
        "admin",
        "solicitante",
        "gerente",
        "compras",
        "gerente_compras",
        "financeiro",
        "estoque",
      ],
      solicitation_priority: ["baixa", "normal", "alta", "urgente"],
      solicitation_status: [
        "rascunho",
        "aguardando_gerente",
        "aguardando_compras",
        "aguardando_gerente_compras",
        "aguardando_comprovante",
        "aguardando_pagamento",
        "concluido",
        "rejeitado",
        "cancelado",
      ],
      stock_movement_type: [
        "entrada",
        "saida",
        "ajuste",
        "emprestimo",
        "devolucao",
      ],
      tool_loan_status: ["ativo", "devolvido", "atrasado"],
    },
  },
} as const
