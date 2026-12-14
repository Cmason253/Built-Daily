import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-16 w-80" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-7">{Array.from({ length: 7 }, (_, i) => <Skeleton key={i} className="h-24" />)}</div>
      <div className="grid gap-6 xl:grid-cols-[1.65fr_1fr]"><Skeleton className="h-[480px]" /><Skeleton className="h-[480px]" /></div>
    </div>
  );
}
