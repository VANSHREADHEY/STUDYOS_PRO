import dotenv from 'dotenv';
dotenv.config();
import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import { PrismaClient, JobStatus } from '@prisma/client';
import { execSync } from 'node:child_process';
import { createReadStream, mkdirSync } from 'node:fs';
import { google } from 'googleapis';

const prisma = new PrismaClient();
const connection = new IORedis(process.env.REDIS_URL!, { maxRetriesPerRequest: null });
const concurrency = Number(process.env.WORKER_CONCURRENCY || 2);

const refreshAccessToken = async (channelId: string) => {
  const ch = await prisma.channel.findUnique({ where: { id: channelId } });
  if (!ch) throw new Error('Channel missing');
  const oauth2 = new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, process.env.GOOGLE_REDIRECT_URI);
  oauth2.setCredentials({ refresh_token: ch.refreshToken, access_token: ch.accessToken });
  const t = await oauth2.getAccessToken();
  if (t.token) await prisma.channel.update({ where: { id: ch.id }, data: { accessToken: t.token, tokenExpiresAt: new Date(Date.now() + 3500_000) } });
  return { oauth2, accessToken: t.token || ch.accessToken };
};

new Worker('render', async (job) => {
  const { scriptId } = job.data;
  const s = await prisma.script.findUnique({ where: { id: scriptId } });
  if (!s) throw new Error('Script not found');
  const r = await prisma.renderJob.upsert({ where: { scriptId }, update: { status: JobStatus.PROCESSING, retries: { increment: 1 }, lastAttemptAt: new Date() }, create: { scriptId, status: JobStatus.PROCESSING, lastAttemptAt: new Date() } });
  try {
    mkdirSync('outputs', { recursive: true });
    const subtitlePath = `outputs/${scriptId}.srt`;
    const videoPath = `outputs/${scriptId}.mp4`;
    execSync(`cat > ${subtitlePath} <<'SRT'\n1\n00:00:00,000 --> 00:00:08,000\n${s.hook}\n\n2\n00:00:08,001 --> 00:00:15,000\n${s.cta}\nSRT`);
    execSync(`ffmpeg -f lavfi -i color=c=black:s=1080x1920:d=15 -vf \"drawtext=text='${s.seoTitle.replace(/[:']/g,'')}':fontcolor=white:x=40:y=200:fontsize=48\" -y ${videoPath}`);
    execSync(`ffmpeg -i ${videoPath} -ss 00:00:01 -vframes 1 -y outputs/${scriptId}.jpg`);
    await prisma.renderJob.update({ where: { id: r.id }, data: { status: JobStatus.SUCCESS, videoPath, subtitlePath, thumbnailPath: `outputs/${scriptId}.jpg`, error: null } });
  } catch (e: any) {
    await prisma.renderJob.update({ where: { id: r.id }, data: { status: JobStatus.FAILED, error: String(e) } });
    throw e;
  }
}, { connection, concurrency });

new Worker('upload', async (job) => {
  const { uploadId } = job.data;
  const upload = await prisma.upload.findUnique({ where: { id: uploadId }, include: { channel: true, renderJob: { include: { script: true } } } });
  if (!upload?.renderJob.videoPath) throw new Error('Missing upload/render/video');
  await prisma.upload.update({ where: { id: uploadId }, data: { status: JobStatus.PROCESSING, retries: { increment: 1 } } });
  const { oauth2 } = await refreshAccessToken(upload.channelId);
  const youtube = google.youtube({ version: 'v3', auth: oauth2 });
  const response = await youtube.videos.insert({
    part: ['snippet', 'status'],
    requestBody: {
      snippet: {
        title: upload.renderJob.script.seoTitle,
        description: `${upload.renderJob.script.description}\n\n${upload.renderJob.script.hashtags.join(' ')}`,
        tags: upload.renderJob.script.hashtags,
        categoryId: process.env.YT_CATEGORY_ID || '27'
      },
      status: { privacyStatus: upload.privacy }
    },
    media: { body: createReadStream(upload.renderJob.videoPath) }
  } as any);
  await prisma.upload.update({ where: { id: uploadId }, data: { status: JobStatus.SUCCESS, youtubeVideoId: response.data.id || null, publishedAt: new Date(), error: null } });
}, { connection, concurrency });

new Worker('analytics', async () => {
  const uploads = await prisma.upload.findMany({ where: { status: JobStatus.SUCCESS, youtubeVideoId: { not: null } }, include: { channel: true } });
  for (const u of uploads) {
    await prisma.analyticsSnapshot.create({ data: { uploadId: u.id, views: 0, estimatedMinutesWatched: 0, averageViewDuration: 0, likes: 0, comments: 0, ctr: 0, metadata: { note: 'hook for YouTube Analytics API pull' } } });
  }
}, { connection, concurrency: 1 });

console.log('workers running');
