# Secular Book List — Book Finder (MVP)

A simple, parent-only book search UI with no login, no backend, and zero build steps.

## Files

- `index.html` — Page layout, search/filter controls, Load More button, and Rating Guide modal
- `styles.css` — Light/dark theme styling, responsive layout, and color-coded rating/reviewer badges
- `app.js` — Search (title, author, series, notes), `Reviewed by` and `Rating` dropdowns, smart grade-range matching, 2015 updates filter, sorting, pagination (40 per page), and Open Library + Google Books enrichment
- `books-data.js` — **21 sample books** reviewed by **Bnos Malka Academy** (*The Secular Book List*, `A_00663`)
- `kosherbooks-data.js` — **5,431 books** imported from your **KosherBooks.org** export (`books.xls`), mapped to the unified rating scale per [KosherBooks.org acceptability criteria](https://kosherbooks.org/acceptability-criteria)

## How to open

Open `index.html` directly in any browser, or run a local server:

```bash
cd /Users/dan/.gemini/antigravity/scratch/book-finder-mvp
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## Swapping in your full database later

Replace the array in `books-data.js` using this schema:

```js
window.BOOKS_DATA = [
  {
    newChg2015: "", // "", "new", or "chg"
    author: "Author Last, First",
    title: "Book Title",
    grade: "3-5", // e.g. "2-4", "6+", "6-HS", or ""
    rating: "OK?", // "OK", "OK?", "OK??", "N?", "N", or "C"
    comments: "Parent review notes..."
  }
];
```

No changes to `index.html`, `styles.css`, or `app.js` are required.
