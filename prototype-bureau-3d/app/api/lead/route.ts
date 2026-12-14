import { NextResponse } from "next/server";
import { Resend } from "resend";

// Reçoit le formulaire de contact et l'envoie par e-mail avec Resend.
// Réglages dans .env.local (voir .env.example). Sans clé, le contact est seulement affiché dans le terminal.
const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function POST(req: Request) {
  const data = await req.json().catch(() => null);
  const clean = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
  const lead = {
    name: clean(data?.name),
    email: clean(data?.email),
    phone: clean(data?.phone, 40),
    profil: clean(data?.profil),
    besoin: clean(data?.besoin),
    canal: clean(data?.canal),
    message: clean(data?.message, 2000),
  };
  if (!lead.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) {
    return NextResponse.json({ ok: false, error: "Nom et e-mail valides requis." }, { status: 400 });
  }

  if (!resend) {
    console.log("Nouveau contact (RESEND_API_KEY absente, aucun e-mail envoyé) :", lead);
    return NextResponse.json({ ok: true });
  }

  const rows: [string, string][] = [
    ["Nom", lead.name],
    ["E-mail", lead.email],
    ["Téléphone", lead.phone || "—"],
    ["Profil", lead.profil || "—"],
    ["Besoin", lead.besoin || "—"],
    ["Échange", lead.canal || "—"],
  ];
  const html = `
    <h2 style="font-family:Georgia,serif;font-weight:400">Nouveau contact</h2>
    <table cellpadding="6" style="border-collapse:collapse;font-family:sans-serif;font-size:14px">
      ${rows.map(([k, v]) => `<tr><td style="color:#777">${k}</td><td>${escape(v)}</td></tr>`).join("")}
    </table>
    ${lead.message ? `<p style="font-family:sans-serif;font-size:14px;white-space:pre-wrap">${escape(lead.message)}</p>` : ""}`;
  const text = rows.map(([k, v]) => `${k} : ${v}`).join("\n") + (lead.message ? `\n\n${lead.message}` : "");

  const { error } = await resend.emails.send({
    from: process.env.LEAD_FROM_EMAIL || "Site <onboarding@resend.dev>",
    to: (process.env.LEAD_TO_EMAIL || "").split(",").map((s) => s.trim()).filter(Boolean),
    replyTo: lead.email, // « Répondre » dans ta messagerie écrit directement au visiteur
    subject: `Nouveau contact : ${lead.name}`,
    html,
    text,
  });

  if (error) {
    console.error("Resend :", error);
    return NextResponse.json({ ok: false, error: "L’envoi a échoué, réessayez." }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
