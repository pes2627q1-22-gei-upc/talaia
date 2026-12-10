import { ApiError } from '@/core/api/httpClient';
import i18n from '@/core/i18n';

import {
  fieldError,
  parseCoords,
  alreadySentAfterTimeout,
  proposalErrorKey,
  type ProposalDraft,
  validateProposal,
} from '../proposalModel';

const coords = { lat: 42.01123456, lon: 1.30891234 };
const draft = (overrides: Partial<ProposalDraft> = {}): ProposalDraft => ({
  nom: 'Mirador del Puig',
  municipi: 'Tavertet',
  descripcio: 'Cingle sobre el pantà, sense llums cap a l’est.',
  ...overrides,
});

describe('parseCoords', () => {
  it('llegeix les coordenades de la ruta sense arrodonir-les', () => {
    expect(parseCoords('42.01123456', '1.30891234')).toEqual(coords);
    expect(parseCoords('-90', '180')).toEqual({ lat: -90, lon: 180 });
  });

  it.each([
    [undefined, '1.3'],
    ['42', undefined],
    ['', '1.3'],
    ['  ', '1.3'],
    ['abc', '1.3'],
    ['NaN', '1.3'],
    ['Infinity', '1.3'],
    [['42', '41'], '1.3'],
    ['90.1', '1.3'],
    ['-90.1', '1.3'],
    ['42', '180.1'],
    ['42', '-180.1'],
  ])('rebutja lat=%p lon=%p', (lat, lon) => {
    expect(parseCoords(lat, lon)).toBeNull();
  });

  it('no mira si és dins de Catalunya: la caixa la mira el ViewModel, i el contorn, l’API', () => {
    expect(parseCoords('48.85', '2.35')).toEqual({ lat: 48.85, lon: 2.35 });
  });
});

describe('fieldError i validateProposal', () => {
  it.each(['', '   ', '\n\t '])('un camp buit o fet d’espais (%p) no és vàlid', (value) => {
    expect(fieldError('nom', value)).toBe('required');
    expect(fieldError('municipi', value)).toBe('required');
    expect(fieldError('descripcio', value)).toBe('required');
  });

  it('el nom i el municipi admeten 100 caràcters i no 101', () => {
    expect(fieldError('nom', 'a'.repeat(100))).toBeNull();
    expect(fieldError('nom', 'a'.repeat(101))).toBe('tooLong');
    expect(fieldError('municipi', 'a'.repeat(100))).toBeNull();
    expect(fieldError('municipi', 'a'.repeat(101))).toBe('tooLong');
  });

  it('la descripció admet 1000 caràcters i no 1001', () => {
    expect(fieldError('descripcio', 'a'.repeat(1000))).toBeNull();
    expect(fieldError('descripcio', 'a'.repeat(1001))).toBe('tooLong');
  });

  it('els espais dels extrems no compten', () => {
    expect(fieldError('nom', `  ${'a'.repeat(100)}  `)).toBeNull();
  });

  it('envia el text sense espais als extrems i les coordenades tal com són', () => {
    const { errors, proposal } = validateProposal(
      draft({ nom: '  Mirador del Puig ', municipi: '\tTavertet\n', descripcio: ' Cingle. ' }),
      coords,
    );
    expect(errors).toEqual({});
    expect(proposal).toEqual({
      nom: 'Mirador del Puig',
      municipi: 'Tavertet',
      descripcio: 'Cingle.',
      lat: 42.01123456,
      lon: 1.30891234,
    });
  });

  it('amb algun camp malament no hi ha cos per enviar', () => {
    const { errors, proposal } = validateProposal(
      draft({ nom: ' ', descripcio: 'a'.repeat(1001) }),
      coords,
    );
    expect(errors).toEqual({ nom: 'required', descripcio: 'tooLong' });
    expect(proposal).toBeNull();
  });
});

describe('proposalErrorKey', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('ca');
  });

  it.each([
    [
      new ApiError(422, 'fora_de_catalunya', ''),
      "Aquest lloc és fora de Catalunya. Només s'hi poden proposar punts de Catalunya.",
    ],
    [
      new ApiError(409, 'proposal_already_exists', ''),
      'Ja tens una proposta pendent en aquest lloc o amb aquest nom.',
    ],
    [
      new ApiError(409, 'proposal_limit_reached', ''),
      "Ja tens 10 propostes pendents. Espera que se'n revisi alguna.",
    ],
    [
      new ApiError(400, 'validation_error', ''),
      "Hi ha algun camp que no és correcte. Revisa'ls i torna-ho a provar.",
    ],
    [new ApiError(503, 'service_unavailable', ''), "No s'ha pogut enviar. Torna-ho a provar."],
    [new TypeError('Network request failed'), "No s'ha pogut enviar. Torna-ho a provar."],
  ])('%p → «%s»', (error, message) => {
    const key = proposalErrorKey(error);
    expect(key).not.toBeNull();
    expect(i18n.t(`proposePoint.errors.${key!}`)).toBe(message);
  });

  it('un validation_error amb tots els camps vàlids és pel lloc: es tracta com fora de Catalunya', () => {
    const error = new ApiError(400, 'validation_error', '');
    expect(proposalErrorKey(error, true)).toBe('outside');
    expect(proposalErrorKey(error, false)).toBe('invalid');
    expect(proposalErrorKey(error)).toBe('invalid');
    // Els altres errors no canvien.
    expect(proposalErrorKey(new ApiError(409, 'proposal_already_exists', ''), true)).toBe(
      'alreadyExists',
    );
  });

  it('el compte bloquejat no té missatge aquí: el pinta l’app sencera', () => {
    expect(proposalErrorKey(new ApiError(403, 'account_blocked', ''))).toBeNull();
  });
});

describe('alreadySentAfterTimeout', () => {
  const timeout = new ApiError(408, 'timeout', '');
  const exists = new ApiError(409, 'proposal_already_exists', '');

  it('un «ja existeix» just després d’un timeout és la mateixa proposta', () => {
    expect(alreadySentAfterTimeout(timeout, exists)).toBe(true);
  });

  it.each([
    ['sense error abans', null, exists],
    ['després d’un error de xarxa', new TypeError('Network request failed'), exists],
    ['després d’un 5xx', new ApiError(500, 'internal_error', ''), exists],
    [
      'un altre error després del timeout',
      timeout,
      new ApiError(409, 'proposal_limit_reached', ''),
    ],
  ])('%s, no', (_case, previous, error) => {
    expect(alreadySentAfterTimeout(previous, error)).toBe(false);
  });
});
