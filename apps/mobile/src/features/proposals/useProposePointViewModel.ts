import { isInCataloniaBox, type PuntProposatNou } from '@talaia/shared';
import { useMutation } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { proposalConfirmation } from './proposalConfirmation';
import { proposalDraft } from './proposalDraft';
import {
  alreadySentAfterTimeout,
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
  // «Canvia el lloc» desmunta el formulari: el text es recupera en tornar-hi (`proposalDraft`).
  const [draft, setDraft] = useState<ProposalDraft>(() => proposalDraft.load() ?? EMPTY);
  useEffect(() => {
    proposalDraft.save(draft);
  }, [draft]);
  // Un error surt quan el camp perd el focus o en prémer «Envia», no mentre s'escriu.
  const [touched, setTouched] = useState<Partial<Record<ProposalField, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);

  // `isPending` arriba un render tard: el ref atura el doble toc del mateix instant.
  const sending = useRef(false);
  // L'`onSuccess` de `useMutation` corre encara que la pantalla ja no hi sigui: un `back()` des del
  // mapa, que és l'arrel de la pestanya, portaria l'usuari a Explora, i la confirmació sortiria més
  // tard fora de context. Només es fan si el formulari encara és muntat.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // L'error de l'enviament anterior: després d'un `timeout`, la proposta potser ja es va desar.
  const previousError = useRef<unknown>(null);
  const create = useMutation({
    mutationFn: async (proposal: PuntProposatNou) => {
      try {
        await proposalsRepository.create(proposal);
      } catch (error) {
        if (!alreadySentAfterTimeout(previousError.current, error)) throw error;
      }
    },
    onError: (error) => {
      previousError.current = error;
    },
    onSuccess: () => {
      previousError.current = null;
      // Enviada, encara que l'usuari ja hagi sortit: el text ja no s'ha de recuperar.
      proposalDraft.clear();
      if (!mounted.current) return;
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      proposalConfirmation.notify();
      // `isPending` encara és cert en aquest punt: sense això, la protecció aturaria el `back()`.
      allowRemove();
      router.back();
    },
    onSettled: () => {
      sending.current = false;
    },
  });
  // Mentre s'envia no es pot sortir: ni el botó enrere, ni el gest d'iOS, ni la tecla d'Android.
  const allowRemove = usePreventRemove(create.isPending, () => undefined);

  const back = () => {
    if (create.isPending) return;
    router.back();
  };
  const header = t('proposePoint.header');
  const backAction = {
    label: t('proposePoint.back'),
    onPress: back,
    disabled: create.isPending,
  };

  // Sense un lloc vàlid, o amb un de fora de la caixa de Catalunya (p. ex. si s'obre la ruta
  // directament), no hi ha formulari: l'API el rebutjaria i cada reintent fallaria igual.
  if (!coords || !isInCataloniaBox(coords.lat, coords.lon)) {
    const key = coords ? 'outside' : 'invalid';
    return {
      header,
      back: backAction,
      invalid: {
        title: t(`proposePoint.${key}.title`),
        message: t(`proposePoint.${key}.message`),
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

  const fieldsValid = PROPOSAL_FIELDS.every((name) => fieldError(name, draft[name]) === null);
  const errorKey = create.isError ? proposalErrorKey(create.error, fieldsValid) : null;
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
        // Com l'API, sense els espais dels extrems.
        counter: t('proposePoint.counter', {
          count: description.value.trim().length,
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
