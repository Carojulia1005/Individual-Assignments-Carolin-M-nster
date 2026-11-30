"""Streamlit dashboard for scraping and exploring the Books to Scrape catalogue."""

from __future__ import annotations

from datetime import datetime, timezone

import streamlit as st

from database import (
    ScrapeRunError,
    SupabaseConfigurationError,
    SupabaseRequestError,
    fetch_latest_completed_run,
    fetch_price_history,
    fetch_recent_runs,
    fetch_run_catalogue,
    get_supabase_client,
    run_scrape_and_store,
)
from openlibrary import (
    OpenLibraryError,
    get_author_profile,
    search_book_by_exact_title,
)
from scraper import MAX_CATALOGUE_PAGES


def parse_timestamp(value: str) -> datetime:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def format_timestamp(value: str) -> str:
    return parse_timestamp(value).strftime("%d %b %Y, %H:%M UTC")


def rating_price_chart(books: list[dict]) -> str:
    prices_by_rating: dict[int, list[float]] = {}
    for book in books:
        rating = book.get("rating_stars")
        if rating is not None:
            prices_by_rating.setdefault(int(rating), []).append(float(book["price"]))

    averages = {
        rating: sum(prices) / len(prices)
        for rating, prices in sorted(prices_by_rating.items())
    }
    if not averages:
        return "<p>No rating data is available for this snapshot.</p>"

    max_price = max(averages.values()) or 1
    bars = []
    for index, (rating, price) in enumerate(averages.items()):
        y = 44 + index * 36
        width = 350 * price / max_price
        bars.append(
            f'<text x="12" y="{y + 16}" fill="#475569">{rating} stars</text>'
            f'<rect x="95" y="{y}" width="{width:.1f}" height="22" rx="8" fill="#5573c7"/>'
            f'<text x="{105 + width:.1f}" y="{y + 16}" fill="#334155">{price:.2f}</text>'
        )
    height = 52 + len(bars) * 36
    return (
        '<div style="background:white;border:1px solid #e4e9f2;border-radius:14px;padding:12px">'
        f'<svg viewBox="0 0 520 {height}" role="img" aria-label="Average price by rating">'
        f'{"".join(bars)}</svg></div>'
    )


def price_history_chart(history: list[dict], currency: str) -> str:
    prices = [float(item["price"]) for item in history]
    low, high = min(prices), max(prices)
    spread = high - low or 1
    left, right, top, bottom = 64, 680, 30, 218
    if len(prices) == 1:
        x_values = [(left + right) / 2]
    else:
        x_values = [
            left + index * (right - left) / (len(prices) - 1)
            for index in range(len(prices))
        ]
    points = [
        (
            x,
            bottom - (price - low) * (bottom - top) / spread,
            price,
        )
        for x, price in zip(x_values, prices)
    ]
    polyline = " ".join(f"{x:.1f},{y:.1f}" for x, y, _ in points)
    circles = "".join(
        f'<circle cx="{x:.1f}" cy="{y:.1f}" r="4" fill="#5573c7"/>'
        for x, y, _ in points
    )
    grid = []
    for fraction in (0, 0.5, 1):
        y = bottom - fraction * (bottom - top)
        value = low + fraction * (high - low)
        grid.append(
            f'<line x1="{left}" y1="{y:.1f}" x2="{right}" y2="{y:.1f}" '
            'stroke="#e7ebf3" stroke-width="1"/>'
            f'<text x="4" y="{y + 4:.1f}" fill="#64748b">{value:.2f}</text>'
        )
    first_date = parse_timestamp(history[0]["scraped_at"]).strftime("%d %b %y")
    last_date = parse_timestamp(history[-1]["scraped_at"]).strftime("%d %b %y")
    return (
        '<div style="background:white;border:1px solid #e4e9f2;border-radius:14px;padding:12px">'
        '<svg viewBox="0 0 740 270" role="img" aria-label="Book price history">'
        f'{"".join(grid)}'
        f'<polyline points="{polyline}" fill="none" stroke="#5573c7" stroke-width="3" '
        f'stroke-linecap="round" stroke-linejoin="round"/>{circles}'
        f'<text x="{left}" y="250" fill="#64748b">{first_date}</text>'
        f'<text x="{right}" y="250" text-anchor="end" fill="#64748b">{last_date}</text>'
        f'<text x="710" y="24" text-anchor="end" fill="#64748b">{currency}</text>'
        "</svg></div>"
    )


