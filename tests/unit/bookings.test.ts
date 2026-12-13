import { describe, expect, it } from "vitest";
import {
  findFreeResources,
  generateWeeklyOccurrences,
  parseTimetableCsv,
} from "@/modules/bookings/lib/schedule";

describe("Module C — Room Booking, Recurrence, Timetable CSV & Free Room Finder", () => {
  it("generates weekly recurring booking instances accurately", () => {
    const slots = generateWeeklyOccurrences(
      "2026-04-06T09:00:00.000Z",
      "2026-04-06T10:30:00.000Z",
      3
    );
    expect(slots).toHaveLength(3);
    expect(slots[1]?.startsAt).toBe("2026-04-13T09:00:00.000Z");
    expect(slots[2]?.endsAt).toBe("2026-04-20T10:30:00.000Z");
  });

  it("parses valid timetable CSV rows and reports invalid rows with line numbers", () => {
    const csv = [
      "resource_code,weekday,start_time,end_time,course_code,section,faculty",
      "AB1-LH101,1,09:00,10:00,CS301,Sec A,Prof. Nair",
      "AB1-LH101,9,09:00,10:00,CS301,Sec A,Bad Weekday",
      "AB1-LH101,2,11:00,10:00,CS302,Sec A,Reversed Times",
    ].join("\n");

    const res = parseTimetableCsv(csv);
    expect(res.rows).toHaveLength(1);
    expect(res.rows[0]?.courseCode).toBe("CS301");
    expect(res.errors).toHaveLength(2);
  });

  it("combines timetable occupancy and active bookings in Free Room Finder", () => {
    const resources = [
      { id: "r1", code: "LH101", name: "Hall 101", resourceType: "classroom" as const, capacity: 80, equipment: [], requiresApproval: true, allowedRoles: ["student"] },
      { id: "r2", code: "LAB01", name: "AI Lab", resourceType: "lab" as const, capacity: 40, equipment: [], requiresApproval: true, allowedRoles: ["student"] },
      { id: "r3", code: "SEM01", name: "Seminar", resourceType: "seminar_hall" as const, capacity: 120, equipment: [], requiresApproval: true, allowedRoles: ["student"] },
    ];
    // Monday 2026-04-06 09:30–10:30 local
    const slotStart = new Date(2026, 3, 6, 9, 30, 0);
    const slotEnd = new Date(2026, 3, 6, 10, 30, 0);

    const free = findFreeResources({
      resources,
      timetable: [
        {
          id: "t1",
          resourceId: "r1",
          resourceCode: "LH101",
          resourceName: "Hall 101",
          weekday: 1, // Monday
          startTime: "09:00",
          endTime: "10:00",
          courseCode: "CS301",
          sectionName: "Sec A",
          facultyName: "Prof. Nair",
        },
      ],
      bookings: [
        {
          id: "b1",
          resourceId: "r2",
          resourceCode: "LAB01",
          resourceName: "AI Lab",
          requesterId: "u1",
          requesterName: "Aarav",
          title: "Hackathon Prep",
          purpose: "",
          startsAt: new Date(2026, 3, 6, 9, 0, 0).toISOString(),
          endsAt: new Date(2026, 3, 6, 11, 0, 0).toISOString(),
          status: "approved",
          rejectionReason: null,
          recurrenceGroupId: null,
        },
      ],
      slotStart,
      slotEnd,
      minCapacity: 50,
    });

    expect(free.map((r) => r.id)).toEqual(["r3"]);
  });
});
