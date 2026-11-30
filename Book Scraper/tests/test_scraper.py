import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scraper import parse_listing_page, scrape_catalogue


FIXTURE_PATH = Path(__file__).parent / "fixtures" / "listing-page.html"
PAGE_ONE = "https://books.toscrape.com/catalogue/page-1.html"


class ListingParserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = FIXTURE_PATH.read_text(encoding="utf-8")
        cls.scraped_at = "2026-11-26T12:00:00+00:00"
        cls.books, cls.next_page = parse_listing_page(cls.html, PAGE_ONE, cls.scraped_at)

    def test_extracts_book_details_and_decodes_entities(self):
        first = self.books[0]
        self.assertEqual(first.book_id, "1000")
        self.assertEqual(first.title, "A Light & in the Attic")
        self.assertEqual(first.price, "51.77")
        self.assertEqual(first.currency, "GBP")
        self.assertEqual(first.rating_stars, 3)
        self.assertTrue(first.in_stock)
        self.assertEqual(first.availability_text, "In stock")
        self.assertEqual(first.scraped_at_utc, self.scraped_at)

    def test_resolves_product_and_image_links(self):
        first = self.books[0]
        self.assertEqual(
            first.product_url,
            "https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html",
        )
        self.assertEqual(first.image_url, "https://books.toscrape.com/media/light.jpg")

    def test_reads_out_of_stock_state_and_next_page(self):
        second = self.books[1]
        self.assertEqual(second.book_id, "999")
        self.assertEqual(second.rating_stars, 5)
        self.assertFalse(second.in_stock)
        self.assertEqual(second.availability_text, "Out of stock")
        self.assertEqual(self.next_page, "https://books.toscrape.com/catalogue/page-2.html")

    def test_rejects_pages_without_product_cards(self):
        with self.assertRaisesRegex(ValueError, "No book cards were found"):
            parse_listing_page("<html><body>No listings</body></html>", PAGE_ONE)

    def test_crawls_multiple_pages_without_duplicate_books(self):
        page_two_html = self.html.replace("second-book_999", "different-book_998").replace("The Second Book", "Different Book")
        pages = {PAGE_ONE: self.html, self.next_page: page_two_html}

        def fake_fetch(url, _timeout):
            return pages[url]

        books, pages_scraped = scrape_catalogue(
            max_pages=2,
            delay_seconds=0,
            fetcher=fake_fetch,
        )

        self.assertEqual(pages_scraped, 2)
        self.assertEqual(len(books), 3)
        self.assertEqual(len({book.book_id for book in books}), 3)


if __name__ == "__main__":
    unittest.main()
