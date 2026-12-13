import TutorApplicationModel from "../models/TutorApplication.js";
import QuizResultModel from "../models/QuizResult.js";
import { isFeatureEnabled } from "../utils/featureFlags.js";
import UserModel from "../models/User.js";
import { EMAIL_ROLE_CONFLICT, emailRoleConflict, isApprovedTutor } from "../utils/authRole.js";
import { claimQuizAttempt } from "./quizController.js";
import { gradeQuiz } from "../utils/quizGrading.js";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configure multer for document uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = path.join(__dirname, "../uploads/tutor-documents");
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  },
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
  ];

  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new Error("Invalid file type. Only images and PDF files are allowed."),
      false
    );
  }
};

export const uploadDocuments = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
});

class TutorController {
  // Submit tutor application
  static submitApplication = async (req, res) => {
    try {
      const userId = req.user._id;

      // One email, one role: a student account can't apply as a teacher. The
      // person signs up for a teacher account with a different email.
      const conflict = emailRoleConflict(req.user.roles, "tutor");
      if (conflict) {
        return res.status(403).json({
          status: "failed",
          code: EMAIL_ROLE_CONFLICT,
          registeredAs: conflict.accountType,
          message: conflict.message,
        });
      }

      console.log("submitApplication userId::", userId, "Req body::", req.body);
      console.log("Request timestamp:", new Date().toISOString());

      // Parse JSON strings from FormData
      let personalInfo, academicInfo, quizSummary;

      try {
        personalInfo =
          typeof req.body.personalInfo === "string"
            ? JSON.parse(req.body.personalInfo)
            : req.body.personalInfo;

        academicInfo =
          typeof req.body.academicInfo === "string"
            ? JSON.parse(req.body.academicInfo)
            : req.body.academicInfo;

        quizSummary =
          typeof req.body.quizSummary === "string"
            ? JSON.parse(req.body.quizSummary)
            : req.body.quizSummary;

        console.log(
          "Parsed data - Subject:",
          academicInfo?.subject,
          "User:",
          userId
        );
      } catch (parseError) {
        console.error("JSON parsing error:", parseError);
        return res.status(400).json({
          status: "failed",
          message: "Invalid JSON format in request data",
        });
      }

      // Validate required fields (the quiz is only required while it is switched on)
      const quizRequired = await isFeatureEnabled("tutorQuiz");
      if (!personalInfo || !academicInfo || (quizRequired && !quizSummary)) {
        console.log("Missing required fields:", {
          personalInfo: !!personalInfo,
          academicInfo: !!academicInfo,
          quizSummary: !!quizSummary,
        });
        return res.status(400).json({
          status: "failed",
          message:
            "Missing required fields: personalInfo, academicInfo, and quizSummary are required",
        });
      }

      // Check if user already has a pending application for the same subject
      const existingApplication = await TutorApplicationModel.findOne({
        user: userId,
        "academicInfo.subject": academicInfo.subject,
        applicationStatus: { $in: ["pending", "under_review"] },
      });

      if (existingApplication) {
        console.log("Duplicate application attempt blocked:", {
          userId: userId.toString(),
          subject: academicInfo.subject,
          existingStatus: existingApplication.applicationStatus,
          existingId: existingApplication._id.toString(),
        });
        return res.status(400).json({
          status: "failed",
          message: `You already have a ${existingApplication.applicationStatus} application for ${academicInfo.subject}. Please wait for the current application to be processed.`,
          existingApplication: {
            id: existingApplication._id,
            status: existingApplication.applicationStatus,
            submittedAt: existingApplication.createdAt,
          },
        });
      }

      console.log(
        "No existing application found, proceeding with submission..."
      );

      // Save quiz result first. The answers are graded here against the quiz
      // stored on the server (the browser never sees the correct answers);
      // a score sent by the browser is ignored.
      let quizResultId = null;
      const quizId = typeof quizSummary?.quizId === "string" ? quizSummary.quizId : "";
      if (quizRequired && !quizId) {
        return res.status(400).json({
          status: "failed",
          message: "Please take the quiz again before submitting your application.",
        });
      }
      if (quizId) {
        // Ensure we have required subject and topics
        if (!academicInfo?.subject || !academicInfo?.topics?.length) {
          return res.status(400).json({
            status: "failed",
            message: "Academic subject and topics are required for quiz result",
          });
        }

        const attempt = await claimQuizAttempt(quizId, userId);
        if (!attempt) {
          return res.status(400).json({
            status: "failed",
            message: "Your quiz has expired or was already used. Please take the quiz again.",
          });
        }
        if (attempt.subject !== String(academicInfo.subject).replace(/\s+/g, " ").trim()) {
          return res.status(400).json({
            status: "failed",
            message: "This quiz was for a different subject. Please take the quiz again.",
          });
        }

        const graded = gradeQuiz(attempt.questions, quizSummary.answers);
        const quizResult = new QuizResultModel({
          user: userId,
          subject: academicInfo.subject,
          topics: Array.isArray(academicInfo.topics)
            ? academicInfo.topics
            : [academicInfo.subject],
          totalQuestions: graded.totalQuestions,
          correctAnswers: graded.correctAnswers,
          incorrectAnswers: graded.incorrectAnswers,
          score: graded.score,
          percentage: graded.percentage,
          timeSpent: Math.max(0, Number(quizSummary.timeSpent) || 0),
          topicPerformance: graded.topicPerformance,
          answers: graded.answers,
          quizType: "onboarding",
        });

        try {
          await quizResult.save();
          quizResultId = quizResult._id;
          console.log("Quiz result saved successfully:", quizResultId);
        } catch (quizError) {
          console.error("Quiz result save error:", quizError);
          return res.status(500).json({
            status: "failed",
            message: "Failed to save quiz result",
          });
        }
      }

      // Process uploaded files
      const documents = {};
      if (req.files) {
        const files = req.files;

        if (files.certificate && files.certificate[0]) {
          const cert = files.certificate[0];
          documents.certificate = {
            filename: cert.filename,
            originalName: cert.originalname,
            mimetype: cert.mimetype,
            size: cert.size,
            url: `/uploads/tutor-documents/${cert.filename}`,
          };
        }

        if (files.profilePicture && files.profilePicture[0]) {
          const profile = files.profilePicture[0];
          documents.profilePicture = {
            filename: profile.filename,
            originalName: profile.originalname,
            mimetype: profile.mimetype,
            size: profile.size,
            url: `/uploads/tutor-documents/${profile.filename}`,
          };
        }
      }

      // Create tutor application
      const application = new TutorApplicationModel({
        user: userId,
        personalInfo: {
          name: personalInfo.name,
          email: personalInfo.email,
          phoneNumber: personalInfo.phoneNumber,
          university: personalInfo.university,
          degree: personalInfo.degree,
          gpa: personalInfo.gpa,
          country: personalInfo.country,
        },
        academicInfo: {
          subject: academicInfo.subject,
          topics: Array.isArray(academicInfo.topics) ? academicInfo.topics : [],
        },
        documents,
        quizResult: quizResultId,
        applicationStatus: "pending",
      });

      try {
        await application.save();
        console.log("Application saved successfully:", application._id);
      } catch (appError) {
        console.error("Application save error:", appError);
        // If application save fails but quiz result was saved, we should handle cleanup
        if (quizResultId) {
          await QuizResultModel.findByIdAndDelete(quizResultId);
        }
        return res.status(500).json({
          status: "failed",
          message: "Failed to save application",
        });
      }

      // Update user's onboarding status. An approved teacher applying for
      // another subject stays approved (and listed) while it is reviewed.
      try {
        if (!isApprovedTutor(req.user)) {
          await UserModel.findByIdAndUpdate(userId, {
            onboardingStatus: "under_review",
          });
          console.log("User onboarding status updated");
        }
      } catch (userUpdateError) {
        console.error("User update error:", userUpdateError);
        // This is not critical, so we don't fail the request
      }

      res.status(201).json({
        status: "success",
        message: "Application submitted successfully",
        application: application._id,
        data: {
          applicationId: application._id,
          quizResultId: quizResultId,
          status: application.applicationStatus,
        },
      });
    } catch (error) {
      console.error("Submit application error:", error);
      res.status(500).json({
        status: "failed",
        message: "Unable to submit application",
        error:
          process.env.NODE_ENV === "development" ? error.message : undefined,
      });
    }
  };

