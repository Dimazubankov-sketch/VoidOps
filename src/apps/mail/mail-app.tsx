import {Panels,Brand,AccountButton} from "./panels"
import {useThreadList} from "./data"
import { useEffect, useRef, useState } from "react";
import { MailSearchBar } from "./search-mode";
import { AnimatePresence, motion, useMotionValue } from "motion/react";
import { RiArrowLeftSLine, RiCloseLine, RiPencilLine } from "@remixicon/react";
import { cx } from "@/lib/cx";
import { PushDrawer } from "@/ui/push-drawer";
import { useEdgeSwipe } from "@/ui/edge-swipe";
import { useFormFactor } from "@/lib/form-factor";
import { useT } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import { MailGlyph } from "@/brand/brand";
import { IconButton } from "@/ui/controls";
import { WindowHeader, useWindow } from "@/os/window-context";
import { Composer } from "./composer";
import { useThread } from "./data";
import { ComposeButton, FOLDERS, FolderNav, MailSearch, ThreadList, ThreadToolbar, ThreadView } from "./parts";
import { MailStoreContext, createMailStore, useMail } from "./store";

const EASE = [0.22, 1, 0.36, 1] as const;

/** VOIDEX Mail — internal mail between VOIDEX accounts. */
export function MailApp() {
  const [store] = useState(createMailStore);
  return (
    <MailStoreContext.Provider value={store}>
      <MailShell />
    </MailStoreContext.Provider>
  );
}

