import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Page } from "@/app/AppShell";
import { EmptyState, ErrorNotice, PageHeader, ProviderBanner, StatusDot } from "@/components/common";
import { JobProgress } from "@/components/JobProgress";
import { Skeleton } from "@/components/ui/skeleton";
import { keys } from "@/hooks/queries";
import { VideoComposer } from "@/features/video-generator/VideoComposer";
import { isTerminal, relativeTime } from "@/lib/format";
import { accountApi } from "@/services/endpoints";
import { useAuth } from "@/stores/auth";
import type { Project } from "@/types/api";

/** The thumbnail leans toward the pointer. Reduced motion zeroes the transition, so it then snaps instead of gliding. */
function tilt(e: React.PointerEvent<HTMLElement>) {
  const box = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--tilt-y", `${((e.clientX - box.left) / box.width - 0.5) * 16}deg`);
  e.currentTarget.style.setProperty("--tilt-x", `${(0.5 - (e.clientY - box.top) / box.height) * 12}deg`);
}

function flatten(e: React.PointerEvent<HTMLElement>) {
  e.currentTarget.style.removeProperty("--tilt-x");
  e.currentTarget.style.removeProperty("--tilt-y");
}

export function ProjectTile({ project }: { project: Project }) {
  return (
    <Link to={`/projects/${project.id}`} className="group block [perspective:700px]" onPointerMove={tilt} onPointerLeave={flatten}>
      <div className="frame-916 overflow-hidden rounded-lg border border-line bg-raised transition-transform duration-200 ease-out [transform:rotateX(var(--tilt-x,0deg))_rotateY(var(--tilt-y,0deg))] group-hover:border-uv/60">
        {project.thumbnail_url ? (
          <img src={project.thumbnail_url} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <div className="flex size-full items-end p-3 text-xs text-faint">No render yet</div>
        )}
      </div>
      <p className="mt-2 line-clamp-2 text-sm font-medium group-hover:text-uv">{project.title}</p>
      <div className="mt-1 flex items-center justify-between gap-2">
        <StatusDot status={project.status} />
        <span className="text-xs text-faint">{relativeTime(project.updated_at)}</span>
      </div>
    </Link>
  );
}

export default function DashboardPage() {
  const user = useAuth((s) => s.user);
  const { data, isLoading, error } = useQuery({ queryKey: keys.dashboard, queryFn: accountApi.dashboard, refetchInterval: 5000 });
  const running = data?.activity.filter((j) => !isTerminal(j.status) && !j.parent_job_id) ?? [];

  return (
    <Page>
      <PageHeader title={`Welcome back${user?.display_name ? `, ${user.display_name.split(" ")[0]}` : ""}`} />
      <ProviderBanner />
      {error ? <ErrorNotice error={error} /> : null}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="rounded-xl border border-line bg-surface/90 p-5">
        <VideoComposer />
        <p className="mt-4 text-xs text-faint">
          Need a different voice, music or language? <Link to="/create" className="text-uv hover:underline">More options</Link>
        </p>
      </section>

      <div className="grid gap-6">
      {running.length > 0 && (
        <section className="grid gap-3" aria-label="In production">
          <h2 className="text-lg font-semibold">In production</h2>
          {running.map((job) => (
            <Link key={job.id} to={job.project_id ? `/projects/${job.project_id}` : `/series/${job.series_id}`}>
              <JobProgress job={job} compact />
            </Link>
          ))}
        </section>
      )}

      <section>
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">Your videos</h2>
          <Link to="/projects" className="text-sm text-uv hover:underline">See all</Link>
        </div>
        {isLoading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="frame-916 w-full" />)}
          </div>
        ) : data?.recent_projects.length ? (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
            {data.recent_projects.map((p) => <li key={p.id}><ProjectTile project={p} /></li>)}
          </ul>
        ) : (
          <EmptyState title="No videos yet" body="Type an idea or paste a story above and press Make my video. It takes a few minutes, and you can leave the page while it works." />
        )}
      </section>
      </div>
      </div>
    </Page>
  );
}
