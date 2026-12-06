import { createClient } from "jsr:@supabase/supabase-js@2";

/**
 * Agenda des rendez-vous au format iCalendar, pour s'y abonner depuis
 * Google Agenda, Apple Calendrier ou Outlook : GET /agenda?t=<jeton secret>.
 * Le jeton identifie le membre ; sans jeton valide, rien n'est servi.
 * Contient les RDV pris par le membre (closer) et ceux qu'il a donnés (setter).
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const echapper = (s: string) =>
  s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const dateIcs = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
/* Lignes de 75 octets au plus, comme l'exige la norme. */
function plier(ligne: string): string {
  const out: string[] = [];
  let reste = ligne;
  while (new TextEncoder().encode(reste).length > 73) {
    let n = 73;
    while (new TextEncoder().encode(reste.slice(0, n)).length > 73) n--;
    out.push(reste.slice(0, n));
    reste = " " + reste.slice(n);
  }
  out.push(reste);
  return out.join("\r\n");
}

Deno.serve(async (req) => {
  const jeton = new URL(req.url).searchParams.get("t") ?? "";
  if (!UUID.test(jeton)) return new Response("Lien invalide", { status: 404 });

  const sb = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } });
  const { data: j } = await sb.from("calendrier_jetons").select("profile_id").eq("jeton", jeton).maybeSingle();
  if (!j) return new Response("Lien invalide", { status: 404 });
  const moi = j.profile_id as string;
  const { data: p } = await sb.from("profiles").select("is_active, deleted_at, rdv_format, rdv_lien").eq("id", moi).maybeSingle();
  if (!p || !p.is_active || p.deleted_at) return new Response("Lien invalide", { status: 404 });

  const depuis = new Date(Date.now() - 60 * 864e5).toISOString();
  const { data: rdvs } = await sb.from("rdv")
    .select("id, debut, statut, nom, entreprise, telephone, email, message, closer_id, setter_id")
    .or(`closer_id.eq.${moi},setter_id.eq.${moi}`)
    .gte("debut", depuis).neq("statut", "annule").order("debut");

  const maintenant = dateIcs(new Date());
  const lignes = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Norya//Rendez-vous//FR", "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH", "X-WR-CALNAME:Norya · Rendez-vous", "X-WR-TIMEZONE:Europe/Paris",
    "REFRESH-INTERVAL;VALUE=DURATION:PT15M", "X-PUBLISHED-TTL:PT15M",
  ];
  for (const r of rdvs ?? []) {
    const debut = new Date(r.debut), fin = new Date(debut.getTime() + 30 * 60000);
    const closer = r.closer_id === moi;
    const titre = closer
      ? `RDV ${r.entreprise || r.nom}`
      : `RDV donné : ${r.entreprise || r.nom}${r.statut === "a_attribuer" ? " (en attente d'un closer)" : ""}`;
    const desc = [
      `Contact : ${r.nom}`, r.telephone ? `Téléphone : ${r.telephone}` : "", r.email ? `Email : ${r.email}` : "",
      r.message ? `Note : ${r.message}` : "",
      closer && p.rdv_format === "visio" && p.rdv_lien ? `Visio : ${p.rdv_lien}` : closer ? "Appel téléphonique" : "",
    ].filter(Boolean).join("\n");
    lignes.push(
      "BEGIN:VEVENT", `UID:rdv-${r.id}@norya`, `DTSTAMP:${maintenant}`,
      `DTSTART:${dateIcs(debut)}`, `DTEND:${dateIcs(fin)}`,
      plier(`SUMMARY:${echapper(titre)}`), plier(`DESCRIPTION:${echapper(desc)}`),
      r.statut === "a_attribuer" ? "STATUS:TENTATIVE" : "STATUS:CONFIRMED",
      ...(closer && p.rdv_format === "visio" && p.rdv_lien ? [plier(`LOCATION:${echapper(p.rdv_lien)}`)] : []),
      ...(closer && r.statut === "attribue"
        ? ["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Rendez-vous dans 10 minutes", "TRIGGER:-PT10M", "END:VALARM"] : []),
      "END:VEVENT",
    );
  }
  lignes.push("END:VCALENDAR");
  return new Response(lignes.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="norya-rdv.ics"',
      "Cache-Control": "no-store",
    },
  });
});