st.set_page_config(
    page_title="ShelfScope | Book Scraper",
    page_icon="📚",
    layout="wide",
)

st.markdown(
    """
    <style>
    .stApp { background: #f5f7fb; }
    [data-testid="stSidebar"] { background: #eef2f8; }
    [data-testid="stMetric"] {
        background: #ffffff;
        border: 1px solid #e4e9f2;
        border-radius: 14px;
        padding: 16px 18px;
    }
    .shelf-kicker {
        color: #64748b;
        font-size: 0.82rem;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
    }
    </style>
    """,
    unsafe_allow_html=True,
)


@st.cache_resource
def load_client():
    return get_supabase_client()


@st.cache_data(ttl=86400, show_spinner=False)
def cached_book_lookup(title: str):
    return search_book_by_exact_title(title)


@st.cache_data(ttl=86400, show_spinner=False)
def cached_author_profile(author_key: str):
    return get_author_profile(author_key)


with st.sidebar:
    st.title("📚 ShelfScope")
    st.caption("A little window into the Books to Scrape catalogue.")
    st.divider()
    st.subheader("Scrape controls")
    max_pages = st.slider(
        "Maximum pages",
        min_value=1,
        max_value=MAX_CATALOGUE_PAGES,
        value=3,
        help="The sandbox currently has up to 50 catalogue pages.",
    )
    delay_seconds = st.slider(
        "Pause between pages (seconds)",
        min_value=0.0,
        max_value=2.0,
        value=0.5,
        step=0.5,
        help="A short pause is considerate when crawling multiple pages.",
    )
    start_scrape = st.button(
        "↻  Scrape and save",
        type="primary",
        use_container_width=True,
    )
    st.caption("The crawl runs on this Python server and writes snapshots to Supabase.")

st.markdown('<div class="shelf-kicker">Book Scraper · Live catalogue</div>', unsafe_allow_html=True)
st.title("Discover the catalogue")
st.write("Explore saved books, compare prices over time, and launch a new crawl.")

try:
    supabase = load_client()
except SupabaseConfigurationError as error:
    st.error(str(error))
    st.info("Fill in SUPABASE_URL and SUPABASE_SECRET_KEY in the project's ignored .env file.")
    st.stop()

if start_scrape:
    try:
        with st.spinner("Crawling the catalogue and saving the snapshot…"):
            result = run_scrape_and_store(
                supabase,
                max_pages=max_pages,
                delay_seconds=delay_seconds,
            )
        st.session_state["scrape_notice"] = (
            f"Saved {result.books_scraped} books from {result.pages_scraped} pages."
        )
        st.rerun()
    except (ScrapeRunError, SupabaseRequestError) as error:
        st.error(str(error))

if "scrape_notice" in st.session_state:
    st.success(st.session_state.pop("scrape_notice"))

try:
    latest_run = fetch_latest_completed_run(supabase)
    recent_runs = fetch_recent_runs(supabase)
    catalogue = fetch_run_catalogue(supabase, latest_run["id"]) if latest_run else []
except SupabaseRequestError as error:
    st.error(str(error))
    st.stop()

overview_tab, catalogue_tab, history_tab = st.tabs(
    ["Overview", "Catalogue", "Price history"]
)

if latest_run is None or not catalogue:
    with overview_tab:
        st.info("No completed crawl is saved yet. Start one from the sidebar to populate your catalogue.")
    with catalogue_tab:
        st.info("Your saved books will appear here after the first successful crawl.")
    with history_tab:
        st.info("Price history will appear after at least one successful crawl.")
