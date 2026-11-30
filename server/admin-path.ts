import { notFound } from "next/navigation"

import { requirePageActor } from "./guard"
import { ensureAdminBase } from "./settings"
import type { Actor } from "./session"

export async function requireAdminBase(adminBase: string): Promise<Actor> {
  const actor = await requirePageActor()
  if (actor.role !== "admin") notFound()
  const expected = await ensureAdminBase()
  if (adminBase !== expected) notFound()
  return actor
}