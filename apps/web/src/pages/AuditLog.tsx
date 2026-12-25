import { useAudit, useTitles } from '../api/hooks';
import { AuditList } from '../components/AuditList';
import { Button, ErrorNotice, Loading } from '../components/ui';

export function AuditLog() {
  const audit = useAudit();
  const titles = useTitles();
  const names = new Map(titles.data?.items.map((t) => [t.id, t.title]));

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold">Audit log</h1>
        <p className="mt-1 max-w-prose text-soft">Every change, newest first. The database refuses edits and deletions here.</p>
      </header>
      {audit.error && <ErrorNotice error={audit.error} onRetry={audit.refetch} />}
      {audit.isPending && <Loading label="audit log" />}
      {audit.data && (
        <section className="panel px-5 pb-5" aria-label="Changes">
          <AuditList entries={audit.data.pages.flatMap((p) => p.items)} titleNames={names} />
          {audit.hasNextPage && (
            <Button disabled={audit.isFetchingNextPage} onClick={() => audit.fetchNextPage()}>
              {audit.isFetchingNextPage ? 'Loading…' : 'Show older changes'}
            </Button>
          )}
        </section>
      )}
    </div>
  );
}
