const QRCode = require('qrcode');

/**
 * QR Code Service Utility
 *
 * Generates QR-code images as Base64 data-URIs that can be:
 *   1. Embedded directly in an HTML `<img>` tag on the frontend.
 *   2. Attached inline inside transactional emails (via CID).
 *   3. Stored in the Registration document for later retrieval.
 *
 * The QR payload is a JSON-stringified object containing the ticketId,
 * eventId, and userId – everything a scanner needs to validate entry.
 */

/**
 * Generate a Base64 data-URI QR code for a registration ticket.
 *
 * @param {Object}  ticketData
 * @param {string}  ticketData.ticketId – UUID v4 ticket identifier
 * @param {string}  ticketData.eventId  – MongoDB ObjectId (as string)
 * @param {string}  ticketData.userId   – MongoDB ObjectId (as string)
 * @returns {Promise<string>} Base64 data-URI (e.g. "data:image/png;base64,…")
 * @throws {Error}  If any required field is missing or QR generation fails.
 */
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
