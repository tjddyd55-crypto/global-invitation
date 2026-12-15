export interface Invitation {
  id: string;
  slug: string;
  shareSlug?: string | null;
  templateType?: 'FULL';
  conceptType?: 'WEDDING' | 'FUNERAL' | 'GENERAL' | 'ORGANIZATION';
  templateId?: string | null;
  title?: string | null;
  eventDate?: string | null;
  locationText?: string | null;
  message?: string | null;
  templateKey: string;
  data?: unknown;
  dataJson?: unknown;
  createdBy?: string;
  isPublished?: boolean;
  musicKey?: string | null;
  countryCode: string;
  language: string;
  status: string;
  isPaid: boolean;
  canShare: boolean;
  paidAt?: string | null;
  publishedAt?: string | null;
  isOwner?: boolean;
  /** JCI 파트너 무료 이용권 — 소유자 조회 시에만 포함 */
  partnerFree?: boolean;
  createdAt: string;
  updatedAt: string;
}
