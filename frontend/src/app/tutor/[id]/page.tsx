import React from 'react';
import type { Metadata } from 'next';
import { PublicTutorProfileClient } from '@/features/TutorProfile/components/PublicTutorProfileClient';
import { buildPublicTutorMetadata } from '@/features/TutorProfile/publicTutorMetadata';

type PageProps = { params: Promise<{ id: string }> };

// Short, name-based share link: aski.study/tutor/<name-slug> (an id also works).
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  return buildPublicTutorMetadata(id);
}

export default function TutorPublicProfilePage() {
  return <PublicTutorProfileClient />;
}
