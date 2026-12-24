import { useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { RiArrowLeftLine, RiCloseLine, RiHistoryLine, RiMenuLine, RiMic2Line, RiSearchLine } from "@remixicon/react";
import { Avatar } from "@/brand/brand";
import { useT } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import { Sheet } from "@/ui/overlays";
import { ThreadList } from "./parts";
import { useMail } from "./store";

/**
 * Update 8 · VoidOps search on phones.
 *
 * At rest: one rounded bar — the folders menu on the left, «Поиск в почте», the round avatar of the mailbox on the
 * right. A tap opens the search mode: menu and avatar step aside, a back arrow, the field with the keyboard, the
 * recent searches of this device and, where the browser can, a voice button. The microphone is asked for only when
 * that button is pressed; without the browser's speech API the button is not shown. Back or Escape closes the mode
 * and the letters are shown as before.
 */
const HISTORY_MAX = 8;
const historyKey = (userId: string) => `vx.mail.searches:${userId}`;
function readHistory(userId: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(historyKey(userId)) ?? "[]") as string[];
  } catch {
    return [];
  }
}
function remember(userId: string, q: string) {
  try {
    const next = [q, ...readHistory(userId).filter((x) => x !== q)].slice(0, HISTORY_MAX);
    localStorage.setItem(historyKey(userId), JSON.stringify(next));
  } catch {
    /* storage unavailable: no history */
  }
}

type SpeechCtor = new () => {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};
const speechApi = (): SpeechCtor | null =>
  typeof window === "undefined" ? null : ((window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: SpeechCtor }).webkitSpeechRecognition ?? null);

export function MailSearchBar({ onMenu, onSearchMode }: { onMenu: () => void; onSearchMode?: (open: boolean) => void }) {
  const t = useT();
  const me = useSession((s) => s.user)!;
  const [open, setOpenState] = useState(false);
  const setOpen = (v: boolean) => {
    setOpenState(v);
    onSearchMode?.(v);
  };
  const [boxes, setBoxes] = useState(false);
  return (
    <>
      <div className="flex h-12 min-w-0 flex-1 items-center gap-1 rounded-full bg-surface-secondary pl-1.5 pr-1.5" data-testid="mail-searchbar">
        <button type="button" onClick={onMenu} aria-label={t("mail.folders")} className="flex size-10 shrink-0 items-center justify-center rounded-full text-text hover:bg-surface-hover" data-testid="mail-drawer">
          <RiMenuLine className="size-5" />
        </button>
        <button type="button" onClick={() => setOpen(true)} className="h-10 min-w-0 flex-1 truncate text-left text-[15.5px] text-text-secondary" data-testid="mail-search-open">
          {t("mail.searchPlaceholder")}
        </button>
        <button type="button" onClick={() => setBoxes(true)} aria-label={t("mail.mailboxes")} className="shrink-0 rounded-full" data-testid="mail-mailbox-avatar">
          <Avatar name={`${me.firstName} ${me.lastName}`} userId={me.id} version={me.avatarVersion} size={34} />
        </button>
      </div>
      <AnimatePresence>{open && <SearchMode onClose={() => setOpen(false)} />}</AnimatePresence>
      <Sheet open={boxes} onClose={() => setBoxes(false)} title={t("mail.mailboxes")} width={420} testId="mail-mailboxes">
        <div className="flex items-center gap-3 rounded-2xl bg-surface-secondary px-3 py-2.5" data-testid="mail-mailbox-current">
          <Avatar name={`${me.firstName} ${me.lastName}`} userId={me.id} version={me.avatarVersion} size={44} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15.5px] font-semibold">{`${me.firstName} ${me.lastName}`.trim()}</span>
            <span className="block truncate text-[13.5px] text-text-tertiary">{me.mailAddress}</span>
          </span>
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[12px] font-medium text-primary">{t("mail.mailboxMain")}</span>
        </div>
        <p className="mt-3 px-1 text-[12.5px] leading-snug text-text-tertiary">{t("mail.mailboxesLater")}</p>
      </Sheet>
    </>
  );
}

