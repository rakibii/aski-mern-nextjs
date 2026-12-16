import { CheckCircle, Clock, AlertCircle, PlayCircle, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';

export default function TaskItem({ task, submissionStatus }: any) {
  const getIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="w-6 h-6 text-green-500" />;
      case 'overdue':
        return <AlertCircle className="w-6 h-6 text-red-500" />;
      case 'pending':
      case 'draft':
      case 'created':
      case 'proposal_received':
      case 'proposal_accepted':
        return <Clock className="w-6 h-6 text-orange-500" />;
      default:
        return <PlayCircle className="w-6 h-6 text-blue-500" />;
    }
  };

  // The whole row is the link to the assignment.
  return (
    <div className="flex items-center justify-between gap-2">
      <Link
        href={`/user/assignments/view-details/${task._id}`}
        className="group flex min-w-0 flex-1 items-center gap-3 rounded-2xl border bg-white p-3 transition-colors hover:border-primary-200 hover:bg-primary-50/40 sm:gap-4 sm:p-4"
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100 sm:h-12 sm:w-12">
          {getIcon(task.status)}
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 break-words text-base font-semibold transition-colors group-hover:text-primary-700 sm:text-lg">
            {task.title}
          </h3>
          <p className="truncate text-sm text-gray-500">
            {task.subject} - {(task.topics || []).slice(0, 2).join(', ')}
          </p>
        </div>

        <ArrowUpRight
          aria-hidden="true"
          className="h-5 w-5 shrink-0 text-gray-400 transition-colors group-hover:text-primary-600"
        />
      </Link>
    </div>
  );
}
