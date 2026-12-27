"""Pull Egypt's macro indicators from the World Bank and write data.json.

The dashboard is a static page, so the numbers are fetched here once and committed
rather than pulled from the browser: no CORS surprises, no API key in the page, and
the site still works if the World Bank is slow. The scheduled workflow re-runs this
script and commits the result.
"""

from __future__ import annotations

import json
import sys
import urllib.request
from pathlib import Path

API = "https://api.worldbank.org/v2/country/EGY/indicator/{code}?format=json&per_page=200"
USER_AGENT = "egypt-indicators/1.0"

INDICATORS = [
    {"code": "NY.GDP.MKTP.CD", "label": "GDP", "unit": "current US$", "format": "usd"},
    {"code": "NY.GDP.PCAP.CD", "label": "GDP per person", "unit": "current US$", "format": "usd"},
    {"code": "SP.POP.TOTL", "label": "Population", "unit": "people", "format": "count"},
    {"code": "FP.CPI.TOTL.ZG", "label": "Inflation", "unit": "annual %", "format": "percent"},
    {"code": "SL.UEM.TOTL.ZS", "label": "Unemployment", "unit": "% of labour force", "format": "percent"},
    {"code": "BX.KLT.DINV.WD.GD.ZS", "label": "Foreign direct investment", "unit": "% of GDP", "format": "percent"},
]


def fetch(code: str) -> list[dict]:
    request = urllib.request.Request(API.format(code=code), headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=30) as response:
        payload = json.loads(response.read().decode("utf-8"))
    if not isinstance(payload, list) or len(payload) < 2 or payload[1] is None:
        raise RuntimeError(f"no series returned for {code}")
    series = []
    for row in payload[1]:
        if row.get("value") is None:
            continue
        series.append({"year": int(row["date"]), "value": round(float(row["value"]), 2)})
    series.sort(key=lambda point: point["year"])
    return series


def main() -> int:
    series = []
    for indicator in INDICATORS:
        try:
            points = fetch(indicator["code"])
        except Exception as error:
            print(f"error: {indicator['code']}: {error}", file=sys.stderr)
            return 1
        if not points:
            print(f"error: {indicator['code']} came back empty", file=sys.stderr)
            return 1
        series.append({**indicator, "points": points})
        print(f"{indicator['label']}: {len(points)} years, latest {points[-1]['year']}")

    payload = {
        "country": "Egypt",
        "source": "World Bank Open Data",
        "source_url": "https://data.worldbank.org/country/egypt-arab-republic",
        "generated": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).strftime("%Y-%m-%d"),
        "series": series,
    }
    Path("data.json").write_text(json.dumps(payload, indent=1), encoding="utf-8")
    print("wrote data.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
