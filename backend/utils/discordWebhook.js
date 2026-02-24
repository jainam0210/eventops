

const axios = require('axios');

// Posts an event announcement embed to a Discord channel via webhook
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
          color: 0x667eea, 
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
    
    console.error(
      `⚠️ Discord webhook failed for event "${event.name}":`,
      error.response?.data || error.message
    );
  }
};

module.exports = { sendDiscordEventEmbed };
