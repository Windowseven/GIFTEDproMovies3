export default function GlobalLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading page"
      className="min-h-screen bg-[#08090C] text-[#F5F5F5] flex flex-col"
    >
      <div className="h-20 border-b border-[#262932]/60 bg-[#08090C]/90" />
      <div className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 space-y-8 animate-pulse">
        <div className="h-[48vh] min-h-[320px] w-full rounded-3xl bg-[#111318] border border-[#262932]" />
        <div className="space-y-3">
          <div className="h-5 w-40 rounded bg-white/10" />
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="aspect-[2/3] rounded-2xl bg-[#111318] border border-[#262932]"
              />
            ))}
          </div>
        </div>
      </div>
      <span className="sr-only">Loading GIFTEDproMovies...</span>
    </div>
  );
}
