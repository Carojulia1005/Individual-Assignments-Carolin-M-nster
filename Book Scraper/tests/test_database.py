import sys
import unittest
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from database import ScrapeRunError, fetch_price_history, run_scrape_and_store
from scraper import BookListing


@dataclass
class FakeResponse:
    data: list[dict]


class FakeQuery:
    def __init__(self, client, table):
        self.client = client
        self.table_name = table
        self.action = None
        self.payload = None
        self.filters = {}
        self.columns = None
        self.orders = []
        self.row_range = None

    def insert(self, payload):
        self.action = "insert"
        self.payload = payload
        return self

    def upsert(self, payload, on_conflict=None):
        self.action = "upsert"
        self.payload = payload
        self.on_conflict = on_conflict
        return self

    def update(self, payload):
        self.action = "update"
        self.payload = payload
        return self

    def eq(self, column, value):
        self.filters[column] = value
        return self

    def select(self, columns):
        self.columns = columns
        return self

    def order(self, column, desc=False):
        self.orders.append((column, desc))
        return self

    def range(self, start, end):
        self.row_range = (start, end)
        return self

    def execute(self):
        self.client.calls.append(
            {
                "table": self.table_name,
                "action": self.action,
                "payload": self.payload,
                "filters": self.filters,
                "columns": self.columns,
                "orders": self.orders,
                "row_range": self.row_range,
            }
        )
        if self.table_name == "scrape_runs" and self.action == "insert":
            return FakeResponse([{"id": "run-123"}])
        return FakeResponse([])


class FakeClient:
    def __init__(self):
        self.calls = []

    def table(self, table_name):
        return FakeQuery(self, table_name)


def sample_book():
    return BookListing(
        book_id="1000",
        title="Sample Book",
        price="12.34",
        currency="GBP",
        rating_stars=4,
        in_stock=True,
        availability_text="In stock",
        product_url="https://books.toscrape.com/catalogue/sample_1000/index.html",
        image_url="https://books.toscrape.com/media/sample.jpg",
        source_page_url="https://books.toscrape.com/catalogue/page-1.html",
        scraped_at_utc="2026-11-26T12:00:00+00:00",
    )


class ScrapeStorageTests(unittest.TestCase):
    def test_saves_books_and_append_only_observations(self):
        client = FakeClient()

        result = run_scrape_and_store(
            client,
            max_pages=1,
            delay_seconds=0,
            scrape_function=lambda **_kwargs: ([sample_book()], 1),
        )

        self.assertEqual(result.run_id, "run-123")
        self.assertEqual(result.pages_scraped, 1)
        self.assertEqual(result.books_scraped, 1)
        book_call = next(call for call in client.calls if call["table"] == "books")
        observation_call = next(
            call for call in client.calls if call["table"] == "book_observations"
        )
        completion_call = next(
            call
            for call in client.calls
            if call["table"] == "scrape_runs" and call["action"] == "update"
        )
        self.assertEqual(book_call["payload"][0]["book_id"], "1000")
        self.assertEqual(book_call["action"], "upsert")
        self.assertEqual(observation_call["payload"][0]["price"], "12.34")
        self.assertEqual(observation_call["payload"][0]["scrape_run_id"], "run-123")
        self.assertEqual(completion_call["payload"]["status"], "completed")

    def test_marks_run_failed_and_surfaces_scrape_error(self):
        client = FakeClient()

        def fail_scrape(**_kwargs):
            raise ValueError("sandbox unavailable")

        with self.assertRaisesRegex(ScrapeRunError, "sandbox unavailable"):
            run_scrape_and_store(
                client,
                max_pages=1,
                delay_seconds=0,
                scrape_function=fail_scrape,
            )

        failure_call = next(
            call
            for call in client.calls
            if call["table"] == "scrape_runs"
            and call["action"] == "update"
            and call["payload"]["status"] == "failed"
        )
        self.assertEqual(failure_call["filters"]["id"], "run-123")

    def test_price_history_excludes_unfinished_and_failed_runs(self):
        client = FakeClient()

        self.assertEqual(fetch_price_history(client, "1000"), [])

        history_call = next(
            call
            for call in client.calls
            if call["table"] == "book_observations"
        )
        self.assertIn("scrape_runs!inner(status)", history_call["columns"])
        self.assertEqual(history_call["filters"]["scrape_runs.status"], "completed")


if __name__ == "__main__":
    unittest.main()