  // Get tutor application status
  static getApplicationStatus = async (req, res) => {
    try {
      const userId = req.user._id;

      const application = await TutorApplicationModel.findOne({ user: userId })
        .populate("quizResult")
        .populate("user", "name email onboardingStatus")
        .sort({ createdAt: -1 });

      if (!application) {
        return res.status(404).json({
          status: "failed",
          message: "No application found",
        });
      }

      res.status(200).json({
        status: "success",
        application,
      });
    } catch (error) {
      console.error("Get application status error:", error);
      res.status(500).json({
        status: "failed",
        message: "Unable to fetch application status",
      });
    }
  };

  // Get all tutor applications (admin only)
  static getAllApplications = async (req, res) => {
    try {
      const { page = 1, limit = 20, status, subject } = req.query;

      let query = {};
      if (status) {
        query.applicationStatus = status;
      }
      if (subject) {
        query["academicInfo.subject"] = subject;
      }

      const applications = await TutorApplicationModel.find(query)
        .populate("user", "name email")
        .populate("quizResult")
        .sort({ createdAt: -1 })
        .limit(limit * 1)
        .skip((page - 1) * limit);

      const total = await TutorApplicationModel.countDocuments(query);

      res.status(200).json({
        status: "success",
        applications,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit),
        },
      });
    } catch (error) {
      console.error("Get all applications error:", error);
      res.status(500).json({
        status: "failed",
        message: "Unable to fetch applications",
      });
    }
  };

  // Review tutor application (admin only)
  static reviewApplication = async (req, res) => {
    try {
      const { applicationId } = req.params;
      const { status, reviewNotes } = req.body;
      const reviewerId = req.user._id;

      if (!["approved", "rejected", "under_review"].includes(status)) {
        return res.status(400).json({
          status: "failed",
          message:
            "Invalid status. Must be approved, rejected, or under_review",
        });
      }

      const application = await TutorApplicationModel.findById(applicationId);
      if (!application) {
        return res.status(404).json({
          status: "failed",
          message: "Application not found",
        });
      }

      // Update application
      application.applicationStatus = status;
      application.reviewNotes = reviewNotes;
      application.reviewedBy = reviewerId;
      application.reviewedAt = new Date();

      if (status === "approved") {
        application.approvedAt = new Date();

        // Update user role and onboarding status
        await UserModel.findByIdAndUpdate(application.user, {
          $addToSet: { roles: "tutor" },
          onboardingStatus: "completed",
        });
      } else if (status === "rejected") {
        // Reset user onboarding status if rejected, unless the person is
        // already an approved teacher (an application for another subject
        // being turned down must not take away their teacher role).
        const applicant = await UserModel.findById(application.user)
          .select("roles onboardingStatus status")
          .lean();
        if (!isApprovedTutor(applicant)) {
          await UserModel.findByIdAndUpdate(application.user, {
            onboardingStatus: "rejected",
          });
        }
      }

      await application.save();

      res.status(200).json({
        status: "success",
        message: "Application reviewed successfully",
        application,
      });
    } catch (error) {
      console.error("Review application error:", error);
      res.status(500).json({
        status: "failed",
        message: "Unable to review application",
      });
    }
  };

  // Check if user can apply for a subject
  static canApplyForSubject = async (req, res) => {
    try {
      const userId = req.user._id;
      const { subject } = req.params;

      const existingApplication = await TutorApplicationModel.findOne({
        user: userId,
        "academicInfo.subject": subject,
        applicationStatus: { $in: ["pending", "under_review"] },
      });

      const canApply = !existingApplication;
      let message = "You can apply for this subject";

      if (!canApply) {
        message = `You already have a ${existingApplication.applicationStatus} application for ${subject}`;
      }

      res.status(200).json({
        status: "success",
        canApply,
        message,
        existingApplication: existingApplication
          ? {
              id: existingApplication._id,
              status: existingApplication.applicationStatus,
              createdAt: existingApplication.createdAt,
            }
          : null,
      });
    } catch (error) {
      console.error("Check can apply error:", error);
      res.status(500).json({
        status: "failed",
        message: "Unable to check application status",
      });
    }
  };
}

export default TutorController;
