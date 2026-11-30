import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, Mock, patch

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from openlibrary import USER_AGENT, _read_json, find_exact_title_match


class OpenLibraryMatchTests(unittest.TestCase):
    def test_matches_titles_without_punctuation_or_case_differences(self):
        match = find_exact_title_match(
            "A Light & in the Attic",
            [
                {"title": "A Light in the Attic", "author_name": ["Shel Silverstein"]},
                {"title": "A Light in the Attic: Another Edition", "author_name": ["Other"]},
            ],
        )

        self.assertEqual(match["author_name"], ["Shel Silverstein"])

    def test_does_not_guess_author_for_a_similar_but_different_title(self):
        match = find_exact_title_match(
            "The Natural History of Us (The Fine Art of Pretending #2)",
            [{"title": "The Natural History of Us", "author_name": ["Unknown"]}],
        )

        self.assertIsNone(match)

    @patch("openlibrary.httpx.Client")
    def test_read_json_uses_httpx_and_decodes_response(self, client_factory):
        response = Mock()
        response.json.return_value = {"docs": []}
        client = client_factory.return_value.__enter__.return_value
        client.get.return_value = response

        payload = _read_json("https://openlibrary.org/search.json")

        self.assertEqual(payload, {"docs": []})
        client_factory.assert_called_once()
        self.assertEqual(client_factory.call_args.kwargs["timeout"], 15)
        client.get.assert_called_once_with(
            "https://openlibrary.org/search.json",
            headers={"Accept": "application/json", "User-Agent": USER_AGENT},
        )

    @patch("openlibrary.httpx.Client")
    def test_read_json_retries_a_transient_timeout(self, client_factory):
        url = "https://openlibrary.org/search.json"
        response = Mock()
        response.json.return_value = {"docs": []}
        failed_client = MagicMock()
        failed_client.__enter__.return_value = failed_client
        failed_client.get.side_effect = httpx.ConnectTimeout(
            "temporary timeout",
            request=httpx.Request("GET", url),
        )
        successful_client = MagicMock()
        successful_client.__enter__.return_value = successful_client
        successful_client.get.return_value = response
        client_factory.side_effect = [failed_client, successful_client]

        payload = _read_json(url)

        self.assertEqual(payload, {"docs": []})
        self.assertEqual(client_factory.call_count, 2)


if __name__ == "__main__":
    unittest.main()
