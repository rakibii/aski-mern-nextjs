export interface ChatUser {
  _id: string;
  name: string;
  email: string;
  avatar?: string;
  subjects?: string[];
  isActive?: boolean;
  roles?: string[];
}

export interface Chat {
  _id: string;
  name?: string;
  description?: string;
  type: 'direct' | 'group';
  participants: ChatUser[];
  assignment?: {
    _id: string;
    title?: string;
    deadline?: string;
    estimatedCost?: number;
    budget?: number;
    description?: string;
    student?: string;
  };
  assignmentTitle?: string;
  creator: string;
  avatar?: string;
  isActive: boolean;
  lastMessage?: {
    content: string;
    /** No sender on automatic messages from Aski (type "system") */
    sender: ChatUser | null;
    createdAt: string;
    type?: 'text' | 'file' | 'image' | 'offer' | 'system';
    meta?: Record<string, any> | null;
    attachments?: {
      filename: string;
      originalName: string;
      mimetype: string;
      size: number;
      url: string;
    }[];
  };
  unreadCount?: number;
  isLockedUntil?: string;
  session?: {
    _id: string;
    subject?: string;
    scheduledTime?: string;
    duration?: number;
    price?: number;
    status?: 'scheduled' | 'completed' | 'cancelled';
  };
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  _id: string;
  chat: string | { _id?: string };
  /** No sender on automatic messages from Aski (type "system") */
  sender: ChatUser | string | null;
  content?: string;
  type: 'text' | 'file' | 'image' | 'offer' | 'system';
  attachments?: {
    filename: string;
    originalName: string;
    mimetype: string;
    size: number;
    url: string;
  }[];
  meta?: Record<string, any> | null;
  readBy: {
    user: string;
    readAt: Date;
  }[];
  isEdited: boolean;
  isDeleted: boolean;
  editedAt?: string;
  deletedAt?: string;
  replyTo?: string;
  createdAt: string;
  updatedAt: string;
  status?: 'sending' | 'error';
  tempId?: string;
  /** Why a message failed to send, shown on the failed bubble */
  failReason?: string;
}

export interface ChatResponse {
  status: string;
  message: string;
  data?: any;
}

export interface CreateChatRequest {
  name?: string;
  description?: string;
  type: 'direct' | 'group';
  participants: string[];
  tutorId?: string;
  assignmentId?: string;
  proposalId?: string;
}

export interface SendMessageRequest {
  chatId: string;
  content?: string;
  type?: 'text' | 'file' | 'image';
  replyTo?: string;
  /** Lets the sender match the saved message to its "sending" copy */
  tempId?: string;
}

export interface GetMessagesRequest {
  chatId: string;
  page?: number;
  limit?: number;
  before?: string;
}

export interface MarkAsReadRequest {
  chatId: string;
}
