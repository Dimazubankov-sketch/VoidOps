export const online = import.meta.env.MODE === "server";
export const user = { id: "local", mailAddress: "demo@voidops.ru", firstName: "Демо", lastName: "", avatarVersion: 0 };
export const useSession = <T>(get: (state: { user: typeof user }) => T) => get({ user });

export type LocalBox = { address: string; name: string; registered: string; salt?: string; hash?: string };
export const demo = "demo@voidops.ru";
export function boxes(): LocalBox[] {
  if (!localStorage.voidBoxes)
    localStorage.voidBoxes = JSON.stringify([{ address: demo, name: "Демо", registered: new Date().toISOString() }]);
  return JSON.parse(localStorage.voidBoxes);
}
export function renameLocal(name: string) {
  localStorage.voidBoxes = JSON.stringify(boxes().map((b) => (b.address === user.mailAddress ? { ...b, name } : b)));
}
export function sessions(): Record<string, string> {
  return JSON.parse(sessionStorage[online ? "serverBoxes" : "demoBoxes"] || "{}");
}
export function activate(address: string, key = "active") {
  sessionStorage[online ? "serverBoxes" : "demoBoxes"] = JSON.stringify({ ...sessions(), [address]: key });
  if (online) sessionStorage.access = key;
  else sessionStorage.activeBox = address;
  location.reload();
}
export function logout() {
  const saved = sessions();
  delete saved[user.mailAddress];
  sessionStorage[online ? "serverBoxes" : "demoBoxes"] = JSON.stringify(saved);
  sessionStorage.removeItem("access");
  sessionStorage.removeItem("activeBox");
  const first = Object.keys(saved)[0];
  if (first) activate(first, saved[first]);
  else location.reload();
}
if (!online) {
  const b = boxes().find((b) => b.address === sessionStorage.activeBox && sessions()[b.address]) || boxes()[0];
  user.mailAddress = b.address;
  user.firstName = b.name;
  user.id = b.address;
}
async function digest(password: string, salt: string) {
  const enc = new TextEncoder();
  const material = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 600000 },
    material,
    256,
  );
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
export async function authorize(address: string, password: string, name?: string) {
  if (online) {
    const r = await fetch("/api/mail/summary", { headers: { Authorization: "Bearer " + password } });
    if (!r.ok) throw Error("Проверьте ключ доступа");
    activate((await r.json()).address, password);
    return;
  }
  const local = address
    .toLowerCase()
    .trim()
    .replace(/@voidops(\.ru)?$/, "");
  if (
    !/^[a-z0-9][a-z0-9._-]{1,40}$/.test(local) ||
    ["team", "max", "mira", "match", "atlas", "voidex", "no-reply"].includes(local)
  )
    throw Error("Выберите другое имя ящика");
  const id = local + "@voidops.ru";
  const b = boxes().find((b) => b.address === id);
  if (name !== undefined) {
    if (!name.trim() || b) throw Error("Укажите имя и свободный адрес");
    const salt = crypto.randomUUID(),
      hash = await digest(password, salt);
    if (boxes().some((x) => x.address === id)) throw Error("Адрес занят");
    localStorage.voidBoxes = JSON.stringify([
      ...boxes(),
      { name: name.trim(), address: id, salt, hash, registered: new Date().toISOString() },
    ]);
  } else if (!b?.salt || (await digest(password, b.salt)) !== b.hash) throw Error("Проверьте адрес и пароль");
  activate(id);
}
