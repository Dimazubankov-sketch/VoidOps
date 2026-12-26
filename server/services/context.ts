import { PGlite } from "@electric-sql/pglite";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { sql } from "drizzle-orm";
import { readFile } from "node:fs/promises";
import { MailService } from "./mail";
export type Tx = PgliteDatabase;
export type Ctx = ReturnType<typeof context>;
function context(client: PGlite) {
  const db = drizzle(client);
  return {
    db,
    config: { mailDomain: "voidops.ru" },
    now: () => new Date(),
    events: { toUser(_user: string, _event: unknown) {} },
    blobs: {
      async put(input: { data: Buffer; ownerUserId: string; purpose: string; mimeType: string }, tx: Tx) {
        return (
          await tx.execute<{ id: string }>(
            sql`insert into files(payload) values(${input.data.toString("base64")}) returning id`,
          )
        ).rows[0].id;
      },
      async copy(key: string, _user: string, tx: Tx) {
        return (
          await tx.execute<{ id: string }>(
            sql`insert into files(payload) select payload from files where id=${key} returning id`,
          )
        ).rows[0].id;
      },
      async delete(keys: string[], tx: Tx) {
        for (const key of keys) await tx.execute(sql`delete from files where id=${key}`);
      },
      async get(key: string) {
        const row = (await db.execute<{ payload: string }>(sql`select payload from files where id=${key}`)).rows[0];
        return row ? { data: Buffer.from(row.payload, "base64") } : null;
      },
    },
  };
}
export async function openDatabase(path?: string) {
  const client = new PGlite(path);
  if (!(await client.query("select 1 from information_schema.tables where table_name='mail_accounts'")).rows.length)
    await client.exec("BEGIN;" + (await readFile(new URL("../db/init.sql", import.meta.url), "utf8")) + "COMMIT;");
  await client.exec(`create table if not exists sender_rules (
    owner uuid references mail_accounts(id), address text, muted boolean default false,
    blocked boolean default false, primary key(owner,address));
    create index if not exists due_mail on mail_entries(sort_at) where folder='scheduled';`);
  const ctx = context(client);
  async function account(local: string, name: string) {
    const prev = await client.query<{ user_id: string }>("select user_id from mail_accounts where local_part=$1", [local]);
    if (prev.rows.length) return prev.rows[0].user_id;
    return client.transaction(async (tx) => {
      const id = crypto.randomUUID();
      await tx.query("insert into users(id,first_name,last_name) values($1,$2,'')", [id, name]);
      await tx.query("insert into mail_accounts(user_id,local_part,domain,address) values($1,$2,'voidops.ru',$3)", [
        id,
        local,
        local + "@voidops.ru",
      ]);
      return id;
    });
  }
  return { client, account, mail: new MailService(ctx) };
}
