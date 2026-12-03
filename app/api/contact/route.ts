import { Resend } from "resend"
import { NextRequest } from "next/server"
import { createLead, type ZohoRecord } from "@/lib/zoho"
import { ZOHO_LEAD_FIELDS as F } from "@/lib/zoho-fields"

const resend = new Resend(process.env.RESEND_API_KEY)

const FROM = "GVG <noreply@guimondvukovicgroup.com>"
const DEFAULT_TO = "derek.guimond@guimondvukovicgroup.com"

// Zoho Website Source picklist value. Must match Zoho exactly.
const SITE_KEY = "www.guimondvukovicgroup.com"
const LEAD_SOURCE = "Website"

const FORM_NAMES: Record<string, string> = {
  country: "Country page form",
  athlete: "Athlete contact form",
  "play-overseas": "Play overseas form",
  "african-hub": "African students form",
  "asian-hub": "Asian students form",
}

const COUNTRY_RECIPIENTS: Record<string, string> = {
  nigeria: "Jennifer Olawore <jennifer@guimondvukovicgroup.com>",
  zambia: "Abigail Kaloonje Simpasa <kalonje.abigail@guimondvukovicgroup.com>",
  kenya: "Dennis Nyariki <dennis.nyariki@guimondvukovicgroup.com>",
  pakistan: "Ahmed Virk <ahmedvirk@guimondvukovicgroup.com>",
  india: "Hiranya Ayachitula <hiranya@guimondvukovicgroup.com>",
  nepal: "Sharmila Adikari <sharmila@guimondvukovicgroup.com>",
}

// Must match HONEYPOT_FIELD in components/spam-guard.tsx
const HONEYPOT_FIELD = "website"
const TURNSTILE_FIELD = "cf-turnstile-response"

async function verifyTurnstile(token: string | undefined, ip: string | null) {
  const secret = process.env.TURNSTILE_SECRET_KEY
  if (!secret) {
    console.error("TURNSTILE_SECRET_KEY is not set; rejecting form submission")
    return false
  }
  if (!token) return false

  const form = new URLSearchParams({ secret, response: token })
  if (ip) form.set("remoteip", ip)

  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: form,
    })
    const data = (await res.json()) as { success: boolean; "error-codes"?: string[] }
    if (!data.success) console.warn("Turnstile verification failed:", data["error-codes"])
    return data.success
  } catch (err) {
    console.error("Turnstile verification error:", err)
    return false
  }
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function row(label: string, value: string | undefined) {
  if (!value) return ""
  const safe = escapeHtml(String(value)).replace(/\n/g, "<br>")
  return `<tr><td style="padding:4px 12px 4px 0;font-weight:600;white-space:nowrap;vertical-align:top">${label}</td><td style="padding:4px 0">${safe}</td></tr>`
}

const str = (v: unknown, max = 255) => (typeof v === "string" ? v.trim().slice(0, max) : "")

/** Builds a Zoho Lead. Inputs Zoho has no field for go into Description, after the message. */
function buildLead(
  formType: string,
  country: string | undefined,
  fields: Record<string, string>,
  emailFields: Record<string, string | undefined>,
  attribution: Record<string, unknown>,
): ZohoRecord {
  const mapped = new Set(["First Name", "Last Name", "Email", "Phone", "Country"])
  const details = Object.entries(emailFields)
    .filter(([label, value]) => value && !mapped.has(label))
    .map(([label, value]) => `${label}: ${value}`)
  const tracking = [
    ["UTM term", attribution.utm_term],
    ["UTM content", attribution.utm_content],
    ["GCLID", attribution.gclid],
    ["FBCLID", attribution.fbclid],
    ["Landing page", attribution.landing_page],
    ["Referrer", attribution.referrer],
  ]
    .map(([label, v]) => [label, str(v, 500)])
    .filter(([, v]) => v)
    .map(([label, v]) => `${label}: ${v}`)
  const description = [details.join("\n"), tracking.length ? `--- Tracking ---\n${tracking.join("\n")}` : ""]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 30000)

  const countryName = str(country, 100)
  const formName = FORM_NAMES[formType] ?? "Website form"
  const record: ZohoRecord = {
    [F.firstName]: str(fields.firstName, 40),
    [F.lastName]: str(fields.lastName, 80) || "Unknown",
    [F.email]: str(fields.email, 100),
    [F.phone]: str(fields.phone, 30),
    [F.country]: countryName.charAt(0).toUpperCase() + countryName.slice(1),
    [F.leadSource]: LEAD_SOURCE,
    [F.websiteSource]: SITE_KEY,
    [F.formName]: formType === "country" && countryName ? `${formName} — ${countryName}` : formName,
    [F.utmSource]: str(attribution.utm_source),
    [F.utmMedium]: str(attribution.utm_medium),
    [F.utmCampaign]: str(attribution.utm_campaign),
    [F.referralCode]: str(attribution.ref),
    [F.description]: description,
  }
  for (const key of Object.keys(record)) {
    if (record[key] === "") delete record[key]
  }
  return record
}

