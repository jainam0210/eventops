const nodemailer = require('nodemailer');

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

// Extracts the raw base64 bytes from a data-URL string and returns a Buffer
const dataUrlToBuffer = (dataUrl) => {
  if (!dataUrl) return null;
  const match = dataUrl.match(/^data:[^;]+;base64,(.+)$/);
  const raw = match ? match[1] : dataUrl;
  return Buffer.from(raw, 'base64');
};

// Sends a ticket confirmation email with the QR code embedded inline via CID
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

  
  const qrBuffer = dataUrlToBuffer(qrCodeBase64);
  const attachments = qrBuffer
    ? [
        {
          filename: 'ticket-qrcode.png',
          content: qrBuffer,
          contentType: 'image/png',
          cid: 'ticket-qrcode', 
        },
      ]
    : [];

  if (transporter) {
    
    await transporter.sendMail({
      from: process.env.EMAIL_FROM || `"Felicity Fest" <${process.env.SMTP_USER}>`,
      to: userEmail,
      subject,
      text,
      html,
      attachments,
    });
  } else {
    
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

// Legacy wrapper that calls sendTicketEmail with the named-argument shape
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

// Sends a ticket email without letting a delivery failure propagate: callers use this after the
// registration has already been committed, so an SMTP problem must not turn success into an error.
// Calls through module.exports so tests can replace sendTicketEmail.
const sendTicketEmailSafe = async (...args) => {
  try {
    await module.exports.sendTicketEmail(...args);
    return true;
  } catch (error) {
    console.error(`[Email] Ticket email for ticket ${args[2]} was not delivered: ${error.message}`);
    return false;
  }
};

module.exports = { sendTicketEmail, sendRegistrationEmail, sendTicketEmailSafe };
