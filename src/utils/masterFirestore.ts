import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  Asesi,
  Asesor,
  JadwalUji,
  LspProfileConfig,
  MasterMUK,
  PublicStatsConfig,
  RoleMenuPermissions,
  SertifikatData,
  SkemaSertifikasi,
  TUK,
  User
} from '../types';
import { sanitizeSafeId } from './ia01Firestore';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'agusdarmawanlpp@gmail.com';

export const MASTER_COLLECTIONS = {
  SKEMA: 'master_skema',
  MUK: 'master_muk',
  TUK: 'master_tuk',
  ASESOR: 'master_asesor',
  PUBLIC_ASESOR_DIRECTORY: 'public_asesor_directory',
  ASESI: 'master_asesi',
  USERS: 'master_users',
  USER_EMAIL_INDEX: 'user_email_index',
  JADWAL: 'jadwal_uji',
  SERTIFIKAT: 'sertifikat_records',
  SETTINGS: 'app_settings'
} as const;

const EMAIL_INDEX_REGEX = /^[a-z0-9_.+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
const normalizeEmailKey = (email: unknown): string =>
  typeof email === 'string' ? email.trim().toLowerCase().slice(0, 150) : '';

const clampStr = (val: unknown, maxLen: number): string =>
  typeof val === 'string' ? val.trim().slice(0, maxLen) : '';

const clampNum = (val: unknown, min: number, max: number, fallback = 0): number => {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
};

// ---------------- PAYLOAD BUILDERS (Strictly Bounded & No Undefined) ----------------

export const buildSkemaPayload = (item: SkemaSertifikasi, ownerUid: string) => {
  const id = sanitizeSafeId(item.id, `SKM_${Date.now()}`);
  const units = (item.unitKompetensiList || []).slice(0, 40).map((u, uIdx) => ({
    id: sanitizeSafeId(u.id, `U_${uIdx + 1}`),
    kodeUnit: clampStr(u.kodeUnit, 64) || `UNIT-${uIdx + 1}`,
    judulUnit: clampStr(u.judulUnit, 250) || `Unit ${uIdx + 1}`,
    standarSkkni: clampStr(u.standarSkkni, 120),
    jumlahElemen: clampNum(u.jumlahElemen, 0, 50, (u.elemenList || []).length),
    kelompokKerjaId: clampStr(u.kelompokKerjaId, 128),
    kelompokKerjaNama: clampStr(u.kelompokKerjaNama, 200),
    elemenList: (u.elemenList || []).slice(0, 30).map((el, eIdx) => ({
      id: sanitizeSafeId(el.id, `EL_${eIdx + 1}`),
      kodeElemen: clampStr(el.kodeElemen, 32) || String(eIdx + 1).padStart(2, '0'),
      namaElemen: clampStr(el.namaElemen, 300) || `Elemen ${eIdx + 1}`,
      kukList: (el.kukList || []).slice(0, 30).map((kuk, kIdx) => ({
        id: sanitizeSafeId(kuk.id, `KUK_${kIdx + 1}`),
        kodeKuk: clampStr(kuk.kodeKuk, 32) || `${eIdx + 1}.${kIdx + 1}`,
        deskripsi: clampStr(kuk.deskripsi, 400),
        elemenId: sanitizeSafeId(kuk.elemenId || el.id, `EL_${eIdx + 1}`),
        unitId: sanitizeSafeId(kuk.unitId || u.id, `U_${uIdx + 1}`)
      }))
    }))
  }));

  const pokja = (item.kelompokKerjaList || []).slice(0, 20).map((p, idx) => ({
    id: sanitizeSafeId(p.id, `PK_${idx + 1}`),
    kodePokja: clampStr(p.kodePokja, 32),
    namaPokja: clampStr(p.namaPokja, 200),
    deskripsi: clampStr(p.deskripsi, 400)
  }));

  return {
    id,
    kodeSkema: clampStr(item.kodeSkema, 64) || id,
    namaSkema: clampStr(item.namaSkema, 220) || 'Skema Sertifikasi',
    kategori: clampStr(item.kategori, 100) || 'Umum',
    level: clampNum(item.level, 1, 9, 4),
    jumlahUnit: clampNum(item.jumlahUnit, 0, 100, units.length),
    biaya: clampNum(item.biaya, 0, 50000000, 0),
    status: item.status === 'Nonaktif' ? ('Nonaktif' as const) : ('Aktif' as const),
    deskripsi: clampStr(item.deskripsi, 1500),
    persyaratan: (item.persyaratan || [])
      .map((s) => clampStr(s, 300))
      .filter(Boolean)
      .slice(0, 20),
    kelompokKerjaList: pokja,
    unitKompetensiList: units,
    ownerUid: sanitizeSafeId(ownerUid, ownerUid)
  };
};

export const buildMukPayload = (item: MasterMUK, ownerUid: string) => {
  const id = sanitizeSafeId(item.id, `MUK_${Date.now()}`);
  const instruments = (item.instruments || []).slice(0, 30).map((inst, idx) => ({
    id: sanitizeSafeId(inst.id, `INST_${idx + 1}`),
    kodeInstrumen: clampStr(inst.kodeInstrumen, 64),
    jenisFRIA: clampStr(inst.jenisFRIA, 32) || 'FR.IA.01',
    namaInstrumen: clampStr(inst.namaInstrumen, 220),
    metodeAsesmen: clampStr(inst.metodeAsesmen, 150),
    deskripsi: clampStr(inst.deskripsi, 600),
    durasiMenit: clampNum(inst.durasiMenit, 0, 600, 60),
    kukIds: (inst.kukIds || [])
      .map((k) => clampStr(k, 128))
      .filter(Boolean)
      .slice(0, 150),
    updatedAt: clampStr(inst.updatedAt, 32)
  }));

  return {
    id,
    skemaId: sanitizeSafeId(item.skemaId, 'SKM_DEFAULT'),
    kodeMuk: clampStr(item.kodeMuk, 64) || id,
    namaMuk: clampStr(item.namaMuk, 220) || 'Master MUK',
    versi: clampStr(item.versi, 32) || '1.0',
    penyusun: clampStr(item.penyusun, 150) || 'Tim LSP UNINDRA',
    status:
      item.status === 'Revisi' || item.status === 'Draft' ? item.status : ('Aktif' as const),
    catatan: clampStr(item.catatan, 1000),
    updatedAtStr: clampStr(item.updatedAt, 32),
    instruments,
    ownerUid: sanitizeSafeId(ownerUid, ownerUid)
  };
};

export const buildTukPayload = (item: TUK, ownerUid: string) => {
  const id = sanitizeSafeId(item.id, `TUK_${Date.now()}`);
  return {
    id,
    kodeTUK: clampStr(item.kodeTUK, 64) || id,
    namaTUK: clampStr(item.namaTUK, 200) || 'TUK UNINDRA',
    jenis:
      item.jenis === 'Sewaktu' || item.jenis === 'Tempat Kerja'
        ? item.jenis
        : ('Mandiri' as const),
    alamat: clampStr(item.alamat, 350),
    kapasitas: clampNum(item.kapasitas, 1, 5000, 30),
    penanggungJawab: clampStr(item.penanggungJawab, 150),
    status: 'Aktif' as const,
    ownerUid: sanitizeSafeId(ownerUid, ownerUid)
  };
};

export const buildAsesorPayload = (item: Asesor, ownerUid: string) => {
  const id = sanitizeSafeId(item.id, `ASR_${Date.now()}`);
  return {
    id,
    no: clampNum(item.no, 0, 100000, 0),
    lsp: clampStr(item.lsp, 150),
    noReg: clampStr(item.noReg, 80) || id,
    nama: clampStr(item.nama, 150) || 'Asesor Kompetensi',
    alamatKtpProvinsi: clampStr(item.alamatKtpProvinsi, 100),
    alamatKtpKabKota: clampStr(item.alamatKtpKabKota, 100),
    alamatKtp: clampStr(item.alamatKtp, 300),
    statusTempatTinggal: clampStr(item.statusTempatTinggal, 80),
    alamatTinggalProvinsi: clampStr(item.alamatTinggalProvinsi, 100),
    alamatTinggalKabKota: clampStr(item.alamatTinggalKabKota, 100),
    alamatTinggal: clampStr(item.alamatTinggal, 300),
    phone: clampStr(item.phone, 40),
    email: clampStr(item.email, 150),
    nip: clampStr(item.nip, 64),
    negara: clampStr(item.negara, 64),
    pendidikan: clampStr(item.pendidikan, 120),
    pekerjaan: clampStr(item.pekerjaan, 150),
    nomerMet: clampStr(item.nomerMet, 80),
    nomerBlanko: clampStr(item.nomerBlanko, 80),
    nomerSertifikat: clampStr(item.nomerSertifikat, 80),
    tanggalSertifikatBerlaku: clampStr(item.tanggalSertifikatBerlaku, 32),
    tanggalSertifikatBerakhir: clampStr(item.tanggalSertifikatBerakhir, 32),
    kategori: clampStr(item.kategori, 100),
    kompetensiTeknisLsp: clampStr(item.kompetensiTeknisLsp, 150),
    kompetensiTeknisJenis: clampStr(item.kompetensiTeknisJenis, 80),
    kompetensiTeknisKodeSkema: clampStr(item.kompetensiTeknisKodeSkema, 64),
    kompetensiTeknisSkema: clampStr(item.kompetensiTeknisSkema, 220),
    kompetensiTeknisNoBlanko: clampStr(item.kompetensiTeknisNoBlanko, 80),
    kompetensiTeknisNoSertifikat: clampStr(item.kompetensiTeknisNoSertifikat, 80),
    kompetensiTeknisTanggalBerlaku: clampStr(item.kompetensiTeknisTanggalBerlaku, 32),
    kompetensiTeknisTanggalBerakhir: clampStr(item.kompetensiTeknisTanggalBerakhir, 32),
    kompetensiTeknisDokumenLampiran: clampStr(item.kompetensiTeknisDokumenLampiran, 200),
    bidangKeahlian: clampStr(item.bidangKeahlian, 220),
    jumlahAsesiDiuji: clampNum(item.jumlahAsesiDiuji, 0, 100000, 0),
    status: item.status === 'Cuti' ? ('Cuti' as const) : ('Aktif' as const),
    fotoUrl: clampStr(item.fotoUrl, 150000),
    ownerUid: sanitizeSafeId(ownerUid, ownerUid)
  };
};

export const buildPublicAsesorDirectoryPayload = (item: Asesor, ownerUid: string) => {
  const id = sanitizeSafeId(item.id, `ASR_${Date.now()}`);
  return {
    id,
    no: clampNum(item.no, 0, 100000, 0),
    nama: clampStr(item.nama, 150) || 'Asesor Kompetensi',
    nomerMet: clampStr(item.nomerMet || item.noReg, 80),
    kategori: clampStr(item.kategori, 100),
    kompetensiTeknisKodeSkema: clampStr(item.kompetensiTeknisKodeSkema, 64),
    kompetensiTeknisSkema: clampStr(item.kompetensiTeknisSkema, 220),
    bidangKeahlian: clampStr(item.bidangKeahlian, 220),
    tanggalSertifikatBerlaku: clampStr(item.tanggalSertifikatBerlaku, 32),
    tanggalSertifikatBerakhir: clampStr(item.tanggalSertifikatBerakhir, 32),
    status: item.status === 'Cuti' ? ('Cuti' as const) : ('Aktif' as const),
    fotoUrl: clampStr(item.fotoUrl, 150000),
    isPublicDirectory: true as const,
    ownerUid: sanitizeSafeId(ownerUid, ownerUid)
  };
};

export const buildAsesiPayload = (
  item: Asesi,
  ownerUid: string,
  asesorEmail = ''
) => {
  const id = sanitizeSafeId(item.id, `ASI_${Date.now()}`);
  return {
    id,
    no: clampNum(item.no, 0, 100000, 0),
    npm: clampStr(item.npm, 64) || id,
    nik: clampStr(item.nik, 64),
    nama: clampStr(item.nama, 150) || 'Calon Asesi',
    email: clampStr(item.email, 150),
    phone: clampStr(item.phone, 40),
    prodi: clampStr(item.prodi, 120),
    skemaId: sanitizeSafeId(item.skemaId || 'SKM-001', 'SKM-001'),
    namaSkema: clampStr(item.namaSkema, 220),
    lsp: clampStr(item.lsp, 150),
    statusAPL01:
      item.statusAPL01 === 'Terverifikasi' ||
      item.statusAPL01 === 'Ditolak' ||
      item.statusAPL01 === 'Pending'
        ? item.statusAPL01
        : ('Draft' as const),
    statusVerifikasi: clampStr(item.statusVerifikasi, 64),
    statusAPL02:
      item.statusAPL02 === 'Mandiri Kompeten' || item.statusAPL02 === 'Terverifikasi'
        ? item.statusAPL02
        : ('Belum Asesmen' as const),
    statusAsesmen:
      item.statusAsesmen === 'Proses Asesmen' ||
      item.statusAsesmen === 'Kompeten (K)' ||
      item.statusAsesmen === 'Belum Kompeten (BK)'
        ? item.statusAsesmen
        : ('Belum Diuji' as const),
    asesorPenguji: clampStr(item.asesorPenguji, 150),
    asesorEmail: clampStr(asesorEmail, 150),
    pekerjaan: clampStr(item.pekerjaan, 150),
    pendidikan: clampStr(item.pendidikan, 120),
    alamatKtp: clampStr(item.alamatKtp, 300),
    alamatTinggal: clampStr(item.alamatTinggal, 300),
    tanggalDaftar: clampStr(item.tanggalDaftar, 32) || new Date().toISOString().slice(0, 10),
    fotoUrl: clampStr(item.fotoUrl, 500),
    ownerUid: sanitizeSafeId(ownerUid, ownerUid)
  };
};

export const buildUserPayload = (item: User, ownerUid: string) => {
  const id = sanitizeSafeId(item.id, `USR_${Date.now()}`);
  return {
    id,
    name: clampStr(item.name, 150) || 'Pengguna LSP',
    username: clampStr(item.username, 120) || id,
    email: normalizeEmailKey(item.email),
    role:
      item.role === 'admin' ||
      item.role === 'adminTUK' ||
      item.role === 'asesor' ||
      item.role === 'pimpinan'
        ? item.role
        : ('asesi' as const),
    password: clampStr(item.password, 120),
    asesiId: clampStr(item.asesiId, 128),
    asesorId: clampStr(item.asesorId, 128),
    autoGenerated: Boolean(item.autoGenerated),
    usernameCustomized: Boolean(item.usernameCustomized),
    status: item.status === 'Nonaktif' ? ('Nonaktif' as const) : ('Aktif' as const),
    avatar: clampStr(item.avatar, 150000),
    npmNidn: clampStr(item.npmNidn, 100),
    prodi: clampStr(item.prodi, 120),
    ownerUid: sanitizeSafeId(ownerUid, ownerUid)
  };
};

export const buildUserEmailIndexPayload = (item: User, ownerUid: string) => {
  const email = normalizeEmailKey(item.email);
  const userId = sanitizeSafeId(item.id, `USR_${Date.now()}`);
  return {
    id: email,
    userId,
    email,
    role:
      item.role === 'admin' ||
      item.role === 'adminTUK' ||
      item.role === 'asesor' ||
      item.role === 'pimpinan'
        ? item.role
        : ('asesi' as const),
    status: item.status === 'Nonaktif' ? ('Nonaktif' as const) : ('Aktif' as const),
    ownerUid: sanitizeSafeId(ownerUid, ownerUid)
  };
};

const upsertUserEmailIndex = async (user: User, ownerUid: string): Promise<void> => {
  const email = normalizeEmailKey(user.email);
  if (!EMAIL_INDEX_REGEX.test(email)) return;
  const payload = buildUserEmailIndexPayload(user, ownerUid);
  const ref = doc(db, MASTER_COLLECTIONS.USER_EMAIL_INDEX, email);
  const path = `${MASTER_COLLECTIONS.USER_EMAIL_INDEX}/${email}`;
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        userId: payload.userId,
        role: payload.role,
        status: payload.status,
        updatedAt: serverTimestamp()
      });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
};

