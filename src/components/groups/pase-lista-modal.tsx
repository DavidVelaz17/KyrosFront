"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownAZ, ArrowUpZA, CalendarCheck, ChevronLeft, ChevronRight } from "lucide-react";
import type { Group } from "@/lib/types/group";
import type { Student } from "@/lib/types/student";
import { studentFullName } from "@/lib/types/student";
import {
  ESTADO_ASISTENCIA_CLASSES,
  ESTADO_ASISTENCIA_LABEL,
  ESTADO_ASISTENCIA_OPTIONS,
  ESTADO_ASISTENCIA_SHORT,
  type Asistencia,
  type EstadoAsistencia,
} from "@/lib/types/asistencia";
import { guardarPaseLista } from "@/lib/api/asistencias";
import { asistenciaHistorialQuery, asistenciaHoyQuery, invalidateKeys, queryKeys } from "@/lib/query/queries";
import { Modal } from "@/components/ui/modal";
import { Tabs } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils/cn";
import { formatDate, todayISODate } from "@/lib/utils/format";

type Tab = "hoy" | "historial";

interface PaseListaModalProps {
  onClose: () => void;
  group: Group;
  /** Todos los alumnos del grupo (ya en caché en StudentsPage); aquí se filtran los activos. */
  students: Student[];
}

function sortKey(student: Student) {
  return `${student.apellidoPaterno} ${student.apellidoMaterno} ${student.nombre}`;
}

/** Se monta solo mientras está abierto (ver StudentsPage), así cada apertura empieza limpia:
 *  en la pestaña "Pase de hoy" y sin cambios sin guardar. */
