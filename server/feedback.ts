// Feedback from the game's Feedback form, emailed to the game's maker through Resend
// (https://resend.com). Configured on the server only, never in the game:
//   RESEND_API_KEY  the Resend API key
//   FEEDBACK_TO     where feedback goes (without a domain of your own, Resend sends
//                   only to the address of your Resend account)
//   FEEDBACK_FROM   optional sender (default: Resend's test sender)
// Without both, feedback is only stored in the database.

export const FEEDBACK_KINDS = ['bug', 'idea', 'other'] as const;

export interface Email {
  subject: string;
  text: string;
  replyTo: string | null;
  attachment: { filename: string; content: string } | null;
}

/** Sends one email; true when it was accepted. */
export type Mailer = (m: Email) => Promise<boolean>;

/** The email for one feedback message. */
export function feedbackEmail(f: { id: number; kind: string; message: string; replyTo: string | null; meta: string | null; replay: string | null }): Email {
  const first = f.message.split('\n')[0].slice(0, 60);
  const lines = [f.message, '', '—', `Type: ${f.kind}`, `Reply to: ${f.replyTo ?? '(none given)'}`, `Details: ${f.meta ?? '(none)'}`, `Feedback #${f.id}`];
  return {
    subject: `[magica ${f.kind}] ${first}`,
    text: lines.join('\n'),
    replyTo: f.replyTo,
    attachment: f.replay ? { filename: `magica-replay-${f.id}.json`, content: Buffer.from(f.replay, 'utf8').toString('base64') } : null,
  };
}

/** A Mailer that sends through Resend, or null when the server isn't configured for it. */
export function resendMailer(env: Record<string, string | undefined> = process.env, fetchImpl: typeof fetch = fetch): Mailer | null {
  const key = env.RESEND_API_KEY;
  const to = env.FEEDBACK_TO;
  if (!key || !to) return null;
  const from = env.FEEDBACK_FROM ?? 'magica feedback <onboarding@resend.dev>';
  return async (m) => {
    const res = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [to],
        subject: m.subject,
        text: m.text,
        ...(m.replyTo ? { reply_to: m.replyTo } : {}),
        ...(m.attachment ? { attachments: [m.attachment] } : {}),
      }),
    });
    if (!res.ok) console.error('Resend refused the feedback email', res.status, await res.text().catch(() => ''));
    return res.ok;
  };
}
