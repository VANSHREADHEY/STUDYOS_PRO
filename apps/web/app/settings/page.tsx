const redirectUri = process.env.NEXT_PUBLIC_GOOGLE_REDIRECT_URI || 'http://localhost:4000/api/youtube/oauth/callback';

export default function Settings() {
  return (
    <main style={{ padding: 24, color: 'white', background: '#020617', minHeight: '100vh' }}>
      <h2>Google OAuth Setup (Exact)</h2>
      <ol>
        <li>Open Google Cloud Console → APIs & Services → Credentials.</li>
        <li>Create OAuth Client ID (Web application).</li>
        <li>Add this exact redirect URI: <code>{redirectUri}</code></li>
        <li>Enable YouTube Data API v3 and YouTube Analytics API.</li>
        <li>Use /api/youtube/oauth/url to begin connect flow.</li>
      </ol>
    </main>
  );
}
