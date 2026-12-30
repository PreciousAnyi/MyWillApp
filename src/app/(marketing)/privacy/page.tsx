import type { Metadata } from "next";
import { LegalPage } from "@/components/site/legal-page";
import { brand } from "@/config/brand";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `How ${brand.name} collects, protects and uses your information.`,
};

const email = <a href={`mailto:${brand.supportEmail}`} className="font-semibold text-primary-ink underline">{brand.supportEmail}</a>;

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="30 December 2026"
      intro={
        <p>
          {brand.name} helps you record where your assets are and choose trusted people who can access that record if you stop responding to our check-ins.
          Because this information is sensitive, we collect as little as we can, protect it carefully, and never sell it. This policy explains what we collect,
          why, and the choices you have. We follow the Nigeria Data Protection Act 2023.
        </p>
      }
      sections={[
        {
          heading: "Information we collect",
          body: (
            <>
              <p><strong>Your account:</strong> your name, email address and, if you add it, your phone number. If you sign in with Google, we receive only your name, email address and profile picture from Google. We never see your Google password.</p>
              <p><strong>Your asset records:</strong> what you choose to write about your assets, such as the bank or platform, a hint for identifying it, its estimated value, location, notes for your loved ones, and any supporting documents you upload. We ask you never to enter PINs, passwords, full card numbers or BVNs, and we block card numbers we detect.</p>
              <p><strong>Your trusted people:</strong> the names, relationships, phone numbers and email addresses of the people you choose, and which assets each person should receive.</p>
              <p><strong>Letters and final wishes:</strong> what you write for the people you love, and who each letter is for.</p>
              <p><strong>Security questions:</strong> the questions you set and your answers. Answers are stored only as one-way scrambled codes (hashes), so nobody, including us, can read them.</p>
              <p><strong>Check-in activity:</strong> when you check in and the reminders we send you.</p>
              <p><strong>Verification documents:</strong> if your trusted people request access, the photos and documents they upload so our team can confirm what has happened.</p>
              <p><strong>Payments:</strong> if you choose a paid plan, Paystack takes your payment. We keep your plan, its dates and a payment reference. We never see or store your card.</p>
              <p><strong>Technical information:</strong> IP address, browser type and the time of important actions, kept in a security log to protect your account.</p>
            </>
          ),
        },
        {
          heading: "How we use it",
          body: (
            <ul>
              <li>To run your account and show you your own records.</li>
              <li>To send check-in reminders by email and, on paid plans, SMS or WhatsApp.</li>
              <li>To contact your trusted people if you stop responding for the period you chose.</li>
              <li>To verify a release request before anyone sees your records.</li>
              <li>To keep the service secure, prevent misuse and meet our legal obligations.</li>
            </ul>
          ),
        },
        {
          heading: "Who can see your records",
          body: (
            <>
              <p>Only you, while you are active. If you ask someone whether they are willing to be a trusted person, we tell them your name and what the role means, and nothing about what you have. Your trusted people see nothing about your assets, letters or wishes until all of these have happened: you stopped responding for the full period you set, they answered your security questions, they provided supporting documents, and our team approved the request.</p>
              <p>Even then, each person sees only the assets and letters you left to them, and beneficiaries see your final wishes. If you check in at any point, the process is cancelled and their access links stop working.</p>
              <p>Our review team can see verification documents but cannot read your encrypted notes outside the release process. Every access is recorded in a security log.</p>
            </>
          ),
        },
        {
          heading: "How we protect it",
          body: (
            <ul>
              <li>Your asset details, notes, letters, final wishes and uploaded documents are encrypted before they are stored (AES-256).</li>
              <li>You can add two-step sign-in, so a password alone is not enough to open your account.</li>
              <li>Security answers are hashed with Argon2id and cannot be reversed.</li>
              <li>Documents are kept in private storage that is never publicly accessible.</li>
              <li>All connections use HTTPS. Release links are single-purpose and expire.</li>
            </ul>
          ),
        },
        {
          heading: "Services we rely on",
          body: (
            <>
              <p>We use trusted providers to run {brand.name}. They process data only on our instructions:</p>
              <ul>
                <li><strong>Contabo</strong>: the server that holds the website, database and files, in Germany.</li>
                <li><strong>Amazon Web Services</strong>: encrypted backup copies, in Ireland.</li>
                <li><strong>Google</strong>: optional sign-in.</li>
                <li><strong>Paystack</strong>: payments for paid plans.</li>
                <li><strong>Email, SMS and WhatsApp providers</strong>: to deliver reminders and alerts.</li>
              </ul>
              <p>Because some of these providers are outside Nigeria, your data may be transferred abroad. We only use providers with appropriate safeguards, as the Nigeria Data Protection Act requires.</p>
            </>
          ),
        },
        {
          heading: "We never sell your data",
          body: <p>We do not sell, rent or share your information for advertising. We do not use advertising trackers.</p>,
        },
        {
          heading: "How long we keep it",
          body: (
            <p>
              We keep your information while your account is open. When you delete your account, your profile, assets, letters, final wishes, documents, trusted people, security questions
              and check-in history are permanently deleted straight away. Encrypted backups that still contain them are deleted automatically within 40 days. We keep a security log of important account actions to protect against fraud and to
              investigate disputes. It records what happened and when, and does not contain your asset details or notes.
            </p>
          ),
        },
        {
          heading: "Your rights",
          body: (
            <>
              <p>You can, at any time:</p>
              <ul>
                <li>See and correct your information in the app.</li>
                <li>Download a copy of your data from Settings.</li>
                <li>Delete your account and all your data from Settings.</li>
                <li>Ask us any question about your data, or object to how we use it.</li>
              </ul>
              <p>Contact us at {email}. You can also complain to the Nigeria Data Protection Commission.</p>
            </>
          ),
        },
        {
          heading: "Children",
          body: <p>{brand.name} is for adults aged 18 and over. We do not knowingly collect information from children.</p>,
        },
        {
          heading: "Changes to this policy",
          body: <p>If we make important changes, we will tell you by email or in the app before they take effect. The date at the top shows the latest version.</p>,
        },
        {
          heading: "Contact us",
          body: <p>Questions about privacy? Email {email}.</p>,
        },
      ]}
    />
  );
}
