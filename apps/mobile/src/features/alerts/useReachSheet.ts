import type { AlertaNova } from '@talaia/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useRecommendationsQuery } from '@/features/recommendations/recommendationsRepository';

import { reachingPoints, reachQuery } from './newAlertModel';

/** Quan surt el full: en crear una alerta, en desar-ne una d'activa o en tornar-la a activar. */
export type ReachMoment = 'created' | 'saved' | 'activated';

type Conditions = Pick<AlertaNova, 'objectiu' | 'origen' | 'distanciaMaxKm' | 'indexMinim'>;

/**
 * El full «Ja es compleix?» (HU48, TG-276): les alertes s'avaluen un cop per hora (ADR-0033), així
 * que en desar-ne una es demana a `/recomanacions` quants punts ja hi arriben (`reachingPoints`).
 * `onDone` s'executa en tancar-lo.
 */
export function useReachSheet(onDone: () => void = () => undefined) {
  const { t } = useTranslation();
  const [check, setCheck] = useState<{ alert: Conditions; moment: ReachMoment } | null>(null);
  const reach = useRecommendationsQuery(check ? reachQuery(check.alert) : null);

  const reached = reach.data && check ? reachingPoints(reach.data.punts, check.alert) : null;
  // Si la consulta falla, l'alerta ja està desada: només no se sap si ja es compleix.
  const message = reach.isError
    ? t('alerts.reach.error')
    : !reached
      ? null
      : reached.best
        ? t('alerts.reach.some', {
            count: reached.count,
            name: reached.best.nom,
            index: reached.best.millorHora?.valor,
          })
        : !reached.inRadius
          ? t('alerts.reach.noPoints')
          : reached.withForecast
            ? t('alerts.reach.none')
            : t('alerts.reach.noForecast');

  return {
    isOpen: check !== null,
    show: (alert: Conditions, moment: ReachMoment) => setCheck({ alert, moment }),
    sheet: {
      visible: check !== null,
      title: check ? t(`alerts.reach.title.${check.moment}`) : '',
      // `null` mentre es consulta: la vista hi posa un esquelet.
      message,
      note: t('alerts.reach.note'),
      doneLabel: t('alerts.reach.done'),
      onClose: () => {
        setCheck(null);
        onDone();
      },
    },
  };
}
