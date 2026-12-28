export function SkeletonCard() {
  return (
    <div className="animate-pulse bg-surface border border-rule rounded-2xl p-6 space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-rule-strong" />
        <div className="space-y-2 flex-1">
          <div className="h-4 bg-rule-strong rounded w-1/3" />
          <div className="h-3 bg-raised rounded w-1/4" />
        </div>
      </div>
      <div className="h-8 bg-rule-strong rounded w-1/2" />
      <div className="h-3 bg-raised rounded w-2/3" />
    </div>
  );
}

export function SkeletonList({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="animate-pulse bg-surface border border-rule rounded-2xl p-4 flex items-center gap-4">
          <div className="w-8 h-8 rounded-xl bg-rule-strong" />
          <div className="space-y-2 flex-1">
            <div className="h-4 bg-rule-strong rounded w-2/3" />
            <div className="h-3 bg-raised rounded w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SkeletonChart() {
  return (
    <div className="animate-pulse bg-surface border border-rule rounded-2xl p-5">
      <div className="flex items-end gap-3 h-40">
        {[55, 80, 40, 95, 65, 35, 75].map((height, i) => (
          <div key={i} className="flex-1 bg-rule-strong rounded-t-lg" style={{ height: `${height}%` }} />
        ))}
      </div>
    </div>
  );
}

export function SkeletonSettings() {
  return (
    <main className="container mx-auto min-h-screen max-w-3xl pb-24 pt-28 sm:pt-32" aria-busy="true">
      <div className="mb-8 h-9 w-48 rounded-lg bg-raised" />
      {[1, 2, 3].map((i) => (
        <div key={i} className="border-t border-rule py-8">
          <div className="mb-4 h-5 w-32 rounded bg-raised" />
          <div className="h-11 rounded-lg bg-raised" />
        </div>
      ))}
    </main>
  );
}

export function SkeletonPage() {
  return (
    <div className="min-h-screen bg-surface p-6 md:p-12 space-y-6 max-w-7xl mx-auto">
      <div className="animate-pulse flex items-center gap-4 mb-8">
        <div className="w-16 h-16 rounded-2xl bg-rule-strong" />
        <div className="space-y-2">
          <div className="h-6 bg-rule-strong rounded w-48" />
          <div className="h-4 bg-raised rounded w-32" />
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-6">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
      <SkeletonList count={4} />
    </div>
  );
}
