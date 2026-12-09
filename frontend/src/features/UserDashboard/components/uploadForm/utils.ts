export const isImage = (file: File) => file.type.startsWith('image/');

export const isVideo = (file: File) => file.type.startsWith('video/');

export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

// The value a datetime-local input expects ("YYYY-MM-DDTHH:mm"), in the
// person's own time zone.
export const toLocalDateTimeInput = (value: Date | string | number) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
};

// A datetime-local value has no time zone; the browser reads it as local
// time. Sending it as an ISO string with the offset stops the server from
// shifting the deadline by the person's UTC offset.
export const toIsoDeadline = (value: string) => {
  if (!value) return new Date().toISOString();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
};

// Turns a file saved with the guest form (base64) back into a File.
export const fileFromSavedAttachment = (attachment: {
  buffer?: string | null;
  originalName?: string;
  filename?: string;
  mimetype?: string;
}): File | null => {
  if (!attachment?.buffer || typeof window === 'undefined') return null;
  try {
    const binary = window.atob(attachment.buffer);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new File([bytes], attachment.originalName || attachment.filename || 'attachment', {
      type: attachment.mimetype || 'application/octet-stream',
    });
  } catch {
    return null;
  }
};
