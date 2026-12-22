import { requireApprovedPage } from "@/lib/page-guard";

export const instant = false;

export default async function NewGameLayout({ children }: { children: React.ReactNode }) {
  await requireApprovedPage();
  return children;
}