const removeUserEmailIndex = async (email: string): Promise<void> => {
  const cleanEmail = normalizeEmailKey(email);
  if (!EMAIL_INDEX_REGEX.test(cleanEmail)) return;
  try {
    await deleteDoc(doc(db, MASTER_COLLECTIONS.USER_EMAIL_INDEX, cleanEmail));
  } catch {
    // Ignore if already removed or permission unavailable
  }
};

export const syncAllUserEmailIndexes = async (
  users: User[],
  ownerUid: string
): Promise<void> => {
  if (!ownerUid || users.length === 0) return;
  try {
    const existingSnap = await getDocs(collection(db, MASTER_COLLECTIONS.USER_EMAIL_INDEX));
    const existingByEmail = new Map<string, Record<string, unknown>>();
    existingSnap.docs.forEach((d) => existingByEmail.set(d.id, d.data() as Record<string, unknown>));

    const tasks: Promise<void>[] = [];
    users.forEach((u) => {
      const email = normalizeEmailKey(u.email);
      if (!EMAIL_INDEX_REGEX.test(email)) return;
      const desired = buildUserEmailIndexPayload(u, ownerUid);
      const cur = existingByEmail.get(email);
      if (
        !cur ||
        cur.userId !== desired.userId ||
        cur.role !== desired.role ||
        cur.status !== desired.status
      ) {
        tasks.push(upsertUserEmailIndex(u, ownerUid));
      }
    });
    if (tasks.length > 0) {
      await Promise.all(tasks);
    }
  } catch {
    // Silent fallback when caller lacks admin list privilege
  }
};

export const buildJadwalPayload = (
  item: JadwalUji,
  ownerUid: string,
  asesorEmail = ''
) => {
  const id = sanitizeSafeId(item.id, `JDW_${Date.now()}`);
  // Sanitize nested asesiList: never expose PII phone/nik in shared schedule catalog
  const safeAsesiList = (item.asesiList || []).slice(0, 100).map((a, idx) => ({
    id: sanitizeSafeId(a.id, `ASI_${idx + 1}`),
    nama: clampStr(a.nama, 150),
    statusVerifikasi: clampStr(a.statusVerifikasi, 64)
  }));

  return {
    id,
    kodeJadwal: clampStr(item.kodeJadwal, 64) || id,
    namaKegiatan: clampStr(item.namaKegiatan, 220) || 'Jadwal Uji Kompetensi',
    namaSkema: clampStr(item.namaSkema, 220),
    lsp: clampStr(item.lsp, 150),
    tuk: clampStr(item.tuk, 200),
    tanggalUji: clampStr(item.tanggalUji, 32),
    waktuMulai: clampStr(item.waktuMulai, 16),
    waktuSelesai: clampStr(item.waktuSelesai, 16),
    sesiKe: clampNum(item.sesiKe, 0, 50, 1),
    durasiMenit: clampNum(item.durasiMenit, 0, 600, 120),
    kuota: clampNum(item.kuota, 1, 500, 20),
    terdaftar: clampNum(item.terdaftar, 0, 500, 0),
    asesorName: clampStr(item.asesorName, 150),
    asesorEmail: clampStr(asesorEmail, 150),
    asesorKodeSkema: clampStr(item.asesorKodeSkema, 64),
    asesorSkema: clampStr(item.asesorSkema, 220),
    status:
      item.status === 'Berlangsung' ||
      item.status === 'Selesai' ||
      item.status === 'Buka'
        ? item.status
        : ('Mendatang' as const),
    autoGenerated: Boolean(item.autoGenerated),
    asesiList: safeAsesiList,
    ownerUid: sanitizeSafeId(ownerUid, ownerUid)
  };
};