else:
    prices = [float(book["price"]) for book in catalogue]
    currencies = {book["currency"] for book in catalogue}
    currency_label = next(iter(currencies)) if len(currencies) == 1 else "mixed currency"
    average_price = sum(prices) / len(prices)
    in_stock_count = sum(1 for book in catalogue if book["in_stock"])
    ratings = [
        int(book["rating_stars"])
        for book in catalogue
        if book["rating_stars"] is not None
    ]

    with overview_tab:
        st.caption(
            f"Latest successful crawl · {format_timestamp(latest_run['finished_at'])} "
            f"· {latest_run['pages_scraped']} page(s)"
        )
        metric_columns = st.columns(4)
        metric_columns[0].metric("Books in snapshot", f"{len(catalogue):,}")
        metric_columns[1].metric(
            "Currently in stock",
            f"{in_stock_count:,}",
            f"{in_stock_count / len(catalogue):.0%} of this snapshot",
        )
        metric_columns[2].metric("Average price", f"{average_price:.2f} {currency_label}")
        metric_columns[3].metric(
            "Highest rating",
            f"{max(ratings)} / 5" if ratings else "Not rated",
        )

        chart_column, run_column = st.columns([1.3, 1])
        with chart_column:
            st.subheader("Average price by rating")
            st.markdown(rating_price_chart(catalogue), unsafe_allow_html=True)
        with run_column:
            st.subheader("Recent scrape runs")
            for run in recent_runs[:8]:
                st.markdown(
                    f"**{format_timestamp(run['started_at'])}** · "
                    f"`{run['status']}` · {run['books_scraped']} books"
                )
                st.caption(
                    f"{run['pages_scraped']} page(s) · run {str(run['id'])[:8]}"
                )
                if run["status"] == "failed" and run["error_message"]:
                    st.caption(run["error_message"])
                st.divider()

    with catalogue_tab:
        st.subheader("Book spotlight")
        books_by_id = {book["book_id"]: book for book in catalogue}
        selected_book_id = st.session_state.get("selected_book_id")
        selected_book = books_by_id.get(selected_book_id)

        if selected_book:
            cover_column, details_column = st.columns([1, 3])
            with cover_column:
                st.image(selected_book["image_url"], width=180)
            with details_column:
                st.markdown(f"### {selected_book['title']}")
                rating = selected_book["rating_stars"]
                stars = "★" * rating + "☆" * (5 - rating) if rating else "Not rated"
                st.markdown(
                    f"{stars} &nbsp; · &nbsp; "
                    f"**{float(selected_book['price']):.2f} {selected_book['currency']}**"
                )
                availability = (
                    "✅ In stock"
                    if selected_book["in_stock"]
                    else "⏳ Currently out of stock"
                )
                st.write(availability)
                st.link_button("View book on source ↗", selected_book["product_url"])

            lookup_failed = False
            try:
                with st.spinner("Finding verified author and publication details…"):
                    book_metadata = cached_book_lookup(selected_book["title"])
            except OpenLibraryError as error:
                st.warning(f"Could not load author information: {error}")
                book_metadata = None
                lookup_failed = True

            if book_metadata:
                author_names = book_metadata.get("author_name") or []
                author_keys = book_metadata.get("author_key") or []
                author_profile = None
                if author_keys:
                    try:
                        author_profile = cached_author_profile(author_keys[0])
                    except (OpenLibraryError, ValueError) as error:
                        st.warning(f"Author profile details are unavailable: {error}")

                st.markdown("#### About the author")
                author_photo, author_details = st.columns([1, 4])
                author_name = (
                    (author_profile or {}).get("name")
                    or (author_names[0] if author_names else None)
                )
                with author_photo:
                    if author_profile and author_profile.get("photo_url"):
                        st.image(author_profile["photo_url"], width=100)
                    else:
                        st.markdown("✍️")
                with author_details:
                    if author_name:
                        st.markdown(f"**{author_name}**")
                    else:
                        st.caption("Author name not listed by Open Library.")
                    if author_profile:
                        dates = [
                            value
                            for value in (
                                author_profile.get("birth_date"),
                                author_profile.get("death_date"),
                            )
                            if value
                        ]
                        if dates:
                            st.caption(" · ".join(dates))
                        st.link_button(
                            "Author profile ↗",
                            author_profile["profile_url"],
                        )

                facts = []
                if book_metadata.get("first_publish_year"):
                    facts.append(f"First published {book_metadata['first_publish_year']}")
                if book_metadata.get("edition_count"):
                    facts.append(f"{book_metadata['edition_count']} recorded editions")
                if facts:
                    st.caption(" · ".join(facts))

                subjects = book_metadata.get("subject") or []
                if subjects:
                    st.caption("Topics · " + " · ".join(str(subject) for subject in subjects[:5]))
            elif book_metadata is None and not lookup_failed:
                st.info(
                    "No exact title match was found in Open Library, so no author is guessed."
                )
        else:
            st.info("Choose **Author & details** on a book card to open its spotlight.")

        st.divider()
        st.subheader("Browse this snapshot")
        search_column, rating_column, stock_column = st.columns([2, 1, 1])
        with search_column:
            search_term = st.text_input("Search titles", placeholder="Try a title…")
        with rating_column:
            selected_rating = st.selectbox("Rating", ["All", "1", "2", "3", "4", "5"])
        with stock_column:
            stock_filter = st.selectbox("Availability", ["All", "In stock", "Out of stock"])

        visible = []
        for book in catalogue:
            if search_term.casefold() not in book["title"].casefold():
                continue
            if selected_rating != "All" and book["rating_stars"] != int(selected_rating):
                continue
            if stock_filter != "All" and book["in_stock"] != (stock_filter == "In stock"):
                continue
            visible.append(book)

        st.caption(f"{len(visible):,} matching book(s)")
        page_size = 12
        page_count = max(1, (len(visible) + page_size - 1) // page_size)
        page_number = st.selectbox(
            "Page",
            range(1, page_count + 1),
            format_func=lambda page: f"{page} of {page_count}",
        )
        start = (page_number - 1) * page_size
        page_books = visible[start : start + page_size]
        for row_start in range(0, len(page_books), 3):
            card_columns = st.columns(3, gap="large")
            for column, book in zip(card_columns, page_books[row_start : row_start + 3]):
                with column:
                    with st.container(border=True):
                        st.image(book["image_url"], width=150)
                        st.markdown(f"#### {book['title']}")
                        rating = book["rating_stars"]
                        stars = "★" * rating + "☆" * (5 - rating) if rating else "Not rated"
                        st.caption(stars)
                        status = "✅ In stock" if book["in_stock"] else "⏳ Out of stock"
                        st.markdown(
                            f"**{float(book['price']):.2f} {book['currency']}**  \n{status}"
                        )
                        if st.button(
                            "Author & details",
                            key=f"details-{book['book_id']}",
                            use_container_width=True,
                        ):
                            st.session_state["selected_book_id"] = book["book_id"]
                            st.rerun()

    with history_tab:
        st.subheader("Track a book's price")
        choices = {
            f"{book['title']} · #{book['book_id']}": book["book_id"]
            for book in catalogue
        }
        selected_label = st.selectbox("Choose a book", list(choices))
        selected_book_id = choices[selected_label]
        selected_book = next(
            book for book in catalogue if book["book_id"] == selected_book_id
        )
        st.link_button("Open book page ↗", selected_book["product_url"])

        try:
            history = fetch_price_history(supabase, selected_book_id)
        except SupabaseRequestError as error:
            st.error(str(error))
        else:
            if history:
                history = sorted(
                    history,
                    key=lambda item: parse_timestamp(item["scraped_at"]),
                )
                history_prices = [float(item["price"]) for item in history]
                st.markdown(
                    price_history_chart(history, selected_book["currency"]),
                    unsafe_allow_html=True,
                )
                st.caption(
                    f"{len(history)} observation(s) · "
                    f"{min(history_prices):.2f}–{max(history_prices):.2f} "
                    f"{selected_book['currency']}"
                )
                for item in reversed(history[-10:]):
                    st.markdown(
                        f"**{float(item['price']):.2f} {item['currency']}** · "
                        f"{format_timestamp(item['scraped_at'])}"
                    )
            else:
                st.info("No observations are stored for this book yet.")
