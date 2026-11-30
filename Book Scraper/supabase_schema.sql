create table if not exists public.books (
    book_id text primary key,
    title text not null,
    product_url text not null unique,
    image_url text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.scrape_runs (
    id uuid primary key default gen_random_uuid(),
    source_url text not null,
    status text not null default 'running'
        check (status in ('running', 'completed', 'failed')),
    started_at timestamptz not null default now(),
    finished_at timestamptz,
    pages_scraped integer not null default 0
        check (pages_scraped >= 0),
    books_scraped integer not null default 0
        check (books_scraped >= 0),
    error_message text,
    constraint scrape_runs_finished_after_start
        check (finished_at is null or finished_at >= started_at)
);

create table if not exists public.book_observations (
    id bigint generated always as identity primary key,
    scrape_run_id uuid not null
        references public.scrape_runs (id),
    book_id text not null
        references public.books (book_id),
    price numeric(10, 2) not null check (price >= 0),
    currency text not null check (currency ~ '^[A-Z]{3}$'),
    rating_stars smallint
        check (rating_stars between 1 and 5),
    in_stock boolean not null,
    availability_text text not null,
    source_page_url text not null,
    scraped_at timestamptz not null,
    constraint book_observations_one_per_run
        unique (scrape_run_id, book_id)
);

create index if not exists book_observations_book_scraped_at_idx
    on public.book_observations (book_id, scraped_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.updated_at = pg_catalog.now();
    return new;
end;
$$;

drop trigger if exists books_set_updated_at on public.books;
create trigger books_set_updated_at
    before update on public.books
    for each row
    execute function public.set_updated_at();

alter table public.books enable row level security;
alter table public.scrape_runs enable row level security;
alter table public.book_observations enable row level security;

grant usage on schema public to service_role;
grant select, insert, update on table public.books to service_role;
grant select, insert, update on table public.scrape_runs to service_role;
grant select, insert on table public.book_observations to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on function public.set_updated_at() to service_role;

select has_table_privilege(
    'service_role',
    'public.scrape_runs',
    'select'
) as service_role_can_select_scrape_runs;
