# AI Roblox Shorts Studio — YouTube OAuth starter

This project adds an optional server-side YouTube upload connection to the existing mobile dashboard. The dashboard and API run on the **same web-service origin** so the signed, HttpOnly session cookie works without exposing OAuth tokens to browser JavaScript.

## What it can do
- Serve the mobile-friendly `index.html` dashboard.
- Sign in through Google's own OAuth consent page using the narrow `youtube.upload` scope.
- Upload a finished video file with title/description and Private, Unlisted or Public visibility. The UI defaults to Private.
- Check the connected channel title.

## Important limitations
- This is a personal-use starter, not a hardened multi-user production service. It uses in-memory sessions; a service restart logs you out and you may need to connect again. Do not add multiple users without a persistent, secure session/token store.
- Upload button requires a finished video file; it does not generate video, voice, captions or thumbnails.
- Starter upload limit is 200 MB. Free hosting can sleep, have bandwidth limits, and interrupt large uploads.
- YouTube API quota/policies and Google's OAuth consent requirements apply. Start with Private uploads and test carefully.
- Never commit `.env`, OAuth client secrets, access tokens or refresh tokens to GitHub. Never share them in chat or screenshots.

## Deploy from Android (simple route)
1. Upload `index.html`, `server.js`, `package.json`, `.gitignore`, `.env.example`, and `README.md` to your GitHub repository root. Keep the real `.env` file off GitHub.
2. Create a Node web service with a host that supports Node.js and environment variables. Connect the GitHub repository. Build command: `npm install`; start command: `npm start`.
3. After the host gives you the HTTPS service URL, set `APP_BASE_URL` to that exact URL, e.g. `https://your-service.example` (no trailing slash). Set `SESSION_SECRET` to a long random string. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from Google Cloud. Set `NODE_ENV=production`.
4. In Google Cloud Console, create/select a project, enable **YouTube Data API v3**, configure the OAuth consent screen, and create an OAuth Client ID of type **Web application**.
5. Add this exact Authorized redirect URI in Google Cloud: `https://YOUR-SERVICE-DOMAIN/oauth2callback` (replace with your service URL).
6. If the consent screen is in Testing mode, add the Google account you will use as a test user. Google may limit test-mode token lifetime. Do not publish or share the OAuth client secret.
7. Redeploy/restart the service, open its HTTPS URL (not the old GitHub Pages URL), tap YouTube publishing → Connect YouTube, and approve the requested permission on Google's page.
8. Upload a small test video with visibility **Private** first. Confirm it appears in YouTube Studio before trying any public upload.

## Environment variables
Copy the names from `.env.example` into the host's private environment settings. Do not upload `.env`.

## Official docs
- OAuth: https://developers.google.com/youtube/data/guides/authentication
- Upload: https://developers.google.com/youtube/data/guides/uploading_a_video
- videos.insert: https://developers.google.com/youtube/v3/docs/videos/insert
