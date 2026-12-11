import { PGlite } from "@electric-sql/pglite";
const db = new PGlite("./.pglite");
await db.exec(`create table users (id text primary key, email text); create table accounts(id text);`);
console.log("conflicting public.users created");
