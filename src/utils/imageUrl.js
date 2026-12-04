// src/utils/imageUrl.js
const CDN_BASE_URL =
  process.env.REACT_APP_CDN_URL || "https://cdn.meninadourada.shop";

/**
 * Rewrites any image path/URL to go through the CDN.
 * - Already a CDN URL → returned as-is
 * - blob: / data: (local preview) → returned as-is
 * - Full S3/HTTP URL → CDN_BASE_URL + pathname
 * - Relative path starting with "/" → CDN_BASE_URL + path
 * - Anything else → returned as-is (safe fallback)
 */
export function getImageUrl(path) {
  if (!path) return "";

  // Local preview or data URI — never rewrite
  if (path.startsWith("blob:") || path.startsWith("data:")) return path;

  // Already pointing at the CDN
  if (path.includes("cdn.meninadourada.shop")) return path;

  try {
    if (path.startsWith("http")) {
      const url = new URL(path);
      return `${CDN_BASE_URL}${url.pathname}`;
    }

    if (path.startsWith("/")) {
      return `${CDN_BASE_URL}${path}`;
    }

    return path;
  } catch {
    return path;
  }
}
