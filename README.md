# Live-uitility-across-UK-and-Europe

# Europe Energy Now

Live UK and Europe electricity and gas dashboard. Node 22, no dependencies.

```bash
npm start   # http://localhost:3000
npm test
```

| Data | Source | Refresh | Key |
|---|---|---|---|
| Great Britain electricity | Elexon BMRS | 5 min | none |
| Europe electricity | Energy-Charts (Fraunhofer ISE) | one country every 35 s, about 16 min a round | none |
| Gas flows | ENTSOG | hourly, published about 2 days late | none |
| Gas storage | GIE AGSI+ | hourly | free key from agsi.gie.eu, set `AGSI_API_KEY` |

## Limits
- Data is kept in memory, so a restart starts collecting again.
- GB generation is transmission-connected only; Northern Ireland is not covered.
- Gas figures are estimates. Shared pipelines are reported by several operators and matched by near-equal values; many countries report only part of their flows.
- Check each source's terms of use before publishing the site.
- Not yet verified against live responses: Energy-Charts (returning 503 when built, 25 Dec 2026) and AGSI+ (no key).
