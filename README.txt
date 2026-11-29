KOL / INFLUENCER MASTER DIRECTORY — SPLIT FILES

FILES
- index.html   : Page structure and content
- styles.css   : All visual styling and responsive layout
- config.js    : Google Sheets CSV URL, Apps Script URL, fallback image
- app.js       : Search, filters, CSV parsing, cards, modals, add influencer form
- Code.gs      : Google Apps Script backend; paste into Apps Script editor

SETUP
1. Open config.js and replace the two URL placeholders:
   - CSV_URL: Published CSV URL for the KOL Master List tab.
   - APPS_SCRIPT_URL: Deployed Google Apps Script Web App URL.
2. Keep index.html, styles.css, config.js and app.js in the same folder.
3. Keep Marlarmying.png in the same folder if you want the existing logo to display.
4. Deploy Code.gs as a Google Apps Script Web App (Execute as: Me; access: Anyone).
5. Open index.html through your hosting environment. For local testing, use a local web server rather than file:// if browser fetch restrictions occur.

DATA STRUCTURE
The existing 15-column Google Sheet order is retained:
No | Influencer Name | Influencer Type | Content / Niche | Facebook Followers |
TikTok Followers | Estimated Rate (MMK) | Outreach Status |
Available Date / Shooting Slot | Facebook Link | TikTok Link | Phone Number |
Image URL | Management Decision | Remarks

NOTES
- Existing page layout, field IDs, filters, and data mapping are retained.
- The original HTML had two submit handlers attached to the same form. The unused/duplicate
  handler was removed so the form has one submit path (submitInfluencer in app.js).
- The original file did not define CSV_URL, APPS_SCRIPT_URL, or FALLBACK_IMG. They are
  centralized in config.js; add the actual URLs before using the live Google Sheet connection.
- Apps Script currently writes the same columns and uses the same Sheet ID and tab name
  found in the original file.
