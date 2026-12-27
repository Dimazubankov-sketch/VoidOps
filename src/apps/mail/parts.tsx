import {Bottom,Planner,remind} from "./planner"
import {RiArrowLeftSLine,RiArrowUpSLine,RiArrowDownSLine,RiBookmarkFill,RiBookmarkLine,RiMoreFill,RiPrinterLine,RiUserFill} from "@remixicon/react"
import {More,Links,useSenders,rule} from "./panels"
import {RiSpam2Line,RiTimeLine} from "@remixicon/react"
import {api} from "@/lib/api"
import {queryClient,qk} from "@/lib/query"
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  RiAttachment2,
  RiArchiveLine,
  RiArrowGoBackLine,
  RiDeleteBin6Line,
  RiDraftLine,
  RiInboxArchiveLine,
  RiInboxLine,
  RiMailLine,
  RiMailOpenLine,
  RiPencilLine,
  RiReplyAllLine,
  RiReplyLine,
  RiSendPlaneLine,
  RiShareForwardLine,
  RiStarFill,
  RiStarLine,
  RiCheckLine,
  RiSearchLine,
} from "@remixicon/react";
import { quoteStartLine, type MailMessageDto, type MailView, type ThreadSummaryDto } from "@voidex/shared";
import { cx } from "@/lib/cx";
import { errorMessage } from "@/lib/errors";
import { formatDate, formatShortDate, useLanguage, useT, type MessageKey } from "@/lib/i18n";
import { online, useSession } from "@/lib/session";
import { Avatar, MailGlyph } from "@/brand/brand";
import { SYSTEM_SENDERS, type SystemSenderId } from "@voidex/shared";
import { Button, EmptyState, IconButton, Notice, Skeleton } from "@/ui/controls";
import { ConfirmDialog, toast } from "@/ui/overlays";
import { useMailSummary } from "@/lib/mail-summary";
import { draftsApi, fetchComposeDefaults, useThread, useThreadAction, useThreadList, type ThreadAction } from "./data";
import { NotesFileCard } from "@/apps/notes/card";
import { MessageAttachments } from "./attachments";
import { useMail } from "./store";
import { VoidexSearchField } from "@/ui/search-field";
import { Linkified } from "@/lib/linkify";
import { useFormFactor } from "@/lib/form-factor";
import { SwipeToArchive } from "./swipe";


export const FOLDERS: { view: MailView; label: MessageKey; icon: typeof RiInboxLine }[] = [
  { view: "all", label: "Все ящики", icon: RiInboxArchiveLine },
  { view: "inbox", label: "mail.inbox", icon: RiInboxLine },
  { view: "starred", label: "mail.starred", icon: RiStarLine },
  { view: "sent", label: "mail.sent", icon: RiSendPlaneLine },
  { view:"scheduled",label:"Запланированные",icon:RiTimeLine },
  { view: "drafts", label: "mail.drafts", icon: RiDraftLine },
  { view: "archive", label: "mail.archive", icon: RiArchiveLine },
  { view:"spam",label:"Спам",icon:RiSpam2Line },
  { view: "trash", label: "mail.trash", icon: RiDeleteBin6Line },
];

// ---------------------------------------------------------------------------
// Folders

export function FolderNav() {
  const t = useT();
  const view = useMail((s) => s.view);
  const setView = useMail((s) => s.setView);
  const summary = useMailSummary().data;
  const count = (v: MailView) =>
    v==="scheduled"?summary?.totals.scheduled:v==="spam"?summary?.unread.spam:(v === "inbox" || v === "all") ? summary?.unread.inbox : v === "starred" ? summary?.unread.starred : v === "drafts" ? summary?.totals.drafts : v === "archive" ? summary?.unread.archive : 0;
  return (
    <nav className="flex flex-col gap-0.5" aria-label={t("mail.folders")}>
      {FOLDERS.map((f) => {
        const n = count(f.view) ?? 0;
        const active = view === f.view;
        return (
          <button
            key={f.view}
            onClick={() => setView(f.view)}
            data-testid={`folder-${f.view}`}
            className={cx(
              "flex h-11 items-center gap-3 rounded-2xl px-3.5 text-left text-[15px] transition-colors",
              active ? "bg-primary-soft font-semibold text-primary-strong" : "text-text hover:bg-surface-hover",
            )}
          >
            <f.icon className={cx("size-[19px]", active ? "text-primary" : "text-text-secondary")} />
            <span className="flex-1">{t(f.label)}</span>
            {n > 0 && (
              <span className={cx("min-w-6 rounded-full px-2 py-0.5 text-center text-[12px] font-semibold tabular-nums", active || f.view === "inbox" ? "bg-primary text-white" : "bg-surface-secondary text-text-secondary")} data-testid={`count-${f.view}`}>
                {n}
              </span>
            )}
          </button>
        );
      })}
      <Links/>
    </nav>
  );
}

