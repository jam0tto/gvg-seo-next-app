/**
 * First-touch lead attribution, stored in the browser for 30 days.
 * Captured on landing by <AttributionCapture /> and read by lead forms via getAttribution().
 *
 * `ref` is a free-form referral code for Area Managers and partners, e.g.
 * https://www.guimondvukovicgroup.com/countries/kenya?ref=kenya-am
 */
export const ATTRIBUTION_KEY = "gvg_attribution"
const TTL_MS = 30 * 24 * 60 * 60 * 1000

export const CAMPAIGN_PARAMS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "fbclid", "ref"] as const

export type Attribution = Partial<Record<(typeof CAMPAIGN_PARAMS)[number], string>> & {
  landing_page: string
  referrer: string
  captured_at: number
}

function read(): Attribution | null {
  try {
    const raw = window.localStorage.getItem(ATTRIBUTION_KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as Attribution
    if (Date.now() - data.captured_at > TTL_MS) return null
    return data
  } catch {
    return null
  }
}

/** Store attribution for this visit. Overwrites an existing record only when this visit carries campaign params. */
export function captureAttribution() {
  const params = new URLSearchParams(window.location.search)
  const campaign: Partial<Record<(typeof CAMPAIGN_PARAMS)[number], string>> = {}
  for (const key of CAMPAIGN_PARAMS) {
    const value = params.get(key)?.trim()
    if (value) campaign[key] = value.slice(0, 255)
  }
  const hasCampaign = Object.keys(campaign).length > 0
  if (read() && !hasCampaign) return

  const data: Attribution = {
    ...campaign,
    landing_page: window.location.href.slice(0, 2000),
    referrer: document.referrer.slice(0, 2000),
    captured_at: Date.now(),
  }
  try {
    window.localStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(data))
  } catch {
    // Storage blocked (private mode etc.): attribution is best-effort.
  }
}

/** Attribution for the lead payload, or null if none was captured. Client-side only. */
export function getAttribution(): Attribution | null {
  if (typeof window === "undefined") return null
  return read()
}
