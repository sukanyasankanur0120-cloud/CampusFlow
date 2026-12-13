export type SosStatus =
  | "triggered"
  | "acknowledged"
  | "responding"
  | "resolved"
  | "cancelled"
  | "false_alarm";

export interface SosResponseLogItem {
  id: string;
  actorName: string;
  action: string;
  note: string;
  createdAt: string;
}

export interface SosEventItem {
  id: string;
  userId: string;
  userName: string;
  userPhone: string | null;
  userRollId: string | null;
  hostelBlock: string | null;
  status: SosStatus;
  buildingLabel: string;
  initialLat: number | null;
  initialLng: number | null;
  liveLat: number | null;
  liveLng: number | null;
  message: string;
  responderName: string | null;
  isFalseAlarm: boolean;
  createdAt: string;
  resolvedAt: string | null;
  logs: SosResponseLogItem[];
}
