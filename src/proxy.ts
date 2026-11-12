import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export function isPublicPath(path: string): boolean {
  return (
    path === '/login' ||
    path === '/favicon.ico' ||
    path.startsWith('/_next/') ||
    path.startsWith('/logos/')
  );
}

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  let response = NextResponse.next({ request });

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(items) {
        items.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        items.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const redirect = (to: string) => {
    const r = NextResponse.redirect(new URL(to, request.url));
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };

  if (!data.user && !isPublicPath(path)) return redirect('/login');
  if (data.user && path === '/login') return redirect('/');
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|logos/|favicon.ico).*)'],
};
