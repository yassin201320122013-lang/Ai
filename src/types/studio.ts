export type AppTarget = 'web' | 'mobile';

export type DeviceViewport = 'desktop' | 'tablet' | 'mobile';

export type WorkspaceView = 'preview' | 'code' | 'split';

export type BuilderMode = 'precision' | 'fast';

export interface RequirementSpecItem {
  id: string;
  title: string;
  details: string;
  implemented?: boolean;
  verificationNote?: string;
}

export interface AppVersion {
  id: string;
  prompt: string;
  summary: string;
  html: string;
  createdAt: string;
  builderMode?: BuilderMode;
  requirements?: RequirementSpecItem[];
  verified?: boolean;
  repairApplied?: boolean;
  architectureNotes?: string;
  designPalette?: string;
  suggestedUpgrades?: string[];
}

export interface StudioProject {
  id: string;
  name: string;
  target: AppTarget;
  description: string;
  screens: number;
  html: string;
  updatedAt: string;
  versions: AppVersion[];
}

export interface StarterTemplate {
  id: string;
  name: string;
  target: AppTarget;
  category: string;
  summary: string;
  prompt: string;
  screens: number;
  html: string;
}

export interface GenerateAppRequest {
  prompt: string;
  target: AppTarget;
  currentHtml?: string;
  projectName?: string;
  mode?: BuilderMode;
  referenceImageDataUrl?: string;
}

export interface GenerateAppResponse {
  name: string;
  summary: string;
  screens: number;
  html: string;
  requirements: RequirementSpecItem[];
  architectureNotes?: string;
  designPalette?: string;
  suggestedUpgrades?: string[];
  verified: boolean;
  repairApplied: boolean;
  builderMode: BuilderMode;
}

export type BuilderStreamStage = 'architect' | 'build' | 'verify' | 'repair' | 'done';

export interface BuilderStreamEvent {
  type: 'stage' | 'spec' | 'result' | 'error';
  stage?: BuilderStreamStage;
  labelAr?: string;
  labelEn?: string;
  requirements?: RequirementSpecItem[];
  architectureNotes?: string;
  designPalette?: string;
  result?: GenerateAppResponse;
  error?: string;
}

export type TicketStatus = 'open' | 'in_progress' | 'resolved';

export type TicketPriority = 'low' | 'normal' | 'high';

export type TicketCategory = 'technical' | 'billing' | 'publishing' | 'feature';

export interface SupportTicket {
  id: string;
  reference: string;
  customerName: string;
  customerEmail: string;
  category: TicketCategory;
  priority: TicketPriority;
  subject: string;
  message: string;
  status: TicketStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SupportChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  shouldOfferTicket?: boolean;
  suggestedSubject?: string;
  suggestedCategory?: TicketCategory;
}

export interface PublishedApp {
  slug: string;
  projectId: string;
  name: string;
  target: AppTarget;
  html: string;
  publishedAt: string;
  views: number;
  creatorName: string;
  creatorEmail: string;
  priceCents: number;
  summary: string;
  salesCount: number;
  grossRevenueCents: number;
  creatorEarningsCents: number;
  platformFeesCents: number;
  dailyViews?: Record<string, number>;
  ownerUid?: string;
  avgRating?: number;
  reviewsCount?: number;
  customDomain?: string;
  customDomainVerified?: boolean;
  customDomainToken?: string;
}

export interface MarketplaceReview {
  id: string;
  slug: string;
  reviewerName: string;
  reviewerEmail?: string;
  rating: number;
  comment: string;
  verifiedBuyer?: boolean;
  createdAt: string;
}

export type NotificationEventType =
  | 'purchase_receipt'
  | 'creator_sale'
  | 'ticket_created'
  | 'ticket_updated'
  | 'payout_completed';

export interface EmailNotificationRecord {
  id: string;
  toEmail: string;
  subject: string;
  bodyPreview: string;
  eventType: NotificationEventType;
  deliveryMode: 'resend' | 'sandbox_log';
  status: 'sent' | 'logged' | 'failed';
  createdAt: string;
}

export interface NotificationPreferences {
  salesAlerts: boolean;
  purchaseReceipts: boolean;
  supportUpdates: boolean;
  payoutReceipts: boolean;
}

export interface SaleTransaction {
  id: string;
  reference: string;
  slug: string;
  appName: string;
  creatorName: string;
  creatorEmail: string;
  buyerName: string;
  buyerEmail: string;
  grossCents: number;
  creatorShareCents: number;
  platformFeeCents: number;
  platformFeePercent: number;
  mode: 'stripe' | 'test';
  unlockToken: string;
  createdAt: string;
}

export type CardBrand = 'Visa' | 'Mastercard' | 'Amex' | 'Card';

export interface WalletCard {
  id: string;
  userEmail: string;
  holderName: string;
  brand: CardBrand;
  last4: string;
  maskedNumber: string;
  expiryMonth: string;
  expiryYear: string;
  label?: string;
  isDefault: boolean;
  createdAt: string;
}

export interface UserWalletSummary {
  userEmail: string;
  displayName: string;
  isPlatformOwner: boolean;
  creatorEarnedCents: number;
  platformOwnerEarnedCents: number;
  totalEarnedCents: number;
  withdrawnCents: number;
  availableCents: number;
}

export interface PayoutRequest {
  id: string;
  reference: string;
  creatorEmail: string;
  creatorName: string;
  amountCents: number;
  payoutMethod: string;
  cardId?: string;
  cardSummary?: string;
  status: 'pending' | 'completed' | 'paid';
  createdAt: string;
}

export interface PlatformSettings {
  feePercent: number;
  ownerEmail: string;
  adminPasscodeHash: string | null;
}
