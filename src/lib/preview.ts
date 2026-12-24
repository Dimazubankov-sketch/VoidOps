// Local-only preview. No network deliveries. The Fastify build uses the real routes.
import { ApiError } from "./api";
import { user } from "./session";
import {
  canonicalAddress,
  makeSnippet,
  subjectWithPrefix,
  MAIL_ATTACHMENTS_TOTAL_MAX_BYTES,
  type DraftDto,
  type MailMessageDto,
  type MailAddressDto,
  type MailRecipientDto,
} from "@voidex/shared";
const me = { address: user.mailAddress, name: user.firstName };
const people = [
  { address: "team@voidops.ru", name: "VoidOps" },
  { address: "mira@voidops.ru", name: "Мира Орлова" },
  { address: "max@voidops.ru", name: "Максим Волков" },
  me,
];
const uuid = () => crypto.randomUUID(),
  now = () => new Date().toISOString();
type State = { messages: MailMessageDto[]; drafts: DraftDto[]; files: Record<string, File> };
function seed(): State {
  const messages = [
    [
      "Добро пожаловать в VoidOps",
      "Это локальная версия почты. Здесь можно проверить папки, поиск и вложения. Напиши себе на demo@voidops, чтобы увидеть письмо во входящих. Письма сохраняются только в этом браузере и не уходят другим людям.",
    ],
    [
      "Макеты для телефона",
      "Привет! Обновила макеты почты. Посмотри, удобно ли открывать папки одним свайпом и писать ответ с телефона.",
    ],
    ["Встреча по Atlas", "Давай в пятницу в 15:00 обсудим карту проекта. Я подготовлю список вопросов по навигации."],
  ].map(([subject, body], i): MailMessageDto => {
    const date = new Date(Date.now() - [0, 3600000, 86400000][i]).toISOString();
    return {
      subject,
      body,
      from: i === 0 ? { ...people[i], system: "voidops" } : people[i],
      recipients: [{ ...me, kind: "to" }],
      id: uuid(),
      threadId: uuid(),
      folder: "inbox",
      status: "sent",
      read: i === 2,
      starred: i === 1,
      sentAt: date,
      createdAt: date,
      updatedAt: date,
      isOwn: false,
      attachments: [],
      notesCards: [],
      inReplyToId: null,
      forwardOfId: null,
    };
  });
  return { messages, drafts: [], files: {} };
}
const database = new Promise<IDBDatabase>((resolve, reject) => {
  const r = indexedDB.open("voidops-preview", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("mail");
  r.onerror = () => reject(r.error);
  r.onsuccess = () => resolve(r.result);
});
export async function handle(method: string, path: string, body: unknown) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const tx = db.transaction("mail", "readwrite"),
      store = tx.objectStore("mail"),
      read = store.get("state");
    let result: unknown;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error);
    read.onsuccess = () => {
      try {
        const state: State = read.result || seed();
        result = dispatch(state, method, new URL(path, location.origin), body);
        if (!read.result || method !== "GET") store.put(state, "state");
      } catch (e) {
        reject(e);
        tx.abort();
      }
    };
  });
}
function dispatch(s: State, method: string, url: URL, input: unknown) {
  const [route, id, sub, fileId] = url.pathname.slice("/api/mail/".length).split("/");
  const q = (url.searchParams.get("q") || "").trim().toLowerCase(),
    view = url.searchParams.get("view");
  const b = input as DraftDto & { threadIds: string[]; action: string };
  const addr = (value: string) => canonicalAddress(value, "voidops.ru");
  const find = (value: string) => people.find((p) => p.address === addr(value));
  const matches = (p: MailAddressDto) => (p.name + " " + p.address).toLowerCase().includes(q);
  const visible = (m: MailMessageDto) => (view === "trash" ? m.folder === "trash" : m.folder !== "trash");
  const own = (m: MailMessageDto) => m.isOwn && m.folder !== "trash";
  const messages = s.messages;
  const count = (folder: string) =>
    new Set(
      messages
        .filter((m) => !m.read && (folder === "starred" ? m.starred && m.folder !== "trash" : m.folder === folder))
        .map((m) => m.threadId),
    ).size;
  if (route === "summary")
    return {
      address: me.address,
      displayName: me.name,
      unread: { inbox: count("inbox"), archive: count("archive"), starred: count("starred") },
      totals: { drafts: s.drafts.length, trash: messages.filter((m) => m.folder === "trash").length },
    };
  if (route === "contacts") return people.filter(matches);
  if (route === "resolve") {
    const a = url.searchParams.get("address") || "";
    return { address: addr(a), exists: !!find(a), internal: addr(a).endsWith("@voidops.ru"), name: find(a)?.name || null };
  }
  if (route === "attachments") return s.files[id];
  if (route === "drafts") {
    if (!id) {
      const original = messages.find((m) => m.id === b.replyToMessageId);
      const forwarded = messages.find((m) => m.id === b.forwardOfMessageId);
      const d: DraftDto = {
        to: [],
        cc: [],
        bcc: [],
        body: "",
        subject: "",
        replyToMessageId: null,
        forwardOfMessageId: null,
        ...(input as Partial<DraftDto>),
        attachments:
          forwarded?.attachments.map((a) => {
            const key = uuid();
            s.files[key] = s.files[a.id];
            return { ...a, id: key };
          }) || [],
        notesCards: [],
        id: uuid(),
        threadId: original?.threadId || null,
        updatedAt: now(),
      };
      s.drafts.unshift(d);
      return d;
    }
    const d = s.drafts.find((d) => d.id === id);
    if (!d) throw new ApiError("not_found", 404);
    if (sub === "attachments") {
      if (fileId) {
        delete s.files[fileId];
        d.attachments = d.attachments.filter((a) => a.id !== fileId);
        return {};
      }
      const file = input as File;
      if (d.attachments.reduce((n, a) => n + a.size, file.size) > MAIL_ATTACHMENTS_TOTAL_MAX_BYTES)
        throw new ApiError("attachment_limit");
      const a = { id: uuid(), filename: file.name, mimeType: file.type, size: file.size };
      s.files[a.id] = file;
      d.attachments.push(a);
      return a;
    }
    if (sub === "send") {
      const recipients: MailRecipientDto[] = [];
      for (const kind of ["to", "cc", "bcc"] as const)
        for (const a of d[kind]) {
          const p = find(a);
          if (!p)
            throw new ApiError(addr(a).endsWith("@voidops.ru") ? "recipient_not_found" : "recipient_external", 422, {
              addresses: [a],
            });
          recipients.push({ ...p, kind });
        }
      if (!recipients.length) throw new ApiError("no_recipients");
      const threadId = d.threadId || uuid(),
        date = now();
      messages.push({
        id,
        threadId,
        subject: d.subject,
        body: d.body,
        from: me,
        recipients,
        status: "sent",
        isOwn: true,
        folder: recipients.some((p) => p.address === me.address) ? "inbox" : "sent",
        read: true,
        starred: false,
        createdAt: date,
        sentAt: date,
        updatedAt: date,
        inReplyToId: d.replyToMessageId,
        forwardOfId: d.forwardOfMessageId,
        attachments: d.attachments,
        notesCards: [],
      });
      s.drafts = s.drafts.filter((x) => x !== d);
      return { threadId, messageId: id };
    }
    if (method === "DELETE") {
      s.drafts = s.drafts.filter((x) => x !== d);
      for (const a of d.attachments) delete s.files[a.id];
      return {};
    }
    if (method === "PUT") Object.assign(d, b, { updatedAt: now() });
    return d;
  }
  if (route === "messages") {
    const m = messages.find((m) => m.id === id);
    if (!m) throw new ApiError("not_found");
    if (method === "PATCH") return Object.assign(m, b);
    const mode = url.searchParams.get("mode"),
      forward = mode === "forward";
    const to = m.isOwn ? m.recipients.map((p) => p.address) : [m.from.address];
    const cc =
      mode === "reply_all"
        ? m.recipients
            .filter((p) => p.address !== me.address && !to.includes(p.address) && p.kind !== "bcc")
            .map((p) => p.address)
        : [];
    return {
      to: forward ? [] : to,
      cc,
      subject: subjectWithPrefix(m.subject, forward ? "Fwd" : "Re"),
      body: "\n\n" + m.from.name + " пишет:\n> " + m.body.replaceAll("\n", "\n> "),
      ...(forward ? { forwardOfMessageId: id } : { replyToMessageId: id }),
    };
  }
  if (id === "actions") {
    const selected = messages.filter((m) => b.threadIds.includes(m.threadId) && visible(m));
    for (const m of selected)
      switch (b.action) {
        case "read":
        case "unread":
          m.read = b.action === "read";
          break;
        case "star":
        case "unstar":
          m.starred = b.action === "star";
          break;
        case "archive":
          if (m.folder === "inbox") m.folder = "archive";
          break;
        case "trash":
          m.folder = "trash";
          break;
        case "restore":
        case "inbox":
          m.folder = m.isOwn && !m.recipients.some((p) => p.address === me.address) ? "sent" : "inbox";
          break;
        case "delete_forever":
          if (m.folder === "trash") {
            s.messages = s.messages.filter((x) => x !== m);
            for (const a of m.attachments) delete s.files[a.id];
          }
          break;
      }
    return { changed: selected.length };
  }
  const thread = (key: string) =>
    messages.filter((m) => m.threadId === key && visible(m)).sort((x, y) => x.createdAt.localeCompare(y.createdAt));
  if (id) {
    const list = thread(id);
    if (!list.length) throw new ApiError("not_found", 404);
    return { id, subject: list[0].subject, messages: list };
  }
  if (view === "drafts")
    return {
      nextCursor: null,
      items: s.drafts
        .filter((d) => [d.subject, d.body, ...d.to].join(" ").toLowerCase().includes(q))
        .map((d) => ({
          id: d.id,
          draftId: d.id,
          hasDraft: true,
          subject: d.subject,
          snippet: makeSnippet(d.body),
          lastMessageAt: d.updatedAt,
          participants: d.to.map((a) => find(a) || { address: a, name: null }),
          messageCount: 1,
          unread: false,
          starred: false,
          hasAttachments: !!d.attachments.length,
        })),
    };
  const ids = new Set(
    messages
      .filter(
        (m) =>
          visible(m) &&
          (view === "starred" ? m.starred : view === "sent" ? own(m) : m.folder === view) &&
          ([m.subject, m.body].join(" ").toLowerCase().includes(q) || [m.from, ...m.recipients].some(matches)),
      )
      .map((m) => m.threadId),
  );
  const items = [...ids]
    .map((key) => {
      const list = thread(key),
        last = list[list.length - 1],
        people = list.flatMap((m) => (m.isOwn ? m.recipients : [m.from]));
      return {
        id: key,
        participants: [...new Map(people.map((p) => [p.address, p])).values()],
        subject: list[0].subject,
        snippet: makeSnippet(last.body),
        messageCount: list.length,
        unread: list.some((m) => !m.read),
        starred: list.some((m) => m.starred),
        lastMessageAt: last.createdAt,
        hasDraft: s.drafts.some((d) => d.threadId === key),
        hasAttachments: list.some((m) => m.attachments.length),
      };
    })
    .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
  return { items, nextCursor: null };
}
