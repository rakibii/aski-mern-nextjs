import { ImageResponse } from 'next/og';
import { TAGLINE } from '@/constants/brand';

// The picture shown when an aski.study link is shared (Open Graph and X/Twitter
// cards). Both app/opengraph-image.tsx and app/twitter-image.tsx draw this.
export const socialImageSize = { width: 1200, height: 630 };

export function renderSocialImage() {
  const [first, rest] = TAGLINE.split(', ');
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '72px 80px',
        background: 'linear-gradient(135deg, #ffffff 0%, #f6f2ff 55%, #eee3fe 100%)',
        fontFamily: 'sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
        <svg width="72" height="72" viewBox="0 0 512 512">
          <rect width="512" height="512" rx="112.6" fill="#7C5CFF" />
          <g transform="translate(127.58,102.40) scale(1.6787)">
            <circle cx="38" cy="28" r="28" fill="#FFFFFF" />
            <path
              d="M0,183V105A36,36 0 0 1 36,69H76V107H48A10,10 0 0 0 38,117V183Z"
              fill="#FFFFFF"
            />
            <circle cx="114" cy="69" r="25" fill="#C2B3FF" />
            <path
              d="M76,107H117A36,36 0 0 1 153,143V183H115V155A10,10 0 0 0 105,145H76Z"
              fill="#C2B3FF"
            />
          </g>
        </svg>
        <div style={{ fontSize: 52, fontWeight: 800, color: '#111827', letterSpacing: -1 }}>
          aski
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div
          style={{
            fontSize: 96,
            fontWeight: 800,
            lineHeight: 1.05,
            color: '#6b4eff',
            letterSpacing: -3,
          }}
        >
          {`${first},`}
        </div>
        <div
          style={{
            fontSize: 96,
            fontWeight: 800,
            lineHeight: 1.05,
            color: '#111827',
            letterSpacing: -3,
          }}
        >
          {`${rest}.`}
        </div>
        <div
          style={{ fontSize: 34, color: '#4b5563', marginTop: 28, maxWidth: 980, lineHeight: 1.35 }}
        >
          Verified human tutors for assignment help, project support and 1-on-1 learning.
        </div>
      </div>

      <div style={{ fontSize: 28, fontWeight: 600, color: '#6b4eff' }}>aski.study</div>
    </div>,
    socialImageSize
  );
}
