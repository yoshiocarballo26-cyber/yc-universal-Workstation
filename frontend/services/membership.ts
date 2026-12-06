// Membresía YC Universal Workstation — Exportar con candado.
//
// Precios CONFIRMADOS por Yoshio (2026-12-04):
// - $25 MXN cada 7 días.
// - $75 MXN al mes SOLO si se paga todo el año ($900, a meses sin intereses).
//
// Los enlaces de pago los pasa Yoshio: NO inventar URLs. Mientras estén
// vacíos, los botones de pago se muestran como "pendiente" y no cobran nada.

// Enlaces de pago (PENDIENTE: los pasa Yoshio; NO inventar URLs).
export const MEMBERSHIP_PAYMENT_LINKS = {
  /** $25 cada 7 días — enlace de pago (pendiente, lo pasa Yoshio). */
  weekly: '',
  /** $900 por el año ($75/mes) — enlace de pago (pendiente, lo pasa Yoshio). */
  annual: '',
} as const;

export interface MembershipPlan {
  id: 'weekly' | 'annual';
  name: string;
  price: string;
  cadence: string;
  note: string;
  /** Enlace de pago; cadena vacía mientras Yoshio no lo pase. */
  paymentUrl: string;
}

export const MEMBERSHIP_PLANS: MembershipPlan[] = [
  {
    id: 'weekly',
    name: 'Semanal',
    price: '$25 MXN',
    cadence: 'cada 7 días',
    note: 'Se renueva cada semana.',
    paymentUrl: MEMBERSHIP_PAYMENT_LINKS.weekly,
  },
  {
    id: 'annual',
    name: 'Anual',
    price: '$75 MXN/mes',
    cadence: 'pagando todo el año ($900)',
    note: 'Un solo pago de $900 por 12 meses. A meses sin intereses.',
    paymentUrl: MEMBERSHIP_PAYMENT_LINKS.annual,
  },
];

// Beneficio exclusivo por pagar con PayPal: PENDIENTE de decidir por
// Yoshio. No se inventa ningún beneficio: queda en null hasta que él diga cuál es.
export const PAYPAL_EXCLUSIVE_BENEFIT: string | null = null;

// La activación de la membresía (tras el pago) aún no está conectada:
// hoy siempre es false y Exportar muestra la pantalla de bloqueo.
// TODO(membresía): conectar con la verificación de pago cuando Yoshio
// pase los enlaces y defina cómo se activa (manual en Firestore, como en el Editor 3D).
export const isMembershipActive = (): boolean => false;
