import React, { useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  sendEmailVerification,
  signOut,
  User as FirebaseUser
} from 'firebase/auth';
import { Header } from './components/common/Header';
import { LandingPage } from './components/landing/LandingPage';
import { LoginPage } from './components/auth/LoginPage';
import { ForceChangePasswordModal } from './components/auth/ForceChangePasswordModal';
import { DashboardLayout } from './components/dashboard/DashboardLayout';
import { DashboardOverview } from './components/dashboard/DashboardOverview';
import { MasterDataTable } from './components/dashboard/MasterDataTable';
import { APL01Form } from './components/forms/APL01Form';
import { APL01DaftarPermohonanView } from './components/forms/APL01DaftarPermohonanView';
import { APL01AsesorReviewView } from './components/forms/APL01AsesorReviewView';
import { APL02AsesmenMandiriView } from './components/forms/APL02AsesmenMandiriView';
import { FRMAPA01Form } from './components/forms/FRMAPA01Form';
import { FRMAPA02Form } from './components/forms/FRMAPA02Form';
import { FRAK01Form } from './components/forms/FRAK01Form';
import { FRIA01Form } from './components/forms/FRIA01Form';
import { FRIA02Form } from './components/forms/FRIA02Form';
import { FRIA03Form } from './components/forms/FRIA03Form';
import { FRIA05Form } from './components/forms/FRIA05Form';
import { AK03UmpanBalikForm } from './components/forms/AK03UmpanBalikForm';
import { AK02KeputusanForm } from './components/forms/AK02KeputusanForm';
import { SertifikatView } from './components/sertifikat/SertifikatView';
import { LaporanView } from './components/laporan/LaporanView';
import { UjianOnlineView } from './components/exam/UjianOnlineView';
import { AsesiMasterView } from './components/dashboard/AsesiMasterView';
import { AsesorMasterView } from './components/dashboard/AsesorMasterView';
import { MasterMukView } from './components/dashboard/MasterMukView';
import {
  KompetensiFocusLevel,
  SkemaKompetensiMasterView
} from './components/dashboard/SkemaKompetensiMasterView';
import { UserMasterView } from './components/dashboard/UserMasterView';
import { JadwalOtomatisView } from './components/jadwal/JadwalOtomatisView';
import {
  SuratTugasAsesorView,
  SuratTugasSubTab
} from './components/suratTugas/SuratTugasAsesorView';
import { RoleMenuSettingsView } from './components/settings/RoleMenuSettingsView';
import {
  GoogleDriveSheetDbView,
  ConnectedDriveDb
} from './components/database/GoogleDriveSheetDbView';
import { ManualBookView } from './components/manual/ManualBookView';
import { SweetAlert, AlertType } from './components/common/SweetAlert';
import { auth } from './firebase';
import {
  INITIAL_SKEMA,
  INITIAL_ASESI,
  INITIAL_ASESOR,
  INITIAL_TUK,
  INITIAL_JADWAL,
  INITIAL_SERTIFIKAT
} from './data/mockData';
import { ensureMasterMukForAllSkema, INITIAL_MASTER_MUK } from './data/masterMukData';
import { normalizeSkemaHierarchy } from './utils/skemaKompetensiStorage';
import { syncApl01RecordToUserDraft } from './utils/apl01Storage';
import {
  AK01Data,
  AK02DecisionData,
  APL01Data,
  APL02SubmissionData,
  Asesi,
  Asesor,
  JadwalUji,
  LspProfileConfig,
  MAPA01Data,
  MAPA02Data,
  MasterMUK,
  Role,
  RoleMenuPermissions,
  SertifikatData,
  SkemaSertifikasi,
  SuratTugasAsesor,
  TUK,
  User
} from './types';
import {
  ALL_MENU_IDS,
  DEFAULT_ROLE_PERMISSIONS,
  DEMO_USERS_BY_ROLE,
  getRoleIdFromRole,
  isMenuAllowed,
  ROLE_META
} from './utils/roleMenuConfig';
import {
  getDefaultProvisionPassword,
  INITIAL_SYSTEM_USERS,
  syncAsesiUsers,
  syncAsesorUsers,
  syncAutoUsers
} from './utils/asesiUserSync';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  MASTER_COLLECTIONS,
  buildAsesiPayload,
  buildAsesorPayload,
  buildJadwalPayload,
  buildMukPayload,
  buildPublicAsesorDirectoryPayload,
  buildSkemaPayload,
  buildTukPayload,
  buildUserPayload,
  deleteSertifikatFromFirestore,
  ensureInitialMasterSeed,
  getPendingSelfRegistration,
  mapDocToAsesi,
  mapDocToAsesor,
  mapDocToJadwal,
  mapDocToMuk,
  mapDocToSertifikat,
  mapDocToSkema,
  mapDocToTuk,
  mapDocToUser,
  registerAuthUserToMasterUsers,
  saveLspProfileToFirestore,
  saveRolePermissionsToFirestore,
  saveSertifikatToFirestore,
  subscribeAppSettings,
  subscribeCatalogCollection,
  subscribePiiMasterCollection,
  subscribePublicAsesorDirectory,
  syncAllPublicAsesorDirectory,
  syncAllUserEmailIndexes,
  syncCollectionDiff,
  verifyRegisteredUserInFirestore
} from './utils/masterFirestore';
import {
  provisionAuthBatchViaBackend,
  provisionAuthUserViaBackend,
  verifyGoogleAccountWithBackend
} from './utils/authApi';
import {
  deleteAk01FromFirestore,
  deleteApl01SubmissionFromFirestore,
  deleteApl02FromFirestore,
  deleteMapa01FromFirestore,
  deleteMapa02FromFirestore,
  saveAk01ToFirestore,
  saveApl01SubmissionToFirestore,
  saveApl02ToFirestore,
  saveMapa01ToFirestore,
  saveMapa02ToFirestore,
  subscribeAk01Agreements,
  subscribeApl01Submissions,
  subscribeApl02Submissions,
  subscribeMapa01Plans,
  subscribeMapa02Maps
} from './utils/workflowFirestore';
import { subscribeAK02Decisions } from './utils/ak02Firestore';
import {
  CbtExamAttemptRecord,
  deleteCbtAttemptFromFirestore,
  saveCbtAttemptToFirestore,
  subscribeCbtAttempts
} from './utils/cbtFirestore';
import {
  deleteSuratTugasFromFirestore,
  saveBatchSuratTugasToFirestore,
  saveSuratTugasToFirestore,
  subscribeSuratTugasAsesor
} from './utils/suratTugasFirestore';
import {
  Settings,
  ShieldCheck,
  ShieldAlert,
  FileCheck,
  MailCheck,
  RefreshCw,
  LogOut,
  Loader2
} from 'lucide-react';

const SESSION_VIEW_MODE_KEY = 'lsp_unindra_view_mode_v2';
const SESSION_ACTIVE_MENU_KEY = 'lsp_unindra_active_menu_v2';
const SESSION_PENDING_MENU_KEY = 'lsp_unindra_pending_menu_v2';

const DEFAULT_LSP_PROFILE: LspProfileConfig = {
  id: 'lsp_profile',
  namaLembaga: 'LSP P1 Universitas Indraprasta PGRI',
  noLisensiBnsp: 'LISP-1829-ID',
  alamatSekretariat: 'Jl. Rangkapan Jaya, Kec. Pancoran Mas, Kota Depok, Jawa Barat 16435',
  ketuaLspNama: 'Dr. Anna Nurfarhana',
  ketuaLspJabatan: 'Ketua Lembaga Sertifikasi Profesi P1 Universitas Indraprasta PGRI',
  ketuaLspSambutan:
    'LSP P1 Universitas Indraprasta PGRI berkomitmen menyelenggarakan asesmen kompetensi yang objektif, akuntabel, dan berstandar SKKNI/BNSP untuk memastikan setiap lulusan memiliki daya saing profesional di dunia usaha dan industri.'
};

