#!/usr/bin/env bash
# Run from the root of the fresh, empty clone. This never commits or pushes.
set -Eeuo pipefail
trap 'echo "Stopped at line $LINENO. Review the first error above. Your clone is untouched until the final copy." >&2' ERR
[[ -d .git && "$(git rev-parse --show-toplevel)" == "$(pwd -P)" ]] || { echo 'Open the root of the empty Git clone first.'; exit 1; }
dest="$(pwd -P)"
check_empty() {
  if [[ -n "$(find "$dest" -mindepth 1 -maxdepth 1 ! -name .git -print -quit)" ]] || git -C "$dest" rev-parse --verify HEAD >/dev/null 2>&1; then
    echo "This is a first-run script. Refusing to overwrite an existing project." >&2
    exit 1
  fi
}
# check_empty
node -e 'if(process.versions.node.split(".")[0]!=="24") throw Error("Run nvm use 24 first")'
stage="$(mktemp -d "$(dirname "$dest")/.save365-setup.XXXXXXXX")"
trap 'rm -rf -- "$stage"' EXIT
cd "$stage"
export npm_config_audit=false npm_config_fund=false
echo '1/5 · Creating React and TypeScript starter'
npm exec --yes --package=create-vite@8.3.0 -- create-vite save365 --template react-ts --no-interactive
cd save365
printf '24\n' > .nvmrc
npm install -D tailwindcss@4 @tailwindcss/vite@4 @types/node@24 @capacitor/cli@8 vitest@4
npm install @capacitor/core@8 @capacitor/android@8 @capacitor/preferences@8 @capacitor/haptics@8 @capacitor/local-notifications@8 @capacitor/app@8 motion lucide-react
npm pkg set 'scripts.test=vitest run' 'scripts.android:sync=npm run build && cap sync android' 'scripts.check=npm run lint && npm test && npm run build'
echo '2/5 · Wiring Tailwind and the @/ alias'
node --input-type=module <<'JS'
import fs from 'node:fs'
import ts from 'typescript'
for (const file of ['tsconfig.json', 'tsconfig.app.json']) {
  const {config,error} = ts.readConfigFile(file, ts.sys.readFile)
  if (error) throw Error(String(error.messageText))
  config.compilerOptions ??= {}
  config.compilerOptions.paths = { ...config.compilerOptions.paths, '@/*': ['./src/*'] }
  fs.writeFileSync(file, JSON.stringify(config,null,2)+'\n')
}
JS
cat > vite.config.ts <<'TS'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
})
TS
printf '@import "tailwindcss";\n' > src/index.css
echo '3/5 · Installing shadcn/ui components'
if [[ "${SAVE365_MANUAL_UI:-0}" != 1 ]] && \
   npx --yes shadcn@4.24.1 init --template vite --base radix --preset nova --yes && \
   npx --yes shadcn@4.24.1 add button sheet alert-dialog switch label sonner --yes && \
   [[ -s src/components/ui/button.tsx && -s src/components/ui/sonner.tsx ]]; then
  echo 'shadcn/ui installed.'
else
  echo 'shadcn registry unavailable or skipped. Using a basic preview. See SHADCN-PENDING.md.'
  cat > SHADCN-PENDING.md <<'MD'
The shadcn registry step was skipped or incomplete. From the project root,
run the following when ui.shadcn.com can be reached. If components.json exists
but initialization is incomplete, inspect it and repair init before adding components.

```bash
test -s components.json || npx --yes shadcn@4.24.1 init --template vite --base radix --preset nova --yes
npx --yes shadcn@4.24.1 add button sheet alert-dialog switch label sonner --yes
npm run check
npm run android:sync
```

After verifying the six components, use them in the app and remove this note.
MD
fi
echo '4/5 · Creating an offline-capable Android template and smoke tests'
# Limit the Fast Refresh exception to generated UI component exports.
sed -i "s/globalIgnores(\['dist'\])/globalIgnores(['dist', 'android', 'coverage'])/" eslint.config.js
sed -i "/^\])/i\  { files: ['src/components/ui/**/*.tsx'], rules: { 'react-refresh/only-export-components': 'off' } }," eslint.config.js
mkdir -p src/domain
cat > src/domain/amounts.ts <<'TS'
export const AMOUNTS = Array.from({ length: 365 }, (_, i) => i + 1)
export const TARGET = AMOUNTS.reduce((sum, amount) => sum + amount, 0)
TS
cat > src/domain/amounts.test.ts <<'TS'
import { expect, it } from 'vitest'
import { AMOUNTS, TARGET } from './amounts'

