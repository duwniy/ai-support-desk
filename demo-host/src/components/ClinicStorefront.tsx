import {
  CalendarCheck,
  Clock,
  FlaskConical,
  HeartPulse,
  LogIn,
  LogOut,
  MapPin,
  MessageSquare,
  RefreshCw,
  ShieldPlus,
  Stethoscope,
} from 'lucide-react';
import { AuthenticatedUser } from './Navbar';

export interface ClinicAppointmentItem {
  appointment_id: string;
  date: string;
  time: string;
  specialty: string;
  doctor: string;
  branch: string;
  status: string;
  payment?: string;
  preparation_note?: string;
}

export interface ClinicLabResultItem {
  lab_id: string;
  test_name: string;
  collected_date: string;
  status: string;
  available_in_portal?: boolean;
  expected_ready?: string;
}

export interface ClinicPatientData {
  customer_id: string;
  patient_name?: string;
  upcoming_appointments: ClinicAppointmentItem[];
  lab_results: ClinicLabResultItem[];
}

interface ClinicStorefrontProps {
  currentUser: AuthenticatedUser | null;
  patientData: ClinicPatientData | null;
  loadingData: boolean;
  onRefresh: () => void;
  onOpenLogin: () => void;
  onLogout: () => void;
  onOpenChat: () => void;
}

const CLINIC_SERVICES = [
  {
    title: 'Консультации профильных врачей',
    badge: 'от 180 000 сум',
    desc: 'Терапевт, кардиолог, эндокринолог, невролог и педиатр без очередей по предварительной записи.',
    icon: Stethoscope,
  },
  {
    title: 'Лабораторная диагностика и УЗИ',
    badge: '7:30 – 20:00',
    desc: 'Более 500 видов анализов крови, гормональные панели, УЗИ и ЭКГ. Результаты автоматически в кабинете.',
    icon: FlaskConical,
  },
  {
    title: 'Комплексные Check-Up программы',
    badge: 'за 1 день',
    desc: 'Базовый, Кардио и Женское/Мужское здоровье — полное обследование организма со скидкой 20%.',
    icon: HeartPulse,
  },
  {
    title: 'Обслуживание по полисам ДМС',
    badge: 'Страховые партнёры',
    desc: 'Принимаем полисы Gross Insurance, Uzbekinvest, Alfa Life и Kapital Sug‘urta по гарантийному письму.',
    icon: ShieldPlus,
  },
];

