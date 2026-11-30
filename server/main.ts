// Start the Online Match server.
//   npm run server          (PORT, default 8787; DATABASE_URL, default file:magica.db)
// Production: DATABASE_URL=libsql://<db>.turso.io DATABASE_AUTH_TOKEN=... (see docs/online.md);
// feedback email: RESEND_API_KEY, FEEDBACK_TO (see server/feedback.ts)

import { openDb } from './db';
import { createApp } from './app';
import { resendMailer } from './feedback';

const port = Number(process.env.PORT ?? 8787);
const db = await openDb();
const mailer = resendMailer();
if (!mailer) console.log('feedback: RESEND_API_KEY / FEEDBACK_TO not set, feedback is only stored');
createApp({ db, mailer }).listen(port, () => console.log(`magica server on :${port}`));
