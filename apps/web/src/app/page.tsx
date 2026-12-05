import { redirect } from 'next/navigation';

export default function Home() {
  // The v1 workspace is the product entry. The legacy `/today` planner is kept
  // only as a redirect so old bookmarks do not land in the retiring workbench.
  redirect('/workspace/home');
}
