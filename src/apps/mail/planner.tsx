import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiMicLine,
} from "@remixicon/react";
import { toast } from "@/ui/overlays";
import { user } from "@/lib/session";

export function Bottom({
  children,
  close,
  title,
}: {
  children: ReactNode;
  close: () => void;
  title: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      className="bottom"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>{children}</section>
    </dialog>
  );
}
function Wheel({
  items,
  minimum=0,
  index,
  set,
}: {
  items: string[];
  minimum?: number;
  index: number;
  set: (i: number) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = el.current!;
    node.scrollTop = index * 38;
  }, [index]);
  return (
    <div
      ref={el}
      className="wheel"
      onScroll={(e) => {
        const v = e.currentTarget.scrollTop / 38;
        if (v < minimum) {e.currentTarget.scrollTop=minimum*38;return}
        if (Math.abs(v - Math.round(v)) < 0.01 && Math.round(v)!==index) set(Math.round(v));
      }}
    >
      {items.map((x, i) => (
        <button key={x} disabled={i<minimum} aria-pressed={index === i} onClick={() => set(i)}>
          {x}
        </button>
      ))}
    </div>
  );
}
const months =
  "Январь Февраль Март Апрель Май Июнь Июль Август Сентябрь Октябрь Ноябрь Декабрь".split(
    " ",
  );
const two = (v: number) => String(v).padStart(2, "0");
export function Planner({
  pick,
  close,
  title = "Отложить отправку",
}: {
  pick: (iso: string) => void;
  close: () => void;
  title?: string;
}) {
  const now = new Date(),
    start = new Date(Date.now() + 1800000);
  const [custom, open] = useState(false),
    [wheel, toggle] = useState(false),
    [date, set] = useState(start),
    [time, clock] = useState(
      two(start.getHours()) + ":" + two(start.getMinutes()),
    );
  const y = date.getFullYear(),
    m = date.getMonth(),
    day = date.getDate();
  const first = new Date(y, m, 1),
    today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const evening = new Date(today),
    noon = new Date(today);
  evening.setHours(19);
  noon.setDate(noon.getDate() + 1);
  noon.setHours(12);
  const change = (year: number, month: number) =>
    set(
      new Date(
        Math.max(
          +today,
          +new Date(
            year,
            month,
            Math.min(day, new Date(year, month + 1, 0).getDate()),
          ),
        ),
      ),
    );
  const [h, min] = time.split(":").map(Number),
    target = new Date(y, m, day, h, min);
  const valid = target > now && target.getHours() === h;
  function choose(d: Date) {
    if (+d > Date.now()) {
      pick(d.toISOString());
      close();
    }
  }
  return (
    <Bottom close={close} title={title}>
      {!custom ? (
        <>
          <h2>{title}</h2>
          {[
            [evening, "Сегодня в 19:00", "🌙"],
            [noon, "Завтра в 12:00", "🌤️"],
            [null, "Другая дата и время", "🗓️"],
          ].map(([d, label, icon]) => (
            <button
              key={String(label)}
              className="preset"
              disabled={d instanceof Date && d <= now}
              onClick={() => (d instanceof Date ? choose(d) : open(true))}
            >
              {String(label)}
              <span aria-hidden>{String(icon)}</span>
            </button>
          ))}
        </>
      ) : (
        <>
          <div className="month">
            <button aria-expanded={wheel} onClick={() => toggle(!wheel)}>
              {months[m]} {y} г.{" "}
              <RiArrowRightSLine
                style={{ transform: wheel ? "rotate(90deg)" : "" }}
              />
            </button>
            {!wheel && (
              <>
                <button
                  aria-label="Предыдущий месяц"
                  disabled={first <= today}
                  onClick={() => change(y, m - 1)}
                >
                  <RiArrowLeftSLine />
                </button>
                <button
                  aria-label="Следующий месяц"
                  onClick={() => change(y, m + 1)}
                >
                  <RiArrowRightSLine />
                </button>
              </>
            )}
          </div>
          {wheel ? (
            <div className="wheels">
              <Wheel
                items={months}
                minimum={y===now.getFullYear()?now.getMonth():0}
                index={m}
                set={i=>change(y,i)}
              />
              <Wheel
                items={Array.from(
                  { length: Math.max(20, y - now.getFullYear() + 2) },
                  (_, i) => String(now.getFullYear() + i),
                )}
                index={y - now.getFullYear()}
                set={(i) => change(now.getFullYear() + i, m)}
              />
            </div>
          ) : (
            <div className="calendar">
              {"ВС ПН ВТ СР ЧТ ПТ СБ".split(" ").map((s) => (
                <small key={s}>{s}</small>
              ))}
              {Array.from(
                { length: new Date(y, m + 1, 0).getDate() },
                (_, i) => (
                  <button
                    key={i}
                    style={{ gridColumn: i ? undefined : first.getDay() + 1 }}
                    disabled={new Date(y, m, i + 1) < today}
                    aria-pressed={day === i + 1}
                    onClick={() => set(new Date(y, m, i + 1))}
                  >
                    {i + 1}
                  </button>
                ),
              )}
            </div>
          )}
          <label className="clock">
            Время
            <input
              type="time"
              value={time}
              onChange={(e) => clock(e.target.value)}
            />
          </label>
          {!valid && <small>Выберите время в будущем</small>}
          <footer>
            <button
              onClick={() => {
                open(false);
                toggle(false);
              }}
            >
              Отмена
            </button>
            <button disabled={!valid} onClick={() => choose(target)}>
              Готово
            </button>
          </footer>
        </>
      )}
    </Bottom>
  );
}

