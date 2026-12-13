import React from 'react';
import type { Metadata } from 'next';
import { PublicTutorProfileClient } from '@/features/TutorProfile/components/PublicTutorProfileClient';

type PageProps = { params: Promise<{ id: string }> };

const FALLBACK_METADATA: Metadata = {
  title: { absolute: 'Tutor Profile | Aski' },
  description: 'See this tutor’s qualifications, experience, subjects and rates on Aski.',
};

// Builds a rich title/description so a shared link previews nicely in
// WhatsApp, Messenger, LinkedIn, etc. Never blocks the page if the API is slow.
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

  try {
    const response = await fetch(`${baseUrl}/api/tutors/profile/${encodeURIComponent(id)}`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return FALLBACK_METADATA;
    const result = await response.json();
    const tutor = result?.data?.tutor;
    if (!tutor?.name) return FALLBACK_METADATA;

    const profile = tutor.tutorProfile || {};
    const headline =
      profile.professionalTitle ||
      (profile.expertiseSubjects?.[0] ? `${profile.expertiseSubjects[0]} tutor` : 'Tutor');
    const details = [
      profile.qualification,
      profile.currentInstitution,
      profile.experienceYears ? `${profile.experienceYears}+ years experience` : '',
    ].filter(Boolean);
    const description =
      details.length > 0
        ? `${headline} · ${details.join(' · ')}. View qualifications and rates on Aski.`
        : `${headline} on Aski. View qualifications, subjects and rates.`;
    const title = `${tutor.name} · ${headline} | Aski`;

    return {
      // absolute: the site layout's title template would otherwise add a second "| Aski"
      title: { absolute: title },
      description,
      alternates: { canonical: `/public/tutor-profile/${encodeURIComponent(id)}` },
      openGraph: {
        title,
        description,
        type: 'profile',
        ...(tutor.profileImage ? { images: [{ url: tutor.profileImage }] } : {}),
      },
      twitter: { card: 'summary', title, description },
    };
  } catch {
    return FALLBACK_METADATA;
  }
}

export default function PublicTutorProfilePage() {
  return <PublicTutorProfileClient />;
}
