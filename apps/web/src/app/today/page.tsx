import { redirect } from 'next/navigation';

export default function Page() {
  // Old bookmark/entry: the manual-first workspace replaced the AI workbench.
  redirect('/workspace/home');
}
