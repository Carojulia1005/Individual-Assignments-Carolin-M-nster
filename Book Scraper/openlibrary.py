"""Optional title-matched author enrichment from the Open Library API."""

from __future__ import annotations

import json
import re
import time
import unicodedata
from typing import Any
from urllib.parse import quote, urlencode

import httpx


OPEN_LIBRARY_API = "https://openlibrary.org"
USER_AGENT = "ShelfScopeBookScraper/1.0 (educational project)"


class OpenLibraryError(RuntimeError):
    """Raised when Open Library cannot provide enrichment data."""


def normalize_title(title: str) -> str:
    ascii_title = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode()
    return " ".join(re.sub(r"[^a-z0-9]+", " ", ascii_title.casefold()).split())


def find_exact_title_match(title: str, documents: list[dict[str, Any]]) -> dict[str, Any] | None:
    normalized_title = normalize_title(title)
    if not normalized_title:
        return None
    return next(
        (
            document
            for document in documents
            if isinstance(document.get("title"), str)
            and normalize_title(document["title"]) == normalized_title
        ),
        None,
    )


def _read_json(url: str) -> dict[str, Any]:
    for attempt in range(2):
        try:
            # An explicit IPv4 bind avoids intermittent TLS-handshake timeouts here.
            with httpx.Client(
                transport=httpx.HTTPTransport(local_address="0.0.0.0"),
                timeout=15,
            ) as client:
                response = client.get(
                    url,
                    headers={
                        "Accept": "application/json",
                        "User-Agent": USER_AGENT,
                    },
                )
                response.raise_for_status()
                payload = response.json()
            break
        except httpx.TimeoutException as error:
            if attempt == 1:
                raise OpenLibraryError(f"Open Library request failed: {error}") from error
            time.sleep(0.25)
        except (httpx.HTTPError, json.JSONDecodeError) as error:
            raise OpenLibraryError(f"Open Library request failed: {error}") from error

    if not isinstance(payload, dict):
        raise OpenLibraryError("Open Library returned an unexpected response.")
    return payload


def search_book_by_exact_title(title: str) -> dict[str, Any] | None:
    query = urlencode(
        {
            "title": title,
            "fields": "title,author_name,author_key,first_publish_year,edition_count,key,subject",
            "limit": 10,
        }
    )
    result = _read_json(f"{OPEN_LIBRARY_API}/search.json?{query}")
    documents = result.get("docs")
    if not isinstance(documents, list):
        raise OpenLibraryError("Open Library's search response did not contain a result list.")
    return find_exact_title_match(title, documents)


def get_author_profile(author_key: str) -> dict[str, Any]:
    if not re.fullmatch(r"OL\d+A", author_key):
        raise ValueError("Invalid Open Library author key.")

    profile = _read_json(f"{OPEN_LIBRARY_API}/authors/{quote(author_key)}.json")
    photos = profile.get("photos")
    photo_id = next(
        (
            photo
            for photo in photos
            if isinstance(photo, int) and photo > 0
        ),
        None,
    ) if isinstance(photos, list) else None
    return {
        "name": profile.get("name"),
        "birth_date": profile.get("birth_date"),
        "death_date": profile.get("death_date"),
        "photo_url": (
            f"https://covers.openlibrary.org/a/id/{photo_id}-M.jpg?default=false"
            if photo_id
            else None
        ),
        "profile_url": f"{OPEN_LIBRARY_API}/authors/{author_key}",
    }
