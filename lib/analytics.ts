// Client-side lead events: GA4 (gtag) and the Opinly pixel, both loaded in app/layout.tsx.
// Same events as the study site (gvg-study-next-app/lib/analytics.ts).

type AnalyticsWindow = Window & {
  gtag?: (...args: unknown[]) => void
  opinly?: { track: (event: string, properties?: Record<string, unknown>) => void }
}

export function trackLead(formName: string) {
  const w = window as AnalyticsWindow
  try {
    w.gtag?.("event", "lead_submitted", { form_name: formName })
    w.opinly?.track("generate_lead", { form_name: formName })
  } catch {
    // Analytics must never break the form.
  }
}
