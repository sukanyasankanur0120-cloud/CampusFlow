/**
 * ============================================================================
 * DEVELOPMENT SEED DATA — CampusFlow
 * ============================================================================
 * Seeds:
 *  - 6 campus departments
 *  - 10 complaint categories with default routing & SLAs
 *  - 30 realistic campus locations + active QR codes
 *  - 16 auth users & profiles (1 admin, 2 faculty, 1 warden, 3 staff, 1 security, 8 students)
 *  - 80 realistic complaints distributed across the past 90 days with varied
 *    statuses, assignments, comments, feedback, announcements, and audit logs
 *
 * All seeded records are tagged with `is_seed = true` and are safe to re-run
 * (idempotent by deterministic codes/emails/titles).
 * ============================================================================
 */

import dotenv from "dotenv";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local"
  );
  process.exit(1);
}

const supabase = createClient<Database>(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

const SEED_PASSWORD = "CampusFlow@2026!";

const DEPARTMENTS = [
  {
    code: "CSE",
    name: "Computer Science & Engineering",
    description: "Academic labs, classrooms, and computing infrastructure for CSE.",
    contact_email: "cse-ops@campusflow.edu",
  },
  {
    code: "ECE",
    name: "Electronics & Communication",
    description: "Embedded systems, VLSI labs, and seminar rooms in Academic Block 2.",
    contact_email: "ece-ops@campusflow.edu",
  },
  {
    code: "IT",
    name: "IT & Campus Network",
    description: "Campus Wi-Fi, fiber backbone, projectors, and smart classroom AV.",
    contact_email: "it-helpdesk@campusflow.edu",
  },
  {
    code: "MAINT",
    name: "Estate & Facilities Maintenance",
    description: "Electrical, plumbing, HVAC, carpentry, and civil maintenance.",
    contact_email: "maintenance@campusflow.edu",
  },
  {
    code: "HOSTEL",
    name: "Hostel & Residential Life",
    description: "Boys and girls hostels, common rooms, water coolers, and mess halls.",
    contact_email: "hostel-office@campusflow.edu",
  },
  {
    code: "HKSEC",
    name: "Housekeeping & Campus Security",
    description: "Sanitation, washrooms, waste collection, CCTV, and parking safety.",
    contact_email: "campus-safety@campusflow.edu",
  },
] as const;

const CATEGORIES: Array<{
  slug: Database["public"]["Enums"]["complaint_category"];
  label: string;
  description: string;
  deptCode: string;
  default_sla_hours: number;
}> = [
  {
    slug: "electrical",
    label: "Electrical & Power",
    description: "Lighting, switches, sockets, UPS backup, and power outages.",
    deptCode: "MAINT",
    default_sla_hours: 24,
  },
  {
    slug: "plumbing",
    label: "Plumbing & Water",
    description: "Leaking taps, blocked drains, washroom fixtures, and water coolers.",
    deptCode: "MAINT",
    default_sla_hours: 24,
  },
  {
    slug: "it_network",
    label: "IT & Wi-Fi Network",
    description: "Wi-Fi dead zones, LAN ports, lab workstations, and projectors.",
    deptCode: "IT",
    default_sla_hours: 18,
  },
  {
    slug: "cleanliness",
    label: "Cleanliness & Sanitation",
    description: "Washroom hygiene, classroom sweeping, spills, and waste disposal.",
    deptCode: "HKSEC",
    default_sla_hours: 12,
  },
  {
    slug: "furniture",
    label: "Furniture & Fixtures",
    description: "Broken desks, chairs, lab stools, doors, locks, and whiteboards.",
    deptCode: "MAINT",
    default_sla_hours: 72,
  },
  {
    slug: "hvac",
    label: "HVAC & Cooling",
    description: "Air conditioners, ceiling fans, ventilation, and exhaust units.",
    deptCode: "MAINT",
    default_sla_hours: 36,
  },
  {
    slug: "safety_security",
    label: "Safety & Security",
    description: "Broken streetlights, CCTV blind spots, fire extinguishers, and gates.",
    deptCode: "HKSEC",
    default_sla_hours: 8,
  },
  {
    slug: "hostel",
    label: "Hostel Facilities",
    description: "Hostel rooms, geysers, laundry area, corridors, and common halls.",
    deptCode: "HOSTEL",
    default_sla_hours: 24,
  },
  {
    slug: "academic_infra",
    label: "Academic Infrastructure",
    description: "Smart boards, podium mics, lab instruments, and lecture hall AV.",
    deptCode: "CSE",
    default_sla_hours: 36,
  },
  {
    slug: "other",
    label: "Other Campus Issues",
    description: "General campus operations not covered by standard categories.",
    deptCode: "MAINT",
    default_sla_hours: 72,
  },
];

const LOCATIONS: Array<{
  code: string;
  name: string;
  building: string;
  floor: string;
  room: string;
  type: Database["public"]["Enums"]["location_type"];
  deptCode: string;
}> = [
  { code: "AB1-F1-LH101", name: "Lecture Hall 101", building: "Academic Block 1", floor: "1st Floor", room: "LH-101", type: "classroom", deptCode: "CSE" },
  { code: "AB1-F1-LH102", name: "Lecture Hall 102", building: "Academic Block 1", floor: "1st Floor", room: "LH-102", type: "classroom", deptCode: "CSE" },
  { code: "AB1-F2-LAB01", name: "AI & Systems Lab", building: "Academic Block 1", floor: "2nd Floor", room: "CSE-Lab-01", type: "lab", deptCode: "CSE" },
  { code: "AB1-F2-LAB02", name: "Networks & Security Lab", building: "Academic Block 1", floor: "2nd Floor", room: "CSE-Lab-02", type: "lab", deptCode: "IT" },
  { code: "AB1-F3-SEM01", name: "CSE Seminar Room", building: "Academic Block 1", floor: "3rd Floor", room: "SEM-301", type: "classroom", deptCode: "CSE" },
  { code: "AB1-F2-WR01", name: "AB1 2nd Floor Washroom (East)", building: "Academic Block 1", floor: "2nd Floor", room: "WR-2E", type: "washroom", deptCode: "HKSEC" },
  { code: "AB2-F1-CR201", name: "Classroom 201", building: "Academic Block 2", floor: "1st Floor", room: "CR-201", type: "classroom", deptCode: "ECE" },
  { code: "AB2-F1-CR202", name: "Classroom 202", building: "Academic Block 2", floor: "1st Floor", room: "CR-202", type: "classroom", deptCode: "ECE" },
  { code: "AB2-F2-VLSI", name: "VLSI & Embedded Lab", building: "Academic Block 2", floor: "2nd Floor", room: "ECE-Lab-04", type: "lab", deptCode: "ECE" },
  { code: "AB2-F3-IOT", name: "IoT Prototyping Lab", building: "Academic Block 2", floor: "3rd Floor", room: "ECE-Lab-07", type: "lab", deptCode: "ECE" },
  { code: "AB2-F1-WR01", name: "AB2 Ground Washroom (West)", building: "Academic Block 2", floor: "Ground Floor", room: "WR-GW", type: "washroom", deptCode: "HKSEC" },
  { code: "LIB-G-READ", name: "Central Library Reading Hall", building: "Central Library", floor: "Ground Floor", room: "Reading-Hall", type: "library", deptCode: "IT" },
  { code: "LIB-F1-DIGI", name: "Digital Archives & E-Library", building: "Central Library", floor: "1st Floor", room: "Digital-Zone", type: "library", deptCode: "IT" },
  { code: "LIB-F2-STUDY", name: "Quiet Study Pods", building: "Central Library", floor: "2nd Floor", room: "Pods-2A", type: "library", deptCode: "MAINT" },
  { code: "HB1-F1-R108", name: "Hostel Block A — Wing 1", building: "Hostel Block A (Boys)", floor: "1st Floor", room: "Room-108", type: "hostel", deptCode: "HOSTEL" },
  { code: "HB1-F2-CORR", name: "Hostel Block A — 2nd Floor Water Cooler", building: "Hostel Block A (Boys)", floor: "2nd Floor", room: "Corridor-2N", type: "hostel", deptCode: "HOSTEL" },
  { code: "HB1-F3-WR", name: "Hostel Block A — 3rd Floor Washroom", building: "Hostel Block A (Boys)", floor: "3rd Floor", room: "WR-3A", type: "washroom", deptCode: "HOSTEL" },
  { code: "HG1-F1-R114", name: "Hostel Block B — Room 114", building: "Hostel Block B (Girls)", floor: "1st Floor", room: "Room-114", type: "hostel", deptCode: "HOSTEL" },
  { code: "HG1-F2-COMMON", name: "Hostel Block B — Common Room", building: "Hostel Block B (Girls)", floor: "2nd Floor", room: "Common-2B", type: "hostel", deptCode: "HOSTEL" },
  { code: "CANT-G-MAIN", name: "Main Campus Canteen Seating", building: "Student Center", floor: "Ground Floor", room: "Canteen-Main", type: "canteen", deptCode: "HKSEC" },
  { code: "CANT-G-WASH", name: "Canteen Handwash Bay", building: "Student Center", floor: "Ground Floor", room: "Wash-Bay", type: "canteen", deptCode: "MAINT" },
  { code: "AUD-G-MAIN", name: "Main Auditorium", building: "Convocation Hall", floor: "Ground Floor", room: "Aud-01", type: "auditorium", deptCode: "IT" },
  { code: "PARK-N-BIKE", name: "North Gate Two-Wheeler Parking", building: "North Gate", floor: "Outdoor", room: "Zone-B1", type: "parking", deptCode: "HKSEC" },
  { code: "PARK-S-CAR", name: "Faculty & Visitor Parking Lot", building: "South Gate", floor: "Outdoor", room: "Zone-S2", type: "parking", deptCode: "HKSEC" },
  { code: "SPT-G-COURT", name: "Indoor Badminton Court", building: "Sports Complex", floor: "Ground Floor", room: "Court-02", type: "sports", deptCode: "MAINT" },
  { code: "GATE-MAIN-01", name: "Main Campus Gate — Security Booth", building: "Main Gate", floor: "Ground Floor", room: "Gate-01", type: "other", deptCode: "HKSEC" },
  { code: "GATE-SOUTH-02", name: "South Gate — Pedestrian Entry", building: "South Gate", floor: "Ground Floor", room: "Gate-02", type: "other", deptCode: "HKSEC" },
  { code: "GRND-MAIN-01", name: "Central Athletics & Football Ground", building: "Sports Ground", floor: "Outdoor", room: "Field-A", type: "sports", deptCode: "MAINT" },
  { code: "HC1-F1-R104", name: "Hostel Block C — Wing 1", building: "Hostel Block C (PG)", floor: "1st Floor", room: "Room-104", type: "hostel", deptCode: "HOSTEL" },
  { code: "ADM-G-LOBBY", name: "Administration Block — Reception Lobby", building: "Admin Block", floor: "Ground Floor", room: "Lobby-01", type: "office", deptCode: "MAINT" },
];

const SEED_USERS: Array<{
  email: string;
  full_name: string;
  role: Database["public"]["Enums"]["user_role"];
  deptCode: string;
  roll_or_employee_id: string;
  phone: string;
  hostel_block?: string | null;
}> = [
  // 1 Admin
  {
    email: "admin@campusflow.edu",
    full_name: "Dr. Arvind Kulkarni",
    role: "admin",
    deptCode: "MAINT",
    roll_or_employee_id: "ADM-001",
    phone: "+91-9800000001",
  },
  // 2 Faculty
  {
    email: "faculty.cse@campusflow.edu",
    full_name: "Prof. Meera Nair",
    role: "faculty",
    deptCode: "CSE",
    roll_or_employee_id: "FAC-CSE-101",
    phone: "+91-9800000011",
  },
  {
    email: "faculty.ece@campusflow.edu",
    full_name: "Prof. Rajeshwar Rao",
    role: "faculty",
    deptCode: "ECE",
    roll_or_employee_id: "FAC-ECE-102",
    phone: "+91-9800000012",
  },
  // 3 Staff
  {
    email: "staff.maint@campusflow.edu",
    full_name: "Suresh Verma",
    role: "staff",
    deptCode: "MAINT",
    roll_or_employee_id: "STF-MNT-201",
    phone: "+91-9800000021",
  },
  {
    email: "staff.it@campusflow.edu",
    full_name: "Kavita Deshmukh",
    role: "staff",
    deptCode: "IT",
    roll_or_employee_id: "STF-IT-202",
    phone: "+91-9800000022",
  },
  {
    email: "staff.hk@campusflow.edu",
    full_name: "Ramesh Yadav",
    role: "staff",
    deptCode: "HKSEC",
    roll_or_employee_id: "STF-HK-203",
    phone: "+91-9800000023",
  },
  // 1 Warden
  {
    email: "warden.hostelA@campusflow.edu",
    full_name: "Mr. Prakash Joshi",
    role: "warden",
    deptCode: "HOSTEL",
    roll_or_employee_id: "WRD-HA-01",
    phone: "+91-9800000015",
    hostel_block: "Hostel Block A (Boys)",
  },
  // 1 Security Officer
  {
    email: "security.gate@campusflow.edu",
    full_name: "Inspector Vikram Singh",
    role: "security",
    deptCode: "HKSEC",
    roll_or_employee_id: "SEC-MG-01",
    phone: "+91-9800000031",
  },
  // 8 Students
  {
    email: "student1@campusflow.edu",
    full_name: "Aarav Sharma",
    role: "student",
    deptCode: "CSE",
    roll_or_employee_id: "23CSE001",
    phone: "+91-9800000101",
    hostel_block: "Hostel Block A (Boys)",
  },
  {
    email: "student2@campusflow.edu",
    full_name: "Diya Patel",
    role: "student",
    deptCode: "CSE",
    roll_or_employee_id: "23CSE014",
    phone: "+91-9800000102",
    hostel_block: "Hostel Block B (Girls)",
  },
  {
    email: "student3@campusflow.edu",
    full_name: "Rohan Iyer",
    role: "student",
    deptCode: "ECE",
    roll_or_employee_id: "23ECE022",
    phone: "+91-9800000103",
    hostel_block: "Hostel Block A (Boys)",
  },
  {
    email: "student4@campusflow.edu",
    full_name: "Ananya Krishnan",
    role: "student",
    deptCode: "CSE",
    roll_or_employee_id: "24CSE045",
    phone: "+91-9800000104",
    hostel_block: "Hostel Block B (Girls)",
  },
  {
    email: "student5@campusflow.edu",
    full_name: "Kabir Menon",
    role: "student",
    deptCode: "ECE",
    roll_or_employee_id: "24ECE067",
    phone: "+91-9800000105",
    hostel_block: "Hostel Block A (Boys)",
  },
  {
    email: "student6@campusflow.edu",
    full_name: "Neha Deshpande",
    role: "student",
    deptCode: "CSE",
    roll_or_employee_id: "24CSE078",
    phone: "+91-9800000106",
    hostel_block: "Hostel Block B (Girls)",
  },
  {
    email: "student7@campusflow.edu",
    full_name: "Siddharth Kulkarni",
    role: "student",
    deptCode: "ECE",
    roll_or_employee_id: "25ECE019",
    phone: "+91-9800000107",
    hostel_block: "Hostel Block A (Boys)",
  },
  {
    email: "student8@campusflow.edu",
    full_name: "Ishita Banerjee",
    role: "student",
    deptCode: "CSE",
    roll_or_employee_id: "25CSE033",
    phone: "+91-9800000108",
    hostel_block: "Hostel Block C (PG)",
  },
];

const COMPLAINT_TEMPLATES: Array<{
  title: string;
  description: string;
  category: Database["public"]["Enums"]["complaint_category"];
  priority: Database["public"]["Enums"]["complaint_priority"];
  locationCode: string;
  staffEmail: string;
}> = [
  {
    title: "Overhead projector flickering intermittently",
    description: "The ceiling-mounted HDMI projector drops signal every few minutes during lectures, making slides unreadable for back-row students.",
    category: "academic_infra",
    priority: "high",
    locationCode: "AB1-F1-LH101",
    staffEmail: "staff.it@campusflow.edu",
  },
  {
    title: "AC unit leaking condensate onto front desks",
    description: "Split AC unit near the whiteboard is dripping steady water onto the first two benches whenever run below 24C.",
    category: "hvac",
    priority: "high",
    locationCode: "AB1-F1-LH102",
    staffEmail: "staff.maint@campusflow.edu",
  },
  {
    title: "Six workstations unable to reach campus git server",
    description: "Row 3 desktop machines in AI & Systems Lab report DNS timeouts on wired Ethernet ports while Row 1 works normally.",
    category: "it_network",
    priority: "critical",
    locationCode: "AB1-F2-LAB01",
    staffEmail: "staff.it@campusflow.edu",
  },
  {
    title: "Loose power extension strip under lab bench 4",
    description: "Bench 4 surge protector sparks slightly when plugged in and has a cracked casing; needs immediate replacement for safety.",
    category: "electrical",
    priority: "critical",
    locationCode: "AB1-F2-LAB02",
    staffEmail: "staff.maint@campusflow.edu",
  },
  {
    title: "Broken hand dryer and soap dispenser empty",
    description: "East washroom wall-mounted hand dryer is non-responsive and both liquid soap dispensers have been empty since yesterday morning.",
    category: "cleanliness",
    priority: "medium",
    locationCode: "AB1-F2-WR01",
    staffEmail: "staff.hk@campusflow.edu",
  },
  {
    title: "Wi-Fi access point drops connections above 30 users",
    description: "Students in the Central Library Reading Hall experience constant Wi-Fi disconnects between 2 PM and 6 PM.",
    category: "it_network",
    priority: "high",
    locationCode: "LIB-G-READ",
    staffEmail: "staff.it@campusflow.edu",
  },
  {
    title: "Water cooler dispensing warm water on 2nd floor",
    description: "Hostel Block A 2nd floor water cooler compressor does not appear to kick in; water comes out at room temperature.",
    category: "hostel",
    priority: "medium",
    locationCode: "HB1-F2-CORR",
    staffEmail: "staff.maint@campusflow.edu",
  },
  {
    title: "Blocked floor drain causing standing water",
    description: "Shower area drain in Hostel Block A 3rd floor washroom is clogged and water overflows into the corridor.",
    category: "plumbing",
    priority: "high",
    locationCode: "HB1-F3-WR",
    staffEmail: "staff.maint@campusflow.edu",
  },
  {
    title: "Three streetlights out near North Gate bike parking",
    description: "The northern row of LED poles is completely dark after 7 PM, creating a safety hazard when students retrieve bicycles and scooters.",
    category: "safety_security",
    priority: "critical",
    locationCode: "PARK-N-BIKE",
    staffEmail: "staff.hk@campusflow.edu",
  },
  {
    title: "Podium microphone static during guest seminar",
    description: "Gooseneck podium mic produces loud static bursts whenever touched; XLR cable connector appears loose.",
    category: "academic_infra",
    priority: "medium",
    locationCode: "AUD-G-MAIN",
    staffEmail: "staff.it@campusflow.edu",
  },
  {
    title: "Two damaged ergonomic chairs in quiet study pods",
    description: "Hydraulic cylinders on chairs in Pods 2A-3 and 2A-5 sink immediately when seated.",
    category: "furniture",
    priority: "low",
    locationCode: "LIB-F2-STUDY",
    staffEmail: "staff.maint@campusflow.edu",
  },
  {
    title: "Canteen handwash tap continuously dripping",
    description: "Middle sensor tap in the canteen handwash bay fails to shut off cleanly, wasting water throughout the lunch rush.",
    category: "plumbing",
    priority: "medium",
    locationCode: "CANT-G-WASH",
    staffEmail: "staff.maint@campusflow.edu",
  },
  {
    title: "Overflowing waste bins near canteen exit",
    description: "Dry and wet waste bins near the main canteen exit need more frequent midday clearing after lunch hours.",
    category: "cleanliness",
    priority: "medium",
    locationCode: "CANT-G-MAIN",
    staffEmail: "staff.hk@campusflow.edu",
  },
  {
    title: "Geyser tripped circuit breaker in Girls Hostel Room 114",
    description: "Bathroom water heater trips the room MCB within 30 seconds of turning on.",
    category: "hostel",
    priority: "high",
    locationCode: "HG1-F1-R114",
    staffEmail: "staff.maint@campusflow.edu",
  },
  {
    title: "Ceiling fan wobbling loudly in Hostel Common Room",
    description: "Center ceiling fan makes a loud metallic clicking sound at speed 4 and vibrates visibly.",
    category: "hvac",
    priority: "high",
    locationCode: "HG1-F2-COMMON",
    staffEmail: "staff.maint@campusflow.edu",
  },
  {
    title: "Oscilloscope station bench power socket dead",
    description: "Bench 2 AC power outlets in VLSI & Embedded Lab have zero voltage; tripped sub-panel suspected.",
    category: "electrical",
    priority: "high",
    locationCode: "AB2-F2-VLSI",
    staffEmail: "staff.maint@campusflow.edu",
  },
  {
    title: "Whiteboard marker tray detached from wall",
    description: "Aluminum tray under the main whiteboard in Classroom 201 came loose on the right side.",
    category: "furniture",
    priority: "low",
    locationCode: "AB2-F1-CR201",
    staffEmail: "staff.maint@campusflow.edu",
  },
  {
    title: "IoT Lab router unable to lease DHCP addresses",
    description: "ESP32 and Raspberry Pi boards cannot obtain local IPv4 addresses on the lab subnet during afternoon practicals.",
    category: "it_network",
    priority: "high",
    locationCode: "AB2-F3-IOT",
    staffEmail: "staff.it@campusflow.edu",
  },
  {
    title: "Badminton court overhead LED bay flickering",
    description: "Two high-bay LED lamps above Court 2 strobe continuously, making shuttle tracking difficult.",
    category: "electrical",
    priority: "medium",
    locationCode: "SPT-G-COURT",
    staffEmail: "staff.maint@campusflow.edu",
  },
  {
    title: "Parking boom barrier sensor unresponsive",
    description: "Exit barrier at Faculty & Visitor Parking fails to detect vehicles automatically and requires manual override.",
    category: "safety_security",
    priority: "medium",
    locationCode: "PARK-S-CAR",
    staffEmail: "staff.hk@campusflow.edu",
  },
];

const STATUS_DISTRIBUTION: Database["public"]["Enums"]["complaint_status"][] = [
  "submitted",
  "submitted",
  "under_review",
  "assigned",
  "assigned",
  "accepted",
  "in_progress",
  "in_progress",
  "resolved",
  "resolved",
  "verified",
  "closed",
  "closed",
  "closed",
  "rejected",
  "reopened",
];

async function findAuthUserByEmail(email: string) {
  let page = 1;
  while (page <= 10) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw error;
    const match = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (match) return match;
    if (data.users.length < 100) return null;
    page += 1;
  }
  return null;
}

