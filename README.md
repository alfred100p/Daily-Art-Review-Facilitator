# Daily Art Review Facilitator

A Google Apps Script that turns a Google Sheet into a self-updating art feed. Every time the sheet is opened, it pulls a new curated painting from the [Met Museum Collection API](https://metmuseum.github.io/) (`collectionapi.metmuseum.org`) and logs it as a new row — image, title, and artist — with no duplicates.

<img width="1338" height="438" alt="Sheet preview" src="https://github.com/user-attachments/assets/575cad25-f77f-46b0-8027-98c8a0dd3873" />

## Features

- **Auto-fetch on open** — no manual refresh needed once the trigger is set up
- **Curated source** — pulls only from the Met's `isHighlight` set, filtered to `medium=Paintings`, so results are actual paintings worth seeing, not sketches or prints
- **One painting per day** — the pick is deterministic per calendar date, so reopening the sheet twice in one day won't add a second row
- **Dedupe by title** — checks column B before inserting, so the same painting never appears twice
- **True embedded images** — uses Sheets' native cell-image feature, so the image is stored in the cell itself rather than a live link that can break later
- **Manual override** — a "Daily Art" menu lets you force a fetch anytime

## What gets written

| Column | Content |
|---|---|
| A | Painting image (embedded in the cell) |
| B | Painting title |
| C | Artist name |

## Setup

1. Open your Google Sheet → **Extensions → Apps Script**.
2. Delete any placeholder code and paste in `Code.gs` from this repo.
3. Save the project (disk icon) and give it a name.
4. In the left sidebar, click the clock icon (**Triggers**) → **+ Add Trigger**, and set:
   - Function: `fetchDailyPainting`
   - Event source: `From spreadsheet`
   - Event type: `On open`

   Save it and approve the permissions prompt — this is a one-time step.

   > This matters because the built-in `onOpen()` function only builds the menu; Google restricts what it can do automatically, including making web requests. The installable trigger you just added is what actually authorizes the script and runs the fetch every time the sheet is opened.

5. Reload the spreadsheet. A new **Daily Art** menu should appear, and a row should populate within a few seconds.

## Usage

- **Automatic**: just open the sheet — a new painting is fetched if today's hasn't been added yet.
- **Manual**: **Daily Art → Fetch Today's Painting** from the menu, anytime.

## How it works

1. Requests the Met's highlight-painting collection via `GET https://collectionapi.metmuseum.org/public/collection/v1/search?hasImages=true&isHighlight=true&medium=Paintings&q=painting`, which returns a list of matching object IDs.
2. Picks an object deterministically by hashing today's date, then walks forward through the result list — fetching each candidate from `GET https://collectionapi.metmuseum.org/public/collection/v1/objects/{objectID}` — until it finds a title not already in column B.
3. Double-checks the object's `classification`/`medium` fields client-side as a backstop against any non-painting results slipping through.
4. Writes the image as a native cell image, plus title and artist, to the first empty row.

## Licensing

- **This script**: no license restrictions of its own — use, modify, and adapt it freely.
- **The Met's data/images**: the Met Collection API covers their full accessioned collection, not all of which is cleared for reuse.
  - Works marked **Open Access** are released under **Creative Commons Zero (CC0)** — free for any use, including commercial, with no permission or attribution required (a credit line back to the Met is appreciated but optional).
  - Works the Museum believes to be **under copyright or other restrictions** (e.g. some modern/contemporary highlighted pieces) are only cleared for limited noncommercial, educational, or personal use, or fair use.
  - Because `isHighlight=true` alone doesn't guarantee public-domain status, the query includes `isPublicDomain=true`, and the script double-checks each object's `isPublicDomain` field before accepting it — so only CC0-cleared paintings ever get written to the sheet.
- No API key is required, and there's no published rate limit beyond "be reasonable" — the script's built-in caching keeps request volume low regardless.

## Notes / troubleshooting

- **Cache size**: the Met API's object-ID list is cached for 6 hours to reduce API calls; it's capped below Apps Script's 100KB cache limit.
- **Image render delay**: the embedded image is fetched by Google's servers after `setValue()` runs, so the thumbnail can take a couple seconds to appear even after the script finishes.
- **Nothing happens on open**: double check the trigger is calling `fetchDailyPainting`, not `onOpen` — this is the most common setup mistake.
