/**
 * Server-only Zoho CRM client (EU data center). Never import from client components.
 *
 * Env vars (.env.local / Vercel):
 *   ZOHO_API_CLIENT_ID, ZOHO_API_CLIENT_SECRET, ZOHO_API_REFRESH_TOKEN
 *   ZOHO_API_DOMAIN       e.g. https://www.zohoapis.eu
 *   ZOHO_ACCOUNTS_URL     optional, defaults to https://accounts.zoho.eu
 *   ZOHO_ASSIGNMENT_RULE_ID optional, applies the Leads assignment rule when set
 */

const ACCOUNTS_URL = process.env.ZOHO_ACCOUNTS_URL ?? "https://accounts.zoho.eu"

let cached: { token: string; expiresAt: number } | null = null
let inflight: Promise<string> | null = null

function env(name: string) {
  const value = process.env[name]
  if (!value) throw new Error(`Missing env var ${name}`)
  return value
}

async function refreshAccessToken(): Promise<string> {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: env("ZOHO_API_CLIENT_ID"),
    client_secret: env("ZOHO_API_CLIENT_SECRET"),
    refresh_token: env("ZOHO_API_REFRESH_TOKEN"),
  })
  const res = await fetch(`${ACCOUNTS_URL}/oauth/v2/token`, { method: "POST", body, cache: "no-store" })
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string }
  if (!res.ok || !json.access_token) {
    throw new Error(`Zoho token refresh failed (${res.status}): ${json.error ?? "no access_token"}`)
  }
  cached = { token: json.access_token, expiresAt: Date.now() + ((json.expires_in ?? 3600) - 60) * 1000 }
  return json.access_token
}

async function getAccessToken(): Promise<string> {
  if (cached && Date.now() < cached.expiresAt) return cached.token
  inflight ??= refreshAccessToken().finally(() => {
    inflight = null
  })
  return inflight
}

export type ZohoRecord = Record<string, string | boolean | string[]>

/** Creates a Lead and returns its Zoho record ID. Throws on any failure. */
export async function createLead(record: ZohoRecord): Promise<string> {
  const ruleId = process.env.ZOHO_ASSIGNMENT_RULE_ID
  const payload = JSON.stringify({
    data: [record],
    trigger: ["workflow", "approval", "blueprint"],
    ...(ruleId ? { lar_id: ruleId } : {}),
  })

  const send = async (token: string) =>
    fetch(`${env("ZOHO_API_DOMAIN")}/crm/v7/Leads`, {
      method: "POST",
      headers: { Authorization: `Zoho-oauthtoken ${token}`, "Content-Type": "application/json" },
      body: payload,
      cache: "no-store",
    })

  let res = await send(await getAccessToken())
  if (res.status === 401) {
    cached = null
    res = await send(await getAccessToken())
  }

  const json = (await res.json().catch(() => ({}))) as {
    data?: { status?: string; code?: string; message?: string; details?: { id?: string } & Record<string, unknown> }[]
  }
  const result = json.data?.[0]
  if (!res.ok || result?.status !== "success" || !result.details?.id) {
    throw new Error(`Zoho createLead failed (${res.status}): ${JSON.stringify(result ?? json)}`)
  }
  return result.details.id
}
