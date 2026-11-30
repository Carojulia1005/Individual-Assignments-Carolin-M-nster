"""Supabase storage and query helpers for the book scraper."""

from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Callable

from scraper import BookListing, START_URL, scrape_catalogue


BATCH_SIZE = 250
PAGE_SIZE = 500


class SupabaseConfigurationError(RuntimeError):
    """Raised when the Supabase client cannot be configured."""


class SupabaseRequestError(RuntimeError):
    """Raised when a Supabase API request fails."""


class ScrapeRunError(RuntimeError):
    """Raised when scraping or saving a scrape run fails."""


@dataclass(frozen=True)
class ScrapeRunSummary:
    run_id: str
    pages_scraped: int
    books_scraped: int


def get_supabase_client() -> Any:
    try:
        from dotenv import load_dotenv
        from supabase import create_client
    except ImportError as error:
        raise SupabaseConfigurationError(
            "Supabase dependencies are missing. Install them with "
            "'python -m pip install -r requirements.txt'."
        ) from error

    load_dotenv()
    url = os.getenv("SUPABASE_URL", "").strip()
    secret_key = os.getenv("SUPABASE_SECRET_KEY", "").strip()
    if not url or not secret_key:
        raise SupabaseConfigurationError(
            "Set SUPABASE_URL and SUPABASE_SECRET_KEY in the project's .env file."
        )

    try:
        return create_client(url, secret_key)
    except Exception as error:
        raise SupabaseConfigurationError(
            "Could not initialize Supabase. Check the project URL and server-side secret key."
        ) from error


def _execute(query: Any) -> Any:
    try:
        return query.execute()
    except Exception as error:
        raise SupabaseRequestError(f"Supabase request failed: {error}") from error


def _response_rows(response: Any) -> list[dict[str, Any]]:
    rows = response.data
    if not isinstance(rows, list):
        raise SupabaseRequestError("Supabase returned an unexpected response.")
    return rows


def _book_row(book: BookListing) -> dict[str, Any]:
    return {
        "book_id": book.book_id,
        "title": book.title,
        "product_url": book.product_url,
        "image_url": book.image_url,
    }


def _observation_row(book: BookListing, run_id: str) -> dict[str, Any]:
    return {
        "scrape_run_id": run_id,
        "book_id": book.book_id,
        "price": book.price,
        "currency": book.currency,
        "rating_stars": book.rating_stars,
        "in_stock": book.in_stock,
        "availability_text": book.availability_text,
        "source_page_url": book.source_page_url,
        "scraped_at": book.scraped_at_utc,
    }


def run_scrape_and_store(
    client: Any,
    *,
    max_pages: int,
    delay_seconds: float,
    limit_books: int | None = None,
    timeout_seconds: int = 20,
    scrape_function: Callable[..., tuple[list[BookListing], int]] = scrape_catalogue,
) -> ScrapeRunSummary:
    run_response = _execute(
        client.table("scrape_runs").insert({"source_url": START_URL})
    )
    run_rows = _response_rows(run_response)
    if len(run_rows) != 1 or not run_rows[0].get("id"):
        raise SupabaseRequestError("Supabase did not return the new scrape run ID.")
    run_id = str(run_rows[0]["id"])

    try:
        books, pages_scraped = scrape_function(
            max_pages=max_pages,
            limit_books=limit_books,
            delay_seconds=delay_seconds,
            timeout_seconds=timeout_seconds,
        )
        if not books:
            raise ValueError("The scrape returned no books; refusing to save an empty snapshot.")
        for offset in range(0, len(books), BATCH_SIZE):
            batch = books[offset : offset + BATCH_SIZE]
            _execute(
                client.table("books").upsert(
                    [_book_row(book) for book in batch],
                    on_conflict="book_id",
                )
            )
            _execute(
                client.table("book_observations").insert(
                    [_observation_row(book, run_id) for book in batch]
                )
            )

        _execute(
            client.table("scrape_runs")
            .update(
                {
                    "status": "completed",
                    "finished_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                    "pages_scraped": pages_scraped,
                    "books_scraped": len(books),
                }
            )
            .eq("id", run_id)
        )
    except Exception as error:
        try:
            _execute(
                client.table("scrape_runs")
                .update(
                    {
                        "status": "failed",
                        "finished_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                        "error_message": str(error)[:1000],
                    }
                )
                .eq("id", run_id)
            )
        except SupabaseRequestError as status_error:
            raise ScrapeRunError(
                f"Scrape run {run_id} failed ({error}); Supabase also could not record "
                f"the failed status ({status_error})."
            ) from error
        raise ScrapeRunError(f"Scrape run {run_id} failed: {error}") from error

    return ScrapeRunSummary(run_id, pages_scraped, len(books))


def _fetch_all(
    client: Any,
    table: str,
    columns: str,
    *,
    order_by: str,
    equality_filter: tuple[str, str] | None = None,
    related_filter: tuple[str, str] | None = None,
    secondary_order_by: str | None = None,
    descending: bool = False,
) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    offset = 0
    while True:
        query = client.table(table).select(columns)
        if equality_filter:
            query = query.eq(*equality_filter)
        if related_filter:
            query = query.eq(*related_filter)
        query = query.order(order_by, desc=descending)
        if secondary_order_by:
            query = query.order(secondary_order_by, desc=descending)
        response = _execute(query.range(offset, offset + PAGE_SIZE - 1))
        page = _response_rows(response)
        rows.extend(page)
        if len(page) < PAGE_SIZE:
            return rows
        offset += PAGE_SIZE


def fetch_latest_completed_run(client: Any) -> dict[str, Any] | None:
    response = _execute(
        client.table("scrape_runs")
        .select("id,started_at,finished_at,pages_scraped,books_scraped")
        .eq("status", "completed")
        .order("finished_at", desc=True)
        .limit(1)
    )
    rows = _response_rows(response)
    return rows[0] if rows else None


def fetch_recent_runs(client: Any, limit: int = 10) -> list[dict[str, Any]]:
    response = _execute(
        client.table("scrape_runs")
        .select("id,status,started_at,finished_at,pages_scraped,books_scraped,error_message")
        .order("started_at", desc=True)
        .limit(limit)
    )
    return _response_rows(response)


def fetch_run_catalogue(client: Any, run_id: str) -> list[dict[str, Any]]:
    books = _fetch_all(
        client,
        "books",
        "book_id,title,product_url,image_url",
        order_by="book_id",
    )
    observations = _fetch_all(
        client,
        "book_observations",
        "book_id,price,currency,rating_stars,in_stock,availability_text,source_page_url,scraped_at",
        order_by="book_id",
        equality_filter=("scrape_run_id", run_id),
    )
    books_by_id = {book["book_id"]: book for book in books}
    missing_ids = {
        observation["book_id"]
        for observation in observations
        if observation["book_id"] not in books_by_id
    }
    if missing_ids:
        raise SupabaseRequestError(
            f"{len(missing_ids)} observation(s) reference books missing from the books table."
        )
    return [
        {**books_by_id[observation["book_id"]], **observation}
        for observation in observations
    ]


def fetch_price_history(client: Any, book_id: str) -> list[dict[str, Any]]:
    return _fetch_all(
        client,
        "book_observations",
        "price,currency,scraped_at,scrape_runs!inner(status)",
        order_by="scraped_at",
        equality_filter=("book_id", book_id),
        related_filter=("scrape_runs.status", "completed"),
        secondary_order_by="id",
    )
