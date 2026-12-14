// La web de Talaia: el mode nit, els noms de les talaies del mapa, els estels i les hores d'aquesta
// nit, calculades al navegador amb Astronomy Engine (cap petició a cap servidor).
(() => {
  const arrel = document.documentElement;

  // Mode nit: vermell sobre negre, com a l'app. Es recorda entre visites.
  const boto = document.querySelector('[data-mode-nit]');
  const aplica = (nit) => {
    if (nit) arrel.dataset.mode = 'nit';
    else delete arrel.dataset.mode;
    boto?.setAttribute('aria-pressed', String(nit));
    try {
      localStorage.setItem('talaia:mode-nit', nit ? '1' : '0');
    } catch {
      // Sense emmagatzematge (navegació privada): el mode dura fins que es tanca la pàgina.
    }
  };
  if (boto) {
    boto.setAttribute('aria-pressed', String(arrel.dataset.mode === 'nit'));
    boto.addEventListener('click', () => aplica(arrel.dataset.mode !== 'nit'));
  }

  // Estels fixos, sempre els mateixos (una llavor), sense moviment.
  const cel = document.querySelector('.estels');
  if (cel) {
    let llavor = 7;
    const atzar = () => ((llavor = (llavor * 16807) % 2147483647) - 1) / 2147483646;
    cel.setAttribute('viewBox', '0 0 1600 1000');
    cel.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    const ns = 'http://www.w3.org/2000/svg';
    for (let i = 0; i < 260; i++) {
      const c = document.createElementNS(ns, 'circle');
      const brillant = atzar() > 0.93;
      c.setAttribute('cx', (atzar() * 1600).toFixed(1));
      c.setAttribute('cy', (atzar() * 1000).toFixed(1));
      c.setAttribute('r', (brillant ? 1.3 + atzar() * 0.7 : 0.4 + atzar() * 0.6).toFixed(2));
      c.setAttribute('opacity', (brillant ? 0.7 : 0.15 + atzar() * 0.35).toFixed(2));
      cel.append(c);
    }
  }

  // El nom de cada talaia en passar-hi per sobre, en tocar-la o amb el teclat.
  const figura = document.querySelector('.inici-mapa');
  const etiqueta = document.querySelector('[data-etiqueta]');
  if (figura && etiqueta) {
    let activa = null;
    const mostra = (talaia) => {
      activa?.classList.remove('activa');
      activa = talaia;
      if (!talaia) {
        etiqueta.classList.remove('visible');
        return;
      }
      talaia.classList.add('activa');
      const foc = talaia.querySelector('.foc').getBoundingClientRect();
      const caixa = figura.getBoundingClientRect();
      etiqueta.replaceChildren(talaia.dataset.nom);
      const alt = document.createElement('small');
      alt.textContent = `${talaia.dataset.alt} m d'altitud`;
      etiqueta.append(alt);
      const x = foc.left + foc.width / 2 - caixa.left;
      const marge = etiqueta.offsetWidth / 2 + 4;
      etiqueta.style.left = `${Math.min(Math.max(x, marge), caixa.width - marge)}px`;
      etiqueta.style.top = `${foc.top - caixa.top}px`;
      etiqueta.classList.add('visible');
    };
    for (const talaia of figura.querySelectorAll('.talaia')) {
      // Amb el dit, el pointerenter i el pointerleave arriben amb el mateix toc: només el ratolí.
      talaia.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && mostra(talaia));
      talaia.addEventListener('focus', () => mostra(talaia));
      // Sense alternar: Safari d'iOS dona el focus amb el mateix toc i el tornaria a amagar.
      talaia.addEventListener('click', (e) => {
        e.stopPropagation();
        mostra(talaia);
      });
    }
    figura.addEventListener('click', () => mostra(null));
    figura.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && mostra(null));
    figura.addEventListener('focusout', (e) => {
      if (!figura.contains(e.relatedTarget)) mostra(null);
    });
  }

  // Aquesta nit, al centre de Catalunya: la nit astronòmica (Sol a -18°) i la Lluna.
  const nit = document.querySelector('[data-nit]');
  const A = window.Astronomy;
  if (!nit || !A) return;
  try {
    const lloc = new A.Observer(41.8, 1.6, 600);
    const hora = (d) =>
      new Intl.DateTimeFormat('ca', {
        timeZone: 'Europe/Madrid',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(d);
    const horaMadrid = Number(
      new Intl.DateTimeFormat('en', {
        timeZone: 'Europe/Madrid',
        hour: 'numeric',
        hourCycle: 'h23',
      }).format(new Date()),
    );
    const ara = new Date();
    // Des del migdia de la nit en curs: abans de les 12 és la que va començar ahir al vespre.
    let des = new Date(ara.getTime() - ((horaMadrid + 12) % 24) * 3600e3);
    let fosca = A.SearchAltitude(A.Body.Sun, lloc, -1, des, 1, -18);
    let alba = fosca && A.SearchAltitude(A.Body.Sun, lloc, +1, fosca.date, 1, -18);
    if (alba && alba.date < ara) {
      des = new Date(des.getTime() + 24 * 3600e3);
      fosca = A.SearchAltitude(A.Body.Sun, lloc, -1, des, 1, -18);
      alba = fosca && A.SearchAltitude(A.Body.Sun, lloc, +1, fosca.date, 1, -18);
    }
    if (!fosca || !alba) return;

    const mig = new Date((fosca.date.getTime() + alba.date.getTime()) / 2);
    const angle = A.MoonPhase(mig);
    const llum = Math.round(A.Illumination(A.Body.Moon, mig).phase_fraction * 100);
    const fase =
      angle < 7 || angle > 353
        ? 'Lluna nova'
        : angle < 83
          ? 'Lluna creixent'
          : angle < 97
            ? 'Quart creixent'
            : angle < 173
              ? 'Lluna creixent'
              : angle < 187
                ? 'Lluna plena'
                : angle < 263
                  ? 'Lluna minvant'
                  : angle < 277
                    ? 'Quart minvant'
                    : 'Lluna minvant';

    nit.querySelector('[data-fosca]').textContent = hora(fosca.date);
    nit.querySelector('[data-alba]').textContent = hora(alba.date);
    nit.querySelector('[data-lluna-nom]').textContent = fase;
    nit.querySelector('[data-lluna]').textContent = `${llum}\u00a0%`;

    const surt = A.SearchRiseSet(A.Body.Moon, lloc, +1, fosca.date, 1);
    const pon = A.SearchRiseSet(A.Body.Moon, lloc, -1, fosca.date, 1);
    const dins = (t) => t && t.date < alba.date;
    // A Catalunya la Lluna mai surt i es pon dins la mateixa nit astronòmica (comprovat
    // del 2026 al 2044, un cicle lunar sencer, a 40,5° i 42,9° de latitud): no cal el cas de totes dues.
    const lluna =
      llum < 3
        ? 'Sense Lluna: la nit és ben fosca.'
        : dins(pon) && (!dins(surt) || pon.date < surt.date)
          ? `La Lluna es pon a les ${hora(pon.date)}.`
          : dins(surt)
            ? `La Lluna surt a les ${hora(surt.date)}.`
            : pon && (!surt || pon.date < surt.date)
              ? 'La Lluna és amunt tota la nit.'
              : 'La Lluna no surt en tota la nit.';
    const peu = document.querySelector('[data-nit-peu]');
    peu.textContent = `${lluna} Nit astronòmica al centre de Catalunya, calculada ara al teu navegador.`;
    nit.hidden = false;
    peu.hidden = false;
  } catch {
    // Sense les hores, la pàgina continua sent la mateixa.
  }
})();
