import { redirect } from "next/navigation"

import { ApiError } from "./http"
import { currentActor, type Actor } from "./session"

export async function requirePageActor(): Promise<Actor> {
  const actor = await currentActor()
  if (!actor) redirect("/sign-in")
  return actor
}

export async function requireApiActor(): Promise<Actor> {
  const actor = await currentActor()
  if (!actor) throw new ApiError(401, "UNAUTHENTICATED", "请先登录。")
  return actor
}

export function requireAdmin(actor: Actor): void {
  if (actor.role !== "admin") throw new ApiError(403, "FORBIDDEN", "需要管理员权限。")
}