export function ComposeButton({ className }: { className?: string }) {
  const t = useT();
  const compose = useMail((s) => s.compose);
  return (
    <Button size="lg" block className={className} icon={<RiPencilLine className="size-5" />} onClick={() => compose()} data-testid="compose">
      {t("mail.compose")}
    </Button>
  );
}

export function MailSearch({ autoFocus }: { autoFocus?: boolean }) {
  const t = useT();
  const query = useMail((s) => s.query);
  const setQuery = useMail((s) => s.setQuery);
  const [text, setText] = useState(query);
  useEffect(() => setText(query), [query]);
  useEffect(() => {
    const id = window.setTimeout(() => text !== query && setQuery(text.trim()), 300);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return (
    <VoidexSearchField
      className="w-full max-w-[520px]"
      value={text}
      onChange={setText}
      placeholder={t("mail.search")}
      autoFocus={autoFocus}
      testId="mail-search"
      data-no-drag
    />
  );
}

// ---------------------------------------------------------------------------
// Thread list

const EMPTY: Record<MailView, MessageKey> = {
  scheduled:"Нет запланированных",spam:"В спаме нет писем",
  all: "Нет писем",
  inbox: "mail.empty.inbox",
  sent: "mail.empty.sent",
  drafts: "mail.empty.drafts",
  archive: "mail.empty.archive",
  trash: "mail.empty.trash",
  starred: "mail.empty.starred",
};

export function ThreadList() {
  const t = useT();
  const view = useMail((s) => s.view);
  const query = useMail((s) => s.query);
  const list = useThreadList(view, query);
  const drafts = useThreadList("drafts", query, view === "all");
  const planned = useThreadList("scheduled", query, view === "all");
  const lists = view === "all" ? [list, drafts, planned] : [list];
  const items = lists.flatMap(source => source.data?.pages.flatMap(p => p.items) ?? []);
  const scheduled = new Set(planned.data?.pages.flatMap(p => p.items.map(item => item.id)));
  if (view === "all") items.sort((a,b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && lists.forEach(source => { if(source.hasNextPage && !source.isFetchingNextPage) void source.fetchNextPage() }));
    io.observe(el);
    return () => io.disconnect();
  }, [list, drafts, planned]);

  if (lists.some(source => source.isLoading))
    return (
      <div className="space-y-2 p-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-[76px] w-full rounded-2xl" />
        ))}
      </div>
    );
  const failed = lists.find(source => source.error);
  if (failed)
    return (
      <div className="p-4">
        <Notice tone="danger">{errorMessage(t, failed.error)}</Notice>
        <Button variant="secondary" className="mt-3" onClick={() => failed.refetch()}>
          {t("common.retry")}
        </Button>
      </div>
    );
  if (!items.length)
    return (
      <EmptyState
        icon={query ? <RiSearchLine className="size-7" /> : view === "inbox" ? <MailGlyph className="size-8" /> : <RiMailLine className="size-7" />}
        title={query ? t("mail.empty.search") : t(EMPTY[view])}
        hint={!query && view === "inbox" ? t("mail.empty.inboxHint") : undefined}
      />
    );

  return (
    <div className="flex flex-col gap-1 p-2" data-testid="thread-list">
      {query && <div className="px-3 pb-1 pt-1 text-[13px] text-text-secondary">{t("mail.searchResults", { q: query })}</div>}
      {items.map((th) => (
        <ThreadRow key={`${th.id}-${th.draftId ?? ""}`} thread={th} planned={view==="all" && scheduled.has(th.id)} />
      ))}
      <div ref={sentinel} className="h-6" />
    </div>
  );
}

