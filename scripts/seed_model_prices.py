"""Add Gemini (and OpenAI) model prices to a running Hub, for cost tracking.

python scripts/seed_model_prices.py                 # add prices that are missing
python scripts/seed_model_prices.py --overwrite     # also replace existing ones
python scripts/seed_model_prices.py --only gemini   # just the Gemini models

Prices are US dollars per million tokens, standard paid tier, text, as listed
in late November 2026. Providers change them often (and Gemini Pro models cost
more above 200k tokens of context, which the Hub does not model), so check
https://ai.google.dev/gemini-api/docs/pricing and edit the list or the Costs
page when they change. Changing a price never reprices past calls.
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request

GEMINI_PRICES: list[tuple[str, float, float]] = [
    # model, input $/1M, output $/1M
    ("gemini-4-argon", 4.00, 20.00),  # $2 / $10 until 2026-12-01
    ("gemini-3.8-flash", 0.75, 3.75),
    ("gemini-3.6-flash", 0.75, 3.75),
    ("gemini-3.5-flash-lite", 0.30, 2.50),
    ("gemini-3.1-pro-preview", 2.00, 12.00),  # up to 200k tokens of context
    ("gemini-3.1-flash-lite", 0.25, 1.50),
    ("gemini-3-flash-preview", 0.50, 3.00),
    ("gemini-2.5-pro", 1.25, 10.00),  # up to 200k tokens of context
    ("gemini-2.5-flash", 0.30, 2.50),
    ("gemini-2.5-flash-lite", 0.10, 0.40),
]

OPENAI_PRICES: list[tuple[str, float, float]] = [
    ("gpt-4.1*", 2.00, 8.00),
    ("gpt-4.1-mini*", 0.40, 1.60),
    ("gpt-4.1-nano*", 0.10, 0.40),
]


def call(method: str, url: str, body: dict | None = None) -> tuple[int, dict]:
    request = urllib.request.Request(
        url,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Content-Type": "application/json", "X-Actor": "seed-script"},
        method=method,
    )
    try:
        with urllib.request.urlopen(request) as response:
            return response.status, json.loads(response.read() or b"{}")
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read() or b"{}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default="http://localhost:8000")
    parser.add_argument("--only", choices=["gemini", "openai"], default=None)
    parser.add_argument("--overwrite", action="store_true", help="Replace prices already set")
    args = parser.parse_args()
    api = f"{args.base_url.rstrip('/')}/api/v1/model-prices"

    prices = {"gemini": GEMINI_PRICES, "openai": OPENAI_PRICES}
    wanted = prices[args.only] if args.only else GEMINI_PRICES + OPENAI_PRICES

    code, body = call("GET", api)
    if code != 200:
        sys.exit(f"Could not list prices ({code}): {body}. Is the API running at {args.base_url}?")
    existing = {item["model"] for item in body.get("items", [])}

    for model, input_price, output_price in wanted:
        if model in existing and not args.overwrite:
            print(f"{model}: already priced, left as is")
            continue
        code, body = call(
            "PUT",
            api,
            {"model": model, "input_per_mtok": input_price, "output_per_mtok": output_price},
        )
        state = "set" if code in (200, 201) else f"error {code}: {body}"
        print(f"{model}: {state} (${input_price} in / ${output_price} out per 1M tokens)")


if __name__ == "__main__":
    main()
