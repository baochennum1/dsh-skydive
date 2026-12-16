"""Read the saved ODF content, never the agent's description of its work."""
import json
import sys
from xml.etree import ElementTree as ET
from zipfile import ZipFile

with ZipFile(sys.argv[1]) as document:
    root = ET.fromstring(document.read("content.xml"))

ns = {k: "urn:oasis:names:tc:opendocument:xmlns:" + k + ":1.0"
      for k in ("office", "table", "text", "drawing")}
table = "{" + ns["table"] + "}"
office = "{" + ns["office"] + "}"


def paragraphs(element):
    return ["".join(p.itertext()) for p in element.findall(".//text:p", ns)]


def cell_name(column, row):
    name = ""
    while column:
        column, digit = divmod(column - 1, 26)
        name = chr(65 + digit) + name
    return name + str(row)


slides = root.find(".//office:presentation", ns)
if slides is not None:
    pages = [paragraphs(page) for page in slides.findall("drawing:page", ns)]
    print(json.dumps({"pages": pages}))
else:
    cells = {}
    sheets = root.findall(".//office:spreadsheet/table:table", ns)
    y = 1
    for row in sheets[0].iter(table + "table-row"):
        x = 1
        height = int(row.get(table + "number-rows-repeated", 1))
        for cell in row:
            if cell.tag not in (table + "table-cell", table + "covered-table-cell"):
                continue
            width = int(cell.get(table + "number-columns-repeated", 1))
            text = "\n".join(paragraphs(cell))
            number = cell.get(office + "value")
            formula = cell.get(table + "formula")
            if text or formula or cell.get(office + "value-type"):
                if width * height > 100 or len(cells) > 250:
                    raise ValueError("Unexpectedly large populated range")
                for dx in range(width):
                    for dy in range(height):
                        cells[cell_name(x + dx, y + dy)] = {
                            "number": float(number) if number is not None else None,
                            "text": text, "formula": formula,
                        }
            x += width
        y += height
    print(json.dumps({"sheets": [s.get(table + "name") for s in sheets], "cells": cells}))