export function PaseListaModal({ onClose, group, students }: PaseListaModalProps) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("hoy");
  // Solo lo que el usuario marcó en esta apertura; lo demás sale de lo ya guardado hoy. Un alumno
  // sin registro empieza sin estado (nada se marca solo). Así un refresco en segundo plano no pisa
  // lo marcado.
  const [cambios, setCambios] = useState<Record<string, EstadoAsistencia>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orden, setOrden] = useState<"asc" | "desc">("asc");

  const hoyQuery = useQuery(asistenciaHoyQuery(group.id));
  const historialQuery = useQuery({ ...asistenciaHistorialQuery(group.id), enabled: tab === "historial" });

  const activos = useMemo(
    () =>
      students
        .filter((student) => student.estatus === "Activo")
        .sort((a, b) => (orden === "asc" ? 1 : -1) * sortKey(a).localeCompare(sortKey(b), "es")),
    [students, orden]
  );

  const guardados = useMemo(
    () => new Map((hoyQuery.data ?? []).map((registro) => [registro.studentId, registro.estado])),
    [hoyQuery.data]
  );

  function estadoDe(studentId: string): EstadoAsistencia | undefined {
    return cambios[studentId] ?? guardados.get(studentId);
  }

  const conteo: Record<EstadoAsistencia, number> = { ASISTENCIA: 0, FALTA: 0, JUSTIFICADA: 0 };
  let sinMarcar = 0;
  for (const student of activos) {
    const estado = estadoDe(student.id);
    if (estado) conteo[estado] += 1;
    else sinMarcar += 1;
  }

  const ultimoRegistro = hoyQuery.data?.[0];
  const listo = hoyQuery.data !== undefined;

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      await guardarPaseLista(
        group.id,
        // Guardar solo se habilita con todos marcados (sinMarcar === 0).
        activos.map((student) => ({ studentId: student.id, estado: estadoDe(student.id)! }))
      );
      invalidateKeys(queryClient, queryKeys.asistenciaHoy(group.id), queryKeys.asistenciaHistorial(group.id));
      onClose();
    } catch {
      setError("No se pudo guardar el pase de lista. Intenta de nuevo.");
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Pase de lista · ${group.nombre}`}
      description={`Hoy, ${formatDate(todayISODate())}`}
      footer={
        <div className="flex items-center justify-end gap-2">
          {error ? (
            <p className="mr-auto text-sm text-red-600 dark:text-red-400">{error}</p>
          ) : (
            tab === "hoy" &&
            listo &&
            sinMarcar > 0 && (
              <p className="mr-auto text-sm text-amber-700 dark:text-amber-400">
                Faltan {sinMarcar} {sinMarcar === 1 ? "alumno" : "alumnos"} por marcar
              </p>
            )
          )}
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {tab === "hoy" ? "Cancelar" : "Cerrar"}
          </Button>
          {tab === "hoy" && (
            <Button onClick={handleSave} disabled={saving || !listo || activos.length === 0 || sinMarcar > 0}>
              {saving ? "Guardando…" : "Guardar"}
            </Button>
          )}
        </div>
      }
    >
      <Tabs
        tabs={[
          { id: "hoy", label: "Pase de hoy" },
          { id: "historial", label: "Historial" },
        ]}
        active={tab}
        onChange={(id) => setTab(id as Tab)}
        className="mb-4"
      />

      {tab === "historial" ? (
        <HistorialAsistencia
          loading={historialQuery.isPending}
          failed={historialQuery.isError}
          registros={historialQuery.data ?? []}
          students={students}
        />
      ) : hoyQuery.isError ? (
        <p className="py-8 text-center text-sm text-red-600 dark:text-red-400">
          No se pudo cargar el pase de lista de hoy.
        </p>
      ) : !listo ? (
        <div className="flex justify-center py-12">
          <Spinner />
        </div>
      ) : activos.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="Sin alumnos activos"
          description="Este grupo no tiene alumnos activos para pasar lista."
        />
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <div className="flex flex-wrap gap-3 text-zinc-600 dark:text-zinc-400">
              {ESTADO_ASISTENCIA_OPTIONS.map((estado) => (
                <span key={estado}>
                  {ESTADO_ASISTENCIA_LABEL[estado]}: <strong>{conteo[estado]}</strong>
                </span>
              ))}
              {sinMarcar > 0 && (
                <span className="text-amber-700 dark:text-amber-400">
                  Sin marcar: <strong>{sinMarcar}</strong>
                </span>
              )}
            </div>
            <div className="flex gap-1">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setOrden((actual) => (actual === "asc" ? "desc" : "asc"))}
                aria-label={orden === "asc" ? "Ordenar de Z a A" : "Ordenar de A a Z"}
                title={orden === "asc" ? "Ordenar de Z a A" : "Ordenar de A a Z"}
              >
                {orden === "asc" ? <ArrowDownAZ className="h-4 w-4" /> : <ArrowUpZA className="h-4 w-4" />}
                {orden === "asc" ? "A → Z" : "Z → A"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setCambios(Object.fromEntries(activos.map((student) => [student.id, "ASISTENCIA" as const])))
                }
              >
                Marcar todos con asistencia
              </Button>
            </div>
          </div>
          {ultimoRegistro && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Ya se pasó lista hoy{ultimoRegistro.registradoPor ? ` (${ultimoRegistro.registradoPor})` : ""}. Al
              guardar se actualiza.
            </p>
          )}
          <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {activos.map((student) => {
              const nombre = studentFullName(student);
              const actual = estadoDe(student.id);
              return (
                <li
                  key={student.id}
                  className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="text-sm text-zinc-900 dark:text-zinc-100">{nombre}</span>
                  <div className="flex gap-1" role="radiogroup" aria-label={`Asistencia de ${nombre}`}>
                    {ESTADO_ASISTENCIA_OPTIONS.map((estado) => {
                      const selected = actual === estado;
                      return (
                        <button
                          key={estado}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => setCambios((current) => ({ ...current, [student.id]: estado }))}
                          className={cn(
                            "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                            selected
                              ? cn("border-transparent", ESTADO_ASISTENCIA_CLASSES[estado])
                              : "border-zinc-300 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
                          )}
                        >
                          {ESTADO_ASISTENCIA_LABEL[estado]}
                        </button>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Modal>
  );
}

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
const DIAS = ["D", "L", "M", "M", "J", "V", "S"];
/** Valor del selector para ver todo el periodo, agrupado por mes. */
const TODOS = "todos";

/** "2026-12" → "Diciembre 2026" */
function mesLabel(mes: string) {
  const [year, month] = mes.split("-");
  return `${MESES[Number(month) - 1]} ${year}`;
}

interface Conteo {
  A: number;
  F: number;
  J: number;
  total: number;
}

function contar(estados: Iterable<EstadoAsistencia>): Conteo {
  const conteo: Conteo = { A: 0, F: 0, J: 0, total: 0 };
  for (const estado of estados) {
    conteo[ESTADO_ASISTENCIA_SHORT[estado] as "A" | "F" | "J"] += 1;
    conteo.total += 1;
  }
  return conteo;
}

/** Asistencias + justificadas sobre los días con registro. */
function porcentaje(conteo: Conteo) {
  return conteo.total === 0 ? 0 : Math.round(((conteo.A + conteo.J) / conteo.total) * 100);
}

// Anchos fijos de las dos columnas que se quedan pegadas a la izquierda al deslizar la tabla
// (alumno y %). El `left-*` del % debe coincidir con el ancho de la columna de alumno.
const COL_ALUMNO = "w-32 min-w-32 max-w-32 sm:w-52 sm:min-w-52 sm:max-w-52";
const COL_PCT = "left-32 sm:left-52 w-14 min-w-14";

function HistorialAsistencia({
  loading,
  failed,
  registros,
  students,
}: {
  loading: boolean;
  failed: boolean;
  registros: Asistencia[];
  students: Student[];
}) {
  const meses = useMemo(() => [...new Set(registros.map((registro) => registro.fecha.slice(0, 7)))].sort(), [registros]);
  // null = el mes más reciente con registros (el que normalmente interesa).
  const [seleccion, setSeleccion] = useState<string | null>(null);
  const vista = seleccion ?? meses.at(-1) ?? TODOS;
  const indiceMes = meses.indexOf(vista);

  const { grupos, filas } = useMemo(() => {
    const enVista = (fecha: string) => vista === TODOS || fecha.startsWith(vista);
    const fechas = [...new Set(registros.map((registro) => registro.fecha))].filter(enVista).sort();
    const grupos: { mes: string; fechas: string[] }[] = [];
    for (const fecha of fechas) {
      const mes = fecha.slice(0, 7);
      const ultimo = grupos.at(-1);
      if (ultimo?.mes === mes) ultimo.fechas.push(fecha);
      else grupos.push({ mes, fechas: [fecha] });
    }

    const porAlumno = new Map<string, Map<string, EstadoAsistencia>>();
    for (const registro of registros) {
      let estados = porAlumno.get(registro.studentId);
      if (!estados) {
        estados = new Map();
        porAlumno.set(registro.studentId, estados);
      }
      estados.set(registro.fecha, registro.estado);
    }

    const studentById = new Map(students.map((student) => [student.id, student]));
    const filas = [...porAlumno.entries()]
      .map(([studentId, estados]) => {
        const student = studentById.get(studentId);
        const delPeriodo = contar([...estados.entries()].filter(([fecha]) => enVista(fecha)).map(([, estado]) => estado));
        return {
          studentId,
          // Un alumno que ya no está en el grupo (reasignado) conserva su historial aquí.
          nombre: student ? studentFullName(student) : `Alumno #${studentId}`,
          // En celular la columna es angosta: solo nombre y apellido paterno.
          nombreCorto: student ? `${student.nombre} ${student.apellidoPaterno}` : `Alumno #${studentId}`,
          orden: student ? sortKey(student) : `~${studentId}`,
          estados,
          conteo: delPeriodo,
          pctPeriodo: porcentaje(delPeriodo),
        };
      })
      // Solo quien tiene registros en el periodo visto (p. ej. un alumno que se fue en agosto
      // no aparece en diciembre).
      .filter((fila) => fila.conteo.total > 0)
      .sort((a, b) => a.orden.localeCompare(b.orden, "es"));
    return { grupos, filas };
  }, [registros, students, vista]);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }
  if (failed) {
    return (
      <p className="py-8 text-center text-sm text-red-600 dark:text-red-400">No se pudo cargar el historial.</p>
    );
  }
  if (meses.length === 0) {
    return (
      <EmptyState
        icon={CalendarCheck}
        title="Sin pases de lista"
        description="Aquí aparecerán los pases de lista de este grupo."
      />
    );
  }

  const esTodos = vista === TODOS;
  const navButton =
    "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-300 text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 disabled:hover:bg-transparent dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800";
  const stickyBg = "bg-white dark:bg-zinc-900";
  const headBg = "bg-zinc-50 dark:bg-zinc-800";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={navButton}
          onClick={() => setSeleccion(meses[indiceMes - 1])}
          disabled={esTodos || indiceMes <= 0}
          aria-label="Mes anterior"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <select
          value={vista}
          onChange={(event) => setSeleccion(event.target.value)}
          aria-label="Periodo del historial"
          className="h-10 min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 text-base font-medium text-zinc-900 sm:max-w-60 sm:text-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        >
          {meses.map((mes) => (
            <option key={mes} value={mes}>
              {mesLabel(mes)}
            </option>
          ))}
          <option value={TODOS}>Todos los meses</option>
        </select>
        <button
          type="button"
          className={navButton}
          onClick={() => setSeleccion(meses[indiceMes + 1])}
          disabled={esTodos || indiceMes >= meses.length - 1}
          aria-label="Mes siguiente"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        A = Asistencia · F = Falta · J = Justificada.{" "}
        {esTodos
          ? "El % y los totales son de todo el periodo."
          : "El % y los totales son del mes."}{" "}
        Las justificadas cuentan como asistencia.
      </p>

      {filas.length === 0 ? (
        <p className="py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">Sin registros en este periodo.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
          <table className="border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th
                  rowSpan={2}
                  className={cn(COL_ALUMNO, headBg, "sticky left-0 z-20 border-b border-zinc-200 px-3 py-2 text-left font-medium dark:border-zinc-700")}
                >
                  Alumno
                </th>
                <th
                  rowSpan={2}
                  className={cn(COL_PCT, headBg, "sticky z-20 border-r border-b border-zinc-200 px-2 py-2 text-right font-medium dark:border-zinc-700")}
                >
                  %
                </th>
                {grupos.map((grupo, indiceGrupo) => (
                  <th
                    key={grupo.mes}
                    colSpan={grupo.fechas.length}
                    className={cn(
                      headBg,
                      "border-b border-zinc-200 px-2 py-1.5 text-left font-medium whitespace-nowrap dark:border-zinc-700",
                      indiceGrupo > 0 && "border-l"
                    )}
                  >
                    {mesLabel(grupo.mes)}
                  </th>
                ))}
              </tr>
              <tr>
                {grupos.flatMap((grupo, indiceGrupo) =>
                  grupo.fechas.map((fecha, index) => (
                    <th
                      key={fecha}
                      title={fecha.split("-").reverse().join("/")}
                      className={cn(
                        headBg,
                        "w-8 min-w-8 border-b border-zinc-200 px-0 py-1 text-center font-normal leading-tight dark:border-zinc-700",
                        indiceGrupo > 0 && index === 0 && "border-l"
                      )}
                    >
                      <span className="block text-[11px] text-zinc-400">{DIAS[new Date(`${fecha}T00:00:00`).getDay()]}</span>
                      <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">{Number(fecha.slice(8))}</span>
                    </th>
                  ))
                )}
              </tr>
            </thead>
            <tbody>
              {filas.map((fila) => (
                <tr key={fila.studentId}>
                  <td className={cn(COL_ALUMNO, stickyBg, "sticky left-0 z-10 border-b border-zinc-100 px-3 py-1.5 dark:border-zinc-800")}>
                    <span className="block truncate" title={fila.nombre}>
                      <span className="sm:hidden">{fila.nombreCorto}</span>
                      <span className="hidden sm:inline">{fila.nombre}</span>
                    </span>
                    <span className="block text-xs whitespace-nowrap text-zinc-500 tabular-nums dark:text-zinc-400">
                      <span className="text-emerald-700 dark:text-emerald-400">A {fila.conteo.A}</span>
                      {" · "}
                      <span className="text-red-700 dark:text-red-400">F {fila.conteo.F}</span>
                      {" · "}
                      <span className="text-amber-700 dark:text-amber-400">J {fila.conteo.J}</span>
                    </span>
                  </td>
                  <td className={cn(COL_PCT, stickyBg, "sticky z-10 border-r border-b border-zinc-200 px-2 py-1.5 text-right tabular-nums dark:border-zinc-700")}>
                    <span className={cn("block font-semibold", fila.pctPeriodo < 80 && "text-red-600 dark:text-red-400")}>
                      {fila.pctPeriodo}%
                    </span>
                  </td>
                  {grupos.flatMap((grupo, indiceGrupo) =>
                    grupo.fechas.map((fecha, index) => {
                      const estado = fila.estados.get(fecha);
                      return (
                        <td
                          key={fecha}
                          className={cn(
                            "border-b border-zinc-100 px-0 py-1.5 text-center dark:border-zinc-800",
                            indiceGrupo > 0 && index === 0 && "border-l border-l-zinc-200 dark:border-l-zinc-700"
                          )}
                        >
                          {estado ? (
                            <span
                              title={ESTADO_ASISTENCIA_LABEL[estado]}
                              className={cn("inline-block w-6 rounded text-xs font-semibold", ESTADO_ASISTENCIA_CLASSES[estado])}
                            >
                              {ESTADO_ASISTENCIA_SHORT[estado]}
                            </span>
                          ) : (
                            <span className="text-zinc-300 dark:text-zinc-600">—</span>
                          )}
                        </td>
                      );
                    })
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