function SearchMode({ onClose }: { onClose: () => void }) {
  const t = useT();
  const me = useSession((s) => s.user)!;
  const query = useMail((s) => s.query);
  const setQuery = useMail((s) => s.setQuery);
  const [text, setText] = useState(query);
  const [history, setHistory] = useState(() => readHistory(me.id));
  const [listening, setListening] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const rec = useRef<InstanceType<SpeechCtor> | null>(null);
  const Speech = speechApi();

  useEffect(() => {
    input.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Set once the mode is closing: the field stays on screen for the fade-out, and a typing delay that is still
  // running must not bring the search back after «Назад» (found by the e2e on a slow runner).
  const closing = useRef(false);
  useEffect(() => {
    const id = window.setTimeout(() => !closing.current && text.trim() !== query && setQuery(text.trim()), 300);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const close = () => {
    closing.current = true;
    rec.current?.stop();
    setQuery("");
    onClose();
  };
  const submit = (e?: FormEvent, value = text) => {
    e?.preventDefault();
    const q = value.trim();
    if (!q) return;
    setText(q);
    setQuery(q);
    remember(me.id, q);
    setHistory(readHistory(me.id));
    input.current?.blur();
  };
  const voice = () => {
    if (!Speech) return;
    // Asked only now, by the person's own press: the browser shows its microphone request here.
    const r = new Speech();
    r.lang = "ru-RU";
    r.interimResults = false;
    r.onresult = (e) => {
      const said = e.results[0]?.[0]?.transcript ?? "";
      if (said) submit(undefined, said);
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    setListening(true);
    try {
      r.start();
    } catch {
      setListening(false);
    }
  };

  return (
    <motion.div
      className="absolute inset-0 z-30 flex flex-col bg-surface"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      data-testid="mail-search-mode"
    >
      <form onSubmit={submit} className="flex items-center gap-1 border-b border-border px-2 pb-2 pt-[max(var(--safe-top),10px)]">
        <button type="button" onClick={close} aria-label={t("common.back")} className="flex size-11 items-center justify-center rounded-full text-text hover:bg-surface-hover" data-testid="mail-search-back">
          <RiArrowLeftLine className="size-6" />
        </button>
        <input
          ref={input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          type="search"
          enterKeyHint="search"
          placeholder={t("mail.searchPlaceholder")}
          className="h-11 min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-text-tertiary"
          data-testid="mail-search-input"
        />
        {text ? (
          <button type="button" onClick={() => setText("")} aria-label={t("common.clear")} className="flex size-11 items-center justify-center rounded-full text-text-secondary hover:bg-surface-hover">
            <RiCloseLine className="size-5" />
          </button>
        ) : (
          Speech && (
            <button type="button" onClick={voice} aria-label={t("mail.voiceSearch")} className="flex size-11 items-center justify-center rounded-full text-text hover:bg-surface-hover" data-testid="mail-search-voice">
              <RiMic2Line className="size-5" />
            </button>
          )
        )}
      </form>
      {listening ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-6" data-testid="mail-search-listening">
          <div className="text-[22px] text-text-secondary">{t("mail.voiceSpeak")}</div>
          <button type="button" onClick={() => rec.current?.stop()} aria-label={t("common.cancel")} className="flex size-20 items-center justify-center rounded-full bg-danger text-white shadow-[0_0_0_14px_rgba(255,59,48,0.12)]">
            <RiMic2Line className="size-8" />
          </button>
        </div>
      ) : query ? (
        <div className="scroll-area flex-1 pb-10">
          <ThreadList />
        </div>
      ) : (
        <div className="scroll-area flex-1 px-3 pt-3">
          {history.length > 0 && (
            <>
              <div className="px-2 pb-2 text-[12.5px] font-semibold uppercase tracking-[0.06em] text-text-tertiary">{t("mail.recentSearches")}</div>
              <ul className="overflow-hidden rounded-2xl bg-surface-secondary" data-testid="mail-search-history">
                {history.map((h) => (
                  <li key={h}>
                    <button type="button" onClick={() => submit(undefined, h)} className="flex h-12 w-full items-center gap-3 px-3 text-left text-[15.5px] hover:bg-surface-hover">
                      <RiHistoryLine className="size-5 text-text-tertiary" />
                      <span className="truncate">{h}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {!history.length && (
            <div className="flex flex-col items-center gap-2 pt-16 text-text-tertiary">
              <RiSearchLine className="size-8" />
              <span className="text-[14px]">{t("mail.searchHint")}</span>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}

