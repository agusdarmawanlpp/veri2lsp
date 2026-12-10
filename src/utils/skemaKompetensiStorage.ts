import * as XLSX from 'xlsx';
import {
  ElemenKompetensi,
  KUKItem,
  KelompokKerja,
  SkemaSertifikasi,
  UnitKompetensi
} from '../types';

const SKEMA_STORAGE_KEY = 'lsp_unindra_skema_list_v1';

export const normalizeSkemaHierarchy = (list: SkemaSertifikasi[]): SkemaSertifikasi[] => {
  return list.map((skema) => {
    const level = typeof skema.level === 'number' && skema.level >= 1 ? skema.level : 4;
    const rawPokja: KelompokKerja[] = Array.isArray(skema.kelompokKerjaList)
      ? skema.kelompokKerjaList
      : [];
    const pokjaMap = new Map<string, KelompokKerja>();
    rawPokja.forEach((p) => pokjaMap.set(p.id, p));

    const rawUnits = Array.isArray(skema.unitKompetensiList) ? skema.unitKompetensiList : [];
    const normalizedUnits: UnitKompetensi[] = rawUnits.map((unit) => {
      const rawElemen = Array.isArray(unit.elemenList) ? unit.elemenList : [];
      const normalizedElemen: ElemenKompetensi[] = rawElemen.map((el) => {
        const rawKuk = Array.isArray(el.kukList) ? el.kukList : [];
        const normalizedKuk: KUKItem[] = rawKuk.map((k) => ({
          ...k,
          elemenId: el.id,
          kodeElemen: el.kodeElemen,
          namaElemen: el.namaElemen,
          unitId: unit.id,
          kodeUnit: unit.kodeUnit,
          judulUnit: unit.judulUnit
        }));
        return {
          ...el,
          kukList: normalizedKuk
        };
      });

      const matchedPokja = unit.kelompokKerjaId ? pokjaMap.get(unit.kelompokKerjaId) : undefined;

      return {
        ...unit,
        kelompokKerjaId: matchedPokja ? matchedPokja.id : undefined,
        kelompokKerjaNama: matchedPokja ? matchedPokja.namaPokja : undefined,
        jumlahElemen: normalizedElemen.length,
        elemenList: normalizedElemen
      };
    });

    return {
      ...skema,
      level,
      kelompokKerjaList: rawPokja,
      jumlahUnit: normalizedUnits.length,
      unitKompetensiList: normalizedUnits
    };
  });
};

export const loadSkemaList = (fallback: SkemaSertifikasi[]): SkemaSertifikasi[] => {
  try {
    const raw = localStorage.getItem(SKEMA_STORAGE_KEY);
    if (!raw) {
      return normalizeSkemaHierarchy(fallback);
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const fallbackMap = new Map<string, SkemaSertifikasi>();
      fallback.forEach((f) => fallbackMap.set(f.id, f));

      // Backfill level & initial kelompokKerjaList if loading older cached data without level
      const hydrated = parsed.map((item: SkemaSertifikasi) => {
        const fb = fallbackMap.get(item.id);
        const level =
          typeof item.level === 'number' && item.level >= 1
            ? item.level
            : fb?.level ?? 4;
        const kelompokKerjaList = Array.isArray(item.kelompokKerjaList)
          ? item.kelompokKerjaList
          : fb?.kelompokKerjaList ?? [];
        const unitKompetensiList = (item.unitKompetensiList || []).map((u) => {
          const fbUnit = fb?.unitKompetensiList?.find((fu) => fu.id === u.id);
          return {
            ...u,
            kelompokKerjaId: u.kelompokKerjaId ?? fbUnit?.kelompokKerjaId
          };
        });
        return {
          ...item,
          level,
          kelompokKerjaList,
          unitKompetensiList
        };
      });

      return normalizeSkemaHierarchy(hydrated);
    }
    return normalizeSkemaHierarchy(fallback);
  } catch {
    return normalizeSkemaHierarchy(fallback);
  }
};

