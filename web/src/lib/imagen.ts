export function leerComoDataURL(archivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(archivo);
  });
}

/** Reduce una foto a un cuadrado chico (por defecto 160×160) en JPEG, recortando al centro. */
export async function reducirFoto(archivo: File, lado = 160): Promise<string> {
  const url = await leerComoDataURL(archivo);
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    img.src = url;
  });
  const recorte = Math.min(img.width, img.height);
  const canvas = document.createElement('canvas');
  canvas.width = lado;
  canvas.height = lado;
  canvas.getContext('2d')!.drawImage(img, (img.width - recorte) / 2, (img.height - recorte) / 2, recorte, recorte, 0, 0, lado, lado);
  return canvas.toDataURL('image/jpeg', 0.8);
}
