import { useMutation } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { proposalConfirmation } from './proposalConfirmation';
import {
  type FieldError,
  fieldError,
  parseCoords,
  PROPOSAL_FIELDS,
  PROPOSAL_LIMITS,
  type ProposalDraft,
  type ProposalField,
  proposalErrorKey,
  validateProposal,
} from './proposalModel';
import { proposalsRepository } from './proposalsRepository';

/** Paràmetres de la ruta `/proposa-punt`: el lloc tocat al mapa, com a text. */
export type ProposePointParams = { lat?: string; lon?: string };

type Action = { label: string; onPress: () => void };

const EMPTY: ProposalDraft = { nom: '', municipi: '', descripcio: '' };

const FIELD_KEYS = {
  nom: 'name',
  municipi: 'municipality',
  descripcio: 'description',
} as const satisfies Record<ProposalField, string>;

/**
 * «Proposa un punt» (HU28, TG-215): nom, municipi i descripció d'un lloc tocat al mapa. La proposta
 * queda pendent fins que un moderador l'aprova; en enviar-se, torna al mapa, que ho confirma.
 */
export function useProposePointViewModel({ lat, lon }: ProposePointParams) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const coords = parseCoords(lat, lon);
  const [draft, setDraft] = useState<ProposalDraft>(EMPTY);
  // Un error surt quan el camp perd el focus o en prémer «Envia», no mentre s'escriu.
  const [touched, setTouched] = useState<Partial<Record<ProposalField, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);

  // `isPending` arriba un render tard: el ref atura el doble toc del mateix instant.
  const sending = useRef(false);
  const create = useMutation({
    mutationFn: proposalsRepository.create,
    onSuccess: () => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      proposalConfirmation.notify();
      router.back();
    },
    onSettled: () => {
      sending.current = false;
    },
  });

  const back = () => router.back();
  const header = t('proposePoint.header');
  const backAction = { label: t('proposePoint.back'), onPress: back };

  if (!coords) {
    return {
      header,
      back: backAction,
      invalid: {
        title: t('proposePoint.invalid.title'),
        message: t('proposePoint.invalid.message'),
        action: { label: t('proposePoint.backToMap'), onPress: back },
      },
      form: null,
    } as const;
  }

  const submit = () => {
    setSubmitted(true);
    if (sending.current || create.isPending) return;
    const { proposal } = validateProposal(draft, coords);
    if (!proposal) return;
    sending.current = true;
    create.mutate(proposal);
  };

  const errorMessage = (error: FieldError, field: ProposalField) =>
    error === 'required'
      ? t('proposePoint.errors.required')
      : t('proposePoint.errors.tooLong', { max: PROPOSAL_LIMITS[field] });

  const field = (name: ProposalField) => {
    const value = draft[name];
    const error = touched[name] || submitted ? fieldError(name, value) : null;
    const key = FIELD_KEYS[name];
    return {
      label: t(`proposePoint.${key}.label`),
      placeholder: t(`proposePoint.${key}.placeholder`),
      value,
      maxLength: PROPOSAL_LIMITS[name],
      error: error ? errorMessage(error, name) : null,
      onChange: (text: string) => {
        setDraft((current) => ({ ...current, [name]: text }));
        // Un error de l'API (p. ex. el nom repetit) ja no val per al text nou.
        if (create.isError) create.reset();
      },
      onBlur: () => setTouched((current) => ({ ...current, [name]: true })),
    };
  };

  const errorKey = create.isError ? proposalErrorKey(create.error) : null;
  const errorAction: Action | null =
    errorKey === 'outside'
      ? { label: t('proposePoint.backToMap'), onPress: back }
      : errorKey === 'generic'
        ? { label: t('proposePoint.retry'), onPress: submit }
        : null;
  const missing = PROPOSAL_FIELDS.some((name) => draft[name].trim() === '');
  const number = new Intl.NumberFormat(i18n.language, {
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  });
  const description = field('descripcio');

  return {
    header,
    back: backAction,
    invalid: null,
    form: {
      title: t('proposePoint.title'),
      location: {
        label: t('proposePoint.location'),
        coords: t('proposePoint.coords', {
          lat: number.format(coords.lat),
          lon: number.format(coords.lon),
        }),
        change: { label: t('proposePoint.change'), onPress: back },
      },
      name: field('nom'),
      municipality: field('municipi'),
      description: {
        ...description,
        counter: t('proposePoint.counter', {
          count: description.value.length,
          max: PROPOSAL_LIMITS.descripcio,
        }),
      },
      moderation: t('proposePoint.moderation'),
      error: errorKey
        ? { message: t(`proposePoint.errors.${errorKey}`), action: errorAction }
        : null,
      busy: create.isPending,
      submit: {
        label: create.isPending ? t('proposePoint.sending') : t('proposePoint.submit'),
        onPress: submit,
        disabled: missing || create.isPending,
      },
    },
  } as const;
}

export type ProposePointViewModel = ReturnType<typeof useProposePointViewModel>;
