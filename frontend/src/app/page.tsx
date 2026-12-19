import React from 'react';
import type { Metadata } from 'next';
import { LandingClient } from '@/features/Landing/components/LandingClient';
import { HOME_TITLE, TAGLINE, TAGLINE_SUMMARY } from '@/constants/brand';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://aski.study';

export const metadata: Metadata = {
  title: { absolute: HOME_TITLE },
  alternates: { canonical: '/' },
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: 'Aski',
      url: SITE_URL,
      logo: `${SITE_URL}/aski-logo.png`,
      email: 'askistudy@gmail.com',
      slogan: TAGLINE,
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: 'Aski',
      description: `${TAGLINE}. ${TAGLINE_SUMMARY}`,
      url: SITE_URL,
      publisher: { '@id': `${SITE_URL}/#organization` },
    },
  ],
};

export default function LandingPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <LandingClient />
    </>
  );
}
