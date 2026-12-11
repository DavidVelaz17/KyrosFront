"use server";

import type { Asistencia, EstadoAsistencia, RegistroPaseLista } from "@/lib/types/asistencia";
import { apiFetch } from "@/lib/api/http";

interface AsistenciaDto {
  idEstudiante: number;
  fecha: string;
  estado: EstadoAsistencia;
  nombreUsuario: string | null;
  fechaHoraRegistro: string;
}

function toAsistencia(dto: AsistenciaDto): Asistencia {
  return {
    studentId: String(dto.idEstudiante),
    fecha: dto.fecha,
    estado: dto.estado,
    registradoPor: dto.nombreUsuario,
  };
}

export async function getAsistenciaHoy(groupId: string): Promise<Asistencia[]> {
  const dtos = await apiFetch<AsistenciaDto[]>(`/api/grupos/${groupId}/asistencias/hoy`);
  return dtos.map(toAsistencia);
}

export async function getHistorialAsistencia(groupId: string): Promise<Asistencia[]> {
  const dtos = await apiFetch<AsistenciaDto[]>(`/api/grupos/${groupId}/asistencias`);
  return dtos.map(toAsistencia);
}

/** Siempre guarda el pase de HOY: la fecha la pone el backend (hora de México). */
export async function guardarPaseLista(groupId: string, registros: RegistroPaseLista[]): Promise<Asistencia[]> {
  const dtos = await apiFetch<AsistenciaDto[]>(`/api/grupos/${groupId}/asistencias/hoy`, {
    method: "PUT",
    body: JSON.stringify({
      registros: registros.map((registro) => ({ idEstudiante: Number(registro.studentId), estado: registro.estado })),
    }),
  });
  return dtos.map(toAsistencia);
}
