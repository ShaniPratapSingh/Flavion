import { ImageResponse } from 'next/og';

export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';
export const alt = 'FLAVION — Taste meets intelligence. AI-powered food commerce.';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: '100%',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#FAF7F2',
          padding: '72px 80px',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 16,
              backgroundColor: '#C2411C',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#FAF7F2',
              fontSize: 34,
              fontWeight: 700,
            }}
          >
            F
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 36, fontWeight: 700, color: '#1A1614', letterSpacing: -1 }}>
              FLAVION
            </span>
            <span style={{ fontSize: 18, color: '#6C645B', letterSpacing: 1.5 }}>
              TASTE MEETS INTELLIGENCE
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 860 }}>
          <span
            style={{
              fontSize: 66,
              fontWeight: 700,
              lineHeight: 1.08,
              color: '#1A1614',
              letterSpacing: -2,
            }}
          >
            Your cravings deserve a smarter way.
          </span>
          <span style={{ fontSize: 28, color: '#575049', lineHeight: 1.35 }}>
            AI-powered Indian food commerce with server-enforced dietary safety, allergen
            protection, and Flavion Genie over MCP.
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 28,
            fontSize: 20,
            fontWeight: 600,
            color: '#166534',
          }}
        >
          <span>120 Real Kitchens</span>
          <span style={{ color: '#CFC5B6' }}>•</span>
          <span>3,000 Verified Dishes</span>
          <span style={{ color: '#CFC5B6' }}>•</span>
          <span style={{ color: '#C2411C' }}>MCP-Native Ordering</span>
        </div>
      </div>
    ),
    size,
  );
}
