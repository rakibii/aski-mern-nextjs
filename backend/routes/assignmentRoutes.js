import express from 'express';
import multer from 'multer';
import { uploadAssignment } from '../config/s3Config.js';
import AssignmentController from '../controllers/assignmentController.js';
import OneToOneController from '../controllers/oneToOneController.js';
import checkUserAuth from '../middlewares/auth-middleware.js';
import AccessTokenAutoRefresh from '../middlewares/setAuthHeader.js';
import { isUddoktaMockModeEnabled } from '../utils/uddoktaPay.js';
import { requireFeature } from '../utils/featureFlags.js';
import sanitizeInput from '../middlewares/sanitizeInput.js';

const router = express.Router();

// Local multer configuration removed in favor of S3

// Public payment routes (gateway callbacks/webhooks)
if (isUddoktaMockModeEnabled()) {
  router.get('/payment/mock', AssignmentController.handleMockGateway);
  router.get('/payment/mock-complete', AssignmentController.handleMockPaymentComplete);
}
router.get('/payment/callback', AssignmentController.handlePaymentCallback);
router.get('/payment/cancel', AssignmentController.handlePaymentCancel);
router.post('/payment/webhook', AssignmentController.handlePaymentWebhook);
router.get('/payment/verify', AssignmentController.verifyPayment);

// Apply authentication middleware to all routes
router.use(AccessTokenAutoRefresh);
router.use(checkUserAuth);

// Assignment CRUD Routes

// Create new assignment
router.post('/', uploadAssignment.array('attachments', 10), sanitizeInput, AssignmentController.createAssignment);

// Get all assignments (with filtering and pagination)
router.get('/', AssignmentController.getAllAssignments);

// Get assignment statistics
router.get('/stats', AssignmentController.getAssignmentStats);

// Get assignments for current user (calendar)
router.get('/me', AssignmentController.getMyAssignmentsCalendar);

// Get assignments by user ID
router.get('/user/:userId', AssignmentController.getAssignmentsByUserId);

// Get specific assignment by ID
router.get('/:id', AssignmentController.getAssignment);

// Update assignment
router.put('/:id', uploadAssignment.array('attachments', 10), sanitizeInput, AssignmentController.updateAssignment);

// Delete assignment (soft delete)
router.delete('/:id', AssignmentController.deleteAssignment);

// Assignment workflow routes

// Assign tutor to assignment (admin/system use)
router.patch('/:id/assign-tutor', AssignmentController.assignTutor);

// Initialize payment checkout (student)
router.post('/:id/payment', AssignmentController.processPayment);

// Submit work (by tutor)
router.post('/:id/submit', uploadAssignment.fields([{ name: 'submissionFiles', maxCount: 10 }, { name: 'videoExplanationFile', maxCount: 1 }]), sanitizeInput, AssignmentController.submitWork);

// Request revision (student)
router.post('/:id/request-revision', AssignmentController.requestRevision);

// Submit feedback and complete assignment (student)
router.post('/:id/feedback', AssignmentController.submitFeedback);

// Overdue handling routes
// Tutor asks the student for more time
router.post('/:id/request-extension', requireFeature('deadlineExtensions'), AssignmentController.requestExtension);

// Student approves or declines the tutor's request
router.post('/:id/respond-extension', AssignmentController.respondToExtension);

// Student gives the tutor extra time (with or without a request)
router.post('/:id/grant-extension', requireFeature('deadlineExtensions'), AssignmentController.grantExtension);

// Cancel overdue assignment and process refund (student)
router.post('/:id/cancel-overdue', AssignmentController.cancelOverdueAssignment);

// Time of the 1:1 session that came with the work (student or tutor)
router.put('/:id/one-to-one-session', OneToOneController.setAssignmentTime);
router.delete('/:id/one-to-one-session', OneToOneController.clearAssignmentTime);

// Error handling middleware for multer
router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        status: 'failed',
        message: 'File too large. Maximum size is 50MB per file.'
      });
    }
    if (error.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        status: 'failed',
        message: 'Too many files. Maximum is 10 files per upload.'
      });
    }
    if (error.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({
        status: 'failed',
        message: 'Unexpected file field.'
      });
    }
  }

  if (error.message.includes('Invalid file type')) {
    return res.status(400).json({
      status: 'failed',
      message: error.message
    });
  }

  next(error);
});

export default router;
