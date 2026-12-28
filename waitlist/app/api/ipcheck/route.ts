// TEMPORARY: shows a caller which address headers this host adds to their own
// request, so the per-IP limit can trust the right one. Removed after the check.
export const dynamic = "force-dynamic";

export function GET(req: Request) {
  const seen: Record<string, string> = {};
  req.headers.forEach((v, k) => {
    if (/forwarded|real-ip|client-ip|connecting-ip|country|cdn|hcdn|^via$/i.test(k)) seen[k] = v;
  });
  return Response.json(seen, { headers: { "Cache-Control": "no-store" } });
}
