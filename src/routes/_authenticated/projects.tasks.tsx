import { createFileRoute } from "@tanstack/react-router";
import { ProjectTasksPage } from "@/components/app/project-management/project-pages";

export const Route = createFileRoute("/_authenticated/projects/tasks")({
  staticData: { breadcrumb: "Tugas proyek" },
  head: () => ({ meta: [{ title: "Tugas proyek" }] }),
  component: () => <ProjectTasksPage view="list" />,
});
