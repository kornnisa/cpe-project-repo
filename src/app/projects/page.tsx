import { redirect } from 'next/navigation';

export default async function ProjectsRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    year?: string;
    category?: string;
    program?: string;
  }>;
}) {
  const params = await searchParams;
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.year) qs.set('year', params.year);
  if (params.category) qs.set('category', params.category);
  if (params.program) qs.set('program', params.program);

  const queryString = qs.toString();
  redirect(queryString ? `/?${queryString}` : '/');
}
