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
  const result = await app.inject({ url: "/api/mail/threads?view=inbox", headers: { authorization: "Bearer " + bob } });
  assert.equal(result.json().items[0].subject, "Hello");
});