async function seed() {
  console.log("Seeding CampusFlow DEVELOPMENT SEED DATA...\n");

  // 1. Departments
  const deptMap = new Map<string, string>();
  for (const dept of DEPARTMENTS) {
    const { data, error } = await supabase
      .from("departments")
      .upsert(
        {
          code: dept.code,
          name: dept.name,
          description: dept.description,
          contact_email: dept.contact_email,
          is_active: true,
          is_seed: true,
        },
        { onConflict: "code" }
      )
      .select("id, code")
      .single();
    if (error) throw new Error(`Department ${dept.code}: ${error.message}`);
    deptMap.set(data.code, data.id);
  }
  console.log(`✓ Upserted ${deptMap.size} departments`);

  // 2. Complaint Categories
  for (const cat of CATEGORIES) {
    const { error } = await supabase.from("complaint_categories").upsert(
      {
        slug: cat.slug,
        label: cat.label,
        description: cat.description,
        default_department_id: deptMap.get(cat.deptCode) ?? null,
        default_sla_hours: cat.default_sla_hours,
        is_active: true,
        is_seed: true,
      },
      { onConflict: "slug" }
    );
    if (error) throw new Error(`Category ${cat.slug}: ${error.message}`);
  }
  console.log(`✓ Upserted ${CATEGORIES.length} complaint categories`);

  // 3. Locations + QR Codes
  const locationMap = new Map<string, { id: string; deptId: string | null }>();
  for (const loc of LOCATIONS) {
    const deptId = deptMap.get(loc.deptCode) ?? null;
    const { data, error } = await supabase
      .from("locations")
      .upsert(
        {
          code: loc.code,
          name: loc.name,
          building: loc.building,
          floor: loc.floor,
          room: loc.room,
          type: loc.type,
          department_id: deptId,
          is_active: true,
          is_seed: true,
        },
        { onConflict: "code" }
      )
      .select("id, code, department_id")
      .single();
    if (error) throw new Error(`Location ${loc.code}: ${error.message}`);
    locationMap.set(data.code, { id: data.id, deptId: data.department_id });
  }
  console.log(`✓ Upserted ${locationMap.size} campus locations`);

  // 4. Users (Auth + Profiles)
  const userMap = new Map<string, string>();
  for (const u of SEED_USERS) {
    let authUser = await findAuthUserByEmail(u.email);
    const deptId = deptMap.get(u.deptCode) ?? null;

    if (!authUser) {
      const { data, error } = await supabase.auth.admin.createUser({
        email: u.email,
        password: SEED_PASSWORD,
        email_confirm: true,
        user_metadata: {
          full_name: u.full_name,
          roll_or_employee_id: u.roll_or_employee_id,
          department_id: deptId,
          phone: u.phone,
          is_seed: true,
        },
      });
      if (error) throw new Error(`Create auth user ${u.email}: ${error.message}`);
      authUser = data.user;
    }

    // Promote/sync profile using service_role (bypasses trigger since auth.uid() is NULL)
    const baseProfile = {
      id: authUser.id,
      email: u.email,
      role: u.role,
      requested_role: u.role === "faculty" ? ("faculty" as const) : ("student" as const),
      approval_status: "approved" as const,
      department_id: deptId,
      full_name: u.full_name,
      roll_or_employee_id: u.roll_or_employee_id,
      phone: u.phone,
      is_active: true,
      is_seed: true,
    };

    let { error: profileError } = await supabase.from("profiles").upsert(
      {
        ...baseProfile,
        hostel_block: u.hostel_block ?? null,
      },
      { onConflict: "id" }
    );
    if (profileError && /hostel_block/i.test(profileError.message)) {
      const retry = await supabase.from("profiles").upsert(baseProfile, { onConflict: "id" });
      profileError = retry.error;
    }
    if (profileError && /invalid input value for enum user_role/i.test(profileError.message)) {
      console.warn(
        `⚠ Skipping ${u.email} (${u.role}): apply migration 0009_unified_platform_core.sql first.`
      );
      continue;
    }
    if (profileError) throw new Error(`Upsert profile ${u.email}: ${profileError.message}`);
    userMap.set(u.email, authUser.id);
  }
  console.log(`✓ Upserted ${userMap.size} seeded accounts (up to 6 roles: admin, faculty, warden, staff, security, students)`);

  const adminId = userMap.get("admin@campusflow.edu")!;

  // 5. QR codes for each location
  let qrCount = 0;
  for (const [code, loc] of locationMap.entries()) {
    const token = `cf-qr-${code.toLowerCase()}`;
    const { error } = await supabase.from("qr_codes").upsert(
      {
        token,
        location_id: loc.id,
        active: true,
        scan_count: Math.floor((qrCount * 7) % 35),
        created_by: adminId,
        is_seed: true,
      },
      { onConflict: "token" }
    );
    if (error) throw new Error(`QR ${token}: ${error.message}`);
    qrCount += 1;
  }
  console.log(`✓ Upserted ${qrCount} active location QR codes`);

  // 6. Seed ~80 complaints spread over 90 days (idempotent check)
  const TARGET_SEED_COMPLAINTS = 80;
  const { count: existingSeedComplaints, error: countErr } = await supabase
    .from("complaints")
    .select("id", { count: "exact", head: true })
    .eq("is_seed", true);
  if (countErr) throw countErr;

  if ((existingSeedComplaints ?? 0) >= TARGET_SEED_COMPLAINTS) {
    console.log(`✓ Found ${existingSeedComplaints} existing seeded complaints — skipping duplicate creation`);
  } else {
    const reporters = [
      userMap.get("student1@campusflow.edu")!,
      userMap.get("student2@campusflow.edu")!,
      userMap.get("student3@campusflow.edu")!,
      userMap.get("student4@campusflow.edu")!,
      userMap.get("student5@campusflow.edu")!,
      userMap.get("student6@campusflow.edu"),
      userMap.get("student7@campusflow.edu"),
      userMap.get("student8@campusflow.edu"),
      userMap.get("faculty.cse@campusflow.edu")!,
      userMap.get("faculty.ece@campusflow.edu")!,
    ].filter((id): id is string => Boolean(id));

    const nowMs = Date.now();
    const totalToCreate = TARGET_SEED_COMPLAINTS - (existingSeedComplaints ?? 0);

    for (let i = 0; i < totalToCreate; i += 1) {
      const idx = (existingSeedComplaints ?? 0) + i;
      const tpl = COMPLAINT_TEMPLATES[idx % COMPLAINT_TEMPLATES.length]!;
      const loc = locationMap.get(tpl.locationCode)!;
      const reporterId = reporters[idx % reporters.length]!;
      const staffId = userMap.get(tpl.staffEmail)!;
      const targetStatus = STATUS_DISTRIBUTION[idx % STATUS_DISTRIBUTION.length]!;

      // Spread evenly across last 90 days
      const daysAgo = Math.floor((idx / TARGET_SEED_COMPLAINTS) * 89) + 1;
      const createdAt = new Date(nowMs - daysAgo * 24 * 60 * 60 * 1000 - (idx % 12) * 3600 * 1000);
      const isResolvedStage = ["resolved", "verified", "closed"].includes(targetStatus);
      const resolvedAt = isResolvedStage
        ? new Date(createdAt.getTime() + (8 + (idx % 36)) * 3600 * 1000)
        : null;

      const suffix = idx >= COMPLAINT_TEMPLATES.length ? ` (Batch #${Math.floor(idx / COMPLAINT_TEMPLATES.length) + 1})` : "";

      const { data: complaint, error: cErr } = await supabase
        .from("complaints")
        .insert({
          title: `${tpl.title}${suffix}`,
          description: tpl.description,
          category: tpl.category,
          priority: tpl.priority,
          status: targetStatus,
          location_id: loc.id,
          reporter_id: reporterId,
          department_id: loc.deptId,
          ai_suggested_category: tpl.category,
          ai_suggested_priority: tpl.priority,
          resolved_at: resolvedAt ? resolvedAt.toISOString() : null,
          is_seed: true,
          created_at: createdAt.toISOString(),
        })
        .select("id, ticket_id")
        .single();

      if (cErr) throw new Error(`Complaint #${idx + 1}: ${cErr.message}`);

      // Create assignments for statuses past 'under_review'
      const needsAssignment = [
        "assigned",
        "accepted",
        "in_progress",
        "resolved",
        "verified",
        "closed",
        "reopened",
      ].includes(targetStatus);

      if (needsAssignment) {
        const assignmentStatus: Database["public"]["Enums"]["assignment_status"] =
          targetStatus === "assigned"
            ? "pending"
            : isResolvedStage
              ? "completed"
              : "accepted";

        const assignedAt = new Date(createdAt.getTime() + 2 * 3600 * 1000);
        const acceptedAt =
          assignmentStatus !== "pending" ? new Date(assignedAt.getTime() + 2 * 3600 * 1000) : null;

        const { error: aErr } = await supabase.from("assignments").insert({
          complaint_id: complaint.id,
          staff_id: staffId,
          assigned_by: adminId,
          status: assignmentStatus,
          is_active: true,
          assigned_at: assignedAt.toISOString(),
          accepted_at: acceptedAt ? acceptedAt.toISOString() : null,
          completed_at: resolvedAt ? resolvedAt.toISOString() : null,
          is_seed: true,
        });
        if (aErr) throw new Error(`Assignment #${idx + 1}: ${aErr.message}`);
      }

      // Add sample comment on every 3rd complaint
      if (idx % 3 === 0) {
        await supabase.from("comments").insert({
          complaint_id: complaint.id,
          author_id: needsAssignment ? staffId : adminId,
          body: needsAssignment
            ? "Site inspection completed; replacement parts requested from campus store."
            : "Ticket triaged by campus operations desk.",
          is_internal: false,
          is_seed: true,
        });
      }

      // Add feedback on closed/verified complaints
      if (["verified", "closed"].includes(targetStatus)) {
        const rating = ((idx % 3) + 3) as 3 | 4 | 5;
        await supabase.from("feedback").insert({
          complaint_id: complaint.id,
          submitted_by: reporterId,
          rating,
          comment:
            rating === 5
              ? "Prompt turnaround and neat repair work."
              : "Issue resolved satisfactorily within expected timeline.",
          is_seed: true,
        });
      }
    }
    console.log(`✓ Created ${totalToCreate} seeded complaints across 90 days with assignments, comments & feedback`);
  }

  // 7. Sample Announcements
  const { count: existingAnn } = await supabase
    .from("announcements")
    .select("id", { count: "exact", head: true })
    .eq("is_seed", true);

  if ((existingAnn ?? 0) === 0) {
    await supabase.from("announcements").insert([
      {
        title: "Scheduled Campus Wi-Fi Core Upgrade — Sunday 02:00–04:00",
        body: "IT & Campus Network will upgrade core fiber switches in Academic Block 1 and Central Library this Sunday morning. Brief Wi-Fi interruptions are expected.",
        department_id: deptMap.get("IT") ?? null,
        target_role: null,
        created_by: adminId,
        is_pinned: true,
        is_active: true,
        is_seed: true,
      },
      {
        title: "QR Location Posters Live Across Academic Blocks & Hostels",
        body: "Scan any room's CampusFlow QR poster to log maintenance or IT issues with building, floor, and room pre-filled automatically.",
        department_id: null,
        target_role: null,
        created_by: adminId,
        is_pinned: false,
        is_active: true,
        is_seed: true,
      },
    ]);
    console.log("✓ Created 2 seeded campus announcements");
  }

  // 8. Seed audit log entry
  await supabase.from("audit_logs").insert({
    actor_id: adminId,
    action: "seed_initialized",
    entity_type: "system",
    new_data: { departments: 6, locations: locationMap.size, users: userMap.size, complaints: TARGET_SEED_COMPLAINTS },
    is_seed: true,
  });

  console.log("\n✅ CampusFlow development seed complete!");
  console.log(`   Default password for all seeded accounts: ${SEED_PASSWORD}`);
}

seed().catch((err) => {
  console.error("\n❌ Seed failed:", err);
  process.exit(1);
});
