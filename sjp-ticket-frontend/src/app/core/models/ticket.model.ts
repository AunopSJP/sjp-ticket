import { Department } from './department.model';
import { AdminUser } from './user.model';
import type {
  Ticket as SharedTicket,
  TicketListItem as SharedTicketListItem,
  TicketStatus as SharedTicketStatus,
  TicketPriority as SharedTicketPriority,
  TicketImpactLevel as SharedTicketImpactLevel,
  TicketImage as SharedTicketImage,
  TicketUser as SharedTicketUser,
  TicketHistoryEntry as SharedTicketHistoryEntry,
  PublicTicketResult as SharedPublicTicketResult,
  MyTicketSummary as SharedMyTicketSummary,
  SymptomSuggestion as SharedSymptomSuggestion,
} from '@it-ticket/shared';
export {
  STATUS_LABEL_TH,
  PRIORITY_LABEL_TH,
  IMPACT_LEVEL_LABEL_TH,
  IMPACT_LEVEL_HINT_TH,
  TICKET_STATUS_ORDER,
  ticketSchema,
  ticketListItemSchema,
  ticketListSchema,
  publicTicketResultSchema,
  publicTicketResultListSchema,
  myTicketSummarySchema,
  myTicketSummaryListSchema,
} from '@it-ticket/shared';

/**
 * SSOT: type ทั้งหมดในไฟล์นี้ derive มาจาก @it-ticket/shared (Zod schema เดียวกับที่ backend ใช้ validate)
 * ห้ามประกาศ field ของ "ticket" ซ้ำมือในไฟล์นี้อีก - แก้ shape ต้องแก้ที่ shared/src/schemas/ticket.schema.ts เท่านั้น
 */

export type TicketStatus = SharedTicketStatus;
export type TicketPriority = SharedTicketPriority;
export type TicketImpactLevel = SharedTicketImpactLevel;
export type TicketUser = SharedTicketUser;

/** narrow last_seen_at เป็น string เสมอ (ดูเหตุผลที่ Ticket ด้านล่าง) */
export type SymptomSuggestion = Omit<SharedSymptomSuggestion, 'last_seen_at'> & { last_seen_at: string | null };

/** narrow created_at เป็น string เสมอ (ดูเหตุผลที่ Ticket ด้านล่าง) */
export type TicketImage = Omit<SharedTicketImage, 'created_at'> & { created_at: string };
export type TicketHistoryEntry = Omit<SharedTicketHistoryEntry, 'created_at' | 'from_department' | 'to_department' | 'changed_by'> & {
  from_department: Department | null;
  to_department: Department | null;
  changed_by: AdminUser | null;
  created_at: string;
};

/** shared schema ใช้ dateOrIsoString (union Date|string) เพราะ backend ใช้ทั้งสองโหมด แต่ฝั่ง frontend
 *  ข้าม HTTP JSON แล้วเป็น string เสมอ - narrow ให้ชัดเจนขึ้นในนี้ ยังคง field/shape เดียวกันกับ SSOT
 *  created_at/updated_at ไม่มีวันเป็น null (บังคับมีเสมอ) ส่วนที่เหลือ nullable ตาม SSOT เดิม */
type NullableIsoDateFields = 'closed_at' | 'assign_by' | 'resolve_by' | 'resolved_at' | 'confirmation_deadline';

export type Ticket = Omit<
  SharedTicket,
  NullableIsoDateFields | 'created_at' | 'updated_at' | 'department' | 'assignee' | 'images' | 'history'
> & {
  department: Department;
  assignee: AdminUser | null;
  images: TicketImage[];
  history: TicketHistoryEntry[];
  created_at: string;
  updated_at: string;
} & Record<NullableIsoDateFields, string | null>;

/** รายการตั๋วฝั่งแอดมิน (GET /tickets) - ไม่มี images/history เพราะ backend จงใจไม่ join มาให้
 *  (ดูเหตุผลที่ shared/src/schemas/ticket.schema.ts) ใช้กับหน้ารายการเท่านั้น เปิดดูทีละใบใช้ Ticket เต็มแทน */
export type TicketListItem = Omit<
  SharedTicketListItem,
  NullableIsoDateFields | 'created_at' | 'updated_at' | 'department' | 'assignee'
> & {
  department: Department;
  assignee: AdminUser | null;
  created_at: string;
  updated_at: string;
} & Record<NullableIsoDateFields, string | null>;

export type PublicTicketResult = Omit<SharedPublicTicketResult, 'department' | 'created_at' | 'updated_at'> & {
  department: Department;
  created_at: string;
  updated_at: string;
};

export type MyTicketSummary = Omit<SharedMyTicketSummary, 'department' | 'created_at'> & {
  department: Department;
  created_at: string;
};
