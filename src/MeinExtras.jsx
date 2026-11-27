import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase, fmtPrice } from './lib.js';

/* ================= Hühner-ABC: Rasse-Lexikon aus dem Sortiment ================= */
const TAGS = {
  zahm: { label: 'Zahm', re: /zahm|zutraulich|ruhig|friedlich|kinderfreundlich|anhänglich|gutmütig|sanft/i },
  lege: { label: 'Legefreudig', re: /legefreudig|fleißig|sehr gute? leg|viele eier|legeleistung|leistungsstark|(2[2-9]\d|3[0-2]\d)\s*eier/i },
  bunt: { label: 'Bunte Eier', re: /(grün|blau|oliv|türkis|schoko|dunkelbraun)[a-zäöü]*\s+(eier|schal)|grünleger|blauleger|olivleger|maran|araucana|legbar|welsumer/i },
  klein: { label: 'Für kleine Gärten', re: /zwerg|bantam|wenig platz|kleine[nr]? (garten|gärten)/i },
};

export function HuehnerABC() {
  const [produkte, setProdukte] = useState(null);
  const [filter, setFilter] = useState('alle');
  const [such, setSuch] = useState('');
  const [offen, setOffen] = useState(null);
  useEffect(() => {
    supabase.rpc('get_shop_data').then(({ data }) => setProdukte(((data && data.products) || []).filter((p) => p.name !== 'Großer Hahn (Hybrid)')));
  }, []);
  const kategorien = useMemo(() => [...new Set((produkte || []).map((p) => p.category))], [produkte]);
  const liste = useMemo(() => {
    const q = such.trim().toLowerCase();
    return (produkte || []).filter((p) => {
      const text = `${p.name} ${p.beschreibung || ''} ${p.note || ''}`;
      if (q && !text.toLowerCase().includes(q)) return false;
      if (filter === 'alle') return true;
      if (TAGS[filter]) return TAGS[filter].re.test(text);
      return p.category === filter;
    });
  }, [produkte, filter, such]);
  const preis = (p) => (p.price == null ? 'Preis auf Anfrage' : p.price_bis ? `${fmtPrice(p.price).replace(' €', '')}–${fmtPrice(p.price_bis)}` : fmtPrice(p.price));
  return (
    <div className="card abc">
      <h2>Hühner-ABC</h2>
      <p className="hint">Alle Rassen und Hybriden aus unserem Sortiment – mit Eierfarbe, Charakter und für wen sie passen.</p>
      <input className="suche" placeholder="Rasse suchen …" value={such} onChange={(e) => setSuch(e.target.value)} />
      <div className="chips">
        {[['alle', 'Alle'], ...Object.entries(TAGS).map(([k, t]) => [k, t.label]), ...kategorien.map((k) => [k, k])].map(([k, l]) => (
          <button key={k} type="button" className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>
      {produkte === null && <p className="hint">Lade …</p>}
      {produkte && liste.length === 0 && <p className="hint">Nichts gefunden.</p>}
      <div className="abc-liste">
        {liste.map((p) => (
          <article key={p.id} className={'abc-item' + (offen === p.id ? ' auf' : '')} onClick={() => setOffen(offen === p.id ? null : p.id)}>
            <div className="huhn-bild">{p.bild_url ? <img src={p.bild_url} alt="" loading="lazy" /> : <span>🐔</span>}</div>
            <div>
              <b>{p.name}</b>
              <div className="sub">{p.category} · {preis(p)}</div>
              {p.beschreibung && <p className="abc-text">{p.beschreibung}</p>}
              {offen === p.id && (
                <div className="abc-aktion">
                  {p.bestand === 0 ? <span className="sub">Gerade vergriffen – frag gern nach.</span>
                    : <a className="btn primary small" href={`./?nach=${p.id}&n=1`} onClick={(e) => e.stopPropagation()}>Bei Holle bestellen</a>}
                </div>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

/* ================= Eierbuch ================= */
const iso = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
const tagKurz = (s) => new Date(s + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric' });

export function Eierbuch({ token }) {
  const [daten, setDaten] = useState(null);
  const [tag, setTag] = useState(iso(new Date()));
  const [msg, setMsg] = useState('');
  const timer = useRef(null);
  useEffect(() => {
    supabase.rpc('mein_eier_liste', { p_token: token }).then(({ data, error }) => {
      if (error) { setMsg('Konnte das Eierbuch nicht laden.'); setDaten({}); return; }
      const m = {}; (data || []).forEach((e) => { m[e.datum] = e.anzahl; }); setDaten(m);
    });
  }, [token]);
  const wert = (daten && daten[tag]) || 0;
  function setze(n) {
    n = Math.max(0, Math.min(500, n));
    setDaten((d) => ({ ...d, [tag]: n }));
    clearTimeout(timer.current);
    const t = tag;
    timer.current = setTimeout(async () => {
      const { error } = await supabase.rpc('mein_eier_setzen', { p_token: token, p_datum: t, p_anzahl: n });
      setMsg(error ? 'Speichern hat nicht geklappt – bitte nochmal versuchen.' : '✓ Gespeichert');
      if (!error) setTimeout(() => setMsg(''), 1500);
    }, 500);
  }
  const heute = iso(new Date());
  const summe = (tage) => { let s = 0; for (let i = 0; i < tage; i++) { const d = new Date(); d.setDate(d.getDate() - i); s += (daten && daten[iso(d)]) || 0; } return s; };
  const monat = daten ? Object.entries(daten).filter(([d]) => d.slice(0, 7) === heute.slice(0, 7)).reduce((a, [, n]) => a + n, 0) : 0;
  const jahr = daten ? Object.entries(daten).filter(([d]) => d.slice(0, 4) === heute.slice(0, 4)).reduce((a, [, n]) => a + n, 0) : 0;
  const letzte14 = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 13 + i); return iso(d); });
  const max = Math.max(1, ...letzte14.map((d) => (daten && daten[d]) || 0));
  return (
    <div className="card eier">
      <h2>Eierbuch</h2>
      {daten === null ? <p className="hint">Lade …</p> : (
        <>
          <label className="eier-tag">Tag
            <input type="date" value={tag} max={heute} onChange={(e) => e.target.value && setTag(e.target.value)} />
          </label>
          <div className="eier-zaehler">
            <button type="button" aria-label="weniger" onClick={() => setze(wert - 1)}>−</button>
            <div><b>{wert}</b><span>{wert === 1 ? 'Ei' : 'Eier'} {tag === heute ? 'heute' : 'am ' + new Date(tag + 'T12:00').toLocaleDateString('de-DE')}</span></div>
            <button type="button" aria-label="mehr" onClick={() => setze(wert + 1)}>+</button>
          </div>
          <p className="hint center">{msg || 'Tippe einfach jedes Mal auf +, wenn du ein Ei findest.'}</p>
          <div className="eier-kpis">
            <div><b>{summe(7)}</b><span>letzte 7 Tage</span></div>
            <div><b>{monat}</b><span>diesen Monat</span></div>
            <div><b>{(summe(30) / 30).toFixed(1).replace('.', ',')}</b><span>Ø pro Tag (30 T.)</span></div>
            <div><b>{jahr}</b><span>dieses Jahr</span></div>
          </div>
          <div className="eier-chart" aria-label="Eier der letzten 14 Tage">
            {letzte14.map((d) => {
              const n = (daten && daten[d]) || 0;
              return (
                <button key={d} type="button" className={d === tag ? 'on' : ''} onClick={() => setTag(d)}>
                  <span className="n">{n || ''}</span>
                  <span className="balken" style={{ height: `${(n / max) * 100}%` }} />
                  <span className="t">{tagKurz(d)}</span>
                </button>
              );
            })}
          </div>
          <p className="hint">Im Winter legen viele Hühner weniger oder gar nicht – das ist normal (kurze Tage, Mauser). Ab Februar geht es meist wieder los.</p>
        </>
      )}
    </div>
  );
}

/* ================= Checklisten ================= */
const LISTEN = [
  { id: 'neu', titel: 'Neue Hühner – die ersten Tage', punkte: [
    'Stall vorbereitet: trockene Einstreu, Sitzstangen, Legenest, Futter und frisches Wasser',
    'Die Hühner die ersten 3–7 Tage im Stall bzw. im kleinen Auslauf lassen, damit sie den Stall als Zuhause annehmen',
    'Neue Hühner zuerst getrennt halten (Quarantäne, ca. 2–3 Wochen) – ohne Kontakt zur alten Gruppe, die Neuen immer zuletzt versorgen. So schleppst du keine Krankheiten oder Parasiten ein',
    'Neue Tiere nicht sofort zu einer bestehenden Gruppe setzen – nach der Quarantäne erst mit Sichtkontakt (z. B. Gitter) aneinander gewöhnen',
    'Täglich kurz beobachten: fressen, trinken, munter?',
    'Geduld beim Legen: Hybriden legen meist nach 2–4 Wochen, Rassehühner oft erst nach 6–12 Wochen',
  ] },
  { id: 'amt', titel: 'Anmeldung & Pflichten', punkte: [
    'Hühner beim Veterinäramt anmelden – schon ab dem ersten Tier',
    'Bei der Tierseuchenkasse deines Bundeslandes melden',
    'Bestandsregister führen: Zu- und Abgänge mit Datum notieren',
    'Newcastle-Impfung (ND) ist Pflicht – Auffrischung mit dem Tierarzt absprechen',
    'Bei Geflügelpest-Lage: Hinweise deines Kreises beachten (z. B. Aufstallungspflicht)',
  ] },
  { id: 'impf', titel: 'Gesundheit', punkte: [
    'Unsere Junghennen sind 4-fach geimpft (RT-IB-ND-EDS) – der Schutz hält bis zur ersten Mauser, danach nachimpfen',
    'Einen Tierarzt mit Geflügel-Erfahrung heraussuchen, bevor es nötig ist',
    'Alle paar Wochen nach Milben schauen (Sitzstangen, Nester – nachts mit Taschenlampe)',
    'Staubbad anbieten (trockene Erde/Sand)',
    'Wenn ein Huhn nicht frisst, aufgeplustert sitzt oder sich nach 1–2 Tagen nicht bessert: Tierarzt',
  ] },
  { id: 'winter', titel: 'Winter-Check', punkte: [
    'Wasser frostfrei halten (öfter wechseln oder Tränkenwärmer)',
    'Einstreu trocken halten – Nässe ist schlimmer als Kälte',
    'Lüften, aber keine Zugluft an den Sitzstangen',
    'Legepause im Winter ist normal – nicht mit Licht erzwingen',
    'Auslauf bei Schnee: etwas Stroh streuen, damit sie rausgehen',
  ] },
  { id: 'woche', titel: 'Wöchentliche Stallpflege', punkte: [
    'Kotbrett / Einstreu unter den Sitzstangen säubern',
    'Nester mit frischer Einstreu',
    'Tränke und Futterspender gründlich reinigen',
    'Zaun und Klappe auf Lücken prüfen (Fuchs, Marder)',
    'Grit / Muschelkalk nachfüllen',
  ] },
];
const CK = 'holle-check';

export function Checklisten() {
  const [h, setH] = useState(() => { try { return JSON.parse(localStorage.getItem(CK) || '{}'); } catch { return {}; } });
  const [offen, setOffen] = useState('neu');
  const set = (k) => { const n = { ...h, [k]: !h[k] }; setH(n); try { localStorage.setItem(CK, JSON.stringify(n)); } catch { /* privat */ } };
  const reset = (id) => { const n = { ...h }; Object.keys(n).forEach((k) => { if (k.startsWith(id + ':')) delete n[k]; }); setH(n); try { localStorage.setItem(CK, JSON.stringify(n)); } catch { /* privat */ } };
  return (
    <div className="card checklisten">
      <h2>Checklisten</h2>
      <p className="hint">Zum Abhaken – aus unserer Erfahrung mit vielen tausend Hühnern. Deine Haken bleiben auf diesem Handy gespeichert.</p>
      {LISTEN.map((l) => {
        const fertig = l.punkte.filter((_, i) => h[`${l.id}:${i}`]).length;
        return (
          <section key={l.id} className={'check-liste' + (offen === l.id ? ' auf' : '')}>
            <button type="button" className="check-kopf" onClick={() => setOffen(offen === l.id ? null : l.id)}>
              <b>{l.titel}</b><span className="sub">{fertig}/{l.punkte.length}</span>
            </button>
            {offen === l.id && (
              <>
                <div className="check-balken"><span style={{ width: `${(fertig / l.punkte.length) * 100}%` }} /></div>
                {l.punkte.map((p, i) => (
                  <label key={i} className="check-punkt">
                    <input type="checkbox" checked={!!h[`${l.id}:${i}`]} onChange={() => set(`${l.id}:${i}`)} />
                    <span>{p}</span>
                  </label>
                ))}
                {fertig > 0 && <button type="button" className="linkbtn" onClick={() => reset(l.id)}>Haken zurücksetzen</button>}
              </>
            )}
          </section>
        );
      })}
      <p className="hint">Keine Rechtsberatung – Details zu Pflichten erfährst du bei deinem Veterinäramt.</p>
    </div>
  );
}

/* ================= Hühnerklappe: Sonnenauf- und -untergang ================= */
const RAD = Math.PI / 180, J1970 = 2440588, J2000 = 2451545, ECL = RAD * 23.4397, J0 = 0.0009;
const toDays = (d) => d.valueOf() / 864e5 - 0.5 + J1970 - J2000;
const fromJ = (j) => new Date((j + 0.5 - J1970) * 864e5);
function sonne(date, lat, lng) {
  const lw = RAD * -lng, phi = RAD * lat, d = toDays(date);
  const n = Math.round(d - J0 - lw / (2 * Math.PI));
  const ds = J0 + lw / (2 * Math.PI) + n;
  const M = RAD * (357.5291 + 0.98560028 * ds);
  const L = M + RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) + RAD * 102.9372 + Math.PI;
  const dec = Math.asin(Math.sin(L) * Math.sin(ECL));
  const noon = J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  const w = Math.acos((Math.sin(-0.833 * RAD) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec)));
  const a = J0 + (w + lw) / (2 * Math.PI) + n;
  const set = J2000 + a + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  return { auf: fromJ(noon - (set - noon)), unter: fromJ(set) };
}
const uhr = (d) => d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const OK = 'holle-ort';

export function Klappe() {
  const [ort, setOrt] = useState(() => { try { return JSON.parse(localStorage.getItem(OK)) || null; } catch { return null; } });
  const [msg, setMsg] = useState('');
  const pos = ort || { lat: 51.80, lng: 8.43, name: 'Rietberg' };
  function standort() {
    setMsg('');
    if (!navigator.geolocation) { setMsg('Dein Handy gibt keinen Standort frei.'); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => { const o = { lat: +p.coords.latitude.toFixed(2), lng: +p.coords.longitude.toFixed(2), name: 'dein Standort' }; setOrt(o); try { localStorage.setItem(OK, JSON.stringify(o)); } catch { /* privat */ } },
      () => setMsg('Standort nicht freigegeben – wir rechnen mit Rietberg.'),
      { timeout: 10000 },
    );
  }
  const tage = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i); return { d, ...sonne(d, pos.lat, pos.lng) }; });
  const heute = tage[0];
  const zu = new Date(heute.unter.getTime() + 30 * 6e4);
  return (
    <div className="card klappe">
      <h2>Hühnerklappe</h2>
      <p className="hint">Gerechnet für <b>{pos.name}</b>. <button type="button" className="linkbtn" onClick={standort}>Meinen Standort nehmen</button></p>
      {msg && <p className="hint">{msg}</p>}
      <div className="klappe-heute">
        <div><span>☀️ Auf ab</span><b>{uhr(heute.auf)}</b><span className="sub">Sonnenaufgang</span></div>
        <div><span>🌙 Zu gegen</span><b>{uhr(zu)}</b><span className="sub">Sonnenuntergang {uhr(heute.unter)} + 30 Min.</span></div>
      </div>
      <table className="klappe-tab"><tbody>
        {tage.slice(1).map((t) => (
          <tr key={t.d.toISOString()}><td>{t.d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' })}</td><td>auf {uhr(t.auf)}</td><td>zu {uhr(new Date(t.unter.getTime() + 30 * 6e4))}</td></tr>
        ))}
      </tbody></table>
      <p className="hint">Abends erst schließen, wenn alle Hühner drin auf der Stange sitzen. Wo Fuchs oder Marder unterwegs sind, lieber etwas früher zu und morgens nicht vor Sonnenaufgang auf.</p>
    </div>
  );
}

/* ================= Kacheln „Mein Hof“ ================= */
export const BEREICHE = [
  ['abc', '🐓', 'Hühner-ABC', 'Rassen & Eierfarben'],
  ['eier', '🥚', 'Eierbuch', 'Eier zählen'],
  ['check', '✅', 'Checklisten', 'Zum Abhaken'],
  ['klappe', '🌅', 'Hühnerklappe', 'Auf & zu'],
];
export function Kacheln({ onWahl }) {
  return (
    <div className="card">
      <h2>Mein Hof</h2>
      <div className="kacheln">
        {BEREICHE.map(([k, i, t, s]) => (
          <button key={k} type="button" className="kachel" onClick={() => onWahl(k)}>
            <span className="ki">{i}</span><b>{t}</b><span className="sub">{s}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ================= Meine Gruppe: Holle-Tiere + eigene Tiere ================= */
const leer = { id: null, tier: '', anzahl: 1, name: '', seit: '', notiz: '', holle_tier: null };
export function MeineGruppe({ token, huehner, nachLink, seitText }) {
  const [liste, setListe] = useState(null);
  const [form, setForm] = useState(null);
  const [namen, setNamen] = useState([]);
  const [msg, setMsg] = useState('');
  const laden = () => supabase.rpc('mein_tiere_liste', { p_token: token }).then(({ data, error }) => setListe(error ? [] : data || []));
  useEffect(() => { laden(); }, [token]);
  function oeffnen(f) {
    setMsg(''); setForm(f);
    if (!namen.length) supabase.rpc('get_shop_data').then(({ data }) => setNamen(((data && data.products) || []).map((p) => p.name)));
  }
  async function speichern(e) {
    e.preventDefault();
    if (!form.tier.trim()) { setMsg('Bitte Rasse oder Art eintragen.'); return; }
    const { error } = await supabase.rpc('mein_tier_speichern', {
      p_token: token, p_id: form.id, p_tier: form.tier, p_anzahl: +form.anzahl || 0, p_name: form.name,
      p_seit: form.seit ? form.seit + '-01' : null, p_notiz: form.notiz, p_holle_tier: form.holle_tier,
    });
    if (error) { setMsg('Speichern hat nicht geklappt – bitte nochmal versuchen.'); return; }
    setForm(null); laden();
  }
  async function loeschen(id) {
    if (!confirm('Eintrag löschen?')) return;
    await supabase.rpc('mein_tier_loeschen', { p_token: token, p_id: id }); setForm(null); laden();
  }
  const eigene = (liste || []).filter((t) => !t.holle_tier);
  const korr = (tier) => (liste || []).find((t) => t.holle_tier === tier);
  const summe = huehner.reduce((a, h) => a + (korr(h.tier) ? korr(h.tier).anzahl : h.anzahl), 0) + eigene.reduce((a, t) => a + t.anzahl, 0);
  const monat = (s) => (s ? new Date(s + 'T12:00').toLocaleDateString('de-DE', { month: 'short', year: 'numeric' }) : '');
  return (
    <div className="card gruppe">
      <h2>Meine Gruppe {summe > 0 && <span className="sub">· {summe} {summe === 1 ? 'Tier' : 'Tiere'}</span>}</h2>
      {huehner.length === 0 && eigene.length === 0 && <p className="hint">Trag hier alle deine Tiere ein – auch die, die du schon hattest. Tiere, die du bei uns abholst, erscheinen automatisch.</p>}
      <div className="huehner">
        {huehner.map((h) => {
          const k = korr(h.tier);
          return (
            <div key={'h' + h.tier} className="huhn">
              <div className="huhn-bild">{h.bild_url ? <img src={h.bild_url} alt="" loading="lazy" /> : <span>🐔</span>}</div>
              <div className="huhn-text">
                <b>{k ? k.anzahl : h.anzahl} × {h.tier}</b>
                <span className="sub">von Holle · {seitText(h.seit)}{k && k.anzahl !== h.anzahl ? ` · ${h.anzahl} gekauft` : ''}</span>
                {k && k.name && <span className="sub">„{k.name}“</span>}
                {k && k.notiz && <span className="sub">📝 {k.notiz}</span>}
              </div>
              <div className="gruppe-btns">
                <button type="button" className="btn ghost small" aria-label="bearbeiten" onClick={() => oeffnen(k ? { ...k, seit: (k.seit || '').slice(0, 7) } : { ...leer, tier: h.tier, anzahl: h.anzahl, holle_tier: h.tier })}>✎</button>
                {h.product_id && h.bestellbar && <a className="btn ghost small" href={nachLink(h)}>Nochmal</a>}
              </div>
            </div>
          );
        })}
        {eigene.map((t) => (
          <div key={t.id} className="huhn">
            <div className="huhn-bild"><span>🏡</span></div>
            <div className="huhn-text">
              <b>{t.anzahl} × {t.tier}</b>
              <span className="sub">{[t.name && `„${t.name}“`, t.seit && 'seit ' + monat(t.seit)].filter(Boolean).join(' · ') || 'eigene Tiere'}</span>
              {t.notiz && <span className="sub">📝 {t.notiz}</span>}
            </div>
            <div className="gruppe-btns">
              <button type="button" className="btn ghost small" aria-label="bearbeiten" onClick={() => oeffnen({ ...t, seit: (t.seit || '').slice(0, 7) })}>✎</button>
            </div>
          </div>
        ))}
      </div>
      {!form && <button type="button" className="btn small gruppe-neu" onClick={() => oeffnen({ ...leer })}>＋ Tiere hinzufügen</button>}
      {form && (
        <form className="gruppe-form" onSubmit={speichern}>
          <b>{form.holle_tier ? `${form.holle_tier} anpassen` : form.id ? 'Eintrag bearbeiten' : 'Tiere hinzufügen'}</b>
          {!form.holle_tier && (
            <label>Rasse / Art
              <input list="gruppe-rassen" value={form.tier} maxLength={80} placeholder="z. B. Sussex, Zwerg-Seidenhuhn, Laufente" onChange={(e) => setForm({ ...form, tier: e.target.value })} />
              <datalist id="gruppe-rassen">{namen.map((n) => <option key={n} value={n} />)}</datalist>
            </label>
          )}
          <label>{form.holle_tier ? 'Davon noch da' : 'Anzahl'}
            <div className="gruppe-stepper">
              <button type="button" onClick={() => setForm({ ...form, anzahl: Math.max(0, (+form.anzahl || 0) - 1) })}>−</button>
              <input type="number" inputMode="numeric" min="0" max="9999" value={form.anzahl} onChange={(e) => setForm({ ...form, anzahl: e.target.value })} />
              <button type="button" onClick={() => setForm({ ...form, anzahl: (+form.anzahl || 0) + 1 })}>+</button>
            </div>
          </label>
          <label>Name(n) <span className="sub">(optional)</span>
            <input value={form.name || ''} maxLength={80} placeholder="z. B. Berta, Frieda" onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          {!form.holle_tier && (
            <label>Seit <span className="sub">(optional)</span>
              <input type="month" value={form.seit || ''} onChange={(e) => setForm({ ...form, seit: e.target.value })} />
            </label>
          )}
          <label>Notiz <span className="sub">(optional)</span>
            <input value={form.notiz || ''} maxLength={300} placeholder="z. B. legt grüne Eier, brütet gern" onChange={(e) => setForm({ ...form, notiz: e.target.value })} />
          </label>
          {msg && <p className="hint">{msg}</p>}
          <div className="gruppe-aktion">
            <button type="submit" className="btn primary small">Speichern</button>
            <button type="button" className="btn ghost small" onClick={() => setForm(null)}>Abbrechen</button>
            {form.id && <button type="button" className="linkbtn" onClick={() => loeschen(form.id)}>{form.holle_tier ? 'Zurücksetzen' : 'Löschen'}</button>}
          </div>
        </form>
      )}
    </div>
  );
}
