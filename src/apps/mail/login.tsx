import { useState, type FormEvent } from "react";
import { RiArrowLeftSLine, RiCloseLine, RiUserLine } from "@remixicon/react";
import {
  activate,
  authorize,
  boxes,
  demo,
  online,
  sessions,
} from "@/lib/session";

const screens = {
  choose: [
    "Выберите аккаунт",
    "Аккаунт Voidex объединяет почту VoidOps, Match и Atlas. В демо доступна только почта в этом браузере.",
  ],
  login: ["Вход", "Используйте адрес VoidOps для входа в аккаунт Voidex."],
  enter: ["Введите пароль", ""],
  name: ["Создать аккаунт Voidex", "Укажите, как вас зовут."],
  details: ["Общие сведения", "Укажите дату рождения и пол."],
  address: [
    "Создайте адрес электронной почты",
    "Выберите адрес VoidOps для входа в аккаунт Voidex.",
  ],
  password: [
    "Создайте надёжный пароль",
    "Используйте от 8 символов. Для демо придумайте отдельный тестовый пароль.",
  ],
  key: ["Вход в VoidOps", "Введите ключ доступа к ящику."],
};
type Step = keyof typeof screens;
const months =
  "Январь Февраль Март Апрель Май Июнь Июль Август Сентябрь Октябрь Ноябрь Декабрь".split(
    " ",
  );

