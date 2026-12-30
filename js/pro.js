// Folio Pro — entitlements, plans, and checkout hand-off.
// Payment provider settings live in ./billing-config.js (intentionally empty for now).
import * as billingConfig from './billing-config.js';

const ENTITLEMENT_KEY = 'folio_pro_entitlement_v1';
const ACCENT_KEY = 'folio_accent';

export const PRO_FEATURES = [
  { ico: 'edit', title: 'Batch rename', desc: 'Rename dozens of files at once with find & replace, prefixes, suffixes and numbering.' },
  { ico: 'layers', title: 'Workspace insights', desc: 'See storage breakdown by type, largest files and library health at a glance.' },
  { ico: 'sparkles', title: 'Accent themes', desc: 'Personalize Folio with premium accent colors across light and dark mode.' }
];

export const PRO_PLANS = [
  { id: 'monthly', name: 'Pro Monthly', price: '$3.99', period: '/ month', note: 'Cancel anytime' },
  { id: 'lifetime', name: 'Pro Lifetime', price: '$29.99', period: 'one-time', note: 'Pay once, keep forever' }
];

export const ACCENT_PRESETS = [
  { id: 'blue', name: 'Royal Blue', color: '#2f6fed' },
  { id: 'emerald', name: 'Emerald', color: '#059669' },
  { id: 'violet', name: 'Violet', color: '#7c3aed' },
  { id: 'rose', name: 'Rose', color: '#e11d48' },
  { id: 'amber', name: 'Amber', color: '#d97706' },
  { id: 'graphite', name: 'Graphite', color: '#475569' }
];

function readEntitlement() {
  try {
    const data = JSON.parse(localStorage.getItem(ENTITLEMENT_KEY) || 'null');
    if (!data || !data.active) return null;
    if (data.expiresAt && Date.parse(data.expiresAt) < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

export function isPro() {
  return Boolean(readEntitlement());
}

export function getEntitlement() {
  return readEntitlement();
}

// Called after a successful checkout / license validation from your billing backend.
export function setProEntitlement(data) {
  try {
    if (!data) {
      localStorage.removeItem(ENTITLEMENT_KEY);
      return;
    }
    localStorage.setItem(ENTITLEMENT_KEY, JSON.stringify({
      active: true,
      plan: data.plan || 'pro',
      activatedAt: data.activatedAt || Date.now(),
      expiresAt: data.expiresAt || null,
      licenseId: data.licenseId || null
    }));
  } catch {}
}

function configValue(key) {
  return billingConfig[key] || billingConfig.default?.[key] || '';
}

export function isBillingConfigured() {
  return Boolean(configValue('CHECKOUT_URL') || configValue('checkoutUrl'));
}

// Opens hosted checkout when a payment link is added to billing-config.js.
export async function startCheckout(planId) {
  const base = configValue('CHECKOUT_URL') || configValue('checkoutUrl');
  if (!base) return { ok: false, reason: 'not_configured' };
  try {
    const url = new URL(base, location.href);
    url.searchParams.set('plan', planId);
    const product = configValue('PRO_PRODUCT_ID') || configValue('productId');
    if (product) url.searchParams.set('product', product);
    window.open(url.toString(), '_blank', 'noopener');
    return { ok: true };
  } catch {
    return { ok: false, reason: 'invalid_url' };
  }
}

export function getAccent() {
  try {
    const saved = localStorage.getItem(ACCENT_KEY);
    return ACCENT_PRESETS.some((p) => p.id === saved) ? saved : 'blue';
  } catch {
    return 'blue';
  }
}

export function applyAccent(id) {
  const preset = ACCENT_PRESETS.some((p) => p.id === id) ? id : 'blue';
  if (preset === 'blue') document.documentElement.removeAttribute('data-accent');
  else document.documentElement.setAttribute('data-accent', preset);
  try { localStorage.setItem(ACCENT_KEY, preset); } catch {}
  return preset;
}