function ThreadRow({ thread, planned }: { thread: ThreadSummaryDto; planned: boolean }) {
  const t = useT();
  const lang = useLanguage();
  const view = useMail((s) => planned ? "scheduled" : thread.draftId ? "drafts" : s.view);
  const activeId = useMail((s) => s.threadId);
  const selection = useMail((s) => s.selection);
  const openThread = useMail((s) => s.openThread);
  const toggle = useMail((s) => s.toggleSelect);
  const compose = useMail((s) => s.compose);
  const action = useThreadAction();
  const selected = selection.includes(thread.id);
  const active = activeId === thread.id && !thread.draftId;
  const myAddress = useSession((s) => s.user!.mailAddress);
  const ordered = [...thread.participants.filter((p) => p.address !== myAddress), ...thread.participants.filter((p) => p.address === myAddress)];
  const names = ordered.map((p) => (p.address === myAddress ? t("mail.me") : p.name ?? (p.address.split("@")[0] ?? p.address)));
  const avatarOf = ordered[0];
  const who = view === "sent" || view==="scheduled" || view === "drafts" ? `${t("mail.to")}: ${names.join(", ") || "…"}` : names.join(", ") || t("mail.me");

  const hold=useRef({x:0,y:0,timer:0,done:false})
  const cancel=()=>clearTimeout(hold.current.timer)
  useEffect(()=>cancel,[])
  const [cancelSchedule,ask]=useState(false)
  const open = async (confirmed=false) => {
    if(selection.length && thread.draftId)return
    if(selection.length)return toggle(thread.id)
    if(view==="scheduled"&&thread.draftId){
      if(!confirmed)return ask(true)
      await api.post("/api/mail/drafts/"+thread.draftId+"/schedule",{at:null})
      void queryClient.invalidateQueries({queryKey:qk.mail})
    }
    if (thread.draftId) {
      const d = await draftsApi.get(thread.draftId);
      compose({ draftId: d.id, to: d.to, cc: d.cc, bcc: d.bcc, subject: d.subject, body: d.body, replyToMessageId: d.replyToMessageId ?? undefined, forwardOfMessageId: d.forwardOfMessageId ?? undefined, attachments: d.attachments });
      return;
    }
    openThread(thread.id);
    if (thread.unread) action.mutate({ threadIds: [thread.id], action: "read", view });
  };


  const run = useActionRunner();
  const ff = useFormFactor();
  // Step 2.13: on phones a swipe to the left archives (where archiving applies; undo in the toast).
  const swipeable = ff === "mobile" && !thread.draftId && (view === "all" || view === "inbox" || view === "starred");
  return (
    <><ConfirmDialog open={cancelSchedule} onClose={()=>ask(false)} title="Отменить отправку?" message="Письмо вернётся в черновики. Вы сможете изменить текст или выбрать другое время." confirmLabel="В черновики" onConfirm={()=>{ask(false);void open(true).catch(()=>toast({title:"Письмо уже отправлено или изменено"}))}}/>
    <SwipeToArchive enabled={swipeable} onArchive={() => run([thread.id], "archive")}>
      <div
        role="button"
        tabIndex={0}
        onContextMenu={e=>e.preventDefault()}
        onPointerDown={e=>{
          if(thread.draftId||e.button!==0)return
          cancel()
          hold.current={x:e.clientX,y:e.clientY,done:false,timer:window.setTimeout(()=>{hold.current.done=true;toggle(thread.id)},480)}
        }}
        onPointerMove={e=>{if(Math.hypot(e.clientX-hold.current.x,e.clientY-hold.current.y)>9)cancel()}}
        onPointerCancel={cancel} onPointerUp={cancel} onPointerLeave={cancel}
        onClickCapture={e=>{if(hold.current.done){e.stopPropagation();hold.current.done=false}}}
        onClick={()=>open().catch(()=>toast({title:"Обновите список писем"}))}
        onKeyDown={(e) => e.key === "Enter" && open()}
        data-testid="thread-row"
        data-unread={thread.unread || undefined}
        className={cx(
          "group relative flex cursor-default gap-3 rounded-2xl px-3 py-3 outline-none transition-colors",
          active ? "bg-primary-soft" : selected ? "bg-primary-soft" : "hover:bg-surface-hover focus-visible:bg-surface-hover",
        )}
      >
        {thread.unread && <span className="absolute left-1 top-1/2 size-1.5 -translate-y-1/2 rounded-full bg-primary" />}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if(thread.draftId)void open();else toggle(thread.id);
          }}
          className="relative self-start shrink-0"
          aria-label="select"
        >
          <span className={cx("transition-opacity", selected && "opacity-0")}>
            {avatarOf?.system ? <SystemSenderAvatar id={avatarOf.system} size={40} /> : <Avatar name={avatarOf?.name ?? avatarOf?.address ?? "?"} size={40} />}
          </span>
          <span className={cx("absolute inset-0 flex items-center justify-center rounded-full bg-primary text-white transition-all", selected ? "scale-100 opacity-100" : "scale-75 opacity-0")}>
            <RiCheckLine className="size-5" />
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className={cx("min-w-0 flex-1 truncate text-[15px]", thread.unread ? "font-semibold text-text" : "text-text")}>{who}</span>
            {thread.messageCount > 1 && <span className="text-[12px] text-text-tertiary">{thread.messageCount}</span>}
            <span className={cx("shrink-0 text-[12px] tabular-nums", thread.unread ? "font-semibold text-primary" : "text-text-tertiary")}>{view==="scheduled"?new Date(thread.lastMessageAt).toLocaleString("ru",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}):formatShortDate(thread.lastMessageAt, lang)}</span>
          </div>
          <div className={cx("truncate text-[14px]", thread.unread ? "font-semibold text-text" : "text-text")}>
            {thread.draftId && view!=="scheduled" && <span className="mr-1.5 text-danger">{t("mail.draft")}</span>}
            {planned && <span className="text-primary">Запланировано · </span>}{thread.subject || t("mail.noSubject")}
          </div>
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-[13px] text-text-secondary">{thread.snippet}</span>
            {thread.hasAttachments && <RiAttachment2 className="size-4 shrink-0 text-text-tertiary" aria-label={t("mail.hasAttachments")} data-testid="thread-has-attachments" />}
            {thread.hasDraft && !thread.draftId && <span className="shrink-0 text-[11px] font-semibold uppercase text-danger">{t("mail.draft")}</span>}
            <button
              type="button" hidden={!!thread.draftId}
              onClick={(e) => {
                e.stopPropagation();
                action.mutate({
                  threadIds: [thread.id],
                  action: thread.starred ? "unstar" : "star",
                  view,
                });
              }}
              className={cx("shrink-0 transition-opacity", thread.starred ? "text-warning" : "text-text-tertiary opacity-0 group-hover:opacity-100")}
              aria-label={thread.starred ? t("mail.unstar") : t("mail.star")}
            >
              {thread.starred ? <RiStarFill className="size-4" /> : <RiStarLine className="size-4" />}
            </button>
          </div>
        </div>
      </div>
    </SwipeToArchive></>
  );
}