export function ClinicStorefront({
  currentUser,
  patientData,
  loadingData,
  onRefresh,
  onOpenLogin,
  onLogout,
  onOpenChat,
}: ClinicStorefrontProps) {
  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-blue-900/10 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-sm">
              <HeartPulse className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-extrabold tracking-tight text-slate-900">
                  MedLine Demo Clinic
                </span>
                <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-[#2563EB]">
                  Кабинет пациента
                </span>
              </div>
              <p className="hidden text-xs text-slate-500 sm:block">
                Записи к врачам, готовность анализов, подготовка к УЗИ и ДМС
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenChat}
              className="hidden items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-[#2563EB] transition hover:bg-blue-100 sm:inline-flex"
            >
              <MessageSquare className="h-4 w-4" />
              <span>Чат клиники</span>
            </button>

            {currentUser ? (
              <div className="flex items-center gap-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-right">
                  <div className="text-xs font-bold text-slate-900">{currentUser.name}</div>
                  <div className="font-mono text-[10px] text-slate-500">{currentUser.id}</div>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  title="Выйти"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Выйти</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#2563EB] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8]"
              >
                <LogIn className="h-4 w-4" />
                <span>Кабинет пациента</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] space-y-8 px-4 py-8 sm:px-6">
        {/* Hero */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#2563EB] via-[#1D4ED8] to-slate-900 p-7 text-white shadow-lg sm:p-10">
          <div className="max-w-2xl space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-blue-100">
              <Stethoscope className="h-3.5 w-3.5" />
              Сеть медицинских центров • Центральный и Юнусабад
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-4xl">
              Забота о здоровье: приёмы врачей, УЗИ и анализы онлайн
            </h1>
            <p className="text-sm leading-relaxed text-blue-100/90 sm:text-base">
              Узнайте расписание своих визитов, статус лабораторных анализов, правила подготовки
              натощак и условия ДМС — прямо на портале или в чате Chatix.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              {!currentUser && (
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-[#2563EB] shadow-sm transition hover:bg-blue-50"
                >
                  Войти как пациент
                </button>
              )}
              <button
                type="button"
                onClick={onOpenChat}
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
              >
                <MessageSquare className="h-4 w-4" />
                <span>Задать вопрос клинике</span>
              </button>
            </div>
          </div>
        </section>

        {/* Patient Portal Data */}
        {currentUser ? (
          <section className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  Медкарта пациента • {currentUser.name}
                </h2>
                <p className="text-xs text-slate-500">
                  Актуальные данные из МИС клиники (/api/host/clinic/appointments)
                </p>
              </div>
              <button
                type="button"
                onClick={onRefresh}
                disabled={loadingData}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                <span>Обновить</span>
              </button>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              {/* Upcoming Appointments */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center gap-2">
                  <CalendarCheck className="h-5 w-5 text-[#2563EB]" />
                  <h3 className="text-base font-bold text-slate-900">Предстоящие записи к врачам</h3>
                </div>
                <div className="space-y-3">
                  {(patientData?.upcoming_appointments || []).map((apt) => (
                    <div
                      key={apt.appointment_id}
                      className="rounded-xl border border-slate-100 bg-slate-50/70 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-[11px] font-semibold text-[#2563EB]">
                            {apt.appointment_id}
                          </span>
                          <h4 className="text-sm font-bold text-slate-900">{apt.specialty}</h4>
                          <p className="text-xs text-slate-600">{apt.doctor}</p>
                        </div>
                        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#2563EB]">
                          Подтверждена
                        </span>
                      </div>

                      <div className="mt-3 space-y-1 text-xs text-slate-600">
                        <div className="flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          <span>
                            <strong>{apt.date}</strong> в <strong>{apt.time}</strong>
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
                          <span>{apt.branch}</span>
                        </div>
                      </div>

                      {apt.preparation_note && (
                        <div className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
                          <strong>Подготовка:</strong> {apt.preparation_note}
                        </div>
                      )}
                      {apt.payment && (
                        <div className="mt-2 text-[11px] font-medium text-emerald-700">
                          {apt.payment}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Lab Results */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center gap-2">
                  <FlaskConical className="h-5 w-5 text-[#2563EB]" />
                  <h3 className="text-base font-bold text-slate-900">Лабораторные анализы</h3>
                </div>
                <div className="space-y-3">
                  {(patientData?.lab_results || []).map((lab) => {
                    const isReady = lab.status === 'ready';
                    return (
                      <div
                        key={lab.lab_id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4"
                      >
                        <div>
                          <span className="font-mono text-[11px] text-slate-500">{lab.lab_id}</span>
                          <h4 className="text-sm font-bold text-slate-900">{lab.test_name}</h4>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Дата сдачи: {lab.collected_date}
                            {lab.expected_ready ? ` • Ожидается: ${lab.expected_ready}` : ''}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                            isReady
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {isReady ? 'Готов' : 'В работе'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        ) : (
          <section className="rounded-2xl border border-blue-200 bg-blue-50/70 p-6 text-center">
            <h2 className="text-base font-bold text-slate-900">
              Вы просматриваете портал клиники в гостевом режиме
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Войдите под демо-аккаунтом Камолы Саидовой или Рустама Ибрагимова, чтобы увидеть
              записи к врачам, статус анализов и протестировать AI-координатора клиники.
            </p>
            <button
              type="button"
              onClick={onOpenLogin}
              className="mt-4 rounded-xl bg-[#2563EB] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
            >
              Войти в кабинет пациента
            </button>
          </section>
        )}

        {/* Clinic Services */}
        <section>
          <h2 className="mb-4 text-xl font-bold text-slate-900">Направления и услуги клиники</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CLINIC_SERVICES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#2563EB]">
                      {item.badge}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
