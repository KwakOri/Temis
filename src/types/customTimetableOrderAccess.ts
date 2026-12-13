export type TimetableAccessTemplateEngine = "studio" | "legacy";

export interface TimetableOrderAccessTemplate {
  id: string;
  name: string;
  description: string | null;
  thumbnail_url: string | null;
  engine: TimetableAccessTemplateEngine;
  updated_at: string | null;
}

export interface TimetableOrderTemplateAccess {
  id: string;
  template_id: string;
  user_id: number;
  access_level: string;
  granted_by: number;
  granted_at: string;
  /** Purchase-derived access cannot be revoked from the order detail. */
  is_purchase: boolean;
  template: TimetableOrderAccessTemplate | null;
}

export interface TimetableOrderTemplateCandidate
  extends TimetableOrderAccessTemplate {
  existing_access_count: number;
}

export interface TimetableOrderTemplateAccessResponse {
  orderId: string;
  userId: number;
  accesses: TimetableOrderTemplateAccess[];
  candidates: TimetableOrderTemplateCandidate[];
}

export interface GrantTimetableOrderTemplateAccessResponse {
  success: true;
  access: TimetableOrderTemplateAccess;
  alreadyGranted: boolean;
}

export interface RevokeTimetableOrderTemplateAccessResponse {
  success: true;
  accessDeleted: boolean;
}
