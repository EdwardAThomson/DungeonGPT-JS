// marketingApi.js
// The signed-in player's marketing email preference, via the CF Worker
// (GET/PUT /api/marketing), which forwards to the Octonion hub where the
// preference is stored once for every Octonion site. Same authed fetch
// pattern as entitlementsApi.
//
// Shape: { asked: boolean, emailOptIn: boolean, updatedAt: string|null }

import { supabase } from './supabaseClient';
import { getErrorMessage } from './apiClient';

const CF_WORKER_URL = process.env.REACT_APP_CF_WORKER_URL || '';

// Shown next to the checkbox. Keep it the same as MARKETING_CONSENT_TEXT in the
// hub (octonion-software src/lib/marketing.ts): the hub records that wording
// with each answer.
export const MARKETING_CONSENT_TEXT =
  'Occasional emails about new games, demos and playtests from Octonion Games. ' +
  'Unsubscribe any time from any email or your account page. We never sell or share your address.';

async function authHeaders() {
  if (!supabase) return null;
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) return null;
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${session.access_token}`,
  };
}

/** Read the preference; null for guests. Throws on network/server failure. */
export async function fetchMarketingPreference() {
  const headers = await authHeaders();
  if (!headers) return null;
  const response = await fetch(`${CF_WORKER_URL}/api/marketing`, { headers });
  if (!response.ok) {
    throw new Error(await getErrorMessage(response, 'Failed to load email preferences'));
  }
  return response.json();
}

/** Save the preference. Throws on failure (including when signed out). */
export async function saveMarketingPreference(emailOptIn) {
  const headers = await authHeaders();
  if (!headers) throw new Error('Sign in to change email preferences');
  const response = await fetch(`${CF_WORKER_URL}/api/marketing`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ emailOptIn }),
  });
  if (!response.ok) {
    throw new Error(await getErrorMessage(response, 'Failed to save email preferences'));
  }
  return response.json();
}