// ---------------------------------------------------------------------------
// Actions (shared by toolbar, bulk selection and mobile bar)

export function useActionRunner() {
  const t = useT();
  const view = useMail((s) => s.view);
  const openThread = useMail((s) => s.openThread);
  const clear = useMail((s) => s.clearSelection);
  const action = useThreadAction();
  return (threadIds: string[], a: ThreadAction) => {
    const undoable: Partial<Record<ThreadAction, { msg: MessageKey; undo: ThreadAction }>> = {
      archive: { msg: "mail.moved.archive", undo: "inbox" },
      trash: { msg: "mail.moved.trash", undo: "restore" },
      inbox: { msg: "mail.moved.inbox", undo: "archive" },
      restore: { msg: "mail.moved.restore", undo: "trash" },
    };
    // mutateAsync: the toolbar that triggered this may unmount right away.
    action
      .mutateAsync({ threadIds, action: a, view })
      .then(() => {
        const u = undoable[a];
        if (u) toast({ title: t(u.msg), action: { label: t("mail.undo"), onClick: () => action.mutate({ threadIds, action: u.undo, view: "inbox" }) } });
        if (a === "delete_forever") toast({ title: t("mail.deleted") });
      })
      .catch((err) => toast({ title: errorMessage(t, err), tone: "danger" }));
    if (["spam","archive", "trash", "restore", "inbox", "delete_forever"].includes(a)) {
      openThread(null);
      clear();
    }
  };
}

