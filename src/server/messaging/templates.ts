import { brand, LEGAL_DISCLAIMER } from "@/config/brand";
import { formatDate } from "@/lib/format";
import type { WhatsAppTemplate } from "./types";

export interface Rendered {
  subject: string;
  text: string;
  html: string;
  short: string;
  whatsapp?: WhatsAppTemplate;
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function layout(title: string, paragraphs: string[], cta?: { label: string; url: string }, footerNote?: string): string {
  const body = paragraphs.map((p) => `<p style="margin:0 0 14px;line-height:1.6">${p}</p>`).join("");
  const button = cta
    ? `<p style="margin:24px 0"><a href="${esc(cta.url)}" style="display:inline-block;background:#8B1A2B;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:500">${esc(cta.label)}</a></p>
       <p style="margin:0 0 14px;font-size:13px;color:#71717A">If the button doesn't work, copy this link into your browser:<br><span style="word-break:break-all">${esc(cta.url)}</span></p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#FAFAFA;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#09090B">
  <div style="max-width:560px;margin:0 auto;padding:28px 20px">
    <p style="font-size:20px;font-weight:600;letter-spacing:-0.02em;margin:0 0 20px">My<span style="color:#8B1A2B">Will</span>App</p>
    <div style="background:#ffffff;border:1px solid #E4E4E7;border-radius:12px;padding:24px">
      <h1 style="font-size:20px;font-weight:600;letter-spacing:-0.02em;margin:0 0 16px">${esc(title)}</h1>
      ${body}${button}
    </div>
    <p style="font-size:12px;color:#71717A;line-height:1.5;margin:18px 4px 0">${footerNote ? esc(footerNote) + "<br><br>" : ""}${esc(LEGAL_DISCLAIMER)}<br>Questions? ${esc(brand.supportEmail)}</p>
  </div></body></html>`;
}

function text(title: string, lines: string[], cta?: { label: string; url: string }): string {
  return [title, "", ...lines, ...(cta ? ["", `${cta.label}: ${cta.url}`] : []), "", "—", brand.name, LEGAL_DISCLAIMER].join("\n");
}

export function ownerReminder(p: { name: string; checkinUrl: string; graceEndsAt: Date }): Rendered {
  const title = `Hi ${p.name}, just checking in`;
  const lines = [
    "It's time for your regular MyWillApp check-in.",
    "Tap the button to let us know you're okay. It takes one second and resets your timer.",
    `If we don't hear from you by ${formatDate(p.graceEndsAt)}, your trusted people will be asked to verify and may be given access to your inventory.`,
  ];
  const cta = { label: "I'm okay", url: p.checkinUrl };
  return {
    subject: "Are you okay? Tap to check in",
    text: text(title, lines, cta),
    html: layout(title, lines.map(esc), cta, "This link works once and expires in 14 days."),
    short: `${brand.name}: Hi ${p.name}, time for your check-in. Tap to confirm you're okay: ${p.checkinUrl}`,
    whatsapp: { name: "checkin_reminder", params: [p.name, p.checkinUrl] },
  };
}

export function ownerWarning(p: { name: string; checkinUrl: string; graceEndsAt: Date }): Rendered {
  const title = `${p.name}, please check in soon`;
  const lines = [
    "We haven't heard from you in a while and your grace period is nearly over.",
    `If you don't check in by ${formatDate(p.graceEndsAt)}, we will start the verification process with your trusted people.`,
    "If you're okay, one tap is all it takes.",
  ];
  const cta = { label: "I'm okay", url: p.checkinUrl };
  return {
    subject: `Please check in before ${formatDate(p.graceEndsAt)}`,
    text: text(title, lines, cta),
    html: layout(title, lines.map(esc), cta, "This link works once and expires in 14 days."),
    short: `${brand.name}: ${p.name}, please check in before ${formatDate(p.graceEndsAt)}. Tap: ${p.checkinUrl}`,
    whatsapp: { name: "checkin_warning", params: [p.name, formatDate(p.graceEndsAt), p.checkinUrl] },
  };
}

export function trusteeUnreachable(p: { trusteeName: string; ownerName: string }): Rendered {
  const title = `Please check on ${p.ownerName}`;
  const lines = [
    `Hi ${p.trusteeName}, ${p.ownerName} named you as a trusted person on ${brand.name}.`,
    `${p.ownerName} hasn't responded to our check-ins for some time and may be unreachable.`,
    `Please try to contact them. If they're fine, ask them to open ${brand.name} and tap "I'm okay".`,
    "You don't need to do anything else right now.",
  ];
  return {
    subject: `Please check on ${p.ownerName}`,
    text: text(title, lines),
    html: layout(title, lines.map(esc)),
    short: `${brand.name}: ${p.ownerName} hasn't responded to check-ins and may be unreachable. Please try to contact them.`,
  };
}

export function trusteeReleaseLink(p: { trusteeName: string; ownerName: string; releaseUrl: string }): Rendered {
  const title = `A message about ${p.ownerName}`;
  const lines = [
    `Hi ${p.trusteeName}, ${p.ownerName} chose you as a trusted person on ${brand.name}.`,
    `${p.ownerName} has not responded to our check-ins for the full period they set. We're sorry to be reaching out with this.`,
    "If you believe they are no longer able to respond, you can start a short verification. You'll answer questions they set up and share supporting documents. Our team reviews every request.",
    "Every attempt is logged and the owner is notified.",
  ];
  const cta = { label: "Start verification", url: p.releaseUrl };
  return {
    subject: `${brand.name}: a message about ${p.ownerName}`,
    text: text(title, lines, cta),
    html: layout(title, lines.map(esc), cta, "This link is personal to you and expires in 30 days. Please don't forward it."),
    short: `${brand.name}: ${p.ownerName} hasn't responded for the full check-in period. If they can no longer respond, start verification: ${p.releaseUrl}`,
  };
}

export function failedReleaseAttempt(p: { recipientName: string; ownerName: string; trusteeName: string; isOwner: boolean }): Rendered {
  const title = "A verification attempt failed";
  const lines = p.isOwner
    ? [
        `Hi ${p.recipientName}, someone using ${p.trusteeName}'s release link answered your security questions incorrectly.`,
        `If you're okay, please sign in to ${brand.name} and tap "I'm okay". That cancels everything immediately.`,
      ]
    : [
        `Hi ${p.recipientName}, a verification attempt on ${p.ownerName}'s ${brand.name} account failed.`,
        "No information was shared. If you didn't expect this, you can ignore it.",
      ];
  return {
    subject: `${brand.name}: a verification attempt failed`,
    text: text(title, lines),
    html: layout(title, lines.map(esc)),
    short: `${brand.name}: a verification attempt on ${p.isOwner ? "your" : `${p.ownerName}'s`} account failed.${p.isOwner ? " If you're okay, open the app and tap I'm okay." : ""}`,
  };
}

export function ownerCheckedIn(p: { trusteeName: string; ownerName: string }): Rendered {
  const title = `${p.ownerName} has checked in`;
  const lines = [
    `Good news, ${p.trusteeName}. ${p.ownerName} has just checked in on ${brand.name}.`,
    "Any verification that was in progress has been cancelled and earlier links no longer work. There's nothing you need to do.",
  ];
  return {
    subject: `${brand.name}: ${p.ownerName} has checked in`,
    text: text(title, lines),
    html: layout(title, lines.map(esc)),
    short: `${brand.name}: good news, ${p.ownerName} has checked in. Any verification in progress has been cancelled.`,
  };
}

export function releaseDecision(p: { trusteeName: string; ownerName: string; approved: boolean }): Rendered {
  const title = p.approved ? "Your request has been approved" : "Your request was not approved";
  const lines = p.approved
    ? [
        `Hi ${p.trusteeName}, our team has reviewed the verification for ${p.ownerName}.`,
        "Open the personal link we sent you earlier to see what they left for their loved ones. It stays open for 6 months. Please handle it with care.",
      ]
    : [
        `Hi ${p.trusteeName}, our team reviewed the verification for ${p.ownerName} and could not approve it.`,
        `If you think this is a mistake, please reply to ${brand.supportEmail}.`,
      ];
  return {
    subject: `${brand.name}: ${title.toLowerCase()}`,
    text: text(title, lines),
    html: layout(title, lines.map(esc)),
    short: `${brand.name}: ${title}. ${p.approved ? "Open your personal link from our earlier message." : ""}`.trim(),
  };
}

export function trusteeInvite(p: { trusteeName: string; ownerName: string; inviteUrl: string }): Rendered {
  const title = `${p.ownerName} trusts you`;
  const lines = [
    `Hi ${p.trusteeName}, ${p.ownerName} would like you to be one of their trusted people on ${brand.name}.`,
    `${brand.name} checks in with ${p.ownerName} every few months. If they ever stop responding, we would contact you to help make sure their loved ones are looked after.`,
    "There is nothing to pay and no account to create. Please let them know if you are happy to help.",
  ];
  const cta = { label: "See the request", url: p.inviteUrl };
  return {
    subject: `${p.ownerName} would like you to be their trusted person`,
    text: text(title, lines, cta),
    html: layout(title, lines.map(esc), cta, "This link is personal to you and expires in 30 days. We will never ask you for money, passwords or bank details."),
    short: `${brand.name}: ${p.ownerName} would like you to be their trusted person. See what it means: ${p.inviteUrl}`,
  };
}

export function inviteAnswered(p: { name: string; trusteeName: string; accepted: boolean; url: string }): Rendered {
  const title = p.accepted ? `${p.trusteeName} said yes` : `${p.trusteeName} can't be your trusted person`;
  const lines = p.accepted
    ? [`Hi ${p.name}, ${p.trusteeName} has agreed to be one of your trusted people.`, "It's a good moment to tell them where you keep your will, if you have one."]
    : [`Hi ${p.name}, ${p.trusteeName} has let us know they can't take this on.`, "Please choose someone else, so your loved ones still have a person to rely on."];
  const cta = { label: "See your trusted people", url: p.url };
  return { subject: `${brand.name}: ${title}`, text: text(title, lines, cta), html: layout(title, lines.map(esc), cta), short: `${brand.name}: ${title}.` };
}

export function reviewReady(p: { url: string }): Rendered {
  const title = "A release request is ready for review";
  const lines = ["Enough trusted people have answered the security questions and shared their documents.", "We promise families a decision within 48 hours."];
  const cta = { label: "Open the review", url: p.url };
  return { subject: `${brand.name}: a release request is ready for review`, text: text(title, lines, cta), html: layout(title, lines.map(esc), cta), short: `${brand.name}: a release request is ready for review.` };
}

export function paymentFailed(p: { name: string; planName: string; url: string }): Rendered {
  const title = "Your payment didn't go through";
  const lines = [`Hi ${p.name}, we couldn't renew your ${p.planName} plan. Paystack will try again.`, "Your check-ins and everything you've recorded are safe. Please check your card, or subscribe again from the Plans page."];
  const cta = { label: "Open Plans", url: p.url };
  return { subject: `${brand.name}: your payment didn't go through`, text: text(title, lines, cta), html: layout(title, lines.map(esc), cta), short: `${brand.name}: your payment didn't go through.` };
}

export function planEnded(p: { name: string; planName: string; url: string }): Rendered {
  const title = `Your ${p.planName} plan has ended`;
  const lines = [
    `Hi ${p.name}, your account is now on the Free plan.`,
    "Nothing has been deleted. Everyone you trust stays on your list, your assets and letters are kept, and we still check in with you by email.",
    "To add more people or assets, you can subscribe again at any time.",
  ];
  const cta = { label: "See plans", url: p.url };
  return { subject: `${brand.name}: your ${p.planName} plan has ended`, text: text(title, lines, cta), html: layout(title, lines.map(esc), cta), short: `${brand.name}: your ${p.planName} plan has ended. Nothing was deleted.` };
}
