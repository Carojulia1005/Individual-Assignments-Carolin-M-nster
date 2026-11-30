#!/usr/bin/env python3
"""Scrape book listings from the Books to Scrape educational sandbox."""

from __future__ import annotations

import argparse
import csv
import json
import re
import sys
import time
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from html.parser import HTMLParser
from pathlib import Path
from typing import Callable
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen


START_URL = "https://books.toscrape.com/catalogue/page-1.html"
EXPECTED_HOST = "books.toscrape.com"
MAX_CATALOGUE_PAGES = 50
RATING_STARS = {"One": 1, "Two": 2, "Three": 3, "Four": 4, "Five": 5}
CURRENCY_CODES = {"£": "GBP", "€": "EUR", "$": "USD"}
USER_AGENT = "BookScraper-ClassProject/1.0 (educational use; books.toscrape.com)"


@dataclass(frozen=True)
class BookListing:
    book_id: str
    title: str
    price: str
    currency: str
    rating_stars: int | None
    in_stock: bool
    availability_text: str
    product_url: str
    image_url: str
    source_page_url: str
    scraped_at_utc: str

    def to_record(self) -> dict[str, object]:
        return asdict(self)


class ListingPageParser(HTMLParser):
    """Extract product cards and the pagination link from one catalogue page."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.books: list[dict[str, str | int | None]] = []
        self.next_page_href: str | None = None
        self._book: dict[str, str | int | None] | None = None
        self._in_heading = False
        self._in_next_item = False
        self._active_text: str | None = None
        self._text_parts: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attributes = dict(attrs)
        classes = (attributes.get("class") or "").split()

        if tag == "article" and "product_pod" in classes:
            self._book = {}
            self._in_heading = False
            self._active_text = None
            self._text_parts = []
            return

        if tag == "li" and "next" in classes:
            self._in_next_item = True
        elif tag == "li":
            self._in_next_item = False

        if tag == "a" and self._in_next_item and attributes.get("href"):
            self.next_page_href = attributes["href"]

        if self._book is None:
            return

        if tag == "h3":
            self._in_heading = True
        elif tag == "a" and self._in_heading:
            if attributes.get("title"):
                self._book["title"] = attributes["title"]
            if attributes.get("href"):
                self._book["product_href"] = attributes["href"]
        elif tag == "img":
            if attributes.get("alt"):
                self._book["image_alt"] = attributes["alt"]
            image_source = attributes.get("src") or attributes.get("data-src")
            if image_source:
                self._book["image_href"] = image_source
        elif tag == "p":
            if "price_color" in classes:
                self._active_text = "price_text"
                self._text_parts = []
            elif "availability" in classes:
                self._active_text = "availability_text"
                self._text_parts = []
            elif "star-rating" in classes:
                rating = next((RATING_STARS[name] for name in classes if name in RATING_STARS), None)
                self._book["rating_stars"] = rating

    def handle_data(self, data: str) -> None:
        if self._active_text:
            self._text_parts.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag == "p" and self._book is not None and self._active_text:
            self._book[self._active_text] = " ".join(" ".join(self._text_parts).split())
            self._active_text = None
            self._text_parts = []
        elif tag == "h3":
            self._in_heading = False
        elif tag == "article" and self._book is not None:
            self.books.append(self._book)
            self._book = None
        elif tag == "li":
            self._in_next_item = False


def parse_listing_page(
    html: str, page_url: str, scraped_at_utc: str | None = None
) -> tuple[list[BookListing], str | None]:
    parser = ListingPageParser()
    parser.feed(html)
    parser.close()

    if not parser.books:
        raise ValueError(f"No book cards were found on {page_url}. The page layout may have changed.")

    timestamp = scraped_at_utc or datetime.now(timezone.utc).isoformat(timespec="seconds")
    books: list[BookListing] = []

    for raw_book in parser.books:
        title = str(raw_book.get("title") or raw_book.get("image_alt") or "").strip()
        product_href = raw_book.get("product_href")
        image_href = raw_book.get("image_href")
        if not title or not product_href or not image_href:
            raise ValueError(f"A book card on {page_url} is missing its title or link.")

        product_url = urljoin(page_url, str(product_href))
        book_id_match = re.search(r"_(\d+)(?:/index\.html)?/?$", urlsplit(product_url).path)
        if not book_id_match:
            raise ValueError(f"Could not identify a stable book ID for {product_url}.")

        price_text = str(raw_book.get("price_text") or "")
        price_match = re.search(r"(?P<symbol>[£€$])\s*(?P<amount>\d+(?:\.\d{1,2})?)", price_text)
        if not price_match:
            raise ValueError(f"Could not parse a price for {title!r}: {price_text!r}.")
        try:
            price = Decimal(price_match.group("amount"))
        except InvalidOperation as error:
            raise ValueError(f"Invalid price for {title!r}: {price_text!r}.") from error

        availability = str(raw_book.get("availability_text") or "").strip()
        rating = raw_book.get("rating_stars")
        books.append(
            BookListing(
                book_id=book_id_match.group(1),
                title=title,
                price=f"{price:.2f}",
                currency=CURRENCY_CODES[price_match.group("symbol")],
                rating_stars=rating if isinstance(rating, int) else None,
                in_stock=bool(re.search(r"\bin stock\b", availability, flags=re.IGNORECASE)),
                availability_text=availability,
                product_url=product_url,
                image_url=urljoin(page_url, str(image_href)),
                source_page_url=page_url,
                scraped_at_utc=timestamp,
            )
        )

    next_page_url = urljoin(page_url, parser.next_page_href) if parser.next_page_href else None
    if next_page_url and urlsplit(next_page_url).hostname != EXPECTED_HOST:
        raise ValueError(f"Unexpected pagination host: {next_page_url}")
    return books, next_page_url


def fetch_html(url: str, timeout_seconds: int = 20) -> str:
    request = Request(url, headers={"User-Agent": USER_AGENT})
    with urlopen(request, timeout=timeout_seconds) as response:
        charset = response.headers.get_content_charset() or "utf-8"
        return response.read().decode(charset, errors="replace")


def scrape_catalogue(
    *,
    max_pages: int = 1,
    limit_books: int | None = None,
    delay_seconds: float = 0.5,
    timeout_seconds: int = 20,
    fetcher: Callable[[str, int], str] | None = None,
) -> tuple[list[BookListing], int]:
    if not 1 <= max_pages <= MAX_CATALOGUE_PAGES:
        raise ValueError(f"max_pages must be between 1 and {MAX_CATALOGUE_PAGES}.")
    if limit_books is not None and limit_books < 1:
        raise ValueError("limit_books must be at least 1.")
    if delay_seconds < 0:
        raise ValueError("delay_seconds cannot be negative.")
    if timeout_seconds < 1:
        raise ValueError("timeout_seconds must be at least 1.")

    page_fetcher = fetcher or (lambda url, timeout: fetch_html(url, timeout))
    current_url: str | None = START_URL
    visited_urls: set[str] = set()
    seen_ids: set[str] = set()
    collected: list[BookListing] = []
    pages_scraped = 0

    while current_url and pages_scraped < max_pages:
        if current_url in visited_urls:
            raise ValueError(f"Pagination loop detected at {current_url}.")
        visited_urls.add(current_url)

        html = page_fetcher(current_url, timeout_seconds)
        books, next_page_url = parse_listing_page(html, current_url)
        pages_scraped += 1

        for book in books:
            if book.book_id not in seen_ids:
                collected.append(book)
                seen_ids.add(book.book_id)
            if limit_books is not None and len(collected) >= limit_books:
                break

        print(f"Page {pages_scraped}: collected {len(collected)} unique book(s).")
        if limit_books is not None and len(collected) >= limit_books:
            break
        if pages_scraped >= max_pages or not next_page_url:
            break

        current_url = next_page_url
        if delay_seconds:
            time.sleep(delay_seconds)

    return collected, pages_scraped


def write_json(output_path: Path, books: list[BookListing], pages_scraped: int) -> None:
    payload = {
        "source": "Books to Scrape",
        "source_url": START_URL,
        "pages_scraped": pages_scraped,
        "books_scraped": len(books),
        "books": [book.to_record() for book in books],
    }
    output_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def write_csv(output_path: Path, books: list[BookListing]) -> None:
    fieldnames = list(BookListing.__dataclass_fields__)
    with output_path.open("w", newline="", encoding="utf-8") as csv_file:
        writer = csv.DictWriter(csv_file, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(book.to_record() for book in books)


def build_argument_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Scrape book listings from the Books to Scrape sandbox.",
        epilog="Be considerate: the default waits half a second between page requests.",
    )
    parser.add_argument("--max-pages", type=int, default=1, help="Maximum catalogue pages to read (1–50; default: 1).")
    parser.add_argument("--limit-books", type=int, help="Stop after this many unique books (use 3–5 for the first test).")
    parser.add_argument("--delay", type=float, default=0.5, help="Seconds to wait between pages (default: 0.5).")
    parser.add_argument("--timeout", type=int, default=20, help="Request timeout in seconds (default: 20).")
    parser.add_argument("--output", type=Path, help="Output file path (default: output/books.json).")
    parser.add_argument("--format", choices=("json", "csv"), help="Output format; otherwise inferred from the file extension.")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_argument_parser()
    args = parser.parse_args(argv)
    output_path = args.output or Path("output/books.json")
    output_format = args.format or ("csv" if output_path.suffix.lower() == ".csv" else "json")

    if args.max_pages < 1 or args.max_pages > MAX_CATALOGUE_PAGES:
        parser.error(f"--max-pages must be between 1 and {MAX_CATALOGUE_PAGES}.")
    if args.limit_books is not None and args.limit_books < 1:
        parser.error("--limit-books must be at least 1.")
    if args.delay < 0:
        parser.error("--delay cannot be negative.")
    if args.timeout < 1:
        parser.error("--timeout must be at least 1.")

    try:
        books, pages_scraped = scrape_catalogue(
            max_pages=args.max_pages,
            limit_books=args.limit_books,
            delay_seconds=args.delay,
            timeout_seconds=args.timeout,
        )
        output_path.parent.mkdir(parents=True, exist_ok=True)
        if output_format == "csv":
            write_csv(output_path, books)
        else:
            write_json(output_path, books, pages_scraped)
    except (HTTPError, URLError, TimeoutError, OSError, ValueError) as error:
        print(f"Scrape failed: {error}", file=sys.stderr)
        return 1

    print(f"Saved {len(books)} book(s) from {pages_scraped} page(s) to {output_path}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