export function ThreadToolbar({ threadIds, starred, unread, compact }: { threadIds: string[]; starred?: boolean; unread?: boolean; compact?: boolean }) {
  const t = useT();
  const view = useMail((s) => s.view);
  const run = useActionRunner();
  const [confirm, setConfirm] = useState(false);
  const btn = (label: string, icon: ReactNode, onClick: () => void, testId?: string) => (
    <IconButton label={label} onClick={onClick} size={compact ? "md" : "md"} data-testid={testId}>
      {icon}
    </IconButton>
  );
  return (
    <div className="flex items-center gap-0.5">
      {view === "trash" ? (
        <>
          {btn(t("mail.restore"), <RiArrowGoBackLine className="size-5" />, () => run(threadIds, "restore"), "action-restore")}
          {btn(t("mail.deleteForever"), <RiDeleteBin6Line className="size-5 text-danger" />, () => setConfirm(true), "action-delete-forever")}
        </>
      ) : (
        <>
          {view === "archive" || view==="spam"
            ? btn(t("mail.moveToInbox"), <RiInboxArchiveLine className="size-5" />, () => run(threadIds, "inbox"), "action-inbox")
            : view !== "sent" && btn(t("mail.archiveAction"), <RiArchiveLine className="size-5" />, () => run(threadIds, "archive"), "action-archive")}
          {btn(t("mail.delete"), <RiDeleteBin6Line className="size-5" />, () => run(threadIds, "trash"), "action-trash")}
        </>
      )}
      {btn(unread ? t("mail.markRead") : t("mail.markUnread"), unread ? <RiMailOpenLine className="size-5" /> : <RiMailLine className="size-5" />, () => run(threadIds, unread ? "read" : "unread"), "action-unread")}
      {btn(starred ? t("mail.unstar") : t("mail.star"), starred ? <RiStarFill className="size-5 text-warning" /> : <RiStarLine className="size-5" />, () => run(threadIds, starred ? "unstar" : "star"), "action-star")}
      {view!=="sent"&&view!=="trash"&&<More ids={threadIds} view={view} spam={()=>run(threadIds,view==="spam"?"inbox":"spam")}/>}
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          run(threadIds, "delete_forever");
        }}
        title={t("mail.deleteForever")}
        message={t("mail.deleteForeverConfirm")}
        confirmLabel={t("mail.deleteForever")}
        danger
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Thread view

export function ThreadView({ threadId }: { threadId: string }) {
  const t = useT();
  const view = useMail((s) => s.view);
  const thread = useThread(threadId, view);

  if (thread.isLoading)
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-40 w-full rounded-3xl" />
      </div>
    );
  if (thread.error || !thread.data)
    return (
      <div className="p-6">
        <Notice tone="danger">{thread.error ? errorMessage(t, thread.error) : t("error.not_found")}</Notice>
      </div>
    );
  const d = thread.data;
  const sent = d.messages.filter((m) => m.status === "sent");
  return (
    <div className="mx-auto w-full max-w-[860px] px-4 pb-10 pt-2 sm:px-6" data-testid="thread-view">
      <h1 className="mb-1 text-[22px] font-bold leading-snug tracking-tight sm:text-[24px]" data-selectable>
        {d.subject || t("mail.noSubject")}
      </h1>
      <div className="mb-5 text-[13px] text-text-tertiary">{sent.length > 1 && t("mail.messages", { n: sent.length })}</div>
      <div className="space-y-3">
        {d.messages.map((m, i) => (
          <MessageCard key={m.id} message={m} defaultOpen={i === d.messages.length - 1 || !m.read} />
        ))}
      </div>
    </div>
  );
}

