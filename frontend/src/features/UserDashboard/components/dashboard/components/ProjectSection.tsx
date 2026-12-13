import { useRouter } from 'next/navigation';
import TaskItem from './TaskItem';

export default function ProjectSection({ title, assignments, latestStatuses }: any) {
  const router = useRouter();

  if (!assignments.length) {
    return (
      <div className="mb-6 rounded-3xl bg-white p-5 md:mb-8 md:p-8">
        <h2 className="mb-4 text-xl font-bold sm:text-2xl xl:text-3xl">{title}</h2>
        <p className="text-center text-gray-500">No results found</p>
      </div>
    );
  }

  const displayAssignments = assignments.slice(0, 3);
  const hasMore = assignments.length > 3;

  return (
    <div className="mb-6 rounded-3xl bg-white p-5 md:mb-8 md:p-8">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="min-w-0 text-xl font-bold sm:text-2xl xl:text-3xl">{title}</h2>

        {hasMore && (
          <button
            onClick={() => router.push('/user/assignments')}
            className="shrink-0 text-sm text-primary-600"
          >
            View All
          </button>
        )}
      </div>

      <div className="space-y-3">
        {displayAssignments.map((a: any) => (
          <TaskItem key={a._id} task={a} submissionStatus={latestStatuses[a._id]?.status} />
        ))}
      </div>
    </div>
  );
}
