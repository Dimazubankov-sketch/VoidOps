import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/query";
import { MailApp } from "./apps/mail/mail-app";
import { ToastViewport } from "./ui/overlays";
import { online, user } from "./lib/session";
import { api } from "./lib/api";
import type { MailSummaryDto } from "@voidex/shared";
import "./style.css";
const root = createRoot(document.getElementById("root")!);
async function start() {
  if (online) {
    try {
      if (!sessionStorage.access) throw Error();
      const box = await api.get<MailSummaryDto>("/api/mail/summary");
      sessionStorage.serverBoxes=JSON.stringify({...JSON.parse(sessionStorage.serverBoxes||"{}"),[box.address]:sessionStorage.access})
      user.id = box.address;
      user.mailAddress = box.address;
      user.firstName = box.displayName;
      queryClient.setDefaultOptions({ queries: { refetchInterval: 15000 } });
    } catch {
      root.render(
        <form
          className="m-auto flex max-w-full flex-col gap-4 p-6"
          onSubmit={(e) => {
            e.preventDefault();
            sessionStorage.access = String(new FormData(e.currentTarget).get("key"));
            location.reload();
          }}
        >
          <img className="mx-auto size-20" src="/voidops.png" />
          <h1 className="text-center text-xl">Вход в VoidOps</h1>
          {sessionStorage.access && <span>Проверьте ключ и подключение</span>}
          <input className="rounded-xl border p-3" type="password" required name="key" placeholder="Ключ доступа" />
          <button className="rounded-xl bg-primary p-3 text-white">Войти</button>
        </form>,
      );
      return;
    }
  }
  root.render(
    <QueryClientProvider client={queryClient}>
      <MailApp />
      <ToastViewport />
    </QueryClientProvider>,
  );
}
void start();
