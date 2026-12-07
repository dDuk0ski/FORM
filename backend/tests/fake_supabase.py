"""An in-memory stand-in for the supabase-py query builder: just the calls the routers use."""

from __future__ import annotations

from types import SimpleNamespace


class Query:
    def __init__(self, db: "FakeSupabase", table: str):
        self.db = db
        self.table_name = table
        self.filters = []
        self.order_by = None
        self.limit_n = None
        self.nested = None
        self.columns = None
        self.negate = False
        self.write = None

    @property
    def not_(self):
        self.negate = True
        return self

    def insert(self, rows):
        self.write = ("insert", rows if isinstance(rows, list) else [rows])
        return self

    def upsert(self, rows, on_conflict=None):
        self.write = ("upsert", rows if isinstance(rows, list) else [rows])
        return self

    def select(self, columns: str):
        # Only the one embed the routers use: recipe_ingredients -> foods(name).
        if "foods(name)" in columns:
            self.nested = "foods"
            columns = columns.replace("foods(name)", "")
        names = [name.strip() for name in columns.split(",") if name.strip()]
        self.columns = None if names == ["*"] else names
        return self

    def _add(self, test):
        negate, self.negate = self.negate, False
        self.filters.append((lambda row: not test(row)) if negate else test)
        return self

    def or_(self, expression):
        # PostgREST "a.is.null,b.eq.x": a row passes when any part matches.
        def part(text):
            column, op, value = text.split(".", 2)
            if op == "is" and value == "null":
                return lambda row: row.get(column) is None
            if op == "eq":
                return lambda row: str(row.get(column)) == value
            raise NotImplementedError(text)

        parts = [part(p) for p in expression.split(",")]
        return self._add(lambda row: any(test(row) for test in parts))

    def eq(self, column, value):
        return self._add(lambda row: row.get(column) == value)

    def gt(self, column, value):
        return self._add(lambda row: row.get(column) is not None and row[column] > value)

    def gte(self, column, value):
        return self._add(lambda row: row.get(column) is not None and row[column] >= value)

    def lt(self, column, value):
        return self._add(lambda row: row.get(column) is not None and row[column] < value)

    def lte(self, column, value):
        return self._add(lambda row: row.get(column) is not None and row[column] <= value)

    def in_(self, column, values):
        values = set(values)
        return self._add(lambda row: row.get(column) in values)

    def is_(self, column, value):
        assert value == "null"
        return self._add(lambda row: row.get(column) is None)

    def order(self, column, desc=False):
        self.order_by = (column, desc)
        return self

    def limit(self, n):
        self.limit_n = n
        return self

    def execute(self):
        self.db.calls.append(self.table_name)
        if self.table_name in self.db.fail_tables:
            raise RuntimeError(f"{self.table_name} is down")
        if self.write:
            _, rows = self.write
            table = self.db.tables.setdefault(self.table_name, [])
            saved = [{"id": f"{self.table_name}-{len(table) + i + 1}"} | dict(row) for i, row in enumerate(rows)]
            table.extend(saved)
            return SimpleNamespace(data=saved)
        rows = [dict(row) for row in self.db.tables.get(self.table_name, [])]
        rows = [row for row in rows if all(test(row) for test in self.filters)]
        if self.order_by:
            column, desc = self.order_by
            rows.sort(key=lambda row: row[column], reverse=desc)
        if self.columns is not None:
            rows = [{key: row.get(key) for key in self.columns} | ({"foods": None} if self.nested else {}) for row in rows]
        if self.limit_n is not None:
            rows = rows[: self.limit_n]
        if self.nested == "foods":
            names = {food["id"]: food["name"] for food in self.db.tables.get("foods", [])}
            for row in rows:
                row["foods"] = {"name": names.get(row["food_id"])}
        return SimpleNamespace(data=rows)


class FakeSupabase:
    def __init__(self, tables: dict[str, list[dict]], fail_tables=()):
        self.tables = tables
        self.fail_tables = set(fail_tables)
        self.calls: list[str] = []
        self.token = None
        self.postgrest = SimpleNamespace(auth=self._auth)

    def _auth(self, token):
        self.token = token

    def table(self, name):
        return Query(self, name)