const reminderKey = () => "follow:" + user.mailAddress;
function reminders(): Record<string, string> {
  return JSON.parse(localStorage.getItem(reminderKey()) || "{}");
}
export function remind(id: string, at: string) {
  localStorage.setItem(
    reminderKey(),
    JSON.stringify({ ...reminders(), [id]: at }),
  );
}
export function useReminders(open: (id: string) => void) {
  useEffect(() => {
    const check = () => {
      const records = reminders();
      for (const [id, at] of Object.entries(records))
        if (Date.parse(at) <= Date.now()) {
          delete records[id];
          localStorage.setItem(reminderKey(), JSON.stringify(records));
          toast({
            title: "Напоминание о письме",
            action: { label: "Открыть", onClick: () => open(id) },
          });
          break;
        }
    };
    const timer = setInterval(check, 2500);
    return () => clearInterval(timer);
  }, [open]);
}
type Recognition = {
  start: () => void;
  stop: () => void;
  abort: () => void;
  lang: string;
  onresult: (e: { results: { transcript: string }[][] }) => void;
  onerror: () => void;
  onend: () => void;
};
export function Dictate({ insert }: { insert: (text: string) => void }) {
  const [active, set] = useState(false),
    rec = useRef<Recognition | null>(null);
  useEffect(
    () => () => {
      rec.current?.abort();
    },
    [],
  );
  function start() {
    if (active) return rec.current?.stop();
    const w = window as unknown as Record<string, new () => Recognition>,
      Speech = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Speech)
      return toast({ title: "Для диктовки используйте микрофон клавиатуры" });
    const r = (rec.current = new Speech());
    r.lang = "ru-RU";
    r.onresult = (e) => insert(e.results[0][0].transcript);
    r.onend = () => set(false);
    r.onerror = () => {
      set(false);
      toast({ title: "Диктовка недоступна. Проверьте доступ к микрофону" });
    };
    try {
      r.start();
      set(true);
    } catch {
      r.onerror();
    }
  }
  return (
    <button
      className="glass mic"
      aria-pressed={active}
      aria-label="Диктовка"
      onClick={start}
    >
      <RiMicLine />
    </button>
  );
}
