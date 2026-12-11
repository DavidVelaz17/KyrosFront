// Mismos nombres que el enum EstadoAsistencia del backend, así no hace falta mapearlos.
export const ESTADO_ASISTENCIA_OPTIONS = ["ASISTENCIA", "FALTA", "JUSTIFICADA"] as const;

export type EstadoAsistencia = (typeof ESTADO_ASISTENCIA_OPTIONS)[number];

export const ESTADO_ASISTENCIA_LABEL: Record<EstadoAsistencia, string> = {
  ASISTENCIA: "Asistencia",
  FALTA: "Falta",
  JUSTIFICADA: "Justificada",
};

/** Letra para las celdas del historial. */
export const ESTADO_ASISTENCIA_SHORT: Record<EstadoAsistencia, string> = {
  ASISTENCIA: "A",
  FALTA: "F",
  JUSTIFICADA: "J",
};

/** Color del botón seleccionado en el pase y de la celda en el historial. */
export const ESTADO_ASISTENCIA_CLASSES: Record<EstadoAsistencia, string> = {
  ASISTENCIA: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  FALTA: "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300",
  JUSTIFICADA: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
};

export interface Asistencia {
  studentId: string;
  /** "YYYY-MM-DD" */
  fecha: string;
  estado: EstadoAsistencia;
  registradoPor: string | null;
}

export interface RegistroPaseLista {
  studentId: string;
  estado: EstadoAsistencia;
}
