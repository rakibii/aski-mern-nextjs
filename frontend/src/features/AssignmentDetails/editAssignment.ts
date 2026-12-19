// Rules for the Edit Assignment page. They follow the backend
// (Assignment.canEdit and updateAssignment in assignmentController.js), so the
// page never offers an edit that the server would refuse.

// A student can edit an assignment until a tutor's proposal is accepted.
export const EDITABLE_ASSIGNMENT_STATUSES = ['draft', 'pending', 'created', 'proposal_received'];

type EditableAssignment = {
  status?: string;
  student?: { _id?: string } | string | null;
  assignedTutor?: unknown;
  paymentStatus?: string;
};

const studentIdOf = (student: EditableAssignment['student']) =>
  typeof student === 'string' ? student : student?._id;

export const isEditableStatus = (status?: string) =>
  Boolean(status && EDITABLE_ASSIGNMENT_STATUSES.includes(status));

export const canEditAssignment = (
  assignment: EditableAssignment | null | undefined,
  userId?: string | null
) =>
  Boolean(
    assignment &&
      userId &&
      studentIdOf(assignment.student) === userId &&
      isEditableStatus(assignment.status)
  );

// The price stays fixed once a tutor is chosen or the work is paid for.
export const isBudgetLocked = (assignment: EditableAssignment | null | undefined) =>
  Boolean(assignment?.assignedTutor) || assignment?.paymentStatus === 'paid';

export type AssignmentEditFields = {
  title: string;
  description: string;
  subject: string;
  deadline: string; // ISO string
  topics: string[];
  budget?: number;
};

// What the server is sent. Plain JSON when there are no new files, so an empty
// topic list really clears the topics; a multipart form when files are added.
export const buildAssignmentUpdate = (
  fields: AssignmentEditFields,
  options: { budgetLocked: boolean; newFiles?: File[] }
): Record<string, unknown> | FormData => {
  const body: Record<string, unknown> = {
    title: fields.title.trim(),
    description: fields.description.trim(),
    subject: fields.subject.trim(),
    deadline: fields.deadline,
    topics: fields.topics,
  };
  if (!options.budgetLocked && typeof fields.budget === 'number' && fields.budget > 0) {
    body.budget = fields.budget;
  }

  const newFiles = options.newFiles || [];
  if (newFiles.length === 0) return body;

  const form = new FormData();
  Object.entries(body).forEach(([key, value]) => {
    if (key === 'topics') return;
    form.append(key, String(value));
  });
  // A single empty entry tells the server to clear the list.
  if (fields.topics.length === 0) form.append('topics', '');
  fields.topics.forEach((topic) => form.append('topics', topic));
  newFiles.forEach((file) => form.append('attachments', file));
  return form;
};
