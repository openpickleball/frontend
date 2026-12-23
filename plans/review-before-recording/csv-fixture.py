"""Writes CSV texts with the match rows the backend's reader finds in them.

It reads each text as `apps/matches/csv_format.py` in the backend does: `utf-8-sig`, then
Python's `csv.reader` with `strict=True`, numbering every record from 1. The app's
`matchRecords` must find the same rows (`app/src/lib/domain/csv-rows-fixture.test.ts`).

    python3 csv-fixture.py ../../app/src/lib/domain/csv-rows-fixture.json 400
"""

import csv
import io
import json
import random
import sys
from pathlib import Path

type Row = list[int | list[str]]
type Case = dict[str, str | list[Row]]

SPACES = " \t\x0b\x0c\x1c\x1f\x85\xa0\u1680\u2003\u2028\u2029\u202f\u205f\u3000"
PIECES = [
    '"', '""', ",", ",,", "\n", "\r", "\r\n", "\n\n", "\ufeff", "a", "b", "é", "😀",
    '"a"', '"x\ny"', '"x\r\ny"', '"x\ry"', '"a,b"', '"say ""hi"""', *SPACES,
]  # fmt: skip

NAMED = {
    "a quoted line break before the rows": '"match\nType",date\na,b\nc,d',
    "a quoted line break inside a row": 'h,i\n"a\nb",c\nd,e',
    "a quoted CRLF and a quoted CR inside rows": 'h,i\r\n"a\r\nb",c\r\n"d\re",f',
    "blank lines before the header": "\n\r\n,,\nh,i\na,b",
    "blank lines and blank cells between rows": "h,i\n\na,b\n , ,\n\t\nc,d\n\n",
    "a byte order mark": "\ufeffh,i\na,b",
    "two byte order marks": "\ufeff\ufeffh,i\na,b",
    "two byte order marks on a blank line": "\ufeff\ufeff\nh,i\na,b",
    "a byte order mark before a quote": '\ufeff"h",i\na,b',
    "CR line endings": "h,i\ra,b\rc,d",
    "LF line endings": "h,i\na,b\nc,d\n",
    "CRLF line endings": "h,i\r\na,b\r\nc,d\r\n",
    "mixed line endings": "h,i\ra,b\r\nc,d\ne,f\n\rg,h",
    "short and long rows": "h,i,j\na\nb,c\nd,e,f,g\n,x",
    "cells padded with Unicode spaces": f"h,i\n{SPACES}a{SPACES},b\n",
    "a row of Unicode spaces only": "h,i\n\u3000,\xa0\u2003\na,b",
    "a byte order mark in a cell is no space": "h,i\n\ufeffa,b\n\ufeff,\nc,d",
    "a zero width space is no space": "h,i\n\u200b,\na,b",
    "line separators inside cells": "h,i\na\u2028b,c\x85d\ne\x0bf,g\x0ch",
    "a quoted empty cell at the end": 'h,i\na,b\n""',
    "a quote inside a cell": 'h,i\na"b"",c\nd,e',
    "a header only": "h,i\n",
    "nothing": "",
}


def match_rows(text: str) -> list[Row] | None:
    """The rows as `[row, sequence, stripped cells]`, or None for a file that is malformed."""
    decoded = text.encode().decode("utf-8-sig")
    reader = csv.reader(io.StringIO(decoded, newline=""), strict=True)
    try:
        records = [(row, record) for row, record in enumerate(reader, start=1)]
    except csv.Error:
        return None
    filled = [item for item in records if any(cell.strip() for cell in item[1])]
    return [
        [row, sequence, [cell.strip() for cell in record]]
        for sequence, (row, record) in enumerate(filled[1:], start=1)
    ]


def cases(count: int) -> list[Case]:
    found: list[Case] = []
    for name, text in NAMED.items():
        rows = match_rows(text)
        if rows is None:
            raise ValueError(f"{name} is malformed")
        found.append({"name": name, "text": text, "rows": rows})
    source = random.Random(838)
    while len(found) < len(NAMED) + count:
        text = "".join(source.choices(PIECES, k=source.randint(3, 16)))
        if source.random() < 0.3:
            text = "\ufeff" + text
        rows = match_rows(text)
        if rows:
            name = f"random {len(found) - len(NAMED) + 1}"
            found.append({"name": name, "text": text, "rows": rows})
    return found


if __name__ == "__main__":
    lines = ",\n".join(f"\t{json.dumps(case)}" for case in cases(int(sys.argv[2])))
    Path(sys.argv[1]).write_text(f"[\n{lines}\n]\n")