export const buildSertifikatPayload = (item: SertifikatData, ownerUid: string) => {
  const id = sanitizeSafeId(item.id, `SRT_${Date.now()}`);
  return {
    id,
    noSertifikat: clampStr(item.noSertifikat, 100) || id,
    noRegistrasi: clampStr(item.noRegistrasi, 100) || `REG-${id}`,
    asesiId: clampStr(item.asesiId, 128),
    asesiEmail: clampStr(item.asesiEmail, 150),
    namaAsesi: clampStr(item.namaAsesi, 150) || 'Pemegang Sertifikat',
    npm: clampStr(item.npm, 64),
    skemaId: clampStr(item.skemaId, 128),
    namaSkema: clampStr(item.namaSkema, 220),
    tanggalTerbit: clampStr(item.tanggalTerbit, 32),
    tanggalKadaluarsa: clampStr(item.tanggalKadaluarsa, 32),
    qrCodeUrl: clampStr(item.qrCodeUrl, 500),
    status:
      item.status === 'Dicabut' || item.status === 'Proses Cetak'
        ? item.status
        : ('Aktif' as const),
    ak02DecisionId: clampStr(item.ak02DecisionId, 128),
    ownerUid: sanitizeSafeId(ownerUid, ownerUid)
  };
};

// ---------------- GENERIC DIFF SYNC & SUBSCRIBERS ----------------

export async function syncCollectionDiff<T extends { id: string }>(params: {
  collectionName: string;
  prevItems: T[];
  nextItems: T[];
  buildPayload: (item: T) => Record<string, unknown>;
  buildPrevPayload?: (item: T) => Record<string, unknown>;
}): Promise<void> {
  const { collectionName, prevItems, nextItems, buildPayload, buildPrevPayload } = params;

  const prevMap = new Map<string, T>();
  prevItems.forEach((item) => {
    const safeId = sanitizeSafeId(item.id, item.id);
    prevMap.set(safeId, item);
  });

  const nextMap = new Map<string, T>();
  nextItems.forEach((item) => {
    const safeId = sanitizeSafeId(item.id, item.id);
    nextMap.set(safeId, item);
  });

  const tasks: Promise<void>[] = [];

  // Deletes
  prevMap.forEach((prevItem, safeId) => {
    if (!nextMap.has(safeId)) {
      const path = `${collectionName}/${safeId}`;
      tasks.push(
        deleteDoc(doc(db, collectionName, safeId)).catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, path)
        )
      );
      if (collectionName === MASTER_COLLECTIONS.USERS) {
        const oldEmail = normalizeEmailKey((prevItem as unknown as User).email);
        const stillUsed = nextItems.some(
          (n) => normalizeEmailKey((n as unknown as User).email) === oldEmail
        );
        if (oldEmail && !stillUsed) {
          tasks.push(removeUserEmailIndex(oldEmail));
        }
      }
    }
  });

  // Creates & Updates
  nextMap.forEach((nextItem, safeId) => {
    const prevItem = prevMap.get(safeId);
    const payload = buildPayload(nextItem);
    const path = `${collectionName}/${safeId}`;
    const ref = doc(db, collectionName, safeId);

    if (!prevItem) {
      tasks.push(
        setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        }).catch((err) => handleFirestoreError(err, OperationType.CREATE, path))
      );
      if (collectionName === MASTER_COLLECTIONS.USERS) {
        const u = nextItem as unknown as User;
        const ownerUid = String(payload.ownerUid || '');
        if (ownerUid) {
          tasks.push(upsertUserEmailIndex(u, ownerUid));
        }
      }
    } else {
      const prevPayload = (buildPrevPayload || buildPayload)(prevItem);
      if (JSON.stringify(prevPayload) !== JSON.stringify(payload)) {
        const { id: _id, ownerUid: _owner, ...mutableFields } = payload;
        tasks.push(
          updateDoc(ref, {
            ...mutableFields,
            updatedAt: serverTimestamp()
          }).catch(async (err) => {
            // If document was not yet seeded in Firestore, create it cleanly
            const msg = err instanceof Error ? err.message : String(err);
            if (msg.includes('No document to update') || msg.includes('not-found')) {
              try {
                await setDoc(ref, {
                  ...payload,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp()
                });
              } catch (createErr) {
                handleFirestoreError(createErr, OperationType.CREATE, path);
              }
            } else {
              handleFirestoreError(err, OperationType.UPDATE, path);
            }
          })
        );
        if (collectionName === MASTER_COLLECTIONS.USERS) {
          const oldEmail = normalizeEmailKey((prevItem as unknown as User).email);
          const u = nextItem as unknown as User;
          const newEmail = normalizeEmailKey(u.email);
          const ownerUid = String(payload.ownerUid || '');
          if (oldEmail && oldEmail !== newEmail) {
            const oldStillUsed = nextItems.some(
              (n) => normalizeEmailKey((n as unknown as User).email) === oldEmail
            );
            if (!oldStillUsed) {
              tasks.push(removeUserEmailIndex(oldEmail));
            }
          }
          if (ownerUid) {
            tasks.push(upsertUserEmailIndex(u, ownerUid));
          }
        }
      }
    }
  });

  if (tasks.length > 0) {
    await Promise.all(tasks);
  }
}

const mapDocToJadwal = (id: string, d: Record<string, unknown>): JadwalUji => ({
  id: String(d.id || id),
  kodeJadwal: String(d.kodeJadwal || ''),
  namaKegiatan: String(d.namaKegiatan || ''),
  namaSkema: String(d.namaSkema || ''),
  lsp: typeof d.lsp === 'string' ? d.lsp : undefined,
  tuk: String(d.tuk || ''),
  tanggalUji: String(d.tanggalUji || ''),
  waktuMulai: typeof d.waktuMulai === 'string' && d.waktuMulai ? d.waktuMulai : undefined,
  waktuSelesai: typeof d.waktuSelesai === 'string' && d.waktuSelesai ? d.waktuSelesai : undefined,
  sesiKe: typeof d.sesiKe === 'number' ? d.sesiKe : undefined,
  durasiMenit: typeof d.durasiMenit === 'number' ? d.durasiMenit : undefined,
  kuota: Number(d.kuota || 20),
  terdaftar: Number(d.terdaftar || 0),
  asesorName: String(d.asesorName || ''),
  asesorKodeSkema:
    typeof d.asesorKodeSkema === 'string' && d.asesorKodeSkema ? d.asesorKodeSkema : undefined,
  asesorSkema:
    typeof d.asesorSkema === 'string' && d.asesorSkema ? d.asesorSkema : undefined,
  status:
    d.status === 'Berlangsung' || d.status === 'Selesai' || d.status === 'Buka'
      ? d.status
      : 'Mendatang',
  autoGenerated: Boolean(d.autoGenerated),
  asesiList: Array.isArray(d.asesiList)
    ? (d.asesiList as JadwalUji['asesiList'])
    : undefined
});

export const subscribeCatalogCollection = <T>(
  collectionName: string,
  uid: string,
  userEmail: string | null | undefined,
  mapper: (id: string, data: Record<string, unknown>) => T,
  onData: (items: T[]) => void,
  onError?: (err: Error) => void,
  publicStatusValue = 'Aktif'
): (() => void) => {
  const isBootstrappedAdmin = userEmail === BOOTSTRAPPED_ADMIN_EMAIL;
  const colRef = collection(db, collectionName);

  if (isBootstrappedAdmin) {
    return onSnapshot(
      query(colRef),
      (snap) => {
        onData(snap.docs.map((s) => mapper(s.id, s.data() as Record<string, unknown>)));
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, collectionName);
        } catch (e) {
          if (onError && e instanceof Error) onError(e);
        }
      }
    );
  }

  const buckets: Record<string, Record<string, T>> = { public: {}, owner: {} };
  const emit = () => {
    const merged: Record<string, T> = { ...buckets.public, ...buckets.owner };
    onData(Object.values(merged));
  };

  const handleErr = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, collectionName);
    } catch (e) {
      if (onError && e instanceof Error) onError(e);
    }
  };

  const qPublic =
    collectionName === MASTER_COLLECTIONS.JADWAL
      ? query(colRef, where('status', 'in', ['Mendatang', 'Berlangsung', 'Selesai', 'Buka']))
      : query(colRef, where('status', '==', publicStatusValue));

  const unsub1 = onSnapshot(
    qPublic,
    (snap) => {
      const next: Record<string, T> = {};
      snap.docs.forEach((s) => {
        next[s.id] = mapper(s.id, s.data() as Record<string, unknown>);
      });
      buckets.public = next;
      emit();
    },
    handleErr
  );

  const unsub2 = onSnapshot(
    query(colRef, where('ownerUid', '==', uid)),
    (snap) => {
      const next: Record<string, T> = {};
      snap.docs.forEach((s) => {
        next[s.id] = mapper(s.id, s.data() as Record<string, unknown>);
      });
      buckets.owner = next;
      emit();
    },
    handleErr
  );

  return () => {
    unsub1();
    unsub2();
  };
};

