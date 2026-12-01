'use strict';
const express = require('express');
const session = require('express-session');
const { google } = require('googleapis');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;
const BASE_URL = (process.env.APP_BASE_URL || '').replace(/\/$/, '');
const REQUIRED = ['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','SESSION_SECRET','APP_BASE_URL'];
const missing = REQUIRED.filter(k => !process.env[k]);
if (missing.length) console.warn('Missing environment variables:', missing.join(', '));

app.use(session({
  name: 'roblox_shorts_sid',
  secret: process.env.SESSION_SECRET || crypto.randomBytes(48).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: 8 * 60 * 60 * 1000 }
}));
app.use(express.static(__dirname, { index: 'index.html', dotfiles: 'ignore' }));

const SCOPES = ['https://www.googleapis.com/auth/youtube.upload'];
function oauthClient() {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET || !BASE_URL) throw new Error('Server setup incomplete. Set Google OAuth environment variables and APP_BASE_URL.');
  return new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, `${BASE_URL}/oauth2callback`);
}
function requireSameOrigin(req, res, next) {
  const origin = req.get('origin');
  if (!origin || origin !== BASE_URL) return res.status(403).json({ error: 'Blocked request: origin did not match this website.' });
  next();
}
app.get('/health', (_req,res) => res.json({ ok: true, service: 'Roblox Shorts Studio YouTube backend' }));
app.get('/auth/youtube', (req,res) => {
  try {
    const oauth2 = oauthClient();
    const state = crypto.randomBytes(24).toString('hex');
    req.session.oauthState = state;
    req.session.save(err => {
      if (err) return res.status(500).send('Could not start secure sign-in. Try again.');
      const url = oauth2.generateAuthUrl({ access_type: 'offline', include_granted_scopes: true, prompt: 'consent', scope: SCOPES, state });
      res.redirect(url);
    });
  } catch (e) { res.status(500).send('OAuth setup error: ' + e.message); }
});
app.get('/oauth2callback', async (req,res) => {
  try {
    if (!req.query.state || !req.session.oauthState || req.query.state !== req.session.oauthState) return res.status(403).send('Sign-in state check failed. Return to the dashboard and connect again.');
    delete req.session.oauthState;
    if (req.query.error) return res.status(400).send('Google sign-in was cancelled or denied. You can close this page and try again.');
    const oauth2 = oauthClient();
    const { tokens } = await oauth2.getToken(String(req.query.code || ''));
    req.session.youtubeTokens = tokens;
    req.session.save(err => {
      if (err) return res.status(500).send('Could not save the temporary connection session. Try again.');
      res.redirect('/?youtube=connected');
    });
  } catch (e) { console.error('OAuth callback failed:', e.message); res.status(500).send('YouTube connection failed. Check the OAuth redirect URL and try again.'); }
});
app.get('/api/youtube/status', async (req,res) => {
  if (!req.session.youtubeTokens) return res.json({ connected: false });
  try {
    const oauth2 = oauthClient(); oauth2.setCredentials(req.session.youtubeTokens);
    const yt = google.youtube({ version: 'v3', auth: oauth2 });
    const result = await yt.channels.list({ part: ['snippet'], mine: true });
    const channel = result.data.items && result.data.items[0];
    req.session.youtubeTokens = oauth2.credentials;
    return res.json({ connected: true, channelTitle: channel?.snippet?.title || null });
  } catch (e) { console.error('Status check failed:', e.message); return res.json({ connected: true, channelTitle: null, warning: 'Could not read channel details yet.' }); }
});
const upload = multer({ dest: path.join('/tmp', 'roblox-shorts-uploads'), limits: { fileSize: 200 * 1024 * 1024 }, fileFilter: (_req,file,cb) => cb(null, file.mimetype.startsWith('video/')) });
app.post('/api/youtube/upload', requireSameOrigin, upload.single('video'), async (req,res) => {
  let filePath = req.file?.path;
  try {
    if (!req.session.youtubeTokens) return res.status(401).json({ error: 'Connect YouTube first.' });
    if (!req.file) return res.status(400).json({ error: 'Choose a video file (maximum 200 MB for this starter).' });
    const title = String(req.body.title || '').trim().slice(0, 100);
    const description = String(req.body.description || '').trim().slice(0, 5000);
    const privacyStatus = ['private','unlisted','public'].includes(req.body.privacyStatus) ? req.body.privacyStatus : 'private';
    if (!title) return res.status(400).json({ error: 'Video title is required.' });
    const oauth2 = oauthClient(); oauth2.setCredentials(req.session.youtubeTokens);
    const yt = google.youtube({ version: 'v3', auth: oauth2 });
    const result = await yt.videos.insert({
      part: ['snippet','status'],
      requestBody: { snippet: { title, description, categoryId: '20', tags: ['Roblox','Roblox Shorts','Hindi Gaming','Hinglish'] }, status: { privacyStatus } },
      media: { body: fs.createReadStream(filePath) }
    });
    req.session.youtubeTokens = oauth2.credentials;
    res.json({ ok: true, videoId: result.data.id, privacyStatus });
  } catch (e) {
    console.error('Upload failed:', e.response?.data || e.message);
    res.status(500).json({ error: 'YouTube upload failed. Check OAuth permissions, API setup, file size and server logs.' });
  } finally { if (filePath) fs.promises.unlink(filePath).catch(() => {}); }
});
app.post('/api/youtube/disconnect', requireSameOrigin, (req,res) => { delete req.session.youtubeTokens; req.session.save(() => res.json({ connected: false })); });
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'File is larger than 200 MB.' : 'Video upload form error.' });
  console.error(err.message); res.status(500).json({ error: 'Unexpected server error.' });
});
app.listen(PORT, () => console.log(`Roblox Shorts Studio running on port ${PORT}`));
