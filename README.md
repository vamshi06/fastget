# Fastget

Rapid order fulfillment system. Built with Next.js, designed for speed.

## Getting Started

```bash
# Install dependencies
npm install

# Run development server
npm run dev

# Open http://localhost:3000
```

## Tech Stack

- **Framework:** Next.js 14 (App Router)
- **Language:** TypeScript
- **Styling:** Tailwind CSS
- **Database:** Neon Postgres

## Development

This project uses gstack AI workflow skills. Available commands:

- `/office-hours` - Product planning and ideation
- `/plan-ceo-review` - Strategic review
- `/plan-eng-review` - Architecture review
- `/ship` - Create PRs and deploy
- `/qa` - Test the application

## Architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for system design.

```bash 
npx next dev -H 0.0.0.0          


cd mobile
npx expo start --lan --clear
```

The phone and laptop must be on the same Wi-Fi network. If Expo Go shows
`Failed to download remote update`, update Expo Go from the Play Store/App
Store and restart it completely, then scan the QR code again.