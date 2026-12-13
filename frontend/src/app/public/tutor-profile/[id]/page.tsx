import React from 'react';
import type { Metadata } from 'next';
import { PublicTutorProfileClient } from '@/features/TutorProfile/components/PublicTutorProfileClient';
import { buildPublicTutorMetadata } from '@/features/TutorProfile/publicTutorMetadata';

type PageProps = { params: Promise<{ id: string }> };

// Older id-based share links (/public/tutor-profile/<id>) keep working.
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  return buildPublicTutorMetadata(id);
}

export default function PublicTutorProfilePage() {
  return <PublicTutorProfileClient />;
}