export default function App() {
  const [viewMode, setViewMode] = useState<'landing' | 'login' | 'dashboard'>(() => {
    const saved = sessionStorage.getItem(SESSION_VIEW_MODE_KEY);
    return saved === 'login' || saved === 'dashboard' ? saved : 'landing';
  });
  const [activeDashboardMenu, setActiveDashboardMenu] = useState<string>(() => {
    return sessionStorage.getItem(SESSION_ACTIVE_MENU_KEY) || 'dashboard';
  });

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [resendingVerif, setResendingVerif] = useState<boolean>(false);

  // Master & Workflow Firestore-synced state
  const [skemaList, setSkemaList] = useState<SkemaSertifikasi[]>([]);
  const [masterMukList, setMasterMukList] = useState<MasterMUK[]>([]);
  const [tukList, setTukList] = useState<TUK[]>([]);
  const [asesiList, setAsesiList] = useState<Asesi[]>([]);
  const [asesorList, setAsesorList] = useState<Asesor[]>([]);
  const [publicAsesorList, setPublicAsesorList] = useState<Asesor[]>([]);
  const [publicAsesorLoaded, setPublicAsesorLoaded] = useState<boolean>(false);
  const [userList, setUserList] = useState<User[]>([]);
  const [jadwalList, setJadwalList] = useState<JadwalUji[]>([]);
  const [sertifikatList, setSertifikatList] = useState<SertifikatData[]>([]);
  const [apl01List, setApl01List] = useState<APL01Data[]>([]);
  const [apl02List, setApl02List] = useState<APL02SubmissionData[]>([]);
  const [ak01List, setAk01List] = useState<AK01Data[]>([]);
  const [mapa01List, setMapa01List] = useState<MAPA01Data[]>([]);
  const [mapa02List, setMapa02List] = useState<MAPA02Data[]>([]);
  const [ak02Decisions, setAk02Decisions] = useState<AK02DecisionData[]>([]);
  const [cbtAttempts, setCbtAttempts] = useState<CbtExamAttemptRecord[]>([]);
  const [suratTugasList, setSuratTugasList] = useState<SuratTugasAsesor[]>([]);
  const [preselectedJadwalForSuratTugas, setPreselectedJadwalForSuratTugas] =
    useState<JadwalUji | null>(null);

  const [autoCreateAsesiUser, setAutoCreateAsesiUser] = useState<boolean>(true);
  const [autoCreateAsesorUser, setAutoCreateAsesorUser] = useState<boolean>(true);
  const [connectedDb, setConnectedDb] = useState<ConnectedDriveDb | null>(null);
  const [rolePermissions, setRolePermissions] = useState<RoleMenuPermissions>(
    DEFAULT_ROLE_PERMISSIONS
  );
  const [lspProfile, setLspProfile] = useState<LspProfileConfig>(DEFAULT_LSP_PROFILE);
  const [savingProfile, setSavingProfile] = useState<boolean>(false);
  const [manualBookModalOpen, setManualBookModalOpen] = useState<boolean>(false);

  const [toastState, setToastState] = useState<{
    isOpen: boolean;
    type: AlertType;
    title: string;
    message: string;
  }>({ isOpen: false, type: 'info', title: '', message: '' });

  // Latest Firestore snapshot refs to resolve synchronous React SetStateActions & diff sync cleanly
  const skemaRef = useRef<SkemaSertifikasi[]>([]);
  const mukRef = useRef<MasterMUK[]>([]);
  const tukRef = useRef<TUK[]>([]);
  const asesiRef = useRef<Asesi[]>([]);
  const asesorRef = useRef<Asesor[]>([]);
  const userRef = useRef<User[]>([]);
  const jadwalRef = useRef<JadwalUji[]>([]);
  const sertifikatRef = useRef<SertifikatData[]>([]);
  const apl01Ref = useRef<APL01Data[]>([]);
  const apl02Ref = useRef<APL02SubmissionData[]>([]);
  const ak01Ref = useRef<AK01Data[]>([]);
  const mapa01Ref = useRef<MAPA01Data[]>([]);
  const mapa02Ref = useRef<MAPA02Data[]>([]);
  const rolePermissionsRef = useRef<RoleMenuPermissions>(DEFAULT_ROLE_PERMISSIONS);
  const authBatchAttemptedRef = useRef<Set<string>>(new Set());

  const showToast = (type: AlertType, title: string, message: string) => {
    setToastState({ isOpen: true, type, title, message });
  };

  useEffect(() => {
    sessionStorage.setItem(SESSION_VIEW_MODE_KEY, viewMode);
  }, [viewMode]);

  useEffect(() => {
    sessionStorage.setItem(SESSION_ACTIVE_MENU_KEY, activeDashboardMenu);
  }, [activeDashboardMenu]);

  useEffect(() => {
    rolePermissionsRef.current = rolePermissions;
  }, [rolePermissions]);

  const getFirstAllowedMenu = (role: Role, perms: RoleMenuPermissions): string => {
    if (role === 'admin') return 'dashboard';
    const allowed = perms[role] || [];
    if (allowed.includes('dashboard')) return 'dashboard';
    return allowed[0] || 'dashboard';
  };

  // ---------------- FIREBASE AUTH SESSION LISTENER ----------------
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setCurrentUser(null);
        setAuthChecking(false);
        setViewMode((prev) => (prev === 'dashboard' ? 'landing' : prev));
        return;
      }

      if (!fbUser.emailVerified) {
        setCurrentUser(null);
        setAuthChecking(false);
        return;
      }

      try {
        let profile: User | null = null;
        const isGoogleProvider = fbUser.providerData.some(
          (provider) => provider.providerId === 'google.com'
        );

        let verifyStatus: 'ok' | 'not_registered' | 'inactive' = 'not_registered';
        let verifiedProfile: User | null = null;

        try {
          const idToken = await fbUser.getIdToken();
          const backendRes = await verifyGoogleAccountWithBackend(idToken);
          if (backendRes.status === 'ok') {
            verifyStatus = 'ok';
            verifiedProfile = backendRes.user;
          } else if (backendRes.status === 'not_registered' || backendRes.status === 'inactive') {
            verifyStatus = backendRes.status;
          } else {
            const clientVerify = await verifyRegisteredUserInFirestore({
              firebaseUser: fbUser,
              asesiList: asesiRef.current,
              asesorList: asesorRef.current
            });
            verifyStatus = clientVerify.status;
            verifiedProfile = clientVerify.user;
          }
        } catch {
          const clientVerify = await verifyRegisteredUserInFirestore({
            firebaseUser: fbUser,
            asesiList: asesiRef.current,
            asesorList: asesorRef.current
          });
          verifyStatus = clientVerify.status;
          verifiedProfile = clientVerify.user;
        }

        if (verifyStatus === 'ok' && verifiedProfile) {
          profile = verifiedProfile;
        } else if (verifyStatus === 'inactive') {
          await signOut(auth);
          setCurrentUser(null);
          setViewMode((prev) => (prev === 'dashboard' ? 'login' : prev));
          showToast(
            'error',
            'Akun Nonaktif',
            'Akun Anda berstatus Nonaktif. Hubungi Administrator LSP UNINDRA.'
          );
          setAuthChecking(false);
          return;
        } else {
          // Google Sign-In must NEVER auto-create LSP accounts for unregistered emails
          const pendingReg = !isGoogleProvider
            ? getPendingSelfRegistration(fbUser.email)
            : null;
          if (pendingReg) {
            const regRes = await registerAuthUserToMasterUsers({
              firebaseUser: fbUser,
              fullName: pendingReg.name,
              asesiList: asesiRef.current,
              asesorList: asesorRef.current
            });
            if (regRes.status === 'inactive') {
              await signOut(auth);
              setCurrentUser(null);
              setViewMode((prev) => (prev === 'dashboard' ? 'login' : prev));
              showToast(
                'error',
                'Akun Nonaktif',
                'Akun Anda berstatus Nonaktif. Hubungi Administrator LSP UNINDRA.'
              );
              setAuthChecking(false);
              return;
            }
            profile = regRes.user;
          } else {
            await signOut(auth);
            setCurrentUser(null);
            setViewMode((prev) => {
              if (prev === 'dashboard') {
                showToast(
                  'error',
                  'Email Belum Terdaftar',
                  `Email ${fbUser.email || ''} belum terdaftar pada database Master User (master_users). Hubungi Administrator LSP.`
                );
                return 'login';
              }
              return prev;
            });
            setAuthChecking(false);
            return;
          }
        }

        setCurrentUser(profile);
        const pendingMenu = sessionStorage.getItem(SESSION_PENDING_MENU_KEY);
        if (pendingMenu) {
          sessionStorage.removeItem(SESSION_PENDING_MENU_KEY);
          setActiveDashboardMenu(
            isMenuAllowed(profile.role, pendingMenu, rolePermissionsRef.current)
              ? pendingMenu
              : getFirstAllowedMenu(profile.role, rolePermissionsRef.current)
          );
          setViewMode('dashboard');
        } else {
          setActiveDashboardMenu((prevMenu) =>
            isMenuAllowed(profile.role, prevMenu, rolePermissionsRef.current)
              ? prevMenu
              : getFirstAllowedMenu(profile.role, rolePermissionsRef.current)
          );
          setViewMode((prev) => (prev === 'login' ? 'dashboard' : prev));
        }
      } catch (err) {
        showToast(
          'error',
          'Gagal Sinkronisasi Akun',
          err instanceof Error ? err.message : 'Terjadi kendala membaca profil user dari Firestore.'
        );
      } finally {
        setAuthChecking(false);
      }
    });

    return () => unsubAuth();
  }, []);

  // ---------------- PUBLIC ASESOR DIRECTORY LIVE FIRESTORE SUBSCRIPTION ----------------
  useEffect(() => {
    const unsub = subscribePublicAsesorDirectory(
      (items, loaded) => {
        setPublicAsesorList(items);
        setPublicAsesorLoaded(loaded);
      },
      (err) => {
        console.error('Firestore subscription error [public_asesor_directory]:', err.message);
      }
    );
    return () => unsub();
  }, []);

  // ---------------- LIVE FIRESTORE SUBSCRIPTIONS & ADMIN BOOTSTRAP ----------------
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      skemaRef.current = [];
      mukRef.current = [];
      tukRef.current = [];
      asesorRef.current = [];
      asesiRef.current = [];
      userRef.current = [];
      jadwalRef.current = [];
      sertifikatRef.current = [];
      apl01Ref.current = [];
      apl02Ref.current = [];
      ak01Ref.current = [];
      mapa01Ref.current = [];
      mapa02Ref.current = [];

      setSkemaList([]);
      setMasterMukList([]);
      setTukList([]);
      setAsesorList([]);
      setAsesiList([]);
      setUserList([]);
      setJadwalList([]);
      setSertifikatList([]);
      setApl01List([]);
      setApl02List([]);
      setAk01List([]);
      setMapa01List([]);
      setMapa02List([]);
      setAk02Decisions([]);
      setCbtAttempts([]);
      return;
    }

    const uid = firebaseUser.uid;
    const email = firebaseUser.email;

    if (email === BOOTSTRAPPED_ADMIN_EMAIL) {
      const initialSkema = normalizeSkemaHierarchy(INITIAL_SKEMA);
      const initialMuks = ensureMasterMukForAllSkema(initialSkema, INITIAL_MASTER_MUK);
      const initialUsers = syncAutoUsers(INITIAL_ASESI, INITIAL_ASESOR, INITIAL_SYSTEM_USERS, {
        autoAsesi: true,
        autoAsesor: true
      });
      void ensureInitialMasterSeed({
        authUid: uid,
        authEmail: email,
        skemaList: initialSkema,
        masterMukList: initialMuks,
        tukList: INITIAL_TUK,
        asesorList: INITIAL_ASESOR,
        asesiList: INITIAL_ASESI,
        userList: initialUsers,
        jadwalList: INITIAL_JADWAL,
        sertifikatList: INITIAL_SERTIFIKAT,
        rolePermissions: DEFAULT_ROLE_PERMISSIONS,
        lspProfile: DEFAULT_LSP_PROFILE
      }).catch((err) => {
        showToast(
          'warning',
          'Catatan Inisialisasi Awal Database',
          err instanceof Error ? err.message : 'Gagal menulis seed awal Firestore.'
        );
      });
    }

    const onSubError = (label: string) => (err: Error) => {
      console.error(`Firestore subscription error [${label}]:`, err.message);
    };

    const unsubs: (() => void)[] = [
      subscribeCatalogCollection(
        MASTER_COLLECTIONS.SKEMA,
        uid,
        email,
        mapDocToSkema,
        (items) => {
          const normalized = normalizeSkemaHierarchy(items);
          skemaRef.current = normalized;
          setSkemaList(normalized);
        },
        onSubError(MASTER_COLLECTIONS.SKEMA)
      ),
      subscribeCatalogCollection(
        MASTER_COLLECTIONS.MUK,
        uid,
        email,
        mapDocToMuk,
        (items) => {
          mukRef.current = items;
          setMasterMukList(items);
        },
        onSubError(MASTER_COLLECTIONS.MUK)
      ),
      subscribeCatalogCollection(
        MASTER_COLLECTIONS.TUK,
        uid,
        email,
        mapDocToTuk,
        (items) => {
          tukRef.current = items;
          setTukList(items);
        },
        onSubError(MASTER_COLLECTIONS.TUK)
      ),
      subscribeCatalogCollection(
        MASTER_COLLECTIONS.JADWAL,
        uid,
        email,
        mapDocToJadwal,
        (items) => {
          jadwalRef.current = items;
          setJadwalList(items);
        },
        onSubError(MASTER_COLLECTIONS.JADWAL)
      ),
      subscribePiiMasterCollection(
        MASTER_COLLECTIONS.ASESOR,
        uid,
        email,
        mapDocToAsesor,
        (items) => {
          const sorted = [...items].sort((a, b) => (a.no ?? 999999) - (b.no ?? 999999));
          asesorRef.current = sorted;
          setAsesorList(sorted);
          if (email === BOOTSTRAPPED_ADMIN_EMAIL) {
            void syncAllPublicAsesorDirectory(sorted, uid);
          }
        },
        onSubError(MASTER_COLLECTIONS.ASESOR),
        ['email']
      ),
      subscribePiiMasterCollection(
        MASTER_COLLECTIONS.ASESI,
        uid,
        email,
        mapDocToAsesi,
        (items) => {
          asesiRef.current = items;
          setAsesiList(items);
        },
        onSubError(MASTER_COLLECTIONS.ASESI),
        ['email', 'asesorEmail']
      ),
      subscribePiiMasterCollection(
        MASTER_COLLECTIONS.USERS,
        uid,
        email,
        mapDocToUser,
        (items) => {
          userRef.current = items;
          setUserList(items);
          if (email === BOOTSTRAPPED_ADMIN_EMAIL) {
            void syncAllUserEmailIndexes(items, uid);
            const missingAuthUsers = items.filter(
              (u) =>
                !u.uid &&
                u.email &&
                u.email.includes('@') &&
                !authBatchAttemptedRef.current.has(u.id)
            );
            if (missingAuthUsers.length > 0 && auth.currentUser) {
              missingAuthUsers.forEach((u) => authBatchAttemptedRef.current.add(u.id));
              void auth.currentUser
                .getIdToken()
                .then((idToken) =>
                  provisionAuthBatchViaBackend(
                    idToken,
                    missingAuthUsers.slice(0, 60).map((u) => ({
                      userId: u.id,
                      email: u.email,
                      name: u.name,
                      password: getDefaultProvisionPassword(u.role),
                      status: u.status || (u.is_active === false ? 'Nonaktif' : 'Aktif')
                    }))
                  )
                )
                .catch(() => {});
            }
          }
        },
        onSubError(MASTER_COLLECTIONS.USERS),
        ['email']
      ),
      subscribePiiMasterCollection(
        MASTER_COLLECTIONS.SERTIFIKAT,
        uid,
        email,
        mapDocToSertifikat,
        (items) => {
          sertifikatRef.current = items;
          setSertifikatList(items);
        },
        onSubError(MASTER_COLLECTIONS.SERTIFIKAT),
        ['asesiEmail']
      ),
      subscribeAppSettings(
        (profile) => setLspProfile(profile),
        (perms) => {
          rolePermissionsRef.current = perms;
          setRolePermissions(perms);
        },
        onSubError(MASTER_COLLECTIONS.SETTINGS)
      ),
      subscribeApl01Submissions(
        uid,
        email,
        (items) => {
          apl01Ref.current = items;
          setApl01List(items);
        },
        onSubError('apl01_submissions')
      ),
      subscribeApl02Submissions(
        uid,
        email,
        (items) => {
          apl02Ref.current = items;
          setApl02List(items);
        },
        onSubError('apl02_submissions')
      ),
      subscribeAk01Agreements(
        uid,
        email,
        (items) => {
          ak01Ref.current = items;
          setAk01List(items);
        },
        onSubError('ak01_agreements')
      ),
      subscribeMapa01Plans(
        uid,
        email,
        (items) => {
          mapa01Ref.current = items;
          setMapa01List(items);
        },
        onSubError('mapa01_plans')
      ),
      subscribeMapa02Maps(
        uid,
        email,
        (items) => {
          mapa02Ref.current = items;
          setMapa02List(items);
        },
        onSubError('mapa02_maps')
      ),
      subscribeAK02Decisions(
        uid,
        email,
        (items) => setAk02Decisions(items),
        onSubError('ak02_decisions')
      ),
      subscribeCbtAttempts(
        uid,
        email,
        (items) => setCbtAttempts(items),
        onSubError('cbt_attempts')
      )
    ];

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [firebaseUser]);

  // Live Firestore subscription for Surat Tugas Asesor (role-scoped)
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      setSuratTugasList([]);
      return;
    }
    const unsub = subscribeSuratTugasAsesor(
      firebaseUser.uid,
      firebaseUser.email,
      currentUser?.role,
      (items) => setSuratTugasList(items),
      (err) => {
        console.error('Firestore subscription error [surat_tugas_asesor]:', err.message);
      }
    );
    return () => unsub();
  }, [firebaseUser, currentUser?.role]);

  // Enrich linked entity IDs (asesiId / asesorId) on currentUser when directory loads
  useEffect(() => {
    if (!currentUser?.email) return;
    const lower = currentUser.email.trim().toLowerCase();
    const matchedAsesi = asesiList.find((a) => (a.email || '').trim().toLowerCase() === lower);
    const matchedAsesor = asesorList.find((a) => (a.email || '').trim().toLowerCase() === lower);

    if (
      (matchedAsesi && !currentUser.asesiId) ||
      (matchedAsesor && !currentUser.asesorId)
    ) {
      setCurrentUser((prev) =>
        prev
          ? {
              ...prev,
              asesiId: prev.asesiId || matchedAsesi?.id,
              asesorId: prev.asesorId || matchedAsesor?.id,
              npmNidn: prev.npmNidn || matchedAsesi?.npm || matchedAsesor?.noReg,
              prodi: prev.prodi || matchedAsesi?.prodi
            }
          : prev
      );
    }
  }, [asesiList, asesorList, currentUser?.email, currentUser?.asesiId, currentUser?.asesorId]);

  const getActiveOwnerUid = (): string => {
    return auth.currentUser?.uid || currentUser?.id || '';
  };

  // ---------------- FIRESTORE-SYNCED CRUD HANDLERS ----------------

  const resolveSetStateAction = <T,>(action: React.SetStateAction<T[]>, prev: T[]): T[] =>
    typeof action === 'function' ? (action as (prevState: T[]) => T[])(prev) : action;

  const updateUserListWithSync: React.Dispatch<React.SetStateAction<User[]>> = (action) => {
    const ownerUid = getActiveOwnerUid();
    const prev = userRef.current;
    const next = resolveSetStateAction<User>(action, prev);
    userRef.current = next;
    setUserList(next);
    if (!ownerUid) return;
    void syncCollectionDiff<User>({
      collectionName: MASTER_COLLECTIONS.USERS,
      prevItems: prev,
      nextItems: next,
      buildPayload: (item) => buildUserPayload(item, ownerUid)
    }).catch((err) =>
      showToast(
        'error',
        'Gagal Menyimpan Data User',
        err instanceof Error ? err.message : 'Periksa izin akses Firestore.'
      )
    );
  };

  const updateAsesiListWithSync: React.Dispatch<React.SetStateAction<Asesi[]>> = (action) => {
    const ownerUid = getActiveOwnerUid();
    const prev = asesiRef.current;
    const next = resolveSetStateAction<Asesi>(action, prev);
    asesiRef.current = next;
    setAsesiList(next);
    if (!ownerUid) return;

    void syncCollectionDiff<Asesi>({
      collectionName: MASTER_COLLECTIONS.ASESI,
      prevItems: prev,
      nextItems: next,
      buildPayload: (item) => {
        const matchedAsesor = asesorRef.current.find(
          (asr) => asr.nama === item.asesorPenguji
        );
        return buildAsesiPayload(item, ownerUid, matchedAsesor?.email || '');
      }
    }).catch((err) =>
      showToast(
        'error',
        'Gagal Menyimpan Data Asesi',
        err instanceof Error ? err.message : 'Periksa izin akses Firestore.'
      )
    );

    if (autoCreateAsesiUser || autoCreateAsesorUser) {
      const syncedUsers = syncAutoUsers(next, asesorRef.current, userRef.current, {
        autoAsesi: autoCreateAsesiUser,
        autoAsesor: autoCreateAsesorUser
      });
      if (JSON.stringify(syncedUsers) !== JSON.stringify(userRef.current)) {
        updateUserListWithSync(syncedUsers);
      }
    }
  };

  const updateAsesorListWithSync: React.Dispatch<React.SetStateAction<Asesor[]>> = (action) => {
    const ownerUid = getActiveOwnerUid();
    const prev = asesorRef.current;
    const rawNext = resolveSetStateAction<Asesor>(action, prev);
    const next = [...rawNext].sort((a, b) => (a.no ?? 999999) - (b.no ?? 999999));
    asesorRef.current = next;
    setAsesorList(next);
    if (!ownerUid) return;

    void syncCollectionDiff<Asesor>({
      collectionName: MASTER_COLLECTIONS.ASESOR,
      prevItems: prev,
      nextItems: next,
      buildPayload: (item) => buildAsesorPayload(item, ownerUid)
    }).catch((err) =>
      showToast(
        'error',
        'Gagal Menyimpan Data Asesor',
        err instanceof Error ? err.message : 'Periksa izin akses Firestore.'
      )
    );

    void syncCollectionDiff<Asesor>({
      collectionName: MASTER_COLLECTIONS.PUBLIC_ASESOR_DIRECTORY,
      prevItems: prev,
      nextItems: next,
      buildPayload: (item) => buildPublicAsesorDirectoryPayload(item, ownerUid)
    }).catch((err) => {
      console.error('Public Asesor Directory sync warning:', err);
    });

    const prevById = new Map<string, Asesor>(prev.map((a) => [a.id, a]));
    const renamedOldNames = new Map<string, Asesor>();
    const changedAsesorNames = new Set<string>();

    next.forEach((nextAsr) => {
      const prevAsr = prevById.get(nextAsr.id);
      if (prevAsr) {
        if (prevAsr.nama !== nextAsr.nama && prevAsr.nama) {
          renamedOldNames.set(prevAsr.nama.trim().toLowerCase(), nextAsr);
        }
        if (
          prevAsr.nama !== nextAsr.nama ||
          prevAsr.email !== nextAsr.email ||
          prevAsr.noReg !== nextAsr.noReg ||
          prevAsr.nomerMet !== nextAsr.nomerMet ||
          prevAsr.kompetensiTeknisKodeSkema !== nextAsr.kompetensiTeknisKodeSkema ||
          prevAsr.kompetensiTeknisSkema !== nextAsr.kompetensiTeknisSkema
        ) {
          if (prevAsr.nama) changedAsesorNames.add(prevAsr.nama.trim().toLowerCase());
          if (nextAsr.nama) changedAsesorNames.add(nextAsr.nama.trim().toLowerCase());
        }
      } else if (nextAsr.nama) {
        changedAsesorNames.add(nextAsr.nama.trim().toLowerCase());
      }
    });

    // Propagate Asesor changes to Jadwal Uji
    if (changedAsesorNames.size > 0 || renamedOldNames.size > 0) {
      const prevJadwals = jadwalRef.current;
      let jadwalChanged = false;
      const nextJadwals = prevJadwals.map((j) => {
        const key = (j.asesorName || '').trim().toLowerCase();
        const matched =
          renamedOldNames.get(key) ||
          next.find((a) => (a.nama || '').trim().toLowerCase() === key);
        if (!matched || !changedAsesorNames.has(key)) return j;

        const nextKode =
          matched.kompetensiTeknisKodeSkema && matched.kompetensiTeknisKodeSkema !== '-'
            ? matched.kompetensiTeknisKodeSkema
            : j.asesorKodeSkema;
        const nextSkema =
          matched.kompetensiTeknisSkema && matched.kompetensiTeknisSkema !== '-'
            ? matched.kompetensiTeknisSkema
            : j.asesorSkema;

        if (
          j.asesorName !== matched.nama ||
          j.asesorKodeSkema !== nextKode ||
          j.asesorSkema !== nextSkema
        ) {
          jadwalChanged = true;
          return {
            ...j,
            asesorName: matched.nama,
            asesorKodeSkema: nextKode,
            asesorSkema: nextSkema
          };
        }
        return j;
      });

      const hasAffectedJadwals = prevJadwals.some((j) =>
        changedAsesorNames.has((j.asesorName || '').trim().toLowerCase())
      );

      if (jadwalChanged || hasAffectedJadwals) {
        jadwalRef.current = nextJadwals;
        setJadwalList(nextJadwals);
        void syncCollectionDiff<JadwalUji>({
          collectionName: MASTER_COLLECTIONS.JADWAL,
          prevItems: prevJadwals,
          nextItems: nextJadwals,
          buildPrevPayload: (item) => {
            const oldAsr = prev.find((asr) => asr.nama === item.asesorName);
            return buildJadwalPayload(item, ownerUid, oldAsr?.email || '');
          },
          buildPayload: (item) => {
            const newAsr = next.find((asr) => asr.nama === item.asesorName);
            return buildJadwalPayload(item, ownerUid, newAsr?.email || '');
          }
        }).catch((err) => {
          console.error('Jadwal asesor sync warning:', err);
        });
      }

      // Propagate Asesor changes to Data Asesi
      const prevAsesis = asesiRef.current;
      let asesiChanged = false;
      const nextAsesis = prevAsesis.map((row) => {
        const key = (row.asesorPenguji || '').trim().toLowerCase();
        if (!key) return row;
        const matched =
          renamedOldNames.get(key) ||
          next.find((a) => (a.nama || '').trim().toLowerCase() === key);
        if (!matched || !changedAsesorNames.has(key)) return row;
        if (row.asesorPenguji !== matched.nama) {
          asesiChanged = true;
          return {
            ...row,
            asesorPenguji: matched.nama
          };
        }
        return row;
      });

      const hasAffectedAsesis = prevAsesis.some((row) =>
        changedAsesorNames.has((row.asesorPenguji || '').trim().toLowerCase())
      );

      if (asesiChanged || hasAffectedAsesis) {
        asesiRef.current = nextAsesis;
        setAsesiList(nextAsesis);
        void syncCollectionDiff<Asesi>({
          collectionName: MASTER_COLLECTIONS.ASESI,
          prevItems: prevAsesis,
          nextItems: nextAsesis,
          buildPrevPayload: (item) => {
            const oldAsr = prev.find((asr) => asr.nama === item.asesorPenguji);
            return buildAsesiPayload(item, ownerUid, oldAsr?.email || '');
          },
          buildPayload: (item) => {
            const newAsr = next.find((asr) => asr.nama === item.asesorPenguji);
            return buildAsesiPayload(item, ownerUid, newAsr?.email || '');
          }
        }).catch((err) => {
          console.error('Asesi asesor sync warning:', err);
        });
      }

      // Propagate Asesor changes to assigned APL-01 submissions
      if (currentUser?.role === 'admin' || firebaseUser?.email === BOOTSTRAPPED_ADMIN_EMAIL) {
        apl01Ref.current.forEach((sub) => {
          const matched =
            next.find((a) => a.id === sub.asesorTujuanId) ||
            renamedOldNames.get((sub.asesorTujuanNama || '').trim().toLowerCase()) ||
            next.find(
              (a) =>
                (a.nama || '').trim().toLowerCase() ===
                (sub.asesorTujuanNama || '').trim().toLowerCase()
            );
          if (!matched) return;
          const nextNoReg = matched.noReg || matched.nomerMet || sub.asesorTujuanNoReg;
          const nextEmail = matched.email || '';
          if (
            sub.asesorTujuanId !== matched.id ||
            sub.asesorTujuanNama !== matched.nama ||
            sub.asesorTujuanNoReg !== nextNoReg ||
            (sub.asesorEmail || '') !== nextEmail
          ) {
            void saveApl01SubmissionToFirestore(
              {
                ...sub,
                asesorTujuanId: matched.id,
                asesorTujuanNama: matched.nama,
                asesorTujuanNoReg: nextNoReg,
                asesorEmail: nextEmail
              },
              ownerUid,
              true,
              nextEmail
            ).catch((err) => {
              console.error('APL-01 asesor sync warning:', err);
            });
          }
        });
      }
    }

    if (autoCreateAsesiUser || autoCreateAsesorUser) {
      const syncedUsers = syncAutoUsers(asesiRef.current, next, userRef.current, {
        autoAsesi: autoCreateAsesiUser,
        autoAsesor: autoCreateAsesorUser
      });
      if (JSON.stringify(syncedUsers) !== JSON.stringify(userRef.current)) {
        updateUserListWithSync(syncedUsers);
      }
    } else {
      // Even when auto-creation is off, keep already-linked Asesor user profiles synchronized
      const nextById = new Map<string, Asesor>(next.map((a) => [a.id, a]));
      const updatedUsers = userRef.current.map((u) => {
        if (!u.asesorId) return u;
        const asr = nextById.get(u.asesorId);
        if (!asr) return u;
        return {
          ...u,
          name: asr.nama || u.name,
          email: asr.email && asr.email !== '-' ? asr.email : u.email,
          prodi: asr.kompetensiTeknisSkema || asr.bidangKeahlian || u.prodi,
          avatar: asr.fotoUrl || undefined
        };
      });
      if (JSON.stringify(updatedUsers) !== JSON.stringify(userRef.current)) {
        updateUserListWithSync(updatedUsers);
      }
    }
  };

  const updateTukListWithSync = (next: TUK[]) => {
    const ownerUid = getActiveOwnerUid();
    const prev = tukRef.current;
    tukRef.current = next;
    setTukList(next);
    if (!ownerUid) return;
    void syncCollectionDiff<TUK>({
      collectionName: MASTER_COLLECTIONS.TUK,
      prevItems: prev,
      nextItems: next,
      buildPayload: (item) => buildTukPayload(item, ownerUid)
    }).catch((err) =>
      showToast(
        'error',
        'Gagal Menyimpan Data TUK',
        err instanceof Error ? err.message : 'Periksa izin akses Firestore.'
      )
    );
  };

  const updateJadwalListWithSync: React.Dispatch<React.SetStateAction<JadwalUji[]>> = (action) => {
    const ownerUid = getActiveOwnerUid();
    const prev = jadwalRef.current;
    const next = resolveSetStateAction<JadwalUji>(action, prev);
    jadwalRef.current = next;
    setJadwalList(next);
    if (!ownerUid) return;
    void syncCollectionDiff<JadwalUji>({
      collectionName: MASTER_COLLECTIONS.JADWAL,
      prevItems: prev,
      nextItems: next,
      buildPayload: (item) => {
        const matchedAsesor = asesorRef.current.find(
          (asr) => asr.nama === item.asesorName
        );
        return buildJadwalPayload(item, ownerUid, matchedAsesor?.email || '');
      }
    }).catch((err) =>
      showToast(
        'error',
        'Gagal Menyimpan Jadwal Uji',
        err instanceof Error ? err.message : 'Periksa izin akses Firestore.'
      )
    );
  };

  const updateMasterMukListWithSync = (updated: MasterMUK[]) => {
    const ownerUid = getActiveOwnerUid();
    const prev = mukRef.current;
    const synced = ensureMasterMukForAllSkema(skemaRef.current, updated);
    mukRef.current = synced;
    setMasterMukList(synced);
    if (!ownerUid) return;
    void syncCollectionDiff<MasterMUK>({
      collectionName: MASTER_COLLECTIONS.MUK,
      prevItems: prev,
      nextItems: synced,
      buildPayload: (item) => buildMukPayload(item, ownerUid)
    }).catch((err) =>
      showToast(
        'error',
        'Gagal Menyimpan Master MUK',
        err instanceof Error ? err.message : 'Periksa izin akses Firestore.'
      )
    );
  };

  const handleUpdateSkemaList: React.Dispatch<React.SetStateAction<SkemaSertifikasi[]>> = (
    action
  ) => {
    const ownerUid = getActiveOwnerUid();
    const prev = skemaRef.current;
    const rawNext = resolveSetStateAction<SkemaSertifikasi>(action, prev);
    const normalized = normalizeSkemaHierarchy(rawNext);
    skemaRef.current = normalized;
    setSkemaList(normalized);
    if (!ownerUid) return;

    void syncCollectionDiff<SkemaSertifikasi>({
      collectionName: MASTER_COLLECTIONS.SKEMA,
      prevItems: prev,
      nextItems: normalized,
      buildPayload: (item) => buildSkemaPayload(item, ownerUid)
    }).catch((err) =>
      showToast(
        'error',
        'Gagal Menyimpan Skema Sertifikasi',
        err instanceof Error ? err.message : 'Periksa izin akses Firestore.'
      )
    );

    const syncedMuk = ensureMasterMukForAllSkema(normalized, mukRef.current);
    if (JSON.stringify(syncedMuk) !== JSON.stringify(mukRef.current)) {
      updateMasterMukListWithSync(syncedMuk);
    }
  };

  const triggerBatchAuthProvision = async (targetUsers: User[]) => {
    if (!auth.currentUser) return;
    const candidates = targetUsers.filter(
      (u) => !u.uid && u.email && u.email.includes('@')
    );
    if (candidates.length === 0) return;
    try {
      const idToken = await auth.currentUser.getIdToken();
      await provisionAuthBatchViaBackend(
        idToken,
        candidates.slice(0, 60).map((u) => ({
          userId: u.id,
          email: u.email,
          name: u.name,
          password: getDefaultProvisionPassword(u.role),
          status: u.status || (u.is_active === false ? 'Nonaktif' : 'Aktif')
        }))
      );
    } catch {
      // background auth provisioning failure does not block Firestore master sync
    }
  };

  const handleProvisionAuthUser = async (payload: {
    userId: string;
    email: string;
    password?: string;
    name: string;
    status: 'Aktif' | 'Nonaktif';
    mustChangePassword?: boolean;
  }): Promise<{ uid?: string; error?: string }> => {
    if (!auth.currentUser) {
      return { error: 'Sesi Firebase Admin tidak ditemukan.' };
    }
    try {
      const idToken = await auth.currentUser.getIdToken();
      const res = await provisionAuthUserViaBackend(idToken, payload);
      if (res.ok && res.uid) {
        return { uid: res.uid };
      }
      return { error: res.message || 'Gagal menyinkronkan akun ke Firebase Authentication.' };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : 'Gagal menghubungi server provisioning Auth.'
      };
    }
  };

  const handleSyncAsesiUsers = (): number => {
    const synced = syncAsesiUsers(asesiRef.current, userRef.current);
    updateUserListWithSync(synced);
    void triggerBatchAuthProvision(synced);
    return synced.filter((u) => u.role === 'asesi').length;
  };

  const handleSyncAsesorUsers = (): number => {
    const synced = syncAsesorUsers(asesorRef.current, userRef.current);
    updateUserListWithSync(synced);
    void triggerBatchAuthProvision(synced);
    return synced.filter((u) => u.role === 'asesor').length;
  };

  const handleSaveRolePermissions = async (updated: RoleMenuPermissions) => {
    const ownerUid = getActiveOwnerUid();
    rolePermissionsRef.current = updated;
    setRolePermissions(updated);
    if (!ownerUid) return;
    try {
      await saveRolePermissionsToFirestore(updated, ownerUid);
      showToast(
        'success',
        'Hak Akses Role Disimpan',
        'Konfigurasi menu per role telah diperbarui di Firebase Firestore.'
      );
    } catch (err) {
      showToast(
        'error',
        'Gagal Menyimpan Hak Akses Role',
        err instanceof Error ? err.message : 'Hanya Administrator yang dapat mengubah izin role.'
      );
    }
  };

  const handleSaveLspProfile = async () => {
    const ownerUid = getActiveOwnerUid();
    if (!ownerUid) return;
    setSavingProfile(true);
    try {
      await saveLspProfileToFirestore(lspProfile, ownerUid);
      showToast(
        'success',
        'Profil Lembaga Disimpan',
        'Pengaturan Profil LSP UNINDRA berhasil disimpan ke Firebase Firestore.'
      );
    } catch (err) {
      showToast(
        'error',
        'Gagal Menyimpan Profil LSP',
        err instanceof Error ? err.message : 'Periksa hak akses admin Anda.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSwitchDemoRole = (role: Role) => {
    if (firebaseUser?.email !== BOOTSTRAPPED_ADMIN_EMAIL) return;
    const baseUser = DEMO_USERS_BY_ROLE[role];
    setCurrentUser({
      ...baseUser,
      email: firebaseUser.email || baseUser.email,
      avatar: firebaseUser.photoURL || baseUser.avatar
    });
    if (!isMenuAllowed(role, activeDashboardMenu, rolePermissions)) {
      setActiveDashboardMenu(getFirstAllowedMenu(role, rolePermissions));
    }
  };

  const handleAddAutoSchedules = (newSchedules: JadwalUji[], replaceAuto = false) => {
    updateJadwalListWithSync((prev) => {
      const base = replaceAuto ? prev.filter((j) => !j.autoGenerated) : prev;
      return [...newSchedules, ...base];
    });
  };

  const handleSaveApl01Submission = async (updated: APL01Data) => {
    const ownerUid = getActiveOwnerUid();
    if (!ownerUid) return;

    const matchedAsesor = asesorRef.current.find(
      (a) => a.id === updated.asesorTujuanId || a.nama === updated.asesorTujuanNama
    );
    const exists = apl01Ref.current.some((item) => item.id === updated.id);
    const enriched: APL01Data = {
      ...updated,
      asesorEmail: updated.asesorEmail || matchedAsesor?.email || ''
    };

    try {
      await saveApl01SubmissionToFirestore(
        enriched,
        ownerUid,
        exists,
        matchedAsesor?.email || ''
      );
      syncApl01RecordToUserDraft(enriched);

      if (enriched.asesiId) {
        const mappedStatus: Asesi['statusAPL01'] =
          enriched.statusVerifikasi === 'Diterima'
            ? 'Terverifikasi'
            : enriched.statusVerifikasi === 'Ditolak'
              ? 'Ditolak'
              : 'Pending';
        const targetRow = asesiRef.current.find((r) => r.id === enriched.asesiId);
        if (targetRow) {
          updateAsesiListWithSync((prev) =>
            prev.map((row) =>
              row.id === enriched.asesiId
                ? {
                    ...row,
                    statusAPL01: mappedStatus,
                    statusVerifikasi: mappedStatus,
                    asesorPenguji:
                      enriched.diteruskanKeAsesor && enriched.asesorTujuanNama
                        ? enriched.asesorTujuanNama
                        : row.asesorPenguji
                  }
                : row
            )
          );
        }
      }
    } catch (err) {
      showToast(
        'error',
        'Gagal Menyimpan FR.APL.01',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan ke Firestore.'
      );
    }
  };

  const handleDeleteApl01Submission = async (id: string) => {
    try {
      await deleteApl01SubmissionFromFirestore(id);
      showToast(
        'success',
        'Permohonan APL-01 Dihapus',
        'Data permohonan telah dihapus secara permanen dari Firestore.'
      );
    } catch (err) {
      showToast(
        'error',
        'Gagal Menghapus APL-01',
        err instanceof Error ? err.message : 'Hanya pemilik atau Admin yang dapat menghapus.'
      );
    }
  };

  const handleSaveApl02 = async (item: APL02SubmissionData) => {
    const ownerUid = getActiveOwnerUid();
    if (!ownerUid) return;
    const exists = apl02Ref.current.some((r) => r.id === item.id);
    await saveApl02ToFirestore(item, ownerUid, exists);
  };

  const handleDeleteApl02 = async (id: string) => {
    await deleteApl02FromFirestore(id);
  };

  const handleSaveAk01 = async (item: AK01Data) => {
    const ownerUid = getActiveOwnerUid();
    if (!ownerUid) return;
    const exists = ak01Ref.current.some((r) => r.id === item.id);
    await saveAk01ToFirestore(item, ownerUid, exists);
  };

  const handleDeleteAk01 = async (id: string) => {
    await deleteAk01FromFirestore(id);
  };

  const handleSaveMapa01 = async (item: MAPA01Data) => {
    const ownerUid = getActiveOwnerUid();
    if (!ownerUid) return;
    const exists = mapa01Ref.current.some((r) => r.id === item.id);
    await saveMapa01ToFirestore(item, ownerUid, exists);
  };

  const handleDeleteMapa01 = async (id: string) => {
    await deleteMapa01FromFirestore(id);
  };

  const handleSaveMapa02 = async (item: MAPA02Data) => {
    const ownerUid = getActiveOwnerUid();
    if (!ownerUid) return;
    const exists = mapa02Ref.current.some((r) => r.id === item.id);
    await saveMapa02ToFirestore(item, ownerUid, exists);
  };

  const handleDeleteMapa02 = async (id: string) => {
    await deleteMapa02FromFirestore(id);
  };

  const handleSaveSertifikat = async (item: SertifikatData) => {
    const ownerUid = getActiveOwnerUid();
    if (!ownerUid) return;
    const exists = sertifikatRef.current.some((r) => r.id === item.id);
    await saveSertifikatToFirestore(item, ownerUid, exists);
  };

  const handleDeleteSertifikat = async (id: string) => {
    await deleteSertifikatFromFirestore(id);
  };

  const handleSaveCbtAttempt = async (record: CbtExamAttemptRecord) => {
    const ownerUid = getActiveOwnerUid();
    if (!ownerUid) return;
    await saveCbtAttemptToFirestore(record, ownerUid);
  };

  const handleDeleteCbtAttempt = async (id: string) => {
    await deleteCbtAttemptFromFirestore(id);
  };

  const handleSaveSuratTugas = async (item: SuratTugasAsesor) => {
    const ownerUid = getActiveOwnerUid();
    if (!ownerUid) return;
    await saveSuratTugasToFirestore(item, ownerUid);
  };

  const handleSaveBatchSuratTugas = async (items: SuratTugasAsesor[]) => {
    const ownerUid = getActiveOwnerUid();
    if (!ownerUid) return;
    await saveBatchSuratTugasToFirestore(items, ownerUid);
  };

  const handleDeleteSuratTugas = async (id: string) => {
    await deleteSuratTugasFromFirestore(id);
  };

  // ---------------- NAVIGATION & AUTH HANDLERS ----------------

  const handleLoginSuccess = (user: User) => {
    setCurrentUser(user);
    setViewMode('dashboard');
    const pendingMenu = sessionStorage.getItem(SESSION_PENDING_MENU_KEY);
    if (pendingMenu) {
      sessionStorage.removeItem(SESSION_PENDING_MENU_KEY);
      setActiveDashboardMenu(
        isMenuAllowed(user.role, pendingMenu, rolePermissions)
          ? pendingMenu
          : getFirstAllowedMenu(user.role, rolePermissions)
      );
    } else {
      setActiveDashboardMenu(getFirstAllowedMenu(user.role, rolePermissions));
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch {
      // ignore signOut edge error
    }
    sessionStorage.removeItem(SESSION_PENDING_MENU_KEY);
    setCurrentUser(null);
    setViewMode('landing');
  };

  const handleSelectSkemaDaftar = (_skema: SkemaSertifikasi) => {
    if (currentUser && firebaseUser?.emailVerified) {
      setViewMode('dashboard');
      setActiveDashboardMenu(
        isMenuAllowed(currentUser.role, 'pelaksanaan-apl01', rolePermissions)
          ? 'pelaksanaan-apl01'
          : getFirstAllowedMenu(currentUser.role, rolePermissions)
      );
      return;
    }
    sessionStorage.setItem(SESSION_PENDING_MENU_KEY, 'pelaksanaan-apl01');
    setViewMode('login');
  };

  // Render Master Data Configs
  const getMasterDataConfig = (menuId: string) => {
    switch (menuId) {
      case 'master-user':
        return {
          title: 'Master Data User System',
          categoryName: 'Sistem Security, Hak Akses & Akun Otomatis ASESI',
          columns: [
            { key: 'username', label: 'Username' },
            { key: 'name', label: 'Nama Lengkap' },
            { key: 'email', label: 'Alamat Email' },
            {
              key: 'role',
              label: 'Role / Peran',
              render: (v: string) => (
                <span
                  className={`font-bold uppercase px-2 py-0.5 rounded text-[11px] ${
                    v === 'asesi'
                      ? 'text-amber-800 bg-amber-50 border border-amber-200'
                      : v === 'asesor'
                        ? 'text-emerald-700 bg-emerald-50 border border-emerald-200'
                        : 'text-blue-700 bg-blue-50 border border-blue-200'
                  }`}
                >
                  {v === 'asesi' ? 'ASESI' : v}
                </span>
              )
            },
            {
              key: 'uid',
              label: 'Status Auth & Role ID',
              render: (v: string | undefined, row: User) => (
                <span
                  className={`px-2 py-0.5 rounded font-semibold text-[11px] border ${
                    v
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  R{row.role_id || getRoleIdFromRole(row.role)} · {v ? 'Firebase Auth' : 'Siap Aktivasi'}
                </span>
              )
            },
            {
              key: 'autoGenerated',
              label: 'Sumber Akun',
              render: (v: boolean, row: User) =>
                v ? (
                  <span className="text-[11px] font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                    {row.asesorId ? 'Otomatis (Menu Asesor)' : 'Otomatis (Menu Asesi)'}
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-gray-600 bg-gray-100 px-2 py-0.5 rounded">
                    Sistem / Manual
                  </span>
                )
            }
          ],
          data: userList
        };

      case 'master-asesi':
        return {
          title: 'Master Data Asesi (Peserta)',
          categoryName: 'Data Mahasiswa & Calon Sertifikasi',
          columns: [
            { key: 'npm', label: 'NPM' },
            { key: 'nama', label: 'Nama Asesi' },
            { key: 'prodi', label: 'Program Studi' },
            { key: 'namaSkema', label: 'Skema Pilihan' },
            {
              key: 'statusAPL01',
              label: 'Status APL-01',
              render: (v: string) => (
                <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                  {v}
                </span>
              )
            }
          ],
          data: asesiList
        };

      case 'master-asesor':
        return {
          title: 'Master Data Asesor Kompetensi',
          categoryName: 'Penguji Terlisensi MET BNSP',
          columns: [
            { key: 'noReg', label: 'No. Registrasi MET' },
            { key: 'nama', label: 'Nama Asesor' },
            { key: 'bidangKeahlian', label: 'Bidang Keahlian' },
            { key: 'jumlahAsesiDiuji', label: 'Total Diuji' },
            {
              key: 'status',
              label: 'Status',
              render: (v: string) => (
                <span className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">{v}</span>
              )
            }
          ],
          data: asesorList
        };

      case 'master-tuk':
        return {
          title: 'Master Tempat Uji Kompetensi (TUK)',
          categoryName: 'Fasilitas Laboratorium Assessment',
          columns: [
            { key: 'kodeTUK', label: 'Kode TUK' },
            { key: 'namaTUK', label: 'Nama Tempat Uji' },
            { key: 'jenis', label: 'Jenis TUK' },
            { key: 'kapasitas', label: 'Kapasitas (Orang)' },
            { key: 'penanggungJawab', label: 'Penanggung Jawab' }
          ],
          data: tukList
        };

      default:
        return {
          title: `Master ${menuId.replace('master-', '').toUpperCase()}`,
          categoryName: 'Data Referensi Master LSP',
          columns: [
            { key: 'kode', label: 'Kode Referensi' },
            { key: 'nama', label: 'Deskripsi Master' },
            { key: 'status', label: 'Status Data' }
          ],
          data: []
        };
    }
  };

  // Render Dashboard Content based on active submenu
  const renderDashboardContent = () => {
    if (
      currentUser &&
      !isMenuAllowed(currentUser.role, activeDashboardMenu, rolePermissions)
    ) {
      const fallbackMenu = getFirstAllowedMenu(currentUser.role, rolePermissions);
      return (
        <div className="bg-white p-8 rounded-2xl border border-rose-200 shadow-sm max-w-xl mx-auto text-center space-y-4 mt-8">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600 bg-rose-50 px-2.5 py-0.5 rounded-full border border-rose-200">
              Akses Dibatasi Role
            </span>
            <h2 className="text-lg font-extrabold text-gray-900 pt-1">
              Menu Tidak Tersedia untuk Role {ROLE_META[currentUser.role]?.shortLabel}
            </h2>
            <p className="text-xs text-gray-500">
              Menu <code className="bg-gray-100 px-1.5 py-0.5 rounded">{activeDashboardMenu}</code> saat ini dibatasi pada pengaturan hak akses role. Hubungi Administrator jika membutuhkan akses.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              onClick={() => setActiveDashboardMenu(fallbackMenu)}
              className="px-5 py-2.5 bg-[#0D6EFD] hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-md"
            >
              Kembali ke Menu Utama
            </button>
          </div>
        </div>
      );
    }

    if (activeDashboardMenu === 'dashboard') {
      return (
        <DashboardOverview
          onNavigateToMenu={(menu) => setActiveDashboardMenu(menu)}
          asesiCount={asesiList.length}
          asesorCount={asesorList.length}
          jadwalCount={jadwalList.length}
          asesiList={asesiList}
          asesorList={asesorList}
          jadwalList={jadwalList}
          skemaList={skemaList}
          sertifikatList={sertifikatList}
          ak02Decisions={ak02Decisions}
          apl01List={apl01List}
        />
      );
    }

    if (activeDashboardMenu === 'ujian-online') {
      return (
        <UjianOnlineView
          currentUser={currentUser}
          cbtAttempts={cbtAttempts}
          onSaveAttempt={handleSaveCbtAttempt}
          onDeleteAttempt={handleDeleteCbtAttempt}
        />
      );
    }

    if (activeDashboardMenu === 'master-user') {
      return (
        <UserMasterView
          userList={userList}
          setUserList={updateUserListWithSync}
          asesiList={asesiList}
          asesorList={asesorList}
          autoCreateAsesiUser={autoCreateAsesiUser}
          onToggleAutoCreateAsesiUser={setAutoCreateAsesiUser}
          onSyncAsesiUsers={handleSyncAsesiUsers}
          autoCreateAsesorUser={autoCreateAsesorUser}
          onToggleAutoCreateAsesorUser={setAutoCreateAsesorUser}
          onSyncAsesorUsers={handleSyncAsesorUsers}
          onProvisionAuthUser={handleProvisionAuthUser}
          onNavigateToAsesi={() => setActiveDashboardMenu('master-asesi')}
          onNavigateToAsesor={() => setActiveDashboardMenu('master-asesor')}
        />
      );
    }

    if (
      activeDashboardMenu === 'master-asesi' ||
      activeDashboardMenu === 'pelaksanaan-pendaftaran'
    ) {
      return (
        <AsesiMasterView
          asesiList={asesiList}
          setAsesiList={updateAsesiListWithSync}
          tukList={tukList}
          userList={userList}
          autoCreateAsesiUser={autoCreateAsesiUser}
          onSyncAsesiUsers={handleSyncAsesiUsers}
          onAddAutoSchedules={handleAddAutoSchedules}
          onNavigateToJadwal={() => setActiveDashboardMenu('pelaksanaan-jadwal')}
          onNavigateToDriveDb={() => setActiveDashboardMenu('database-drive')}
          onNavigateToUsers={() => setActiveDashboardMenu('master-user')}
        />
      );
    }

    if (activeDashboardMenu === 'pelaksanaan-jadwal') {
      return (
        <JadwalOtomatisView
          asesiList={asesiList}
          setAsesiList={updateAsesiListWithSync}
          jadwalList={jadwalList}
          setJadwalList={updateJadwalListWithSync}
          tukList={tukList}
          asesorList={asesorList}
          onNavigateToAsesi={() => setActiveDashboardMenu('master-asesi')}
          onCreateSuratTugas={
            currentUser?.role === 'admin'
              ? (jadwal) => {
                  setPreselectedJadwalForSuratTugas(jadwal);
                  setActiveDashboardMenu('surat-tugas-buat');
                }
              : undefined
          }
        />
      );
    }

    if (
      activeDashboardMenu === 'surat-tugas-daftar' ||
      activeDashboardMenu === 'surat-tugas-buat' ||
      activeDashboardMenu === 'surat-tugas-riwayat'
    ) {
      if (!currentUser) return null;
      const subTabMap: Record<string, SuratTugasSubTab> = {
        'surat-tugas-daftar': 'daftar',
        'surat-tugas-buat': 'buat',
        'surat-tugas-riwayat': 'riwayat'
      };
      const reverseTabMap: Record<SuratTugasSubTab, string> = {
        daftar: 'surat-tugas-daftar',
        buat: 'surat-tugas-buat',
        riwayat: 'surat-tugas-riwayat'
      };
      return (
        <SuratTugasAsesorView
          activeSubTab={subTabMap[activeDashboardMenu] || 'daftar'}
          onChangeSubTab={(tab) => setActiveDashboardMenu(reverseTabMap[tab])}
          currentUser={currentUser}
          suratTugasList={suratTugasList}
          jadwalList={jadwalList}
          asesorList={asesorList}
          asesiList={asesiList}
          tukList={tukList}
          lspProfile={lspProfile}
          preselectedJadwal={preselectedJadwalForSuratTugas}
          onClearPreselectedJadwal={() => setPreselectedJadwalForSuratTugas(null)}
          onSaveSuratTugas={handleSaveSuratTugas}
          onSaveBatchSuratTugas={handleSaveBatchSuratTugas}
          onDeleteSuratTugas={handleDeleteSuratTugas}
        />
      );
    }

    if (activeDashboardMenu === 'master-asesor') {
      return (
        <AsesorMasterView
          asesorList={asesorList}
          setAsesorList={updateAsesorListWithSync}
          userList={userList}
          autoCreateAsesorUser={autoCreateAsesorUser}
          onSyncAsesorUsers={handleSyncAsesorUsers}
          onNavigateToUsers={() => setActiveDashboardMenu('master-user')}
        />
      );
    }

    if (
      activeDashboardMenu === 'master-skema' ||
      activeDashboardMenu === 'master-unit' ||
      activeDashboardMenu === 'master-elemen' ||
      activeDashboardMenu === 'master-kuk' ||
      activeDashboardMenu === 'master-pokja'
    ) {
      const focusMap: Record<string, KompetensiFocusLevel> = {
        'master-skema': 'skema',
        'master-unit': 'unit',
        'master-elemen': 'elemen',
        'master-kuk': 'kuk',
        'master-pokja': 'pokja'
      };
      return (
        <SkemaKompetensiMasterView
          skemaList={skemaList}
          onUpdateSkemaList={(updated) => handleUpdateSkemaList(updated)}
          focusLevel={focusMap[activeDashboardMenu] || 'skema'}
          onNavigateToMuk={() => setActiveDashboardMenu('master-muk')}
        />
      );
    }

    if (activeDashboardMenu === 'master-muk') {
      return (
        <MasterMukView
          skemaList={skemaList}
          setSkemaList={handleUpdateSkemaList}
          masterMukList={masterMukList}
          onUpdateMasterMukList={updateMasterMukListWithSync}
        />
      );
    }

    if (activeDashboardMenu.startsWith('master-')) {
      const config = getMasterDataConfig(activeDashboardMenu);
      return (
        <MasterDataTable
          key={activeDashboardMenu}
          title={config.title}
          categoryName={config.categoryName}
          columns={config.columns}
          initialData={config.data}
          onDataChange={
            activeDashboardMenu === 'master-tuk'
              ? (updated) => updateTukListWithSync(updated as TUK[])
              : undefined
          }
        />
      );
    }

    if (activeDashboardMenu === 'pelaksanaan-apl01') {
      return (
        <APL01Form
          currentUser={currentUser}
          skemaList={skemaList}
          asesiList={asesiList}
          submissions={apl01List}
          onSaveSubmission={(updated) => void handleSaveApl01Submission(updated)}
          onNavigateToApl02={() => setActiveDashboardMenu('pelaksanaan-apl02')}
        />
      );
    }

    if (activeDashboardMenu === 'pelaksanaan-apl01-daftar') {
      return (
        <APL01DaftarPermohonanView
          submissions={apl01List}
          skemaList={skemaList}
          asesorList={asesorList}
          currentUser={currentUser}
          onSaveValidation={(updated) => void handleSaveApl01Submission(updated)}
          onDeleteSubmission={(id) => void handleDeleteApl01Submission(id)}
        />
      );
    }

    if (activeDashboardMenu === 'pelaksanaan-apl01-asesor') {
      return (
        <APL01AsesorReviewView
          submissions={apl01List}
          skemaList={skemaList}
          asesorList={asesorList}
          currentUser={currentUser}
          onSaveReview={(updated) => void handleSaveApl01Submission(updated)}
        />
      );
    }

    if (activeDashboardMenu === 'pelaksanaan-apl02') {
      return (
        <APL02AsesmenMandiriView
          currentUser={currentUser}
          submissions={apl01List}
          skemaList={skemaList}
          asesiList={asesiList}
          apl02Records={apl02List}
          onSaveApl02={handleSaveApl02}
          onDeleteApl02={handleDeleteApl02}
          onNavigateToApl01={() => setActiveDashboardMenu('pelaksanaan-apl01')}
          onUpdateAsesiApl02Status={(asesiId, status) =>
            updateAsesiListWithSync((prev) =>
              prev.map((row) => (row.id === asesiId ? { ...row, statusAPL02: status } : row))
            )
          }
        />
      );
    }

    if (activeDashboardMenu === 'pelaksanaan-mapa01') {
      return (
        <FRMAPA01Form
          submissions={apl01List}
          skemaList={skemaList}
          asesiList={asesiList}
          currentUser={currentUser}
          mapa01Records={mapa01List}
          onSaveMapa01={handleSaveMapa01}
          onDeleteMapa01={handleDeleteMapa01}
        />
      );
    }

    if (activeDashboardMenu === 'pelaksanaan-mapa02') {
      return (
        <FRMAPA02Form
          currentUser={currentUser}
          submissions={apl01List}
          skemaList={skemaList}
          masterMukList={masterMukList}
          asesiList={asesiList}
          mapa02Records={mapa02List}
          onSaveMapa02={handleSaveMapa02}
          onDeleteMapa02={handleDeleteMapa02}
        />
      );
    }

    if (activeDashboardMenu === 'pelaksanaan-ak01') {
      return (
        <FRAK01Form
          currentUser={currentUser}
          submissions={apl01List}
          skemaList={skemaList}
          asesiList={asesiList}
          jadwalList={jadwalList}
          ak01Records={ak01List}
          onSaveAk01={handleSaveAk01}
          onDeleteAk01={handleDeleteAk01}
        />
      );
    }

    if (activeDashboardMenu === 'pelaksanaan-ia01') {
      return (
        <FRIA01Form
          currentUser={currentUser}
          submissions={apl01List}
          skemaList={skemaList}
          asesiList={asesiList}
          jadwalList={jadwalList}
        />
      );
    }

    if (activeDashboardMenu === 'pelaksanaan-ia02') {
      return (
        <FRIA02Form
          currentUser={currentUser}
          submissions={apl01List}
          skemaList={skemaList}
          masterMukList={masterMukList}
          asesiList={asesiList}
          jadwalList={jadwalList}
        />
      );
    }

    if (activeDashboardMenu === 'pelaksanaan-ia03') {
      return (
        <FRIA03Form
          currentUser={currentUser}
          submissions={apl01List}
          skemaList={skemaList}
          masterMukList={masterMukList}
          asesiList={asesiList}
          jadwalList={jadwalList}
        />
      );
    }

    if (activeDashboardMenu === 'pelaksanaan-ia05') {
      return (
        <FRIA05Form
          currentUser={currentUser}
          submissions={apl01List}
          skemaList={skemaList}
          masterMukList={masterMukList}
          asesiList={asesiList}
          jadwalList={jadwalList}
        />
      );
    }

    if (activeDashboardMenu === 'pelaksanaan-umpanbalik') {
      return (
        <AK03UmpanBalikForm
          currentUser={currentUser}
          submissions={apl01List}
          skemaList={skemaList}
          asesiList={asesiList}
          asesorList={asesorList}
          jadwalList={jadwalList}
        />
      );
    }

    if (activeDashboardMenu === 'pelaksanaan-keputusan') {
      return (
        <AK02KeputusanForm
          currentUser={currentUser}
          submissions={apl01List}
          apl02Records={apl02List}
          ak01Records={ak01List}
          skemaList={skemaList}
          asesiList={asesiList}
          asesorList={asesorList}
          jadwalList={jadwalList}
          onUpdateAsesiStatus={(asesiId, status) =>
            updateAsesiListWithSync((prev) =>
              prev.map((row) =>
                row.id === asesiId ? { ...row, statusAsesmen: status } : row
              )
            )
          }
        />
      );
    }

    if (activeDashboardMenu.startsWith('pelaksanaan-')) {
      return (
        <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
            <FileCheck className="w-5 h-5 text-emerald-600" />
            <h2 className="text-lg font-bold text-gray-900 capitalize">
              {activeDashboardMenu.replace('pelaksanaan-', '').replace('-', ' ').toUpperCase()}
            </h2>
          </div>
          <p className="text-xs text-gray-600">
            Formulir instrumen pengujian asesmen untuk modul <strong>{activeDashboardMenu}</strong>. Seluruh checklist verifikasi terhubung langsung dengan keputusan rekomendasi Asesor.
          </p>
          <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl text-xs space-y-2">
            <p className="font-bold text-blue-900">Petunjuk Pelaksanaan Asesmen:</p>
            <ul className="list-disc list-inside space-y-1 text-blue-800">
              <li>Pastikan identitas asesi dan ketersediaan berkas APL-01 telah terverifikasi.</li>
              <li>Instruktur/Asesor melakukan observasi sesuai kriteria unjuk kerja MUK.</li>
              <li>Simpan hasil pengujian dan secara otomatis sistem akan memperbarui rekapitulasi.</li>
            </ul>
          </div>
        </div>
      );
    }

    if (activeDashboardMenu === 'sertifikat') {
      return (
        <SertifikatView
          sertifikatList={sertifikatList}
          asesiList={asesiList}
          skemaList={skemaList}
          ak02Decisions={ak02Decisions}
          lspProfile={lspProfile}
          currentUser={currentUser}
          onSaveSertifikat={handleSaveSertifikat}
          onDeleteSertifikat={handleDeleteSertifikat}
        />
      );
    }

    if (activeDashboardMenu === 'laporan') {
      return (
        <LaporanView
          skemaList={skemaList}
          asesorList={asesorList}
          tukList={tukList}
          asesiList={asesiList}
          jadwalList={jadwalList}
          ak02Decisions={ak02Decisions}
        />
      );
    }

    if (activeDashboardMenu === 'database-drive') {
      return (
        <GoogleDriveSheetDbView
          asesiList={asesiList}
          setAsesiList={updateAsesiListWithSync}
          jadwalList={jadwalList}
          setJadwalList={updateJadwalListWithSync}
          tukList={tukList}
          connectedDb={connectedDb}
          setConnectedDb={setConnectedDb}
          onNavigateToAsesi={() => setActiveDashboardMenu('master-asesi')}
          onNavigateToJadwal={() => setActiveDashboardMenu('pelaksanaan-jadwal')}
        />
      );
    }

    if (activeDashboardMenu === 'manual-book') {
      return (
        <ManualBookView
          currentRole={currentUser?.role}
          lspProfile={lspProfile}
          onNavigateToMenu={(menuId) => setActiveDashboardMenu(menuId)}
        />
      );
    }

    if (activeDashboardMenu === 'pengaturan-role') {
      return (
        <RoleMenuSettingsView
          permissions={rolePermissions}
          onSavePermissions={(updated) => void handleSaveRolePermissions(updated)}
          currentRole={currentUser?.role || 'admin'}
          onSwitchDemoRole={handleSwitchDemoRole}
        />
      );
    }

    if (activeDashboardMenu === 'pengaturan') {
      return (
        <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-6 max-w-3xl">
          <div className="flex items-center justify-between border-b border-gray-100 pb-3">
            <div className="flex items-center gap-2">
              <Settings className="w-5 h-5 text-gray-600" />
              <h2 className="text-lg font-bold text-gray-900">Pengaturan Profil LSP UNINDRA</h2>
            </div>
            {(currentUser?.role === 'admin' ||
              isMenuAllowed(currentUser?.role || 'admin', 'pengaturan-role', rolePermissions)) && (
              <button
                onClick={() => setActiveDashboardMenu('pengaturan-role')}
                className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold rounded-xl text-xs flex items-center gap-1.5"
              >
                <ShieldCheck className="w-4 h-4" /> Pengaturan Menu Role ({ALL_MENU_IDS.length} Menu)
              </button>
            )}
          </div>

          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Nama Lembaga</label>
                <input
                  type="text"
                  value={lspProfile.namaLembaga}
                  onChange={(e) =>
                    setLspProfile((prev) => ({ ...prev, namaLembaga: e.target.value }))
                  }
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-bold focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">No Lisensi BNSP</label>
                <input
                  type="text"
                  value={lspProfile.noLisensiBnsp}
                  onChange={(e) =>
                    setLspProfile((prev) => ({ ...prev, noLisensiBnsp: e.target.value }))
                  }
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-bold text-emerald-700 focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Alamat Sekretariat Utama</label>
              <textarea
                rows={2}
                value={lspProfile.alamatSekretariat}
                onChange={(e) =>
                  setLspProfile((prev) => ({ ...prev, alamatSekretariat: e.target.value }))
                }
                className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-gray-100">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Nama Ketua LSP UNINDRA</label>
                <input
                  type="text"
                  value={lspProfile.ketuaLspNama || ''}
                  onChange={(e) =>
                    setLspProfile((prev) => ({ ...prev, ketuaLspNama: e.target.value }))
                  }
                  placeholder="Contoh: Dr. ... / Ketua LSP P1 UNINDRA"
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-bold focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Jabatan Pimpinan</label>
                <input
                  type="text"
                  value={lspProfile.ketuaLspJabatan || ''}
                  onChange={(e) =>
                    setLspProfile((prev) => ({ ...prev, ketuaLspJabatan: e.target.value }))
                  }
                  placeholder="Ketua Lembaga Sertifikasi Profesi P1 UNINDRA"
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Sambutan / Profil Singkat Ketua LSP</label>
              <textarea
                rows={3}
                value={lspProfile.ketuaLspSambutan || ''}
                onChange={(e) =>
                  setLspProfile((prev) => ({ ...prev, ketuaLspSambutan: e.target.value }))
                }
                className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white"
              />
            </div>

            <button
              type="button"
              disabled={savingProfile}
              onClick={() => void handleSaveLspProfile()}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold rounded-xl shadow-md text-xs inline-flex items-center gap-2"
            >
              {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
              Simpan Perubahan
            </button>
          </div>
        </div>
      );
    }

    return null;
  };

  if (authChecking && viewMode === 'dashboard') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 font-sans">
        <div className="bg-white border border-gray-200 rounded-2xl p-8 shadow-sm text-center space-y-3 max-w-sm w-full">
          <Loader2 className="w-8 h-8 text-[#0D6EFD] animate-spin mx-auto" />
          <h2 className="text-sm font-bold text-gray-900">Memulihkan Sesi Firebase</h2>
          <p className="text-xs text-gray-500">
            Menghubungkan autentikasi pengguna & memuat data terbaru dari Firestore Database...
          </p>
        </div>
      </div>
    );
  }

  if (firebaseUser && !firebaseUser.emailVerified && viewMode === 'dashboard') {
    return (
      <div className="min-h-screen bg-[#1e2d3b] flex items-center justify-center p-4 font-sans">
        <div className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl border border-gray-100 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <MailCheck className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-extrabold text-gray-900">Verifikasi Email Diperlukan</h2>
            <p className="text-xs text-gray-600 leading-relaxed">
              Akun <strong>{firebaseUser.email}</strong> telah masuk ke Firebase Authentication, namun tautan verifikasi email belum dikonfirmasi. Kebijakan keamanan Firestore mewajibkan email terverifikasi sebelum membaca atau menulis data.
            </p>
          </div>
          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  await firebaseUser.reload();
                  if (auth.currentUser?.emailVerified) {
                    const verifyRes = await verifyRegisteredUserInFirestore({
                      firebaseUser: auth.currentUser,
                      asesiList: asesiRef.current,
                      asesorList: asesorRef.current
                    });
                    if (verifyRes.status === 'ok') {
                      setFirebaseUser(auth.currentUser);
                      setCurrentUser(verifyRes.user);
                    } else if (verifyRes.status === 'not_registered') {
                      const pendingReg = getPendingSelfRegistration(auth.currentUser.email);
                      if (pendingReg) {
                        const regRes = await registerAuthUserToMasterUsers({
                          firebaseUser: auth.currentUser,
                          fullName: pendingReg.name,
                          asesiList: asesiRef.current,
                          asesorList: asesorRef.current
                        });
                        setFirebaseUser(auth.currentUser);
                        setCurrentUser(regRes.user);
                      } else {
                        await signOut(auth);
                        setViewMode('login');
                        showToast(
                          'error',
                          'Email Belum Terdaftar',
                          'Email Anda belum terdaftar pada database Master User (master_users). Silakan daftar terlebih dahulu.'
                        );
                      }
                    } else {
                      await signOut(auth);
                      setViewMode('login');
                      showToast(
                        'error',
                        'Akun Nonaktif',
                        'Akun Anda berstatus Nonaktif. Hubungi Administrator LSP UNINDRA.'
                      );
                    }
                  } else {
                    showToast(
                      'warning',
                      'Belum Terverifikasi',
                      'Silakan klik tautan verifikasi pada inbox/spam email Anda terlebih dahulu.'
                    );
                  }
                } catch (err) {
                  showToast(
                    'error',
                    'Gagal Memeriksa Status',
                    err instanceof Error ? err.message : 'Silakan coba lagi.'
                  );
                }
              }}
              className="w-full py-2.5 bg-[#0D6EFD] hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-md"
            >
              <RefreshCw className="w-4 h-4" /> Saya Sudah Verifikasi (Muat Ulang)
            </button>

            <button
              type="button"
              disabled={resendingVerif}
              onClick={async () => {
                setResendingVerif(true);
                try {
                  await sendEmailVerification(firebaseUser);
                  showToast(
                    'success',
                    'Email Verifikasi Terkirim',
                    `Email verifikasi ulang telah dikirim ke ${firebaseUser.email}.`
                  );
                } catch (err) {
                  showToast(
                    'error',
                    'Gagal Mengirim Ulang Email',
                    err instanceof Error ? err.message : 'Tunggu beberapa saat lalu coba lagi.'
                  );
                } finally {
                  setResendingVerif(false);
                }
              }}
              className="w-full py-2.5 bg-blue-50 hover:bg-blue-100 text-[#0D6EFD] font-bold rounded-xl text-xs border border-blue-200"
            >
              Kirim Ulang Email Verifikasi
            </button>

            <button
              type="button"
              onClick={() => void handleLogout().then(() => setViewMode('login'))}
              className="w-full py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-4 h-4" /> Keluar / Login Akun Lain (Google)
            </button>
          </div>
        </div>
        <SweetAlert
          isOpen={toastState.isOpen}
          type={toastState.type}
          title={toastState.title}
          message={toastState.message}
          onClose={() => setToastState((prev) => ({ ...prev, isOpen: false }))}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-gray-800">
      {viewMode === 'landing' && (
        <>
          <Header
            onNavigate={(nav) => {
              if (nav === 'manual-book') {
                setManualBookModalOpen(true);
                return;
              }
              if (nav === 'verify-cert') {
                if (currentUser && firebaseUser?.emailVerified) {
                  setActiveDashboardMenu(
                    isMenuAllowed(currentUser.role, 'sertifikat', rolePermissions)
                      ? 'sertifikat'
                      : getFirstAllowedMenu(currentUser.role, rolePermissions)
                  );
                  setViewMode('dashboard');
                } else {
                  sessionStorage.setItem(SESSION_PENDING_MENU_KEY, 'sertifikat');
                  setViewMode('login');
                }
              }
            }}
            onOpenLogin={() => {
              if (currentUser && firebaseUser?.emailVerified) {
                setViewMode('dashboard');
              } else {
                setViewMode('login');
              }
            }}
          />
          <LandingPage
            onNavigate={(nav) => {
              if (nav === 'login') {
                setViewMode('login');
              } else if (nav === 'master-asesor') {
                if (currentUser && firebaseUser?.emailVerified) {
                  setActiveDashboardMenu(
                    isMenuAllowed(currentUser.role, 'master-asesor', rolePermissions)
                      ? 'master-asesor'
                      : getFirstAllowedMenu(currentUser.role, rolePermissions)
                  );
                  setViewMode('dashboard');
                } else {
                  sessionStorage.setItem(SESSION_PENDING_MENU_KEY, 'master-asesor');
                  setViewMode('login');
                }
              }
            }}
            onOpenLogin={() => {
              if (currentUser && firebaseUser?.emailVerified) {
                setViewMode('dashboard');
              } else {
                setViewMode('login');
              }
            }}
            onSelectSkemaDaftar={handleSelectSkemaDaftar}
            skemaList={firebaseUser?.emailVerified ? skemaList : INITIAL_SKEMA}
            jadwalList={firebaseUser?.emailVerified ? jadwalList : INITIAL_JADWAL}
            asesorList={
              firebaseUser?.emailVerified && firebaseUser.email === BOOTSTRAPPED_ADMIN_EMAIL
                ? asesorList
                : publicAsesorLoaded && publicAsesorList.length > 0
                  ? publicAsesorList
                  : firebaseUser?.emailVerified && asesorList.length > 0
                    ? asesorList
                    : INITIAL_ASESOR
            }
            asesiCount={firebaseUser?.emailVerified ? asesiList.length : undefined}
            asesorCount={
              firebaseUser?.emailVerified && firebaseUser.email === BOOTSTRAPPED_ADMIN_EMAIL
                ? asesorList.length
                : publicAsesorLoaded && publicAsesorList.length > 0
                  ? publicAsesorList.length
                  : firebaseUser?.emailVerified && asesorList.length > 0
                    ? asesorList.length
                    : INITIAL_ASESOR.length
            }
            sertifikatList={firebaseUser?.emailVerified ? sertifikatList : []}
            lspProfile={lspProfile}
          />
        </>
      )}

      {viewMode === 'login' && (
        <LoginPage
          onLoginSuccess={handleLoginSuccess}
          onBackToLanding={() => setViewMode('landing')}
          onOpenManualBook={() => setManualBookModalOpen(true)}
          users={userList}
        />
      )}

      {viewMode === 'dashboard' && currentUser && currentUser.mustChangePassword && (
        <ForceChangePasswordModal
          user={currentUser}
          onPasswordChanged={(updatedUser) => {
            setCurrentUser(updatedUser);
            setUserList((prev) =>
              prev.map((u) =>
                u.id === updatedUser.id ? { ...u, mustChangePassword: false } : u
              )
            );
            showToast(
              'success',
              'Kata Sandi Diperbarui',
              'Kata sandi baru berhasil disimpan. Selamat datang di Dashboard LSP UNINDRA.'
            );
          }}
          onLogout={() => void handleLogout()}
        />
      )}

      {viewMode === 'dashboard' && currentUser && !currentUser.mustChangePassword && (
        <DashboardLayout
          user={currentUser}
          activeMenu={activeDashboardMenu}
          onSelectMenu={(menuId) => setActiveDashboardMenu(menuId)}
          onLogout={() => void handleLogout()}
          onBackToPublic={() => setViewMode('landing')}
          rolePermissions={rolePermissions}
          onSwitchRole={
            firebaseUser?.email === BOOTSTRAPPED_ADMIN_EMAIL
              ? handleSwitchDemoRole
              : undefined
          }
        >
          {renderDashboardContent()}
        </DashboardLayout>
      )}

      {viewMode === 'dashboard' && !currentUser && !authChecking && (
        <LoginPage
          onLoginSuccess={handleLoginSuccess}
          onBackToLanding={() => setViewMode('landing')}
          users={userList}
        />
      )}

      {manualBookModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setManualBookModalOpen(false);
          }}
          className="fixed inset-0 z-[70] bg-slate-900/70 backdrop-blur-sm overflow-y-auto p-3 sm:p-6"
        >
          <div className="max-w-6xl mx-auto">
            <ManualBookView
              currentRole={currentUser?.role}
              lspProfile={lspProfile}
              isModal
              onClose={() => setManualBookModalOpen(false)}
            />
          </div>
        </div>
      )}

      <SweetAlert
        isOpen={toastState.isOpen}
        type={toastState.type}
        title={toastState.title}
        message={toastState.message}
        onClose={() => setToastState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
