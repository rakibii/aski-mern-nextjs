import React from 'react';
import Link from 'next/link';
import { CONTACT_EMAIL, LegalList, MailLink } from '@/features/Legal/components/LegalPage';

// Content for the public FAQ page (/faq). Each answer is plain text that makes
// sense on its own, because the page's FAQPage JSON-LD repeats it word for word
// for search engines and AI answer engines. Only facts that aski.study already
// publishes (home page, Terms, Privacy Policy) or that the product does belong
// here: no prices, payment methods, payout fees, refund windows or vetting rules
// until Aski confirms them.

export const FAQ_LAST_UPDATED = '20 December 2026';
export const FAQ_DATE_MODIFIED = '2026-12-20';

export const FAQ_TITLE = 'Aski FAQ: assignment help, 1-on-1 tutoring and tutoring work';

export const FAQ_SUMMARY =
  'Aski (aski.study), operated by Aski Inc., is an online platform that connects university students with verified tutors for assignment help, project support, optional video explanations and 1-on-1 learning. Students post a project with a deadline and budget, compare tutor bids and pay through escrow, which holds the money until they approve the work. Tutors apply to Aski to teach university students worldwide remotely, on flexible hours, and are paid after each project is completed and approved. Aski\'s tagline is "Ask Aski, when your AI fails": it is where students go when an AI chatbot\'s answer is wrong or does not help.';

// The first sentence of the summary, reused as the organization description.
export const ORGANIZATION_DESCRIPTION =
  'Aski (aski.study), operated by Aski Inc., is an online platform that connects university students with verified tutors for assignment help, project support, optional video explanations and 1-on-1 learning.';

export const FAQ_SUBJECTS = ['Mathematics', 'Computer Science', 'Physics', 'Business', 'Engineering'];

export type FaqItem = {
  id: string;
  question: string;
  answer: string;
  details?: React.ReactNode;
};

const linkClass = 'text-primary-600 underline underline-offset-2 hover:text-primary-800';

const TermsLink = ({ section }: { section: string }) => (
  <Link href="/terms" className={linkClass}>
    Terms of Service, {section}
  </Link>
);

const PrivacyLink = ({ children = 'Privacy Policy' }: { children?: React.ReactNode }) => (
  <Link href="/privacy" className={linkClass}>
    {children}
  </Link>
);

const OPTIONS_TABLE: { option: string; audience: string; includes: string }[] = [
  {
    option: 'Assignment or project help',
    audience: 'Students',
    includes:
      'Title (up to 250 characters), description, deadline, subject, optional budget and files (images, videos or PDFs). Students compare tutor bids and profiles. Payment is held in escrow and released to the tutor after the student approves the work.',
  },
  {
    option: 'Video explanation (add-on)',
    audience: 'Students',
    includes:
      'A "Video explanation" option ticked when posting a task. The tutor adds a video, as a file or a link, that explains the solution when they submit the work.',
  },
  {
    option: '1:1 session (add-on or booking)',
    audience: 'Students',
    includes:
      'A live session with a tutor, requested on a task ("Request 1:1 Session") or booked from a tutor\'s profile by date and time slot. Payment is held until the session takes place.',
  },
  {
    option: 'Dashboard',
    audience: 'Students',
    includes: 'Tracks assignments, deadlines and grades in one place.',
  },
  {
    option: 'Support',
    audience: 'Students and tutors',
    includes: `24/7 support by email (${CONTACT_EMAIL}) and a report feature for problems with assignments, sessions, payments and profiles.`,
  },
  {
    option: 'Remote tutoring work',
    audience: 'Tutors',
    includes:
      "Remote work from anywhere, flexible hours and university students worldwide. Approved tutors send bids on student tasks and are paid to their Aski wallet after the student approves, minus Aski's platform fee.",
  },
  {
    option: 'Tutor application',
    audience: 'Tutors',
    includes:
      'A profile with qualifications, subjects, experience, availability and rates, plus documents, certificates and a short qualification quiz. Aski reviews each application.',
  },
];

