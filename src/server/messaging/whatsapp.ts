import type { SendResult, ShortMessage, WhatsAppProvider } from "./types";

/**
 * DISABLED BY DEFAULT. Documented stub for the Meta WhatsApp Cloud API.
 *
 * To go live (see docs/ROADMAP.md):
 *  1. Create a Meta Business app, add the WhatsApp product, verify a phone number.
 *  2. Get a permanent access token and the phone-number ID.
 *  3. Create and get approval for message TEMPLATES ("checkin_reminder", "trustee_alert").
 *     Business-initiated messages outside a 24h window must use approved templates.
 *  4. Implement sendWhatsApp() as:
 *       POST https://graph.facebook.com/v21.0/{PHONE_NUMBER_ID}/messages
 *       Authorization: Bearer {TOKEN}
 *       { messaging_product: "whatsapp", to, type: "template",
 *         template: { name, language: { code: "en" }, components: [...] } }
 *  5. Set WHATSAPP_ENABLED=true.
 *
 * Until then the engine skips WhatsApp and logs the send as "skipped".
 */
export class MetaWhatsAppProvider implements WhatsAppProvider {
  readonly name = "meta-whatsapp";

  async sendWhatsApp(_msg: ShortMessage): Promise<SendResult> {
    throw new Error("WhatsApp delivery is not enabled yet. See src/server/messaging/whatsapp.ts.");
  }
}
