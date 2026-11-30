# Book Scraper

## Purpose

This educational project collects book listings from [Books to Scrape](https://books.toscrape.com/), a website designed for scraping practice. It includes a standalone Python scraper, JSON/CSV export, a Supabase database for scrape runs and historical observations, and a Streamlit dashboard for exploring the catalogue and price history.

## Data collection

Books to Scrape does not provide an API for this exercise. `scraper.py` requests its catalogue HTML pages and parses product cards and pagination links using Python's standard-library `urllib` and `HTMLParser`. It follows the site's next-page link and can limit the crawl by page count or number of books.

Each listing includes a stable book ID, title, price and currency, star rating, stock status, product and image URLs, source page, and UTC scrape timestamp. The catalogue's price and rating values are randomly assigned by the sandbox.

The optional **Author & details** panel uses the [Open Library Search API](https://openlibrary.org/dev/docs/api/search) to look up author portraits and publication information. Books to Scrape does not supply a separate author field, so the app displays these details only when Open Library returns an exact title match.

## Data persistence

- The standalone scraper writes a timestamped snapshot to JSON by default (`output/books.json`), or to CSV when requested. An output path can be supplied on the command line.
- The Streamlit app writes to Supabase: `books` holds stable book details, `scrape_runs` records each crawl, and append-only `book_observations` records price, rating, stock, source page, and scrape time. This schema preserves price history rather than overwriting each observation.
- Supabase connection settings belong in the ignored `.env` file and are used by the Python server process only. Never commit or expose the secret key in frontend code.

## User interaction

Run `scraper.py` from a terminal to make a small test crawl or export multiple pages. In the Streamlit app, choose the crawl size in the sidebar and select **Scrape and save** to store the results in Supabase. Explore the searchable catalogue, stock and rating summaries, recent scrape runs, and a book's price history. Use **Author & details** on a book card to request optional Open Library information.

## Setup

Python 3.10 or later is required. The standalone scraper and its tests use the Python standard library. The Streamlit dashboard requires the packages in `requirements.txt`.

If PowerShell starts in the parent assignment folder, navigate to this project first. Skip this command if you are already in the project folder:

```powershell
Set-Location -LiteralPath '.\Book Scraper'
```

Run the parser and pagination tests:

```powershell
py -3 -m unittest discover -s .\tests -v
```

Try a small standalone scrape without installing dashboard dependencies:

```powershell
py -3 .\scraper.py --limit-books 5 --max-pages 1 --delay 0 --output .\data\sample_5_books.json
```

To run the Streamlit dashboard, create a virtual environment and install its dependencies. A short environment path avoids Windows path-length issues in this deeply nested assignment folder:

```powershell
$venv = Join-Path $env:USERPROFILE '.venvs\book-scraper'
if (-not (Test-Path -LiteralPath (Join-Path $venv 'Scripts\python.exe'))) {
    py -3 -m venv $venv
}
$python = Join-Path $venv 'Scripts\python.exe'
& $python -m pip install -r .\requirements.txt
```

For database-backed scraping:

1. Create a Supabase project.
2. Open `supabase_schema.sql` in the Supabase SQL Editor and run it to create the tables and permissions.
3. Add the project URL and server-side secret key to this folder's ignored `.env` file:

   ```dotenv
   SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
   SUPABASE_SECRET_KEY=YOUR_SERVER_SIDE_SECRET_KEY
   ```

4. Start the dashboard:

   ```powershell
   & $python -m streamlit run .\app.py
   ```

The terminal prints the local Streamlit address. Do not paste a real secret into this README or share it with the browser.

## Learning

The project practices HTML parsing without an API, following pagination, normalizing relative links, and storing changing values as timestamped observations. A key challenge is extracting consistent records from page markup while keeping each book identifiable across crawls. The scraper uses a dedicated HTML parser, derives stable IDs from product URLs, keeps decimal prices as strings, and includes tests for parsing and pagination. Separating book details from observations in the database makes price changes queryable over time.

## Limitations and assistance

- Books to Scrape is a practice sandbox; its prices and ratings are randomly assigned and do not represent real market data.
- Author information is not part of the source catalogue and may be unavailable when Open Library has no exact title match.
- Live scraping, Open Library lookups, and Supabase writes require an internet connection. Database features also require a configured Supabase project and valid server-side credentials.
- **AI assistance:** Copilot in VS Code was used to help create and revise the scraper, database integration, dashboard, tests, and documentation.
- **External sources/services:** Books to Scrape, Supabase, and the Open Library Search API are used as described above. The scraper itself uses Python's standard library; no third-party scraping framework is used.

The original project code is licensed under the repository's [MIT License](../LICENSE). Scraped listings, images, and Open Library data remain subject to their respective source terms.
