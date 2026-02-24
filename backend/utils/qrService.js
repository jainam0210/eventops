const QRCode = require('qrcode');

// Generates a base64 PNG data-URL QR code encoding the ticket, event, and user ids
const generateTicketQR = async (ticketData) => {
  const { ticketId, eventId, userId } = ticketData;

  if (!ticketId || !eventId || !userId) {
    throw new Error(
      'generateTicketQR requires ticketId, eventId, and userId'
    );
  }

  const payload = JSON.stringify({ ticketId, eventId, userId });

  const qrDataUrl = await QRCode.toDataURL(payload, {
    errorCorrectionLevel: 'M',
    width: 300,
    margin: 2,
  });

  return qrDataUrl;
};

module.exports = { generateTicketQR };
