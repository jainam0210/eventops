/**
 * Discord Webhook Utility
 *
 * Sends a rich embed to a Discord webhook when an event is published.
 * Used by eventController on create (with status Published) or
 * update (Draft → Published transition).
 *
 * The entire call is wrapped in try-catch so a webhook failure
 * never crashes the primary event operation.
 */

const axios = require('axios');

/**
 * Send an event announcement to a Discord webhook as a rich embed.
 *
 * @param {string} webhookUrl  – Full Discord webhook URL
 * @param {Object} event       – Mongoose event document (plain or lean)
 * @param {Object} organizer   – { firstName, email, category }
 */
const sendDiscordEventEmbed = async (webhookUrl, event, organizer) => {
  if (!webhookUrl) return;

  try {
    const platformUrl =
      process.env.FRONTEND_URL || 'http://localhost:5173';

    const startStr = event.startDate
      ? new Date(event.startDate).toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
      : 'TBD';

    const endStr = event.endDate
      ? new Date(event.endDate).toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
      : 'TBD';

    const fields = [
      { name: '📋 Type', value: event.type === 'merchandise' ? 'Merchandise' : 'Event', inline: true },
      { name: '📅 Start', value: startStr, inline: true },
      { name: '📅 End', value: endStr, inline: true },
    ];

    if (event.price !== undefined) {
      fields.push({
        name: '💰 Price',
        value: event.price > 0 ? `₹${event.price}` : 'Free',
        inline: true,
      });
    }

    if (event.registrationLimit) {
      fields.push({
        name: '👥 Capacity',
        value: String(event.registrationLimit),
        inline: true,
      });
    }

    if (event.tags && event.tags.length > 0) {
      fields.push({
        name: '🏷️ Tags',
        value: event.tags.join(', '),
        inline: false,
      });
    }

    const payload = {
      username: organizer.firstName || 'Event Manager',
      embeds: [
        {
          title: `🎉 ${event.name}`,
          description:
            event.description?.length > 300
              ? event.description.slice(0, 300) + '…'
              : event.description || 'No description provided.',
          color: 0x667eea, // Brand purple
          fields,
          footer: {
            text: `Published by ${organizer.firstName || 'Organizer'}${organizer.category ? ` • ${organizer.category}` : ''}`,
          },
          timestamp: new Date().toISOString(),
          url: `${platformUrl}/events/${event._id}`,
        },
      ],
    };

    await axios.post(webhookUrl, payload, { timeout: 5000 });
  } catch (error) {
    // Non-fatal: log and move on
    console.error(
      `⚠️ Discord webhook failed for event "${event.name}":`,
      error.response?.data || error.message
    );
  }
};

module.exports = { sendDiscordEventEmbed };
