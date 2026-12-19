'use client';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {
  ArrowLeft,
  BadgeDollarSign,
  Check,
  ChevronDown,
  MoreVertical,
  MoreHorizontal,
  Paperclip,
  Phone,
  Search,
  Send,
  X,
  Pencil,
  Trash2,
  Play,
  Download,
  Maximize2,
  Calendar,
  DollarSign,
  Clipboard,
  Info,
  Loader2,
} from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';

import { useChatContext } from '@/contexts/ChatContext';
import { useGetUserQuery } from '@/lib/services/auth';
import {
  useDeleteMessageMutation,
  useEditMessageMutation,
  useLeaveChatMutation,
  useGetChatAssignmentsQuery,
} from '@/lib/services/chat';
import {
  useAcceptOfferMutation,
  useCreateOfferMutation,
  useDeclineOfferMutation,
  useGetActiveOfferQuery,
} from '@/lib/services/customOffers';
import { useProcessPaymentMutation } from '@/lib/services/assignments';
import { useFeatureFlags } from '@/hooks/useFeatureFlags';
import CustomOfferCard, { type OfferMeta } from './CustomOfferCard';
import OfferPaymentDialog from './OfferPaymentDialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { DEFAULT_CURRENCY, formatCurrency } from '@/lib/currency';
import { RoleBadge } from '@/components/common/RoleBadge';
import { isSystemMessage, messageTextFor } from '../systemMessage';
import { assignmentBadges } from '../assignmentBadges';
import { Badge } from './AssignmentBadge';

const MAX_MESSAGE_LENGTH = 1000;

interface ChatWindowProps {
  onBackToList?: () => void;
  onOpenDetails?: () => void;
  /** The details panel is open beside the chat (wide screens). */
  detailsOpen?: boolean;
}

