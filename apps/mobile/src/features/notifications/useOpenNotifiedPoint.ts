import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { pushRepository } from './pushRepository';

/**
 * En tocar una notificació d'una alerta, obre la fitxa del punt (HU17, TG-154), com el mapa i les
 * recomanacions. Només quan `enabled`: l'app espera que la sessió s'hagi resolt i no s'obre res
 * sense sessió ni amb el compte bloquejat (ADR-0028). La notificació que ha obert l'app en fred
 * espera fins llavors. Amb sessió, les notificacions també es mostren amb l'app oberta.
 *
 * `ready` només ajorna obrir-la: el primer cop (HU49) les pestanyes porten a `/primer-cop`, i aquell
 * `replace` pot caure sobre la fitxa. Mentrestant espera a `getLastNotificationResponse`.
 */
export function useOpenNotifiedPoint(enabled: boolean, ready = true): void {
  const router = useRouter();
  useEffect(() => {
    if (enabled) pushRepository.showNotificationsWhileOpen();
  }, [enabled]);
  useEffect(() => {
    if (!enabled || !ready) return undefined;
    // Sobre Explora, i no sobre la pestanya que hi hagués: l'enrere hi torna (ADR-0043).
    return pushRepository.onPointNotificationOpened((id) => {
      router.dismissTo('/');
      router.push({ pathname: '/punt/[id]', params: { id, des: 'avis' } });
    });
  }, [enabled, ready, router]);
}
