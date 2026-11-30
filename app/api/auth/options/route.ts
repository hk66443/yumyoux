import { json, fail } from "@/server/http"
import { getSettings } from "@/server/settings"

export async function GET() {
  try {
    const settings = await getSettings()
    return json({ guestEnabled: settings.guest_enabled })
  } catch (error) {
    return fail(error)
  }
}