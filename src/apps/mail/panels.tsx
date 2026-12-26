import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { create } from "zustand";
import { useQuery } from "@tanstack/react-query";
import {
  RiSettings3Line,
  RiQuestionLine,
  RiMailSettingsLine,
  RiCloseLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiAddLine,
  RiShieldKeyholeLine,
  RiUserLine,
  RiNotification3Line,
  RiNotificationOffLine,
  RiMailCloseLine,
  RiMailAddLine,
  RiFileTextLine,
  RiDatabase2Line,
  RiLogoutBoxLine,
  RiMoreFill,
  RiSpam2Line,
  RiTimeLine,
  RiSearchLine,
} from "@remixicon/react";
import { api } from "@/lib/api";
import { queryClient, qk } from "@/lib/query";
import { user, online, activate, authorize, logout, boxes, sessions, demo } from "@/lib/session";
import { Avatar, MailGlyph } from "@/brand/brand";
import { toast, Sheet } from "@/ui/overlays";
import { useMailSummary } from "@/lib/mail-summary";
import { useMail } from "./store";
import type { Sender, ThreadDetailDto, MailView } from "@voidex/shared";
import "./panels.css";

const titles = {
  accounts: "Аккаунты",
  profile: "Аккаунт VoidOps",
  settings: "Настройки",
  help: "Справка",
  subs: "Управление подписками",
  alerts: "Уведомления",
  personal: "Личная информация",
  login: "Добавить аккаунт",
  security: "Безопасность и вход",
  access: "Отключённые отправители",
};
type Page = keyof typeof titles;
const useStack = create<{ pages: Page[] }>(() => ({ pages: [] }));
export const show = (page: Page) => useStack.setState((s) => ({ pages: [...s.pages, page] }));
const close = () => useStack.setState({ pages: [] });
const back = () => useStack.setState((s) => ({ pages: s.pages.slice(0, -1) }));
export function Brand() {
  return (
    <div className="vo-brand">
      <MailGlyph className="size-8" />
      VoidOps
    </div>
  );
}
export function AccountButton() {
  return (
    <button aria-label="Аккаунты" data-testid="mail-mailbox-avatar" onClick={() => show("accounts")}>
      <Avatar name={user.firstName} size={35} />
    </button>
  );
}
export function Links() {
  const drawer = useMail((s) => s.setDrawer);
  return (
    <div className="vo-links">
      {(
        [
          ["subs", RiMailSettingsLine],
          ["settings", RiSettings3Line],
          ["help", RiQuestionLine],
        ] as const
      ).map(([id, I]) => (
        <button
          key={id}
          onClick={() => {
            drawer(false);
            show(id);
          }}
        >
          <I size={20} />
          {titles[id]}
        </button>
      ))}
    </div>
  );
}
const fail = () => toast({ title: "Не удалось сохранить изменения", tone: "danger" });
const refresh = () => queryClient.invalidateQueries({ queryKey: qk.mail });
async function rule(addresses: string[], field: "muted" | "blocked", value: boolean) {
  await api.post("/api/mail/rules", { addresses, field, value });
  await refresh();
}
function useSenders() {
  return useQuery({
    queryKey: ["mail", "senders"],
    queryFn: () => api.get<Sender[]>("/api/mail/senders"),
    refetchInterval: online ? 10000 : 5000,
  });
}
export function More({ ids, view, spam }: { ids: string[]; view: MailView; spam: () => void }) {
  const [open, set] = useState(false);
  const clear = useMail((s) => s.clearSelection);
  const senders = useSenders().data || [];
  const info = useQuery({
    queryKey: ["mail", "authors", ids, view],
    enabled: open,
    queryFn: async () => {
      const addresses = new Set<string>();
      for (const id of ids) {
        const thread = await queryClient.fetchQuery({
          queryKey: qk.mailThread(id, view),
          queryFn: () => api.get<ThreadDetailDto>("/api/mail/threads/" + id + "?view=" + view),
        });
        for (const m of thread.messages) if (!m.isOwn) addresses.add(m.from.address);
      }
      return [...addresses];
    },
  });
  const addresses = info.data || [];
  const all = (key: "muted" | "blocked") => addresses.every((a) => senders.find((s) => s.address === a)?.[key]);
  async function change(key: "muted" | "blocked") {
    try {
      await rule(addresses, key, !all(key));
      clear();
      set(false);
      toast({ title: "Настройки отправителей сохранены" });
    } catch {
      fail();
    }
  }
  return (
    <>
      <button className="p-2" aria-label="Ещё" onClick={() => set(true)}>
        <RiMoreFill size={21} />
      </button>
      {open &&
        createPortal(
          <div className="vo-cover" onClick={() => set(false)}>
            <div className="vo-pop" onClick={(e) => e.stopPropagation()}>
              {info.isFetching
                ? "Ищем отправителей…"
                : info.isError
                  ? "Ошибка загрузки"
                  : addresses.length > 0 && (
                      <>
                        <small>{addresses.length === 1 ? addresses[0] : "Отправителей выбрано — " + addresses.length}</small>
                        <button onClick={() => change("muted")}>
                          <RiNotificationOffLine />
                          {all("muted") ? "Включить" : "Выключить"} уведомления
                        </button>
                        <button onClick={() => change("blocked")}>
                          <RiMailCloseLine />
                          {all("blocked") ? "Разрешить" : "Отключить"} письма
                        </button>
                      </>
                    )}
              <button
                className="text-danger"
                onClick={() => {
                  set(false);
                  spam();
                }}
              >
                <RiSpam2Line />
                {view === "spam" ? "Не спам" : "В спам"}
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

export function Schedule({ send, disabled }: { send: (at: string) => void; disabled: boolean }) {
  const [open, set] = useState(false),
    [date, choose] = useState("");
  const valid = Date.parse(date) > Date.now();
  return (
    <>
      <button
        aria-label="Запланировать отправку"
        title="Запланировать отправку"
        className="p-2 text-primary"
        onClick={() => set(true)}
      >
        <RiTimeLine size={21} />
      </button>
      <Sheet open={open} onClose={() => set(false)} title="Запланировать отправку" centered top>
        <label>
          Дата и время <input className="vo-field" type="datetime-local" value={date} onChange={(e) => choose(e.target.value)} />
        </label>
        <p className="text-sm text-text-secondary">
          {Intl.DateTimeFormat().resolvedOptions().timeZone} ·{" "}
          {disabled
            ? "Укажите получателя и дождитесь загрузки файлов"
            : !valid
              ? "Выберите время в будущем"
              : "Местное время устройства"}
        </p>
        <button
          className="vo-primary"
          disabled={!valid || disabled}
          onClick={() => {
            if (Date.parse(date) > Date.now()) {
              set(false);
              send(new Date(date).toISOString());
            }
          }}
        >
          Запланировать
        </button>
      </Sheet>
    </>
  );
}
const faq = [
  [
    "Как запланировать отправку?",
    "В новом письме укажите получателя, нажмите на часы внизу и выберите дату и время. В демо очередь обрабатывается, пока открыта почта, или при следующем запуске. На сервере вкладку можно закрыть.",
  ],
  [
    "Как изменить время отправки?",
    "В папке «Запланированные» откройте письмо и верните его в черновики. Нажмите на часы и выберите другое время.",
  ],
  [
    "Почему письмо попало в спам?",
    "Первые семь суток после регистрации письма другим пользователям попадают в спам. С восьмого дня новые письма идут во входящие. Зажмите письмо в спаме и выберите «Не спам».",
  ],
  [
    "Как выделить несколько писем?",
    "Удерживайте первое письмо или коснитесь аватарки отправителя. Затем отметьте остальные письма или нажмите «Выбрать все».",
  ],
  [
    "Как восстановить письмо?",
    "Откройте корзину, выберите письмо и нажмите стрелку восстановления. После окончательного удаления вернуть письмо нельзя.",
  ],
  [
    "Как отключить рассылку?",
    "В управлении подписками нажмите на конверт рядом с адресом. VoidOps перестанет доставлять новые письма с него. Старые останутся на месте.",
  ],
  ["Как сменить аккаунт?", "Нажмите аватарку в строке поиска. Выберите ящик или добавьте другой аккаунт."],
  [
    "Кому можно писать?",
    online
      ? "Доставка работает между внутренними ящиками VoidOps."
      : "Демо работает в одном браузере. Создайте второй ящик для проверки доставки. Не используйте настоящие пароли и конфиденциальные данные.",
  ],
];
function Row({
  icon,
  title,
  note,
  go,
  end,
}: {
  icon: ReactNode;
  title: string;
  note?: string;
  go?: () => void;
  end?: ReactNode;
}) {
  const Tag = go ? "button" : "div";
  return (
    <Tag className="vo-row" onClick={go}>
      {icon}
      <span>
        {title}
        {note && <small>{note}</small>}
      </span>
      {end || (go && <RiArrowRightSLine color="#aaa" />)}
    </Tag>
  );
}
function Login() {
  const [create, set] = useState(false),
    [error, err] = useState(""),
    [busy, wait] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        wait(true);
        err("");
        try {
          await authorize(
            String(data.get("address")),
            String(data.get("password")),
            create ? String(data.get("name")) : undefined,
          );
        } catch (e) {
          err((e as Error).message);
          wait(false);
        }
      }}
    >
      {!online && (
        <>
          <p>Локальное демо. Используйте отдельный тестовый пароль. Данные доступны в этом браузере.</p>
          {create && <input className="vo-field" name="name" placeholder="Имя" required maxLength={60} />}
          <input
            className="vo-field"
            name="address"
            autoCapitalize="none"
            placeholder="Имя ящика или адрес @voidops.ru"
            required
          />
        </>
      )}
      <input
        className="vo-field"
        name="password"
        type="password"
        required
        minLength={8}
        placeholder={online ? "Ключ доступа" : "Пароль от 8 символов"}
      />
      <p className="text-danger">{error}</p>
      <button disabled={busy} className="vo-primary">
        {create ? "Создать аккаунт" : "Войти"}
      </button>
      {!online && (
        <button
          className="w-full p-4 text-primary"
          type="button"
          onClick={() => {
            set(!create);
            err("");
          }}
        >
          {create ? "Уже есть аккаунт" : "Создать новый ящик"}
        </button>
      )}
    </form>
  );
}

export function Panels() {
  const pages = useStack((s) => s.pages),
    page = pages.at(-1);
  const summary = useMailSummary().data;
  const data = useSenders(),
    senders = data.data || [];
  const [q, search] = useState(""),
    [name, rename] = useState(user.firstName);
  const dialog = useRef<HTMLDialogElement>(null);
  const previous = useRef(new Map<string, string | null>());
  useEffect(() => {
    if (!data.data) return;
    for (const s of data.data) {
      const old = previous.current.get(s.address);
      if (previous.current.has("*") && s.latest && s.latest !== old && !s.muted && !s.blocked)
        toast({ title: "Новое письмо от " + s.name });
      previous.current.set(s.address, s.latest);
    }
    previous.current.set("*", null);
  }, [data.data]);
  useEffect(() => {
    search("");
    if (page) {
      dialog.current?.showModal();
      dialog.current?.scrollTo(0, 0);
    } else dialog.current?.close();
  }, [page]);
  useEffect(() => {
    if (online) return;
    const update = () => void refresh();
    window.addEventListener("mail-refresh", update);
    const timer = setInterval(async () => {
      try {
        await api.get("/api/mail/tick");
      } catch {}
    }, 2000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("mail-refresh", update);
    };
  }, []);
  const address = user.mailAddress;
  const others = online
    ? Object.keys(sessions()).map((address) => ({ address, name: address.split("@")[0] }))
    : boxes().filter((b) => b.address === demo || sessions()[b.address]);
  const date = summary ? new Date(summary.registered).toLocaleDateString("ru", { dateStyle: "long" }) : "…";
  const profile = (
    <Row
      icon={<Avatar name={user.firstName} size={48} />}
      title={user.firstName}
      note={address}
      go={() => show(page === "settings" ? "profile" : "personal")}
    />
  );
  const row = (p: Page, I: typeof RiUserLine, desc: string, tone = "") => (
    <Row
      icon={
        <i className={tone}>
          <I size={20} />
        </i>
      }
      title={titles[p]}
      note={desc}
      go={() => show(p)}
    />
  );
  const filtered = senders.filter(
    (s) =>
      (page === "subs" ? s.company : page === "access" ? s.blocked : true) &&
      (s.name + s.address).toLowerCase().includes(q.toLowerCase()),
  );
  const filter = (
    <label className="vo-filter">
      <RiSearchLine size={20} />
      <input
        placeholder={page === "help" ? "Поиск по справке" : "Поиск отправителя"}
        value={q}
        onChange={(e) => search(e.target.value)}
      />
    </label>
  );
  return (
    <dialog
      className="vo-panel"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        back();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      {page && (
        <section key={page}>
          <header>
            <button aria-label="Назад" onClick={back}>
              {pages.length > 1 ? <RiArrowLeftSLine /> : <RiCloseLine />}
            </button>
            <button onClick={close}>Готово</button>
          </header>
          {page !== "accounts" && <h1>{titles[page]}</h1>}
          {page === "accounts" && (
            <>
              <div className="vo-group">
                {profile}
                <button className="vo-manage" onClick={() => show("profile")}>
                  <MailGlyph className="size-6" />
                  Управление аккаунтом
                </button>
                {others
                  .filter((b) => b.address !== address)
                  .map((b) => (
                    <Row
                      key={b.address}
                      title={b.name}
                      note={b.address}
                      icon={<Avatar name={b.name} size={35} />}
                      go={() => activate(b.address, sessions()[b.address])}
                    />
                  ))}
                <Row title="Добавить аккаунт" icon={<RiAddLine />} go={() => show("login")} />
                {row("settings", RiSettings3Line, "Аккаунт и уведомления")}
              </div>
              {!online && address === demo ? (
                <p>Демо · Почта хранится в этом браузере</p>
              ) : (
                <button className="vo-exit" onClick={logout}>
                  <RiLogoutBoxLine size={19} />
                  Выйти из аккаунта
                </button>
              )}
            </>
          )}
          {page === "login" && <Login />}
          {page === "settings" && (
            <>
              <h3>Аккаунт</h3>
              <div className="vo-group">{profile}</div>
              <h3>Почта</h3>
              <div className="vo-group">
                {row("alerts", RiNotification3Line, "Новые письма от компаний и людей", "blue")}
                {row("subs", RiMailSettingsLine, "Рассылки компаний", "green")}
                {row("access", RiMailCloseLine, "Разрешить доставку снова", "pink")}
              </div>
              {row("help", RiQuestionLine, "Частые вопросы")}
            </>
          )}
          {page === "profile" && (
            <>
              {profile}
              <div className="vo-group">
                {row("personal", RiUserLine, "Имя, адрес и дата регистрации", "green")}
                {row("security", RiShieldKeyholeLine, "Вход и сеанс в этом браузере", "blue")}
              </div>
              <div className="vo-group">
                {row("alerts", RiNotification3Line, "Уведомления по отправителям", "pink")}
                {row("access", RiMailCloseLine, "Управление доступом к ящику", "pink")}
              </div>
              <Row
                icon={
                  <i>
                    <RiDatabase2Line size={20} />
                  </i>
                }
                title="Хранилище аккаунта"
                note={online ? "Сервер VoidOps" : "Локальные данные браузера · IndexedDB"}
              />
            </>
          )}
          {page === "personal" && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api.post("/api/mail/profile", { name: name.trim() });
                  location.reload();
                } catch {
                  fail();
                }
              }}
            >
              <label>
                Имя отправителя
                <input className="vo-field" required value={name} maxLength={60} onChange={(e) => rename(e.target.value)} />
              </label>
              <h3>Электронная почта</h3>
              {address}
              <h3>Дата регистрации</h3>
              {date}
              <button className="vo-primary" disabled={!name.trim()}>
                Сохранить
              </button>
            </form>
          )}
          {page === "security" && (
            <>
              <p>
                {online
                  ? "Вход по индивидуальному ключу. Ключ меняется на сервере."
                  : address === demo
                    ? "Демонстрационный ящик доступен без пароля."
                    : "Пароль проверяется локально. Данные демо хранятся без шифрования. Не используйте этот браузер совместно с другими людьми."}
              </p>
              {(online || address !== demo) && (
                <button className="vo-primary" onClick={logout}>
                  Завершить сеанс
                </button>
              )}
            </>
          )}
          {page === "help" && (
            <>
              {filter}
              <h3>Частые вопросы</h3>
              {faq
                .filter((x) => x.join(" ").toLowerCase().includes(q.toLowerCase()))
                .map(([title, answer]) => (
                  <details key={title}>
                    <summary>
                      <i>
                        <RiFileTextLine size={18} />
                      </i>
                      {title}
                    </summary>
                    <p>{answer}</p>
                  </details>
                ))}
            </>
          )}
          {["alerts", "subs", "access"].includes(page) && (
            <>
              <p>
                {page === "subs"
                  ? "Отключите рассылку, чтобы новые письма с этого адреса не поступали в VoidOps."
                  : page === "alerts"
                    ? "Показывать уведомления о новых письмах, пока открыта почта."
                    : "Включите доставку, чтобы снова получать письма."}
              </p>
              {filter}
              <div className="vo-group">
                {filtered.map((s) => {
                  const alerts = page === "alerts",
                    off = alerts ? s.muted : s.blocked;
                  const label = alerts
                    ? off
                      ? "Включить уведомления"
                      : "Выключить уведомления"
                    : off
                      ? "Разрешить письма"
                      : "Отказаться от рассылки";
                  return (
                    <Row
                      key={s.address}
                      icon={<Avatar name={s.name} size={41} />}
                      title={s.name}
                      note={s.address + " · " + (off ? "Отключено" : "Писем — " + s.count)}
                      end={
                        <button
                          title={label}
                          aria-label={label + " " + s.address}
                          onClick={() => rule([s.address], alerts ? "muted" : "blocked", !off).catch(fail)}
                        >
                          {alerts ? (
                            <span className={"vo-switch " + (!off ? "on" : "")} />
                          ) : off ? (
                            <RiMailAddLine color="var(--primary)" />
                          ) : (
                            <RiMailCloseLine />
                          )}
                        </button>
                      }
                    />
                  );
                })}
              </div>
              {!filtered.length && (
                <p>
                  {data.isLoading
                    ? "Загрузка…"
                    : data.isError
                      ? "Не удалось загрузить отправителей"
                      : q
                        ? "Ничего не найдено"
                        : page === "subs"
                          ? "Нет подписок"
                          : "Список пуст"}
                </p>
              )}
            </>
          )}
        </section>
      )}
    </dialog>
  );
}
