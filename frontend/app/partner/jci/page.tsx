'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { buildApiUrl, buildRequestInit } from '@/src/lib/apiBase';

const LAUNCH_ERROR_MESSAGE =
  '초대장 진입 링크가 유효하지 않거나 만료되었습니다. 앱에서 다시 열어 주세요.';

function readTokenFromHash(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = window.location.hash.replace(/^#/, '').trim();
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  const token = params.get('token')?.trim();
  return token || null;
}

function stripHashFromLocation() {
  if (typeof window === 'undefined') return;
  const url = `${window.location.pathname}${window.location.search}`;
  window.history.replaceState(null, '', url);
}

type LaunchResponse = {
  editorPath?: string;
};

export default function JciPartnerLaunchPage() {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const token = readTokenFromHash();
    stripHashFromLocation();

    if (!token) {
      setErrorMessage(LAUNCH_ERROR_MESSAGE);
      return;
    }

  void (async () => {
      try {
        const response = await fetch(
          buildApiUrl('/api/partner/jci/launch'),
          buildRequestInit({
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token }),
          })
        );

        if (!response.ok) {
          setErrorMessage(LAUNCH_ERROR_MESSAGE);
          return;
        }

        const data = (await response.json()) as LaunchResponse;
        const editorPath = typeof data.editorPath === 'string' ? data.editorPath.trim() : '';
        if (!editorPath.startsWith('/editor/')) {
          setErrorMessage(LAUNCH_ERROR_MESSAGE);
          return;
        }
        router.replace(editorPath);
      } catch {
        setErrorMessage(LAUNCH_ERROR_MESSAGE);
      }
    })();
  }, [router]);

  if (errorMessage) {
    return (
      <main style={{ padding: '2rem', maxWidth: 480, margin: '0 auto', textAlign: 'center' }}>
        <p role="alert">{errorMessage}</p>
      </main>
    );
  }

  return (
    <main style={{ padding: '2rem', textAlign: 'center' }} aria-busy="true">
      <p>초대장 편집기로 이동 중입니다…</p>
    </main>
  );
}