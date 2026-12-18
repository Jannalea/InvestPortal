export const FIELD_LABELS: Record<string, string> = {
  title: "Bezeichnung",
  department: "Abteilung",
  description: "Beschreibung",
  justification: "Begründung",
  clinic: "Klinik",
  costCenter: "Kostenstelle",
  requesterName: "Name des Anforderers",
  requesterPhone: "Telefonnummer",
  requestDate: "Datum",
  internalOrderNumber: "Interne Auftragsnummer",
  investmentType: "Art der Investition",
  location: "Standort des Geräts",
  deliveryPoint: "Anlieferstelle",
  fundingOwn: "Eigenmittel",
  fundingFlatRate: "Pauschale Fördermittel",
  fundingIndividual: "Einzelförderung",
  pspElement: "PSP-Element",
  pspProject: "Projekt (PSP)",
  investPlanNumber: "Investplan-Nummer",
  costInvestment: "Kosten Investitionsgut",
  costExternalIt: "Kosten externe IT-Anbindung",
  costPlanning: "Kosten externe Planungsleistung",
  costProcurement: "Kosten externe Vergabeleistung",
  itConnectionRequired: "IT-Anbindung erforderlich",
  imageTransferRequired: "Bildübertragung erforderlich",
  coordinationRequired: "Abstimmung weitere Fachbereiche",
  coordinationNote: "Hinweis Abstimmung",
  manufacturer: "Hersteller",
  fewerOffersReason: "Begründung < 3 Angebote",
  recommendation: "Fachliche Empfehlung",
};

export const AUDIT_LABELS: Record<string, string> = {
  ANTRAG_ANGELEGT: "Antrag angelegt",
  ZURUECKGESTELLT: "Zurückgestellt durch Klinikmanagement",
  WIEDER_AKTIVIERT: "Wieder aktiviert",
  BENUTZER_EINGELADEN: "Benutzer eingeladen",
  BENUTZER_GELOESCHT: "Benutzer gelöscht",
  UNTERSCHRIFT_HINTERLEGT: "Unterschrift hinterlegt",
  UNTERSCHRIFT_ERSETZT: "Unterschrift ersetzt",
  UNTERSCHRIFT_ENTFERNT: "Unterschrift entfernt",
  EINLADUNG_ANGENOMMEN: "Einladung angenommen",
  ENTWURF_GEAENDERT: "Entwurf geändert",
  DOKUMENT_HOCHGELADEN: "Dokument hochgeladen",
  DOKUMENT_GELOESCHT: "Dokument gelöscht",
  BEARBEITER_GEAENDERT: "Bearbeiter geändert",
  DATEN_GEAENDERT: "Antragsdaten geändert",
  KOSTENPOSITION_HINZUGEFUEGT: "Kostenposition hinzugefügt",
  KOSTENPOSITION_ENTFERNT: "Kostenposition entfernt",
  ANGEBOT_HINZUGEFUEGT: "Angebot hinzugefügt",
  ANGEBOT_ENTFERNT: "Angebot entfernt",
  BEVORZUGTES_ANGEBOT_GEWAEHLT: "Bevorzugtes Angebot gewählt",
  ZUR_FREIGABE_EINGEREICHT: "Zur Freigabe eingereicht",
  FREIGEGEBEN: "Freigegeben",
  ABGELEHNT: "Abgelehnt",
  ZUR_UEBERARBEITUNG_ZURUECKGEGEBEN: "Zur Überarbeitung zurückgegeben",
  AN_EINKAUF_UEBERMITTELT: "An Einkauf übermittelt",
  EINKAUF_UEBERMITTLUNG_FEHLGESCHLAGEN: "Übermittlung an Einkauf fehlgeschlagen",
  EINKAUF_KOPIE_GESENDET: "Kopie an Einkauf gesendet",
  BESTELLUNG_BESTAETIGT: "Bestellung bestätigt",
  LIEFERTERMIN_GESETZT: "Liefertermin gesetzt",
  LIEFERUNG_BESTAETIGT: "Lieferung bestätigt",
};

export function formatAuditValue(v: unknown): string {
  if (v === null || v === undefined || v === "") return "leer";
  if (v === true) return "Ja";
  if (v === false) return "Nein";
  if (typeof v === "number") return v.toLocaleString("de-DE", { maximumFractionDigits: 2 });
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v.split("-").reverse().join(".");
  const s = String(v);
  return s.length > 80 ? `${s.slice(0, 80)}…` : s;
}
