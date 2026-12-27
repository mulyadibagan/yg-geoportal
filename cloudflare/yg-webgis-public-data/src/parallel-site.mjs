// Serve only the existing public Pages files. Never forward credentials or callback parameters.
export async function parallelSite(request, url) {
  if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405});
  const upstream=new URL('https://webgisyg.id/');
  upstream.pathname=url.pathname;
  const v=url.searchParams.get('v');
  if(v && /^[A-Za-z0-9._-]{1,64}$/.test(v)) upstream.searchParams.set('v',v);
  const headers=new Headers();
  const range=request.headers.get('range');
  if(range && /^bytes=\d+-\d*$/.test(range)) headers.set('range',range);
  const result=await fetch(upstream,{method:request.method,headers,redirect:'manual'});
  const h=new Headers(result.headers);
  h.delete('set-cookie');
  h.set('X-Robots-Tag','noindex, nofollow');
  h.set('Referrer-Policy','strict-origin-when-cross-origin');
  if(h.has('location')){
    const dest=new URL(h.get('location'),upstream);
    if(dest.origin!==upstream.origin) return new Response(null,{status:502});
    dest.host=url.host;
    dest.search=url.search;
    h.set('location',dest.href);
  }
  return new Response(result.body,{status:result.status,headers:h});
}
