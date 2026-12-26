import { z } from 'zod'
import { MAIL_BODY_MAX, MAIL_RECIPIENTS_MAX, MAIL_SUBJECT_MAX, MAIL_VIEWS, type MailFolder, type RecipientKind } from './mail'
export * from './mail'
export * from './links'
export const LANGUAGE_CODES = ["en","ru","es","de","fr","pt","zh","ja","ko","tr"] as const
export type LanguageCode=typeof LANGUAGE_CODES[number]
export interface NotesCardDto {token:string; title:string}
const id=z.string().uuid()
// ---- mail -----------------------------------------------------------------

export const MailListQuerySchema = z.object({
  view: z.enum(MAIL_VIEWS).default("inbox"),
  q: z.string().max(200).optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const MailThreadQuerySchema = z.object({ view: z.enum(MAIL_VIEWS).default("inbox") });

export const MailThreadActionSchema = z.object({
  threadIds: z.array(id).min(1).max(2000),
  action: z.enum(["spam", "archive", "trash", "restore", "delete_forever", "read", "unread", "star", "unstar", "inbox"]),
  view: z.enum(MAIL_VIEWS),
});

export const MailMessageFlagSchema = z.object({
  read: z.boolean().optional(),
  starred: z.boolean().optional(),
});

const addressList = z.array(z.string().min(1).max(254)).max(MAIL_RECIPIENTS_MAX);

export const DraftInputSchema = z.object({
  to: addressList.default([]),
  cc: addressList.default([]),
  bcc: addressList.default([]),
  subject: z.string().max(MAIL_SUBJECT_MAX).default(""),
  body: z.string().max(MAIL_BODY_MAX).default(""),
  /** Step 2.6: Voidex Notes share links attached as .txt / .prsn cards (omitted: unchanged). */
  notesTokens: z.array(z.string().regex(/^[A-Za-z0-9_-]{16,64}$/)).max(10).optional(),
});

export const DraftCreateSchema = DraftInputSchema.extend({
  /** Makes the draft a reply to this message (same thread). */
  replyToMessageId: id.optional(),
  /** Marks the draft as a forward of this message (new thread). */
  forwardOfMessageId: id.optional(),
});

export type DraftInput = z.infer<typeof DraftInputSchema>;
export type DraftCreateInput = z.infer<typeof DraftCreateSchema>;
export interface MailAddressDto {
  system?:import("./system-senders").SystemSenderId;
  address: string;
  name: string | null;
}

export interface MailSummaryDto {
  address: string;
  displayName: string;
  registered: string;
  unread: { spam:number; inbox: number; archive: number; starred: number };
  totals: { scheduled:number; drafts: number; trash: number };
}

export interface ThreadSummaryDto {
  id: string;
  subject: string;
  snippet: string;
  participants: MailAddressDto[];
  messageCount: number;
  unread: boolean;
  starred: boolean;
  lastMessageAt: string;
  hasDraft: boolean;
  /** At least one message of the conversation carries a file. */
  hasAttachments: boolean;
  /** For the drafts view each item is a single draft. */
  draftId?: string;
}

export interface MailAttachmentDto {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
}

export interface MailRecipientDto extends MailAddressDto {
  kind: RecipientKind;
}

export interface MailMessageDto {
  id: string;
  threadId: string;
  from: MailAddressDto;
  recipients: MailRecipientDto[];
  subject: string;
  body: string;
  status: "draft" | "sent";
  folder: MailFolder;
  read: boolean;
  starred: boolean;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
  inReplyToId: string | null;
  forwardOfId: string | null;
  isOwn: boolean;
  attachments: MailAttachmentDto[];
  /** Step 2.6: Voidex Notes cards (opening one checks access in Notes). */
  notesCards: NotesCardDto[];
}

export interface ThreadDetailDto {
  id: string;
  subject: string;
  messages: MailMessageDto[];
}

export interface DraftDto {
  id: string;
  threadId: string | null;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  body: string;
  replyToMessageId: string | null;
  forwardOfMessageId: string | null;
  updatedAt: string;
  attachments: MailAttachmentDto[];
  notesCards: NotesCardDto[];
}

export interface Paginated<T> {
  items: T[];
  nextCursor: string | null;
}
export const ErrorCode={
  ValidationFailed: "validation_failed",
  NotFound: "not_found",
  Unauthenticated: "unauthenticated",
  RecipientNotFound: "recipient_not_found",
  RecipientExternal: "recipient_external",
  NoRecipients: "no_recipients",
  DraftAlreadySent: "draft_already_sent",
  AttachmentTooLarge: "attachment_too_large",
  AttachmentTypeNotAllowed: "attachment_type_not_allowed",
  AttachmentLimit: "attachment_limit",
} as const
export type ErrorCode=typeof ErrorCode[keyof typeof ErrorCode]
export * from "./system-senders"

export interface Sender {
 address:string; name:string; count:number; company:boolean; blocked:boolean; muted:boolean; latest:string|null
}
export const deliveryFolder=(registered:number, sent:number)=>sent-registered < 7*86400000 ? "spam" : "inbox";
