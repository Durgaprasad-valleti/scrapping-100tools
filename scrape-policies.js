import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import puppeteer from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import { URL } from "url";

import { fetchPage } from "./fetchPage.js";
import { extractContent } from "./extractContent.js";
import { extractLinks } from "./extractLinks.js";

puppeteer.use(StealthPlugin());

const INPUT_FILE = "ai_tools_list.json";
s;

function deduplicateLinks(links) {
  const seen = new Set();
  return links.filter((link) => {
    if (seen.has(link.fullUrl)) return false;
    seen.add(link.fullUrl);
    return true;
  });
}

function getHostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch (e) {
    return url;
  }
}

async function scrapeSite(site, browser) {
  console.log(`\n🌐 Scraping ${site}`);

  try {
    const homepageHtml = await fetchPage(site, browser, {
      waitFor: "body",
    });

    if (!homepageHtml) {
      console.error(`❌ Could not fetch homepage for ${site}`);
      return [];
    }

    let links = extractLinks(homepageHtml, site);
    links = deduplicateLinks(links);

    console.log(`🔍 Found ${links.length} policy links:`);
    links.forEach((l) => console.log(`  • [${l.category}] ${l.fullUrl}`));

    if (links.length === 0) {
      console.log(`⚠️ No policy links found on ${site}`);
      return [];
    }

    const policies = [];
    for (const { category, fullUrl } of links) {
      console.log(`\n📄 Visiting ${category.toUpperCase()}: ${fullUrl}`);

      try {
        const content = await extractContent(fullUrl, browser);

        if (content && content.length > 100) {
          policies.push({
            site,
            category,
            url: fullUrl,
            content: content,
            scrapedAt: new Date().toISOString(),
          });
          console.log(`✅ Successfully scraped (${content.length} chars)`);
        } else {
          console.log(`⚠️ Content too short or empty`);
          policies.push({
            site,
            category,
            url: fullUrl,
            content: "⛔ Unable to extract meaningful content",
            scrapedAt: new Date().toISOString(),
          });
        }
      } catch (err) {
        console.error(`❌ Error extracting content: ${err.message}`);
        policies.push({
          site,
          category,
          url: fullUrl,
          content: `⛔ Error: ${err.message}`,
          scrapedAt: new Date().toISOString(),
        });
      }

      await new Promise((r) => setTimeout(r, 2000));
    }
    return policies;
  } catch (err) {
    console.error(`❌ Error in scrapeSite for ${site}: ${err.message}`);
    return [];
  }
}

async function main() {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);

  let websites = [];

  // --- NEW: Load URLs from the external file ---
  try {
    console.log(`\n💾 Loading tools from ${INPUT_FILE}...`);
    const data = await fs.readFile(path.join(__dirname, INPUT_FILE), "utf-8");
    websites = JSON.parse(data);
    if (!Array.isArray(websites)) {
      throw new Error("File content is not a valid JSON array.");
    }
  } catch (e) {
    console.error(
      `\n💥 Fatal: Could not read or parse ${INPUT_FILE}. Error: ${e.message}`
    );
    console.error(
      `Please ensure ${INPUT_FILE} exists and contains a JSON array of URLs.`
    );
    return;
  }

  console.log(`🚀 Starting policy scraper for ${websites.length} websites\n`);
  const allPolicies = [];
  const errors = [];
  const structuredPolicies = {};

  const browser = await puppeteer.launch({
    headless: "new",
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-accelerated-2d-canvas",
      "--disable-gpu",
    ],
  });

  for (let i = 0; i < websites.length; i++) {
    const site = websites[i];
    console.log(`\n[${i + 1}/${websites.length}] Processing ${site}`);

    try {
      const sitePolicies = await scrapeSite(site, browser);

      if (sitePolicies.length > 0) {
        const hostname = getHostname(site);
        structuredPolicies[hostname] = sitePolicies;
      }

      allPolicies.push(...sitePolicies);
      console.log(
        `✅ Completed ${site} - ${sitePolicies.length} policies scraped`
      );
    } catch (err) {
      console.error(`❌ Fatal error scraping ${site}: ${err.message}`);
      errors.push({ site, error: err.message });
    }

    if (i < websites.length - 1) {
      console.log(`\n⏳ Waiting 3 seconds before next site...`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }

  await browser.close();

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = `policies_structured_${timestamp}.json`;

  const output = {
    scrapedAt: new Date().toISOString(),
    totalPolicies: allPolicies.length,
    totalSites: websites.length,
    errors: errors,
    policiesByHost: structuredPolicies,
  };

  await fs.writeFile(filename, JSON.stringify(output, null, 2), "utf-8");

  console.log(`\n\n✨ ==================== SUMMARY ====================`);
  console.log(`📊 Total policies scraped: ${allPolicies.length}`);
  console.log(`🌐 Sites processed: ${websites.length}`);
  console.log(`❌ Errors: ${errors.length}`);
  console.log(`💾 Output saved to: ${filename}`);
  console.log(`===================================================\n`);
}

main().catch((err) => {
  console.error(`\n💥 Fatal error in main: ${err.message}`);
  process.exit(1);
});
