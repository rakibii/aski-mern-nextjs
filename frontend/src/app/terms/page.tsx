import React from 'react';
import Link from 'next/link';
import {
  LegalList,
  LegalPage,
  LegalSection,
  MailLink,
} from '@/features/Legal/components/LegalPage';

export const metadata = {
  title: 'Terms of Service',
  description: 'The rules for using Aski.',
};

const privacyLink = (
  <Link href="/privacy" className="text-primary-600 underline underline-offset-2 hover:text-primary-800">
    Privacy Policy
  </Link>
);

export default function TermsOfServicePage() {
  return (
    <LegalPage
      title="Terms of Service"
      lastUpdated="11 December 2026"
      intro={
        <>
          <p>
            These Terms of Service (&quot;Terms&quot;) are an agreement between you and Aski
            (&quot;Aski&quot;, &quot;we&quot;, &quot;us&quot;) and apply when you use aski.study
            and our related services (together, &quot;Aski&quot;). By creating an account or
            using Aski, you agree to these Terms and to our {privacyLink}. If you do not agree,
            please do not use Aski.
          </p>
        </>
      }
    >
      <LegalSection id="what-aski-is" title="1. What Aski is">
        <p>
          Aski is an online platform that connects students with tutors for assignment help,
          project support and one-to-one sessions. Tutors on Aski are independent and are not
          employees of Aski. Each tutor is responsible for the help and work they provide.
        </p>
      </LegalSection>

      <LegalSection id="accounts" title="2. Your account">
        <LegalList>
          <li>
            You must be at least 13 years old to use Aski. If you are under the age of majority
            where you live, you may use Aski only with the permission of a parent or guardian.
          </li>
          <li>
            You must give accurate information when you sign up and keep it up to date. Tutors
            must describe their qualifications and experience honestly. We may review, approve or
            reject tutor applications.
          </li>
          <li>
            Keep your password safe and do not share your account. You are responsible for
            everything that happens on your account. Tell us right away at <MailLink /> if you
            think someone else has used it.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection id="academic-integrity" title="3. Using Aski to learn">
        <p>
          Aski is meant to support learning. You are responsible for following the academic
          integrity rules of your school, college or university when you use help from Aski.
        </p>
      </LegalSection>

      <LegalSection id="payments" title="4. Payments and fees">
        <LegalList>
          <li>
            Prices for assignments and sessions are agreed between students and tutors on Aski.
            Aski charges a platform fee, which is shown before you pay.
          </li>
          <li>
            Payments are processed by our payment provider. Aski may hold a payment (escrow) until
            the work is delivered or the session takes place, and then releases it to the tutor
            after deducting the platform fee.
          </li>
          <li>
            Tutors can withdraw their available earnings to the payout account they give us. You
            are responsible for any taxes on money you earn through Aski.
          </li>
          <li>
            If something goes wrong with an assignment, a session or a payment, contact us or use
            the report feature. We will look at the information from both sides and may refund
            the student or release the payment to the tutor, as we reasonably decide.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection id="your-content" title="5. Your content">
        <p>
          You keep ownership of the content you post on Aski, such as assignment details, files,
          messages and reviews. You give Aski permission to store, display and share that content
          as needed to run Aski, for example to show your assignment to tutors. You confirm that
          you have the right to share everything you upload.
        </p>
      </LegalSection>

      <LegalSection id="acceptable-use" title="6. Things you must not do">
        <LegalList>
          <li>Break the law or help anyone else break it.</li>
          <li>Harass, threaten, abuse or discriminate against other people.</li>
          <li>Pretend to be someone else or give false information about yourself.</li>
          <li>Post fake reviews, spam or content you do not have the right to share.</li>
          <li>
            Upload viruses or harmful code, or try to access other people&apos;s accounts or parts
            of Aski you are not allowed to use.
          </li>
          <li>Copy or collect data from Aski with bots or other automated tools.</li>
        </LegalList>
      </LegalSection>

      <LegalSection id="suspension" title="7. Suspending or closing accounts">
        <p>
          We may suspend or close an account that breaks these Terms or puts other users or Aski
          at risk. You can stop using Aski at any time, and you can ask us to delete your account
          by emailing <MailLink />.
        </p>
      </LegalSection>

      <LegalSection id="disclaimers" title="8. Disclaimers">
        <p>
          Aski is provided &quot;as is&quot; and &quot;as available&quot;. We do our best to keep
          it running smoothly, but we do not promise that it will always be available or free of
          errors, and we do not guarantee any particular grades or results.
        </p>
      </LegalSection>

      <LegalSection id="liability" title="9. Limitation of liability">
        <p>
          To the extent the law allows, Aski is not liable for any indirect, incidental or
          consequential losses, or for lost profits, data or opportunities, that come from your
          use of Aski. To the extent the law allows, our total liability to you for any claim is
          limited to the fees you paid to Aski in the 12 months before the claim. Nothing in these
          Terms limits any rights you have under the law that cannot be limited.
        </p>
      </LegalSection>

      <LegalSection id="changes" title="10. Changes to these Terms">
        <p>
          We may update these Terms from time to time. When we do, we will change the &quot;Last
          updated&quot; date at the top. If the changes are significant, we will also let you know
          by email or on Aski. If you keep using Aski after the changes take effect, you accept the
          updated Terms.
        </p>
      </LegalSection>

      <LegalSection id="contact" title="11. Contact us">
        <p>If you have questions about these Terms, email us at <MailLink />.</p>
      </LegalSection>
    </LegalPage>
  );
}
