# Taskaxon COD Audit

**Live demo:** https://meraj97.github.io/taskaxon-cod-audit/

A browser tool that checks courier cash-on-delivery statements against a seller's order sheet. Built for online sellers in Bangladesh; the interface is in Bangla.

![Screenshot with sample data](docs/screenshot.png)

## The problem

A courier collects cash from buyers, deducts its charges and pays the seller in batches. Matching those batches to orders by hand is slow, and returns make the real profit hard to see.

## What it does

- Matches parcels by consignment ID, across one or several statement files
- Flags delivered parcels missing from the statements, short amounts and charges above your rate
- Lists parcels whose outcome is still unknown
- Estimates return rate and profit after charges, product cost, packaging and ad spend
- Guesses the columns and lets you correct them
- Runs entirely in the browser: your files are not uploaded anywhere

## Use it

Open `index.html`, or the GitHub Pages link if you have enabled it. Press **নমুনা ডেটা দিয়ে দেখুন** to try it with made-up data.

| File | Needs | Optional |
| --- | --- | --- |
| Order sheet (optional) | parcel ID, COD amount | product cost, status, advance already paid |
| Courier statement or parcel export | parcel ID, status, amount collected (or COD) | delivery charge, COD fee, return charge |

## Run the tests

```
node tests/test.js
```

## How it is built

Plain HTML, CSS and JavaScript with no build step. `core.js` holds the parsing and audit rules; `index.html` holds the interface.

## Limits

- Reads `.xlsx` (first sheet only), CSV and tab-separated text; not the old `.xls`
- Without an order sheet it cannot detect short amounts or parcels the courier left out
- A COD charge listed per parcel in a courier export can differ slightly from what the payment statement actually deducts
- Courier export formats differ. It has been checked against a single two-parcel Steadfast statement; other data in this repository is made up
- If a statement has no COD fee column, the fee is estimated, and can differ by a few taka from the courier's rounding
- If a parcel appears on several lines, only one is counted (a delivered or returned line over a pending one) and it is flagged for you to check
- Several statement files can be joined only if they carry the same kinds of columns
- Only clear status words count as delivered; an unfamiliar status is listed as not yet confirmed
- Charge columns it does not recognise are named in a warning, not counted
- Profit is an estimate and assumes returned goods go back into stock. It does not check what reached your bank or bKash account
