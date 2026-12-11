import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { getClientIp } from '@/lib/server/http';
import { checkRateLimit, rateLimitError } from '@/lib/server/rateLimit';

const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'Voice transcription fallback requires OPENAI_API_KEY. Use a browser with built-in speech recognition or configure the key.' },
      { status: 503 }
    );
  }

  const limit = checkRateLimit(`ai:transcribe:${user.id}:${getClientIp(request)}`, { limit: 8, windowMs: 10 * 60 * 1000 });
  if (!limit.ok) {
    const error = rateLimitError(limit, 'Voice transcription rate limit reached. Please wait before trying again.');
    return NextResponse.json(error.body, { status: error.status, headers: error.headers });
  }

  try {
    const contentLength = Number(request.headers.get('content-length') || 0);
    if (contentLength > MAX_AUDIO_BYTES + 64 * 1024) {
      return NextResponse.json({ error: 'Audio recordings must be 5 MB or smaller.' }, { status: 413 });
    }

    const form = await request.formData();
    const audio = form.get('audio');
    if (!audio || typeof audio === 'string' || typeof audio.arrayBuffer !== 'function') {
      return NextResponse.json({ error: 'An audio recording is required.' }, { status: 400 });
    }
    if (audio.size === 0) return NextResponse.json({ error: 'The audio recording is empty.' }, { status: 400 });
    if (audio.size > MAX_AUDIO_BYTES) {
      return NextResponse.json({ error: 'Audio recordings must be 5 MB or smaller.' }, { status: 413 });
    }
    if (!String(audio.type || '').toLowerCase().startsWith('audio/')) {
      return NextResponse.json({ error: 'Unsupported audio format.' }, { status: 415 });
    }

    const upstreamForm = new FormData();
    const safeName = String(audio.name || 'voice-prompt.webm').replace(/[^\w.-]/g, '_').slice(0, 100);
    upstreamForm.append('file', audio, safeName);
    upstreamForm.append('model', 'gpt-4o-mini-transcribe');

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);
    let response;
    try {
      response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        body: upstreamForm,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const status = response.status === 429 ? 429 : 502;
      return NextResponse.json(
        { error: status === 429 ? 'Voice transcription is rate-limited. Please wait and try again.' : 'The transcription service could not process this recording.' },
        { status }
      );
    }

    const text = typeof result.text === 'string' ? result.text.trim().slice(0, 4000) : '';
    if (!text) return NextResponse.json({ error: 'No speech was detected. Try again and speak closer to the microphone.' }, { status: 422 });
    return NextResponse.json({ text }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error?.name === 'AbortError') {
      return NextResponse.json({ error: 'Voice transcription timed out. Please try again.' }, { status: 504 });
    }
    return NextResponse.json({ error: 'Voice transcription failed. Please try again.' }, { status: 500 });
  }
}
