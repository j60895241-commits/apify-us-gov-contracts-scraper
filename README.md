# US Federal Contracts (SAM.gov) & Grants.gov Live Scraper (MCP Ready)

Extract real-time **US Federal Contract Solicitations (SAM.gov)** and **Federal Grants (Grants.gov)** in clean structured JSON — built for **GovCon contractors, B2B sales teams, and AI bidding agents (MCP)**.

## Extracted Fields
- `source` (`SAM.gov` or `Grants.gov`)
- `solicitationNumber`, `title`, `opportunityType`
- `agency`, `subAgency`, `setAside`, `naicsCode`
- `publishDate`, `responseDeadline`, `isActive`
- `summary` & direct `opportunityUrl`

## Pay-Per-Event & MCP Ready
- Zero browser overhead (direct official JSON APIs) → ultra-low compute cost, maximum 80% creator payout.
- Emits `opportunity-extracted` Pay-Per-Event billing (`Actor.charge`). Recommended pricing on Apify Store: **$0.01 per opportunity ($10 / 1,000 leads)**.

## 1-Minute Publish to Apify Store
1. Open Apify Console → **Actors** → **Create new** → **Link Git repository**.
2. Paste: `https://github.com/j60895241-commits/apify-us-gov-contracts-scraper`.
3. Click **Build**, then enable **Pay-Per-Event** (`opportunity-extracted`) under **Publication → Monetization**.