it('lists each rupee amount exactly once and totals ₹66,795', () => {
  expect(AMOUNTS).toHaveLength(365)
  expect(new Set(AMOUNTS).size).toBe(365)
  AMOUNTS.forEach((amount, i) => expect(amount).toBe(i + 1))
  expect(TARGET).toBe(66795)
})
TS
rm -f src/App.css public/vite.svg src/assets/react.svg
cat > index.html <<'HTML'
<!doctype html>
<html lang="en-IN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
    <meta name="theme-color" content="#101413" />
    <title>Save365</title>
  </head>
  <body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body>
</html>
HTML
cat > src/App.tsx <<'TSX'
import { AMOUNTS } from '@/domain/amounts'
import { useState } from 'react'
import { Button } from '@/components/ui/button'

// Visual smoke test only. The real ledger and navigation are part of the build brief.
export default function App() {
  const [preview, setPreview] = useState(false)
  return (
    <main className="min-h-dvh bg-[#101413] px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))] text-zinc-50">
      <div className="mx-auto max-w-md">
        <header className="mb-4 flex items-center justify-between">
          <h1 className="text-xl font-semibold tracking-tight">Save365</h1>
          <Button className="bg-emerald-200 text-zinc-950 hover:bg-emerald-100"
            onClick={() => setPreview(p => !p)}>{preview ? 'Clear preview' : 'Preview ₹50'}</Button>
        </header>
        <p className="mb-4 text-sm text-zinc-300">Template preview only. No savings are recorded.</p>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(48px,1fr))] gap-1.5 tabular-nums">
          {AMOUNTS.map(n => (
            <div key={n} className={'grid aspect-square place-items-center rounded-xl text-sm font-medium ' +
              (preview && n === 50 ? 'bg-emerald-200 text-zinc-950' : 'bg-[#202725]')}>
              {preview && n === 50 ? '✓ 50' : n}
            </div>
          ))}
        </div>
      </div>
    </main>
  )
}
TSX
if [[ -f SHADCN-PENDING.md ]]; then
  sed -i -e "/import { Button }/d" -e 's/<Button /<button /' -e 's#</Button>#</button>#' -e 's/bg-emerald-200 text-zinc-950 hover/rounded-lg px-3 py-2 bg-emerald-200 text-zinc-950 hover/' src/App.tsx
fi
cat > capacitor.config.ts <<'TS'
import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.pruthviraj141.save365',
  appName: 'Save365',
  webDir: 'dist',
}
export default config
TS
cat >> .gitignore <<'IGNORE'

# Save365 private files
.env
.env.*
!.env.example
*.jks
*.keystore
*.p12
*.pem
*.apk
*.aab
**/local.properties
**/keystore.properties
**/signing.properties
coverage/
IGNORE
cat > README.md <<'MD'
# Save365

An Android starter for a flexible ₹1–₹365 savings challenge. The starter previews
all 365 amounts and can highlight ₹50. It does not yet record deposits.

Use Node 24. Run `npm ci`, then `npm run dev`. Run `npm run check` for lint,
unit tests and the web build. Run `npm run android:sync` after web changes.
The Android project is tracked in Git. The debug APK is in GitHub Actions.
Use debug builds for tests only. Keep keys and personal data out of Git.
MD
npm run check
npx cap add android
npx cap sync android
chmod +x android/gradlew
test -s android/gradle/wrapper/gradle-wrapper.jar
test -f android/app/src/main/assets/public/index.html
echo '5/5 · Adding GitHub Actions'
mkdir -p .github/workflows
cat > .github/workflows/android.yml <<'YAML'
name: Android debug
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
jobs:
  android:
    runs-on: ubuntu-24.04
    timeout-minutes: 25
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: npm
      - uses: actions/setup-java@v5
        with:
          distribution: temurin
          java-version: '21'
      - run: npm ci
      - run: npm run check
      - run: npx cap sync android
      - name: Install Android SDK packages
        run: |
          SDKMANAGER="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
          "$SDKMANAGER" "platforms;android-36" "build-tools;36.0.0"
      - name: Build debug APK
        working-directory: android
        run: ./gradlew --no-daemon :app:testDebugUnitTest :app:assembleDebug
      - uses: actions/upload-artifact@v7
        with:
          name: Save365-debug
          path: android/app/build/outputs/apk/debug/app-debug.apk
          if-no-files-found: error
          retention-days: 7
YAML
test -s package-lock.json
if [[ ! -f SHADCN-PENDING.md ]]; then test -s components.json; fi
# check_empty
# Copy the finished template, including hidden project files. Never replace Git metadata.
shopt -s dotglob nullglob
for item in *; do
  [[ "$item" == .git ]] && continue
  mv -- "$item" "$dest/"
done
if [[ -f "$dest/SHADCN-PENDING.md" ]]; then echo 'ACTION NEEDED · Finish the shadcn install in SHADCN-PENDING.md.'; fi
echo 'Save365 starter is ready. No commit or push was performed.'
