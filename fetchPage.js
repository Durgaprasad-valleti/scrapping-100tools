import puppeteer from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";

puppeteer.use(StealthPlugin());

/**
 * Fetch the HTML of a page using a provided browser instance
 * @param {string} url
 * @param {object} browser Puppeteer browser instance
 * @param {object} options
 * @returns {string|null}
 */
export async function fetchPage(url, browser, options = {}) {
  const { waitFor = "body", timeout = 60000 } = options;
  let page = null;

  try {
    page = await browser.newPage();

    await page.setViewport({ width: 1920, height: 1080 });
    await page.setUserAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
        "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    );
    await page.setExtraHTTPHeaders({
      "Accept-Language": "en-US,en;q=0.9,en-GB;q=0.8",
    });
    await page.evaluateOnNewDocument(() => {
      Object.defineProperty(navigator, "language", { get: () => "en-US" });
      Object.defineProperty(navigator, "languages", {
        get: () => ["en-US", "en"],
      });
    });

    await page.setRequestInterception(true);
    page.on("request", (req) => {
      const resourceType = req.resourceType();
      if (["image", "stylesheet", "font", "media"].includes(resourceType)) {
        req.abort();
      } else {
        req.continue();
      }
    });

    console.log(`  ⏳ Navigating to ${url}...`);

    await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: timeout,
    });

    try {
      await page.waitForSelector(waitFor, { timeout: 10000 });
    } catch (err) {
      console.log(`  ⚠️ Selector "${waitFor}" not found, continuing anyway`);
    }

    // Use Puppeteer's correct waiting method with 45s timeout
    await page
      .waitForNavigation({
        waitUntil: "networkidle0",
        timeout: 45000,
      })
      .catch((e) => console.log("  ⚠️ Network idle timed out."));

    const html = await page.content();
    await page.close();
    console.log(`  ✅ Successfully fetched HTML (${html.length} chars)`);
    return html;
  } catch (err) {
    console.error(`  ❌ fetchPage error for ${url}: ${err.message}`);

    if (page) {
      try {
        await page.close();
      } catch (closeErr) {
        console.error(`  ⚠️ Error closing page: ${closeErr.message}`);
      }
    }

    return null;
  }
}
