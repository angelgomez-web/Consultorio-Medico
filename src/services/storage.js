import { ROLES, STORAGE_KEYS } from '../config/constants.js';
import { db } from '../config/firebase.js';
import {
  collection,
  getDocs,
  doc,
  setDoc,
  updateDoc,
  deleteDoc
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

export const StorageService = {
  async init() {
    // 1. Usuarios
    const usuariosCloud = await this.fetchCollection(STORAGE_KEYS.USUARIOS);
    if (usuariosCloud.length === 0) {
      const usuariosIniciales = [
        { id: 'u1', nombre: 'Carlos Gómez', dni: '34567890', obraSocial: 'OSDE 310', email: 'paciente@consultorio.com', pass: '1234', rol: ROLES.PACIENTE },
        { id: 'u2', nombre: 'Dra. Laura Méndez', matricula: 'MN 114520', especialidad: 'Cardiología', email: 'medico@consultorio.com', pass: '1234', rol: ROLES.MEDICO },
        { id: 'u3', nombre: 'Sofía Martínez', email: 'recepcion@consultorio.com', pass: '1234', rol: ROLES.RECEPCIONISTA },
        { id: 'u4', nombre: 'Administrador General', email: 'admin@consultorio.com', pass: '1234', rol: ROLES.ADMIN }
      ];
      for (const u of usuariosIniciales) await this.insert(STORAGE_KEYS.USUARIOS, u);
    }

    // 2. Médicos
    const medicosCloud = await this.fetchCollection(STORAGE_KEYS.MEDICOS);
    if (medicosCloud.length === 0) {
      const medicosIniciales = [
        { id: 'm1', userId: 'u2', nombre: 'Dra. Laura Méndez', especialidad: 'Cardiología', consultorio: 'Consultorio 102', valorConsulta: 18000 },
        { id: 'm2', userId: null, nombre: 'Dr. Martín Pereyra', especialidad: 'Clínica Médica', consultorio: 'Consultorio 101', valorConsulta: 15000 },
        { id: 'm3', userId: null, nombre: 'Dra. Valeria Rossi', especialidad: 'Pediatría', consultorio: 'Consultorio 204', valorConsulta: 16000 },
        { id: 'm4', userId: null, nombre: 'Dr. Alejandro Silva', especialidad: 'Traumatología', consultorio: 'Consultorio 105', valorConsulta: 17500 },
        { id: 'm5', userId: null, nombre: 'Dra. Camila Fernández', especialidad: 'Ginecología', consultorio: 'Consultorio 201', valorConsulta: 17000 },
        { id: 'm6', userId: null, nombre: 'Dr. Lucas Benítez', especialidad: 'Dermatología', consultorio: 'Consultorio 203', valorConsulta: 16500 },
        { id: 'm7', userId: null, nombre: 'Dr. Diego Navarro', especialidad: 'Diagnóstico por Imágenes', consultorio: 'Planta Baja - Sala B', valorConsulta: 22000 }
      ];
      for (const m of medicosIniciales) await this.insert(STORAGE_KEYS.MEDICOS, m);
    }

    // 3. Feriados iniciales
    const feriadosCloud = await this.fetchCollection(STORAGE_KEYS.FERIADOS);
    if (feriadosCloud.length === 0) {
      await this.insert(STORAGE_KEYS.FERIADOS, { id: 'f-navidad-2026', fecha: '2026-12-25', motivo: 'Navidad (Feriado Nacional)' });
      await this.insert(STORAGE_KEYS.FERIADOS, { id: 'f-anonuevo-2027', fecha: '2027-01-01', motivo: 'Año Nuevo (Feriado Nacional)' });
    }

    // 4. Agendas por defecto de médicos (Lunes a Viernes, Mañana y Tarde)
    const agendasCloud = await this.fetchCollection(STORAGE_KEYS.AGENDAS);
    if (agendasCloud.length === 0) {
      const medicos = this.getAll(STORAGE_KEYS.MEDICOS);
      for (const m of medicos) {
        await this.insert(STORAGE_KEYS.AGENDAS, {
          id: 'ag-' + m.id,
          medicoId: m.id,
          diasSemana: [1, 2, 3, 4, 5], // 1=Lun ... 6=Sáb, 0=Dom
          manana: true,
          tarde: true,
          fechasBloqueadas: []
        });
      }
    }

    // 5. Turnos
    await this.fetchCollection(STORAGE_KEYS.TURNOS);
  },

  async fetchCollection(key) {
    const snapshot = await getDocs(collection(db, key));
    const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    localStorage.setItem(key, JSON.stringify(data));
    return data;
  },

  getAll(key) {
    return JSON.parse(localStorage.getItem(key) || '[]');
  },

  saveAll(key, data) {
    localStorage.setItem(key, JSON.stringify(data));
  },

  async insert(key, item) {
    const lista = this.getAll(key);
    const idx = lista.findIndex(el => el.id === item.id);
    if (idx >= 0) lista[idx] = item;
    else lista.push(item);
    this.saveAll(key, lista);
    await setDoc(doc(db, key, item.id), item);
    return item;
  },

  async update(key, id, cambios) {
    const lista = this.getAll(key);
    const index = lista.findIndex(el => el.id === id);
    if (index === -1) return null;
    lista[index] = { ...lista[index], ...cambios };
    this.saveAll(key, lista);
    await updateDoc(doc(db, key, id), cambios);
    return lista[index];
  },

  async remove(key, id) {
    const lista = this.getAll(key).filter(el => el.id !== id);
    this.saveAll(key, lista);
    await deleteDoc(doc(db, key, id));
  }
};