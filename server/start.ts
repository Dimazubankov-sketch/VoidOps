import Fastify from "fastify";
import files from "@fastify/static";
import { resolve } from "node:path";
import { AppError } from "./lib/errors";
import { ZodError } from "zod";
import { openDatabase } from "./services/context";
import { mailRoutes } from "./routes/mail";
import type { MailService } from "./services/mail";
import type { FastifyRequest } from "fastify";
declare module "fastify" {
  interface FastifyInstance {
    services: { mail: MailService };
    authenticate: (req: FastifyRequest) => Promise<void>;
  }
  interface FastifyRequest {
    auth?: { userId: string };
  }
}
const app = Fastify();
const credentials: Record<string, string> = JSON.parse(process.env.VOIDOPS_ACCOUNTS || "{}");
if (!Object.keys(credentials).length) throw Error("Configure VOIDOPS_ACCOUNTS first (see README)");
const { mail, account, client } = await openDatabase(process.env.NODE_ENV === "test" ? undefined : "data");
let running=false;
const tick=async()=>{if(running)return;running=true;try{await mail.deliverDue()}catch(e){app.log.error(e)}finally{running=false}};
const worker=setInterval(tick,1000);
app.addHook("onClose", async () => {clearInterval(worker);await client.close()});
const sessions = new Map<string, string>();
for (const [local, token] of Object.entries(credentials)) {
  if (
    local === "no-reply" ||
    !/^[a-z0-9._-]{1,64}$/.test(local) ||
    typeof token !== "string" ||
    token.length < 32 ||
    sessions.has(token)
  )
    throw Error("Invalid account or duplicate key");
  sessions.set(token, await account(local, local));
}
app.decorate("services", { mail });
app.decorate("authenticate", async (req: FastifyRequest) => {
  const userId = sessions.get(req.headers.authorization?.match(/^Bearer (.+)$/)?.[1] || "");
  if (!userId) throw new AppError("unauthenticated", "Access denied");
  req.auth = { userId };
});
app.setErrorHandler((e: Error, _req, res) => {
  if (e instanceof AppError) return res.status(e.status).send({ code: e.code, details: e.options.details });
  if (e instanceof ZodError) return res.status(400).send({ code: "validation_failed" });
  return res.status(500).send({ code: "internal_error" });
});
await app.register(mailRoutes, { prefix: "/api/mail" });
await app.register(files, { root: resolve("dist") });
export { app };
if (process.env.NODE_ENV !== "test") await app.listen({ port: Number(process.env.PORT || 3000), host: "127.0.0.1" });
