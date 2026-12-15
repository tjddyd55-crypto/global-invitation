export type JciPartnerRuntimeConfig = {
  launchSecret: string;
  apiBaseUrl: string;
};

export function getJciPartnerRuntimeConfig(): JciPartnerRuntimeConfig | null {
  const launchSecret = process.env.JCI_PARTNER_LAUNCH_SECRET?.trim();
  const apiBaseUrl = process.env.JCI_API_BASE_URL?.trim();
  if (!launchSecret || !apiBaseUrl) {
    return null;
  }
  return { launchSecret, apiBaseUrl };
}