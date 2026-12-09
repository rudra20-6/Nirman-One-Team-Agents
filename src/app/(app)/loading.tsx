/** Shown instantly while a page's data loads, so a click never looks like nothing happened. */
export default function Loading() {
  return (
    <div aria-busy className="animate-pulse">
      <div className="mb-6 border-b border-rule pb-5">
        <div className="h-3 w-24 rounded bg-paper-2" />
        <div className="mt-3 h-8 w-80 max-w-full rounded bg-paper-2" />
        <div className="mt-3 h-3 w-[28rem] max-w-full rounded bg-paper-2" />
      </div>
      <div className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-rule bg-rule md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bg-panel p-5">
            <div className="h-2.5 w-20 rounded bg-paper-2" />
            <div className="mt-3 h-8 w-24 rounded bg-paper-2" />
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[300px] rounded-[10px] border border-rule bg-panel" />
        ))}
      </div>
    </div>
  );
}
