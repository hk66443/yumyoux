import { redirect } from "next/navigation"

import { requirePageActor } from "./guard"

export async function adminOnly() {
  const actor = await requirePageActor()
  if (actor.role !== "admin") redirect("/")
  return actor
}