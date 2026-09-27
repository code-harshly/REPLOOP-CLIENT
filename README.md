# Reploop - Fitness & Diet Tracker

Offline-first, data-dense workout and diet tracker for serious lifters.

## Running as an Expo Mobile App (iOS / Android / Web)

This repository is configured as a fully compatible **Expo** project.

### Prerequisites
- Node.js 18+
- Expo Go app on your physical mobile device or iOS Simulator / Android Emulator

### Commands
```bash
# Start the Expo development server
npm run expo:start
# or
npx expo start

# Run on Android
npm run expo:android

# Run on iOS (macOS only)
npm run expo:ios

# Run Expo web preview
npm run expo:web
```

### Splash screen testing notes

- The production splash is configured dark (`backgroundColor: #000000`,
  `userInterfaceStyle: "dark"`, `assets/splash.png` is a white logo on a
  pure-black canvas).
- **Expo Go caveat:** when opening the project in the Expo Go client, the
  first thing you see is Expo Go's own Metro bundle-download overlay
  ("Loading from …:8081"), which renders the app icon/title on Expo Go's
  native loading canvas. On phones with the system in Light Mode this
  overlay appears **white** — that is Expo Go chrome, not our splash, and
  it cannot be recolored from `app.json`.
- To verify the true native dark splash, use a Development Build or a
  standalone build instead of Expo Go:
```bash
# Local Android development build (device/emulator attached)
npx expo run:android

# Or a cloud development build
eas build --profile development --platform android
```
  Then connect it with `npx expo start --dev-client`.

---

## Running the Web Application (Vite + Express)

```bash
# Install dependencies
npm install

# Run the development server (port 3000)
npm run dev

# Build for production
npm run build

# Start production server
npm run start
```

