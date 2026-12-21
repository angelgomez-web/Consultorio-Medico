import { QRCodeSVG } from 'qrcode.react';
import { DRA_SOSA, RESENA_GOOGLE } from '../../config/constants';

/** Franja para pedir reseñas en Google Maps: QR para escanear y botón para quien ya está en el celular. */
export function ResenaGoogle() {
  return (
    <section className="franja-resena" id="resenas" aria-labelledby="titulo-resena">
      <div className="franja-resena__texto">
        <span className="franja-resena__estrellas" aria-hidden="true">★★★★★</span>
        <h2 id="titulo-resena">¿Te atendiste con la {DRA_SOSA.nombre}?</h2>
        <p>
          Tu opinión ayuda a que más personas de Formosa cuiden su corazón a tiempo. Dejá tu reseña en Google Maps:
          te lleva menos de un minuto.
        </p>
        <a className="btn-hero-cta franja-resena__boton" href={RESENA_GOOGLE} target="_blank" rel="noopener noreferrer">
          ⭐ Dejar mi reseña en Google
        </a>
      </div>
      <figure className="franja-resena__qr">
        <QRCodeSVG value={RESENA_GOOGLE} size={168} marginSize={2} level="M" title="Código QR para dejar una reseña en Google Maps" />
        <figcaption>Escaneá con la cámara del celular</figcaption>
      </figure>
    </section>
  );
}
