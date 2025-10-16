import * as cheerio from "cheerio";
import { POLICY_PATTERNS } from "./policyPatterns.js";

function matchesCategory(text, url) {
  const combined = (text + " " + url).toLowerCase();

  for (const [category, patterns] of Object.entries(POLICY_PATTERNS)) {
    for (const pattern of patterns) {
      if (combined.includes(pattern)) {
        return category;
      }
    }
  }
  return null;
}

function normalizeUrl(href, baseUrl) {
  try {
    const cleanBase = baseUrl.replace(/\/$/, "");

    if (href.startsWith("http://") || href.startsWith("https://")) {
      return href;
    }

    if (href.startsWith("//")) {
      const protocol = new URL(cleanBase).protocol;
      return protocol + href;
    }

    if (href.startsWith("/")) {
      const urlObj = new URL(cleanBase);
      return `${urlObj.protocol}//${urlObj.host}${href}`;
    }

    return `${cleanBase}/${href}`;
  } catch (err) {
    console.error(`⚠️ Error normalizing URL: ${href}`);
    return null;
  }
}

/**
 * Extract policy-like links from HTML
 * @param {string} html
 * @param {string} baseUrl
 * @returns {Array<{category:string, fullUrl:string}>}
 */
export function extractLinks(html, baseUrl) {
  if (!html) {
    console.warn("⚠️ extractLinks received empty HTML");
    return [];
  }

  const $ = cheerio.load(html);
  const links = [];
  const seen = new Set();

  const selectors = [
    "footer a",
    "header a",
    "nav a",
    '[class*="footer" i] a',
    '[class*="legal" i] a',
    '[id*="footer" i] a',
    "a",
  ];

  selectors.forEach((selector) => {
    $(selector).each((i, el) => {
      const href = $(el).attr("href");
      const text = $(el).text().trim();
      const ariaLabel = $(el).attr("aria-label") || "";
      const title = $(el).attr("title") || "";

      if (!href || href === "#" || href === "") return;

      // Skip common non-policy links
      if (
        href.startsWith("mailto:") ||
        href.startsWith("tel:") ||
        href.includes("facebook.com") ||
        href.includes("twitter.com") ||
        href.includes("linkedin.com") ||
        href.includes("instagram.com") ||
        href.includes("youtube.com")
      ) {
        return;
      }

      const fullUrl = normalizeUrl(href, baseUrl);
      if (!fullUrl || seen.has(fullUrl)) return;

      const category = matchesCategory(
        text + " " + ariaLabel + " " + title,
        fullUrl
      );

      if (category) {
        links.push({ category, fullUrl, text });
        seen.add(fullUrl);
      }
    });
  });

  return links;
}