export const subscribePiiMasterCollection = <T>(
  collectionName: string,
  uid: string,
  userEmail: string | null | undefined,
  mapper: (id: string, data: Record<string, unknown>) => T,
  onData: (items: T[]) => void,
  onError?: (err: Error) => void,
  extraEmailFields: string[] = ['email']
): (() => void) => {
  const isBootstrappedAdmin = userEmail === BOOTSTRAPPED_ADMIN_EMAIL;
  const colRef = collection(db, collectionName);

  if (isBootstrappedAdmin) {
    return onSnapshot(
      query(colRef),
      (snap) => {
        onData(snap.docs.map((s) => mapper(s.id, s.data() as Record<string, unknown>)));
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, collectionName);
        } catch (e) {
          if (onError && e instanceof Error) onError(e);
        }
      }
    );
  }

  const buckets: Record<string, Record<string, T>> = { owner: {} };
  extraEmailFields.forEach((f) => {
    buckets[f] = {};
  });

  const emit = () => {
    const merged: Record<string, T> = {};
    Object.values(buckets).forEach((b) => Object.assign(merged, b));
    onData(Object.values(merged));
  };

  const handleErr = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, collectionName);
    } catch (e) {
      if (onError && e instanceof Error) onError(e);
    }
  };

  const unsubs: (() => void)[] = [
    onSnapshot(
      query(colRef, where('ownerUid', '==', uid)),
      (snap) => {
        const next: Record<string, T> = {};
        snap.docs.forEach((s) => {
          next[s.id] = mapper(s.id, s.data() as Record<string, unknown>);
        });
        buckets.owner = next;
        emit();
      },
      handleErr
    )
  ];

  if (userEmail) {
    extraEmailFields.forEach((field) => {
      unsubs.push(
        onSnapshot(
          query(colRef, where(field, '==', userEmail)),
          (snap) => {
            const next: Record<string, T> = {};
            snap.docs.forEach((s) => {
              next[s.id] = mapper(s.id, s.data() as Record<string, unknown>);
            });
            buckets[field] = next;
            emit();
          },
          handleErr
        )
      );
    });
  }

  return () => unsubs.forEach((u) => u());
};

export const mapDocToPublicAsesor = (id: string, d: Record<string, unknown>): Asesor => ({
  id: String(d.id || id),
  no: typeof d.no === 'number' ? d.no : undefined,
  noReg: typeof d.nomerMet === 'string' ? d.nomerMet : '',
  nama: String(d.nama || ''),
  phone: '',
  email: '',
  nomerMet: typeof d.nomerMet === 'string' ? d.nomerMet : '',
  kategori: typeof d.kategori === 'string' ? d.kategori : '',
  kompetensiTeknisKodeSkema:
    typeof d.kompetensiTeknisKodeSkema === 'string' ? d.kompetensiTeknisKodeSkema : '',
  kompetensiTeknisSkema:
    typeof d.kompetensiTeknisSkema === 'string' ? d.kompetensiTeknisSkema : '',
  bidangKeahlian: String(d.bidangKeahlian || ''),
  tanggalSertifikatBerlaku:
    typeof d.tanggalSertifikatBerlaku === 'string' ? d.tanggalSertifikatBerlaku : '',
  tanggalSertifikatBerakhir:
    typeof d.tanggalSertifikatBerakhir === 'string' ? d.tanggalSertifikatBerakhir : '',
  jumlahAsesiDiuji: 0,
  status: d.status === 'Cuti' ? 'Cuti' : 'Aktif',
  fotoUrl: typeof d.fotoUrl === 'string' && d.fotoUrl ? d.fotoUrl : undefined
});

