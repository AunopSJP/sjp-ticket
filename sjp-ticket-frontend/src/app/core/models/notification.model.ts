export interface AdminNotification {
  notification_id: number;
  recipient_admin_id: number;
  ticket_id: string | null;
  message: string;
  is_read: boolean;
  created_at: string;
  sender_admin_name?: string;
  sender_user_name?: string;
}

export interface NotificationListResponse {
  items: AdminNotification[];
  unread_count: number;
}

/** แจ้งเตือนฝั่งผู้แจ้งปัญหา (user) - ดึงผ่าน line_id_token (verify กับ LINE server ฝั่ง backend) ไม่ต้อง login */
export interface UserNotification {
  user_notification_id: number;
  user_id: number;
  ticket_id: string;
  message: string;
  is_read: boolean;
  created_at: string;
  sender_admin_name?: string;
  sender_user_name?: string;
}

export interface UserNotificationListResponse {
  items: UserNotification[];
  unread_count: number;
}

export type TicketMessageSenderType = 'reporter' | 'admin';

export interface TicketMessage {
  ticket_message_id: number;
  ticket_id: string;
  sender_type: TicketMessageSenderType;
  sender_user_id: number | null;
  sender_admin_id: number | null;
  message: string;
  is_read: boolean;
  created_at: string;
  sender_admin_name?: string;
  sender_user_name?: string;
}

export interface TicketMessageListResponse {
  items: TicketMessage[];
}
