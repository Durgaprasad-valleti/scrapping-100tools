import * as cheerio from "cheerio";

/**
 * Clean HTML by removing unwanted elements and extracting main text.
 * @param {string} html
 * @returns {string}
 */
function cleanHtml(html) {
  const $ = cheerio.load(html);

  const mainSelectors = [
    "main",
    ".main-content",
    "#content",
    "#main",
    "article",
    ".policy-text",
    'div[role="main"]',
  ];

  let mainContent = null;
  for (const selector of mainSelectors) {
    mainContent = $(selector).first();
    if (mainContent.length > 0) {
      break;
    }
  }

  if (!mainContent || mainContent.length === 0) {
    mainContent = $("body");
  }

  mainContent
    .find("nav, header, footer, script, style, .sidebar, .related-posts, .ad")
    .remove();

  return mainContent.text().replace(/\s+/g, " ").trim();
}

/**
 
 * @param {string} url
 * @param {object} browser 
 * @returns {string|null}
 */
export async function extractContent(url, browser) {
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

    // Block unnecessary resources
    await page.setRequestInterception(true);
    page.on("request", (req) => {
      const resourceType = req.resourceType();
      if (["image", "stylesheet", "font", "media"].includes(resourceType)) {
        req.abort();
      } else {
        req.continue();
      }
    });

    console.log(`  ⏳ Extracting content from ${url}...`);

    await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });

    // Automatic Translation to English
    console.log("  🌐 Attempting to translate page to English...");
    await page.evaluate(async () => {
      const translateUrl = "javascript:void(0)";
      await window.location.assign(
        translateUrl + ";cr.google.com/translate?sl=auto&tl=en&op=translate"
      );
    });
    await new Promise((r) => setTimeout(r, 4000));
    console.log("  ✅ Translation attempt complete.");

    await page
      .waitForNavigation({
        waitUntil: "networkidle0",
        timeout: 45000,
      })
      .catch((e) => console.log("  ⚠️ Network idle timed out."));

    await page.evaluate(() => {
      window.scrollTo(0, document.body.scrollHeight);
    });

    await new Promise((r) => setTimeout(r, 1000));

    const html = await page.content();
    await page.close();

    const cleanedText = cleanHtml(html);

    if (cleanedText.length < 100) {
      console.log(
        `  ⚠️ Extracted content is too short (${cleanedText.length} chars)`
      );
      return null;
    }

    console.log(`  ✅ Extracted ${cleanedText.length} characters of text`);
    return cleanedText;
  } catch (err) {
    console.error(`  ❌ extractContent error for ${url}: ${err.message}`);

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
