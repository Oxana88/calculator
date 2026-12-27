# Calculator regression checks

Run from the repository root with Node.js 22 and npm.

    npm install --no-save --package-lock=false playwright-core@1.66.1
    npx playwright-core install --only-shell chromium
    node tests/percentage.cjs

The script opens the local index.html in Chromium and checks both keypad and keyboard input. No server is required. Only script.js is needed to update the live calculator.
