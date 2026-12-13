/**
 * Modular database table types for Prompt 2 platform modules (0010–0015).
 * Intersected into Database["public"]["Tables"] in src/types/database.ts.
 */
export type ModuleTables = {
  // Module A: QR Attendance (0010)
  courses: {
    Row: {
      id: string;
      code: string;
      name: string;
      department_id: string | null;
      credits: number;
      semester: string;
      is_active: boolean;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      code: string;
      name: string;
      department_id?: string | null;
      credits?: number;
      semester?: string;
      is_active?: boolean;
      is_seed?: boolean;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      code?: string;
      name?: string;
      department_id?: string | null;
      credits?: number;
      semester?: string;
      is_active?: boolean;
      is_seed?: boolean;
      updated_at?: string;
    };
    Relationships: [];
  };
  sections: {
    Row: {
      id: string;
      course_id: string;
      name: string;
      faculty_id: string;
      academic_term: string;
      min_attendance_pct: number;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      course_id: string;
      name: string;
      faculty_id: string;
      academic_term?: string;
      min_attendance_pct?: number;
      is_seed?: boolean;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      course_id?: string;
      name?: string;
      faculty_id?: string;
      academic_term?: string;
      min_attendance_pct?: number;
      is_seed?: boolean;
      updated_at?: string;
    };
    Relationships: [];
  };
  enrollments: {
    Row: {
      id: string;
      section_id: string;
      student_id: string;
      enrolled_by: string | null;
      is_seed: boolean;
      created_at: string;
    };
    Insert: {
      id?: string;
      section_id: string;
      student_id: string;
      enrolled_by?: string | null;
      is_seed?: boolean;
      created_at?: string;
    };
    Update: {
      section_id?: string;
      student_id?: string;
      enrolled_by?: string | null;
      is_seed?: boolean;
    };
    Relationships: [];
  };
  class_sessions: {
    Row: {
      id: string;
      section_id: string;
      faculty_id: string;
      location_id: string | null;
      session_date: string;
      starts_at: string;
      ends_at: string;
      status: "open" | "closed";
      require_single_device: boolean;
      topic: string | null;
      closed_at: string | null;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      section_id: string;
      faculty_id: string;
      location_id?: string | null;
      session_date?: string;
      starts_at?: string;
      ends_at: string;
      status?: "open" | "closed";
      require_single_device?: boolean;
      topic?: string | null;
      closed_at?: string | null;
      is_seed?: boolean;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      location_id?: string | null;
      session_date?: string;
      starts_at?: string;
      ends_at?: string;
      status?: "open" | "closed";
      require_single_device?: boolean;
      topic?: string | null;
      closed_at?: string | null;
      is_seed?: boolean;
      updated_at?: string;
    };
    Relationships: [];
  };
  attendance_records: {
    Row: {
      id: string;
      session_id: string;
      student_id: string;
      status: "present" | "absent" | "excused";
      marked_at: string;
      marked_via: "qr" | "manual_override";
      device_fingerprint: string | null;
      override_reason: string | null;
      overridden_by: string | null;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      session_id: string;
      student_id: string;
      status?: "present" | "absent" | "excused";
      marked_at?: string;
      marked_via?: "qr" | "manual_override";
      device_fingerprint?: string | null;
      override_reason?: string | null;
      overridden_by?: string | null;
      is_seed?: boolean;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      status?: "present" | "absent" | "excused";
      marked_at?: string;
      marked_via?: "qr" | "manual_override";
      device_fingerprint?: string | null;
      override_reason?: string | null;
      overridden_by?: string | null;
      is_seed?: boolean;
      updated_at?: string;
    };
    Relationships: [];
  };
};
