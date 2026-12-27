#!/usr/bin/env bash
# Creates the Expo project, installs the 3 extra libraries (with versions that match your Expo SDK) and copies the TripForge code in.
#   ./setup.sh            -> newest Expo SDK
#   ./setup.sh 54         -> a specific SDK (use the SDK number your Expo Go app supports)
set -e
NAME=tripforge-app
SDK="$1"
if [ -d "$NAME" ]; then echo "Folder $NAME already exists. Delete it first, or choose another place."; exit 1; fi
if [ -n "$SDK" ]; then TEMPLATE="blank-typescript@sdk-$SDK"; else TEMPLATE="blank-typescript"; fi
echo ">> Creating Expo project ($TEMPLATE)"
npx create-expo-app@latest "$NAME" --template "$TEMPLATE" --yes || { echo "Template failed. Try: ./setup.sh <sdk number>  (see README, section 3)"; exit 1; }
cd "$NAME"
echo ">> Installing libraries that match your SDK"
npx expo install react-native-webview @react-native-async-storage/async-storage expo-secure-store
echo ">> Copying TripForge code"
rm -rf src && cp -r ../app-files/src ./src && cp ../app-files/App.tsx ./App.tsx
cat > index.ts <<'EOT'
import { registerRootComponent } from 'expo';
import App from './App';
registerRootComponent(App);
EOT
node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('package.json','utf8'));p.main='index.ts';fs.writeFileSync('package.json',JSON.stringify(p,null,2))"
echo
echo "Done. Next:  cd $NAME && npx expo start     (then scan the QR code with Expo Go)"
