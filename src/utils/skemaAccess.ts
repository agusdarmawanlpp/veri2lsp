import type {
  Asesor,
  AsesorSkemaRelation,
  SkemaSertifikasi,
  User
} from '../types';

export const getActiveSkemas = (skemaList: SkemaSertifikasi[]): SkemaSertifikasi[] =>
  skemaList.filter((s) => s.status === 'Aktif');

const norm = (val?: string | null): string => (val || '').trim().toLowerCase();

export const findMatchedSkema = (
  skemaList: SkemaSertifikasi[],
  skemaId?: string,
  namaSkema?: string,
  kodeSkema?: string
): SkemaSertifikasi | undefined => {
  if (skemaId) {
    const byId = skemaList.find((s) => s.id === skemaId);
    if (byId) return byId;
  }
  const cleanKode = norm(kodeSkema);
  if (cleanKode && cleanKode !== '-') {
    const byKode = skemaList.find((s) => norm(s.kodeSkema) === cleanKode);
    if (byKode) return byKode;
  }
  const cleanNama = norm(namaSkema);
  if (cleanNama && cleanNama !== '-') {
    const exact = skemaList.find((s) => norm(s.namaSkema) === cleanNama);
    if (exact) return exact;
    return skemaList.find(
      (s) =>
        norm(s.namaSkema).includes(cleanNama) || cleanNama.includes(norm(s.namaSkema))
    );
  }
  return undefined;
};

export const getSkemasForAsesor = (
  skemaList: SkemaSertifikasi[],
  currentUser?: User | null,
  asesorList: Asesor[] = [],
  asesorSkemaList: AsesorSkemaRelation[] = []
): SkemaSertifikasi[] => {
  if (!currentUser || currentUser.role !== 'asesor') {
    return skemaList;
  }

  const userEmail = norm(currentUser.email || currentUser.authEmail);
  const userName = norm(currentUser.name || currentUser.nama);

  const matchedAsesor = asesorList.find(
    (a) =>
      (currentUser.asesorId && a.id === currentUser.asesorId) ||
      (userEmail && norm(a.email) === userEmail) ||
      (userName && norm(a.nama) === userName)
  );

  const activeRelations = asesorSkemaList.filter((rel) => {
    if (rel.status === 'Nonaktif') return false;
    if (matchedAsesor && rel.asesorId === matchedAsesor.id) return true;
    if (currentUser.asesorId && rel.asesorId === currentUser.asesorId) return true;
    if (userEmail && norm(rel.asesorEmail) === userEmail) return true;
    if (userName && norm(rel.asesorName) === userName) return true;
    return false;
  });

  if (activeRelations.length > 0) {
    const allowedIds = new Set(activeRelations.map((r) => r.skemaId));
    return skemaList.filter((s) => allowedIds.has(s.id));
  }

  if (matchedAsesor) {
    const fallbackSkema = findMatchedSkema(
      skemaList,
      undefined,
      matchedAsesor.kompetensiTeknisSkema || matchedAsesor.bidangKeahlian,
      matchedAsesor.kompetensiTeknisKodeSkema
    );
    if (fallbackSkema) {
      return [fallbackSkema];
    }
  }

  return [];
};

export const getSkemasForRole = (
  skemaList: SkemaSertifikasi[],
  currentUser?: User | null,
  asesorList: Asesor[] = [],
  asesorSkemaList: AsesorSkemaRelation[] = [],
  options?: {
    activeOnly?: boolean;
    preserveSelectedId?: string;
  }
): SkemaSertifikasi[] => {
  const preserveId = options?.preserveSelectedId;

  let scoped = skemaList;
  if (currentUser?.role === 'asesor') {
    scoped = getSkemasForAsesor(skemaList, currentUser, asesorList, asesorSkemaList);
  } else if (currentUser?.role === 'asesi' || options?.activeOnly) {
    scoped = skemaList.filter(
      (s) => s.status === 'Aktif' || (preserveId && s.id === preserveId)
    );
  }

  if (
    preserveId &&
    !scoped.some((s) => s.id === preserveId)
  ) {
    const historical = skemaList.find((s) => s.id === preserveId);
    if (historical) {
      scoped = [historical, ...scoped];
    }
  }

  return scoped;
};
