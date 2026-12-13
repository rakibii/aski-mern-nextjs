import { ImageResponse } from 'next/og';

export const alt = 'Aski: expert tutors for assignments and 1-on-1 learning';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '80px',
        background: 'linear-gradient(135deg, #ffffff 0%, #eef2ff 55%, #f3e8ff 100%)',
        fontFamily: 'sans-serif',
      }}
    >
      <div style={{ fontSize: 64, fontWeight: 800, color: '#6b4eff', marginBottom: 32 }}>aski</div>
      <div
        style={{
          fontSize: 72,
          fontWeight: 800,
          color: '#111827',
          lineHeight: 1.1,
          maxWidth: 950,
        }}
      >
        Expert tutors for assignments and 1-on-1 learning
      </div>
      <div style={{ fontSize: 32, color: '#4b5563', marginTop: 32 }}>aski.study</div>
    </div>,
    size
  );
}