export const subscribePublicAsesorDirectory = (
  onData: (items: Asesor[], loadedFromServer: boolean) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const colRef = collection(db, MASTER_COLLECTIONS.PUBLIC_ASESOR_DIRECTORY);
  const q = query(
    colRef,
    where('isPublicDirectory', '==', true),
    where('status', 'in', ['Aktif', 'Cuti'])
  );

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((s) => mapDocToPublicAsesor(s.id, s.data() as Record<string, unknown>))
        .sort((a, b) => (a.no ?? 999999) - (b.no ?? 999999));
      onData(items, true);
    },
    (error) => {
      try {
        handleFirestoreError(
          error,
          OperationType.LIST,
          MASTER_COLLECTIONS.PUBLIC_ASESOR_DIRECTORY
        );
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
};

export const syncAllPublicAsesorDirectory = async (
  asesorItems: Asesor[],
  ownerUid: string
): Promise<void> => {
  if (!ownerUid) return;
  try {
    const colRef = collection(db, MASTER_COLLECTIONS.PUBLIC_ASESOR_DIRECTORY);
    const existingSnap = await getDocs(colRef);
    const existingById = new Map<string, Record<string, unknown>>();
    existingSnap.docs.forEach((d) =>
      existingById.set(d.id, d.data() as Record<string, unknown>)
    );

    const tasks: Promise<void>[] = [];
    const targetIds = new Set<string>();

    asesorItems.forEach((item) => {
      const payload = buildPublicAsesorDirectoryPayload(item, ownerUid);
      targetIds.add(payload.id);
      const cur = existingById.get(payload.id);
      const ref = doc(db, MASTER_COLLECTIONS.PUBLIC_ASESOR_DIRECTORY, payload.id);

      const changed =
        !cur ||
        cur.no !== payload.no ||
        cur.nama !== payload.nama ||
        cur.nomerMet !== payload.nomerMet ||
        cur.kategori !== payload.kategori ||
        cur.kompetensiTeknisKodeSkema !== payload.kompetensiTeknisKodeSkema ||
        cur.kompetensiTeknisSkema !== payload.kompetensiTeknisSkema ||
        cur.bidangKeahlian !== payload.bidangKeahlian ||
        cur.tanggalSertifikatBerlaku !== payload.tanggalSertifikatBerlaku ||
        cur.tanggalSertifikatBerakhir !== payload.tanggalSertifikatBerakhir ||
        cur.status !== payload.status ||
        (cur.fotoUrl || '') !== payload.fotoUrl;

      if (!cur) {
        tasks.push(
          setDoc(ref, {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          })
        );
      } else if (changed) {
        tasks.push(
          updateDoc(ref, {
            no: payload.no,
            nama: payload.nama,
            nomerMet: payload.nomerMet,
            kategori: payload.kategori,
            kompetensiTeknisKodeSkema: payload.kompetensiTeknisKodeSkema,
            kompetensiTeknisSkema: payload.kompetensiTeknisSkema,
            bidangKeahlian: payload.bidangKeahlian,
            tanggalSertifikatBerlaku: payload.tanggalSertifikatBerlaku,
            tanggalSertifikatBerakhir: payload.tanggalSertifikatBerakhir,
            status: payload.status,
            fotoUrl: payload.fotoUrl,
            isPublicDirectory: true,
            updatedAt: serverTimestamp()
          })
        );
      }
    });

    existingById.forEach((_, docId) => {
      if (!targetIds.has(docId)) {
        tasks.push(deleteDoc(doc(db, MASTER_COLLECTIONS.PUBLIC_ASESOR_DIRECTORY, docId)));
      }
    });

    if (tasks.length > 0) {
      await Promise.all(tasks);
    }
  } catch {
    // Silent fallback when caller lacks write privilege
  }
};

export const mapDocToSkema = (id: string, d: Record<string, unknown>): SkemaSertifikasi => ({
  id: String(d.id || id),
  kodeSkema: String(d.kodeSkema || ''),
  namaSkema: String(d.namaSkema || ''),
  kategori: String(d.kategori || 'Umum'),
  level: Number(d.level || 4),
  jumlahUnit: Number(d.jumlahUnit || 0),
  biaya: Number(d.biaya || 0),
  status: d.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
  deskripsi: String(d.deskripsi || ''),
  persyaratan: Array.isArray(d.persyaratan)
    ? d.persyaratan.filter((x): x is string => typeof x === 'string')
    : [],
  kelompokKerjaList: Array.isArray(d.kelompokKerjaList)
    ? (d.kelompokKerjaList as SkemaSertifikasi['kelompokKerjaList'])
    : [],
  unitKompetensiList: Array.isArray(d.unitKompetensiList)
    ? (d.unitKompetensiList as SkemaSertifikasi['unitKompetensiList'])
    : []
});

export const mapDocToMuk = (id: string, d: Record<string, unknown>): MasterMUK => ({
  id: String(d.id || id),
  skemaId: String(d.skemaId || ''),
  kodeMuk: String(d.kodeMuk || ''),
  namaMuk: String(d.namaMuk || ''),
  versi: String(d.versi || '1.0'),
  penyusun: String(d.penyusun || ''),
  status: d.status === 'Revisi' || d.status === 'Draft' ? d.status : 'Aktif',
  catatan: typeof d.catatan === 'string' ? d.catatan : '',
  updatedAt: String(d.updatedAtStr || d.updatedAt || new Date().toISOString().slice(0, 10)),
  instruments: Array.isArray(d.instruments) ? (d.instruments as MasterMUK['instruments']) : []
});

export const mapDocToTuk = (id: string, d: Record<string, unknown>): TUK => ({
  id: String(d.id || id),
  kodeTUK: String(d.kodeTUK || ''),
  namaTUK: String(d.namaTUK || ''),
  jenis:
    d.jenis === 'Sewaktu' || d.jenis === 'Tempat Kerja' ? d.jenis : 'Mandiri',
  alamat: String(d.alamat || ''),
  kapasitas: Number(d.kapasitas || 30),
  penanggungJawab: String(d.penanggungJawab || '')
});

export const mapDocToAsesor = (id: string, d: Record<string, unknown>): Asesor => ({
  id: String(d.id || id),
  no: typeof d.no === 'number' ? d.no : undefined,
  lsp: typeof d.lsp === 'string' && d.lsp ? d.lsp : undefined,
  noReg: String(d.noReg || ''),
  nama: String(d.nama || ''),
  alamatKtpProvinsi: typeof d.alamatKtpProvinsi === 'string' ? d.alamatKtpProvinsi : '',
  alamatKtpKabKota: typeof d.alamatKtpKabKota === 'string' ? d.alamatKtpKabKota : '',
  alamatKtp: typeof d.alamatKtp === 'string' ? d.alamatKtp : '',
  statusTempatTinggal: typeof d.statusTempatTinggal === 'string' ? d.statusTempatTinggal : '',
  alamatTinggalProvinsi:
    typeof d.alamatTinggalProvinsi === 'string' ? d.alamatTinggalProvinsi : '',
  alamatTinggalKabKota:
    typeof d.alamatTinggalKabKota === 'string' ? d.alamatTinggalKabKota : '',
  alamatTinggal: typeof d.alamatTinggal === 'string' ? d.alamatTinggal : '',
  phone: String(d.phone || ''),
  email: String(d.email || ''),
  nip: typeof d.nip === 'string' ? d.nip : '',
  negara: typeof d.negara === 'string' ? d.negara : '',
  pendidikan: typeof d.pendidikan === 'string' ? d.pendidikan : '',
  pekerjaan: typeof d.pekerjaan === 'string' ? d.pekerjaan : '',
  nomerMet: typeof d.nomerMet === 'string' ? d.nomerMet : '',
  nomerBlanko: typeof d.nomerBlanko === 'string' ? d.nomerBlanko : '',
  nomerSertifikat: typeof d.nomerSertifikat === 'string' ? d.nomerSertifikat : '',
  tanggalSertifikatBerlaku:
    typeof d.tanggalSertifikatBerlaku === 'string' ? d.tanggalSertifikatBerlaku : '',
  tanggalSertifikatBerakhir:
    typeof d.tanggalSertifikatBerakhir === 'string' ? d.tanggalSertifikatBerakhir : '',
  kategori: typeof d.kategori === 'string' ? d.kategori : '',
  kompetensiTeknisLsp: typeof d.kompetensiTeknisLsp === 'string' ? d.kompetensiTeknisLsp : '',
  kompetensiTeknisJenis:
    typeof d.kompetensiTeknisJenis === 'string' ? d.kompetensiTeknisJenis : '',
  kompetensiTeknisKodeSkema:
    typeof d.kompetensiTeknisKodeSkema === 'string' ? d.kompetensiTeknisKodeSkema : '',
  kompetensiTeknisSkema:
    typeof d.kompetensiTeknisSkema === 'string' ? d.kompetensiTeknisSkema : '',
  kompetensiTeknisNoBlanko:
    typeof d.kompetensiTeknisNoBlanko === 'string' ? d.kompetensiTeknisNoBlanko : '',
  kompetensiTeknisNoSertifikat:
    typeof d.kompetensiTeknisNoSertifikat === 'string' ? d.kompetensiTeknisNoSertifikat : '',
  kompetensiTeknisTanggalBerlaku:
    typeof d.kompetensiTeknisTanggalBerlaku === 'string' ? d.kompetensiTeknisTanggalBerlaku : '',
  kompetensiTeknisTanggalBerakhir:
    typeof d.kompetensiTeknisTanggalBerakhir === 'string'
      ? d.kompetensiTeknisTanggalBerakhir
      : '',
  kompetensiTeknisDokumenLampiran:
    typeof d.kompetensiTeknisDokumenLampiran === 'string'
      ? d.kompetensiTeknisDokumenLampiran
      : '',
  bidangKeahlian: String(d.bidangKeahlian || ''),
  jumlahAsesiDiuji: Number(d.jumlahAsesiDiuji || 0),
  status: d.status === 'Cuti' ? 'Cuti' : 'Aktif',
  fotoUrl: typeof d.fotoUrl === 'string' && d.fotoUrl ? d.fotoUrl : undefined
});

export const mapDocToAsesi = (id: string, d: Record<string, unknown>): Asesi => ({
  id: String(d.id || id),
  no: typeof d.no === 'number' ? d.no : undefined,
  npm: String(d.npm || ''),
  nik: typeof d.nik === 'string' && d.nik ? d.nik : undefined,
  nama: String(d.nama || ''),
  email: String(d.email || ''),
  phone: String(d.phone || ''),
  prodi: String(d.prodi || ''),
  skemaId: String(d.skemaId || 'SKM-001'),
  namaSkema: String(d.namaSkema || ''),
  lsp: typeof d.lsp === 'string' && d.lsp ? d.lsp : undefined,
  statusAPL01:
    d.statusAPL01 === 'Terverifikasi' ||
    d.statusAPL01 === 'Ditolak' ||
    d.statusAPL01 === 'Pending'
      ? d.statusAPL01
      : 'Draft',
  statusVerifikasi:
    typeof d.statusVerifikasi === 'string' && d.statusVerifikasi ? d.statusVerifikasi : undefined,
  statusAPL02:
    d.statusAPL02 === 'Mandiri Kompeten' || d.statusAPL02 === 'Terverifikasi'
      ? d.statusAPL02
      : 'Belum Asesmen',
  statusAsesmen:
    d.statusAsesmen === 'Proses Asesmen' ||
    d.statusAsesmen === 'Kompeten (K)' ||
    d.statusAsesmen === 'Belum Kompeten (BK)'
      ? d.statusAsesmen
      : 'Belum Diuji',
  asesorPenguji:
    typeof d.asesorPenguji === 'string' && d.asesorPenguji ? d.asesorPenguji : undefined,
  pekerjaan: typeof d.pekerjaan === 'string' && d.pekerjaan ? d.pekerjaan : undefined,
  pendidikan: typeof d.pendidikan === 'string' && d.pendidikan ? d.pendidikan : undefined,
  alamatKtp: typeof d.alamatKtp === 'string' && d.alamatKtp ? d.alamatKtp : undefined,
  alamatTinggal:
    typeof d.alamatTinggal === 'string' && d.alamatTinggal ? d.alamatTinggal : undefined,
  tanggalDaftar: String(d.tanggalDaftar || ''),
  fotoUrl: typeof d.fotoUrl === 'string' && d.fotoUrl ? d.fotoUrl : undefined
});

export const mapDocToUser = (id: string, d: Record<string, unknown>): User => ({
  id: String(d.id || id),
  name: String(d.name || ''),
  username: String(d.username || ''),
  email: String(d.email || ''),
  role:
    d.role === 'admin' ||
    d.role === 'adminTUK' ||
    d.role === 'asesor' ||
    d.role === 'pimpinan'
      ? d.role
      : 'asesi',
  password: typeof d.password === 'string' ? d.password : undefined,
  asesiId: typeof d.asesiId === 'string' && d.asesiId ? d.asesiId : undefined,
  asesorId: typeof d.asesorId === 'string' && d.asesorId ? d.asesorId : undefined,
  autoGenerated: Boolean(d.autoGenerated),
  usernameCustomized: Boolean(d.usernameCustomized),
  status: d.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
  avatar: typeof d.avatar === 'string' && d.avatar ? d.avatar : undefined,
  npmNidn: typeof d.npmNidn === 'string' && d.npmNidn ? d.npmNidn : undefined,
  prodi: typeof d.prodi === 'string' && d.prodi ? d.prodi : undefined
});

export const mapDocToSertifikat = (id: string, d: Record<string, unknown>): SertifikatData => ({
  id: String(d.id || id),
  noSertifikat: String(d.noSertifikat || ''),
  noRegistrasi: String(d.noRegistrasi || ''),
  asesiId: typeof d.asesiId === 'string' && d.asesiId ? d.asesiId : undefined,
  asesiEmail: typeof d.asesiEmail === 'string' && d.asesiEmail ? d.asesiEmail : undefined,
  namaAsesi: String(d.namaAsesi || ''),
  npm: String(d.npm || ''),
  skemaId: typeof d.skemaId === 'string' && d.skemaId ? d.skemaId : undefined,
  namaSkema: String(d.namaSkema || ''),
  tanggalTerbit: String(d.tanggalTerbit || ''),
  tanggalKadaluarsa: String(d.tanggalKadaluarsa || ''),
  qrCodeUrl: String(d.qrCodeUrl || ''),
  status:
    d.status === 'Dicabut' || d.status === 'Proses Cetak' ? d.status : 'Aktif',
  ak02DecisionId:
    typeof d.ak02DecisionId === 'string' && d.ak02DecisionId ? d.ak02DecisionId : undefined,
  ownerUid: typeof d.ownerUid === 'string' ? d.ownerUid : undefined
});

export { mapDocToJadwal };

export const saveSertifikatToFirestore = async (
  item: SertifikatData,
  ownerUid: string,
  existsInFirestore: boolean
): Promise<SertifikatData> => {
  const payload = buildSertifikatPayload(item, ownerUid);
  const path = `${MASTER_COLLECTIONS.SERTIFIKAT}/${payload.id}`;
  const ref = doc(db, MASTER_COLLECTIONS.SERTIFIKAT, payload.id);
  if (existsInFirestore) {
    try {
      const { id: _id, ownerUid: _owner, ...mutable } = payload;
      await updateDoc(ref, { ...mutable, updatedAt: serverTimestamp() });
      return { ...item, ...payload };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('No document to update') && !msg.includes('not-found')) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }
  }
  try {
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  return { ...item, ...payload };
};

export const deleteSertifikatFromFirestore = async (id: string): Promise<void> => {
  const safeId = sanitizeSafeId(id, id);
  const path = `${MASTER_COLLECTIONS.SERTIFIKAT}/${safeId}`;
  try {
    await deleteDoc(doc(db, MASTER_COLLECTIONS.SERTIFIKAT, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
};

// ---------------- APP SETTINGS (LSP PROFILE & ROLE PERMISSIONS) ----------------

export const saveLspProfileToFirestore = async (
  profile: LspProfileConfig,
  ownerUid: string
): Promise<void> => {
  const path = `${MASTER_COLLECTIONS.SETTINGS}/lsp_profile`;
  const ref = doc(db, MASTER_COLLECTIONS.SETTINGS, 'lsp_profile');
  try {
    const existing = await getDoc(ref);
    const base = {
      id: 'lsp_profile',
      settingType: 'lsp_profile',
      isPublicConfig: true,
      namaLembaga: clampStr(profile.namaLembaga, 200),
      noLisensiBnsp: clampStr(profile.noLisensiBnsp, 100),
      alamatSekretariat: clampStr(profile.alamatSekretariat, 400),
      ketuaLspNama: clampStr(profile.ketuaLspNama, 150),
      ketuaLspJabatan: clampStr(profile.ketuaLspJabatan, 150),
      ketuaLspSambutan: clampStr(profile.ketuaLspSambutan, 1200),
      ownerUid: sanitizeSafeId(ownerUid, ownerUid),
      updatedAt: serverTimestamp()
    };
    if (existing.exists()) {
      await updateDoc(ref, base);
    } else {
      await setDoc(ref, { ...base, createdAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const saveRolePermissionsToFirestore = async (
  permissions: RoleMenuPermissions,
  ownerUid: string
): Promise<void> => {
  const path = `${MASTER_COLLECTIONS.SETTINGS}/role_permissions`;
  const ref = doc(db, MASTER_COLLECTIONS.SETTINGS, 'role_permissions');
  try {
    const existing = await getDoc(ref);
    const boundedPerms = {
      admin: (permissions.admin || []).slice(0, 60),
      adminTUK: (permissions.adminTUK || []).slice(0, 60),
      asesor: (permissions.asesor || []).slice(0, 60),
      asesi: (permissions.asesi || []).slice(0, 60),
      pimpinan: (permissions.pimpinan || []).slice(0, 60)
    };
    const base = {
      id: 'role_permissions',
      settingType: 'role_permissions',
      isPublicConfig: true,
      permissions: boundedPerms,
      ownerUid: sanitizeSafeId(ownerUid, ownerUid),
      updatedAt: serverTimestamp()
    };
    if (existing.exists()) {
      await updateDoc(ref, base);
    } else {
      await setDoc(ref, { ...base, createdAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const savePublicStatsToFirestore = async (
  stats: Omit<PublicStatsConfig, 'id'>,
  ownerUid: string
): Promise<void> => {
  const path = `${MASTER_COLLECTIONS.SETTINGS}/public_stats`;
  const ref = doc(db, MASTER_COLLECTIONS.SETTINGS, 'public_stats');
  try {
    const existing = await getDoc(ref);
    const mutable = {
      settingType: 'public_stats' as const,
      isPublicConfig: true as const,
      asesiCount: clampNum(stats.asesiCount, 0, 1000000, 0),
      asesorCount: clampNum(stats.asesorCount, 0, 1000000, 0),
      skemaCount: clampNum(stats.skemaCount, 0, 1000000, 0),
      sertifikatCount: clampNum(stats.sertifikatCount, 0, 1000000, 0),
      updatedAt: serverTimestamp()
    };
    if (existing.exists()) {
      await updateDoc(ref, mutable);
    } else {
      await setDoc(ref, {
        id: 'public_stats',
        ...mutable,
        ownerUid: sanitizeSafeId(ownerUid, ownerUid),
        createdAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const subscribePublicLandingSettings = (
  onProfile: (profile: LspProfileConfig) => void,
  onStats: (stats: PublicStatsConfig | null, loadedFromServer: boolean) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const q = query(
    collection(db, MASTER_COLLECTIONS.SETTINGS),
    where('isPublicConfig', '==', true),
    where('settingType', 'in', ['lsp_profile', 'public_stats'])
  );
  return onSnapshot(
    q,
    (snap) => {
      let statsDoc: PublicStatsConfig | null = null;
      snap.docs.forEach((d) => {
        const data = d.data();
        if (d.id === 'lsp_profile' && data.settingType === 'lsp_profile') {
          onProfile({
            id: 'lsp_profile',
            namaLembaga: String(data.namaLembaga || 'LSP P1 Universitas Indraprasta PGRI'),
            noLisensiBnsp: String(data.noLisensiBnsp || 'LISP-1829-ID'),
            alamatSekretariat:
              typeof data.alamatSekretariat === 'string' &&
              data.alamatSekretariat.trim() &&
              data.alamatSekretariat.trim() !==
                'Jl. Nangka No.58C, Tanjung Barat, Jagakarsa, Jakarta Selatan 12530'
                ? data.alamatSekretariat
                : 'Jl. Rangkapan Jaya, Kec. Pancoran Mas, Kota Depok, Jawa Barat 16435',
            ketuaLspNama:
              typeof data.ketuaLspNama === 'string' &&
              data.ketuaLspNama.trim() &&
              data.ketuaLspNama.trim() !== 'Ketua LSP P1 UNINDRA'
                ? data.ketuaLspNama
                : 'Dr. Anna Nurfarhana',
            ketuaLspJabatan:
              typeof data.ketuaLspJabatan === 'string' && data.ketuaLspJabatan.trim()
                ? data.ketuaLspJabatan
                : 'Ketua Lembaga Sertifikasi Profesi P1 Universitas Indraprasta PGRI',
            ketuaLspSambutan:
              typeof data.ketuaLspSambutan === 'string' && data.ketuaLspSambutan.trim()
                ? data.ketuaLspSambutan
                : 'LSP P1 Universitas Indraprasta PGRI berkomitmen menyelenggarakan asesmen kompetensi yang objektif, akuntabel, dan berstandar SKKNI/BNSP untuk memastikan setiap lulusan memiliki daya saing profesional di dunia usaha dan industri.'
          });
        }
        if (d.id === 'public_stats' && data.settingType === 'public_stats') {
          statsDoc = {
            id: 'public_stats',
            asesiCount: clampNum(data.asesiCount, 0, 1000000, 0),
            asesorCount: clampNum(data.asesorCount, 0, 1000000, 0),
            skemaCount: clampNum(data.skemaCount, 0, 1000000, 0),
            sertifikatCount: clampNum(data.sertifikatCount, 0, 1000000, 0)
          };
        }
      });
      onStats(statsDoc, true);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, MASTER_COLLECTIONS.SETTINGS);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
};

export const subscribePublicSkemaCatalog = (
  onData: (items: SkemaSertifikasi[], loadedFromServer: boolean) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const q = query(
    collection(db, MASTER_COLLECTIONS.SKEMA),
    where('status', '==', 'Aktif')
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapDocToSkema(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => (a.kodeSkema || a.id).localeCompare(b.kodeSkema || b.id));
      onData(items, true);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, MASTER_COLLECTIONS.SKEMA);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
};

export const subscribeAppSettings = (
  onProfile: (profile: LspProfileConfig) => void,
  onPermissions: (perms: RoleMenuPermissions) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const q = query(
    collection(db, MASTER_COLLECTIONS.SETTINGS),
    where('isPublicConfig', '==', true)
  );
  return onSnapshot(
    q,
    (snap) => {
      snap.docs.forEach((d) => {
        const data = d.data();
        if (d.id === 'lsp_profile' && data.settingType === 'lsp_profile') {
          onProfile({
            id: 'lsp_profile',
            namaLembaga: String(data.namaLembaga || 'LSP P1 Universitas Indraprasta PGRI'),
            noLisensiBnsp: String(data.noLisensiBnsp || 'LISP-1829-ID'),
            alamatSekretariat:
              typeof data.alamatSekretariat === 'string' &&
              data.alamatSekretariat.trim() &&
              data.alamatSekretariat.trim() !==
                'Jl. Nangka No.58C, Tanjung Barat, Jagakarsa, Jakarta Selatan 12530'
                ? data.alamatSekretariat
                : 'Jl. Rangkapan Jaya, Kec. Pancoran Mas, Kota Depok, Jawa Barat 16435',
            ketuaLspNama:
              typeof data.ketuaLspNama === 'string' &&
              data.ketuaLspNama.trim() &&
              data.ketuaLspNama.trim() !== 'Ketua LSP P1 UNINDRA'
                ? data.ketuaLspNama
                : 'Dr. Anna Nurfarhana',
            ketuaLspJabatan:
              typeof data.ketuaLspJabatan === 'string' && data.ketuaLspJabatan.trim()
                ? data.ketuaLspJabatan
                : 'Ketua Lembaga Sertifikasi Profesi P1 Universitas Indraprasta PGRI',
            ketuaLspSambutan:
              typeof data.ketuaLspSambutan === 'string' && data.ketuaLspSambutan.trim()
                ? data.ketuaLspSambutan
                : 'LSP P1 Universitas Indraprasta PGRI berkomitmen menyelenggarakan asesmen kompetensi yang objektif, akuntabel, dan berstandar SKKNI/BNSP untuk memastikan setiap lulusan memiliki daya saing profesional di dunia usaha dan industri.'
          });
        }
        if (d.id === 'role_permissions' && data.permissions) {
          onPermissions(data.permissions as RoleMenuPermissions);
        }
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, MASTER_COLLECTIONS.SETTINGS);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
};

// ---------------- ONE-TIME ADMIN BOOTSTRAP SEED ----------------

export const ensureInitialMasterSeed = async (params: {
  authUid: string;
  authEmail: string | null | undefined;
  skemaList: SkemaSertifikasi[];
  masterMukList: MasterMUK[];
  tukList: TUK[];
  asesorList: Asesor[];
  asesiList: Asesi[];
  userList: User[];
  jadwalList: JadwalUji[];
  sertifikatList: SertifikatData[];
  rolePermissions: RoleMenuPermissions;
  lspProfile: LspProfileConfig;
}): Promise<boolean> => {
  if (params.authEmail !== BOOTSTRAPPED_ADMIN_EMAIL) return false;

  const seedMetaRef = doc(db, MASTER_COLLECTIONS.SETTINGS, 'lsp_seed_meta');
  try {
    const snap = await getDoc(seedMetaRef);
    if (snap.exists()) {
      const skmBiayaMigrationRef = doc(
        db,
        MASTER_COLLECTIONS.SETTINGS,
        'skm001_biaya_550_migrated'
      );
      const migSnap = await getDoc(skmBiayaMigrationRef);
      if (!migSnap.exists()) {
        const skmRef = doc(db, MASTER_COLLECTIONS.SKEMA, 'SKM-001');
        const skmSnap = await getDoc(skmRef);
        if (skmSnap.exists() && Number(skmSnap.data()?.biaya) === 450000) {
          await updateDoc(skmRef, {
            biaya: 550000,
            updatedAt: serverTimestamp()
          });
        }
        await setDoc(skmBiayaMigrationRef, {
          id: 'skm001_biaya_550_migrated',
          settingType: 'seed_meta',
          isPublicConfig: false,
          seededBy: params.authUid,
          ownerUid: sanitizeSafeId(params.authUid, params.authUid),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }

      const asr003MigrationRef = doc(
        db,
        MASTER_COLLECTIONS.SETTINGS,
        'asr003_ahmad_nasobandi_migrated'
      );
      const asrMigSnap = await getDoc(asr003MigrationRef);
      if (!asrMigSnap.exists()) {
        const oldName = 'Budi Santoso, S.Sn., M.Ds.';
        const newName = 'Ahmad Nasobandi, S.Kom., M.Pd.';
        const asrRef = doc(db, MASTER_COLLECTIONS.ASESOR, 'ASR-003');
        const asrSnap = await getDoc(asrRef);
        if (asrSnap.exists() && asrSnap.data()?.nama === oldName) {
          const migTasks: Promise<unknown>[] = [
            updateDoc(asrRef, { nama: newName, updatedAt: serverTimestamp() })
          ];
          const pubRef = doc(db, MASTER_COLLECTIONS.PUBLIC_ASESOR_DIRECTORY, 'ASR-003');
          const pubSnap = await getDoc(pubRef);
          if (pubSnap.exists() && pubSnap.data()?.nama === oldName) {
            migTasks.push(
              updateDoc(pubRef, { nama: newName, updatedAt: serverTimestamp() })
            );
          }
          const usrRef = doc(db, MASTER_COLLECTIONS.USERS, 'USR-ASR-003');
          const usrSnap = await getDoc(usrRef);
          if (usrSnap.exists() && usrSnap.data()?.name === oldName) {
            migTasks.push(
              updateDoc(usrRef, { name: newName, updatedAt: serverTimestamp() })
            );
          }
          const asesiRef = doc(db, MASTER_COLLECTIONS.ASESI, 'ASI-2026-002');
          const asesiSnap = await getDoc(asesiRef);
          if (asesiSnap.exists() && asesiSnap.data()?.asesorPenguji === oldName) {
            migTasks.push(
              updateDoc(asesiRef, { asesorPenguji: newName, updatedAt: serverTimestamp() })
            );
          }
          const jdwRef = doc(db, MASTER_COLLECTIONS.JADWAL, 'JDW-2026-10');
          const jdwSnap = await getDoc(jdwRef);
          if (jdwSnap.exists() && jdwSnap.data()?.asesorName === oldName) {
            migTasks.push(
              updateDoc(jdwRef, { asesorName: newName, updatedAt: serverTimestamp() })
            );
          }
          await Promise.all(migTasks);
        }
        await setDoc(asr003MigrationRef, {
          id: 'asr003_ahmad_nasobandi_migrated',
          settingType: 'seed_meta',
          isPublicConfig: false,
          seededBy: params.authUid,
          ownerUid: sanitizeSafeId(params.authUid, params.authUid),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }
      return false;
    }

    const { authUid } = params;
    const hasOwnerInList = params.userList.some(
      (u) => normalizeEmailKey(u.email) === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
    );
    const seededUsers: User[] = hasOwnerInList
      ? params.userList
      : [
          {
            id: sanitizeSafeId(authUid, 'USR-ADM-OWNER'),
            name: 'Administrator Utama LSP UNINDRA',
            username: BOOTSTRAPPED_ADMIN_EMAIL.split('@')[0],
            email: BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase(),
            role: 'admin',
            password: '',
            npmNidn: 'ADMIN-LSP-001',
            autoGenerated: false,
            usernameCustomized: false,
            status: 'Aktif'
          },
          ...params.userList
        ];

    await Promise.all([
      syncCollectionDiff({
        collectionName: MASTER_COLLECTIONS.SKEMA,
        prevItems: [],
        nextItems: params.skemaList,
        buildPayload: (item) => buildSkemaPayload(item, authUid)
      }),
      syncCollectionDiff({
        collectionName: MASTER_COLLECTIONS.MUK,
        prevItems: [],
        nextItems: params.masterMukList,
        buildPayload: (item) => buildMukPayload(item, authUid)
      }),
      syncCollectionDiff({
        collectionName: MASTER_COLLECTIONS.TUK,
        prevItems: [],
        nextItems: params.tukList,
        buildPayload: (item) => buildTukPayload(item, authUid)
      }),
      syncCollectionDiff({
        collectionName: MASTER_COLLECTIONS.ASESOR,
        prevItems: [],
        nextItems: params.asesorList,
        buildPayload: (item) => buildAsesorPayload(item, authUid)
      }),
      syncCollectionDiff({
        collectionName: MASTER_COLLECTIONS.PUBLIC_ASESOR_DIRECTORY,
        prevItems: [],
        nextItems: params.asesorList,
        buildPayload: (item) => buildPublicAsesorDirectoryPayload(item, authUid)
      }),
      syncCollectionDiff({
        collectionName: MASTER_COLLECTIONS.ASESI,
        prevItems: [],
        nextItems: params.asesiList,
        buildPayload: (item) => {
          const matchedAsesor = params.asesorList.find(
            (asr) => asr.nama === item.asesorPenguji
          );
          return buildAsesiPayload(item, authUid, matchedAsesor?.email || '');
        }
      }),
      syncCollectionDiff({
        collectionName: MASTER_COLLECTIONS.USERS,
        prevItems: [],
        nextItems: seededUsers,
        buildPayload: (item) => buildUserPayload(item, authUid)
      }),
      syncCollectionDiff({
        collectionName: MASTER_COLLECTIONS.JADWAL,
        prevItems: [],
        nextItems: params.jadwalList,
        buildPayload: (item) => {
          const matchedAsesor = params.asesorList.find(
            (asr) => asr.nama === item.asesorName
          );
          return buildJadwalPayload(item, authUid, matchedAsesor?.email || '');
        }
      }),
      syncCollectionDiff({
        collectionName: MASTER_COLLECTIONS.SERTIFIKAT,
        prevItems: [],
        nextItems: params.sertifikatList,
        buildPayload: (item) => buildSertifikatPayload(item, authUid)
      }),
      saveLspProfileToFirestore(params.lspProfile, authUid),
      saveRolePermissionsToFirestore(params.rolePermissions, authUid),
      savePublicStatsToFirestore(
        {
          asesiCount: params.asesiList.length,
          asesorCount: params.asesorList.length,
          skemaCount: params.skemaList.filter((s) => s.status === 'Aktif').length,
          sertifikatCount: params.sertifikatList.filter((s) => s.status !== 'Dicabut').length
        },
        authUid
      ),
      setDoc(seedMetaRef, {
        id: 'lsp_seed_meta',
        settingType: 'seed_meta',
        isPublicConfig: false,
        seededBy: authUid,
        ownerUid: sanitizeSafeId(authUid, authUid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      })
    ]);

    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${MASTER_COLLECTIONS.SETTINGS}/lsp_seed_meta`);
  }
};

// ---------------- PENDING SELF-REGISTRATION & REGISTERED USER VERIFICATION ----------------

const PENDING_REG_STORAGE_KEY = 'lsp_unindra_pending_self_reg_v1';
const REGISTER_INTENT_SESSION_KEY = 'lsp_unindra_google_register_intent_v1';

export const savePendingSelfRegistration = (email: string, name: string): void => {
  const cleanEmail = normalizeEmailKey(email);
  if (!cleanEmail) return;
  try {
    const raw = localStorage.getItem(PENDING_REG_STORAGE_KEY);
    const map: Record<string, { email: string; name: string; createdAt: number }> = raw
      ? JSON.parse(raw)
      : {};
    map[cleanEmail] = {
      email: cleanEmail,
      name: name.trim(),
      createdAt: Date.now()
    };
    localStorage.setItem(PENDING_REG_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
};

export const getPendingSelfRegistration = (
  email: string | null | undefined
): { email: string; name: string } | null => {
  const cleanEmail = normalizeEmailKey(email);
  if (!cleanEmail) return null;
  try {
    const raw = localStorage.getItem(PENDING_REG_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<
      string,
      { email: string; name: string; createdAt: number }
    >;
    const entry = map[cleanEmail];
    if (!entry) return null;
    // Expire pending registrations older than 24 hours
    if (Date.now() - Number(entry.createdAt || 0) > 24 * 60 * 60 * 1000) {
      delete map[cleanEmail];
      localStorage.setItem(PENDING_REG_STORAGE_KEY, JSON.stringify(map));
      return null;
    }
    return { email: entry.email, name: entry.name };
  } catch {
    return null;
  }
};

export const clearPendingSelfRegistration = (email: string | null | undefined): void => {
  const cleanEmail = normalizeEmailKey(email);
  if (!cleanEmail) return;
  try {
    const raw = localStorage.getItem(PENDING_REG_STORAGE_KEY);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, unknown>;
    delete map[cleanEmail];
    localStorage.setItem(PENDING_REG_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
};

export const setAuthRegisterIntent = (active: boolean): void => {
  try {
    if (active) {
      sessionStorage.setItem(REGISTER_INTENT_SESSION_KEY, String(Date.now()));
    } else {
      sessionStorage.removeItem(REGISTER_INTENT_SESSION_KEY);
    }
  } catch {
    // ignore sessionStorage errors
  }
};

export const hasAuthRegisterIntent = (): boolean => {
  try {
    const raw = sessionStorage.getItem(REGISTER_INTENT_SESSION_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts) || Date.now() - ts > 60 * 1000) {
      sessionStorage.removeItem(REGISTER_INTENT_SESSION_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
};

const findRegisteredUserInFirestore = async (
  rawEmail: string,
  safeUid: string
): Promise<User | null> => {
  const lowerEmail = normalizeEmailKey(rawEmail);
  const candidates = Array.from(new Set([lowerEmail, rawEmail.trim()].filter(Boolean)));

  // 1. Lookup by registered email inside master_users (authoritative directory)
  for (const emailCandidate of candidates) {
    try {
      const emailQ = query(
        collection(db, MASTER_COLLECTIONS.USERS),
        where('email', '==', emailCandidate)
      );
      const emailSnap = await getDocs(emailQ);
      if (!emailSnap.empty) {
        const firstDoc = emailSnap.docs[0];
        return mapDocToUser(firstDoc.id, firstDoc.data() as Record<string, unknown>);
      }
    } catch {
      // Continue to fallback lookups
    }
  }

  // 2. Lookup by UID doc inside master_users (must match user email if present)
  try {
    const uidSnap = await getDoc(doc(db, MASTER_COLLECTIONS.USERS, safeUid));
    if (uidSnap.exists()) {
      const mapped = mapDocToUser(uidSnap.id, uidSnap.data() as Record<string, unknown>);
      const docEmail = normalizeEmailKey(mapped.email);
      if (!docEmail || !lowerEmail || docEmail === lowerEmail) {
        return mapped;
      }
    }
  } catch {
    // Continue to index lookup
  }

  // 3. Fallback lookup via user_email_index/{email}
  if (EMAIL_INDEX_REGEX.test(lowerEmail)) {
    try {
      const idxSnap = await getDoc(doc(db, MASTER_COLLECTIONS.USER_EMAIL_INDEX, lowerEmail));
      if (idxSnap.exists()) {
        const d = idxSnap.data() as Record<string, unknown>;
        const targetUserId = typeof d.userId === 'string' ? d.userId : '';
        if (targetUserId) {
          try {
            const targetSnap = await getDoc(doc(db, MASTER_COLLECTIONS.USERS, targetUserId));
            if (targetSnap.exists()) {
              return mapDocToUser(targetSnap.id, targetSnap.data() as Record<string, unknown>);
            }
          } catch {
            // Use role/status directly from verified index doc
          }
        }
        return mapDocToUser(targetUserId || safeUid, {
          id: targetUserId || safeUid,
          name: lowerEmail.split('@')[0],
          username: lowerEmail,
          email: lowerEmail,
          role: d.role,
          status: d.status
        });
      }
    } catch {
      // Not registered or unavailable
    }
  }

  return null;
};

const enrichUserEntityLinks = (
  baseUser: User,
  firebaseUser: FirebaseUser,
  asesiList: Asesi[],
  asesorList: Asesor[]
): User => {
  const email = normalizeEmailKey(baseUser.email || firebaseUser.email);
  const matchedAsesor = asesorList.find((a) => normalizeEmailKey(a.email) === email);
  const matchedAsesi = asesiList.find((a) => normalizeEmailKey(a.email) === email);
  return {
    ...baseUser,
    email: email || baseUser.email,
    avatar: baseUser.avatar || firebaseUser.photoURL || undefined,
    asesiId: baseUser.asesiId || matchedAsesi?.id,
    asesorId: baseUser.asesorId || matchedAsesor?.id,
    npmNidn: baseUser.npmNidn || matchedAsesi?.npm || matchedAsesor?.noReg,
    prodi: baseUser.prodi || matchedAsesi?.prodi
  };
};

export type AuthVerificationResult =
  | { status: 'ok'; user: User }
  | { status: 'not_registered'; user: null }
  | { status: 'inactive'; user: User };

/**
 * Strict login verification:
 * - Only permits login when email is registered in `master_users`
 * - Rejects unregistered emails (must register first)
 * - Resolves permissions strictly based on the `role` saved in `master_users`
 */
export const verifyRegisteredUserInFirestore = async (params: {
  firebaseUser: FirebaseUser;
  asesiList?: Asesi[];
  asesorList?: Asesor[];
}): Promise<AuthVerificationResult> => {
  const { firebaseUser, asesiList = [], asesorList = [] } = params;
  const rawEmail = (firebaseUser.email || '').trim();
  const email = normalizeEmailKey(rawEmail);
  const safeUid = sanitizeSafeId(firebaseUser.uid, firebaseUser.uid);
  const isBootstrappedAdmin = email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  const existing = await findRegisteredUserInFirestore(rawEmail, safeUid);
  if (existing) {
    if (existing.status === 'Nonaktif') {
      return { status: 'inactive', user: existing };
    }
    const resolved: User = {
      ...enrichUserEntityLinks(existing, firebaseUser, asesiList, asesorList),
      role: isBootstrappedAdmin && existing.role !== 'admin' ? 'admin' : existing.role
    };
    return { status: 'ok', user: resolved };
  }

  // Bootstrapped owner email is allowed to initialize its admin record on first login
  if (isBootstrappedAdmin) {
    const adminUser: User = {
      id: safeUid,
      name: firebaseUser.displayName?.trim() || 'Administrator LSP UNINDRA',
      username: email.split('@')[0] || safeUid,
      email,
      role: 'admin',
      autoGenerated: false,
      usernameCustomized: false,
      status: 'Aktif',
      avatar: firebaseUser.photoURL || undefined,
      npmNidn: 'ADMIN-LSP-001'
    };
    const payload = buildUserPayload({ ...adminUser, password: '' }, safeUid);
    try {
      await setDoc(doc(db, MASTER_COLLECTIONS.USERS, safeUid), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      await upsertUserEmailIndex(adminUser, safeUid);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `${MASTER_COLLECTIONS.USERS}/${safeUid}`);
    }
    return { status: 'ok', user: adminUser };
  }

  // Email NOT registered in master_users -> DENY login
  return { status: 'not_registered', user: null };
};

const inFlightRegistrations = new Map<
  string,
  Promise<{ status: 'registered' | 'already_registered' | 'inactive'; user: User }>
>();

/**
 * Explicit self-registration ("Daftar Akun Baru"):
 * - If email already exists in master_users, returns it with its registered role
 * - Otherwise creates a new master_users/{uid} + user_email_index/{email} entry (role: 'asesi')
 */
export const registerAuthUserToMasterUsers = async (params: {
  firebaseUser: FirebaseUser;
  fullName?: string;
  asesiList?: Asesi[];
  asesorList?: Asesor[];
}): Promise<{ status: 'registered' | 'already_registered' | 'inactive'; user: User }> => {
  const safeUid = sanitizeSafeId(params.firebaseUser.uid, params.firebaseUser.uid);
  const existingTask = inFlightRegistrations.get(safeUid);
  if (existingTask) {
    return existingTask;
  }

  const task = (async () => {
    const { firebaseUser, fullName, asesiList = [], asesorList = [] } = params;
    const rawEmail = (firebaseUser.email || '').trim();
    const email = normalizeEmailKey(rawEmail);
    const isBootstrappedAdmin = email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

    const existing = await findRegisteredUserInFirestore(rawEmail, safeUid);
    if (existing) {
      clearPendingSelfRegistration(email);
      if (existing.status === 'Nonaktif') {
        return { status: 'inactive' as const, user: existing };
      }
      return {
        status: 'already_registered' as const,
        user: {
          ...enrichUserEntityLinks(existing, firebaseUser, asesiList, asesorList),
          role: isBootstrappedAdmin ? 'admin' : existing.role
        }
      };
    }

    const matchedAsesor = asesorList.find((a) => normalizeEmailKey(a.email) === email);
    const matchedAsesi = asesiList.find((a) => normalizeEmailKey(a.email) === email);
    const assignedRole: User['role'] = isBootstrappedAdmin ? 'admin' : 'asesi';

    const newUser: User = {
      id: safeUid,
      name:
        fullName?.trim() ||
        firebaseUser.displayName?.trim() ||
        matchedAsesi?.nama ||
        matchedAsesor?.nama ||
        (email ? email.split('@')[0] : 'Pengguna LSP'),
      username: email || safeUid,
      email,
      role: assignedRole,
      asesiId: matchedAsesi?.id,
      asesorId: matchedAsesor?.id,
      autoGenerated: false,
      usernameCustomized: false,
      status: 'Aktif',
      avatar: firebaseUser.photoURL || undefined,
      npmNidn: matchedAsesi?.npm || undefined,
      prodi: matchedAsesi?.prodi || undefined
    };

    const createPayload = buildUserPayload({ ...newUser, password: '' }, safeUid);
    try {
      await setDoc(doc(db, MASTER_COLLECTIONS.USERS, safeUid), {
        ...createPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      await upsertUserEmailIndex(newUser, safeUid);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `${MASTER_COLLECTIONS.USERS}/${safeUid}`);
    }

    clearPendingSelfRegistration(email);
    return { status: 'registered' as const, user: newUser };
  })();

  inFlightRegistrations.set(safeUid, task);
  try {
    return await task;
  } finally {
    inFlightRegistrations.delete(safeUid);
  }
};

