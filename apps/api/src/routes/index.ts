import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { google } from 'googleapis';
import { auth } from '../middleware/auth.js';
import { prisma } from '../lib/prisma.js';
import { signJwt } from '../lib/jwt.js';
import { env } from '../config/env.js';
import { renderQueue, uploadQueue, analyticsQueue } from '../lib/queue.js';

const NICHES = ['JEE','NEET','PCM memes','Indian student life','study motivation','school relatable content'];
export const router = Router();

const oauthClient = () => new google.auth.OAuth2(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, env.GOOGLE_REDIRECT_URI);

router.post('/auth/signup', async (req, res) => {
  const { email, password, name } = req.body;
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) return res.status(409).json({ error: 'Email exists' });
  const user = await prisma.user.create({ data: { email, name, passwordHash: await bcrypt.hash(password, 12) } });
  res.json({ token: signJwt({ userId: user.id, email: user.email }) });
});
router.post('/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ error: 'Invalid credentials' });
  res.json({ token: signJwt({ userId: user.id, email: user.email }) });
});

router.get('/youtube/oauth/url', auth, async (_req, res) => {
  const url = oauthClient().generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: [
      'https://www.googleapis.com/auth/youtube.upload',
      'https://www.googleapis.com/auth/youtube.readonly',
      'https://www.googleapis.com/auth/yt-analytics.readonly'
    ]
  });
  res.json({ url, redirectUri: env.GOOGLE_REDIRECT_URI });
});

router.get('/youtube/oauth/callback', auth, async (req, res) => {
  const code = String(req.query.code || '');
  if (!code) return res.status(400).json({ error: 'Missing code' });
  const client = oauthClient();
  const { tokens } = await client.getToken(code);
  client.setCredentials(tokens);
  const yt = google.youtube({ version: 'v3', auth: client });
  const me = await yt.channels.list({ part: ['id', 'snippet'], mine: true });
  const ch = me.data.items?.[0];
  if (!ch?.id) return res.status(400).json({ error: 'No channel found' });
  const user = (req as any).user;
  const saved = await prisma.channel.upsert({
    where: { userId_youtubeChannelId: { userId: user.userId, youtubeChannelId: ch.id } },
    create: {
      userId: user.userId,
      youtubeChannelId: ch.id,
      title: ch.snippet?.title,
      accessToken: tokens.access_token || '',
      refreshToken: tokens.refresh_token || '',
      tokenExpiresAt: new Date(tokens.expiry_date || Date.now() + 3600_000)
    },
    update: {
      title: ch.snippet?.title,
      accessToken: tokens.access_token || '',
      refreshToken: tokens.refresh_token || undefined,
      tokenExpiresAt: new Date(tokens.expiry_date || Date.now() + 3600_000)
    }
  });
  res.json(saved);
});

router.post('/trends/sync', auth, async (_req, res) => {
  const demo = [
    ...NICHES.map((n, i) => ({ keyword: `${n} ${new Date().toISOString().slice(0,10)}`, niche: n, source: 'google_trends', category: 'education', viralScore: 60 + i * 3, competitionScore: 40 + i * 4, metadata: { region: 'IN' } })),
    { keyword: 'JEE meme revision fail', niche: 'PCM memes', source: 'reddit', category: 'meme', viralScore: 88, competitionScore: 55, metadata: { subreddit: 'JEENEETards' } }
  ];
  await prisma.trend.createMany({ data: demo });
  res.json({ inserted: demo.length });
});

router.get('/trends', auth, async (_req, res) => res.json(await prisma.trend.findMany({ take: 100, orderBy: { createdAt: 'desc' } })));

router.post('/scripts/generate', auth, async (req, res) => {
  const { trendId, language = 'hinglish' } = req.body;
  const trend = await prisma.trend.findUnique({ where: { id: trendId } });
  if (!trend) return res.status(404).json({ error: 'Trend not found' });
  const script = await prisma.script.create({ data: {
    trendId,
    language,
    hook: `Agar ${trend.keyword} crack karna hai, ye 3 step mat miss karo!`,
    body: `Hook ke baad relatable pain point. Phir 3 practical steps. End me 1 quick challenge for retention.`,
    cta: `Comment "PLAN" and follow BoneRush AI for daily study shorts.`,
    seoTitle: `${trend.keyword} Study Strategy | BoneRush AI Shorts`,
    description: `Niche: ${trend.niche}. Optimized short script with emotional and practical tone.`,
    hashtags: ['#studyshorts', '#jee', '#neet', '#studentlife']
  } });
  await renderQueue.add('render-script', { scriptId: script.id }, { attempts: env.RENDER_MAX_RETRIES, backoff: { type: 'exponential', delay: 3000 } });
  res.json(script);
});

router.post('/uploads/schedule', auth, async (req, res) => {
  const { channelId, renderJobId, scheduledAt, privacy = env.YT_DEFAULT_PRIVACY } = req.body;
  const upload = await prisma.upload.create({ data: { channelId, renderJobId, privacy, scheduledAt: scheduledAt ? new Date(scheduledAt) : null } });
  const delay = scheduledAt ? Math.max(0, new Date(scheduledAt).getTime() - Date.now()) : 0;
  await uploadQueue.add('upload-video', { uploadId: upload.id }, { delay, attempts: env.UPLOAD_MAX_RETRIES, backoff: { type: 'exponential', delay: 5000 } });
  res.json(upload);
});

router.post('/analytics/sync', auth, async (_req, res) => {
  await analyticsQueue.add('sync-analytics', { at: new Date().toISOString() });
  res.json({ queued: true });
});

router.get('/analytics/overview', auth, async (_req, res) => {
  const [uploads, renders, trends, latest] = await Promise.all([
    prisma.upload.count(), prisma.renderJob.count(), prisma.trend.count(),
    prisma.analyticsSnapshot.findMany({ take: 10, orderBy: { snapshotAt: 'desc' } })
  ]);
  res.json({ uploads, renders, trends, latest });
});
