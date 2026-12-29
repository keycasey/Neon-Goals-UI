import { ProjectEpics } from "./ProjectEpics";
import { epicSchema } from "./projectEpicSchema";
import { useEffect, useState } from "react";
import { z } from "zod";
import { ApiClientError, apiClient } from "@/services/apiClient";
import { useAuthStore } from "@/store/useAuthStore";

const discordSource = /^https:\/\/discord\.com\/channels\/[1-9]\d{16,19}\/[1-9]\d{16,19}\/[1-9]\d{16,19}$/;
const projectSource = (url?: string | null) => url && discordSource.test(url) && url === url.trim() ? url : null;

const projectsSchema = z.array(z.object({
  id: z.string(),
  title: z.string(),
  outcome: z.string(),
  sourceUrl: z.string().nullable().optional(),
  epics: z.array(epicSchema).optional(),
  canProvisionEpics: z.boolean().optional(),
  tasks: z.array(z.object({
    id: z.string(),
    title: z.string(),
    acceptance: z.string(),
    state: z.string(),
    issueNumber: z.number().int().positive().nullable(),
  })),
}));

type Result = { kind: "ready"; projects: z.infer<typeof projectsSchema> }
  | { kind: "loading" | "disabled" | "unavailable" };

type BoardProps = { boardItems?: readonly { id: string; project?: { id: string } }[] };

function ProjectList({ boardItems = [] }: BoardProps) {
  const onBoard = new Map(boardItems.filter(item => item.project).map(item => [item.id, item.project!.id]));
  const [result, setResult] = useState<Result>({ kind: "loading" });
  useEffect(() => {
    let active = true;
    void apiClient.get<unknown>("/workroom/projects")
      .then((data) => {
        if (active) setResult({ kind: "ready", projects: projectsSchema.parse(data) });
      })
      .catch((error: unknown) => {
        if (active) setResult({
          kind: error instanceof ApiClientError && error.status === 404 ? "disabled" : "unavailable",
        });
      });
    return () => { active = false; };
  }, []);

  if (result.kind === "disabled") return null;
  return <section className="mt-6 rounded-xl border bg-card p-5 [overflow-wrap:anywhere]" aria-labelledby="workroom-projects">
    <h2 id="workroom-projects" className="font-semibold">Your Workroom projects</h2>
    {result.kind === "loading" && <p role="status">Loading projects…</p>}
    {result.kind === "unavailable" && <p role="status">Project data is unavailable.</p>}
    {result.kind === "ready" && (result.projects.length === 0
      ? <p>No projects are linked to your account.</p>
      : result.projects.map(project => {
        const source = projectSource(project.sourceUrl);
        return <article key={project.id} className="mt-4">
        <h3 className="font-semibold">{project.title}</h3>
        <p>{project.outcome}</p>
        {source && <a href={source} target="_blank" rel="noopener noreferrer"
          className="text-sm underline" aria-label={`Open Discord source for ${project.title}`}>
          Open Discord source
        </a>}
        {project.epics && <ProjectEpics projectId={project.id} initial={project.epics} canCreate={project.canProvisionEpics === true} />}
        <ul className="divide-y">{project.tasks.filter(task => onBoard.get(task.id) !== project.id).map(task => <li key={task.id} className="py-2">
          <strong>{task.title}</strong> · {task.state}
          <p>{task.acceptance}</p>
          {task.issueNumber !== null && <p>GitHub issue #{task.issueNumber}</p>}
        </li>)}</ul>
      </article>;
      }))}
  </section>;
}

export function WorkroomProjects(props: BoardProps = {}) {
  const userId = useAuthStore(state => state.isDemoMode ? null : state.user?.id);
  return userId ? <ProjectList key={userId} {...props} /> : null;
}
