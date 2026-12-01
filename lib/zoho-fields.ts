/**
 * Zoho CRM Leads field API names, shared with the study site (gvg-study-next-app/lib/zoho-fields.ts).
 * Server-side only: used by app/api/contact to map form inputs to Zoho fields.
 * Note `Website_source` has a lowercase "s" in Zoho.
 *
 * Zoho's custom-field limit is reached, so athlete-specific inputs (sport, GPA, etc.)
 * go into Description rather than their own fields.
 */
export const ZOHO_LEAD_FIELDS = {
  firstName: "First_Name",
  lastName: "Last_Name",
  email: "Email",
  phone: "Mobile",
  country: "Country",
  description: "Description",
  leadSource: "Lead_Source",
  websiteSource: "Website_source",
  formName: "Form_Name",
  utmSource: "UTM_Source",
  utmMedium: "UTM_Medium",
  utmCampaign: "UTM_Campaign",
  referralCode: "Referral_Code",
} as const
