# E-MEDICINE AI — Firebase starter

This starter replaces the Supabase client in the supplied single-file UI with Firebase Authentication + Cloud Firestore and a secure HTTPS Cloud Function for AI chat.

## 1. Create Firebase project
1. Open https://console.firebase.google.com/ and create a project.
2. Add a Web App (`</>`). Copy the Firebase web config.
3. In Authentication > Sign-in method, enable Email/Password.
4. Create a Cloud Firestore database.

## 2. Configure the website
Open `index.html` and replace the four `PASTE_...` values inside `FIREBASE_CONFIG` with the values from Firebase Project settings > Your apps.
Do not add an Admin SDK JSON key or an AI API key to this file.

## 3. Deploy Firestore rules and the AI function
These steps require a computer or a cloud development environment with Node.js and Firebase CLI:
- Install Firebase CLI: `npm install -g firebase-tools`
- Sign in: `firebase login`
- In this project folder run: `firebase use --add` and select your Firebase project.
- Set the AI key as a server secret: `firebase functions:secrets:set GEMINI_API_KEY`
- Install function dependencies: `cd functions && npm install && cd ..`
- Deploy rules and function: `firebase deploy --only firestore:rules,functions`

After deployment, copy the HTTPS URL for the `chat` function and paste it into `CHAT_API_URL` in `index.html`.

## 4. Database structure
- `conversations/{conversationId}`: ownerUid, title, createdAt, updatedAt
- `conversations/{conversationId}/messages/{messageId}`: role, content, createdAt

The signed-in owner can read their own conversation and messages. The browser cannot write messages directly; the trusted Cloud Function verifies Firebase ID tokens and writes them.

## Important safety and privacy notes
- This is a development starter, not a certified medical product.
- The AI is for general health education only. It must not diagnose or prescribe.
- Do not use real patient records while testing.
- Before public launch, add privacy notices/consent, retention and deletion controls, abuse prevention/rate limiting, logging controls, clinical review of content, and security testing.
- The Cloud Function currently uses the Gemini API model name `gemini-2.5-flash`. Confirm the model is available for your API key and region before deployment; change it in `functions/index.js` if needed.
- For a production deployment, restrict CORS to your actual website domain instead of `origin: true`, and add rate limiting and monitoring.

## Files
- `index.html` — Firebase-connected frontend UI
- `firestore.rules` — owner-only database access rules
- `functions/index.js` — authenticated server-side AI chat endpoint
- `firebase.json` — Firebase deployment configuration
