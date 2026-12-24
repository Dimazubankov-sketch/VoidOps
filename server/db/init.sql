CREATE TABLE users(id uuid primary key default gen_random_uuid(),first_name text not null,last_name text not null,status text not null default 'active');
CREATE TABLE files(id uuid primary key default gen_random_uuid(),payload text not null);
CREATE TABLE "mail_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"local_part" text NOT NULL,
	"domain" text NOT NULL,
	"address" text NOT NULL,
	"transport" text DEFAULT 'internal' NOT NULL,
	"is_primary" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE "mail_attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"message_id" uuid NOT NULL,
	"filename" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"storage_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE "mail_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"message_id" uuid NOT NULL,
	"thread_id" uuid,
	"role" text NOT NULL,
	"folder" text NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"is_starred" boolean DEFAULT false NOT NULL,
	"sort_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE "mail_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"thread_id" uuid,
	"sender_account_id" uuid,
	"sender_address" text NOT NULL,
	"sender_name" text NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"snippet" text DEFAULT '' NOT NULL,
	"status" text NOT NULL,
	"transport" text DEFAULT 'internal' NOT NULL,
	"in_reply_to_id" uuid,
	"forward_of_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone
);
CREATE TABLE "mail_recipients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"message_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"address" text NOT NULL,
	"name" text,
	"account_id" uuid,
	"position" integer DEFAULT 0 NOT NULL
);
CREATE TABLE "mail_threads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_message_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "mail_accounts" ADD CONSTRAINT "mail_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "mail_attachments" ADD CONSTRAINT "mail_attachments_message_id_mail_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."mail_messages"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "mail_entries" ADD CONSTRAINT "mail_entries_account_id_mail_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."mail_accounts"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "mail_entries" ADD CONSTRAINT "mail_entries_message_id_mail_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."mail_messages"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "mail_entries" ADD CONSTRAINT "mail_entries_thread_id_mail_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."mail_threads"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "mail_messages" ADD CONSTRAINT "mail_messages_thread_id_mail_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."mail_threads"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "mail_messages" ADD CONSTRAINT "mail_messages_sender_account_id_mail_accounts_id_fk" FOREIGN KEY ("sender_account_id") REFERENCES "public"."mail_accounts"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "mail_recipients" ADD CONSTRAINT "mail_recipients_message_id_mail_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."mail_messages"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "mail_recipients" ADD CONSTRAINT "mail_recipients_account_id_mail_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."mail_accounts"("id") ON DELETE set null ON UPDATE no action;
CREATE UNIQUE INDEX "mail_accounts_address_uq" ON "mail_accounts" USING btree ("address");
CREATE UNIQUE INDEX "mail_accounts_local_uq" ON "mail_accounts" USING btree ("local_part","domain");
CREATE INDEX "mail_accounts_user_idx" ON "mail_accounts" USING btree ("user_id");
CREATE INDEX "mail_attachments_message_idx" ON "mail_attachments" USING btree ("message_id");
CREATE UNIQUE INDEX "mail_entries_account_message_uq" ON "mail_entries" USING btree ("account_id","message_id");
CREATE INDEX "mail_entries_folder_idx" ON "mail_entries" USING btree ("account_id","folder","sort_at") WHERE "mail_entries"."deleted_at" is null;
CREATE INDEX "mail_entries_thread_idx" ON "mail_entries" USING btree ("account_id","thread_id");
CREATE INDEX "mail_messages_thread_idx" ON "mail_messages" USING btree ("thread_id");
CREATE INDEX "mail_messages_sender_idx" ON "mail_messages" USING btree ("sender_account_id","status");
CREATE INDEX "mail_recipients_message_idx" ON "mail_recipients" USING btree ("message_id");
ALTER TABLE mail_messages ADD COLUMN IF NOT EXISTS notes_cards jsonb NOT NULL DEFAULT '[]';