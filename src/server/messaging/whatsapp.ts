import type { SendResult, ShortMessage, WhatsAppProvider } from "./types";

/**
 * Meta WhatsApp Cloud API (https://developers.facebook.com/docs/whatsapp/cloud-api).
 *
 * Meta only delivers messages a business starts when they use an approved template.
 * Create these two in WhatsApp Manager (category: Utility, language: WHATSAPP_TEMPLATE_LANG):
 *
 *   checkin_reminder  "Hi {{1}}, it's time for your MyWillApp check-in. Tap to confirm you're okay: {{2}} This link works once."
 *   checkin_warning   "{{1}}, please check in before {{2}}. If you're okay, one tap is all it takes: {{3}} This link works once."
 *
 * Then set WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ENABLED=true.
 * Until all three are set the engine skips WhatsApp and logs the send as "skipped".
 */
export class MetaWhatsAppProvider implements WhatsAppProvider {
  readonly name = "meta-whatsapp";

  constructor(private readonly config: { token: string; phoneNumberId: string; version: string; language: string }) {}

  async sendWhatsApp(msg: ShortMessage): Promise<SendResult> {
    if (!msg.template) throw new Error("WhatsApp messages need an approved template");
    const { token, phoneNumberId, version, language } = this.config;
    const res = await fetch(`https://graph.facebook.com/${version}/${phoneNumberId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: msg.to.replace(/^\+/, ""),
        type: "template",
        template: {
          name: msg.template.name,
          language: { code: language },
          components: [{ type: "body", parameters: msg.template.params.map((text) => ({ type: "text", text })) }],
        },
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await res.json().catch(() => null)) as { messages?: Array<{ id: string }>; error?: { code?: number; message?: string } } | null;
    if (!res.ok || !body?.messages?.[0]) {
      throw new Error(`WhatsApp ${res.status}: ${body?.error?.message ?? "no message id"}`.slice(0, 200));
    }
    return { providerMessageId: body.messages[0].id };
  }
}
