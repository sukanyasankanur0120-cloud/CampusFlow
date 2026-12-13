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
  // Module G: Lost & Found (0016)
  lost_found_items: {
    Row: {
      id: string;
      item_type: "lost" | "found";
      category: string;
      title: string;
      description: string;
      building: string;
      location_detail: string;
      item_date: string;
      photo_urls: string[];
      verification_question: string | null;
      verification_secret: string | null;
      status: "open" | "matched" | "claimed" | "returned" | "archived";
      reporter_id: string;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      item_type: "lost" | "found";
      category?: string;
      title: string;
      description: string;
      building: string;
      location_detail?: string;
      item_date?: string;
      photo_urls?: string[];
      verification_question?: string | null;
      verification_secret?: string | null;
      status?: "open" | "matched" | "claimed" | "returned" | "archived";
      reporter_id: string;
      is_seed?: boolean;
    };
    Update: {
      status?: "open" | "matched" | "claimed" | "returned" | "archived";
    };
    Relationships: [];
  };
  lost_found_matches: {
    Row: {
      id: string;
      lost_item_id: string;
      found_item_id: string;
      score: number;
      reason: string;
      ai_generated: boolean;
      status: "suggested" | "dismissed" | "confirmed";
      is_seed: boolean;
      created_at: string;
    };
    Insert: {
      id?: string;
      lost_item_id: string;
      found_item_id: string;
      score: number;
      reason?: string;
      ai_generated?: boolean;
      status?: "suggested" | "dismissed" | "confirmed";
      is_seed?: boolean;
    };
    Update: {
      status?: "suggested" | "dismissed" | "confirmed";
    };
    Relationships: [];
  };
  lost_found_claims: {
    Row: {
      id: string;
      item_id: string;
      claimant_id: string;
      verification_answer: string;
      status: "pending" | "approved" | "rejected";
      reviewed_by: string | null;
      review_note: string | null;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      item_id: string;
      claimant_id: string;
      verification_answer: string;
      status?: "pending" | "approved" | "rejected";
      reviewed_by?: string | null;
      review_note?: string | null;
      is_seed?: boolean;
    };
    Update: {
      status?: "pending" | "approved" | "rejected";
      reviewed_by?: string | null;
      review_note?: string | null;
    };
    Relationships: [];
  };
  // Module H: Campus Marketplace (0017)
  marketplace_listings: {
    Row: {
      id: string;
      seller_id: string;
      listing_type: "sell" | "lend" | "free";
      category: "books" | "lab_coats" | "calculators" | "electronics" | "other";
      title: string;
      description: string;
      price_inr: number;
      condition: "new" | "like_new" | "good" | "fair";
      tags: string[];
      photo_urls: string[];
      status: "active" | "reserved" | "sold" | "hidden";
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      seller_id: string;
      listing_type: "sell" | "lend" | "free";
      category: "books" | "lab_coats" | "calculators" | "electronics" | "other";
      title: string;
      description?: string;
      price_inr?: number;
      condition?: "new" | "like_new" | "good" | "fair";
      tags?: string[];
      photo_urls?: string[];
      status?: "active" | "reserved" | "sold" | "hidden";
      is_seed?: boolean;
    };
    Update: {
      status?: "active" | "reserved" | "sold" | "hidden";
    };
    Relationships: [];
  };
  marketplace_interests: {
    Row: {
      id: string;
      listing_id: string;
      buyer_id: string;
      message: string;
      status: "pending" | "accepted" | "declined";
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      listing_id: string;
      buyer_id: string;
      message?: string;
      status?: "pending" | "accepted" | "declined";
      is_seed?: boolean;
    };
    Update: {
      status?: "pending" | "accepted" | "declined";
    };
    Relationships: [];
  };
  marketplace_messages: {
    Row: {
      id: string;
      interest_id: string;
      sender_id: string;
      body: string;
      is_seed: boolean;
      created_at: string;
    };
    Insert: {
      id?: string;
      interest_id: string;
      sender_id: string;
      body: string;
      is_seed?: boolean;
    };
    Update: {
      body?: string;
    };
    Relationships: [];
  };
  marketplace_reports: {
    Row: {
      id: string;
      listing_id: string;
      reporter_id: string;
      reason: string;
      status: "open" | "dismissed" | "actioned";
      reviewed_by: string | null;
      is_seed: boolean;
      created_at: string;
    };
    Insert: {
      id?: string;
      listing_id: string;
      reporter_id: string;
      reason: string;
      status?: "open" | "dismissed" | "actioned";
      reviewed_by?: string | null;
      is_seed?: boolean;
    };
    Update: {
      status?: "open" | "dismissed" | "actioned";
      reviewed_by?: string | null;
    };
    Relationships: [];
  };
  // Module I: Carpool (0018)
  carpool_trips: {
    Row: {
      id: string;
      driver_id: string;
      origin: string;
      destination: string;
      departure_at: string;
      total_seats: number;
      seats_available: number;
      cost_share_note: string;
      women_only: boolean;
      vehicle_type: "car" | "bike" | "auto_share" | "cab_share";
      is_recurring: boolean;
      recurrence_note: string | null;
      status: "open" | "full" | "completed" | "expired" | "cancelled";
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      driver_id: string;
      origin: string;
      destination: string;
      departure_at: string;
      total_seats: number;
      seats_available: number;
      cost_share_note?: string;
      women_only?: boolean;
      vehicle_type?: "car" | "bike" | "auto_share" | "cab_share";
      is_recurring?: boolean;
      recurrence_note?: string | null;
      status?: "open" | "full" | "completed" | "expired" | "cancelled";
      is_seed?: boolean;
    };
    Update: {
      seats_available?: number;
      status?: "open" | "full" | "completed" | "expired" | "cancelled";
    };
    Relationships: [];
  };
  carpool_requests: {
    Row: {
      id: string;
      trip_id: string;
      rider_id: string;
      seats_requested: number;
      note: string;
      status: "pending" | "accepted" | "declined" | "cancelled";
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      trip_id: string;
      rider_id: string;
      seats_requested?: number;
      note?: string;
      status?: "pending" | "accepted" | "declined" | "cancelled";
      is_seed?: boolean;
    };
    Update: {
      status?: "pending" | "accepted" | "declined" | "cancelled";
    };
    Relationships: [];
  };
  // Module J: Polls & Suggestions (0019)
  polls: {
    Row: {
      id: string;
      title: string;
      description: string;
      allow_multiple: boolean;
      target_role: "student" | "faculty" | "warden" | "staff" | "security" | "admin" | null;
      target_dept_id: string | null;
      target_hostel: string | null;
      opens_at: string;
      closes_at: string;
      created_by: string;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      title: string;
      description?: string;
      allow_multiple?: boolean;
      target_role?: "student" | "faculty" | "warden" | "staff" | "security" | "admin" | null;
      target_dept_id?: string | null;
      target_hostel?: string | null;
      opens_at?: string;
      closes_at: string;
      created_by: string;
      is_seed?: boolean;
    };
    Update: {
      closes_at?: string;
    };
    Relationships: [];
  };
  poll_options: {
    Row: {
      id: string;
      poll_id: string;
      label: string;
      sort_order: number;
      is_seed: boolean;
    };
    Insert: {
      id?: string;
      poll_id: string;
      label: string;
      sort_order?: number;
      is_seed?: boolean;
    };
    Update: {
      label?: string;
    };
    Relationships: [];
  };
  poll_participation: {
    Row: {
      poll_id: string;
      user_id: string;
      voted_at: string;
    };
    Insert: {
      poll_id: string;
      user_id: string;
    };
    Update: {
      voted_at?: string;
    };
    Relationships: [];
  };
  poll_ballots: {
    Row: {
      id: string;
      poll_id: string;
      option_id: string;
      cast_at: string;
      is_seed: boolean;
    };
    Insert: {
      id?: string;
      poll_id: string;
      option_id: string;
      is_seed?: boolean;
    };
    Update: {
      option_id?: string;
    };
    Relationships: [];
  };
  anonymous_suggestions: {
    Row: {
      id: string;
      target_group: "admin" | "mess" | "department" | "hostel";
      title: string;
      body: string;
      status: "received" | "under_consideration" | "implemented" | "declined";
      official_response: string | null;
      responded_by: string | null;
      upvote_count: number;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      target_group: "admin" | "mess" | "department" | "hostel";
      title: string;
      body: string;
      status?: "received" | "under_consideration" | "implemented" | "declined";
      official_response?: string | null;
      responded_by?: string | null;
      upvote_count?: number;
      is_seed?: boolean;
    };
    Update: {
      status?: "received" | "under_consideration" | "implemented" | "declined";
      official_response?: string | null;
      responded_by?: string | null;
      upvote_count?: number;
    };
    Relationships: [];
  };
  suggestion_upvotes: {
    Row: {
      suggestion_id: string;
      user_id: string;
      created_at: string;
    };
    Insert: {
      suggestion_id: string;
      user_id: string;
    };
    Update: {
      suggestion_id?: string;
    };
    Relationships: [];
  };
  // Module K: Study Resources (0020)
  study_resources: {
    Row: {
      id: string;
      uploader_id: string;
      department_id: string | null;
      title: string;
      subject: string;
      semester: string;
      resource_type: "notes" | "pyq" | "lab_manual" | "slides";
      description: string;
      file_url: string;
      mime_type: string;
      file_size_bytes: number;
      ai_summary: string | null;
      ai_tags: string[];
      ai_generated: boolean;
      approval_status: "pending" | "approved" | "rejected";
      approved_by: string | null;
      download_count: number;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      uploader_id: string;
      department_id?: string | null;
      title: string;
      subject: string;
      semester?: string;
      resource_type: "notes" | "pyq" | "lab_manual" | "slides";
      description?: string;
      file_url: string;
      mime_type?: string;
      file_size_bytes?: number;
      ai_summary?: string | null;
      ai_tags?: string[];
      ai_generated?: boolean;
      approval_status?: "pending" | "approved" | "rejected";
      approved_by?: string | null;
      download_count?: number;
      is_seed?: boolean;
    };
    Update: {
      ai_summary?: string | null;
      ai_tags?: string[];
      approval_status?: "pending" | "approved" | "rejected";
      approved_by?: string | null;
      download_count?: number;
    };
    Relationships: [];
  };
  study_resource_bookmarks: {
    Row: { resource_id: string; user_id: string; created_at: string };
    Insert: { resource_id: string; user_id: string };
    Update: { resource_id?: string };
    Relationships: [];
  };
  study_resource_ratings: {
    Row: { resource_id: string; user_id: string; rating: number; created_at: string };
    Insert: { resource_id: string; user_id: string; rating: number };
    Update: { rating?: number };
    Relationships: [];
  };
  // Module L: Opportunities (0021)
  opportunities: {
    Row: {
      id: string;
      posted_by: string;
      opportunity_type: "internship" | "hackathon" | "scholarship" | "competition";
      title: string;
      organization: string;
      description: string;
      eligibility_text: string;
      apply_url: string;
      tags: string[];
      deadline_at: string;
      is_active: boolean;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      posted_by: string;
      opportunity_type: "internship" | "hackathon" | "scholarship" | "competition";
      title: string;
      organization?: string;
      description?: string;
      eligibility_text?: string;
      apply_url?: string;
      tags?: string[];
      deadline_at: string;
      is_active?: boolean;
      is_seed?: boolean;
    };
    Update: {
      is_active?: boolean;
    };
    Relationships: [];
  };
  opportunity_bookmarks: {
    Row: { opportunity_id: string; user_id: string; interested: boolean; created_at: string };
    Insert: { opportunity_id: string; user_id: string; interested?: boolean };
    Update: { interested?: boolean };
    Relationships: [];
  };
  // Part 3: Knowledge Base (0022)
  kb_documents: {
    Row: {
      id: string;
      title: string;
      category: "circular" | "rules" | "faq" | "notice" | "academic";
      uploaded_by: string;
      is_active: boolean;
      is_seed: boolean;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      title: string;
      category?: "circular" | "rules" | "faq" | "notice" | "academic";
      uploaded_by: string;
      is_active?: boolean;
      is_seed?: boolean;
    };
    Update: {
      is_active?: boolean;
    };
    Relationships: [];
  };
  kb_chunks: {
    Row: {
      id: string;
      document_id: string;
      chunk_index: number;
      content: string;
      is_seed: boolean;
      created_at: string;
    };
    Insert: {
      id?: string;
      document_id: string;
      chunk_index?: number;
      content: string;
      is_seed?: boolean;
    };
    Update: {
      content?: string;
    };
    Relationships: [];
  };
};