function MessageCard({ message: m, defaultOpen }: { message: MailMessageDto; defaultOpen: boolean }) {
  const t = useT();
  const lang = useLanguage();
  const me = useSession((s) => s.user)!;
  const compose = useMail((s) => s.compose);
  const [open, setOpen] = useState(defaultOpen);
  const [showQuote, setShowQuote] = useState(false);
  const mobile=useFormFactor()==="mobile"
  const [details,expand]=useState(false)
  const own = m.isOwn;
  const fromName = own ? `${me.firstName} ${me.lastName}` : m.from.name ?? m.from.address;

  const reply = async (mode: "reply" | "reply_all" | "forward") => {
    const d = await fetchComposeDefaults(m.id, mode, lang);
    compose({ to: d.to, cc: d.cc, subject: d.subject, body: d.body, replyToMessageId: d.replyToMessageId, forwardOfMessageId: d.forwardOfMessageId });
  };

  if (m.status === "draft") {
    return (
      <div className="flex items-center gap-3 rounded-3xl border border-dashed border-danger/40 bg-danger-soft/40 px-5 py-4">
        <span className="text-[13px] font-semibold uppercase text-danger">{t("mail.draft")}</span>
        <span className="min-w-0 flex-1 truncate text-[14px] text-text-secondary">{m.body.split("\n")[0] || "…"}</span>
        <Button
          variant="secondary"
          size="sm"
          onClick={async () => {
            const d = await draftsApi.get(m.id);
            compose({ draftId: d.id, to: d.to, cc: d.cc, bcc: d.bcc, subject: d.subject, body: d.body, replyToMessageId: d.replyToMessageId ?? undefined, attachments: d.attachments });
          }}
        >
          {t("mail.continueDraft")}
        </Button>
      </div>
    );
  }

  const lines = m.body.split("\n");
  const quoteStart = quoteStartLine(lines);
  const head = quoteStart > 0 ? lines.slice(0, quoteStart).join("\n").trimEnd() : m.body;
  // A forward without a comment shows the forwarded text directly.
  const mainText = head.trim() ? head : m.body.trim();
  const quoted = head.trim() && quoteStart > 0 ? lines.slice(quoteStart).join("\n") : "";
  const recipients = (kind: string) => m.recipients.filter((r) => r.kind === kind).map((r) => (r.address === me.mailAddress ? t("mail.me") : r.name ?? r.address));

  return (
    <article className={cx("rounded-3xl border bg-surface transition-shadow", open ? "shadow-surface" : "hover:bg-surface-hover")} data-testid="message-card">
      {mobile?<><button className="sender" aria-expanded={details} onClick={()=>{if(!open)setOpen(true);else expand(!details)}}>
      {m.from.system?<SystemSenderAvatar id={m.from.system} size={42}/>:<Avatar name={fromName} size={42}/>}
      <span>{fromName}<small>{m.sentAt&&formatDate(m.sentAt,lang,{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"})} <RiUserFill/>{m.recipients.length}{details?<RiArrowUpSLine/>:<RiArrowDownSLine/>}</small></span>
      </button>
      {details&&<div className="envelope">
      {m.recipients.map(r=><div key={r.kind+r.address}><small>{r.kind==="to"?"Кому":r.kind==="cc"?"Копия":"Скрытая копия"}</small><span><Avatar name={r.name||r.address} size={26}/>{r.address}</span></div>)}
      <small>Папка</small>{t(FOLDERS.find(f=>f.view===m.folder)?.label||m.folder)}
      </div>}</>:(      <button className="flex w-full items-start gap-3 px-5 pt-4 text-left" onClick={() => setOpen((o) => !o)} style={{ paddingBottom: open ? 0 : 16 }}>
        {m.from.system ? <SystemSenderAvatar id={m.from.system} size={40} /> : <Avatar name={fromName} userId={own ? me.id : undefined} version={own ? me.avatarVersion : 0} size={40} />}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="truncate text-[15px] font-semibold">{fromName}</span>
            {!own && <span className="hidden truncate text-[13px] text-text-tertiary sm:inline">{m.from.address}</span>}
            <span className="ml-auto shrink-0 text-[12px] text-text-tertiary">{m.sentAt && formatDate(m.sentAt, lang, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
          </div>
          {open ? (
            <div className="truncate text-[13px] text-text-secondary">
              {t("mail.to")}: {recipients("to").join(", ")}
              {recipients("cc").length > 0 && ` · ${t("mail.cc")}: ${recipients("cc").join(", ")}`}
              {recipients("bcc").length > 0 && ` · ${t("mail.bcc")}: ${recipients("bcc").join(", ")}`}
            </div>
          ) : (
            <div className="truncate text-[13px] text-text-secondary">{mainText.replace(/\s+/g, " ")}</div>
          )}
        </div>
      </button>
)}
      {open && (
        <div className="px-5 pb-4 pt-3">
          <div className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-text" data-selectable data-testid="message-body">
            <Linkified text={mainText} />
          </div>
          {quoted && (
            <>
              <button className="mt-3 rounded-full bg-surface-secondary px-3 py-1 text-[12px] font-medium text-text-secondary hover:bg-surface-hover" onClick={() => setShowQuote((s) => !s)}>
                {showQuote ? t("common.hide") : t("mail.showQuoted")}
              </button>
              {showQuote && (
                <div className="mt-2 whitespace-pre-wrap break-words border-l-2 border-primary/30 pl-3 text-[14px] text-text-secondary" data-selectable>
                  <Linkified text={quoted} />
                </div>
              )}
            </>
          )}
          <MessageAttachments items={m.attachments} />
          {m.notesCards.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2" data-testid="message-notes-cards">
              {m.notesCards.map((c) => (
                <NotesFileCard key={c.token} card={c} />
              ))}
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2" hidden={mobile}>
            <Button variant="secondary" size="sm" icon={<RiReplyLine className="size-4" />} onClick={() => reply("reply")} data-testid="reply">
              {t("mail.reply")}
            </Button>
            {m.recipients.length + 1 > 2 && (
              <Button variant="secondary" size="sm" icon={<RiReplyAllLine className="size-4" />} onClick={() => reply("reply_all")} data-testid="reply-all">
                {t("mail.replyAll")}
              </Button>
            )}
            <Button variant="secondary" size="sm" icon={<RiShareForwardLine className="size-4" />} onClick={() => reply("forward")} data-testid="forward">
              {t("mail.forward")}
            </Button>
          </div>
        </div>
      )}
    </article>
  );
}

/** Update 8: the brand of a trusted system sender (only for letters the server itself wrote; see SYSTEM_SENDERS). */
function SystemSenderAvatar({ id, size }: { id: SystemSenderId; size: number }) {
  const s = SYSTEM_SENDERS[id];
  if(!s.icon)return <Avatar name={s.name} size={size}/>
  return (
    <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white shadow-[inset_0_0_0_1px_rgba(0,0,0,0.06)]" style={{ width: size, height: size }} data-testid={`system-sender-${id}`}>
      <img src={s.icon} alt={s.name} draggable={false} className="size-[70%] object-contain" />
    </span>
  );
}

export function ReaderNav({id}:{id:string}){
 const view=useMail(s=>s.view),q=useMail(s=>s.query),open=useMail(s=>s.openThread)
 const list=useThreadList(view,q)
 const rows=list.data?.pages.flatMap(p=>p.items)??[]
 const i=rows.findIndex(t=>t.id===id)
 useEffect(()=>{if(i>=0&&i===rows.length-1&&list.hasNextPage&&!list.isFetchingNextPage)void list.fetchNextPage()},[i,rows.length,list.hasNextPage])
 const run=useActionRunner()
 function move(n:number){const item=rows[n];if(!item)return;open(item.id);if(item.unread)run([item.id],"read")}
 return <header className="reader-nav"><button className="glass" aria-label="Назад" data-testid="thread-back" onClick={()=>open(null)}><RiArrowLeftSLine/></button>
 <div className="glass"><button disabled={i<=0} aria-label="Предыдущее письмо" onClick={()=>move(i-1)}><RiArrowUpSLine/></button><button disabled={i<0||!rows[i+1]} aria-label="Следующее письмо" onClick={()=>move(i+1)}><RiArrowDownSLine/></button></div></header>
}

export function ReaderBar({id}:{id:string}){
 const view=useMail(s=>s.view),open=useMail(s=>s.openThread),compose=useMail(s=>s.compose)
 const thread=useThread(id,view).data,run=useActionRunner(),lang=useLanguage()
 const [menu,set]=useState<"more"|"time"|"delete"|null>(null)
 const senders=useSenders().data
 const sent=thread?.messages.filter(m=>m.status==="sent")||[],last=sent.at(-1),star=sent.some(m=>m.starred)
 if(!last)return null
 async function respond(mode:"reply"|"forward"|"reply_all"){
 set(null)
 try{const d=await fetchComposeDefaults(last!.id,mode,lang);compose({to:d.to,cc:d.cc,subject:d.subject,body:d.body,replyToMessageId:d.replyToMessageId,forwardOfMessageId:d.forwardOfMessageId})}catch{toast({title:"Не удалось открыть редактор"})}
 }
 const sender=senders?.find(s=>s.address===last.from.address)
 const close=()=>set(null)
 return <><nav className="reader-bar">
 <button onClick={()=>respond("reply")}><RiReplyLine/>Ответить</button>
 <button onClick={()=>respond("forward")}><RiShareForwardLine/>Переслать</button>
 <button aria-pressed={star} onClick={()=>run([id],star?"unstar":"star")}>{star?<RiBookmarkFill/>:<RiBookmarkLine/>}Важное</button>
 <button onClick={()=>view==="trash"?set("delete"):run([id],"trash")}><RiDeleteBin6Line/>Удалить</button>
 <button onClick={()=>set("more")}><RiMoreFill/>Ещё</button>
 </nav>
 {menu==="delete"&&<Bottom close={close} title="Удаление"><h2>Удалить переписку навсегда?</h2><footer><button onClick={close}>Отмена</button><button onClick={()=>run([id],"delete_forever")}>Удалить</button></footer></Bottom>}
 {menu==="more"&&<Bottom close={close} title="Ещё"><div className="reader-more">
 {view==="trash"?<button onClick={()=>run([id],"restore")}><RiArrowGoBackLine/>Восстановить</button>:<>
 {["archive","spam"].includes(last.folder)?<button onClick={()=>run([id],"inbox")}><RiInboxLine/>Во входящие</button>:last.folder==="inbox"&&<button onClick={()=>run([id],"archive")}><RiArchiveLine/>В архив</button>}
 <button onClick={()=>{run([id],"unread");open(null)}}><RiMailLine/>Не прочитано</button>
 {last.recipients.length>1&&<button onClick={()=>respond("reply_all")}><RiReplyAllLine/>Ответить всем</button>}
 <button onClick={()=>set("time")}><RiTimeLine/>Напомнить позже</button>
 {sender&&!last.isOwn&&(["muted","blocked"] as const).map(field=><button key={field} onClick={()=>{close();void rule([sender.address],field,!sender[field]).then(()=>toast({title:"Правило сохранено"})).catch(()=>toast({title:"Не удалось сохранить правило"}))}}><RiUserFill/>{field==="muted"?(sender.muted?"Включить уведомления":"Выключить уведомления"):(sender.blocked?"Разблокировать":"Заблокировать отправителя")}</button>)}
 {!last.isOwn&&last.folder!=="spam"&&<button onClick={()=>run([id],"spam")}><RiSpam2Line/>Это спам</button>}
 </>}
 <button onClick={()=>{close();setTimeout(()=>window.print(),150)}}><RiPrinterLine/>Распечатать</button>
 </div></Bottom>}
 {menu==="time"&&<Planner title="Напомнить позже" close={close} pick={at=>{remind(id,at);toast({title:"Напоминание сохранено"})}}/>}</>
}