export function Login({
  back,
  close,
}: {
  back: () => void;
  close: () => void;
}) {
  const [history, setHistory] = useState<Step[]>([online ? "key" : "choose"]);
  const step = history.at(-1)!;
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [show, reveal] = useState(false);
  const [options, suggest] = useState<string[]>([]);
  const [choice, choose] = useState("");
  const [address, setAddress] = useState("");
  const [title, description] = screens[step];
  const update = (key: string, value: string) => {
    setFields((prev) => ({ ...prev, [key]: value }));
    fail("");
  };
  const bind = (key: string, label: string) => ({
    value: fields[key] || "",
    "aria-label": label,
    placeholder: label,
    onChange: (e: { target: { value: string } }) => update(key, e.target.value),
  });
  function go(next?: Step) {
    if (busy) return;
    fail("");
    reveal(false);
    if (!next && history.length === 1) return back();
    setHistory(next ? [...history, next] : history.slice(0, -1));
  }
  function signIn(id: string) {
    if (id === demo || sessions()[id]) return activate(id);
    setAddress(id);
    go("enter");
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const { first, last, day, month, year, custom, login } = fields;
    if (step === "login") {
      const id =
        login
          ?.trim()
          .toLowerCase()
          .replace(/@voidops(\.ru)?$/, "") + "@voidops.ru";
      if (!boxes().some((b) => b.address === id))
        return fail("Такого ящика в этом браузере нет");
      return signIn(id);
    }
    if (step === "name") {
      if (!first?.trim()) return fail("Введите имя");
      return go("details");
    }
    if (step === "details") {
      const date = new Date(+year, +month - 1, +day);
      if (
        !/^\d{4}$/.test(year) ||
        !/^\d{1,2}$/.test(day) ||
        date.getFullYear() !== +year ||
        date.getMonth() !== +month - 1 ||
        date.getDate() !== +day ||
        date > new Date()
      )
        return fail("Проверьте дату рождения");
      const stem =
        first
          .toLowerCase()
          .replace(/[^a-z]/g, "")
          .slice(0, 12) || "mail";
      const ids = new Set<string>();
      while (ids.size < 2) {
        const id = stem + Math.floor(10000 + Math.random() * 90000);
        if (!boxes().some((b) => b.address === id + "@voidops.ru")) ids.add(id);
      }
      suggest([...ids]);
      choose("");
      return go("address");
    }
    if (step === "address") {
      const id = (choice || custom || "").trim().toLowerCase();
      if (
        !/^[a-z0-9]+(?:\.[a-z0-9]+)*$/.test(id) ||
        id.length < 2 ||
        id.length > 41
      )
        return fail("Введите от 2 до 41 символа без точек по краям или подряд");
      if (
        boxes().some((b) => b.address === id + "@voidops.ru") ||
        [
          "team",
          "max",
          "mira",
          "match",
          "atlas",
          "voidex",
          "no-reply",
        ].includes(id)
      )
        return fail("Этот адрес уже занят");
      setAddress(id + "@voidops.ru");
      return go("password");
    }
    if (step === "choose") return;
    const password = String(new FormData(e.currentTarget).get("password"));
    wait(true);
    try {
      await authorize(
        address,
        password,
        step === "password"
          ? [first.trim(), last?.trim()].filter(Boolean).join(" ")
          : undefined,
      );
    } catch (err) {
      fail((err as Error).message);
      wait(false);
    }
  }
  return (
    <>
      <header>
        <button disabled={busy} aria-label="Назад" onClick={() => go()}>
          <RiArrowLeftSLine />
        </button>
        <span>Аккаунт Voidex</span>
        <button disabled={busy} aria-label="Закрыть" onClick={close}>
          <RiCloseLine />
        </button>
      </header>
      <form className="vx-form" key={step} onSubmit={submit}>
        <img src="/voidex.webp" alt="Voidex" />
        <h1>{title}</h1>
        <p>{step === "enter" ? address : description}</p>
        {step === "choose" && (
          <>
            {(online ? [] : boxes()).map((b) => (
              <button
                type="button"
                className="vx-row"
                key={b.address}
                onClick={() => signIn(b.address)}
              >
                <b>{b.name[0]}</b>
                <span>
                  {b.name}
                  <small>{b.address}</small>
                </span>
              </button>
            ))}
            <button
              type="button"
              className="vx-row"
              onClick={() => go("login")}
            >
              <RiUserLine />
              Использовать другой аккаунт
            </button>
          </>
        )}
        {step === "login" && (
          <>
            <input
              {...bind("login", "Имя ящика или электронный адрес")}
              autoComplete="username"
              autoCapitalize="none"
              required
            />
            <button type="button" onClick={() => go()}>
              Забыли адрес электронной почты?
            </button>
          </>
        )}
        {step === "name" && (
          <>
            <input
              {...bind("first", "Имя")}
              autoComplete="given-name"
              maxLength={30}
              required
            />
            <input
              {...bind("last", "Фамилия (необязательно)")}
              autoComplete="family-name"
              maxLength={29}
            />
          </>
        )}
        {step === "details" && (
          <>
            <div className="vx-date">
              <input
                {...bind("day", "День")}
                inputMode="numeric"
                maxLength={2}
                required
              />
              <select {...bind("month", "Месяц")} required>
                <option value="">Месяц</option>
                {months.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
              <input
                {...bind("year", "Год")}
                inputMode="numeric"
                maxLength={4}
                required
              />
            </div>
            <select {...bind("gender", "Пол")} required>
              <option value="">Пол</option>
              <option>Женский</option>
              <option>Мужской</option>
              <option>Не хочу указывать</option>
            </select>
            <details>
              <summary>Зачем указывать дату рождения и пол?</summary>Это пример
              заполнения профиля Voidex. Для проверки можно указать вымышленные
              данные. Демо их не сохраняет.
            </details>
          </>
        )}
        {step === "address" && (
          <>
            {[...options, ""].map((id) => (
              <label className="vx-row" key={id}>
                <input
                  type="radio"
                  name="choice"
                  checked={choice === id}
                  onChange={() => {
                    choose(id);
                    fail("");
                  }}
                />
                {id ? id + "@voidops.ru" : "Создать собственный адрес"}
              </label>
            ))}
            {!choice && (
              <>
                <label className="vx-address">
                  <input
                    {...bind("custom", "Имя ящика")}
                    autoCapitalize="none"
                    maxLength={41}
                    required
                  />
                  @voidops.ru
                </label>
                <small>
                  Можно использовать латинские буквы, цифры и точки.
                </small>
              </>
            )}
          </>
        )}
        {["password", "enter", "key"].includes(step) && (
          <>
            <input
              name="password"
              type={show ? "text" : "password"}
              autoComplete={
                step === "password" ? "new-password" : "current-password"
              }
              minLength={8}
              required
              placeholder={online ? "Ключ доступа" : "Пароль"}
            />
            <label className="vx-show">
              <input
                type="checkbox"
                checked={show}
                onChange={(e) => reveal(e.target.checked)}
              />
              {online ? "Показать ключ" : "Показать пароль"}
            </label>
          </>
        )}
        {error && <div role="alert">{error}</div>}
        <footer>
          {(step === "choose" || step === "login") && (
            <button type="button" onClick={() => go("name")}>
              Создать аккаунт
            </button>
          )}
          {step !== "choose" && (
            <button type="submit" disabled={busy}>
              {busy
                ? "Подождите…"
                : step === "password"
                  ? "Создать аккаунт"
                  : step === "enter" || online
                    ? "Войти"
                    : "Далее"}
            </button>
          )}
        </footer>
      </form>
    </>
  );
}
