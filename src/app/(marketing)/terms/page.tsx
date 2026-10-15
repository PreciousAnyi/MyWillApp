import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/site/legal-page";
import { brand, LEGAL_DISCLAIMER } from "@/config/brand";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: `The terms for using ${brand.name}.`,
};

const email = <a href={`mailto:${brand.supportEmail}`} className="font-semibold text-primary-ink underline">{brand.supportEmail}</a>;

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      updated="15 October 2026"
      intro={<p>These terms are an agreement between you and {brand.name}. By creating an account you agree to them. Please read them carefully.</p>}
      sections={[
        {
          heading: "Not a legal will",
          body: (
            <>
              <p><strong>{LEGAL_DISCLAIMER}</strong></p>
              <p>{brand.name} helps your loved ones find your assets. It does not transfer ownership of anything, and what you record here does not override a will, the law of succession, or a court order.</p>
            </>
          ),
        },
        {
          heading: "Who can use it",
          body: <p>You must be at least 18 years old and able to enter a binding agreement. You are responsible for keeping your login details safe and for everything done through your account.</p>,
        },
        {
          heading: "What you record",
          body: (
            <ul>
              <li>Only record assets and information you are entitled to share.</li>
              <li>Never enter PINs, passwords, full card numbers, BVNs or other secret credentials. Record where an asset is, not the keys to it.</li>
              <li>Only add people as trusted people if you are happy for us to contact them about your account.</li>
              <li>Keep your records up to date. We cannot check whether what you record is accurate.</li>
            </ul>
          ),
        },
        {
          heading: "Check-ins and release",
          body: (
            <>
              <p>We remind you to check in on the schedule you choose. If you don&apos;t respond within the period you set, we contact your trusted people. They must pass verification and our team must approve the request before anyone sees your records.</p>
              <p>Checking in at any time cancels the process. Please make sure your contact details are correct and that you respond to reminders. We are not responsible for a release that happens because you did not respond, or for a release that is delayed because of incorrect details.</p>
            </>
          ),
        },
        {
          heading: "Plans and payment",
          body: (
            <p>
              The Free plan is free. Paid plans are billed monthly or yearly at the prices shown on our <Link href="/#pricing" className="font-semibold text-primary-ink underline">pricing section</Link>.
              We will tell you before we change prices. If a paid plan ends, your existing records stay, but you may not be able to add more than the Free plan allows.
            </p>
          ),
        },
        {
          heading: "Acceptable use",
          body: (
            <ul>
              <li>Don&apos;t use {brand.name} to deceive, defraud or harm anyone, or to get access to someone else&apos;s assets.</li>
              <li>Don&apos;t try to break, overload or get around the security of the service.</li>
              <li>Don&apos;t upload unlawful content or documents you have no right to share.</li>
            </ul>
          ),
        },
        {
          heading: "Ending your account",
          body: <p>You can delete your account at any time from Settings, which permanently deletes your data. We may suspend or close accounts that break these terms or put others at risk, and will tell you why where we can.</p>,
        },
        {
          heading: "Our responsibility",
          body: (
            <>
              <p>We work hard to keep {brand.name} available and secure, but we provide it &quot;as is&quot; and cannot promise it will always be uninterrupted or error-free. Messages can fail to arrive because of phone networks or email providers outside our control.</p>
              <p>As far as the law allows, we are not liable for indirect losses, or for losses caused by information you recorded, by your trusted people, or by financial institutions. Nothing in these terms limits rights you have under Nigerian consumer protection law.</p>
            </>
          ),
        },
        {
          heading: "Privacy",
          body: <p>Our <Link href="/privacy" className="font-semibold text-primary-ink underline">Privacy Policy</Link> explains how we handle your information.</p>,
        },
        {
          heading: "Changes and governing law",
          body: <p>We may update these terms. If changes are important, we will tell you before they take effect. These terms are governed by the laws of the Federal Republic of Nigeria.</p>,
        },
        {
          heading: "Contact us",
          body: <p>Questions about these terms? Email {email}.</p>,
        },
      ]}
    />
  );
}
