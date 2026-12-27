import { test } from "node:test";
import assert from "node:assert/strict";
import { openDatabase } from "./services/context";
import { DraftCreateSchema } from "@voidex/shared";
test("Mailbox isolation, delivery, attachments, search, BCC, reply, archive and trash", async (t) => {
  const { client, mail, account } = await openDatabase();
  t.after(() => client.close());
  const a = await account("alice", "Alice"),
    b = await account("bob", "Bob"),
    c = await account("carol", "Carol");
  await client.query("update mail_accounts set created_at=now()-interval '8 days'");
  const d = await mail.createDraft(
    a,
    DraftCreateSchema.parse({ to: ["bob@voidops"], bcc: ["carol"], subject: "Hello", body: "test" }),
  );
  await assert.rejects(mail.getDraft(b, d.id));
  const file = await mail.addAttachment(a, d.id, { filename: "file.txt", data: Buffer.from("test") });
  await assert.rejects(mail.attachment(b, file.id));
  const { threadId: id } = await mail.sendDraft(a, d.id);
  assert.equal((await mail.attachment(b, file.id)).data.toString(), "test");
  assert.equal((await mail.summary(b)).unread.inbox, 1);
  assert.equal((await mail.list(b, { view: "inbox", limit: 10, q: "hello" })).items.length, 1);
  assert.equal(
    (await mail.thread(b, id, "inbox")).messages[0].recipients.some((r) => r.kind === "bcc"),
    false,
  );
  assert.equal((await mail.summary(c)).unread.inbox, 1);
  await mail.send(b, DraftCreateSchema.parse({ to: ["alice"], replyToMessageId: d.id, subject: "Re: Hello", body: "ok" }));
  assert.equal((await mail.thread(a, id, "inbox")).messages.length, 2);
  for (const action of ["archive", "trash", "restore"] as const) await mail.threadAction(b, [id], action);
  const sys = await mail.deliverSystem((await mail.accountFor(a)).id, {
    fromName: "VoidOps",
    subject: "Notice",
    body: "ok",
  });
  assert.equal((await mail.thread(a, sys.threadId, "inbox")).messages[0].from.system, "voidops");
  await assert.rejects(mail.send(a, DraftCreateSchema.parse({ to: ["other@example.org"] })));
});
test("Authenticated HTTP routes deliver a message between separate accounts", async (t) => {
  process.env.NODE_ENV = "test";
  const alice = crypto.randomUUID(),
    bob = crypto.randomUUID();
  process.env.VOIDOPS_ACCOUNTS = JSON.stringify({ alice, bob });
  const { app } = await import("./start");
  t.after(() => app.close());
  const headers = { authorization: "Bearer " + alice };
  assert.equal((await app.inject("/api/mail/summary")).statusCode, 401);
  const draft = await app.inject({
    url: "/api/mail/drafts",
    method: "POST",
    headers,
    payload: { subject: "Hello", to: ["bob@voidops"], body: "test" },
  });
  assert.equal(draft.statusCode, 201, draft.body);
  const sent = await app.inject({ url: "/api/mail/drafts/" + draft.json().id + "/send", method: "POST", headers });
  assert.equal(sent.statusCode, 200, sent.body);
  const result = await app.inject({ url: "/api/mail/threads?view=spam", headers: { authorization: "Bearer " + bob } });
  assert.equal(result.json().items[0].subject, "Hello");
});
test("Queue ownership, cancellation, spam cutoff, mute and delivery rules", async (t) => {
  const { client, mail, account } = await openDatabase();
  t.after(() => client.close());
  const a = await account("a1", "Alice"),
    b = await account("b1", "Bob");
  const input = DraftCreateSchema.parse({ to: ["b1"], subject: "scheduled" });
  const d = await mail.createDraft(a, input);
  const at = new Date(Date.now() + 3600000).toISOString();
  await assert.rejects(mail.schedule(b, d.id, at));
  await assert.rejects(mail.schedule(a, d.id, new Date(0).toISOString()));
  await mail.schedule(a, d.id, at);
  await assert.rejects(mail.sendDraft(a, d.id));
  await mail.deliverDue();
  assert.equal((await mail.list(a, { view: "scheduled", limit: 10 })).items[0].lastMessageAt, at);
  assert.equal((await mail.summary(b)).unread.spam, 0);
  await mail.schedule(a, d.id, null);
  assert.equal((await mail.summary(a)).totals.drafts, 1);
  await mail.schedule(a, d.id, at);
  await client.query("update mail_entries set sort_at=now() where folder='scheduled'");
  await mail.deliverDue();
  await mail.deliverDue();
  assert.equal((await mail.summary(a)).totals.scheduled, 0);
  assert.equal((await mail.summary(b)).unread.spam, 1);
  const id = (await mail.list(b, { view: "spam", limit: 10 })).items[0].id;
  const all = async () => (await mail.list(b, { view: "all", limit: 10 })).items.map(item => item.id);
  assert.deepEqual(await all(), []);
  assert.equal((await mail.list(a, { view: "all", limit: 10 })).items.length, 1);
  await mail.threadAction(b, [id], "inbox");
  assert.deepEqual(await all(), [id]);
  await mail.threadAction(b, [id], "archive", "all");
  assert.deepEqual(await all(), []);
  await mail.threadAction(b, [id], "inbox");
  await mail.threadAction(b, [id], "trash", "all");
  assert.deepEqual(await all(), []);
  await mail.threadAction(b, [id], "restore");
  await mail.threadAction(b, [id], "inbox");
  assert.equal((await mail.summary(b)).unread.inbox, 1);
  await mail.threadAction(b, [id], "spam");
  await client.query("update mail_accounts set created_at=now()-interval '7 days'");
  const addresses = ["a1@voidops.ru"];
  await mail.rules(b, { addresses, field: "muted", value: true });
  await mail.send(a, input);
  assert.equal((await mail.summary(b)).unread.inbox, 1);
  assert.equal((await mail.senders(b))[0].muted, true);
  await mail.rules(b, { addresses, field: "blocked", value: true });
  await mail.send(a, input);
  assert.equal((await mail.senders(b))[0].count, 2);
  await mail.rules(b, { addresses, field: "blocked", value: false });
  await mail.send(a, input);
  assert.equal((await mail.senders(b))[0].count, 3);
});
