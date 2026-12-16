import React, { useState } from 'react';
import { Clock, Calendar, DollarSign, Eye, Send, Flag, Activity, Tag, MoreVertical, Trash2 } from 'lucide-react';
import { getPriorityColor, getStatusColor, formatDate } from '@/lib/hooks/useAssignmentsLogic';
import { useDeleteAssignmentMutation } from '@/lib/services/assignments';
import useRowLink from '@/lib/hooks/useRowLink';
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
import { toast } from 'sonner';

const AssignmentCard = ({
  assignment,
  latestStatus,
  isTutor,
  currentUser,
  formatAmount,
  handleViewDetails,
  handleSendProposal,
  viewMode = 'list'
}: any) => {
  const [deleteAssignment, { isLoading: isDeleting }] = useDeleteAssignmentMutation();
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  // The whole card opens the assignment; Details, Propose and the menu keep their own job.
  const rowLink = useRowLink();
  const cardLink = rowLink(`/user/assignments/view-details/${assignment._id}`);

  const isOwner = currentUser?._id === (typeof assignment.student === 'object' ? assignment.student?._id : assignment.student);

  const handleDelete = async () => {
    try {
      await deleteAssignment(assignment._id).unwrap();
      setIsDeleteDialogOpen(false);
    } catch (error: any) {
      toast.error(error?.data?.message || 'Failed to delete assignment');
    }
  };

  if (viewMode === 'grid') {
    return (
      <>
        <div
          {...cardLink}
          className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 hover:border-primary-100 hover:shadow-md transition-all duration-200 group flex flex-col justify-between h-full space-y-4 cursor-pointer"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-base font-bold text-gray-900 line-clamp-2 leading-snug group-hover:text-primary-700 transition-colors" title={assignment.title}>
                {assignment.title}
              </h3>
              {isOwner && (
                <div className="shrink-0">
                  <DropdownMenu>
                    <DropdownMenuTrigger aria-label="Assignment options" className="h-8 w-8 flex items-center justify-center border border-gray-200 bg-white hover:border-primary-200 hover:bg-primary-50/60 rounded-lg transition-all focus:outline-none">
                      <MoreVertical className="w-4 h-4 text-gray-500" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-32">
                      <DropdownMenuItem
                        className="cursor-pointer text-red-600 focus:text-red-700 focus:bg-red-50 font-medium text-xs"
                        onClick={() => setIsDeleteDialogOpen(true)}
                      >
                        <Trash2 className="w-3.5 h-3.5 mr-2" />
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-gray-50 text-gray-700 border border-gray-200">
                <Tag className="w-3 h-3" />
                {assignment.subject}
              </span>
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${getPriorityColor(assignment.priority)}`}>
                <Flag className="w-3 h-3" />
                {assignment.priority.charAt(0).toUpperCase() + assignment.priority.slice(1)}
              </span>
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${getStatusColor(assignment.status)}`}>
                <Activity className="w-3 h-3" />
                {assignment.status.replace('_', ' ').charAt(0).toUpperCase() + assignment.status.replace('_', ' ').slice(1)}
              </span>
            </div>

            <p className="text-gray-600 text-xs line-clamp-3 leading-relaxed">{assignment.description}</p>
          </div>

          <div className="space-y-3 pt-3 border-t border-gray-100">
            {/* Meta stats */}
            <div className="space-y-1.5 text-[11px] text-gray-500">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-gray-400" />
                  <span>Due:</span>
                </span>
                <span className="font-semibold text-gray-700">{formatDate(assignment.deadline)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-gray-400" />
                  <span>Posted:</span>
                </span>
                <span className="font-semibold text-gray-700">{formatDate(assignment.createdAt)}</span>
              </div>
              {(assignment.budget ?? assignment.estimatedCost) > 0 && (
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-gray-400" />
                    <span>Budget:</span>
                  </span>
                  <span className="font-extrabold text-gray-900">
                    {formatAmount(assignment.budget ?? assignment.estimatedCost ?? 0)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-gray-400">Student:</span>
                <span className="font-semibold text-gray-700 truncate max-w-[120px]">{assignment.student.name}</span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-2 pt-1 w-full">
              <button
                onClick={() => handleViewDetails(assignment._id)}
                className="flex-1 h-9 flex items-center justify-center px-3 bg-white text-gray-700 border border-gray-200 rounded-xl hover:border-primary-200 hover:bg-primary-50/60 hover:text-primary-700 transition-all font-semibold text-xs space-x-1.5"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Details</span>
              </button>

              {isTutor &&
                ['pending', 'created', 'proposal_received'].includes(assignment.status) &&
                !assignment.assignedTutor &&
                (!assignment.requestedTutor ||
                  assignment.requestedTutor?._id === currentUser?._id) && (
                  <button
                    onClick={() => handleSendProposal(assignment)}
                    className="flex-1 h-9 flex items-center justify-center px-3 bg-primary-600 text-white rounded-xl hover:bg-primary-700 transition-all font-semibold text-xs space-x-1.5 shadow-sm shadow-primary-600/20"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Propose</span>
                  </button>
                )}
            </div>
          </div>
        </div>

        <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
              <AlertDialogDescription>
                This action cannot be undone. This will permanently delete your
                assignment and withdraw any pending proposals.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction 
                onClick={handleDelete}
                className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
                disabled={isDeleting}
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </>
    );
  }

  return (
    <>
      {/* The card lays itself out by its own width: actions on the right when
          there is room, below the details otherwise. */}
      <div
        {...cardLink}
        className="group @container cursor-pointer rounded-2xl border border-gray-100 bg-white p-4 shadow-sm transition-all duration-200 hover:border-primary-100 hover:shadow-md sm:p-6"
      >
        <div className="flex flex-col gap-4 @2xl:flex-row @2xl:items-start @2xl:justify-between @2xl:gap-6">
          <div className="min-w-0 flex-1 space-y-3">
            <h3 className="text-lg font-bold leading-snug text-gray-900 break-words transition-colors group-hover:text-primary-700 sm:text-xl">
              {assignment.title}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-semibold text-gray-700">
                <Tag className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Subject:</span> {assignment.subject}
              </span>
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${getPriorityColor(assignment.priority)}`}>
                <Flag className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Priority:</span> {assignment.priority.charAt(0).toUpperCase() + assignment.priority.slice(1)}
              </span>
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${getStatusColor(assignment.status)}`}>
                <Activity className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Status:</span> {assignment.status.replace('_', ' ').charAt(0).toUpperCase() + assignment.status.replace('_', ' ').slice(1)}
              </span>
              {latestStatus?.status === 'under_review' && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                  <Activity className="h-3.5 w-3.5" />
                  Under review
                </span>
              )}
            </div>

            <p className="line-clamp-2 text-sm leading-relaxed text-gray-600">{assignment.description}</p>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-gray-500">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Calendar className="h-4 w-4 text-gray-400" />
                <strong className="font-medium text-gray-700">Due:</strong> {formatDate(assignment.deadline)}
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Clock className="h-4 w-4 text-gray-400" />
                <strong className="font-medium text-gray-700">Posted:</strong> {formatDate(assignment.createdAt)}
              </span>
              {(assignment.budget ?? assignment.estimatedCost) > 0 && (
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-bold text-gray-900">
                  <DollarSign className="h-4 w-4 text-gray-400" />
                  {formatAmount(assignment.budget ?? assignment.estimatedCost ?? 0)}
                </span>
              )}
              {!isOwner && assignment.student?.name && (
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <span className="text-gray-400">By</span>
                  <span className="truncate font-semibold text-gray-700">{assignment.student.name}</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-gray-100 pt-4 @2xl:w-44 @2xl:flex-col @2xl:items-stretch @2xl:border-0 @2xl:pt-0">
            <div className="flex min-w-[10rem] flex-1 items-center gap-2 @2xl:flex-none">
              <button
                onClick={() => handleViewDetails(assignment._id)}
                className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-700 transition-all hover:border-primary-200 hover:bg-primary-50/60 hover:text-primary-700"
              >
                <Eye className="h-4 w-4" />
                <span>Details</span>
              </button>

              {isOwner && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label="Assignment options"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-500 transition-all hover:border-primary-200 hover:text-primary-700 focus:outline-none"
                  >
                    <MoreVertical className="h-5 w-5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-40">
                    <DropdownMenuItem
                      className="cursor-pointer text-red-600 focus:text-red-700 focus:bg-red-50 font-medium"
                      onClick={() => setIsDeleteDialogOpen(true)}
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            {isTutor &&
              ['pending', 'created', 'proposal_received'].includes(assignment.status) &&
              !assignment.assignedTutor &&
              (!assignment.requestedTutor ||
                assignment.requestedTutor?._id === currentUser?._id) && (
                <button
                  onClick={() => handleSendProposal(assignment)}
                  className="flex h-10 min-w-[10rem] flex-1 items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 text-sm font-semibold text-white shadow-sm shadow-primary-600/20 transition-all hover:bg-primary-700 @2xl:flex-none"
                >
                  <Send className="h-4 w-4" />
                  <span>Propose</span>
                </button>
              )}
          </div>
        </div>
      </div>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete your
              assignment and withdraw any pending proposals.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
              disabled={isDeleting}
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default AssignmentCard;
