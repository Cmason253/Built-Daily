/** Prints the starter-template INSERT for migration 29 from src/lib/domain/routine-starters.ts. */
import { STARTER_TEMPLATES } from "../src/lib/domain/routine-starters";

const q = (s: string | null) => (s === null ? "null" : `'${s.replace(/'/g, "''")}'`);
const rows = STARTER_TEMPLATES.map((t) => `  (${q(t.id)}, ${q(t.name)}, ${q(t.description)}, ${q(t.kind)}, true, ${q(JSON.stringify(t.items))}::jsonb)`);
console.log(`insert into public.routine_templates (id, name, description, kind, is_starter, items) values\n${rows.join(",\n")}\non conflict (id) do update set name = excluded.name, description = excluded.description, kind = excluded.kind, items = excluded.items;`);