function buildHtml(subject: string, fields: Record<string, string | undefined>) {
  const rows = Object.entries(fields)
    .map(([label, value]) => row(label, value))
    .join("")
  return `<!DOCTYPE html><html><body style="font-family:sans-serif;color:#111;max-width:600px">
<h2 style="margin-bottom:16px">${escapeHtml(subject)}</h2>
<table style="border-collapse:collapse">${rows}</table>
</body></html>`
}

export async function POST(request: NextRequest) {
  let rawBody: Record<string, unknown>
  try {
    rawBody = await request.json()
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 })
  }
  // Attribution captured client-side by lib/attribution.ts; every other value is a string.
  const { attribution: rawAttribution, ...stringFields } = rawBody
  const attribution = (typeof rawAttribution === "object" && rawAttribution ? rawAttribution : {}) as Record<string, unknown>
  const body = stringFields as Record<string, string>

  const {
    formType,
    country,
    [HONEYPOT_FIELD]: honeypot,
    [TURNSTILE_FIELD]: turnstileToken,
    ...fields
  } = body

  // Honeypot filled in: a bot. Pretend it worked so it doesn't retry or adapt.
  if (honeypot) {
    return Response.json({ success: true })
  }

  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    null
  if (!(await verifyTurnstile(turnstileToken, ip))) {
    return Response.json({ error: "Verification failed. Please try again." }, { status: 403 })
  }

  let to: string
  let subject: string
  let emailFields: Record<string, string | undefined>

  if (formType === "country" && country) {
    const key = country.toLowerCase()
    to = COUNTRY_RECIPIENTS[key] ?? DEFAULT_TO
    subject = `New Inquiry — ${country.charAt(0).toUpperCase() + country.slice(1)}`
    emailFields = {
      "First Name": fields.firstName,
      "Last Name": fields.lastName,
      "Email": fields.email,
      "Phone": fields.phone,
      "Study Destination": fields.studyDestination,
      "Program Level": fields.programLevel,
      "Message": fields.message,
    }
  } else if (formType === "athlete") {
    to = DEFAULT_TO
    subject = "New Contact Inquiry"
    emailFields = {
      "First Name": fields.firstName,
      "Last Name": fields.lastName,
      "Email": fields.email,
      "Graduation Year": fields.graduationYear,
      "Sport": fields.sport,
      "Major / GPA": fields.majorGpa,
      "Time Zone": fields.timeZone,
      "Phone": fields.phone,
      "Comments": fields.comments,
    }
  } else if (formType === "play-overseas") {
    to = DEFAULT_TO
    subject = "New Play Overseas Inquiry"
    emailFields = {
      "First Name": fields.firstName,
      "Last Name": fields.lastName,
      "Phone": fields.phone,
      "Time Zone": fields.timeZone,
      "How did you hear about us": fields.referral === "Other" ? `Other — ${fields.referralOther}` : fields.referral,
      "University": fields.university,
      "Major / GPA": fields.majorGpa,
      "Sport": fields.sport,
      "Email": fields.email,
      "Level played": fields.level === "Other" ? `Other — ${fields.levelOther}` : fields.level,
    }
  } else if (formType === "african-hub" || formType === "asian-hub") {
    to = DEFAULT_TO
    const hub = formType === "african-hub" ? "African Students" : "Asian Students"
    subject = `New Hub Inquiry — ${hub}`
    emailFields = {
      "First Name": fields.firstName,
      "Last Name": fields.lastName,
      "Email": fields.email,
      "Country": country,
      "Message": fields.message,
    }
  } else {
    return Response.json({ error: "Unknown form type" }, { status: 400 })
  }

  // Email the team and create the Zoho Lead in parallel. Succeed if either works,
  // so a Zoho outage never loses an enquiry (and vice versa).
  const [emailResult, zohoResult] = await Promise.allSettled([
    resend.emails
      .send({ from: FROM, to, replyTo: fields.email, subject, html: buildHtml(subject, emailFields) })
      .then(({ error }) => {
        if (error) throw error
      }),
    createLead(buildLead(formType, country, fields, emailFields, attribution)),
  ])

  if (emailResult.status === "rejected") console.error("Resend error:", emailResult.reason)
  if (zohoResult.status === "rejected") console.error("[api/contact] Zoho:", zohoResult.reason)

  if (emailResult.status === "rejected" && zohoResult.status === "rejected") {
    return Response.json({ error: "Failed to send enquiry" }, { status: 500 })
  }

  return Response.json({ success: true })
}
