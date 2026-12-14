"use server";

import { parentActor } from "@/lib/auth";
import { loadExport, type ExportMonth } from "@/lib/exportList";

/** Fresh download links for some months (links last an hour or two, so each month asks just before it starts). */
export async function exportMonths(keys: string[]): Promise<ExportMonth[]> {
  await parentActor();
  const all = await loadExport();
  return all.filter((m) => keys.includes(m.key));
}
