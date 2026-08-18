/**
 * DAILY ART SHEET BACKEND
 * Fetches a "painting of the day" from the Met Museum's free Open Access API,
 * writes it to the first empty row: A = image, B = title, C = artist.
 * Dedupes against everything already in column B.
 *
 * SETUP (one time):
 * 1. Open your Google Sheet -> Extensions -> Apps Script.
 * 2. Delete any placeholder code, paste this whole file in.
 * 3. Save (disk icon), name the project whatever you like.
 * 4. In the left sidebar, click the clock icon ("Triggers") -> "+ Add Trigger".
 *    - Function: fetchDailyPainting
 *    - Event source: From spreadsheet
 *    - Event type: On open
 *    Save it, and approve the permissions prompt (one time).
 *    (This step matters: the automatic onOpen() below only builds the menu —
 *    it can't make web requests. The installable trigger you just added is
 *    what actually authorizes and runs the fetch every time the sheet opens.)
 * 5. Reload the spreadsheet. You'll see a new "Daily Art" menu, and row 1
 *    should populate within a couple seconds.
 *
 * You can also fetch on demand anytime via Daily Art -> Fetch Today's Painting.
 */

const TARGET_SHEET_NAME = 'Met Museum';

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Daily Art')
    .addItem("Fetch Today's Painting", 'fetchDailyPainting')
    .addToUi();
}

function fetchDailyPainting() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(TARGET_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(TARGET_SHEET_NAME);
    sheet.getRange(1, 1, 1, 3).setValues([['Image', 'Painting Name', 'Artist']]);
    sheet.setFrozenRows(1);
  }
  const existingNames = getExistingNames(sheet);

  const tz = Session.getScriptTimeZone();
  const dateSeed = Utilities.formatDate(new Date(), tz, 'yyyyMMdd');

  const objectIds = getPaintingObjectIds();
  if (!objectIds.length) {
    Logger.log('Could not load painting list from Met API.');
    return;
  }

  let index = hashStringToInt(dateSeed) % objectIds.length;
  let painting = null;

  for (let attempts = 0; attempts < 40; attempts++) {
    const id = objectIds[(index + attempts) % objectIds.length];
    const obj = fetchObject(id);
    if (obj && obj.primaryImage && obj.title && isActualPainting(obj)) {
      const key = obj.title.trim().toLowerCase();
      if (!existingNames.has(key)) {
        painting = obj;
        break;
      }
    }
  }

  if (!painting) {
    Logger.log('No new, non-duplicate painting found today.');
    return;
  }

  const targetRow = getFirstEmptyRow(sheet);

  const cellImage = SpreadsheetApp.newCellImage()
    .setSourceUrl(painting.primaryImage)
    .setAltTextTitle(painting.title)
    .build();
  sheet.getRange(targetRow, 1).setValue(cellImage);

  sheet.getRange(targetRow, 2).setValue(painting.title);
  sheet.getRange(targetRow, 3).setValue(painting.artistDisplayName || 'Unknown artist');
  sheet.setRowHeight(targetRow, 150);
}

function getExistingNames(sheet) {
  const lastRow = sheet.getLastRow();
  const names = new Set();
  if (lastRow < 1) return names;
  const values = sheet.getRange(1, 2, lastRow, 1).getValues();
  values.forEach(function (r) {
    if (r[0]) names.add(String(r[0]).trim().toLowerCase());
  });
  return names;
}

function getFirstEmptyRow(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow === 0) return 1;
  const values = sheet.getRange(1, 1, lastRow, 1).getValues();
  for (let i = 0; i < values.length; i++) {
    if (!values[i][0]) return i + 1;
  }
  return lastRow + 1;
}

function getPaintingObjectIds() {
  const cache = CacheService.getScriptCache();
  const cached = cache.get('paintingObjectIds');
  if (cached) return JSON.parse(cached);

  const url = 'https://collectionapi.metmuseum.org/public/collection/v1/search?hasImages=true&isHighlight=true&isPublicDomain=true&medium=Paintings&q=painting';
  const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (resp.getResponseCode() !== 200) return [];

  const data = JSON.parse(resp.getContentText());
  let ids = data.objectIDs || [];

  // CacheService values are capped at 100KB, and this search can return
  // tens of thousands of IDs, so trim before caching. Still plenty of
  // variety for a daily pick.
  const MAX_CACHED_IDS = 4000;
  if (ids.length > MAX_CACHED_IDS) {
    ids = ids.slice(0, MAX_CACHED_IDS);
  }

  cache.put('paintingObjectIds', JSON.stringify(ids), 21600); // 6 hour cache
  return ids;
}

function fetchObject(id) {
  try {
    const resp = UrlFetchApp.fetch(
      'https://collectionapi.metmuseum.org/public/collection/v1/objects/' + id,
      { muteHttpExceptions: true }
    );
    if (resp.getResponseCode() !== 200) return null;
    return JSON.parse(resp.getContentText());
  } catch (e) {
    return null;
  }
}

function isActualPainting(obj) {
  if (obj.isPublicDomain !== true) return false; // safety net: only CC0-cleared works
  const classification = (obj.classification || '').toLowerCase();
  const medium = (obj.medium || '').toLowerCase();
  return classification.indexOf('painting') !== -1 || medium.indexOf('oil on canvas') !== -1 || medium.indexOf('tempera') !== -1 || medium.indexOf('oil on') !== -1;
}

function hashStringToInt(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}
