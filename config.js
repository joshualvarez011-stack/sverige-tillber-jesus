/**
 * Backend-URL för API-anrop.
 *
 * Med Netlify Functions ligger API:t på SAMMA domän som sajten, så
 * standardvärdet (tom sträng = relativa anrop) fungerar både lokalt
 * med `netlify dev` och i produktion. VITE_API_URL behövs bara om
 * API:t någon gång flyttas till en annan domän.
 */
export const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
