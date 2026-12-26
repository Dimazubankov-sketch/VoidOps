import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type {NotesCardDto} from '@voidex/shared'
const usersDef={id:uuid("id").primaryKey().defaultRandom(),firstName:text("first_name").notNull(),lastName:text("last_name").notNull(),status:text("status").notNull()}
export const users=pgTable('users',usersDef)
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => ts("created_at").notNull().defaultNow();
export const mailAccounts = pgTable(
  "mail_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    localPart: text("local_part").notNull(),
    domain: text("domain").notNull(),
    address: text("address").notNull(),
    transport: text("transport", { enum: ["internal"] }).notNull().default("internal"),
    isPrimary: boolean("is_primary").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("mail_accounts_address_uq").on(t.address),
    uniqueIndex("mail_accounts_local_uq").on(t.localPart, t.domain),
    index("mail_accounts_user_idx").on(t.userId),
  ],
);

/** A conversation. Visibility is never granted by the thread — only by mailbox entries. */
export const mailThreads = pgTable("mail_threads", {
  id: uuid("id").primaryKey().defaultRandom(),
  subject: text("subject").notNull(),
  createdAt: createdAt(),
  lastMessageAt: ts("last_message_at").notNull().defaultNow(),
});

/** A single message (draft or sent). Content is stored once and shared by all recipients. */
export const mailMessages = pgTable(
  "mail_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    threadId: uuid("thread_id").references(() => mailThreads.id, { onDelete: "cascade" }),
    senderAccountId: uuid("sender_account_id")
      .references(() => mailAccounts.id, { onDelete: "cascade" }),
    senderAddress: text("sender_address").notNull(),
    senderName: text("sender_name").notNull(),
    subject: text("subject").notNull().default(""),
    body: text("body").notNull().default(""),
    snippet: text("snippet").notNull().default(""),
    status: text("status", { enum: ["draft", "sent"] }).notNull(),
    transport: text("transport", { enum: ["internal"] }).notNull().default("internal"),
    inReplyToId: uuid("in_reply_to_id"),
    forwardOfId: uuid("forward_of_id"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
    sentAt: ts("sent_at"),
    /** Step 2.6: Voidex Notes share cards attached to the letter. */
    notesCards: jsonb("notes_cards").$type<NotesCardDto[]>().notNull().default(sql`'[]'::jsonb`),
  },
  (t) => [index("mail_messages_thread_idx").on(t.threadId), index("mail_messages_sender_idx").on(t.senderAccountId, t.status)],
);

export const mailRecipients = pgTable(
  "mail_recipients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    messageId: uuid("message_id")
      .notNull()
      .references(() => mailMessages.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["to", "cc", "bcc"] }).notNull(),
    address: text("address").notNull(),
    name: text("name"),
    accountId: uuid("account_id").references(() => mailAccounts.id, { onDelete: "set null" }),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("mail_recipients_message_idx").on(t.messageId)],
);

/**
 * A message as it appears in one mailbox: folder, read and star state are
 * per owner. A user can read a message only through an entry they own.
 */
export const mailEntries = pgTable(
  "mail_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => mailAccounts.id, { onDelete: "cascade" }),
    messageId: uuid("message_id")
      .notNull()
      .references(() => mailMessages.id, { onDelete: "cascade" }),
    threadId: uuid("thread_id").references(() => mailThreads.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["sender", "recipient"] }).notNull(),
    folder: text("folder", { enum: ["inbox", "sent", "drafts", "scheduled", "spam", "archive", "trash"] }).notNull(),
    isRead: boolean("is_read").notNull().default(false),
    isStarred: boolean("is_starred").notNull().default(false),
    /** Sort key: sent time for delivered mail, last edit for drafts. */
    sortAt: ts("sort_at").notNull().defaultNow(),
    deletedAt: ts("deleted_at"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("mail_entries_account_message_uq").on(t.accountId, t.messageId),
    index("mail_entries_folder_idx")
      .on(t.accountId, t.folder, t.sortAt)
      .where(sql`${t.deletedAt} is null`),
    index("mail_entries_thread_idx").on(t.accountId, t.threadId),
  ],
);

/**
 * Mail attachments: metadata only. The bytes live behind the `BlobStorage`
 * interface (services/blobs.ts), referenced by `storageKey`.
 */
export const mailAttachments = pgTable(
  "mail_attachments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    messageId: uuid("message_id")
      .notNull()
      .references(() => mailMessages.id, { onDelete: "cascade" }),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    storageKey: text("storage_key").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("mail_attachments_message_idx").on(t.messageId)],
);
