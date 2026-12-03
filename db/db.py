import os
from contextlib import contextmanager

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

_pool: ConnectionPool | None = None


def init_pool():
    global _pool
    dsn = os.environ["DATABASE_URL"]
    _pool = ConnectionPool(dsn, min_size=2, max_size=10, open=True)


def close_pool():
    if _pool:
        _pool.close()


@contextmanager
def get_conn():
    with _pool.connection() as conn:
        conn.row_factory = dict_row
        yield conn


def query(sql, params=None):
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params)
            return cur.fetchall()


def query_one(sql, params=None):
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params)
            return cur.fetchone()


def execute(sql, params=None):
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params)
            conn.commit()