const ChatWindow = ({ onBackToList, onOpenDetails, detailsOpen = false }: ChatWindowProps) => {
  const {
    selectedChat,
    messages,
    sendMessage,
    retryMessage,
    sendFile,
    currentUserId,
    onlineUsers,
    typingUsers,
    startTyping,
    stopTyping,
    refreshChats,
    refreshMessages,
    clearSelectedChat,
    removeChatLocally,
    messagesLoading,
    messagesError,
    loadOlderMessages,
    hasMoreMessages,
    loadingOlderMessages,
  } = useChatContext();
  const { data: userData } = useGetUserQuery();
  const currentUser = userData?.user;
  const isTutor = currentUser?.roles?.includes('tutor');
  const currency = currentUser?.wallet?.currency || DEFAULT_CURRENCY;
  const formatAmount = (value?: number) => formatCurrency(value, currency);

  const [newMessage, setNewMessage] = useState('');
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const { features } = useFeatureFlags();
  const [offerModalMode, setOfferModalMode] = useState<'create' | 'edit'>('create');
  
  // Real-time chat lock countdown timer
  const [lockTimeRemaining, setLockTimeRemaining] = useState<number>(0);

  // Refresh the chat list once when the lock ends, then stop. Refreshing on
  // every tick after the lock passed sent a request per second and hit the
  // rate limit for everyone on the same network.
  const lockRefreshedForRef = useRef<string | null>(null);

  useEffect(() => {
    if (!selectedChat?.isLockedUntil) {
      setLockTimeRemaining(0);
      return;
    }

    const lockKey = `${selectedChat._id}:${selectedChat.isLockedUntil}`;
    const lockDate = new Date(selectedChat.isLockedUntil);
    let interval: ReturnType<typeof setInterval> | null = null;

    const updateTimer = () => {
      const diff = lockDate.getTime() - Date.now();
      if (diff > 0) {
        setLockTimeRemaining(diff);
        return;
      }
      setLockTimeRemaining(0);
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
      if (lockRefreshedForRef.current !== lockKey) {
        lockRefreshedForRef.current = lockKey;
        refreshChats();
      }
    };

    updateTimer();
    if (lockDate.getTime() > Date.now()) {
      interval = setInterval(updateTimer, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [selectedChat?._id, selectedChat?.isLockedUntil, refreshChats]);



  const formatLockTime = (ms: number) => {
    const totalSecs = Math.floor(ms / 1000);
    const days = Math.floor(totalSecs / 86400);
    const hours = Math.floor((totalSecs % 86400) / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;

    const parts = [];
    if (days > 0) parts.push(`${days}d`);
    if (hours > 0 || days > 0) parts.push(`${hours}h`);
    if (mins > 0 || hours > 0 || days > 0) parts.push(`${mins}m`);
    parts.push(`${secs}s`);

    return parts.join(' ');
  };
  const [offerTitle, setOfferTitle] = useState('');
  const [offerDescription, setOfferDescription] = useState('');
  const [offerBudget, setOfferBudget] = useState('');
  const [offerDeadline, setOfferDeadline] = useState('');
  const [offerNote, setOfferNote] = useState('');
  const [offerError, setOfferError] = useState('');
  const [offerActionId, setOfferActionId] = useState<string | null>(null);
  // The offer the student is paying for (Accept opens the payment step).
  const [payOffer, setPayOffer] = useState<OfferMeta | null>(null);
  const [payMethod, setPayMethod] = useState('bkash');
  const [openingPayment, setOpeningPayment] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [messageToDelete, setMessageToDelete] = useState<any | null>(null);
  const [chatDeleteOpen, setChatDeleteOpen] = useState(false);
  const [stagedFiles, setStagedFiles] = useState<{ file: File; preview: string; type: string }[]>(
    []
  );
  const [mediaViewer, setMediaViewer] = useState<{
    url: string;
    type: string;
    name: string;
  } | null>(null);
  const [tasksModalOpen, setTasksModalOpen] = useState(false);
  const [selectedAssignmentForEdit, setSelectedAssignmentForEdit] = useState<any>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isNearBottomRef = useRef(true);
  const skipAutoScrollRef = useRef(false);
  const pendingScrollRestoreRef = useRef<{ height: number; top: number } | null>(null);

  const { data: activeOfferResponse, refetch: refetchOffer } = useGetActiveOfferQuery(
    selectedChat?._id || '',
    { skip: !selectedChat }
  );

  const activeOffer = activeOfferResponse?.data || null;
  const [createOffer, { isLoading: isSendingOffer }] = useCreateOfferMutation();
  const [acceptOffer] = useAcceptOfferMutation();
  const [declineOffer] = useDeclineOfferMutation();
  const [processPayment] = useProcessPaymentMutation();
  const [editMessage] = useEditMessageMutation();
  const [deleteMessage] = useDeleteMessageMutation();
  const [leaveChat, { isLoading: leavingChat }] = useLeaveChatMutation();
  const { data: assignmentsResponse, refetch: refetchAssignments } = useGetChatAssignmentsQuery(
    selectedChat?._id || '',
    { skip: !selectedChat }
  );
  const activeAssignments = assignmentsResponse?.data || [];

  const apiBaseUrl =
    process.env.NEXT_PUBLIC_API_URL || process.env.REACT_APP_API_URL || 'http://localhost:8000';

  const resolveFileUrl = (url?: string) => {
    if (!url) return '';
    if (url.startsWith('http') || url.startsWith('blob:')) return url;
    return `${apiBaseUrl}${url}`;
  };

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  const handleMessagesScroll = () => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    isNearBottomRef.current = distanceFromBottom < 150;
  };

  const handleLoadOlder = () => {
    const container = scrollContainerRef.current;
    if (container) {
      pendingScrollRestoreRef.current = {
        height: container.scrollHeight,
        top: container.scrollTop,
      };
    }
    loadOlderMessages();
  };

  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    const restore = pendingScrollRestoreRef.current;
    if (container && restore && container.scrollHeight > restore.height) {
      container.scrollTop = container.scrollHeight - restore.height + restore.top;
      pendingScrollRestoreRef.current = null;
      skipAutoScrollRef.current = true;
      isNearBottomRef.current = false;
    }
  }, [messages]);

  useEffect(() => {
    if (skipAutoScrollRef.current) {
      skipAutoScrollRef.current = false;
      return;
    }
    if (isNearBottomRef.current) {
      scrollToBottom();
    }
  }, [messages]);

  useEffect(() => {
    isNearBottomRef.current = true;
  }, [selectedChat]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const content = newMessage.trim();

    if (!content && stagedFiles.length === 0) return;

    if (content.length > MAX_MESSAGE_LENGTH) {
      toast.error('Message too long');
      return;
    }

    const filesToSend = stagedFiles.map((s) => s.file);
    const previewsToClear = stagedFiles.map((s) => s.preview);

    // Clear instantly for better UX
    setStagedFiles([]);
    setNewMessage('');
    if (inputRef.current) inputRef.current.style.height = 'auto';
    stopTyping();

    try {
      if (filesToSend.length > 0) {
        await sendFile(filesToSend, content);
      } else if (content) {
        await sendMessage(content);
      }

      // Cleanup staged previews after sending
      previewsToClear.forEach((p) => URL.revokeObjectURL(p));
    } catch (error) {
      console.error('Failed to send message:', error);
      // Optional: restoration logic if needed, but per request we show error in message area.
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    if (stagedFiles.length + files.length > 5) {
      toast.error('You can only attach up to 5 files at a time');
      return;
    }

    const newStaged = files.map((file) => ({
      file,
      preview: URL.createObjectURL(file),
      type: file.type,
    }));

    setStagedFiles((prev) => [...prev, ...newStaged]);
    if (e.target) {
      e.target.value = '';
    }
  };

  const removeStagedFile = (index: number) => {
    setStagedFiles((prev) => {
      const next = [...prev];
      URL.revokeObjectURL(next[index].preview);
      next.splice(index, 1);
      return next;
    });
  };

  const handleTyping = (value: string) => {
    setNewMessage(value);
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
      inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 160)}px`;
    }
    if (!selectedChat) return;
    startTyping();
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = setTimeout(() => {
      stopTyping();
    }, 1200);
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
    }
    // Clear staged files when switching chats.
    setStagedFiles((prev) => {
      prev.forEach((s) => URL.revokeObjectURL(s.preview));
      return [];
    });
  }, [selectedChat]);

  // Cleanup effect
  useEffect(() => {
    return () => {
      stagedFiles.forEach((s) => URL.revokeObjectURL(s.preview));
    };
  }, [stagedFiles]);
  const openOfferModal = (mode: 'create' | 'edit' = 'create', assignmentToEdit?: any) => {
    setOfferModalMode(mode);
    if (mode === 'edit' && assignmentToEdit) {
      setOfferTitle(assignmentToEdit.title || '');
      setOfferDescription(assignmentToEdit.description || '');
      setOfferBudget(
        assignmentToEdit.budget?.toString() || assignmentToEdit.estimatedCost?.toString() || ''
      );
      setOfferDeadline(
        assignmentToEdit.deadline
          ? new Date(assignmentToEdit.deadline).toISOString().split('T')[0]
          : ''
      );
      setSelectedAssignmentForEdit(assignmentToEdit);
    } else {
      setOfferTitle('');
      setOfferDescription('');
      setOfferBudget('');
      setOfferDeadline('');
      setSelectedAssignmentForEdit(null);
    }
    setOfferNote('');
    setOfferError('');
    setOfferModalOpen(true);
  };

  // Listen to open-edit-offer event from the right sidebar
  useEffect(() => {
    const handleOpenEdit = (e: Event) => {
      const assignment = (e as CustomEvent).detail;
      if (assignment) {
        openOfferModal('edit', assignment);
      }
    };
    window.addEventListener('open-edit-offer', handleOpenEdit);
    return () => window.removeEventListener('open-edit-offer', handleOpenEdit);
  }, []);

  // An offer card that arrives, or changes status, over the live connection
  // also refreshes the chat's open offer and its assignments, so the tutor's
  // "Send Custom Offer" button and the side panel are right without a reload.
  const offerSignature = messages
    .filter((msg) => msg.type === 'offer' && msg.meta?.offerId)
    .map((msg) => `${msg.meta?.offerId}:${msg.meta?.status || 'pending'}`)
    .join('|');
  const lastOfferSignatureRef = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedChat?._id) return;
    const key = `${selectedChat._id}#${offerSignature}`;
    if (lastOfferSignatureRef.current === null) {
      lastOfferSignatureRef.current = key;
      return;
    }
    if (lastOfferSignatureRef.current === key) return;
    lastOfferSignatureRef.current = key;
    refetchOffer();
    refetchAssignments();
  }, [offerSignature, selectedChat?._id, refetchOffer, refetchAssignments]);

  if (!selectedChat) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gray-50">
        <div className="text-center text-gray-400">
          <p>Select a chat to start messaging</p>
        </div>
      </div>
    );
  }

  const assignment = selectedChat.assignment;
  const assignmentTitle = assignment?.title || selectedChat.assignmentTitle;
  const assignmentBudget = assignment?.budget ?? assignment?.estimatedCost;
  const assignmentDeadline = assignment?.deadline;
  const assignmentStudent = assignment?.student as any;
  const resolvedStudentId =
    typeof assignmentStudent === 'string' ? assignmentStudent : assignmentStudent?._id;
  const studentId =
    resolvedStudentId ||
    selectedChat.participants.find((p: any) => !p.roles?.includes('tutor'))?._id;
  const studentHasMessaged = studentId
    ? messages.some((msg) => {
        const senderId = typeof msg.sender === 'string' ? msg.sender : msg.sender?._id;
        return senderId === studentId;
      })
    : true;
  // A chat that opened when the student paid starts with Aski's automatic
  // message (older ones, with the tutor's greeting); the tutor may write in it
  // without waiting.
  const openedByPayment = messages.some((msg) => msg.meta?.kind === 'payment_greeting');
  const tutorBlocked = Boolean(
    isTutor && selectedChat.type === 'direct' && !studentHasMessaged && !openedByPayment
  );

  // Accept and Decline are only for the student the offer was sent to. Every
  // account has the "user" role, so the role alone said yes for tutors too.
  // New offer cards name their student, so the buttons show the moment the
  // card arrives; older cards are checked against the chat's open offer.
  const isOfferRecipient = (meta?: OfferMeta | null) => {
    if (!meta?.offerId || !currentUserId) return false;
    if (meta.student) return String(meta.student) === String(currentUserId);
    if (!activeOffer || String(activeOffer._id) !== String(meta.offerId)) return false;
    const offerStudent = activeOffer.student as unknown;
    const offerStudentId =
      typeof offerStudent === 'string'
        ? offerStudent
        : (offerStudent as { _id?: string } | null)?._id;
    return Boolean(offerStudentId) && String(offerStudentId) === String(currentUserId);
  };
  const isOfferTutor = Boolean(
    activeOffer &&
      String(
        typeof activeOffer.tutor === 'string'
          ? activeOffer.tutor
          : (activeOffer.tutor as { _id?: string } | null)?._id
      ) === String(currentUserId)
  );
  const typingList = typingUsers[selectedChat._id] || [];

  const getChatName = () => {
    if (selectedChat.type === 'direct') {
      const otherParticipant = selectedChat.participants.find((p: any) => p._id !== currentUserId);
      return otherParticipant?.name || 'Unknown User';
    }
    return selectedChat.name || 'Group Chat';
  };

  const isUserOnline = () => {
    if (selectedChat.type === 'group') return false;
    const otherParticipant = selectedChat.participants.find((p: any) => p._id !== currentUserId);
    return otherParticipant && onlineUsers.some((u) => u._id === otherParticipant._id);
  };


  const handleOfferSubmit = async () => {
    if (!selectedChat) return;

    // Title is required only when creating a new assignment
    if (offerModalMode === 'create' && !offerTitle.trim()) {
      setOfferError('Assignment title is required.');
      return;
    }

    const budgetValue = Number(offerBudget);
    if (!Number.isFinite(budgetValue) || budgetValue <= 0) {
      setOfferError('Budget must be a positive number.');
      return;
    }
    if (!offerDeadline) {
      setOfferError('Deadline is required.');
      return;
    }
    const deadlineDate = new Date(offerDeadline);
    if (Number.isNaN(deadlineDate.getTime()) || deadlineDate.getTime() <= Date.now()) {
      setOfferError('Deadline must be in the future.');
      return;
    }

    try {
      await createOffer({
        conversationId: selectedChat._id,
        assignmentId: offerModalMode === 'edit' ? selectedAssignmentForEdit?._id : undefined,
        title: offerTitle.trim(),
        description: offerDescription.trim(),
        proposedBudget: budgetValue,
        proposedDeadline: deadlineDate.toISOString(),
        message: offerNote,
      }).unwrap();
      setOfferModalOpen(false);
      setTasksModalOpen(false); // Close tasks modal too if it was open
      refetchOffer();
      refetchAssignments();
      refreshMessages();
    } catch (error: any) {
      setOfferError(error?.data?.message || 'Failed to send offer.');
    }
  };

  const handleEditMessage = (msg: any) => {
    setEditingMessageId(msg._id);
    setEditingContent(msg.content || '');
  };

  const cancelEditMessage = () => {
    setEditingMessageId(null);
    setEditingContent('');
  };

  const saveEditedMessage = async () => {
    if (!editingMessageId) return;
    const content = editingContent.trim();
    if (!content) {
      toast.error('Message cannot be empty');
      return;
    }
    try {
      await editMessage({ messageId: editingMessageId, content }).unwrap();
      cancelEditMessage();
      refreshMessages();
    } catch {
      // Error toast handled by centralized middleware
    }
  };

  const confirmDeleteMessage = (msg: any) => {
    setMessageToDelete(msg);
  };

  const handleDeleteMessage = async () => {
    if (!messageToDelete?._id) return;
    try {
      await deleteMessage({ messageId: messageToDelete._id }).unwrap();
      setMessageToDelete(null);
      refreshMessages();
    } catch {
      // Error toast handled by centralized middleware
    }
  };

  const handleDeleteChat = async () => {
    if (!selectedChat?._id) return;
    try {
      const deletedChatId = selectedChat._id;
      await leaveChat(deletedChatId).unwrap();
      // Take it out of the list at once, so it is not opened again before
      // the list reloads.
      removeChatLocally(deletedChatId);
      clearSelectedChat();
      refreshChats();
      setChatDeleteOpen(false);
      onBackToList?.();
    } catch {
      // Error toast handled by centralized middleware
    }
  };

  const handleDeclineOffer = async (offerId: string) => {
    try {
      setOfferActionId(offerId);
      await declineOffer(offerId).unwrap();
      await refetchOffer();
      refetchAssignments();
      await refreshMessages();
    } catch (error) {
      console.error('Custom offer action failed:', error);
    } finally {
      setOfferActionId(null);
    }
  };

  // Accept takes the student to payment. The server keeps the offer's terms
  // for the payment; the offer counts as accepted once the payment clears.
  const handleConfirmOfferPayment = async () => {
    const offerId = payOffer?.offerId;
    if (!offerId) return;
    setOpeningPayment(true);
    setOfferActionId(offerId);
    try {
      const accepted = await acceptOffer(offerId).unwrap();
      const assignmentId = accepted?.data?.assignmentId;
      if (!assignmentId) {
        toast.error('Could not start the payment. Please try again.');
        return;
      }
      const checkout = await processPayment({ id: String(assignmentId), method: payMethod }).unwrap();
      const checkoutUrl = checkout?.data?.checkoutUrl;
      if (!checkoutUrl) {
        toast.error('Payment link not available. Please try again.');
        refreshMessages();
        return;
      }
      window.location.href = checkoutUrl;
      return;
    } catch (error) {
      // Error toasts come from the shared middleware.
      console.error('Custom offer payment failed:', error);
      refetchOffer();
      refreshMessages();
    } finally {
      setOpeningPayment(false);
      setOfferActionId(null);
    }
  };

  return (
    <div className="@container flex-1 flex flex-col h-full bg-[#f7f7fb] min-w-0">
      {/* Header */}
      <div className="flex items-center justify-between px-3 sm:px-6 py-3 sm:py-4 sm:short:py-2.5 bg-white/95 border-b border-gray-100 backdrop-blur">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            onClick={onBackToList || clearSelectedChat}
            aria-label="Back to conversations"
            className="lg:hidden inline-flex items-center justify-center rounded-full border border-gray-200 p-2 text-gray-500 hover:bg-gray-50 shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="text-base sm:text-xl font-semibold text-gray-900 truncate">{getChatName()}</h2>
              {selectedChat.type === 'direct' && (
                <RoleBadge
                  roles={selectedChat.participants.find((p: any) => p._id !== currentUserId)?.roles}
                />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-0.5 sm:mt-1">
              {isUserOnline() && <div className="w-2 h-2 rounded-full bg-green-500"></div>}
              <span className="text-xs text-gray-600 font-medium">
                {isUserOnline() ? 'Online' : 'Offline'}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 sm:gap-2 text-gray-400 shrink-0">
          {isTutor && features.customOffers && (
          <button
            onClick={() => openOfferModal('create')}
              disabled={tutorBlocked || Boolean(activeOffer) || lockTimeRemaining > 0}
            aria-label="Send custom offer"
            title="Send custom offer"
            className="inline-flex items-center gap-1.5 cursor-pointer text-nowrap rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm @md:gap-2 @md:px-3"
          >
            <BadgeDollarSign className="h-4 w-4" />
              {/* The label shows only when the chat is wide enough to keep
                  the person's name readable beside it. */}
              <span className="hidden @md:inline">Send Custom Offer</span>
          </button>
          )}
          {/* Opens the details panel. From 1280px it is hidden while the
              panel is already open beside the chat. */}
          <button
            onClick={onOpenDetails}
            className={`${detailsOpen ? 'xl:hidden ' : ''}p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-500`}
            title="Chat details"
            aria-label="Chat details"
          >
            <Info className="h-[18px] w-[18px]" />
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="p-2 hover:bg-gray-100 rounded-full transition-colors" aria-label="Chat options">
                <MoreVertical size={18} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuItem onClick={() => setChatDeleteOpen(true)} className="text-rose-600">
                Delete chat
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Unified Status Bar */}
      {(activeAssignments.length > 0 || selectedChat?.session) ? (
        // Short labels while the chat is narrow, so the bar stays on one line
        // and the messages keep their room.
        <div className="px-4 sm:px-6 py-2.5 short:py-2 bg-white border-b border-gray-100">
          <div className="flex items-center gap-1.5 flex-wrap">
            {activeAssignments.length > 0 ? (
              (() => {
                // Small badges with counts: In progress, Overdue, Time
                // requested, New, Due soon (same rules as the side panel).
                const now = new Date();
                const badgeKeys: { assignment: any; keys: string[] }[] = activeAssignments.map((a: any) => ({
                  assignment: a,
                  keys: assignmentBadges(a, now).map((badge) => badge.key),
                }));
                const withBadge = (key: string) =>
                  badgeKeys.filter((entry) => entry.keys.includes(key)).map((entry) => entry.assignment);
                const overdueAssignments = withBadge('overdue');
                const timeRequested = withBadge('time-requested');
                const newAssignments = withBadge('new');
                const dueSoon = withBadge('due-soon');
                const runningCount = activeAssignments.length - overdueAssignments.length;
                // Opens the side panel on that assignment (to extend the
                // deadline, answer a request for more time, or cancel).
                const focusAssignment = (assignmentId: string) => {
                  onOpenDetails?.();
                  window.dispatchEvent(new CustomEvent('focus-chat-assignment', { detail: assignmentId }));
                };
                return (
                  <>
                    {runningCount > 0 && (
                      <Badge
                        tone="progress"
                        dot
                        label="Active"
                        count={runningCount}
                        title={`${runningCount} active ${runningCount === 1 ? 'assignment' : 'assignments'}`}
                      />
                    )}
                    {overdueAssignments.length > 0 && (
                      <button
                        type="button"
                        onClick={() => focusAssignment(overdueAssignments[0]._id)}
                        className="rounded-full transition-opacity hover:opacity-75"
                        title="Show overdue work"
                      >
                        <Badge tone="danger" dot label="Overdue" count={overdueAssignments.length} />
                      </button>
                    )}
                    {timeRequested.length > 0 && (
                      <button
                        type="button"
                        onClick={() => focusAssignment(timeRequested[0]._id)}
                        className="rounded-full transition-opacity hover:opacity-75"
                        title="Show the request for more time"
                      >
                        <Badge tone="warning" label="Time requested" count={timeRequested.length} />
                      </button>
                    )}
                    {newAssignments.length > 0 && (
                      <Badge tone="new" dot label="New" count={newAssignments.length} title="Started in the last day" />
                    )}
                    {dueSoon.length > 0 && (
                      <button
                        type="button"
                        onClick={() => focusAssignment(dueSoon[0]._id)}
                        className="rounded-full transition-opacity hover:opacity-75"
                        title="Due in the next 24 hours"
                      >
                        <Badge tone="warning" label="Due soon" count={dueSoon.length} />
                      </button>
                    )}
                  </>
                );
              })()
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-gray-300"></span>
                <span className="text-xs text-gray-500 font-medium mr-2">
                  No active assignments
                </span>
              </>
            )}
            {(() => {
              const chatSessionScheduled = selectedChat?.session?.status === 'scheduled';
              const chatSessionCompleted = selectedChat?.session?.status === 'completed';
              
              const assignmentSessionRequested = activeAssignments.some((a: any) => a.requestOneToOneSession);
              const assignmentSessionActive = activeAssignments.some((a: any) => a.requestOneToOneSession && !a.submissionDetails?.oneToOneSessionCompleted);
              
              const isScheduled = chatSessionScheduled || assignmentSessionActive;
              const isCompleted = chatSessionCompleted || (assignmentSessionRequested && !assignmentSessionActive);
              const isRequested = chatSessionScheduled || chatSessionCompleted || assignmentSessionRequested;

              if (!isRequested) {
                return <Badge tone="neutral" label="1:1 session: none" />;
              }
              if (isScheduled) {
                return <Badge tone="progress" dot label="1:1 session scheduled" />;
              }
              if (isCompleted) {
                return <Badge tone="review" label="1:1 session done" />;
              }
              return null;
            })()}
            {(() => {
              const latestDeadlineTime = Math.max(...activeAssignments.map((a: any) => a.deadline ? new Date(a.deadline).getTime() : 0));
              const latestDeadlineDate = latestDeadlineTime > 0 ? new Date(latestDeadlineTime) : null;
              return latestDeadlineDate && (
                <Badge
                  tone="neutral"
                  className="ml-auto"
                  title="Latest deadline"
                  label={
                    <>
                      <span className="hidden @2xl:inline">Latest deadline</span>
                      <span className="@2xl:hidden">Due</span>
                      <span className="font-bold text-primary-700">
                        <span className="@2xl:hidden">{format(latestDeadlineDate, 'MMM d')}</span>
                        <span className="hidden @2xl:inline">{format(latestDeadlineDate, 'MMM d, yyyy')}</span>
                      </span>
                    </>
                  }
                />
              );
            })()}
          </div>
        </div>
      ) : (
        <div className="px-4 sm:px-6 py-2 bg-gray-50/50 border-b border-gray-100 flex items-center gap-2">
          <div className="w-1.5 h-1.5 rounded-full bg-gray-300"></div>
          <span className="text-[11px] font-medium text-gray-400 italic">No assignments active at the moment</span>
        </div>
      )}

      {/* Messages Area */}
      <div
        ref={scrollContainerRef}
        onScroll={handleMessagesScroll}
        className="flex-1 overflow-y-auto no-scrollbar px-4 sm:px-6 py-6 short:py-4 space-y-6"
      >
        {hasMoreMessages && !messagesLoading && (
          <div className="flex justify-center pb-2">
            <button
              type="button"
              onClick={handleLoadOlder}
              disabled={loadingOlderMessages}
              className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-1.5 text-xs font-medium text-gray-600 shadow-sm hover:bg-gray-50 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
            >
              {loadingOlderMessages ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading...
                </>
              ) : (
                'Load older messages'
              )}
            </button>
          </div>
        )}

        {messagesLoading && (
          <div className="space-y-4">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="flex gap-3">
                <div className="h-10 w-10 rounded-full bg-gray-100" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-24 rounded bg-gray-100" />
                  <div className="h-4 w-full rounded bg-gray-100" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!messagesLoading && Boolean(messagesError) && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            Unable to load messages. Please try again.
          </div>
        )}

        {!messagesLoading && !Boolean(messagesError) && messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center text-center text-sm text-gray-500">
            <p className="font-semibold text-gray-700">No messages yet</p>
            <p className="mt-1">Start the conversation and your messages will appear here.</p>
          </div>
        )}

        {!messagesLoading &&
          !Boolean(messagesError) &&
          messages.map((msg, index) => {
            // Automatic messages from Aski: a small notice in the middle, in
            // the words meant for this person (student or tutor).
            if (isSystemMessage(msg)) {
              // A tutor's request for more time that the student can still
              // answer: a button opens it in the side panel.
              const noticeAssignmentId = String(msg.meta?.assignmentId || '');
              const canReviewRequest =
                msg.meta?.kind === 'extension_requested' &&
                Boolean(noticeAssignmentId) &&
                String(msg.meta?.studentId || '') === String(currentUserId || '') &&
                activeAssignments.some(
                  (a: any) =>
                    String(a._id) === noticeAssignmentId && a.overdueExtension?.status === 'pending'
                );
              return (
                <div key={msg._id} className="flex justify-center px-2">
                  <div className="max-w-[90%] sm:max-w-[75%] rounded-2xl border border-primary-100 bg-primary-50 px-4 py-2.5 text-center">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-primary-600">
                      Aski
                    </span>
                    <p className="mt-0.5 text-sm leading-relaxed text-gray-700 break-words whitespace-pre-wrap">
                      {messageTextFor(msg, currentUserId)}
                    </p>
                    {canReviewRequest && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenDetails?.();
                          window.dispatchEvent(
                            new CustomEvent('focus-chat-assignment', { detail: noticeAssignmentId })
                          );
                        }}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-700 transition-colors"
                      >
                        Review request
                      </button>
                    )}
                    <span className="mt-1 block text-[10px] text-gray-400">
                      {format(new Date(msg.createdAt), 'hh:mm a')}
                    </span>
                  </div>
                </div>
              );
            }

            const sender =
              typeof msg.sender === 'object' && msg.sender
                ? msg.sender
                : { _id: msg.sender as string, name: 'Unknown', avatar: undefined };
            const senderId = sender?._id;
            const isMe = senderId === currentUserId;
            const prevSender = messages[index - 1]?.sender;
            const prevSenderId =
              typeof prevSender === 'object' && prevSender
                ? prevSender?._id
                : (prevSender as string | undefined);
            const showAvatar = !isMe && (index === 0 || prevSenderId !== senderId);
            const isRead = isMe && msg.readBy?.some((entry) => entry.user !== currentUserId);
            const offerId = msg.meta?.offerId;
            const canEdit = isMe && msg.type === 'text' && !msg.isDeleted;
            const canDelete = isMe && !msg.isDeleted;
            const isEditing = editingMessageId === msg._id;

            return (
              <div key={msg._id} className={`flex gap-3 ${isMe ? 'flex-row-reverse' : ''}`}>
                {!isMe && (
                  <div className="w-10 h-10 flex-shrink-0">
                    {showAvatar ? (
                      sender.avatar ? (
                        <Image
                          src={sender.avatar}
                          alt={sender.name}
                          width={40}
                          height={40}
                          className="w-10 h-10 rounded-full object-cover"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 font-medium text-sm">
                          {(sender.name || 'U').charAt(0)}
                        </div>
                      )
                    ) : (
                      <div className="w-10" />
                    )}
                  </div>
                )}

                <div
                  className={`flex flex-col max-w-[85%] sm:max-w-[70%] ${isMe ? 'items-end' : 'items-start'}`}
                >
                  {!isMe && showAvatar && (
                    <span className="text-sm font-medium text-gray-500 mb-1 ml-1">
                      {sender.name || 'Unknown'}
                    </span>
                  )}

                  {msg.type === 'offer' ? (
                    <CustomOfferCard
                      meta={(msg.meta || {}) as OfferMeta}
                      fallbackTitle={assignmentTitle}
                      isRecipient={isOfferRecipient(msg.meta as OfferMeta)}
                      counterpartName={getChatName()}
                      formatAmount={formatAmount}
                      busy={Boolean(offerId) && offerActionId === offerId}
                      onAccept={() => {
                        setPayOffer((msg.meta || null) as OfferMeta | null);
                      }}
                      onDecline={() => offerId && handleDeclineOffer(String(offerId))}
                    />
                  ) : (
                    <div className="relative group w-full">
                      <div
                        className={`p-2 pl-4 rounded-2xl text-sm leading-relaxed break-words whitespace-pre-wrap transition-opacity ${
                          isMe
                            ? 'bg-primary-600 text-white rounded-tr-none shadow-sm'
                            : 'bg-white text-gray-800 rounded-tl-none border border-gray-100 shadow-sm'
                        } ${msg.status === 'sending' ? 'opacity-60 cursor-not-allowed' : ''} ${msg.status === 'error' ? 'border-rose-300' : ''}`}
                      >
                        {msg.status === 'error' && (
                          <button
                            type="button"
                            onClick={() => msg.tempId && retryMessage(msg.tempId)}
                            disabled={Boolean(msg.type && msg.type !== 'text')}
                            title={msg.failReason || 'Message not sent'}
                            className="absolute inset-0 z-10 bg-rose-50/40 rounded-2xl flex items-center justify-center backdrop-blur-[1px] cursor-pointer disabled:cursor-default"
                          >
                            <span className="bg-rose-600 text-white text-[10px] font-bold px-2 py-1 rounded-full flex items-center gap-1 shadow-sm">
                              <X size={10} strokeWidth={3} />
                              {msg.type && msg.type !== 'text' ? 'Failed' : 'Failed · Tap to retry'}
                            </span>
                          </button>
                        )}
                        {msg.isDeleted ? (
                          <span className={isMe ? 'text-white/70 italic' : 'text-gray-400 italic'}>
                            This message was deleted
                          </span>
                        ) : isEditing ? (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between text-xs text-gray-400">
                              <span>Editing message</span>
                              <span>
                                {editingContent.length}/{MAX_MESSAGE_LENGTH}
                              </span>
                            </div>
                            <Textarea
                              value={editingContent}
                              onChange={(event) => setEditingContent(event.target.value)}
                              rows={3}
                              className="text-gray-900 bg-white"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={cancelEditMessage}
                                className="border-gray-300 text-gray-700 hover:bg-gray-50"
                              >
                                Cancel
                              </Button>
                              <Button size="sm" onClick={saveEditedMessage}>
                                Save changes
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <>
                            {msg.content}
                            {msg.attachments && msg.attachments.length > 0 && (
                              <div
                                className={`flex flex-wrap gap-2 ${isMe ? 'justify-end' : 'justify-start'}`}
                              >
                                {msg.attachments.map((file, idx) => {
                                  const isImage = file.mimetype.startsWith('image/');
                                  const isVideo = file.mimetype.startsWith('video/');
                                  const fileUrl = resolveFileUrl(file.url);

                                  if (isImage) {
                                    return (
                                      <div
                                        key={`${msg._id}-${idx}`}
                                        className="relative w-40 h-40 rounded-lg overflow-hidden cursor-pointer border border-black/5"
                                        onClick={() =>
                                          setMediaViewer({
                                            url: fileUrl,
                                            type: file.mimetype,
                                            name: file.originalName,
                                          })
                                        }
                                      >
                                        <Image
                                          src={fileUrl}
                                          alt={file.originalName}
                                          fill
                                          className="object-cover transition-transform hover:scale-105"
                                        />
                                      </div>
                                    );
                                  }

                                  if (isVideo) {
                                    return (
                                      <div
                                        key={`${msg._id}-${idx}`}
                                        className="relative w-40 h-40 rounded-lg overflow-hidden cursor-pointer bg-black/90 flex flex-col items-center justify-center border border-black/5"
                                        onClick={() =>
                                          setMediaViewer({
                                            url: fileUrl,
                                            type: file.mimetype,
                                            name: file.originalName,
                                          })
                                        }
                                      >
                                        <Play size={40} className="text-white opacity-50" />
                                        <span className="text-[10px] text-white/50 mt-2 truncate w-32 text-center px-2">
                                          {file.originalName}
                                        </span>
                                        <div className="absolute top-2 right-2 p-1 bg-black/30 rounded-full">
                                          <Maximize2 size={12} className="text-white" />
                                        </div>
                                      </div>
                                    );
                                  }

                                  return (
                                    <a
                                      key={`${msg._id}-${idx}`}
                                      href={fileUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                                        isMe
                                          ? 'border-white/10 bg-white/10 text-white/90 hover:bg-white/20'
                                          : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                                      }`}
                                    >
                                      <Paperclip size={14} />
                                      <span className="truncate max-w-[120px]">
                                        {file.originalName}
                                      </span>
                                      <Download size={14} className="ml-2 opacity-50" />
                                    </a>
                                  );
                                })}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                      {(canEdit || canDelete) && !isEditing && !msg.isDeleted && (
                        <div
                          className={`absolute top-1/2 -translate-y-1/2 -left-8 opacity-0 group-hover:opacity-100 transition-opacity`}
                        >
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-gray-100 text-gray-400 transition-colors"
                                aria-label="Message actions"
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-44">
                              {canEdit && (
                                <DropdownMenuItem onClick={() => handleEditMessage(msg)}>
                                  <Pencil className="mr-2 h-4 w-4" />
                                  Edit message
                                </DropdownMenuItem>
                              )}
                              {canDelete && (
                                <DropdownMenuItem
                                  className="text-rose-600"
                                  onClick={() => confirmDeleteMessage(msg)}
                                >
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  Delete message
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center gap-2 mt-1 px-1">
                    <span className="text-[11px] text-gray-400">
                      {format(new Date(msg.createdAt), 'hh:mm a')}
                    </span>
                    {!msg.isDeleted && msg.editedAt && (
                      <span className="text-[10px] text-gray-400">Edited</span>
                    )}
                    {!msg.isDeleted && msg.meta?.automatic && (
                      <span className="text-[10px] text-gray-400">Automatic message</span>
                    )}
                    {isMe && (
                      <span className="text-[10px] text-gray-400">{isRead ? 'Read' : 'Sent'}</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

        {typingList.length > 0 && (
          <div className="text-xs text-gray-500">
            {typingList[0]?.name || 'Someone'} is typing...
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-4 bg-white border-t border-gray-100 relative">
        {/* Chat locking overlay removed so users can always message regardless of booked sessions */}

        {tutorBlocked && (
          <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
            Waiting for the student to start the conversation.
          </div>
        )}
        {activeOffer && isOfferTutor && (
          <div className="mb-3 rounded-lg border border-primary-200 bg-primary-50 px-3 py-2 text-xs text-primary-700">
            {activeOffer.status === 'awaiting_payment'
              ? 'The student accepted your custom offer and is paying for it.'
              : 'Your custom offer is waiting for the student. You can send a new one once they answer.'}
          </div>
        )}

        {/* Staged Files Preview */}
        {stagedFiles.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-3">
            {stagedFiles.map((staged, index) => (
              <div
                key={index}
                className="relative group w-16 h-16 rounded-lg overflow-hidden border border-gray-200 bg-gray-50 flex items-center justify-center"
              >
                {staged.type.startsWith('image/') ? (
                  <Image src={staged.preview} alt="preview" fill className="object-cover" />
                ) : staged.type.startsWith('video/') ? (
                  <div className="flex flex-col items-center">
                    <Play size={20} className="text-gray-400" />
                    <span className="text-[10px] text-gray-500">Video</span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center">
                    <Paperclip size={20} className="text-gray-400" />
                    <span className="text-[10px] text-gray-500 truncate w-12 text-center">
                      {staged.file.name}
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => removeStagedFile(index)}
                  className="absolute top-0 right-0 p-1 bg-black/50 text-white rounded-bl-lg"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleSend} className="flex flex-col gap-2 bg-[#F3F4F9] p-3 rounded-2xl">
          <div className="flex items-end gap-3">
            <input
              type="file"
              ref={fileInputRef}
              accept=".jpg,.jpeg,.png,.gif,.webp,.pdf,.doc,.docx,.mp4,.webm,.ogg"
              multiple
              className="hidden"
              onChange={handleFileSelect}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-2 mb-0.5 text-gray-400 hover:text-gray-600 transition-colors shrink-0"
              disabled={tutorBlocked}
            >
              <Paperclip size={20} />
            </button>

            <textarea
              ref={inputRef}
              value={newMessage}
              onChange={(e) => handleTyping(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Type a message..."
              maxLength={MAX_MESSAGE_LENGTH}
              disabled={tutorBlocked}
              rows={1}
              className="flex-1 bg-transparent border-none outline-none focus:outline-none focus:ring-0 focus-visible:ring-0 focus-visible:outline-none text-gray-700 placeholder-gray-400 text-sm resize-none max-h-40 leading-6 p-1 py-1.5"
            />

            <button
              type="submit"
              disabled={
                (!newMessage.trim() && stagedFiles.length === 0) ||
                newMessage.length > MAX_MESSAGE_LENGTH ||
                tutorBlocked
              }
              className="p-2 mb-0.5 text-[#2563EB] hover:bg-white rounded-xl transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
            >
              <Send size={20} />
            </button>
          </div>
        </form>
      </div>

      <OfferPaymentDialog
        open={Boolean(payOffer)}
        offer={payOffer}
        tutorName={getChatName()}
        formatAmount={formatAmount}
        method={payMethod}
        onMethodChange={setPayMethod}
        submitting={openingPayment}
        onOpenChange={(open) => {
          if (!open) setPayOffer(null);
        }}
        onConfirm={handleConfirmOfferPayment}
      />

      <Dialog open={offerModalOpen} onOpenChange={setOfferModalOpen}>
        <DialogContent className="sm:max-w-[650px] p-0 overflow-hidden border-none shadow-2xl rounded-3xl">
          <div className="bg-indigo-600 p-6 text-white">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold flex items-center gap-2">
                <Pencil className="h-5 w-5" />
                {offerModalMode === 'edit' ? 'Edit Assignment Offer' : 'Send Custom Offer'}
              </DialogTitle>
              <p className="text-indigo-100 text-sm mt-1">
                {offerModalMode === 'edit'
                  ? 'Adjust terms for the existing assignment'
                  : 'Define assignment terms for the student'}
              </p>
            </DialogHeader>
          </div>

          <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto non-scrollbar">
            {/* Details Section - Collapsed for Edit mode */}
            <div className="space-y-4">
              {offerModalMode === 'edit' ? (
                <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100">
                  <div className="flex justify-between items-start mb-1">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      Active Assignment
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-gray-900 line-clamp-1">{offerTitle}</h4>
                  {offerDescription && (
                    <p className="text-xs text-gray-500 mt-1 line-clamp-2">{offerDescription}</p>
                  )}
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-gray-500 flex items-center gap-1.5 ml-1">
                      <Clipboard size={14} />
                      Assignment Title
                    </label>
                    <Input
                      value={offerTitle}
                      onChange={(e) => setOfferTitle(e.target.value)}
                      placeholder="e.g. Mathematics Home Task"
                      className="bg-gray-50 border-gray-100 focus:bg-white focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600 rounded-xl transition-all h-11 text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-gray-500 flex items-center gap-1.5 ml-1">
                      <Info size={14} />
                      Assignment Details
                    </label>
                    <Textarea
                      value={offerDescription}
                      onChange={(e) => setOfferDescription(e.target.value)}
                      placeholder="Describe the work to be done..."
                      rows={3}
                      className="bg-gray-50 border-gray-100 focus:bg-white focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600 rounded-xl transition-all text-sm resize-none"
                    />
                  </div>
                </>
              )}

              {assignmentDeadline && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-100 text-amber-700">
                  <Info size={14} />
                  <span className="text-[11px] font-medium">
                    Original deadline: {format(new Date(assignmentDeadline), 'MMM dd, yyyy')}
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-500 flex items-center gap-1.5 ml-1">
                  <DollarSign size={14} />
                  Proposed Budget
                </label>
                <div className="relative group">
                  <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-indigo-600 transition-colors">
                    <span className="text-sm font-medium">$</span>
                  </div>
                  <Input
                    type="number"
                    value={offerBudget}
                    onChange={(e) => setOfferBudget(e.target.value)}
                    placeholder="0.00"
                    className="pl-7 bg-gray-50 border-gray-100 focus:bg-white focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600 rounded-xl transition-all h-11 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-500 flex items-center gap-1.5 ml-1">
                  <Calendar size={14} />
                  Proposed Deadline
                </label>
                <Input
                  type="date"
                  value={offerDeadline}
                  onChange={(e) => setOfferDeadline(e.target.value)}
                  className="bg-gray-50 border-gray-100 focus:bg-white focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600 rounded-xl transition-all h-11 text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-500 flex items-center gap-1.5 ml-1">
                <Pencil size={14} />
                Message (Optional)
              </label>
              <Textarea
                value={offerNote}
                onChange={(e) => setOfferNote(e.target.value)}
                placeholder="Anything else the student should know?"
                rows={3}
                className="bg-gray-50 border-gray-100 focus:bg-white focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600 rounded-xl transition-all text-sm resize-none"
              />
            </div>

            {offerError && (
              <div className="flex items-center gap-2 p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 animate-in fade-in slide-in-from-top-1 duration-200">
                <X className="h-4 w-4 shrink-0" />
                <span className="text-xs font-medium">{offerError}</span>
              </div>
            )}

            <div className="flex gap-3 pt-2 justify-end">
              <Button
                variant="outline"
                onClick={() => setOfferModalOpen(false)}
                disabled={isSendingOffer}
                className="w-32 rounded-xl h-11 border-gray-200 text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-all font-medium"
              >
                Cancel
              </Button>
              <Button
                onClick={handleOfferSubmit}
                disabled={isSendingOffer}
                className="w-48 rounded-xl text-nowrap cursor-pointer h-11 bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-100 transition-all font-bold"
              >
                {isSendingOffer
                  ? 'Sending...'
                  : offerModalMode === 'edit'
                    ? 'Send Edit Offer'
                    : 'Send Custom Offer'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(messageToDelete)}
        onOpenChange={(open) => !open && setMessageToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete message?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove the message for both participants.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => setMessageToDelete(null)}
              className="border-gray-300 text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteMessage}
              className="bg-rose-600 text-white hover:bg-rose-700"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={chatDeleteOpen} onOpenChange={setChatDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete chat?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove the conversation from your inbox only. The other person keeps it,
              and it comes back if a new message arrives.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={leavingChat}
              className="border-gray-300 text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteChat}
              disabled={leavingChat}
              className="bg-rose-600 text-white hover:bg-rose-700"
            >
              {leavingChat ? 'Deleting...' : 'Delete chat'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Media Viewer Dialog */}
      <Dialog open={Boolean(mediaViewer)} onOpenChange={(open) => !open && setMediaViewer(null)}>
        <DialogContent className="max-w-4xl p-0 overflow-hidden bg-black/95 border-none">
          <DialogHeader className="absolute top-0 left-0 right-0 z-10 p-4 bg-gradient-to-b from-black/50 to-transparent">
            <div className="flex items-center justify-between text-white">
              <DialogTitle className="text-sm font-medium truncate pr-8">
                {mediaViewer?.name}
              </DialogTitle>
              <div className="flex items-center gap-2">
                <a
                  href={mediaViewer?.url}
                  download={mediaViewer?.name}
                  className="p-2 hover:bg-white/10 rounded-full transition-colors"
                  title="Download"
                >
                  <Download size={20} />
                </a>
              </div>
            </div>
          </DialogHeader>

          <div className="relative w-full h-[80vh] flex items-center justify-center">
            {mediaViewer &&
              (mediaViewer.type.startsWith('image/') ? (
                <div className="relative w-full h-full p-4">
                  <Image
                    src={mediaViewer.url}
                    alt={mediaViewer.name}
                    fill
                    className="object-contain"
                  />
                </div>
              ) : mediaViewer.type.startsWith('video/') ? (
                <video src={mediaViewer.url} controls autoPlay className="max-w-full max-h-full" />
              ) : null)}
          </div>
        </DialogContent>
      </Dialog>

      {/* Active Tasks/Assignments Modal */}
      <Dialog open={tasksModalOpen} onOpenChange={setTasksModalOpen}>
        <DialogContent className="sm:max-w-[500px] p-0 overflow-hidden border-none shadow-2xl">
          <div className="bg-indigo-600 p-6 text-white">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold flex items-center gap-2">
                <Clipboard className="h-5 w-5" />
                Ongoing Assignments
              </DialogTitle>
              <p className="text-indigo-100 text-sm mt-1">
                Manage all active contracts between you and {getChatName()}
              </p>
            </DialogHeader>
          </div>

          <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto non-scrollbar bg-gray-50">
            {activeAssignments.length > 0 ? (
              activeAssignments.map((assignment: any) => (
                <div
                  key={assignment._id}
                  className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm space-y-3"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="font-bold text-gray-900 leading-tight">{assignment.title}</h4>
                      <div className="flex items-center gap-2 mt-1">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                            assignment.status === 'in_progress'
                              ? 'bg-green-100 text-green-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {assignment.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold text-indigo-600 leading-none">
                        {formatAmount(assignment.budget || assignment.estimatedCost)}
                      </p>
                      <p className="text-[10px] text-gray-400 mt-1 font-medium">
                        {format(new Date(assignment.deadline), 'MMM dd, yyyy')}
                      </p>
                    </div>
                  </div>

                  {isTutor && features.customOffers && assignment.status === 'proposal_accepted' && (
                  <div className="pt-2 border-t border-gray-50">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => openOfferModal('edit', assignment)}
                      className="w-full justify-start gap-2 text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700 font-semibold text-xs rounded-xl"
                    >
                      <Pencil size={14} />
                      Edit Offer Terms
                    </Button>
                  </div>
                  )}
                </div>
              ))
            ) : (
              <div className="text-center py-8">
                <div className="mx-auto w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center text-gray-400 mb-3">
                  <Clipboard size={20} />
                </div>
                <p className="text-sm font-medium text-gray-500 italic">
                  No active assignments found.
                </p>
              </div>
            )}
          </div>

          <div className="p-4 bg-white border-t border-gray-100 flex justify-end">
            <Button
              onClick={() => setTasksModalOpen(false)}
              variant="outline"
              className="rounded-xl px-6"
            >
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ChatWindow;
