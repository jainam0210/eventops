const nodemailer = require('nodemailer');

/**
 * Email Service Utility
 *
 * Uses nodemailer to send transactional emails.  If SMTP credentials
 * are not configured in the environment the service falls back to a
 * console logger so that development / testing is never blocked.
 *
 * Required env vars for real email delivery:
 *   SMTP_USER, SMTP_PASS (Gmail App Password)
 *
 * If any of those are missing the service will log the email to the
 * console instead of sending it over the wire.
 *
 * ─── Inline QR code via CID ─────────────────────────────────────
 * Instead of embedding the raw Base64 data-URL in the HTML body
 * (which many email clients strip), we use Nodemailer's `attachments`
 * array with a Content-ID (cid).  The HTML body references the image
 * as `<img src="cid:ticket-qrcode">`.  This approach is compatible
 * with Gmail, Outlook, Apple Mail, and most modern email clients.
 */

/* ── Determine mode ───────────────────────────────────────────────── */
const SMTP_CONFIGURED =
  process.env.SMTP_USER &&
  process.env.SMTP_PASS;

let transporter = null;

if (SMTP_CONFIGURED) {
  transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
  console.log('📧 Email service: Gmail transport configured');
} else {
  console.log('📧 Email service: SMTP not configured – using console logger');
}

/* ── Helpers ──────────────────────────────────────────────────────── */

/**
 * Extract the raw Base64 string from a data-URL.
 *
 * Input :  "data:image/png;base64,iVBORw0KGgo..."
 * Output:  Buffer from "iVBORw0KGgo..."
 *
 * If the string is already raw Base64 (no data: prefix) it is
 * returned as-is after wrapping in a Buffer.
 */
const dataUrlToBuffer = (dataUrl) => {
  if (!dataUrl) return null;
  const match = dataUrl.match(/^data:[^;]+;base64,(.+)$/);
  const raw = match ? match[1] : dataUrl;
  return Buffer.from(raw, 'base64');
};

/* ── Public API ───────────────────────────────────────────────────── */

/**
 * Send a ticket confirmation email with the QR code embedded inline.
 *
 * IMPORTANT (Vercel Deployment Rule):
 *   This function MUST be called with `await` inside an async handler.
 *   Do NOT use fire-and-forget (.catch) or callbacks — serverless
 *   platforms will terminate the function before the email is sent.
 *
 * @param {string} userEmail     – Recipient email address
 * @param {Object} eventDetails  – { name, startDate, type }
 * @param {string} ticketId      – UUID v4 ticket identifier
 * @param {string} qrCodeBase64  – Base64 data-URL of the QR image
 * @param {Object} [extra]       – Optional overrides
 * @param {string} [extra.userName]    – Display name (default: "Participant")
 * @param {string} [extra.eventDate]   – Formatted date string
 * @param {number} [extra.totalAmount] – Amount paid
 * @returns {Promise<void>}
 */
