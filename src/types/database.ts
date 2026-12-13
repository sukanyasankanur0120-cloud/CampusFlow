import type { ModuleTables } from "./database-modules";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      app_settings: {
        Row: {
          created_at: string;
          description: string | null;
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: Json;
        };
        Insert: {
          created_at?: string;
          description?: string | null;
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value: Json;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: Json;
        };
        Relationships: [];
      };
      complaint_supports: {
        Row: {
          complaint_id: string;
          created_at: string;
          id: string;
          is_seed: boolean;
          user_id: string;
        };
        Insert: {
          complaint_id: string;
          created_at?: string;
          id?: string;
          is_seed?: boolean;
          user_id: string;
        };
        Update: {
          complaint_id?: string;
          created_at?: string;
          id?: string;
          is_seed?: boolean;
          user_id?: string;
        };
        Relationships: [];
      };
      announcements: {
        Row: {
          body: string;
          created_at: string;
          created_by: string;
          department_id: string | null;
          expires_at: string | null;
          id: string;
          is_active: boolean;
          is_pinned: boolean;
          is_seed: boolean;
          target_role: Database["public"]["Enums"]["user_role"] | null;
          title: string;
          updated_at: string;
        };
        Insert: {
          body: string;
          created_at?: string;
          created_by: string;
          department_id?: string | null;
          expires_at?: string | null;
          id?: string;
          is_active?: boolean;
          is_pinned?: boolean;
          is_seed?: boolean;
          target_role?: Database["public"]["Enums"]["user_role"] | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          created_by?: string;
          department_id?: string | null;
          expires_at?: string | null;
          id?: string;
          is_active?: boolean;
          is_pinned?: boolean;
          is_seed?: boolean;
          target_role?: Database["public"]["Enums"]["user_role"] | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "announcements_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "announcements_department_id_fkey";
            columns: ["department_id"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["id"];
          },
        ];
      };
      assignments: {
        Row: {
          accepted_at: string | null;
          assigned_at: string;
          assigned_by: string;
          complaint_id: string;
          completed_at: string | null;
          created_at: string;
          id: string;
          is_active: boolean;
          is_seed: boolean;
          rejected_at: string | null;
          rejection_reason: string | null;
          staff_id: string;
          status: Database["public"]["Enums"]["assignment_status"];
          updated_at: string;
        };
        Insert: {
          accepted_at?: string | null;
          assigned_at?: string;
          assigned_by: string;
          complaint_id: string;
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          is_seed?: boolean;
          rejected_at?: string | null;
          rejection_reason?: string | null;
          staff_id: string;
          status?: Database["public"]["Enums"]["assignment_status"];
          updated_at?: string;
        };
        Update: {
          accepted_at?: string | null;
          assigned_at?: string;
          assigned_by?: string;
          complaint_id?: string;
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          is_seed?: boolean;
          rejected_at?: string | null;
          rejection_reason?: string | null;
          staff_id?: string;
          status?: Database["public"]["Enums"]["assignment_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assignments_assigned_by_fkey";
            columns: ["assigned_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assignments_complaint_id_fkey";
            columns: ["complaint_id"];
            isOneToOne: false;
            referencedRelation: "complaints";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assignments_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          entity_id: string | null;
          entity_type: string;
          id: string;
          ip_address: string | null;
          is_seed: boolean;
          new_data: Json | null;
          old_data: Json | null;
          user_agent: string | null;
        };
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type: string;
          id?: string;
          ip_address?: string | null;
          is_seed?: boolean;
          new_data?: Json | null;
          old_data?: Json | null;
          user_agent?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: string;
          id?: string;
          ip_address?: string | null;
          is_seed?: boolean;
          new_data?: Json | null;
          old_data?: Json | null;
          user_agent?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      comments: {
        Row: {
          author_id: string;
          body: string;
          complaint_id: string;
          created_at: string;
          id: string;
          is_internal: boolean;
          is_seed: boolean;
          updated_at: string;
        };
        Insert: {
          author_id: string;
          body: string;
          complaint_id: string;
          created_at?: string;
          id?: string;
          is_internal?: boolean;
          is_seed?: boolean;
          updated_at?: string;
        };
        Update: {
          author_id?: string;
          body?: string;
          complaint_id?: string;
          created_at?: string;
          id?: string;
          is_internal?: boolean;
          is_seed?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "comments_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "comments_complaint_id_fkey";
            columns: ["complaint_id"];
            isOneToOne: false;
            referencedRelation: "complaints";
            referencedColumns: ["id"];
          },
        ];
      };
      complaint_categories: {
        Row: {
          created_at: string;
          default_department_id: string | null;
          default_sla_hours: number;
          description: string | null;
          is_active: boolean;
          is_seed: boolean;
          label: string;
          slug: Database["public"]["Enums"]["complaint_category"];
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          default_department_id?: string | null;
          default_sla_hours?: number;
          description?: string | null;
          is_active?: boolean;
          is_seed?: boolean;
          label: string;
          slug: Database["public"]["Enums"]["complaint_category"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          default_department_id?: string | null;
          default_sla_hours?: number;
          description?: string | null;
          is_active?: boolean;
          is_seed?: boolean;
          label?: string;
          slug?: Database["public"]["Enums"]["complaint_category"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "complaint_categories_default_department_id_fkey";
            columns: ["default_department_id"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["id"];
          },
        ];
      };
      complaint_images: {
        Row: {
          caption: string | null;
          complaint_id: string;
          created_at: string;
          file_size_bytes: number;
          id: string;
          image_type: Database["public"]["Enums"]["complaint_image_type"];
          is_seed: boolean;
          mime_type: string;
          storage_bucket: string;
          storage_path: string;
          uploaded_by: string;
        };
        Insert: {
          caption?: string | null;
          complaint_id: string;
          created_at?: string;
          file_size_bytes: number;
          id?: string;
          image_type: Database["public"]["Enums"]["complaint_image_type"];
          is_seed?: boolean;
          mime_type: string;
          storage_bucket: string;
          storage_path: string;
          uploaded_by: string;
        };
        Update: {
          caption?: string | null;
          complaint_id?: string;
          created_at?: string;
          file_size_bytes?: number;
          id?: string;
          image_type?: Database["public"]["Enums"]["complaint_image_type"];
          is_seed?: boolean;
          mime_type?: string;
          storage_bucket?: string;
          storage_path?: string;
          uploaded_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "complaint_images_complaint_id_fkey";
            columns: ["complaint_id"];
            isOneToOne: false;
            referencedRelation: "complaints";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "complaint_images_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      complaints: {
        Row: {
          ai_suggested_category: Database["public"]["Enums"]["complaint_category"] | null;
          ai_suggested_priority: Database["public"]["Enums"]["complaint_priority"] | null;
          category: Database["public"]["Enums"]["complaint_category"];
          created_at: string;
          department_id: string | null;
          description: string;
          duplicate_of: string | null;
          id: string;
          is_anonymous?: boolean;
          is_seed: boolean;
          location_id: string;
          priority: Database["public"]["Enums"]["complaint_priority"];
          reporter_id: string;
          resolved_at: string | null;
          sla_due_at: string | null;
          sla_escalated_at?: string | null;
          status: Database["public"]["Enums"]["complaint_status"];
          support_count?: number;
          ticket_id: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          ai_suggested_category?: Database["public"]["Enums"]["complaint_category"] | null;
          ai_suggested_priority?: Database["public"]["Enums"]["complaint_priority"] | null;
          category: Database["public"]["Enums"]["complaint_category"];
          created_at?: string;
          department_id?: string | null;
          description: string;
          duplicate_of?: string | null;
          id?: string;
          is_anonymous?: boolean;
          is_seed?: boolean;
          location_id: string;
          priority?: Database["public"]["Enums"]["complaint_priority"];
          reporter_id: string;
          resolved_at?: string | null;
          sla_due_at?: string | null;
          sla_escalated_at?: string | null;
          status?: Database["public"]["Enums"]["complaint_status"];
          support_count?: number;
          ticket_id?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          ai_suggested_category?: Database["public"]["Enums"]["complaint_category"] | null;
          ai_suggested_priority?: Database["public"]["Enums"]["complaint_priority"] | null;
          category?: Database["public"]["Enums"]["complaint_category"];
          created_at?: string;
          department_id?: string | null;
          description?: string;
          duplicate_of?: string | null;
          id?: string;
          is_anonymous?: boolean;
          is_seed?: boolean;
          location_id?: string;
          priority?: Database["public"]["Enums"]["complaint_priority"];
          reporter_id?: string;
          resolved_at?: string | null;
          sla_due_at?: string | null;
          sla_escalated_at?: string | null;
          status?: Database["public"]["Enums"]["complaint_status"];
          support_count?: number;
          ticket_id?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "complaints_department_id_fkey";
            columns: ["department_id"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "complaints_duplicate_of_fkey";
            columns: ["duplicate_of"];
            isOneToOne: false;
            referencedRelation: "complaints";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "complaints_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "complaints_reporter_id_fkey";
            columns: ["reporter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      departments: {
        Row: {
          code: string;
          contact_email: string | null;
          created_at: string;
          description: string | null;
          id: string;
          is_active: boolean;
          is_seed: boolean;
          name: string;
          updated_at: string;
        };
        Insert: {
          code: string;
          contact_email?: string | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          is_seed?: boolean;
          name: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          contact_email?: string | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          is_seed?: boolean;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      feedback: {
        Row: {
          comment: string | null;
          complaint_id: string;
          created_at: string;
          id: string;
          is_seed: boolean;
          rating: number;
          submitted_by: string;
          updated_at: string;
        };
        Insert: {
          comment?: string | null;
          complaint_id: string;
          created_at?: string;
          id?: string;
          is_seed?: boolean;
          rating: number;
          submitted_by: string;
          updated_at?: string;
        };
        Update: {
          comment?: string | null;
          complaint_id?: string;
          created_at?: string;
          id?: string;
          is_seed?: boolean;
          rating?: number;
          submitted_by?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "feedback_complaint_id_fkey";
            columns: ["complaint_id"];
            isOneToOne: true;
            referencedRelation: "complaints";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "feedback_submitted_by_fkey";
            columns: ["submitted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      locations: {
        Row: {
          building: string;
          code: string;
          created_at: string;
          department_id: string | null;
          description: string | null;
          floor: string;
          id: string;
          is_active: boolean;
          is_seed: boolean;
          name: string;
          room: string;
          type: Database["public"]["Enums"]["location_type"];
          updated_at: string;
        };
        Insert: {
          building: string;
          code: string;
          created_at?: string;
          department_id?: string | null;
          description?: string | null;
          floor: string;
          id?: string;
          is_active?: boolean;
          is_seed?: boolean;
          name: string;
          room: string;
          type: Database["public"]["Enums"]["location_type"];
          updated_at?: string;
        };
        Update: {
          building?: string;
          code?: string;
          created_at?: string;
          department_id?: string | null;
          description?: string | null;
          floor?: string;
          id?: string;
          is_active?: boolean;
          is_seed?: boolean;
          name?: string;
          room?: string;
          type?: Database["public"]["Enums"]["location_type"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "locations_department_id_fkey";
            columns: ["department_id"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          complaint_id: string | null;
          created_at: string;
          id: string;
          is_read: boolean;
          is_seed: boolean;
          link: string | null;
          message: string;
          read_at: string | null;
          title: string;
          type: Database["public"]["Enums"]["notification_type"];
          user_id: string;
        };
        Insert: {
          complaint_id?: string | null;
          created_at?: string;
          id?: string;
          is_read?: boolean;
          is_seed?: boolean;
          link?: string | null;
          message: string;
          read_at?: string | null;
          title: string;
          type: Database["public"]["Enums"]["notification_type"];
          user_id: string;
        };
        Update: {
          complaint_id?: string | null;
          created_at?: string;
          id?: string;
          is_read?: boolean;
          is_seed?: boolean;
          link?: string | null;
          message?: string;
          read_at?: string | null;
          title?: string;
          type?: Database["public"]["Enums"]["notification_type"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_complaint_id_fkey";
            columns: ["complaint_id"];
            isOneToOne: false;
            referencedRelation: "complaints";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          approval_status: Database["public"]["Enums"]["approval_status"];
          avatar_url: string | null;
          campus_id_token?: string | null;
          created_at: string;
          department_id: string | null;
          email: string;
          full_name: string;
          hostel_block?: string | null;
          id: string;
          is_active: boolean;
          is_seed: boolean;
          phone: string | null;
          requested_role: Database["public"]["Enums"]["user_role"];
          role: Database["public"]["Enums"]["user_role"];
          roll_or_employee_id: string | null;
          updated_at: string;
        };
        Insert: {
          approval_status?: Database["public"]["Enums"]["approval_status"];
          avatar_url?: string | null;
          campus_id_token?: string | null;
          created_at?: string;
          department_id?: string | null;
          email: string;
          full_name: string;
          hostel_block?: string | null;
          id: string;
          is_active?: boolean;
          is_seed?: boolean;
          phone?: string | null;
          requested_role?: Database["public"]["Enums"]["user_role"];
          role?: Database["public"]["Enums"]["user_role"];
          roll_or_employee_id?: string | null;
          updated_at?: string;
        };
        Update: {
          approval_status?: Database["public"]["Enums"]["approval_status"];
          avatar_url?: string | null;
          campus_id_token?: string | null;
          created_at?: string;
          department_id?: string | null;
          email?: string;
          full_name?: string;
          hostel_block?: string | null;
          id?: string;
          is_active?: boolean;
          is_seed?: boolean;
          phone?: string | null;
          requested_role?: Database["public"]["Enums"]["user_role"];
          role?: Database["public"]["Enums"]["user_role"];
          roll_or_employee_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_department_id_fkey";
            columns: ["department_id"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["id"];
          },
        ];
      };
      qr_codes: {
        Row: {
          active: boolean;
          created_at: string;
          created_by: string | null;
          id: string;
          is_seed: boolean;
          location_id: string;
          scan_count: number;
          token: string;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_seed?: boolean;
          location_id: string;
          scan_count?: number;
          token: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_seed?: boolean;
          location_id?: string;
          scan_count?: number;
          token?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "qr_codes_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "qr_codes_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
        ];
      };
      status_history: {
        Row: {
          changed_by: string | null;
          complaint_id: string;
          created_at: string;
          from_status: Database["public"]["Enums"]["complaint_status"] | null;
          id: string;
          is_seed: boolean;
          note: string | null;
          to_status: Database["public"]["Enums"]["complaint_status"];
        };
        Insert: {
          changed_by?: string | null;
          complaint_id: string;
          created_at?: string;
          from_status?: Database["public"]["Enums"]["complaint_status"] | null;
          id?: string;
          is_seed?: boolean;
          note?: string | null;
          to_status: Database["public"]["Enums"]["complaint_status"];
        };
        Update: {
          changed_by?: string | null;
          complaint_id?: string;
          created_at?: string;
          from_status?: Database["public"]["Enums"]["complaint_status"] | null;
          id?: string;
          is_seed?: boolean;
          note?: string | null;
          to_status?: Database["public"]["Enums"]["complaint_status"];
        };
        Relationships: [
          {
            foreignKeyName: "status_history_changed_by_fkey";
            columns: ["changed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "status_history_complaint_id_fkey";
            columns: ["complaint_id"];
            isOneToOne: false;
            referencedRelation: "complaints";
            referencedColumns: ["id"];
          },
        ];
      };
    } & ModuleTables;
    Views: {
      [_ in never]: never;
    };
    Functions: {
      can_access_complaint: {
        Args: { p_complaint_id: string };
        Returns: boolean;
      };
      current_user_approval_status: {
        Args: Record<PropertyKey, never>;
        Returns: Database["public"]["Enums"]["approval_status"];
      };
      current_user_department_id: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      current_user_role: {
        Args: Record<PropertyKey, never>;
        Returns: Database["public"]["Enums"]["user_role"];
      };
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_approved_faculty: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_staff: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_staff_assigned_to_complaint: {
        Args: { p_complaint_id: string };
        Returns: boolean;
      };
      try_parse_uuid: {
        Args: { p_text: string };
        Returns: string;
      };
    };
    Enums: {
      approval_status: "approved" | "pending" | "rejected";
      assignment_status: "pending" | "accepted" | "rejected" | "reassigned" | "completed";
      complaint_category:
        | "electrical"
        | "plumbing"
        | "it_network"
        | "cleanliness"
        | "furniture"
        | "hvac"
        | "safety_security"
        | "hostel"
        | "academic_infra"
        | "other";
      complaint_image_type: "reporter_evidence" | "resolution_proof";
      complaint_priority: "low" | "medium" | "high" | "critical";
      complaint_status:
        | "submitted"
        | "under_review"
        | "assigned"
        | "accepted"
        | "in_progress"
        | "resolved"
        | "verified"
        | "closed"
        | "rejected"
        | "reopened";
      location_type:
        | "classroom"
        | "lab"
        | "hostel"
        | "library"
        | "canteen"
        | "washroom"
        | "parking"
        | "auditorium"
        | "office"
        | "corridor"
        | "sports"
        | "other";
      notification_type:
        | "complaint_created"
        | "status_changed"
        | "assigned"
        | "assignment_accepted"
        | "assignment_rejected"
        | "comment_added"
        | "announcement"
        | "sla_warning"
        | "feedback_received"
        | "account_approved"
        | "attendance_low_warning"
        | "attendance_override"
        | "event_rsvp"
        | "event_waitlist_promoted"
        | "event_reminder"
        | "booking_status"
        | "permission_step"
        | "gate_overstay"
        | "visitor_arrival"
        | "visitor_approval_request"
        | "sos_alert";
      user_role: "student" | "faculty" | "warden" | "staff" | "security" | "admin";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type TablesInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];
export type Enums<T extends keyof Database["public"]["Enums"]> =
  Database["public"]["Enums"][T];
