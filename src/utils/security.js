export function escaparHTML(texto = '') {
  return String(texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function tieneRol(usuario, rolesPermitidos = []) {
  return !!usuario && rolesPermitidos.includes(usuario.rol);
}