/**
 * STJ — produktkatalog med fallback
 *
 * Försöker först hämta /api/products (Express-servern). Om API:t inte
 * finns — t.ex. vid statisk hosting av dist/ — används products.json
 * som bundlats in i klienten vid build. Butiken och produktsidorna
 * fungerar alltså alltid; endast själva betalningen kräver servern.
 */
import { API_BASE } from './config.js';
import fallback from '../products.json';

let cache = null;

export async function loadProducts() {
  if (cache) return cache;
  try {
    const res = await fetch(API_BASE + '/api/products', { signal: AbortSignal.timeout(4000) });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.products) && data.products.length) {
        cache = data.products;
        return cache;
      }
    }
  } catch {
    /* API saknas — använd bundlad katalog */
  }
  cache = fallback.products;
  return cache;
}

export async function loadProduct(slug) {
  const products = await loadProducts();
  return products.find((p) => p.slug === slug) || null;
}
