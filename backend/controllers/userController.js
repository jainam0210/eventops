const { getModelForRole, Organizer, Participant } = require('../utils/userLookup');
const Registration = require('../models/Registration');

// Updates the logged-in user's interest tags and followed organizer list
const updatePreferences = async (req, res) => {
  try {
    const { interests, followedOrganizers } = req.body;

    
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

    
    if (Object.keys(update).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide interests or followedOrganizers to update',
      });
    }

    const Model = getModelForRole(req.user.role);
    const user = await Model.findByIdAndUpdate(req.user._id, update, {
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

// Returns a list of all organizer accounts for use in the follow-organizers UI
const getAllOrganizers = async (req, res) => {
  try {
    const organizers = await Organizer.find()
      .select('_id firstName lastName category description email contactEmail contactNumber createdAt')
      .sort({ firstName: 1 }); 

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

// Returns all registrations with event and organizer details for the logged-in user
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

// Updates allowed profile fields for the logged-in user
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

// Verifies the current password then sets a new hashed password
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

    
    const Model = getModelForRole(req.user.role);
    const user = await Model.findById(req.user._id).select('+password');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    
    const isMatch = await user.matchPassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect',
      });
    }

    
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

// Returns public profile fields for a single organizer by id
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

module.exports = {
  updatePreferences,
  getAllOrganizers,
  getOrganizerById,
  getMyEvents,
  updateProfile,
  changePassword,
};
