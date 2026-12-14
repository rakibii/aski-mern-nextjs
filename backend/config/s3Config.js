import { S3Client } from '@aws-sdk/client-s3';
import multer from 'multer';
import multerS3 from 'multer-s3';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

dotenv.config();

const s3 = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
    }
});

const blockedExtensions = [
    ".exe",
    ".bat",
    ".cmd",
    ".sh",
    ".msi",
    ".com",
    ".scr",
    ".ps1",
    ".vbs",
    ".jar",
    ".html",
    ".htm",
    ".svg",
    ".xhtml",
    ".shtml"
];

const blockedMimeTypes = [
    "application/x-msdownload",
    "application/x-msdos-program",
    "application/x-dosexec",
    "application/x-sh",
    "application/x-bat",
    "application/x-cmd",
    "application/x-msi",
    "application/x-executable",
    "text/html",
    "application/xhtml+xml",
    "image/svg+xml"
];

export const assignmentFileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (blockedExtensions.includes(ext)) {
        return cb(new Error("Invalid file type"), false);
    }
    if (blockedMimeTypes.includes(file.mimetype)) {
        return cb(new Error("Invalid file type"), false);
    }
    cb(null, true);
};

const allowedImageMimeTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif"
];

export const imageFileFilter = (req, file, cb) => {
    if (allowedImageMimeTypes.includes(file.mimetype)) {
        return cb(null, true);
    }
    cb(new Error("Invalid file type. Only image uploads are allowed."), false);
};

const allowedTutorDocumentMimeTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf"
];

export const tutorDocumentFileFilter = (req, file, cb) => {
    if (allowedTutorDocumentMimeTypes.includes(file.mimetype)) {
        return cb(null, true);
    }
    cb(new Error("Invalid file type. Only images and PDF files are allowed."), false);
};

// Documents and images for proposals. SVG is left out: files are served
// publicly from S3, and an SVG can carry script.
const allowedProposalMimeTypes = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
    'text/csv',
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/gif',
    'image/webp'
];

export const proposalFileFilter = (req, file, cb) => {
    if (allowedProposalMimeTypes.includes(file.mimetype)) {
        return cb(null, true);
    }
    cb(new Error(`File type ${file.mimetype} is not allowed. Please upload documents or images only.`), false);
};

// const fileFilter = (req, file, cb) => {
//     const allowedMimes = [
//         'image/jpeg',
//         'image/png',
//         'image/gif',
//         'image/webp',
//         'application/pdf',
//         'application/msword',
//         'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
//         'text/plain',
//         'video/mp4',
//         'video/avi',
//         'video/mov',
//         'video/wmv'
//     ];

//     if (allowedMimes.includes(file.mimetype)) {
//         cb(null, true);
//     } else {
//         cb(new Error('Invalid file type'), false);
//     }
// };

const UPLOADS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'uploads');

const looksUnset = (value) => {
    const v = String(value || '').trim().toLowerCase();
    return !v || v === 'not-set' || ['your', 'placeholder', 'xxx', 'changeme', 'example'].some((word) => v.includes(word));
};

// S3 is used only when all four settings hold real values.
export const isS3Configured = () =>
    ['AWS_REGION', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_S3_BUCKET']
        .every((key) => !looksUnset(process.env[key]));

const publicBaseUrl = (req) =>
    process.env.BACKEND_PUBLIC_URL || `${req.protocol}://${req.get('host')}`;

// Saves files on this computer under backend/uploads/<folder> and gives each
// one a `location` URL the same way S3 does, so the routes work unchanged.
// The backend already serves that folder at /uploads.
const localDiskStorage = (folder) => {
    const dir = path.join(UPLOADS_DIR, folder);
    const disk = multer.diskStorage({
        destination: (req, file, cb) => {
            fs.mkdir(dir, { recursive: true }, (err) => cb(err, dir));
        },
        filename: (req, file, cb) => {
            const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
            cb(null, `${uniqueSuffix}${path.extname(file.originalname || '').toLowerCase()}`);
        }
    });
    return {
        _handleFile(req, file, cb) {
            disk._handleFile(req, file, (err, info) => {
                if (err) return cb(err);
                cb(null, {
                    ...info,
                    key: `${folder}/${info.filename}`,
                    location: `${publicBaseUrl(req)}/uploads/${folder}/${info.filename}`
                });
            });
        },
        _removeFile(req, file, cb) {
            disk._removeFile(req, file, cb);
        }
    };
};

// In production without S3, refuse uploads with a clear message instead of
// saving them on a server disk that may be wiped on the next deploy.
const uploadsNotSetUp = {
    _handleFile(req, file, cb) {
        const error = new Error('File uploads are not set up yet. Please try again later.');
        error.status = 503;
        error.statusCode = 503;
        cb(error);
    },
    _removeFile(req, file, cb) {
        cb(null);
    }
};

export const storageFor = (folder, makeKey) => {
    if (isS3Configured()) {
        return multerS3({
            s3: s3,
            bucket: process.env.AWS_S3_BUCKET,
            // Without this S3 stores every file as application/octet-stream,
            // so PDFs and images download instead of opening in the browser.
            contentType: multerS3.AUTO_CONTENT_TYPE,
            metadata: function (req, file, cb) {
                cb(null, { fieldName: file.fieldname });
            },
            key: function (req, file, cb) {
                cb(null, makeKey(file));
            }
        });
    }
    if (process.env.NODE_ENV === 'production') {
        return uploadsNotSetUp;
    }
    return localDiskStorage(folder);
};

if (!isS3Configured()) {
    console.warn(
        process.env.NODE_ENV === 'production'
            ? 'S3 is not configured: file uploads are turned off.'
            : 'S3 is not configured: saving uploaded files in backend/uploads (development only).'
    );
}

const uniqueName = () => Date.now() + '-' + Math.round(Math.random() * 1E9);

// Name and public URL of a stored file, whether it went to S3 or local disk.
export const storedFileName = (file) => file.filename || path.basename(file.key || '');
export const storedFileUrl = (file) => file.location;

export const uploadProfile = multer({
    storage: storageFor('profiles', (file) =>
        `profiles/${file.fieldname}-${uniqueName()}${path.extname(file.originalname)}`),
    fileFilter: imageFileFilter,
    limits: { fileSize: 10 * 1024 * 1024 } // 10MB
});

export const uploadAssignment = multer({
    storage: storageFor('assignments', (file) =>
        `assignments/${file.fieldname}-${uniqueName()}${path.extname(file.originalname)}`),
    fileFilter: assignmentFileFilter,
    limits: { fileSize: 50 * 1024 * 1024 } // 50MB
});

export const uploadChatFiles = multer({
    storage: storageFor('chat-files', (file) =>
        `chat-files/${uniqueName()}${path.extname(file.originalname)}`),
    fileFilter: assignmentFileFilter, // Using permissive filter to allow videos/docs
    limits: { fileSize: 50 * 1024 * 1024 } // 50MB for videos
});

export const uploadTutorDocuments = multer({
    storage: storageFor('tutor-documents', (file) =>
        `tutor-documents/${uniqueName()}${path.extname(file.originalname || '').toLowerCase()}`),
    fileFilter: tutorDocumentFileFilter,
    limits: { fileSize: 10 * 1024 * 1024 } // 10MB
});

export const uploadProposalFiles = multer({
    storage: storageFor('proposals', (file) =>
        `proposals/proposal-${uniqueName()}${path.extname(file.originalname || '').toLowerCase()}`),
    fileFilter: proposalFileFilter,
    limits: {
        fileSize: 25 * 1024 * 1024, // 25MB per file
        files: 5
    }
});
