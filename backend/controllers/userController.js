const { getModelForRole, Organizer, Participant } = require('../utils/userLookup');
const Registration = require('../models/Registration');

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
        const validOrganizers = await Organizer.find({
          _id: { $in: followedOrganizers },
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

    const Model = getModelForRole(req.user.role);
    const user = await Model.findByIdAndUpdate(req.user._id, update, {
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
        firstName: user.firstName,
        lastName: user.lastName,
        name: user.name,
        email: user.email,
        role: user.role,
        contactNumber: user.contactNumber || null,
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
    const organizers = await Organizer.find()
      .select('_id firstName lastName category description email contactEmail contactNumber createdAt')
      .sort({ firstName: 1 }); // alphabetical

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

// (exports at the bottom of the file)

// =========================================================================
// getMyEvents  –  PRIVATE  –  any authenticated user
// =========================================================================

/**
 * @desc    Get all registrations (with event & organizer details) for the logged-in user
 * @route   GET /api/users/me/events
 * @access  Private (requires JWT)
 *
 * Returns:
 *   - registration._id, ticketId, qrCode, status, totalAmount, createdAt
 *   - event name, type, startDate, endDate, price
 *   - organizer firstName, lastName, email, category
 *
 * The response includes `ticketId` and `qrCode` (Base64 data-URL)
 * so the React frontend can render the QR in the "Participation History"
 * section without an additional API call.
 */
const getMyEvents = async (req, res) => {
  try {
    const registrations = await Registration.find({ userId: req.user._id })
      .select('ticketId qrCode status totalAmount formResponses teamName teamMembers teamSize merchandiseSelections eventId userId createdAt updatedAt')
      .populate({
        path: 'eventId',
        select: 'name type startDate endDate price organizerId tags registrationCount',
        populate: {
          path: 'organizerId',
          select: 'firstName lastName email category',
        },
      })
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: registrations.length,
      data: registrations,
    });
  } catch (error) {
    console.error('Get My Events Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching your events',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// updateProfile  –  PRIVATE  –  any authenticated user
// =========================================================================

/**
 * @desc    Update the current user's profile
 * @route   PUT /api/users/profile
 * @access  Private (requires JWT)
 *
 * Allowed fields: firstName, lastName, contactNumber, collegeName
 * Restricted: email, role (silently ignored)
 */
const updateProfile = async (req, res) => {
  try {
    const { firstName, lastName, contactNumber, collegeName } = req.body;

    const updates = {};
    if (firstName !== undefined) updates.firstName = firstName.trim();
    if (lastName !== undefined) updates.lastName = lastName.trim();
    if (contactNumber !== undefined) updates.contactNumber = contactNumber.trim();
    if (collegeName !== undefined) updates.collegeName = collegeName.trim();

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide at least one field to update (firstName, lastName, contactNumber, collegeName)',
      });
    }

    const Model = getModelForRole(req.user.role);
    const user = await Model.findByIdAndUpdate(req.user._id, updates, {
      new: true,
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
      message: 'Profile updated successfully',
      data: {
        _id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        name: user.name,
        email: user.email,
        role: user.role,
        contactNumber: user.contactNumber || null,
        collegeName: user.collegeName || '',
        participantType: user.participantType,
        interests: user.interests,
        followedOrganizers: user.followedOrganizers,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    });
  } catch (error) {
    console.error('Update Profile Error:', error);

    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((e) => e.message);
      return res.status(400).json({
        success: false,
        message: messages.join(', '),
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while updating profile',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// changePassword  –  PRIVATE  –  any authenticated user
// =========================================================================

/**
 * @desc    Change the current user's password
 * @route   PUT /api/users/change-password
 * @access  Private (requires JWT)
 *
 * @body    { currentPassword: string, newPassword: string }
 *
 * Requires the old password for verification before setting the new one.
 * The new password is hashed via the User model's pre-save hook.
 */
const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Please provide both currentPassword and newPassword',
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters long',
      });
    }

    // Fetch user WITH password (select: false by default)
    const Model = getModelForRole(req.user.role);
    const user = await Model.findById(req.user._id).select('+password');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    // Verify current password
    const isMatch = await user.matchPassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect',
      });
    }

    // Set new password (will be hashed by pre-save hook)
    user.password = newPassword;
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Password changed successfully',
    });
  } catch (error) {
    console.error('Change Password Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while changing password',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// getOrganizerById  –  PRIVATE  –  any authenticated user
// =========================================================================

/**
 * @desc    Get a single organizer account by ID
 * @route   GET /api/users/organizers/:id
 * @access  Private (requires JWT)
 */
const getOrganizerById = async (req, res) => {
  try {
    const organizer = await Organizer.findById(req.params.id)
      .select('_id firstName lastName category description email contactEmail contactNumber createdAt');

    if (!organizer) {
      return res.status(404).json({
        success: false,
        message: 'Organizer not found',
      });
    }

    res.status(200).json({
      success: true,
      data: organizer,
    });
  } catch (error) {
    console.error('Get Organizer By ID Error:', error);

    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid organizer ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while fetching organizer',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// ── Re-export everything ─────────────────────────────────────────
module.exports = {
  updatePreferences,
  getAllOrganizers,
  getOrganizerById,
  getMyEvents,
  updateProfile,
  changePassword,
};
