import { FileText, Link as LinkIcon, Video } from 'lucide-react';

const itemClass =
  'flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50 px-3 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:border-primary-200 hover:bg-primary-50/60 hover:text-primary-700';
const itemIconClass =
  'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-gray-100 bg-white text-primary-600';

export default function SubmissionDetails({ submission }: any) {
  if (!submission) {
    return (
      <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-4 text-sm text-gray-600">
        No submission has been received yet.
      </div>
    );
  }

  const {
    title,
    description,
    submissionFiles = [],
    submissionLinks = [],
    submissionNotes,
    videoExplanationLink,
  } = submission;
  const videoUrl =
    typeof videoExplanationLink === 'string' && /^https?:\/\//i.test(videoExplanationLink)
      ? videoExplanationLink
      : '';

  return (
    <div className="space-y-5">
      {/* What the tutor called the submission and how they summed it up */}
      {(title || description) && (
        <div className="rounded-xl border border-primary-100 bg-primary-50/50 px-4 py-3">
          {title && <p className="text-sm font-semibold text-gray-900 break-words">{title}</p>}
          {description && (
            <p className="mt-1 text-sm leading-relaxed text-gray-600 whitespace-pre-line break-words">
              {description}
            </p>
          )}
        </div>
      )}

      <div>
        <p className="mb-2 text-sm font-semibold text-gray-900">Files</p>

        {submissionFiles.length === 0 ? (
          <p className="text-sm text-gray-500">No files submitted.</p>
        ) : (
          <div className="space-y-2">
            {submissionFiles.map((file: any) => (
              <a key={file.url} href={file.url} target="_blank" rel="noreferrer" className={itemClass}>
                <span className={itemIconClass}>
                  <FileText className="h-4 w-4" />
                </span>
                <span className="min-w-0 truncate">{file.originalName || file.filename}</span>
              </a>
            ))}
          </div>
        )}
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-gray-900">Links</p>

        {submissionLinks.length === 0 ? (
          <p className="text-sm text-gray-500">No links submitted.</p>
        ) : (
          <div className="space-y-2">
            {submissionLinks.map((link: any) => (
              <a key={link.url} href={link.url} target="_blank" rel="noreferrer" className={itemClass}>
                <span className={itemIconClass}>
                  <LinkIcon className="h-4 w-4" />
                </span>
                <span className="min-w-0 truncate">{link.label || link.url}</span>
              </a>
            ))}
          </div>
        )}
      </div>

      {/* The student sees the tutor's video before approving the work. */}
      {videoUrl && (
        <div>
          <p className="mb-2 text-sm font-semibold text-gray-900">Video explanation</p>
          <a href={videoUrl} target="_blank" rel="noreferrer" className={itemClass}>
            <span className={itemIconClass}>
              <Video className="h-4 w-4" />
            </span>
            <span className="min-w-0 truncate">Watch the video explanation</span>
          </a>
        </div>
      )}

      {submissionNotes && (
        <div>
          <p className="mb-2 text-sm font-semibold text-gray-900">Tutor notes</p>
          <p className="rounded-xl bg-gray-50 p-3 text-sm leading-relaxed text-gray-600 whitespace-pre-line break-words">
            {submissionNotes}
          </p>
        </div>
      )}
    </div>
  );
}
