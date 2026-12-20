# Travel Expense Tracker

Offline-first, installable Android PWA built around a two-ledger model:

- **Wallet ledger**: tracks actual money movements (exchanges, Revolut conversions & convert-backs, payments you made, balance checks, settlements).
- **Expense ledger**: tracks your unit's share in the currency spent, categorized for future trip planning.
- **Group balance**: tracks net *I am owed* / *I owe* alongside Splitwise, cleared by SGD/MYR settlements.

## Development

```bash
npm install
npm run dev
```

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Deploy to GitHub Pages

1. Create a new repository named `travel-expense-tracker` on GitHub.
2. Push `main`:
   ```bash
   git remote add origin https://github.com/<your-username>/travel-expense-tracker.git
   git push -u origin main
   ```
3. In your GitHub repo, go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
4. After the workflow completes, open `https://<your-username>.github.io/travel-expense-tracker/` in Chrome on Android and tap **Install app**.
