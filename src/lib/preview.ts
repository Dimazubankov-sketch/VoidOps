// Local-only preview. No network deliveries. The Fastify build uses the real routes.
import { ApiError } from "./api";
import { boxes, demo, renameLocal, user } from "./session";
import {
  canonicalAddress,
  deliveryFolder,
  type Sender,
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
  ...["Match", "Atlas", "Voidex"].map((name) => ({ name, address: name.toLowerCase() + "@voidops.ru" })),
];
const uuid = () => crypto.randomUUID(),
  now = () => new Date().toISOString();
type State = {
  messages: MailMessageDto[];
  drafts: (DraftDto & { at?: string })[];
  rules?: Record<string, { blocked?: boolean; muted?: boolean }>;
  files: Record<string, File>;
};
function seed(me: MailAddressDto): State {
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
    ["Обновления Match", "В профиле появились новые настройки историй. Откройте раздел оформления, чтобы попробовать их."],
    ["Ваша карта в Atlas", "Начните с пустой карты и свяжите первые две заметки."],
    ["Новости Voidex", "В этом выпуске рассказываем о новых приложениях экосистемы."],
  ].map(([subject, body], i): MailMessageDto => {
    const date = new Date(Date.now() - [0, 3600000, 86400000, 172800000, 259200000, 345600000][i]).toISOString();
    return {
      subject,
      body,
      from: i === 0 ? { ...people[i], system: "voidops" } : people[i],
      recipients: [{ ...me, kind: "to" }],
      id: uuid(),
      threadId: uuid(),
      folder: "inbox",
      status: "sent",
      read: i >= 2,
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
const changes = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("mail-changes");
changes?.addEventListener("message", () => window.dispatchEvent(new Event("mail-refresh")));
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
    let changed = false;
    tx.oncomplete = () => {
      resolve(result);
      if (changed) {
        changes?.postMessage(true);
        window.dispatchEvent(new Event("mail-refresh"));
      }
    };
    tx.onabort = () => reject(tx.error);
    read.onsuccess = () => {
      try {
        const accounts = boxes();
        const all: Record<string, State> = read.result?.messages ? { [demo]: read.result } : read.result || {};
        let dirty = !read.result || !!read.result.messages;
        if (read.result?.messages) all[demo].messages.push(...seed(accounts[0]).messages.slice(3));
        for (const box of accounts)
          if (!all[box.address]) {
            all[box.address] = box.address === demo ? seed(box) : { messages: [], drafts: [], files: {} };
            dirty = true;
          }
        for (const box of accounts) {
          const state = all[box.address];
          for (const d of state.drafts)
            if (d.at && d.at <= now()) {
              dispatch(all, box.address, "POST", new URL("/api/mail/drafts/" + d.id + "/send", location.origin), {}, true);
              dirty = true;
            }
        }
        result = path === "/api/mail/tick" ? dirty : dispatch(all, me.address, method, new URL(path, location.origin), body);
        if (dirty || method !== "GET") store.put(all, "state");
        changed = dirty || routeChange(path, method);
      } catch (e) {
        reject(e);
        tx.abort();
      }
    };
  });
}
function dispatch(all: Record<string, State>, owner: string, method: string, url: URL, input: unknown, due = false) {
  const s = all[owner],
    account = boxes().find((x) => x.address === owner)!;
  const me = { address: owner, name: account.name };
  const directory = [...people, ...boxes().map(({ address, name }) => ({ address, name }))];
  const rules = (s.rules ??= {});
  const [route, id, sub, fileId] = url.pathname.slice("/api/mail/".length).split("/");
  const q = (url.searchParams.get("q") || "").trim().toLowerCase(),
    view = url.searchParams.get("view") || (input as { view?: string } | undefined)?.view;
  const b = input as DraftDto & { threadIds: string[]; action: string };
  const addr = (value: string) => canonicalAddress(value, "voidops.ru");
  const find = (value: string) => directory.find((p) => p.address === addr(value));
  const matches = (p: MailAddressDto) => (p.name + " " + p.address).toLowerCase().includes(q);
  const visible = (m: MailMessageDto) => (view === "all" ? ["inbox","sent"].includes(m.folder) : view === "trash" ? m.folder === "trash" : m.folder !== "trash");
  const own = (m: MailMessageDto) => m.isOwn && m.folder !== "trash";
  const messages = s.messages;
  const count = (folder: string) =>
    new Set(
      messages
        .filter((m) => !m.read && (folder === "starred" ? m.starred && m.folder !== "trash" : m.folder === folder))
        .map((m) => m.threadId),
    ).size;
  if (route === "profile") {
    renameLocal((input as { name: string }).name);
    return {};
  }
  if (route === "rules") {
    const { addresses, field, value } = input as { addresses: string[]; field: "muted" | "blocked"; value: boolean };
    for (const a of addresses) (rules[a] ??= {})[field] = value;
    return {};
  }
  if (route === "senders") {
    const senders = new Map<string, Sender>();
    for (const m of messages.filter((m) => !m.isOwn)) {
      const address = m.from.address;
      const x = senders.get(address) ?? {
        address,
        name: m.from.name || address,
        count: 0,
        company: !!m.from.system || people.slice(3).some((p) => p.address === address),
        muted: false,
        blocked: false,
        latest: null,
        ...rules[address],
      };
      x.count++;
      if (!m.read && m.folder === "inbox" && (!x.latest || m.createdAt > x.latest)) x.latest = m.createdAt;
      senders.set(address, x);
    }
    for (const address of Object.keys(rules))
      if (!senders.has(address))
        senders.set(address, {
          address,
          name: address,
          count: 0,
          company: false,
          latest: null,
          muted: false,
          blocked: false,
          ...rules[address],
        });
    return [...senders.values()];
  }
  if (route === "summary")
    return {
      address: me.address,
      displayName: me.name,
      registered: account.registered,
      unread: { spam: count("spam"), inbox: count("inbox"), archive: count("archive"), starred: count("starred") },
      totals: {
        scheduled: s.drafts.filter((d) => d.at).length,
        drafts: s.drafts.filter((d) => !d.at).length,
        trash: messages.filter((m) => m.folder === "trash").length,
      },
    };
  if (route === "contacts") return directory.filter(matches);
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
    if (sub === "schedule" && (input as { at: string | null }).at === null) {
      if (!d.at) throw new ApiError("not_found");
      delete d.at;
      return {};
    }
    if (d.at && !due && method !== "GET") throw new ApiError("validation_failed");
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
    if (sub === "send" || sub === "schedule") {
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
      if (sub === "schedule") {
        const at = (input as { at: string }).at;
        if (!(Date.parse(at) > Date.now())) throw new ApiError("validation_failed");
        d.at = at;
        return {};
      }
      const threadId = d.threadId || uuid(),
        date = d.at || now();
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
      const sent = messages.at(-1)!;
      for (const address of new Set(recipients.map((r) => r.address))) {
        const target = all[address];
        if (!target || address === owner || target.rules?.[owner]?.blocked) continue;
        target.messages.push({
          ...sent,
          isOwn: false,
          read: false,
          folder: deliveryFolder(Date.parse(account.registered), Date.parse(date)),
          recipients: recipients.filter((r) => r.kind !== "bcc" || r.address === address),
          attachments: sent.attachments.map((a) => {
            const key = uuid();
            target.files[key] = s.files[a.id];
            return { ...a, id: key };
          }),
        });
      }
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
    const selected = messages.filter(
      (m) =>
        b.threadIds.includes(m.threadId) &&
        (["restore", "delete_forever"].includes(b.action) ? m.folder === "trash" : visible(m)),
    );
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
        case "spam":
          if (["inbox", "archive"].includes(m.folder)) m.folder = "spam";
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
  if (view === "drafts" || view === "scheduled")
    return {
      nextCursor: null,
      items: s.drafts
        .filter((d) => !!d.at === (view === "scheduled"))
        .sort((a, b) => (a.at || "").localeCompare(b.at || ""))
        .filter((d) => [d.subject, d.body, ...d.to].join(" ").toLowerCase().includes(q))
        .map((d) => ({
          id: d.id,
          draftId: d.id,
          hasDraft: true,
          subject: d.subject,
          snippet: makeSnippet(d.body),
          lastMessageAt: d.at || d.updatedAt,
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
          (view === "all" || (view === "starred" ? m.starred : view === "sent" ? own(m) : m.folder === view)) &&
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
        hasDraft: s.drafts.some((d) => !d.at && d.threadId === key),
        hasAttachments: list.some((m) => m.attachments.length),
      };
    })
    .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
  return { items, nextCursor: null };
}

function routeChange(path: string, method: string) {
  return method !== "GET" && (path.endsWith("/send") || path.endsWith("/schedule"));
}
