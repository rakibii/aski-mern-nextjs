import React from 'react';
import type { Metadata } from 'next';
import { CONTACT_EMAIL, LegalPage, LegalSection } from '@/features/Legal/components/LegalPage';
import { TAGLINE } from '@/constants/brand';
import {
  FAQ_DATE_MODIFIED,
  FAQ_ITEMS,
  FAQ_LAST_UPDATED,
  FAQ_SUBJECTS,
  FAQ_SUMMARY,
  FAQ_TITLE,
  ORGANIZATION_DESCRIPTION,
} from '@/features/Faq/faqContent';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://aski.study';

export const metadata: Metadata = {
  title: 'FAQ: assignment help, 1-on-1 tutors and tutor jobs',
  description:
    'How Aski works: verified tutors for assignment help and 1-on-1 sessions, escrow payments, refunds and disputes, privacy, and how tutors apply and get paid.',
  alternates: { canonical: '/faq' },
};

// Same @id as the Organization on the home page, so search engines merge them.
const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: 'Aski',
      legalName: 'Aski Inc.',
      url: SITE_URL,
      logo: `${SITE_URL}/aski-logo.png`,
      email: CONTACT_EMAIL,
      description: ORGANIZATION_DESCRIPTION,
      slogan: TAGLINE,
      knowsAbout: FAQ_SUBJECTS,
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        email: CONTACT_EMAIL,
      },
    },
    {
      '@type': 'FAQPage',
      '@id': `${SITE_URL}/faq#faq`,
      url: `${SITE_URL}/faq`,
      name: FAQ_TITLE,
      inLanguage: 'en',
      dateModified: FAQ_DATE_MODIFIED,
      about: { '@id': `${SITE_URL}/#organization` },
      publisher: { '@id': `${SITE_URL}/#organization` },
      mainEntity: FAQ_ITEMS.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: { '@type': 'Answer', text: item.answer },
      })),
    },
  ],
};

export default function FaqPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <LegalPage title={FAQ_TITLE} lastUpdated={FAQ_LAST_UPDATED} intro={<p>{FAQ_SUMMARY}</p>}>
        {FAQ_ITEMS.map((item) => (
          <LegalSection key={item.id} id={item.id} title={item.question}>
            <p>{item.answer}</p>
            {item.details}
          </LegalSection>
        ))}
      </LegalPage>
    </>
  );
}