export const saveSkemaList = (list: SkemaSertifikasi[]): void => {
  try {
    localStorage.setItem(SKEMA_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
};

export interface SkemaHierarchyStats {
  totalSkema: number;
  aktifSkema: number;
  skemaLevelAbove4: number;
  totalPokja: number;
  totalUnit: number;
  totalElemen: number;
  totalKuk: number;
}

export const getSkemaHierarchyStats = (skemaList: SkemaSertifikasi[]): SkemaHierarchyStats => {
  let aktifSkema = 0;
  let skemaLevelAbove4 = 0;
  let totalPokja = 0;
  let totalUnit = 0;
  let totalElemen = 0;
  let totalKuk = 0;

  skemaList.forEach((skema) => {
    if (skema.status === 'Aktif') aktifSkema += 1;
    if ((skema.level ?? 4) > 4) skemaLevelAbove4 += 1;
    totalPokja += (skema.kelompokKerjaList || []).length;
    const units = skema.unitKompetensiList || [];
    totalUnit += units.length;
    units.forEach((u) => {
      const elems = u.elemenList || [];
      totalElemen += elems.length;
      elems.forEach((el) => {
        totalKuk += (el.kukList || []).length;
      });
    });
  });

  return {
    totalSkema: skemaList.length,
    aktifSkema,
    skemaLevelAbove4,
    totalPokja,
    totalUnit,
    totalElemen,
    totalKuk
  };
};

export const exportSkemaHierarchyExcel = (
  skemaList: SkemaSertifikasi[],
  filename = 'Master_Skema_Unit_Elemen_KUK_LSP_UNINDRA.xls'
): void => {
  const skemaRows: Record<string, string | number>[] = [];
  const pokjaRows: Record<string, string | number>[] = [];
  const unitRows: Record<string, string | number>[] = [];
  const elemenRows: Record<string, string | number>[] = [];
  const kukRows: Record<string, string | number>[] = [];

  skemaList.forEach((sk, sIdx) => {
    const level = sk.level ?? 4;
    const pokjas = sk.kelompokKerjaList || [];
    const units = sk.unitKompetensiList || [];
    const elemenCount = units.reduce((acc, u) => acc + (u.elemenList || []).length, 0);
    const kukCount = units.reduce(
      (acc, u) =>
        acc + (u.elemenList || []).reduce((eAcc, el) => eAcc + (el.kukList || []).length, 0),
      0
    );

    skemaRows.push({
      No: sIdx + 1,
      'Kode Skema': sk.kodeSkema,
      'Nama Skema Sertifikasi': sk.namaSkema,
      Kategori: sk.kategori,
      'Level KKNI': `Level ${level}`,
      'Pembagian Pokja': level > 4 ? `Aktif (${pokjas.length} Pokja)` : 'Tidak Wajib (Level <= 4)',
      'Jumlah Unit': units.length,
      'Jumlah Elemen': elemenCount,
      'Jumlah KUK': kukCount,
      'Biaya Asesmen (Rp)': sk.biaya,
      Status: sk.status
    });

    pokjas.forEach((pk) => {
      const assignedUnits = units.filter((u) => u.kelompokKerjaId === pk.id);
      pokjaRows.push({
        No: pokjaRows.length + 1,
        'Kode Skema': sk.kodeSkema,
        'Nama Skema': sk.namaSkema,
        'Level KKNI': `Level ${level}`,
        'Kode Pokja': pk.kodePokja,
        'Nama Kelompok Kerja': pk.namaPokja,
        Deskripsi: pk.deskripsi || '-',
        'Jumlah Unit': assignedUnits.length,
        'Kode Unit Terkait': assignedUnits.map((u) => u.kodeUnit).join(', ') || '-'
      });
    });

    units.forEach((u) => {
      const elems = u.elemenList || [];
      const unitKukCount = elems.reduce((acc, el) => acc + (el.kukList || []).length, 0);
      unitRows.push({
        No: unitRows.length + 1,
        'Kode Skema': sk.kodeSkema,
        'Nama Skema': sk.namaSkema,
        'Level KKNI': `Level ${level}`,
        'Kelompok Kerja': u.kelompokKerjaNama || '-',
        'Kode Unit': u.kodeUnit,
        'Judul Unit Kompetensi': u.judulUnit,
        'Standar SKKNI': u.standarSkkni,
        'Jumlah Elemen': elems.length,
        'Jumlah KUK': unitKukCount
      });

      elems.forEach((el) => {
        const kuks = el.kukList || [];
        elemenRows.push({
          No: elemenRows.length + 1,
          'Kode Skema': sk.kodeSkema,
          'Kode Unit': u.kodeUnit,
          'Judul Unit Kompetensi': u.judulUnit,
          'Kode Elemen': el.kodeElemen,
          'Nama Elemen Kompetensi': el.namaElemen,
          'Jumlah KUK': kuks.length
        });

        kuks.forEach((k) => {
          kukRows.push({
            No: kukRows.length + 1,
            'Kode Skema': sk.kodeSkema,
            'Nama Skema': sk.namaSkema,
            'Kode Unit': u.kodeUnit,
            'Judul Unit Kompetensi': u.judulUnit,
            'Kode Elemen': el.kodeElemen,
            'Nama Elemen Kompetensi': el.namaElemen,
            'Kode KUK': k.kodeKuk,
            'Kriteria Unjuk Kerja (KUK)': k.deskripsi
          });
        });
      });
    });
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      skemaRows.length > 0 ? skemaRows : [{ Info: 'Belum ada data skema' }]
    ),
    '1_Skema_Sertifikasi'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      pokjaRows.length > 0 ? pokjaRows : [{ Info: 'Belum ada data kelompok kerja' }]
    ),
    '2_Kelompok_Kerja'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      unitRows.length > 0 ? unitRows : [{ Info: 'Belum ada data unit kompetensi' }]
    ),
    '3_Unit_Kompetensi'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      elemenRows.length > 0 ? elemenRows : [{ Info: 'Belum ada data elemen kompetensi' }]
    ),
    '4_Elemen_Kompetensi'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      kukRows.length > 0 ? kukRows : [{ Info: 'Belum ada data KUK' }]
    ),
    '5_Kriteria_Unjuk_Kerja'
  );

  XLSX.writeFile(wb, filename, { bookType: 'biff8' });
};
