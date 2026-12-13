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
  // Module B: Events & Clubs Hub (0011)
  clubs: {
    Row: {
      id: string;
      name: string;
      slug: string;
      description: string;
      category: string;
      faculty_advisor_id: string | null;
      is_active: boolean;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      name: string;
      slug: string;
      description?: string;
      category?: string;
      faculty_advisor_id?: string | null;
      is_active?: boolean;
      is_seed?: boolean;
    };
    Update: {
      name?: string;
      description?: string;
      category?: string;
      is_active?: boolean;
    };
    Relationships: [];
  };
  club_members: {
    Row: {
      id: string;
      club_id: string;
      user_id: string;
      role: "organizer" | "member";
      is_seed: boolean;
      created_at: string;
    };
    Insert: {
      id?: string;
      club_id: string;
      user_id: string;
      role?: "organizer" | "member";
      is_seed?: boolean;
    };
    Update: {
      role?: "organizer" | "member";
    };
    Relationships: [];
  };
  events: {
    Row: {
      id: string;
      club_id: string | null;
      title: string;
      description: string;
      banner_url: string | null;
      location_id: string | null;
      venue_text: string;
      starts_at: string;
      ends_at: string;
      capacity: number;
      status: "draft" | "published" | "cancelled";
      requires_admin_approval: boolean;
      approved_by: string | null;
      created_by: string;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      club_id?: string | null;
      title: string;
      description?: string;
      banner_url?: string | null;
      location_id?: string | null;
      venue_text?: string;
      starts_at: string;
      ends_at: string;
      capacity: number;
      status?: "draft" | "published" | "cancelled";
      requires_admin_approval?: boolean;
      approved_by?: string | null;
      created_by: string;
      is_seed?: boolean;
    };
    Update: {
      title?: string;
      description?: string;
      status?: "draft" | "published" | "cancelled";
      capacity?: number;
      approved_by?: string | null;
    };
    Relationships: [];
  };
  event_rsvps: {
    Row: {
      id: string;
      event_id: string;
      user_id: string;
      status: "confirmed" | "waitlisted" | "cancelled";
      waitlist_position: number | null;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      event_id: string;
      user_id: string;
      status?: "confirmed" | "waitlisted" | "cancelled";
      waitlist_position?: number | null;
      is_seed?: boolean;
    };
    Update: {
      status?: "confirmed" | "waitlisted" | "cancelled";
      waitlist_position?: number | null;
    };
    Relationships: [];
  };
  event_tickets: {
    Row: {
      id: string;
      event_id: string;
      rsvp_id: string;
      user_id: string;
      qr_token: string;
      is_active: boolean;
      is_seed: boolean;
      created_at: string;
    };
    Insert: {
      id?: string;
      event_id: string;
      rsvp_id: string;
      user_id: string;
      qr_token: string;
      is_active?: boolean;
      is_seed?: boolean;
    };
    Update: {
      is_active?: boolean;
    };
    Relationships: [];
  };
  event_checkins: {
    Row: {
      id: string;
      event_id: string;
      user_id: string;
      ticket_id: string | null;
      checked_in_by: string;
      method: "event_ticket" | "digital_id";
      checked_in_at: string;
      is_seed: boolean;
    };
    Insert: {
      id?: string;
      event_id: string;
      user_id: string;
      ticket_id?: string | null;
      checked_in_by: string;
      method?: "event_ticket" | "digital_id";
      is_seed?: boolean;
    };
    Update: {
      method?: "event_ticket" | "digital_id";
    };
    Relationships: [];
  };
  // Module C: Room & Lab Booking + Timetable (0012)
  bookable_resources: {
    Row: {
      id: string;
      location_id: string | null;
      code: string;
      name: string;
      resource_type: "seminar_hall" | "lab" | "classroom" | "sports" | "auditorium";
      capacity: number;
      equipment: string[];
      requires_approval: boolean;
      allowed_roles: string[];
      owner_id: string | null;
      is_active: boolean;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      location_id?: string | null;
      code: string;
      name: string;
      resource_type: "seminar_hall" | "lab" | "classroom" | "sports" | "auditorium";
      capacity: number;
      equipment?: string[];
      requires_approval?: boolean;
      allowed_roles?: string[];
      owner_id?: string | null;
      is_active?: boolean;
      is_seed?: boolean;
    };
    Update: {
      name?: string;
      capacity?: number;
      is_active?: boolean;
    };
    Relationships: [];
  };
  bookings: {
    Row: {
      id: string;
      resource_id: string;
      requester_id: string;
      title: string;
      purpose: string;
      starts_at: string;
      ends_at: string;
      status: "pending" | "approved" | "rejected" | "cancelled";
      rejection_reason: string | null;
      approved_by: string | null;
      recurrence_group_id: string | null;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      resource_id: string;
      requester_id: string;
      title: string;
      purpose?: string;
      starts_at: string;
      ends_at: string;
      status?: "pending" | "approved" | "rejected" | "cancelled";
      rejection_reason?: string | null;
      approved_by?: string | null;
      recurrence_group_id?: string | null;
      is_seed?: boolean;
    };
    Update: {
      status?: "pending" | "approved" | "rejected" | "cancelled";
      rejection_reason?: string | null;
      approved_by?: string | null;
    };
    Relationships: [];
  };
  timetable_entries: {
    Row: {
      id: string;
      resource_id: string;
      weekday: number;
      start_time: string;
      end_time: string;
      course_code: string;
      section_name: string;
      faculty_name: string;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      resource_id: string;
      weekday: number;
      start_time: string;
      end_time: string;
      course_code: string;
      section_name?: string;
      faculty_name?: string;
      is_seed?: boolean;
    };
    Update: {
      weekday?: number;
      start_time?: string;
      end_time?: string;
      course_code?: string;
    };
    Relationships: [];
  };
  // Module D: Permissions & QR Gate Pass (0013)
  request_types: {
    Row: {
      id: string;
      slug: string;
      label: string;
      description: string;
      generates_gate_pass: boolean;
      is_active: boolean;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      slug: string;
      label: string;
      description?: string;
      generates_gate_pass?: boolean;
      is_active?: boolean;
      is_seed?: boolean;
    };
    Update: {
      label?: string;
      is_active?: boolean;
    };
    Relationships: [];
  };
  request_chains: {
    Row: {
      id: string;
      request_type_id: string;
      step_order: number;
      approver_role: "student" | "faculty" | "warden" | "staff" | "security" | "admin";
      is_optional: boolean;
      is_seed: boolean;
      created_at: string;
    };
    Insert: {
      id?: string;
      request_type_id: string;
      step_order: number;
      approver_role: "student" | "faculty" | "warden" | "staff" | "security" | "admin";
      is_optional?: boolean;
      is_seed?: boolean;
    };
    Update: {
      approver_role?: "student" | "faculty" | "warden" | "staff" | "security" | "admin";
    };
    Relationships: [];
  };
  requests: {
    Row: {
      id: string;
      request_code: string;
      request_type_id: string;
      requester_id: string;
      reason: string;
      starts_at: string;
      ends_at: string;
      attachment_url: string | null;
      status: "pending" | "in_review" | "approved" | "rejected" | "cancelled";
      current_step_order: number;
      gate_pass_token: string | null;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      request_code: string;
      request_type_id: string;
      requester_id: string;
      reason: string;
      starts_at: string;
      ends_at: string;
      attachment_url?: string | null;
      status?: "pending" | "in_review" | "approved" | "rejected" | "cancelled";
      current_step_order?: number;
      gate_pass_token?: string | null;
      is_seed?: boolean;
    };
    Update: {
      status?: "pending" | "in_review" | "approved" | "rejected" | "cancelled";
      current_step_order?: number;
      gate_pass_token?: string | null;
    };
    Relationships: [];
  };
  request_steps: {
    Row: {
      id: string;
      request_id: string;
      step_order: number;
      approver_role: "student" | "faculty" | "warden" | "staff" | "security" | "admin";
      status: "pending" | "approved" | "rejected";
      actor_id: string | null;
      comment: string | null;
      acted_at: string | null;
      is_seed: boolean;
    };
    Insert: {
      id?: string;
      request_id: string;
      step_order: number;
      approver_role: "student" | "faculty" | "warden" | "staff" | "security" | "admin";
      status?: "pending" | "approved" | "rejected";
      actor_id?: string | null;
      comment?: string | null;
      acted_at?: string | null;
      is_seed?: boolean;
    };
    Update: {
      status?: "pending" | "approved" | "rejected";
      actor_id?: string | null;
      comment?: string | null;
      acted_at?: string | null;
    };
    Relationships: [];
  };
  gate_logs: {
    Row: {
      id: string;
      request_id: string | null;
      student_id: string;
      direction: "exit" | "entry";
      scanned_by: string;
      method: "gate_pass_qr" | "digital_id";
      logged_at: string;
      notes: string | null;
      is_seed: boolean;
    };
    Insert: {
      id?: string;
      request_id?: string | null;
      student_id: string;
      direction: "exit" | "entry";
      scanned_by: string;
      method?: "gate_pass_qr" | "digital_id";
      notes?: string | null;
      is_seed?: boolean;
    };
    Update: {
      notes?: string | null;
    };
    Relationships: [];
  };
  // Module E: Visitor Management (0014)
  visitors: {
    Row: {
      id: string;
      full_name: string;
      phone: string;
      id_document_ref: string | null;
      is_blacklisted: boolean;
      blacklist_reason: string | null;
      blacklisted_by: string | null;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      full_name: string;
      phone: string;
      id_document_ref?: string | null;
      is_blacklisted?: boolean;
      blacklist_reason?: string | null;
      blacklisted_by?: string | null;
      is_seed?: boolean;
    };
    Update: {
      full_name?: string;
      is_blacklisted?: boolean;
      blacklist_reason?: string | null;
      blacklisted_by?: string | null;
    };
    Relationships: [];
  };
  visitor_passes: {
    Row: {
      id: string;
      visitor_id: string;
      host_id: string;
      purpose: string;
      vehicle_number: string | null;
      expected_start: string;
      expected_end: string;
      pass_type: "pre_registered" | "walk_in";
      host_approval_status: "approved" | "pending" | "denied";
      qr_token: string;
      status: "scheduled" | "checked_in" | "checked_out" | "denied" | "cancelled";
      created_by: string;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      visitor_id: string;
      host_id: string;
      purpose: string;
      vehicle_number?: string | null;
      expected_start: string;
      expected_end: string;
      pass_type?: "pre_registered" | "walk_in";
      host_approval_status?: "approved" | "pending" | "denied";
      qr_token: string;
      status?: "scheduled" | "checked_in" | "checked_out" | "denied" | "cancelled";
      created_by: string;
      is_seed?: boolean;
    };
    Update: {
      host_approval_status?: "approved" | "pending" | "denied";
      status?: "scheduled" | "checked_in" | "checked_out" | "denied" | "cancelled";
    };
    Relationships: [];
  };
  visitor_logs: {
    Row: {
      id: string;
      pass_id: string;
      visitor_id: string;
      action: "entry" | "exit";
      recorded_by: string;
      logged_at: string;
      notes: string | null;
      is_seed: boolean;
    };
    Insert: {
      id?: string;
      pass_id: string;
      visitor_id: string;
      action: "entry" | "exit";
      recorded_by: string;
      notes?: string | null;
      is_seed?: boolean;
    };
    Update: {
      notes?: string | null;
    };
    Relationships: [];
  };
  // Module F: Emergency SOS (0015)
  sos_events: {
    Row: {
      id: string;
      user_id: string;
      status: "triggered" | "acknowledged" | "responding" | "resolved" | "cancelled" | "false_alarm";
      building_label: string;
      initial_lat: number | null;
      initial_lng: number | null;
      live_lat: number | null;
      live_lng: number | null;
      message: string;
      responder_id: string | null;
      is_false_alarm: boolean;
      resolved_at: string | null;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      user_id: string;
      status?: "triggered" | "acknowledged" | "responding" | "resolved" | "cancelled" | "false_alarm";
      building_label?: string;
      initial_lat?: number | null;
      initial_lng?: number | null;
      live_lat?: number | null;
      live_lng?: number | null;
      message?: string;
      responder_id?: string | null;
      is_false_alarm?: boolean;
      is_seed?: boolean;
    };
    Update: {
      status?: "triggered" | "acknowledged" | "responding" | "resolved" | "cancelled" | "false_alarm";
      live_lat?: number | null;
      live_lng?: number | null;
      responder_id?: string | null;
      is_false_alarm?: boolean;
      resolved_at?: string | null;
    };
    Relationships: [];
  };
  sos_response_logs: {
    Row: {
      id: string;
      sos_event_id: string;
      actor_id: string;
      action: string;
      note: string;
      is_seed: boolean;
      created_at: string;
    };
    Insert: {
      id?: string;
      sos_event_id: string;
      actor_id: string;
      action: string;
      note?: string;
      is_seed?: boolean;
    };
    Update: {
      note?: string;
    };
    Relationships: [];
  };
};
