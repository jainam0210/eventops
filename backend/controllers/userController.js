const User = require('../models/User');

// =========================================================================
// updatePreferences  –  PRIVATE  –  any authenticated user (participant)
// =========================================================================

/**
 * @desc    Update user's interests and followed organizers
 * @route   PUT /api/users/preferences
 * @access  Private (requires JWT)
 * @body    { interests?: string[], followedOrganizers?: string[] }
 *
 * The frontend sends an array of interest strings and an array of
 * organizer ObjectId strings.  Only the provided fields are updated.
 */
const updatePreferences = async (req, res) => {
  try {
    const { interests, followedOrganizers } = req.body;

    // Build the update object — only touch fields that were sent
    const update = {};

    if (interests !== undefined) {
      if (!Array.isArray(interests)) {
        return res.status(400).json({
          success: false,
          message: 'interests must be an array of strings',
        });
      }
      update.interests = interests;
    }

    if (followedOrganizers !== undefined) {
      if (!Array.isArray(followedOrganizers)) {
        return res.status(400).json({
          success: false,
          message: 'followedOrganizers must be an array of organizer IDs',
        });
      }

      // Validate that every ID corresponds to an actual organizer
      if (followedOrganizers.length > 0) {
        const validOrganizers = await User.find({
          _id: { $in: followedOrganizers },
          role: 'organizer',
        }).select('_id');

        if (validOrganizers.length !== followedOrganizers.length) {
          return res.status(400).json({
            success: false,
            message: 'One or more organizer IDs are invalid',
          });
        }
      }

      update.followedOrganizers = followedOrganizers;
    }

    // Nothing to update
    if (Object.keys(update).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide interests or followedOrganizers to update',
      });
    }

    const user = await User.findByIdAndUpdate(req.user._id, update, {
      new: true, // return the updated document
      runValidators: true,
    }).select('-password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Preferences updated successfully',
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        contact: user.contact || null,
        interests: user.interests,
        followedOrganizers: user.followedOrganizers,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    });
  } catch (error) {
    console.error('Update Preferences Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while updating preferences',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// getAllOrganizers  –  PRIVATE  –  any authenticated user
// =========================================================================

/**
 * @desc    Get all organizer accounts (for the "follow organizers" UI)
 * @route   GET /api/users/organizers
 * @access  Private (requires JWT)
 *
 * Returns only the fields the frontend needs to render organizer cards:
 *   _id, name, email, contact, createdAt
 */
const getAllOrganizers = async (req, res) => {
  try {
    const organizers = await User.find({ role: 'organizer' })
      .select('_id name email contact createdAt')
      .sort({ name: 1 }); // alphabetical

    res.status(200).json({
      success: true,
      count: organizers.length,
      data: organizers,
    });
  } catch (error) {
    console.error('Get All Organizers Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

module.exports = { updatePreferences, getAllOrganizers };
