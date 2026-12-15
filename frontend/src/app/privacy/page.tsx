import React from 'react';
import Link from 'next/link';
import {
  ExternalLink,
  LegalList,
  LegalPage,
  LegalSection,
  MailLink,
} from '@/features/Legal/components/LegalPage';

export const metadata = {
  title: 'Privacy Policy',
  description: 'How Aski collects, uses and protects your information.',
};

export default function PrivacyPolicyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      lastUpdated="11 December 2026"
      intro={
        <>
          <p>
            Aski (&quot;Aski&quot;, &quot;we&quot;, &quot;us&quot;) runs aski.study, an online
            platform that connects students with tutors for assignment help, project support and
            one-to-one sessions. This Privacy Policy explains what information we collect, how we
            use and share it, and the choices you have.
          </p>
          <p>
            By using Aski you agree to this policy and to our{' '}
            <Link href="/terms" className="text-primary-600 underline underline-offset-2 hover:text-primary-800">
              Terms of Service
            </Link>
            . If you have any questions, email us at <MailLink />.
          </p>
        </>
      }
    >
      <LegalSection id="information-we-collect" title="1. Information we collect">
        <p>
          <strong>Account information.</strong> Your name, email address, password (we store it
          only in encrypted, hashed form) and whether you use Aski as a student, a tutor or both.
        </p>
        <p>
          <strong>Information from Google.</strong> If you sign in with Google, Google shares your
          name, email address and basic profile information (such as your profile photo) with us. We use your name and email
          address to create your Aski account and sign you in. We never see your Google password,
          and we do not access your Gmail, Google Drive, contacts or any other Google data.
        </p>
        <p>
          <strong>Profile information you choose to add.</strong> For example your phone number,
          gender, date of birth, country, city, address, profile photo, languages and a short bio.
          Students may add their institution, department, degree, year of study and interests.
          Tutors may add qualifications, subjects, experience, availability, rates and
          achievements, and submit documents and certificates and take a short qualification quiz
          so we can review their application.
        </p>
        <p>
          <strong>Content you share on Aski.</strong> Assignment details, files, proposals,
          offers, submissions, chat messages, session bookings, ratings, reviews and reports.
        </p>
        <p>
          <strong>Payment and wallet information.</strong> Payments are handled by our payment
          provider. We receive and keep a record of each transaction (such as the amount, date,
          status and reference), your Aski wallet balance and your payment history. We do not
          receive or store your full card or mobile wallet details. Tutors who withdraw earnings
          give us the bank or payout details we need to send them their money.
        </p>
        <p>
          <strong>Technical information.</strong> When you use Aski our servers record
          information such as your IP address, browser type, sign-in times and when you were last
          active. We use it to keep Aski secure and working properly.
        </p>
      </LegalSection>

      <LegalSection id="how-we-use-information" title="2. How we use your information">
        <LegalList>
          <li>
            To run Aski: create and manage your account, connect students and tutors, run chats
            and sessions, and handle payments, escrow, platform fees and payouts.
          </li>
          <li>To review tutor applications and check tutors&apos; qualifications.</li>
          <li>
            To send you service emails, such as email verification codes, password reset links
            and notifications about your assignments, messages and payments.
          </li>
          <li>
            To keep Aski safe: prevent fraud and abuse, enforce our Terms and look into reports.
          </li>
          <li>To fix problems and improve Aski.</li>
        </LegalList>
        <p>We do not sell your personal information, and we do not use it for advertising.</p>
      </LegalSection>

      <LegalSection id="google-user-data" title="3. How we use Google user data">
        <p>
          When you sign in with Google, we receive only your name, email address and basic
          profile information. We use them only to create your Aski account, sign you in and
          contact you about your account. We do not use Google user data for advertising, we do
          not sell it, and we do not share it with anyone except the service providers that help
          us run Aski (see below) or when the law requires it.
        </p>
        <p>
          Aski&apos;s use and transfer of information received from Google APIs adheres to the{' '}
          <ExternalLink href="https://developers.google.com/terms/api-services-user-data-policy">
            Google API Services User Data Policy
          </ExternalLink>
          , including the Limited Use requirements.
        </p>
        <p>
          You can remove Aski&apos;s access to your Google account at any time from your{' '}
          <ExternalLink href="https://myaccount.google.com/permissions">
            Google Account permissions
          </ExternalLink>{' '}
          page. To have the information we received from Google deleted, email us at{' '}
          <MailLink />.
        </p>
      </LegalSection>

      <LegalSection id="sharing" title="4. How we share information">
        <LegalList>
          <li>
            <strong>With other Aski users, where needed.</strong> For example, tutors see the
            details of assignments they are invited to or send proposals for, and the people you
            chat with see your name and messages. Tutor profiles (such as name, photo, subjects,
            rates, ratings and reviews) are public and can be seen by anyone, including people who
            are not signed in.
          </li>
          <li>
            <strong>With service providers that help us run Aski.</strong> These include
            providers that host our database (MongoDB Atlas), deliver and protect our website
            (Cloudflare), store uploaded files (Amazon Web Services), send emails and process
            payments. We also use Google Gemini to generate tutor quiz questions. For that we send
            only the subject and topics, never your personal information. Our providers may use
            your information only to provide their services to us.
          </li>
          <li>
            <strong>For legal reasons.</strong> If the law requires it, or to protect the rights,
            safety and property of our users, the public or Aski.
          </li>
          <li>
            <strong>If Aski changes ownership.</strong> If Aski is merged with or sold to another
            organization, your information may be transferred as part of that deal, and this
            policy will continue to apply to it.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection id="cookies" title="5. Cookies">
        <p>
          We use only essential cookies. Two secure cookies, <code>accessToken</code> and{' '}
          <code>refreshToken</code>, keep you signed in. We do not use advertising or tracking
          cookies. If you block cookies in your browser, you will not be able to sign in to Aski.
        </p>
      </LegalSection>

      <LegalSection id="retention" title="6. How long we keep information">
        <p>
          We keep your information for as long as your account is active. If you ask us to delete
          your account, we delete or anonymize your personal information within 30 days. We may
          keep some records for longer when we need them for legal, tax or accounting reasons or to
          resolve disputes, such as payment and transaction records.
        </p>
      </LegalSection>

      <LegalSection id="your-choices" title="7. Your choices and rights">
        <LegalList>
          <li>You can view and update most of your information in your profile and settings.</li>
          <li>
            You can ask us for a copy of your information, ask us to correct it, or ask us to
            delete your account and information by emailing <MailLink /> from the email address
            on your account.
          </li>
          <li>
            If you signed in with Google, you can remove Aski&apos;s access from your Google
            Account permissions page at any time.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection id="security" title="8. Security">
        <p>
          We protect your information with encrypted connections (HTTPS), hashed passwords, secure
          sign-in cookies and limited access to our systems. No service can be completely secure,
          so please use a strong password and tell us right away if you think your account has
          been accessed without your permission.
        </p>
      </LegalSection>

      <LegalSection id="children" title="9. Children">
        <p>
          Aski is not meant for children under 13, and we do not knowingly collect information
          from them. If you are under the age of majority where you live, please use Aski only
          with the permission of a parent or guardian. If we learn that we have collected
          information from a child under 13, we will delete it.
        </p>
      </LegalSection>

      <LegalSection id="international" title="10. Where your information is processed">
        <p>
          Our service providers may store and process your information in countries other than
          the one you live in. Wherever it is processed, we protect it as described in this
          policy.
        </p>
      </LegalSection>

      <LegalSection id="changes" title="11. Changes to this policy">
        <p>
          We may update this policy from time to time. When we do, we will change the &quot;Last
          updated&quot; date at the top. If the changes are significant, we will also let you know
          by email or on Aski.
        </p>
      </LegalSection>

      <LegalSection id="contact" title="12. Contact us">
        <p>
          If you have questions or requests about your privacy, email us at <MailLink />.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