const sendTicketEmail = async (userEmail, eventDetails, ticketId, qrCodeBase64, extra = {}) => {
  const eventName = eventDetails.name || 'Event';
  const isMerchandise = eventDetails.type === 'merchandise';
  const userName = extra.userName || 'Participant';
  const eventDate = extra.eventDate || (eventDetails.startDate
    ? new Date(eventDetails.startDate).toLocaleDateString('en-IN', {
        day: 'numeric', month: 'long', year: 'numeric',
      })
    : 'TBD');
  const totalAmount = extra.totalAmount || 0;

  const subject = isMerchandise
    ? `🛍️ Payment Confirmed – ${eventName}`
    : `🎟️ Registration Confirmed – ${eventName}`;

  const headingText = isMerchandise ? 'Payment Confirmed! 🛍️' : 'Registration Confirmed! 🎉';
  const bodyText = isMerchandise
    ? `Your payment for <strong>${eventName}</strong> has been approved.`
    : `You have successfully registered for <strong>${eventName}</strong>.`;

  // ── HTML body — QR referenced via CID ───────────────────────────
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; background: #f7fafc; padding: 32px;">
      <div style="background: linear-gradient(135deg, #667eea, #764ba2); padding: 24px 32px; border-radius: 12px 12px 0 0;">
        <h1 style="color: white; margin: 0; font-size: 24px;">${headingText}</h1>
      </div>
      <div style="background: white; padding: 32px; border-radius: 0 0 12px 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.08);">
        <p style="font-size: 16px; color: #2d3748;">Hi <strong>${userName}</strong>,</p>
        <p style="font-size: 15px; color: #4a5568;">
          ${bodyText}
        </p>

        <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
          <tr>
            <td style="padding: 8px 12px; font-weight: 600; color: #2d3748; border-bottom: 1px solid #e2e8f0;">Ticket ID</td>
            <td style="padding: 8px 12px; color: #4a5568; border-bottom: 1px solid #e2e8f0; font-family: monospace;">${ticketId}</td>
          </tr>
          <tr>
            <td style="padding: 8px 12px; font-weight: 600; color: #2d3748; border-bottom: 1px solid #e2e8f0;">Event Date</td>
            <td style="padding: 8px 12px; color: #4a5568; border-bottom: 1px solid #e2e8f0;">${eventDate}</td>
          </tr>
          ${totalAmount > 0 ? `
          <tr>
            <td style="padding: 8px 12px; font-weight: 600; color: #2d3748; border-bottom: 1px solid #e2e8f0;">Amount Paid</td>
            <td style="padding: 8px 12px; color: #4a5568; border-bottom: 1px solid #e2e8f0;">₹${totalAmount}</td>
          </tr>` : ''}
        </table>

        <div style="text-align: center; margin: 24px 0;">
          <p style="font-size: 14px; color: #718096; margin-bottom: 12px;">Your entry QR code:</p>
          <img src="cid:ticket-qrcode" alt="QR Code" style="width: 200px; height: 200px;" />
        </div>

        <p style="font-size: 13px; color: #a0aec0; text-align: center; margin-top: 24px;">
          Show this QR code at the venue for entry.  Do not share it with others.
        </p>
      </div>
    </div>
  `;

  const text = [
    `${isMerchandise ? 'Payment' : 'Registration'} Confirmed – ${eventName}`,
    '',
    `Hi ${userName},`,
    `Ticket ID: ${ticketId}`,
    `Event Date: ${eventDate}`,
    totalAmount > 0 ? `Amount ${isMerchandise ? 'Paid' : 'Paid'}: ₹${totalAmount}` : null,
    'Show your QR code at the venue for entry.',
  ].filter(Boolean).join('\n');

  // ── Build CID attachment from the Base64 data-URL ───────────────
  const qrBuffer = dataUrlToBuffer(qrCodeBase64);
  const attachments = qrBuffer
    ? [
        {
          filename: 'ticket-qrcode.png',
          content: qrBuffer,
          contentType: 'image/png',
          cid: 'ticket-qrcode', // referenced by <img src="cid:ticket-qrcode">
        },
      ]
    : [];

  if (transporter) {
    // ── Real SMTP send (must be awaited — Vercel rule) ─────────────
    await transporter.sendMail({
      from: process.env.EMAIL_FROM || `"Felicity Fest" <${process.env.SMTP_USER}>`,
      to: userEmail,
      subject,
      text,
      html,
      attachments,
    });
  } else {
    // ── Mock / Console logger ─────────────────────────────────────
    console.log('─────────────────────────────────────────────────');
    console.log('📧 [MOCK EMAIL]');
    console.log(`   To:      ${userEmail}`);
    console.log(`   Subject: ${subject}`);
    console.log(`   Ticket:  ${ticketId}`);
    console.log(`   Event:   ${eventName}`);
    console.log(`   Date:    ${eventDate}`);
    if (totalAmount > 0) console.log(`   Amount:  ₹${totalAmount}`);
    console.log(`   QR CID:  ticket-qrcode (${qrBuffer ? qrBuffer.length + ' bytes' : 'N/A'})`);
    console.log('─────────────────────────────────────────────────');
  }
};

/**
 * Legacy alias — existing call-sites that use the old signature
 * `sendRegistrationEmail({ to, userName, eventName, ticketId, qrDataUrl, ... })`
 * will continue to work without modification.
 */
const sendRegistrationEmail = async ({
  to,
  userName,
  eventName,
  ticketId,
  qrDataUrl,
  eventDate = 'TBD',
  totalAmount = 0,
}) => {
  return sendTicketEmail(
    to,
    { name: eventName, startDate: null },
    ticketId,
    qrDataUrl,
    { userName, eventDate, totalAmount }
  );
};

module.exports = { sendTicketEmail, sendRegistrationEmail };