function MailShell() {
  const ff = useFormFactor();
  const win = useWindow();
  const setView = useMail((s) => s.setView);
  const openThread = useMail((s) => s.openThread);

  // Deep link (e.g. from a "new message" banner): open("mail", { params: { threadId } }).
  useEffect(() => {
    const id = win.params.threadId;
    if (typeof id === "string") {
      setView("inbox");
      openThread(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win.paramsVersion]);

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden" data-testid="mail-app">
      {ff === "desktop" ? <DesktopMail /> : <MobileMail />}
      <Panels/>
      <AnimatePresence>
        <Composer />
      </AnimatePresence>
    </div>
  );
}

function SelectedThreadToolbar({ threadId }: { threadId: string }) {
  const view = useMail((s) => s.view);
  const thread = useThread(threadId, view).data;
  const starred = thread?.messages.some((m) => m.starred);
  const unread = thread?.messages.some((m) => !m.read);
  return <ThreadToolbar threadIds={[threadId]} starred={starred} unread={unread} />;
}

export function SelectionBar() {
  const t = useT();
  const selection = useMail((s) => s.selection);
  const clear = useMail((s) => s.clearSelection);
  const view=useMail(s=>s.view),q=useMail(s=>s.query),selectAll=useMail(s=>s.selectAll)
  const list=useThreadList(view,q)
  const rows=list.data?.pages.flatMap(p=>p.items)||[]
  const chosen=rows.filter(x=>selection.includes(x.id))
  const all=rows.length>0 && chosen.length===rows.length && !list.hasNextPage
  if (!selection.length) return null;
  return (
    <div className="vo-selection flex flex-wrap shrink-0 items-center gap-1 px-2 py-1 text-primary animate-fade-up">
      <IconButton label={t("common.close")} size="sm" onClick={clear}>
        <RiCloseLine className="size-5" />
      </IconButton>
      <span className="flex-1 text-[14px] font-semibold text-primary-strong">{selection.length}</span>
      <ThreadToolbar threadIds={selection} unread={chosen.some(x=>x.unread)} starred={chosen.every(x=>x.starred)} compact />
      <button aria-pressed={all} className="vo-select-all" onClick={async()=>{
        if(all)return clear()
        let result=list
        while(result.hasNextPage){result=await result.fetchNextPage();if(result.isError)return}
        selectAll(result.data?.pages.flatMap(p=>p.items.map(x=>x.id))||[],view,q)
      }}><span aria-hidden>{all?"✓":""}</span>{all?"Снять выделение":"Выбрать все"}</button>
    </div>
  );
}

function FolderTitle() {
  const t = useT();
  const view = useMail((s) => s.view);
  const f = FOLDERS.find((x) => x.view === view)!;
  return <span className="text-[17px] font-semibold">{t(f.label)}</span>;
}

// ---------------------------------------------------------------------------

function DesktopMail() {
  const selecting=useMail(s=>!!s.selection.length)
  const t = useT();
  const me = useSession((s) => s.user)!;
  const threadId = useMail((s) => s.threadId);
  return (
    <>
      <aside className="flex w-[272px] shrink-0 flex-col border-r bg-surface-secondary/60">
        <Brand/>
        <div className="scroll-area flex-1 px-2"><FolderNav/></div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <WindowHeader>
          {selecting ? <SelectionBar/> : <><MailSearch /><AccountButton/><div className="ml-auto"><ComposeButton /></div></>}
        </WindowHeader>
        <div className="flex min-h-0 flex-1">
          <section className="flex w-[380px] shrink-0 flex-col border-r">

            <div className="scroll-area flex-1">
              <ThreadList />
            </div>
          </section>
          <section className="flex min-w-0 flex-1 flex-col bg-surface-secondary/30">
            {threadId ? (
              <>
                <div className="flex h-12 shrink-0 items-center justify-end border-b bg-surface px-3">
                  <SelectedThreadToolbar threadId={threadId} />
                </div>
                <div className="scroll-area flex-1">
                  <ThreadView threadId={threadId} key={threadId} />
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 text-text-tertiary">
                <MailGlyph className="size-24" />
                <span className="text-[14px]">{t("mail.selectThread")}</span>
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------

function MobileMail() {
  const t = useT();
  const threadId = useMail((s) => s.threadId);
  const openThread = useMail((s) => s.openThread);
  const drawer = useMail((s) => s.drawerOpen);
  const setDrawer = useMail((s) => s.setDrawer);
  const compose = useMail((s) => s.compose);
  const me = useSession((s) => s.user)!;
  const selecting=useMail(s=>!!s.selection.length)
  const [searchMode, setSearchMode] = useState(false);
  // Step 2.10: a swipe to the right (from anywhere) pulls the folders drawer out with the finger (as in Vibex).
  const root = useRef<HTMLDivElement>(null);
  const drawerProgress = useMotionValue(0);
  useEdgeSwipe(root, { enabled: !drawer && !threadId, onOpen: () => setDrawer(true), progress: drawerProgress, width: 300 });

  // Step 2.9: the system side drawer (the folders lie under the screen, which slides right over them; no dimming).
  const folders = (
    <div className="flex min-h-0 flex-1 flex-col pt-[var(--safe-top)]" data-testid="mail-drawer-panel">
      <Brand/>
      <div className="scroll-area flex-1 px-2">
        <FolderNav />
      </div>
    </div>
  );

  return (
    // Step 2.10: vertical lists scroll natively but leave sideways moves to the page (the drawer swipe starts anywhere).
    <div ref={root} className="relative flex min-h-0 min-w-0 flex-1 flex-col [&_.scroll-area:not(.overflow-x-auto)]:touch-pan-y">
    <PushDrawer open={drawer} onClose={() => setDrawer(false)} menu={folders} width={300} progress={drawerProgress} testId="mail-drawer-root">
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
      {/* Update 8: one rounded search bar (menu · «Поиск в почте» · the mailbox), a search mode on tap. */}
      <div className="shrink-0 px-3 pb-1 pt-[max(var(--safe-top),8px)]">
        {selecting && !searchMode && <SelectionBar/>}
        <MailSearchBar onMenu={() => setDrawer(true)} onSearchMode={setSearchMode} />
        <div className="px-2 pb-1 pt-3 text-[12.5px] font-semibold uppercase tracking-[0.06em] text-text-tertiary">
          <span className="flex items-center gap-1"><FolderTitle /></span>
        </div>
      </div>

      {/* While the search mode is open its own list shows the results; this one waits underneath, unmounted. */}
      <div className="scroll-area flex-1 pb-24">{!searchMode && <ThreadList />}</div>

      {/* Thumb-reachable compose */}
      <motion.button
        onClick={() => compose()}
        className="absolute bottom-5 right-5 z-10 flex h-14 items-center gap-2 rounded-full bg-primary pl-5 pr-6 font-semibold text-white shadow-glow"
        whileTap={{ scale: 0.94 }}
        data-testid="compose"
      >
        <RiPencilLine className="size-5" /> {t("mail.compose")}
      </motion.button>

      {/* Thread page */}
      <AnimatePresence>
        {threadId && (
          <motion.div
            className="absolute inset-0 z-20 flex flex-col bg-surface"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.32, ease: EASE }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={{ left: 0, right: 0.8 }}
            onDragEnd={(_, info) => (info.offset.x > 110 || info.velocity.x > 700) && openThread(null)}
          >
            <WindowHeader>
              <button onClick={() => openThread(null)} className="pressable -ml-1 flex h-10 items-center rounded-full pr-2 text-[16px] text-primary" data-testid="thread-back">
                <RiArrowLeftSLine className="size-7" />
                <FolderTitle />
              </button>
            </WindowHeader>
            <div className="scroll-area flex-1">
              <ThreadView threadId={threadId} key={threadId} />
            </div>
            <div className="flex shrink-0 justify-center border-t px-2 py-1.5">
              <SelectedThreadToolbar threadId={threadId} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    </PushDrawer>
    </div>
  );
}