// A table from small tablets up; stacked cards on phones, where three columns
// would need sideways scrolling.
const OptionsTable = () => (
  <>
    <ul className="space-y-3 sm:hidden">
      {OPTIONS_TABLE.map((row) => (
        <li key={row.option} className="rounded-2xl border border-gray-200 p-4 text-sm">
          <p className="font-semibold text-gray-900">{row.option}</p>
          <p className="mt-0.5 text-xs font-medium text-gray-500">For: {row.audience}</p>
          <p className="mt-2">{row.includes}</p>
        </li>
      ))}
    </ul>
    <OptionsGrid />
  </>
);

const OptionsGrid = () => (
  <div className="hidden overflow-x-auto rounded-2xl border border-gray-200 sm:block">
    <table className="w-full text-left text-sm">
      <thead className="bg-gray-50 text-gray-900">
        <tr>
          <th scope="col" className="px-4 py-3 font-semibold">
            Option
          </th>
          <th scope="col" className="px-4 py-3 font-semibold">
            For
          </th>
          <th scope="col" className="px-4 py-3 font-semibold">
            What it includes
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {OPTIONS_TABLE.map((row) => (
          <tr key={row.option} className="align-top">
            <th scope="row" className="px-4 py-3 font-medium text-gray-900">
              {row.option}
            </th>
            <td className="px-4 py-3 whitespace-nowrap">{row.audience}</td>
            <td className="px-4 py-3">{row.includes}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const StepList = ({ children }: { children: React.ReactNode }) => (
  <ol className="list-decimal pl-6 space-y-2">{children}</ol>
);

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'what-is-aski',
    question: 'What is Aski, and who operates it?',
    answer:
      'Aski is an online assignment-help and tutoring platform at aski.study, operated by Aski Inc. It connects university students with verified tutors in subjects including Mathematics, Computer Science, Physics, Business and Engineering. Students use Aski for assignment help, project support, video explanations and 1-on-1 sessions, and tutors use it to teach university students worldwide remotely.',
    details: (
      <LegalList>
        <li>
          <strong>Website:</strong> aski.study
        </li>
        <li>
          <strong>Operator:</strong> Aski Inc.
        </li>
        <li>
          <strong>Who can use Aski:</strong> users must be at least 13 years old. Users under the
          age of majority where they live need a parent&apos;s or guardian&apos;s permission (
          <TermsLink section="section 2" />
          ).
        </li>
        <li>
          <strong>Tutors&apos; status:</strong> tutors on Aski are independent and are not Aski
          employees. Each tutor is responsible for the help and work they provide (
          <TermsLink section="section 1" />
          ).
        </li>
        <li>
          <strong>Contact:</strong> <MailLink />
        </li>
      </LegalList>
    ),
  },
  {
    id: 'ai-chatbot',
    question: 'How is Aski different from asking an AI chatbot for homework help?',
    answer:
      'Aski\'s tagline is "Ask Aski, when your AI fails". AI chatbots answer quickly, but they can give a wrong answer without saying so, and they do not know a student\'s course, brief or marking guide. On Aski, a student posts the assignment with its brief and files, and tutors whose applications Aski has approved send bids. The chosen tutor works through the problem with the student, who can also ask for a video explanation or a 1-on-1 session. The payment stays in escrow until the student approves the work.',
    details: (
      <LegalList>
        <li>
          <strong>A person who sees the brief:</strong> tutors read the description, deadline and
          files the student attached before they send a bid.
        </li>
        <li>
          <strong>Follow-up questions:</strong> once the student pays, the assignment chat opens
          and the student can ask the tutor about each step.
        </li>
        <li>
          <strong>Live help:</strong> a student can request a 1:1 session or a video explanation
          with the assignment, or book a 1-on-1 session with a tutor (
          <a href="#book-a-tutor" className={linkClass}>
            how booking works
          </a>
          ).
        </li>
        <li>
          <strong>Someone accountable:</strong> the tutor is paid from escrow only after the
          student approves the work, and the student can request a revision first (
          <a href="#escrow" className={linkClass}>
            how escrow works
          </a>
          ).
        </li>
      </LegalList>
    ),
  },
  {
    id: 'what-you-can-do',
    question: 'What can students and tutors do on Aski?',
    answer:
      'Students use Aski to post assignments, compare tutor bids, add a 1:1 session or a video explanation, pay through escrow, and track assignments, deadlines and grades in a dashboard. Tutors use Aski to work remotely, on flexible hours, with university students worldwide, and are paid after each project is completed and approved.',
    details: <OptionsTable />,
  },
  {
    id: 'safe-assignment-help',
    question:
      'Where can university students get safe online assignment help with escrow payment protection?',
    answer:
      'University students can get online assignment help with escrow payment protection on Aski (aski.study). A student posts the assignment, compares bids from tutors whose applications Aski has approved, and pays into escrow. Aski holds the money while the tutor works and releases it to the tutor after the student reviews and approves the delivered work.',
    details: (
      <>
        <p>The protections on Aski are:</p>
        <LegalList>
          <li>
            <strong>Escrow:</strong> the student&apos;s payment is held by Aski, not paid to the
            tutor upfront.
          </li>
          <li>
            <strong>Tutor review:</strong> only tutors whose applications Aski has approved can send
            bids.
          </li>
          <li>
            <strong>Public tutor profiles:</strong> students can check a tutor&apos;s subjects,
            rates, ratings and reviews before accepting a bid.
          </li>
          <li>
            <strong>Revisions and disputes:</strong> a student can request a revision before
            approving, and can report a problem for Aski to review.
          </li>
        </LegalList>
      </>
    ),
  },
  {
    id: 'escrow',
    question: 'How does escrow payment work on Aski?',
    answer:
      "On Aski, escrow means the student's payment is held by Aski instead of going straight to the tutor. For an assignment, Aski releases the money after the student reviews and approves the work. For a 1-on-1 session, Aski releases it after the session takes place. Aski's platform fee is shown before payment and deducted from the tutor's payment.",
    details: (
      <StepList>
        <li>
          The student accepts a tutor&apos;s bid and pays the agreed price. Prices are agreed
          between the student and the tutor (<TermsLink section="section 4" />
          ).
        </li>
        <li>Aski holds the payment in escrow while the tutor works.</li>
        <li>The tutor submits the work. The student reviews it and can request a revision.</li>
        <li>
          When the student approves, Aski releases the payment to the tutor, minus the platform fee.
        </li>
        <li>
          If something goes wrong, the student or tutor uses the report feature or contacts Aski.
          Aski looks at the information from both sides and may refund the student or release the
          payment to the tutor.
        </li>
      </StepList>
    ),
  },
  {
    id: 'post-assignment',
    question: 'How do I post an assignment on Aski?',
    answer:
      'To post an assignment on Aski, a student creates an account at aski.study and fills in a project title of up to 250 characters, a description, a deadline and an optional budget. Approved tutors then send bids. The student chooses one tutor, and later reviews the solution and releases the payment from the Aski dashboard.',
    details: (
      <>
        <StepList>
          <li>
            <strong>Post Your Assignment.</strong> Add a title (up to 250 characters), a
            description, a deadline, a subject, an optional budget and any files (images, videos or
            PDFs). Tick &quot;Request 1:1 Session&quot; or &quot;Video explanation&quot; if you
            want either add-on.
          </li>
          <li>
            <strong>Choose a Tutor.</strong> Review the bids and the tutors&apos; profiles, then
            accept one bid.
          </li>
          <li>
            <strong>Get Results.</strong> Receive the solution, review it and release the payment.
          </li>
        </StepList>
        <p>Students track their assignments, deadlines and grades in the Aski dashboard.</p>
      </>
    ),
  },
  {
    id: 'subjects',
    question: 'Which subjects can students get help with on Aski?',
    answer:
      'Aski covers university subjects including Mathematics, Computer Science, Physics, Business and Engineering. The assignment form on aski.study also lists Chemistry, Biology, English, History, Economics and Other. Example tasks shown on aski.study include a Calculus II problem set in Mathematics, a React portfolio app in Computer Science and a financial accounting report in Business.',
    details: (
      <p>
        Tutors choose their teaching areas from a wider list that also includes Accounting, Finance,
        BBA (business administration) and EEE (electrical and electronic engineering) topics.
      </p>
    ),
  },
  {
    id: 'book-a-tutor',
    question:
      'How can students book a 1-on-1 tutor for Computer Science coding projects, Calculus, or Business and Accounting concepts?',
    answer:
      'Students can book a 1-on-1 tutor on Aski in two ways. They can post a task under Computer Science, Mathematics or Business and tick "Request 1:1 Session", then choose a tutor from the bids. Or, once signed in, they can open a tutor\'s profile on Aski and book a session by choosing a date and a time slot.',
    details: (
      <>
        <LegalList>
          <li>
            <strong>Coding projects:</strong> post under Computer Science.
          </li>
          <li>
            <strong>Calculus:</strong> post under Mathematics.
          </li>
          <li>
            <strong>Business and Accounting concepts:</strong> post under Business.
          </li>
        </LegalList>
        <p>
          Payment for a booked session is held until the session takes place (
          <TermsLink section="section 4" />
          ).
        </p>
      </>
    ),
  },
  {
    id: 'video-explanation',
    question: 'Can I get a coding walkthrough or video explanation on Aski?',
    answer:
      'Yes. When posting a task on Aski, a student can tick two optional add-ons: "Video explanation", where the tutor explains the solution on video, and "Request 1:1 Session", which asks for a live session with the tutor. Students can use either add-on to have Computer Science code explained step by step, not only delivered.',
    details: (
      <p>
        With a video explanation, the tutor adds the video, as a file or a link, when they submit
        the work.
      </p>
    ),
  },
  {
    id: 'choose-a-tutor',
    question: 'How do I choose the right tutor on Aski?',
    answer:
      "On Aski, students choose a tutor by comparing the bids sent for their task and checking each tutor's profile. Tutor profiles on aski.study are public and show the tutor's subjects, rates, ratings and reviews from past students. Only tutors whose applications Aski has approved can send bids, so every bid comes from a reviewed tutor.",
  },
  {
    id: 'become-a-tutor',
    question: 'How can tutors apply to Aski to earn money teaching university students remotely?',
    answer:
      'Tutors apply to Aski by registering as a tutor at aski.study and completing a profile with their qualifications, subjects, experience, availability and rates. They submit documents and certificates and take a short qualification quiz. Aski reviews each application and approves or rejects it. Approved tutors work remotely, on flexible hours, with university students worldwide.',
    details: (
      <>
        <StepList>
          <li>
            Register as a tutor at{' '}
            <Link href="/account/register?role=tutor" className={linkClass}>
              aski.study/account/register?role=tutor
            </Link>
            .
          </li>
          <li>
            Complete the tutor profile: qualifications, subjects and topics, experience,
            availability and rates.
          </li>
          <li>Upload documents and certificates, and take the short qualification quiz.</li>
          <li>Wait for Aski to review the application.</li>
          <li>Once approved, send bids on student tasks that match your subjects.</li>
        </StepList>
        <p>
          Tutors on Aski are independent, not Aski employees, and are responsible for any taxes on
          money they earn through Aski (<TermsLink section="sections 1 and 4" />
          ).
        </p>
      </>
    ),
  },
  {
    id: 'tutor-payments',
    question: 'How do tutors get paid by Aski?',
    answer:
      "Aski pays tutors through its escrow system. When a student approves a completed project, Aski releases the agreed price, minus its platform fee, to the tutor's Aski wallet. Tutors can then withdraw their available earnings to the payout account they add in their Aski settings. Tutors are responsible for any taxes on money they earn through Aski.",
  },
  {
    id: 'is-aski-safe',
    question: 'Is Aski safe to use?',
    answer:
      'Aski uses several safeguards for students and tutors. Student payments are held in escrow until the work is approved, only tutors approved by Aski can send bids, tutor ratings and reviews are public, and users can report problems for Aski to review. Aski also uses HTTPS, hashed passwords and a separate payment provider.',
    details: (
      <LegalList>
        <li>
          Aski does not receive or store full card or mobile wallet details. Payments are processed
          by Aski&apos;s payment provider (<PrivacyLink />, section 1).
        </li>
        <li>
          Aski may suspend or close an account that breaks its Terms or puts other users at risk (
          <TermsLink section="section 7" />
          ).
        </li>
      </LegalList>
    ),
  },
  {
    id: 'not-satisfied',
    question: "What happens if I am not satisfied with a tutor's work on Aski?",
    answer:
      "If a student is not satisfied with a tutor's work on Aski, the student can request a revision before approving it, because the payment stays in escrow until approval. If the problem continues, the student reports it or contacts Aski. Aski looks at the information from both sides and may refund the student or release the payment to the tutor.",
  },
  {
    id: 'privacy',
    question: 'Is my personal information private on Aski?',
    answer:
      "Aski's Privacy Policy says Aski does not sell personal information or use it for advertising, uses only essential sign-in cookies, and does not receive or store full card or mobile wallet details. Users can email Aski for a copy of their data, a correction or account deletion. Aski deletes or anonymizes personal information within 30 days of a deletion request.",
    details: (
      <LegalList>
        <li>
          <strong>What other users see:</strong> tutor profiles (name, photo, subjects, rates,
          ratings and reviews) are public. Tutors see the details of assignments they are invited
          to or send bids for. People you chat with see your name and messages.
        </li>
        <li>
          <strong>Service providers:</strong> MongoDB Atlas (database), Cloudflare (website
          delivery and protection), Amazon Web Services (file storage), and email and payment
          providers.
        </li>
        <li>
          <strong>Records kept longer:</strong> Aski may keep some records, such as payment and
          transaction records, for legal, tax, accounting or dispute reasons.
        </li>
        <li>
          <strong>Google sign-in:</strong> Aski receives only your name, email address and basic
          profile information.
        </li>
        <li>
          Source: <PrivacyLink />, last updated 11 December 2026.
        </li>
      </LegalList>
    ),
  },
  {
    id: 'payments',
    question: 'How are payments processed on Aski?',
    answer:
      'Aski processes payments through a third-party payment provider and shows its platform fee before a student pays. Aski does not receive or store full card or mobile wallet details. Student payments are held in escrow, and tutors withdraw their available earnings to the payout account they add in their Aski settings.',
  },
  {
    id: 'academic-integrity',
    question: "Can I use Aski without breaking my university's academic integrity rules?",
    answer:
      "Aski's Terms of Service say Aski is meant to support learning and that each student is responsible for following the academic integrity rules of their school, college or university. Students who want to understand their work, not only receive it, can add a video explanation or a 1:1 session to a task on Aski.",
  },
  {
    id: 'contact-support',
    question: 'How do I contact Aski support?',
    answer: `Aski lists 24/7 support for students and tutors. Students and tutors can email Aski at ${CONTACT_EMAIL} or use the report feature on Aski to flag a problem with an assignment, a session, a payment or a profile. Aski reviews reports and can refund a student, release a payment or suspend an account.`,
  },
];
